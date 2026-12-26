import { TestServer, startServer, signIn, FIXED_CODE, SUPER_ADMIN_MOBILE, client } from './helpers';

describe('Auth over HTTP', () => {
  let server: TestServer;
  let api: TestServer['api'];

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
  });

  afterAll(async () => {
    await server.close();
  });

  it('serves a health check outside /api', async () => {
    const response = await api.get('/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(typeof response.body.uptimeSeconds).toBe('number');
  });

  it('serves the generated Swagger document', async () => {
    const response = await api.get('/docs-json');
    expect(response.status).toBe(200);
    expect(response.body.paths['/api/auth/otp/verify']).toBeDefined();
    expect(response.body.paths['/api/admin/merchants/{id}/approve']).toBeDefined();
    expect(response.body.paths['/api/requests/{id}/pick']).toBeDefined();
    expect(response.body.components.securitySchemes.bearer).toBeDefined();
  });

  it('asks for a code without ever returning it', async () => {
    const response = await api.post('/api/auth/otp/request', { mobile: '+201000000101' });
    expect(response.status).toBe(201);
    expect(response.body.sent).toBe(true);
    expect(response.body.mobile).toBe('+201000000101');
    expect(JSON.stringify(response.body)).not.toContain(FIXED_CODE);
  });

  it('creates the account on the first code and returns an access and a refresh token', async () => {
    const session = await signIn(api, '+201000000102', { name: 'Omar Khaled' });
    expect(session.accessToken).toBeTruthy();
    expect(session.refreshToken).toBeTruthy();
    expect(session.tokenType).toBe('Bearer');
    expect(session.user.role).toBe('user');
    expect(session.user.name).toBe('Omar Khaled');
    expect(session.user.mobile).toBe('+201000000102');
    expect(session.user.merchantStatus).toBeNull();
  });

  it('stores an Egyptian local number and its international form as one account', async () => {
    const local = await signIn(api, '01000000103', { name: 'Local Number' });
    expect(local.user.mobile).toBe('+201000000103');
    const international = await signIn(api, '+201000000103');
    expect(international.user.id).toBe(local.user.id);
  });

  it('rejects a wrong code', async () => {
    await api.post('/api/auth/otp/request', { mobile: '+201000000104' });
    const response = await api.post('/api/auth/otp/verify', {
      mobile: '+201000000104',
      code: '999999',
    });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_OTP');
  });

  it('rejects a code that was never requested', async () => {
    const response = await api.post('/api/auth/otp/verify', {
      mobile: '+201000000105',
      code: FIXED_CODE,
    });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('OTP_EXPIRED');
  });

  it('locks the code after too many wrong attempts', async () => {
    await api.post('/api/auth/otp/request', { mobile: '+201000000106' });
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const wrong = await api.post('/api/auth/otp/verify', {
        mobile: '+201000000106',
        code: '000000',
      });
      expect(wrong.status).toBe(401);
    }
    const fifth = await api.post('/api/auth/otp/verify', { mobile: '+201000000106', code: '000000' });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe('OTP_TOO_MANY_ATTEMPTS');

    // Even the right code is refused now: a new one has to be requested.
    const rightCode = await api.post('/api/auth/otp/verify', {
      mobile: '+201000000106',
      code: FIXED_CODE,
    });
    expect(rightCode.status).toBe(401);
  });

  it('refuses a second code inside the cooldown', async () => {
    const config = server.config.otp as any;
    const original = config.resendCooldownSeconds;
    config.resendCooldownSeconds = 60;
    try {
      await api.post('/api/auth/otp/request', { mobile: '+201000000107' });
      const second = await api.post('/api/auth/otp/request', { mobile: '+201000000107' });
      expect(second.status).toBe(429);
      expect(second.body.error.code).toBe('OTP_COOLDOWN');
    } finally {
      config.resendCooldownSeconds = original;
    }
  });

  it('burns a code once it is used', async () => {
    await api.post('/api/auth/otp/request', { mobile: '+201000000108' });
    const first = await api.post('/api/auth/otp/verify', {
      mobile: '+201000000108',
      code: FIXED_CODE,
    });
    expect(first.status).toBe(201);
    const replay = await api.post('/api/auth/otp/verify', {
      mobile: '+201000000108',
      code: FIXED_CODE,
    });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('OTP_EXPIRED');
  });

  it('reports what the account may do', async () => {
    const session = await signIn(api, '+201000000109');
    const me = await api.get('/api/auth/me', { token: session.accessToken });
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(session.user.id);
    expect(me.body.permissions).toMatchObject({
      canTrade: false,
      canPostRequests: true,
      canReviewMerchants: false,
      canManageAdmins: false,
    });
  });

  it('needs a token on a protected route', async () => {
    const missing = await api.get('/api/auth/me');
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('MISSING_TOKEN');

    const garbage = await api.get('/api/auth/me', { token: 'not-a-token' });
    expect(garbage.status).toBe(401);
    expect(garbage.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rotates the refresh token and refuses the used one', async () => {
    const session = await signIn(api, '+201000000110');
    const refreshed = await api.post('/api/auth/refresh', { refreshToken: session.refreshToken });
    expect(refreshed.status).toBe(201);
    expect(refreshed.body.refreshToken).not.toBe(session.refreshToken);
    expect(refreshed.body.user.id).toBe(session.user.id);

    const replay = await api.post('/api/auth/refresh', { refreshToken: session.refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('INVALID_REFRESH_TOKEN');

    const working = await api.get('/api/auth/me', { token: refreshed.body.accessToken });
    expect(working.status).toBe(200);
  });

  it('refuses an access token used as a refresh token', async () => {
    const session = await signIn(api, '+201000000111');
    const response = await api.post('/api/auth/refresh', { refreshToken: session.accessToken });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('signs a device out on logout', async () => {
    const session = await signIn(api, '+201000000112');
    const logout = await api.post('/api/auth/logout', { refreshToken: session.refreshToken }, {
      token: session.accessToken,
    });
    expect(logout.status).toBe(201);
    const after = await api.post('/api/auth/refresh', { refreshToken: session.refreshToken });
    expect(after.status).toBe(401);
  });

  it('updates the account name', async () => {
    const session = await signIn(api, '+201000000113');
    const updated = await api.patch('/api/auth/me', { name: 'Ahmed Essam' }, {
      token: session.accessToken,
    });
    expect(updated.status).toBe(200);
    expect(updated.body.user.name).toBe('Ahmed Essam');
  });

  it('lists signed-in devices and revokes one', async () => {
    const first = await signIn(api, '+201000000114', { device: { deviceId: 'phone-a', platform: 'ios' } });
    const second = await signIn(api, '+201000000114', { device: { deviceId: 'phone-b', platform: 'android' } });

    const devices = await api.get('/api/auth/devices', { token: first.accessToken });
    expect(devices.status).toBe(200);
    expect(devices.body.count).toBe(2);
    expect(devices.body.devices.map((device: any) => device.deviceId).sort()).toEqual([
      'phone-a',
      'phone-b',
    ]);

    const revoked = await api.delete('/api/auth/devices/phone-a', { token: first.accessToken });
    expect(revoked.status).toBe(200);
    // The revoked device's access token stops working at once.
    expect((await api.get('/api/auth/devices', { token: first.accessToken })).status).toBe(401);
    const after = await api.get('/api/auth/devices', { token: second.accessToken });
    expect(after.body.count).toBe(1);

    const oldRefresh = await api.post('/api/auth/refresh', { refreshToken: first.refreshToken });
    expect(oldRefresh.status).toBe(401);
  });

  it('keeps the super admin able to manage admins', async () => {
    const superAdmin = await signIn(api, SUPER_ADMIN_MOBILE);
    const me = await api.get('/api/auth/me', { token: superAdmin.accessToken });
    expect(me.body.user.role).toBe('super_admin');
    expect(me.body.permissions.canManageAdmins).toBe(true);
    expect(me.body.permissions.canReviewMerchants).toBe(true);
  });

  it('answers an unknown route with the error envelope', async () => {
    const session = await signIn(api, '+201000000115');
    const response = await api.get('/api/nope', { token: session.accessToken });
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('answers a malformed id with a validation error', async () => {
    const session = await signIn(api, '+201000000116');
    const response = await api.get('/api/requests/not-an-id', { token: session.accessToken });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].field).toBe('id');
  });

  it('rejects a malformed JSON body', async () => {
    const response = await fetch(`${server.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mobile": ',
    });
    const body = await response.json();
    expect(response.status).toBe(400);
    expect(body.error.code).toBe('INVALID_JSON');
  });
});
