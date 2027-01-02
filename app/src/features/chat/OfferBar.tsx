import { View } from "react-native";
import { useTranslation } from "react-i18next";

import { money } from "../../lib/format";
import { dark } from "../../theme/dark";
import { Icon } from "../../ui/Icon";
import { Line } from "../../ui/layout";
import { Txt } from "../../ui/Txt";
import { SoldButton } from "../market/PostCard";

/** The offer a chat is about, held under the header like a pinned message. */
export function OfferBar({ name, storage, quantity, price, mine, sold, canClose, busy, request, onClose }: {
  name: string;
  storage?: string | null;
  quantity?: number;
  price?: number | null;
  mine?: boolean;
  sold: boolean;
  canClose: boolean;
  busy: boolean;
  /** A request is closed, not sold. */
  request: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const pieces = (n: number) => (n === 1 ? t("chat.piecesOne") : n === 2 ? t("chat.piecesTwo") : t("chat.pieces", { count: n }));
  return (
    <Line gap={10} style={{ borderTopWidth: 1, borderTopColor: dark.border, paddingHorizontal: 12, paddingVertical: 8 }}>
      <Icon name="pin" size={16} tint={dark.subtle} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="caption" weight={600} numberOfLines={1} style={{ color: dark.action, fontSize: 12.5, lineHeight: 18 }}>{t(mine ? "chat.cardMine" : "chat.cardTheirs")}</Txt>
        <Line gap={6}>
          <Txt v="caption" ltr numberOfLines={1} style={{ flexShrink: 1, color: dark.ink, fontSize: 12.5, lineHeight: 18 }}>{name}{storage ? ` · ${storage}` : ""}</Txt>
          {quantity ? <Txt v="caption" style={{ flexShrink: 0, color: dark.subtle, fontSize: 12, lineHeight: 18 }}>{pieces(quantity)}</Txt> : null}
        </Line>
      </View>
      <Line gap={4} style={{ height: 30, paddingHorizontal: 10, borderRadius: 10, backgroundColor: dark.accent }}>
        <Txt v="label" weight={700} ltr={!!price} style={{ color: dark.onAccent, fontSize: price ? 14 : 12.5, lineHeight: 18 }}>{price ? money(price) : t("market.noPriceShort")}</Txt>
        {price ? <Txt v="caption" weight={600} style={{ color: dark.onAccent, fontSize: 11, lineHeight: 16 }}>{t("common.currency")}</Txt> : null}
      </Line>
      <SoldButton sold={sold} canPress={canClose} busy={busy} request={request} onPress={onClose} />
    </Line>
  );
}
