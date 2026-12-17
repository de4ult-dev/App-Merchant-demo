import { connectSocket, createMerchant, signInAsSuperAdmin, startServer, TestServer, waitForSession } from './helpers';

/** Screen 04's presence strip, from real open sockets. */
describe('Market room presence (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let merchantToken: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const adminToken = (await signInAsSuperAdmin(api)).accessToken;
    merchantToken = (await createMerchant(api, adminToken, { mobile: '+201220000001' })).accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it('counts a merchant as online while their socket is open', async () => {
    const before = await api.get('/api/groups/merchant/presence', { token: merchantToken });
    expect(before.status).toBe(200);
    expect(before.body.memberCount).toBeGreaterThanOrEqual(1);
    expect(before.body.youAreOnline).toBe(false);
    const baseline = before.body.onlineCount;

    const socket = await connectSocket(server.baseUrl, merchantToken);
    try {
      await waitForSession(socket);
      await wait(150);

      const online = await api.get('/api/groups/merchant/presence', { token: merchantToken });
      expect(online.body.onlineCount).toBe(baseline + 1);
      expect(online.body.youAreOnline).toBe(true);

      const overview = await api.get('/api/groups/merchant', { token: merchantToken });
      expect(overview.body.group.onlineCount).toBe(baseline + 1);
      expect(overview.body.group.memberCount).toBeGreaterThanOrEqual(1);
    } finally {
      socket.close();
    }

    await wait(300);
    const after = await api.get('/api/groups/merchant/presence', { token: merchantToken });
    expect(after.body.onlineCount).toBe(baseline);
    expect(after.body.youAreOnline).toBe(false);
  });

  it('does not count a socket that never authenticated', async () => {
    const before = await api.get('/api/groups/merchant/presence', { token: merchantToken });
    let rejected = false;
    try {
      const socket = await connectSocket(server.baseUrl, 'not-a-token');
      socket.close();
    } catch {
      rejected = true;
    }
    expect(rejected).toBe(true);
    const after = await api.get('/api/groups/merchant/presence', { token: merchantToken });
    expect(after.body.onlineCount).toBe(before.body.onlineCount);
  });
});
