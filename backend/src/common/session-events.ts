import { Injectable } from '@nestjs/common';

type Listener = (event: { userId: string; sessionId?: string }) => void;

/**
 * Tells the socket gateway that a session was signed out, so its open sockets close too.
 * Without a sessionId, every session of the user was signed out.
 */
@Injectable()
export class SessionEvents {
  private listener: Listener | null = null;

  onRevoked(listener: Listener): void {
    this.listener = listener;
  }

  revoked(userId: string, sessionId?: string): void {
    this.listener?.({ userId, sessionId });
  }
}
