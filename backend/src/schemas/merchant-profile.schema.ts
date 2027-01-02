import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

import {
  IDENTITY_DOCUMENTS,
  IdentityDocument,
  LANGUAGES,
  Language,
  MERCHANT_STATUSES,
  MerchantStatus,
} from '../common/constants';

export type MerchantProfileDocument = HydratedDocument<MerchantProfile>;

@Schema({ _id: false })
export class MapLocation {
  @Prop({ type: Number, required: true, min: -90, max: 90 })
  lat: number;

  @Prop({ type: Number, required: true, min: -180, max: 180 })
  lng: number;
}

@Schema({ _id: false })
export class QuietHours {
  /** "22:00" */
  @Prop({ type: String, required: true, maxlength: 5 })
  from: string;

  /** "08:00" */
  @Prop({ type: String, required: true, maxlength: 5 })
  to: string;
}

@Schema({ _id: false })
export class NotificationSettings {
  @Prop({ type: Boolean, default: true })
  newOffers: boolean;

  @Prop({ type: Boolean, default: true })
  newMessages: boolean;

  @Prop({ type: Boolean, default: true })
  announcements: boolean;

  @Prop({ type: QuietHours, default: null })
  quietHours: QuietHours | null;

  // --- the granular switches screen 28 shows ---

  /** أسعار اللي بتتابعه */
  @Prop({ type: Boolean, default: true })
  prices: boolean;

  /** ملخص الصبح */
  @Prop({ type: Boolean, default: true })
  dailyDigest: boolean;

  /** الرسائل والردود */
  @Prop({ type: Boolean, default: true })
  directMessages: boolean;

  /** حد رد على عرضك */
  @Prop({ type: Boolean, default: true })
  replyToMyOffer: boolean;

  /** حد طلب موبايل إنت عارضه */
  @Prop({ type: Boolean, default: true })
  offersOnMyRequest: boolean;

  /** كل عرض جديد في البورصة */
  @Prop({ type: Boolean, default: true })
  marketOffers: boolean;

  /** كل رسايل السوق */
  @Prop({ type: Boolean, default: false })
  allMarketMessages: boolean;

  /** حد عمل منشن ليك */
  @Prop({ type: Boolean, default: true })
  mentions: boolean;

  /** الأخبار المهمة بس */
  @Prop({ type: Boolean, default: true })
  importantNewsOnly: boolean;

  /** وقف الإشعارات بالليل: نافذة من ساعة لساعة */
  @Prop({ type: Boolean, default: false })
  quietHoursEnabled: boolean;

  @Prop({ type: Number, default: 23, min: 0, max: 23 })
  quietHoursStart: number;

  @Prop({ type: Number, default: 8, min: 0, max: 23 })
  quietHoursEnd: number;
}

@Schema({ _id: false })
export class MerchantSettings {
  @Prop({ type: NotificationSettings, default: () => ({}) })
  notifications: NotificationSettings;

  @Prop({ type: String, enum: LANGUAGES, default: 'ar' })
  language: Language;
}

/**
 * The merchant as the team's data document describes it: the shop account, its
 * status, and its settings. Only the contact name and the login mobile are required;
 * everything else may be filled in later and never blocks approval in the demo.
 */
@Schema({ timestamps: true, collection: 'merchant_profiles' })
export class MerchantProfile {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, unique: true, index: true })
  user: Types.ObjectId;

  // --- account and shop ---
  @Prop({ type: String, required: true, trim: true, maxlength: 80 })
  contactName: string;

  /** Arabic, as the shop signs it. */
  @Prop({ type: String, trim: true, maxlength: 80, default: null })
  shopNameAr: string | null;

  @Prop({ type: String, trim: true, maxlength: 80, default: null })
  shopNameEn: string | null;

  @Prop({ type: String, trim: true, maxlength: 40, default: null })
  commercialRegistryNumber: string | null;

  @Prop({ type: String, trim: true, maxlength: 40, default: null })
  taxCardNumber: string | null;

  @Prop({ type: String, trim: true, maxlength: 40, default: null })
  governorate: string | null;

  @Prop({ type: String, trim: true, maxlength: 80, default: null })
  area: string | null;

  @Prop({ type: String, trim: true, maxlength: 300, default: null })
  address: string | null;

  @Prop({ type: MapLocation, default: null })
  mapLocation: MapLocation | null;

  /** Storage keys, not URLs. The file service turns them into endpoints. */
  @Prop({ type: String, default: null })
  registryPhotoKey: string | null;

  /**
   * The national ID photo, for a merchant who trades without a shop. It stands in for the
   * commercial registry at review: same reviewer, same decision, different document.
   */
  @Prop({ type: String, default: null })
  nationalIdPhotoKey: string | null;

  /**
   * Which document the reviewer is looking at, kept on the profile so the review screen
   * never has to guess. Null until the merchant supplies one of the two.
   */
  @Prop({ type: String, enum: [...IDENTITY_DOCUMENTS, null], default: null, index: true })
  identityDocument: IdentityDocument | null;

  @Prop({ type: String, default: null })
  logoKey: string | null;

  @Prop({ type: [String], default: [] })
  shopPhotoKeys: string[];

  // --- status ---
  @Prop({ type: String, enum: MERCHANT_STATUSES, default: 'under_review', index: true })
  status: MerchantStatus;

  /** The rejection or suspension reason, shown back to the merchant. */
  @Prop({ type: String, trim: true, maxlength: 500, default: null })
  statusReason: string | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', default: null })
  reviewedBy: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  reviewedAt: Date | null;

  // --- settings ---
  @Prop({ type: MerchantSettings, default: () => ({}) })
  settings: MerchantSettings;
}

export const MerchantProfileSchema = SchemaFactory.createForClass(MerchantProfile);
MerchantProfileSchema.index({ status: 1, createdAt: -1 });
