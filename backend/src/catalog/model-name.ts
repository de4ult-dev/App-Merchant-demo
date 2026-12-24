/**
 * The catalog stores brand and model in two fields, and every screen prints them side by
 * side, so a model entered as "Honor X7b" under the brand "Honor" reads "Honor Honor X7b"
 * in the dashboard and in the app. The fix belongs on the write path, not in one table:
 * a model name that starts with its own brand loses that leading brand here, once, for
 * everyone who writes or reads the catalog.
 */
export function stripBrandFromModelName(brand: string, model: string): string {
  const brandName = (brand ?? '').trim();
  let name = (model ?? '').trim();
  if (!brandName || !name) return name;

  const escaped = brandName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const leading = new RegExp(`^${escaped}\\s*[-–—:]?\\s*`, 'i');

  // Twice, so "Honor Honor X7b" from a copy-paste also lands clean.
  while (leading.test(name)) {
    const rest = name.replace(leading, '').trim();
    // A model named exactly after its brand ("Honor") keeps the name; it is all it has.
    if (!rest) break;
    name = rest;
  }
  return name;
}
