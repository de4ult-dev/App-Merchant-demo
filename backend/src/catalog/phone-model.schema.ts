import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type PhoneModelDocument = HydratedDocument<PhoneModel>;

@Schema({ _id: false })
export class PhoneSpecs {
  @Prop({ type: String, trim: true, maxlength: 120, default: null })
  screen: string | null;

  @Prop({ type: String, trim: true, maxlength: 120, default: null })
  chipset: string | null;

  @Prop({ type: Number, min: 0, max: 256, default: null })
  ramGb: number | null;

  @Prop({ type: [Number], default: [] })
  storageOptionsGb: number[];

  @Prop({ type: Number, min: 0, max: 30000, default: null })
  batteryMah: number | null;

  @Prop({ type: String, trim: true, maxlength: 120, default: null })
  mainCamera: string | null;

  @Prop({ type: String, trim: true, maxlength: 60, default: null })
  os: string | null;

  @Prop({ type: String, trim: true, maxlength: 60, default: null })
  network: string | null;
}

/**
 * A phone the app knows about, entered by an admin for now. The Excel import from the
 * distributor plugs in as another writer of this collection later; search reads from here.
 */
@Schema({ timestamps: true, collection: 'phone_models' })
export class PhoneModel {
  @Prop({ type: String, required: true, trim: true, maxlength: 60, index: true })
  brand: string;

  // Named modelName because "model" collides with the mongoose document method.
  @Prop({ type: String, required: true, trim: true, maxlength: 80, index: true })
  modelName: string;

  /** Other spellings buyers type, e.g. "ايفون 15 برو". */
  @Prop({ type: [String], default: [] })
  aliases: string[];

  @Prop({ type: Number, min: 1990, max: 2100, default: null })
  releaseYear: number | null;

  @Prop({ type: PhoneSpecs, default: () => ({}) })
  specs: PhoneSpecs;

  /**
   * The colours the design shows as dots under the model. A variant is one of these
   * paired with one of specs.storageOptionsGb, and a distributor price hangs off the pair.
   */
  @Prop({ type: [String], default: [] })
  colours: string[];

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  createdBy: Types.ObjectId | null;
}

export const PhoneModelSchema = SchemaFactory.createForClass(PhoneModel);
PhoneModelSchema.index({ brand: 1, modelName: 1 }, { unique: true });
