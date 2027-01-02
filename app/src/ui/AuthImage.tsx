import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Platform } from "react-native";

import { absoluteFileUrl, fileSource } from "../api/client";
import { tokens } from "../api/tokens";
import { colors } from "../theme";

const LOCAL = /^(file:|content:|blob:|data:|ph:|assets-library:)/;

/** Shapes already seen, so a photo takes its final height from the first frame the next time. */
const shapes = new Map<string, { w: number; h: number }>();

/**
 * Chat and room images are served by the backend behind the bearer token. A photo the user just
 * picked lives on the phone until it is uploaded, so it is shown as it is.
 *
 * On the web a browser cannot put an Authorization header on an image request, so the file is
 * fetched with the token and handed over as a blob URL; on the phone expo-image sends the header
 * itself.
 */
export function AuthImage({
  url, width, height, maxHeight, radius = 10,
}: {
  url: string | null;
  width: number;
  /** A fixed box. Leave it out and the picture keeps its own shape, up to maxHeight. */
  height?: number;
  maxHeight?: number;
  radius?: number;
}) {
  const local = !!url && LOCAL.test(url);
  /** The picture's own shape, read once it has loaded, so nothing is cropped to fit a square. */
  const [shape, setShape] = useState(() => (url ? shapes.get(url) ?? null : null));
  const [src, setSrc] = useState<string | null>(local ? url : Platform.OS === "web" ? null : url);

  useEffect(() => {
    if (!url) return setSrc(null);
    if (local || Platform.OS !== "web") return setSrc(url);
    let alive = true;
    let objectUrl: string | null = null;
    fetch(absoluteFileUrl(url), { headers: tokens.access ? { authorization: `Bearer ${tokens.access}` } : undefined })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (!alive || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, local]);

  // Fixed box when the caller asked for one; otherwise the real aspect ratio, capped so a tall
  // photo does not take the whole screen and a wide one does not become a letterbox strip.
  let boxW = width;
  let boxH = height ?? Math.round(width * 0.75);
  if (!height && shape && shape.w > 0 && shape.h > 0) {
    const ratio = shape.w / shape.h;
    boxH = Math.round(width / ratio);
    if (maxHeight && boxH > maxHeight) {
      boxH = maxHeight;
      boxW = Math.round(maxHeight * ratio);
    }
  }

  return (
    <Image
      source={src ? (local || Platform.OS === "web" ? { uri: src } : fileSource(src)) : undefined}
      style={{ width: boxW, height: boxH, borderRadius: radius, backgroundColor: colors["surface-sunken"] }}
      contentFit={height ? "cover" : "contain"}
      onLoad={(e) => {
        const s = e?.source;
        if (!s?.width || !s?.height || (shape?.w === s.width && shape.h === s.height)) return;
        const seen = { w: s.width, h: s.height };
        if (url) shapes.set(url, seen);
        setShape(seen);
      }}
      transition={150}
    />
  );
}
