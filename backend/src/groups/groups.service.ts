import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { GroupMessage, GroupMessageDocument } from './group-message.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { PresenceService } from '../presence/presence.service';
import { badRequest, forbidden, notFound } from '../common/api-error';
import { serializeReply, userBrief } from '../common/serializers';
import { MAX_MESSAGE_ATTACHMENTS, serializeAttachments } from '../common/attachment.schema';
import { KEY_SHAPE } from '../storage/file-key';
import { STORAGE_SERVICE, StorageService } from '../storage/storage.interface';

export const MERCHANT_GROUP = 'merchant_group';

type GroupPublisher = (groupId: string, payload: { message: unknown }) => void;

function serializeGroupMessage(message: any, urlFor: (key: string) => string) {
  return {
    id: String(message._id),
    group: message.group,
    sender: userBrief(message.sender),
    body: message.body ?? '',
    attachments: serializeAttachments(message.attachments, urlFor),
    replyTo: serializeReply(message.replyTo),
    createdAt: message.createdAt,
  };
}

/**
 * The global merchant group: one shared room for every approved merchant. Merchants
 * read and post; admins may read it to moderate, and cannot post in it.
 */
@Injectable()
export class GroupsService {
  private publisher: GroupPublisher | null = null;

  constructor(
    @InjectModel(GroupMessage.name)
    private readonly messages: Model<GroupMessageDocument>,
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly presenceService: PresenceService,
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

  /** Write access: approved merchants only, so an admin cannot speak as a merchant. */
  async assertCanPost(user: AuthUser): Promise<void> {
    await this.assertCanRead(user);
    if (user.role !== 'merchant') {
      throw forbidden(
        'FORBIDDEN_ROLE',
        'Only an approved merchant can post in the merchant group',
      );
    }
  }

  async overview(user: AuthUser) {
    await this.assertCanRead(user);
    const [memberCount, messageCount, last] = await Promise.all([
      this.profiles.countDocuments({ status: 'approved' }),
      this.messages.countDocuments({ group: MERCHANT_GROUP }),
      this.messages
        .findOne({ group: MERCHANT_GROUP })
        .sort({ createdAt: -1 })
        .populate('sender', 'name role')
        .lean(),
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
        canPost: user.role === 'merchant',
      },
    };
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

    const filter: Record<string, unknown> = { group: MERCHANT_GROUP };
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
    return payload;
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
