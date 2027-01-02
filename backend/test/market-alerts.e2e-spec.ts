import { Socket } from 'socket.io-client';

import { catalogModel, connectSocket, createMerchant, signInAsSuperAdmin, startServer, TestServer, waitForEvent, waitForSession } from './helpers';

/** Who the phone rings for, and with which sound: `followed` is the important one. */
describe('Market alerts (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let seller: { accessToken: string };
  let other: { accessToken: string };
  let modelId: string;
  let socket: Socket;

  const settings = (notifications: object) => api.patch('/api/merchants/me/settings', { notifications }, { token: other.accessToken });
  const say = (body: string, token: string, replyTo?: string) => api.post('/api/groups/merchant/messages', { body, ...(replyTo ? { replyTo } : {}) }, { token });
  const ring = (type: string, ms = 5000) => waitForEvent(socket, 'notification:new', (event) => event?.notification?.type === type, ms);
  const quiet = (type: string) => ring(type, 1200).then(() => 'rang', () => 'quiet');
  const offer = (body: object = {}) => api.post('/api/market/posts', { type: 'sale', phoneModelId: modelId, ...body }, { token: seller.accessToken });

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const adminToken = (await signInAsSuperAdmin(api)).accessToken;
    seller = await createMerchant(api, adminToken, { mobile: '+201190000001', contactName: 'Seller' });
    other = await createMerchant(api, adminToken, { mobile: '+201190000002', contactName: 'Other' });
    modelId = await catalogModel(api, adminToken, 'Samsung', 'Galaxy A55');
    socket = await connectSocket(server.baseUrl, other.accessToken);
    await waitForSession(socket);
  });

  afterAll(async () => {
    socket?.close();
    await server.close();
  });

  it('rings importantly for any new offer, even for a merchant who follows nothing', async () => {
    const heard = ring('market_post');
    const posted = await offer({ price: 24600 });
    const { notification } = await heard;
    expect(notification).toMatchObject({ followed: true, category: 'offers', data: { postId: posted.body.post.id } });
    expect(notification.body).toContain('24,600');
  });

  it('takes an offer without a price, and lets the price come and go later', async () => {
    const heard = ring('market_post');
    const posted = await offer({ type: 'wanted' });
    expect(posted.status).toBe(201);
    expect(posted.body.post.price).toBeNull();
    expect((await heard).notification.body).toContain('السعر بالاتفاق');

    const path = `/api/market/posts/${posted.body.post.id}`;
    expect((await api.patch(path, { price: 100 }, { token: seller.accessToken })).body.post.price).toBe(100);
    expect((await api.patch(path, { quantity: 2 }, { token: seller.accessToken })).body.post.price).toBe(100);
    expect((await api.patch(path, { price: null }, { token: seller.accessToken })).body.post.price).toBeNull();
  });

  it('keeps quiet about offers for the seller, and for a merchant who switched them off', async () => {
    const mine = await api.get('/api/notifications?category=offers', { token: seller.accessToken });
    expect(mine.body.total).toBe(0);
    const saved = await settings({ marketOffers: false });
    expect(saved.body.merchant.settings.notifications.marketOffers).toBe(false);
    const heard = quiet('market_post');
    await offer();
    expect(await heard).toBe('quiet');
    await settings({ marketOffers: true });
  });

  it('rings importantly for an answer to him in the room', async () => {
    const mine = await say('صباح الخير', other.accessToken);
    const heard = ring('mention');
    await say('صباح النور', seller.accessToken, mine.body.message.id);
    expect((await heard).notification.followed).toBe(true);
  });

  it('rings importantly when the room talks about a phone he follows', async () => {
    await api.put(`/api/following/models/${modelId}`, {}, { token: other.accessToken });
    const heard = ring('mention');
    await say('حد عنده galaxy a55 كحلي؟', seller.accessToken);
    expect((await heard).notification).toMatchObject({ followed: true, title: expect.stringContaining('Galaxy A55') });
  });

  it('rings ordinarily for other talk, only when asked to, and keeps no row of it', async () => {
    const silent = quiet('group_message');
    await say('الجو حر النهارده', seller.accessToken);
    expect(await silent).toBe('quiet');

    await settings({ allMarketMessages: true });
    const before = await api.get('/api/notifications', { token: other.accessToken });
    const heard = ring('group_message');
    await say('الجو لسه حر', seller.accessToken);
    expect((await heard).notification).toMatchObject({ id: null, followed: false });
    const after = await api.get('/api/notifications', { token: other.accessToken });
    expect(after.body.total).toBe(before.body.total);
  });

  it('clears the room alerts once the room is opened', async () => {
    await api.post('/api/groups/merchant/read', {}, { token: other.accessToken });
    const counts = await api.get('/api/notifications/counts', { token: other.accessToken });
    expect(JSON.stringify(counts.body)).toContain('"offers":0');
    expect(JSON.stringify(counts.body)).toContain('"mentions":0');
  });

  it("reads quiet hours on the app's own clock", async () => {
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: process.env.APP_TIMEZONE ?? 'Africa/Cairo', hour: '2-digit', hour12: false }).format(new Date())) % 24;
    await settings({ quietHoursEnabled: true, quietHoursStart: hour, quietHoursEnd: (hour + 1) % 24 });
    const silent = quiet('market_post');
    await offer();
    expect(await silent).toBe('quiet');
  });
});
