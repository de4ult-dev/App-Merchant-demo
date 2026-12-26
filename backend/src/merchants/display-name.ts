/** The name a merchant is shown by: the Arabic shop name, else the contact name. */
export function merchantDisplayName(profile: { shopNameAr?: string | null; contactName?: string | null } | null | undefined): string | null {
  if (!profile) return null;
  return (profile.shopNameAr ?? '').trim() || profile.contactName || null;
}
