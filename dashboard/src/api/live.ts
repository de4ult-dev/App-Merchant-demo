import { io, Socket } from "socket.io-client";

import { API_URL, refreshTokens } from "./client";
import { tokens } from "./tokens";

/** What the dashboard's own connection to the backend is doing right now. */
export type LiveState = "connecting" | "live" | "offline";

/**
 * The dashboard's socket to the same backend the REST calls go to, authenticated with the admin's
 * access token. It listens for one event, `admin:stats`, which the backend sends when something
 * that feeds the Home numbers changed: a sign-up, a review decision, a support message, a post, a
 * price, a merchant connecting or leaving.
 *
 * The event carries no numbers on purpose. Home already has an endpoint that returns them, so the
 * event only says "read that again" and there is one source of truth for what a card shows.
 *
 * The socket is the dashboard's own connection: the backend keeps it out of the merchant presence
 * count, so opening the dashboard never moves «متصلين دلوقتي».
 */
export function connectStats(onChange: () => void, onState: (state: LiveState) => void): () => void {
  let closed = false;
  const socket: Socket = io(API_URL, {
    auth: (cb) => cb({ token: tokens.access }),
    // Plain requests first, then a WebSocket where the proxy in between allows one.
    transports: ["polling", "websocket"],
    reconnectionDelay: 2000,
    reconnectionDelayMax: 15000,
  });

  socket.on("connect", () => {
    if (!closed) onState("live");
  });
  socket.on("disconnect", () => {
    if (!closed) onState("offline");
  });
  socket.on("connect_error", async (error: Error) => {
    if (closed) return;
    onState("offline");
    // An expired token is the one failure the dashboard can fix by itself: refresh and try again.
    // A rejected handshake ends that socket for good, so a fresh one is built.
    if (error.message === "TOKEN_EXPIRED" && (await refreshTokens()) && !closed) socket.connect();
  });
  socket.on("admin:stats", () => {
    if (!closed) onChange();
  });

  return () => {
    closed = true;
    socket.removeAllListeners();
    socket.disconnect();
  };
}
