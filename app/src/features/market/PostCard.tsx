import { View } from "react-native";
import { useTranslation } from "react-i18next";

import type { MarketPost } from "../../api/types";
import { colourName } from "../../lib/colours";
import { clock, ltr, money } from "../../lib/format";
import { useLang } from "../../state/settings";
import { dark } from "../../theme/dark";
import { senderInk } from "../chat/sender";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";
import { Press } from "../../ui/Press";


/** Tones that only live on the amber band. */
const PERF = "#a96f03";
const CREAM = "#fadba4";

/**
 * The mark a closed offer wears: a stamp on room cards, a small inline tag in chat cards. A sale
 * that closed is sold; a request that closed is bought, which is the same moment from the other
 * side of the deal, so each kind keeps its own word.
 */
export function ClosedStamp({ size = "lg", request }: { size?: "lg" | "sm"; request?: boolean }) {
  const { t } = useTranslation();
  const big = size === "lg";
  return (
    <View
      accessibilityLabel={request ? t("market.boughtStamp") : t("market.soldStamp")}
      style={{
        alignSelf: "flex-start",
        borderWidth: big ? 2.5 : 1.5,
        borderColor: dark.danger,
        borderRadius: big ? 10 : 6,
        paddingHorizontal: big ? 16 : 8,
        paddingVertical: big ? 6 : 1,
        transform: [{ rotate: "-8deg" }],
        backgroundColor: dark.card,
      }}
    >
      <Txt v="caption" weight={700} style={{ color: dark.danger, fontSize: big ? 21 : 11.5, lineHeight: big ? 29 : 16 }}>
        {request ? t("market.boughtStamp") : t("market.soldStamp")}
      </Txt>
    </View>
  );
}

/**
 * The one control on a chat's offer strip. On a sale it marks the offer sold to this chat's
 * merchant; on a request it closes the request, which is the same idea from the other side. Buyers
 * only see the mark once the offer is closed.
 */
export function SoldButton({ sold, canPress, busy, onPress, request }: { sold: boolean; canPress?: boolean; busy?: boolean; onPress?: () => void; request?: boolean }) {
  const { t } = useTranslation();
  if (!sold && !canPress) return null;
  // A request is closed, not sold: he is the one buying, so the same control says close the offer
  // and, once it is closed, the purchase is what happened.
  const word = sold ? (request ? t("market.boughtStamp") : t("market.soldStamp")) : request ? t("market.close") : t("market.soldStamp");
  const chip = (
    <View
      style={{
        height: 30,
        paddingHorizontal: 10,
        borderRadius: 10,
        borderWidth: sold ? 0 : 1.5,
        borderColor: dark.danger,
        backgroundColor: sold ? dark.danger : "transparent",
        alignItems: "center",
        justifyContent: "center",
        opacity: busy ? 0.55 : 1,
      }}
    >
      <Txt v="caption" weight={700} style={{ color: sold ? dark.page : dark.danger, fontSize: 12.5, lineHeight: 17 }}>
        {word}
      </Txt>
    </View>
  );
  if (sold || !onPress) {
    return <View accessibilityLabel={word}>{chip}</View>;
  }
  return (
    <Press onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={request ? t("market.close") : t("market.markSold")} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {chip}
    </Press>
  );
}

/** Small tag for a chat list row whose offer is closed. The row carries the offer's status but not
 *  its kind, so it says the one thing true of both: the offer is closed. */
export function ClosedTag() {
  const { t } = useTranslation();
  return (
    <View style={{ height: 18, flexShrink: 0, paddingHorizontal: 6, borderRadius: 6, backgroundColor: dark.dangerSoft, alignItems: "center", justifyContent: "center" }}>
      <Txt v="caption" weight={700} style={{ color: dark.danger, fontSize: 10, lineHeight: 14 }}>{t("market.closed")}</Txt>
    </View>
  );
}

function cardTones(closed: boolean) {
  return closed
    ? { card: dark.card, band: "#2a2620", ink: dark.subtle, pill: dark.sunken, tagBg: dark.sunken, tagInk: dark.subtle, dash: dark.borderStrong, model: dark.subtle }
    : { card: dark.bubbleIn, band: dark.accent, ink: dark.onAccent, pill: dark.raised, tagBg: dark.actionSoft, tagInk: dark.actionInk, dash: PERF, model: dark.ink };
}

/** Room offer card: seller and details on top, perforated amber price band with the reply actions. */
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
  // Sold offers stay in the room, muted, with the stamp across the perforation.
  const c = cardTones(closed);
  const ink = c.ink;
  // For the eye only: the price list's number, whatever the merchant asks.
  const today = post.todayPrice ?? null;
  // The frame's numbers, read off the 2x card and scaled back to points: a 300-wide card in a 390
  // screen, an amber band 130 tall, buttons 44 tall and 14 in from the band's edges, the price 38
  // and the model 20. Everything still eyeballed is marked in the note, not guessed into the code.
  const todayLine = (
    <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", gap: 5 }}>
      <Txt v="caption" style={{ color: ink, fontSize: 12.5, lineHeight: 17, opacity: 0.78 }}>{t("market.todayPrice")}</Txt>
      <Txt v="caption" ltr style={{ color: ink, fontSize: 12.5, lineHeight: 17, opacity: 0.78 }}>{money(today)}</Txt>
      <Txt v="caption" style={{ color: ink, fontSize: 12.5, lineHeight: 17, opacity: 0.78 }}>{t("common.currency")}</Txt>
    </View>
  );
  const tag = (
    <View style={{ paddingHorizontal: 10, height: 22, borderRadius: 8, backgroundColor: c.tagBg, alignItems: "center", justifyContent: "center" }}>
      <Txt v="caption" weight={700} style={{ color: c.tagInk, fontSize: 12, lineHeight: 16 }}>{t(`postType.${post.type}`)}</Txt>
    </View>
  );
  const who = (
    <Txt v="caption" weight={700} numberOfLines={1} style={{ flexShrink: 1, color: post.isMine ? dark.action : senderInk(seller?.id), fontSize: 13, lineHeight: 18, opacity: closed ? 0.45 : 1 }}>{name}</Txt>
  );
  const price = post.price ? (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
      <Txt v="price-lg" ltr style={{ color: ink, fontSize: 38, lineHeight: 36 }}>{money(post.price)}</Txt>
      <Txt v="caption" weight={700} style={{ color: ink, fontSize: 14, lineHeight: 19 }}>{t("common.currency")}</Txt>
    </View>
  ) : (
    <Txt v="title" weight={700} style={{ color: ink, fontSize: 21, lineHeight: 36 }}>{t("market.noPrice")}</Txt>
  );
  const when = <Txt v="caption" ltr style={{ color: ink, fontSize: 12.5, lineHeight: 17, opacity: 0.8 }}>{clock(post.createdAt)}</Txt>;
  // Pinned ltr with the order written per language so the icon sits at the reading edge.
  const privateBtn = onPrivate ? (
    <Press
      onPress={onPrivate}
      accessibilityRole="button"
      accessibilityLabel={t("market.privateChat")}
      style={{ direction: "ltr", alignSelf: "stretch", height: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 16, backgroundColor: dark.onAccent }}
    >
      {(rtl
        ? [
            <Txt key="l" v="label" weight={700} numberOfLines={1} style={{ color: CREAM, fontSize: 15, lineHeight: 20 }}>{t("market.privateChat")}</Txt>,
            <Icon key="i" name="chat" size={18} tint={CREAM} />,
          ]
        : [
            <Icon key="i" name="chat" size={18} tint={CREAM} />,
            <Txt key="l" v="label" weight={700} style={{ color: CREAM, fontSize: 15, lineHeight: 20 }}>{t("market.privateChat")}</Txt>,
          ])}
    </Press>
  ) : null;
  const roomBtn = onReply ? (
    <Press
      onPress={onReply}
      accessibilityRole="button"
      accessibilityLabel={t("market.replyInRoom")}
      style={{ alignSelf: "stretch", height: 44, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: CREAM }}
    >
      <Txt v="label" weight={700} numberOfLines={1} style={{ color: ink, fontSize: 15, lineHeight: 20 }}>{t("market.replyInRoom")}</Txt>
    </Press>
  ) : null;
  const closeBtn = onClose ? (
    <Press
      onPress={onClose}
      accessibilityRole="button"
      accessibilityLabel={t("market.close")}
      style={{ alignSelf: "stretch", height: 44, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: dark.onAccent }}
    >
      <Txt v="label" weight={700} numberOfLines={1} style={{ color: CREAM, fontSize: 15, lineHeight: 20 }}>{t("market.close")}</Txt>
    </Press>
  ) : null;

  return (
    <Press onLongPress={onLongPress} delayLongPress={350} style={{ width: "100%", backgroundColor: c.card, borderRadius: 18, overflow: "hidden" }}>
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
        <View pointerEvents="none" style={{ position: "absolute", top: -5, left: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: dark.page }} />
        <View pointerEvents="none" style={{ position: "absolute", top: -5, right: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: dark.page }} />
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 8 }}>
          {/* A sold card carries the stamp in this row, on the side the language reads from, so it
              sits beside the price instead of floating over the band's far edge. */}
          {(rtl
            ? [<View key="price">{price}</View>, <View key="s" style={{ flex: 1 }} />, closed ? null : <View key="when">{when}</View>, closed ? <View key="stamp"><ClosedStamp size="lg" request={post.type === "wanted"} /></View> : null]
            : [closed ? <View key="stamp"><ClosedStamp size="lg" request={post.type === "wanted"} /></View> : null, closed ? null : <View key="when">{when}</View>, <View key="s" style={{ flex: 1 }} />, <View key="price">{price}</View>])}
        </View>
        {today !== null && !closed ? <View style={{ alignItems: rtl ? "flex-end" : "flex-start" }}>{todayLine}</View> : null}
        {!closed && (post.isMine ? <View style={{ marginTop: 8 }}>{closeBtn}</View> : onPrivate ? (
          <View style={{ direction: "ltr", flexDirection: "row", gap: 9, marginTop: 8 }}>
            {(rtl ? [<View key="room" style={{ flex: 1 }}>{roomBtn}</View>, <View key="priv" style={{ flex: 1 }}>{privateBtn}</View>]
              : [<View key="priv" style={{ flex: 1 }}>{privateBtn}</View>, <View key="room" style={{ flex: 1 }}>{roomBtn}</View>])}
          </View>
        ) : null)}
      </View>
    </Press>
  );
}
