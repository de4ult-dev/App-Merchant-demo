import { memo, ReactNode, useEffect, useMemo, useState } from "react";
import { Animated, PanResponder, Pressable, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ban, Check } from "lucide-react-native";
import Svg, { Path } from "react-native-svg";

import type { Attachment, ReplyTo } from "../../api/types";
import { clock } from "../../lib/format";
import { useIsRTL } from "../../state/settings";
import { dark } from "../../theme/dark";
import { radius, shadow } from "../../theme";
import { AuthImage } from "../../ui/AuthImage";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";
import { Avatar } from "./Avatar";
import { splitQuote } from "./quote";
import { senderInk } from "./sender";
import { VoiceNote } from "./VoiceNote";

const PHOTO_MAX = 256;
const PHOTO_PAD = 3;
const ALBUM_GAP = 2;
const CORNER = 12;
export const AVATAR = 30;
/** What the row's edges and the avatar take from a photo's width. */
const ROW_EDGES = 90;
const SWIPE_MAX = 96;
const SWIPE_REPLY = 56;

/** What a quote says when the message it answers has no words. */
const REPLY_WORD = { audio: "chats.voice", image: "chats.photo", gone: "chat.deleted" } as const;

export interface BubbleProps {
  mine: boolean;
  /** The first of a run from one sender: it carries the tail, the name and the avatar. */
  first?: boolean;
  senderName?: string;
  senderId?: string | null;
  showName?: boolean;
  /** Group threads: the sender's avatar beside the first bubble of his run. */
  showAvatar?: boolean;
  body: string;
  attachments: Attachment[];
  at: string;
  pending?: boolean;
  /** It did not reach the server: marked in red, and a tap tries again. */
  failed?: boolean;
  onRetry?: () => void;
  deleted?: boolean;
  /** Only drawn on my own messages. */
  deliveredAt?: string | null;
  readAt?: string | null;
  onLongPress?: () => void;
  onPressImage?: (url: string) => void;
  replyTo?: ReplyTo | null;
  onSwipeReply?: () => void;
  /** Tapping the quote jumps to the message it answers. */
  onPressReply?: (messageId: string) => void;
  /** Set for a moment after a jump, so the eye finds the message it landed on. */
  highlight?: boolean;
}

/** Redrawn only when what it shows changes; the handlers are made anew on every render and do not count. */
export const Bubble = memo(BubbleView, (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof BubbleProps>;
  for (const key of keys) {
    const [x, y] = [a[key], b[key]];
    if (typeof x === "function" && typeof y === "function") continue;
    if (!Object.is(x, y)) return false;
  }
  return true;
});

function BubbleView({
  mine, first = true, senderName, senderId, showName, showAvatar, body, attachments, at, pending, failed, onRetry, deleted,
  deliveredAt, readAt, onLongPress, onPressImage, replyTo, onSwipeReply, onPressReply, highlight,
}: BubbleProps) {
  const { t } = useTranslation();
  const rtl = useIsRTL();
  const { shift, hint, handlers } = useSwipeToReply(deleted ? undefined : onSwipeReply);
  const flash = useFlash(highlight);
  const photoWidth = usePhotoWidth();

  const { quote, text } = splitQuote(body);
  const images = deleted ? [] : attachments.filter((a) => a.kind === "image");
  const audio = deleted ? [] : attachments.filter((a) => a.kind === "audio");
  const photo = images.length > 0;
  const bareImage = photo && !text;
  // My messages sit where the reading line ends. The row is pinned ltr so nothing mirrors twice.
  const onLeft = mine === rtl;
  const fill = mine ? dark.bubbleOut : dark.bubbleIn;
  const inset = photo ? 7 : 0;

  const quoted = replyTo
    ? { name: replyTo.sender?.name ?? "", text: replyTo.body || t(REPLY_WORD[replyTo.attachmentKind ?? "gone"]) }
    : quote;
  const meta = <Meta at={at} mine={mine && !deleted} pending={pending} failed={failed} deliveredAt={deliveredAt} readAt={readAt} />;

  return (
    <View
      {...handlers}
      style={{ direction: "ltr", flexDirection: "row", justifyContent: onLeft ? "flex-start" : "flex-end", paddingHorizontal: 14, marginTop: first ? 8 : 2 }}
    >
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, justifyContent: "center", opacity: hint, [onLeft ? "left" : "right"]: 10 }}>
        <Icon name="reply" size={18} tint={dark.muted} />
      </Animated.View>
      {showAvatar && !mine ? (
        <View style={{ position: "absolute", top: 0, [onLeft ? "left" : "right"]: 8 }}>
          {first ? <Avatar id={senderId} name={senderName ?? ""} size={AVATAR} /> : null}
        </View>
      ) : null}
      <Animated.View
        style={{
          maxWidth: showAvatar ? "78%" : "82%",
          [onLeft ? "marginLeft" : "marginRight"]: showAvatar && !mine ? AVATAR + 4 : 0,
          transform: [{ translateX: shift }],
        }}
      >
        {first ? <Tail left={onLeft} fill={fill} /> : null}
        <Pressable
          onPress={onRetry}
          onLongPress={deleted ? undefined : onLongPress}
          delayLongPress={350}
          style={{
            backgroundColor: fill,
            borderRadius: CORNER,
            borderTopLeftRadius: first && onLeft ? 0 : CORNER,
            borderTopRightRadius: first && !onLeft ? 0 : CORNER,
            width: photo ? photoWidth + PHOTO_PAD * 2 : undefined,
            paddingHorizontal: photo ? PHOTO_PAD : 10,
            paddingTop: photo ? PHOTO_PAD : 5,
            paddingBottom: photo ? PHOTO_PAD : 6,
            gap: 3,
            ...shadow.card,
          }}
        >
          <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, borderRadius: CORNER, backgroundColor: dark.accentSoft, opacity: flash }} />
          {showName && first && !mine ? <Txt v="caption" weight={600} numberOfLines={1} style={{ color: senderInk(senderId), paddingHorizontal: inset }}>{senderName}</Txt> : null}
          {quoted && !deleted ? (
            <Quote name={quoted.name} text={quoted.text} onPress={replyTo && onPressReply ? () => onPressReply(replyTo.id) : undefined} />
          ) : null}
          {photo ? (
            <View>
              <Photos images={images} onPress={onPressImage} onLongPress={onLongPress} />
              {bareImage ? (
                <View style={{ position: "absolute", bottom: 6, [rtl ? "left" : "right"]: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: "rgba(10,18,32,0.5)" }}>
                  <Meta at={at} mine={mine} pending={pending} failed={failed} deliveredAt={deliveredAt} readAt={readAt} onPhoto />
                </View>
              ) : null}
            </View>
          ) : null}
          {audio.map((a) => (a.url ? <VoiceNote key={a.key} url={a.url} onLongPress={onLongPress} /> : null))}
          {deleted ? (
            <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 6 }}>
              <Ban size={15} color={dark.bubbleMeta} />
              <Words text={t("chat.deleted")} rtl={rtl} mine={false} muted />
            </View>
          ) : text ? (
            <View style={{ paddingHorizontal: inset, paddingTop: photo ? 3 : 0, paddingBottom: photo ? 3 : 0 }}>
              <Words text={text} rtl={rtl} mine={mine} />
            </View>
          ) : null}
          {bareImage ? null : <View style={{ position: "absolute", bottom: photo ? 6 : 5, [rtl ? "left" : "right"]: photo ? 10 : 8 }}>{meta}</View>}
        </Pressable>
      </Animated.View>
    </View>
  );
}

/**
 * The words, ending in blank space the size of the time. The time sits on the last line when it
 * fits and the space wraps to a line of its own when it does not.
 */
function Words({ text, rtl, mine, muted }: { text: string; rtl: boolean; mine: boolean; muted?: boolean }) {
  // The mark fixes the paragraph's direction, so the space always lands on the time's side.
  const mark = rtl ? "\u200F" : "\u200E";
  // Each line is isolated in its own language, so an Arabic line keeps its full stop in English.
  const lines = text.split("\n").map((line) => `${mark}\u2068${line}\u2069`).join("\n");
  return (
    <Txt v="body" style={{ color: muted ? dark.bubbleMeta : dark.ink, fontSize: muted ? 14 : 15, lineHeight: 22 }}>
      {lines} {"\u00A0".repeat(mine ? 15 : 10)}{mark}
    </Txt>
  );
}

function Tail({ left, fill }: { left: boolean; fill: string }) {
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, [left ? "left" : "right"]: -8, width: 9, height: 13, transform: [{ scaleX: left ? -1 : 1 }] }}>
      <Svg width={9} height={13} viewBox="0 0 9 13">
        <Path d="M0 0h7.2c1.5 0 2.2 1.5 1.3 2.6L0 13z" fill={fill} />
      </Svg>
    </View>
  );
}

function Quote({ name, text, onPress }: { name: string; text: string; onPress?: () => void }) {
  const { t } = useTranslation();
  const rtl = useIsRTL();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={onPress ? t("chat.jumpToReply") : undefined}
      style={{ borderRadius: 8, overflow: "hidden", backgroundColor: "rgba(0,0,0,0.22)", marginHorizontal: -4, marginTop: 1, marginBottom: 2 }}
    >
      <View style={{ position: "absolute", top: 0, bottom: 0, width: 4, [rtl ? "right" : "left"]: 0, backgroundColor: dark.action }} />
      <View style={{ paddingVertical: 5, [rtl ? "paddingRight" : "paddingLeft"]: 12, [rtl ? "paddingLeft" : "paddingRight"]: 10 }}>
        {name ? <Txt v="caption" weight={600} numberOfLines={1} style={{ color: dark.action }}>{name}</Txt> : null}
        <Txt v="caption" numberOfLines={2} style={{ color: dark.muted }}>{text}</Txt>
      </View>
    </Pressable>
  );
}

/** Full size on a normal phone, narrower on a small one. */
function usePhotoWidth() {
  return Math.min(PHOTO_MAX, useWindowDimensions().width - ROW_EDGES);
}

/** One photo at its own shape, or up to four square tiles with the rest counted on the last. */
function Photos({ images, onPress, onLongPress }: { images: Attachment[]; onPress?: (url: string) => void; onLongPress?: () => void }) {
  const { t } = useTranslation();
  const width = usePhotoWidth();
  const tileSize = (width - ALBUM_GAP) / 2;
  const tile = (a: Attachment, children: ReactNode) => (
    <Pressable key={a.key} onPress={() => a.url && onPress?.(a.url)} onLongPress={onLongPress} delayLongPress={350} accessibilityRole="imagebutton" accessibilityLabel={t("chats.photo")}>
      {children}
    </Pressable>
  );
  if (images.length === 1) {
    return (
      <View style={{ width, alignItems: "center", borderRadius: CORNER - PHOTO_PAD, overflow: "hidden", backgroundColor: dark.sunken }}>
        {tile(images[0], <AuthImage url={images[0].url} width={width} maxHeight={320} radius={0} />)}
      </View>
    );
  }
  return (
    <View style={{ width, flexDirection: "row", flexWrap: "wrap", gap: ALBUM_GAP, borderRadius: CORNER - PHOTO_PAD, overflow: "hidden" }}>
      {images.slice(0, 4).map((a, i) => {
        const wide = images.length === 3 && i === 0;
        return tile(a, (
          <>
            <AuthImage url={a.url} width={wide ? width : tileSize} height={wide ? 160 : tileSize} radius={0} />
            {i === 3 && images.length > 4 ? (
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(11,18,32,0.55)" }}>
                <Txt v="title" color="on-primary" ltr>+{images.length - 4}</Txt>
              </View>
            ) : null}
          </>
        ));
      })}
    </View>
  );
}

function Meta({ at, mine, pending, failed, deliveredAt, readAt, onPhoto }: { at: string; mine: boolean; pending?: boolean; failed?: boolean; deliveredAt?: string | null; readAt?: string | null; onPhoto?: boolean }) {
  const ink = onPhoto ? dark.ink : dark.bubbleMeta;
  return (
    <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 3 }}>
      <Txt v="caption" ltr style={{ color: ink, fontSize: 11, lineHeight: 14 }}>{clock(at)}</Txt>
      {failed ? <Icon name="info" size={13} tint={dark.danger} /> : mine ? <Ticks pending={pending} deliveredAt={deliveredAt} readAt={readAt} ink={ink} onPhoto={onPhoto} /> : null}
    </View>
  );
}

const TICK = 14;

/** A clock while it is going, one tick once sent, two once delivered, two in blue once read. */
export function Ticks({ pending, deliveredAt, readAt, ink, onPhoto }: { pending?: boolean; deliveredAt?: string | null; readAt?: string | null; ink: string; onPhoto?: boolean }) {
  if (pending) return <Icon name="clock" size={11} tint={ink} />;
  const colour = readAt ? dark.tickRead : ink;
  if (!deliveredAt && !readAt) return <Check size={TICK} color={colour} strokeWidth={2.2} />;
  return (
    <View style={{ width: TICK + 5, height: TICK }}>
      <View style={{ position: "absolute", left: 0 }}><Check size={TICK} color={colour} strokeWidth={2.2} /></View>
      <View style={{ position: "absolute", left: 5 }}><Check size={TICK} color={colour} strokeWidth={2.2} /></View>
    </View>
  );
}

export function DayDivider({ label }: { label: string }) {
  return (
    <View style={{ alignItems: "center", marginTop: 12, marginBottom: 4 }}>
      <View style={{ backgroundColor: dark.sunken, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4, ...shadow.card }}>
        <Txt v="caption" align="center" style={{ color: dark.muted, fontSize: 12.5, lineHeight: 18 }}>{label}</Txt>
      </View>
    </View>
  );
}

/** Swipe the row either way to answer. The offset feeds the animation directly, with no re-render. */
function useSwipeToReply(onReply?: () => void) {
  const [shift] = useState(() => new Animated.Value(0));
  const hint = shift.interpolate({ inputRange: [-SWIPE_MAX, 0, SWIPE_MAX], outputRange: [1, 0, 1], extrapolate: "clamp" });
  const pan = useMemo(() => {
    const settle = () => Animated.spring(shift, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => !!onReply && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderMove: (_e, g) => shift.setValue(Math.max(-SWIPE_MAX, Math.min(SWIPE_MAX, g.dx))),
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) > SWIPE_REPLY) onReply?.();
        settle();
      },
      onPanResponderTerminate: settle,
    });
  }, [onReply, shift]);
  return { shift, hint, handlers: pan.panHandlers };
}

/** Flashes once when a jump lands on the message. */
export function useFlash(on?: boolean) {
  const [flash] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on) return;
    flash.setValue(0);
    Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 140, useNativeDriver: true }),
      Animated.delay(650),
      Animated.timing(flash, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]).start();
  }, [on, flash]);
  return flash;
}
