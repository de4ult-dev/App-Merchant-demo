import { Global, Injectable, Module } from '@nestjs/common';

/** One signal for the room: an offer was posted, edited or closed. It carries no data; the app reads the list again. */
@Injectable()
export class BoardEvents {
  private publish: (() => void) | null = null;

  /** Wired once by the socket gateway, which owns the connections. */
  setPublisher(publish: () => void): void {
    this.publish = publish;
  }

  changed(): void {
    try {
      this.publish?.();
    } catch {
      // A dead socket must never break the write that caused the event.
    }
  }
}

/** Global so the market can speak to the room without an import cycle through the gateway. */
@Global()
@Module({ providers: [BoardEvents], exports: [BoardEvents] })
export class BoardEventsModule {}
