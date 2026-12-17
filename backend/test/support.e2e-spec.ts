import { createMerchant, signInAsSuperAdmin, startServer, TestServer } from './helpers';

/** Screen 30: the merchant writes to the platform, the platform answers. */
describe('Support thread (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let adminToken: string;
  let merchantToken: string;
  let merchantUserId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;
    const merchant = await createMerchant(api, adminToken, { mobile: '+201200000001', shopNameAr: 'محمد للموبايلات' });
    merchantToken = merchant.accessToken;
    const me = await api.get('/api/auth/me', { token: merchantToken });
    merchantUserId = me.body.user?.id ?? me.body.id;
  });

  afterAll(async () => {
    await server.close();
  });

  it('takes a message from the merchant and shows it back', async () => {
    const empty = await api.post('/api/support/messages', { body: '' }, { token: merchantToken });
    expect(empty.status).toBe(400);

    const sent = await api.post('/api/support/messages', { body: 'مش لاقي عرضي في السوق' }, { token: merchantToken });
    expect(sent.status).toBe(201);
    expect(sent.body.message.from).toBe('merchant');

    const mine = await api.get('/api/support/messages', { token: merchantToken });
    expect(mine.status).toBe(200);
    expect(mine.body.count).toBe(1);
    expect(mine.body.messages[0].body).toContain('مش لاقي عرضي');
  });

  it('puts it in the admin inbox and lets the admin answer', async () => {
    const inbox = await api.get('/api/admin/support', { token: adminToken });
    expect(inbox.status).toBe(200);
    expect(inbox.body.count).toBe(1);
    const thread = inbox.body.threads[0];
    expect(thread.userId).toBe(merchantUserId);
    expect(thread.lastFrom).toBe('merchant');
    expect(thread.messageCount).toBe(1);

    const one = await api.get(`/api/admin/support/${merchantUserId}`, { token: adminToken });
    expect(one.body.count).toBe(1);

    const reply = await api.post(
      `/api/admin/support/${merchantUserId}/reply`,
      { body: 'العرض محتاج مراجعة، هيتفتح بكرة' },
      { token: adminToken },
    );
    expect(reply.status).toBe(201);
    expect(reply.body.message.from).toBe('support');

    const after = await api.get('/api/support/messages', { token: merchantToken });
    expect(after.body.count).toBe(2);
    expect(after.body.messages[1].from).toBe('support');

    const notifications = await api.get('/api/notifications', { token: merchantToken });
    const support = notifications.body.items.find((item: any) => item.title === 'الدعم رد عليك');
    expect(support).toBeTruthy();
  });

  it('keeps a merchant out of the admin inbox', async () => {
    const denied = await api.get('/api/admin/support', { token: merchantToken });
    expect(denied.status).toBe(403);
  });
});
