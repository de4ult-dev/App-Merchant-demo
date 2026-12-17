import { createMerchant, signInAsSuperAdmin, startServer, TestServer } from './helpers';

/** Screen 29's acceptance record and screen 16's stepper. */
describe('Market rules and review steps (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let adminToken: string;
  let merchantToken: string;
  let pendingToken: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;
    merchantToken = (await createMerchant(api, adminToken, { mobile: '+201180000001' })).accessToken;
    pendingToken = (await createMerchant(api, adminToken, { mobile: '+201180000002', approve: false })).accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  it('records the acceptance once and answers it back', async () => {
    const before = await api.get('/api/legal/market-rules', { token: merchantToken });
    expect(before.status).toBe(200);
    expect(before.body.document).toBe('market_rules');
    expect(before.body.version).toBe('1.0.0');
    expect(before.body.accepted).toBe(false);

    const accepted = await api.post('/api/legal/market-rules/accept', {}, { token: merchantToken });
    expect(accepted.status).toBe(201);
    expect(accepted.body.accepted).toBe(true);

    const after = await api.get('/api/legal/market-rules', { token: merchantToken });
    expect(after.body.accepted).toBe(true);
    expect(after.body.acceptedVersion).toBe('1.0.0');
    expect(after.body.acceptedAt).toBeTruthy();

    const again = await api.post('/api/legal/market-rules/accept', {}, { token: merchantToken });
    expect(again.status).toBe(201);
  });

  it('draws the review steps from the merchant status', async () => {
    const approved = await api.get('/api/merchants/me', { token: merchantToken });
    expect(approved.status).toBe(200);
    expect(approved.body.steps).toEqual({
      mobileVerified: 'done',
      applicationReceived: 'done',
      registryReview: 'done',
      marketAccess: 'open',
    });

    const pending = await api.get('/api/merchants/me', { token: pendingToken });
    expect(pending.body.steps).toEqual({
      mobileVerified: 'done',
      applicationReceived: 'done',
      registryReview: 'in_progress',
      marketAccess: 'locked',
    });
  });
});
