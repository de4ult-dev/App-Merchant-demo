import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ChatReadDocument = HydratedDocument<ChatRead>;

/**
 * How far one participant has read one chat. Screen 06 shows a count per chat and a
 * total in the tab, so the read position has to be stored per person, not on the chat.
 */
@Schema({ timestamps: true, collection: 'chat_reads' })
export class ChatRead {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Chat', required: true, index: true })
  chat: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  user: Types.ObjectId;

  @Prop({ type: Date, default: () => new Date() })
  lastReadAt: Date;
}

export const ChatReadSchema = SchemaFactory.createForClass(ChatRead);
ChatReadSchema.index({ chat: 1, user: 1 }, { unique: true });
