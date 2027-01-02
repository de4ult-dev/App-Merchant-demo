import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Model } from 'mongoose';

import { GroupMessage, GroupMessageDocument } from './group-message.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { MarketAlertsService } from '../notifications/market-alerts.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PresenceService } from '../presence/presence.service';
import { badRequest, forbidden, notFound } from '../common/api-error';
import { serializeReply, userBrief } from '../common/serializers';
import { MAX_MESSAGE_ATTACHMENTS, serializeAttachments } from '../common/attachment.schema';
import { KEY_SHAPE } from '../storage/file-key';
import { STORAGE_SERVICE, StorageService } from '../storage/storage.interface';

export const MERCHANT_GROUP = 'merchant_group';

type GroupPublisher = (groupId: string, payload: { message?: unknown; messageDeleted?: unknown }) => void;

function serializeGroupMessage(message: any, urlFor: (key: string) => string) {
  const deleted = Boolean(message.deletedForEveryone);
  return {
    id: String(message._id),
    group: message.group,
    sender: userBrief(message.sender),
    deleted,
    deletedAt: message.deletedAt ?? null,
    body: deleted ? '' : message.body ?? '',
    attachments: deleted ? [] : serializeAttachments(message.attachments, urlFor),
    replyTo: serializeReply(message.replyTo),
    createdAt: message.createdAt,
  };
}

/**
 * The global merchant group: one shared room for every approved merchant. Merchants
 * read and post; admins may read it to moderate, and cannot post in it.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class GroupsService {
  private publisher: GroupPublisher | null = null;

  constructor(
    @InjectModel(GroupMessage.name)
    private readonly messages: Model<GroupMessageDocument>,
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly presenceService: PresenceService,
    private readonly notifications: NotificationsService,
    private readonly alerts: MarketAlertsService,
  ) {}

  private async normalizeAttachments(senderId: string, keys?: string[]) {
    const wanted = (keys ?? []).filter((key) => typeof key === 'string' && key.trim() !== '');
    if (wanted.length > MAX_MESSAGE_ATTACHMENTS) {
      throw badRequest(
        'TOO_MANY_ATTACHMENTS',
        `A message can carry at most ${MAX_MESSAGE_ATTACHMENTS} images`,
      );
    }

    const attachments: { key: string; mimeType: string; size: number }[] = [];
    for (const key of wanted) {
      if (!KEY_SHAPE.test(key) || !key.startsWith(`chat/${senderId}/`)) {
        throw forbidden('ATTACHMENT_NOT_YOURS', 'You can only attach images you uploaded');
      }
      const stored = await this.storage.stat(key);
      if (!stored) {
        throw badRequest('ATTACHMENT_NOT_FOUND', 'That image is no longer stored', [
          { field: 'attachments', message: `no stored file for ${key}` },
        ]);
      }
      attachments.push({ key, mimeType: stored.mimeType, size: stored.size });
    }
    return attachments;
  }

  setPublisher(publisher: GroupPublisher | null): void {
    this.publisher = publisher;
  }

  /** Read access: an approved merchant, or an admin who may review merchants. */
  async assertCanRead(user: AuthUser): Promise<void> {
    if (user.role === 'merchant') {
      const profile = await this.profiles.findOne({ user: user.id }).lean();
      if (!profile) {
        throw forbidden('MERCHANT_PROFILE_MISSING', 'Complete your shop profile before trading');
      }
      if (profile.status !== 'approved') {
        const label = String(profile.status).replace('_', ' ');
        const reason = profile.statusReason ? ` Reason: ${profile.statusReason}` : '';
        throw forbidden(
          'MERCHANT_NOT_APPROVED',
          `Your merchant account is ${label} and cannot join the merchant group yet.${reason}`,
        );
      }
      return;
    }
    if (user.role === 'admin' || user.role === 'super_admin') return;
    throw forbidden('FORBIDDEN_ROLE', 'The merchant group is only available to merchants');
  }

  /** Dashboard home: room activity over the last day. */
  async adminStats() {
    const since = new Date(Date.now() - DAY_MS);
    const live = { group: MERCHANT_GROUP, deletedForEveryone: { $ne: true } };
    const [messagesLast24h, senders, last] = await Promise.all([
      this.messages.countDocuments({ ...live, createdAt: { $gte: since } }),
      this.messages.distinct('sender', { ...live, createdAt: { $gte: since } }),
      this.messages.findOne(live).sort({ createdAt: -1 }).select('createdAt').lean(),
    ]);
    return { messagesLast24h, activeMerchantsLast24h: senders.length, lastMessageAt: (last as any)?.createdAt ?? null };
  }

  /**
   * Write access: approved merchants, and the platform's admins, who speak for the platform and
   * are shown in the room under their own name.
   */
  async assertCanPost(user: AuthUser): Promise<void> {
    await this.assertCanRead(user);
    if (user.role !== 'merchant' && user.role !== 'admin' && user.role !== 'super_admin') {
      throw forbidden(
        'FORBIDDEN_ROLE',
        'Only an approved merchant can post in the merchant group',
      );
    }
  }

  /**
   * Unread counts what others sent after the account's own read mark, or after sign-up for
   * someone who never opened the room. App builds that keep the mark themselves pass `since`.
   */
  async overview(user: AuthUser, since?: string) {
    await this.assertCanRead(user);
    const me = new Types.ObjectId(user.id);
    const account = await this.users.findById(me).select('roomReadAt createdAt').lean<{ roomReadAt?: Date | null; createdAt?: Date }>();
    const readAt = account?.roomReadAt ?? null;
    const unreadFrom = since ? new Date(since) : readAt ?? account?.createdAt ?? new Date(0);
    // Messages the user hid for themselves are left out.
    const visible = { group: MERCHANT_GROUP, deletedFor: { $ne: me } };
    const [memberCount, messageCount, last, unreadCount] = await Promise.all([
      this.profiles.countDocuments({ status: 'approved' }),
      this.messages.countDocuments({ group: MERCHANT_GROUP }),
      this.messages
        .findOne(visible)
        .sort({ createdAt: -1, _id: -1 })
        .populate('sender', 'name role')
        .lean(),
      this.messages.countDocuments({ ...visible, createdAt: { $gt: unreadFrom }, sender: { $ne: me }, deletedForEveryone: { $ne: true } }),
    ]);
    return {
      group: {
        id: MERCHANT_GROUP,
        name: 'Global merchant group',
        memberCount,
        // Screen 04 shows "1,248 عضو · 36 أونلاين" next to the group name.
        onlineCount: this.presenceService.onlineCount(),
        messageCount,
        lastMessageAt: last ? (last as any).createdAt : null,
        lastMessage: last ? serializeGroupMessage(last, (key) => this.storage.url(key)) : null,
        unreadCount,
        readAt,
        canPost: user.role === 'merchant',
      },
    };
  }

  /** The account has read the room up to now, on every device it is signed in on. */
  async markRead(user: AuthUser) {
    await this.assertCanRead(user);
    const readAt = new Date();
    await Promise.all([
      this.users.updateOne({ _id: user.id }, { $set: { roomReadAt: readAt } }),
      this.notifications.markRoomRead(user.id),
    ]);
    return { readAt, unreadCount: 0 };
  }

  /** The presence strip on screen 04: how many members, how many are here now. */
  async presenceNow(user: AuthUser) {
    await this.assertCanRead(user);
    const memberCount = await this.profiles.countDocuments({ status: 'approved' });
    return {
      groupId: MERCHANT_GROUP,
      memberCount,
      onlineCount: this.presenceService.onlineCount(),
      onlineIds: this.presenceService.onlineIds(),
      youAreOnline: this.presenceService.isOnline(user.id),
    };
  }

  async history(user: AuthUser, query: { limit: number; before?: string }) {
    await this.assertCanRead(user);

    // What he hid for himself is not in his view of the room.
    const filter: Record<string, unknown> = { group: MERCHANT_GROUP, deletedFor: { $ne: new Types.ObjectId(user.id) } };
    if (query.before) {
      const cursor = await this.messages
        .findOne({ _id: query.before, group: MERCHANT_GROUP })
        .lean();
      if (!cursor) {
        throw badRequest('INVALID_CURSOR', 'The before cursor is not a message in this group');
      }
      filter.$or = [
        { createdAt: { $lt: (cursor as any).createdAt } },
        { createdAt: (cursor as any).createdAt, _id: { $lt: cursor._id } },
      ];
    }

    const rows = await this.messages
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(query.limit + 1)
      .populate('sender', 'name role')
      .populate({
        path: 'replyTo',
        select: 'sender body attachments',
        populate: { path: 'sender', select: 'name role' },
      })
      .lean();

    const hasMore = rows.length > query.limit;
    const page = hasMore ? rows.slice(0, query.limit) : rows;
    page.reverse();

    return {
      count: page.length,
      hasMore,
      groupId: MERCHANT_GROUP,
      messages: page.map((message) =>
        serializeGroupMessage(message, (key) => this.storage.url(key)),
      ),
    };
  }

  /** The single write path, shared by REST and sockets. */
  async send(user: AuthUser, body: string, attachmentKeys?: string[], replyToId?: string) {
    await this.assertCanPost(user);

    const text = typeof body === 'string' ? body.trim() : '';
    const attachments = await this.normalizeAttachments(user.id, attachmentKeys);
    if (!text && attachments.length === 0) {
      throw badRequest('EMPTY_MESSAGE', 'A message needs text or an image');
    }
    if (text.length > 2000) {
      throw badRequest('MESSAGE_TOO_LONG', 'Message body is limited to 2000 characters');
    }

    const created = await this.messages.create({
      group: MERCHANT_GROUP,
      sender: user.id,
      body: text,
      attachments,
      replyTo: await this.replyTarget(replyToId),
    });
    await created.populate('sender', 'name role');
    await created.populate({
      path: 'replyTo',
      select: 'sender body attachments',
      populate: { path: 'sender', select: 'name role' },
    });

    const payload = {
      message: serializeGroupMessage(created.toObject(), (key) => this.storage.url(key)),
    };
    this.publisher?.(MERCHANT_GROUP, payload);
    const repliedTo = (created.toObject() as any).replyTo?.sender?._id;
    this.alerts.roomMessage({
      id: payload.message.id,
      senderId: String(user.id),
      senderName: payload.message.sender?.name ?? 'تاجر',
      body: text,
      repliedTo: repliedTo ? String(repliedTo) : null,
    });
    return payload;
  }

  /**
   * Remove a message from the room. The room is shared, so a removal is for everyone in it, not
   * for one view, and the place keeps a marker so the conversation still reads in order. A
   * merchant removes his own words; an admin moderates and removes anyone's.
   */
  async deleteMessage(user: AuthUser, messageId: string) {
    const moderator = user.role === 'admin' || user.role === 'super_admin';
    // A merchant may only touch his own, so he still has to be allowed to post; an admin only has
    // to be allowed to read the room he is moderating.
    if (moderator) await this.assertCanRead(user);
    else await this.assertCanPost(user);
    const message = await this.messages.findOne({ _id: messageId, group: MERCHANT_GROUP });
    if (!message) throw notFound('MESSAGE_NOT_FOUND', 'No message with this id in the room');

    // His own message goes for the whole room, and so does anything an admin removes. Anything
    // else is only ever hidden from the reader's own view.
    const mine = String(message.sender) === String(user.id);
    const forEveryone = mine || moderator;
    const removedKeys: string[] = [];
    if (forEveryone) {
      removedKeys.push(...(message.attachments ?? []).map((attachment) => attachment.key));
      message.deletedForEveryone = true;
      message.deletedAt = new Date();
      message.body = '';
      message.attachments = [];
    } else if (!message.deletedFor.some((id) => String(id) === String(user.id))) {
      message.deletedFor.push(new Types.ObjectId(user.id));
    }
    await message.save();
    for (const key of removedKeys) {
      await this.storage.remove(key).catch(() => undefined);
    }

    const payload = { messageId: String(message._id), group: MERCHANT_GROUP, by: String(user.id), forEveryone };
    // Only a delete that changes the room is broadcast; a private hide is nobody else's business.
    if (forEveryone) this.publisher?.(MERCHANT_GROUP, { messageDeleted: payload });
    return { deleted: true, ...payload };
  }

  /** The message being answered, which must be in the same room. */
  private async replyTarget(id?: string) {
    if (!id) return null;
    const found = await this.messages.findOne({ _id: id, group: MERCHANT_GROUP }).select('_id').lean();
    if (!found) throw badRequest('REPLY_NOT_FOUND', 'The message you are replying to is not in this room');
    return found._id;
  }

  async findForCursor(id: string) {
    const found = await this.messages.findById(id).lean();
    if (!found) throw notFound('MESSAGE_NOT_FOUND', 'No group message with this id');
    return found;
  }
}
