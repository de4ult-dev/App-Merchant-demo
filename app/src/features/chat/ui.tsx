import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { Image } from "expo-image";
import { ComponentRef, ReactNode, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Dimensions, Keyboard, LayoutAnimation, Platform, Pressable, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { useIsRTL } from "../../state/settings";
import { dark } from "../../theme/dark";
import { shadow } from "../../theme";
import { fontFamily } from "../../theme/type";
import { v2 } from "../../theme/v2";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";
import { AttachSheet } from "./AttachSheet";
import { mmss } from "./VoiceNote";

/** One line of the words box, and the round button beside it. */
const BAR = 48;

/** The emojis the composer offers: the ones a deal in a phone market actually uses. */
const EMOJIS = ["\u{1F44D}", "\u{1F64F}", "\u2705", "\u{1F525}", "\u{1F60A}", "\u{1F60D}", "\u{1F91D}", "\u{1F4E6}", "\u{1F4B0}", "\u2764\uFE0F"];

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

/** The message bar: a dark pill with emoji, words, attach and camera, and one round mic or send button. */
export function Composer({
  placeholder, onSend, onAttach, onCamera, onTyping, reply, onCancelReply, disabled, above,
  attachment, onClearAttachment, onEditAttachment, error, busy, onVoice, onError,
  onPlus, onOffer,
}: {
  placeholder: string;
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
  // On a very small phone the offer button keeps only its plus, so the words have room.
  const narrow = useWindowDimensions().width < 350;
  const [text, setText] = useState("");
  /**
   * The words box grows with the text the way WhatsApp's does: one line is BAR tall, each extra line adds
   * a line's height, and after five lines it stops growing and scrolls. A fixed height clipped every
   * line but the last one, which is what he saw.
   */
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  /** What the phone reports for an empty field: its own padding and Android's font padding too. */
  const emptyContent = useRef<number | null>(null);
  const [boxH, setBoxH] = useState(BAR);
  const boxMin = BAR;
  const boxMax = 128;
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
      // lands on BAR on any phone, and adding 24 to a figure that already had padding in it (which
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
  const start = useRef({ x: 0, y: 0 });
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
    setBoxH(BAR);
  };
  // The round button at the end of the row: record while there is nothing to send, send once there is.
  const disc = onVoice && !canSend ? (
    <Pressable
      onPressIn={(e) => {
        start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        void startRecording();
      }}
      onPressOut={() => { void stopRecording(arming); }}
      onTouchMove={(e) => {
        // Slide away from the button to arm the cancel, like a voice note anywhere else.
        const { pageX, pageY } = e.nativeEvent;
        if (recording && Math.max(Math.abs(pageX - start.current.x), Math.abs(pageY - start.current.y)) > 60) setArming(true);
      }}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={t("chat.holdToRecord")}
      style={[DISC, { backgroundColor: recording ? dark.danger : dark.action, transform: [{ scale: recording ? 1.15 : 1 }] }]}
    >
      <Icon name="mic" size={20} tint={dark.onAction} />
    </Pressable>
  ) : (
    <Pressable
      onPress={send}
      disabled={disabled || busy || !canSend}
      accessibilityRole="button"
      accessibilityLabel={t("chat.send")}
      style={[DISC, { backgroundColor: canSend || busy ? dark.action : dark.borderStrong }]}
    >
      {busy ? <ActivityIndicator color={dark.onAction} /> : <Icon name="send" size={20} tint={dark.onAction} />}
    </Pressable>
  );
  const smileBtn = (
    <Pressable onPress={() => setEmoji((v) => !v)} disabled={disabled} accessibilityRole="button" accessibilityState={{ expanded: emoji }} accessibilityLabel={t("chat.emoji")} style={{ width: 42, height: BAR, alignItems: "center", justifyContent: "center" }}>
      <Icon name="smile" size={23} tint={emoji ? dark.action : dark.subtle} />
    </Pressable>
  );
  const clipBtn = onPlus || onAttach ? (
    <Pressable
      onPress={() => { if (onPlus) onPlus(); else setPlus(true); }}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={t("chat.add")}
      style={{ width: 40, height: BAR, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name="paperclip" size={21} tint={dark.subtle} />
    </Pressable>
  ) : null;
  // The offer button folds away while the box has focus. Focus drives it rather than keyboard
  // events, which the screen's KeyboardAvoidingView already animates on.
  const [writing, setWriting] = useState(false);
  const fold = (next: boolean) => {
    if (Platform.OS !== "web") LayoutAnimation.configureNext(LayoutAnimation.create(240, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.scaleX));
    setWriting(next);
  };
  // Answering a message opens the keyboard on it.
  const replyKey = reply ? `${reply.name}:${reply.text}` : null;
  useEffect(() => {
    if (!replyKey) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(timer);
  }, [replyKey]);
  // Android's back button closes the keyboard without blurring the box.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => {
      if (inputRef.current?.isFocused()) inputRef.current.blur();
    });
    return () => sub.remove();
  }, []);
  // The camera gives its place to the words once there are any, and waits while the offer button is out.
  const cameraBtn = onCamera && !canSend && (!onOffer || writing) ? (
    <Pressable onPress={onCamera} disabled={disabled || busy} accessibilityRole="button" accessibilityLabel={t("attach.camera")} style={{ width: 40, height: BAR, alignItems: "center", justifyContent: "center" }}>
      <Icon name="camera" size={22} tint={dark.subtle} />
    </Pressable>
  ) : null;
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
        [rtl ? "marginLeft" : "marginRight"]: writing ? -6 : 0,
      }}
    >
    <View style={{ flexShrink: 0 }}>
    <Pressable
      onPress={onOffer}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={t("market.postOffer")}
      style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", gap: 4, height: BAR, paddingHorizontal: 14, borderRadius: v2.radius.pill, backgroundColor: dark.accent, flexShrink: 0 }}
    >
      <Icon name="plus" size={18} tint={dark.onAccent} strokeWidth={2.4} />
      {narrow ? null : <Txt v="label" weight={700} numberOfLines={1} style={{ color: dark.onAccent, fontSize: 14 }}>{t("market.postOffer")}</Txt>}
    </Pressable>
    </View>
    </View>
  ) : null;
  const row = (
    <View style={{ direction: "ltr", flexDirection: rtl ? "row-reverse" : "row", alignItems: "flex-end", paddingHorizontal: 4 }}>
      {smileBtn}
      <TextInput
        keyboardAppearance="dark"
        maxFontSizeMultiplier={1}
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
        placeholderTextColor={dark.subtle}
        ref={inputRef}
        onFocus={() => fold(true)}
        onBlur={() => fold(false)}
        multiline
        onContentSizeChange={(e) => fitBox(e.nativeEvent.contentSize.height)}
        style={[
          { flex: 1, minWidth: 0, height: boxH, minHeight: boxMin, maxHeight: boxMax, paddingVertical: 13, paddingHorizontal: 2, fontFamily: fontFamily[400], fontSize: 16, lineHeight: 22, textAlignVertical: "top", color: dark.ink, textAlign: rtl ? "right" : "left" },
          Platform.OS === "web" && ({ outlineStyle: "none" } as object),
        ]}
      />
      {clipBtn}
      {cameraBtn}
    </View>
  );
  const recordingRow = (
    <View style={{ direction: "ltr", flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 10, height: BAR, paddingHorizontal: 16 }}>
      <Icon name="mic" size={18} tint={dark.danger} />
      <Txt v="label" weight={500} ltr style={{ color: dark.ink }}>{mmss(secs)}</Txt>
      <Txt v="caption" align="center" numberOfLines={1} style={{ flex: 1, color: arming ? dark.danger : dark.muted }}>{arming ? t("chat.releaseToCancel") : t("chat.slideToCancel")}</Txt>
      <Pressable onPress={() => { void stopRecording(true); }} hitSlop={12} accessibilityRole="button">
        <Txt v="caption" weight={600} style={{ color: dark.danger }}>{t("common.cancel")}</Txt>
      </Pressable>
    </View>
  );
  return (
    <View style={{ paddingBottom: Math.max(insets.bottom, 8), paddingTop: 6 }}>
      {above}
      {attachment ? (
        <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 8, marginBottom: 6, padding: 6, backgroundColor: dark.card, borderRadius: v2.radius.input, gap: 8 }}>
          <Image source={{ uri: attachment.uri }} style={{ width: 44, height: 44, borderRadius: 8 }} contentFit="cover" />
          <Txt v="caption" style={{ flex: 1, color: dark.muted }}>{busy ? t("chat.sending") : t("chat.imageReady")}</Txt>
          {onEditAttachment ? (
            <Pressable onPress={onEditAttachment} disabled={busy} hitSlop={8} accessibilityLabel={t("chat.editImage")} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 30, borderRadius: v2.radius.pill, backgroundColor: dark.sunken }}>
              <Icon name="image" size={14} tint={dark.link} />
              <Txt v="caption" weight={600} style={{ color: dark.link }}>{t("chat.editImage")}</Txt>
            </Pressable>
          ) : null}
          <Pressable onPress={onClearAttachment} disabled={busy} hitSlop={8} accessibilityLabel={t("chat.removeImage")}>
            <Icon name="x" size={18} tint={dark.muted} />
          </Pressable>
        </View>
      ) : null}
      {error ? (
        <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 8, marginBottom: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: v2.radius.input, backgroundColor: dark.dangerSoft, gap: 8 }}>
          <Icon name="info" size={16} tint={dark.danger} />
          <Txt v="caption" style={{ flex: 1, color: dark.danger }}>{error}</Txt>
        </View>
      ) : null}
      {emoji ? (
        <View style={{ direction: "ltr", flexDirection: "row", flexWrap: "wrap", marginHorizontal: 8, marginBottom: 6, padding: 4, borderRadius: v2.radius.card, backgroundColor: dark.card, ...shadow.card }}>
          {EMOJIS.map((e) => (
            <Pressable key={e} onPress={() => setText((v) => v + e)} accessibilityLabel={e} style={{ width: "20%", height: 44, alignItems: "center", justifyContent: "center" }}>
              <Txt align="center" style={{ fontSize: 22, lineHeight: 30 }}>{e}</Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
      {/* Pinned ltr and ordered per language, so nothing mirrors it twice. */}
      <View style={{ direction: "ltr", flexDirection: rtl ? "row-reverse" : "row", alignItems: "flex-end", gap: 6, paddingHorizontal: 8 }}>
        {offerBtn}
        <View style={{ direction: "ltr", flex: 1, minWidth: 0, backgroundColor: dark.sunken, borderRadius: BAR / 2, overflow: "hidden" }}>
          {reply && !recording ? <ReplyStrip reply={reply} onCancel={onCancelReply} /> : null}
          {recording ? recordingRow : row}
        </View>
        {disc}
      </View>
      {onPlus ? null : (
        <AttachSheet
          open={plus}
          choices={onCamera ? ["photo", "camera"] : ["photo"]}
          onClose={() => setPlus(false)}
          onPick={(choice) => {
            setPlus(false);
            if (choice === "camera") onCamera?.();
            else onAttach?.();
          }}
        />
      )}
    </View>
  );
}

const DISC = { width: BAR, height: BAR, borderRadius: BAR / 2, flexShrink: 0, alignItems: "center", justifyContent: "center" } as const;

/** The message being answered, on top of the words inside the same box. */
function ReplyStrip({ reply, onCancel }: { reply: { name: string; text: string }; onCancel?: () => void }) {
  const { t } = useTranslation();
  const rtl = useIsRTL();
  return (
    <View style={{ direction: "ltr", flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", margin: 6, marginBottom: 0, borderRadius: 14, overflow: "hidden", backgroundColor: dark.card }}>
      <View style={{ alignSelf: "stretch", width: 4, backgroundColor: dark.action }} />
      <View style={{ flex: 1, minWidth: 0, paddingVertical: 6, paddingHorizontal: 10 }}>
        <Txt v="caption" weight={600} numberOfLines={1} style={{ color: dark.action }}>{reply.name}</Txt>
        <Txt v="caption" numberOfLines={1} style={{ color: dark.muted }}>{reply.text}</Txt>
      </View>
      <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel={t("common.cancel")} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        <Icon name="x" size={18} tint={dark.muted} />
      </Pressable>
    </View>
  );
}
