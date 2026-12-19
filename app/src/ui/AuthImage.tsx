import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Platform } from "react-native";

import { fileSource } from "../api/client";
import { tokens } from "../api/tokens";
import { colors } from "../theme";

const LOCAL = /^(file:|content:|blob:|data:|ph:|assets-library:)/;

/**
 * Chat and room images are served by the backend behind the bearer token. A photo the user just
 * picked lives on the phone until it is uploaded, so it is shown as it is.
 *
 * On the web a browser cannot put an Authorization header on an image request, so the file is
 * fetched with the token and handed over as a blob URL; on the phone expo-image sends the header
 * itself.
 */
export function AuthImage({ url, width, height, radius = 10 }: { url: string | null; width: number; height: number; radius?: number }) {
  const local = !!url && LOCAL.test(url);
  const [src, setSrc] = useState<string | null>(local ? url : Platform.OS === "web" ? null : url);

  useEffect(() => {
    if (!url) return setSrc(null);
    if (local || Platform.OS !== "web") return setSrc(url);
    let alive = true;
    let objectUrl: string | null = null;
    fetch(url, { headers: tokens.access ? { authorization: `Bearer ${tokens.access}` } : undefined })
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

  return (
    <Image
      source={src ? (local || Platform.OS === "web" ? { uri: src } : fileSource(src)) : undefined}
      style={{ width, height, borderRadius: radius, backgroundColor: colors["surface-sunken"] }}
      contentFit="cover"
      transition={150}
    />
  );
}
