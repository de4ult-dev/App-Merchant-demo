import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import {
  Notification,
  NotificationCategory,
  NotificationDocument,
  NotificationType,
} from '../schemas/notification.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { BrandFollow, BrandFollowDocument, ModelFollow, ModelFollowDocument } from '../schemas/follow.schema';
import { PhoneModel, PhoneModelDocument } from '../catalog/phone-model.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { notFound } from '../common/api-error';
import { zoneParts } from '../common/utils/day';
import { AppConfig } from '../config/app-config';
import { PushMessage, PushService } from './push.service';
import { NotificationsQueryDto } from './dto/notification.dto';

type NotificationPublisher = (recipientId: string, payload: { notification: unknown }) => void;

const CATEGORY_OF: Record<NotificationType, NotificationCategory> = {
  price_change: 'prices',
  chat_reply: 'messages',
  offer_on_request: 'offers',
  news: 'news',
  account_status: 'account',
  mention: 'mentions',
  support_reply: 'messages',
  daily_digest: 'prices',
  market_post: 'offers',
  group_message: 'messages',
};

/** What rings with the important sound unless the caller says otherwise. */
const IMPORTANT = new Set<NotificationType>(['price_change', 'offer_on_request', 'market_post']);

export interface NotificationInput {
  type: NotificationType;
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  /** Overrides the type's default: a message only counts in a pinned chat. */
  followed?: boolean;
}

export function serializeNotification(notification: any) {
  return {
    id: String(notification._id),
    type: notification.type,
    category: notification.category,
    title: notification.title,
    body: notification.body ?? '',
    data: notification.data ?? {},
    followed: Boolean(notification.followed),
    read: Boolean(notification.readAt),
    readAt: notification.readAt ?? null,
    createdAt: notification.createdAt,
  };
}

/** "22:00" to 22; anything unreadable counts as midnight. */
function hourOf(value: string | null | undefined): number {
  const hour = Number(String(value ?? '').slice(0, 2));
  return Number.isFinite(hour) && hour >= 0 && hour <= 23 ? hour : 0;
}

/**
 * The notifications the app shows and pushes. Producers call notify() with the fact
 * that happened; this decides the wording, the category, whether the merchant asked
 * for it, and whether it is quiet enough to push right now.
 */
@Injectable()
export class NotificationsService {
  private publisher: NotificationPublisher | null = null;

  constructor(
    @InjectModel(Notification.name)
    private readonly notifications: Model<NotificationDocument>,
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(ModelFollow.name)
    private readonly modelFollows: Model<ModelFollowDocument>,
    @InjectModel(BrandFollow.name)
    private readonly brandFollows: Model<BrandFollowDocument>,
    @InjectModel(PhoneModel.name)
    private readonly catalog: Model<PhoneModelDocument>,
    @InjectModel(User.name)
    private readonly users: Model<UserDocument>,
    private readonly config: AppConfig,
    private readonly push: PushService,
  ) {}

  setPublisher(publisher: NotificationPublisher | null): void {
    this.publisher = publisher;
  }

  /** Store one, then push it if the merchant's settings allow a push right now. */
  async notify(input: NotificationInput & { recipient: string | Types.ObjectId }) {
    const [created] = await this.notifyMany([input.recipient], input);
    return created;
  }

  /**
   * The chat was opened: its alerts are read. Without this the tab badge kept counting messages
   * he had already seen, because the badge counts unread notification rows, not unread messages.
   */
  async markChatRead(recipientId: string, chatId: string) {
    const result = await this.notifications.updateMany(
      { recipient: new Types.ObjectId(recipientId), type: 'chat_reply', 'data.chatId': chatId, readAt: null },
      { $set: { readAt: new Date() } },
    );
    return result.modifiedCount ?? 0;
  }

  /** The room was opened: its offers and the talk about him in it are seen. */
  async markRoomRead(recipientId: string) {
    await this.notifications.updateMany(
      { recipient: new Types.ObjectId(recipientId), type: { $in: ['market_post', 'mention'] }, readAt: null },
      { $set: { readAt: new Date() } },
    );
  }

  /** The same notification for several people, one row each, written and pushed in one go. */
  async notifyMany(recipients: (string | Types.ObjectId)[], input: NotificationInput) {
    const unique = [...new Set(recipients.map((id) => String(id)))];
    if (!unique.length) return [];
    const category = CATEGORY_OF[input.type];
    const rows = unique.map((recipient) => ({
      recipient: new Types.ObjectId(recipient),
      type: input.type,
      category,
      title: input.title.slice(0, 200),
      body: (input.body ?? '').slice(0, 500),
      data: input.data ?? {},
      followed: input.followed ?? IMPORTANT.has(input.type),
      readAt: null,
    }));
    const created = await this.notifications.insertMany(rows);

    const settings = await this.settingsFor(unique);
    const wanted = created.filter((row) => {
      const own = settings.get(String(row.recipient)) ?? null;
      return this.categoryEnabled(own, category, input.type) && !this.inQuietHours(own);
    });
    this.deliver(wanted.map((row) => ({ recipient: String(row.recipient), notification: serializeNotification(row.toObject()) })));
    return created;
  }

  /** To the open app over its socket, and to the phone itself, which may have the app closed. */
  private deliver(messages: PushMessage[]) {
    for (const { recipient, notification } of messages) this.publisher?.(recipient, { notification });
    this.push.send(messages);
  }

  /** Rings and keeps nothing: ordinary talk in the room. */
  async ring(recipients: string[], input: NotificationInput): Promise<void> {
    if (!recipients.length) return;
    const settings = await this.settingsFor(recipients);
    const notification = {
      id: null,
      type: input.type,
      category: CATEGORY_OF[input.type],
      title: input.title,
      body: input.body ?? '',
      data: input.data ?? {},
      followed: input.followed ?? false,
      read: false,
      readAt: null,
      createdAt: new Date(),
    };
    const awake = recipients.filter((recipient) => !this.inQuietHours(settings.get(recipient) ?? null));
    this.deliver(awake.map((recipient) => ({ recipient, notification })));
  }

  async list(user: AuthUser, query: NotificationsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: Record<string, unknown> = { recipient: user.id };
    if (query.category && query.category !== 'all') filter.category = query.category;
    if (query.unreadOnly) filter.readAt = null;

    const [rows, total, counts] = await Promise.all([
      this.notifications
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.notifications.countDocuments(filter),
      this.counts(user),
    ]);

    return {
      items: rows.map(serializeNotification),
      page,
      limit,
      total,
      unread: counts,
    };
  }

  /** Unread per category plus the badge total. */
  async counts(user: AuthUser) {
    const grouped = await this.notifications.aggregate([
      { $match: { recipient: new Types.ObjectId(user.id), readAt: null } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]);
    const unread: Record<string, number> = {
      all: 0,
      prices: 0,
      messages: 0,
      offers: 0,
      news: 0,
      account: 0,
      mentions: 0,
    };
    for (const row of grouped) {
      unread[String(row._id)] = row.count;
      unread.all += row.count;
    }
    return unread;
  }

  async markRead(user: AuthUser, id: string) {
    const updated = await this.notifications.findOneAndUpdate(
      { _id: id, recipient: user.id },
      { $set: { readAt: new Date() } },
      { new: true },
    );
    if (!updated) throw notFound('NOTIFICATION_NOT_FOUND', 'مفيش إشعار بالرقم ده');
    return { notification: serializeNotification(updated.toObject()) };
  }

  async markAllRead(user: AuthUser, category?: string) {
    const filter: Record<string, unknown> = { recipient: user.id, readAt: null };
    if (category) filter.category = category;
    const result = await this.notifications.updateMany(filter, { $set: { readAt: new Date() } });
    return { markedRead: result.modifiedCount ?? 0 };
  }

  /** Nobody's settings are missing by mistake: buyers have no settings screen and get everything. */
  private async settingsFor(userIds: string[]): Promise<Map<string, any>> {
    const profiles = await this.profiles.find({ user: { $in: userIds.map((id) => new Types.ObjectId(id)) } }).select('user settings').lean();
    return new Map((profiles as any[]).map((profile) => [String(profile.user), profile.settings ?? null]));
  }

  /** The window is the merchant's own night, so it is read on the app's clock, not the server's. */
  private inQuietHours(settings: any, now = new Date()): boolean {
    const notifications = settings?.notifications ?? {};
    const legacy = notifications.quietHours ?? null;
    if (notifications.quietHoursEnabled !== true && !legacy) return false;

    const from = hourOf(notifications.quietHoursStart ?? legacy?.from ?? '23:00');
    const to = hourOf(notifications.quietHoursEnd ?? legacy?.to ?? '08:00');
    const { hour } = zoneParts(now, this.config.timezone);
    return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
  }

  private categoryEnabled(
    settings: any,
    category: NotificationCategory,
    type?: NotificationType,
  ): boolean {
    const notifications = settings?.notifications ?? {};
    // The morning summary has its own switch on screen 28; the price alerts switch
    // does not silence it, and it does not silence the alerts.
    if (type === 'daily_digest') return notifications.dailyDigest !== false;
    if (type === 'market_post') return notifications.marketOffers !== false;
    switch (category) {
      case 'prices':
        return notifications.prices !== false;
      case 'messages':
        return notifications.directMessages !== false && notifications.newMessages !== false;
      case 'offers':
        return notifications.offersOnMyRequest !== false && notifications.newOffers !== false;
      case 'news':
        return notifications.announcements !== false;
      case 'mentions':
        return notifications.mentions !== false;
      // Account decisions are never silenceable.
      case 'account':
      default:
        return true;
    }
  }

  /**
   * A price appeared or moved: tell the merchants who follow that model or its brand, honouring
   * each model's own threshold and its paused switch. Every real change alerts - up and down -
   * because a merchant buying stock needs to know both ways; only re-saving the same number is
   * not a change and stays quiet. The copy says which way it went: «نزل», «زاد», or «بقى» for the
   * first price a source ever gives a model, which used to be dropped on the floor entirely.
   */
  async priceMoved(input: {
    phoneModelId: string;
    price: number;
    previousPrice: number | null;
    currency?: string;
    exceptUserId?: string;
  }) {
    const first = input.previousPrice === null;
    const change = first ? 0 : input.price - (input.previousPrice as number);
    if (!first && change === 0) return [];
    // A threshold is "tell me when it moves at least this much", so a rise counts like a fall.
    const move = Math.abs(change);

    const model = await this.catalog.findById(input.phoneModelId).lean();
    if (!model) return [];
    const modelDoc = model as any;

    const [modelFollows, brandFollows] = await Promise.all([
      this.modelFollows
        .find({ phoneModel: new Types.ObjectId(input.phoneModelId), notify: true, paused: false })
        .lean(),
      this.brandFollows.find({ brand: modelDoc.brand, notify: true }).lean(),
    ]);

    const recipients = new Set<string>();
    for (const follow of modelFollows as any[]) {
      const threshold = follow.alertThreshold ?? null;
      if (threshold === null || move >= threshold) recipients.add(String(follow.merchant));
    }
    for (const follow of brandFollows as any[]) recipients.add(String(follow.merchant));
    if (input.exceptUserId) recipients.delete(String(input.exceptUserId));
    if (!recipients.size) return [];

    const currency = input.currency ?? 'EGP';
    const what = `${modelDoc.brand} ${modelDoc.modelName}`;
    return this.notifyMany([...recipients], {
      type: 'price_change',
      title: first
        ? `سعر ${what} بقى ${input.price} ج.م`
        : change < 0
          ? `سعر ${what} نزل ${move} ج.م`
          : `سعر ${what} زاد ${move} ج.م`,
      body: first
        ? `أول سعر بينزل للسوق: ${input.price} ${currency}`
        : `بقى ${input.price} ${currency} بدل ${input.previousPrice} ${currency} في السوق`,
      data: {
        phoneModelId: input.phoneModelId,
        brand: modelDoc.brand,
        model: modelDoc.modelName,
        price: input.price,
        previousPrice: input.previousPrice,
        delta: change,
        direction: first ? 'first' : change < 0 ? 'down' : 'up',
        firstPrice: first,
      },
    });
  }

  /** A published announcement reaches the people whose audience it is for. */
  async newsPublished(input: { announcementId: string; title: string; audience: string }) {
    const roles =
      input.audience === 'merchants'
        ? ['merchant']
        : input.audience === 'users'
          ? ['user']
          : ['merchant', 'user'];
    const people = await this.users.find({ role: { $in: roles } }).select('_id').lean();
    return this.notifyMany(
      (people as any[]).map((person) => String(person._id)),
      {
        type: 'news',
        title: `خبر جديد: ${input.title}`,
        body: 'افتح الأخبار تقراه',
        data: { announcementId: input.announcementId },
      },
    );
  }

  /** Approval, rejection and suspension, in the merchant's own words. */
  async accountStatus(profileId: string, status: 'approved' | 'rejected' | 'suspended' | 'reinstated', reason?: string) {
    const profile = await this.profiles.findById(profileId).lean();
    if (!profile) return null;

    const wording: Record<string, { title: string; body: string }> = {
      approved: { title: 'حسابك اتفعّل وبقيت تاجر موثّق', body: 'تقدر تعرض وتشتري في السوق من دلوقتي' },
      rejected: { title: 'طلبك اترفض', body: reason ? `السبب: ${reason}` : 'راجع بياناتك وابعت تاني' },
      suspended: { title: 'حسابك اتوقف مؤقتًا', body: reason ? `السبب: ${reason}` : 'كلّمنا لو محتاج توضيح' },
      reinstated: { title: 'حسابك رجع شغال', body: 'تقدر تعرض وتشتري تاني' },
    };
    const text = wording[status];
    return this.notify({
      recipient: String((profile as any).user),
      type: 'account_status',
      title: text.title,
      body: text.body,
      data: { status },
    });
  }

  /** A new offer on my request. */
  async offerOnRequest(input: {
    buyerId: string;
    requestId: string;
    offerId: string;
    price: number;
    currency?: string;
    brand?: string | null;
    model?: string | null;
  }) {
    const what = [input.brand, input.model].filter(Boolean).join(' ');
    return this.notify({
      recipient: input.buyerId,
      type: 'offer_on_request',
      title: what ? `عرض جديد على طلب ${what}` : 'عرض جديد على طلبك',
      body: `تاجر عرض ${input.price} ${input.currency ?? 'EGP'}`,
      data: { requestId: input.requestId, offerId: input.offerId, price: input.price },
    });
  }

  /** A message in a deal chat. */
  async chatReply(input: { recipientId: string; chatId: string; preview: string; pinned?: boolean }) {
    return this.notify({
      recipient: input.recipientId,
      type: 'chat_reply',
      title: 'وصلتك رسالة جديدة',
      body: input.preview.slice(0, 120),
      data: { chatId: input.chatId },
      // A pinned chat is the one he chose to keep on top, so its messages get his sound.
      followed: input.pinned === true,
    });
  }
}
