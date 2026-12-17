import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ChatDocument = HydratedDocument<Chat>;

/** A private 1:1 chat between the buyer of a request and the merchant whose offer won. */
@Schema({ timestamps: true, collection: 'chats' })
export class Chat {
  @Prop({
    type: [{ type: SchemaTypes.ObjectId, ref: 'User' }],
    required: true,
    validate: {
      validator: (value: unknown[]) => Array.isArray(value) && value.length === 2,
      message: 'a chat needs exactly two participants',
    },
  })
  participants: Types.ObjectId[];

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PhoneRequest', required: true, unique: true })
  request: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Offer', required: true })
  offer: Types.ObjectId;

  /** Set when the chat was opened from a market post (the design's "كلّمه"). */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'MarketPost', default: null, index: true })
  post: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  lastMessageAt: Date | null;

  @Prop({ type: String, maxlength: 160, default: null })
  lastMessagePreview: string | null;
}

export const ChatSchema = SchemaFactory.createForClass(Chat);
ChatSchema.index({ participants: 1, lastMessageAt: -1 });
