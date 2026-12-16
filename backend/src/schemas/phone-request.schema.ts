import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

import { CONDITIONS, PhoneCondition, REQUEST_STATUSES, RequestStatus } from '../common/constants';

export type PhoneRequestDocument = HydratedDocument<PhoneRequest>;

/**
 * A buyer's request for a phone. Every product field is optional: a missing field
 * means "open" (any brand / any storage / any condition).
 */
@Schema({ timestamps: true, collection: 'phone_requests' })
export class PhoneRequest {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  buyer: Types.ObjectId;

  @Prop({ type: String, trim: true, maxlength: 60, default: null })
  brand: string | null;

  @Prop({ type: String, trim: true, maxlength: 60, default: null })
  model: string | null;

  @Prop({ type: String, trim: true, maxlength: 20, default: null })
  storage: string | null;

  @Prop({ type: String, enum: [...CONDITIONS, null], default: null })
  condition: PhoneCondition | null;

  @Prop({ type: Number, default: 1, min: 1, max: 1000 })
  quantity: number;

  /** Guidance for merchants, not a binding budget. */
  @Prop({ type: Number, default: null, min: 0 })
  priceHint: number | null;

  @Prop({ type: String, trim: true, uppercase: true, default: 'EGP', maxlength: 3 })
  currency: string;

  @Prop({ type: String, trim: true, maxlength: 2000, default: null })
  notes: string | null;

  @Prop({ type: String, enum: REQUEST_STATUSES, default: 'open', index: true })
  status: RequestStatus;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Offer', default: null })
  winningOffer: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  closedAt: Date | null;

  @Prop({ type: Date, default: null })
  cancelledAt: Date | null;
}

export const PhoneRequestSchema = SchemaFactory.createForClass(PhoneRequest);
PhoneRequestSchema.index({ status: 1, createdAt: -1 });
PhoneRequestSchema.index({ buyer: 1, createdAt: -1 });
