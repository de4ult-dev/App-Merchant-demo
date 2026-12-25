import { createMerchant, signInAsSuperAdmin, startServer, TestServer, catalogModel } from './helpers';

/** The counters on screen 10, in one call, over real HTTP and a real database. */
describe('Account counters (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let adminToken: string;
  let merchantToken: string;
  let otherToken: string;
  let modelId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;
    merchantToken = (await createMerchant(api, adminToken, { mobile: '+201170000001' })).accessToken;
    otherToken = (await createMerchant(api, adminToken, { mobile: '+201170000002' })).accessToken;

    const model = await api.post('/api/admin/phone-models', { brand: 'Samsung', model: 'Galaxy A55' }, { token: adminToken });
    modelId = model.body.phoneModel?.id ?? model.body.model?.id ?? model.body.id;
  });

  afterAll(async () => {
    await server.close();
  });

  it('counts chats, follows, posts, saved items and unread notifications', async () => {
    const empty = await api.get('/api/merchants/me/counters', { token: merchantToken });
    expect(empty.status).toBe(200);
    expect(empty.body.cards).toEqual({ chats: 0, following: 0, activePosts: 0 });
    // The approval itself left one unread notification.
    expect(empty.body.rows.unreadNotifications).toBe(1);

    await api.put(`/api/following/models/${modelId}`, { alertThreshold: 500 }, { token: merchantToken });

    const post = await api.post(
      '/api/market/posts',
      { type: 'sale', phoneModelId: await catalogModel(api, adminToken, 'Samsung', 'Galaxy A55'), brand: 'Samsung', model: 'Galaxy A55', quantity: 2, price: 24600 },
      { token: merchantToken },
    );
    const postId = post.body.post.id;

    // Someone opens a thread on my post, so a chat exists for me.
    await api.post(`/api/market/posts/${postId}/chat`, {}, { token: otherToken });

    const announcement = await api.post(
      '/api/admin/announcements',
      { title: 'خبر السوق', body: 'نص الخبر.', audience: 'all' },
      { token: adminToken },
    );
    const announcementId = announcement.body.announcement.id;
    await api.post(`/api/admin/announcements/${announcementId}/publish`, {}, { token: adminToken });
    await api.put(`/api/saved/announcement/${announcementId}`, {}, { token: merchantToken });

    const counters = await api.get('/api/merchants/me/counters', { token: merchantToken });
    expect(counters.status).toBe(200);
    expect(counters.body.cards).toEqual({ chats: 1, following: 1, activePosts: 1 });
    expect(counters.body.rows.postsOpen).toBe(1);
    expect(counters.body.rows.postsClosed).toBe(0);
    expect(counters.body.rows.followedModels).toBe(1);
    expect(counters.body.rows.saved).toBe(1);
    expect(counters.body.rows.savedArticles).toBe(1);
    expect(counters.body.rows.savedOffers).toBe(0);
    // The approval and the published announcement, both unread.
    expect(counters.body.rows.unreadNotifications).toBeGreaterThanOrEqual(2);

    await api.post(`/api/market/posts/${postId}/close`, { result: 'not_sold' }, { token: merchantToken });
    const afterClose = await api.get('/api/merchants/me/counters', { token: merchantToken });
    expect(afterClose.body.cards.activePosts).toBe(0);
    expect(afterClose.body.rows.postsClosed).toBe(1);
  });

  it('keeps a buyer away from it', async () => {
    const buyer = await api.post('/api/auth/otp/request', { mobile: '+201170000003' });
    expect([200, 201]).toContain(buyer.status);
    const verified = await api.post('/api/auth/otp/verify', { mobile: '+201170000003', code: '123456', name: 'Buyer' });
    const buyerToken = verified.body.session?.accessToken ?? verified.body.accessToken;
    const res = await api.get('/api/merchants/me/counters', { token: buyerToken });
    expect(res.status).toBe(403);
  });
});
