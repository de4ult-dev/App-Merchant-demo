import { Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

import type { MarketPost } from "../../api/types";
import { colourName } from "../../lib/colours";
import { ago, clock, ltr, money } from "../../lib/format";
import { useLang } from "../../state/settings";
import { colors, radius, shadow } from "../../theme";
import { Icon } from "../../ui/Icon";
import { Button } from "../../ui/kit";
import { Txt } from "../../ui/Txt";


/** The red a sold offer is written in, on every surface that says «اتباع». */
const SOLD_INK = "#b42318";
const SOLD_SOFT = "#fee4e2";

/**
 * «اتباع» - the offer went. The room stamps it across the card the way a sold ticket is marked;
 * in a chat card the same word rides small and inline, because a stamp there would sit on the price.
 */
export function SoldStamp({ size = "lg" }: { size?: "lg" | "sm" }) {
  const { t } = useTranslation();
  const big = size === "lg";
  return (
    <View
      accessibilityLabel={t("market.soldStamp")}
      style={{
        alignSelf: "flex-start",
        borderWidth: big ? 2 : 1.5,
        borderColor: SOLD_INK,
        borderRadius: big ? 8 : 6,
        paddingHorizontal: big ? 12 : 8,
        paddingVertical: big ? 4 : 1,
        transform: [{ rotate: "-12deg" }],
        backgroundColor: "rgba(255,255,255,0.72)",
      }}
    >
      <Txt v="caption" weight={700} style={{ color: SOLD_INK, fontSize: big ? 15 : 11.5, lineHeight: big ? 22 : 16 }}>
        {t("market.soldStamp")}
      </Txt>
    </View>
  );
}

/**
 * «اتباع» on a chat's offer strip: a thing he can do, not a caption. While the offer is open the
 * seller sees it outlined; one tap marks the offer sold to the merchant he is talking to, and the
 * button fills in. A buyer sees the filled word once the offer is gone, and nothing while it lives.
 */
export function SoldButton({ sold, canPress, busy, onPress }: { sold: boolean; canPress?: boolean; busy?: boolean; onPress?: () => void }) {
  const { t } = useTranslation();
  if (!sold && !canPress) return null;
  const chip = (
    <View
      style={{
        height: 30,
        paddingHorizontal: 10,
        borderRadius: 10,
        borderWidth: sold ? 0 : 1.5,
        borderColor: SOLD_INK,
        backgroundColor: sold ? SOLD_INK : "transparent",
        alignItems: "center",
        justifyContent: "center",
        opacity: busy ? 0.55 : 1,
      }}
    >
      <Txt v="caption" weight={700} style={{ color: sold ? "#ffffff" : SOLD_INK, fontSize: 12.5, lineHeight: 17 }}>
        {t("market.soldStamp")}
      </Txt>
    </View>
  );
  if (sold || !onPress) {
    return <View accessibilityLabel={t("market.soldStamp")}>{chip}</View>;
  }
  return (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={t("market.markSold")} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {chip}
    </Pressable>
  );
}

/**
 * The same word as a quiet tag: a thread in the list says from the outside that its offer went,
 * so he knows before he opens it.
 */
export function SoldTag() {
  const { t } = useTranslation();
  return (
    <View style={{ height: 18, flexShrink: 0, paddingHorizontal: 6, borderRadius: 6, backgroundColor: SOLD_SOFT, alignItems: "center", justifyContent: "center" }}>
      <Txt v="caption" weight={700} style={{ color: SOLD_INK, fontSize: 10, lineHeight: 14 }}>{t("market.soldStamp")}</Txt>
    </View>
  );
}

/** The Sell / Wanted tag of the design system: amber for selling, navy-soft for wanted, green when sold. */
export function PostTag({ post }: { post: MarketPost }) {
  const { t } = useTranslation();
  const sold = post.status === "closed";
  const sale = post.type === "sale";
  const bg = sold ? colors["success-soft"] : sale ? colors.accent : colors["primary-soft"];
  const fg = sold ? "success" : sale ? "on-accent" : "primary";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 9, height: 24 }}>
      <Icon name={sold ? "check" : sale ? "tag" : "search"} size={12} color={fg} strokeWidth={2.4} />
      <Txt v="caption" weight={700} color={fg}>{sold ? (post.outcome === "sold" ? t("market.sold") : t("market.closed")) : t(`postType.${post.type}`)}</Txt>
    </View>
  );
}

export function postFacts(post: MarketPost, lang: "ar" | "en", t: TFunction) {
  return [
    post.condition ? t(`condition.${post.condition}`) : null,
    post.storage ? ltr(post.storage) : null,
    t("market.pcs", { n: post.quantity }),
    post.colour ? colourName(post.colour, lang) : null,
  ].filter(Boolean).join(" · ");
}

/** A trade post as it appears inside the market room (TradePostCard / InRoom). */
export function RoomPostCard({ post, onReply, onClose, onLongPress }: { post: MarketPost; onReply?: () => void; onClose?: () => void; onLongPress?: () => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  const closed = post.status === "closed";
  const spine = closed ? colors.success : post.type === "sale" ? colors.accent : colors.primary;
  return (
    <Pressable onLongPress={onLongPress} delayLongPress={350} style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, gap: 8, ...shadow.card, opacity: closed ? 0.7 : 1, borderStartWidth: 5, borderStartColor: spine }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <PostTag post={post} />
        <Txt v="title" ltr style={{ flex: 1, fontSize: 17, lineHeight: 24 }} numberOfLines={1}>{`${post.brand} ${post.model}`}</Txt>
      </View>
      {/* The price is what this screen is about, so it is the biggest thing on the card. */}
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <Txt v="price-lg" ltr>{money(post.price)}</Txt>
        <Txt v="label" color="ink-muted">{t("common.currency")}</Txt>
        <Txt v="caption" color="ink-subtle">{post.type === "sale" ? t("market.each") : t("market.upTo")}</Txt>
      </View>
      <Txt v="caption" color="ink-muted">{postFacts(post, lang, t)}</Txt>
      {post.notes ? <Txt v="body-sm" color="ink-muted">{post.notes}</Txt> : null}
      {!closed ? (
        <View style={{ flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
          {post.isMine ? (
            <Button kind="secondary" size="sm" label={t("market.close")} onPress={onClose} full />
          ) : (
            <Button kind="secondary" size="sm" icon="chat" label={t("market.replyPrivately")} onPress={onReply} full />
          )}
        </View>
      ) : null}
      <Txt v="caption" color="ink-subtle" style={{ alignSelf: "flex-end", fontSize: 11, lineHeight: 14 }} ltr>{clock(post.createdAt)}</Txt>
    </Pressable>
  );
}

/** The compact card in the open-offers list (screen 20). */
export function OfferListCard({ post, onContact, onClose }: { post: MarketPost; onContact: () => void; onClose?: () => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  const s = post.seller;
  const spine = post.status === "closed" ? colors.success : post.type === "sale" ? colors.accent : colors.primary;
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, gap: 8, ...shadow.card, borderStartWidth: 5, borderStartColor: spine }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <PostTag post={post} />
        <Txt v="title" ltr style={{ flex: 1, fontSize: 17, lineHeight: 24 }} numberOfLines={1}>{`${post.brand} ${post.model}`}</Txt>
      </View>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <Txt v="price" ltr>{money(post.price)}</Txt>
        <Txt v="label" color="ink-muted">{t("common.currency")}</Txt>
        <Txt v="caption" color="ink-subtle">{post.type === "sale" ? t("market.each") : t("market.upTo")}</Txt>
      </View>
      <Txt v="caption" color="ink-muted">{postFacts(post, lang, t)}</Txt>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors["surface-sunken"], alignItems: "center", justifyContent: "center" }}>
          <Txt v="caption" weight={700} color="primary">{(s?.displayName ?? "؟").slice(0, 1)}</Txt>
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Txt v="caption" weight={600} numberOfLines={1}>{post.isMine ? t("market.mine") : s?.displayName ?? t("market.merchant")}</Txt>
            {s?.verified ? <Icon name="verified" size={14} color="primary" /> : null}
          </View>
          <Txt v="caption" color="ink-muted">{[s?.area, t("offers.ago", { t: ago(post.createdAt, lang) })].filter(Boolean).join(" · ")}</Txt>
        </View>
        {post.isMine ? (
          <Button kind="secondary" size="sm" label={t("market.close")} onPress={onClose} />
        ) : (
          <Button kind="secondary" size="sm" icon="chat" label={t("offers.contact")} onPress={onContact} />
        )}
      </View>
    </View>
  );
}
