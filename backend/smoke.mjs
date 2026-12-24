#!/usr/bin/env node
/**
 * Smoke run against a real server: real HTTP, real database, real approval flow.
 * Start the API first (npm run build && MONGO_URI=... node dist/main.js), then:
 *
 *   BASE_URL=http://127.0.0.1:3000 node smoke.mjs
 *
 * It walks the merchant journey, the saved list (patch 0009), and every later patch
 * up to the market search that reads words (patch 0038). Set DIGEST_HOUR to
 * the current hour in Cairo and DIGEST_TICK_SECONDS=2 on the server to watch the
 * digest job fire by itself.
 */
import { createHash } from 'node:crypto';
import { io } from 'socket.io-client';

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

  // --- price history, change-today and follows (patch 0010) ---
  const model = await call('POST', '/admin/phone-models', {
    token: adminToken,
    body: { brand: 'Samsung', model: 'Galaxy A55', specs: { ramGb: 8, storageOptionsGb: [128, 256] } },
  });
  check(model.status === 201, 'admin added a phone model', model);
  const modelId = model.body.phoneModel?.id ?? model.body.model?.id ?? model.body.id;

  const distributor = await call('POST', '/admin/distributors', {
    token: adminToken,
    body: { mobile: '+201110000004', companyName: 'شركة الأسعار' },
  });
  check(distributor.status === 201, 'admin made a distributor', distributor);
  const distributorToken = await signIn('+201110000004', 'Distributor');

  const priced = await call('PUT', `/distributor/selling-prices/${modelId}`, {
    token: distributorToken,
    body: { sellingPrice: 25000 },
  });
  check(priced.status === 200, 'distributor set 25000', priced);
  await call('PUT', `/distributor/selling-prices/${modelId}`, { token: distributorToken, body: { sellingPrice: 25000 } });
  const moved = await call('PUT', `/distributor/selling-prices/${modelId}`, {
    token: distributorToken,
    body: { sellingPrice: 24500 },
  });
  check(moved.status === 200, 'distributor moved it to 24500', moved);

  const history = await call('GET', `/market-prices/${modelId}/history?days=7`, { token: saver.token });
  check(history.body.series.length === 1 && history.body.series[0].changes === 2, 'history keeps the two real moves only', history.body);

  const changes = await call('GET', '/market-prices/changes/today', { token: saver.token });
  check(changes.body.down === 1 && changes.body.up === 0, 'change today counts one drop', changes.body);
  const move = changes.body.changes[0];
  check(move.openPrice === 25000 && move.currentPrice === 24500 && move.delta === -500, 'the move reads as -500', move);

  const summary = await call('GET', '/market-prices/summary', { token: saver.token });
  check(summary.body.changedToday === 1 && Boolean(summary.body.lastUpdatedAt), 'summary counters answer', summary.body);

  const followed = await call('PUT', `/following/models/${modelId}`, { token: saver.token, body: { alertThreshold: 500 } });
  check(followed.status === 200 && followed.body.alertThreshold === 500, 'merchant followed the model with a threshold', followed.body);
  const following = await call('GET', '/following', { token: saver.token });
  check(
    following.body.counts.models === 1 && following.body.models[0].todayDelta === -500 && following.body.models[0].direction === 'down',
    'the follow row carries today move',
    following.body.models[0],
  );
  const brand = await call('PUT', '/following/brands/Samsung', { token: saver.token, body: { notify: true } });
  check(brand.status === 200, 'merchant followed the brand', brand);
  const withBrand = await call('GET', '/following', { token: saver.token });
  check(withBrand.body.brands[0].changedToday === 1, 'the brand row counts today moves', withBrand.body.brands[0]);

  // --- notifications (patch 0011) ---
  const droppedAgain = await call('PUT', `/distributor/selling-prices/${modelId}`, {
    token: distributorToken,
    body: { sellingPrice: 24000 },
  });
  check(droppedAgain.status === 200, 'distributor dropped it again to 24000', droppedAgain);

  const alerts = await call('GET', '/notifications?category=prices', { token: saver.token });
  check(alerts.body.total >= 1, 'the follower got a price alert', alerts.body);
  check(/نزل/.test(alerts.body.items[0].title), 'the alert is in Egyptian Arabic', alerts.body.items[0].title);

  const counts = await call('GET', '/notifications/counts', { token: saver.token });
  check(counts.status === 200 && counts.body.all >= 1, 'unread counters answer', counts.body);
  check(counts.body.account >= 1, 'the approval notification is there too', counts.body);

  const news = await call('GET', '/notifications?category=news', { token: saver.token });
  check(news.body.total >= 1 && /خبر جديد/.test(news.body.items[0].title), 'the published announcement reached the merchant', news.body);

  const secondRequest = await call('POST', '/requests', {
    token: buyerToken,
    body: { brand: 'Samsung', model: 'Galaxy A55' },
  });
  const secondRequestId = secondRequest.body.request.id;
  await call('POST', `/requests/${secondRequestId}/offers`, { token: seller.token, body: { price: 23000 } });
  const buyerAlerts = await call('GET', '/notifications?category=offers', { token: buyerToken });
  check(buyerAlerts.body.total >= 1, 'the buyer heard about the new offer', buyerAlerts.body);

  const readAll = await call('POST', '/notifications/read-all', { token: saver.token, body: {} });
  check(readAll.status === 201, 'read-all answers', readAll);
  const afterRead = await call('GET', '/notifications/counts', { token: saver.token });
  check(afterRead.body.all === 0, 'nothing unread after read-all', afterRead.body);

  // --- the market post as an object (patch 0012) ---
  const posted = await call('POST', '/market/posts', {
    token: seller.token,
    body: {
      type: 'sale',
      brand: 'Samsung',
      model: 'Galaxy A55',
      storage: '8/256',
      colour: 'كحلي',
      condition: 'new',
      quantity: 10,
      price: 24600,
    },
  });
  check(posted.status === 201 && posted.body.post.status === 'open', 'merchant published a market post', posted);
  const postId = posted.body.post.id;

  const market = await call('GET', '/market/posts?type=sale', { token: saver.token });
  const card = market.body.posts.find((entry) => entry.id === postId);
  check(Boolean(card), 'the post is in the open market', market.body);
  check(card.seller && card.seller.shopNameAr === 'الحرية فون', 'the seller shop name shows on the card', card.seller);
  check(card.isMine === false, 'another merchant sees it as not theirs', card);

  const opened = await call('GET', `/market/posts/${postId}`, { token: saver.token });
  check(opened.body.post.views === 1, 'opening it counts a view', opened.body.post.views);

  const myPosts = await call('GET', '/market/posts/mine', { token: seller.token });
  check(myPosts.body.counts.open === 1 && myPosts.body.counts.closed === 0, 'my posts show the open count', myPosts.body.counts);

  const closedPost = await call('POST', `/market/posts/${postId}/close`, {
    token: seller.token,
    body: { result: 'sold', units: 2, buyerKind: 'app_merchant' },
  });
  check(
    closedPost.status === 201 && closedPost.body.post.status === 'closed' && closedPost.body.post.outcomeUnits === 2,
    'closed with an outcome',
    closedPost.body,
  );

  const afterClose = await call('GET', '/market/posts?type=sale', { token: saver.token });
  check(!afterClose.body.posts.some((entry) => entry.id === postId), 'a closed post leaves the open market', afterClose.body);
  const myAfter = await call('GET', '/market/posts/mine', { token: seller.token });
  check(myAfter.body.counts.closed === 1, 'my posts move it to closed', myAfter.body.counts);

  // --- the market search reads words, not patterns (patch 0038) ---
  // It runs after the counts above, and publishes and closes its own post, so the
  // numbers those checks read are still only about the first post.
  // Published and closed as the other merchant, so the seller's own counters and
  // closed-post checks keep the numbers they were written against.
  const withNotes = await call('POST', '/market/posts', {
    token: saver.token,
    body: { type: 'sale', brand: 'Xiaomi', model: 'Redmi Note 13', quantity: 2, price: 9200, notes: 'سيلد بضمان سنة (فاتورة)', area: 'سموحة' },
  });
  check(withNotes.status === 201, 'a post with notes and an area is published', withNotes);
  const notesId = withNotes.body.post.id;
  const byNotes = await call('GET', `/market/posts?q=${encodeURIComponent('سيلد')}`, { token: saver.token });
  check(byNotes.body.posts.some((entry) => entry.id === notesId), 'the search finds a word in the notes', byNotes.body);
  const byArea = await call('GET', `/market/posts?q=${encodeURIComponent('سموحة')}`, { token: saver.token });
  check(byArea.body.posts.some((entry) => entry.id === notesId), 'the search finds the area', byArea.body);
  const byBracket = await call('GET', `/market/posts?q=${encodeURIComponent('(فاتورة')}`, { token: saver.token });
  check(byBracket.status === 200, 'a bracket in the search box is a character, not a crash', byBracket);
  check(byBracket.body.posts.some((entry) => entry.id === notesId), 'and it still finds the post', byBracket.body);
  const notesClosed = await call('POST', `/market/posts/${notesId}/close`, { token: saver.token, body: { result: 'sold', units: 2 } });
  check(notesClosed.status === 201, 'the notes post is closed again', notesClosed);

  // --- per-chat unread counts (patch 0013) ---
  const offersOnSecond = await call('GET', `/requests/${secondRequestId}/offers`, { token: buyerToken });
  const secondOfferId = offersOnSecond.body.offers[0].id;
  const pickedChat = await call('POST', `/requests/${secondRequestId}/pick`, {
    token: buyerToken,
    body: { offerId: secondOfferId },
  });
  check(pickedChat.status === 201, 'buyer picked the offer and a chat opened', pickedChat);
  const chatId = pickedChat.body.chat?.id ?? pickedChat.body.chat?._id ?? pickedChat.body.chat;

  await call('POST', `/chats/${chatId}/messages`, { token: buyerToken, body: { body: 'تمام، هاخده' } });
  const sellerChats = await call('GET', '/chats', { token: seller.token });
  const dealChat = sellerChats.body.chats.find((entry) => entry.id === chatId);
  check(dealChat && dealChat.unreadCount >= 1, 'the seller sees an unread badge on the chat', dealChat);
  check(sellerChats.body.unreadTotal >= 1, 'and a total for the tab', sellerChats.body.unreadTotal);

  const markedRead = await call('POST', `/chats/${chatId}/read`, { token: seller.token, body: {} });
  check(markedRead.status === 201 && markedRead.body.unreadCount === 0, 'opening it clears the badge', markedRead.body);
  const sellerChatsAfter = await call('GET', '/chats', { token: seller.token });
  const clearedChat = sellerChatsAfter.body.chats.find((entry) => entry.id === chatId);
  check(clearedChat.unreadCount === 0, 'the badge stays cleared', clearedChat);

  // --- the pre-deal chat from a post (patch 0014) ---
  const secondPost = await call('POST', '/market/posts', {
    token: seller.token,
    body: { type: 'sale', brand: 'Samsung', model: 'Galaxy S24 FE', quantity: 3, price: 33500 },
  });
  check(secondPost.status === 201, 'seller published a second post', secondPost);
  const secondPostId = secondPost.body.post.id;

  const preDeal = await call('POST', `/market/posts/${secondPostId}/chat`, { token: saver.token, body: {} });
  check(preDeal.status === 201 && preDeal.body.created === true, 'كلّمه opened a thread', preDeal.body);
  const preDealChatId = preDeal.body.chat.id;
  check(preDeal.body.chat.post && preDeal.body.chat.post.id === secondPostId, 'the thread carries the post', preDeal.body.chat);

  const preDealAgain = await call('POST', `/market/posts/${secondPostId}/chat`, { token: saver.token, body: {} });
  check(preDealAgain.body.created === false && preDealAgain.body.chat.id === preDealChatId, 'tapping again lands in the same thread', preDealAgain.body);

  const withChat = await call('GET', '/market/posts/mine', { token: seller.token });
  const secondRow = withChat.body.posts.find((entry) => entry.id === secondPostId);
  check(secondRow.chatCount === 1, 'the post now counts its chat', secondRow);

  // --- contacts: hashes only, approved merchants only, one thread per pair (patch 0046) ---
  const PEPPER = process.env.CONTACTS_PEPPER ?? 'souq-mobile-contacts-v1';
  const hashOf = (mobile) => createHash('sha256').update(`${PEPPER}:${mobile}`).digest('hex');
  // A merchant with no chat yet, so "created" is unambiguous.
  const neighbour = await approvedMerchant(adminToken, '+201110000009', 'موبايلات الجيران');
  const matched = await call('POST', '/contacts/match', { token: neighbour.token, body: { hashes: [hashOf('+201110000001'), hashOf('+201599999999')] } });
  check(matched.status === 201 && matched.body.count === 1, 'a saved number finds its account', matched.body);
  const saverUserId = matched.body.contacts[0].userId;
  check(
    !('name' in matched.body.contacts[0]) && !('mobile' in matched.body.contacts[0]),
    'the match carries no name and no number',
    matched.body.contacts[0],
  );
  const openContact = await call('POST', `/contacts/${saverUserId}/chat`, { token: neighbour.token, body: {} });
  check(openContact.status === 201 && openContact.body.created === true, 'a contact opens a private chat', openContact.body);
  const contactChatId = openContact.body.chat.id;
  check(!openContact.body.chat.counterpart.mobile, 'the chat still hides the other number', openContact.body.chat.counterpart);
  const openAgain = await call('POST', `/contacts/${saverUserId}/chat`, { token: neighbour.token, body: {} });
  check(openAgain.body.created === false && openAgain.body.chat.id === contactChatId, 'opening the same contact again lands in the same thread', openAgain.body);
  const samePair = await call('POST', '/contacts/match', { token: neighbour.token, body: { hashes: [hashOf('+201110000001')] } });
  check(samePair.body.count === 1, 'a second sync answers the same way', samePair.body);
  // Three an hour: the fourth is the one that is refused.
  await call('POST', '/contacts/match', { token: neighbour.token, body: { hashes: [hashOf('+201110000001')] } });
  const overLimit = await call('POST', '/contacts/match', { token: neighbour.token, body: { hashes: [hashOf('+201110000001')] } });
  check(overLimit.status === 429 && overLimit.body.error.code === 'CONTACTS_RATE_LIMITED', 'the sync is rate limited', overLimit.body);

  // --- article fields: category, cover, read time, linked models (patch 0015) ---
  const article = await call('POST', '/admin/announcements', {
    token: adminToken,
    body: {
      title: 'موعد نزول Galaxy A55 الجديد',
      body: 'كلام كتير عن الموبايل. '.repeat(120),
      audience: 'all',
      category: 'releases',
      coverKey: 'feed/cover-a55.png',
      models: [modelId],
    },
  });
  check(article.status === 201 && article.body.announcement.category === 'releases', 'admin wrote an article with a category', article.body);
  await call('POST', `/admin/announcements/${article.body.announcement.id}/publish`, { token: adminToken, body: {} });

  const releases = await call('GET', '/feed?category=releases', { token: saver.token });
  const story = releases.body.announcements[0];
  check(Boolean(story), 'the article is under إطلاقات', releases.body);
  check(story.readMinutes >= 1, 'it carries a read time', story.readMinutes);
  check(typeof story.coverUrl === 'string' && story.coverUrl.includes('cover-a55'), 'and a cover link', story.coverUrl);
  check(
    story.models.length === 1 && story.models[0].id === modelId && story.models[0].lowestSellingPrice === 24000,
    'the linked model comes with its market price',
    story.models,
  );

  // --- account counters (patch 0016) ---
  const counters = await call('GET', '/merchants/me/counters', { token: seller.token });
  check(counters.status === 200, 'the account counters answer', counters);
  check(counters.body.cards.chats >= 1, 'chats are counted', counters.body.cards);
  check(counters.body.rows.postsClosed === 1, 'closed posts are counted', counters.body.rows);
  check(counters.body.rows.unreadNotifications >= 1, 'unread notifications are counted', counters.body.rows);

  // --- market rules acceptance and the review steps (patch 0017) ---
  const rules = await call('GET', '/legal/market-rules', { token: saver.token });
  check(rules.status === 200 && rules.body.accepted === false, 'the rules start unaccepted', rules.body);
  const accepted = await call('POST', '/legal/market-rules/accept', { token: saver.token, body: {} });
  check(accepted.status === 201 && accepted.body.accepted === true, 'تمام فهمت is recorded', accepted.body);
  const rulesAfter = await call('GET', '/legal/market-rules', { token: saver.token });
  check(rulesAfter.body.accepted === true && rulesAfter.body.acceptedVersion === '1.0.0', 'and reads back', rulesAfter.body);

  const me = await call('GET', '/merchants/me', { token: saver.token });
  check(
    me.body.steps && me.body.steps.marketAccess === 'open' && me.body.steps.registryReview === 'done',
    'the review steps say the account is open',
    me.body.steps,
  );

  // --- review again on a shop change (patch 0018) ---
  const areaOnly = await call('PATCH', '/merchants/me', { token: seller.token, body: { area: 'مدينة نصر' } });
  check(areaOnly.body.sentBackToReview === false && areaOnly.body.merchant.status === 'approved', 'changing the area keeps the account approved', areaOnly.body);

  const renamed = await call('PATCH', '/merchants/me', { token: seller.token, body: { shopNameAr: 'الحرية فون وموبايلات' } });
  check(renamed.body.sentBackToReview === true && renamed.body.merchant.status === 'under_review', 'changing the shop name sends it back to review', renamed.body);
  const blocked = await call('POST', '/market/posts', { token: seller.token, body: { type: 'sale', brand: 'Samsung', model: 'Galaxy A55', price: 20000 } });
  check(blocked.status === 403, 'and trading waits while under review', blocked.status);
  const pricesWhileWaiting = await call('GET', '/market-prices', { token: seller.token });
  check(pricesWhileWaiting.status === 200, 'prices stay readable meanwhile', pricesWhileWaiting.status);

  // --- the support thread (patch 0019) ---
  const supportSent = await call('POST', '/support/messages', { token: saver.token, body: { body: 'مش لاقي عرضي في السوق' } });
  check(supportSent.status === 201 && supportSent.body.message.from === 'merchant', 'the merchant wrote to support', supportSent.body);
  const inbox = await call('GET', '/admin/support', { token: adminToken });
  check(inbox.status === 200 && inbox.body.count >= 1, 'the admin inbox has it', inbox.body);
  const adminThread = inbox.body.threads[0];
  const supportReply = await call('POST', `/admin/support/${adminThread.userId}/reply`, {
    token: adminToken,
    body: { body: 'العرض محتاج مراجعة، هيتفتح بكرة' },
  });
  check(supportReply.status === 201 && supportReply.body.message.from === 'support', 'the admin answered', supportReply.body);
  const myThread = await call('GET', '/support/messages', { token: saver.token });
  check(myThread.body.count >= 2 && myThread.body.messages[1].from === 'support', 'the merchant sees the answer', myThread.body);

  // --- variant pricing: colour and storage (patch 0020) ---
  const variantModel = await call('POST', '/admin/phone-models', {
    token: adminToken,
    body: {
      brand: 'Samsung',
      model: 'Galaxy S24 FE',
      colours: ['كحلي', 'أبيض'],
      specs: { ramGb: 8, storageOptionsGb: [128, 256] },
    },
  });
  check(variantModel.status === 201, 'admin added a model with colours', variantModel);
  const variantModelId = variantModel.body.phoneModel?.id ?? variantModel.body.model?.id ?? variantModel.body.id;

  const oneColour = await call('PUT', `/distributor/selling-prices/${variantModelId}`, {
    token: distributorToken,
    body: { sellingPrice: 33500, colour: 'كحلي', storageGb: 256 },
  });
  check(oneColour.status === 200 && oneColour.body.distributorPrice.colour === 'كحلي', 'distributor priced one colour', oneColour.body);

  const variantMarket = await call('GET', '/market-prices', { token: saver.token });
  const variantRow = variantMarket.body.prices.find((entry) => entry.phoneModel.id === variantModelId);
  check(variantRow.variants.length === 4, 'the model lists its four variants', variantRow.variants);
  check(
    variantRow.variants.every((entry) => entry.lowestSellingPrice !== null),
    'no variant is left without a price',
    variantRow.variants,
  );
  const inheritedVariants = variantRow.variants.filter((entry) => entry.inherited === true);
  check(
    inheritedVariants.length === 3 && inheritedVariants.every((entry) => entry.lowestSellingPrice === 33500),
    'the other colours take the same price',
    inheritedVariants,
  );
  check(variantRow.lowestSellingPrice === 33500, 'and the model price is that price', variantRow.lowestSellingPrice);

  // --- market room presence (patch 0021) ---
  const presenceBefore = await call('GET', '/groups/merchant/presence', { token: saver.token });
  check(presenceBefore.status === 200 && presenceBefore.body.memberCount >= 1, 'the room reports its members', presenceBefore.body);
  const baselineOnline = presenceBefore.body.onlineCount;

  const socket = io(BASE, { auth: { token: saver.token }, transports: ['websocket'], forceNew: true, reconnection: false });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('socket connect timeout')), 8000);
    socket.on('connect', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.on('connect_error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
  await new Promise((resolve) => setTimeout(resolve, 200));

  const presenceOnline = await call('GET', '/groups/merchant/presence', { token: saver.token });
  check(presenceOnline.body.youAreOnline === true, 'my own socket counts as online', presenceOnline.body);
  check(presenceOnline.body.onlineCount === baselineOnline + 1, 'and the count went up by one', presenceOnline.body.onlineCount);
  const overviewOnline = await call('GET', '/groups/merchant', { token: saver.token });
  check(overviewOnline.body.group.onlineCount === baselineOnline + 1, 'the room overview shows it too', overviewOnline.body.group.onlineCount);

  socket.close();
  await new Promise((resolve) => setTimeout(resolve, 300));
  const presenceAfter = await call('GET', '/groups/merchant/presence', { token: saver.token });
  check(presenceAfter.body.onlineCount === baselineOnline, 'closing the socket takes me offline again', presenceAfter.body.onlineCount);

  // --- voice notes (patch 0022) ---
  const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(400, 7)]);
  const audioForm = new FormData();
  audioForm.append('file', new Blob([WEBM], { type: 'audio/webm' }), 'note.webm');
  const audioUpload = await call('POST', '/chat/attachments/audio', { token: buyerToken, form: audioForm });
  check(audioUpload.status === 201 && audioUpload.body.attachment.kind === 'audio', 'a voice note uploads as audio', audioUpload);
  check(audioUpload.body.attachment.mimeType === 'audio/webm', 'and keeps the container it was recorded in', audioUpload.body.attachment);
  const audioKey = audioUpload.body.attachment.key;

  const audioMessage = await call('POST', `/chats/${chatId}/messages`, { token: buyerToken, body: { attachments: [audioKey] } });
  check(audioMessage.status === 201, 'the note rides a chat message', audioMessage);
  const chatHistory = await call('GET', `/chats/${chatId}/messages`, { token: seller.token });
  const chatNote = chatHistory.body.messages[chatHistory.body.messages.length - 1];
  check(chatNote.attachments.length === 1 && chatNote.attachments[0].kind === 'audio', 'the other side reads it as audio', chatNote.attachments);
  check(Boolean(chatNote.attachments[0].url), 'and gets a url to play it', chatNote.attachments[0]);

  const roomForm = new FormData();
  roomForm.append('file', new Blob([WEBM], { type: 'audio/webm' }), 'room.webm');
  const roomUpload = await call('POST', '/chat/attachments/audio', { token: saver.token, form: roomForm });
  check(roomUpload.status === 201, 'a merchant uploads one too', roomUpload);
  const roomPost = await call('POST', '/groups/merchant/messages', {
    token: saver.token,
    body: { body: '', attachments: [roomUpload.body.attachment.key] },
  });
  check(roomPost.status === 201, 'and posts it in the market room', roomPost);
  check(roomPost.body.message.attachments[0].kind === 'audio', 'the room marks it as audio', roomPost.body.message.attachments);

  const pictureForm = new FormData();
  pictureForm.append('file', new Blob([PNG], { type: 'image/png' }), 'photo.png');
  // What an Android recorder actually writes: an MP4 container, so 'ftyp' sits at offset 4.
  const M4A = Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x20]),
    Buffer.from('ftypM4A ', 'latin1'),
    Buffer.alloc(400, 3),
  ]);
  const m4aForm = new FormData();
  m4aForm.append('file', new Blob([M4A], { type: 'audio/mp4' }), 'note.m4a');
  const m4aUpload = await call('POST', '/chat/attachments/audio', { token: buyerToken, form: m4aForm });
  check(m4aUpload.status === 201 && m4aUpload.body.attachment.kind === 'audio', 'an m4a from a phone recorder is accepted', m4aUpload.body);
  check(String(m4aUpload.body.attachment.key).endsWith('.m4a'), 'and is stored with a playable extension', m4aUpload.body.attachment);

  const m4aBase64 = await call('POST', '/chat/attachments/audio', {
    token: buyerToken,
    body: { data: M4A.toString('base64'), mimeType: 'audio/mp4', name: 'note.m4a' },
  });
  check(m4aBase64.status === 201 && m4aBase64.body.attachment.kind === 'audio', 'the same m4a as base64 json', m4aBase64.body);

  // The same m4a under the aliases a phone might use, and with no declaration at all.
  for (const alias of ['audio/m4a', 'audio/x-m4a', 'audio/mp4a-latm', '']) {
    const aliased = await call('POST', '/chat/attachments/audio', {
      token: buyerToken,
      body: { data: M4A.toString('base64'), mimeType: alias, name: 'note.m4a' },
    });
    check(
      aliased.status === 201 && String(aliased.body.attachment.key).endsWith('.m4a'),
      `an m4a declared as "${alias || 'nothing'}" is accepted and stored as .m4a`,
      aliased.body,
    );
  }

  const notAudio = await call('POST', '/chat/attachments/audio', {
    token: buyerToken,
    body: { data: Buffer.from('this is a text file pretending to be audio, ftyp and all').toString('base64'), mimeType: 'audio/mp4' },
  });
  check(notAudio.status === 400 && notAudio.body.error.code === 'AUDIO_TYPE_NOT_SUPPORTED', 'and something that only claims to be audio is still refused', notAudio.body);

  const pictureToAudio = await call('POST', '/chat/attachments/audio', { token: buyerToken, form: pictureForm });
  check(pictureToAudio.status === 400 && pictureToAudio.body.error.code === 'AUDIO_TYPE_NOT_SUPPORTED', 'a picture is refused on the audio field', pictureToAudio.body);

  const foreignNote = await call('POST', `/chats/${chatId}/messages`, { token: buyerToken, body: { attachments: [roomUpload.body.attachment.key] } });
  check(foreignNote.status === 403 && foreignNote.body.error.code === 'ATTACHMENT_NOT_YOURS', 'a note uploaded by someone else cannot be sent', foreignNote.body);

  // --- the same files as base64 JSON (patch 0032) ---
  // A React Native upload dies as a network error before it leaves the phone for some files: the
  // multipart part is never built. Both routes take the bytes in a plain JSON body instead.
  const base64Image = await call('POST', '/chat/attachments', {
    token: buyerToken,
    body: { data: PNG.toString('base64'), mimeType: 'image/png', name: 'photo.png' },
  });
  check(base64Image.status === 201 && Boolean(base64Image.body.attachment?.key), 'a picture also uploads as base64 json', base64Image.body);
  check(base64Image.body.attachment.mimeType === 'image/webp', 'and is stored as WebP like any other', base64Image.body.attachment);

  const dataUrlImage = await call('POST', '/chat/attachments', {
    token: buyerToken,
    body: { data: `data:image/png;base64,${PNG.toString('base64')}` },
  });
  check(dataUrlImage.status === 201, 'a data: url carries its own type', dataUrlImage.body);

  const base64Audio = await call('POST', '/chat/attachments/audio', {
    token: buyerToken,
    body: { data: WEBM.toString('base64'), mimeType: 'audio/webm' },
  });
  check(base64Audio.status === 201 && base64Audio.body.attachment.kind === 'audio', 'a voice note uploads as base64 json', base64Audio.body);

  const base64Junk = await call('POST', '/chat/attachments', {
    token: buyerToken,
    body: { data: Buffer.from('not an image').toString('base64'), mimeType: 'image/png' },
  });
  check(base64Junk.status === 400 && base64Junk.body.error.code === 'INVALID_IMAGE', 'junk in the base64 field is still refused', base64Junk.body);

  const base64Empty = await call('POST', '/chat/attachments', { token: buyerToken, body: {} });
  check(base64Empty.status === 400 && base64Empty.body.error.code === 'FILE_REQUIRED', 'an empty body is refused', base64Empty.body);

  const mediaOnly = await call('POST', `/chats/${chatId}/messages`, {
    token: buyerToken,
    body: { attachments: [base64Image.body.attachment.key] },
  });
  check(mediaOnly.status === 201, 'a picture goes on its own, with no text', mediaOnly.body);
  check(mediaOnly.body.message.attachments.length === 1 && mediaOnly.body.message.body === '', 'and the message carries the picture alone', mediaOnly.body.message);

  // --- answering a message (patch 0033) ---
  const asked = await call('POST', `/chats/${chatId}/messages`, { token: seller.token, body: { body: 'الجهاز لسه متاح؟' } });
  check(asked.status === 201, 'a question in the thread', asked.body);
  const answer = await call('POST', `/chats/${chatId}/messages`, {
    token: buyerToken,
    body: { body: 'متاح', replyTo: asked.body.message.id },
  });
  check(answer.status === 201, 'a message can answer another one', answer.body);
  check(answer.body.message.replyTo?.id === asked.body.message.id, 'and carries the one it answers', answer.body.message.replyTo);
  check(Boolean(answer.body.message.replyTo?.sender?.name), 'with the sender name for the quote strip', answer.body.message.replyTo);
  check(answer.body.message.replyTo?.body === 'الجهاز لسه متاح؟', 'and the text that was answered', answer.body.message.replyTo);

  const strangerReply = await call('POST', `/chats/${chatId}/messages`, {
    token: buyerToken,
    body: { body: 'x', replyTo: '6b2281616a0dea147d283a7e' },
  });
  check(strangerReply.status === 400 && strangerReply.body.error.code === 'REPLY_NOT_FOUND', 'answering a message from another thread is refused', strangerReply.body);

  const roomSaid = await call('POST', '/groups/merchant/messages', { token: saver.token, body: { body: 'حد عنده 15 برو؟' } });
  const roomAnswer = await call('POST', '/groups/merchant/messages', {
    token: saver.token,
    body: { body: 'عندي', replyTo: roomSaid.body.message.id },
  });
  check(roomAnswer.status === 201 && roomAnswer.body.message?.replyTo?.id === roomSaid.body.message.id, 'the room answers too', roomAnswer.body);

  const pictureOnly = await call('POST', `/chats/${chatId}/messages`, { token: buyerToken, body: { attachments: [base64Image.body.attachment.key] } });
  check(pictureOnly.status === 201, 'a picture alone again', pictureOnly.body);
  const afterPicture = await call('GET', '/chats', { token: seller.token });
  const threadNow = afterPicture.body.chats.find((c) => c.id === chatId);
  check(threadNow.lastMessage?.preview === '[image]', 'an image-only message previews as [image], not a sentence', threadNow.lastMessage);

  // --- the morning digest (patch 0023) ---
  // The job runs on its own clock; start the server with DIGEST_HOUR set to the hour
  // you are running this, and DIGEST_TICK_SECONDS small, to watch it fire.
  if (!process.env.DIGEST_HOUR) {
    console.log('  --  digest section skipped (start the server with DIGEST_HOUR to run it)');
  } else {
    const movedAgain = await call('PUT', `/distributor/selling-prices/${variantModelId}`, {
      token: distributorToken,
      body: { sellingPrice: 33000, colour: 'كحلي', storageGb: 256 },
    });
    check(movedAgain.status === 200, 'a distributor moved that price again', movedAgain);

    const follow = await call('PUT', `/following/models/${variantModelId}`, { token: saver.token, body: {} });
    check(follow.status === 200, 'the merchant follows the model', follow);

    let summary = null;
    for (let attempt = 0; attempt < 20 && !summary; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const inbox = await call('GET', '/notifications?limit=50', { token: saver.token });
      summary = (inbox.body.items ?? []).find((item) => item.type === 'daily_digest') ?? null;
    }
    check(Boolean(summary), 'the morning summary arrived on its own', summary);
    check(summary.title.includes('ملخص الصبح'), 'it says what it is', summary.title);
    check(summary.category === 'prices', 'and sits in the prices tab', summary.category);
    const mover = (summary.data.movers ?? []).find((entry) => entry.phoneModelId === variantModelId);
    check(Boolean(mover), 'it names the model that moved', summary.data);
    check(mover.delta === -500, 'with the move it saw', mover);
    check(summary.data.changed >= 1 && summary.data.down >= 1, 'and counts the day', summary.data);

    await new Promise((resolve) => setTimeout(resolve, 3000));
    const after = await call('GET', '/notifications?limit=50', { token: saver.token });
    const summaries = (after.body.items ?? []).filter((item) => item.type === 'daily_digest');
    check(summaries.length === 1, 'once a day, not once a tick', summaries.length);
  }

  // --- the day the price screens count from (patch 0024) ---
  const cairoToday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const todayPage = await call('GET', '/market-prices/changes/today', { token: saver.token });
  check(todayPage.status === 200 && todayPage.body.date === cairoToday, 'the price page reports the Cairo day', todayPage.body.date);
  const movedToday = (todayPage.body.changes ?? []).find((row) => row.phoneModel.id === variantModelId);
  check(Boolean(movedToday), 'a move made today sits on today', todayPage.body.changes?.length);
  const yesterday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() - 24 * 60 * 60 * 1000));
  const oldPage = await call('GET', `/market-prices/changes/today?date=${yesterday}`, { token: saver.token });
  check(oldPage.status === 200 && oldPage.body.date === yesterday, 'and a named day reports that day', oldPage.body.date);

  console.log(`\nall ${passed} checks passed`);
})().catch((error) => {
  console.error('smoke crashed:', error);
  process.exit(1);
});
