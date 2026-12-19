import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { MessageAttachment } from '../common/attachment.schema';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type MessageDocument = HydratedDocument<Message>;

@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: 'messages' })
export class Message {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Chat', required: true, index: true })
  chat: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  sender: Types.ObjectId;

  /** Empty when the message carries only images. */
  @Prop({ type: String, trim: true, maxlength: 2000, default: '' })
  body: string;

  @Prop({ type: [MessageAttachment], default: [] })
  attachments: MessageAttachment[];

  /** The message this one answers, when the sender swiped it. Null for a plain message. */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Message', default: null })
  replyTo: Types.ObjectId | null;

  createdAt?: Date;
}

export const MessageSchema = SchemaFactory.createForClass(Message);
MessageSchema.index({ chat: 1, createdAt: -1 });
