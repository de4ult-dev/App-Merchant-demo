import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  Announcement,
  AnnouncementDocument,
} from './announcement.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { badRequest, notFound } from '../common/api-error';
import { NotificationsService } from '../notifications/notifications.service';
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

function serialize(announcement: any) {
  return {
    id: String(announcement._id),
    title: announcement.title,
    body: announcement.body,
    audience: announcement.audience,
    status: announcement.status,
    publishedAt: announcement.publishedAt ?? null,
    createdAt: announcement.createdAt,
    updatedAt: announcement.updatedAt,
  };
}

@Injectable()
export class FeedService {
  private publisher: FeedPublisher | null = null;

  constructor(
    @InjectModel(Announcement.name)
    private readonly announcements: Model<AnnouncementDocument>,
    private readonly notifications: NotificationsService,
  ) {}

  setPublisher(publisher: FeedPublisher | null): void {
    this.publisher = publisher;
  }

  // --- admin side ---

  async create(adminId: string, dto: CreateAnnouncementDto) {
    const created = await this.announcements.create({
      title: dto.title.trim(),
      body: dto.body.trim(),
      audience: dto.audience ?? 'all',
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

    return { count: rows.length, total, page, limit, announcements: rows.map(serialize) };
  }

  // --- reader side ---

  async feed(user: AuthUser, query: FeedQueryDto) {
    const filter: Record<string, unknown> = {
      status: 'published',
      audience: { $in: audiencesFor(user.role) },
    };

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
      .sort({ publishedAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    return { count: page.length, hasMore, announcements: page.map(serialize) };
  }

  async getOne(user: AuthUser, id: string) {
    const announcement = await this.announcements
      .findOne({ _id: id, status: 'published', audience: { $in: audiencesFor(user.role) } })
      .lean();
    if (!announcement) {
      throw notFound('ANNOUNCEMENT_NOT_FOUND', 'No announcement with this id');
    }
    return { announcement: serialize(announcement) };
  }
}
