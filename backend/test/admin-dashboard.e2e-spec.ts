import {
  connectSocket,
  createAdmin,
  createMerchant,
  emitWithAck,
  PNG,
  signIn,
  signInAsSuperAdmin,
  startServer,
  TestServer,
  waitForSession,
  catalogModel,
} from './helpers';

/**
 * What the admin dashboard needs from the API: the platform's own price list (one source, whoever
 * enters it), merchant search, home numbers, support threads that lead to the merchant, registration
 * photos sent as base64, and the market and its rooms closed to anyone who isn't allowed in.
 */
describe('Admin dashboard (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let superToken: string;
  let pricerA: string;
  let pricerB: string;
  let reviewer: string;
  let merchantToken: string;
  let modelId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    superToken = (await signInAsSuperAdmin(api)).accessToken;
    pricerA = (await createAdmin(api, superToken, '+201250000001', ['prices'])).accessToken;
    pricerB = (await createAdmin(api, superToken, '+201250000002', ['prices'])).accessToken;
    reviewer = (await createAdmin(api, superToken, '+201250000003', ['merchant_reviews'])).accessToken;
    merchantToken = (await createMerchant(api, superToken, { mobile: '+201250000010', shopNameAr: 'محل البحث' })).accessToken;

    const model = await api.post(
      '/api/admin/phone-models',
      { brand: 'Samsung', model: 'Galaxy A56', colours: ['كحلي'], specs: { storageOptionsGb: [128, 256] } },
      { token: superToken },
    );
    expect(model.status).toBe(201);
    modelId = model.body.phoneModel.id;
  });

  afterAll(async () => {
    await server.close();
  });

  it('keeps every admin\'s price under one platform source', async () => {
    const first = await api.put(`/api/admin/prices/${modelId}`, { sellingPrice: 19000 }, { token: pricerA });
    expect(first.status).toBe(200);
    expect(first.body.price.sellingPrice).toBe(19000);

    const second = await api.put(`/api/admin/prices/${modelId}`, { sellingPrice: 18500 }, { token: pricerB });
    expect(second.status).toBe(200);

    // One source, so the app sees one price, not a range between two admins.
    const market = await api.get(`/api/market-prices/${modelId}`, { token: merchantToken });
    expect(market.status).toBe(200);
    const row = (await api.get('/api/market-prices', { token: merchantToken })).body.prices.find(
      (entry: any) => entry.phoneModel.id === modelId,
    );
    expect(row.lowestSellingPrice).toBe(18500);
    expect(row.highestSellingPrice).toBe(18500);
    expect(row.distributorCount).toBe(1);
  });

  it('shows the board with the price before the last change and who changed it', async () => {
    const board = await api.get('/api/admin/prices?q=A56', { token: pricerA });
    expect(board.status).toBe(200);
    const entry = board.body.models.find((m: any) => m.phoneModel.id === modelId);
    expect(entry.prices).toHaveLength(1);
    expect(entry.prices[0].sellingPrice).toBe(18500);
    expect(entry.prices[0].previousPrice).toBe(19000);
    expect(entry.prices[0].updatedBy.mobile).toBe('+201250000002');

    const history = await api.get(`/api/admin/prices/${modelId}/history`, { token: pricerA });
    expect(history.body.changes.map((c: any) => c.price)).toEqual([18500, 19000]);
  });

  it('prices a variant on its own and removes it', async () => {
    const variant = await api.put(
      `/api/admin/prices/${modelId}`,
      { sellingPrice: 21000, colour: 'كحلي', storageGb: 256 },
      { token: pricerA },
    );
    expect(variant.status).toBe(200);
    const removed = await api.delete(`/api/admin/prices/${modelId}?colour=${encodeURIComponent('كحلي')}&storageGb=256`, {
      token: pricerA,
    });
    expect(removed.status).toBe(200);
  });

  it('refuses pricing to an admin without the prices permission', async () => {
    const denied = await api.put(`/api/admin/prices/${modelId}`, { sellingPrice: 1 }, { token: reviewer });
    expect(denied.status).toBe(403);
  });

  it('searches merchants by name and by mobile digits', async () => {
    const byName = await api.get('/api/admin/merchants?status=all&q=البحث', { token: reviewer });
    expect(byName.status).toBe(200);
    expect(byName.body.merchants.some((m: any) => m.shopNameAr === 'محل البحث')).toBe(true);

    const byMobile = await api.get('/api/admin/merchants?status=all&q=01250000010', { token: reviewer });
    expect(byMobile.body.merchants).toHaveLength(1);
  });

  it('gives any admin the market numbers, and the merchant counts only to a reviewer', async () => {
    const stats = await api.get('/api/admin/stats', { token: pricerA });
    expect(stats.status).toBe(200);
    expect(stats.body.merchants).toBeNull();
    expect(typeof stats.body.market.openPosts).toBe('number');

    const full = await api.get('/api/admin/stats', { token: reviewer });
    expect(full.body.merchants.approved).toBeGreaterThanOrEqual(1);
  });

  it('links a support thread to the merchant page', async () => {
    await api.post('/api/support/messages', { body: 'عندي سؤال' }, { token: merchantToken });
    const inbox = await api.get('/api/admin/support', { token: reviewer });
    const thread = inbox.body.threads.find((t: any) => t.mobile === '+201250000010');
    expect(thread.merchantId).toEqual(expect.any(String));
    expect(thread.shopName).toBe('محل البحث');
  });

  it('takes the national ID photo as base64 JSON', async () => {
    const shopless = await createMerchant(api, superToken, { mobile: '+201250000020', shopless: true, approve: false, registryPhoto: false });
    const sent = await api.post(
      '/api/merchants/me/national-id',
      { data: PNG.toString('base64'), mimeType: 'image/png', name: 'id.png' },
      { token: shopless.accessToken },
    );
    expect(sent.status).toBe(201);
    expect(sent.body.merchant.files.nationalIdPhotoKey).toEqual(expect.any(String));

    const approved = await api.post(`/api/admin/merchants/${shopless.merchantId}/approve`, {}, { token: reviewer });
    expect(approved.status).toBe(201);
  });

  it('closes the market to an account that is not an approved merchant', async () => {
    const buyer = await signIn(api, '+201250000030', { name: 'Buyer' });
    const feed = await api.get('/api/market/posts', { token: buyer.accessToken });
    expect(feed.status).toBe(403);
  });

  it('does not let a failed chat:message join someone else\'s chat room', async () => {
    const owner = await createMerchant(api, superToken, { mobile: '+201250000040' });
    const other = await createMerchant(api, superToken, { mobile: '+201250000041' });
    const outsider = await createMerchant(api, superToken, { mobile: '+201250000042' });
    const post = await api.post(
      '/api/market/posts',
      { type: 'sale', phoneModelId: await catalogModel(api, superToken, 'Samsung', 'Galaxy A56'), brand: 'Samsung', model: 'Galaxy A56', quantity: 1, price: 18000, condition: 'new' },
      { token: owner.accessToken },
    );
    const chat = await api.post(`/api/market/posts/${post.body.post.id}/chat`, {}, { token: other.accessToken });
    const chatId = chat.body.chat.id;

    const spy = await connectSocket(server.baseUrl, outsider.accessToken);
    await waitForSession(spy);
    const refused = await emitWithAck(spy, 'chat:message', { chatId, body: 'hi' });
    expect((refused as any).ok).toBe(false);

    let leaked = false;
    spy.on('chat:message', () => (leaked = true));
    const sender = await connectSocket(server.baseUrl, other.accessToken);
    await waitForSession(sender);
    await emitWithAck(sender, 'chat:message', { chatId, body: 'private' });
    await new Promise((r) => setTimeout(r, 300));
    expect(leaked).toBe(false);
    spy.disconnect();
    sender.disconnect();
  });
});
