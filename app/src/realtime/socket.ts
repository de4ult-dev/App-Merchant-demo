import { useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";

import { refreshTokens } from "../api/client";
import { API_URL } from "../api/config";
import { tokens } from "../api/tokens";

type Ack<T = unknown> = { ok: true; clientId?: string; message?: T } | { ok: false; error: { code: string; message: string } };

let socket: Socket | null = null;

/**
 * One Socket.IO connection for the whole app, authenticated with the access token (see the
 * backend README, "Socket.io"). An expired token is refreshed and the socket reconnects.
 */
export function getSocket(): Socket {
  // The server rejects a handshake that carries no token, and a rejected handshake is the end of
  // the road for that socket: socket.io stops trying. This module builds its first socket as soon
  // as the app renders, which is often before the saved session is restored, so that first socket
  // was rejected and then reused for the rest of the session - and every real-time event with it,
  // notifications included, went nowhere. A socket that has stopped trying is dropped and built
  // again with whatever token exists now.
  if (socket && !socket.active) {
    socket.removeAllListeners();
    socket = null;
  }
  if (socket) return socket;
  socket = io(API_URL, {
    auth: (cb) => cb({ token: tokens.access }),
    transports: ["websocket"],
    reconnectionDelay: 1500,
  });
  socket.on("connect_error", async (err) => {
    if (err.message === "TOKEN_EXPIRED" && (await refreshTokens())) socket?.connect();
  });
  return socket;
}

export function closeSocket() {
  socket?.disconnect();
  socket = null;
}

export function emitAck<T>(event: string, payload: object, timeoutMs = 10_000): Promise<Ack<T>> {
  return new Promise((resolve) => {
    const s = getSocket();
    let sent = false;
    const send = () => {
      if (sent) return;
      sent = true;
      s.timeout(timeoutMs).emit(event, payload, (err: unknown, ack: Ack<T>) => {
        resolve(err ? { ok: false, error: { code: "TIMEOUT", message: "timeout" } } : ack);
      });
    };
    // A phone that just came back from the background is often mid-reconnect, and an emit into a
    // dead socket goes nowhere. Wait for the connection (up to 5s) before sending.
    if (s.connected) send();
    else {
      s.once("connect", send);
      setTimeout(send, Math.min(timeoutMs, 5000));
    }
  });
}

/** Subscribe to a server event for the life of a component. `enabled` lets a caller wait until
 *  there is a session, so the first socket is not built without a token. */
export function useSocketEvent<T>(event: string, handler: (payload: T) => void, enabled = true) {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    if (!enabled) return;
    const s = getSocket();
    const fn = (p: T) => ref.current(p);
    s.on(event, fn);
    return () => {
      s.off(event, fn);
    };
  }, [event, enabled]);
}

/** Join a room while mounted, and again after every reconnect. */
export function useRoom(join: string, leave: string, payload: object | null) {
  const key = JSON.stringify(payload);
  useEffect(() => {
    if (!payload) return;
    const s = getSocket();
    const doJoin = () => s.emit(join, payload, () => undefined);
    if (s.connected) doJoin();
    s.on("connect", doJoin);
    return () => {
      s.off("connect", doJoin);
      s.emit(leave, payload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [join, leave, key]);
}

export const newClientId = () => `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
