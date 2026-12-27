import { useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from "expo-audio";
import { Image } from "expo-image";
import { ComponentRef, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Dimensions, Keyboard, LayoutAnimation, Modal, PanResponder, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Check } from "lucide-react-native";

import { absoluteFileUrl } from "../../api/client";
import { tokens } from "../../api/tokens";
import type { Attachment, ReplyTo } from "../../api/types";
import { clock } from "../../lib/format";
import { useIsRTL } from "../../state/settings";
import { colors, radius, shadow } from "../../theme";
import { v2 } from "../../theme/v2";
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
  mine, invert, senderName, senderId, body, attachments, at, pending, deliveredAt, readAt, onLongPress, showName, onPressImage,
  replyTo, onSwipeReply, onPressReply, highlight,
}: {
  mine: boolean;
  /** Room colouring: own messages tinted, others white. */
  invert?: boolean;
  senderName?: string;
  senderId?: string | null;
  body: string;
  attachments: Attachment[];
  at: string;
  pending?: boolean;
  /** The other side's app has it, and they have read it. Only drawn on my own messages. */
  deliveredAt?: string | null;
  readAt?: string | null;
  onLongPress?: () => void;
  showName?: boolean;
  onPressImage?: (url: string) => void;
  /** The message this one answers, drawn as a quote above the body. */
  replyTo?: ReplyTo | null;
  /** Swipe anywhere on the row to answer the message. */
  onSwipeReply?: () => void;
  /** Tapping the quote jumps to the message it answers. */
  onPressReply?: (messageId: string) => void;
  /** Set for a moment after a jump, so the eye finds the message it landed on. */
  highlight?: boolean;
}) {
  const { t } = useTranslation();
  const rtl = useIsRTL();
  const { quote, text } = splitQuote(body);
  // Swipe the whole row to reply. The offset goes straight to the animated value, so nothing
  // re-renders while dragging.
  const [shift] = useState(() => new Animated.Value(0));
  const replyHint = shift.interpolate({ inputRange: [-96, 0, 96], outputRange: [1, 0, 1], extrapolate: "clamp" });
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
        onPanResponderMove: (_e, g) => shift.setValue(Math.max(-96, Math.min(96, g.dx))),
        onPanResponderRelease: (_e, g) => {
          if (Math.abs(g.dx) > 56) onSwipeReply?.();
          Animated.spring(shift, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(shift, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
      }),
    [onSwipeReply, shift],
  );
  // Flash once when a jump lands on this message.
  const [flash] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!highlight) return;
    flash.setValue(0);
    Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 140, useNativeDriver: true }),
      Animated.delay(650),
      Animated.timing(flash, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]).start();
  }, [highlight, flash]);
  const images = attachments.filter((a) => a.kind === "image");
  const audio = attachments.filter((a) => a.kind === "audio");
  return (
    <View
      {...pan.panHandlers}
      style={{
        direction: "ltr",
        flexDirection: "row",
        // Own messages sit at the reading end. Pinned ltr with explicit sides so nothing mirrors twice.
        justifyContent: mine ? (rtl ? "flex-start" : "flex-end") : rtl ? "flex-end" : "flex-start",
        paddingHorizontal: 12,
        marginVertical: 3,
      }}
    >
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, justifyContent: "center", opacity: replyHint, [mine === rtl ? "right" : "left"]: 10 }}>
        <Icon name="reply" size={18} tint={v2.color.primary} />
      </Animated.View>
      <Animated.View style={{ maxWidth: "82%", transform: [{ translateX: shift }] }}>
      <Pressable
        onLongPress={onLongPress}
        delayLongPress={350}
        style={{
          // What the other side sent is the tinted bubble; what I sent is white on the tinted
          // page, which is how the chat frame reads.
          backgroundColor: mine === !!invert ? v2.color.bubbleIn : v2.color.bubbleOut,
          borderRadius: 16,
          // A photo runs to the edge of the bubble, like a chat app people already know; the text
          // block underneath gets the padding back.
          paddingHorizontal: images.length ? 0 : 12,
          paddingVertical: images.length ? 0 : 9,
          gap: images.length ? 0 : 5,
          overflow: "hidden",
        }}
      >
        {/* The flash after a jump: behind the words, above the bubble, never in the way of a touch. */}
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, backgroundColor: colors["primary-soft"], opacity: flash }} />
        {showName && !mine ? <Txt v="caption" weight={600} color={senderColour(senderId)} style={{ paddingHorizontal: images.length ? 10 : 0, paddingTop: images.length ? 6 : 0 }}>{senderName}</Txt> : null}
        {replyTo ? (
          <Pressable
            onPress={() => onPressReply?.(replyTo.id)}
            disabled={!onPressReply}
            accessibilityRole="button"
            accessibilityLabel={t("chat.jumpToReply")}
            style={{ marginHorizontal: images.length ? 8 : 0, marginTop: images.length ? 6 : 0, borderStartWidth: 3, borderStartColor: colors.primary, backgroundColor: "rgba(20,50,92,0.06)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}
          >
            <Txt v="caption" weight={600} color="primary">{replyTo.sender?.name ?? ""}</Txt>
            <Txt v="caption" color="ink-muted" numberOfLines={2}>
              {replyTo.body || (replyTo.attachmentKind === "audio" ? t("chats.voice") : t("chats.photo"))}
            </Txt>
          </Pressable>
        ) : null}
        {quote ? (
          <View style={{ marginHorizontal: images.length ? 8 : 0, marginTop: images.length ? 6 : 0, borderStartWidth: 3, borderStartColor: colors.primary, backgroundColor: "rgba(20,50,92,0.06)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
            {quote.name ? <Txt v="caption" weight={600} color="primary">{quote.name}</Txt> : null}
            <Txt v="caption" color="ink-muted" numberOfLines={2}>{quote.text}</Txt>
          </View>
        ) : null}
        {/* Several photos sent together read as one album, the way a chat app shows them: a
            grid of square tiles inside one bubble, not a stack of full-size pictures. */}
        {images.length > 1 ? (
          <View style={{ width: 246, flexDirection: "row", flexWrap: "wrap", gap: 2, marginTop: 1 }}>
            {images.slice(0, 4).map((a, i) => (
              <Pressable
                key={a.key}
                onPress={() => a.url && onPressImage?.(a.url)}
                onLongPress={onLongPress}
                delayLongPress={350}
                accessibilityRole="imagebutton"
                style={{ position: "relative", width: images.length === 2 ? 122 : images.length === 3 ? (i === 0 ? 246 : 122) : 122, height: images.length === 3 && i === 0 ? 160 : 122 }}
              >
                <AuthImage url={a.url} width={images.length === 3 && i === 0 ? 246 : 122} height={images.length === 3 && i === 0 ? 160 : 122} radius={0} />
                {i === 3 && images.length > 4 ? (
                  <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(11,18,32,0.55)" }}>
                    <Txt v="title" color="on-primary">+{images.length - 4}</Txt>
                  </View>
                ) : null}
              </Pressable>
            ))}
          </View>
        ) : null}
        {(images.length === 1 ? images : []).map((a) => (
          <Pressable
            key={a.key}
            onPress={() => a.url && onPressImage?.(a.url)}
            onLongPress={onLongPress}
            delayLongPress={350}
            accessibilityRole="imagebutton"
            style={{ position: "relative", marginTop: 1 }}
          >
            <AuthImage url={a.url} width={246} maxHeight={340} radius={0} />
            {/* The time sits on the picture over a soft scrim, the way a chat photo is read at a
                glance, and only when there is no caption line to carry it. */}
            {!text ? (
              <View
                style={{
                  position: "absolute",
                  bottom: 6,
                  end: 6,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderRadius: radius.pill,
                  backgroundColor: "rgba(10,18,32,0.45)",
                }}
              >
                <Txt v="caption" color="on-primary" ltr style={{ fontSize: 11, lineHeight: 14 }}>{clock(at)}</Txt>
                {mine ? <Ticks pending={pending} deliveredAt={deliveredAt} readAt={readAt} size={12} on="on-primary" /> : null}
              </View>
            ) : null}
          </Pressable>
        ))}
        {audio.map((a) => (a.url ? <VoiceNote key={a.key} url={a.url} mine={mine} onLongPress={onLongPress} /> : null))}
        {text ? (
          <Txt v="body" style={{ color: v2.color.ink, fontSize: 14, lineHeight: 22, paddingHorizontal: images.length ? 12 : 0, paddingTop: images.length ? 8 : 0 }}>{text}</Txt>
        ) : null}
        {text || !images.length ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: rtl ? "flex-start" : "flex-end", paddingHorizontal: images.length ? 12 : 0, paddingBottom: images.length ? 6 : 0 }}>
            <Txt v="caption" color="ink-subtle" ltr style={{ color: v2.color.subtle, fontSize: 11, lineHeight: 14 }}>{clock(at)}</Txt>
            {mine ? <Ticks pending={pending} deliveredAt={deliveredAt} readAt={readAt} size={13} /> : null}
          </View>
        ) : null}
      </Pressable>
      </Animated.View>
    </View>
  );
}

/**
 * The mark on a message I sent: a clock while it is still going, one tick when the server has it,
 * two when the other side's app has it, and two in blue when they have opened the thread.
 */
const READ_BLUE = "#2E7CF6";

function Ticks({ pending, deliveredAt, readAt, size, on }: { pending?: boolean; deliveredAt?: string | null; readAt?: string | null; size: number; on?: "on-primary" }) {
  if (pending) return <Icon name="clock" size={size} color={on ?? "tick-sent"} />;
  // Read is the one colour in the thread that is not in the palette: the blue a read receipt is
  // everywhere. If the design system ever grows one, this literal becomes its token.
  const colour = readAt ? READ_BLUE : colors[on ?? "tick-sent"];
  if (!deliveredAt && !readAt) return <Check size={size} color={colour} strokeWidth={2.4} />;
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Check size={size} color={colour} strokeWidth={2.4} />
      <View style={{ marginStart: -size * 0.35 }}>
        <Check size={size} color={colour} strokeWidth={2.4} />
      </View>
    </View>
  );
}

export function DayDivider({ label }: { label: string }) {
  return (
    <View style={{ alignItems: "center", marginVertical: 10 }}>
      <View style={{ backgroundColor: v2.color.card, borderRadius: v2.radius.pill, paddingHorizontal: 14, paddingVertical: 5 }}>
        <Txt v="caption" color="ink-muted" style={{ color: v2.color.subtle, fontSize: 11.5, lineHeight: 16 }}>{label}</Txt>
      </View>
    </View>
  );
}

/** A stable set of bars per file, so the waveform looks the same every time it is drawn. */
function waveform(seed: string, count = 26) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Array.from({ length: count }, (_, i) => {
    h = (h * 1103515245 + 12345 + i * 7919) | 0;
    return 6 + (Math.abs(h) % 18);
  });
}

function mmss(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * The bytes of a protected file, with the token, as a data URL the player can take directly. The url
 * goes through absoluteFileUrl first: a file url the server built from a localhost PUBLIC_BASE_URL is
 * unreachable from a phone, and this path is exactly where that used to be missed.
 */
function dataUrlFor(url: string): Promise<string> {
  return fetch(url, { headers: tokens.access ? { authorization: `Bearer ${tokens.access}` } : undefined })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.blob();
    })
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("read failed"));
          reader.readAsDataURL(blob);
        }),
    );
}

/** A voice note: play/pause, a waveform that fills as it plays, and its length. */
export function VoiceNote({ url, mine, onLongPress }: { url: string; mine: boolean; onLongPress?: () => void }) {
  const { t } = useTranslation();
  const rtl = useIsRTL();
  const local = /^(file:|content:|blob:|data:)/.test(url);
  // One reachable address for every path this bubble takes - the byte fetch, the web blob and the
  // player's own source - so no new path can skip the loopback rewrite again.
  const target = useMemo(() => absoluteFileUrl(url), [url]);
  // The browser cannot put an Authorization header on an audio request, so on the web the file is
  // fetched with the token into a blob URL first, exactly like a protected image.
  const [webUri, setWebUri] = useState<string | null>(null);
  // A phone player that could not open the protected url gets the file itself instead.
  const [fetchedUri, setFetchedUri] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [stalled, setStalled] = useState(false);
  const tried = useRef(false);
  useEffect(() => {
    if (local || Platform.OS !== "web") return;
    let alive = true;
    let objectUrl: string | null = null;
    fetch(target, { headers: tokens.access ? { authorization: `Bearer ${tokens.access}` } : undefined })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.blob();
      })
      .then((blob) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(blob);
        setWebUri(objectUrl);
      })
      .catch((e: any) => {
        if (alive) setFetchError(String(e?.message ?? "error"));
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [target, local]);
  const source = useMemo(() => {
    if (local) return { uri: url };
    if (Platform.OS === "web") return webUri ? { uri: webUri } : null;
    if (fetchedUri) return { uri: fetchedUri };
    return { uri: target, headers: tokens.access ? { authorization: `Bearer ${tokens.access}` } : undefined };
  }, [url, target, local, webUri, fetchedUri]);
  // The player reports its position every 500 ms by default, so the waveform filled in jumps of
  // half a second. Ten updates a second make it move with the voice.
  const player = useAudioPlayer(source, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const problem = status?.error ?? null;

  // A phone player that never reports anything - neither loaded nor an error - is the one case that
  // left the bubble spinning forever. If the file has not loaded in a few seconds, take over.
  useEffect(() => {
    if (status?.isLoaded) return;
    const timer = setTimeout(() => setStalled(true), 3500);
    return () => clearTimeout(timer);
  }, [status?.isLoaded, source]);

  // The phone's player did not accept the url: pull the bytes with the token and hand it the file
  // itself. If that fails too, the bubble says why instead of looking dead.
  useEffect(() => {
    if (Platform.OS === "web" || local || (!problem && !stalled) || tried.current) return;
    tried.current = true;
    let alive = true;
    dataUrlFor(target)
      .then((dataUrl) => {
        if (alive) setFetchedUri(dataUrl);
      })
      .catch((e: any) => {
        // "network" rather than a raw ConnectException: there is nothing a merchant can do with a
        // Java stack message, and the url rewrite means this should not happen at all.
        if (alive) setFetchError(String(e?.message ?? "").startsWith("HTTP ") ? String(e.message) : "network");
      });
    return () => {
      alive = false;
    };
  }, [problem, stalled, local, target]);

  const bars = useMemo(() => waveform(url), [url]);
  const total = status?.duration || 0;
  const progress = total ? Math.min(1, (status?.currentTime || 0) / total) : 0;
  const playing = !!status?.playing;
  const loading = !status?.isLoaded && !problem && !stalled;
  return (
    <View style={{ direction: "ltr", flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 10, minWidth: 200, paddingVertical: 2 }}>
      <Pressable
        onLongPress={onLongPress}
        delayLongPress={350}
        onPress={() => {
          if (playing) player.pause();
          else {
            // The recorder leaves the phone in record mode; a player started in that mode reports
            // playing and makes no sound. Playback mode goes back on before every play.
            void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
            if (status?.didJustFinish || (total && (status?.currentTime || 0) >= total - 0.05)) player.seekTo(0);
            player.play();
          }
        }}
        accessibilityRole="button"
        // The length rides in the label so a check can prove it is not a 0:00 note.
        accessibilityLabel={`${playing ? "pause" : "play"} ${mmss(total)}`}
        style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: v2.color.primary, alignItems: "center", justifyContent: "center" }}
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors["on-primary"]} />
        ) : (
          <Icon name={playing ? "pause" : "play"} size={17} tint={v2.color.card} filled={!playing} />
        )}
      </Pressable>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 2, height: 24 }}>
          {bars.map((h, i) => (
            <View key={i} style={{ width: 2.5, height: h + 2, borderRadius: 2, backgroundColor: progress > 0 && i / bars.length < progress ? v2.color.primary : v2.color.border }} />
          ))}
        </View>
        {fetchError ? (
          <Txt v="caption" color="danger" style={{ fontSize: 11, lineHeight: 14 }}>{t("chat.voicePlayFailed")} ({fetchError})</Txt>
        ) : (
          <Txt v="caption" color="ink-muted" ltr style={{ color: v2.color.subtle, fontSize: 11, lineHeight: 14, textAlign: "left" }}>{mmss(total ? (playing || progress ? status.currentTime : total) : 0)}</Txt>
        )}
      </View>
    </View>
  );
}

/** The emojis the composer offers: the ones a deal in a phone market actually uses. */
const EMOJIS = ["\u{1F44D}", "\u{1F64F}", "\u2705", "\u{1F525}", "\u{1F60A}", "\u{1F60D}", "\u{1F91D}", "\u{1F4E6}", "\u{1F4B0}", "\u2764\uFE0F"];

/** WhatsApp-like composer: attach, text, send. A reply shows above it. */
/**
 * The lift the composer needs when the phone does not resize the window for the keyboard.
 * Stays 0 when the build uses adjustResize; otherwise lifts by the keyboard height.
 */
export function useKeyboardLift() {
  const [lift, setLift] = useState(0);
  const base = useRef(Platform.OS === "web" ? 0 : Dimensions.get("window").height);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      // Did the window already give up the keyboard's height? Then the native resize is working.
      const now = Dimensions.get("window").height;
      const shrunk = base.current - now > e.endCoordinates.height * 0.6;
      setLift(shrunk ? 0 : e.endCoordinates.height);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      base.current = Dimensions.get("window").height;
      setLift(0);
    });
    return () => { show.remove(); hide.remove(); };
  }, []);
  return lift;
}

export function Composer({
  placeholder, onSend, onAttach, onCamera, onTyping, reply, onCancelReply, disabled, above,
  attachment, onClearAttachment, onEditAttachment, error, busy, onVoice, onError,
  variant = "chat", onPlus, onOffer,
}: {
  placeholder: string;
  /** "room" is the market room's shape: the mic, the words, and one amber action on the far side. */
  variant?: "chat" | "room";
  onSend: (text: string) => void;
  onAttach?: () => void;
  /** Takes a photo with the camera and sends it without a trip through the gallery. */
  onCamera?: () => void;
  /** Replaces the built-in "+" sheet with the screen's own. */
  onPlus?: () => void;
  /** Shows the post-offer button beside the box (room only). */
  onOffer?: () => void;
  onTyping?: () => void;
  reply?: { name: string; text: string } | null;
  onCancelReply?: () => void;
  disabled?: boolean;
  above?: ReactNode;
  /** A picked photo waiting to go with the next message. */
  attachment?: { uri: string; name: string; type: string } | null;
  onClearAttachment?: () => void;
  /** Open the photo again for a crop or a pen stroke before it goes. */
  onEditAttachment?: () => void;
  /** Why the last photo or message did not send: shown here instead of vanishing. */
  error?: string | null;
  busy?: boolean;
  /** Records a voice note: the composer hands the recorded file and its length to the screen. */
  onVoice?: (file: { uri: string; name: string; type: string }, seconds: number) => void;
  onError?: (message: string) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const rtl = useIsRTL();
  const [text, setText] = useState("");
  /**
   * The words box grows with the text the way WhatsApp's does: one line is 44, each extra line adds
   * a line's height, and after five lines it stops growing and scrolls. A fixed 44 clipped every
   * line but the last one, which is what he saw.
   */
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  /** What the phone reports for an empty field: its own padding and Android's font padding too. */
  const emptyContent = useRef<number | null>(null);
  const [boxH, setBoxH] = useState(44);
  const boxMin = 44;
  const boxMax = 124;
  const fitBox = (contentHeight?: number) => {
    let next: number | undefined;
    if (Platform.OS === "web") {
      // On web the browser answers with the box it currently has, not with the text, so the box is
      // released for one measurement and put straight back. rows is pinned to 1 for that breath:
      // left alone the textarea keeps the browser's two-row default and an empty box would measure
      // two lines. scrollHeight already carries the box's own padding.
      const node = inputRef.current as unknown as { style?: { height?: string }; rows?: number; scrollHeight?: number } | null;
      if (!node || typeof node.scrollHeight !== "number") return;
      const beforeHeight = node.style?.height;
      const beforeRows = node.rows;
      if (node.style) node.style.height = "auto";
      if (typeof node.rows === "number") node.rows = 1;
      next = node.scrollHeight;
      if (node.style) node.style.height = beforeHeight ?? "";
      if (typeof node.rows === "number") node.rows = beforeRows ?? 1;
    } else if (contentHeight !== undefined && Number.isFinite(contentHeight)) {
      // The phone does not report the text on its own: its content size carries the field's own
      // padding and Android's font padding as well, and how much is the device's business. So the
      // empty field is taken as the zero and every line after it adds its own height: one line
      // lands on 44 on any phone, and adding 24 to a figure that already had padding in it (which
      // is what put the empty box at about 75 on his Android) cannot happen.
      if (text.length === 0) emptyContent.current = contentHeight;
      const zero = emptyContent.current;
      next = zero === null ? contentHeight : boxMin + (contentHeight - zero);
    }
    if (next === undefined || !Number.isFinite(next)) return;
    setBoxH(Math.min(boxMax, Math.max(boxMin, Math.round(next))));
  };
  /** The small emoji row behind the smile in the composer. */
  const [emoji, setEmoji] = useState(false);
  /** Handlers for the built-in "+" sheet. */
  const [plus, setPlus] = useState(false);
  const lastTyping = useRef(0);
  const canSend = !!text.trim() || !!attachment;

  // ---- voice notes: press and hold to record, release to send, slide away or tap cancel ----
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const [arming, setArming] = useState(false);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const startY = useRef(0);
  useEffect(() => () => { if (tick.current) clearInterval(tick.current); }, []);

  async function startRecording() {
    if (!onVoice || recording) return;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        onError?.(t("chat.permissionMic"));
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }).catch(() => undefined);
      await recorder.prepareToRecordAsync();
      recorder.record();
      setSecs(0);
      setArming(false);
      setRecording(true);
      tick.current = setInterval(() => setSecs((s) => s + 1), 1000);
    } catch {
      onError?.(t("chat.recordFailed"));
    }
  }

  async function stopRecording(cancel: boolean) {
    if (!recording) return;
    if (tick.current) clearInterval(tick.current);
    setRecording(false);
    setArming(false);
    const seconds = secs;
    try {
      await recorder.stop();
      // Leaving the phone in record mode is what makes a just-recorded note play back through the
      // earpiece, or not at all. Playback mode goes back on before the note is sent.
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      const uri = recorder.uri;
      if (cancel || !uri) return;
      const web = Platform.OS === "web";
      onVoice?.({ uri, name: `voice-${Date.now()}.${web ? "webm" : "m4a"}`, type: web ? "audio/webm" : "audio/mp4" }, Math.max(1, seconds));
    } catch {
      onError?.(t("chat.recordFailed"));
    }
  }
  const send = () => {
    const v = text.trim();
    if ((!v && !attachment) || busy) return;
    onSend(v);
    setText("");
  };
  // The round button at the end of the row: record while there is nothing to send, send once there is.
  const disc = onVoice && !canSend ? (
    <Pressable
      onPressIn={(e) => {
        startY.current = e.nativeEvent.pageY;
        void startRecording();
      }}
      onPressOut={() => { void stopRecording(arming); }}
      onTouchMove={(e) => {
        // Slide away from the button to arm the cancel, like a voice note anywhere else.
        if (recording && Math.abs(e.nativeEvent.pageY - startY.current) > 60) setArming(true);
      }}
      disabled={disabled || busy}
      accessibilityLabel={t("chat.holdToRecord")}
      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: recording ? v2.color.danger : v2.color.primary, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name="mic" size={20} tint={v2.color.card} />
    </Pressable>
  ) : (
    <Pressable
      onPress={send}
      disabled={disabled || busy || !canSend}
      accessibilityLabel="send"
      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: canSend && !busy ? v2.color.primary : v2.color.border, alignItems: "center", justifyContent: "center" }}
    >
      {busy ? <ActivityIndicator color={v2.color.card} /> : <Icon name="send" size={20} tint={v2.color.card} />}
    </Pressable>
  );
  // One "+" holds photo and camera. A screen with its own sheet passes onPlus instead.
  const smileBtn = (
    <Pressable onPress={() => setEmoji((v) => !v)} disabled={disabled} accessibilityLabel={t("chat.emoji")} style={{ width: 36, height: 44, alignItems: "center", justifyContent: "center" }}>
      <Icon name="smile" size={23} tint={emoji ? v2.color.primary : v2.color.subtle} />
    </Pressable>
  );
  const plusBtn = onPlus || onAttach || onCamera ? (
    <Pressable
      onPress={() => { if (onPlus) onPlus(); else setPlus(true); }}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={t("chat.add")}
      style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name="plus" size={26} tint={v2.color.subtle} strokeWidth={2.2} />
    </Pressable>
  ) : null;
  // The offer button folds away while the box has focus. Focus drives it rather than keyboard
  // events, which the screen's KeyboardAvoidingView already animates on.
  const [writing, setWriting] = useState(false);
  const fold = (next: boolean) => {
    if (Platform.OS !== "web") LayoutAnimation.configureNext(LayoutAnimation.create(240, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.scaleX));
    setWriting(next);
  };
  // Android's back button closes the keyboard without blurring the box.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => {
      if (inputRef.current?.isFocused()) inputRef.current.blur();
    });
    return () => sub.remove();
  }, []);
  const offerBtn = onOffer ? (
    <View
      pointerEvents={writing ? "none" : "auto"}
      // Collapses to width 0 with the button pinned to the outer edge, so the box slides over it.
      style={{
        overflow: "hidden",
        borderRadius: v2.radius.pill,
        flexShrink: 0,
        alignItems: rtl ? "flex-end" : "flex-start",
        width: writing ? 0 : undefined,
        [rtl ? "marginLeft" : "marginRight"]: writing ? -8 : 0,
      }}
    >
    <View style={{ flexShrink: 0 }}>
    <Pressable
      onPress={onOffer}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={t("market.postOffer")}
      style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", gap: 4, height: 44, paddingHorizontal: 14, borderRadius: v2.radius.pill, backgroundColor: v2.color.accent, flexShrink: 0 }}
    >
      <Icon name="plus" size={18} tint={v2.color.onAccent} strokeWidth={2.4} />
      <Txt v="label" weight={700} numberOfLines={1} style={{ color: v2.color.onAccent, fontSize: 14 }}>{t("market.postOffer")}</Txt>
    </Pressable>
    </View>
    </View>
  ) : null;
  const plusSheet = (
    <Modal visible={plus} transparent animationType="slide" onRequestClose={() => setPlus(false)}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={() => setPlus(false)} />
      <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: 16, paddingBottom: Math.max(insets.bottom, 16) + 16, gap: 4, ...shadow.sheet }}>
        <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: colors["border-strong"] }} />
        {onCamera ? (
          <Pressable onPress={() => { setPlus(false); onCamera(); }} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: v2.color.sunken }}>
              <Icon name="camera" size={20} tint={v2.color.ink} />
            </View>
            <Txt v="body">{t("attach.camera")}</Txt>
          </Pressable>
        ) : null}
        {onAttach ? (
          <Pressable onPress={() => { setPlus(false); onAttach(); }} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: v2.color.sunken }}>
              <Icon name="image" size={20} tint={v2.color.ink} />
            </View>
            <Txt v="body">{t("attach.photo")}</Txt>
          </Pressable>
        ) : null}
      </View>
    </Modal>
  );
  return (
    <View style={{ backgroundColor: variant === "room" ? v2.color.card : v2.color.sunken, paddingBottom: Math.max(insets.bottom, 8), paddingTop: 6 }}>
      {above}
      {attachment ? (
        <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 8, marginBottom: 6, padding: 6, backgroundColor: v2.color.card, borderRadius: v2.radius.input, gap: 8 }}>
          <Image source={{ uri: attachment.uri }} style={{ width: 44, height: 44, borderRadius: 8 }} contentFit="cover" />
          <Txt v="caption" color="ink-muted" style={{ flex: 1, color: v2.color.muted }}>{busy ? t("chat.sending") : t("chat.imageReady")}</Txt>
          {onEditAttachment ? (
            <Pressable onPress={onEditAttachment} disabled={busy} hitSlop={8} accessibilityLabel={t("chat.editImage")} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 30, borderRadius: v2.radius.pill, backgroundColor: v2.color.primarySoft }}>
              <Icon name="image" size={14} tint={v2.color.primary} />
              <Txt v="caption" weight={600} style={{ color: v2.color.primary }}>{t("chat.editImage")}</Txt>
            </Pressable>
          ) : null}
          <Pressable onPress={onClearAttachment} disabled={busy} hitSlop={8} accessibilityLabel={t("chat.removeImage")}>
            <Icon name="x" size={18} tint={v2.color.muted} />
          </Pressable>
        </View>
      ) : null}
      {error ? (
        <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 8, marginBottom: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: v2.radius.input, backgroundColor: v2.color.dangerSoft, gap: 8 }}>
          <Icon name="info" size={16} tint={v2.color.danger} />
          <Txt v="caption" style={{ flex: 1, color: v2.color.danger }}>{error}</Txt>
        </View>
      ) : null}
      {reply ? (
        <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 8, marginBottom: 6, padding: 8, backgroundColor: v2.color.card, borderRadius: v2.radius.input, borderStartWidth: 3, borderStartColor: v2.color.primary, gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Txt v="caption" weight={600} style={{ color: v2.color.primary }}>{reply.name}</Txt>
            <Txt v="caption" numberOfLines={1} style={{ color: v2.color.muted }}>{reply.text}</Txt>
          </View>
          <Pressable onPress={onCancelReply} hitSlop={8}><Icon name="x" size={18} tint={v2.color.muted} /></Pressable>
        </View>
      ) : null}
      {recording ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 8, marginBottom: 6, height: 44, paddingHorizontal: 14, borderRadius: v2.radius.pill, backgroundColor: v2.color.card }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: v2.color.danger }} />
          <Txt v="body-sm" weight={600} ltr style={{ color: v2.color.ink }}>{mmss(secs)}</Txt>
          <Txt v="caption" style={{ flex: 1, color: arming ? v2.color.danger : v2.color.muted }}>{arming ? t("chat.releaseToCancel") : t("chat.slideToCancel")}</Txt>
          <Pressable onPress={() => { void stopRecording(true); }} hitSlop={8} accessibilityLabel={t("common.cancel")}>
            <Txt v="caption" weight={600} style={{ color: v2.color.danger }}>{t("common.cancel")}</Txt>
          </Pressable>
        </View>
      ) : null}
      {emoji ? (
        <View style={{ direction: "ltr", flexDirection: "row", flexWrap: "wrap", gap: 4, paddingHorizontal: 10, paddingBottom: 6 }}>
          {EMOJIS.map((e) => (
            <Pressable key={e} onPress={() => setText((v) => v + e)} accessibilityLabel={e} style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center" }}>
              <Txt style={{ fontSize: 20, lineHeight: 26 }}>{e}</Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
      {/* Same layout in both languages, pinned ltr so nothing mirrors it twice. */}
      {/* The row keeps its 60 for one line and grows with the box; the buttons stay on its centre
          line, which is where the frame puts them. */}
      <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, minHeight: 60 }}>
        {rtl ? disc : offerBtn}
        <View style={{ direction: "ltr", flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", backgroundColor: variant === "room" ? v2.color.sunken : v2.color.card, borderRadius: v2.radius.pill, paddingHorizontal: 6, minHeight: 44 }}>
          {rtl ? plusBtn : null}
          {rtl ? null : smileBtn}
          <TextInput
            value={text}
            editable={!disabled}
            onChangeText={(v) => {
              setText(v);
              // After the words land, ask for one more frame so the box measures the new text.
              setTimeout(() => fitBox(), 0);
              if (onTyping && Date.now() - lastTyping.current > 3000) {
                lastTyping.current = Date.now();
                onTyping();
              }
            }}
            placeholder={placeholder}
            placeholderTextColor={v2.color.subtle}
            ref={inputRef}
            onFocus={() => fold(true)}
            onBlur={() => fold(false)}
            multiline
            onContentSizeChange={(e) => fitBox(e.nativeEvent.contentSize.height)}
            style={[
              // One line is 44 so text and icons share a centre line; the box then grows a line at
              // a time up to five, where it stops and the words scroll.
              { flex: 1, height: boxH, minHeight: boxMin, maxHeight: boxMax, paddingVertical: 12, paddingHorizontal: 4, fontFamily: fontFamily[400], fontSize: 15, lineHeight: 20, textAlignVertical: "top", color: v2.color.ink, textAlign: rtl ? "right" : "left" },
              Platform.OS === "web" && ({ outlineStyle: "none" } as object),
            ]}
          />
          {rtl ? smileBtn : null}
          {rtl ? null : plusBtn}
        </View>
        {rtl ? offerBtn : disc}
      </View>
      {plusSheet}
    </View>
  );
}
