
import {
  ApiClient,
  TestServer,
  connectSocket,
  createAdmin,
  createBuyer,
  createMerchant,
  emitWithAck,
  signInAsSuperAdmin,
  startServer,
  waitForEvent,
} from './helpers';
import { Socket } from 'socket.io-client';

describe('Admin feed and announcements over HTTP and Socket.io', () => {
  let server: TestServer;
  let api: ApiClient;
  let announcementsToken: string;
  let reviewToken: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const superAdmin = await signInAsSuperAdmin(api);
    announcementsToken = (
      await createAdmin(api, superAdmin.accessToken, '+201000000901', ['announcements'])
    ).accessToken;
    reviewToken = (
      await createAdmin(api, superAdmin.accessToken, '+201000000902', ['merchant_reviews'])
    ).accessToken;
  });

  afterAll(async () => {
    for (const socket of sockets) socket.close();
    await server.close();
  });

  async function connect(token?: string) {
    const socket = await connectSocket(server.baseUrl, token);
    sockets.push(socket);
    return socket;
  }

  async function draft(overrides: Record<string, unknown> = {}) {
    const created = await api.post(
      '/api/admin/announcements',
      { title: 'تحديث أسعار السوق', body: 'الأسعار الجديدة سارية من بكرة.', ...overrides },
      { token: announcementsToken },
    );
    expect(created.status).toBe(201);
    return created.body.announcement;
  }

  it('writes an announcement as a draft', async () => {
    const announcement = await draft();
    expect(announcement.status).toBe('draft');
    expect(announcement.audience).toBe('all');
    expect(announcement.publishedAt).toBeNull();
  });

  it('guards the admin side by the announcements permission', async () => {
    const denied = await api.post(
      '/api/admin/announcements',
      { title: 'من غير صلاحية', body: 'المفروض تترفض' },
      { token: reviewToken },
    );
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN_PERMISSION');

    const buyer = await createBuyer(api, '+201000000903');
    const notAdmin = await api.get('/api/admin/announcements', { token: buyer.accessToken });
    expect(notAdmin.status).toBe(403);
    expect(notAdmin.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('keeps a draft off every feed until it is published', async () => {
    const announcement = await draft();
    const buyer = await createBuyer(api, '+201000000904');
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000905' });

    const buyerFeed = await api.get('/api/feed', { token: buyer.accessToken });
    const merchantFeed = await api.get('/api/feed', { token: merchant.accessToken });
    expect(buyerFeed.body.announcements.map((item: any) => item.id)).not.toContain(announcement.id);
    expect(merchantFeed.body.announcements.map((item: any) => item.id)).not.toContain(announcement.id);
  });

  it('publishes it, stamps the time, and puts it on the feed', async () => {
    const announcement = await draft();
    const published = await api.post(`/api/admin/announcements/${announcement.id}/publish`, {}, {
      token: announcementsToken,
    });
    expect(published.status).toBe(201);
    expect(published.body.alreadyPublished).toBe(false);
    expect(published.body.announcement.status).toBe('published');
    expect(published.body.announcement.publishedAt).toBeTruthy();

    const buyer = await createBuyer(api, '+201000000906');
    const feed = await api.get('/api/feed', { token: buyer.accessToken });
    expect(feed.status).toBe(200);
    expect(feed.body.announcements.map((item: any) => item.id)).toContain(announcement.id);

    const again = await api.post(`/api/admin/announcements/${announcement.id}/publish`, {}, {
      token: announcementsToken,
    });
    expect(again.body.alreadyPublished).toBe(true);
  });

  it('sends a merchants-only announcement to merchants and not to buyers', async () => {
    const announcement = await draft({ audience: 'merchants', title: 'للتجار فقط' });
    await api.post(`/api/admin/announcements/${announcement.id}/publish`, {}, {
      token: announcementsToken,
    });

    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000907' });
    const buyer = await createBuyer(api, '+201000000908');

    const merchantFeed = await api.get('/api/feed', { token: merchant.accessToken });
    expect(merchantFeed.body.announcements.map((item: any) => item.id)).toContain(announcement.id);

    const buyerFeed = await api.get('/api/feed', { token: buyer.accessToken });
    expect(buyerFeed.body.announcements.map((item: any) => item.id)).not.toContain(announcement.id);

    const buyerDirect = await api.get(`/api/feed/${announcement.id}`, { token: buyer.accessToken });
    expect(buyerDirect.status).toBe(404);
  });

  it('edits an announcement', async () => {
    const announcement = await draft();
    const updated = await api.patch(
      `/api/admin/announcements/${announcement.id}`,
      { title: 'عنوان جديد', body: 'نص جديد' },
      { token: announcementsToken },
    );
    expect(updated.status).toBe(200);
    expect(updated.body.announcement.title).toBe('عنوان جديد');
    expect(updated.body.announcement.body).toBe('نص جديد');
  });

  it('deletes an announcement and takes it off the feed', async () => {
    const announcement = await draft();
    await api.post(`/api/admin/announcements/${announcement.id}/publish`, {}, {
      token: announcementsToken,
    });
    const removed = await api.delete(`/api/admin/announcements/${announcement.id}`, {
      token: announcementsToken,
    });
    expect(removed.status).toBe(200);

    const buyer = await createBuyer(api, '+201000000909');
    const feed = await api.get('/api/feed', { token: buyer.accessToken });
    expect(feed.body.announcements.map((item: any) => item.id)).not.toContain(announcement.id);
  });

  it('lists announcements for the admin dashboard, by status', async () => {
    await draft();
    const published = await draft({ title: 'منشور' });
    await api.post(`/api/admin/announcements/${published.id}/publish`, {}, {
      token: announcementsToken,
    });

    const all = await api.get('/api/admin/announcements', { token: announcementsToken });
    expect(all.status).toBe(200);
    expect(all.body.total).toBeGreaterThanOrEqual(2);

    const onlyPublished = await api.get('/api/admin/announcements', {
      token: announcementsToken,
      query: { status: 'published' },
    });
    expect(
      onlyPublished.body.announcements.every((item: any) => item.status === 'published'),
    ).toBe(true);
  });

  it('pages the feed with a before cursor', async () => {
    for (let index = 1; index <= 3; index += 1) {
      const announcement = await draft({ title: `إعلان ${index}` });
      await api.post(`/api/admin/announcements/${announcement.id}/publish`, {}, {
        token: announcementsToken,
      });
    }
    const buyer = await createBuyer(api, '+201000000910');
    const first = await api.get('/api/feed', {
      token: buyer.accessToken,
      query: { limit: 2 },
    });
    expect(first.body.count).toBe(2);
    expect(first.body.hasMore).toBe(true);

    const older = await api.get('/api/feed', {
      token: buyer.accessToken,
      query: { limit: 2, before: first.body.announcements[1].id },
    });
    expect(older.body.count).toBeGreaterThanOrEqual(1);
    expect(older.body.announcements[0].id).not.toBe(first.body.announcements[1].id);
  });

  it('pushes a published announcement to the merchants watching the feed', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000911' });
    const buyer = await createBuyer(api, '+201000000912');
    const merchantSocket = await connect(merchant.accessToken);
    const buyerSocket = await connect(buyer.accessToken);

    const joined = await emitWithAck(merchantSocket, 'feed:join', {});
    expect(joined.ok).toBe(true);
    expect(joined.audiences).toEqual(['all', 'merchants']);
    await emitWithAck(buyerSocket, 'feed:join', {});

    const delivered = waitForEvent(merchantSocket, 'feed:announcement');
    const leaked = waitForEvent(buyerSocket, 'feed:announcement', () => true, 600)
      .then((payload) => ({ leaked: payload }))
      .catch(() => ({ leaked: null }));

    const announcement = await draft({ audience: 'merchants', title: 'خبر للتجار' });
    await api.post(`/api/admin/announcements/${announcement.id}/publish`, {}, {
      token: announcementsToken,
    });

    const received = await delivered;
    expect(received.announcement.title).toBe('خبر للتجار');
    const buyerResult = await leaked;
    expect(buyerResult.leaked).toBeNull();
  });

  it('needs a token for the feed', async () => {
    const response = await api.get('/api/feed');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('MISSING_TOKEN');
  });
});
