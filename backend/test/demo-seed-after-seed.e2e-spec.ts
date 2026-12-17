import { signIn, signInAsSuperAdmin, startServer, TestServer } from './helpers';
import { SeedService } from '../src/seed/seed.service';
import { DemoSeedService } from '../src/seed/demo/demo-seed.service';

/**
 * The two seeds on one database. The ordinary seed has its own three models, its own
 * merchant and its own deal; the rich seed covers a whole market. Both write the same
 * collections, and several of those carry a unique index (a model's brand and name, a
 * price's distributor and variant, a follow's pair), so this is the case that broke on a
 * database that had already been seeded: the rich seed must adopt those rows, not fight
 * the index over them.
 */
describe('The rich demo seed on a database that already ran the ordinary seed (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let demo: DemoSeedService;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    demo = server.app.get(DemoSeedService);
    await server.app.get(SeedService).run();
  }, 60000);

  afterAll(async () => {
    await server.close();
  });

  it('runs over the ordinary seed without a duplicate-key failure', async () => {
    const summary = await demo.run();
    expect(summary.created.phoneModels).toBe(25);
    expect(summary.created.distributorPrices).toBeGreaterThanOrEqual(500);
    expect(summary.created.offers).toBeGreaterThanOrEqual(12);

    // The model the ordinary seed created is one row, not two, and it is the demo's row now.
    const models = await server.connection
      .collection('phone_models')
      .find({ brand: 'Apple', modelName: 'iPhone 15 Pro' })
      .toArray();
    expect(models.length).toBe(1);
    expect((models[0] as any).colours.length).toBeGreaterThan(0);

    // Everything the ordinary seed wrote is still there and still readable.
    const ordinaryBuyer = await server.connection
      .collection('users')
      .findOne({ mobile: '+201000000004' });
    expect(ordinaryBuyer).toBeTruthy();
    const ordinaryDeal = await server.connection
      .collection('chats')
      .findOne({ request: { $exists: true, $ne: null } });
    expect(ordinaryDeal).toBeTruthy();
  }, 60000);

  it('leaves one row per natural key, run after run', async () => {
    const before = await demo.run();
    const after = await demo.run();
    expect(after.created).toEqual(before.created);

    const duplicates = await server.connection
      .collection('phone_models')
      .aggregate([
        { $group: { _id: { brand: '$brand', modelName: '$modelName' }, count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
      ])
      .toArray();
    expect(duplicates).toEqual([]);

    const modelCount = await server.connection.collection('phone_models').countDocuments();
    expect(modelCount).toBe(25);
  }, 60000);

  it('still reads as one market afterwards', async () => {
    const merchant = await signIn(api, '+201500000021');
    const prices = await api.get('/api/market-prices', { token: merchant.accessToken });
    expect(prices.status).toBe(200);

    const iphone = prices.body.prices.find(
      (row: any) => row.phoneModel.brand === 'Apple' && row.phoneModel.model === 'iPhone 15 Pro',
    );
    expect(iphone).toBeTruthy();
    expect(iphone.lowestSellingPrice).toBeGreaterThan(0);
    expect(iphone.highestSellingPrice).toBeGreaterThanOrEqual(iphone.lowestSellingPrice);
    expect(iphone.variants.length).toBeGreaterThan(1);

    const changes = await api.get('/api/market-prices/changes/today', { token: merchant.accessToken });
    expect(changes.status).toBe(200);
    expect(changes.body.changed).toBeGreaterThan(0);

    // The ordinary seed's own merchant can still sign in and see their deal.
    const ordinary = await signIn(api, '+201000000001');
    const chats = await api.get('/api/chats', { token: ordinary.accessToken });
    expect(chats.status).toBe(200);
    expect(chats.body.chats.length).toBeGreaterThanOrEqual(1);

    const admin = await signInAsSuperAdmin(api);
    const review = await api.get('/api/admin/merchants?status=under_review', { token: admin.accessToken });
    expect(review.body.merchants.length).toBeGreaterThanOrEqual(1);
  });
});
