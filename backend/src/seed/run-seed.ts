import { NestFactory } from '@nestjs/core';

import { AppModule } from '../app.module';
import { SeedService } from './seed.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  const seed = app.get(SeedService);
  const reset = process.argv.includes('--reset');
  const summary = await seed.run({ reset });

  console.log(`\nSeed complete.${reset ? ' (collections were reset)' : ''}`);
  console.log(JSON.stringify(summary, null, 2));
  await app.close();
}

main().catch((error) => {
  console.error('[seed] failed:', error?.message ?? error);
  process.exit(1);
});
