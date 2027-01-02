import { useQuery } from "@tanstack/react-query";
import { ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { money } from "../../lib/format";
import { push } from "../../lib/nav";
import { useLang } from "../../state/settings";
import { dark } from "../../theme/dark";
import { Icon, IconName } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";
import { openBoard } from "../market/board";
import { priceText } from "../market/price";
import { Press } from "../../ui/Press";

const RING = 62;

/** The room's open offers as WhatsApp statuses: his own first, each one opening in the room. */
export function OfferStatuses({ readAt }: { /** When he last read the room: newer offers get a green ring. */ readAt?: string | null }) {
  const { t } = useTranslation();
  const rtl = useLang() === "ar";
  const board = useQuery({ ...openBoard, refetchInterval: 60_000 });
  const since = readAt ? new Date(readAt).getTime() : 0;
  const offers = (board.data?.posts ?? []).slice(0, 15);
  return (
    <View style={{ paddingTop: 16, paddingBottom: 8, gap: 10 }}>
      <Txt v="label" style={{ color: dark.muted, paddingHorizontal: 16, fontSize: 14.5, lineHeight: 22 }}>{t("chats.offerStatuses")}</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: "row", direction: rtl ? "rtl" : "ltr", gap: 8, paddingHorizontal: 12 }}>
        <Status icon="plus" text={t("market.mine")} label={t("market.postOffer")} dashed onPress={() => push("/post/new")} />
        {offers.map((post) => (
          <Status
            key={post.id}
            icon="mobile"
            text={post.price ? money(post.price) : t("market.noPriceShort")}
            label={`${t(`postType.${post.type}`)} ${post.brand} ${post.model} ${priceText(t, post.price)}`}
            fresh={new Date(post.createdAt).getTime() > since}
            onPress={() => push({ pathname: "/room", params: { offer: post.id } })}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function Status({ icon, text, label, fresh, dashed, onPress }: { icon: IconName; text: string; label: string; fresh?: boolean; dashed?: boolean; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ width: 72, alignItems: "center", gap: 5, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: RING, height: RING, borderRadius: RING / 2, borderWidth: 2, borderStyle: dashed ? "dashed" : "solid", borderColor: fresh ? dark.action : dark.subtle, backgroundColor: dashed ? "transparent" : dark.sunken, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={24} tint={dark.ink} />
      </View>
      <Txt v="caption" align="center" numberOfLines={1} style={{ color: dark.ink, fontSize: 13, lineHeight: 19 }}>{text}</Txt>
    </Press>
  );
}
