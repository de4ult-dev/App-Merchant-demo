import {
  ApiClient,
  TestServer,
  createAdmin,
  createMerchant,
  signIn,
  signInAsSuperAdmin,
  startServer,
} from './helpers';

describe('Admin review and permissions over HTTP', () => {
  let server: TestServer;
  let api: ApiClient;
  let superToken: string;
  let reviewToken: string;
  let pricesToken: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const superAdmin = await signInAsSuperAdmin(api);
    superToken = superAdmin.accessToken;
    reviewToken = (await createAdmin(api, superToken, '+201000000301', ['merchant_reviews']))
      .accessToken;
    pricesToken = (await createAdmin(api, superToken, '+201000000302', ['prices'])).accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  it('lets a super admin grant permissions to another admin', async () => {
    const created = await api.post(
      '/api/admin/admins',
      { mobile: '+201000000303', name: 'Announcements Admin', permissions: ['announcements'] },
      { token: superToken },
    );
    expect(created.status).toBe(201);
    expect(created.body.admin.permissions).toEqual(['announcements']);

    const session = await signIn(api, '+201000000303');
    const me = await api.get('/api/auth/me', { token: session.accessToken });
    expect(me.body.user.role).toBe('admin');
    expect(me.body.permissions.canManageAnnouncements).toBe(true);
    expect(me.body.permissions.canReviewMerchants).toBe(false);
    expect(me.body.permissions.canManageAdmins).toBe(false);
  });

  it('replaces an admin permission set', async () => {
    const created = await api.post(
      '/api/admin/admins',
      { mobile: '+201000000304', permissions: ['prices'] },
      { token: superToken },
    );
    const updated = await api.patch(
      `/api/admin/admins/${created.body.admin.id}/permissions`,
      { permissions: ['prices', 'merchant_reviews'] },
      { token: superToken },
    );
    expect(updated.status).toBe(200);
    expect(updated.body.admin.permissions).toEqual(['prices', 'merchant_reviews']);
  });

  it('keeps admin management away from ordinary admins', async () => {
    const response = await api.get('/api/admin/admins', { token: reviewToken });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('guards admin routes by permission, not by the role name', async () => {
    const denied = await api.get('/api/admin/merchants', { token: pricesToken });
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN_PERMISSION');

    const allowed = await api.get('/api/admin/merchants', { token: reviewToken });
    expect(allowed.status).toBe(200);

    const buyer = await signIn(api, '+201000000305');
    const notAnAdmin = await api.get('/api/admin/merchants', { token: buyer.accessToken });
    expect(notAnAdmin.status).toBe(403);
    expect(notAnAdmin.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('lists the review queue with pagination and totals', async () => {
    await createMerchant(api, reviewToken, { mobile: '+201000000310', approve: false });
    await createMerchant(api, reviewToken, { mobile: '+201000000311', approve: false });

    const response = await api.get('/api/admin/merchants', {
      token: reviewToken,
      query: { status: 'under_review', page: 1, limit: 1 },
    });
    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
    expect(response.body.limit).toBe(1);
    expect(response.body.total).toBeGreaterThanOrEqual(2);
    expect(response.body.merchants[0].status).toBe('under_review');
  });

  it('rejects an unknown status filter', async () => {
    const response = await api.get('/api/admin/merchants', {
      token: reviewToken,
      query: { status: 'banana' },
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('refuses to approve a merchant with no identity document at all', async () => {
    const merchant = await createMerchant(api, reviewToken, {
      mobile: '+201000000312',
      approve: false,
    });
    const refused = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/approve`,
      {},
      { token: reviewToken },
    );
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe('MERCHANT_PROFILE_INCOMPLETE');
    // Approval needs one identity document. With nothing on file the reviewer is told
    // about both paths: the commercial registry, or a national ID photo.
    expect(refused.body.error.details.map((issue: any) => issue.field).sort()).toEqual([
      'commercialRegistryNumber',
      'nationalIdPhoto',
      'registryPhoto',
    ]);

    const me = await api.get('/api/merchants/me', { token: merchant.accessToken });
    expect(me.body.merchant.status).toBe('under_review');
  });

  it('refuses to approve on the registry number alone', async () => {
    const merchant = await createMerchant(api, reviewToken, {
      mobile: '+201000000319',
      approve: false,
      commercialRegistryNumber: 'CR-2024-11999',
    });
    const refused = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/approve`,
      {},
      { token: reviewToken },
    );
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe('MERCHANT_PROFILE_INCOMPLETE');
    expect(refused.body.error.details).toEqual([
      expect.objectContaining({ field: 'registryPhoto' }),
      expect.objectContaining({ field: 'nationalIdPhoto' }),
    ]);
  });

  it('refuses to approve on the registry photo alone', async () => {
    const merchant = await createMerchant(api, reviewToken, {
      mobile: '+201000000320',
      approve: false,
      registryPhoto: true,
    });
    const refused = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/approve`,
      {},
      { token: reviewToken },
    );
    expect(refused.status).toBe(400);
    expect(refused.body.error.details).toEqual([
      expect.objectContaining({ field: 'commercialRegistryNumber' }),
      expect.objectContaining({ field: 'nationalIdPhoto' }),
    ]);
  });

  it('approves once the number and the photo are on file, and needs nothing else', async () => {
    const merchant = await createMerchant(api, reviewToken, {
      mobile: '+201000000318',
      approve: false,
    });
    const updated = await api.patch(
      '/api/merchants/me',
      { commercialRegistryNumber: 'CR-2024-90210' },
      { token: merchant.accessToken },
    );
    expect(updated.status).toBe(200);

    const uploaded = await api.upload('/api/merchants/me/registry-photo', {
      token: merchant.accessToken,
    });
    expect(uploaded.status).toBe(201);
    const photoKey = uploaded.body.merchant.files.registryPhotoKey;
    expect(photoKey).toMatch(/^registry\/[a-f0-9]{24}\//);

    const approved = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/approve`,
      {},
      { token: reviewToken },
    );
    expect(approved.status).toBe(201);
    expect(approved.body.alreadyApproved).toBe(false);
    expect(approved.body.merchant.status).toBe('approved');
    expect(approved.body.merchant.statusReason).toBeNull();
    expect(approved.body.merchant.commercialRegistryNumber).toBe('CR-2024-90210');
    expect(approved.body.merchant.files.registryPhotoKey).toBe(photoKey);
    // Everything else stays optional.
    expect(approved.body.merchant.address).toBeNull();
    expect(approved.body.merchant.files.logo).toBeNull();
    expect(approved.body.merchant.taxCardNumber).toBeNull();

    const me = await api.get('/api/merchants/me', { token: merchant.accessToken });
    expect(me.body.merchant.status).toBe('approved');
  });

  it('records who approved the merchant and when', async () => {
    const merchant = await createMerchant(api, reviewToken, {
      mobile: '+201000000313',
      approve: false,
      commercialRegistryNumber: 'CR-2022-30303',
      registryPhoto: true,
    });
    const approved = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/approve`,
      {},
      { token: reviewToken },
    );
    expect(approved.body.merchant.reviewedBy).toBeTruthy();
    expect(approved.body.merchant.reviewedAt).toBeTruthy();
  });

  it('approves twice without changing anything the second time', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000314' });
    const again = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/approve`,
      {},
      { token: reviewToken },
    );
    expect(again.status).toBe(201);
    expect(again.body.alreadyApproved).toBe(true);
  });

  it('rejects with a reason the merchant can read, and requires that reason', async () => {
    const merchant = await createMerchant(api, reviewToken, {
      mobile: '+201000000315',
      approve: false,
    });

    const missingReason = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/reject`,
      {},
      { token: reviewToken },
    );
    expect(missingReason.status).toBe(400);
    expect(missingReason.body.error.code).toBe('VALIDATION_ERROR');

    const rejected = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/reject`,
      { reason: 'الصور غير واضحة' },
      { token: reviewToken },
    );
    expect(rejected.status).toBe(201);
    expect(rejected.body.merchant.status).toBe('rejected');
    expect(rejected.body.merchant.statusReason).toBe('الصور غير واضحة');

    const check = await api.get('/api/merchants/me/trading-check', {
      token: merchant.accessToken,
    });
    expect(check.status).toBe(403);
    expect(check.body.error.code).toBe('MERCHANT_NOT_APPROVED');
  });

  it('suspends an approved merchant and reinstates him', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000316' });

    const suspended = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/suspend`,
      { reason: 'إيقاف مؤقت للتحقق' },
      { token: reviewToken },
    );
    expect(suspended.status).toBe(201);
    expect(suspended.body.merchant.status).toBe('suspended');

    const approveWhileSuspended = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/approve`,
      {},
      { token: reviewToken },
    );
    expect(approveWhileSuspended.status).toBe(409);
    expect(approveWhileSuspended.body.error.code).toBe('MERCHANT_SUSPENDED');

    const reinstated = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/reinstate`,
      {},
      { token: reviewToken },
    );
    expect(reinstated.status).toBe(201);
    expect(reinstated.body.merchant.status).toBe('approved');
    expect(reinstated.body.merchant.statusReason).toBeNull();
  });

  it('refuses to suspend a merchant who was never approved', async () => {
    const merchant = await createMerchant(api, reviewToken, {
      mobile: '+201000000317',
      approve: false,
    });
    const response = await api.post(
      `/api/admin/merchants/${merchant.merchantId}/suspend`,
      { reason: 'قبل الموافقة' },
      { token: reviewToken },
    );
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('answers a missing merchant with 404 and a malformed id with 400', async () => {
    const missing = await api.get('/api/admin/merchants/6b2279e0af890c0c1ffce8e0', {
      token: reviewToken,
    });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('MERCHANT_NOT_FOUND');

    const malformed = await api.get('/api/admin/merchants/xyz', { token: reviewToken });
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('VALIDATION_ERROR');
  });
});
