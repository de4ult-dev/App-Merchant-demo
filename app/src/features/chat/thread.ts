import type { Attachment, ReplyTo, UserBrief } from "../../api/types";

/** What the room's messages and the private ones have in common. */
export interface ThreadMessage {
  id: string;
  sender: UserBrief | null;
  body: string;
  attachments: Attachment[];
  replyTo?: ReplyTo | null;
  createdAt: string;
  deleted?: boolean;
  deliveredAt?: string | null;
  readAt?: string | null;
  /** Given by this phone when it wrote the message. It stays after the server's answer, so the row never remounts. */
  clientId?: string;
  pending?: boolean;
  failed?: boolean;
}

export interface Thread<M extends ThreadMessage> {
  messages: M[];
  hasMore: boolean;
}

/** How many messages a closed thread keeps, so it opens full the next time. */
const KEEP = 40;
/** How far the phone's clock may run from the server's. */
const SKEW_MS = 2 * 60_000;

export const isUnsent = (m: ThreadMessage) => !!m.pending || !!m.failed;
export const rowKey = (m: ThreadMessage) => m.clientId ?? m.id;

/** The server's copy of a message this phone already shows, keeping its row and its local photo. */
function adopt<M extends ThreadMessage>(shown: M, fresh: M): M {
  const same = shown.body === fresh.body && !!shown.deleted === !!fresh.deleted && !isUnsent(shown)
    && (shown.deliveredAt ?? null) === (fresh.deliveredAt ?? null) && (shown.readAt ?? null) === (fresh.readAt ?? null);
  if (same) return shown;
  const keepFiles = !!shown.clientId && !fresh.deleted && shown.attachments.length === fresh.attachments.length;
  return { ...fresh, clientId: shown.clientId, attachments: keepFiles ? shown.attachments : fresh.attachments };
}

const isCopyOf = (local: ThreadMessage, sent: ThreadMessage, me: string | null | undefined) =>
  isUnsent(local) && sent.sender?.id === me && local.body === sent.body && local.attachments.length === sent.attachments.length;

/** One message from the server or from its answer: takes the place of the local copy, or joins the end. */
export function absorb<M extends ThreadMessage>(list: M[], fresh: M, me: string | null | undefined, clientId?: string): M[] {
  const known = list.findIndex((m) => m.id === fresh.id);
  const local = list.findIndex((m) => (clientId ? m.clientId === clientId && m.id !== fresh.id : isCopyOf(m, fresh, me)));
  if (known >= 0) {
    const next = list.map((m, i) => (i === known ? adopt(m, fresh) : m));
    return clientId && local >= 0 ? next.filter((m) => m.clientId !== clientId || m.id === fresh.id) : next;
  }
  if (local >= 0) return list.map((m, i) => (i === local ? adopt(m, fresh) : m));
  return [...list, fresh];
}

/** The newest page from the server laid over what the phone shows. Nothing still on its way is lost. */
export function mergePage<M extends ThreadMessage>(shown: Thread<M> | undefined, page: Thread<M>, me: string | null | undefined): Thread<M> {
  if (!shown) return page;
  const byId = new Map(shown.messages.map((m) => [m.id, m]));
  const first = page.messages[0];
  const last = page.messages[page.messages.length - 1];
  // With no message in common there is a gap between the two, so the old ones go.
  const overlaps = page.messages.some((m) => byId.has(m.id));
  const sent = shown.messages.filter((m) => !isUnsent(m));
  const older = first && overlaps ? sent.filter((m) => m.createdAt < first.createdAt) : [];
  const inPage = new Set(page.messages.map((m) => m.id));
  const newer = last ? sent.filter((m) => m.createdAt > last.createdAt && !inPage.has(m.id)) : [];
  let messages = [...older, ...page.messages.map((m) => { const known = byId.get(m.id); return known ? adopt(known, m) : m; }), ...newer];
  for (const local of shown.messages.filter(isUnsent)) {
    const at = messages.findIndex((m) => !byId.has(m.id) && !m.clientId && isCopyOf(local, m, me) && Date.parse(m.createdAt) >= Date.parse(local.createdAt) - SKEW_MS);
    messages = at >= 0 ? messages.map((m, i) => (i === at ? adopt(local, m) : m)) : [...messages, local];
  }
  return { messages, hasMore: older.length ? shown.hasMore : page.hasMore };
}

/** What stays in memory once the thread is closed. */
export function trim<M extends ThreadMessage>(thread: Thread<M>): Thread<M> {
  if (thread.messages.length <= KEEP) return thread;
  return { messages: thread.messages.slice(-KEEP), hasMore: true };
}
