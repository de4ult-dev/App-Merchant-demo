import {
  ApiClient,
  TestServer,
  createAdmin,
  createBuyer,
  createMerchant,
  signInAsSuperAdmin,
  startServer,
} from './helpers';

describe('Anonymous offers, pick and close over HTTP', () => {
  let server: TestServer;
  let api: ApiClient;
  let reviewToken: string;

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const superAdmin = await signInAsSuperAdmin(api);
    reviewToken = (await createAdmin(api, superAdmin.accessToken, '+201000000501', ['merchant_reviews']))
      .accessToken;
  });

  afterAll(async () => {
    await server.close();
  });

  async function openRequestWithTwoOffers() {
    const buyer = await createBuyer(api, '+201000000510', 'Nour Ibrahim');
    const karim = await createMerchant(api, reviewToken, {
      mobile: '+201000000511',
      contactName: 'كريم حسن',
      shopNameAr: 'موبايلات كريم',
    });
    const mona = await createMerchant(api, reviewToken, {
      mobile: '+201000000512',
      contactName: 'منى إبراهيم',
      shopNameAr: 'معرض منى',
    });

    const request = await api.post(
      '/api/requests',
      { brand: 'Apple', model: 'iPhone 15 Pro', storage: '256GB', condition: 'used', quantity: 2 },
      { token: buyer.accessToken },
    );
    const requestId = request.body.request.id;

    const karimOffer = await api.post(
      `/api/requests/${requestId}/offers`,
      { price: 44500, condition: 'new', warranty: '6 months shop warranty', deliveryTimeDays: 7 },
      { token: karim.accessToken },
    );
    const monaOffer = await api.post(
      `/api/requests/${requestId}/offers`,
      { price: 43900, warranty: '12 months shop warranty', deliveryTimeDays: 3 },
      { token: mona.accessToken },
    );

    return { buyer, karim, mona, requestId, karimOffer, monaOffer };
  }

  it('accepts an offer from an approved merchant and names it by alias', async () => {
    const { karimOffer } = await openRequestWithTwoOffers();
    expect(karimOffer.status).toBe(201);
    expect(karimOffer.body.offer.merchantAlias).toBe('Merchant #1');
    expect(karimOffer.body.offer.isMine).toBe(true);
    expect(karimOffer.body.offer.status).toBe('active');
    expect(karimOffer.body.offer.merchant).toBeUndefined();
  });

  it('keeps the merchant identity out of the offers list for the buyer', async () => {
    const { buyer, requestId } = await openRequestWithTwoOffers();
    const list = await api.get(`/api/requests/${requestId}/offers`, { token: buyer.accessToken });

    expect(list.status).toBe(200);
    expect(list.body.count).toBe(2);
    expect(list.body.offers.map((offer: any) => offer.merchantAlias)).toEqual([
      'Merchant #2',
      'Merchant #1',
    ]);
    for (const offer of list.body.offers) {
      expect(offer.merchant).toBeUndefined();
      expect(offer.isMine).toBe(false);
    }
  });

  it('keeps the identity out of the list for a competing merchant too', async () => {
    const { mona, requestId } = await openRequestWithTwoOffers();
    const list = await api.get(`/api/requests/${requestId}/offers`, { token: mona.accessToken });
    const mine = list.body.offers.find((offer: any) => offer.isMine);
    const other = list.body.offers.find((offer: any) => !offer.isMine);
    expect(mine.merchantAlias).toBe('Merchant #2');
    expect(other.merchantAlias).toBe('Merchant #1');
    expect(other.merchant).toBeUndefined();
  });

  it('shows every merchant to an admin', async () => {
    const { requestId } = await openRequestWithTwoOffers();
    const admin = await signInAsSuperAdmin(api);
    const list = await api.get(`/api/requests/${requestId}/offers`, { token: admin.accessToken });
    for (const offer of list.body.offers) {
      expect(offer.merchant).toBeTruthy();
      expect(offer.merchant.mobile).toMatch(/^\+2010/);
    }
  });

  it('refuses a second live offer on the same request', async () => {
    const { karim, requestId } = await openRequestWithTwoOffers();
    const again = await api.post(
      `/api/requests/${requestId}/offers`,
      { price: 43000 },
      { token: karim.accessToken },
    );
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('OFFER_EXISTS');
  });

  it('refuses an offer from a merchant who is not approved', async () => {
    const buyer = await createBuyer(api, '+201000000513');
    const pending = await createMerchant(api, reviewToken, {
      mobile: '+201000000514',
      approve: false,
    });
    const request = await api.post('/api/requests', { brand: 'Oppo' }, {
      token: buyer.accessToken,
    });
    const response = await api.post(
      `/api/requests/${request.body.request.id}/offers`,
      { price: 9000 },
      { token: pending.accessToken },
    );
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('MERCHANT_NOT_APPROVED');
  });

  it('refuses an offer on a request that is not open', async () => {
    const { buyer, mona, requestId } = await openRequestWithTwoOffers();
    await api.patch(`/api/requests/${requestId}/cancel`, {}, { token: buyer.accessToken });
    const response = await api.post(
      `/api/requests/${requestId}/offers`,
      { price: 41000 },
      { token: mona.accessToken },
    );
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('REQUEST_NOT_OPEN');
  });

  it('requires a price', async () => {
    const { karim, requestId } = await openRequestWithTwoOffers();
    const response = await api.post(`/api/requests/${requestId}/offers`, { notes: 'no price' }, {
      token: karim.accessToken,
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('edits and withdraws an offer while the request is open', async () => {
    const { karim, requestId } = await openRequestWithTwoOffers();
    const list = await api.get(`/api/requests/${requestId}/offers`, { token: karim.accessToken });
    const mine = list.body.offers.find((offer: any) => offer.isMine);

    const updated = await api.patch(
      `/api/offers/${mine.id}`,
      { price: 41500, notes: 'second thoughts' },
      { token: karim.accessToken },
    );
    expect(updated.status).toBe(200);
    expect(updated.body.offer.price).toBe(41500);
    expect(updated.body.offer.notes).toBe('second thoughts');

    const withdrawn = await api.delete(`/api/offers/${mine.id}`, { token: karim.accessToken });
    expect(withdrawn.status).toBe(200);
    expect(withdrawn.body.offer.status).toBe('withdrawn');

    const after = await api.get(`/api/requests/${requestId}/offers`, { token: karim.accessToken });
    expect(after.body.count).toBe(1);
    expect(after.body.offers[0].merchantAlias).toBe('Merchant #2');
  });

  it('brings a withdrawn offer back with a fresh price and the same alias', async () => {
    const { karim, requestId } = await openRequestWithTwoOffers();
    const list = await api.get(`/api/requests/${requestId}/offers`, { token: karim.accessToken });
    const mine = list.body.offers.find((offer: any) => offer.isMine);
    await api.delete(`/api/offers/${mine.id}`, { token: karim.accessToken });

    const again = await api.post(
      `/api/requests/${requestId}/offers`,
      { price: 42000 },
      { token: karim.accessToken },
    );
    expect(again.status).toBe(201);
    expect(again.body.offer.merchantAlias).toBe('Merchant #1');
    expect(again.body.offer.price).toBe(42000);
  });

  it('refuses to edit someone else\'s offer', async () => {
    const { mona, requestId } = await openRequestWithTwoOffers();
    const list = await api.get(`/api/requests/${requestId}/offers`, { token: mona.accessToken });
    const other = list.body.offers.find((offer: any) => !offer.isMine);
    const response = await api.patch(`/api/offers/${other.id}`, { price: 1000 }, {
      token: mona.accessToken,
    });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('NOT_OFFER_OWNER');
  });

  it('closes the request on pick, marks the winner and opens the chat', async () => {
    const { buyer, karim, mona, requestId, monaOffer } = await openRequestWithTwoOffers();

    const picked = await api.post(
      `/api/requests/${requestId}/pick`,
      { offerId: monaOffer.body.offer.id },
      { token: buyer.accessToken },
    );
    expect(picked.status).toBe(201);
    expect(picked.body.request.status).toBe('closed');
    expect(picked.body.request.winningOffer).toBe(monaOffer.body.offer.id);
    expect(picked.body.request.chatId).toBe(picked.body.chat.id);
    expect(picked.body.winningOffer.status).toBe('won');
    expect(picked.body.winningOffer.pickedAt).toBeTruthy();
    expect(picked.body.winningOffer.merchant.name).toBe('منى إبراهيم');
    expect(picked.body.chat.participants).toHaveLength(2);
    expect(picked.body.chat.counterpart.id).toBe(mona.user.id);

    const offers = await api.get(`/api/requests/${requestId}/offers`, { token: buyer.accessToken });
    const winner = offers.body.offers.find((offer: any) => offer.status === 'won');
    const loser = offers.body.offers.find((offer: any) => offer.status === 'lost');
    expect(winner.merchant.name).toBe('منى إبراهيم');
    // The losing merchant stays anonymous even to the owner.
    expect(loser.merchant).toBeUndefined();
    expect(loser.merchantAlias).toBe('Merchant #1');

    // And the losing merchant still sees nobody by name.
    const asLoser = await api.get(`/api/requests/${requestId}/offers`, {
      token: karim.accessToken,
    });
    for (const offer of asLoser.body.offers) {
      expect(offer.merchant).toBeUndefined();
    }
  });

  it('refuses a second pick and a pick by someone else', async () => {
    const { buyer, mona, requestId, monaOffer, karimOffer } = await openRequestWithTwoOffers();

    const notOwner = await api.post(
      `/api/requests/${requestId}/pick`,
      { offerId: monaOffer.body.offer.id },
      { token: mona.accessToken },
    );
    expect(notOwner.status).toBe(403);
    expect(notOwner.body.error.code).toBe('FORBIDDEN_ROLE');

    await api.post(
      `/api/requests/${requestId}/pick`,
      { offerId: monaOffer.body.offer.id },
      { token: buyer.accessToken },
    );
    const second = await api.post(
      `/api/requests/${requestId}/pick`,
      { offerId: karimOffer.body.offer.id },
      { token: buyer.accessToken },
    );
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('REQUEST_NOT_OPEN');
  });

  it('refuses to pick a withdrawn offer or an offer from another request', async () => {
    const first = await openRequestWithTwoOffers();
    const second = await openRequestWithTwoOffers();

    const fromOtherRequest = await api.post(
      `/api/requests/${first.requestId}/pick`,
      { offerId: second.monaOffer.body.offer.id },
      { token: first.buyer.accessToken },
    );
    expect(fromOtherRequest.status).toBe(404);
    expect(fromOtherRequest.body.error.code).toBe('OFFER_NOT_FOUND');

    await api.delete(`/api/offers/${first.monaOffer.body.offer.id}`, {
      token: first.mona.accessToken,
    });
    const withdrawn = await api.post(
      `/api/requests/${first.requestId}/pick`,
      { offerId: first.monaOffer.body.offer.id },
      { token: first.buyer.accessToken },
    );
    expect(withdrawn.status).toBe(409);
    expect(withdrawn.body.error.code).toBe('OFFER_NOT_ACTIVE');
  });

  it('shows the winning merchant on the request detail once closed', async () => {
    const { buyer, requestId, monaOffer } = await openRequestWithTwoOffers();
    await api.post(
      `/api/requests/${requestId}/pick`,
      { offerId: monaOffer.body.offer.id },
      { token: buyer.accessToken },
    );
    const detail = await api.get(`/api/requests/${requestId}`, { token: buyer.accessToken });
    expect(detail.body.request.winningOfferDetail.merchant.mobile).toBe('+201000000512');
    expect(detail.body.request.chatId).toBeTruthy();
  });
});
