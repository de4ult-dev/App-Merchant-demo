import {
  ApiClient,
  TestServer,
  createAdmin,
  createBuyer,
  createMerchant,
  signIn,
  signInAsSuperAdmin,
  startServer,
} from './helpers';

describe('Distributor selling prices and the market view over HTTP', () => {
  let server: TestServer;
  let api: ApiClient;
  let superToken: string;
  let pricesToken: string;
  let reviewToken: string;
  let distributor: { accessToken: string; user: any };
  let phoneModelId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const superAdmin = await signInAsSuperAdmin(api);
    superToken = superAdmin.accessToken;
    pricesToken = (await createAdmin(api, superToken, '+201000000951', ['prices'])).accessToken;
    reviewToken = (await createAdmin(api, superToken, '+201000000949', ['merchant_reviews']))
      .accessToken;

    await api.post(
      '/api/admin/distributors',
      { mobile: '+201000000950', companyName: 'الموزع الرئيسي للهواتف' },
      { token: superToken },
    );
    distributor = await signIn(api, '+201000000950');

    const model = await api.post(
      '/api/admin/phone-models',
      {
        brand: 'Apple',
        model: 'iPhone 15 Pro',
        aliases: ['ايفون 15 برو'],
        specs: { ramGb: 8, storageOptionsGb: [128, 256] },
      },
      { token: pricesToken },
    );
    phoneModelId = model.body.phoneModel.id;
  });

  afterAll(async () => {
    await server.close();
  });

  it('turns an account into a distributor with its company name', async () => {
    const me = await api.get('/api/auth/me', { token: distributor.accessToken });
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe('distributor');

    const overview = await api.get('/api/distributor/overview', {
      token: distributor.accessToken,
    });
    expect(overview.status).toBe(200);
    expect(overview.body.distributor.companyName).toBe('الموزع الرئيسي للهواتف');
    expect(overview.body.distributor.pricedModelCount).toBe(0);
  });

  it('keeps distributor creation to a super admin', async () => {
    const denied = await api.post(
      '/api/admin/distributors',
      { mobile: '+201000000952', companyName: 'موزع تاني' },
      { token: pricesToken },
    );
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('refuses to turn a merchant into a distributor', async () => {
    await createMerchant(api, reviewToken, { mobile: '+201000000953' });
    const refused = await api.post(
      '/api/admin/distributors',
      { mobile: '+201000000953', companyName: 'محل وموزع' },
      { token: superToken },
    );
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('DISTRIBUTOR_IS_MERCHANT');
  });

  it('sets a selling price for a phone model and replaces it on the second call', async () => {
    const first = await api.put(
      `/api/distributor/selling-prices/${phoneModelId}`,
      { sellingPrice: 52000, note: 'سعر البيع للمستخدم النهائي' },
      { token: distributor.accessToken },
    );
    expect(first.status).toBe(200);
    expect(first.body.distributorPrice.sellingPrice).toBe(52000);
    expect(first.body.distributorPrice.currency).toBe('EGP');
    expect(first.body.distributorPrice.phoneModel.model).toBe('iPhone 15 Pro');

    const second = await api.put(
      `/api/distributor/selling-prices/${phoneModelId}`,
      { sellingPrice: 50500 },
      { token: distributor.accessToken },
    );
    expect(second.body.distributorPrice.sellingPrice).toBe(50500);

    const list = await api.get('/api/distributor/selling-prices', {
      token: distributor.accessToken,
    });
    expect(list.body.count).toBe(1);
    expect(list.body.prices[0].sellingPrice).toBe(50500);
  });

  it('never calls the number a wholesale price, and refuses a body that says "price"', async () => {
    const wholesaleBody = await api.put(
      `/api/distributor/selling-prices/${phoneModelId}`,
      { price: 40000 },
      { token: distributor.accessToken },
    );
    expect(wholesaleBody.status).toBe(400);
    expect(wholesaleBody.body.error.code).toBe('VALIDATION_ERROR');
    expect(wholesaleBody.body.error.details[0].field).toBe('sellingPrice');

    const stored = await api.get('/api/distributor/selling-prices', {
      token: distributor.accessToken,
    });
    const row = stored.body.prices[0];
    expect(row.sellingPrice).toBe(50500);
    expect(row.price).toBeUndefined();
    expect(JSON.stringify(row)).not.toContain('wholesale');
  });

  it('refuses a selling price for a phone model that does not exist', async () => {
    const response = await api.put(
      '/api/distributor/selling-prices/6b2279e0af890c0c1ffce8e0',
      { sellingPrice: 1000 },
      { token: distributor.accessToken },
    );
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('PHONE_MODEL_NOT_FOUND');
  });

  it('keeps buyers and merchants out of the distributor routes', async () => {
    const buyer = await createBuyer(api, '+201000000954');
    const buyerAttempt = await api.get('/api/distributor/selling-prices', {
      token: buyer.accessToken,
    });
    expect(buyerAttempt.status).toBe(403);
    expect(buyerAttempt.body.error.code).toBe('FORBIDDEN_ROLE');

    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000955' });
    const merchantAttempt = await api.put(
      `/api/distributor/selling-prices/${phoneModelId}`,
      { sellingPrice: 40000 },
      { token: merchant.accessToken },
    );
    expect(merchantAttempt.status).toBe(403);
  });

  it('keeps a trader account price as a reference, and shows the platform price the admins enter', async () => {
    await api.put(
      `/api/distributor/selling-prices/${phoneModelId}`,
      { sellingPrice: 52000 },
      { token: distributor.accessToken },
    );
    const buyer = await createBuyer(api, '+201000000956');

    const before = await api.get('/api/market-prices', { token: buyer.accessToken, query: { q: 'ايفون' } });
    expect(before.status).toBe(200);
    const unpriced = before.body.prices.find((item: any) => item.phoneModel.id === phoneModelId);
    // The price page shows the platform's prices only: a trader's number is a reference, not the price.
    expect(unpriced.lowestSellingPrice).toBeNull();
    expect(unpriced.market).toMatchObject({ lowest: 52000, highest: 52000 });

    const priced = await api.put(`/api/admin/prices/${phoneModelId}`, { sellingPrice: 51500 }, { token: pricesToken });
    expect(priced.status).toBe(200);

    const market = await api.get('/api/market-prices', { token: buyer.accessToken, query: { q: 'ايفون' } });
    const row = market.body.prices.find((item: any) => item.phoneModel.id === phoneModelId);
    expect(row).toMatchObject({ lowestSellingPrice: 51500, highestSellingPrice: 51500, distributorCount: 1, currency: 'EGP' });

    const detail = await api.get(`/api/market-prices/${phoneModelId}`, { token: buyer.accessToken });
    expect(detail.status).toBe(200);
    expect(detail.body.offers).toHaveLength(1);
    expect(detail.body.offers[0]).toMatchObject({ sellingPrice: 51500, distributor: { companyName: 'سوق موبايل' } });
    expect(detail.body.lowestSellingPrice).toBe(51500);
    expect(detail.body.highestSellingPrice).toBe(51500);
  });

  it('reports a model with no distributor selling price as null', async () => {
    const model = await api.post(
      '/api/admin/phone-models',
      { brand: 'Nokia', model: '3310' },
      { token: pricesToken },
    );
    const buyer = await createBuyer(api, '+201000000957');
    const market = await api.get('/api/market-prices', {
      token: buyer.accessToken,
      query: { brand: 'Nokia' },
    });
    const row = market.body.prices.find(
      (item: any) => item.phoneModel.id === model.body.phoneModel.id,
    );
    expect(row).toMatchObject({ lowestSellingPrice: null, distributorCount: 0 });
  });

  it('shows the admin every distributor selling price, and nobody else', async () => {
    const adminView = await api.get('/api/admin/distributor-selling-prices', {
      token: pricesToken,
    });
    expect(adminView.status).toBe(200);
    expect(adminView.body.total).toBeGreaterThanOrEqual(1);
    expect(adminView.body.prices.some((row: any) => row.distributor.companyName === 'الموزع الرئيسي للهواتف')).toBe(true);

    const buyer = await createBuyer(api, '+201000000958');
    const denied = await api.get('/api/admin/distributor-selling-prices', {
      token: buyer.accessToken,
    });
    expect(denied.status).toBe(403);

    const wrongAdmin = await createAdmin(api, superToken, '+201000000959', ['merchant_reviews']);
    const wrongPermission = await api.get('/api/admin/distributor-selling-prices', {
      token: wrongAdmin.accessToken,
    });
    expect(wrongPermission.status).toBe(403);
    expect(wrongPermission.body.error.code).toBe('FORBIDDEN_PERMISSION');
  });

  it('removes a trader account price and leaves the platform price in the market view', async () => {
    const removed = await api.delete(`/api/distributor/selling-prices/${phoneModelId}`, {
      token: distributor.accessToken,
    });
    expect(removed.status).toBe(200);

    const buyer = await createBuyer(api, '+201000000960');
    const detail = await api.get(`/api/market-prices/${phoneModelId}`, {
      token: buyer.accessToken,
    });
    // The trader's number is gone from the reference; the price the admins entered still stands.
    expect(detail.body.lowestSellingPrice).toBe(51500);
    const list = await api.get('/api/market-prices', { token: buyer.accessToken, query: { q: 'ايفون' } });
    const row = list.body.prices.find((item: any) => item.phoneModel.id === phoneModelId);
    expect(row.market).toBeNull();

    const again = await api.delete(`/api/distributor/selling-prices/${phoneModelId}`, {
      token: distributor.accessToken,
    });
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe('SELLING_PRICE_NOT_FOUND');
  });

  it('keeps a distributor out of the buyer request list', async () => {
    const response = await api.get('/api/requests', { token: distributor.accessToken });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN_ROLE');
  });
});
