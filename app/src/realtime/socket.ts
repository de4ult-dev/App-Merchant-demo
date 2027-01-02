import { useEffect, useRef, useState } from "react";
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
  if (!socket) {
    socket = io(API_URL, {
      auth: (cb) => cb({ token: tokens.access }),
      // Plain requests first, then a WebSocket where the way to the server allows one: a proxy in
      // between may not, and the chat must still be live.
      transports: ["polling", "websocket"],
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });
    socket.on("connect_error", async (err) => {
      if (err.message === "TOKEN_EXPIRED" && (await refreshTokens())) socket?.connect();
    });
  }
  // A refused handshake (no token yet, or an expired one) stops socket.io for good. The same
  // socket is woken up with the token there is now: a new one would lose every listener.
  else if (!socket.active && tokens.access) socket.connect();
  return socket;
}

export function closeSocket() {
  socket?.disconnect();
  socket = null;
}

/** Back from the background: a connection left alone that long is often dead without knowing it. */
export function wakeSocket(stale: boolean) {
  if (!socket || !tokens.access || (socket.connected && !stale)) return;
  socket.disconnect().connect();
}

/** Sends an event and waits for the answer. Without a connection it waits up to `waitMs` for one. */
export function emitAck<T>(event: string, payload: object, timeoutMs = 10_000, waitMs = Math.min(timeoutMs, 5000)): Promise<Ack<T>> {
  return new Promise((resolve) => {
    const s = getSocket();
    const send = () => {
      clearTimeout(timer);
      s.timeout(timeoutMs).emit(event, payload, (err: unknown, ack: Ack<T>) => {
        resolve(err ? { ok: false, error: { code: "TIMEOUT", message: "timeout" } } : ack);
      });
    };
    const timer = setTimeout(() => {
      if (s.connected) return;
      s.off("connect", send);
      resolve({ ok: false, error: { code: "NO_CONNECTION", message: "no connection" } });
    }, waitMs);
    if (s.connected) send();
    else s.once("connect", send);
  });
}

/** Runs when the connection comes back after a break, to fetch what was missed. */
export function useReconnected(handler: () => void) {
  useEffect(() => {
    const s = getSocket();
    let dropped = false;
    const down = () => { dropped = true; };
    const up = () => {
      if (dropped) handler();
      dropped = false;
    };
    s.on("disconnect", down);
    s.on("connect", up);
    return () => {
      s.off("disconnect", down);
      s.off("connect", up);
    };
  }, [handler]);
}

/** False once the connection has been down for a moment, for the "connecting" line in the headers. */
export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const s = getSocket();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const down = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setOnline(s.connected), 1500);
    };
    const up = () => {
      clearTimeout(timer);
      setOnline(true);
    };
    if (!s.connected) down();
    s.on("connect", up);
    s.on("disconnect", down);
    return () => {
      clearTimeout(timer);
      s.off("connect", up);
      s.off("disconnect", down);
    };
  }, []);
  return online;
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

/** Join a room while mounted, and again after every reconnect. Without `leave` the phone stays in it. */
export function useRoom(join: string, leave: string | null, payload: object | null) {
  const key = JSON.stringify(payload);
  useEffect(() => {
    if (!payload) return;
    const s = getSocket();
    const doJoin = () => s.emit(join, payload, () => undefined);
    if (s.connected) doJoin();
    s.on("connect", doJoin);
    return () => {
      s.off("connect", doJoin);
      if (leave) s.emit(leave, payload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [join, leave, key]);
}

export const newClientId = () => `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
