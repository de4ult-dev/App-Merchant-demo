import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export const NOTIFICATION_TYPES = [
  'price_change',
  'chat_reply',
  'offer_on_request',
  'news',
  'account_status',
  'mention',
  'support_reply',
  'daily_digest',
  'market_post',
  'group_message',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_CATEGORIES = [
  'prices',
  'messages',
  'offers',
  'news',
  'account',
  'mentions',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export type NotificationDocument = HydratedDocument<Notification>;

/**
 * One thing worth telling a merchant about, screen 19. The row is stored whether or
 * not it is pushed: quiet hours and a switched-off category stop the socket push, they
 * never hide the item from the list.
 */
@Schema({ timestamps: true, collection: 'notifications' })
export class Notification {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  recipient: Types.ObjectId;

  @Prop({ type: String, enum: NOTIFICATION_TYPES, required: true })
  type: NotificationType;

  @Prop({ type: String, enum: NOTIFICATION_CATEGORIES, required: true, index: true })
  category: NotificationCategory;

  /**
   * True for what matters to him: any new offer, a model or brand he follows, a request he owns, an
   * answer to him, a chat he pinned. The phone plays the important sound for these and its own
   * default for the rest; it is decided here because only the server knows what he follows.
   */
  @Prop({ type: Boolean, default: false })
  followed: boolean;

  /** Egyptian Arabic, ready to render. */
  @Prop({ type: String, required: true, trim: true, maxlength: 200 })
  title: string;

  @Prop({ type: String, default: '', trim: true, maxlength: 500 })
  body: string;

  /** What the row points at: phoneModelId, offerId, chatId, announcementId, delta. */
  @Prop({ type: SchemaTypes.Mixed, default: {} })
  data: Record<string, unknown>;

  @Prop({ type: Date, default: null, index: true })
  readAt: Date | null;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ recipient: 1, createdAt: -1 });
NotificationSchema.index({ recipient: 1, category: 1, readAt: 1 });
