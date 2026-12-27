import { Global, Injectable, Module } from '@nestjs/common';

/**
 * One signal for the dashboard's Home numbers: "something that feeds /admin/stats changed, read it
 * again". It carries no data, because those numbers are a handful of aggregates and sending them
 * would duplicate the query; the dashboard refetches the one endpoint it already reads.
 *
 * A burst is folded into one event. Opening and closing the app writes twice, an admin saving five
 * prices writes five times, and the Home numbers are the same either way - one event per window is
 * all a reader needs, and it keeps a busy minute from becoming a storm.
 */
@Injectable()
export class StatsEvents {
  private publish: (() => void) | null = null;
  private timer: NodeJS.Timeout | null = null;
  private pending = false;
  private readonly windowMs = 2000;

  /** Wired once by the socket gateway, which owns the connections. */
  setPublisher(publish: () => void): void {
    this.publish = publish;
  }

  bump(): void {
    if (this.timer) {
      this.pending = true;
      return;
    }
    this.fire();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.pending) {
        this.pending = false;
        this.bump();
      }
    }, this.windowMs);
    this.timer.unref?.();
  }

  private fire(): void {
    try {
      this.publish?.();
    } catch {
      // A dead socket must never break the write that caused the event.
    }
  }
}

/** Global so any service can say "the numbers moved" without an import cycle through the gateway. */
@Global()
@Module({ providers: [StatsEvents], exports: [StatsEvents] })
export class StatsEventsModule {}
