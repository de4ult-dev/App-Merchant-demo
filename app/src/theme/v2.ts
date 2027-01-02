import { dark } from "./dark";

/** Design tokens for the current look. Screens still on `colors` move here over time. */
export const v2 = {
  color: {
    primary: dark.action,
    onPrimary: dark.onAction,
    primarySoft: dark.actionSoft,
    accent: dark.accent,
    accentSoft: dark.accentSoft,
    onAccent: dark.onAccent,
    page: dark.page,
    card: dark.card,
    sunken: dark.sunken,
    border: dark.border,
    borderStrong: dark.borderStrong,
    ink: dark.ink,
    muted: dark.muted,
    subtle: dark.subtle,
    danger: dark.danger,
    dangerSoft: dark.dangerSoft,
    down: dark.down,
    downSoft: dark.downSoft,
    up: dark.up,
    upSoft: dark.upSoft,
  },
  /** Flat surfaces: cards 18, inputs 14, chips and buttons a pill. No shadows anywhere. */
  radius: { card: 18, input: 14, pill: 999 },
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
