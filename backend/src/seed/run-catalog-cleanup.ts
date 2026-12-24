import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { AppModule } from '../app.module';
import { PhoneModel, PhoneModelDocument } from '../catalog/phone-model.schema';
import { stripBrandFromModelName } from '../catalog/model-name';
import { DistributorPrice } from '../distributor/distributor-price.schema';
import { PriceSnapshot } from '../distributor/price-snapshot.schema';
import { ModelFollow } from '../schemas/follow.schema';

/**
 * One-off cleanup for catalog rows entered with the brand inside the model name
 * ("Honor" + "Honor X7b"), which every screen printed as "Honor Honor X7b".
 *
 * A row whose clean name is free is simply renamed. A row whose clean name already
 * exists for the same brand is a duplicate of a real model, so it is merged into it:
 * its distributor prices, price history and merchant follows move across (a price the
 * real model already has for the same variant wins), and the duplicate row is removed.
 * Nothing is written without --apply; without it the script prints the plan.
 */
async function main() {
  const apply = process.argv.includes('--apply');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  const models = app.get<Model<PhoneModelDocument>>(getModelToken(PhoneModel.name));
  const prices = app.get<Model<any>>(getModelToken(DistributorPrice.name));
  const history = app.get<Model<any>>(getModelToken(PriceSnapshot.name));
  const follows = app.get<Model<any>>(getModelToken(ModelFollow.name));

  const rows = (await models.find({}).select('brand modelName').lean()) as any[];
  const plan: { id: string; brand: string; from: string; to: string; into?: string }[] = [];
  for (const row of rows) {
    const to = stripBrandFromModelName(row.brand, row.modelName);
    if (to === row.modelName) continue;
    const clash = (await models
      .findOne({ brand: row.brand, modelName: to, _id: { $ne: row._id } })
      .select('_id')
      .lean()) as any;
    plan.push({ id: String(row._id), brand: row.brand, from: row.modelName, to, into: clash ? String(clash._id) : undefined });
  }

  console.log(`scanned ${rows.length} models, ${plan.length} carry their brand inside the name`);
  if (!plan.length) {
    await app.close();
    return;
  }

  for (const fix of plan) {
    const where = fix.into ? `merge into ${fix.brand} "${fix.to}"` : 'rename';
    console.log(`\n${fix.brand} | "${fix.from}" -> "${fix.to}"  (${where})`);

    const ownPrices = await prices.find({ phoneModel: fix.id }).lean();
    const ownHistory = await history.countDocuments({ phoneModel: fix.id });
    const ownFollows = await follows.find({ phoneModel: fix.id }).lean();
    console.log(`  ${ownPrices.length} price rows, ${ownHistory} history rows, ${ownFollows.length} merchant follows`);

    if (!fix.into) {
      if (apply) await models.updateOne({ _id: fix.id }, { $set: { modelName: fix.to } });
      continue;
    }

    // Move the prices the real model does not already have, then drop the duplicate row.
    let moved = 0;
    let dropped = 0;
    for (const price of ownPrices as any[]) {
      const twin = await prices.exists({
        distributor: price.distributor,
        phoneModel: fix.into,
        colour: price.colour ?? null,
        storageGb: price.storageGb ?? null,
      });
      if (twin) {
        dropped += 1;
        if (apply) await prices.deleteOne({ _id: price._id });
      } else {
        moved += 1;
        if (apply) await prices.updateOne({ _id: price._id }, { $set: { phoneModel: fix.into } });
      }
    }
    let followsMoved = 0;
    for (const follow of ownFollows as any[]) {
      const twin = await follows.exists({ merchant: follow.merchant, phoneModel: fix.into });
      if (twin) {
        if (apply) await follows.deleteOne({ _id: follow._id });
      } else {
        followsMoved += 1;
        if (apply) await follows.updateOne({ _id: follow._id }, { $set: { phoneModel: fix.into } });
      }
    }
    if (apply) {
      await history.updateMany({ phoneModel: fix.id }, { $set: { phoneModel: fix.into } });
      await models.deleteOne({ _id: fix.id });
    }
    console.log(`  prices moved ${moved}, duplicates dropped ${dropped}, follows moved ${followsMoved}, history moved ${ownHistory}`);
  }

  console.log(apply ? '\napplied' : '\ndry run - add --apply to write');
  await app.close();
}

main().catch((error) => {
  console.error('[catalog-cleanup] failed:', error?.message ?? error);
  process.exit(1);
});
