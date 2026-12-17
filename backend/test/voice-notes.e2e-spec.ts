import { createBuyer, createMerchant, signInAsSuperAdmin, startServer, TestServer } from './helpers';

/** A voice note: uploaded as audio, carried by a message, read back as kind audio. */
describe('Voice notes (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let buyerToken: string;
  let sellerToken: string;
  let chatId: string;

  // A WebM container header is all the sniffer needs to see a real audio file.
  const webm = () => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(400, 7)]);
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const adminToken = (await signInAsSuperAdmin(api)).accessToken;
    buyerToken = (await createBuyer(api, '+201230000001')).accessToken;
    sellerToken = (await createMerchant(api, adminToken, { mobile: '+201230000002' })).accessToken;

    const request = await api.post('/api/requests', { brand: 'Samsung', model: 'Galaxy A55' }, { token: buyerToken });
    const requestId = request.body.request.id;
    const offer = await api.post(`/api/requests/${requestId}/offers`, { price: 24000 }, { token: sellerToken });
    const picked = await api.post(`/api/requests/${requestId}/pick`, { offerId: offer.body.offer.id }, { token: buyerToken });
    chatId = picked.body.chat?.id ?? picked.body.chat?._id ?? picked.body.chat;
  });

  afterAll(async () => {
    await server.close();
  });

  it('uploads a voice note and carries it on a chat message', async () => {
    const uploaded = await api.upload('/api/chat/attachments/audio', {
      token: buyerToken,
      buffer: webm(),
      filename: 'note.webm',
      mimeType: 'audio/webm',
    });
    expect(uploaded.status).toBe(201);
    const key = uploaded.body.attachment.key;
    expect(uploaded.body.attachment.kind).toBe('audio');
    expect(uploaded.body.attachment.mimeType).toBe('audio/webm');

    const sent = await api.post(
      `/api/chats/${chatId}/messages`,
      { attachments: [key] },
      { token: buyerToken },
    );
    expect(sent.status).toBe(201);

    const history = await api.get(`/api/chats/${chatId}/messages`, { token: sellerToken });
    const message = history.body.messages[history.body.messages.length - 1];
    expect(message.attachments.length).toBe(1);
    expect(message.attachments[0].kind).toBe('audio');
    expect(message.attachments[0].mimeType).toBe('audio/webm');
    expect(message.attachments[0].url).toBeTruthy();
  });

  it('carries the same voice note in the market room', async () => {
    const uploaded = await api.upload('/api/chat/attachments/audio', {
      token: sellerToken,
      buffer: webm(),
      filename: 'room.webm',
      mimeType: 'audio/webm',
    });
    expect(uploaded.status).toBe(201);

    const sent = await api.post(
      '/api/groups/merchant/messages',
      { body: '', attachments: [uploaded.body.attachment.key] },
      { token: sellerToken },
    );
    expect(sent.status).toBe(201);
    const last = sent.body.message;
    expect(last.attachments[0].kind).toBe('audio');
  });

  it('refuses a picture sent to the audio field and a foreign key in a message', async () => {
    const wrong = await api.upload('/api/chat/attachments/audio', {
      token: buyerToken,
      buffer: png,
      filename: 'photo.png',
      mimeType: 'image/png',
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe('AUDIO_TYPE_NOT_SUPPORTED');

    const foreign = await api.upload('/api/chat/attachments/audio', {
      token: sellerToken,
      buffer: webm(),
      filename: 'theirs.webm',
      mimeType: 'audio/webm',
    });
    const stolen = await api.post(
      `/api/chats/${chatId}/messages`,
      { attachments: [foreign.body.attachment.key] },
      { token: buyerToken },
    );
    expect(stolen.status).toBe(403);
    expect(stolen.body.error.code).toBe('ATTACHMENT_NOT_YOURS');
  });
});
