import mongoose, { Types } from 'mongoose';

import { createAdmin, signIn, signInAsSuperAdmin, startServer, TestServer } from './helpers';
import { IndexSyncService } from '../src/config/index-sync.service';

/**
 * A database built by an older build still carries the indexes that build declared. Patch
 * 0020 changed a distributor price from one row per distributor per model to one row per
 * variant, but an existing database kept the old unique index, and every variant write
 * after that died with E11000. This is that database: built by hand, then booted.
 */
describe('Index reconciliation on boot (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  const distributorId = new Types.ObjectId();
  const modelId = new Types.ObjectId();

  beforeAll(async () => {
    // The database as the pre-0020 build left it.
    const legacy = await mongoose.createConnection(process.env.MONGO_URI as string).asPromise();
    await legacy.dropDatabase();
    await legacy.collection('distributor_prices').insertOne({
      distributor: distributorId,
      phoneModel: modelId,
      sellingPrice: 10000,
      currency: 'EGP',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await legacy
      .collection('distributor_prices')
      .createIndex({ distributor: 1, phoneModel: 1 }, { unique: true, name: 'distributor_1_phoneModel_1' });
    await legacy.collection('chat_reads').createIndex({ chat: 1 }, { unique: true, name: 'chat_1' });
    await legacy.close();

    // Booting the current build reconciles them.
    server = await startServer({ dropDatabase: false });
    api = server.api;
  }, 60000);

  afterAll(async () => {
    await server.close();
  });

  it('drops the index the schema stopped declaring and creates the one it does', async () => {
    const names = (await server.connection.collection('distributor_prices').indexes()).map(
      (index: any) => index.name,
    );
    expect(names).not.toContain('distributor_1_phoneModel_1');
    expect(names).toContain('distributor_1_phoneModel_1_colour_1_storageGb_1');

    // The schema still wants a plain index on the chat, but not a unique one: the pair is
    // what makes a row unique now, so the old unique flag has to go.
    const readIndexes = (await server.connection.collection('chat_reads').indexes()) as any[];
    const byChat = readIndexes.find((index) => index.name === 'chat_1');
    expect(byChat).toBeTruthy();
    expect(byChat.unique).toBeFalsy();
    expect(readIndexes.some((index) => index.name === 'chat_1_user_1' && index.unique)).toBe(true);

    // Reconciling indexes leaves the rows alone.
    const legacyRow = await server.connection
      .collection('distributor_prices')
      .findOne({ distributor: distributorId });
    expect(legacyRow).toBeTruthy();
    expect((legacyRow as any).sellingPrice).toBe(10000);
  });

  it('lets one distributor price several variants of the same model', async () => {
    const adminToken = (await signInAsSuperAdmin(api)).accessToken;
    const pricesToken = (await createAdmin(api, adminToken, '+201550000090', ['prices'])).accessToken;

    await api.post(
      '/api/admin/distributors',
      { mobile: '+201550000001', companyName: 'موزع الاختبار' },
      { token: adminToken },
    );
    const distributor = await signIn(api, '+201550000001');

    const model = await api.post(
      '/api/admin/phone-models',
      {
        brand: 'Samsung',
        model: 'Galaxy A55',
        colours: ['أسود', 'أزرق'],
        specs: { ramGb: 8, storageOptionsGb: [128, 256] },
      },
      { token: pricesToken },
    );
    expect(model.status).toBe(201);
    const phoneModelId = model.body.phoneModel.id;

    const writes = [
      { sellingPrice: 12000, colour: 'أسود', storageGb: 128 },
      { sellingPrice: 12500, colour: 'أزرق', storageGb: 128 },
      { sellingPrice: 13000, colour: 'أسود', storageGb: 256 },
    ];
    for (const body of writes) {
      const saved = await api.put(`/api/distributor/selling-prices/${phoneModelId}`, body, {
        token: distributor.accessToken,
      });
      expect(saved.status).toBe(200);
      expect(saved.body.distributorPrice.colour).toBe(body.colour);
    }

    const rows = await server.connection
      .collection('distributor_prices')
      .countDocuments({ phoneModel: new Types.ObjectId(phoneModelId) });
    expect(rows).toBe(3);

    const market = await api.get(`/api/market-prices/${phoneModelId}`, {
      token: distributor.accessToken,
    });
    expect(market.status).toBe(200);
    expect(market.body.variants.length).toBeGreaterThanOrEqual(3);
  });

  it('is safe to run on every boot', async () => {
    const sync = server.app.get(IndexSyncService);
    const first = await sync.run();
    expect(first.some((entry) => entry.failed)).toBe(false);

    const second = await sync.run();
    expect(second.flatMap((entry) => entry.dropped)).toEqual([]);
    expect(second.some((entry) => entry.failed)).toBe(false);
  });
});
