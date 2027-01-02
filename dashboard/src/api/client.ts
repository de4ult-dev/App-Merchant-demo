import { tokens } from "./tokens";

/** Hosted, the dashboard's own address passes /api on to the server (vercel.json). */
const DEFAULT_URL = import.meta.env.DEV ? "http://localhost:4000" : window.location.origin;
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, "") || DEFAULT_URL;

/** The backend's error envelope: { error: { code, message, details } }. Status 0 = no connection. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: { field: string; message: string }[],
  ) {
    super(message);
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;
type Options = { method?: string; body?: unknown; query?: Query; auth?: boolean };

function buildUrl(path: string, query?: Query) {
  const qs = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
  return `${API_URL}/api${path}${qs ? `?${qs}` : ""}`;
}

let signedOut: () => void = () => undefined;
export function onSignedOut(fn: () => void) {
  signedOut = fn;
}

let refreshing: Promise<boolean> | null = null;
/** Refresh once for everyone waiting; a failed refresh signs the dashboard out. */
export function refreshTokens(): Promise<boolean> {
  if (!tokens.refresh) return Promise.resolve(false);
  refreshing ??= (async () => {
    try {
      const res = await fetch(buildUrl("/auth/refresh"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ refreshToken: tokens.refresh }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      tokens.set({ access: data.accessToken, refresh: data.refreshToken });
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

export async function api<T>(path: string, opts: Options = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.auth !== false && tokens.access) headers.authorization = `Bearer ${tokens.access}`;

  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK", "network");
  }

  if (res.status === 401 && opts.auth !== false && !retried) {
    if (await refreshTokens()) return api<T>(path, opts, true);
    tokens.clear();
    signedOut();
  }
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const e = (data as { error?: { code?: string; message?: string; details?: { field: string; message: string }[] } })?.error;
    throw new ApiError(res.status, e?.code ?? `HTTP_${res.status}`, e?.message ?? res.statusText, e?.details);
  }
  return data as T;
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * The backend writes file links with its own PUBLIC_BASE_URL (often localhost). Keep the path and
 * point it at the API address this dashboard uses.
 */
export function fileUrl(url: string) {
  try {
    const u = new URL(url, API_URL);
    const base = new URL(API_URL);
    u.protocol = base.protocol;
    u.host = base.host;
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * Sends one file as multipart, the way the attachment endpoints take it, and answers with the
 * key a message names it by. Same token and refresh rules as api().
 */
export async function uploadFile<T>(path: string, file: Blob, filename: string, retried = false): Promise<T> {
  const form = new FormData();
  form.append("file", file, filename);

  let res: Response;
  try {
    res = await fetch(buildUrl(path), {
      method: "POST",
      headers: tokens.access ? { authorization: `Bearer ${tokens.access}` } : {},
      body: form,
    });
  } catch {
    throw new ApiError(0, "NETWORK", "network");
  }
  if (res.status === 401 && !retried && (await refreshTokens())) return uploadFile<T>(path, file, filename, true);

  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const e = (data as { error?: { code?: string; message?: string; details?: { field: string; message: string }[] } })?.error;
    throw new ApiError(res.status, e?.code ?? `HTTP_${res.status}`, e?.message ?? res.statusText, e?.details);
  }
  return data as T;
}

/** Protected files need the token, so they're fetched as a blob for <img>. */
export async function fetchFile(url: string, retried = false): Promise<Blob> {
  const res = await fetch(fileUrl(url), { headers: tokens.access ? { authorization: `Bearer ${tokens.access}` } : {} });
  if (res.status === 401 && !retried && (await refreshTokens())) return fetchFile(url, true);
  if (!res.ok) throw new ApiError(res.status, `HTTP_${res.status}`, res.statusText);
  return res.blob();
}
