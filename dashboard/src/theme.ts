import type { ThemeConfig } from "antd";

/**
 * Souq Mobile's V2 tokens (app/src/theme/v2.ts), mapped onto Ant Design, so the dashboard reads as
 * the same product as the app: navy and amber, amber only for money, flat cards at 16, inputs at
 * 12, buttons and chips as pills.
 */
export const colors = {
  page: "#f5f7fa",
  surface: "#ffffff",
  sunken: "#eef1f5",
  border: "#d5dce5",
  borderStrong: "#8a96a8",
  ink: "#0f1b2d",
  inkMuted: "#4f5d70",
  inkSubtle: "#6b7789",
  primary: "#14325c",
  primaryHover: "#0d2445",
  primarySoft: "#e6edf7",
  primaryTile: "#274269",
  onPrimaryMuted: "#c9d3e1",
  accent: "#f2a51a",
  accentSoft: "#fff3d6",
  onAccent: "#1f1300",
  success: "#0b6e66",
  successSoft: "#e3f4f1",
  danger: "#b42318",
  dangerSoft: "#fdecea",
  focus: "#1f5fbf",
  /** A fall in price, as the app shows it. */
  downSoft: "#e3f4f1",
  downInk: "#0f766e",
  /** The room's bubbles, as the app's chat frame draws them. */
  bubbleIn: "#e3ebf8",
  saleSoft: "#dff2e6",
  saleInk: "#1f7a43",
  wantedSoft: "#e6e9f7",
  wantedInk: "#4a4f9c",
  badgeInk: "#7fe0d3",
};

export const theme: ThemeConfig = {
  token: {
    colorPrimary: colors.primary,
    colorInfo: colors.primary,
    colorSuccess: colors.success,
    colorWarning: colors.accent,
    colorError: colors.danger,
    colorText: colors.ink,
    colorTextSecondary: colors.inkMuted,
    colorTextTertiary: colors.inkSubtle,
    colorBorder: colors.borderStrong,
    colorBorderSecondary: colors.border,
    colorBgLayout: colors.page,
    colorLink: colors.primary,
    borderRadius: 10,
    borderRadiusSM: 6,
    borderRadiusLG: 16,
    fontFamily: "'Readex Pro', system-ui, sans-serif",
    fontSize: 15,
    controlHeight: 40,
  },
  components: {
    Layout: { siderBg: colors.primary, headerBg: colors.surface, bodyBg: colors.page },
    Menu: {
      darkItemBg: colors.primary,
      darkSubMenuItemBg: colors.primary,
      darkItemSelectedBg: colors.primaryTile,
      darkItemColor: colors.onPrimaryMuted,
      darkItemSelectedColor: "#ffffff",
      darkItemHoverBg: colors.primaryTile,
      itemHeight: 44,
    },
    Table: { headerBg: colors.sunken, headerColor: colors.ink, rowSelectedBg: colors.primarySoft, fontSize: 14, headerBorderRadius: 16 },
    Button: { borderRadius: 999, borderRadiusLG: 999, borderRadiusSM: 999, fontWeight: 600, primaryShadow: "none", defaultShadow: "none" },
    Input: { borderRadius: 12 },
    Select: { borderRadius: 12 },
    Segmented: { borderRadius: 999, borderRadiusSM: 999, itemSelectedBg: colors.primary, itemSelectedColor: "#ffffff", trackBg: colors.sunken },
    Tag: { borderRadiusSM: 8 },
    Card: { headerFontSize: 17 },
    Alert: { colorInfoBg: colors.primarySoft, colorInfoBorder: "#c8d6ea", colorInfo: colors.primary },
  },
};
