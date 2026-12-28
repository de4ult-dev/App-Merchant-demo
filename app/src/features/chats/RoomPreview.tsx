import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { GroupMessage, MarketPost } from "../../api/types";
import { ago, clock, isToday, money } from "../../lib/format";
import { useLang } from "../../state/settings";
import { v2 } from "../../theme/v2";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";
import { previewText } from "./previewText";
import { badgeText } from "./unread";

const TICKET_W = 156;
const NOTCH = 16;
/** Badge, two-line name and specs, plus gaps and padding. */
const TICKET_BODY = 108;
/** Room card background; the ticket notches are painted with it. */
const CARD_BG = "#2c476c";
const MUTED_ON_CARD = "#c9d3e1";
const BADGE = {
  sale: { bg: "#dff2e6", ink: "#1f7a43" },
  wanted: { bg: "#e6e9f7", ink: "#4a4f9c" },
} as const;

/** Room card on the chats tab: online count, last message, unread badge and a strip of open offers. */
export function RoomPreview({ online, last, unread, myId, offers, forMe, onOpen, onOffer }: {
  /** Undefined while loading. */
  online?: number;
  /** Undefined while loading, null when the room has no messages. */
  last?: GroupMessage | null;
  unread: number;
  myId?: string;
  offers: MarketPost[];
  forMe: number;
  onOpen: () => void;
  onOffer: (id: string) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const rtl = lang === "ar";
  const [rowPressed, setRowPressed] = useState(false);
  const sender = last ? (last.sender?.id && last.sender.id === myId ? t("chats.you") : last.sender?.name ?? t("market.merchant")) : null;
  const said = last ? (last.deleted ? t("chat.deleted") : previewText(last.body || (last.attachments[0]?.kind === "audio" ? "[voice]" : last.attachments.length ? "[image]" : ""), t)) : "";
  return (
    <View style={{ marginHorizontal: 16, marginTop: 12, borderRadius: 22, backgroundColor: CARD_BG, overflow: "hidden" }}>
      {/* Group-chat style row; the whole row opens the room. */}
      <Pressable onPress={onOpen} onPressIn={() => setRowPressed(true)} onPressOut={() => setRowPressed(false)} accessibilityRole="button" accessibilityLabel={t("chats.enterRoom")}>
        <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12, backgroundColor: rowPressed ? "rgba(255,255,255,0.06)" : "transparent" }}>
          <View style={{ width: 46, height: 46, borderRadius: 14, flexShrink: 0, backgroundColor: v2.color.accent, alignItems: "center", justifyContent: "center" }}>
            <Icon name="bag" size={22} tint={v2.color.onAccent} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "baseline", gap: 8, minWidth: 0 }}>
              <Txt v="label" weight={700} color="on-primary" style={{ fontSize: 16, flexShrink: 0 }}>{t("market.roomTitle")}</Txt>
              <Txt v="caption" color="on-primary-muted" numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 12, textAlign: rtl ? "right" : "left" }}>
                {t("market.roomOnline", { n: online ?? 0, count: online ?? 0 })}
              </Txt>
            </View>
            {last ? (
              <Txt v="body-sm" numberOfLines={1} style={{ color: unread ? "#ffffff" : MUTED_ON_CARD, fontWeight: unread ? "600" : "400", textAlign: rtl ? "right" : "left" }}>
                <Txt v="body-sm" weight={700} style={{ color: v2.color.accent }}>{sender}: </Txt>
                {said}
              </Txt>
            ) : last === null ? (
              <Txt v="body-sm" numberOfLines={1} style={{ color: MUTED_ON_CARD, textAlign: rtl ? "right" : "left" }}>{t("chats.roomQuiet")}</Txt>
            ) : null}
          </View>
          <View style={{ alignItems: "flex-end", gap: 6, flexShrink: 0 }}>
            {last ? <Txt v="caption" weight={unread ? 700 : 400} ltr style={{ color: unread ? v2.color.accent : MUTED_ON_CARD, fontSize: 12 }}>{isToday(last.createdAt) ? clock(last.createdAt) : ago(last.createdAt, lang)}</Txt> : null}
            {unread > 0 ? (
              <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: v2.color.accent, alignItems: "center", justifyContent: "center" }}>
                <Txt v="caption" weight={700} ltr style={{ color: v2.color.onAccent, fontSize: 12, lineHeight: 16 }}>{badgeText(unread)}</Txt>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>

      {/* Each ticket opens the room on that offer. */}
      {offers.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 14, gap: 10, paddingBottom: forMe > 0 ? 10 : 14 }}
        >
          {offers.map((post) => <TicketCard key={post.id} post={post} rtl={rtl} onPress={() => onOffer(post.id)} />)}
        </ScrollView>
      ) : null}

      {forMe > 0 ? (
        <Pressable onPress={onOpen} style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingBottom: 14 }}>
          <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: "rgba(242,165,26,0.18)", alignItems: "center", justifyContent: "center" }}>
            <Txt v="caption" weight={700} ltr style={{ color: v2.color.accent, fontSize: 12, lineHeight: 16 }}>{String(forMe)}</Txt>
          </View>
          <Txt v="caption" weight={600} color="on-primary" numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 12.5, textAlign: rtl ? "right" : "left" }}>{t("chats.newForMe")}</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One offer as a ticket: details on top, price on an amber strip, notches between them. */
function TicketCard({ post, rtl, onPress }: { post: MarketPost; rtl: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const sale = post.type === "sale";
  const badge = sale ? BADGE.sale : BADGE.wanted;
  const pieces = post.quantity === 1 ? t("chat.piecesOne") : t("chat.pieces", { count: post.quantity });
  const [pressed, setPressed] = useState(false);
  // Styles live on an inner View: Pressable style functions are dropped on some devices.
  return (
    <Pressable onPress={onPress} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} accessibilityRole="button" accessibilityLabel={`${post.brand} ${post.model}`} style={{ width: TICKET_W }}>
    <View style={{ width: TICKET_W, borderRadius: 16, backgroundColor: v2.color.card, overflow: "hidden", opacity: pressed ? 0.9 : 1 }}>
      {/* Fixed line heights keep large fonts from pushing specs under the price strip. */}
      <View style={{ height: TICKET_BODY, paddingTop: 10, paddingHorizontal: 10, gap: 4 }}>
        <View style={{ alignItems: rtl ? "flex-end" : "flex-start" }}>
          <View style={{ paddingHorizontal: 9, height: 22, borderRadius: 8, backgroundColor: badge.bg, alignItems: "center", justifyContent: "center" }}>
            <Txt v="caption" weight={700} numberOfLines={1} style={{ color: badge.ink, fontSize: 11.5, lineHeight: 16 }}>{sale ? t("chats.badgeSale") : t("chats.badgeWanted")}</Txt>
          </View>
        </View>
        <Txt v="label" weight={700} ltr numberOfLines={2} style={{ color: v2.color.ink, fontSize: 13, lineHeight: 18, height: 36, textAlign: "center" }}>{post.brand} {post.model}</Txt>
        {/* Separate Text nodes so Latin and Arabic runs keep their own order. */}
        <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6 }}>
          {post.storage ? <Txt v="caption" ltr numberOfLines={1} style={{ color: v2.color.muted, fontSize: 11.5, lineHeight: 17 }}>{post.storage}</Txt> : null}
          {post.storage && post.quantity ? <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: v2.color.border }} /> : null}
          {post.quantity ? <Txt v="caption" numberOfLines={1} style={{ color: v2.color.muted, fontSize: 11.5, lineHeight: 17 }}>{pieces}</Txt> : null}
        </View>
      </View>
      <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, backgroundColor: v2.color.accent, height: 42 }}>
        <Txt v="label" weight={700} ltr style={{ color: v2.color.onAccent, fontSize: 17, lineHeight: 24 }}>{money(post.price)}</Txt>
        <Txt v="caption" weight={600} style={{ color: v2.color.onAccent, fontSize: 11, lineHeight: 16 }}>{t("common.currency")}</Txt>
      </View>
      {/* Notches: card-coloured circles clipped at each edge. */}
      <View pointerEvents="none" style={{ position: "absolute", left: -NOTCH / 2, top: TICKET_BODY - NOTCH / 2, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: CARD_BG }} />
      <View pointerEvents="none" style={{ position: "absolute", right: -NOTCH / 2, top: TICKET_BODY - NOTCH / 2, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: CARD_BG }} />
    </View>
    </Pressable>
  );
}
