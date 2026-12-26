import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type DistributorPriceDocument = HydratedDocument<DistributorPrice>;

/**
 * One distributor's selling price for one phone model: what the distributor sells at, not
 * a wholesale price. The distributor dashboard reads and writes these; the app reads them
 * as the market price. The Excel import will write here through the same service.
 */
@Schema({ timestamps: true, collection: 'distributor_prices' })
export class DistributorPrice {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  distributor: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PhoneModel', required: true, index: true })
  phoneModel: Types.ObjectId;

  /** Null on a model-level price, which is how every row written before variants looks. */
  @Prop({ type: String, trim: true, maxlength: 30, default: null })
  colour: string | null;

  @Prop({ type: Number, default: null, min: 1, max: 4096 })
  storageGb: number | null;

  @Prop({ type: Number, required: true, min: 0 })
  sellingPrice: number;

  @Prop({ type: String, trim: true, uppercase: true, default: 'EGP', maxlength: 3 })
  currency: string;

  @Prop({ type: String, trim: true, maxlength: 300, default: null })
  note: string | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', default: null })
  updatedBy: Types.ObjectId | null;
}

export const DistributorPriceSchema = SchemaFactory.createForClass(DistributorPrice);
// One price per distributor per model per variant. Rows written before variants have
// null colour and storage, and there is still only ever one of those per distributor.
DistributorPriceSchema.index(
  { distributor: 1, phoneModel: 1, colour: 1, storageGb: 1 },
  { unique: true },
);
DistributorPriceSchema.index({ phoneModel: 1, sellingPrice: 1 });
DistributorPriceSchema.index({ distributor: 1, updatedAt: -1 });
