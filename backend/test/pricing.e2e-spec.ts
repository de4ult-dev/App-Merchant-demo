import {
  createMerchant,
  signIn,
  signInAsSuperAdmin,
  startServer,
  TestServer,
} from './helpers';

/**
 * Price history, change-today and follows, over real HTTP against a real database:
 * a distributor moves a price, the app can see the move, and a merchant can follow
 * the model and read the same move on the follow row.
 */
describe('Price history, changes and follows (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let adminToken: string;
  let distributorToken: string;
  let merchantToken: string;
  let modelId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;

    const created = await api.post(
      '/api/admin/phone-models',
      { brand: 'Samsung', model: 'Galaxy A55', specs: { ramGb: 8, storageOptionsGb: [128, 256] } },
      { token: adminToken },
    );
    expect(created.status).toBe(201);
    modelId = created.body.phoneModel?.id ?? created.body.model?.id ?? created.body.id;
    expect(typeof modelId).toBe('string');

    const distributor = await api.post(
      '/api/admin/distributors',
      { mobile: '+201120000001', companyName: 'شركة الأسعار' },
      { token: adminToken },
    );
    expect(distributor.status).toBe(201);
    const distributorSession = await signIn(api, '+201120000001', { name: 'Distributor' });
    distributorToken = distributorSession.accessToken;

    const merchant = await createMerchant(api, adminToken, { mobile: '+201120000002' });
    merchantToken = merchant.accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  it('records a snapshot only when the price actually moves', async () => {
    const first = await api.put(`/api/distributor/selling-prices/${modelId}`, { sellingPrice: 25000 }, { token: distributorToken });
    expect(first.status).toBe(200);

    const same = await api.put(`/api/distributor/selling-prices/${modelId}`, { sellingPrice: 25000 }, { token: distributorToken });
    expect(same.status).toBe(200);

    const moved = await api.put(`/api/distributor/selling-prices/${modelId}`, { sellingPrice: 24500 }, { token: distributorToken });
    expect(moved.status).toBe(200);
    expect(moved.body.distributorPrice.sellingPrice).toBe(24500);

    const history = await api.get(`/api/market-prices/${modelId}/history?days=7`, { token: merchantToken });
    expect(history.status).toBe(200);
    expect(history.body.series.length).toBe(1);
    // Two real moves: 25000 the first time, 24500 now. The repeated 25000 wrote nothing.
    expect(history.body.series[0].changes).toBe(2);
    expect(history.body.series[0].high).toBe(25000);
    expect(history.body.series[0].low).toBe(24500);
  });

  it('answers what moved today, biggest first, with the counters', async () => {
    const changes = await api.get('/api/market-prices/changes/today', { token: merchantToken });
    expect(changes.status).toBe(200);
    expect(changes.body.changed).toBe(1);
    expect(changes.body.up).toBe(0);
    expect(changes.body.down).toBe(1);
    const row = changes.body.changes[0];
    expect(row.phoneModel.id).toBe(modelId);
    expect(row.openPrice).toBe(25000);
    expect(row.currentPrice).toBe(24500);
    expect(row.delta).toBe(-500);
    expect(row.direction).toBe('down');

    const upOnly = await api.get('/api/market-prices/changes/today?direction=up', { token: merchantToken });
    expect(upOnly.body.total).toBe(0);

    const summary = await api.get('/api/market-prices/summary', { token: merchantToken });
    expect(summary.status).toBe(200);
    expect(summary.body.changedToday).toBe(1);
    expect(summary.body.down).toBe(1);
    expect(summary.body.up).toBe(0);
    expect(summary.body.lastUpdatedAt).toBeTruthy();
  });

  it('leaves the market range readable as before', async () => {
    const market = await api.get('/api/market-prices', { token: merchantToken });
    expect(market.status).toBe(200);
    const row = market.body.prices.find((entry: any) => entry.phoneModel.id === modelId);
    expect(row.lowestSellingPrice).toBe(24500);
    expect(row.highestSellingPrice).toBe(24500);
    expect(row.distributorCount).toBe(1);
  });

  it('follows a model and shows today move on the follow row', async () => {
    const follow = await api.put(`/api/following/models/${modelId}`, { alertThreshold: 500 }, { token: merchantToken });
    expect(follow.status).toBe(200);
    expect(follow.body.following).toBe(true);
    expect(follow.body.alertThreshold).toBe(500);

    const list = await api.get('/api/following', { token: merchantToken });
    expect(list.status).toBe(200);
    expect(list.body.counts.models).toBe(1);
    const row = list.body.models[0];
    expect(row.phoneModel.id).toBe(modelId);
    expect(row.phoneModel.brand).toBe('Samsung');
    expect(row.currentPrice).toBe(24500);
    expect(row.todayDelta).toBe(-500);
    expect(row.direction).toBe('down');
    expect(row.notify).toBe(true);
    expect(row.paused).toBe(false);
  });

  it('pauses and unpauses without losing the follow', async () => {
    const paused = await api.put(`/api/following/models/${modelId}`, { paused: true }, { token: merchantToken });
    expect(paused.status).toBe(200);
    expect(paused.body.paused).toBe(true);
    // The threshold set earlier survives a partial update.
    expect(paused.body.alertThreshold).toBe(500);

    const list = await api.get('/api/following', { token: merchantToken });
    expect(list.body.models[0].paused).toBe(true);
    expect(list.body.counts.models).toBe(1);
  });

  it('follows a brand and counts its models and today moves', async () => {
    const follow = await api.put('/api/following/brands/Samsung', { notify: true }, { token: merchantToken });
    expect(follow.status).toBe(200);
    const list = await api.get('/api/following', { token: merchantToken });
    expect(list.body.brands.length).toBe(1);
    expect(list.body.brands[0].brand).toBe('Samsung');
    expect(list.body.brands[0].modelCount).toBe(1);
    expect(list.body.brands[0].changedToday).toBe(1);
  });

  it('unfollows both ways and refuses a model that does not exist', async () => {
    const offModel = await api.delete(`/api/following/models/${modelId}`, { token: merchantToken });
    expect(offModel.status).toBe(200);
    expect(offModel.body.following).toBe(false);
    const offBrand = await api.delete('/api/following/brands/Samsung', { token: merchantToken });
    expect(offBrand.status).toBe(200);

    const list = await api.get('/api/following', { token: merchantToken });
    expect(list.body.counts).toEqual({ models: 0, brands: 0 });

    const missing = await api.put('/api/following/models/64b7f0b6f1a2c3d4e5f60718', {}, { token: merchantToken });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('PHONE_MODEL_NOT_FOUND');
  });
});
