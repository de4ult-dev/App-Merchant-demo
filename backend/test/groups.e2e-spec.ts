
import {
  ApiClient,
  TestServer,
  catalogModel,
  connectSocket,
  createAdmin,
  createBuyer,
  createMerchant,
  emitWithAck,
  signIn,
  signInAsSuperAdmin,
  startServer,
  uploadRegistryPhoto,
  waitForEvent,
} from './helpers';
import { Socket } from 'socket.io-client';

describe('Global merchant group over REST and Socket.io', () => {
  let server: TestServer;
  let api: ApiClient;
  let reviewToken: string;
  let superToken: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const superAdmin = await signInAsSuperAdmin(api);
    superToken = superAdmin.accessToken;
    reviewToken = (await createAdmin(api, superAdmin.accessToken, '+201000000801', ['merchant_reviews']))
      .accessToken;
  });

  afterAll(async () => {
    for (const socket of sockets) socket.close();
    await server.close();
  });

  async function connect(token?: string) {
    const socket = await connectSocket(server.baseUrl, token);
    sockets.push(socket);
    return socket;
  }

  it('describes the group to an approved merchant', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000810' });
    const response = await api.get('/api/groups/merchant', { token: merchant.accessToken });
    expect(response.status).toBe(200);
    expect(response.body.group).toMatchObject({
      id: 'merchant_group',
      name: 'Global merchant group',
      canPost: true,
    });
    expect(response.body.group.memberCount).toBeGreaterThanOrEqual(1);
  });

  it('lets a merchant post and another merchant read it', async () => {
    const first = await createMerchant(api, reviewToken, {
      mobile: '+201000000811',
      contactName: 'كريم حسن',
    });
    const second = await createMerchant(api, reviewToken, {
      mobile: '+201000000812',
      contactName: 'منى إبراهيم',
    });

    const posted = await api.post('/api/groups/merchant/messages', { body: 'حد عنده S24 Ultra؟' }, {
      token: first.accessToken,
    });
    expect(posted.status).toBe(201);
    expect(posted.body.message.body).toBe('حد عنده S24 Ultra؟');
    expect(posted.body.message.sender.id).toBe(first.user.id);

    const history = await api.get('/api/groups/merchant/messages', {
      token: second.accessToken,
    });
    expect(history.status).toBe(200);
    const mine = history.body.messages.find(
      (message: any) => message.body === 'حد عنده S24 Ultra؟',
    );
    expect(mine.sender.name).toBe('كريم حسن');
  });

  it('keeps the quoted words of a reply when the history is loaded again', async () => {
    const asker = await createMerchant(api, reviewToken, { mobile: '+201000000880', contactName: 'منى' });
    const answerer = await createMerchant(api, reviewToken, { mobile: '+201000000881', contactName: 'كريم' });
    const asked = await api.post('/api/groups/merchant/messages', { body: 'حد عنده A55؟' }, { token: asker.accessToken });
    const socket = await connect(answerer.accessToken);
    const sent = await emitWithAck(socket, 'group:message', { body: 'موجود', replyTo: asked.body.message.id });
    expect(sent.ok).toBe(true);

    const history = await api.get('/api/groups/merchant/messages', { token: asker.accessToken });
    const reply = history.body.messages.find((message: any) => message.id === sent.message.id);
    expect(reply.replyTo).toMatchObject({ id: asked.body.message.id, body: 'حد عنده A55؟', sender: { name: 'منى' } });
  });

  it('tells the chats list the room\'s last message and how many came in since he looked', async () => {
    const reader = await createMerchant(api, reviewToken, { mobile: '+201000000870', contactName: 'سامي' });
    const writer = await createMerchant(api, reviewToken, { mobile: '+201000000871', contactName: 'هالة' });
    const since = new Date().toISOString();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await api.post('/api/groups/merchant/messages', { body: 'عندي A55 كحلي' }, { token: writer.accessToken });
    await api.post('/api/groups/merchant/messages', { body: 'وكمان 128 أبيض' }, { token: writer.accessToken });
    // His own message is never new to him.
    await api.post('/api/groups/merchant/messages', { body: 'تمام' }, { token: reader.accessToken });
    await api.post('/api/groups/merchant/messages', { body: 'بكام؟' }, { token: writer.accessToken });

    const info = await api.get(`/api/groups/merchant?since=${encodeURIComponent(since)}`, { token: reader.accessToken });
    expect(info.status).toBe(200);
    expect(info.body.group.unreadCount).toBe(3);
    expect(info.body.group.lastMessage).toMatchObject({ body: 'بكام؟', sender: { name: 'هالة' } });

    const bad = await api.get('/api/groups/merchant?since=yesterday', { token: reader.accessToken });
    expect(bad.status).toBe(400);
  });

  it('keeps the unread count per account until that account reads the room', async () => {
    const reader = await createMerchant(api, reviewToken, { mobile: '+201000000872', contactName: 'سامي' });
    const other = await createMerchant(api, reviewToken, { mobile: '+201000000873', contactName: 'نادر' });
    const writer = await createMerchant(api, reviewToken, { mobile: '+201000000874', contactName: 'هالة' });
    const unread = async (token: string) => (await api.get('/api/groups/merchant', { token })).body.group.unreadCount;

    // Never opened the room: everything since sign-up is new.
    await api.post('/api/groups/merchant/messages', { body: 'أول رسالة' }, { token: writer.accessToken });
    await api.post('/api/groups/merchant/messages', { body: 'تاني رسالة' }, { token: writer.accessToken });
    expect(await unread(reader.accessToken)).toBe(2);
    expect(await unread(writer.accessToken)).toBe(0);

    const read = await api.post('/api/groups/merchant/read', {}, { token: reader.accessToken });
    expect(read.status).toBe(200);
    expect(await unread(reader.accessToken)).toBe(0);
    expect(await unread(other.accessToken)).toBe(2);

    await new Promise((resolve) => setTimeout(resolve, 5));
    await api.post('/api/groups/merchant/messages', { body: 'رسالة جديدة' }, { token: writer.accessToken });
    expect(await unread(reader.accessToken)).toBe(1);
  });

  it('keeps a merchant who is not approved out of the group', async () => {
    const pending = await createMerchant(api, reviewToken, {
      mobile: '+201000000813',
      approve: false,
    });
    const read = await api.get('/api/groups/merchant/messages', { token: pending.accessToken });
    expect(read.status).toBe(403);
    expect(read.body.error.code).toBe('MERCHANT_NOT_APPROVED');

    const write = await api.post('/api/groups/merchant/messages', { body: 'hello' }, {
      token: pending.accessToken,
    });
    expect(write.status).toBe(403);
    expect(write.body.error.code).toBe('MERCHANT_NOT_APPROVED');
  });

  it('keeps a buyer out of the merchant group', async () => {
    const buyer = await createBuyer(api, '+201000000814');
    const response = await api.get('/api/groups/merchant/messages', { token: buyer.accessToken });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('lets an admin read the group to moderate, but not post in it', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000815' });
    await api.post('/api/groups/merchant/messages', { body: 'for the moderators' }, {
      token: merchant.accessToken,
    });

    const read = await api.get('/api/groups/merchant/messages', { token: reviewToken });
    expect(read.status).toBe(200);
    expect(read.body.messages.length).toBeGreaterThanOrEqual(1);

    const post = await api.post('/api/groups/merchant/messages', { body: 'admin speaking' }, {
      token: reviewToken,
    });
    expect(post.status).toBe(403);
    expect(post.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('rejects an empty message and a bad cursor', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000816' });

    const empty = await api.post('/api/groups/merchant/messages', { body: '   ' }, {
      token: merchant.accessToken,
    });
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('EMPTY_MESSAGE');

    const badCursor = await api.get('/api/groups/merchant/messages', {
      token: merchant.accessToken,
      query: { before: '6b2279e0af890c0c1ffce8e0' },
    });
    expect(badCursor.status).toBe(400);
    expect(badCursor.body.error.code).toBe('INVALID_CURSOR');
  });

  it('pages backwards through the group history', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000817' });
    for (let index = 1; index <= 4; index += 1) {
      await api.post('/api/groups/merchant/messages', { body: `group note ${index}` }, {
        token: merchant.accessToken,
      });
    }

    const latest = await api.get('/api/groups/merchant/messages', {
      token: merchant.accessToken,
      query: { limit: 2 },
    });
    expect(latest.body.count).toBe(2);
    expect(latest.body.hasMore).toBe(true);
    const oldest = latest.body.messages[0];

    const older = await api.get('/api/groups/merchant/messages', {
      token: merchant.accessToken,
      query: { limit: 2, before: oldest.id },
    });
    expect(older.body.count).toBe(2);
    expect(older.body.messages[older.body.messages.length - 1].id).not.toBe(oldest.id);
  });

  it('joins the group room for a merchant and refuses a buyer', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000818' });
    const merchantSocket = await connect(merchant.accessToken);
    const joined = await emitWithAck(merchantSocket, 'group:join', {});
    expect(joined).toEqual({ ok: true, groupId: 'merchant_group' });

    const buyer = await createBuyer(api, '+201000000819');
    const buyerSocket = await connect(buyer.accessToken);
    const denied = await emitWithAck(buyerSocket, 'group:join', {});
    expect(denied.ok).toBe(false);
    expect(denied.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('delivers a group message to every merchant in the room', async () => {
    const first = await createMerchant(api, reviewToken, { mobile: '+201000000820' });
    const second = await createMerchant(api, reviewToken, { mobile: '+201000000821' });
    const firstSocket = await connect(first.accessToken);
    const secondSocket = await connect(second.accessToken);
    await emitWithAck(firstSocket, 'group:join', {});
    await emitWithAck(secondSocket, 'group:join', {});

    const delivered = waitForEvent(secondSocket, 'group:message');
    const ack = await emitWithAck(firstSocket, 'group:message', {
      body: 'سعر 15 برو نزل؟',
      clientId: 'g-1',
    });
    expect(ack.ok).toBe(true);
    expect(ack.clientId).toBe('g-1');
    expect(ack.message.body).toBe('سعر 15 برو نزل؟');

    const received = await delivered;
    expect(received.message.body).toBe('سعر 15 برو نزل؟');
    expect(received.message.sender.id).toBe(first.user.id);
  });

  it('pushes a group message sent over REST to the socket room', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000822' });
    const other = await createMerchant(api, reviewToken, { mobile: '+201000000823' });
    const socket = await connect(other.accessToken);
    await emitWithAck(socket, 'group:join', {});

    const delivered = waitForEvent(socket, 'group:message');
    await api.post('/api/groups/merchant/messages', { body: 'posted over REST' }, {
      token: merchant.accessToken,
    });
    const received = await delivered;
    expect(received.message.body).toBe('posted over REST');
  });

  it('tells every merchant in the room when an offer is posted or closed', async () => {
    const seller = await createMerchant(api, reviewToken, { mobile: '+201000000824' });
    const other = await createMerchant(api, reviewToken, { mobile: '+201000000825' });
    const socket = await connect(other.accessToken);
    await emitWithAck(socket, 'group:join', {});

    const posted = waitForEvent(socket, 'market:changed');
    const phoneModelId = await catalogModel(api, superToken, 'Samsung', 'Galaxy A55');
    const offer = await api.post(
      '/api/market/posts',
      { type: 'sale', phoneModelId, brand: 'Samsung', model: 'Galaxy A55', quantity: 1, price: 24600 },
      { token: seller.accessToken },
    );
    expect(offer.status).toBe(201);
    await posted;

    const closed = waitForEvent(socket, 'market:changed');
    await api.post(`/api/market/posts/${offer.body.post.id}/close`, { result: 'not_sold' }, { token: seller.accessToken });
    await closed;
  });

  it('relays group typing and refuses a socket post from an unapproved merchant', async () => {
    const first = await createMerchant(api, reviewToken, { mobile: '+201000000824' });
    const second = await createMerchant(api, reviewToken, { mobile: '+201000000825' });
    const firstSocket = await connect(first.accessToken);
    const secondSocket = await connect(second.accessToken);
    await emitWithAck(firstSocket, 'group:join', {});
    await emitWithAck(secondSocket, 'group:join', {});

    const typing = waitForEvent(secondSocket, 'group:typing');
    firstSocket.emit('group:typing', {});
    const received = await typing;
    expect(received).toMatchObject({ groupId: 'merchant_group', userId: first.user.id });

    const pending = await createMerchant(api, reviewToken, {
      mobile: '+201000000826',
      approve: false,
    });
    const pendingSocket = await connect(pending.accessToken);
    const refused = await emitWithAck(pendingSocket, 'group:message', { body: 'let me in' });
    expect(refused.ok).toBe(false);
    expect(refused.error.code).toBe('MERCHANT_NOT_APPROVED');
  });

  // The app opens its socket at sign-in, before the shop form; the socket must not keep the
  // plain-account role it was opened with once the account becomes an approved merchant.
  it('lets a socket opened before applying post once the merchant is approved', async () => {
    const session = await signIn(api, '+201000000830', { name: 'عمر' });
    const socket = await connect(session.accessToken);
    const early = await emitWithAck(socket, 'group:message', { body: 'قبل التسجيل' });
    expect(early.ok).toBe(false);

    const applied = await api.post('/api/merchants/apply', { contactName: 'عمر', shopNameAr: 'محل عمر', commercialRegistryNumber: 'CR-0830' }, { token: session.accessToken });
    expect(applied.status).toBe(201);
    await uploadRegistryPhoto(api, session.accessToken);
    const approved = await api.post(`/api/admin/merchants/${applied.body.merchant.id}/approve`, {}, { token: reviewToken });
    expect(approved.status).toBe(201);

    const joined = await emitWithAck(socket, 'group:join', {});
    expect(joined.ok).toBe(true);
    const sent = await emitWithAck(socket, 'group:message', { body: 'بعد الموافقة' });
    expect(sent.ok).toBe(true);
  });
});
