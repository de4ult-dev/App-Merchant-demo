import { View } from "react-native";
import { useTranslation } from "react-i18next";

import type { GroupMessage } from "../../api/types";
import { dark } from "../../theme/dark";
import { Icon } from "../../ui/Icon";
import { Line } from "../../ui/layout";
import { Txt } from "../../ui/Txt";
import { RowTime, UnreadBadge } from "./ChatRow";
import { previewIcon, previewText } from "./previewText";
import { Press } from "../../ui/Press";

const AVATAR = 54;

/**
 * The merchants' room: a row like any chat, held apart from them by a gap and a thin line.
 * The list keeps it in view, so it needs no pin mark.
 */
export function RoomRow({ last, unread, myId, onPress }: {
  /** Undefined while loading, null when nobody has written yet. */
  last?: GroupMessage | null;
  unread: number;
  myId?: string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const marker = last ? last.body || (last.attachments[0]?.kind === "audio" ? "[voice]" : last.attachments.length ? "[image]" : "") : "";
  const sender = last?.sender?.id && last.sender.id === myId ? t("chats.you") : last?.sender?.name ?? t("market.merchant");
  const icon = last && !last.deleted ? previewIcon(marker) : null;
  return (
    // Opaque: the chats pass under it.
    <View style={{ backgroundColor: dark.page, paddingBottom: 10 }}>
      <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={t("chats.enterRoom")} style={({ pressed }) => ({ backgroundColor: pressed ? dark.sunken : dark.page })}>
        <Line gap={12} style={{ paddingHorizontal: 16, minHeight: 76 }}>
          <View style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, flexShrink: 0, backgroundColor: dark.accent, alignItems: "center", justifyContent: "center" }}>
            <Icon name="users" size={26} tint={dark.onAccent} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Line gap={8}>
              <Txt v="label" weight={600} numberOfLines={1} style={{ flex: 1, minWidth: 0, color: dark.ink, fontSize: 16.5, lineHeight: 25 }}>{t("market.roomTitle")}</Txt>
              <RowTime at={last?.createdAt} unread={unread > 0} />
            </Line>
            <Line gap={6} style={{ minHeight: 22 }}>
              {icon ? <Icon name={icon} size={15} tint={dark.subtle} /> : null}
              <Txt v="body-sm" numberOfLines={1} style={{ flex: 1, minWidth: 0, color: dark.muted, fontSize: 14, lineHeight: 21 }}>
                {last ? `${sender}: ${last.deleted ? t("chat.deleted") : previewText(marker, t)}` : last === null ? t("chats.roomQuiet") : ""}
              </Txt>
              <UnreadBadge count={unread} />
            </Line>
          </View>
        </Line>
      </Press>
      <View style={{ height: 1, marginTop: 10, marginHorizontal: 16, backgroundColor: dark.borderStrong }} />
    </View>
  );
}
