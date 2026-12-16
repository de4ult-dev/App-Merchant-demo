import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type OtpCodeDocument = HydratedDocument<OtpCode>;

/**
 * A one-time login code. Only the hash is stored, and the record dies with the code:
 * a TTL index cleans expired rows up. In a Redis-backed build this collection becomes
 * a key with a TTL and nothing else changes.
 */
@Schema({ timestamps: true, collection: 'otp_codes' })
export class OtpCode {
  @Prop({ type: String, required: true, index: true })
  mobile: string;

  @Prop({ type: String, required: true })
  codeHash: string;

  @Prop({ type: Date, required: true })
  expiresAt: Date;

  @Prop({ type: Number, default: 0 })
  attempts: number;

  @Prop({ type: Date, default: null })
  consumedAt: Date | null;
}

export const OtpCodeSchema = SchemaFactory.createForClass(OtpCode);
OtpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
