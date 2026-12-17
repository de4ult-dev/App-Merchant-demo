#!/usr/bin/env node
/**
 * Smoke run over the rich demo data (patch 0025). Run the seed first, against the same
 * database the server is using, then point this at the server:
 *
 *   npm run seed:demo
 *   BASE_URL=http://127.0.0.1:3000 node smoke-demo.mjs
 *
 * It is separate from smoke.mjs because the two fill the same catalogue with different
 * rows: the journey creates its own models, and this one reads the seeded market.
 */
const BASE = (process.env.BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const CODE = process.env.OTP_FIXED_CODE ?? '123456';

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

async function call(method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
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
  await call('POST', '/auth/otp/request', { body: { mobile } });
  const verified = await call('POST', '/auth/otp/verify', { body: { mobile, code: CODE, name } });
  check(verified.status === 200 || verified.status === 201, `signed in ${mobile}`, verified.body);
  return verified.body.session?.accessToken ?? verified.body.accessToken;
}

(async () => {
  console.log(`demo smoke against ${BASE}`);

  const karim = await signIn('+201500000021', 'كريم حسن');

  const market = await call('GET', '/market-prices', { token: karim });
  const prices = market.body.prices ?? [];
  check(prices.length >= 20, 'the market has the seeded models', prices.length);
  const ranged = prices.filter((row) => row.lowestSellingPrice !== null && row.highestSellingPrice > row.lowestSellingPrice);
  check(ranged.length >= 5, 'and the distributors disagree enough to make a range', ranged.length);
  const inherited = prices.flatMap((row) => row.variants ?? []).filter((variant) => variant.inherited === true);
  check(inherited.length >= 1, 'a one-colour price carries the rest of the variants', inherited.length);

  const changes = await call('GET', '/market-prices/changes/today', { token: karim });
  check(changes.body.changed >= 1, 'something moved today', changes.body.changed);

  const following = await call('GET', '/following', { token: karim });
  check((following.body.models ?? []).length >= 3, 'the merchant follows models', following.body.models?.length);
  check((following.body.brands ?? []).length >= 1, 'and a brand', following.body.brands?.length);

  const saved = await call('GET', '/saved', { token: karim });
  check(saved.body.total >= 3 && saved.body.counts.offer >= 1 && saved.body.counts.announcement >= 1, 'the saved list has both kinds', saved.body.counts);

  const notes = await call('GET', '/notifications?limit=50', { token: karim });
  const types = (notes.body.items ?? []).map((item) => item.type);
  check(types.includes('daily_digest'), 'the morning summary is waiting', types);
  check(types.includes('price_change'), 'and a price alert', types);
  check(notes.body.unread.all >= 1, 'with badges to show', notes.body.unread);

  const support = await call('GET', '/support/messages', { token: karim });
  check((support.body.messages ?? []).length >= 3, 'the support thread has the answer', support.body.messages?.length);

  const feed = await call('GET', '/feed', { token: karim });
  const categories = new Set((feed.body.announcements ?? []).map((item) => item.category));
  check(categories.size === 4, 'the news covers all four tabs', [...categories]);
  check(Boolean(feed.body.announcements?.[0]?.coverUrl), 'with a cover to draw', feed.body.announcements?.[0]);

  const posts = await call('GET', '/market/posts', { token: karim });
  check((posts.body.posts ?? []).length >= 5, 'the open market has posts', posts.body.posts?.length);

  const room = await call('GET', '/groups/merchant/messages', { token: karim });
  const roomMessages = room.body.messages ?? [];
  check(roomMessages.length >= 4, 'the merchant room has messages', roomMessages.length);
  check(
    roomMessages.some((message) => (message.attachments ?? []).some((attachment) => attachment.kind === 'audio')),
    'including a voice note',
  );

  const mona = await signIn('+201500000022', 'منى إبراهيم');
  const chats = await call('GET', '/chats', { token: mona });
  const chat = (chats.body.chats ?? [])[0];
  check(Boolean(chat), 'the picked deal opened a chat', chats.body.chats?.length);
  const messages = await call('GET', `/chats/${chat.id}/messages`, { token: mona });
  const attachments = (messages.body.messages ?? []).flatMap((message) => message.attachments ?? []);
  check(attachments.some((item) => item.kind === 'image'), 'the chat has a picture', attachments.length);
  const audio = attachments.find((item) => item.kind === 'audio');
  check(Boolean(audio), 'and a voice note', attachments.length);
  const audioFile = await fetch(audio.url, { headers: { authorization: `Bearer ${mona}` } });
  check(audioFile.status === 200 && (audioFile.headers.get('content-type') ?? '').includes('audio/'), 'that really plays back', audioFile.status);

  const buyer = await signIn('+201500000041', 'نور إبراهيم');
  const requests = await call('GET', '/requests/mine', { token: buyer });
  check((requests.body.requests ?? []).length >= 2, 'the buyer has requests', requests.body.requests?.length);
  const open = (requests.body.requests ?? []).find((request) => request.status === 'open');
  const offers = await call('GET', `/requests/${open.id}/offers`, { token: buyer });
  check((offers.body.offers ?? []).length >= 2, 'with competing offers', offers.body.offers?.length);
  check(offers.body.offers[0].merchant === undefined, 'and the merchants stay anonymous', offers.body.offers[0]);

  const adminToken = await signIn(process.env.ADMIN_MOBILE ?? '+201000000000', 'Super Admin');
  const threads = await call('GET', '/admin/support', { token: adminToken });
  check((threads.body.threads ?? []).length >= 3, 'the admin inbox has the threads', threads.body.threads?.length);
  const reviews = await call('GET', '/admin/merchants?status=under_review', { token: adminToken });
  check((reviews.body.merchants ?? []).length >= 2, 'and merchants waiting for review', reviews.body.merchants?.length);

  console.log(`\nall ${passed} checks passed`);
})().catch((error) => {
  console.error('demo smoke crashed:', error);
  process.exit(1);
});
