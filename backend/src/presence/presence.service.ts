import { Injectable } from '@nestjs/common';

type Presence = { sockets: number; role: string };

/**
 * Who has a socket open right now. Kept in memory on purpose: presence is about the
 * current connection, not about history, and the gateway is the only writer.
 *
 * Each entry keeps the role that opened it, because the two questions asked of this service are
 * not the same question: the merchant room asks who is connected at all, and the dashboard's
 * "connected now" asks how many merchants are in the market - an admin reading the dashboard is
 * not one of them.
 */
@Injectable()
export class PresenceService {
  private readonly sockets = new Map<string, Presence>();

  add(userId: string, role = 'unknown'): void {
    const id = String(userId);
    const open = this.sockets.get(id);
    if (open) open.sockets += 1;
    else this.sockets.set(id, { sockets: 1, role });
  }

  remove(userId: string): void {
    const id = String(userId);
    const open = this.sockets.get(id);
    if (!open) return;
    if (open.sockets <= 1) this.sockets.delete(id);
    else open.sockets -= 1;
  }

  isOnline(userId: string): boolean {
    return this.sockets.has(String(userId));
  }

  /** Everyone with a socket, or only one role: onlineCount('merchant') is the market's number. */
  onlineCount(role?: string): number {
    if (!role) return this.sockets.size;
    let n = 0;
    for (const entry of this.sockets.values()) if (entry.role === role) n += 1;
    return n;
  }

  /** The ids, capped so one response cannot grow with the whole merchant base. */
  onlineIds(limit = 200): string[] {
    return [...this.sockets.keys()].slice(0, limit);
  }
}
