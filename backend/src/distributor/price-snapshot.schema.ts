import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type PriceSnapshotDocument = HydratedDocument<PriceSnapshot>;

/**
 * Every price a distributor has ever set, kept as it was at the moment it changed.
 * DistributorPrice still holds the current number; this is the history behind it,
 * which is what screens 01, 02 and 18 read: today against yesterday, the deltas,
 * the up/down counters, and the "اتغيّر النهارده" feed.
 *
 * A row is written only when the number actually changes, so re-saving the same
 * price does not look like a price move.
 */
@Schema({ timestamps: true, collection: 'price_history' })
export class PriceSnapshot {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'PhoneModel', required: true, index: true })
  phoneModel: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  distributor: Types.ObjectId;

  /** The variant this move belongs to; null for a model-level price. */
  @Prop({ type: String, trim: true, maxlength: 30, default: null })
  colour: string | null;

  @Prop({ type: Number, default: null, min: 1, max: 4096 })
  storageGb: number | null;

  /** The price after the change. */
  @Prop({ type: Number, required: true, min: 0 })
  price: number;

  /** The price before the change; null when this was the distributor's first price. */
  @Prop({ type: Number, default: null, min: 0 })
  previousPrice: number | null;

  @Prop({ type: String, trim: true, uppercase: true, default: 'EGP', maxlength: 3 })
  currency: string;

  @Prop({ type: Date, default: () => new Date(), index: true })
  recordedAt: Date;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', default: null })
  changedBy: Types.ObjectId | null;
}

export const PriceSnapshotSchema = SchemaFactory.createForClass(PriceSnapshot);
PriceSnapshotSchema.index({ phoneModel: 1, recordedAt: -1 });
PriceSnapshotSchema.index({ distributor: 1, phoneModel: 1, recordedAt: -1 });
PriceSnapshotSchema.index({ recordedAt: -1 });
PriceSnapshotSchema.index({ distributor: 1, recordedAt: -1 });
