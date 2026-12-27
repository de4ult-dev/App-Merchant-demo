import { ApiClient, TestServer, createMerchant, signInAsSuperAdmin, startServer } from './helpers';

/**
 * The merchant can reach the support thread from two screens: the support screen, and the support
 * conversation that shows up in his messages list like any other chat. The second one writes
 * through the chat endpoints, so the words have to land in the support thread too - otherwise the
 * desk never sees them and the conversation only grows on the merchant's side.
 */
describe('The merchant writing in the support chat from his messages list', () => {
  let server: TestServer;
  let api: ApiClient;
  let adminToken: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    adminToken = (await signInAsSuperAdmin(api)).accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  it('puts a second and third message in the support thread, not only in the chat', async () => {
    const merchant = await createMerchant(api, adminToken, {
      mobile: '+20100000311',
      contactName: 'كريم فتحي',
    });

    // One message through the support screen, which is what creates the thread and its chat.
    const first = await api.post('/api/support/messages', { body: 'سؤال من شاشة الدعم' }, { token: merchant.accessToken });
    expect(first.status).toBe(201);

    const chats = await api.get('/api/chats', { token: merchant.accessToken });
    const supportChat = chats.body.chats.find((chat: any) => chat.kind === 'support');
    expect(supportChat).toBeDefined();

    // Then two in a row from the chat itself, the way the app sends them.
    for (const body of ['من شاشة المحادثة أولى', 'من شاشة المحادثة تانية']) {
      const sent = await api.post(`/api/chats/${supportChat.id}/messages`, { body }, { token: merchant.accessToken });
      expect(sent.status).toBe(201);
    }

    const thread = await api.get('/api/support/messages', { token: merchant.accessToken });
    const bodies = thread.body.messages.map((message: any) => message.body);
    expect(bodies).toContain('من شاشة المحادثة أولى');
    expect(bodies).toContain('من شاشة المحادثة تانية');
    // In order, and both after the first one.
    expect(bodies.slice(-2)).toEqual(['من شاشة المحادثة أولى', 'من شاشة المحادثة تانية']);

    // The desk reads the same thread, with the newest words on the inbox row.
    const userId = String(
      (await server.connection.collection('support_messages').findOne({ body: 'من شاشة المحادثة تانية' }))!.user,
    );
    const adminThread = await api.get(`/api/admin/support/${userId}`, { token: adminToken });
    expect(adminThread.status).toBe(200);
    expect(adminThread.body.messages.map((message: any) => message.body)).toContain('من شاشة المحادثة تانية');

    const inbox = await api.get('/api/admin/support', { token: adminToken });
    const row = inbox.body.threads.find((item: any) => item.userId === userId);
    expect(row).toBeDefined();
    expect(row.lastMessage).toBe('من شاشة المحادثة تانية');
    expect(row.lastFrom).toBe('merchant');
  });
});
