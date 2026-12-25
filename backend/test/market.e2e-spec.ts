import { createBuyer, createMerchant, signInAsSuperAdmin, startServer, TestServer, catalogModel } from './helpers';

/**
 * The market post as an object, over real HTTP against a real database: a merchant
 * publishes, others browse it and the views count, and it closes with an outcome
 * instead of vanishing. Buyer requests and private offers are untouched by this.
 */
describe('Market posts (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let adminToken: string;
  let sellerToken: string;
  let otherToken: string;
  let otherMerchantId: string;
  let saleId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;

    const seller = await createMerchant(api, adminToken, {
      mobile: '+201140000001',
      shopNameAr: 'محمد للموبايلات',
    });
    sellerToken = seller.accessToken;
    const other = await createMerchant(api, adminToken, { mobile: '+201140000002', shopNameAr: 'الحرية فون' });
    otherToken = other.accessToken;
    otherMerchantId = other.merchantId;
  });

  afterAll(async () => {
    await server.close();
  });

  it('publishes a sale post with the shop area defaulted in', async () => {
    const created = await api.post(
      '/api/market/posts',
      {
        type: 'sale',
        phoneModelId: await catalogModel(api, adminToken, 'Samsung', 'Galaxy A55'),
        brand: 'Samsung',
        model: 'Galaxy A55',
        storage: '8/256',
        colour: 'كحلي',
        condition: 'new',
        quantity: 10,
        price: 24600,
      },
      { token: sellerToken },
    );
    expect(created.status).toBe(201);
    const post = created.body.post;
    saleId = post.id;
    expect(post.type).toBe('sale');
    expect(post.status).toBe('open');
    expect(post.quantity).toBe(10);
    expect(post.price).toBe(24600);
    expect(post.isMine).toBe(true);
    expect(post.views).toBe(0);
  });

  it('shows it in the open market with the seller, and counts a view for everyone else', async () => {
    const feed = await api.get('/api/market/posts', { token: otherToken });
    expect(feed.status).toBe(200);
    const row = feed.body.posts.find((entry: any) => entry.id === saleId);
    expect(row).toBeTruthy();
    expect(row.isMine).toBe(false);
    expect(row.seller.shopNameAr).toBe('محمد للموبايلات');
    expect(row.seller.verified).toBe(true);

    const opened = await api.get(`/api/market/posts/${saleId}`, { token: otherToken });
    expect(opened.status).toBe(200);
    expect(opened.body.post.views).toBe(1);

    // The owner opening their own post is not a view.
    const mine = await api.get(`/api/market/posts/${saleId}`, { token: sellerToken });
    expect(mine.body.post.views).toBe(1);
  });

  it('filters the feed by type, brand and text', async () => {
    await api.post(
      '/api/market/posts',
      { type: 'wanted', phoneModelId: await catalogModel(api, adminToken, 'Apple', 'iPhone 15 128GB'), brand: 'Apple', model: 'iPhone 15 128GB', price: 50000 },
      { token: otherToken },
    );

    const sales = await api.get('/api/market/posts?type=sale', { token: sellerToken });
    expect(sales.body.total).toBe(1);
    const wanted = await api.get('/api/market/posts?type=wanted', { token: sellerToken });
    expect(wanted.body.total).toBe(1);
    expect(wanted.body.posts[0].type).toBe('wanted');

    const byBrand = await api.get('/api/market/posts?brand=Samsung', { token: sellerToken });
    expect(byBrand.body.total).toBe(1);
    const byText = await api.get('/api/market/posts?q=iphone', { token: sellerToken });
    expect(byText.body.total).toBe(1);
  });

  it('refuses a merchant who is not approved yet', async () => {
    const pending = await createMerchant(api, adminToken, { mobile: '+201140000003', approve: false });
    const created = await api.post(
      '/api/market/posts',
      { type: 'sale', phoneModelId: await catalogModel(api, adminToken, 'Xiaomi', 'Redmi 13'), brand: 'Xiaomi', model: 'Redmi 13', price: 11200 },
      { token: pending.accessToken },
    );
    expect(created.status).toBe(403);
  });

  it('edits my own post and refuses someone else the same edit', async () => {
    const updated = await api.patch(`/api/market/posts/${saleId}`, { price: 24000 }, { token: sellerToken });
    expect(updated.status).toBe(200);
    expect(updated.body.post.price).toBe(24000);

    const notMine = await api.patch(`/api/market/posts/${saleId}`, { price: 1 }, { token: otherToken });
    expect(notMine.status).toBe(403);
    expect(notMine.body.error.code).toBe('NOT_YOUR_POST');
  });

  it('lists my posts with open and closed counts', async () => {
    const mine = await api.get('/api/market/posts/mine', { token: sellerToken });
    expect(mine.status).toBe(200);
    expect(mine.body.counts).toEqual({ open: 1, closed: 0 });
    expect(mine.body.posts[0].chatCount).toBe(0);
    expect(mine.body.posts[0].views).toBe(1);
  });

  it('closes with an outcome and drops out of the open market', async () => {
    const bad = await api.post(
      `/api/market/posts/${saleId}/close`,
      { result: 'sold', buyerKind: 'merchant' },
      { token: sellerToken },
    );
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('BUYER_MERCHANT_REQUIRED');

    const closed = await api.post(
      `/api/market/posts/${saleId}/close`,
      { result: 'sold', units: 2, buyerKind: 'merchant', buyerMerchantId: otherMerchantId },
      { token: sellerToken },
    );
    expect(closed.status).toBe(201);
    expect(closed.body.post.status).toBe('closed');
    expect(closed.body.post.outcome).toBe('sold');
    expect(closed.body.post.outcomeUnits).toBe(2);
    expect(closed.body.post.buyerKind).toBe('merchant');
    expect(closed.body.post.buyerMerchantId).toBe(otherMerchantId);
    expect(closed.body.post.closedAt).toBeTruthy();

    const feed = await api.get('/api/market/posts?type=sale', { token: otherToken });
    expect(feed.body.posts.some((entry: any) => entry.id === saleId)).toBe(false);

    const mine = await api.get('/api/market/posts/mine', { token: sellerToken });
    expect(mine.body.counts).toEqual({ open: 0, closed: 1 });

    const again = await api.post(`/api/market/posts/${saleId}/close`, { result: 'not_sold' }, { token: sellerToken });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('POST_ALREADY_CLOSED');

    const editClosed = await api.patch(`/api/market/posts/${saleId}`, { price: 1 }, { token: sellerToken });
    expect(editClosed.status).toBe(400);
  });

  it('answers 404 for a post that does not exist and 400 for a bad type', async () => {
    const missing = await api.get('/api/market/posts/64b7f0b6f1a2c3d4e5f60718', { token: sellerToken });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('POST_NOT_FOUND');

    const badType = await api.get('/api/market/posts?type=rent', { token: sellerToken });
    expect(badType.status).toBe(400);
  });

  it('opens one pre-deal thread per person per post, and counts it on my list', async () => {
    const fresh = await api.post(
      '/api/market/posts',
      { type: 'sale', phoneModelId: await catalogModel(api, adminToken, 'Samsung', 'Galaxy S24 FE'), brand: 'Samsung', model: 'Galaxy S24 FE', quantity: 3, price: 33500 },
      { token: sellerToken },
    );
    const postId = fresh.body.post.id;

    const opened = await api.post(`/api/market/posts/${postId}/chat`, {}, { token: otherToken });
    expect(opened.status).toBe(201);
    expect(opened.body.created).toBe(true);
    const chatId = opened.body.chat.id;
    expect(opened.body.chat.post.id).toBe(postId);
    expect(opened.body.chat.post.brand).toBe('Samsung');
    expect(opened.body.chat.request).toEqual({ id: null });

    // Tapping "كلّمه" again lands in the same thread.
    const again = await api.post(`/api/market/posts/${postId}/chat`, {}, { token: otherToken });
    expect(again.body.created).toBe(false);
    expect(again.body.chat.id).toBe(chatId);

    const mine = await api.get('/api/market/posts/mine', { token: sellerToken });
    const row = mine.body.posts.find((entry: any) => entry.id === postId);
    expect(row.chatCount).toBe(1);

    // The thread behaves like any other chat.
    await api.post(`/api/chats/${chatId}/messages`, { body: 'عايز ٢ من Galaxy S24 FE' }, { token: otherToken });
    const sellerChats = await api.get('/api/chats', { token: sellerToken });
    const chat = sellerChats.body.chats.find((entry: any) => entry.id === chatId);
    expect(chat.unreadCount).toBe(1);
    expect(chat.post.id).toBe(postId);

    const ownPost = await api.post(`/api/market/posts/${postId}/chat`, {}, { token: sellerToken });
    expect(ownPost.status).toBe(400);
    expect(ownPost.body.error.code).toBe('CANNOT_CHAT_WITH_YOURSELF');

    // A second thread opened from a post, with no request either. The unique index on
    // request is sparse, so a chat without one must leave the field out entirely;
    // otherwise it holds the index's single null slot and this call fails with
    // DUPLICATE_KEY once any other post chat exists.
    const secondPost = await api.post(
      '/api/market/posts',
      { type: 'sale', phoneModelId: await catalogModel(api, adminToken, 'Samsung', 'Galaxy S24 FE'), brand: 'Samsung', model: 'Galaxy S24 FE', quantity: 1, price: 33000 },
      { token: sellerToken },
    );
    const secondChat = await api.post(`/api/market/posts/${secondPost.body.post.id}/chat`, {}, { token: otherToken });
    expect(secondChat.status).toBe(201);
    expect(secondChat.body.created).toBe(true);
    expect(secondChat.body.chat.id).not.toBe(chatId);
    expect(secondChat.body.chat.request).toEqual({ id: null });
  });
});
