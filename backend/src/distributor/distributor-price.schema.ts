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
DistributorPriceSchema.index({ distributor: 1, phoneModel: 1 }, { unique: true });
DistributorPriceSchema.index({ phoneModel: 1, sellingPrice: 1 });
