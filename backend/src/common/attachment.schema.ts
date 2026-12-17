import { Prop, Schema } from '@nestjs/mongoose';

export const MAX_MESSAGE_ATTACHMENTS = 4;

/** One image on a message. The database keeps the storage key; the API adds a URL. */
@Schema({ _id: false })
export class MessageAttachment {
  @Prop({ type: String, required: true })
  key: string;

  @Prop({ type: String, required: true })
  mimeType: string;

  @Prop({ type: Number, required: true, min: 0 })
  size: number;
}

export function serializeAttachments(
  attachments: any[] | undefined,
  urlFor: (key: string) => string,
) {
  return (attachments ?? []).map((attachment) => ({
    key: attachment.key,
    url: urlFor(attachment.key),
    mimeType: attachment.mimeType,
    size: attachment.size,
    kind: String(attachment.mimeType ?? '').startsWith('audio/') ? 'audio' : 'image',
  }));
}
