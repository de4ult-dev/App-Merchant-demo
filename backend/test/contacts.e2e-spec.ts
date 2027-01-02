import { createHash } from 'crypto';

import { createBuyer, createMerchant, signInAsSuperAdmin, startServer, TestServer } from './helpers';

/** Finding merchants from the phone's address book, and writing to one of them. */
describe('Contacts (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let me: any;
  let friend: any;
  let buyer: any;

  // What the app computes: app/src/features/contacts/hash.ts.
  const hash = (normalized: string) => createHash('sha256').update(`souq-mobile-contacts-v1:${normalized}`).digest('hex');
  const match = (numbers: string[], token = me.accessToken) => api.post('/api/contacts/match', { hashes: numbers.map(hash) }, { token });
  const idOf = async (session: any) => (await api.get('/api/auth/me', { token: session.accessToken })).body.user.id;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const adminToken = (await signInAsSuperAdmin(api)).accessToken;
    me = await createMerchant(api, adminToken, { mobile: '+201170000001' });
    friend = await createMerchant(api, adminToken, { mobile: '+201170000002', shopNameAr: 'محل الصاحب' });
    buyer = await createBuyer(api, '+201170000003');
  });

  afterAll(async () => {
    await server.close();
  });

  it('finds the approved merchants among my numbers, and nobody else', async () => {
    const found = await match(['+201170000001', '+201170000002', '+201170000003', '+201170000009']);
    expect(found.body.contacts).toEqual([{ userId: await idOf(friend), hash: hash('+201170000002'), shopName: 'محل الصاحب' }]);
  });

  it('opens one chat per pair, and delivers what is written in it', async () => {
    const friendId = await idOf(friend);
    const first = await api.post(`/api/contacts/${friendId}/chat`, {}, { token: me.accessToken });
    expect(first.body.created).toBe(true);
    await api.post(`/api/chats/${first.body.chat.id}/messages`, { body: 'صباح الخير' }, { token: me.accessToken });

    const back = await api.post(`/api/contacts/${await idOf(me)}/chat`, {}, { token: friend.accessToken });
    expect(back.body).toMatchObject({ created: false, chat: { id: first.body.chat.id } });
    const list = await api.get('/api/chats', { token: friend.accessToken });
    expect(JSON.stringify(list.body)).toContain('صباح الخير');
  });

  it('refuses a chat with someone who is not an approved merchant', async () => {
    const refused = await api.post(`/api/contacts/${await idOf(buyer)}/chat`, {}, { token: me.accessToken });
    expect(refused.status).toBe(404);
  });

  it('takes a dozen syncs an hour, then asks to wait', async () => {
    for (let i = 0; i < 12; i += 1) expect((await match(['+201170000002'], friend.accessToken)).status).toBeLessThan(300);
    expect((await match(['+201170000002'], friend.accessToken)).status).toBe(429);
  });
});
