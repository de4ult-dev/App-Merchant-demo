import { TestServer, connectSocket, signIn, signInAsSuperAdmin, startServer, waitForSession } from './helpers';

/** Sets env vars for one server and restores them after, since suites share one process. */
function withEnv(vars: Record<string, string>) {
  const saved: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(vars)) {
    saved[key] = process.env[key];
    process.env[key] = value;
  }
  return () => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

describe('Sessions', () => {
  let server: TestServer;
  let api: TestServer['api'];

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
  });

  afterAll(async () => {
    await server.close();
  });

  it('rejects the access token as soon as the device signs out', async () => {
    const session = await signIn(api, '+201000000501');
    expect((await api.get('/api/auth/me', { token: session.accessToken })).status).toBe(200);

    const out = await api.post('/api/auth/logout', { refreshToken: session.refreshToken }, { token: session.accessToken });
    expect(out.status).toBe(201);

    const after = await api.get('/api/auth/me', { token: session.accessToken });
    expect(after.status).toBe(401);
    expect(after.body.error.code).toBe('SESSION_REVOKED');
  });

  it('closes the sockets of a device that was signed out from another one', async () => {
    const phone = await signIn(api, '+201000000502', { device: { deviceId: 'phone', platform: 'android' } });
    const laptop = await signIn(api, '+201000000502', { device: { deviceId: 'laptop', platform: 'web' } });
    const socket = await connectSocket(server.baseUrl, phone.accessToken);
    await waitForSession(socket);
    const closed = new Promise<string>((resolve) => socket.on('disconnect', (reason) => resolve(reason)));

    const revoked = await api.delete('/api/auth/devices/phone', { token: laptop.accessToken });
    expect(revoked.status).toBe(200);

    expect(await closed).toBe('io server disconnect');
    expect((await api.get('/api/auth/me', { token: phone.accessToken })).status).toBe(401);
    expect((await api.get('/api/auth/me', { token: laptop.accessToken })).status).toBe(200);
    socket.close();
  });

  it('gives admins a shorter refresh token than merchants', async () => {
    const admin = await signInAsSuperAdmin(api);
    const merchant = await signIn(api, '+201000000503');
    expect((admin as any).refreshExpiresIn).toBe('12h');
    expect((merchant as any).refreshExpiresIn).toBe('30d');
  });

  it('sends security headers and does not echo bad ids back', async () => {
    const session = await signIn(api, '+201000000504');
    const response = await api.post('/api/notifications/not-an-id/read', {}, { token: session.accessToken });
    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).not.toContain('not-an-id');

    const raw = await fetch(`${server.baseUrl}/health`);
    expect(raw.headers.get('x-content-type-options')).toBe('nosniff');
    expect(raw.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(raw.headers.get('x-powered-by')).toBeNull();
  });
});

describe('OTP limits', () => {
  let server: TestServer;
  let restore: () => void;

  beforeAll(async () => {
    restore = withEnv({ OTP_DAILY_LIMIT: '3' });
    server = await startServer();
  });

  afterAll(async () => {
    await server.close();
    restore();
  });

  it('stops sending codes to one number after the daily limit', async () => {
    const mobile = '+201000000511';
    for (let i = 0; i < 3; i++) {
      expect((await server.api.post('/api/auth/otp/request', { mobile })).status).toBe(201);
    }
    const blocked = await server.api.post('/api/auth/otp/request', { mobile });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('OTP_DAILY_LIMIT');
  });
});

describe('Rate limiting', () => {
  let server: TestServer;
  let restore: () => void;

  beforeAll(async () => {
    restore = withEnv({ THROTTLE_ENABLED: 'true', THROTTLE_OTP_PER_MINUTE: '2', THROTTLE_PER_MINUTE: '1000' });
    server = await startServer();
  });

  afterAll(async () => {
    await server.close();
    restore();
  });

  it('limits code requests per IP, whatever the number', async () => {
    const statuses: number[] = [];
    for (const mobile of ['+201000000521', '+201000000522', '+201000000523']) {
      statuses.push((await server.api.post('/api/auth/otp/request', { mobile })).status);
    }
    expect(statuses).toEqual([201, 201, 429]);
  });

  it('leaves ordinary routes under the default limit', async () => {
    expect((await server.api.get('/health')).status).toBe(200);
  });
});
