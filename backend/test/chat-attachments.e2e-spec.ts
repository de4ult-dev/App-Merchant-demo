import {
  ApiClient,
  TestServer,
  PNG,
  connectSocket,
  createAdmin,
  createBuyer,
  createMerchant,
  emitWithAck,
  signInAsSuperAdmin,
  startServer,
  waitForEvent,
} from './helpers';
import { Socket } from 'socket.io-client';

describe('Chat image attachments over HTTP and Socket.io', () => {
  let server: TestServer;
  let api: ApiClient;
  let reviewToken: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const superAdmin = await signInAsSuperAdmin(api);
    reviewToken = (
      await createAdmin(api, superAdmin.accessToken, '+201000001001', ['merchant_reviews'])
    ).accessToken;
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

  let counter = 0;
  async function deal() {
    counter += 1;
    const buyer = await createBuyer(api, `+20100000101${counter}`, 'Nour Ibrahim');
    const merchant = await createMerchant(api, reviewToken, {
      mobile: `+20100000102${counter}`,
      contactName: 'كريم حسن',
    });
    const stranger = await createBuyer(api, `+20100000103${counter}`, 'Stranger');

    const request = await api.post('/api/requests', { brand: 'Samsung' }, {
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

  async function upload(token: string, options: Record<string, unknown> = {}) {
    const response = await api.upload('/api/chat/attachments', { token, ...options });
    return response;
  }

  it('uploads an image and returns the key to send', async () => {
    const buyer = await createBuyer(api, '+201000001040');
    const response = await upload(buyer.accessToken);
    expect(response.status).toBe(201);
    expect(response.body.attachment.key).toMatch(/^chat\/[a-f0-9]{24}\/.+\.webp$/);
    expect(response.body.attachment.mimeType).toBe('image/webp');
    expect(response.body.attachment.size).toBeGreaterThan(0);
    expect(response.body.attachment.url).toContain('/api/files/chat/');
  });

  it('refuses a file that is not an image, and a request with no file', async () => {
    const buyer = await createBuyer(api, '+201000001041');
    const wrongType = await upload(buyer.accessToken, {
      mimeType: 'application/pdf',
      filename: 'scan.pdf',
      buffer: Buffer.from('%PDF-1.4'),
    });
    expect(wrongType.status).toBe(400);
    expect(wrongType.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const noFile = await api.post('/api/chat/attachments', {}, { token: buyer.accessToken });
    expect(noFile.status).toBe(400);
    expect(noFile.body.error.code).toBe('FILE_REQUIRED');
  });

  it('refuses an image over the upload limit', async () => {
    const buyer = await createBuyer(api, '+201000001042');
    const response = await upload(buyer.accessToken, {
      buffer: Buffer.alloc(3 * 1024 * 1024, 1),
      filename: 'big.png',
    });
    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('sends an image on its own, with no text', async () => {
    const { buyer, chatId } = await deal();
    const uploaded = await upload(buyer.accessToken);
    const key = uploaded.body.attachment.key;
    const size = uploaded.body.attachment.size;

    const sent = await api.post(`/api/chats/${chatId}/messages`, { attachments: [key] }, {
      token: buyer.accessToken,
    });
    expect(sent.status).toBe(201);
    expect(sent.body.message.body).toBe('');
    expect(sent.body.message.attachments).toHaveLength(1);
    expect(sent.body.message.attachments[0]).toMatchObject({
      key,
      mimeType: 'image/webp',
      size,
    });
    expect(sent.body.message.attachments[0].url).toContain(key);

    const chats = await api.get('/api/chats', { token: buyer.accessToken });
    const chat = chats.body.chats.find((item: any) => item.id === chatId);
    expect(chat.lastMessage.preview).toBe('[image]');
  });

  it('sends text and an image together', async () => {
    const { buyer, chatId } = await deal();
    const uploaded = await upload(buyer.accessToken);
    const sent = await api.post(
      `/api/chats/${chatId}/messages`,
      { body: 'شوف الصورة دي', attachments: [uploaded.body.attachment.key] },
      { token: buyer.accessToken },
    );
    expect(sent.status).toBe(201);
    expect(sent.body.message.body).toBe('شوف الصورة دي');
    expect(sent.body.message.attachments).toHaveLength(1);
  });

  it('refuses a message with neither text nor image', async () => {
    const { buyer, chatId } = await deal();
    const response = await api.post(`/api/chats/${chatId}/messages`, {}, {
      token: buyer.accessToken,
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('EMPTY_MESSAGE');
  });

  it('refuses more than four images on one message', async () => {
    const { buyer, chatId } = await deal();
    const keys: string[] = [];
    for (let index = 0; index < 5; index += 1) {
      keys.push((await upload(buyer.accessToken)).body.attachment.key);
    }
    const response = await api.post(`/api/chats/${chatId}/messages`, { attachments: keys }, {
      token: buyer.accessToken,
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('refuses an image somebody else uploaded', async () => {
    const { buyer, merchant, chatId } = await deal();
    const mine = await upload(merchant.accessToken);
    const response = await api.post(
      `/api/chats/${chatId}/messages`,
      { attachments: [mine.body.attachment.key] },
      { token: buyer.accessToken },
    );
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ATTACHMENT_NOT_YOURS');
  });

  it('refuses a key that is not stored', async () => {
    const { buyer, chatId } = await deal();
    const response = await api.post(
      `/api/chats/${chatId}/messages`,
      { attachments: [`chat/${buyer.user.id}/missing-file.png`] },
      { token: buyer.accessToken },
    );
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('ATTACHMENT_NOT_FOUND');
  });

  it('serves the image to both sides of the chat and nobody else', async () => {
    const { buyer, merchant, stranger, chatId } = await deal();
    const uploaded = await upload(buyer.accessToken);
    const key = uploaded.body.attachment.key;

    // The uploader can look at it before it is even sent.
    const beforeSend = await api.get(`/api/files/${key}`, { token: buyer.accessToken });
    expect(beforeSend.status).toBe(200);

    await api.post(`/api/chats/${chatId}/messages`, { attachments: [key] }, {
      token: buyer.accessToken,
    });

    const owner = await api.get(`/api/files/${key}`, { token: buyer.accessToken });
    expect(owner.status).toBe(200);

    const otherSide = await api.get(`/api/files/${key}`, { token: merchant.accessToken });
    expect(otherSide.status).toBe(200);

    const outsider = await api.get(`/api/files/${key}`, { token: stranger.accessToken });
    expect(outsider.status).toBe(403);
    expect(outsider.body.error.code).toBe('FILE_FORBIDDEN');

    const anonymous = await api.get(`/api/files/${key}`);
    expect(anonymous.status).toBe(401);
  });

  it('carries images in the merchant group to everyone who can read the group', async () => {
    const first = await createMerchant(api, reviewToken, { mobile: '+201000001050' });
    const second = await createMerchant(api, reviewToken, { mobile: '+201000001051' });
    const pending = await createMerchant(api, reviewToken, {
      mobile: '+201000001052',
      approve: false,
    });
    const buyer = await createBuyer(api, '+201000001053');

    const uploaded = await upload(first.accessToken);
    const key = uploaded.body.attachment.key;

    const posted = await api.post('/api/groups/merchant/messages', { attachments: [key] }, {
      token: first.accessToken,
    });
    expect(posted.status).toBe(201);
    expect(posted.body.message.attachments[0].key).toBe(key);

    const otherMerchant = await api.get(`/api/files/${key}`, { token: second.accessToken });
    expect(otherMerchant.status).toBe(200);

    const reviewer = await api.get(`/api/files/${key}`, { token: reviewToken });
    expect(reviewer.status).toBe(200);

    const buyerAttempt = await api.get(`/api/files/${key}`, { token: buyer.accessToken });
    expect(buyerAttempt.status).toBe(403);

    const pendingAttempt = await api.get(`/api/files/${key}`, { token: pending.accessToken });
    expect(pendingAttempt.status).toBe(403);
  });

  it('refuses a group image from a merchant who is not approved', async () => {
    const pending = await createMerchant(api, reviewToken, {
      mobile: '+201000001054',
      approve: false,
    });
    const uploaded = await upload(pending.accessToken);
    const response = await api.post(
      '/api/groups/merchant/messages',
      { attachments: [uploaded.body.attachment.key] },
      { token: pending.accessToken },
    );
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('MERCHANT_NOT_APPROVED');
  });

  it('sends an image message over the socket', async () => {
    const { buyer, merchant, chatId } = await deal();
    const uploaded = await upload(buyer.accessToken);
    const key = uploaded.body.attachment.key;

    const buyerSocket = await connect(buyer.accessToken);
    const merchantSocket = await connect(merchant.accessToken);
    await emitWithAck(buyerSocket, 'chat:join', { chatId });
    await emitWithAck(merchantSocket, 'chat:join', { chatId });

    const delivered = waitForEvent(merchantSocket, 'chat:message');
    const ack = await emitWithAck(buyerSocket, 'chat:message', {
      chatId,
      attachments: [key],
      clientId: 'img-1',
    });
    expect(ack.ok).toBe(true);
    expect(ack.message.attachments[0].key).toBe(key);
    expect(ack.message.body).toBe('');

    const received = await delivered;
    expect(received.message.attachments[0].key).toBe(key);
    expect(received.message.attachments[0].url).toContain('/api/files/chat/');
  });
});
