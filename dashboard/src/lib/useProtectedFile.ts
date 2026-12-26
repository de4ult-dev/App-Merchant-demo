import { useEffect, useState } from "react";

import { fetchFile } from "../api/client";

type Loaded = { url: string; src: string | null; failed: boolean };

/**
 * Fetches a protected file with the admin token and exposes it as a blob URL.
 * The URL is revoked on unmount or when `url` changes.
 */
export function useProtectedFile(url: string | null) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    let objectUrl: string | null = null;
    fetchFile(url).then(
      (blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (alive) setLoaded({ url, src: objectUrl, failed: false });
        else URL.revokeObjectURL(objectUrl);
      },
      () => {
        if (alive) setLoaded({ url, src: null, failed: true });
      },
    );
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  // Ignore a result that belongs to a previous url.
  const current = loaded && loaded.url === url ? loaded : null;
  return { src: current?.src ?? null, failed: current?.failed ?? false };
}
