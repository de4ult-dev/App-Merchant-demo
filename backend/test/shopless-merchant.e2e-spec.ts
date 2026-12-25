import { createAdmin, createMerchant, signIn, signInAsSuperAdmin, startServer, TestServer, catalogModel } from './helpers';

/**
 * 15b: a merchant may trade without a shop, and that is a normal account, not an exception.
 * The national ID photo stands in for the commercial registry at review; the shop fields
 * stay optional and nothing about review, rejection, suspension or reinstatement changes.
 */
describe('A merchant without a shop (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let reviewerToken: string;
  let otherMerchantToken: string;
  let shoplessToken: string;
  let shoplessId: string;
  let nationalIdUrl: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    reviewerToken = (await signInAsSuperAdmin(api)).accessToken;
    otherMerchantToken = (await createMerchant(api, reviewerToken, { mobile: '+201210000001', shopNameAr: 'محل تاني' }))
      .accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  it('applies with no shop name and no registry number', async () => {
    const session = await signIn(api, '+201210000002', { name: 'سلمى مبارك' });
    shoplessToken = session.accessToken;

    const applied = await api.post(
      '/api/merchants/apply',
      { contactName: 'سلمى مبارك', governorate: 'القاهرة', area: 'المعادي' },
      { token: shoplessToken },
    );
    expect(applied.status).toBe(201);
    shoplessId = applied.body.merchant.id;
    expect(applied.body.merchant.shopNameAr).toBeNull();
    expect(applied.body.merchant.hasShop).toBe(false);
    expect(applied.body.merchant.displayName).toBe('سلمى مبارك');
    expect(applied.body.merchant.identityDocument).toBeNull();
  });

  it('cannot be approved until one identity document is on the profile', async () => {
    const refused = await api.post(`/api/admin/merchants/${shoplessId}/approve`, {}, { token: reviewerToken });
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe('MERCHANT_PROFILE_INCOMPLETE');
    const fields = (refused.body.error.details ?? []).map((issue: any) => issue.field);
    expect(fields).toContain('nationalIdPhoto');
  });

  it('is reviewed on the national ID photo instead of the registry', async () => {
    const uploaded = await api.upload('/api/merchants/me/national-id', { token: shoplessToken });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.merchant.identityDocument).toBe('national_id');
    expect(uploaded.body.merchant.files.nationalIdPhotoKey).toBeTruthy();
    expect(uploaded.body.sentBackToReview).toBe(false);
    // The file route, from the key: the URL in the body carries the configured public host,
    // and this suite runs on a random port.
    nationalIdUrl = `/api/files/${uploaded.body.merchant.files.nationalIdPhotoKey}`;

    const approved = await api.post(`/api/admin/merchants/${shoplessId}/approve`, {}, { token: reviewerToken });
    expect(approved.status).toBe(201);
    expect(approved.body.merchant.status).toBe('approved');
  });

  it('trades like any other merchant', async () => {
    const trading = await api.get('/api/merchants/me/trading-check', { token: shoplessToken });
    expect(trading.status).toBe(200);

    const post = await api.post(
      '/api/market/posts',
      { type: 'sale', phoneModelId: await catalogModel(api, reviewerToken, 'Samsung', 'Galaxy A55'), brand: 'Samsung', model: 'Galaxy A55', condition: 'new', quantity: 1, price: 18000 },
      { token: shoplessToken },
    );
    expect(post.status).toBe(201);

    // The card shows the chosen display name, because there is no shop name to show.
    const shown = await api.get(`/api/market/posts/${post.body.post.id}`, { token: otherMerchantToken });
    expect(shown.status).toBe(200);
    expect(shown.body.post.seller.displayName).toBe('سلمى مبارك');
    expect(shown.body.post.seller.area).toBe('المعادي');

    // The market is for approved merchants only, so the one who asks is another merchant.
    const chat = await api.post(`/api/market/posts/${post.body.post.id}/chat`, {}, { token: otherMerchantToken });
    expect(chat.status).toBe(201);
    const message = await api.post(
      `/api/chats/${chat.body.chat.id}/messages`,
      { body: 'الجهاز لسه متاح؟' },
      { token: otherMerchantToken },
    );
    expect(message.status).toBe(201);
  });

  it('keeps the ID photo away from other merchants, and open to its owner and a reviewer', async () => {
    const asOther = await api.get(nationalIdUrl, { token: otherMerchantToken });
    expect(asOther.status).toBe(403);
    expect(asOther.body.error.code).toBe('FILE_FORBIDDEN');

    const asOwner = await api.get(nationalIdUrl, { token: shoplessToken });
    expect(asOwner.status).toBe(200);

    const pricesOnly = await createAdmin(api, reviewerToken, '+201210000004', ['prices']);
    const asPricesAdmin = await api.get(nationalIdUrl, { token: pricesOnly.accessToken });
    expect(asPricesAdmin.status).toBe(403);

    const reviewer = await createAdmin(api, reviewerToken, '+201210000005', ['merchant_reviews']);
    const asReviewer = await api.get(nationalIdUrl, { token: reviewer.accessToken });
    expect(asReviewer.status).toBe(200);
  });

  it('shows the reviewer which document the account was reviewed on', async () => {
    const queue = await api.get('/api/admin/merchants?status=approved', { token: reviewerToken });
    expect(queue.status).toBe(200);
    const row = queue.body.merchants.find((entry: any) => entry.id === shoplessId);
    expect(row.identityDocument).toBe('national_id');
    expect(row.hasShop).toBe(false);

    const one = await api.get(`/api/admin/merchants/${shoplessId}`, { token: reviewerToken });
    expect(one.body.merchant.files.nationalIdPhoto).toBeTruthy();
  });

  it('goes back to review when a shop-less merchant later supplies a registry', async () => {
    const typed = await api.patch(
      '/api/merchants/me',
      { commercialRegistryNumber: 'CR-2026-90909', shopNameAr: 'موبايلات سلمى' },
      { token: shoplessToken },
    );
    expect(typed.status).toBe(200);
    expect(typed.body.sentBackToReview).toBe(true);
    expect(typed.body.merchant.status).toBe('under_review');

    // The registry number alone is not a document: the photo still has to arrive, and the
    // reviewer sees the registry as the document of record once it does.
    const uploaded = await api.upload('/api/merchants/me/registry-photo', { token: shoplessToken });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.merchant.identityDocument).toBe('commercial_registry');
    expect(uploaded.body.merchant.hasShop).toBe(true);

    const approved = await api.post(`/api/admin/merchants/${shoplessId}/approve`, {}, { token: reviewerToken });
    expect(approved.status).toBe(201);
    expect(approved.body.merchant.status).toBe('approved');
  });

  it('keeps a shop merchant working when they add nothing at all', async () => {
    // The other direction of the same edge: an approved shop is untouched by all of this.
    const me = await api.get('/api/merchants/me', { token: otherMerchantToken });
    expect(me.status).toBe(200);
    expect(me.body.merchant.hasShop).toBe(true);
    expect(me.body.merchant.identityDocument).toBe('commercial_registry');
    expect(me.body.merchant.status).toBe('approved');
  });
});
