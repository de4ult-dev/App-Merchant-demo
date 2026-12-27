import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { SupportMessage, SupportMessageDocument } from '../schemas/support-message.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { Chat, ChatDocument } from '../schemas/chat.schema';
import { Message, MessageDocument } from '../schemas/message.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { notFound } from '../common/api-error';
import { serializeMessage } from '../common/serializers';
import { ChatsService } from '../chats/chats.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StatsEvents } from '../realtime/stats-events';

function serialize(message: any) {
  return {
    id: String(message._id),
    from: message.from,
    body: message.body,
    createdAt: message.createdAt,
  };
}

/** Screen 30: the merchant writes to the platform, the platform answers. */
@Injectable()
export class SupportService {
  constructor(
    @InjectModel(SupportMessage.name)
    private readonly messages: Model<SupportMessageDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(MerchantProfile.name) private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(Chat.name) private readonly chats: Model<ChatDocument>,
    @InjectModel(Message.name) private readonly chatMessages: Model<MessageDocument>,
    private readonly chatService: ChatsService,
    private readonly notifications: NotificationsService,
    private readonly statsEvents: StatsEvents,
  ) {}

  /** Not a phone number, so nobody can ever sign in to it: the platform's side of the thread. */
  static readonly SUPPORT_MOBILE = 'support-desk';

  private supportAccountCache: string | null = null;

  /** The account the merchant sees at the other end of the support conversation. */
  private async supportAccountId(): Promise<string> {
    if (this.supportAccountCache) return this.supportAccountCache;
    const name = 'الدعم الفني';
    const account = await this.users
      .findOneAndUpdate(
        { mobile: SupportService.SUPPORT_MOBILE },
        { $setOnInsert: { mobile: SupportService.SUPPORT_MOBILE, role: 'admin', name, permissions: [] } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .lean();
    this.supportAccountCache = String(account!._id);
    return this.supportAccountCache;
  }

  /** The one support chat this merchant has, created the first time either side writes. */
  private async chatFor(userId: string): Promise<ChatDocument> {
    const supportId = await this.supportAccountId();
    const existing = await this.chats.findOne({ participants: { $all: [userId, supportId] }, kind: 'support' });
    if (existing) return existing;
    return this.chats.create({
      participants: [new Types.ObjectId(userId), new Types.ObjectId(supportId)],
      kind: 'support',
      hiddenFor: [],
      pinnedBy: [],
      mutedBy: [],
    });
  }

  /**
   * The same words, in the chat list. The support screen keeps reading support_messages; this
   * mirror is what makes the conversation a row in Messages with a preview, an unread count and
   * the same actions every other chat has - one writer, two readers.
   */
  private async appendToChat(userId: string, senderId: string, body: string): Promise<ChatDocument> {
    const chat = await this.chatFor(userId);
    const message = await this.chatMessages.create({ chat: chat._id, sender: senderId, body, attachments: [] });
    chat.hiddenFor = [];
    chat.lastMessageAt = (message as any).createdAt ?? new Date();
    chat.lastMessagePreview = body.slice(0, 140);
    await chat.save();
    await message.populate('sender', 'name role');
    this.chatService.publish(String(chat._id), {
      message: serializeMessage(message.toObject(), () => ''),
    });
    return chat;
  }

  async send(user: AuthUser, body: string) {
    const text = body.trim();
    const message = await this.messages.create({
      user: new Types.ObjectId(user.id),
      from: 'merchant',
      body: text,
    });
    await this.appendToChat(user.id, user.id, text);
    this.statsEvents.bump();
    return { message: serialize(message.toObject()) };
  }

  async mine(user: AuthUser) {
    const rows = await this.messages.find({ user: user.id }).sort({ createdAt: 1 }).limit(200).lean();
    return { count: rows.length, messages: rows.map(serialize) };
  }

  /** The admin inbox: one row per merchant who wrote, newest activity first. */
  async threads() {
    const rows = await this.messages.aggregate([
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$user',
          lastBody: { $first: '$body' },
          lastFrom: { $first: '$from' },
          lastAt: { $first: '$createdAt' },
          count: { $sum: 1 },
        },
      },
      { $sort: { lastAt: -1 } },
      { $limit: 100 },
    ]);

    const ids = rows.map((row: any) => row._id);
    const people = ids.length
      ? await this.users.find({ _id: { $in: ids } }).select('name mobile role').lean()
      : [];
    const byId = new Map((people as any[]).map((person) => [String(person._id), person]));
    // The merchant page in the dashboard is keyed by the profile id, not the account id.
    const profiles = ids.length ? await this.profiles.find({ user: { $in: ids } }).select('_id user displayName shopNameAr status').lean() : [];
    const profileOf = new Map((profiles as any[]).map((p) => [String(p.user), p]));

    return {
      count: rows.length,
      threads: rows.map((row: any) => ({
        userId: String(row._id),
        name: byId.get(String(row._id))?.name ?? null,
        mobile: byId.get(String(row._id))?.mobile ?? null,
        merchantId: profileOf.has(String(row._id)) ? String(profileOf.get(String(row._id))._id) : null,
        shopName: profileOf.get(String(row._id))?.shopNameAr || null,
        merchantStatus: profileOf.get(String(row._id))?.status ?? null,
        lastMessage: row.lastBody,
        lastFrom: row.lastFrom,
        lastAt: row.lastAt,
        messageCount: row.count,
      })),
    };
  }

  /**
   * The support queue in two numbers: how many threads are waiting on us, and since when the
   * oldest one has waited. A thread is waiting when its last message came from the merchant, so
   * this is a property of the newest message in each thread, not of the thread's start.
   */
  async waitingForReply() {
    const rows = (await this.messages.aggregate([
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$user', lastFrom: { $first: '$from' }, lastAt: { $first: '$createdAt' } } },
      { $match: { lastFrom: 'merchant' } },
      { $group: { _id: null, waiting: { $sum: 1 }, oldestWaitingSince: { $min: '$lastAt' } } },
    ])) as { waiting: number; oldestWaitingSince: Date | null }[];
    const row = rows[0];
    return { waiting: row?.waiting ?? 0, oldestWaitingSince: row?.oldestWaitingSince ?? null };
  }

  /** A thread belongs to an account; an id that is not one is a dead link, not an empty conversation. */
  private async requirePerson(userId: string) {
    const exists = await this.users.exists({ _id: userId });
    if (!exists) throw notFound('USER_NOT_FOUND', 'No account with this id');
  }

  async thread(userId: string) {
    await this.requirePerson(userId);
    const rows = await this.messages.find({ user: userId }).sort({ createdAt: 1 }).limit(200).lean();
    return { count: rows.length, messages: rows.map(serialize) };
  }

  async reply(adminId: string, userId: string, body: string) {
    await this.requirePerson(userId);
    const message = await this.messages.create({
      user: new Types.ObjectId(userId),
      from: 'support',
      author: new Types.ObjectId(adminId),
      body: body.trim(),
    });

    const chat = await this.appendToChat(userId, adminId, body.trim());

    // A muted conversation says nothing, exactly like a muted chat: the words still arrive.
    const muted = (chat.mutedBy ?? []).some((id: any) => String(id) === String(userId));
    if (!muted) {
      await this.notifications.notify({
        recipient: userId,
        type: 'support_reply',
        title: 'الدعم رد عليك',
        body: body.trim().slice(0, 120),
        data: { support: true, chatId: String(chat._id) },
      });
    }

    this.statsEvents.bump();
    return { message: serialize(message.toObject()) };
  }
}
