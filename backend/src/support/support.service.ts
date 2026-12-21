import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { SupportMessage, SupportMessageDocument } from '../schemas/support-message.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { notFound } from '../common/api-error';
import { NotificationsService } from '../notifications/notifications.service';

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
    private readonly notifications: NotificationsService,
  ) {}

  async send(user: AuthUser, body: string) {
    const message = await this.messages.create({
      user: new Types.ObjectId(user.id),
      from: 'merchant',
      body: body.trim(),
    });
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

    await this.notifications.notify({
      recipient: userId,
      type: 'support_reply',
      title: 'الدعم رد عليك',
      body: body.trim().slice(0, 120),
      data: { support: true },
    });

    return { message: serialize(message.toObject()) };
  }
}
