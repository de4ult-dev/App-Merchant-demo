import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

import { DemoMarketService } from './demo-market.service';
import { DemoSeedService } from './demo-seed.service';

const MARKERS = 'app_state';

/**
 * Fills a new database with the demo data, for hosts with no shell to run the seed from.
 * Each part has its own marker, written last: an interrupted part starts again on the next boot,
 * a finished one never overwrites what testers changed, and a part added later still gets in.
 */
@Injectable()
export class DemoSeedOnce {
  private readonly logger = new Logger('DemoSeed');

  constructor(
    private readonly seed: DemoSeedService,
    private readonly market: DemoMarketService,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  async run(): Promise<boolean> {
    const first = await this.once('demo-seed', () => this.seed.run());
    const market = await this.once('demo-market', () => this.market.run());
    return first || market;
  }

  private async once(key: string, fill: () => Promise<unknown>): Promise<boolean> {
    const state = this.connection.collection<{ key: string; doneAt: Date }>(MARKERS);
    if (await state.findOne({ key })) return false;
    this.logger.log(`filling ${key}`);
    await fill();
    await state.insertOne({ key, doneAt: new Date() });
    this.logger.log(`${key} ready`);
    return true;
  }
}
