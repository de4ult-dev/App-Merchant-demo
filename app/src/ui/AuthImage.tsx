import { Image } from "expo-image";

import { fileSource } from "../api/client";
import { colors } from "../theme";

/** Chat and room images are served by the backend behind the bearer token. */
export function AuthImage({ url, width, height, radius = 10 }: { url: string | null; width: number; height: number; radius?: number }) {
  return (
    <Image
      source={fileSource(url)}
      style={{ width, height, borderRadius: radius, backgroundColor: colors["surface-sunken"] }}
      contentFit="cover"
      transition={150}
    />
  );
}
