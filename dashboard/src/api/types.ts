/** Shapes the dashboard reads, copied from the backend's services. */

export type Role = "user" | "merchant" | "distributor" | "admin" | "super_admin";
export type Permission = "prices" | "announcements" | "merchant_reviews";
export const PERMISSIONS: Permission[] = ["merchant_reviews", "prices", "announcements"];

/** auth/auth.service.ts → publicUser() */
export interface User {
  id: string;
  name: string | null;
  mobile: string;
  email: string | null;
  role: Role;
  merchantStatus: string | null;
  permissions: Permission[];
  createdAt: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export type MerchantStatus = "under_review" | "approved" | "rejected" | "suspended";
export const MERCHANT_STATUSES: MerchantStatus[] = ["under_review", "approved", "rejected", "suspended"];

/** merchants/merchants.service.ts → serialize() */
export interface Merchant {
  id: string;
  status: MerchantStatus;
  statusReason: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  contactName: string;
  displayName: string;
  hasShop: boolean;
  identityDocument: "commercial_registry" | "national_id" | null;
  shopNameAr: string | null;
  shopNameEn: string | null;
  commercialRegistryNumber: string | null;
  taxCardNumber: string | null;
  governorate: string | null;
  area: string | null;
  address: string | null;
  files: {
    registryPhoto: string | null;
    nationalIdPhoto: string | null;
    logo: string | null;
    shopPhotos: string[];
  };
  account: { id: string | null; name: string | null; mobile: string | null; createdAt: string | null };
  createdAt?: string;
}

export interface MerchantPage {
  count: number;
  total: number;
  page: number;
  limit: number;
  merchants: Merchant[];
}

/** support/support.service.ts */
export interface SupportThread extends Partial<SupportThreadMerchant> {
  userId: string;
  name: string | null;
  mobile: string | null;
  lastMessage: string;
  lastFrom: "merchant" | "support";
  lastAt: string;
  messageCount: number;
}
export interface SupportMessage {
  id: string;
  from: "merchant" | "support";
  body: string;
  createdAt: string;
}

/** support threads also carry the merchant profile (0042) */
export interface SupportThreadMerchant {
  merchantId: string | null;
  shopName: string | null;
  merchantStatus: MerchantStatus | null;
}

/** admin/admin.service.ts → stats() (0042) */
export interface Stats {
  /** Null for an admin who may not review merchants: the numbers are a review tool. */
  merchants: Record<MerchantStatus, number> | null;
  market: { openPosts: number; postsLast24h: number; chatsLast24h: number; soldLast7d: number };
}

/** catalog/catalog.service.ts → serialize() */
export interface PhoneModel {
  id: string;
  brand: string;
  model: string;
  aliases: string[];
  releaseYear: number | null;
  colours: string[];
  specs: {
    screen: string | null;
    chipset: string | null;
    ramGb: number | null;
    storageOptionsGb: number[];
    batteryMah: number | null;
    mainCamera: string | null;
    os: string | null;
    network: string | null;
  };
  createdAt: string;
  updatedAt: string;
}
export interface PhoneModelPage {
  count: number;
  total: number;
  page: number;
  limit: number;
  phoneModels: PhoneModel[];
}
export type PhoneModelInput = {
  brand: string;
  model: string;
  aliases: string[];
  releaseYear?: number | null;
  colours: string[];
  specs: Partial<Omit<PhoneModel["specs"], "ramGb" | "batteryMah">> & { ramGb?: number | null; batteryMah?: number | null };
};

/** distributor.service.ts → adminPriceBoard() (0040) */
export interface Person {
  id: string;
  name: string | null;
  mobile: string | null;
}
export interface PlatformPrice {
  colour: string | null;
  storageGb: number | null;
  sellingPrice: number;
  previousPrice: number | null;
  currency: string;
  note: string | null;
  updatedAt: string;
  updatedBy: Person | null;
}
/** What the rest of the market charges for a model, platform source left out. */
export interface MarketReference {
  lowest: number | null;
  highest: number | null;
  distributors: number;
  currency: string | null;
}
export interface PriceBoard {
  count: number;
  total: number;
  page: number;
  limit: number;
  models: { phoneModel: PhoneModel; prices: PlatformPrice[]; market: MarketReference | null }[];
}
export interface PriceChange {
  colour: string | null;
  storageGb: number | null;
  price: number;
  previousPrice: number | null;
  currency: string;
  recordedAt: string;
  changedBy: Person | null;
}

/** feed/feed.service.ts → serialize() (admin) */
export type NewsCategory = "releases" | "market" | "rules" | "tips";
export const NEWS_CATEGORIES: NewsCategory[] = ["releases", "market", "rules", "tips"];
export type NewsAudience = "all" | "merchants" | "users";
export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: NewsCategory;
  coverKey: string | null;
  readMinutes: number;
  models: string[];
  audience: NewsAudience;
  status: "draft" | "published";
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface AnnouncementInput {
  title: string;
  body: string;
  category: NewsCategory;
  audience: NewsAudience;
  coverKey?: string | null;
  models: string[];
}

/** admin/admin.service.ts → listAdmins() */
export interface AdminAccount {
  id: string;
  name: string | null;
  mobile: string;
  role: "admin" | "super_admin";
  permissions: Permission[];
  createdAt: string;
}
