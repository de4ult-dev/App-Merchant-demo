import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

import { AppConfig } from './app-config';

export interface IndexSyncReport {
  collection: string;
  dropped: string[];
  failed?: string;
}

/**
 * Brings the indexes in the database in line with the schemas this build has.
 *
 * A schema change that alters a unique index - patch 0020 did exactly that to a
 * distributor price, which used to be one row per distributor per model and is now one
 * row per distributor per model per variant - leaves the old index behind on a database
 * that was created before it. The old index keeps enforcing the old rule, and the app
 * then fails on the first write that is legal today. Mongoose creates missing indexes but
 * never drops the ones a schema stopped declaring, so this runs on every boot and does
 * both: drop what the schema no longer declares, create what it does. It is idempotent,
 * and a collection that cannot be reconciled is logged and skipped rather than stopping
 * the app.
 */
@Injectable()
export class IndexSyncService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Indexes');

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly config: AppConfig,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.syncIndexes) return;
    await this.run();
  }

  async run(): Promise<IndexSyncReport[]> {
    const report: IndexSyncReport[] = [];

    for (const [name, model] of Object.entries(this.connection.models)) {
      const collection = model.collection.collectionName;
      try {
        const dropped = await model.syncIndexes();
        report.push({ collection, dropped });
        if (dropped.length) {
          this.logger.log(`${collection}: dropped ${dropped.join(', ')}`);
        }
      } catch (error) {
        // A collection whose data breaks a new unique index is reported, not fatal: the
        // rest of the app still boots and the operator can see what needs cleaning up.
        report.push({ collection, dropped: [], failed: (error as Error).message });
        this.logger.error(`${name}: index sync failed: ${(error as Error).message}`);
      }
    }

    return report;
  }
}
