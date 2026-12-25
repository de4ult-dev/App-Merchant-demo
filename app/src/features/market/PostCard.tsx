import { Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

import type { MarketPost } from "../../api/types";
import { colourName } from "../../lib/colours";
import { ago, clock, ltr, money } from "../../lib/format";
import { useLang } from "../../state/settings";
import { colors, radius, shadow } from "../../theme";
import { v2 } from "../../theme/v2";
import { senderColour } from "../chat/ui";
import { Icon } from "../../ui/Icon";
import { Button } from "../../ui/kit";
import { Txt } from "../../ui/Txt";


/** The red a sold offer is written in, on every surface that says «اتباع». */
const SOLD_INK = "#b42318";
const SOLD_SOFT = "#fee4e2";

/** The offer card in the room, read off the 2x frame: a mint tag, a darker-amber perforation,
 *  the cream answer button and the pale saving pill. */
const TAG_MINT = "#daf7f2";
const TAG_MINT_INK = "#2a5c51";
const PERF = "#a96f03";
const CREAM = "#fadba4";
const SAVING_BG = "#ffd6a2";
const SAVING_INK = "#165737";
const PILL_BG = "#eaeef1";
/** The sold card in a chat, off his crop: a white ticket gone quiet, its band a pale amber. */
const SOLD_CARD = "#ffffff";
const SOLD_NAME = "#1f7a6a";
const SOLD_TAG_BG = "#e3ece8";
const SOLD_TAG_INK = "#4a6b60";
const SOLD_MODEL = "#5b6470";
const SOLD_PILL = "#eef1f4";
const SOLD_BAND = "#f6e7c8";
const SOLD_DASH = "rgba(169,111,3,0.45)";
const SOLD_PRICE = "#6b6f76";

/**
 * «اتباع» - the offer went. The room stamps it across the card the way a sold ticket is marked;
 * in a chat card the same word rides small and inline, because a stamp there would sit on the price.
 */
export function SoldStamp({ size = "lg" }: { size?: "lg" | "sm" | "md" }) {
  const { t } = useTranslation();
  const big = size === "lg";
  const mid = size === "md";
  return (
    <View
      accessibilityLabel={t("market.soldStamp")}
      style={{
        alignSelf: "flex-start",
        borderWidth: big ? 2.5 : mid ? 2 : 1.5,
        borderColor: SOLD_INK,
        borderRadius: big ? 10 : mid ? 8 : 6,
        paddingHorizontal: big ? 16 : mid ? 12 : 8,
        paddingVertical: big ? 6 : mid ? 4 : 1,
        transform: [{ rotate: "-8deg" }],
        backgroundColor: "rgba(255,255,255,0.72)",
      }}
    >
      <Txt v="caption" weight={700} style={{ color: SOLD_INK, fontSize: big ? 21 : mid ? 16 : 11.5, lineHeight: big ? 29 : mid ? 22 : 16 }}>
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

/**
 * The offer as the room draws it: a white card with the seller and the facts on top, and the price
 * band in the platform's amber under it, its top edge perforated like a ticket stub. The two ways
 * to answer sit inside the band; a sold offer carries the «اتباع» stamp across it instead.
 */
export function RoomOfferCard({
  post, onPrivate, onReply, onClose, onLongPress,
}: {
  post: MarketPost;
  onPrivate?: () => void;
  onReply?: () => void;
  onClose?: () => void;
  onLongPress?: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const rtl = lang === "ar";
  const closed = post.status === "closed";
  const seller = post.seller;
  const name = post.isMine ? t("chat.yourOffer") : seller?.displayName ?? t("market.merchant");
  const facts = [
    post.storage ? ltr(post.storage) : null,
    post.colour ? colourName(post.colour, lang) : null,
    post.condition ? t(`condition.${post.condition}`) : null,
    t("market.pcs", { n: post.quantity }),
  ].filter(Boolean) as string[];
  // A sold offer stays in the room, muted: the white half goes pale grey, the amber band a warm
  // cream, every word grey, the perforation faint, and the «اتباع» stamp crosses the dashed edge.
  const c = closed
    ? { card: "#f7f8f9", band: "#f1e9da", ink: "#8f959e", pill: "#eceef0", tagBg: "#e7e9ec", tagInk: "#9aa0a6", dash: "rgba(168,156,132,0.5)", model: "#9aa0a6" }
    : { card: colors.surface, band: v2.color.accent, ink: v2.color.onAccent, pill: PILL_BG, tagBg: TAG_MINT, tagInk: TAG_MINT_INK, dash: PERF, model: v2.color.ink };
  const ink = c.ink;
  // «سعر النهارده» and the saving he makes against it. A phone the platform has not priced, or a
  // post that matches today's price, says nothing here - the band carries the price alone.
  const today = post.todayPrice ?? null;
  const saving = today !== null && today > post.price ? today - post.price : 0;
  const showToday = today !== null && today !== post.price;
  // The words are the label; only the number is struck through, the way the frame draws it.
  // The frame's numbers, read off the 2x card and scaled back to points: a 300-wide card in a 390
  // screen, an amber band 130 tall, buttons 44 tall and 14 in from the band's edges, the price 38
  // and the model 20. Everything still eyeballed is marked in the note, not guessed into the code.
  const todayLine = (
    <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", gap: 5 }}>
      <Txt v="caption" style={{ color: ink, fontSize: 13, lineHeight: 18, opacity: 0.78 }}>{t("market.todayPrice")}</Txt>
      <Txt v="caption" ltr style={{ color: ink, fontSize: 13, lineHeight: 18, textDecorationLine: "line-through", opacity: 0.78 }}>{money(today as number)}</Txt>
    </View>
  );
  const savingPill = saving ? (
    <View style={{ paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: SAVING_BG, alignItems: "center", justifyContent: "center" }}>
      <Txt v="caption" weight={700} ltr style={{ color: SAVING_INK, fontSize: 12.5, lineHeight: 17 }}>{`-${money(saving)}`}</Txt>
    </View>
  ) : null;
  const tag = (
    <View style={{ paddingHorizontal: 10, height: 22, borderRadius: 8, backgroundColor: c.tagBg, alignItems: "center", justifyContent: "center" }}>
      <Txt v="caption" weight={700} style={{ color: c.tagInk, fontSize: 12, lineHeight: 16 }}>{t(`postType.${post.type}`)}</Txt>
    </View>
  );
  const who = (
    <Txt v="caption" weight={700} numberOfLines={1} style={{ flexShrink: 1, color: senderColour(seller?.id), fontSize: 13, lineHeight: 18, opacity: closed ? 0.45 : 1 }}>{name}</Txt>
  );
  const price = (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
      <Txt v="price-lg" ltr style={{ color: ink, fontSize: 38, lineHeight: 36 }}>{money(post.price)}</Txt>
      <Txt v="caption" weight={700} style={{ color: ink, fontSize: 14, lineHeight: 19 }}>{t("common.currency")}</Txt>
    </View>
  );
  const when = <Txt v="caption" ltr style={{ color: ink, fontSize: 12.5, lineHeight: 17, opacity: 0.8 }}>{clock(post.createdAt)}</Txt>;
  // The chat mark rides the reading edge of «كلّمه خاص»: on the right in Arabic, on the left in
  // English, so the row is pinned left-to-right and the order is written per language.
  const privateBtn = onPrivate ? (
    <Pressable
      onPress={onPrivate}
      accessibilityRole="button"
      accessibilityLabel={t("market.privateChat")}
      style={{ direction: "ltr", alignSelf: "stretch", height: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 16, backgroundColor: v2.color.primary }}
    >
      {(rtl
        ? [
            <Txt key="l" v="label" weight={700} color="on-primary" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>{t("market.privateChat")}</Txt>,
            <Icon key="i" name="chat" size={18} color="on-primary" />,
          ]
        : [
            <Icon key="i" name="chat" size={18} color="on-primary" />,
            <Txt key="l" v="label" weight={700} color="on-primary" style={{ fontSize: 15, lineHeight: 20 }}>{t("market.privateChat")}</Txt>,
          ])}
    </Pressable>
  ) : null;
  const roomBtn = onReply ? (
    <Pressable
      onPress={onReply}
      accessibilityRole="button"
      accessibilityLabel={t("market.replyInRoom")}
      style={{ alignSelf: "stretch", height: 44, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: CREAM }}
    >
      <Txt v="label" weight={700} numberOfLines={1} style={{ color: ink, fontSize: 15, lineHeight: 20 }}>{t("market.replyInRoom")}</Txt>
    </Pressable>
  ) : null;
  const closeBtn = onClose ? (
    <Pressable
      onPress={onClose}
      accessibilityRole="button"
      accessibilityLabel={t("market.close")}
      style={{ alignSelf: "stretch", height: 44, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: v2.color.primary }}
    >
      <Txt v="label" weight={700} color="on-primary" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>{t("market.close")}</Txt>
    </Pressable>
  ) : null;

  return (
    <Pressable onLongPress={onLongPress} delayLongPress={350} style={{ width: "100%", backgroundColor: c.card, borderRadius: 18, overflow: "hidden" }}>
      <View style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10, gap: 10 }}>
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 8 }}>
          {(rtl ? [<View key="tag">{tag}</View>, <View key="s" style={{ flex: 1 }} />, <View key="who">{who}</View>]
            : [<View key="who">{who}</View>, <View key="s" style={{ flex: 1 }} />, <View key="tag">{tag}</View>])}
        </View>
        <Txt v="title" weight={700} ltr numberOfLines={1} style={{ color: c.model, fontSize: 20, lineHeight: 26 }}>{`${post.brand} ${post.model}`}</Txt>
        <View style={{ direction: "ltr", flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: rtl ? "flex-end" : "flex-start" }}>
          {(rtl ? [...facts].reverse() : facts).map((f) => (
            <View key={f} style={{ paddingHorizontal: 10, height: 23, borderRadius: 12, backgroundColor: c.pill, alignItems: "center", justifyContent: "center" }}>
              <Txt v="caption" style={{ color: c.model, fontSize: 13, lineHeight: 18 }}>{f}</Txt>
            </View>
          ))}
        </View>
      </View>
      <View style={{ position: "relative", backgroundColor: c.band, borderTopWidth: 2, borderStyle: "dashed", borderTopColor: c.dash, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10 }}>
        {/* The perforation's notches: a half circle punched into each side where the band starts. */}
        <View pointerEvents="none" style={{ position: "absolute", top: -5, left: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: v2.color.sunken }} />
        <View pointerEvents="none" style={{ position: "absolute", top: -5, right: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: v2.color.sunken }} />
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 8 }}>
          {(rtl
            ? [closed ? null : <View key="when">{when}</View>, <View key="s" style={{ flex: 1 }} />, <View key="price">{price}</View>]
            : [<View key="price">{price}</View>, <View key="s" style={{ flex: 1 }} />, closed ? null : <View key="when">{when}</View>])}
        </View>
        {showToday && !closed ? (
          <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 6, justifyContent: rtl ? "flex-end" : "flex-start" }}>
            {(rtl
              ? [<View key="save">{savingPill}</View>, <View key="today">{todayLine}</View>]
              : [<View key="today">{todayLine}</View>, <View key="save">{savingPill}</View>])}
          </View>
        ) : null}
        {!closed && (post.isMine ? <View style={{ marginTop: 8 }}>{closeBtn}</View> : onPrivate ? (
          <View style={{ direction: "ltr", flexDirection: "row", gap: 9, marginTop: 8 }}>
            {(rtl ? [<View key="room" style={{ flex: 1 }}>{roomBtn}</View>, <View key="priv" style={{ flex: 1 }}>{privateBtn}</View>]
              : [<View key="priv" style={{ flex: 1 }}>{privateBtn}</View>, <View key="room" style={{ flex: 1 }}>{roomBtn}</View>])}
          </View>
        ) : null)}
        {closed ? (
          <View pointerEvents="none" style={{ position: "absolute", top: -6, left: rtl ? 10 : undefined, right: rtl ? undefined : 10 }}>
            <SoldStamp size="lg" />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * The offer as it looks in a chat once it has gone: the ticket from his own crop, muted, with the
 * «اتباع» stamp across the price band and nothing to press. Sold belongs to the offer, not to the
 * conversation, so every thread about it draws this same card.
 */
export function ChatSoldCard({ post }: { post: MarketPost }) {
  const { t } = useTranslation();
  const lang = useLang();
  const rtl = lang === "ar";
  const name = post.isMine ? t("chat.yourOffer") : post.seller?.displayName ?? t("market.merchant");
  const chips = [
    post.condition ? t(`condition.${post.condition}`) : null,
    post.storage ? ltr(post.storage) : null,
  ].filter(Boolean) as string[];
  return (
    <View style={{ backgroundColor: SOLD_CARD, borderRadius: 18, overflow: "hidden" }}>
      <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, gap: 8 }}>
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 8 }}>
          {(rtl
            ? [
                <View key="tag" style={{ paddingHorizontal: 10, height: 22, borderRadius: 8, backgroundColor: SOLD_TAG_BG, alignItems: "center", justifyContent: "center" }}>
                  <Txt v="caption" weight={700} style={{ color: SOLD_TAG_INK, fontSize: 12, lineHeight: 16 }}>{t(`postType.${post.type}`)}</Txt>
                </View>,
                <View key="s" style={{ flex: 1 }} />,
                <Txt key="who" v="caption" weight={700} numberOfLines={1} style={{ flexShrink: 1, color: SOLD_NAME, fontSize: 13, lineHeight: 18 }}>{name}</Txt>,
              ]
            : [
                <Txt key="who" v="caption" weight={700} numberOfLines={1} style={{ flexShrink: 1, color: SOLD_NAME, fontSize: 13, lineHeight: 18 }}>{name}</Txt>,
                <View key="s" style={{ flex: 1 }} />,
                <View key="tag" style={{ paddingHorizontal: 10, height: 22, borderRadius: 8, backgroundColor: SOLD_TAG_BG, alignItems: "center", justifyContent: "center" }}>
                  <Txt v="caption" weight={700} style={{ color: SOLD_TAG_INK, fontSize: 12, lineHeight: 16 }}>{t(`postType.${post.type}`)}</Txt>
                </View>,
              ])}
        </View>
        <Txt v="title" weight={700} ltr numberOfLines={1} style={{ color: SOLD_MODEL, fontSize: 20, lineHeight: 26, textAlign: "center" }}>{`${post.brand} ${post.model}`}</Txt>
        <View style={{ direction: "ltr", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
          {(rtl ? [...chips].reverse() : chips).map((f) => (
            <View key={f} style={{ paddingHorizontal: 10, height: 24, borderRadius: 12, backgroundColor: SOLD_PILL, alignItems: "center", justifyContent: "center" }}>
              <Txt v="caption" style={{ color: SOLD_MODEL, fontSize: 13, lineHeight: 18 }}>{f}</Txt>
            </View>
          ))}
        </View>
      </View>
      <View style={{ position: "relative", backgroundColor: SOLD_BAND, borderTopWidth: 2, borderStyle: "dashed", borderTopColor: SOLD_DASH, paddingHorizontal: 14, paddingVertical: 12, minHeight: 64, justifyContent: "center" }}>
        {/* The perforation's notches, punched where the white meets the band. */}
        <View pointerEvents="none" style={{ position: "absolute", top: -5, left: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: v2.color.sunken }} />
        <View pointerEvents="none" style={{ position: "absolute", top: -5, right: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: v2.color.sunken }} />
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center" }}>
          {(rtl
            ? [
                <SoldStamp key="stamp" size="md" />,
                <View key="s" style={{ flex: 1 }} />,
                <View key="price" style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
                  <Txt v="price-lg" ltr style={{ color: SOLD_PRICE, fontSize: 30, lineHeight: 34 }}>{money(post.price)}</Txt>
                  <Txt v="caption" weight={700} style={{ color: SOLD_PRICE, fontSize: 13, lineHeight: 18 }}>{t("common.currency")}</Txt>
                </View>,
              ]
            : [
                <View key="price" style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
                  <Txt v="price-lg" ltr style={{ color: SOLD_PRICE, fontSize: 30, lineHeight: 34 }}>{money(post.price)}</Txt>
                  <Txt v="caption" weight={700} style={{ color: SOLD_PRICE, fontSize: 13, lineHeight: 18 }}>{t("common.currency")}</Txt>
                </View>,
                <View key="s" style={{ flex: 1 }} />,
                <SoldStamp key="stamp" size="md" />,
              ])}
        </View>
      </View>
    </View>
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
