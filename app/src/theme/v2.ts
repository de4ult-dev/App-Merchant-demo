/**
 * Souq Mobile V2 tokens, straight from the design file.
 *
 * They live beside the first design system rather than replacing it: the screens move to V2 one at
 * a time, so a screen that has not been redone keeps reading `colors` from the old module and only
 * the redone screens read from here. When the last screen has moved, the old module goes.
 */
export const v2 = {
  color: {
    primary: "#14325c",
    primaryHover: "#0d2445",
    primaryTile: "#274269",
    primarySoft: "#e6edf7",
    accent: "#f2a51a",
    accentSoft: "#fff3d6",
    onAccent: "#1f1300",
    page: "#f5f7fa",
    card: "#ffffff",
    sunken: "#eef1f5",
    border: "#d5dce5",
    borderStrong: "#8a94a5",
    ink: "#0f1b2d",
    muted: "#4f5470",
    subtle: "#6b7789",
    danger: "#b42318",
    dangerSoft: "#fdecea",
    /** The verified badge: a mint check and label, read off the frame; the pill under it is white 10%. */
    badgeInk: "#7fe0d3",
    /** A fall in price: the frame's mint pill and its teal text. */
    downSoft: "#e3f4f1",
    downInk: "#0f766e",
    /** The thread: what the other side sent, and what I sent, read off the chat frame. */
    bubbleIn: "#e3ebf8",
    bubbleOut: "#ffffff",
    /** "Follow" on the offer card: a mint fill with a deeper mint edge, not a flat chip. */
    followSoft: "#e6f7ee",
    followEdge: "#0f8a4d",
    followInk: "#0b6b3d",
    /** The price on the offer card: the amber chip, with dark ink on it. */
    priceChip: "#f2a51a",
    priceInk: "#1f1300",
  },
  /** Flat surfaces: cards 16, inputs 12, chips and buttons a pill. No shadows anywhere. */
  radius: { card: 16, input: 12, pill: 999 },
  /** The type scale, Arabic and English alike (the face differs, the metrics do not). */
  type: {
    title: { size: 19, lineHeight: 30, weight: "600" as const },
    body: { size: 16, lineHeight: 26, weight: "400" as const },
    label: { size: 15, lineHeight: 24, weight: "500" as const },
    caption: { size: 13, lineHeight: 20, weight: "400" as const },
  },
  /** Thin line icons, 1.5px, in soft tinted circles. */
  icon: { stroke: 1.5, circle: 40 },
} as const;

export type V2Color = keyof typeof v2.color;
