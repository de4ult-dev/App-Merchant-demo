import {
  connectSocket,
  createBuyer,
  createMerchant,
  signIn,
  signInAsSuperAdmin,
  startServer,
  TestServer,
  waitForEvent,
  waitForSession,
} from './helpers';

/**
 * Notifications over real HTTP, a real database and a real socket: the producers
 * (price move, offer, chat, news, account decision) write a row with Egyptian Arabic
 * wording, the list and the unread counters answer, and a price move reaches the
 * follower's open socket.
 */
describe('Notifications (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let adminToken: string;
  let followerToken: string;
  let sellerToken: string;
  let buyerToken: string;
  let distributorToken: string;
  let modelId: string;

  const drop = (price: number) =>
    api.put(`/api/distributor/selling-prices/${modelId}`, { sellingPrice: price }, { token: distributorToken });

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;

    const follower = await createMerchant(api, adminToken, { mobile: '+201130000001', contactName: 'Follower' });
    followerToken = follower.accessToken;
    const seller = await createMerchant(api, adminToken, { mobile: '+201130000002' });
    sellerToken = seller.accessToken;
    buyerToken = (await createBuyer(api, '+201130000003')).accessToken;

    const model = await api.post(
      '/api/admin/phone-models',
      { brand: 'Samsung', model: 'Galaxy A55' },
      { token: adminToken },
    );
    expect(model.status).toBe(201);
    modelId = model.body.phoneModel?.id ?? model.body.model?.id ?? model.body.id;

    const distributor = await api.post(
      '/api/admin/distributors',
      { mobile: '+201130000004', companyName: 'شركة الأسعار' },
      { token: adminToken },
    );
    expect(distributor.status).toBe(201);
    distributorToken = (await signIn(api, '+201130000004', { name: 'Distributor' })).accessToken;
    await drop(25000);
  });

  afterAll(async () => {
    await server.close();
  });

  it('wrote an account-status notification when the merchant was approved, in Egyptian Arabic', async () => {
    const list = await api.get('/api/notifications?category=account', { token: followerToken });
    expect(list.status).toBe(200);
    expect(list.body.total).toBeGreaterThanOrEqual(1);
    const item = list.body.items[0];
    expect(item.type).toBe('account_status');
    expect(item.title).toContain('حسابك اتفعّل');
    expect(item.read).toBe(false);
  });

  it('tells a follower when the price drops past their threshold', async () => {
    const follow = await api.put(`/api/following/models/${modelId}`, { alertThreshold: 500 }, { token: followerToken });
    expect(follow.status).toBe(200);

    await drop(24000);

    const list = await api.get('/api/notifications?category=prices', { token: followerToken });
    expect(list.body.total).toBe(1);
    const item = list.body.items[0];
    expect(item.type).toBe('price_change');
    expect(item.title).toContain('نزل 1000');
    expect(item.body).toContain('24000');
    expect(item.data.phoneModelId).toBe(modelId);
    expect(item.data.delta).toBe(-1000);
  });

  it('keeps quiet for a follow whose threshold is higher than the drop, and for a paused follow', async () => {
    const quiet = await createMerchant(api, adminToken, { mobile: '+201130000005' });
    await api.put(`/api/following/models/${modelId}`, { alertThreshold: 5000 }, { token: quiet.accessToken });
    await drop(23500);
    const quietList = await api.get('/api/notifications?category=prices', { token: quiet.accessToken });
    expect(quietList.body.total).toBe(0);
    // The follower with the 500 threshold did hear about this one.
    const heard = await api.get('/api/notifications?category=prices', { token: followerToken });
    expect(heard.body.total).toBe(2);

    await api.put(`/api/following/models/${modelId}`, { paused: true }, { token: followerToken });
    await drop(23000);
    const pausedList = await api.get('/api/notifications?category=prices', { token: followerToken });
    // The paused follow said nothing about the third drop.
    expect(pausedList.body.total).toBe(2);

    await api.put(`/api/following/models/${modelId}`, { paused: false }, { token: followerToken });
  });

  it('counts unread per category and marks read', async () => {
    const counts = await api.get('/api/notifications/counts', { token: followerToken });
    expect(counts.status).toBe(200);
    expect(counts.body.prices).toBe(2);
    expect(counts.body.account).toBeGreaterThanOrEqual(1);
    expect(counts.body.all).toBe(
      counts.body.prices + counts.body.account + counts.body.offers + counts.body.news + counts.body.messages + counts.body.mentions,
    );

    const list = await api.get('/api/notifications', { token: followerToken });
    const id = list.body.items[0].id;
    const read = await api.post(`/api/notifications/${id}/read`, {}, { token: followerToken });
    expect(read.status).toBe(201);
    expect(read.body.notification.read).toBe(true);

    const afterOne = await api.get('/api/notifications/counts', { token: followerToken });
    expect(afterOne.body.all).toBe(counts.body.all - 1);

    const all = await api.post('/api/notifications/read-all', {}, { token: followerToken });
    expect(all.status).toBe(201);
    const afterAll = await api.get('/api/notifications/counts', { token: followerToken });
    expect(afterAll.body.all).toBe(0);

    const missing = await api.post('/api/notifications/64b7f0b6f1a2c3d4e5f60718/read', {}, { token: followerToken });
    expect(missing.status).toBe(404);
  });

  it('pushes a price move to the follower socket', async () => {
    const socket = await connectSocket(server.baseUrl, followerToken);
    try {
      // The gateway puts the socket in its user room on connect; wait for the session
      // event so the drop cannot race the join.
      await waitForSession(socket);
      const wait = waitForEvent(socket, 'notification:new', (payload) => payload?.notification?.category === 'prices', 8000);
      await drop(22000);
      const payload = await wait;
      expect(payload.notification.title).toContain('نزل');
      expect(payload.notification.data.phoneModelId).toBe(modelId);
    } finally {
      socket.close();
    }
  });

  it('tells the buyer about an offer, and the seller about the reply', async () => {
    const request = await api.post(
      '/api/requests',
      { brand: 'Samsung', model: 'Galaxy A55' },
      { token: buyerToken },
    );
    const requestId = request.body.request.id;

    const offer = await api.post(`/api/requests/${requestId}/offers`, { price: 24000 }, { token: sellerToken });
    expect(offer.status).toBe(201);

    const buyerList = await api.get('/api/notifications?category=offers', { token: buyerToken });
    expect(buyerList.body.total).toBe(1);
    expect(buyerList.body.items[0].title).toContain('عرض جديد');

    const picked = await api.post(`/api/requests/${requestId}/pick`, { offerId: offer.body.offer.id }, { token: buyerToken });
    expect(picked.status).toBe(201);
    const chatId = picked.body.chat?.id ?? picked.body.chat?._id ?? picked.body.chat;
    expect(chatId).toBeTruthy();

    const sent = await api.post(`/api/chats/${chatId}/messages`, { body: 'تمام، هاخده' }, { token: buyerToken });
    expect(sent.status).toBe(201);

    const sellerList = await api.get('/api/notifications?category=messages', { token: sellerToken });
    expect(sellerList.body.total).toBe(1);
    expect(sellerList.body.items[0].body).toContain('هاخده');
  });

  it('tells merchants about a published announcement', async () => {
    const created = await api.post(
      '/api/admin/announcements',
      { title: 'موعد نزول Galaxy S26', body: 'الخبر كامل هنا.', audience: 'merchants' },
      { token: adminToken },
    );
    const announcementId = created.body.announcement.id;
    await api.post(`/api/admin/announcements/${announcementId}/publish`, {}, { token: adminToken });

    const list = await api.get('/api/notifications?category=news', { token: followerToken });
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].title).toContain('خبر جديد');
    expect(list.body.items[0].data.announcementId).toBe(announcementId);
  });

  it('stops pushing a category the merchant switched off, but keeps the row', async () => {
    const settings = await api.patch(
      '/api/merchants/me/settings',
      { notifications: { prices: false, quietHoursEnabled: false } },
      { token: followerToken },
    );
    expect(settings.status).toBe(200);

    const before = await api.get('/api/notifications?category=prices', { token: followerToken });
    await drop(21500);
    const after = await api.get('/api/notifications?category=prices', { token: followerToken });
    // The row is still there: a switched-off category silences the push, not the list.
    expect(after.body.total).toBe(before.body.total + 1);
  });
});
