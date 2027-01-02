import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import { ApiError } from "../../api/client";
import { chats, group, PickedImage, uploads } from "../../api/endpoints";
import type { ChatMessage, GroupMessage, UserBrief } from "../../api/types";
import { preparePhoto, readBase64 } from "../../lib/media";
import { emitAck, newClientId, useReconnected, useSocketEvent } from "../../realtime/socket";
import { useAuth } from "../../state/auth";
import { absorb, mergePage, Thread, ThreadMessage, trim } from "./thread";

const NONE: never[] = [];

/** A message waits this long for a connection before it is marked as not sent: a sleeping server needs about a minute. */
const WAIT_MS = 75_000;
const ACK_MS = 20_000;

export interface Draft {
  body?: string;
  images?: PickedImage[];
  audio?: { uri: string; name: string; type: string };
  reply?: { id?: string; name: string; text: string } | null;
}

export class SendError extends Error {
  constructor(readonly stage: "upload" | "send", readonly reason: unknown, readonly draft: Draft) {
    super("send failed");
  }
}

interface Source<M extends ThreadMessage> {
  key: readonly unknown[];
  event: string;
  payload: Record<string, unknown>;
  page: (before?: string) => Promise<Thread<M>>;
  accepts: (message: M) => boolean;
}

export const roomSource: Source<GroupMessage> = {
  key: ["thread", "room"],
  event: "group:message",
  payload: {},
  page: (before) => group.history(before),
  accepts: () => true,
};

export const chatSource = (id: string): Source<ChatMessage> => ({
  key: ["thread", "chat", id],
  event: "chat:message",
  payload: { chatId: id },
  page: (before) => chats.history(id, before),
  accepts: (message) => message.chat === id,
});

/** What is still unsent, by client id, so a failed message can be tried again. */
const drafts = new Map<string, Draft>();
/** Messages leave a thread in the order they were written, each one after the answer to the one before. */
const lines = new Map<string, Promise<unknown>>();

const myId = () => useAuth.getState().user?.id;
const myself = (): UserBrief => {
  const { user, merchant } = useAuth.getState();
  return { id: user?.id ?? null, name: merchant?.merchant.displayName ?? user?.name ?? "", role: "merchant" };
};

function options<M extends ThreadMessage>(qc: QueryClient, source: Source<M>) {
  return {
    queryKey: source.key,
    queryFn: async (): Promise<Thread<M>> => {
      const { messages, hasMore } = await source.page();
      return mergePage(qc.getQueryData<Thread<M>>(source.key), { messages, hasMore }, myId());
    },
    staleTime: 0,
    gcTime: 30 * 60_000,
    // Rows are matched by id in mergePage; matching them by position would copy every row.
    structuralSharing: false as const,
  };
}

/** Loads a thread before it is opened, so it opens full. */
export function prefetchThread<M extends ThreadMessage>(qc: QueryClient, source: Source<M>) {
  if (qc.getQueryData(source.key)) return;
  void qc.prefetchQuery(options(qc, source));
}

/** A message that arrived while its thread is closed. */
export function receive<M extends ThreadMessage>(qc: QueryClient, source: Source<M>, message: M) {
  qc.setQueryData<Thread<M>>(source.key, (cur) => (cur ? { ...cur, messages: absorb(cur.messages, message, myId()) } : cur));
}

/**
 * One thread's messages: shown from memory at once, then refreshed, live, and written to without
 * waiting. The room and the private chats share it. `source` must keep its identity between renders.
 */
export function useThread<M extends ThreadMessage>(source: Source<M>, onIncoming?: (message: M) => void) {
  const qc = useQueryClient();
  const query = useQuery(options(qc, source));
  const { refetch } = query;

  const update = useCallback((change: (messages: M[]) => M[]) => {
    qc.setQueryData<Thread<M>>(source.key, (cur) => ({ hasMore: cur?.hasMore ?? false, messages: change(cur?.messages ?? []) }));
  }, [qc, source]);

  // Messages sent while the phone was offline never reach the socket.
  useReconnected(useCallback(() => { void refetch(); }, [refetch]));
  useEffect(() => {
    const threadKey = source.key;
    return () => { qc.setQueryData<Thread<M>>(threadKey, (cur) => (cur ? trim(cur) : cur)); };
  }, [qc, source]);

  useSocketEvent<{ message: M }>(source.event, ({ message }) => {
    if (!source.accepts(message)) return;
    update((list) => absorb(list, message, myId()));
    if (message.sender?.id !== myId()) onIncoming?.(message);
  });

  const paging = useRef(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadOlder = useCallback(async () => {
    const { key: threadKey, page } = source;
    const cur = qc.getQueryData<Thread<M>>(threadKey);
    const first = cur?.messages.find((m) => !m.pending && !m.failed);
    if (!cur?.hasMore || !first || paging.current) return;
    paging.current = true;
    setLoadingOlder(true);
    try {
      const older = await page(first.id);
      qc.setQueryData<Thread<M>>(threadKey, (now) => {
        const have = new Set(now?.messages.map((m) => m.id));
        return { hasMore: older.hasMore, messages: [...older.messages.filter((m) => !have.has(m.id)), ...(now?.messages ?? [])] };
      });
    } catch {
      // The next scroll to the top asks again.
    } finally {
      paging.current = false;
      setLoadingOlder(false);
    }
  }, [qc, source]);

  const deliver = useCallback(async (clientId: string, draft: Draft) => {
    const { key: threadKey, event, payload } = source;
    const change = (fn: (messages: M[]) => M[]) => qc.setQueryData<Thread<M>>(threadKey, (cur) => ({ hasMore: cur?.hasMore ?? false, messages: fn(cur?.messages ?? []) }));
    let stage: "upload" | "send" = "upload";
    try {
      const attachments = await upload(draft);
      stage = "send";
      const emit = () => emitAck<M>(event, { ...payload, body: draft.body ?? "", attachments, clientId, replyTo: draft.reply?.id }, ACK_MS, WAIT_MS);
      const lineKey = JSON.stringify(threadKey);
      const turn = (lines.get(lineKey) ?? Promise.resolve()).then(emit, emit);
      lines.set(lineKey, turn.catch(() => undefined));
      const ack = await turn;
      if (!ack.ok) throw new ApiError(0, ack.error?.code ?? "SEND_FAILED", ack.error?.message ?? "send failed");
      drafts.delete(clientId);
      const sent = ack.message;
      change((list) => (sent ? absorb(list, sent, myId(), clientId) : list.map((m) => (m.clientId === clientId ? { ...m, pending: false } : m))));
    } catch (reason) {
      console.warn(`[thread] ${stage} failed`, reason);
      let unsent = false;
      change((list) => list.map((m) => {
        if (m.clientId !== clientId || !m.pending) return m;
        unsent = true;
        return { ...m, pending: false, failed: true };
      }));
      // The server had it after all: its own copy already took this one's place.
      if (unsent) throw new SendError(stage, reason, draft);
    }
  }, [qc, source]);

  /** Shows the message at once and sends it behind. Rejects with a SendError; the message stays, marked. */
  const send = useCallback((draft: Draft) => {
    const clientId = newClientId();
    drafts.set(clientId, draft);
    const files = draft.audio ? [{ ...draft.audio, kind: "audio" as const }] : (draft.images ?? []).map((image) => ({ ...image, kind: "image" as const }));
    update((list) => {
      // A phone whose clock runs late must not file the new message above the last one.
      const after = list.length ? Date.parse(list[list.length - 1].createdAt) + 1 : 0;
      const message = {
        ...source.payload,
        id: clientId,
        clientId,
        sender: myself(),
        body: draft.body ?? "",
        attachments: files.map((file, i) => ({ key: `local-${clientId}-${i}`, url: file.uri, mimeType: file.type, size: 0, kind: file.kind })),
        replyTo: draft.reply?.id ? { id: draft.reply.id, sender: { id: null, name: draft.reply.name, role: "merchant" }, body: draft.reply.text, attachmentKind: null } : null,
        createdAt: new Date(Math.max(Date.now(), after)).toISOString(),
        pending: true,
      };
      return [...list, message as unknown as M];
    });
    return deliver(clientId, draft);
  }, [deliver, update, source]);

  const retry = useCallback((message: M) => {
    const clientId = message.clientId;
    if (!clientId || !message.failed) return Promise.resolve();
    const draft = drafts.get(clientId) ?? { body: message.body };
    update((list) => list.map((m) => (m.clientId === clientId ? { ...m, failed: false, pending: true } : m)));
    return deliver(clientId, draft);
  }, [deliver, update]);

  const remove = useCallback((id: string) => update((list) => list.filter((m) => m.id !== id)), [update]);

  return { messages: query.data?.messages ?? NONE, hasMore: query.data?.hasMore ?? false, loading: query.isPending, loadingOlder, update, loadOlder, send, retry, remove };
}

/** Puts the draft's files on the server and returns their keys. */
async function upload(draft: Draft): Promise<string[] | undefined> {
  if (draft.audio) {
    const bytes = await readBase64(draft.audio.uri);
    // A recording the app cannot read is its own failure: an empty body would come back as a type refusal.
    if (!bytes && Platform.OS !== "web") throw new ApiError(0, "RECORDING_EMPTY", "recording has no bytes");
    return [(await uploads.audio(bytes ? { ...draft.audio, base64: bytes } : draft.audio)).attachment.key];
  }
  if (!draft.images?.length) return undefined;
  const sent = await Promise.all(draft.images.map(async (image) => uploads.image(await preparePhoto(image))));
  return sent.map((one) => one.attachment.key);
}
