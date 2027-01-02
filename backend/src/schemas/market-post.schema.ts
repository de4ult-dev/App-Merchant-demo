import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

import { CONDITIONS, PhoneCondition } from '../common/constants';

export const POST_TYPES = ['sale', 'wanted'] as const;
export type PostType = (typeof POST_TYPES)[number];

export const POST_STATUSES = ['open', 'closed'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const POST_OUTCOMES = ['sold', 'not_sold'] as const;
export type PostOutcome = (typeof POST_OUTCOMES)[number];

/** Screen 23 asks who it went to: a named merchant, another merchant in the app, or off the app. */
export const BUYER_KINDS = ['merchant', 'app_merchant', 'outside'] as const;
export type BuyerKind = (typeof BUYER_KINDS)[number];

export type MarketPostDocument = HydratedDocument<MarketPost>;

/**
 * A merchant's own listing in the open market, screen 05. It is deliberately not a
 * PhoneRequest: a request belongs to a buyer and takes private offers, while this is a
 * public post that shows the seller, carries a quantity and gets closed with an outcome.
 */
@Schema({ timestamps: true, collection: 'market_posts' })
export class MarketPost {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  merchant: Types.ObjectId;

  @Prop({ type: String, enum: POST_TYPES, required: true, index: true })
  type: PostType;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PhoneModel', default: null })
  phoneModel: Types.ObjectId | null;

  @Prop({ type: String, required: true, trim: true, maxlength: 60 })
  brand: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 80 })
  model: string;

  @Prop({ type: String, trim: true, maxlength: 20, default: null })
  storage: string | null;

  @Prop({ type: String, trim: true, maxlength: 30, default: null })
  colour: string | null;

  @Prop({ type: String, enum: [...CONDITIONS, null], default: null })
  condition: PhoneCondition | null;

  @Prop({ type: Number, default: 1, min: 1, max: 1000 })
  quantity: number;

  /** The merchant's own number, never read from the price list. Null: to be agreed. */
  @Prop({ type: Number, default: null, min: 0 })
  price: number | null;

  @Prop({ type: String, trim: true, uppercase: true, default: 'EGP', maxlength: 3 })
  currency: string;

  /** The area the merchant is selling from, defaulted from the shop profile. */
  @Prop({ type: String, trim: true, maxlength: 80, default: null })
  area: string | null;

  @Prop({ type: String, trim: true, maxlength: 1000, default: null })
  notes: string | null;

  @Prop({ type: String, enum: POST_STATUSES, default: 'open', index: true })
  status: PostStatus;

  /** Filled when the post is closed, screen 23. */
  @Prop({ type: String, enum: [...POST_OUTCOMES, null], default: null })
  outcome: PostOutcome | null;

  @Prop({ type: Number, default: null, min: 0, max: 1000 })
  outcomeUnits: number | null;

  @Prop({ type: String, enum: [...BUYER_KINDS, null], default: null })
  buyerKind: BuyerKind | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', default: null })
  buyerMerchant: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  closedAt: Date | null;

  /** How many times the post was opened, screen 24 shows it. */
  @Prop({ type: Number, default: 0, min: 0 })
  views: number;
}

export const MarketPostSchema = SchemaFactory.createForClass(MarketPost);
MarketPostSchema.index({ status: 1, type: 1, createdAt: -1 });
MarketPostSchema.index({ merchant: 1, createdAt: -1 });
MarketPostSchema.index({ brand: 1, model: 1 });
