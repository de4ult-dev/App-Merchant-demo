import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

import { CONDITIONS, OFFER_STATUSES, OfferStatus, PhoneCondition } from '../common/constants';

export type OfferDocument = HydratedDocument<Offer>;

@Schema({ timestamps: true, collection: 'offers' })
export class Offer {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'PhoneRequest', required: true, index: true })
  request: Types.ObjectId;

  /** The merchant behind the offer. Never serialised for anyone but the owner and admins. */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  merchant: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 0 })
  price: number;

  @Prop({ type: String, trim: true, uppercase: true, default: 'EGP', maxlength: 3 })
  currency: string;

  @Prop({ type: String, enum: CONDITIONS, default: 'new' })
  condition: PhoneCondition;

  @Prop({ type: String, trim: true, maxlength: 60, default: null })
  warranty: string | null;

  @Prop({ type: Number, default: null, min: 0, max: 365 })
  deliveryTimeDays: number | null;

  @Prop({ type: String, trim: true, maxlength: 1000, default: null })
  notes: string | null;

  @Prop({ type: String, enum: OFFER_STATUSES, default: 'active', index: true })
  status: OfferStatus;

  /**
   * Stable public name inside its request, e.g. "Merchant #2". Kept on the offer so
   * the anonymous list never has to load the merchant document.
   */
  @Prop({ type: String, required: true })
  merchantAlias: string;

  @Prop({ type: Date, default: null })
  pickedAt: Date | null;
}

export const OfferSchema = SchemaFactory.createForClass(Offer);
OfferSchema.index({ request: 1, merchant: 1 }, { unique: true });
OfferSchema.index({ request: 1, price: 1 });
