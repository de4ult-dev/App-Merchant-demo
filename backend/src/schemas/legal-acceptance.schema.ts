import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type LegalAcceptanceDocument = HydratedDocument<LegalAcceptance>;

/** Which version of the market rules this merchant said yes to, and when. */
@Schema({ timestamps: true, collection: 'legal_acceptances' })
export class LegalAcceptance {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  user: Types.ObjectId;

  @Prop({ type: String, required: true, maxlength: 40 })
  document: string;

  @Prop({ type: String, required: true, maxlength: 20 })
  version: string;

  @Prop({ type: Date, default: () => new Date() })
  acceptedAt: Date;
}

export const LegalAcceptanceSchema = SchemaFactory.createForClass(LegalAcceptance);
LegalAcceptanceSchema.index({ user: 1, document: 1 }, { unique: true });
