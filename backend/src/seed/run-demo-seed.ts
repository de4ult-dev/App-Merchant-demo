import { NestFactory } from '@nestjs/core';

import { AppModule } from '../app.module';
import { DemoMarketService } from './demo/demo-market.service';
import { DemoSeedService } from './demo/demo-seed.service';

/**
 * The rich demo data, in one command: npm run seed:demo
 * It fills the app with a market worth of rows and prints who to sign in as.
 */
async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  const seed = app.get(DemoSeedService);
  const summary = await seed.run();
  await app.get(DemoMarketService).run();

  console.log('\nDemo data ready.\n');
  console.log('Rows:');
  for (const [name, count] of Object.entries(summary.created)) {
    console.log(`  ${name.padEnd(18)} ${count}`);
  }
  console.log('\nSign in with these numbers (any of them), code: 123456');
  console.log('  (the code is OTP_FIXED_CODE; with OTP_SENDER=log the server prints it)');
  console.log('');
  for (const account of summary.accounts) {
    const shop = account.shop ? ` - ${account.shop}` : '';
    const status = account.status ? ` [${account.status}]` : '';
    console.log(`  ${account.role.padEnd(34)} ${account.mobile}  ${account.name}${shop}${status}`);
  }
  console.log('');
  await app.close();
}

main().catch((error) => {
  console.error('[demo-seed] failed:', error?.message ?? error);
  process.exit(1);
});
