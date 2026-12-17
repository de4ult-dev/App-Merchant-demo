import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { SavedItem, SavedItemDocument, SavedKind } from '../schemas/saved-item.schema';
import { Offer, OfferDocument } from '../schemas/offer.schema';
import { PhoneRequest, PhoneRequestDocument } from '../schemas/phone-request.schema';
import { Announcement, AnnouncementDocument } from '../feed/announcement.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { badRequest, notFound } from '../common/api-error';
import { serializeOffer } from '../common/serializers';
import { audiencesFor } from '../feed/feed.service';
import { SavedQueryDto } from './dto/saved.dto';

function serializeAnnouncement(announcement: any) {
  return {
    id: String(announcement._id),
    title: announcement.title,
    body: announcement.body,
    audience: announcement.audience,
    publishedAt: announcement.publishedAt ?? null,
    createdAt: announcement.createdAt,
  };
}

function assertKind(kind: string): SavedKind {
  if (kind !== 'offer' && kind !== 'announcement') {
    throw badRequest('SAVED_KIND_INVALID', 'النوع لازم يكون offer أو announcement');
  }
  return kind;
}

/**
 * The saved list. Two kinds of item in one list, per merchant, with the underlying
 * offer or announcement resolved on read so a closed offer or an unpublished
 * announcement shows as unavailable rather than silently disappearing.
 */
@Injectable()
export class SavedService {
  constructor(
    @InjectModel(SavedItem.name) private readonly saved: Model<SavedItemDocument>,
    @InjectModel(Offer.name) private readonly offers: Model<OfferDocument>,
    @InjectModel(PhoneRequest.name) private readonly requests: Model<PhoneRequestDocument>,
    @InjectModel(Announcement.name) private readonly announcements: Model<AnnouncementDocument>,
  ) {}

  /** Saving twice keeps one row, so the app can call it on every tap. */
  async save(user: AuthUser, rawKind: string, targetId: string) {
    const kind = assertKind(rawKind);
    await this.assertTargetVisible(user, kind, targetId);

    await this.saved.updateOne(
      { merchant: user.id, kind, target: new Types.ObjectId(targetId) },
      { $setOnInsert: { merchant: user.id, kind, target: new Types.ObjectId(targetId) } },
      { upsert: true },
    );
    return { saved: true, kind, id: targetId };
  }

  /** Removing something that is not saved succeeds, so the toggle never sticks. */
  async unsave(user: AuthUser, rawKind: string, targetId: string) {
    const kind = assertKind(rawKind);
    await this.saved.deleteOne({
      merchant: user.id,
      kind,
      target: new Types.ObjectId(targetId),
    });
    return { saved: false, kind, id: targetId };
  }

  async list(user: AuthUser, query: SavedQueryDto) {
    const kind = query.kind && query.kind !== 'all' ? assertKind(query.kind) : null;
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: Record<string, unknown> = { merchant: user.id };
    if (kind) filter.kind = kind;

    const [total, rows, grouped] = await Promise.all([
      this.saved.countDocuments(filter),
      this.saved
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.saved.aggregate([
        { $match: { merchant: new Types.ObjectId(user.id) } },
        { $group: { _id: '$kind', count: { $sum: 1 } } },
      ]),
    ]);

    const counts: Record<string, number> = { offer: 0, announcement: 0 };
    for (const row of grouped) counts[String(row._id)] = row.count;

    const items = await this.resolve(user, rows as any[]);
    return { items, page, limit, total, counts };
  }

  /** Just the ids, so a screen full of offers or articles can mark its bookmarks. */
  async ids(user: AuthUser) {
    const rows = await this.saved.find({ merchant: user.id }).select('kind target').lean();
    const offers: string[] = [];
    const announcements: string[] = [];
    for (const row of rows as any[]) {
      if (row.kind === 'offer') offers.push(String(row.target));
      else announcements.push(String(row.target));
    }
    return { offers, announcements };
  }

  private async resolve(user: AuthUser, rows: any[]) {
    const offerIds = rows.filter((r) => r.kind === 'offer').map((r) => r.target);
    const announcementIds = rows
      .filter((r) => r.kind === 'announcement')
      .map((r) => r.target);

    const [offers, announcements] = await Promise.all([
      offerIds.length
        ? this.offers.find({ _id: { $in: offerIds } }).lean()
        : Promise.resolve([] as any[]),
      announcementIds.length
        ? this.announcements.find({ _id: { $in: announcementIds } }).lean()
        : Promise.resolve([] as any[]),
    ]);

    const requestIds = (offers as any[]).map((offer) => offer.request);
    const requests = requestIds.length
      ? await this.requests.find({ _id: { $in: requestIds } }).lean()
      : [];

    const offerById = new Map((offers as any[]).map((offer) => [String(offer._id), offer]));
    const announcementById = new Map(
      (announcements as any[]).map((announcement) => [String(announcement._id), announcement]),
    );
    const requestById = new Map((requests as any[]).map((request) => [String(request._id), request]));

    return rows.map((row) => {
      const savedAt = row.createdAt ?? null;
      if (row.kind === 'offer') {
        const offer = offerById.get(String(row.target));
        if (!offer) {
          return {
            kind: 'offer',
            savedAt,
            available: false,
            unavailableReason: 'removed',
            offer: null,
            request: null,
          };
        }
        const request = requestById.get(String(offer.request)) ?? null;
        // An offer is only worth coming back to while it can still be picked.
        const available = offer.status === 'active' && (!request || request.status === 'open');
        return {
          kind: 'offer',
          savedAt,
          available,
          unavailableReason: available ? null : 'closed',
          // The merchant behind an offer stays anonymous here, exactly as on the
          // request's offer list: the design's seller name waits for the market post.
          offer: serializeOffer(offer, { viewerId: user.id }),
          request: request
            ? {
                id: String(request._id),
                brand: request.brand ?? null,
                model: request.model ?? null,
                storage: request.storage ?? null,
                condition: request.condition ?? null,
                quantity: request.quantity ?? 1,
                status: request.status,
              }
            : null,
        };
      }

      const announcement = announcementById.get(String(row.target));
      if (!announcement) {
        return {
          kind: 'announcement',
          savedAt,
          available: false,
          unavailableReason: 'removed',
          announcement: null,
        };
      }
      const visible =
        announcement.status === 'published' &&
        audiencesFor(user.role).includes(announcement.audience);
      return {
        kind: 'announcement',
        savedAt,
        available: visible,
        unavailableReason: visible ? null : 'unpublished',
        announcement: serializeAnnouncement(announcement),
      };
    });
  }

  /** A saved row may only point at something the saver could already see. */
  private async assertTargetVisible(user: AuthUser, kind: SavedKind, targetId: string) {
    if (kind === 'offer') {
      const offer = await this.offers.findById(targetId).lean();
      if (!offer) throw notFound('OFFER_NOT_FOUND', 'مفيش عرض بالرقم ده');
      return;
    }
    const announcement = await this.announcements.findById(targetId).lean();
    if (
      !announcement ||
      announcement.status !== 'published' ||
      !audiencesFor(user.role).includes(announcement.audience)
    ) {
      throw notFound('ANNOUNCEMENT_NOT_FOUND', 'مفيش خبر بالرقم ده');
    }
  }
}
