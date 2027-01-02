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
  /** The shop logo the merchant chose; null when he has none, and then the avatar is the person icon. */
  logo: string | null;
  lastMessage: string;
  lastFrom: "merchant" | "support";
  lastAt: string;
  messageCount: number;
}

/** A file uploaded before the message that carries it, as POST /chat/attachments answers. */
export interface UploadedAttachment {
  key: string;
  url: string;
  mimeType: string;
  size: number;
  kind?: "image" | "audio";
}

/** support.service.ts → serialize() */
export interface SupportMessage {
  id: string;
  from: "merchant" | "support";
  body: string;
  createdAt: string;
  /** A deleted message keeps its place as a marker instead of disappearing. */
  deleted: boolean;
  deletedAt: string | null;
  attachments: { key: string; url: string; mimeType: string; size: number; kind: "image" | "audio" }[];
  replyTo: { id: string; from: "merchant" | "support"; body: string; deleted: boolean } | null;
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
  market: {
    openPosts: number;
    /** Open posts split by side: a merchant selling, a merchant asking to buy. */
    sellOpen: number;
    buyOpen: number;
    postsLast24h: number;
    chatsLast24h: number;
    soldLast24h: number;
    /** How many models the catalog holds. */
    catalogModels: number;
  };
  /** For a reviewer: is the room alive. Null for anyone else. */
  room: { messagesLast24h: number; activeMerchantsLast24h: number; lastMessageAt: string | null } | null;
  /** For a pricer: were the prices kept today. Null for anyone else. */
  prices: { updatedToday: number; unpricedModels: number; lastUpdatedAt: string | null } | null;
  /** For a reviewer: the support queue. Null for anyone else. */
  support: { waiting: number; oldestWaitingSince: string | null } | null;
  /** Open to any admin. Connected now is the live socket count; opened today is the Cairo day. */
  presence: { connectedNow: number; openedToday: number };
}

/** groups.service.ts → serializeGroupMessage(), with the admin view's merchant link on the sender. */
export interface RoomMessage {
  id: string;
  sender: { id: string; name: string | null; role: Role; merchantId: string | null; shopName: string | null; status: MerchantStatus | null } | null;
  deleted: boolean;
  body: string;
  attachments: { key: string; url: string; mimeType: string; size: number; kind: "image" | "audio" }[];
  replyTo: { id: string; sender: { id: string; name: string | null } | null; body: string; attachmentKind: "image" | "audio" | null } | null;
  createdAt: string;
}

export interface RoomPage {
  count: number;
  hasMore: boolean;
  messages: RoomMessage[];
}

/** market.service.ts → serialize() */
export interface MarketPost {
  id: string;
  type: "sale" | "wanted";
  phoneModelId: string | null;
  brand: string;
  model: string;
  storage: string | null;
  colour: string | null;
  condition: "new" | "used" | null;
  quantity: number;
  /** Null when the merchant left it to be agreed. */
  price: number | null;
  todayPrice: number | null;
  currency: string;
  area: string | null;
  notes: string | null;
  status: "open" | "closed";
  outcome: "sold" | "not_sold" | null;
  outcomeUnits: number | null;
  closedAt: string | null;
  views: number;
  seller: { id: string; displayName: string | null; name: string | null; area: string | null; governorate: string | null; verified: boolean; merchantId: string | null } | null;
  createdAt: string;
}

export interface PostPage {
  page: number;
  limit: number;
  total: number;
  posts: MarketPost[];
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
  /** Chosen for the app header; one at a time. */
  featured?: boolean;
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
