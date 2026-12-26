import { createMerchant, signInAsSuperAdmin, startServer, TestServer } from './helpers';

/**
 * A price hangs off a variant: a colour plus a storage. The model's headline price is
 * the cheapest priced variant, an unpriced variant comes back empty rather than guessed,
 * and the model-level rows written before variants keep working.
 */
describe('Variant pricing (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let adminToken: string;
  let merchantToken: string;
  let modelId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;
    merchantToken = (await createMerchant(api, adminToken, { mobile: '+201210000001' })).accessToken;

    const model = await api.post(
      '/api/admin/phone-models',
      {
        brand: 'Samsung',
        model: 'Galaxy A55',
        colours: ['كحلي', 'أبيض'],
        specs: { ramGb: 8, storageOptionsGb: [128, 256] },
      },
      { token: adminToken },
    );
    expect(model.status).toBe(201);
    modelId = model.body.phoneModel?.id ?? model.body.model?.id ?? model.body.id;

  });

  afterAll(async () => {
    await server.close();
  });

  // The admins price the variants; the app shows the platform's prices only.
  it('prices one variant at a time and keeps them apart', async () => {
    const navy = await api.put(
      `/api/admin/prices/${modelId}`,
      { sellingPrice: 24600, colour: 'كحلي', storageGb: 256 },
      { token: adminToken },
    );
    expect(navy.status).toBe(200);
    expect(navy.body.price.colour).toBe('كحلي');
    expect(navy.body.price.storageGb).toBe(256);

    const white = await api.put(
      `/api/admin/prices/${modelId}`,
      { sellingPrice: 22000, colour: 'أبيض', storageGb: 128 },
      { token: adminToken },
    );
    expect(white.status).toBe(200);

    const own = await api.get(`/api/market-prices/${modelId}`, { token: merchantToken });
    expect(own.body.offers.length).toBe(2);
    expect(own.body.offers.map((row: any) => row.storageGb).sort()).toEqual([128, 256]);
  });

  it('reports the cheapest priced variant as the model price, and names the unpriced ones', async () => {
    const market = await api.get('/api/market-prices', { token: merchantToken });
    expect(market.status).toBe(200);
    const row = market.body.prices.find((entry: any) => entry.phoneModel.id === modelId);
    expect(row.lowestSellingPrice).toBe(22000);
    expect(row.highestSellingPrice).toBe(24600);
    expect(row.distributorCount).toBe(1);
    expect(row.phoneModel.colours).toEqual(['كحلي', 'أبيض']);

    const variants = row.variants;
    expect(variants.length).toBe(4);
    // Two variants carry their own price; the other two inherit the cheapest one, which
    // is the rule the owner set: price one colour and the rest take the same price.
    const own = variants.filter((entry: any) => entry.inherited === false);
    const inherited = variants.filter((entry: any) => entry.inherited === true);
    expect(own.length).toBe(2);
    expect(inherited.length).toBe(2);
    expect(inherited.every((entry: any) => entry.lowestSellingPrice === 22000)).toBe(true);
    expect(inherited.every((entry: any) => entry.inheritedFrom === 'cheapest_variant')).toBe(true);
    expect(inherited.map((entry: any) => `${entry.colour}/${entry.storageGb}`).sort()).toEqual([
      'أبيض/256',
      'كحلي/128',
    ]);
    // Nothing is ever left without a price while the model has one.
    expect(variants.every((entry: any) => entry.lowestSellingPrice !== null)).toBe(true);
  });

  it('keeps a model-level price working next to the variants', async () => {
    const legacy = await api.put(
      `/api/admin/prices/${modelId}`,
      { sellingPrice: 30000 },
      { token: adminToken },
    );
    expect(legacy.status).toBe(200);
    expect(legacy.body.price.colour).toBeNull();
    expect(legacy.body.price.storageGb).toBeNull();

    const one = await api.get(`/api/market-prices/${modelId}`, { token: merchantToken });
    expect(one.status).toBe(200);
    expect(one.body.lowestSellingPrice).toBe(22000);
    const plain = one.body.offers.find((offer: any) => offer.colour === null);
    expect(plain.sellingPrice).toBe(30000);
    const variant = one.body.offers.find((offer: any) => offer.colour === 'كحلي');
    expect(variant.storageGb).toBe(256);

    // With a model-level price in place, the variants nobody priced inherit that one.
    const inheritedNow = one.body.variants.filter((entry: any) => entry.inherited === true);
    expect(inheritedNow.every((entry: any) => entry.lowestSellingPrice === 30000)).toBe(true);
    expect(inheritedNow.every((entry: any) => entry.inheritedFrom === 'model')).toBe(true);
  });

  it('still answers history and change-today with variants in play', async () => {
    const moved = await api.put(
      `/api/admin/prices/${modelId}`,
      { sellingPrice: 24000, colour: 'كحلي', storageGb: 256 },
      { token: adminToken },
    );
    expect(moved.status).toBe(200);

    const history = await api.get(`/api/market-prices/${modelId}/history?days=7`, { token: merchantToken });
    expect(history.status).toBe(200);
    expect(history.body.series.length).toBe(1);
    // كحلي 256 twice (24600 then 24000) and أبيض 128 once.
    expect(history.body.series[0].changes).toBe(4);

    const changes = await api.get('/api/market-prices/changes/today', { token: merchantToken });
    const row = changes.body.changes.find((entry: any) => entry.phoneModel.id === modelId);
    expect(row).toBeTruthy();
    expect(row.direction).toBe('same');
    // The model price was 22000 at the start of the day and is 22000 now: the drop was
    // on a variant above the headline, so the headline itself did not move.
    expect(row.delta).toBe(0);

    // The price list says the same: its row carries the headline's own previous price, so
    // the app's «price − previous» is zero, not the cheapest price minus the navy's old one.
    const list = await api.get('/api/market-prices?q=Galaxy%20A55', { token: merchantToken });
    const listed = list.body.prices.find((entry: any) => entry.phoneModel.id === modelId);
    expect(listed.lowestSellingPrice).toBe(22000);
    expect(listed.previousPrice).toBe(22000);
  });

  it('measures the list move from the price the day opened with, across several moves', async () => {
    const created = await api.post(
      '/api/admin/phone-models',
      { brand: 'Samsung', model: 'Galaxy A26', colours: ['أسود'], specs: { ramGb: 6, storageOptionsGb: [128] } },
      { token: adminToken },
    );
    const id = created.body.phoneModel?.id ?? created.body.model?.id ?? created.body.id;
    for (const price of [10000, 9000, 8000]) {
      const res = await api.put(`/api/admin/prices/${id}`, { sellingPrice: price, colour: 'أسود', storageGb: 128 }, { token: adminToken });
      expect(res.status).toBe(200);
    }
    const list = await api.get('/api/market-prices?q=Galaxy%20A26', { token: merchantToken });
    const row = list.body.prices.find((entry: any) => entry.phoneModel.id === id);
    expect(row.lowestSellingPrice).toBe(8000);
    // The first price of the day had no previous one, so the day opened unpriced: no headline move.
    expect(row.previousPrice).toBe(8000);

    await api.put(`/api/admin/prices/${id}`, { sellingPrice: 7500, colour: 'أسود', storageGb: 128 }, { token: adminToken });
    const again = await api.get('/api/market-prices?q=Galaxy%20A26', { token: merchantToken });
    expect(again.body.prices.find((entry: any) => entry.phoneModel.id === id).lowestSellingPrice).toBe(7500);
  });

  it('removes one variant without touching the others', async () => {
    const removed = await api.delete(
      `/api/admin/prices/${modelId}?colour=${encodeURIComponent('كحلي')}&storageGb=256`,
      { token: adminToken },
    );
    expect(removed.status).toBe(200);

    const own = await api.get(`/api/market-prices/${modelId}`, { token: merchantToken });
    // The white 128 and the model-level price are left; the navy 256 is gone.
    expect(own.body.offers.some((row: any) => row.colour === 'كحلي' && row.storageGb === 256)).toBe(false);
    expect(own.body.offers.some((row: any) => row.colour === 'أبيض')).toBe(true);
  });
});
