import tokens from "./tokens.json";

type ColorName = (typeof tokens.color.tokens)[number]["name"];

const raw: Record<string, string> = Object.fromEntries(
  tokens.color.tokens.map((t) => [t.name, typeof t.value === "string" ? t.value : t.value.light]),
);
const resolve = (v: string): string => (v.startsWith("{") ? resolve(raw[v.slice(1, -1)]) : v);

/** Every colour token of the design system, aliases resolved. Use for icons and inline styles. */
export const colors = Object.fromEntries(
  Object.entries(raw).map(([k, v]) => [k, resolve(v)]),
) as Record<ColorName, string>;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 } as const;
export const radius = { sm: 6, md: 10, lg: 16, header: 24, pill: 999 } as const;

/** React Native has no CSS box-shadow tokens; these approximate shadow-card / pop / sheet. */
export const shadow = {
  card: { shadowColor: "#0f1b2d", shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  pop: { shadowColor: "#0f1b2d", shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  sheet: { shadowColor: "#0f1b2d", shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: -2 }, elevation: 12 },
} as const;
