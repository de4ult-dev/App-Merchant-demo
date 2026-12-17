import { Injectable } from '@nestjs/common';

/**
 * Who has a socket open right now. Kept in memory on purpose: presence is about the
 * current connection, not about history, and the gateway is the only writer.
 */
@Injectable()
export class PresenceService {
  private readonly sockets = new Map<string, number>();

  add(userId: string): void {
    this.sockets.set(userId, (this.sockets.get(userId) ?? 0) + 1);
  }

  remove(userId: string): void {
    const open = this.sockets.get(userId) ?? 0;
    if (open <= 1) this.sockets.delete(userId);
    else this.sockets.set(userId, open - 1);
  }

  isOnline(userId: string): boolean {
    return this.sockets.has(String(userId));
  }

  onlineCount(): number {
    return this.sockets.size;
  }

  /** The ids, capped so one response cannot grow with the whole merchant base. */
  onlineIds(limit = 200): string[] {
    return [...this.sockets.keys()].slice(0, limit);
  }
}
