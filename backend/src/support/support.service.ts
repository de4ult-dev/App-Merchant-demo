import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { SupportMessage, SupportMessageDocument } from '../schemas/support-message.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { Chat, ChatDocument } from '../schemas/chat.schema';
import { Message, MessageDocument } from '../schemas/message.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { badRequest, forbidden, notFound } from '../common/api-error';
import { serializeMessage } from '../common/serializers';
import { MAX_MESSAGE_ATTACHMENTS } from '../common/attachment.schema';
import { STORAGE_SERVICE, StorageService } from '../storage/storage.interface';
import { ChatsService } from '../chats/chats.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StatsEvents } from '../realtime/stats-events';

/**
 * One support message as both screens read it. A deleted message keeps its place as a marker -
 * `deleted: true` and nothing inside - so the merchant never sees a conversation with a hole in it.
 */
function serialize(message: any, urlFor: (key: string) => string) {
  const deleted = Boolean(message.deletedForEveryone);
  const quote = message.replyTo && typeof message.replyTo === 'object' && message.replyTo._id ? message.replyTo : null;
  return {
    id: String(message._id),
    from: message.from,
    body: deleted ? '' : message.body,
    createdAt: message.createdAt,
    deleted,
    deletedAt: message.deletedAt ?? null,
    attachments: deleted
      ? []
      : (Array.isArray(message.attachments) ? message.attachments : []).map((attachment: any) => ({
          key: attachment.key,
          url: urlFor(attachment.key),
          mimeType: attachment.mimeType,
          size: attachment.size,
          kind: String(attachment.mimeType ?? '').startsWith('audio/') ? 'audio' : 'image',
        })),
    replyTo: quote
      ? {
          id: String(quote._id),
          from: quote.from,
          body: quote.deletedForEveryone ? '' : quote.body,
          deleted: Boolean(quote.deletedForEveryone),
        }
      : null,
  };
}

/** The chat list's one line: the words, or what the file was when there are no words. */
function previewOf(body: string, attachments: { mimeType?: string }[]): string | null {
  const text = (body ?? '').trim();
  if (text) return text.slice(0, 140);
  const first = attachments?.[0];
  if (!first) return null;
  return String(first.mimeType ?? '').startsWith('audio/') ? '[voice]' : '[image]';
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
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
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
  private async appendToChat(
    userId: string,
    senderId: string,
    body: string,
    attachments: { key: string; mimeType: string; size: number }[] = [],
  ): Promise<{ chat: ChatDocument; messageId: string }> {
    const chat = await this.chatFor(userId);
    const message = await this.chatMessages.create({ chat: chat._id, sender: senderId, body, attachments });
    chat.hiddenFor = [];
    chat.lastMessageAt = (message as any).createdAt ?? new Date();
    chat.lastMessagePreview = previewOf(body, attachments);
    await chat.save();
    await message.populate('sender', 'name role');
    this.chatService.publish(String(chat._id), {
      message: serializeMessage(message.toObject(), (key) => this.storage.url(key)),
    });
    return { chat, messageId: String((message as any)._id) };
  }

  /**
   * Attachments are the chat's attachments: uploaded first through POST /chat/attachments or
   * /chat/attachments/audio, then named here by key. The same two rules apply - a key belongs to
   * whoever uploaded it, and a key that names nothing stored is refused - so support cannot be
   * used to attach a file that belongs to somebody else.
   */
  private async resolveAttachments(senderId: string, keys?: string[]) {
    const wanted = (keys ?? []).filter((key): key is string => typeof key === 'string' && key.trim().length > 0);
    if (wanted.length > MAX_MESSAGE_ATTACHMENTS) {
      throw badRequest('TOO_MANY_ATTACHMENTS', `A message carries at most ${MAX_MESSAGE_ATTACHMENTS} attachments`);
    }
    const out: { key: string; mimeType: string; size: number }[] = [];
    for (const raw of wanted) {
      const key = raw.trim();
      if (!key.startsWith(`chat/${senderId}/`)) {
        throw forbidden('ATTACHMENT_NOT_YOURS', 'You can only attach files you uploaded');
      }
      const stored = await this.storage.stat(key);
      if (!stored) {
        throw badRequest('ATTACHMENT_NOT_FOUND', 'That file is no longer stored', [
          { field: 'attachments', message: `no stored file for ${key}` },
        ]);
      }
      out.push({ key, mimeType: stored.mimeType, size: stored.size });
    }
    return out;
  }

  /** A quote has to be a message in the same thread, or the thread would quote a stranger. */
  private async resolveReply(userId: string, replyTo?: string | null) {
    if (!replyTo) return null;
    const quoted = await this.messages.findOne({ _id: replyTo, user: userId }).select('_id').lean();
    if (!quoted) throw badRequest('REPLY_NOT_IN_THREAD', 'That message is not in this thread');
    return new Types.ObjectId(replyTo);
  }

  async send(user: AuthUser, body: string, attachments?: string[], replyTo?: string | null) {
    const text = body.trim();
    const files = await this.resolveAttachments(user.id, attachments);
    if (!text && !files.length) throw badRequest('EMPTY_MESSAGE', 'اكتب رسالة أو ارفق صورة أو تسجيل');
    const quoted = await this.resolveReply(user.id, replyTo);
    const message = await this.messages.create({
      user: new Types.ObjectId(user.id),
      from: 'merchant',
      body: text,
      attachments: files,
      replyTo: quoted,
    });
    const mirror = await this.appendToChat(user.id, user.id, text, files);
    await this.messages.updateOne({ _id: message._id }, { $set: { chatMessage: new Types.ObjectId(mirror.messageId) } });
    this.statsEvents.bump();
    return { message: await this.readOne(String(message._id)) };
  }

  async mine(user: AuthUser) {
    const rows = await this.messages
      .find({ user: user.id })
      .sort({ createdAt: 1 })
      .limit(200)
      .populate('replyTo', 'body from deletedForEveryone')
      .lean();
    return { count: rows.length, messages: rows.map((row) => serialize(row, (key) => this.storage.url(key))) };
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
    const profiles = ids.length
      ? await this.profiles.find({ user: { $in: ids } }).select('_id user displayName shopNameAr status logoKey').lean()
      : [];
    const profileOf = new Map((profiles as any[]).map((p) => [String(p.user), p]));

    return {
      count: rows.length,
      threads: rows.map((row: any) => ({
        userId: String(row._id),
        name: byId.get(String(row._id))?.name ?? null,
        mobile: byId.get(String(row._id))?.mobile ?? null,
        merchantId: profileOf.has(String(row._id)) ? String(profileOf.get(String(row._id))._id) : null,
        shopName: profileOf.get(String(row._id))?.shopNameAr || null,
        // The shop logo is the picture the merchant already chose for himself; no logo, no avatar.
        logo: (profileOf.get(String(row._id)) as any)?.logoKey
          ? this.storage.url((profileOf.get(String(row._id)) as any).logoKey)
          : null,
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
    const rows = await this.messages
      .find({ user: userId })
      .sort({ createdAt: 1 })
      .limit(200)
      .populate('replyTo', 'body from deletedForEveryone')
      .lean();
    return { count: rows.length, messages: rows.map((row) => serialize(row, (key) => this.storage.url(key))) };
  }

  /**
   * Deleting is the admin's, and only on his own words: the merchant's messages stay, because the
   * record of what a merchant asked is the thing support exists to keep. The copy in the merchant's
   * chat is marked the same way, so both sides see the same marker in the same place.
   */
  async remove(adminId: string, userId: string, messageId: string) {
    await this.requirePerson(userId);
    const message = await this.messages.findOne({ _id: messageId, user: userId });
    if (!message) throw notFound('SUPPORT_MESSAGE_NOT_FOUND', 'No message with this id in that thread');
    if (message.from !== 'support' || String(message.author) !== String(adminId)) {
      throw forbidden('NOT_YOUR_MESSAGE', 'You can only delete a message you wrote yourself');
    }
    if (message.deletedForEveryone) return { deleted: true, alreadyDeleted: true };

    message.deletedForEveryone = true;
    message.deletedAt = new Date();
    message.body = '';
    message.attachments = [];
    await message.save();

    if (message.chatMessage) {
      const chat = await this.chats.findOne({
        participants: { $all: [userId, await this.supportAccountId()] },
        kind: 'support',
      });
      await this.chatMessages.updateOne(
        { _id: message.chatMessage },
        { $set: { deletedForEveryone: true, deletedAt: new Date(), body: '', attachments: [] } },
      );
      if (chat) {
        await this.refreshChatPreview(String(chat._id));
        this.chatService.publish(String(chat._id), {
          messageDeleted: {
            chatId: String(chat._id),
            messageId: String(message.chatMessage),
            forEveryone: true,
            by: adminId,
          },
        });
      }
    }

    this.statsEvents.bump();
    return { deleted: true, alreadyDeleted: false };
  }

  /** The chat list line must not keep reading out a message that is gone. */
  private async refreshChatPreview(chatId: string) {
    const chat = await this.chats.findById(chatId);
    if (!chat) return;
    const latest = await this.chatMessages
      .findOne({ chat: chatId, deletedForEveryone: false })
      .sort({ createdAt: -1, _id: -1 })
      .lean();
    chat.lastMessageAt = (latest as any)?.createdAt ?? null;
    chat.lastMessagePreview = latest ? previewOf((latest as any).body, (latest as any).attachments ?? []) : null;
    await chat.save();
  }

  async reply(adminId: string, userId: string, body: string, attachments?: string[], replyTo?: string | null) {
    await this.requirePerson(userId);
    const text = body.trim();
    const files = await this.resolveAttachments(adminId, attachments);
    if (!text && !files.length) throw badRequest('EMPTY_MESSAGE', 'اكتب رسالة أو ارفق صورة أو تسجيل');
    const quoted = await this.resolveReply(userId, replyTo);
    const message = await this.messages.create({
      user: new Types.ObjectId(userId),
      from: 'support',
      author: new Types.ObjectId(adminId),
      body: text,
      attachments: files,
      replyTo: quoted,
    });

    const mirror = await this.appendToChat(userId, adminId, text, files);
    await this.messages.updateOne({ _id: message._id }, { $set: { chatMessage: new Types.ObjectId(mirror.messageId) } });
    const chat = mirror.chat;

    // A muted conversation says nothing, exactly like a muted chat: the words still arrive.
    const muted = ((chat as any).mutedBy ?? []).some((id: any) => String(id) === String(userId));
    if (!muted) {
      await this.notifications.notify({
        recipient: userId,
        type: 'support_reply',
        title: 'الدعم رد عليك',
        body: text ? text.slice(0, 120) : files[0] && String(files[0].mimeType).startsWith('audio/') ? 'تسجيل صوتي' : 'صورة',
        data: { support: true, chatId: String(chat._id) },
      });
    }

    this.statsEvents.bump();
    return { message: await this.readOne(String(message._id)) };
  }

  /** One message as the thread reads it: the quote filled in, the files turned into URLs. */
  private async readOne(messageId: string) {
    const row = await this.messages.findById(messageId).populate('replyTo', 'body from deletedForEveryone').lean();
    return serialize(row, (key) => this.storage.url(key));
  }
}
