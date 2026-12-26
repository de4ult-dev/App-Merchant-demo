import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type OtpCodeDocument = HydratedDocument<OtpCode>;

/** A one-time login code. Only the hash is stored; rows are removed a day after sending. */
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
// Kept for a day after sending, so the daily limit can count them; expiresAt still ends each code.
OtpCodeSchema.index({ createdAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });
OtpCodeSchema.index({ mobile: 1, createdAt: -1 });
