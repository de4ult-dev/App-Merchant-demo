import { Image } from "expo-image";
import { ReactNode, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import type { Attachment } from "../../api/types";
import { clock } from "../../lib/format";
import { useIsRTL } from "../../state/settings";
import { colors, radius, shadow } from "../../theme";
import { fontFamily } from "../../theme/type";
import { AuthImage } from "../../ui/AuthImage";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

const SENDER_COLOURS = ["sender-1", "sender-2", "sender-3", "sender-4"] as const;
/** Each merchant in the room gets one of the four sender colours, the same every time. */
export function senderColour(id: string | null | undefined) {
  let h = 0;
  for (const ch of id ?? "") h = (h * 31 + ch.charCodeAt(0)) | 0;
  return SENDER_COLOURS[Math.abs(h) % SENDER_COLOURS.length];
}

/**
 * The backend has no reply-to field yet, so a reply is sent as a first line "> name: snippet".
 * Bubbles draw that line as a quote block.
 */
export function splitQuote(body: string): { quote: { name: string; text: string } | null; text: string } {
  if (!body.startsWith("> ")) return { quote: null, text: body };
  const nl = body.indexOf("\n");
  const first = nl === -1 ? body.slice(2) : body.slice(2, nl);
  const rest = nl === -1 ? "" : body.slice(nl + 1);
  const colon = first.indexOf(": ");
  return {
    quote: colon === -1 ? { name: "", text: first } : { name: first.slice(0, colon), text: first.slice(colon + 2) },
    text: rest,
  };
}
export function makeQuote(name: string, text: string) {
  const snippet = text.replace(/\s+/g, " ").slice(0, 80);
  return `> ${name}: ${snippet}`;
}

export function Bubble({
  mine, senderName, senderId, body, attachments, at, pending, onLongPress, showName, onPressImage,
}: {
  mine: boolean;
  senderName?: string;
  senderId?: string | null;
  body: string;
  attachments: Attachment[];
  at: string;
  pending?: boolean;
  onLongPress?: () => void;
  showName?: boolean;
  onPressImage?: (url: string) => void;
}) {
  const { t } = useTranslation();
  const { quote, text } = splitQuote(body);
  const images = attachments.filter((a) => a.kind === "image");
  const audio = attachments.filter((a) => a.kind === "audio");
  return (
    <View style={{ flexDirection: "row", justifyContent: mine ? "flex-end" : "flex-start", paddingHorizontal: 12, marginVertical: 2 }}>
      <Pressable
        onLongPress={onLongPress}
        delayLongPress={350}
        style={{
          maxWidth: "82%",
          backgroundColor: colors[mine ? "bubble-out" : "bubble-in"],
          borderRadius: radius.lg,
          borderTopRightRadius: mine ? 4 : radius.lg,
          borderTopLeftRadius: mine ? radius.lg : 4,
          paddingHorizontal: 10,
          paddingVertical: 6,
          gap: 4,
          ...shadow.card,
        }}
      >
        {showName && !mine ? <Txt v="caption" weight={600} color={senderColour(senderId)}>{senderName}</Txt> : null}
        {quote ? (
          <View style={{ borderStartWidth: 3, borderStartColor: colors.primary, backgroundColor: "rgba(20,50,92,0.06)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
            {quote.name ? <Txt v="caption" weight={600} color="primary">{quote.name}</Txt> : null}
            <Txt v="caption" color="ink-muted" numberOfLines={2}>{quote.text}</Txt>
          </View>
        ) : null}
        {images.map((a) => (
          <Pressable key={a.key} onPress={() => a.url && onPressImage?.(a.url)} accessibilityRole="imagebutton">
            <AuthImage url={a.url} width={220} height={220} />
          </Pressable>
        ))}
        {audio.length ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="phone" size={16} color="ink-muted" />
            <Txt v="body-sm" color="ink-muted">{t("chats.voice")}</Txt>
          </View>
        ) : null}
        {text ? <Txt v="body">{text}</Txt> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-end" }}>
          <Txt v="caption" color="ink-subtle" ltr style={{ fontSize: 11, lineHeight: 14 }}>{clock(at)}</Txt>
          {mine ? <Icon name={pending ? "clock" : "check"} size={13} color="tick-sent" /> : null}
        </View>
      </Pressable>
    </View>
  );
}

export function DayDivider({ label }: { label: string }) {
  return (
    <View style={{ alignItems: "center", marginVertical: 8 }}>
      <View style={{ backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 2, ...shadow.card }}>
        <Txt v="caption" color="ink-muted">{label}</Txt>
      </View>
    </View>
  );
}

/** WhatsApp-like composer: attach, text, send. A reply shows above it. */
export function Composer({
  placeholder, onSend, onAttach, onTyping, reply, onCancelReply, disabled, above,
  attachment, onClearAttachment, error, busy,
}: {
  placeholder: string;
  onSend: (text: string) => void;
  onAttach?: () => void;
  onTyping?: () => void;
  reply?: { name: string; text: string } | null;
  onCancelReply?: () => void;
  disabled?: boolean;
  above?: ReactNode;
  /** A picked photo waiting to go with the next message. */
  attachment?: { uri: string; name: string; type: string } | null;
  onClearAttachment?: () => void;
  /** Why the last photo or message did not send: shown here instead of vanishing. */
  error?: string | null;
  busy?: boolean;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const rtl = useIsRTL();
  const [text, setText] = useState("");
  const lastTyping = useRef(0);
  const canSend = !!text.trim() || !!attachment;
  const send = () => {
    const v = text.trim();
    if ((!v && !attachment) || busy) return;
    onSend(v);
    setText("");
  };
  return (
    <View style={{ backgroundColor: colors["surface-chat"], paddingBottom: Math.max(insets.bottom, 8) }}>
      {above}
      {attachment ? (
        <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 8, marginBottom: 4, padding: 6, backgroundColor: colors.surface, borderRadius: radius.md, gap: 8 }}>
          <Image source={{ uri: attachment.uri }} style={{ width: 48, height: 48, borderRadius: 8 }} contentFit="cover" />
          <Txt v="caption" color="ink-muted" style={{ flex: 1 }}>{busy ? t("chat.sending") : t("chat.imageReady")}</Txt>
          <Pressable onPress={onClearAttachment} disabled={busy} hitSlop={8} accessibilityLabel={t("chat.removeImage")}>
            <Icon name="x" size={18} color="ink-muted" />
          </Pressable>
        </View>
      ) : null}
      {error ? (
        <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 8, marginBottom: 4, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.md, backgroundColor: colors["danger-soft"], gap: 8 }}>
          <Icon name="info" size={16} color="danger" />
          <Txt v="caption" color="danger" style={{ flex: 1 }}>{error}</Txt>
        </View>
      ) : null}
      {reply ? (
        <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 8, marginBottom: 4, padding: 8, backgroundColor: colors.surface, borderRadius: radius.md, borderStartWidth: 3, borderStartColor: colors.primary, gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Txt v="caption" weight={600} color="primary">{reply.name}</Txt>
            <Txt v="caption" color="ink-muted" numberOfLines={1}>{reply.text}</Txt>
          </View>
          <Pressable onPress={onCancelReply} hitSlop={8}><Icon name="x" size={18} color="ink-muted" /></Pressable>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, paddingHorizontal: 8, paddingTop: 6 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-end", backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 6, minHeight: 48, ...shadow.card }}>
          {onAttach ? (
            <Pressable onPress={onAttach} disabled={disabled} accessibilityLabel="attach" style={{ width: 40, height: 48, alignItems: "center", justifyContent: "center" }}>
              <Icon name="plus" color="ink-muted" />
            </Pressable>
          ) : null}
          <TextInput
            value={text}
            editable={!disabled}
            onChangeText={(v) => {
              setText(v);
              if (onTyping && Date.now() - lastTyping.current > 3000) {
                lastTyping.current = Date.now();
                onTyping();
              }
            }}
            placeholder={placeholder}
            placeholderTextColor={colors["ink-subtle"]}
            multiline
            style={[
              { flex: 1, minHeight: 48, maxHeight: 120, paddingVertical: 12, paddingHorizontal: 6, fontFamily: fontFamily[400], fontSize: 16, color: colors.ink, textAlign: rtl ? "right" : "left" },
              Platform.OS === "web" && ({ outlineStyle: "none" } as object),
            ]}
          />
        </View>
        <Pressable
          onPress={send}
          disabled={disabled || busy || !canSend}
          accessibilityLabel="send"
          style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: canSend && !busy ? colors.primary : colors["border-strong"], alignItems: "center", justifyContent: "center" }}
        >
          {busy ? <ActivityIndicator color={colors["on-primary"]} /> : <Icon name="send" color="on-primary" />}
        </Pressable>
      </View>
    </View>
  );
}
