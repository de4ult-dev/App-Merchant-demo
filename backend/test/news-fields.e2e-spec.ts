import { createMerchant, signIn, signInAsSuperAdmin, startServer, TestServer } from './helpers';

/**
 * The article fields screens 08 and 09 need: a category for the tabs, a cover image,
 * a read time, and the linked models with their market price.
 */
describe('News fields (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let adminToken: string;
  let merchantToken: string;
  let modelId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;
    merchantToken = (await createMerchant(api, adminToken, { mobile: '+201160000001' })).accessToken;

    const model = await api.post(
      '/api/admin/phone-models',
      { brand: 'Samsung', model: 'Galaxy S26' },
      { token: adminToken },
    );
    modelId = model.body.phoneModel?.id ?? model.body.model?.id ?? model.body.id;

    const distributor = await api.post(
      '/api/admin/distributors',
      { mobile: '+201160000002', companyName: 'شركة الأسعار' },
      { token: adminToken },
    );
    expect(distributor.status).toBe(201);
    const distributorToken = (await signIn(api, '+201160000002', { name: 'Distributor' })).accessToken;
    await api.put(`/api/distributor/selling-prices/${modelId}`, { sellingPrice: 52300 }, { token: distributorToken });
  });

  afterAll(async () => {
    await server.close();
  });

  it('publishes an article with a category, a cover, a read time and linked models', async () => {
    const created = await api.post(
      '/api/admin/announcements',
      {
        title: 'موعد نزول Galaxy S26',
        body: 'كلام كتير عن الموبايل الجديد. '.repeat(120),
        audience: 'all',
        category: 'releases',
        coverKey: 'feed/cover-s26.png',
        models: [modelId],
      },
      { token: adminToken },
    );
    expect(created.status).toBe(201);
    expect(created.body.announcement.category).toBe('releases');
    expect(created.body.announcement.coverKey).toBe('feed/cover-s26.png');

    const announcementId = created.body.announcement.id;
    await api.post(`/api/admin/announcements/${announcementId}/publish`, {}, { token: adminToken });

    const feed = await api.get('/api/feed?category=releases', { token: merchantToken });
    expect(feed.status).toBe(200);
    expect(feed.body.count).toBe(1);
    const card = feed.body.announcements[0];
    expect(card.category).toBe('releases');
    expect(card.readMinutes).toBeGreaterThan(1);
    expect(card.coverUrl).toContain('cover-s26');

    const other = await api.get('/api/feed?category=tips', { token: merchantToken });
    expect(other.body.count).toBe(0);
  });

  it('shows the linked models with their market price on the article', async () => {
    const feed = await api.get('/api/feed', { token: merchantToken });
    const id = feed.body.announcements[0].id;
    const one = await api.get(`/api/feed/${id}`, { token: merchantToken });
    expect(one.status).toBe(200);
    const models = one.body.announcement.models;
    expect(models.length).toBe(1);
    expect(models[0].id).toBe(modelId);
    expect(models[0].brand).toBe('Samsung');
    expect(models[0].model).toBe('Galaxy S26');
    expect(models[0].lowestSellingPrice).toBe(52300);
  });

  it('keeps the old article shape working for a plain announcement', async () => {
    const created = await api.post(
      '/api/admin/announcements',
      { title: 'صيانة السوق', body: 'السوق هيقف ساعة.', audience: 'all' },
      { token: adminToken },
    );
    expect(created.status).toBe(201);
    expect(created.body.announcement.category).toBe('market');
    expect(created.body.announcement.models).toEqual([]);
    await api.post(`/api/admin/announcements/${created.body.announcement.id}/publish`, {}, { token: adminToken });

    const feed = await api.get('/api/feed?category=market', { token: merchantToken });
    expect(feed.body.count).toBe(1);
    expect(feed.body.announcements[0].coverUrl).toBeNull();
    expect(feed.body.announcements[0].readMinutes).toBeGreaterThanOrEqual(1);
  });
});
