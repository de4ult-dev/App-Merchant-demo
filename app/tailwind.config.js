/** Design tokens come from the Souq Mobile design system (src/theme/tokens.json). */
const tokens = require("./src/theme/tokens.json");

const px = (v) => Number(String(v).replace("px", ""));
const raw = Object.fromEntries(
  tokens.color.tokens.map((t) => [t.name, typeof t.value === "string" ? t.value : t.value.light]),
);
// Some tokens are aliases like "{price-down}"; resolve them to the real value.
const resolve = (v) => (v.startsWith("{") ? resolve(raw[v.slice(1, -1)]) : v);
const colors = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, resolve(v)]));
const spacing = Object.fromEntries(tokens.spacing.tokens.map((t) => [t.name.replace("space-", ""), px(t.value)]));
const borderRadius = Object.fromEntries(tokens.radius.tokens.map((t) => [t.name.replace("radius-", ""), px(t.value)]));

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: { colors, spacing, borderRadius },
  },
  plugins: [],
};
