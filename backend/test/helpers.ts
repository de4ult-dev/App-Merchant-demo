// Test harness: boots the real Nest app on a real port, against a real MongoDB,
// and talks to it over real HTTP and real Socket.io. Nothing is mocked.

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'test-access-secret-0123456789';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ?? 'test-refresh-secret-0123456789';
process.env.JWT_ACCESS_TTL = process.env.JWT_ACCESS_TTL ?? '15m';
process.env.JWT_REFRESH_TTL = process.env.JWT_REFRESH_TTL ?? '30d';
process.env.MONGO_URI =
  process.env.TEST_MONGO_URI ?? 'mongodb://127.0.0.1:27017/phones_chat_test';
process.env.OTP_SENDER = 'log';
process.env.OTP_FIXED_CODE = '123456';
process.env.OTP_TTL_SECONDS = '300';
process.env.OTP_MAX_ATTEMPTS = '5';
process.env.OTP_RESEND_COOLDOWN_SECONDS = '0';
process.env.ADMIN_NAME = 'Test Super Admin';
process.env.ADMIN_MOBILE = '+201000000000';
process.env.ADMIN_EMAIL = 'admin@test.local';
process.env.STORAGE_DRIVER = 'local';
process.env.STORAGE_LOCAL_DIR = '/tmp/phones-chat-test-storage';
process.env.UPLOAD_MAX_BYTES = '2097152';
process.env.CORS_ORIGIN = '*';

import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection } from 'mongoose';
import { io as ioClient, Socket } from 'socket.io-client';

import { AppModule } from '../src/app.module';
import { AppConfig } from '../src/config/app-config';
import { configureApp } from '../src/bootstrap';
import { EnsureSuperAdmin } from '../src/seed/ensure-super-admin';

export const FIXED_CODE = '123456';
export const SUPER_ADMIN_MOBILE = '+201000000000';

// A 1x1 PNG, enough to prove the upload path stores and serves real bytes.
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVQ4jWMQqbgzkxLMMGrAzNEwuDMaBhXDIgwAT48BHzlxePEAAAAASUVORK5CYII=',
  'base64',
);

export interface TestServer {
  app: INestApplication;
  baseUrl: string;
  config: AppConfig;
  connection: Connection;
  api: ApiClient;
  close(): Promise<void>;
}

export interface ApiClient {
  get(path: string, options?: RequestOptions): Promise<ApiResponse>;
  post(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse>;
  patch(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse>;
  put(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse>;
  delete(path: string, options?: RequestOptions): Promise<ApiResponse>;
  upload(path: string, options: { token: string; field?: string; buffer?: Buffer; filename?: string; mimeType?: string }): Promise<ApiResponse>;
  /** A file download, keeping the bytes and the Content-Type the server sent. */
  getRaw(path: string, options?: RequestOptions): Promise<{ status: number; body: Buffer; contentType: string }>;
}

export interface RequestOptions {
  token?: string;
  query?: Record<string, unknown>;
  headers?: Record<string, string>;
}

export interface ApiResponse {
  status: number;
  body: any;
}

export async function startServer(
  options: { dropDatabase?: boolean } = {},
): Promise<TestServer> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  const config = app.get(AppConfig);
  configureApp(app, config);

  await app.init();
  const connection = app.get<Connection>(getConnectionToken());
  // A suite that has to inspect a database it built by hand keeps it.
  if (options.dropDatabase !== false) await connection.dropDatabase();
  await app.get(EnsureSuperAdmin).run();

  await app.listen(0, '127.0.0.1');
  const baseUrl = await app.getUrl();
  const url = baseUrl.replace('[::1]', '127.0.0.1');

  return {
    app,
    baseUrl: url,
    config,
    connection,
    api: client(url),
    async close() {
      await app.close();
    },
  };
}

export function client(baseUrl: string): ApiClient {
  async function request(
    method: string,
    path: string,
    options: RequestOptions & { body?: unknown } = {},
  ): Promise<ApiResponse> {
    const url = new URL(path, baseUrl);
    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
      }
    }
    const init: RequestInit = { method, headers: { ...(options.headers ?? {}) } };
    if (options.token) init.headers = { ...init.headers, authorization: `Bearer ${options.token}` };
    if (options.body !== undefined) {
      init.headers = { ...init.headers, 'content-type': 'application/json' };
      init.body = JSON.stringify(options.body);
    }
    const response = await fetch(url, init);
    const text = await response.text();
    let parsed: any = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    return { status: response.status, body: parsed };
  }

  return {
    get: (path, options) => request('GET', path, options),
    post: (path, body, options = {}) => request('POST', path, { ...options, body }),
    patch: (path, body, options = {}) => request('PATCH', path, { ...options, body }),
    put: (path, body, options = {}) => request('PUT', path, { ...options, body }),
    delete: (path, options) => request('DELETE', path, options),
    async getRaw(path, options = {}) {
      const headers: Record<string, string> = { ...(options.headers ?? {}) };
      if (options.token) headers.authorization = `Bearer ${options.token}`;
      const response = await fetch(new URL(path, baseUrl), { method: 'GET', headers });
      return {
        status: response.status,
        body: Buffer.from(await response.arrayBuffer()),
        contentType: response.headers.get('content-type') ?? '',
      };
    },
    async upload(path, { token, field = 'file', buffer = PNG, filename = 'photo.png', mimeType = 'image/png' }) {
      const form = new FormData();
      form.append(field, new Blob([new Uint8Array(buffer)], { type: mimeType }), filename);
      const response = await fetch(new URL(path, baseUrl), {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: form,
      });
      const text = await response.text();
      let parsed: any = null;
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = text;
        }
      }
      return { status: response.status, body: parsed };
    },
  };
}

/** Request a code and sign in with the fixed demo code. */
export async function signIn(
  api: ApiClient,
  mobile: string,
  extra: { name?: string; device?: Record<string, unknown> } = {},
): Promise<{ accessToken: string; refreshToken: string; tokenType: string; expiresIn: string; user: any }> {
  const requested = await api.post('/api/auth/otp/request', { mobile });
  if (requested.status !== 201) {
    throw new Error(`otp request failed: ${requested.status} ${JSON.stringify(requested.body)}`);
  }
  const verified = await api.post('/api/auth/otp/verify', {
    mobile,
    code: FIXED_CODE,
    name: extra.name,
    device: extra.device ?? { deviceId: `device-${mobile}`, platform: 'android' },
  });
  if (verified.status !== 201) {
    throw new Error(`otp verify failed: ${verified.status} ${JSON.stringify(verified.body)}`);
  }
  return verified.body;
}

export async function signInAsSuperAdmin(api: ApiClient) {
  return signIn(api, SUPER_ADMIN_MOBILE, { name: 'Test Super Admin' });
}

/** Creates an admin holding the given permissions, through the super admin's endpoint. */
export async function createAdmin(
  api: ApiClient,
  superToken: string,
  mobile: string,
  permissions: string[],
) {
  const created = await api.post(
    '/api/admin/admins',
    { mobile, name: `Admin ${mobile}`, permissions },
    { token: superToken },
  );
  if (created.status !== 201) {
    throw new Error(`create admin failed: ${created.status} ${JSON.stringify(created.body)}`);
  }
  return signIn(api, mobile);
}

/**
 * A merchant account, approved unless asked otherwise. Approval goes through the real
 * admin endpoint, so the merchant state is produced the way the product produces it.
 */
/** Uploads a real PNG as the commercial registry photo and returns its key. */
export async function uploadRegistryPhoto(api: ApiClient, token: string): Promise<string> {
  const uploaded = await api.upload('/api/merchants/me/registry-photo', { token });
  if (uploaded.status !== 201) {
    throw new Error(`registry photo upload failed: ${uploaded.status} ${JSON.stringify(uploaded.body)}`);
  }
  return uploaded.body.merchant.files.registryPhotoKey;
}

export async function createMerchant(
  api: ApiClient,
  reviewToken: string,
  options: {
    mobile: string;
    contactName?: string;
    shopNameAr?: string;
    commercialRegistryNumber?: string;
    approve?: boolean;
    /** Defaults to true whenever the merchant is approved: approval needs the photo. */
    registryPhoto?: boolean;
    /** No shop: the application carries no shop name and no registry number. */
    shopless?: boolean;
    /** Upload the national ID photo, the document a shop-less merchant is reviewed on. */
    nationalIdPhoto?: boolean;
  },
) {
  const session = await signIn(api, options.mobile, { name: options.contactName ?? 'Merchant' });
  const applied = await api.post(
    '/api/merchants/apply',
    {
      contactName: options.contactName ?? 'صاحب المحل',
      shopNameAr: options.shopless ? undefined : (options.shopNameAr ?? 'محل الموبايلات'),
      commercialRegistryNumber: options.shopless
        ? undefined
        : (options.commercialRegistryNumber ?? (options.approve === false ? undefined : 'CR-DEMO-0001')),
    },
    { token: session.accessToken },
  );
  let merchantId: string;
  if (applied.status === 201) {
    merchantId = applied.body.merchant.id;
  } else if (applied.status === 409) {
    const existing = await api.get('/api/merchants/me', { token: session.accessToken });
    merchantId = existing.body.merchant.id;
  } else {
    throw new Error(`apply failed: ${applied.status} ${JSON.stringify(applied.body)}`);
  }

  if (options.nationalIdPhoto) {
    const uploaded = await api.upload('/api/merchants/me/national-id', { token: session.accessToken });
    if (uploaded.status !== 201) {
      throw new Error(`national ID upload failed: ${uploaded.status} ${JSON.stringify(uploaded.body)}`);
    }
  } else if (options.registryPhoto ?? options.approve !== false) {
    await uploadRegistryPhoto(api, session.accessToken);
  }

  if (options.approve !== false) {
    const approved = await api.post(`/api/admin/merchants/${merchantId}/approve`, {}, {
      token: reviewToken,
    });
    if (approved.status !== 201) {
      throw new Error(`approve failed: ${approved.status} ${JSON.stringify(approved.body)}`);
    }
  }

  return { ...session, merchantId, profile: applied.body.merchant };
}

export async function createBuyer(api: ApiClient, mobile: string, name = 'Buyer') {
  return signIn(api, mobile, { name });
}

export function connectSocket(baseUrl: string, token?: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(baseUrl, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error('socket connect timeout'));
    }, 5000);
    socket.on('session', (session) => {
      (socket as any)._session = session;
    });
    socket.on('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on('connect_error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

/** The session event may arrive before a test attaches a listener, so it is kept. */
export async function waitForSession(socket: Socket, timeoutMs = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if ((socket as any)._session) return (socket as any)._session;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('timeout waiting for session');
}

export function emitWithAck(socket: Socket, event: string, payload: unknown, timeoutMs = 5000) {
  return new Promise<any>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ack for ${event}`)), timeoutMs);
    socket.emit(event, payload, (response: any) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}

export function waitForEvent(
  socket: Socket,
  event: string,
  predicate: (payload: any) => boolean = () => true,
  timeoutMs = 5000,
) {
  return new Promise<any>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timeout waiting for ${event}`));
    }, timeoutMs);
    function handler(payload: any) {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }
    socket.on(event, handler);
  });
}

/**
 * A catalog model to post against: a market post names its phone from the catalog, so a test
 * that publishes first makes sure the model exists. Returns the same id when it already does.
 */
export async function catalogModel(api: ApiClient, adminToken: string, brand: string, model: string): Promise<string> {
  const created = await api.post('/api/admin/phone-models', { brand, model }, { token: adminToken });
  const id = created.body?.phoneModel?.id ?? created.body?.model?.id ?? created.body?.id;
  if (created.status === 201 && id) return id;
  const found = await api.get(`/api/admin/phone-models?q=${encodeURIComponent(model)}&limit=50`, { token: adminToken });
  const list = found.body?.phoneModels ?? found.body?.models ?? found.body?.items ?? [];
  const hit = list.find((row: any) => row.brand === brand && (row.model === model || row.modelName === model));
  if (!hit) throw new Error(`catalog model ${brand} ${model} could not be created: ${created.status} ${JSON.stringify(created.body)}`);
  return hit.id;
}
