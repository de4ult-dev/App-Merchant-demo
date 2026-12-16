import { readFileSync } from 'fs';
import { join } from 'path';

import sharp from 'sharp';

import { ApiClient, TestServer, createBuyer, createMerchant, startServer, signInAsSuperAdmin } from './helpers';


/** A real HEIC file (libheif's example photo, 1280x854), kept as base64 in the repository. */
const HEIC = Buffer.from(
  readFileSync(join(__dirname, 'fixtures', 'heic-sample.b64'), 'utf8').trim(),
  'base64',
);
const HEIC_WIDTH = 1280;
const HEIC_HEIGHT = 854;

describe('Phone photos: HEIC and HEIF are accepted and stored as WebP', () => {
  let server: TestServer;
  let api: ApiClient;
  let reviewToken: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    reviewToken = (await signInAsSuperAdmin(api)).accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  it('the sample really is a HEIC file, not a renamed JPEG', () => {
    expect(HEIC.length).toBeGreaterThan(1000);
    expect(HEIC.toString('ascii', 4, 8)).toBe('ftyp');
    expect(HEIC.toString('ascii', 8, 12)).toMatch(/^(heic|heix|hevc|mif1)$/);
  });

  it('converts an iPhone HEIC upload to a WebP of the same picture', async () => {
    const buyer = await createBuyer(api, '+201000003001');
    const uploaded = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: HEIC,
      filename: 'IMG_0001.HEIC',
      mimeType: 'image/heic',
    });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.attachment.mimeType).toBe('image/webp');
    expect(uploaded.body.attachment.key).toMatch(/\.webp$/);
    expect(uploaded.body.attachment.size).toBeLessThan(HEIC.length);

    const fetched = await api.getRaw(uploaded.body.attachment.url.replace(/^https?:\/\/[^/]+/, ''), {
      token: buyer.accessToken,
    });
    expect(fetched.status).toBe(200);
    expect(fetched.contentType).toBe('image/webp');
    const stored = await sharp(fetched.body).metadata();
    expect(stored.format).toBe('webp');
    expect(stored.width).toBe(HEIC_WIDTH);
    expect(stored.height).toBe(HEIC_HEIGHT);
  });

  it('accepts a HEIC the browser labelled application/octet-stream', async () => {
    const buyer = await createBuyer(api, '+201000003002');
    const uploaded = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: HEIC,
      filename: 'photo.heic',
      mimeType: 'application/octet-stream',
    });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.attachment.mimeType).toBe('image/webp');
  });

  it('accepts a HEIF-typed upload too', async () => {
    const buyer = await createBuyer(api, '+201000003003');
    const uploaded = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: HEIC,
      filename: 'photo.heif',
      mimeType: 'image/heif',
    });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.attachment.mimeType).toBe('image/webp');
  });

  it('refuses a broken HEIC instead of storing it', async () => {
    const buyer = await createBuyer(api, '+201000003004');
    const broken = Buffer.concat([HEIC.subarray(0, 40), Buffer.alloc(200, 0)]);
    const uploaded = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: broken,
      filename: 'broken.heic',
      mimeType: 'image/heic',
    });
    expect(uploaded.status).toBe(400);
    expect(uploaded.body.error.code).toBe('INVALID_IMAGE');
  });

  it('stores a photo taken on an Android phone (JPEG with EXIF rotation) upright', async () => {
    // An Android camera writes a JPEG and marks the rotation in EXIF instead of turning the pixels.
    const sensor = await sharp({
      create: { width: 60, height: 40, channels: 3, background: { r: 30, g: 140, b: 90 } },
    })
      .jpeg({ quality: 92 })
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const buyer = await createBuyer(api, '+201000003005');
    const uploaded = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: sensor,
      filename: 'IMG_20261216_120000.jpg',
      mimeType: 'image/jpeg',
    });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.attachment.mimeType).toBe('image/webp');

    const fetched = await api.getRaw(uploaded.body.attachment.url.replace(/^https?:\/\/[^/]+/, ''), {
      token: buyer.accessToken,
    });
    const stored = await sharp(fetched.body).metadata();
    // Orientation 6 means "rotate 90", so the stored picture is portrait: 40 wide, 60 tall.
    expect(stored.width).toBe(40);
    expect(stored.height).toBe(60);
  });

  it('accepts HEIC for the registry photo as well', async () => {
    const merchant = await createMerchant(api, reviewToken, {
      mobile: '+201000003006',
      approve: false,
    });
    const uploaded = await api.upload('/api/merchants/me/registry-photo', {
      token: merchant.accessToken,
      buffer: HEIC,
      filename: 'registry.HEIC',
      mimeType: 'image/heic',
    });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.merchant.files.registryPhotoKey).toMatch(/^registry\/[a-f0-9]{24}\/.+\.webp$/);
  });

  it('the WebAssembly HEIF decoder reads the same file the native one does', async () => {
    // The fallback path, exercised directly: this is what runs when a platform's sharp build has
    // no HEVC decoder.
    const decoded = await require('heic-decode')({ buffer: HEIC });
    expect(decoded.width).toBe(HEIC_WIDTH);
    expect(decoded.height).toBe(HEIC_HEIGHT);
    expect(decoded.data.length).toBe(HEIC_WIDTH * HEIC_HEIGHT * 4);
  });

  it('keeps refusing a type that is not an image at all', async () => {
    const buyer = await createBuyer(api, '+201000003007');
    const uploaded = await api.upload('/api/chat/attachments', {
      token: buyer.accessToken,
      buffer: Buffer.from('GIF89a not really'),
      filename: 'animation.gif',
      mimeType: 'image/gif',
    });
    expect(uploaded.status).toBe(400);
    expect(uploaded.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
  });
});
