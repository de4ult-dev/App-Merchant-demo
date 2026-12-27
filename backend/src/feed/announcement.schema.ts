import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export const ANNOUNCEMENT_AUDIENCES = ['all', 'merchants', 'users'] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];

export const ANNOUNCEMENT_CATEGORIES = ['releases', 'market', 'rules', 'tips'] as const;
export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORIES)[number];

export const ANNOUNCEMENT_STATUSES = ['draft', 'published'] as const;
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];

export type AnnouncementDocument = HydratedDocument<Announcement>;

/** The admin feed: what the platform tells merchants and buyers. */
@Schema({ timestamps: true, collection: 'announcements' })
export class Announcement {
  @Prop({ type: String, required: true, trim: true, maxlength: 120 })
  title: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 5000 })
  body: string;

  /** The tabs on screen 08: إطلاقات، السوق، قوانين، نصائح. */
  @Prop({ type: String, enum: ANNOUNCEMENT_CATEGORIES, default: 'market', index: true })
  category: AnnouncementCategory;

  /** Storage key for the cover image the cards show. */
  @Prop({ type: String, default: null, maxlength: 300 })
  coverKey: string | null;

  /** The "موديلات في الخبر" block on screen 09. */
  @Prop({ type: [{ type: SchemaTypes.ObjectId, ref: 'PhoneModel' }], default: [] })
  models: Types.ObjectId[];

  @Prop({ type: String, enum: ANNOUNCEMENT_AUDIENCES, default: 'all', index: true })
  audience: AnnouncementAudience;

  @Prop({ type: String, enum: ANNOUNCEMENT_STATUSES, default: 'draft', index: true })
  status: AnnouncementStatus;

  @Prop({ type: Date, default: null })
  publishedAt: Date | null;

  /**
   * The one the app shows in its header, chosen by the admin. One at a time; when nothing is
   * featured the feed keeps its own order and the newest is simply first.
   */
  @Prop({ type: Boolean, default: false, index: true })
  featured: boolean;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', default: null })
  createdBy: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', default: null })
  updatedBy: Types.ObjectId | null;
}

export const AnnouncementSchema = SchemaFactory.createForClass(Announcement);
AnnouncementSchema.index({ status: 1, publishedAt: -1 });
