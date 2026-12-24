import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { MessageAttachment } from '../common/attachment.schema';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type GroupMessageDocument = HydratedDocument<GroupMessage>;

/** A message in a shared room, such as the global merchant group. */
@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: 'group_messages' })
export class GroupMessage {
  @Prop({ type: String, required: true, index: true })
  group: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  sender: Types.ObjectId;

  /** Empty when the message carries only images. */
  @Prop({ type: String, trim: true, maxlength: 2000, default: '' })
  body: string;

  @Prop({ type: [MessageAttachment], default: [] })
  attachments: MessageAttachment[];

  /** The room message this one answers, when the sender swiped it. */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'GroupMessage', default: null })
  replyTo: Types.ObjectId | null;

  /** Removed by its sender: gone for everyone in the room, with a marker left in its place. */
  @Prop({ type: Boolean, default: false })
  deletedForEveryone: boolean;

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;

  /** Who has hidden this message from their own view of the room. Someone else's message can
   *  only ever be hidden for the person doing it; it stays for everyone else. */
  @Prop({ type: [{ type: SchemaTypes.ObjectId, ref: 'User' }], default: [] })
  deletedFor: Types.ObjectId[];

  createdAt?: Date;
}

export const GroupMessageSchema = SchemaFactory.createForClass(GroupMessage);
GroupMessageSchema.index({ group: 1, createdAt: -1 });
