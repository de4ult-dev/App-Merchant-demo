import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export const SAVED_KINDS = ['offer', 'announcement'] as const;
export type SavedKind = (typeof SAVED_KINDS)[number];

export type SavedItemDocument = HydratedDocument<SavedItem>;

/**
 * One thing a merchant kept for later: an offer they want to come back to, or an
 * announcement they want to read again. Screen 26 of the design, المحفوظات.
 *
 * The target is stored by id plus its kind rather than by a ref, because the two
 * kinds live in different collections and a saved row must survive either one being
 * removed: the list then shows the item as unavailable instead of dropping it.
 */
@Schema({ timestamps: true, collection: 'saved_items' })
export class SavedItem {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  merchant: Types.ObjectId;

  @Prop({ type: String, enum: SAVED_KINDS, required: true })
  kind: SavedKind;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  target: Types.ObjectId;
}

export const SavedItemSchema = SchemaFactory.createForClass(SavedItem);
// One row per merchant per thing: saving twice is a no-op, not a second row.
SavedItemSchema.index({ merchant: 1, kind: 1, target: 1 }, { unique: true });
SavedItemSchema.index({ merchant: 1, createdAt: -1 });
