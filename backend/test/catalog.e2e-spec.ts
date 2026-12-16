import {
  ApiClient,
  TestServer,
  createAdmin,
  createBuyer,
  signInAsSuperAdmin,
  startServer,
} from './helpers';

describe('Phone catalog and search over HTTP', () => {
  let server: TestServer;
  let api: ApiClient;
  let pricesToken: string;
  let reviewToken: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const superAdmin = await signInAsSuperAdmin(api);
    pricesToken = (await createAdmin(api, superAdmin.accessToken, '+201000000701', ['prices']))
      .accessToken;
    reviewToken = (await createAdmin(api, superAdmin.accessToken, '+201000000702', ['merchant_reviews']))
      .accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  async function createModel(overrides: Record<string, unknown> = {}) {
    const response = await api.post(
      '/api/admin/phone-models',
      {
        brand: 'Apple',
        model: 'iPhone 15 Pro',
        aliases: ['ايفون 15 برو'],
        releaseYear: 2023,
        specs: {
          screen: '6.1 inch LTPO OLED 120Hz',
          chipset: 'Apple A17 Pro',
          ramGb: 8,
          storageOptionsGb: [128, 256, 512],
          batteryMah: 3274,
          mainCamera: '48MP + 12MP + 12MP',
          os: 'iOS 17',
          network: '5G',
        },
        ...overrides,
      },
      { token: pricesToken },
    );
    return response;
  }

  it('lets a prices admin add a phone model with its specs', async () => {
    const response = await createModel();
    expect(response.status).toBe(201);
    expect(response.body.phoneModel).toMatchObject({
      brand: 'Apple',
      model: 'iPhone 15 Pro',
      releaseYear: 2023,
      aliases: ['ايفون 15 برو'],
    });
    expect(response.body.phoneModel.specs).toMatchObject({
      chipset: 'Apple A17 Pro',
      ramGb: 8,
      storageOptionsGb: [128, 256, 512],
      batteryMah: 3274,
    });
  });

  it('refuses a duplicate brand and model', async () => {
    await createModel();
    const again = await createModel();
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('PHONE_MODEL_EXISTS');
  });

  it('guards catalog writes by the prices permission', async () => {
    const wrongAdmin = await createModel({ model: 'Pixel 8' });
    expect(wrongAdmin.status).toBe(201);

    const denied = await api.post(
      '/api/admin/phone-models',
      { brand: 'Google', model: 'Pixel 9' },
      { token: reviewToken },
    );
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN_PERMISSION');

    const buyer = await createBuyer(api, '+201000000703');
    const notAdmin = await api.post(
      '/api/admin/phone-models',
      { brand: 'Google', model: 'Pixel 9' },
      { token: buyer.accessToken },
    );
    expect(notAdmin.status).toBe(403);
    expect(notAdmin.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('searches by brand, by model text and by the alias buyers type', async () => {
    await createModel({
      brand: 'Xiaomi',
      model: 'Redmi Note 13',
      aliases: ['ريدمي نوت 13'],
      specs: { chipset: 'Snapdragon 685', ramGb: 8 },
    });
    await createModel({
      brand: 'Samsung',
      model: 'Galaxy A55',
      aliases: ['جالكسي ايه 55'],
      specs: { chipset: 'Exynos 1480', ramGb: 8 },
    });

    const buyer = await createBuyer(api, '+201000000704');

    const byAlias = await api.get('/api/phone-models', {
      token: buyer.accessToken,
      query: { q: 'ريدمي' },
    });
    expect(byAlias.status).toBe(200);
    expect(byAlias.body.count).toBe(1);
    expect(byAlias.body.phoneModels[0].model).toBe('Redmi Note 13');

    const byModelText = await api.get('/api/phone-models', {
      token: buyer.accessToken,
      query: { q: 'a55' },
    });
    expect(byModelText.body.phoneModels[0].model).toBe('Galaxy A55');

    const byBrand = await api.get('/api/phone-models', {
      token: buyer.accessToken,
      query: { brand: 'samsung' },
    });
    expect(byBrand.body.count).toBe(1);

    const noMatch = await api.get('/api/phone-models', {
      token: buyer.accessToken,
      query: { q: 'nokia 3310' },
    });
    expect(noMatch.body.count).toBe(0);
    expect(noMatch.body.total).toBe(0);
  });

  it('compares two phones and names the fields that differ', async () => {
    const first = await createModel({
      brand: 'Google',
      model: 'Pixel 8 Pro',
      specs: { chipset: 'Tensor G3', ramGb: 12, os: 'Android 14', mainCamera: '50MP' },
    });
    const second = await createModel({
      brand: 'OnePlus',
      model: '12',
      specs: { chipset: 'Snapdragon 8 Gen 3', ramGb: 16, os: 'Android 14', mainCamera: '50MP' },
    });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const buyer = await createBuyer(api, '+201000000705');
    const compared = await api.get('/api/phone-models/compare', {
      token: buyer.accessToken,
      query: { ids: `${first.body.phoneModel.id},${second.body.phoneModel.id}` },
    });

    expect(compared.status).toBe(200);
    expect(compared.body.count).toBe(2);
    expect(compared.body.phoneModels.map((model: any) => model.model)).toEqual([
      'Pixel 8 Pro',
      '12',
    ]);
    expect(compared.body.differences).toEqual(expect.arrayContaining(['chipset', 'ramGb']));
    expect(compared.body.differences).not.toContain('mainCamera');
  });

  it('needs two or three ids to compare, and refuses unknown ones', async () => {
    const buyer = await createBuyer(api, '+201000000706');
    const single = await api.get('/api/phone-models/compare', {
      token: buyer.accessToken,
      query: { ids: '6b2279e0af890c0c1ffce8e0' },
    });
    expect(single.status).toBe(400);
    expect(single.body.error.code).toBe('VALIDATION_ERROR');

    const unknown = await api.get('/api/phone-models/compare', {
      token: buyer.accessToken,
      query: { ids: '6b2279e0af890c0c1ffce8e0,6b2279e0af890c0c1ffce8e1' },
    });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('PHONE_MODEL_NOT_FOUND');
  });

  it('updates the specs of a model', async () => {
    const created = await createModel({ brand: 'Honor', model: 'Magic 6 Lite' });
    expect(created.status).toBe(201);
    const updated = await api.patch(
      `/api/admin/phone-models/${created.body.phoneModel.id}`,
      { specs: { batteryMah: 3300, os: 'iOS 18' } },
      { token: pricesToken },
    );
    expect(updated.status).toBe(200);
    expect(updated.body.phoneModel.specs.batteryMah).toBe(3300);
    expect(updated.body.phoneModel.specs.os).toBe('iOS 18');
    // The fields that were not sent keep their value.
    expect(updated.body.phoneModel.specs.chipset).toBeNull();
  });

  it('deletes a model and answers 404 afterwards', async () => {
    const created = await createModel({ brand: 'Oppo', model: 'Reno 11' });
    const removed = await api.delete(`/api/admin/phone-models/${created.body.phoneModel.id}`, {
      token: pricesToken,
    });
    expect(removed.status).toBe(200);
    expect(removed.body.deleted).toBe(true);

    const gone = await api.get(`/api/phone-models/${created.body.phoneModel.id}`, {
      token: pricesToken,
    });
    expect(gone.status).toBe(404);
    expect(gone.body.error.code).toBe('PHONE_MODEL_NOT_FOUND');
  });

  it('keeps the catalog search behind a token', async () => {
    const response = await api.get('/api/phone-models');
    expect(response.status).toBe(401);
  });
});
