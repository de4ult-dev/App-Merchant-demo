import { ApiClient, TestServer, createMerchant, signInAsSuperAdmin, startServer } from './helpers';

/**
 * The data that broke the dashboard: a support message written before 0006, so the document in
 * the collection has no attachments, no replyTo and none of the delete fields. The API has to
 * hand those back with their defaults - an empty list and an explicit null - instead of leaving
 * the keys out, because the screens read them without asking whether they are there.
 */
describe('A support message from before attachments, quotes and the delete marker', () => {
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

  async function threadWithOldMessage() {
    const merchant = await createMerchant(api, adminToken, {
      mobile: '+20100000301',
      contactName: 'منى سيد',
    });
    const written = await api.post(
      '/api/support/messages',
      { body: 'سؤال جديد بعد التحديث' },
      { token: merchant.accessToken },
    );
    expect(written.status).toBe(201);

    // The merchant's own id, from the row the API just wrote.
    const newest = await server.connection
      .collection('support_messages')
      .findOne({ body: 'سؤال جديد بعد التحديث' });
    expect(newest).not.toBeNull();
    const userId = newest!.user;

    // The old shape, exactly as the collection looked before 0006: no attachments, no replyTo,
    // no deletedForEveryone, no deletedAt, no chatMessage, no author.
    await server.connection.collection('support_messages').insertOne({
      user: userId,
      from: 'merchant',
      body: 'رسالة قديمة قبل المرفقات',
      createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    });

    return { merchant, userId: String(userId) };
  }

  it('reads back with an empty attachment list, a null quote and deleted false', async () => {
    const { userId } = await threadWithOldMessage();

    const thread = await api.get(`/api/admin/support/${userId}`, { token: adminToken });
    expect(thread.status).toBe(200);

    const old = thread.body.messages.find((m: any) => m.body === 'رسالة قديمة قبل المرفقات');
    expect(old).toBeDefined();
    // Present, not omitted: the dashboard maps it without a guard of its own.
    expect('attachments' in old).toBe(true);
    expect(old.attachments).toEqual([]);
    expect('replyTo' in old).toBe(true);
    expect(old.replyTo).toBeNull();
    expect(old.deleted).toBe(false);
    expect(old.deletedAt).toBeNull();
    expect(typeof old.createdAt).not.toBe('undefined');
  });

  it('keeps the inbox row and the merchant side readable', async () => {
    const { merchant, userId } = await threadWithOldMessage();

    const inbox = await api.get('/api/admin/support', { token: adminToken });
    expect(inbox.status).toBe(200);
    const row = inbox.body.threads.find((t: any) => t.userId === userId);
    expect(row).toBeDefined();
    expect(typeof row.lastMessage).toBe('string');
    expect('logo' in row).toBe(true);

    const mine = await api.get('/api/support/messages', { token: merchant.accessToken });
    expect(mine.status).toBe(200);
    for (const message of mine.body.messages) {
      expect(Array.isArray(message.attachments)).toBe(true);
      expect(message.replyTo === null || typeof message.replyTo === 'object').toBe(true);
      expect(typeof message.deleted).toBe('boolean');
    }
  });
});
