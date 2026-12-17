import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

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

  @Prop({ type: String, required: true, trim: true, maxlength: 2000 })
  body: string;

  createdAt?: Date;
}

export const SupportMessageSchema = SchemaFactory.createForClass(SupportMessage);
SupportMessageSchema.index({ user: 1, createdAt: -1 });
