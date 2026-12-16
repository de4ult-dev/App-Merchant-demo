import { TestServer, signIn, startServer } from './helpers';
import { SeedService } from '../src/seed/seed.service';

describe('Seed', () => {
  let server: TestServer;

  beforeAll(async () => {
    server = await startServer();
  });

  afterAll(async () => {
    await server.close();
  });

  it('builds the demo world and reports the ids the frontend needs', async () => {
    const seed = server.app.get(SeedService);
    const summary = await seed.run({ reset: true });

    expect(summary.ids.openRequest).toMatch(/^[a-f0-9]{24}$/);
    expect(summary.ids.closedRequest).toMatch(/^[a-f0-9]{24}$/);
    expect(summary.ids.chat).toMatch(/^[a-f0-9]{24}$/);
    expect(summary.merchants).toHaveLength(4);
    expect(summary.merchants.filter((merchant: any) => merchant.status === 'approved')).toHaveLength(2);
  });

  it('seeds accounts that really sign in and hold the right roles', async () => {
    const seed = server.app.get(SeedService);
    await seed.run({ reset: true });

    const merchant = await signIn(server.api, '+201000000001');
    const me = await server.api.get('/api/auth/me', { token: merchant.accessToken });
    expect(me.body.user.role).toBe('merchant');
    expect(me.body.user.merchantStatus).toBe('approved');
    expect(me.body.permissions.canTrade).toBe(true);

    const buyer = await signIn(server.api, '+201000000004');
    const buyerMe = await server.api.get('/api/auth/me', { token: buyer.accessToken });
    expect(buyerMe.body.permissions.canPostRequests).toBe(true);

    const reviewer = await signIn(server.api, '+201000000010');
    const reviewerMe = await server.api.get('/api/auth/me', { token: reviewer.accessToken });
    expect(reviewerMe.body.permissions.canReviewMerchants).toBe(true);
    expect(reviewerMe.body.permissions.canManagePrices).toBe(false);
  });

  it('shows the seeded anonymous offers and the closed deal with its chat', async () => {
    const seed = server.app.get(SeedService);
    const summary = await seed.run({ reset: true });
    const buyer = await signIn(server.api, '+201000000004');

    const offers = await server.api.get(`/api/requests/${summary.ids.openRequest}/offers`, {
      token: buyer.accessToken,
    });
    expect(offers.body.count).toBe(2);
    expect(offers.body.offers.map((offer: any) => offer.merchantAlias)).toEqual([
      'Merchant #2',
      'Merchant #1',
    ]);
    expect(offers.body.offers.every((offer: any) => offer.merchant === undefined)).toBe(true);

    const detail = await server.api.get(`/api/requests/${summary.ids.closedRequest}`, {
      token: buyer.accessToken,
    });
    expect(detail.body.request.status).toBe('closed');
    expect(detail.body.request.winningOfferDetail.merchant.name).toBe('Karim Hassan');
    expect(detail.body.request.winningOfferDetail.merchant.shopNameAr).toBe('موبايلات كريم');

    const history = await server.api.get(`/api/chats/${summary.ids.chat}/messages`, {
      token: buyer.accessToken,
    });
    expect(history.body.count).toBe(4);
    const image = history.body.messages.find((message: any) => message.attachments.length > 0);
    expect(image.attachments[0].mimeType).toBe('image/webp');
    expect(image.attachments[0].url).toContain('/api/files/chat/');
  });

  it('runs twice without duplicating anything', async () => {
    const seed = server.app.get(SeedService);
    const first = await seed.run({ reset: true });
    const second = await seed.run({});

    expect(second.ids.openRequest).toBe(first.ids.openRequest);
    expect(second.ids.closedRequest).toBe(first.ids.closedRequest);

    const buyer = await signIn(server.api, '+201000000004');
    const mine = await server.api.get('/api/requests/mine', { token: buyer.accessToken });
    expect(mine.body.count).toBe(2);

    const chat = await server.api.get(`/api/chats/${second.ids.chat}/messages`, {
      token: buyer.accessToken,
    });
    expect(chat.body.count).toBe(4);
  });
});
