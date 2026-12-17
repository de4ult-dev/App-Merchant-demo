import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ModelFollowDocument = HydratedDocument<ModelFollow>;
export type BrandFollowDocument = HydratedDocument<BrandFollow>;

/**
 * A merchant watching one phone model (screen 25). The alert threshold is the
 * merchant's own number: tell me when it drops at least this much. notify and paused
 * are per model, which is what the design's per-row toggle and "متوقفة" state are.
 */
@Schema({ timestamps: true, collection: 'model_follows' })
export class ModelFollow {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  merchant: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PhoneModel', required: true, index: true })
  phoneModel: Types.ObjectId;

  @Prop({ type: Number, default: null, min: 0 })
  alertThreshold: number | null;

  @Prop({ type: Boolean, default: true })
  notify: boolean;

  @Prop({ type: Boolean, default: false })
  paused: boolean;
}

export const ModelFollowSchema = SchemaFactory.createForClass(ModelFollow);
ModelFollowSchema.index({ merchant: 1, phoneModel: 1 }, { unique: true });

/**
 * A merchant watching a whole brand, which in the design covers every model of that
 * brand including ones added later.
 */
@Schema({ timestamps: true, collection: 'brand_follows' })
export class BrandFollow {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  merchant: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, maxlength: 60 })
  brand: string;

  @Prop({ type: Boolean, default: true })
  notify: boolean;
}

export const BrandFollowSchema = SchemaFactory.createForClass(BrandFollow);
BrandFollowSchema.index({ merchant: 1, brand: 1 }, { unique: true });
