import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { Chat, ChatDocument } from '../schemas/chat.schema';
import { ChatRead, ChatReadDocument } from '../schemas/chat-read.schema';
import { SupportMessage, SupportMessageDocument } from '../schemas/support-message.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { Message, MessageDocument } from '../schemas/message.schema';
import { badRequest, forbidden, notFound } from '../common/api-error';
import { LastMessageState, serializeChat, serializeMessage } from '../common/serializers';
import { NotificationsService } from '../notifications/notifications.service';
import { PresenceService } from '../presence/presence.service';
import { MAX_MESSAGE_ATTACHMENTS } from '../common/attachment.schema';
import { KEY_SHAPE } from '../storage/file-key';
import { STORAGE_SERVICE, StorageService } from '../storage/storage.interface';

/** The gateway registers itself here, so REST sends reach the socket room without a circular import. */
type MessagePublisher = (chatId: string, payload: { message?: unknown; messageDeleted?: unknown; read?: unknown; delivered?: unknown }) => void;

@Injectable()
export class ChatsService {
  private publisher: MessagePublisher | null = null;

  constructor(
    @InjectModel(Chat.name) private readonly chats: Model<ChatDocument>,
    @InjectModel(Message.name) private readonly messages: Model<MessageDocument>,
    @InjectModel(ChatRead.name) private readonly reads: Model<ChatReadDocument>,
    @InjectModel(SupportMessage.name) private readonly supportMessages: Model<SupportMessageDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly presence: PresenceService,
  ) {}

  /** Only images the sender uploaded, only ones that are really stored. */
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

  setPublisher(publisher: MessagePublisher | null): void {
    this.publisher = publisher;
  }

  /**
   * Another producer (support) putting something into a chat room, so it lands like a chat event:
   * a new message, or the marker that a message was deleted.
   */
  publish(chatId: string, payload: { message?: unknown; messageDeleted?: unknown }): void {
    this.publisher?.(chatId, payload);
  }

  async getForUser(chatId: string, userId: string) {
    const chat = await this.chats.findById(chatId);
    if (!chat) throw notFound('CHAT_NOT_FOUND', 'No chat with this id');
    const isParticipant = chat.participants.some(
      (participant) => String(participant) === String(userId),
    );
    if (!isParticipant) {
      throw forbidden('NOT_A_PARTICIPANT', 'You are not a participant in this chat');
    }
    return chat;
  }

  async isParticipant(chatId: string, userId: string): Promise<boolean> {
    const chat = await this.chats.exists({ _id: chatId, participants: userId });
    return Boolean(chat);
  }

  async listForUser(userId: string) {
    const chats = await this.chats
      .find({ participants: userId, hiddenFor: { $ne: userId } })
      .sort({ lastMessageAt: -1, createdAt: -1 })
      .limit(100)
      .populate('participants', 'name role')
      .populate('request')
      .populate('post', 'brand model price currency status')
      .lean();
    // Pinned threads first, then the rest by activity. Done here so every client agrees.
    const pinned = (chats as any[]).filter((chat) => (chat.pinnedBy ?? []).some((id: any) => String(id) === String(userId)));
    const rest = (chats as any[]).filter((chat) => !pinned.includes(chat));
    const ordered = [...pinned, ...rest];
    const ids = ordered.map((chat) => String(chat._id));
    const [unread, last] = await Promise.all([this.unreadByChat(userId, ids), this.lastMessageByChat(ids)]);
    const serialized = ordered.map((chat) =>
      serializeChat(chat, {
        viewerId: userId,
        unreadCount: unread.get(String((chat as any)._id)) ?? 0,
        lastMessage: last.get(String((chat as any)._id)),
      }),
    );
    return {
      count: chats.length,
      unreadTotal: serialized.reduce((total, chat: any) => total + chat.unreadCount, 0),
      chats: serialized,
    };
  }

  async getOne(userId: string, chatId: string) {
    await this.getForUser(chatId, userId);
    const chat = await this.chats
      .findById(chatId)
      .populate('participants', 'name role')
      .populate('request')
      .populate('post', 'brand model price currency status')
      .lean();
    const unread = await this.unreadByChat(userId, [String(chatId)]);
    const serialized = serializeChat(chat, { viewerId: userId, unreadCount: unread.get(String(chatId)) ?? 0 });
    const other = serialized.counterpart?.id;
    return { chat: { ...serialized, counterpartOnline: other ? this.presence.isOnline(other) : false } };
  }

  /** The newest message each thread still shows: whose it is and how far it got, for the list's ticks. */
  private async lastMessageByChat(chatIds: string[]) {
    if (!chatIds.length) return new Map<string, LastMessageState>();
    const rows = await this.messages.aggregate<LastMessageState & { _id: Types.ObjectId }>([
      { $match: { chat: { $in: chatIds.map((id) => new Types.ObjectId(id)) }, deletedForEveryone: false } },
      { $sort: { chat: 1, createdAt: -1 } },
      {
        $group: {
          _id: '$chat',
          sender: { $first: '$sender' },
          deliveredAt: { $first: '$deliveredAt' },
          readAt: { $first: '$readAt' },
        },
      },
    ]);
    return new Map(rows.map((row) => [String(row._id), row]));
  }

  /** Everything the other side sent after my last read mark, per chat. */
  private async unreadByChat(userId: string, chatIds: string[]) {
    const unread = new Map<string, number>();
    if (!chatIds.length) return unread;

    const ids = chatIds.map((id) => new Types.ObjectId(id));
    const marks = await this.reads.find({ user: userId, chat: { $in: ids } }).lean();
    const markByChat = new Map((marks as any[]).map((mark) => [String(mark.chat), mark.lastReadAt]));

    const rows = await this.messages.aggregate([
      {
        $match: {
          chat: { $in: ids },
          sender: { $ne: new Types.ObjectId(userId) },
          deletedFor: { $ne: new Types.ObjectId(userId) },
        },
      },
      { $group: { _id: '$chat', lastAt: { $max: '$createdAt' } } },
    ]);
    const lastByChat = new Map((rows as any[]).map((row) => [String(row._id), row.lastAt]));

    for (const chatId of chatIds) {
      const last = lastByChat.get(chatId) ?? null;
      if (!last) continue;
      const mark = markByChat.get(chatId) ?? null;
      const filter: Record<string, unknown> = {
        chat: chatId,
        sender: { $ne: new Types.ObjectId(userId) },
        deletedFor: { $ne: new Types.ObjectId(userId) },
      };
      if (mark) {
        if (!(new Date(last) > new Date(mark))) continue;
        filter.createdAt = { $gt: mark };
      }
      const count = await this.messages.countDocuments(filter);
      if (count) unread.set(chatId, count);
    }
    return unread;
  }

  /** Screen 06: opening a chat clears its badge. */
  async markRead(userId: string, chatId: string) {
    await this.getForUser(chatId, userId);
    const at = new Date();
    await this.reads.updateOne(
      { chat: new Types.ObjectId(chatId), user: new Types.ObjectId(userId) },
      { $set: { lastReadAt: at }, $setOnInsert: { chat: chatId, user: userId } },
      { upsert: true },
    );

    // Read means read everywhere: the other side's messages are stamped so his ticks turn blue,
    // and the alerts this chat left in the badge are cleared.
    await this.messages.updateMany(
      { chat: new Types.ObjectId(chatId), sender: { $ne: new Types.ObjectId(userId) }, readAt: null },
      { $set: { readAt: at, deliveredAt: at } },
    );
    await this.notifications.markChatRead(userId, chatId);

    // The sender hears about it while he is looking at the thread.
    this.publisher?.(String(chatId), { read: { chatId: String(chatId), by: String(userId), at } });
    return { chatId, unreadCount: 0 };
  }

  /**
   * The other side has the thread open, so his messages reached a device. This is called when the
   * recipient joins the chat's room, and never when the server merely stored a message: stored is
   * sent, and sent is one tick.
   */
  async markDelivered(userId: string, chatId: string) {
    const at = new Date();
    const result = await this.messages.updateMany(
      { chat: new Types.ObjectId(chatId), sender: { $ne: new Types.ObjectId(userId) }, deliveredAt: null },
      { $set: { deliveredAt: at } },
    );
    if ((result.modifiedCount ?? 0) > 0) {
      this.publisher?.(String(chatId), { delivered: { chatId: String(chatId), by: String(userId), at } });
    }
    return { chatId, delivered: result.modifiedCount ?? 0 };
  }

  async history(userId: string, chatId: string, query: { limit: number; before?: string }) {
    const chat = await this.getForUser(chatId, userId);
    // What he removed for himself is simply not his thread any more; what was removed for
    // both stays in place as a marker, so the conversation still reads in order.
    const filter: Record<string, unknown> = { chat: chat._id, deletedFor: { $ne: userId } };

    if (query.before) {
      const cursor = await this.messages.findOne({ _id: query.before, chat: chat._id }).lean();
      if (!cursor) {
        throw badRequest('INVALID_CURSOR', 'The before cursor is not a message in this chat');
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
      chatId: String(chat._id),
      messages: page.map((message) => serializeMessage(message, (key) => this.storage.url(key))),
    };
  }

  /** The single write path for a message: REST and sockets both come through here. */
  async send(
    chatId: string,
    senderId: string,
    body: string,
    attachmentKeys?: string[],
    replyToId?: string,
  ) {
    const chat = await this.getForUser(chatId, senderId);

    const text = typeof body === 'string' ? body.trim() : '';
    const attachments = await this.normalizeAttachments(senderId, attachmentKeys);
    if (!text && attachments.length === 0) {
      throw badRequest('EMPTY_MESSAGE', 'A message needs text or an image');
    }
    if (text.length > 2000) {
      throw badRequest('MESSAGE_TOO_LONG', 'Message body is limited to 2000 characters');
    }

    let replyTo: Types.ObjectId | null = null;
    if (replyToId) {
      const target = await this.messages
        .findOne({ _id: replyToId, chat: chat._id })
        .select('_id')
        .lean();
      if (!target) {
        throw badRequest('REPLY_NOT_FOUND', 'The message you are replying to is not in this chat');
      }
      replyTo = target._id;
    }

    const message = await this.messages.create({
      chat: chat._id,
      sender: senderId,
      body: text,
      attachments,
      replyTo,
    });

    // Writing in a chat he had taken off his list puts it back, for him and for the other side.
    chat.hiddenFor = [];
    chat.lastMessageAt = (message as any).createdAt ?? new Date();
    // A marker, not a sentence: the app turns it into the reader's own language.
    const firstAttachment = attachments[0];
    chat.lastMessagePreview = text
      ? text.slice(0, 140)
      : firstAttachment && String(firstAttachment.mimeType).startsWith('audio/')
        ? '[voice]'
        : '[image]';
    await chat.save();

    await message.populate('sender', 'name role');
    await message.populate({
      path: 'replyTo',
      select: 'sender body attachments',
      populate: { path: 'sender', select: 'name role' },
    });
    const payload = {
      message: serializeMessage(message.toObject(), (key) => this.storage.url(key)),
    };
    this.publisher?.(String(chat._id), payload);

    // The support thread is read from two places: the merchant's messages, and the platform's
    // support inbox. Writing from the chat itself has to land in the inbox too, or the team never
    // sees it and the thread only grows on one side.
    if ((chat as any).kind === 'support') {
      await this.recordInSupportThread(chat, String(senderId), message);
    }

    // The other side of the deal hears about it, unless they muted messages.
    const other = (chat.participants ?? []).find(
      (participant: any) => String(participant) !== String(senderId),
    );
    const muted = (chat.mutedBy ?? []).some((id: any) => String(id) === String(other));
    if (other && !muted) {
      await this.notifications.chatReply({
        recipientId: String(other),
        chatId: String(chat._id),
        preview: text || 'بعتهالك صورة',
        pinned: (chat.pinnedBy ?? []).some((id: any) => String(id) === String(other)),
      });
    }
    return { chat, message, payload };
  }

  /** The desk's own account, the one the merchant sees at the other end of a support thread. */
  private static readonly SUPPORT_DESK_MOBILE = 'support-desk';

  /**
   * A message the merchant wrote in the support chat from his messages list. The chat already has
   * it; this puts the same words in the support thread the desk reads, pointing back at the chat
   * copy so the two stay one conversation. The desk's own replies are written by the support
   * service, which mirrors them the other way, so they are skipped here.
   */
  private async recordInSupportThread(chat: any, senderId: string, message: any) {
    const desk = await this.users
      .findOne({ mobile: ChatsService.SUPPORT_DESK_MOBILE })
      .select('_id')
      .lean();
    const deskId = desk ? String((desk as any)._id) : null;
    if (!deskId || senderId === deskId) return;

    const merchantId = (chat.participants ?? []).map(String).find((id: string) => id !== deskId);
    if (!merchantId || merchantId !== senderId) return;

    await this.supportMessages.create({
      user: new Types.ObjectId(merchantId),
      from: 'merchant',
      body: message.body ?? '',
      attachments: (message.attachments ?? []).map((attachment: any) => ({
        key: attachment.key,
        mimeType: attachment.mimeType,
        size: attachment.size,
      })),
      replyTo: null,
      chatMessage: message._id,
    });
  }

  /**
   * The pre-deal chat: opening a market post's "كلّمه" gives one thread per person per
   * post, so tapping twice lands in the same conversation. No request, no offer yet.
   */
  /**
   * Take a chat off his own list. His side only: the other person keeps their copy, their
   * unread badge and their history untouched. It comes back to both of them if anyone writes
   * in it again, which is what makes this safe to offer without a "restore" screen.
   */
  async hideForUser(userId: string, chatId: string) {
    const chat = await this.getForUser(chatId, userId);
    await this.chats.updateOne({ _id: chat._id }, { $addToSet: { hiddenFor: new Types.ObjectId(userId) } });
    // His own badge for it must not keep counting a chat he no longer sees.
    await this.markRead(userId, chatId);
    return { chatId: String(chat._id), hidden: true };
  }

  /** Pin a chat to the top of his list, or unpin it. His side only. */
  async setPinned(userId: string, chatId: string, pinned: boolean) {
    const chat = await this.getForUser(chatId, userId);
    await this.chats.updateOne(
      { _id: chat._id },
      pinned ? { $addToSet: { pinnedBy: new Types.ObjectId(userId) } } : { $pull: { pinnedBy: new Types.ObjectId(userId) } },
    );
    return { chatId: String(chat._id), pinned };
  }

  /** Mute a chat: the message still arrives, but no alert is written for it. His side only. */
  async setMuted(userId: string, chatId: string, muted: boolean) {
    const chat = await this.getForUser(chatId, userId);
    await this.chats.updateOne(
      { _id: chat._id },
      muted ? { $addToSet: { mutedBy: new Types.ObjectId(userId) } } : { $pull: { mutedBy: new Types.ObjectId(userId) } },
    );
    return { chatId: String(chat._id), muted };
  }

  /**
   * Delete one of his own messages.
   *
   * `forEveryone` is the one switch the two possible answers share: false removes it from his
   * copy only, true clears it for both and leaves a marker in the thread. Only the sender may
   * delete, and only a message that is still there.
   */
  async deleteMessage(
    userId: string,
    chatId: string,
    messageId: string,
    options: { forEveryone?: boolean } = {},
  ) {
    const chat = await this.getForUser(chatId, userId);
    const message = await this.messages.findOne({ _id: messageId, chat: chat._id });
    if (!message) throw notFound('MESSAGE_NOT_FOUND', 'No message with this id in this chat');
    // His own message goes for both sides. Someone else's is only ever hidden from his own
    // view: their copy is theirs, and this does not reach into it.
    const mine = String(message.sender) === String(userId);
    const forEveryone = mine && options.forEveryone !== false;
    const removedKeys: string[] = [];
    if (!mine) {
      if (!message.deletedFor.some((id) => String(id) === String(userId))) {
        message.deletedFor.push(new Types.ObjectId(userId));
      }
    } else if (forEveryone) {
      // The files go with the message: nobody can read them any more, so keeping the bytes
      // would be a copy of something that was deleted.
      removedKeys.push(...(message.attachments ?? []).map((attachment) => attachment.key));
      message.deletedForEveryone = true;
      message.deletedAt = new Date();
      message.body = '';
      message.attachments = [];
    } else {
      if (!message.deletedFor.some((id) => String(id) === String(userId))) {
        message.deletedFor.push(new Types.ObjectId(userId));
      }
    }
    await message.save();

    // The list preview must not keep reading out a message that is gone.
    // The list line must not keep reading out a message that is gone.
    await this.refreshPreview(chat._id);
    // Only after the row is saved: a failed save must not leave a message pointing at nothing.
    for (const key of removedKeys) {
      await this.storage.remove(key).catch(() => undefined);
    }

    const payload = {
      chatId: String(chat._id),
      messageId: String(message._id),
      forEveryone,
      by: String(userId),
    };
    // A hide of someone else's message is his own business; only a delete that changes the
    // other side's thread is sent to the room.
    if (forEveryone) this.publisher?.(String(chat._id), { messageDeleted: payload });
    return { deleted: true, ...payload };
  }

  /** Recompute the list line from the newest message the two of them can still see. */
  private async refreshPreview(chatId: Types.ObjectId) {
    const chat = await this.chats.findById(chatId);
    if (!chat) return;
    const latest = await this.messages
      .findOne({ chat: chatId, deletedForEveryone: false })
      .sort({ createdAt: -1, _id: -1 })
      .lean();
    chat.lastMessageAt = latest ? (latest as any).createdAt ?? null : null;
    const first = (latest as any)?.attachments?.[0];
    chat.lastMessagePreview = latest
      ? (latest as any).body
        ? String((latest as any).body).slice(0, 140)
        : first && String(first.mimeType).startsWith('audio/')
          ? '[voice]'
          : '[image]'
      : null;
    await chat.save();
  }

  async openForPost(userId: string, post: any) {
    const ownerId = String(post.merchant?._id ?? post.merchant);
    if (ownerId === String(userId)) {
      throw badRequest('CANNOT_CHAT_WITH_YOURSELF', 'ده عرضك إنت، مش هتكلم نفسك');
    }

    const existing = await this.chats.findOne({
      post: post._id,
      participants: { $all: [userId, ownerId] },
    });
    if (existing) {
      const chat = await this.chats
        .findById(existing._id)
        .populate('participants', 'name role')
        .populate('post', 'brand model price currency status')
        .lean();
      return { chat: serializeChat(chat, { viewerId: userId }), created: false };
    }

    // No request and no offer yet: the fields are left out on purpose, not set to null,
    // so the unique sparse index on request does not see this chat (see the schema).
    const created = await this.chats.create({
      participants: [new Types.ObjectId(userId), new Types.ObjectId(ownerId)],
      post: post._id,
    });
    const chat = await this.chats
      .findById(created._id)
      .populate('participants', 'name role')
      .populate('post', 'brand model price currency status')
      .lean();
    return { chat: serializeChat(chat, { viewerId: userId }), created: true };
  }

  /**
   * A chat with one person, with no post and no request behind it: the contacts case.
   * One thread per pair, so opening the same contact twice lands in the same conversation.
   * Both sides are checked to be approved merchants by the caller.
   */
  async openWith(userId: string, otherId: string) {
    if (String(userId) === String(otherId)) {
      throw badRequest('CANNOT_CHAT_WITH_YOURSELF', 'ده حسابك إنت، مش هتكلم نفسك');
    }
    const existing = await this.chats
      .findOne({ participants: { $all: [userId, otherId], $size: 2 } })
      .sort({ lastMessageAt: -1 });
    if (existing) {
      const chat = await this.chats.findById(existing._id).populate('participants', 'name role').lean();
      return { chat: serializeChat(chat, { viewerId: userId }), created: false };
    }
    const created = await this.chats.create({
      participants: [new Types.ObjectId(userId), new Types.ObjectId(otherId)],
    });
    const chat = await this.chats.findById(created._id).populate('participants', 'name role').lean();
    return { chat: serializeChat(chat, { viewerId: userId }), created: true };
  }

  /** One chat per request: picking is final. */
  async ensureChatForDeal(request: any, offer: any) {
    const existing = await this.chats.findOne({ request: request._id });
    if (existing) return existing;
    return this.chats.create({
      participants: [request.buyer, offer.merchant],
      request: request._id,
      offer: offer._id,
    });
  }
}
