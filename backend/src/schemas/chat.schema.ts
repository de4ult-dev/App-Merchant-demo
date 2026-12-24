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

  /**
   * Absent on a chat opened from a market post, before any deal exists.
   *
   * Not `default: null`: the unique index below is sparse, and a sparse index still
   * stores a field that is present with a null value. With a null default every chat
   * without a request wrote the same indexed null, so the second post chat in the
   * whole database failed with DUPLICATE_KEY. Leaving the field out keeps it unindexed.
   */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'PhoneRequest' })
  request?: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Offer' })
  offer?: Types.ObjectId | null;

  /** Set when the chat was opened from a market post (the design's "كلّمه"). */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'MarketPost', default: null, index: true })
  post: Types.ObjectId | null;

  /**
   * 'support' marks the merchant's thread with the platform. It lives in the chat list like any
   * other conversation - same pin, mute, delete and unread - while the support screen keeps its
   * own store for the same words. Absent on an ordinary merchant-to-merchant chat.
   */
  @Prop({ type: String, enum: ['support'], default: null })
  kind: 'support' | null;

  @Prop({ type: Date, default: null })
  lastMessageAt: Date | null;

  @Prop({ type: String, maxlength: 160, default: null })
  lastMessagePreview: string | null;

  /**
   * Who has taken this chat off their own list. Deleting a chat is his side only: the other
   * person keeps their copy, their unread and their history. A new message in the chat pulls
   * every participant back out, so a thread that comes back to life reappears for both.
   */
  @Prop({ type: [{ type: SchemaTypes.ObjectId, ref: 'User' }], default: [] })
  hiddenFor: Types.ObjectId[];

  /** Pinned chats sit at the top of his list, in the order they were pinned. */
  @Prop({ type: [{ type: SchemaTypes.ObjectId, ref: 'User' }], default: [] })
  pinnedBy: Types.ObjectId[];

  /**
   * Muted chats say nothing: no notification row is written for them when the other side
   * writes. The message still arrives in the thread; only the alert is suppressed.
   */
  @Prop({ type: [{ type: SchemaTypes.ObjectId, ref: 'User' }], default: [] })
  mutedBy: Types.ObjectId[];
}

export const ChatSchema = SchemaFactory.createForClass(Chat);
ChatSchema.index({ participants: 1, lastMessageAt: -1 });
// One support thread per person.
ChatSchema.index({ participants: 1, kind: 1 });
// One chat per request, and only for chats that have one.
ChatSchema.index({ request: 1 }, { unique: true, sparse: true });
// One chat per person per post, so "كلّمه" twice opens the same thread.
ChatSchema.index({ post: 1, participants: 1 }, { sparse: true });
