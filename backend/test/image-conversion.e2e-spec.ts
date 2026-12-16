import sharp from 'sharp';

import {
  ApiClient,
  TestServer,
  createBuyer,
  createMerchant,
  signInAsSuperAdmin,
  startServer,
} from './helpers';

/** What the stored bytes really are, whatever the client called them. */
async function sniff(bytes: Buffer) {
  const metadata = await sharp(bytes).metadata();
  return metadata;
}

describe('Every uploaded image is stored as WebP', () => {
  let server: TestServer;
  let api: ApiClient;
  let reviewToken: string;
  let jpeg: Buffer;
  let transparentPng: Buffer;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    reviewToken = (await signInAsSuperAdmin(api)).accessToken;

    jpeg = await sharp({
      create: { width: 40, height: 30, channels: 3, background: { r: 200, g: 40, b: 40 } },
    })
      .jpeg({ quality: 95 })
      .toBuffer();

    transparentPng = await sharp({
      create: { width: 24, height: 24, channels: 4, background: { r: 10, g: 10, b: 200, alpha: 0.5 } },
    })
      .png()
      .toBuffer();
  });

  afterAll(async () => {
    await server.close();
  });

  it('turns a JPEG into a WebP file and says so', async () => {
    const buyer = await createBuyer(api, '+201000002001');
    const uploaded = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: jpeg,
      filename: 'photo.jpg',
      mimeType: 'image/jpeg',
    });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.attachment.mimeType).toBe('image/webp');
    expect(uploaded.body.attachment.key).toMatch(/\.webp$/);
    expect(uploaded.body.attachment.url).toMatch(/\.webp$/);
    expect(uploaded.body.attachment.size).toBeLessThan(jpeg.length);

    const fetched = await api.getRaw(uploaded.body.attachment.url.replace(/^https?:\/\/[^/]+/, ''), {
      token: buyer.accessToken,
    });
    expect(fetched.status).toBe(200);
    expect(fetched.contentType).toBe('image/webp');
    const stored = await sniff(fetched.body);
    expect(stored.format).toBe('webp');
    expect(stored.width).toBe(40);
    expect(stored.height).toBe(30);
  });

  it('keeps the transparency of a PNG', async () => {
    const buyer = await createBuyer(api, '+201000002002');
    const uploaded = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: transparentPng,
      filename: 'logo.png',
      mimeType: 'image/png',
    });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.attachment.mimeType).toBe('image/webp');

    const fetched = await api.getRaw(uploaded.body.attachment.url.replace(/^https?:\/\/[^/]+/, ''), {
      token: buyer.accessToken,
    });
    const stored = await sniff(fetched.body);
    expect(stored.format).toBe('webp');
    expect(stored.hasAlpha).toBe(true);
  });

  it('converts the registry photo, the logo and the shop photos too', async () => {
    const merchant = await createMerchant(api, reviewToken, {
      mobile: '+201000002003',
      approve: false,
    });
    const registry = await api.upload('/api/merchants/me/registry-photo', {
      token: merchant.accessToken,
      buffer: jpeg,
      filename: 'registry.jpg',
      mimeType: 'image/jpeg',
    });
    expect(registry.status).toBe(201);
    expect(registry.body.merchant.files.registryPhotoKey).toMatch(/^registry\/[a-f0-9]{24}\/.+\.webp$/);

    const logo = await api.upload('/api/merchants/me/logo', {
      token: merchant.accessToken,
      buffer: transparentPng,
      filename: 'logo.png',
      mimeType: 'image/png',
    });
    expect(logo.status).toBe(201);
    expect(logo.body.merchant.files.logoKey).toMatch(/^logo\/[a-f0-9]{24}\/.+\.webp$/);

    const shop = await api.upload('/api/merchants/me/photos', {
      token: merchant.accessToken,
      buffer: jpeg,
      filename: 'shop.jpg',
      mimeType: 'image/jpeg',
    });
    expect(shop.status).toBe(201);
    expect(shop.body.merchant.files.shopPhotoKeys[0]).toMatch(/^shop\/[a-f0-9]{24}\/.+\.webp$/);
  });

  it('refuses bytes that are not an image even when the type says PNG', async () => {
    const buyer = await createBuyer(api, '+201000002004');
    const uploaded = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: Buffer.from('this is a text file wearing a png hat'),
      filename: 'fake.png',
      mimeType: 'image/png',
    });
    expect(uploaded.status).toBe(400);
    expect(uploaded.body.error.code).toBe('INVALID_IMAGE');
  });

  it('still refuses a wrong type and an oversized file before it converts', async () => {
    const buyer = await createBuyer(api, '+201000002005');
    const wrongType = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: jpeg,
      filename: 'photo.gif',
      mimeType: 'image/gif',
    });
    expect(wrongType.status).toBe(400);
    expect(wrongType.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const oversized = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: Buffer.alloc(6 * 1024 * 1024, 7),
      filename: 'big.png',
      mimeType: 'image/png',
    });
    expect(oversized.status).toBe(413);
    expect(oversized.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
