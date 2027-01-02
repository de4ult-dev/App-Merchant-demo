import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";

import { absoluteFileUrl } from "../../api/client";
import { tokens } from "../../api/tokens";
import { useIsRTL } from "../../state/settings";
import { dark } from "../../theme/dark";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

/** A stable set of bars per file, so the waveform looks the same every time it is drawn. */
function waveform(seed: string, count = 30) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Array.from({ length: count }, (_, i) => {
    h = (h * 1103515245 + 12345 + i * 7919) | 0;
    return 6 + (Math.abs(h) % 18);
  });
}

export function mmss(seconds: number) {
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
export function VoiceNote({ url, onLongPress }: { url: string; onLongPress?: () => void }) {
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
    <View style={{ direction: "ltr", flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 4, width: 232, maxWidth: "100%", paddingTop: 4 }}>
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
        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
      >
        {loading ? (
          <ActivityIndicator size="small" color={dark.bubbleMeta} />
        ) : (
          <Icon name={playing ? "pause" : "play"} size={24} tint={dark.bubbleMeta} filled />
        )}
      </Pressable>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 2, height: 24 }}>
          {bars.map((h, i) => (
            <View key={i} style={{ width: 2.5, height: h + 2, borderRadius: 2, backgroundColor: progress > 0 && i / bars.length < progress ? dark.tickRead : dark.wave }} />
          ))}
        </View>
        {fetchError ? (
          <Txt v="caption" color="danger" style={{ fontSize: 11, lineHeight: 14 }}>{t("chat.voicePlayFailed")} ({fetchError})</Txt>
        ) : (
          <Txt v="caption" ltr align="start" style={{ color: dark.bubbleMeta, fontSize: 11, lineHeight: 14 }}>{mmss(total ? (playing || progress ? status.currentTime : total) : 0)}</Txt>
        )}
      </View>
    </View>
  );
}
