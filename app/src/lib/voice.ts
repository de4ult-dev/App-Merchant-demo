import { setAudioModeAsync } from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

import { absoluteFileUrl, refreshTokens } from "../api/client";
import { tokens } from "../api/tokens";

/**
 * Voice notes are played from a file on the phone, not streamed from the server:
 *
 * - The iOS player only streams from servers that answer byte-range requests (206). Our file route
 *   sends the whole file, so iOS refused the URL. A local file has no such requirement.
 * - The file route needs the bearer token. Downloading here can refresh an expired token and retry;
 *   a player holding a stale header cannot.
 * - iOS decides the container from the file extension, so the cached file is named after its type.
 *
 * Each note is downloaded once and kept in the cache, so scrolling back through a chat is instant.
 */

const DIR = `${FileSystem.cacheDirectory ?? ""}voice/`;
const inflight = new Map<string, Promise<string>>();

const EXT: Record<string, string> = {
  "audio/mp4": "m4a", "audio/m4a": "m4a", "audio/x-m4a": "m4a", "audio/mp4a-latm": "m4a", "audio/aac": "aac", "audio/x-aac": "aac",
  "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav", "audio/ogg": "ogg", "audio/webm": "webm",
};

function fileNameFor(key: string, mimeType: string) {
  const ext = EXT[mimeType.toLowerCase()] ?? "m4a";
  return `${key.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.[^.]*$/, "")}.${ext}`;
}

async function download(url: string, target: string): Promise<string> {
  const remote = absoluteFileUrl(url);
  const attempt = () =>
    FileSystem.downloadAsync(remote, target, { headers: tokens.access ? { authorization: `Bearer ${tokens.access}` } : {} });
  let res = await attempt();
  if (res.status === 401 && (await refreshTokens())) res = await attempt();
  if (res.status < 200 || res.status >= 300) {
    // A failed download still leaves the error body behind; never play that.
    await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => undefined);
    throw new Error(`HTTP ${res.status}`);
  }
  return res.uri;
}

/** A playable local copy of a voice note (native only). */
export function localVoiceFile(url: string, key: string, mimeType: string): Promise<string> {
  const target = DIR + fileNameFor(key, mimeType);
  let job = inflight.get(target);
  if (!job) {
    job = (async () => {
      const info = await FileSystem.getInfoAsync(target);
      if (info.exists && (info.size ?? 0) > 0) return info.uri;
      await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => undefined);
      return download(url, target);
    })();
    // Let a failed download be tried again next time.
    job.catch(() => inflight.delete(target));
    inflight.set(target, job);
  }
  return job;
}

/** iOS types the player can never open: a note recorded in a desktop browser. */
export function playableHere(mimeType: string) {
  return !(Platform.OS === "ios" && /webm|ogg/i.test(mimeType));
}

let playbackModeSet = false;
/**
 * Play through the speaker even when the ring/silent switch is on, as every chat app does.
 * Without this an iPhone on silent plays voice notes with no sound at all.
 */
export async function preparePlayback() {
  if (playbackModeSet || Platform.OS === "web") return;
  playbackModeSet = true;
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {
    playbackModeSet = false;
  });
}
/** Recording switches the session; the next playback has to set it back. */
export function playbackModeChanged() {
  playbackModeSet = false;
}
