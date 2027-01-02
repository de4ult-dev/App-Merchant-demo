import { Image } from "expo-image";
import { View } from "react-native";
import Svg, { Circle, Rect } from "react-native-svg";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

import { fileSource } from "../../api/client";
import type { NewsCategory, NewsItem } from "../../api/types";
import { ago, clock, ltr } from "../../lib/format";
import { colors, radius } from "../../theme";
import { dark } from "../../theme/dark";
import { Line } from "../../ui/layout";
import { Txt } from "../../ui/Txt";
import { Press } from "../../ui/Press";

/** Tint per category, matching the drawn covers of screens 08 and 09. */
const TINT: Record<NewsCategory, { bg: string; phones: string[] }> = {
  releases: { bg: "#1c2a3d", phones: ["#D9E27A", "#7BA7D9", "#5b6fb0"] },
  market: { bg: "#2f2713", phones: ["#f2a51a"] },
  rules: { bg: "#272b30", phones: ["#8A8F98"] },
  tips: { bg: "#16302a", phones: ["#5B8F75"] },
};

function DrawnPhone({ fill, w, h }: { fill: string; w: number; h: number }) {
  return (
    <Svg width={w} height={h} viewBox="0 0 44 70">
      <Rect x={1} y={1} width={42} height={80} rx={9} fill={fill} stroke="rgba(0,0,0,0.12)" />
      <Rect x={7} y={7} width={13} height={22} rx={6} fill="rgba(0,0,0,0.22)" />
      <Circle cx={13.5} cy={13} r={3.6} fill="rgba(0,0,0,0.45)" />
      <Circle cx={13.5} cy={23} r={3.6} fill="rgba(0,0,0,0.45)" />
    </Svg>
  );
}

/**
 * The article cover. The admin can upload one (coverUrl); without it we draw the
 * category's phones, as the design does, so a list never shows grey boxes.
 */
export function NewsCover({ item, height, compact }: { item: Pick<NewsItem, "category" | "coverUrl">; height: number; compact?: boolean }) {
  const tint = TINT[item.category] ?? TINT.market;
  if (item.coverUrl) {
    return <Image source={fileSource(item.coverUrl)} style={{ height, width: "100%", backgroundColor: tint.bg }} contentFit="cover" />;
  }
  const phones = compact ? tint.phones.slice(0, 1) : tint.phones;
  const w = compact ? height * 0.34 : Math.min(height * 0.36, 64);
  return (
    <View style={{ height, backgroundColor: tint.bg, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-evenly", overflow: "hidden", direction: "ltr" }}>
      {phones.map((p, i) => (
        <View key={i} style={{ marginBottom: -w * 0.5 }}>
          <DrawnPhone fill={p} w={w} h={w * 1.6} />
        </View>
      ))}
    </View>
  );
}

export function CategoryTag({ category }: { category: NewsCategory }) {
  const { t } = useTranslation();
  return (
    <View style={{ alignSelf: "flex-start", backgroundColor: colors["surface-sunken"], borderRadius: radius.sm, paddingHorizontal: 8, height: 24, justifyContent: "center" }}>
      <Txt v="caption" weight={600} color="ink-muted">{t(`news.${category}`)}</Txt>
    </View>
  );
}

export function readTime(n: number, t: TFunction) {
  return n <= 1 ? t("news.readOne") : t("news.read", { n });
}

export function newsWhen(item: Pick<NewsItem, "publishedAt" | "createdAt">, lang: "ar" | "en", t: TFunction) {
  const at = item.publishedAt ?? item.createdAt;
  const mins = (Date.now() - new Date(at).getTime()) / 60000;
  if (mins < 24 * 60 && new Date(at).toDateString() === new Date().toDateString()) {
    return mins < 60 * 3 ? t("offers.ago", { t: ago(at, lang) }) : t("common.today");
  }
  return ago(at, lang);
}

/** Arabic words keep their own order inside the English app. */
const isolate = (s: string) => `\u2068${s}\u2069`;

/** A story as a channel post: a bubble with its cover, the words, then when it was posted. */
export function NewsPost({ item, onPress }: { item: NewsItem; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      style={({ pressed }) => ({ marginHorizontal: 10, marginTop: 8, padding: 4, borderRadius: 14, backgroundColor: pressed ? dark.sunken : dark.bubbleIn })}
    >
      <View style={{ borderRadius: 11, overflow: "hidden" }}><NewsCover item={item} height={168} /></View>
      <View style={{ paddingHorizontal: 9, paddingTop: 9, paddingBottom: 5, gap: 4 }}>
        <Txt v="label" weight={700} style={{ color: dark.ink, fontSize: 16.5, lineHeight: 26 }}>{isolate(item.title)}</Txt>
        <Txt v="body-sm" numberOfLines={3} style={{ color: dark.muted, fontSize: 14.5, lineHeight: 23 }}>{isolate(item.body.replace(/\s*\n+\s*/g, " "))}</Txt>
        <Line gap={8} style={{ paddingTop: 2 }}>
          <Txt v="label" weight={600} style={{ flex: 1, color: dark.action, fontSize: 14, lineHeight: 22 }}>{t("news.readMore")}</Txt>
          <Txt v="caption" style={{ color: dark.subtle, fontSize: 12, lineHeight: 18 }}>{`${t(`news.${item.category}`)} · ${ltr(clock(item.publishedAt ?? item.createdAt))}`}</Txt>
        </Line>
      </View>
    </Press>
  );
}
