import {
  ApiClient,
  TestServer,
  connectSocket,
  createAdmin,
  createMerchant,
  signIn,
  signInAsSuperAdmin,
  startServer,
  waitForEvent,
  waitForSession,
} from './helpers';
import { DigestService } from '../src/digest/digest.service';

/**
 * The morning summary, screen 28: "ملخص الصبح (كل يوم 9:00)". One notification per
 * merchant, saying what happened to the prices of what they follow, sent once a day.
 */
describe('The morning digest (e2e)', () => {
  let server: TestServer;
  let api: ApiClient;
  let digest: DigestService;
  let modelA: string;
  let modelB: string;

  let follower: { accessToken: string };
  let brandFollower: { accessToken: string };
  let noFollows: { accessToken: string };
  let optedOut: { accessToken: string };
  let reviewToken: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    digest = server.app.get(DigestService);

    const superAdmin = await signInAsSuperAdmin(api);
    const pricesToken = (await createAdmin(api, superAdmin.accessToken, '+201000000960', ['prices']))
      .accessToken;
    reviewToken = (
      await createAdmin(api, superAdmin.accessToken, '+201000000961', ['merchant_reviews'])
    ).accessToken;

    await api.post(
      '/api/admin/distributors',
      { mobile: '+201000000962', companyName: 'الموزع الرئيسي' },
      { token: superAdmin.accessToken },
    );
    const distributor = await signIn(api, '+201000000962');

    const apple = await api.post(
      '/api/admin/phone-models',
      { brand: 'Apple', model: 'iPhone 15 Pro' },
      { token: pricesToken },
    );
    modelA = apple.body.phoneModel.id;
    const samsung = await api.post(
      '/api/admin/phone-models',
      { brand: 'Samsung', model: 'Galaxy A55' },
      { token: pricesToken },
    );
    modelB = samsung.body.phoneModel.id;

    follower = await createMerchant(api, reviewToken, { mobile: '+201000000963', shopNameAr: 'محل أ' });
    brandFollower = await createMerchant(api, reviewToken, { mobile: '+201000000964', shopNameAr: 'محل ب' });
    noFollows = await createMerchant(api, reviewToken, { mobile: '+201000000965', shopNameAr: 'محل ج' });
    optedOut = await createMerchant(api, reviewToken, { mobile: '+201000000966', shopNameAr: 'محل د' });

    await api.put(`/api/following/models/${modelA}`, {}, { token: follower.accessToken });
    await api.put('/api/following/brands/Samsung', {}, { token: brandFollower.accessToken });
    await api.put(`/api/following/models/${modelA}`, {}, { token: optedOut.accessToken });
    const off = await api.patch(
      '/api/merchants/me/settings',
      { notifications: { dailyDigest: false } },
      { token: optedOut.accessToken },
    );
    expect(off.status).toBe(200);

    // Two real moves: the Apple model down 1,000 and the Samsung model up 1,000.
    for (const price of [50000, 49000]) {
      await api.put(
        `/api/distributor/selling-prices/${modelA}`,
        { sellingPrice: price },
        { token: distributor.accessToken },
      );
    }
    for (const price of [20000, 21000]) {
      await api.put(
        `/api/distributor/selling-prices/${modelB}`,
        { sellingPrice: price },
        { token: distributor.accessToken },
      );
    }
  });

  afterAll(async () => {
    await server.close();
  });

  it('sends one summary per merchant who follows something that moved', async () => {
    const result = (await digest.run(new Date())) as any;
    expect(result.changed).toBe(2);
    expect(result.sent).toBe(2);

    const list = await api.get('/api/notifications', {
      token: follower.accessToken,
      query: { limit: 50 },
    });
    const summaries = list.body.items.filter((item: any) => item.type === 'daily_digest');
    expect(summaries.length).toBe(1);
    const summary = summaries[0];
    expect(summary.category).toBe('prices');
    expect(summary.title).toContain('ملخص الصبح');
    expect(summary.body).toContain('نزل');
    expect(summary.data.movers[0].phoneModelId).toBe(modelA);
    expect(summary.data.movers[0].delta).toBe(-1000);
    expect(summary.data.movers[0].currentPrice).toBe(49000);
  });

  it('counts a brand follow, so a model the merchant never named still arrives', async () => {
    const list = await api.get('/api/notifications', {
      token: brandFollower.accessToken,
      query: { limit: 50 },
    });
    const summaries = list.body.items.filter((item: any) => item.type === 'daily_digest');
    expect(summaries.length).toBe(1);
    expect(summaries[0].data.movers[0].phoneModelId).toBe(modelB);
    expect(summaries[0].data.movers[0].delta).toBe(1000);
    expect(summaries[0].body).toContain('طلع');
  });

  it('says nothing to a merchant with no follows, and nothing when the switch is off', async () => {
    for (const person of [noFollows, optedOut]) {
      const list = await api.get('/api/notifications', {
        token: person.accessToken,
        query: { limit: 50 },
      });
      const summaries = list.body.items.filter((item: any) => item.type === 'daily_digest');
      expect(summaries.length).toBe(0);
    }
  });

  it('never sends a second one on the same day', async () => {
    const again = (await digest.run(new Date())) as any;
    expect(again.sent).toBe(0);

    const list = await api.get('/api/notifications', {
      token: follower.accessToken,
      query: { limit: 50 },
    });
    expect(list.body.items.filter((item: any) => item.type === 'daily_digest').length).toBe(1);
  });

  it('only runs inside its own hour', async () => {
    const early = (await digest.tick(new Date('2026-01-15T06:00:00Z'))) as any; // 08:00 in Cairo
    expect(early.skipped).toBe('outside the hour');

    const onTime = (await digest.tick(new Date('2026-01-15T07:00:00Z'))) as any; // 09:00 in Cairo
    expect(onTime.skipped).toBeUndefined();
    expect(onTime.date).toBe('2026-01-15');
  });

  it('still reaches a merchant who silenced the price alerts, because it has its own switch', async () => {
    const quietPrices = await createMerchant(api, reviewToken, {
      mobile: '+201000000967',
      shopNameAr: 'محل هـ',
    });
    await api.patch(
      '/api/merchants/me/settings',
      { notifications: { prices: false, directMessages: false, announcements: false } },
      { token: quietPrices.accessToken },
    );
    await api.put(`/api/following/models/${modelA}`, {}, { token: quietPrices.accessToken });

    const socket = await connectSocket(server.baseUrl, quietPrices.accessToken);
    await waitForSession(socket);
    const heard = waitForEvent(
      socket,
      'notification:new',
      (payload: any) => payload?.notification?.type === 'daily_digest',
      8000,
    );
    const result = (await digest.run(new Date())) as any;
    let payload: any = null;
    try {
      payload = await heard;
    } finally {
      socket.close();
    }

    expect(result.sent).toBe(1);
    expect(payload.notification.title).toContain('ملخص الصبح');
  });

  it('stays quiet when nothing moved', async () => {
    const empty = (await digest.run(new Date('2027-06-01T07:00:00Z'))) as any;
    expect(empty.changed).toBe(0);
    expect(empty.sent).toBe(0);
  });
});
