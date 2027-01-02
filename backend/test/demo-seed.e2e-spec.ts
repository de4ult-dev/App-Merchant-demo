import { signIn, signInAsSuperAdmin, startServer, TestServer } from './helpers';
import { DemoMarketService } from '../src/seed/demo/demo-market.service';
import { DemoSeedService, DemoSeedSummary } from '../src/seed/demo/demo-seed.service';

/**
 * The rich demo seed: a whole market of rows, written once, and every screen the design
 * has something to show. The second run is the point of the spec: the same rows, not
 * twice as many.
 */
describe('The rich demo seed (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let seed: DemoSeedService;
  let first: DemoSeedSummary;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    seed = server.app.get(DemoSeedService);
    first = await seed.run();
    await server.app.get(DemoMarketService).run();
  }, 60000);

  afterAll(async () => {
    await server.close();
  });

  it('fills every screen with data', () => {
    const rows = first.created;
    expect(rows.phoneModels).toBeGreaterThanOrEqual(20);
    expect(rows.distributorPrices).toBeGreaterThanOrEqual(200);
    expect(rows.priceHistory).toBeGreaterThanOrEqual(20);
    expect(rows.merchantProfiles).toBeGreaterThanOrEqual(10);
    expect(rows.phoneRequests).toBeGreaterThanOrEqual(6);
    expect(rows.offers).toBeGreaterThanOrEqual(12);
    expect(rows.chats).toBeGreaterThanOrEqual(2);
    expect(rows.messages).toBeGreaterThanOrEqual(6);
    expect(rows.marketPosts).toBeGreaterThanOrEqual(8);
    expect(rows.announcements).toBeGreaterThanOrEqual(4);
    expect(rows.savedItems).toBeGreaterThanOrEqual(4);
    expect(rows.modelFollows).toBeGreaterThanOrEqual(5);
    expect(rows.brandFollows).toBeGreaterThanOrEqual(2);
    expect(rows.notifications).toBeGreaterThanOrEqual(8);
    expect(rows.supportMessages).toBeGreaterThanOrEqual(6);
    expect(rows.groupMessages).toBeGreaterThanOrEqual(4);
    expect(rows.legalAcceptances).toBeGreaterThanOrEqual(4);

    const roles = first.accounts.map((account) => account.role);
    expect(roles.some((role) => role.startsWith('super_admin'))).toBe(true);
    expect(roles.some((role) => role.startsWith('admin'))).toBe(true);
    expect(roles.some((role) => role === 'distributor')).toBe(true);
    expect(roles.filter((role) => role === 'merchant').length).toBeGreaterThanOrEqual(10);
    expect(roles.filter((role) => role === 'buyer').length).toBeGreaterThanOrEqual(4);
  });

  it('runs a second time without doubling a single row', async () => {
    const second = await seed.run();
    expect(second.created).toEqual(first.created);

    const third = await seed.run();
    expect(third.created).toEqual(first.created);
  }, 60000);

  it('gives the merchant a market with a real range, and moves today', async () => {
    const session = await signIn(api, '+201500000021');
    const prices = await api.get('/api/market-prices?limit=50', { token: session.accessToken });
    expect(prices.status).toBe(200);
    expect(prices.body.prices.length).toBeGreaterThanOrEqual(20);

    // A card shows the brand and the model together, so a model name that repeats its
    // brand reads twice ("Honor Honor X8b").
    const repeatedBrand = prices.body.prices.filter((row: any) =>
      row.phoneModel.model.startsWith(row.phoneModel.brand),
    );
    expect(repeatedBrand).toEqual([]);

    const withRange = prices.body.prices.filter(
      (row: any) => row.lowestSellingPrice !== null && row.highestSellingPrice > row.lowestSellingPrice,
    );
    expect(withRange.length).toBeGreaterThanOrEqual(5);
    const withVariants = prices.body.prices.find((row: any) => row.variants.length > 1);
    expect(withVariants).toBeTruthy();

    const changes = await api.get('/api/market-prices/changes/today', { token: session.accessToken });
    expect(changes.body.changed).toBeGreaterThan(0);
    expect(changes.body.changes[0].delta).not.toBe(0);
    // The demo moves every variant of a model it moves, so the day's list holds only real
    // moves and the header count is the number of rows under it.
    expect(changes.body.changes.filter((row: any) => row.delta === 0)).toEqual([]);
  });

  it('shows the picked deal with its pictures and its voice note', async () => {
    const session = await signIn(api, '+201500000022');
    const chats = await api.get('/api/chats', { token: session.accessToken });
    expect(chats.body.chats.length).toBeGreaterThanOrEqual(1);

    const deals = chats.body.chats.filter((chat: any) => chat.request);
    const threads = await Promise.all(deals.map((deal: any) => api.get(`/api/chats/${deal.id}/messages`, { token: session.accessToken })));
    expect(threads.every((thread) => thread.status === 200)).toBe(true);
    const attachments = threads.flatMap((thread) => thread.body.messages).flatMap((message: any) => message.attachments);
    const kinds = attachments.map((attachment: any) => attachment.kind);
    expect(kinds).toContain('image');
    expect(kinds).toContain('audio');

    const audio = attachments.find((attachment: any) => attachment.kind === 'audio');
    const file = await api.getRaw(new URL(audio.url).pathname, { token: session.accessToken });
    expect(file.status).toBe(200);
    expect(file.contentType).toContain('audio/');
    expect(file.body.length).toBeGreaterThan(1000);
  });

  it('gives the merchant follows, saved items, notifications and a support thread', async () => {
    const session = await signIn(api, '+201500000021');

    const following = await api.get('/api/following', { token: session.accessToken });
    expect(following.body.models.length).toBeGreaterThanOrEqual(3);
    expect(following.body.brands.length).toBeGreaterThanOrEqual(1);

    const saved = await api.get('/api/saved', { token: session.accessToken });
    expect(saved.body.total).toBeGreaterThanOrEqual(3);
    expect(saved.body.counts.offer).toBeGreaterThanOrEqual(1);
    expect(saved.body.counts.announcement).toBeGreaterThanOrEqual(1);

    const notifications = await api.get('/api/notifications?limit=50', { token: session.accessToken });
    const types = notifications.body.items.map((item: any) => item.type);
    expect(types).toContain('daily_digest');
    expect(types).toContain('price_change');
    expect(notifications.body.unread.all).toBeGreaterThanOrEqual(1);

    const support = await api.get('/api/support/messages', { token: session.accessToken });
    expect(support.body.messages.length).toBeGreaterThanOrEqual(3);
    expect(support.body.messages.some((message: any) => message.from === 'support')).toBe(true);
  });

  it('adds a busy market once, over what is already there', async () => {
    const session = await signIn(api, '+201500000021');
    const read = async () => {
      const [posts, room, chats, phones] = await Promise.all([
        api.get('/api/market/posts?status=open&limit=50', { token: session.accessToken }),
        api.get('/api/groups/merchant/messages?limit=50', { token: session.accessToken }),
        api.get('/api/chats', { token: session.accessToken }),
        api.get('/api/phone-models?limit=50', { token: session.accessToken }),
      ]);
      return { posts: posts.body.posts, room: room.body.messages, chats: chats.body.chats, phones: phones.body.total };
    };
    const before = await read();
    expect(before.posts.length).toBeGreaterThanOrEqual(40);
    expect(before.posts.some((post: any) => post.price === null)).toBe(true);
    expect(before.posts.every((post: any) => new Date(post.createdAt).getTime() <= Date.now())).toBe(true);
    expect(before.room.length).toBeGreaterThanOrEqual(40);
    expect(before.room.some((message: any) => message.replyTo)).toBe(true);
    expect(before.chats.length).toBeGreaterThanOrEqual(7);
    expect(before.chats.some((chat: any) => chat.unreadCount === 1)).toBe(true);
    expect(before.chats.some((chat: any) => chat.unreadCount === 0)).toBe(true);
    expect(before.phones).toBeGreaterThanOrEqual(45);

    const hamza = await api.get(`/api/phone-models?q=${encodeURIComponent('أيفون 17')}`, { token: session.accessToken });
    expect(hamza.body.total).toBe(3);

    await server.app.get(DemoMarketService).run();
    const after = await read();
    expect(after.posts.map((post: any) => [post.id, post.createdAt])).toEqual(before.posts.map((post: any) => [post.id, post.createdAt]));
    expect(after.room.length).toBe(before.room.length);
    expect(after.chats.length).toBe(before.chats.length);
    expect(after.phones).toBe(before.phones);
  }, 60000);

  it('gives the buyer their requests and the offers on them', async () => {
    const session = await signIn(api, '+201500000041');
    const mine = await api.get('/api/requests/mine', { token: session.accessToken });
    expect(mine.body.requests.length).toBeGreaterThanOrEqual(2);

    const open = mine.body.requests.find((request: any) => request.status === 'open');
    expect(open).toBeTruthy();
    const offers = await api.get(`/api/requests/${open.id}/offers`, { token: session.accessToken });
    expect(offers.body.offers.length).toBeGreaterThanOrEqual(2);
    expect(offers.body.offers[0].merchant).toBeUndefined();
  });

  it('fills the market room, the feed and the admin side', async () => {
    const merchant = await signIn(api, '+201500000022');

    const feed = await api.get('/api/market/posts', { token: merchant.accessToken });
    expect(feed.body.posts.length).toBeGreaterThanOrEqual(5);

    const room = await api.get('/api/groups/merchant/messages', { token: merchant.accessToken });
    expect(room.body.messages.length).toBeGreaterThanOrEqual(4);
    expect(
      room.body.messages.some((message: any) =>
        message.attachments.some((attachment: any) => attachment.kind === 'audio'),
      ),
    ).toBe(true);

    const announcements = await api.get('/api/feed', { token: merchant.accessToken });
    const categories = new Set(announcements.body.announcements.map((item: any) => item.category));
    expect(categories.size).toBe(4);
    expect(announcements.body.announcements[0].coverUrl).toBeTruthy();

    const admin = await signInAsSuperAdmin(api);
    const threads = await api.get('/api/admin/support', { token: admin.accessToken });
    expect(threads.body.threads.length).toBeGreaterThanOrEqual(3);

    const reviews = await api.get('/api/admin/merchants?status=under_review', { token: admin.accessToken });
    expect(reviews.body.merchants.length).toBeGreaterThanOrEqual(2);
  });
});
