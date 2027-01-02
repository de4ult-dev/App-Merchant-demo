import { API_URL } from "./config";
import { tokens } from "./tokens";

/** The backend's error envelope: { "error": { "code", "message", "details"? } } */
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

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Query;
  form?: FormData;
  auth?: boolean;
}

const TIMEOUT_MS = 12_000;
const UPLOAD_TIMEOUT_MS = 60_000;
/** A hosted server that sleeps when idle needs about a minute to answer its first request. */
const WAKE_TIMEOUT_MS = 90_000;

let answered = false;

/** A LAN server is either up or not there; a hosted one may still be waking up. */
function timeoutFor(upload: boolean): number {
  if (!answered && API_URL.startsWith("https://")) return WAKE_TIMEOUT_MS;
  return upload ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS;
}

let onSignedOut: (() => void) | null = null;
/** The auth store registers here so a dead refresh token sends the user back to login. */
export function setSignedOutHandler(fn: () => void) {
  onSignedOut = fn;
}

type Renewal = "ok" | "refused" | "unreachable";
let refreshing: Promise<Renewal> | null = null;

export async function refreshTokens(): Promise<boolean> {
  return (await renew()) === "ok";
}

/** "refused" ends the session. "unreachable" never does: the server may be asleep or the phone offline. */
async function renew(): Promise<Renewal> {
  if (!tokens.refresh) return "refused";
  refreshing ??= (async (): Promise<Renewal> => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      const res = await fetch(`${API_URL}/api/auth/refresh`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ refreshToken: tokens.refresh }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));
      if (!res.ok) return [400, 401, 403].includes(res.status) ? "refused" : "unreachable";
      const data = await res.json();
      await tokens.save(data.accessToken, data.refreshToken);
      return "ok";
    } catch {
      return "unreachable";
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

function buildUrl(path: string, query?: Query) {
  const url = `${API_URL}/api${path}`;
  if (!query) return url;
  const qs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
  return qs ? `${url}?${qs}` : url;
}

export async function api<T>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.auth !== false && tokens.access) headers.authorization = `Bearer ${tokens.access}`;

  let res: Response;
  // A server the phone cannot reach makes fetch wait about a minute before it fails, and the app
  // sits on the splash all that time. Give up sooner (uploads get longer) and treat it as offline.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutFor(!!opts.form));
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? "GET",
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      signal: controller.signal,
    });
    answered = true;
  } catch {
    throw new ApiError(0, "NETWORK", "network");
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401 && opts.auth !== false && !retried) {
    const renewal = await renew();
    if (renewal === "ok") return api<T>(path, opts, true);
    if (renewal === "unreachable") throw new ApiError(0, "NETWORK", "network");
    await tokens.clear();
    onSignedOut?.();
  }

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Not the API's error envelope: a proxy, a crashed server or an HTML page. Keep the status
    // and a piece of what came back, so the banner can say something true.
    throw new ApiError(res.status, "BAD_RESPONSE", text.slice(0, 120) || res.statusText);
  }
  if (!res.ok) {
    const e = data?.error ?? {};
    throw new ApiError(res.status, e.code ?? "UNKNOWN", e.message ?? res.statusText, e.details);
  }
  return data as T;
}

/** Just the host:port the app is talking to, for a failure banner. */
export function apiHost(): string {
  return API_URL.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
}

/** "CODE 500" for a banner: a screenshot of a failure then says what actually broke. */
export function errorTag(e: unknown): string {
  if (e instanceof ApiError) return e.status ? `${e.code} ${e.status}` : e.code;
  return "NETWORK";
}

/**
 * A file url is built by the server from PUBLIC_BASE_URL, which this phone may not reach: a laptop's
 * localhost, or a host behind the address the app talks to. The server's files are always asked for
 * where the app already talks.
 */
export function absoluteFileUrl(url: string): string {
  try {
    const target = new URL(url, API_URL);
    return target.pathname.startsWith("/api/files/") ? `${new URL(API_URL).origin}${target.pathname}${target.search}` : url;
  } catch {
    return url;
  }
}

/** Files are served under /api/files and need the same bearer token. */
export function fileSource(url: string | null | undefined) {
  if (!url) return undefined;
  const reachable = absoluteFileUrl(url);
  return { uri: reachable, headers: tokens.access ? { authorization: `Bearer ${tokens.access}` } : undefined };
}
