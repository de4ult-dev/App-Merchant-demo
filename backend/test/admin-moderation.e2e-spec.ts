import { catalogModel, createAdmin, createMerchant, signInAsSuperAdmin, startServer, TestServer } from './helpers';

/**
 * What the dashboard needs to watch the market the app is built around: the room as admins read
 * it (each sender tied to their merchant page), every offer with its seller (closed ones too, and
 * one merchant's alone), and home numbers that say whether the room is alive and the prices were
 * kept today. Reading only: the room has no moderator delete, by the team's decision.
 */
describe('Admin view of the room and the offers (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let superToken: string;
  let reviewer: string;
  let pricer: string;
  let seller: Awaited<ReturnType<typeof createMerchant>>;
  let other: Awaited<ReturnType<typeof createMerchant>>;
  let modelId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    superToken = (await signInAsSuperAdmin(api)).accessToken;
    reviewer = (await createAdmin(api, superToken, '+201260000001', ['merchant_reviews'])).accessToken;
    pricer = (await createAdmin(api, superToken, '+201260000002', ['prices'])).accessToken;
    seller = await createMerchant(api, superToken, { mobile: '+201260000010', shopNameAr: 'محل الروم', contactName: 'عادل' });
    other = await createMerchant(api, superToken, { mobile: '+201260000011', shopNameAr: 'محل تاني', contactName: 'نادر' });
    modelId = await catalogModel(api, superToken, 'Samsung', 'Galaxy A36');
  });

  afterAll(async () => {
    await server.close();
  });

  it('lets a reviewer read the room, each message tied to its merchant', async () => {
    await api.post('/api/groups/merchant/messages', { body: 'صباح الخير يا جماعة' }, { token: seller.accessToken });
    await api.post('/api/groups/merchant/messages', { body: 'عندي A36 كحلي' }, { token: other.accessToken });

    const room = await api.get('/api/admin/room/messages?limit=10', { token: reviewer });
    expect(room.status).toBe(200);
    const last = room.body.messages[room.body.messages.length - 1];
    expect(last.body).toBe('عندي A36 كحلي');
    expect(last.sender).toMatchObject({ name: 'نادر', merchantId: other.merchantId, shopName: 'محل تاني', status: 'approved' });
    expect(typeof room.body.hasMore).toBe('boolean');
  });

  it('keeps the room view from admins who do not review merchants, and from merchants', async () => {
    expect((await api.get('/api/admin/room/messages', { token: pricer })).status).toBe(403);
    expect((await api.get('/api/admin/room/messages', { token: seller.accessToken })).status).toBe(403);
  });

  it('lists every offer with its seller, closed ones too, and one merchant\'s alone', async () => {
    const open = await api.post(
      '/api/market/posts',
      { type: 'sale', phoneModelId: modelId, condition: 'new', price: 14500, quantity: 2 },
      { token: seller.accessToken },
    );
    expect(open.status).toBe(201);
    const closed = await api.post(
      '/api/market/posts',
      { type: 'wanted', phoneModelId: modelId, condition: 'new', price: 13000, quantity: 1 },
      { token: other.accessToken },
    );
    await api.post(`/api/market/posts/${closed.body.post.id}/close`, { result: 'not_sold' }, { token: other.accessToken });

    const all = await api.get('/api/admin/market/posts?status=all', { token: reviewer });
    expect(all.status).toBe(200);
    const ids = all.body.posts.map((p: any) => p.id);
    expect(ids).toEqual(expect.arrayContaining([open.body.post.id, closed.body.post.id]));
    const row = all.body.posts.find((p: any) => p.id === open.body.post.id);
    expect(row.seller).toMatchObject({ merchantId: seller.merchantId });

    const mine = await api.get(`/api/admin/market/posts?status=all&merchant=${seller.merchantId}`, { token: reviewer });
    expect(mine.body.posts.every((p: any) => p.seller.merchantId === seller.merchantId)).toBe(true);
    expect(mine.body.total).toBe(1);

    expect((await api.get('/api/admin/market/posts', { token: pricer })).status).toBe(403);
    expect((await api.get('/api/admin/market/posts?merchant=nope', { token: reviewer })).status).toBe(400);
  });

  it('tells the home page whether the room is alive and whether prices were kept today', async () => {
    const forReviewer = await api.get('/api/admin/stats', { token: reviewer });
    expect(forReviewer.body.room.messagesLast24h).toBeGreaterThanOrEqual(2);
    expect(forReviewer.body.room.activeMerchantsLast24h).toBeGreaterThanOrEqual(2);
    expect(forReviewer.body.room.lastMessageAt).toEqual(expect.any(String));
    // The price numbers belong to whoever prices.
    expect(forReviewer.body.prices).toBeNull();

    await api.put(`/api/admin/prices/${modelId}`, { sellingPrice: 15000 }, { token: pricer });
    const forPricer = await api.get('/api/admin/stats', { token: pricer });
    expect(forPricer.body.prices.updatedToday).toBeGreaterThanOrEqual(1);
    expect(typeof forPricer.body.prices.unpricedModels).toBe('number');
    expect(forPricer.body.prices.lastUpdatedAt).toEqual(expect.any(String));
    expect(forPricer.body.room).toBeNull();
  });
});
