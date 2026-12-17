import {
  ApiResponse,
  createBuyer,
  createMerchant,
  signInAsSuperAdmin,
  startServer,
  TestServer,
} from './helpers';

/**
 * The saved list, over real HTTP against a real database: a merchant keeps an offer
 * and an article, the list resolves both, and an item that stops being available
 * stays in the list marked unavailable instead of disappearing.
 */
describe('Saved list (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let adminToken: string;
  let saverToken: string;
  let sellerToken: string;
  let buyerToken: string;
  let requestId: string;
  let offerId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;

    const saver = await createMerchant(api, adminToken, { mobile: '+201110000001', contactName: 'Saver' });
    const seller = await createMerchant(api, adminToken, { mobile: '+201110000002', contactName: 'Seller' });
    const buyer = await createBuyer(api, '+201110000003');
    saverToken = saver.accessToken;
    sellerToken = seller.accessToken;
    buyerToken = buyer.accessToken;

    const request = await api.post(
      '/api/requests',
      { brand: 'Samsung', model: 'Galaxy A55', storage: '8/256', condition: 'new' },
      { token: buyerToken },
    );
    expect(request.status).toBe(201);
    requestId = request.body.request.id;

    const offer = await api.post(
      `/api/requests/${requestId}/offers`,
      { price: 24500, condition: 'new' },
      { token: sellerToken },
    );
    expect(offer.status).toBe(201);
    offerId = offer.body.offer.id;
  });

  afterAll(async () => {
    await server.close();
  });

  const authed = (token: string) => ({ token });

  it('needs a token', async () => {
    const res = await api.get('/api/saved');
    expect(res.status).toBe(401);
  });

  it('saves an offer and lists it with the request it belongs to', async () => {
    const saved = await api.put(`/api/saved/offer/${offerId}`, {}, authed(saverToken));
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ saved: true, kind: 'offer', id: offerId });

    const list = await api.get('/api/saved', authed(saverToken));
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(1);
    expect(list.body.counts).toEqual({ offer: 1, announcement: 0 });
    const item = list.body.items[0];
    expect(item.kind).toBe('offer');
    expect(item.available).toBe(true);
    expect(item.unavailableReason).toBeNull();
    expect(item.offer.id).toBe(offerId);
    expect(item.offer.price).toBe(24500);
    // The merchant behind the offer stays anonymous, as on the request's offer list.
    expect(item.offer.merchant).toBeUndefined();
    expect(item.offer.merchantAlias).toBeTruthy();
    expect(item.request.id).toBe(requestId);
    expect(item.request.model).toBe('Galaxy A55');
    expect(item.request.quantity).toBe(1);
  });

  it('is idempotent on a second save', async () => {
    const again = await api.put(`/api/saved/offer/${offerId}`, {}, authed(saverToken));
    expect(again.status).toBe(200);
    const list = await api.get('/api/saved', authed(saverToken));
    expect(list.body.total).toBe(1);
    expect(list.body.counts.offer).toBe(1);
  });

  it('filters by kind and answers the bookmark ids', async () => {
    const offersOnly = await api.get('/api/saved?kind=offer', authed(saverToken));
    expect(offersOnly.body.total).toBe(1);
    const articlesOnly = await api.get('/api/saved?kind=announcement', authed(saverToken));
    expect(articlesOnly.body.total).toBe(0);
    expect(articlesOnly.body.counts).toEqual({ offer: 1, announcement: 0 });

    const ids = await api.get('/api/saved/ids', authed(saverToken));
    expect(ids.status).toBe(200);
    expect(ids.body.offers).toEqual([offerId]);
    expect(ids.body.announcements).toEqual([]);
  });

  it('keeps a saved offer in the list but marks it closed once it is withdrawn', async () => {
    const withdrawn = await api.delete(`/api/offers/${offerId}`, authed(sellerToken));
    expect(withdrawn.status).toBe(200);

    const list = await api.get('/api/saved', authed(saverToken));
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].available).toBe(false);
    expect(list.body.items[0].unavailableReason).toBe('closed');
    expect(list.body.items[0].offer.status).toBe('withdrawn');
  });

  it('saves a published announcement and drops it to unavailable when it is deleted', async () => {
    const created = await api.post(
      '/api/admin/announcements',
      { title: 'موعد نزول Galaxy S26', body: 'الخبر كامل هنا.', audience: 'all' },
      authed(adminToken),
    );
    expect(created.status).toBe(201);
    const announcementId = created.body.announcement.id;
    const published = await api.post(
      `/api/admin/announcements/${announcementId}/publish`,
      {},
      authed(adminToken),
    );
    expect(published.status).toBe(201);

    const saved = await api.put(`/api/saved/announcement/${announcementId}`, {}, authed(saverToken));
    expect(saved.status).toBe(200);

    const list = await api.get('/api/saved', authed(saverToken));
    expect(list.body.total).toBe(2);
    expect(list.body.counts).toEqual({ offer: 1, announcement: 1 });
    const article = list.body.items.find((item: any) => item.kind === 'announcement');
    expect(article.available).toBe(true);
    expect(article.announcement.title).toBe('موعد نزول Galaxy S26');

    const removed = await api.delete(`/api/admin/announcements/${announcementId}`, authed(adminToken));
    expect(removed.status).toBe(200);
    const after = await api.get('/api/saved?kind=announcement', authed(saverToken));
    expect(after.body.total).toBe(1);
    expect(after.body.items[0].available).toBe(false);
    expect(after.body.items[0].unavailableReason).toBe('removed');
    expect(after.body.items[0].announcement).toBeNull();
  });

  it('unsaves idempotently and keeps each merchant list separate', async () => {
    const other = await api.get('/api/saved', authed(sellerToken));
    expect(other.body.total).toBe(0);

    const first = await api.delete(`/api/saved/offer/${offerId}`, authed(saverToken));
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ saved: false, kind: 'offer', id: offerId });
    const second = await api.delete(`/api/saved/offer/${offerId}`, authed(saverToken));
    expect(second.status).toBe(200);

    const offersOnly = await api.get('/api/saved?kind=offer', authed(saverToken));
    expect(offersOnly.body.total).toBe(0);
    // The article saved in the earlier test is still there: unsaving one thing
    // never touches the other kind.
    const all = await api.get('/api/saved', authed(saverToken));
    expect(all.body.total).toBe(1);
    expect(all.body.counts).toEqual({ offer: 0, announcement: 1 });
  });

  it('refuses a target that does not exist and a kind it does not know', async () => {
    const missing = await api.put(
      '/api/saved/offer/64b7f0b6f1a2c3d4e5f60718',
      {},
      authed(saverToken),
    );
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('OFFER_NOT_FOUND');

    const badKind = await api.put(`/api/saved/wishlist/${offerId}`, {}, authed(saverToken));
    expect(badKind.status).toBe(400);
    expect(badKind.body.error.code).toBe('SAVED_KIND_INVALID');
  });
});
