import { createVerify, generateKeyPairSync } from 'crypto';

import { catalogModel, createMerchant, signInAsSuperAdmin, startServer, TestServer } from './helpers';

/** What a phone with the app closed is sent. Google is stood in for; everything else is real. */
describe('Push notifications (e2e)', () => {
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const realFetch = global.fetch;
  const sent: any[] = [];
  let granted = 0;
  let answers: Record<string, () => Response> = {};

  let server: TestServer;
  let api: TestServer['api'];
  let seller: any;
  let other: any;
  let modelId: string;

  const until = async (done: () => boolean, ms = 4000) => {
    for (const end = Date.now() + ms; Date.now() < end && !done(); ) await new Promise((resolve) => setTimeout(resolve, 20));
  };
  const register = async (merchant: any, pushToken: string) => {
    const { body } = await api.get('/api/auth/devices', { token: merchant.accessToken });
    return api.patch(`/api/auth/devices/${body.devices[0].deviceId}`, { pushToken }, { token: merchant.accessToken });
  };
  const offer = () => api.post('/api/market/posts', { type: 'sale', phoneModelId: modelId, price: 24600 }, { token: seller.accessToken });
  const hasToken = async (merchant: any) => (await api.get('/api/auth/devices', { token: merchant.accessToken })).body.devices[0].hasPushToken;

  beforeAll(async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
      project_id: 'souq-test',
      client_email: 'push@souq-test.test',
      private_key: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }),
    });
    global.fetch = (async (input: any, init: any) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        const [head, claim, signature] = String(init.body.get('assertion')).split('.');
        const genuine = createVerify('RSA-SHA256').update(`${head}.${claim}`).verify(keys.publicKey, signature, 'base64url');
        granted += 1;
        return genuine ? Response.json({ access_token: 'google-token', expires_in: 3600 }) : new Response('', { status: 400 });
      }
      if (url.startsWith('https://fcm.googleapis.com/')) {
        const { message } = JSON.parse(init.body);
        sent.push({ url, auth: init.headers.authorization, ...message });
        return answers[message.token]?.() ?? Response.json({ name: 'ok' });
      }
      return realFetch(input, init);
    }) as typeof fetch;

    server = await startServer();
    api = server.api;
    const adminToken = (await signInAsSuperAdmin(api)).accessToken;
    seller = await createMerchant(api, adminToken, { mobile: '+201180000001' });
    other = await createMerchant(api, adminToken, { mobile: '+201180000002' });
    modelId = await catalogModel(api, adminToken, 'Samsung', 'Galaxy A55');
  });

  beforeEach(() => {
    sent.length = 0;
    answers = {};
  });

  afterAll(async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT;
    global.fetch = realFetch;
    await server.close();
  });

  it('reaches a phone that has no socket open, on the important channel, and tells the app it does', async () => {
    expect((await register(other, 'phone-other')).body.push).toBe(true);
    await register(seller, 'phone-seller');
    const posted = await offer();
    await until(() => sent.length > 0);

    expect(sent.map((message) => message.token)).toEqual(['phone-other']);
    const [message] = sent;
    expect(message.url).toContain('/projects/souq-test/');
    expect(message.auth).toBe('Bearer google-token');
    expect(message.android.priority).toBe('HIGH');
    expect(message.notification).toBeUndefined();
    expect(message.data).toMatchObject({ channelId: 'important-v2', title: expect.stringContaining('Galaxy A55'), message: expect.stringContaining('24,600') });
    expect(Object.values(message.data).every((value) => typeof value === 'string')).toBe(true);
    const tap = JSON.parse(message.data.body);
    expect(tap).toMatchObject({ type: 'market_post', postId: posted.body.post.id, notificationId: message.data.tag });
  });

  it('uses the ordinary channel for room talk, and one Google token for many pushes', async () => {
    await api.patch('/api/merchants/me/settings', { notifications: { allMarketMessages: true } }, { token: other.accessToken });
    await api.post('/api/groups/merchant/messages', { body: 'صباح الخير' }, { token: seller.accessToken });
    await until(() => sent.length > 0);
    expect(sent[0].data).toMatchObject({ channelId: 'ordinary-v2', message: expect.stringContaining('صباح الخير') });
    expect(granted).toBe(1);
  });

  it('tries again once when Firebase is busy', async () => {
    let calls = 0;
    answers['phone-other'] = () => (++calls === 1 ? new Response('busy', { status: 503 }) : Response.json({ name: 'ok' }));
    await offer();
    await until(() => calls === 2);
    expect(calls).toBe(2);
  });

  it('forgets a phone the app was removed from', async () => {
    answers['phone-other'] = () => Response.json({ error: { details: [{ errorCode: 'UNREGISTERED' }] } }, { status: 404 });
    await offer();
    await until(() => sent.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await hasToken(other)).toBe(false);
  });

  it('moves a phone to whoever signed in on it last, and stops when he signs out', async () => {
    await register(seller, 'shared-phone');
    await register(other, 'shared-phone');
    expect(await hasToken(seller)).toBe(false);

    await api.post('/api/auth/logout', { refreshToken: other.refreshToken }, { token: other.accessToken });
    await offer();
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(sent).toHaveLength(0);
  });
});
