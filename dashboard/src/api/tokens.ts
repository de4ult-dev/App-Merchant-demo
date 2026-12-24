/** Access and refresh tokens, kept in this browser so a reload stays signed in. */
const KEY = "souq.dashboard.tokens";

type Pair = { access: string | null; refresh: string | null };

function read(): Pair {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return { access: v?.access ?? null, refresh: v?.refresh ?? null };
  } catch {
    return { access: null, refresh: null };
  }
}

export const tokens: Pair & { set: (p: Pair) => void; clear: () => void } = {
  ...read(),
  set(p) {
    tokens.access = p.access;
    tokens.refresh = p.refresh;
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch {
      // Private mode: the session lasts until the tab closes.
    }
  },
  clear() {
    tokens.set({ access: null, refresh: null });
  },
};

/** One id per browser, so the backend lists this dashboard as one device session. */
export function deviceId() {
  const k = "souq.dashboard.device";
  let id = localStorage.getItem(k);
  if (!id) {
    id = `web-${crypto.randomUUID()}`;
    localStorage.setItem(k, id);
  }
  return id;
}
