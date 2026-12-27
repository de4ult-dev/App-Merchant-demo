import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import {
  Announcement,
  AnnouncementDocument,
} from './announcement.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { badRequest, notFound } from '../common/api-error';
import { NotificationsService } from '../notifications/notifications.service';
import { Inject } from '@nestjs/common';
import { STORAGE_SERVICE, StorageService } from '../storage/storage.interface';
import { assertAcceptedImage, toWebp } from '../storage/image';
import { DistributorService } from '../distributor/distributor.service';
import { CatalogService } from '../catalog/catalog.service';
import {
  CreateAnnouncementDto,
  FeedQueryDto,
  ListAnnouncementsQueryDto,
  UpdateAnnouncementDto,
} from './dto/announcement.dto';

type FeedPublisher = (audience: string, payload: { announcement: unknown }) => void;

export function audiencesFor(role: string): string[] {
  if (role === 'merchant') return ['all', 'merchants'];
  if (role === 'user') return ['all', 'users'];
  // Admins see the whole feed, which is what the dashboard needs.
  return ['all', 'merchants', 'users'];
}

/** Arabic or English, the app reads about 200 words a minute. */
function readMinutes(body: string): number {
  const words = String(body ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

function serialize(announcement: any, extras: Record<string, unknown> = {}) {
  return {
    id: String(announcement._id),
    title: announcement.title,
    body: announcement.body,
    category: announcement.category ?? 'market',
    coverKey: announcement.coverKey ?? null,
    readMinutes: readMinutes(announcement.body),
    models: (announcement.models ?? []).map((model: any) => String(model)),
    audience: announcement.audience,
    status: announcement.status,
    publishedAt: announcement.publishedAt ?? null,
    featured: Boolean(announcement.featured),
    createdAt: announcement.createdAt,
    updatedAt: announcement.updatedAt,
    ...extras,
  };
}

@Injectable()
export class FeedService {
  private publisher: FeedPublisher | null = null;

  constructor(
    @InjectModel(Announcement.name)
    private readonly announcements: Model<AnnouncementDocument>,
    private readonly notifications: NotificationsService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly distributor: DistributorService,
    private readonly catalog: CatalogService,
  ) {}

  /** A cover photo for an article, stored as WebP and readable by anyone signed in. */
  async uploadCover(adminId: string, buffer: Buffer, mimeType: string) {
    assertAcceptedImage(buffer, mimeType);
    const image = await toWebp(buffer, mimeType);
    const stored = await this.storage.put({ buffer: image.buffer, mimeType: image.mimeType, prefix: 'cover', ownerId: adminId });
    return { key: stored.key, url: this.storage.url(stored.key) };
  }

  setPublisher(publisher: FeedPublisher | null): void {
    this.publisher = publisher;
  }

  // --- admin side ---

  async create(adminId: string, dto: CreateAnnouncementDto) {
    const created = await this.announcements.create({
      title: dto.title.trim(),
      body: dto.body.trim(),
      audience: dto.audience ?? 'all',
      category: dto.category ?? 'market',
      coverKey: dto.coverKey ?? null,
      models: (dto.models ?? []).map((id) => new Types.ObjectId(id)),
      status: 'draft',
      createdBy: adminId,
      updatedBy: adminId,
    });
    return { announcement: serialize(created.toObject()) };
  }

  async update(adminId: string, id: string, dto: UpdateAnnouncementDto) {
    const fields: Record<string, unknown> = { updatedBy: adminId };
    if (dto.title !== undefined) fields.title = dto.title.trim();
    if (dto.body !== undefined) fields.body = dto.body.trim();
    if (dto.audience !== undefined) fields.audience = dto.audience;
    if (dto.category !== undefined) fields.category = dto.category;
    if (dto.coverKey !== undefined) fields.coverKey = dto.coverKey;
    if (dto.models !== undefined) fields.models = dto.models.map((id) => new Types.ObjectId(id));

    const updated = await this.announcements
      .findByIdAndUpdate(id, { $set: fields }, { new: true })
      .lean();
    if (!updated) throw notFound('ANNOUNCEMENT_NOT_FOUND', 'No announcement with this id');
    return { announcement: serialize(updated) };
  }

  /** Publishing is what puts it on the feed and pushes it to the open sockets. */
  async publish(adminId: string, id: string) {
    const announcement = await this.announcements.findById(id);
    if (!announcement) throw notFound('ANNOUNCEMENT_NOT_FOUND', 'No announcement with this id');

    const alreadyPublished = announcement.status === 'published';
    if (!alreadyPublished) {
      announcement.status = 'published';
      announcement.publishedAt = new Date();
      announcement.updatedBy = adminId as any;
      await announcement.save();
      this.publisher?.(announcement.audience, {
        announcement: serialize(announcement.toObject()),
      });
    }

    if (!alreadyPublished) {
      await this.notifications.newsPublished({
        announcementId: String(announcement._id),
        title: announcement.title,
        audience: announcement.audience,
      });
    }
    return { alreadyPublished, announcement: serialize(announcement.toObject()) };
  }

  /**
   * The admin's choice for the app's header. One at a time: featuring an announcement clears the
   * flag on every other, so the header always shows exactly the one he picked and never a second.
   */
  async feature(id: string) {
    const announcement = await this.announcements.findById(id);
    if (!announcement) throw notFound('ANNOUNCEMENT_NOT_FOUND', 'No announcement with this id');
    await this.announcements.updateMany({ _id: { $ne: announcement._id } }, { $set: { featured: false } });
    announcement.featured = true;
    await announcement.save();
    return { featured: true, id: String(announcement._id) };
  }

  async unfeature(id: string) {
    const announcement = await this.announcements.findById(id);
    if (!announcement) throw notFound('ANNOUNCEMENT_NOT_FOUND', 'No announcement with this id');
    announcement.featured = false;
    await announcement.save();
    return { featured: false, id: String(announcement._id) };
  }

  async remove(id: string) {
    const removed = await this.announcements.findByIdAndDelete(id);
    if (!removed) throw notFound('ANNOUNCEMENT_NOT_FOUND', 'No announcement with this id');
    return { deleted: true, id };
  }

  async listForAdmin(query: ListAnnouncementsQueryDto) {
    const status = query.status ?? 'all';
    const filter: Record<string, unknown> = {};
    if (status !== 'all') filter.status = status;
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [rows, total] = await Promise.all([
      this.announcements
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.announcements.countDocuments(filter),
    ]);

    return { count: rows.length, total, page, limit, announcements: rows.map((row: any) => serialize(row)) };
  }

  // --- reader side ---

  async feed(user: AuthUser, query: FeedQueryDto) {
    const filter: Record<string, unknown> = {
      status: 'published',
      audience: { $in: audiencesFor(user.role) },
    };
    if (query.category && query.category !== 'all') filter.category = query.category;

    if (query.before) {
      const cursor = await this.announcements
        .findOne({ _id: query.before, ...filter })
        .lean();
      if (!cursor) {
        throw badRequest('INVALID_CURSOR', 'The before cursor is not an announcement in your feed');
      }
      filter.$or = [
        { publishedAt: { $lt: (cursor as any).publishedAt } },
        { publishedAt: (cursor as any).publishedAt, _id: { $lt: cursor._id } },
      ];
    }

    const limit = query.limit ?? 20;
    const rows = await this.announcements
      .find(filter)
      .sort({ featured: -1, publishedAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    return { count: page.length, hasMore, announcements: await this.withExtras(page) };
  }

  /**
   * The article's cover link and the model cards under it, with the market low for each
   * model. Screen 09 shows the models with prices; screen 08 shows the cover.
   */
  private async withExtras(announcements: any[]) {
    const modelIds = [
      ...new Set(announcements.flatMap((item) => (item.models ?? []).map((model: any) => String(model)))),
    ];
    const [lows, briefs] = await Promise.all([
      this.distributor.marketLowsFor(modelIds),
      Promise.all(modelIds.map((id) => this.catalog.getOne(id).catch(() => null))),
    ]);
    const byId = new Map<string, any>();
    for (const brief of briefs) {
      const doc = (brief as any)?.phoneModel;
      if (doc?.id) byId.set(String(doc.id), doc);
    }

    return announcements.map((item) =>
      serialize(item, {
        coverUrl: item.coverKey ? this.storage.url(item.coverKey) : null,
        models: (item.models ?? []).map((model: any) => {
          const id = String(model);
          const low = lows.get(id) ?? null;
          const doc = byId.get(id) ?? null;
          return {
            id,
            brand: doc?.brand ?? null,
            model: doc?.model ?? null,
            lowestSellingPrice: low ? low.low : null,
            currency: low ? low.currency : null,
          };
        }),
      }),
    );
  }

  async getOne(user: AuthUser, id: string) {
    const announcement = await this.announcements
      .findOne({ _id: id, status: 'published', audience: { $in: audiencesFor(user.role) } })
      .lean();
    if (!announcement) {
      throw notFound('ANNOUNCEMENT_NOT_FOUND', 'No announcement with this id');
    }
    const [one] = await this.withExtras([announcement]);
    return { announcement: one };
  }
}
