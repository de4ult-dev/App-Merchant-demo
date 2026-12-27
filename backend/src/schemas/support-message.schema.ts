import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

import { MessageAttachment } from '../common/attachment.schema';

export const SUPPORT_SENDERS = ['merchant', 'support'] as const;
export type SupportSender = (typeof SUPPORT_SENDERS)[number];

export type SupportMessageDocument = HydratedDocument<SupportMessage>;

/**
 * One thread per merchant with the platform, screen 30. It is not a merchant-to-merchant
 * chat: the other side is the support team, so the two never mix in the chat list.
 */
@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: 'support_messages' })
export class SupportMessage {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  user: Types.ObjectId;

  @Prop({ type: String, enum: SUPPORT_SENDERS, required: true })
  from: SupportSender;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', default: null })
  author: Types.ObjectId | null;

  /** Empty when the message carries only a file, and empty again once it is deleted. */
  @Prop({ type: String, trim: true, maxlength: 2000, default: '' })
  body: string;

  /** Images and voice notes sent with this message, the same shape a chat message carries. */
  @Prop({ type: [MessageAttachment], default: [] })
  attachments: MessageAttachment[];

  /** The message this one answers, when either side quoted one. */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'SupportMessage', default: null })
  replyTo: Types.ObjectId | null;

  /** Removed by the admin who wrote it: a marker keeps its place, for both sides. */
  @Prop({ type: Boolean, default: false })
  deletedForEveryone: boolean;

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;

  /**
   * The copy of this message in the merchant's chat list. The support screen and Messages read
   * different collections, so this is the only thread between them: without it a delete here
   * could not reach the copy the merchant is looking at.
   */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Message', default: null })
  chatMessage: Types.ObjectId | null;

  createdAt?: Date;
}

export const SupportMessageSchema = SchemaFactory.createForClass(SupportMessage);
SupportMessageSchema.index({ user: 1, createdAt: -1 });
