#!/usr/bin/env node
/**
 * Smoke run against a real server: real HTTP, real database, real approval flow.
 * Start the API first (npm run build && MONGO_URI=... node dist/main.js), then:
 *
 *   BASE_URL=http://127.0.0.1:3000 node smoke.mjs
 *
 * It walks the merchant journey and then the saved list (patch 0009): a merchant
 * keeps an offer and an article, the list resolves both, and unsaving one kind
 * leaves the other alone.
 */
const BASE = (process.env.BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const CODE = process.env.OTP_FIXED_CODE ?? '123456';
const ADMIN_MOBILE = process.env.ADMIN_MOBILE ?? '+201000000000';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVQ4jWMQqbgzkxLMMGrAzNEwuDMaBhXDIgwAT48BHzlxePEAAAAASUVORK5CYII=',
  'base64',
);

let passed = 0;
const ok = (label) => {
  passed += 1;
  console.log(`  ok  ${label}`);
};
const die = (label, detail) => {
  console.error(`  FAIL ${label}`);
  if (detail !== undefined) console.error('       ' + JSON.stringify(detail).slice(0, 800));
  process.exit(1);
};
const check = (cond, label, detail) => (cond ? ok(label) : die(label, detail));

async function call(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + '/api' + path, { method, headers, body: payload });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  return { status: res.status, body: json };
}

async function signIn(mobile, name) {
  const requested = await call('POST', '/auth/otp/request', { body: { mobile } });
  check(requested.status === 200 || requested.status === 201, `otp requested for ${mobile}`, requested);
  const verified = await call('POST', '/auth/otp/verify', { body: { mobile, code: CODE, name } });
  check(verified.status === 200 || verified.status === 201, `signed in ${mobile}`, verified);
  return verified.body.session?.accessToken ?? verified.body.accessToken;
}

async function approvedMerchant(adminToken, mobile, shopNameAr) {
  const token = await signIn(mobile, shopNameAr);
  const applied = await call('POST', '/merchants/apply', {
    token,
    body: { contactName: shopNameAr, shopNameAr, commercialRegistryNumber: `CR-${mobile.slice(-4)}` },
  });
  check(applied.status === 201, `applied: ${shopNameAr}`, applied);
  const merchantId = applied.body.merchant.id;

  const form = new FormData();
  form.append('file', new Blob([PNG], { type: 'image/png' }), 'registry.png');
  const uploaded = await call('POST', '/merchants/me/registry-photo', { token, form });
  check(uploaded.status === 201, `registry photo uploaded: ${shopNameAr}`, uploaded);

  const approved = await call('POST', `/admin/merchants/${merchantId}/approve`, { token: adminToken, body: {} });
  check(approved.status === 201, `approved: ${shopNameAr}`, approved);
  return { token, merchantId };
}

(async () => {
  console.log(`smoke against ${BASE}`);
  const adminToken = await signIn(ADMIN_MOBILE, 'Super Admin');
  const saver = await approvedMerchant(adminToken, '+201110000001', 'محمد للموبايلات');
  const seller = await approvedMerchant(adminToken, '+201110000002', 'الحرية فون');
  const buyerToken = await signIn('+201110000003', 'Buyer');

  const request = await call('POST', '/requests', {
    token: buyerToken,
    body: { brand: 'Samsung', model: 'Galaxy A55', storage: '8/256', condition: 'new' },
  });
  check(request.status === 201, 'buyer posted a request', request);
  const requestId = request.body.request.id;

  const offer = await call('POST', `/requests/${requestId}/offers`, {
    token: seller.token,
    body: { price: 24500, condition: 'new' },
  });
  check(offer.status === 201, 'seller offered on it', offer);
  const offerId = offer.body.offer.id;

  const savedOffer = await call('PUT', `/saved/offer/${offerId}`, { token: saver.token });
  check(savedOffer.status === 200 && savedOffer.body.saved === true, 'saved the offer', savedOffer);
  const savedAgain = await call('PUT', `/saved/offer/${offerId}`, { token: saver.token });
  check(savedAgain.status === 200, 'saving twice is a no-op', savedAgain);

  const list = await call('GET', '/saved', { token: saver.token });
  check(list.status === 200 && list.body.total === 1, 'list has one row', list);
  check(list.body.counts.offer === 1 && list.body.counts.announcement === 0, 'counts are per kind', list.body.counts);
  const item = list.body.items[0];
  check(item.available === true && item.unavailableReason === null, 'the offer reads as available', item);
  check(item.offer.id === offerId && item.offer.price === 24500, 'offer fields resolved', item.offer);
  check(item.offer.merchant === undefined && Boolean(item.offer.merchantAlias), 'the seller stays anonymous', item.offer);
  check(item.request && item.request.id === requestId, 'the request it belongs to is resolved', item.request);

  const ids = await call('GET', '/saved/ids', { token: saver.token });
  check(ids.status === 200 && ids.body.offers.includes(offerId), 'bookmark ids answer', ids.body);

  const announcement = await call('POST', '/admin/announcements', {
    token: adminToken,
    body: { title: 'موعد نزول Galaxy S26', body: 'الخبر كامل هنا.', audience: 'all' },
  });
  check(announcement.status === 201, 'admin wrote an announcement', announcement);
  const announcementId = announcement.body.announcement.id;
  const published = await call('POST', `/admin/announcements/${announcementId}/publish`, { token: adminToken, body: {} });
  check(published.status === 201, 'published it', published);

  const savedArticle = await call('PUT', `/saved/announcement/${announcementId}`, { token: saver.token });
  check(savedArticle.status === 200, 'saved the article', savedArticle);
  const both = await call('GET', '/saved', { token: saver.token });
  check(both.body.total === 2 && both.body.counts.announcement === 1, 'both kinds in one list', both.body);

  const unsavedOffer = await call('DELETE', `/saved/offer/${offerId}`, { token: saver.token });
  check(unsavedOffer.status === 200 && unsavedOffer.body.saved === false, 'unsaved the offer', unsavedOffer);
  const afterUnsave = await call('GET', '/saved', { token: saver.token });
  check(afterUnsave.body.total === 1 && afterUnsave.body.counts.offer === 0, 'the article survived the unsave', afterUnsave.body);

  const withdrawn = await call('DELETE', `/offers/${offerId}`, { token: seller.token });
  check(withdrawn.status === 200, 'seller withdrew the offer', withdrawn);
  await call('PUT', `/saved/offer/${offerId}`, { token: saver.token });
  const closed = await call('GET', '/saved?kind=offer', { token: saver.token });
  check(
    closed.body.items[0].available === false && closed.body.items[0].unavailableReason === 'closed',
    'a withdrawn offer stays in the list marked closed',
    closed.body.items[0],
  );

  const missing = await call('PUT', '/saved/offer/64b7f0b6f1a2c3d4e5f60718', { token: saver.token });
  check(missing.status === 404 && missing.body.error.code === 'OFFER_NOT_FOUND', 'unknown offer is a 404', missing.body);
  const badKind = await call('PUT', `/saved/wishlist/${offerId}`, { token: saver.token });
  check(badKind.status === 400 && badKind.body.error.code === 'SAVED_KIND_INVALID', 'unknown kind is a 400', badKind.body);
  const anonymous = await call('GET', '/saved');
  check(anonymous.status === 401, 'no token is a 401', anonymous.status);

  console.log(`\nall ${passed} checks passed`);
})().catch((error) => {
  console.error('smoke crashed:', error);
  process.exit(1);
});
