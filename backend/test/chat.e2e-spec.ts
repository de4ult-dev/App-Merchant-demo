import {
  ApiClient,
  TestServer,
  connectSocket,
  createAdmin,
  createBuyer,
  createMerchant,
  emitWithAck,
  signInAsSuperAdmin,
  startServer,
  waitForEvent,
  waitForSession,
} from './helpers';
import { Socket } from 'socket.io-client';

describe('Private chat over REST and Socket.io', () => {
  let server: TestServer;
  let api: ApiClient;
  let reviewToken: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const superAdmin = await signInAsSuperAdmin(api);
    reviewToken = (await createAdmin(api, superAdmin.accessToken, '+201000000601', ['merchant_reviews']))
      .accessToken;
  });

  afterAll(async () => {
    for (const socket of sockets) socket.close();
    await server.close();
  });

  let counter = 0;
  async function deal() {
    counter += 1;
    const buyer = await createBuyer(api, `+20100000061${counter}`, 'Nour Ibrahim');
    const merchant = await createMerchant(api, reviewToken, {
      mobile: `+20100000062${counter}`,
      contactName: 'كريم حسن',
    });
    const stranger = await createMerchant(api, reviewToken, {
      mobile: `+20100000063${counter}`,
      contactName: 'منى إبراهيم',
    });

    const request = await api.post('/api/requests', { brand: 'Samsung', model: 'S24' }, {
      token: buyer.accessToken,
    });
    const offer = await api.post(
      `/api/requests/${request.body.request.id}/offers`,
      { price: 50000 },
      { token: merchant.accessToken },
    );
    const picked = await api.post(
      `/api/requests/${request.body.request.id}/pick`,
      { offerId: offer.body.offer.id },
      { token: buyer.accessToken },
    );

    return { buyer, merchant, stranger, chatId: picked.body.chat.id };
  }

  async function connect(token?: string) {
    const socket = await connectSocket(server.baseUrl, token);
    sockets.push(socket);
    return socket;
  }

  it('opens exactly one chat when an offer is picked', async () => {
    const { buyer } = await deal();
    const chats = await api.get('/api/chats', { token: buyer.accessToken });
    expect(chats.status).toBe(200);
    expect(chats.body.count).toBe(1);
    expect(chats.body.chats[0].counterpart.role).toBe('merchant');
    expect(chats.body.chats[0].lastMessage).toBeNull();
  });

  it('sends a message over REST and reads it back', async () => {
    const { buyer, merchant, chatId } = await deal();
    const sent = await api.post(`/api/chats/${chatId}/messages`, { body: 'When can you deliver?' }, {
      token: buyer.accessToken,
    });
    expect(sent.status).toBe(201);
    expect(sent.body.message.body).toBe('When can you deliver?');
    expect(sent.body.message.sender.id).toBe(buyer.user.id);

    const history = await api.get(`/api/chats/${chatId}/messages`, {
      token: merchant.accessToken,
    });
    expect(history.status).toBe(200);
    expect(history.body.count).toBe(1);
    expect(history.body.hasMore).toBe(false);
    expect(history.body.messages[0].body).toBe('When can you deliver?');
  });

  it('keeps a stranger out of the chat', async () => {
    const { stranger, chatId } = await deal();
    const read = await api.get(`/api/chats/${chatId}`, { token: stranger.accessToken });
    expect(read.status).toBe(403);
    expect(read.body.error.code).toBe('NOT_A_PARTICIPANT');

    const send = await api.post(`/api/chats/${chatId}/messages`, { body: 'hello' }, {
      token: stranger.accessToken,
    });
    expect(send.status).toBe(403);
  });

  it('rejects an empty message', async () => {
    const { buyer, chatId } = await deal();
    const response = await api.post(`/api/chats/${chatId}/messages`, { body: '   ' }, {
      token: buyer.accessToken,
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('EMPTY_MESSAGE');
  });

  it('paginates history backwards with the before cursor', async () => {
    const { buyer, chatId } = await deal();
    for (let index = 1; index <= 5; index += 1) {
      await api.post(`/api/chats/${chatId}/messages`, { body: `message ${index}` }, {
        token: buyer.accessToken,
      });
    }
    const first = await api.get(`/api/chats/${chatId}/messages`, {
      token: buyer.accessToken,
      query: { limit: 2 },
    });
    expect(first.body.messages.map((message: any) => message.body)).toEqual([
      'message 4',
      'message 5',
    ]);
    expect(first.body.hasMore).toBe(true);

    const older = await api.get(`/api/chats/${chatId}/messages`, {
      token: buyer.accessToken,
      query: { limit: 2, before: first.body.messages[0].id },
    });
    expect(older.body.messages.map((message: any) => message.body)).toEqual([
      'message 2',
      'message 3',
    ]);

    const badCursor = await api.get(`/api/chats/${chatId}/messages`, {
      token: buyer.accessToken,
      query: { before: '6b2279e0af890c0c1ffce8e0' },
    });
    expect(badCursor.status).toBe(400);
    expect(badCursor.body.error.code).toBe('INVALID_CURSOR');
  });

  it('refuses a socket without a token, and one with a bad token', async () => {
    await expect(connectSocket(server.baseUrl)).rejects.toThrow(/MISSING_TOKEN/);
    await expect(connectSocket(server.baseUrl, 'nope')).rejects.toThrow(/INVALID_TOKEN/);
  });

  it('tells a socket who it is on connection', async () => {
    const { buyer } = await deal();
    const socket = await connect(buyer.accessToken);
    const session = await waitForSession(socket);
    expect(session.userId).toBe(buyer.user.id);
    expect(session.role).toBe('user');
  });

  it('joins a chat room only for a participant', async () => {
    const { buyer, stranger, chatId } = await deal();
    const buyerSocket = await connect(buyer.accessToken);
    const joined = await emitWithAck(buyerSocket, 'chat:join', { chatId });
    expect(joined).toEqual({ ok: true, chatId });

    const strangerSocket = await connect(stranger.accessToken);
    const denied = await emitWithAck(strangerSocket, 'chat:join', { chatId });
    expect(denied.ok).toBe(false);
    expect(denied.error.code).toBe('NOT_A_PARTICIPANT');
  });

  it('delivers a socket message to the other participant and acks the sender', async () => {
    const { buyer, merchant, chatId } = await deal();
    const buyerSocket = await connect(buyer.accessToken);
    const merchantSocket = await connect(merchant.accessToken);
    await emitWithAck(buyerSocket, 'chat:join', { chatId });
    await emitWithAck(merchantSocket, 'chat:join', { chatId });

    const delivered = waitForEvent(merchantSocket, 'chat:message');
    const ack = await emitWithAck(buyerSocket, 'chat:message', {
      chatId,
      body: 'Hi, can you deliver tomorrow morning?',
      clientId: 'c-1',
    });

    expect(ack.ok).toBe(true);
    expect(ack.clientId).toBe('c-1');
    expect(ack.message.body).toBe('Hi, can you deliver tomorrow morning?');
    expect(ack.message.sender.id).toBe(buyer.user.id);

    const received = await delivered;
    expect(received.message.body).toBe('Hi, can you deliver tomorrow morning?');
  });

  it('pushes a REST message to the socket room', async () => {
    const { buyer, merchant, chatId } = await deal();
    const merchantSocket = await connect(merchant.accessToken);
    await emitWithAck(merchantSocket, 'chat:join', { chatId });

    const delivered = waitForEvent(merchantSocket, 'chat:message');
    await api.post(`/api/chats/${chatId}/messages`, { body: 'sent over REST' }, {
      token: buyer.accessToken,
    });
    const received = await delivered;
    expect(received.message.body).toBe('sent over REST');
  });

  it('relays typing to the other participant only', async () => {
    const { buyer, merchant, chatId } = await deal();
    const buyerSocket = await connect(buyer.accessToken);
    const merchantSocket = await connect(merchant.accessToken);
    await emitWithAck(buyerSocket, 'chat:join', { chatId });
    await emitWithAck(merchantSocket, 'chat:join', { chatId });

    const typing = waitForEvent(merchantSocket, 'chat:typing');
    buyerSocket.emit('chat:typing', { chatId });
    const received = await typing;
    expect(received).toMatchObject({ chatId, userId: buyer.user.id, name: 'Nour Ibrahim' });
  });

  it('ignores a sender field the client invents', async () => {
    const { buyer, merchant, chatId } = await deal();
    const buyerSocket = await connect(buyer.accessToken);
    const merchantSocket = await connect(merchant.accessToken);
    await emitWithAck(merchantSocket, 'chat:join', { chatId });

    const delivered = waitForEvent(merchantSocket, 'chat:message');
    await emitWithAck(buyerSocket, 'chat:message', {
      chatId,
      body: 'spoof attempt',
      sender: { id: merchant.user.id, name: 'Somebody Else' },
    });
    const received = await delivered;
    expect(received.message.sender.id).toBe(buyer.user.id);
  });

  it('answers a bad chat id and an empty socket message with the error envelope', async () => {
    const { buyer, chatId } = await deal();
    const socket = await connect(buyer.accessToken);

    const badId = await emitWithAck(socket, 'chat:join', { chatId: 'nope' });
    expect(badId.ok).toBe(false);
    expect(badId.error.code).toBe('BAD_REQUEST');

    const empty = await emitWithAck(socket, 'chat:message', { chatId, body: '  ' });
    expect(empty.ok).toBe(false);
    expect(empty.error.code).toBe('EMPTY_MESSAGE');
  });

  it('lists the chat for both participants with the last message preview', async () => {
    const { buyer, merchant, chatId } = await deal();
    await api.post(`/api/chats/${chatId}/messages`, { body: 'last word' }, {
      token: buyer.accessToken,
    });
    const asMerchant = await api.get('/api/chats', { token: merchant.accessToken });
    const chat = asMerchant.body.chats.find((item: any) => item.id === chatId);
    expect(chat.lastMessage.preview).toBe('last word');
    expect(chat.request.model).toBe('S24');
  });
});
