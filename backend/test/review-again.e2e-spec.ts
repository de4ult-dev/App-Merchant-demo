import { createMerchant, signInAsSuperAdmin, startServer, TestServer, catalogModel } from './helpers';

/**
 * Screen 27: changing what identifies the shop sends an approved account back to
 * review. Prices stay readable; trading waits for the admin to look again.
 */
describe('Review again on a shop change (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let adminToken: string;
  let merchantToken: string;
  let merchantId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;
    const merchant = await createMerchant(api, adminToken, { mobile: '+201190000001', shopNameAr: 'محمد للموبايلات' });
    merchantToken = merchant.accessToken;
    merchantId = merchant.merchantId;
  });

  afterAll(async () => {
    await server.close();
  });

  it('keeps the account approved when only the area changes', async () => {
    const updated = await api.patch('/api/merchants/me', { area: 'مدينة نصر' }, { token: merchantToken });
    expect(updated.status).toBe(200);
    expect(updated.body.sentBackToReview).toBe(false);
    expect(updated.body.merchant.status).toBe('approved');
  });

  it('sends an approved account back to review when the shop name changes', async () => {
    const updated = await api.patch(
      '/api/merchants/me',
      { shopNameAr: 'محمد موبايلات وأكسسوارات' },
      { token: merchantToken },
    );
    expect(updated.status).toBe(200);
    expect(updated.body.sentBackToReview).toBe(true);
    expect(updated.body.reviewFields).toEqual(['shopNameAr']);
    expect(updated.body.merchant.status).toBe('under_review');
    expect(updated.body.merchant.statusReason).toContain('رجع للمراجعة');

    // Trading waits: a post is refused while under review.
    const blocked = await api.post(
      '/api/market/posts',
      { type: 'sale', phoneModelId: await catalogModel(api, adminToken, 'Samsung', 'Galaxy A55'), brand: 'Samsung', model: 'Galaxy A55', price: 24600 },
      { token: merchantToken },
    );
    expect(blocked.status).toBe(403);

    // Prices stay readable, which is what the design promises while waiting.
    const prices = await api.get('/api/market-prices', { token: merchantToken });
    expect(prices.status).toBe(200);

    const me = await api.get('/api/merchants/me', { token: merchantToken });
    expect(me.body.steps.registryReview).toBe('in_progress');
    expect(me.body.steps.marketAccess).toBe('locked');

    // An admin approves it again and the steps open back up.
    const approved = await api.post(`/api/admin/merchants/${merchantId}/approve`, {}, { token: adminToken });
    expect(approved.status).toBe(201);
    const after = await api.get('/api/merchants/me', { token: merchantToken });
    expect(after.body.merchant.status).toBe('approved');
    expect(after.body.steps.marketAccess).toBe('open');
  });

  it('does not touch the status when the value sent is the one already stored', async () => {
    const same = await api.patch(
      '/api/merchants/me',
      { shopNameAr: 'محمد موبايلات وأكسسوارات' },
      { token: merchantToken },
    );
    expect(same.status).toBe(200);
    expect(same.body.sentBackToReview).toBe(false);
    expect(same.body.merchant.status).toBe('approved');
  });
});
