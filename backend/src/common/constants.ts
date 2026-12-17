export const USER_ROLES = ['user', 'merchant', 'distributor', 'admin', 'super_admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

// A merchant account lives through these states. Only "approved" can trade.
export const MERCHANT_STATUSES = ['under_review', 'approved', 'rejected', 'suspended'] as const;
export type MerchantStatus = (typeof MERCHANT_STATUSES)[number];

/**
 * What an admin is allowed to do. A super admin grants these to other admins;
 * a super admin holds all of them implicitly.
 */
export const ADMIN_PERMISSIONS = ['prices', 'announcements', 'merchant_reviews'] as const;
export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

/**
 * The document a merchant supplies to be reviewed. A merchant with a shop sends the
 * commercial registry; a merchant who trades without a shop sends a national ID, which
 * stands in for the registry. Both go to the same reviewer.
 */
export const IDENTITY_DOCUMENTS = ['commercial_registry', 'national_id'] as const;
export type IdentityDocument = (typeof IDENTITY_DOCUMENTS)[number];

export const CONDITIONS = ['new', 'used'] as const;
export type PhoneCondition = (typeof CONDITIONS)[number];

export const REQUEST_STATUSES = ['open', 'closed', 'cancelled'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const OFFER_STATUSES = ['active', 'won', 'lost', 'withdrawn'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const LANGUAGES = ['ar', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

export const DEVICE_PLATFORMS = ['ios', 'android', 'web', 'unknown'] as const;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

export const MAX_SHOP_PHOTOS = 5;

/** Roles that may reach an admin route at all; what they may do is the permission check. */
export const ADMIN_ROLES: UserRole[] = ['admin', 'super_admin'];

export const hasPermission = (user: { role: UserRole; permissions?: string[] }, permission: AdminPermission): boolean => {
  if (user.role === 'super_admin') return true;
  if (user.role !== 'admin') return false;
  return (user.permissions ?? []).includes(permission);
};
