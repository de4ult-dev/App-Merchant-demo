import { connectSocket, createBuyer, createMerchant, signInAsSuperAdmin, startServer, TestServer, waitForSession } from './helpers';

/**
 * Per-chat unread counts, screen 06: a badge per chat and a total for the tab, cleared
 * by opening the chat. Real HTTP, real database.
 */
describe('Chat unread counts (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let buyerToken: string;
  let sellerToken: string;
  let outsiderToken: string;
  let chatId: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const adminToken = (await signInAsSuperAdmin(api)).accessToken;

    const buyer = await createBuyer(api, '+201150000001');
    buyerToken = buyer.accessToken;
    const seller = await createMerchant(api, adminToken, { mobile: '+201150000002' });
    sellerToken = seller.accessToken;
    outsiderToken = (await createBuyer(api, '+201150000003')).accessToken;

    const request = await api.post('/api/requests', { brand: 'Samsung', model: 'Galaxy A55' }, { token: buyerToken });
    const requestId = request.body.request.id;
    const offer = await api.post(`/api/requests/${requestId}/offers`, { price: 24000 }, { token: sellerToken });
    const picked = await api.post(`/api/requests/${requestId}/pick`, { offerId: offer.body.offer.id }, { token: buyerToken });
    chatId = picked.body.chat?.id ?? picked.body.chat?._id ?? picked.body.chat;
    expect(chatId).toBeTruthy();
  });

  afterAll(async () => {
    await server.close();
  });

  it('counts the messages the other side sent, per chat and in total', async () => {
    await api.post(`/api/chats/${chatId}/messages`, { body: 'تمام، موجود؟' }, { token: buyerToken });
    await api.post(`/api/chats/${chatId}/messages`, { body: 'وبكام؟' }, { token: buyerToken });

    const sellerList = await api.get('/api/chats', { token: sellerToken });
    expect(sellerList.status).toBe(200);
    const chat = sellerList.body.chats.find((entry: any) => entry.id === chatId);
    expect(chat.unreadCount).toBe(2);
    expect(sellerList.body.unreadTotal).toBe(2);

    // My own messages never count for me.
    const buyerList = await api.get('/api/chats', { token: buyerToken });
    const own = buyerList.body.chats.find((entry: any) => entry.id === chatId);
    expect(own.unreadCount).toBe(0);
    expect(buyerList.body.unreadTotal).toBe(0);
  });

  it('clears the badge when the chat is marked read', async () => {
    const marked = await api.post(`/api/chats/${chatId}/read`, {}, { token: sellerToken });
    expect(marked.status).toBe(201);
    expect(marked.body.unreadCount).toBe(0);

    const sellerList = await api.get('/api/chats', { token: sellerToken });
    const chat = sellerList.body.chats.find((entry: any) => entry.id === chatId);
    expect(chat.unreadCount).toBe(0);
    expect(sellerList.body.unreadTotal).toBe(0);

    // Marking again is safe.
    const again = await api.post(`/api/chats/${chatId}/read`, {}, { token: sellerToken });
    expect(again.status).toBe(201);
  });

  it('counts only what arrives after the read mark', async () => {
    await api.post(`/api/chats/${chatId}/messages`, { body: 'خلاص اتفقنا' }, { token: buyerToken });
    const sellerList = await api.get('/api/chats', { token: sellerToken });
    const chat = sellerList.body.chats.find((entry: any) => entry.id === chatId);
    expect(chat.unreadCount).toBe(1);

    const one = await api.get(`/api/chats/${chatId}`, { token: sellerToken });
    expect(one.body.chat.unreadCount).toBe(1);
  });

  it('refuses a read mark from someone outside the chat', async () => {
    const notMine = await api.post(`/api/chats/${chatId}/read`, {}, { token: outsiderToken });
    expect(notMine.status).toBe(403);
    expect(notMine.body.error.code).toBe('NOT_A_PARTICIPANT');
  });

  it('says whose the last message is and how far it got', async () => {
    await api.post(`/api/chats/${chatId}/messages`, { body: 'آخر كلام' }, { token: buyerToken });
    const lastFor = async (token: string) => {
      const list = await api.get('/api/chats', { token });
      return list.body.chats.find((entry: any) => entry.id === chatId).lastMessage;
    };

    expect(await lastFor(buyerToken)).toMatchObject({ preview: 'آخر كلام', mine: true, readAt: null });
    expect((await lastFor(sellerToken)).mine).toBe(false);

    await api.post(`/api/chats/${chatId}/read`, {}, { token: sellerToken });
    const read = await lastFor(buyerToken);
    expect(read.readAt).toBeTruthy();
    expect(read.deliveredAt).toBeTruthy();
  });

  it('says whether the other side is online', async () => {
    const online = async () => (await api.get(`/api/chats/${chatId}`, { token: buyerToken })).body.chat.counterpartOnline;
    expect(await online()).toBe(false);
    const socket = await connectSocket(server.baseUrl, sellerToken);
    try {
      await waitForSession(socket);
      expect(await online()).toBe(true);
    } finally {
      socket.close();
    }
  });
});
