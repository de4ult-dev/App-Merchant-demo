import { Image } from "expo-image";
import { Pressable, View } from "react-native";
import Svg, { Circle, Rect } from "react-native-svg";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

import { fileSource } from "../../api/client";
import type { NewsCategory, NewsItem } from "../../api/types";
import { ago } from "../../lib/format";
import { useLang } from "../../state/settings";
import { colors, radius, shadow } from "../../theme";
import { Txt } from "../../ui/Txt";

/** Tint per category, matching the drawn covers of screens 08 and 09. */
const TINT: Record<NewsCategory, { bg: string; phones: string[] }> = {
  releases: { bg: "#E6EDF7", phones: ["#D9E27A", "#7BA7D9", "#1F2A4D"] },
  market: { bg: "#FDF3D7", phones: ["#22242B"] },
  rules: { bg: "#ECEEF2", phones: ["#8A8F98"] },
  tips: { bg: "#E3F3EE", phones: ["#5B8F75"] },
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

/** The first story is a big card with the cover on top; the rest are compact rows (screen 08). */
export function NewsCard({ item, hero, onPress }: { item: NewsItem; hero?: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  const meta = `${newsWhen(item, lang, t)} · ${readTime(item.readMinutes, t)}`;
  if (hero) {
    return (
      <Pressable onPress={onPress} style={{ backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden", ...shadow.card }}>
        <NewsCover item={item} height={150} />
        <View style={{ padding: 16, gap: 6 }}>
          <CategoryTag category={item.category} />
          <Txt v="title">{item.title}</Txt>
          <Txt v="caption" color="ink-muted">{meta}</Txt>
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable onPress={onPress} style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, gap: 12, flexDirection: "row", ...shadow.card }}>
      <View style={{ width: 88, height: 88, borderRadius: radius.md, overflow: "hidden" }}>
        <NewsCover item={item} height={88} compact />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <CategoryTag category={item.category} />
        <Txt v="label" weight={600} numberOfLines={3}>{item.title}</Txt>
        <Txt v="caption" color="ink-muted">{meta}</Txt>
      </View>
    </Pressable>
  );
}
