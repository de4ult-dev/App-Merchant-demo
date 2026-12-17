#!/usr/bin/env node
/**
 * Every endpoint, one run, against a server that is already up.
 *
 *   npm run build && npm run seed:demo && npm start      (in one terminal)
 *   node test-all.mjs                                     (in another)
 *
 * It signs in with the demo accounts, walks the whole API, and prints one PASS or
 * FAIL line per check with the method, the path and what came back. At the end it
 * prints the totals and every failure, and exits non-zero if anything failed.
 *
 * BASE_URL (default http://localhost:4000) and OTP_FIXED_CODE (default 123456) can
 * be overridden from the environment.
 *
 * It never edits the seeded demo rows. Everything it creates is its own and marked
 * TEST: accounts on +201599… numbers, a brand called TEST, its own posts, requests
 * and news. A market post and a request cannot be deleted through the API, so a run
 * leaves one closed post and one closed request behind; everything else it cleans up.
 * Running it again reuses the same TEST accounts and the same TEST model, so repeated
 * runs do not pile up.
 */
const BASE = (process.env.BASE_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const API = `${BASE}/api`;
const CODE = process.env.OTP_FIXED_CODE ?? '123456';

const PASSED = [];
const FAILED = [];
let area = '';
let count = 0;

function section(name) {
  area = name;
  console.log(`\n${name}`);
  console.log('-'.repeat(Math.max(20, name.length)));
}

async function call(method, path, { token, body, form, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(API + path, { method, headers: h, body: payload });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  return { status: res.status, body: json, headers: res.headers };
}

/** One check: run the call, let the predicate decide, print the line. */
async function check(label, method, path, options, predicate, note) {
  count += 1;
  let res;
  try {
    res = await call(method, path, options);
  } catch (error) {
    console.log(`FAIL  ${label}  [${method} ${path} -> no answer: ${error.message}]`);
    FAILED.push({ area, label, method, path, status: 'no answer', body: error.message });
    return { status: 0, body: {} };
  }

  let good = false;
  let why = '';
  try {
    good = predicate ? await predicate(res) : res.status < 400;
  } catch (error) {
    why = error.message;
  }
  const extra = note ? note(res) : '';
  console.log(
    `${good ? 'PASS' : 'FAIL'}  ${label}  [${method} ${path} -> ${res.status}${good || !res.body?.error?.code ? '' : ` ${res.body.error.code}`}]${extra ? `  ${extra}` : ''}${why ? `  (${why})` : ''}`,
  );
  if (good) PASSED.push(label);
  else FAILED.push({ area, label, method, path, status: res.status, body: res.body });
  return res;
}

const ok = (status) => (res) => res.status === status;
const oneOf = (...statuses) => (res) => statuses.includes(res.status);

/**
 * Ask for a code for every account, in parallel, before anything else.
 *
 * The server refuses a second code for the same mobile for a cooldown period, so a
 * second run a few seconds after the first has to wait it out. Asking for them all at
 * once means one wait for the whole run instead of one wait per account.
 */
async function primeCodes() {
  const mobiles = [
    DEMO.admin,
    DEMO.merchant,
    DEMO.merchant2,
    DEMO.bareShop,
    DEMO.underReview,
    DEMO.buyer,
    TEST.merchant,
    TEST.merchant2,
    TEST.merchant3,
    TEST.buyer,
    TEST.distributor,
    TEST.shopless,
    TEST.bare,
  ];
  await Promise.all(
    mobiles.map(async (mobile) => {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const res = await call('POST', '/auth/otp/request', { body: { mobile } });
        if (res.status < 300) return;
        const seconds = Number(/(\d+)\s*seconds?/.exec(res.body.error?.message ?? '')?.[1] ?? 0);
        if (res.body.error?.code !== 'OTP_COOLDOWN' || !seconds) {
          throw new Error(`no code for ${mobile}: ${res.status} ${JSON.stringify(res.body)}`);
        }
        await new Promise((resolve) => setTimeout(resolve, (seconds + 1) * 1000));
      }
      throw new Error(`no code for ${mobile}: still cooling down after four tries`);
    }),
  );
}

async function signIn(mobile, name) {
  const res = await call('POST', '/auth/otp/verify', { body: { mobile, code: CODE, name } });
  const token = res.body.session?.accessToken ?? res.body.accessToken;
  if (!token) throw new Error(`could not sign in ${mobile}: ${res.status} ${JSON.stringify(res.body)}`);
  return { token, refresh: res.body.session?.refreshToken ?? res.body.refreshToken, body: res.body };
}

/** A 2x2 PNG, for the upload routes. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVQ4jWMQqbgzkxLMMGrAzNEwuDMaBhXDIgwAT48BHzlxePEAAAAASUVORK5CYII=',
  'base64',
);

/** A one-second WAV, the container the voice-note route accepts. */
function voiceNote(seconds = 1, frequency = 220) {
  const rate = 8000;
  const samples = Math.floor(seconds * rate);
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i += 1) {
    buffer.writeInt16LE(Math.round(6000 * Math.sin((2 * Math.PI * frequency * i) / rate)), 44 + i * 2);
  }
  return buffer;
}

function imageForm(field = 'file') {
  const form = new FormData();
  form.append(field, new Blob([PNG], { type: 'image/png' }), 'test.png');
  return form;
}

function audioForm(field = 'file') {
  const form = new FormData();
  form.append(field, new Blob([voiceNote()], { type: 'audio/wav' }), 'test.wav');
  return form;
}

// --- the demo accounts, and the script's own -------------------------------
const DEMO = {
  admin: '+201000000000',
  merchant: '+201500000021',
  merchant2: '+201500000022',
  bareShop: '+201500000027',
  underReview: '+201500000028',
  distributor: '+201500000011',
  buyer: '+201500000041',
};
const TEST = {
  merchant: '+201599000001',
  merchant2: '+201599000002',
  merchant3: '+201599000003',
  buyer: '+201599000004',
  distributor: '+201599000005',
  admin: '+201599000006',
  shopless: '+201599000007',
  bare: '+201599000008',
};

/** Apply, or take the profile that is already there; approve when asked. */
async function ensureMerchant(mobile, shopName, adminToken, approve) {
  const session = await signIn(mobile, shopName);
  let applied = await call('POST', '/merchants/apply', {
    token: session.token,
    body: {
      contactName: shopName,
      shopNameAr: shopName,
      commercialRegistryNumber: `CR-TEST-${mobile.slice(-4)}`,
    },
  });
  if (applied.status === 409) {
    applied = await call('GET', '/merchants/me', { token: session.token });
  }
  const id = applied.body.merchant?.id;
  if (!id) throw new Error(`no merchant for ${mobile}: ${applied.status} ${JSON.stringify(applied.body)}`);
  await call('POST', '/merchants/me/registry-photo', { token: session.token, form: imageForm() });
  if (approve) await call('POST', `/admin/merchants/${id}/approve`, { token: adminToken, body: {} });
  return { ...session, id };
}

(async () => {
  console.log(`testing ${API}`);

  // --- health ---------------------------------------------------------------
  section('0 · Health');
  const health = await fetch(`${BASE}/health`);
  count += 1;
  console.log(`${health.status === 200 ? 'PASS' : 'FAIL'}  the server answers  [GET /health -> ${health.status}]`);
  if (health.status === 200) PASSED.push('the server answers');
  else FAILED.push({ area, label: 'the server answers', method: 'GET', path: '/health', status: health.status, body: '' });

  // --- auth -----------------------------------------------------------------
  section('1 · Auth and devices');
  await primeCodes();
  await check('a bad mobile is refused', 'POST', '/auth/otp/request', { body: { mobile: '12345' } }, ok(400), (r) => r.body.error?.code);
  await check('a wrong code is refused', 'POST', '/auth/otp/verify', { body: { mobile: DEMO.merchant, code: '000000' } }, ok(401), (r) => r.body.error?.code);

  const admin = await signIn(DEMO.admin, 'Platform Admin');
  await check('the super admin is who he says', 'GET', '/auth/me', { token: admin.token }, (r) => r.status === 200 && r.body.user.role === 'super_admin', (r) => r.body.user?.role);
  const merchant = await signIn(DEMO.merchant, 'كريم حسن');
  const merchant2 = await signIn(DEMO.merchant2, 'منى إبراهيم');
  const bareShop = await signIn(DEMO.bareShop, 'نادية فؤاد');
  const underReview = await signIn(DEMO.underReview, 'يوسف سامي');
  const buyer = await signIn(DEMO.buyer, 'نور إبراهيم');

  await check('me answers who I am', 'GET', '/auth/me', { token: merchant.token }, (r) => r.status === 200 && r.body.user.role === 'merchant', (r) => r.body.user?.mobile);
  await check('no token is refused', 'GET', '/auth/me', {}, ok(401), (r) => r.body.error?.code);
  await check('a bad token is refused', 'GET', '/auth/me', { token: 'not-a-token' }, ok(401));
  await check('the token refreshes', 'POST', '/auth/refresh', { body: { refreshToken: merchant.refresh } }, (r) => r.status < 300 && Boolean(r.body.session?.accessToken ?? r.body.accessToken));
  await check('my devices are listed', 'GET', '/auth/devices', { token: buyer.token }, (r) => r.status === 200 && Array.isArray(r.body.devices), (r) => `${r.body.devices?.length} device(s)`);
  await check('a mobile is normalised', 'GET', '/auth/mobile/normalize?mobile=01000000000', { token: admin.token }, (r) => r.status === 200, (r) => r.body.mobile);

  // --- merchant profile and uploads ----------------------------------------
  section('2 · Merchant profile, counters and uploads');
  const testMerchant = await ensureMerchant(TEST.merchant, 'متجر الاختبار', admin.token, true);
  const testMerchant2 = await ensureMerchant(TEST.merchant2, 'متجر الاختبار ٢', admin.token, true);
  const testMerchant3 = await ensureMerchant(TEST.merchant3, 'متجر الاختبار ٣', admin.token, false);
  const testBuyer = await signIn(TEST.buyer, 'مشتري الاختبار');

  await check('my profile reads', 'GET', '/merchants/me', { token: testMerchant.token }, (r) => r.status === 200 && Boolean(r.body.merchant?.shopNameAr), (r) => r.body.merchant?.shopNameAr);
  await check('my profile updates', 'PATCH', '/merchants/me', { token: testMerchant.token, body: { area: 'مدينة نصر' } }, (r) => r.status === 200 && r.body.merchant?.area === 'مدينة نصر');
  await check('an empty update is refused', 'PATCH', '/merchants/me', { token: testMerchant.token, body: {} }, ok(400), (r) => r.body.error?.code);
  await check('the account counters answer', 'GET', '/merchants/me/counters', { token: merchant.token }, (r) => r.status === 200 && Boolean(r.body.cards && r.body.rows), (r) => `chats ${r.body.cards?.chats}, following ${r.body.cards?.following}`);
  await check('an approved shop may trade', 'GET', '/merchants/me/trading-check', { token: testMerchant.token }, ok(200));
  await check('a shop in review may not', 'GET', '/merchants/me/trading-check', { token: testMerchant3.token }, ok(403), (r) => r.body.error?.code);

  const logo = await check('a logo uploads', 'POST', '/merchants/me/logo', { token: testMerchant.token, form: imageForm() }, ok(201), (r) => (r.body.logoUrl ? 'url returned' : ''));
  const logoKey = logo.body.logoKey ?? String(logo.body.logoUrl ?? '').split('/api/files/')[1];
  if (logoKey) {
    await check('the logo reads back', 'GET', `/files/${logoKey}`, { token: testMerchant.token }, (r) => r.status === 200, (r) => r.headers.get('content-type'));
  }
  const photo = await check('a shop photo uploads', 'POST', '/merchants/me/photos', { token: testMerchant.token, form: imageForm() }, ok(201), (r) => `${(r.body.photos ?? []).length} photo(s)`);
  const photoKey = (photo.body.photos ?? [])[(photo.body.photos ?? []).length - 1]?.key ?? photo.body.key;
  if (photoKey) {
    await check('a shop photo is removed', 'DELETE', `/merchants/me/photos?key=${encodeURIComponent(photoKey)}`, { token: testMerchant.token }, (r) => r.status === 200);
  }
  const registry = await check('a registry photo uploads', 'POST', '/merchants/me/registry-photo', { token: testMerchant.token, form: imageForm() }, ok(201), (r) => (r.body.merchant?.registryPhotoKey ? 'key returned' : ''));
  const registryKey = registry.body.merchant?.registryPhotoKey;
  if (registryKey) {
    await check('another merchant cannot read my registry', 'GET', `/files/${registryKey}`, { token: testMerchant2.token }, ok(403), (r) => r.body.error?.code);
    await check('a reviewer can read my registry', 'GET', `/files/${registryKey}`, { token: admin.token }, ok(200));
  }

  // --- admin ----------------------------------------------------------------
  section('3 · Admin: review, admins, catalogue');
  await check('the review queue reads', 'GET', '/admin/merchants?status=under_review', { token: admin.token }, (r) => r.status === 200 && Array.isArray(r.body.merchants), (r) => `${r.body.merchants?.length} waiting`);
  await check('rejected shops read with their reasons', 'GET', '/admin/merchants?status=rejected', { token: admin.token }, (r) => r.status === 200, (r) => `${r.body.merchants?.length} rejected`);
  await check('one merchant reads in full', 'GET', `/admin/merchants/${testMerchant3.id}`, { token: admin.token }, (r) => r.status === 200 && Boolean(r.body.merchant));
  await check('a shop is approved', 'POST', `/admin/merchants/${testMerchant3.id}/approve`, { token: admin.token, body: {} }, (r) => r.status === 201 && r.body.merchant?.status === 'approved');
  await check('a shop is suspended', 'POST', `/admin/merchants/${testMerchant3.id}/suspend`, { token: admin.token, body: { reason: 'اختبار' } }, (r) => r.status === 201 && r.body.merchant?.status === 'suspended');
  await check('a shop is reinstated', 'POST', `/admin/merchants/${testMerchant3.id}/reinstate`, { token: admin.token, body: {} }, (r) => r.status === 201 && r.body.merchant?.status === 'approved');
  await check('a shop is rejected with a reason', 'POST', `/admin/merchants/${testMerchant3.id}/reject`, { token: admin.token, body: { reason: 'صورة السجل مش واضحة' } }, (r) => r.status === 201 && r.body.merchant?.statusReason === 'صورة السجل مش واضحة');
  await check('a merchant cannot use the admin side', 'GET', '/admin/merchants', { token: merchant.token }, ok(403), (r) => r.body.error?.code);

  await check('admins are listed', 'GET', '/admin/admins', { token: admin.token }, (r) => r.status === 200 && Array.isArray(r.body.admins));
  const newAdmin = await check('an admin is created', 'POST', '/admin/admins', { token: admin.token, body: { mobile: TEST.admin, name: 'أدمن الاختبار', permissions: ['merchant_reviews'] } }, oneOf(201, 409), (r) => (r.status === 409 ? 'already there' : 'created'));
  let newAdminId = newAdmin.body.admin?.id;
  if (!newAdminId) {
    // A second run finds the admin from the first one; take its id from the list.
    const admins = await call('GET', '/admin/admins', { token: admin.token });
    newAdminId = (admins.body.admins ?? []).find((row) => row.mobile === TEST.admin)?.id;
  }
  if (newAdminId) {
    await check("an admin's permissions change", 'PATCH', `/admin/admins/${newAdminId}/permissions`, { token: admin.token, body: { permissions: ['merchant_reviews', 'prices'] } }, (r) => r.status === 200);
  }

  const model = await check('a phone model is added', 'POST', '/admin/phone-models', { token: admin.token, body: { brand: 'TEST', model: 'TEST-PHONE', colours: ['أسود', 'أبيض'], specs: { ramGb: 8, storageOptionsGb: [128, 256] }, aliases: ['تست'] } }, oneOf(201, 409), (r) => (r.status === 409 ? 'already there' : 'created'));
  let testModelId = model.body.phoneModel?.id;
  if (!testModelId) {
    const found = await call('GET', '/phone-models?q=TEST-PHONE', { token: merchant.token });
    testModelId = (found.body.phoneModels ?? []).find((row) => row.brand === 'TEST')?.id;
  }
  await check('the model is in the catalogue', 'GET', '/phone-models?q=TEST-PHONE', { token: merchant.token }, (r) => r.status === 200 && (r.body.phoneModels ?? []).some((row) => row.id === testModelId), () => testModelId);
  await check('the model is edited', 'PATCH', `/admin/phone-models/${testModelId}`, { token: admin.token, body: { releaseYear: 2026 } }, (r) => r.status === 200 && r.body.phoneModel?.releaseYear === 2026);
  const tempModel = await check('a throwaway model is added', 'POST', '/admin/phone-models', { token: admin.token, body: { brand: 'TEST', model: 'TEST-TEMP' } }, oneOf(201, 409));
  let tempModelId = tempModel.body.phoneModel?.id;
  if (!tempModelId) {
    const found = await call('GET', '/phone-models?q=TEST-TEMP', { token: merchant.token });
    tempModelId = (found.body.phoneModels ?? []).find((row) => row.model === 'TEST-TEMP')?.id;
  }
  if (tempModelId) {
    await check('a throwaway model is deleted', 'DELETE', `/admin/phone-models/${tempModelId}`, { token: admin.token }, (r) => r.status === 200);
  }

  await check('a distributor is created', 'POST', '/admin/distributors', { token: admin.token, body: { mobile: TEST.distributor, companyName: 'موزع الاختبار' } }, oneOf(201, 409), (r) => (r.status === 409 ? 'already there' : 'created'));
  const testDistributor = await signIn(TEST.distributor, 'موزع الاختبار');
  await check('the distributor dashboard reads', 'GET', '/distributor/overview', { token: testDistributor.token }, (r) => r.status === 200);
  await check('the admin sees distributor prices', 'GET', '/admin/distributor-selling-prices', { token: admin.token }, (r) => r.status === 200);

  // --- the price page and variants -----------------------------------------
  section('4 · The price page and variants');
  const market = await check('the price page lists the market', 'GET', '/market-prices?limit=50', { token: merchant.token }, (r) => r.status === 200 && (r.body.prices ?? []).length >= 20, (r) => `${(r.body.prices ?? []).length} of ${r.body.total} models`);
  const seeded = (market.body.prices ?? []).find((row) => row.lowestSellingPrice && row.highestSellingPrice > row.lowestSellingPrice);
  await check('a model has a low and a high', 'GET', `/market-prices/${seeded?.phoneModel.id}`, { token: merchant.token }, (r) => r.status === 200 && (r.body.variants ?? []).length > 0, (r) => `${(r.body.variants ?? []).length} variants`);
  await check('the market filters by brand', 'GET', '/market-prices?brand=Apple', { token: merchant.token }, (r) => r.status === 200 && (r.body.prices ?? []).every((row) => row.phoneModel.brand === 'Apple'));
  await check('a malformed id is refused', 'GET', '/market-prices/not-an-id', { token: merchant.token }, ok(400), (r) => r.body.error?.code);

  await check('a distributor prices one variant', 'PUT', `/distributor/selling-prices/${testModelId}`, { token: testDistributor.token, body: { sellingPrice: 20000, colour: 'أسود', storageGb: 128 } }, (r) => r.status === 200 && r.body.distributorPrice?.colour === 'أسود');
  await check('and a second variant of the same model', 'PUT', `/distributor/selling-prices/${testModelId}`, { token: testDistributor.token, body: { sellingPrice: 22000, colour: 'أبيض', storageGb: 128 } }, (r) => r.status === 200 && r.body.distributorPrice?.colour === 'أبيض');
  await check('my own prices read back', 'GET', '/distributor/selling-prices', { token: testDistributor.token }, (r) => r.status === 200 && (r.body.prices ?? []).length >= 2, (r) => `${(r.body.prices ?? []).length} rows`);
  await check('the model shows both variants', 'GET', `/market-prices/${testModelId}`, { token: merchant.token }, (r) => r.status === 200 && (r.body.variants ?? []).filter((v) => v.lowestSellingPrice !== null).length >= 2, (r) => `${(r.body.variants ?? []).length} variants`);
  await check('a merchant cannot price', 'PUT', `/distributor/selling-prices/${testModelId}`, { token: merchant.token, body: { sellingPrice: 1 } }, ok(403), (r) => r.body.error?.code);

  await check('a variant price is removed', 'DELETE', `/distributor/selling-prices/${testModelId}?colour=${encodeURIComponent('أبيض')}&storageGb=128`, { token: testDistributor.token }, (r) => r.status === 200);
  await check('the removed variant inherits instead of vanishing', 'GET', `/market-prices/${testModelId}`, { token: merchant.token }, (r) => {
    const white = (r.body.variants ?? []).find((v) => v.colour === 'أبيض' && v.storageGb === 128);
    return Boolean(white) && white.lowestSellingPrice === 20000 && white.inherited === true;
  }, (r) => JSON.stringify((r.body.variants ?? []).find((v) => v.colour === 'أبيض' && v.storageGb === 128) ?? {}));

  // --- change today, counters, history -------------------------------------
  section('5 · Changed today, the counters and history');
  await check('a price moves', 'PUT', `/distributor/selling-prices/${testModelId}`, { token: testDistributor.token, body: { sellingPrice: 19000, colour: 'أسود', storageGb: 128 } }, ok(200));
  const changes = await check('changed today lists it', 'GET', '/market-prices/changes/today', { token: merchant.token }, (r) => {
    const row = (r.body.changes ?? []).find((entry) => entry.phoneModel.id === testModelId);
    return Boolean(row) && row.delta === -1000 && row.direction === 'down';
  }, (r) => `${r.body.changed} changed`);
  await check('the counters agree with the list', 'GET', '/market-prices/summary', { token: merchant.token }, (r) => r.status === 200 && r.body.changedToday === changes.body.changed, (r) => `${r.body.changedToday} changed, ${r.body.down} down`);
  await check('the counters split up and down', 'GET', '/market-prices/changes/today?direction=down', { token: merchant.token }, (r) => r.status === 200 && (r.body.changes ?? []).every((row) => row.direction === 'down'));
  await check('the history has today', 'GET', `/market-prices/${testModelId}/history?days=7`, { token: merchant.token }, (r) => r.status === 200 && (r.body.series ?? []).length >= 1, (r) => `${(r.body.series ?? []).length} day(s)`);
  await check("the day is the app's own day", 'GET', '/market-prices/changes/today', { token: merchant.token }, (r) => /^\d{4}-\d{2}-\d{2}$/.test(r.body.date ?? ''), (r) => r.body.date);

  // --- follows --------------------------------------------------------------
  section('6 · Follows and alerts');
  await check('a model is followed', 'PUT', `/following/models/${testModelId}`, { token: testMerchant.token, body: { alertThreshold: 500 } }, ok(200));
  await check('the follow list reads', 'GET', '/following', { token: testMerchant.token }, (r) => r.status === 200 && (r.body.models ?? []).some((row) => (row.phoneModel?.id ?? row.phoneModelId) === testModelId));
  await check('a follow is paused', 'PUT', `/following/models/${testModelId}`, { token: testMerchant.token, body: { paused: true } }, (r) => r.status === 200 && r.body.paused === true);
  await check('a brand is followed', 'PUT', '/following/brands/TEST', { token: testMerchant.token, body: {} }, ok(200));
  await check('the brand is in the list', 'GET', '/following', { token: testMerchant.token }, (r) => (r.body.brands ?? []).some((row) => row.brand === 'TEST'));
  await check('the brand follow goes', 'DELETE', '/following/brands/TEST', { token: testMerchant.token }, ok(200));
  await check('the model follow goes', 'DELETE', `/following/models/${testModelId}`, { token: testMerchant.token }, ok(200));

  // --- saved ----------------------------------------------------------------
  section('7 · Saved');
  const request = await check('a buyer posts a request', 'POST', '/requests', { token: testBuyer.token, body: { brand: 'TEST', model: 'TEST-PHONE', storage: '128GB', condition: 'new', quantity: 1, priceHint: 20000, notes: 'طلب اختبار' } }, ok(201));
  const requestId = request.body.request?.id;
  const offer = await check('a merchant offers on it', 'POST', `/requests/${requestId}/offers`, { token: testMerchant.token, body: { price: 19500, condition: 'new', warranty: 'ضمان اختبار', deliveryTimeDays: 2 } }, ok(201), (r) => r.body.offer?.merchantAlias);
  const offerId = offer.body.offer?.id;
  await check('the offer is saved', 'PUT', `/saved/offer/${offerId}`, { token: testMerchant2.token }, (r) => r.status === 200 && r.body.saved === true);
  await check('saving twice is a no-op', 'PUT', `/saved/offer/${offerId}`, { token: testMerchant2.token }, (r) => r.status === 200 && r.body.saved === true);
  const feedForSave = await call('GET', '/feed', { token: testMerchant2.token });
  const announcementId = feedForSave.body.announcements?.[0]?.id;
  if (announcementId) {
    await check('an article is saved', 'PUT', `/saved/announcement/${announcementId}`, { token: testMerchant2.token }, (r) => r.status === 200);
  }
  await check('the saved list reads', 'GET', '/saved', { token: testMerchant2.token }, (r) => r.status === 200 && r.body.total >= 1, (r) => `${r.body.total} saved`);
  await check('the saved ids answer', 'GET', '/saved/ids', { token: testMerchant2.token }, (r) => r.status === 200 && (r.body.offers ?? []).includes(offerId));
  await check('an unknown kind is refused', 'PUT', `/saved/wishlist/${offerId}`, { token: testMerchant2.token }, ok(400), (r) => r.body.error?.code);
  await check('the offer is unsaved', 'DELETE', `/saved/offer/${offerId}`, { token: testMerchant2.token }, (r) => r.status === 200 && r.body.saved === false);

  // --- market posts ---------------------------------------------------------
  section('8 · Market posts and their chat');
  const post = await check('a sale post is published', 'POST', '/market/posts', { token: testMerchant.token, body: { type: 'sale', phoneModelId: testModelId, brand: 'TEST', model: 'TEST-PHONE', storage: '128GB', condition: 'new', quantity: 1, price: 21000, notes: 'بوست اختبار' } }, ok(201), (r) => r.body.post?.seller?.shopNameAr ?? '');
  const postId = post.body.post?.id;
  await check('it shows in the feed', 'GET', '/market/posts', { token: merchant.token }, (r) => (r.body.posts ?? []).some((row) => row.id === postId));
  await check('the feed filters by type', 'GET', '/market/posts?type=wanted', { token: merchant.token }, (r) => r.status === 200 && (r.body.posts ?? []).every((row) => row.type === 'wanted'));
  await check('my posts read', 'GET', '/market/posts/mine', { token: testMerchant.token }, (r) => r.status === 200 && (r.body.posts ?? []).some((row) => row.id === postId), (r) => `${(r.body.posts ?? []).length} mine`);
  await check('one post reads and counts a view', 'GET', `/market/posts/${postId}`, { token: merchant.token }, (r) => r.status === 200 && (r.body.post?.views ?? 0) >= 1, (r) => `${r.body.post?.views} views`);
  const postChat = await check('a chat opens from the post', 'POST', `/market/posts/${postId}/chat`, { token: testMerchant2.token }, oneOf(200, 201), (r) => r.body.chat?.id);
  await check('the same chat opens again', 'POST', `/market/posts/${postId}/chat`, { token: testMerchant2.token }, (r) => (r.body.chat?.id ?? '') === (postChat.body.chat?.id ?? 'x'), () => postChat.body.chat?.id);
  await check('a post is edited', 'PATCH', `/market/posts/${postId}`, { token: testMerchant.token, body: { price: 20500 } }, (r) => r.status === 200 && r.body.post?.price === 20500);
  await check('another merchant cannot edit it', 'PATCH', `/market/posts/${postId}`, { token: testMerchant2.token, body: { price: 1 } }, ok(403), (r) => r.body.error?.code);
  await check('the post closes with an outcome', 'POST', `/market/posts/${postId}/close`, { token: testMerchant.token, body: { result: 'sold', units: 1, buyerKind: 'app_merchant', buyerMerchantId: testMerchant2.id } }, (r) => r.status === 201 && r.body.post?.status === 'closed');
  await check('a closed post leaves the feed', 'GET', '/market/posts', { token: merchant.token }, (r) => !(r.body.posts ?? []).some((row) => row.id === postId));

  // --- requests and offers --------------------------------------------------
  section('9 · Requests and anonymous offers');
  await check('a second offer comes in', 'POST', `/requests/${requestId}/offers`, { token: testMerchant2.token, body: { price: 19200, condition: 'new', deliveryTimeDays: 1 } }, ok(201));
  const offers = await check('the buyer sees the offers, cheapest first', 'GET', `/requests/${requestId}/offers`, { token: testBuyer.token }, (r) => {
    const rows = r.body.offers ?? [];
    return rows.length >= 2 && rows.every((row) => row.merchant === undefined) && rows[0].price <= rows[rows.length - 1].price;
  }, (r) => `${(r.body.offers ?? []).length} offers, first ${r.body.offers?.[0]?.merchantAlias}`);
  await check('the open requests list carries it', 'GET', '/requests', { token: merchant.token }, (r) => (r.body.requests ?? []).some((row) => row.id === requestId));
  await check('my requests read', 'GET', '/requests/mine', { token: testBuyer.token }, (r) => (r.body.requests ?? []).some((row) => row.id === requestId));
  await check('one request reads', 'GET', `/requests/${requestId}`, { token: testBuyer.token }, (r) => r.status === 200 && r.body.request?.id === requestId);
  const myOffers = await call('GET', `/requests/${requestId}/offers`, { token: testMerchant.token });
  const ownOffer = (myOffers.body.offers ?? []).find((row) => row.isMine);
  if (ownOffer) {
    await check('my own offer is editable', 'PATCH', `/offers/${ownOffer.id}`, { token: testMerchant.token, body: { price: 19300 } }, (r) => r.status === 200 && r.body.offer?.price === 19300);
    await check('another merchant cannot edit my offer', 'PATCH', `/offers/${ownOffer.id}`, { token: testMerchant2.token, body: { price: 1 } }, ok(403), (r) => r.body.error?.code);
  }
  const pick = await check('the buyer picks an offer', 'POST', `/requests/${requestId}/pick`, { token: testBuyer.token, body: { offerId: ownOffer?.id ?? offers.body.offers?.[0]?.id } }, ok(201), (r) => (r.body.chat?.id ? 'chat opened' : ''));
  const dealChatId = pick.body.chat?.id;
  await check('the picked offer is marked won', 'GET', `/requests/${requestId}/offers`, { token: testBuyer.token }, (r) => (r.body.offers ?? []).some((row) => row.status === 'won'));

  const cancellable = await check('a request is posted to cancel', 'POST', '/requests', { token: testBuyer.token, body: { brand: 'TEST', model: 'TEST-PHONE', notes: 'هيتلغي' } }, ok(201));
  await check('it is cancelled', 'PATCH', `/requests/${cancellable.body.request.id}/cancel`, { token: testBuyer.token, body: {} }, (r) => r.status === 200 && r.body.request?.status === 'cancelled');

  // --- the deal chat --------------------------------------------------------
  section('10 · The deal chat, pictures and voice notes');
  await check('my chats list', 'GET', '/chats', { token: testBuyer.token }, (r) => (r.body.chats ?? []).some((row) => row.id === dealChatId));
  await check('one chat reads', 'GET', `/chats/${dealChatId}`, { token: testBuyer.token }, (r) => r.status === 200 && r.body.chat?.id === dealChatId);
  await check('a stranger cannot read it', 'GET', `/chats/${dealChatId}`, { token: underReview.token }, ok(403), (r) => r.body.error?.code);
  await check('a text message sends', 'POST', `/chats/${dealChatId}/messages`, { token: testBuyer.token, body: { body: 'رسالة اختبار' } }, ok(201));
  const picture = await check('a picture uploads to the chat', 'POST', '/chat/attachments', { token: testBuyer.token, form: imageForm() }, ok(201), (r) => r.body.attachment?.kind);
  const note = await check('a voice note uploads', 'POST', '/chat/attachments/audio', { token: testBuyer.token, form: audioForm() }, ok(201), (r) => `${r.body.attachment?.kind} ${r.body.attachment?.size}B`);
  const noteKey = note.body.attachment?.key;
  await check('a picture is refused on the audio route', 'POST', '/chat/attachments/audio', { token: testBuyer.token, form: imageForm() }, ok(400), (r) => r.body.error?.code);
  await check('the note rides a message', 'POST', `/chats/${dealChatId}/messages`, { token: testBuyer.token, body: { attachments: [noteKey] } }, (r) => r.status === 201 && r.body.message?.attachments?.[0]?.kind === 'audio');
  if (picture.body.attachment?.key) {
    await check(
      'someone else cannot send my picture',
      'POST',
      `/chats/${dealChatId}/messages`,
      { token: testMerchant.token, body: { body: 'صورة', attachments: [picture.body.attachment.key] } },
      ok(403),
      (r) => r.body.error?.code,
    );
    await check(
      'the picture rides a message',
      'POST',
      `/chats/${dealChatId}/messages`,
      { token: testBuyer.token, body: { body: 'صورة', attachments: [picture.body.attachment.key] } },
      (r) => r.status === 201 && r.body.message?.attachments?.[0]?.kind === 'image',
    );
  }
  const thread = await check('the thread reads back with both kinds', 'GET', `/chats/${dealChatId}/messages`, { token: testMerchant.token }, (r) => {
    const kinds = (r.body.messages ?? []).flatMap((m) => (m.attachments ?? []).map((a) => a.kind));
    return kinds.includes('audio') && kinds.includes('image');
  }, (r) => `${(r.body.messages ?? []).length} messages`);
  const audioUrl = (thread.body.messages ?? []).flatMap((m) => m.attachments ?? []).find((a) => a.kind === 'audio')?.url;
  if (audioUrl) {
    const file = await fetch(audioUrl, { headers: { authorization: `Bearer ${testMerchant.token}` } });
    count += 1;
    const good = file.status === 200 && (file.headers.get('content-type') ?? '').includes('audio/');
    console.log(`${good ? 'PASS' : 'FAIL'}  the voice note plays back  [GET ${new URL(audioUrl).pathname} -> ${file.status}]  ${file.headers.get('content-type')}`);
    if (good) PASSED.push('the voice note plays back');
    else FAILED.push({ area, label: 'the voice note plays back', method: 'GET', path: audioUrl, status: file.status, body: '' });
  }
  await check('the chat is marked read', 'POST', `/chats/${dealChatId}/read`, { token: testMerchant.token, body: {} }, (r) => r.status === 201);

  // --- the merchant group ---------------------------------------------------
  section('11 · The merchant room and presence');
  await check('the room reads', 'GET', '/groups/merchant', { token: testMerchant.token }, (r) => r.status === 200 && Boolean(r.body.group), (r) => `${r.body.group?.memberCount} members`);
  await check('the room messages read', 'GET', '/groups/merchant/messages', { token: testMerchant.token }, (r) => r.status === 200 && (r.body.messages ?? []).length >= 1, (r) => `${(r.body.messages ?? []).length} messages`);
  await check('presence reads', 'GET', '/groups/merchant/presence', { token: testMerchant.token }, (r) => r.status === 200 && typeof r.body.onlineCount === 'number', (r) => `${r.body.onlineCount} online`);
  await check('a message is posted', 'POST', '/groups/merchant/messages', { token: testMerchant.token, body: { body: 'رسالة اختبار في السوق' } }, ok(201));
  await check('a shop in review cannot post', 'POST', '/groups/merchant/messages', { token: underReview.token, body: { body: 'مش مسموح' } }, ok(403), (r) => r.body.error?.code);
  const room = await call('GET', '/groups/merchant/messages', { token: testMerchant.token });
  const roomId = room.body.messages?.[0]?.id;
  if (roomId) await check('one room message reads', 'GET', `/groups/merchant/messages/${roomId}`, { token: testMerchant.token }, (r) => r.status === 200);

  // --- feed and announcements ----------------------------------------------
  section('12 · News and announcements');
  const feed = await check('the feed reads', 'GET', '/feed', { token: merchant.token }, (r) => r.status === 200 && (r.body.announcements ?? []).length >= 1, (r) => `${(r.body.announcements ?? []).length} articles`);
  if (feed.body.announcements?.[0]?.id) {
    await check('one article reads', 'GET', `/feed/${feed.body.announcements[0].id}`, { token: merchant.token }, (r) => r.status === 200);
  }
  await check('a draft article is created', 'POST', '/admin/announcements', { token: admin.token, body: { title: 'خبر اختبار', body: 'نص الخبر', category: 'tips', audience: 'merchants' } }, ok(201));
  const adminList = await call('GET', '/admin/announcements', { token: admin.token });
  const draft = (adminList.body.announcements ?? []).find((row) => row.title === 'خبر اختبار' && row.status === 'draft');
  if (draft) {
    await check('the draft is edited', 'PATCH', `/admin/announcements/${draft.id}`, { token: admin.token, body: { body: 'نص محدّث' } }, ok(200));
    await check('the draft is published', 'POST', `/admin/announcements/${draft.id}/publish`, { token: admin.token, body: {} }, (r) => r.status === 201 && r.body.announcement?.status === 'published');
    await check('it reaches the feed', 'GET', '/feed', { token: testMerchant.token }, (r) => (r.body.announcements ?? []).some((row) => row.id === draft.id));
    await check('the article is deleted again', 'DELETE', `/admin/announcements/${draft.id}`, { token: admin.token }, ok(200));
  }

  // --- notifications --------------------------------------------------------
  section('13 · Notifications and counts');
  const notes = await check('my notifications read', 'GET', '/notifications?limit=50', { token: merchant.token }, (r) => r.status === 200 && (r.body.items ?? []).length >= 1, (r) => `${(r.body.items ?? []).length} items`);
  await check('the counts read', 'GET', '/notifications/counts', { token: merchant.token }, (r) => r.status === 200 && typeof r.body.all === 'number', (r) => `${r.body.all} unread`);
  await check('a category filter works', 'GET', '/notifications?category=prices', { token: merchant.token }, (r) => r.status === 200 && (r.body.items ?? []).every((row) => row.category === 'prices'));
  await check('the demo merchant has a morning summary', 'GET', '/notifications?limit=50', { token: merchant.token }, (r) => (r.body.items ?? []).some((row) => row.type === 'daily_digest'));
  await check('a merchant with no follows has none', 'GET', '/notifications?limit=50', { token: bareShop.token }, (r) => !(r.body.items ?? []).some((row) => row.type === 'daily_digest'));
  const unread = (notes.body.items ?? []).find((row) => row.read === false);
  if (unread) {
    await check('one notification is read', 'POST', `/notifications/${unread.id}/read`, { token: merchant.token, body: {} }, (r) => r.status === 201 && r.body.notification?.read === true);
  }
  await check('an unknown notification is a 404', 'POST', '/notifications/64b7f0b6f1a2c3d4e5f60718/read', { token: merchant.token, body: {} }, ok(404), (r) => r.body.error?.code);
  await check('all are read', 'POST', '/notifications/read-all', { token: testBuyer.token, body: {} }, (r) => r.status === 201);

  // --- support --------------------------------------------------------------
  section('14 · Support');
  const testMerchantMe = await call('GET', '/auth/me', { token: testMerchant.token });
  const testMerchantUserId = testMerchantMe.body.user?.id;
  await check('a support message sends', 'POST', '/support/messages', { token: testMerchant.token, body: { body: 'سؤال من الاختبار' } }, ok(201));
  await check('my thread reads', 'GET', '/support/messages', { token: testMerchant.token }, (r) => r.status === 200 && (r.body.messages ?? []).length >= 1);
  await check('the admin inbox reads', 'GET', '/admin/support', { token: admin.token }, (r) => r.status === 200 && (r.body.threads ?? []).length >= 1, (r) => `${(r.body.threads ?? []).length} threads`);
  await check('one thread reads for the admin', 'GET', `/admin/support/${testMerchantUserId}`, { token: admin.token }, (r) => r.status === 200);
  await check('the admin answers', 'POST', `/admin/support/${testMerchantUserId}/reply`, { token: admin.token, body: { body: 'رد الاختبار' } }, ok(201));
  await check('the answer lands in my thread', 'GET', '/support/messages', { token: testMerchant.token }, (r) => (r.body.messages ?? []).some((row) => row.from === 'support' && row.body === 'رد الاختبار'));

  // --- legal ----------------------------------------------------------------
  section('15 · The market rules');
  await check('the rules read', 'GET', '/legal/market-rules', { token: testMerchant2.token }, (r) => r.status === 200 && Boolean(r.body.version), (r) => `v${r.body.version}, accepted: ${r.body.accepted}`);
  await check('the rules are accepted', 'POST', '/legal/market-rules/accept', { token: testMerchant2.token, body: {} }, (r) => r.status === 201 && r.body.accepted === true);
  await check('and read back as accepted', 'GET', '/legal/market-rules', { token: testMerchant2.token }, (r) => r.body.accepted === true);

  // --- a merchant without a shop (15b) -------------------------------------
  section('16 · A merchant without a shop');
  const shopless = await signIn(TEST.shopless, 'سلمى الاختبار');
  const shoplessApplied = await check(
    'a merchant applies with no shop name',
    'POST',
    '/merchants/apply',
    { token: shopless.token, body: { contactName: 'سلمى الاختبار', governorate: 'القاهرة', area: 'المعادي' } },
    oneOf(201, 409),
    (r) => (r.status === 409 ? 'already there' : r.body.merchant?.displayName),
  );
  let shoplessId = shoplessApplied.body.merchant?.id;
  if (!shoplessId) {
    const me = await call('GET', '/merchants/me', { token: shopless.token });
    shoplessId = me.body.merchant?.id;
  }
  await check(
    'the profile says there is no shop',
    'GET',
    '/merchants/me',
    { token: shopless.token },
    (r) => r.status === 200 && r.body.merchant?.hasShop === false,
    (r) => `display name: ${r.body.merchant?.displayName}`,
  );
  // A merchant who never supplies a document cannot be approved, whichever account it is.
  const bare = await signIn(TEST.bare, 'حساب من غير مستند');
  const bareApplied = await call('POST', '/merchants/apply', {
    token: bare.token,
    body: { contactName: 'حساب من غير مستند', area: 'المعادي' },
  });
  let bareId = bareApplied.body.merchant?.id;
  if (!bareId) {
    const me = await call('GET', '/merchants/me', { token: bare.token });
    bareId = me.body.merchant?.id;
  }
  if (bareId) {
    await check(
      'approval needs an identity document',
      'POST',
      `/admin/merchants/${bareId}/approve`,
      { token: admin.token, body: {} },
      ok(400),
      (r) => r.body.error?.code,
    );
  }
  // Dropping the registry falls the account back to the ID document, which is what makes
  // this section safe to run twice.
  await check(
    'a merchant can drop the registry and stand on the ID',
    'PATCH',
    '/merchants/me',
    { token: shopless.token, body: { commercialRegistryNumber: null } },
    (r) => r.status === 200,
    (r) => r.body.merchant?.identityDocument,
  );
  const idPhoto = await check(
    'the national ID photo uploads',
    'POST',
    '/merchants/me/national-id',
    { token: shopless.token, form: imageForm() },
    (r) => r.status === 201 && r.body.merchant?.identityDocument === 'national_id',
    (r) => r.body.merchant?.identityDocument,
  );
  await check(
    'the shop-less merchant is approved',
    'POST',
    `/admin/merchants/${shoplessId}/approve`,
    { token: admin.token, body: {} },
    (r) => r.status === 201 && r.body.merchant?.status === 'approved',
  );
  await check(
    'and trades',
    'GET',
    '/merchants/me/trading-check',
    { token: shopless.token },
    (r) => r.status === 200,
  );
  const shoplessPost = await check(
    'and posts in the market',
    'POST',
    '/market/posts',
    {
      token: shopless.token,
      body: { type: 'sale', brand: 'TEST', model: 'TEST-PHONE', condition: 'new', quantity: 1, price: 17500 },
    },
    ok(201),
  );
  const shoplessPostId = shoplessPost.body.post?.id;
  await check(
    'the market card shows the display name',
    'GET',
    `/market/posts/${shoplessPostId}`,
    { token: testMerchant2.token },
    (r) => r.status === 200 && r.body.post?.seller?.displayName === 'سلمى الاختبار',
    (r) => `${r.body.post?.seller?.displayName} · ${r.body.post?.seller?.area}`,
  );
  const idKey = idPhoto.body.merchant?.files?.nationalIdPhotoKey;
  if (idKey) {
    await check(
      'another merchant cannot read the ID photo',
      'GET',
      `/files/${idKey}`,
      { token: testMerchant2.token },
      ok(403),
      (r) => r.body.error?.code,
    );
    await check(
      'its owner can',
      'GET',
      `/files/${idKey}`,
      { token: shopless.token },
      (r) => r.status === 200,
    );
    await check(
      'and a merchant reviewer can',
      'GET',
      `/files/${idKey}`,
      { token: admin.token },
      (r) => r.status === 200,
    );
  }
  await check(
    'a registry added later sends it back to review',
    'PATCH',
    '/merchants/me',
    { token: shopless.token, body: { commercialRegistryNumber: 'CR-TEST-9001' } },
    (r) => r.status === 200 && r.body.sentBackToReview === true,
    (r) => r.body.merchant?.status,
  );
  await check(
    'the registry photo makes it a shop document',
    'POST',
    '/merchants/me/registry-photo',
    { token: shopless.token, form: imageForm() },
    (r) => r.status === 201 && r.body.merchant?.identityDocument === 'commercial_registry',
    (r) => r.body.merchant?.identityDocument,
  );
  await check(
    'and it is approved again',
    'POST',
    `/admin/merchants/${shoplessId}/approve`,
    { token: admin.token, body: {} },
    (r) => r.status === 201 && r.body.merchant?.status === 'approved',
  );

  // --- the error envelope ---------------------------------------------------
  section('17 · The error envelope');
  await check('an unknown path is a 404', 'GET', '/nope', { token: admin.token }, ok(404), (r) => r.body.error?.code);
  await check('a bad body is a 400', 'POST', '/requests', { token: testBuyer.token, body: { quantity: 0 } }, (r) => r.status === 400 && Boolean(r.body.error?.code && r.body.error?.message), (r) => r.body.error?.code);
  await check('the details name the field', 'POST', '/requests', { token: testBuyer.token, body: { quantity: 0 } }, (r) => Array.isArray(r.body.error?.details) && r.body.error.details.length > 0, (r) => JSON.stringify(r.body.error?.details?.[0] ?? {}));
  await check('a duplicate is a 409', 'POST', '/admin/phone-models', { token: admin.token, body: { brand: 'TEST', model: 'TEST-PHONE' } }, ok(409), (r) => r.body.error?.code);
  await check('a missing token on a guarded route is a 401', 'GET', '/merchants/me', {}, ok(401), (r) => r.body.error?.code);
  await check('an unknown model is a 404', 'GET', '/market-prices/64b7f0b6f1a2c3d4e5f60718', { token: merchant.token }, (r) => r.status === 404 && Boolean(r.body.error?.code && r.body.error?.message), (r) => r.body.error?.code);

  // --- done -----------------------------------------------------------------
  console.log('\n' + '='.repeat(60));
  console.log(`${PASSED.length} passed, ${FAILED.length} failed, ${count} checks`);
  if (FAILED.length) {
    console.log('\nFailures:');
    for (const failure of FAILED) {
      const body = typeof failure.body === 'string' ? failure.body : JSON.stringify(failure.body).slice(0, 300);
      console.log(`  [${failure.area}] ${failure.label}`);
      console.log(`      ${failure.method} ${failure.path} -> ${failure.status}`);
      if (body) console.log(`      ${body}`);
    }
    process.exit(1);
  }
  console.log('everything passed');
})().catch((error) => {
  console.error('\nthe script stopped:', error?.stack ?? error);
  process.exit(1);
});
