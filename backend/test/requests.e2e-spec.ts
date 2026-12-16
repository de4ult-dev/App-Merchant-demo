import {
  ApiClient,
  TestServer,
  createAdmin,
  createBuyer,
  createMerchant,
  signIn,
  signInAsSuperAdmin,
  startServer,
} from './helpers';

describe('Requests over HTTP', () => {
  let server: TestServer;
  let api: ApiClient;
  let reviewToken: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const superAdmin = await signInAsSuperAdmin(api);
    reviewToken = (await createAdmin(api, superAdmin.accessToken, '+201000000401', ['merchant_reviews']))
      .accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  it('posts a full request', async () => {
    const buyer = await createBuyer(api, '+201000000410', 'Omar Khaled');
    const response = await api.post(
      '/api/requests',
      {
        brand: 'Apple',
        model: 'iPhone 14 Pro',
        storage: '128GB',
        condition: 'used',
        quantity: 1,
        priceHint: 30000,
        notes: 'Any colour, Cairo delivery',
      },
      { token: buyer.accessToken },
    );
    expect(response.status).toBe(201);
    expect(response.body.request).toMatchObject({
      brand: 'Apple',
      model: 'iPhone 14 Pro',
      storage: '128GB',
      condition: 'used',
      quantity: 1,
      priceHint: 30000,
      currency: 'EGP',
      status: 'open',
      offersCount: 0,
      winningOffer: null,
    });
    expect(response.body.request.buyer.name).toBe('Omar Khaled');
  });

  it('accepts an empty body: any phone, any condition, quantity 1', async () => {
    const buyer = await createBuyer(api, '+201000000411');
    const response = await api.post('/api/requests', {}, { token: buyer.accessToken });
    expect(response.status).toBe(201);
    expect(response.body.request).toMatchObject({
      brand: null,
      model: null,
      storage: null,
      condition: null,
      quantity: 1,
      priceHint: null,
      notes: null,
      status: 'open',
    });
  });

  it('treats an empty string as an open field', async () => {
    const buyer = await createBuyer(api, '+201000000412');
    const response = await api.post(
      '/api/requests',
      { brand: '', model: '  ', condition: '', notes: '' },
      { token: buyer.accessToken },
    );
    expect(response.status).toBe(201);
    expect(response.body.request.brand).toBeNull();
    expect(response.body.request.model).toBeNull();
    expect(response.body.request.condition).toBeNull();
    expect(response.body.request.notes).toBeNull();
  });

  it('rejects a bad condition and an impossible quantity', async () => {
    const buyer = await createBuyer(api, '+201000000413');
    const badCondition = await api.post(
      '/api/requests',
      { condition: 'broken' },
      { token: buyer.accessToken },
    );
    expect(badCondition.status).toBe(400);
    expect(badCondition.body.error.code).toBe('VALIDATION_ERROR');
    expect(badCondition.body.error.details[0].field).toBe('condition');

    const badQuantity = await api.post(
      '/api/requests',
      { quantity: 5000 },
      { token: buyer.accessToken },
    );
    expect(badQuantity.status).toBe(400);
  });

  it('keeps a merchant from posting a request', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000414' });
    const response = await api.post('/api/requests', { brand: 'Samsung' }, {
      token: merchant.accessToken,
    });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('shows an approved merchant only the open requests', async () => {
    const merchant = await createMerchant(api, reviewToken, { mobile: '+201000000415' });
    const buyer = await createBuyer(api, '+201000000416');
    const open = await api.post('/api/requests', { brand: 'Nokia' }, { token: buyer.accessToken });
    const toCancel = await api.post('/api/requests', { brand: 'Sony' }, {
      token: buyer.accessToken,
    });
    await api.patch(`/api/requests/${toCancel.body.request.id}/cancel`, {}, {
      token: buyer.accessToken,
    });

    const list = await api.get('/api/requests', { token: merchant.accessToken });
    expect(list.status).toBe(200);
    const ids = list.body.requests.map((request: any) => request.id);
    expect(ids).toContain(open.body.request.id);
    expect(ids).not.toContain(toCancel.body.request.id);
    expect(list.body.requests.every((request: any) => request.status === 'open')).toBe(true);
  });

  it('shows a buyer their own requests in any status', async () => {
    const buyer = await createBuyer(api, '+201000000417');
    const first = await api.post('/api/requests', { brand: 'Xiaomi' }, { token: buyer.accessToken });
    await api.patch(`/api/requests/${first.body.request.id}/cancel`, {}, {
      token: buyer.accessToken,
    });
    const mine = await api.get('/api/requests/mine', { token: buyer.accessToken });
    expect(mine.status).toBe(200);
    expect(mine.body.count).toBe(1);
    expect(mine.body.requests[0].status).toBe('cancelled');
  });

  it('filters by brand and model without letting a regex through', async () => {
    const buyer = await createBuyer(api, '+201000000418');
    await api.post('/api/requests', { brand: 'OnePlus', model: 'Nord 3' }, {
      token: buyer.accessToken,
    });
    const admin = await signInAsSuperAdmin(api);
    const filtered = await api.get('/api/requests', {
      token: admin.accessToken,
      query: { brand: 'oneplus' },
    });
    expect(filtered.body.count).toBe(1);

    const regexAttempt = await api.get('/api/requests', {
      token: admin.accessToken,
      query: { brand: '.*' },
    });
    expect(regexAttempt.body.count).toBe(0);
  });

  it('hides another buyer\'s request', async () => {
    const owner = await createBuyer(api, '+201000000419');
    const other = await createBuyer(api, '+201000000420');
    const created = await api.post('/api/requests', { brand: 'Huawei' }, {
      token: owner.accessToken,
    });

    const denied = await api.get(`/api/requests/${created.body.request.id}`, {
      token: other.accessToken,
    });
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('REQUEST_FORBIDDEN');

    const allowed = await api.get(`/api/requests/${created.body.request.id}`, {
      token: owner.accessToken,
    });
    expect(allowed.status).toBe(200);
  });

  it('lets only the owner cancel, and only while open', async () => {
    const owner = await createBuyer(api, '+201000000421');
    const other = await createBuyer(api, '+201000000422');
    const created = await api.post('/api/requests', { brand: 'Realme' }, {
      token: owner.accessToken,
    });
    const id = created.body.request.id;

    const notOwner = await api.patch(`/api/requests/${id}/cancel`, {}, {
      token: other.accessToken,
    });
    expect(notOwner.status).toBe(403);
    expect(notOwner.body.error.code).toBe('NOT_REQUEST_OWNER');

    const cancelled = await api.patch(`/api/requests/${id}/cancel`, {}, {
      token: owner.accessToken,
    });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.request.status).toBe('cancelled');
    expect(cancelled.body.request.cancelledAt).toBeTruthy();

    const again = await api.patch(`/api/requests/${id}/cancel`, {}, { token: owner.accessToken });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('REQUEST_NOT_OPEN');
  });

  it('answers a missing request with 404', async () => {
    const buyer = await createBuyer(api, '+201000000423');
    const response = await api.get('/api/requests/6b2279e0af890c0c1ffce8e0', {
      token: buyer.accessToken,
    });
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('REQUEST_NOT_FOUND');
  });

  it('needs a token for every request route', async () => {
    const response = await api.get('/api/requests');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('MISSING_TOKEN');
  });

  it('lets an admin see every request', async () => {
    const buyer = await createBuyer(api, '+201000000424');
    await api.post('/api/requests', { brand: 'Vivo' }, { token: buyer.accessToken });
    const admin = await signInAsSuperAdmin(api);
    const list = await api.get('/api/requests', { token: admin.accessToken });
    expect(list.status).toBe(200);
    expect(list.body.total).toBeGreaterThanOrEqual(1);
  });
});
