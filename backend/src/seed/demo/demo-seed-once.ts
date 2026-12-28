import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

import { DemoSeedService } from './demo-seed.service';

const MARKER = { collection: 'app_state', key: 'demo-seed' };

/**
 * Fills a new database with the demo data, for hosts with no shell to run the seed from.
 * The marker is written last, so an interrupted run starts again on the next boot and a
 * finished one never overwrites what testers changed.
 */
@Injectable()
export class DemoSeedOnce {
  private readonly logger = new Logger('DemoSeed');

  constructor(
    private readonly seed: DemoSeedService,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  async run(): Promise<boolean> {
    const state = this.connection.collection<{ key: string; doneAt: Date }>(MARKER.collection);
    if (await state.findOne({ key: MARKER.key })) return false;
    this.logger.log('seeding the demo data');
    await this.seed.run();
    await state.insertOne({ key: MARKER.key, doneAt: new Date() });
    this.logger.log('demo data ready');
    return true;
  }
}
