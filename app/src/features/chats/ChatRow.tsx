import { View } from "react-native";
import { useTranslation } from "react-i18next";

import type { Chat } from "../../api/types";
import { ago, clock, isToday } from "../../lib/format";
import { useLang } from "../../state/settings";
import { dark } from "../../theme/dark";
import { Icon } from "../../ui/Icon";
import { Line } from "../../ui/layout";
import { Txt } from "../../ui/Txt";
import { Avatar } from "../chat/Avatar";
import { Ticks } from "../chat/Bubble";
import { ClosedTag } from "../market/PostCard";
import { previewIcon, previewText } from "./previewText";
import { badgeText } from "./unread";
import { Press } from "../../ui/Press";

const AVATAR = 54;

/** A private chat: picture, name and time, then the last message and how many are unread. */
export function ChatRow({ chat, name, onPress, onLongPress }: { chat: Chat; name: string; onPress: () => void; onLongPress: () => void }) {
  const { t } = useTranslation();
  const post = typeof chat.post === "object" && chat.post ? chat.post : null;
  const last = chat.lastMessage;
  const preview = previewText(chat.lastMessage?.preview, t);
  const icon = previewIcon(chat.lastMessage?.preview);
  return (
    <Press
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={`${name}، ${preview}`}
      style={({ pressed }) => ({ backgroundColor: pressed ? dark.sunken : dark.page })}
    >
      <Line gap={12} style={{ paddingHorizontal: 16 }}>
        <Avatar id={chat.counterpart?.id} name={name} size={AVATAR} />
        <View style={{ flex: 1, minWidth: 0, gap: 1, minHeight: 76, justifyContent: "center", paddingVertical: 10 }}>
          <Line gap={8}>
            <Txt v="label" weight={600} numberOfLines={1} style={{ flex: 1, minWidth: 0, color: dark.ink, fontSize: 16.5, lineHeight: 25 }}>{name}</Txt>
            <RowTime at={chat.lastMessage?.at} unread={chat.unreadCount > 0} />
          </Line>
          {post ? (
            <Line gap={6}>
              <Txt v="caption" numberOfLines={1} style={{ flexShrink: 1, color: dark.link, fontSize: 12.5, lineHeight: 18 }}>{t("chat.about")} {post.brand} {post.model}</Txt>
              {post.status === "closed" ? <ClosedTag /> : null}
            </Line>
          ) : null}
          <Line gap={6} style={{ minHeight: 22 }}>
            {last?.mine ? <Ticks deliveredAt={last.deliveredAt} readAt={last.readAt} ink={dark.subtle} /> : null}
            {icon ? <Icon name={icon} size={15} tint={dark.subtle} /> : null}
            <Txt v="body-sm" numberOfLines={1} style={{ flex: 1, minWidth: 0, color: dark.muted, fontSize: 14, lineHeight: 21 }}>{preview}</Txt>
            {chat.muted ? <Icon name="bell-off" size={15} tint={dark.subtle} /> : null}
            {chat.pinned ? <Icon name="pin" size={15} tint={dark.subtle} /> : null}
            <UnreadBadge count={chat.unreadCount} />
          </Line>
        </View>
      </Line>
    </Press>
  );
}

/** Today's hour, or how long ago. Green while something is unread. */
export function RowTime({ at, unread }: { at?: string; unread: boolean }) {
  const lang = useLang();
  if (!at) return null;
  return <Txt v="caption" weight={unread ? 600 : 400} ltr style={{ color: unread ? dark.action : dark.subtle, fontSize: 12, lineHeight: 18 }}>{isToday(at) ? clock(at) : ago(at, lang)}</Txt>;
}

export function UnreadBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: dark.action, alignItems: "center", justifyContent: "center" }}>
      <Txt v="caption" weight={700} ltr style={{ color: dark.onAction, fontSize: 12, lineHeight: 16 }}>{badgeText(count)}</Txt>
    </View>
  );
}
