import {
  ApiClient,
  TestServer,
  PNG,
  createAdmin,
  createMerchant,
  signIn,
  signInAsSuperAdmin,
  startServer,
} from './helpers';

describe('Merchant profile over HTTP', () => {
  let server: TestServer;
  let api: ApiClient;
  let reviewToken: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const superAdmin = await signInAsSuperAdmin(api);
    const reviewer = await createAdmin(api, superAdmin.accessToken, '+201000000201', [
      'merchant_reviews',
    ]);
    reviewToken = reviewer.accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  it('opens a shop with only a contact name and the mobile on the account', async () => {
    const session = await signIn(api, '+201000000210', { name: 'Karim' });
    const applied = await api.post('/api/merchants/apply', { contactName: 'كريم حسن' }, {
      token: session.accessToken,
    });

    expect(applied.status).toBe(201);
    expect(applied.body.merchant.status).toBe('under_review');
    expect(applied.body.merchant.statusReason).toBeNull();
    expect(applied.body.merchant.contactName).toBe('كريم حسن');
    expect(applied.body.merchant.account.mobile).toBe('+201000000210');
    expect(applied.body.merchant.commercialRegistryNumber).toBeNull();

    const me = await api.get('/api/auth/me', { token: session.accessToken });
    expect(me.body.user.role).toBe('merchant');
    expect(me.body.user.merchantStatus).toBe('under_review');
    expect(me.body.permissions.canTrade).toBe(false);
  });

  it('refuses a second shop profile on the same account', async () => {
    const session = await signIn(api, '+201000000211');
    await api.post('/api/merchants/apply', { contactName: 'صاحب المحل' }, { token: session.accessToken });
    const second = await api.post('/api/merchants/apply', { contactName: 'مرة تانية' }, {
      token: session.accessToken,
    });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('MERCHANT_PROFILE_EXISTS');
  });

  it('keeps the shop fields optional and stores the ones that arrive', async () => {
    const session = await signIn(api, '+201000000212');
    const applied = await api.post(
      '/api/merchants/apply',
      {
        contactName: 'منى إبراهيم',
        shopNameAr: 'معرض منى للهواتف',
        shopNameEn: 'Mona Phones',
        commercialRegistryNumber: 'CR-2021-11882',
        taxCardNumber: '512-884-993',
        governorate: 'الجيزة',
        area: 'الدقي',
        address: 'شارع التحرير، 22',
        mapLocation: { lat: 30.0384, lng: 31.2118 },
      },
      { token: session.accessToken },
    );
    expect(applied.status).toBe(201);
    expect(applied.body.merchant.shopNameAr).toBe('معرض منى للهواتف');
    expect(applied.body.merchant.governorate).toBe('الجيزة');
    expect(applied.body.merchant.mapLocation).toMatchObject({ lat: 30.0384, lng: 31.2118 });
  });

  it('defaults the settings the data document asks for', async () => {
    const session = await signIn(api, '+201000000213');
    const applied = await api.post('/api/merchants/apply', { contactName: 'هدى فتحي' }, {
      token: session.accessToken,
    });
    expect(applied.body.merchant.settings).toMatchObject({
      language: 'ar',
      notifications: { newOffers: true, newMessages: true, announcements: true, quietHours: null },
    });
  });

  it('updates notification settings, quiet hours and language', async () => {
    const session = await signIn(api, '+201000000214');
    await api.post('/api/merchants/apply', { contactName: 'كريم' }, { token: session.accessToken });

    const updated = await api.patch(
      '/api/merchants/me/settings',
      {
        language: 'en',
        notifications: { announcements: false, quietHours: { from: '22:00', to: '08:00' } },
      },
      { token: session.accessToken },
    );
    expect(updated.status).toBe(200);
    expect(updated.body.merchant.settings.language).toBe('en');
    expect(updated.body.merchant.settings.notifications.announcements).toBe(false);
    expect(updated.body.merchant.settings.notifications.quietHours).toEqual({
      from: '22:00',
      to: '08:00',
    });
    // Untouched fields keep their default.
    expect(updated.body.merchant.settings.notifications.newOffers).toBe(true);
  });

  it('rejects a malformed quiet-hours window', async () => {
    const session = await signIn(api, '+201000000215');
    await api.post('/api/merchants/apply', { contactName: 'كريم' }, { token: session.accessToken });
    const bad = await api.patch(
      '/api/merchants/me/settings',
      { notifications: { quietHours: { from: '25:99', to: '08:00' } } },
      { token: session.accessToken },
    );
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('blocks trading until an admin approves the shop', async () => {
    const pending = await createMerchant(api, reviewToken, {
      mobile: '+201000000216',
      approve: false,
    });
    const check = await api.get('/api/merchants/me/trading-check', {
      token: pending.accessToken,
    });
    expect(check.status).toBe(403);
    expect(check.body.error.code).toBe('MERCHANT_NOT_APPROVED');
    expect(check.body.error.message).toContain('under review');
  });

  it('shows the suspension reason to the merchant', async () => {
    const merchant = await createMerchant(api, reviewToken, {
      mobile: '+201000000217',
      commercialRegistryNumber: 'CR-2020-55110',
    });
    const suspended = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/suspend`,
      { reason: 'شكاوى متكررة من العملاء' },
      { token: reviewToken },
    );
    expect(suspended.status).toBe(201);

    const me = await api.get('/api/merchants/me', { token: merchant.accessToken });
    expect(me.body.merchant.status).toBe('suspended');
    expect(me.body.merchant.statusReason).toBe('شكاوى متكررة من العملاء');

    const check = await api.get('/api/merchants/me/trading-check', { token: merchant.accessToken });
    expect(check.status).toBe(403);
    expect(check.body.error.message).toContain('شكاوى متكررة من العملاء');
  });

  it('stores the registry photo and serves it only to the owner and a reviewer', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000218' });
    const uploaded = await api.upload('/api/merchants/me/registry-photo', {
      token: merchant.accessToken,
    });
    expect(uploaded.status).toBe(201);
    const key = uploaded.body.merchant.files.registryPhotoKey;
    expect(key).toMatch(/^registry\/[a-f0-9]{24}\/.+\.webp$/);

    const owner = await api.get(`/api/files/${key}`, { token: merchant.accessToken });
    expect(owner.status).toBe(200);

    const reviewer = await api.get(`/api/files/${key}`, { token: reviewToken });
    expect(reviewer.status).toBe(200);

    const otherMerchant = await createMerchant(api, reviewToken, { mobile: '+201000000219' });
    const stranger = await api.get(`/api/files/${key}`, { token: otherMerchant.accessToken });
    expect(stranger.status).toBe(403);
    expect(stranger.body.error.code).toBe('FILE_FORBIDDEN');

    const anonymous = await api.get(`/api/files/${key}`);
    expect(anonymous.status).toBe(401);
  });

  it('serves a shop logo to any signed-in account', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000220' });
    const uploaded = await api.upload('/api/merchants/me/logo', { token: merchant.accessToken });
    expect(uploaded.status).toBe(201);
    const key = uploaded.body.merchant.files.logoKey;

    const buyer = await signIn(api, '+201000000221');
    const response = await api.get(`/api/files/${key}`, { token: buyer.accessToken });
    expect(response.status).toBe(200);
  });

  it('keeps at most five shop photos', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000222' });
    for (let index = 0; index < 5; index += 1) {
      const uploaded = await api.upload('/api/merchants/me/photos', {
        token: merchant.accessToken,
      });
      expect(uploaded.status).toBe(201);
    }
    const sixth = await api.upload('/api/merchants/me/photos', { token: merchant.accessToken });
    expect(sixth.status).toBe(409);
    expect(sixth.body.error.code).toBe('SHOP_PHOTO_LIMIT');
  });

  it('removes a shop photo by key', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000223' });
    const uploaded = await api.upload('/api/merchants/me/photos', { token: merchant.accessToken });
    const key = uploaded.body.merchant.files.shopPhotoKeys[0];
    const removed = await api.delete(`/api/merchants/me/photos?key=${encodeURIComponent(key)}`, {
      token: merchant.accessToken,
    });
    expect(removed.status).toBe(200);
    expect(removed.body.merchant.files.shopPhotoKeys).toHaveLength(0);
  });

  it('refuses a file that is not an image, and a request with no file', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000224' });

    const wrongType = await api.upload('/api/merchants/me/logo', {
      token: merchant.accessToken,
      mimeType: 'text/plain',
      filename: 'notes.txt',
      buffer: Buffer.from('hello'),
    });
    expect(wrongType.status).toBe(400);
    expect(wrongType.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const noFile = await api.post('/api/merchants/me/logo', {}, { token: merchant.accessToken });
    expect(noFile.status).toBe(400);
    expect(noFile.body.error.code).toBe('FILE_REQUIRED');
  });

  it('refuses an oversized image', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000225' });
    const big = Buffer.alloc(3 * 1024 * 1024, 1);
    const response = await api.upload('/api/merchants/me/logo', {
      token: merchant.accessToken,
      buffer: big,
      filename: 'big.png',
    });
    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('keeps the buyer role out of the merchant routes', async () => {
    const buyer = await signIn(api, '+201000000226');
    const response = await api.get('/api/merchants/me', { token: buyer.accessToken });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN_ROLE');
  });
});
