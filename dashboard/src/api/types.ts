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
export interface SupportThread {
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
