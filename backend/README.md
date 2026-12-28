# phones-chat-backend

Marketplace backend for phone merchants and buyers. A buyer posts a request for a phone, approved
merchants compete with anonymous offers, the buyer picks one, and the two sides talk in a private
chat.

The API and this document are the product: the app, the dashboard and the frontend are built by
other people.

**Stack:** NestJS 11 with TypeScript, MongoDB with Mongoose, Socket.io, JWT access and refresh
tokens, Swagger generated from the code, role and permission guards, local disk storage behind a
storage interface.

This is the first slice rebuilt on NestJS. The Express slice was correct in behaviour and this port
keeps that behaviour; what changed is listed under [Decisions worth knowing](#decisions-worth-knowing).

---

## What is in this slice

**Ported from the Express slice, same behaviour**

1. **Auth** with JWT. Four account roles plus a super admin: `user`, `merchant`, `distributor`,
   `admin`, `super_admin`. A merchant registers and lands `under_review`; until an admin approves him he
   cannot browse requests, offer, or chat.
2. **Admin approval of merchants**: queue by status, approve, reject with a reason, suspend,
   reinstate. The reason is shown back to the merchant. A merchant cannot be approved until one
   identity document is on the profile: the commercial registry number and its photo for a shop, or
   a national ID photo for a merchant who trades without a shop. The profile records which one it
   was, and the review screen shows it.
3. **Requests**: brand, model, storage, condition, quantity, price hint, notes. Every field is
   optional and an empty one means open.
4. **Offers**: an approved merchant offers a price, condition, warranty, delivery time and notes.
   Offers are visible to anyone who can see the request, but the merchant's identity is hidden
   behind a stable alias (`Merchant #1`, `Merchant #2`). Only the request owner sees who is behind
   the offer he picked.
5. **Pick and close**: the buyer picks one offer; the request closes, the winner is `won`, the rest
   are `lost`, and a private chat opens.
6. **Private chat** over Socket.io, with REST endpoints for history and the chat list.

**New in this slice**

7. **Login with a mobile number and a one-time code**, not email and password. Pluggable OTP sender:
   a fixed test code written to the log in the demo, and a real SMS adapter left unimplemented.
8. **Merchant profile** as the team's data document describes it: shop account, status with its
   reason, and settings.
9. **File uploads** for the commercial registry photo, the national ID photo, the shop logo and up
   to five shop photos, on local disk behind a storage interface.
10. **Refresh tokens and signed-in devices**: each login opens a device session that can be listed,
    given a push token, and revoked on its own.
11. **Super admin and granted permissions**: a super admin makes admins and decides what each one
    may do. Admin routes are guarded by permission, not by the role name alone.
12. **Phone catalog**: admins enter phone models and their specs, and the app searches and compares
    them.
13. **Global merchant group**: one shared room every approved merchant can read and post in, over
    REST and Socket.io. Admins can read it to moderate and cannot post in it.
14. **Admin feed channel**: admins with the announcements permission write announcements, publish
    them to everyone, to merchants or to buyers, and the app reads them from a feed. Publishing
    pushes them to the open sockets.
15. **Distributor selling prices and the market view**: a distributor account keeps one selling
    price per phone model, admins review what the distributors entered, and the app reads the
    price range per model. This is the API the distributor dashboard talks to; the dashboard
    itself is the frontend team's.
16. **Images in chat**: a buyer or a merchant uploads an image, then sends it in the private chat or
    in the merchant group, alone or with text. The bytes go through the same storage interface, so
    R2 still drops in. Only the two sides of the private chat, and whoever may read the merchant
    group, can load the image.
17. **Every stored image is WebP.** Whatever the client sends (JPEG, PNG, WebP, HEIC or HEIF), the
    server re-encodes it to WebP before storing it: chat images, the registry photo, the logo and the
    shop photos. Transparency is kept, and the file is served as `image/webp`.
18. **Phone photos just work.** An iPhone HEIC or HEIF upload is decoded by a WebAssembly HEIF
    decoder and stored as WebP like everything else, because the prebuilt image library cannot read
    HEVC on its own. Android JPEGs with an EXIF rotation are stored upright.

Deliberately **not** in this slice, and where each plugs in later, is under
[What is deliberately left out](#what-is-deliberately-left-out).

---

## Requirements

- Node.js 20 or newer (built and tested on Node 22)
- MongoDB 6 or newer, local or Atlas
- `sharp` for the image conversion. `npm install` fetches its prebuilt binary on Windows, macOS and
  Linux, so there is nothing to compile
- `heic-decode` for HEIC and HEIF, a pure WebAssembly decoder with no native build step

## Run it

```bash
npm install
cp .env.example .env        # Windows PowerShell: copy .env.example .env
# edit .env: at minimum set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET
npm run build
npm run seed                # demo data: admins, merchants, buyer, requests, offers, one closed deal
npm start                   # http://localhost:4000
```

- Swagger UI: <http://localhost:4000/docs> (the JSON is at `/docs-json`)
- Health: <http://localhost:4000/health>
- `npm run seed -- --reset` wipes the demo collections first and rebuilds the world from scratch.
- `npm run seed:demo` fills the app with the **rich demo data**: 9 brands and 25 models with
  colours and specs, four distributors pricing hundreds of variants, merchants in every review
  state, buyer requests with competing offers, picked deals with chats (pictures and a voice
  note), market posts, news in all four tabs, follows, saved items, notifications, support
  threads and a busy market room. It prints the sign-in numbers for each kind of account.
  Safe to run twice: every row has a stable id, so a second run refreshes the demo instead of
  doubling it. `npm run seed:demo:dev` runs it from TypeScript.
- `node smoke-demo.mjs` (after `npm run seed:demo`, with the server up) walks the demo data over
  real HTTP: the market range, the inheritance rule, today's moves, the chat with its voice
  note, the feed, the room and the admin side.
- `npm run start:dev` runs `nest start --watch`.
- `npm run seed:dev` seeds straight from TypeScript with `ts-node`.
- On boot the server creates one **super admin** if the database has none, using `ADMIN_MOBILE` and
  `ADMIN_NAME` from `.env`.

### Signing in

There is no password. Ask for a code, then trade the code for tokens:

```bash
curl -X POST http://localhost:4000/api/auth/otp/request \
  -H 'content-type: application/json' -d '{"mobile":"+201000000001"}'

# the demo writes the code to the server log:
#   [OtpSender] login code for +201000000001 is 123456 (valid 300s, not sent by SMS)

curl -X POST http://localhost:4000/api/auth/otp/verify \
  -H 'content-type: application/json' \
  -d '{"mobile":"+201000000001","code":"123456","device":{"deviceId":"pixel-7","platform":"android"}}'
```

The code is never returned in a response. A local Egyptian number (`01000000001`) and its
international form (`+201000000001`) are the same account.

### Seeded accounts

Every account signs in with the fixed demo code (`123456` by default, from `OTP_FIXED_CODE`).

| Role | Mobile | State |
| --- | --- | --- |
| super_admin | `+201000000000` | full access, can create admins |
| admin | `+201000000010` | `merchant_reviews` only |
| admin | `+201000000011` | `prices` only |
| merchant | `+201000000001` | approved, shop `موبايلات كريم` |
| merchant | `+201000000002` | approved, shop `معرض منى للهواتف` |
| merchant | `+201000000003` | `under_review` (for the admin queue) |
| merchant | `+201000000005` | `suspended`, with a reason the merchant can read |
| distributor | `+201000000050` | `الموزع الرئيسي للهواتف`, prices for the three demo models |
| user (buyer) | `+201000000004` | buyer |

The seed also builds:

- one **open** request (Apple iPhone 15 Pro, 256GB, used, qty 2, hint 42,000 EGP) with two competing
  offers, so the anonymous offers list has something to show;
- one **closed** request (Samsung Galaxy S24 Ultra, 512GB) where the buyer picked Karim: request
  closed, one offer `won`, one `lost`, a chat with four messages in it, the last one an image with a
  line of text;
- three phone models with specs (`iPhone 15 Pro`, `Galaxy S24 Ultra`, `Redmi Note 13`).

`npm run seed` prints the ids of the seeded requests, chat and offers so the frontend can link
straight into the closed deal.

## Environment variables

| Variable | Required | Default | What it does |
| --- | --- | --- | --- |
| `NODE_ENV` | no | `development` | `production` changes error logging behaviour |
| `PORT` | no | `4000` | HTTP and Socket.io port |
| `CORS_ORIGIN` | no | `*` | Comma separated allowed origins, or `*` (refused in production). Applies to REST **and** Socket.io |
| `TRUST_PROXY_HOPS` | no | `1` | Proxies in front of the server, so `req.ip` and rate limits see the real client |
| `API_DOCS` | no | on, off in production | Serve Swagger at `/docs` |
| `THROTTLE_PER_MINUTE` | no | `300` | Requests per IP per minute on every route (off in tests) |
| `THROTTLE_OTP_PER_MINUTE` | no | `5` | Requests per IP per minute on the login code routes |
| `MONGO_URI` | no | `mongodb://127.0.0.1:27017/phones_chat` | Connection string; the database name is part of it |
| `JWT_ACCESS_SECRET` | **yes** | none | Signs access tokens. The server refuses to start without it |
| `JWT_REFRESH_SECRET` | **yes** | none | Signs refresh tokens. Use a different value |
| `JWT_ACCESS_TTL` | no | `15m` | Access token lifetime |
| `JWT_REFRESH_TTL` | no | `30d` | Refresh token lifetime |
| `JWT_ADMIN_REFRESH_TTL` | no | `12h` | Refresh token lifetime for admin accounts |
| `OTP_SENDER` | no | `log` | `log` writes the code to the server log; `sms` uses the real adapter |
| `OTP_FIXED_CODE` | no | `123456` | The code used while `OTP_SENDER=log` |
| `OTP_TTL_SECONDS` | no | `300` | How long a code stays valid |
| `OTP_MAX_ATTEMPTS` | no | `5` | Wrong guesses before the code dies |
| `OTP_RESEND_COOLDOWN_SECONDS` | no | `60` | Wait before another code for the same number |
| `OTP_DAILY_LIMIT` | no | `10` | Codes one number can request in 24 hours |
| `ADMIN_NAME` | no | `Platform Admin` | Name of the bootstrapped super admin |
| `ADMIN_MOBILE` | no | `+201000000000` | Mobile of the bootstrapped super admin |
| `ADMIN_EMAIL` | no | `admin@phones.local` | Optional email of the bootstrapped super admin |
| `STORAGE_DRIVER` | no | `local` | `local` disk, or `mongo` (GridFS) where the disk is wiped on restart; `r2` is wired but not implemented |
| `DEMO_SEED` | no | `false` | Fill an empty database with the demo data once, on boot |
| `STORAGE_LOCAL_DIR` | no | `./storage` | Where local uploads land |
| `UPLOAD_MAX_BYTES` | no | `12582912` | Largest accepted upload (12 MB) |
| `PUBLIC_BASE_URL` | no | `http://localhost:$PORT` | Prefix used to build file URLs |

## Conventions

- Base URL `http://localhost:4000`. Every REST route sits under `/api`, except `GET /health`.
  Swagger lives at `/docs`.
- Authenticated routes need `Authorization: Bearer <access token>`. The same access token
  authenticates Socket.io.
- Request bodies and responses are JSON.
- Errors always look like this:

```json
{ "error": { "code": "MERCHANT_NOT_APPROVED", "message": "Your merchant account is under review and cannot trade yet." } }
```

Validation errors add a `details` array:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request input",
    "details": [{ "field": "condition", "message": "condition must be one of the following values: new, used" }]
  }
}
```

- Ids are Mongo ObjectId strings. A malformed id returns `400 VALIDATION_ERROR`; a well-formed id
  that matches nothing returns `404`.
- Timestamps are ISO 8601 UTC strings.
- An empty string in a request field means "not given", exactly like an absent field.

### Status codes

| Code | When |
| --- | --- |
| 200 | read or update succeeded |
| 201 | created (login, request, offer, message, admin action) |
| 400 | validation failed, malformed id, malformed JSON, missing upload |
| 401 | missing, invalid or expired token; wrong or expired code |
| 403 | authenticated but not allowed: wrong role, merchant not approved, not the owner, not a participant, missing admin permission |
| 404 | no such request, offer, chat, merchant, phone model or route |
| 409 | state conflict: duplicate shop, duplicate offer, request already closed, offer not active, phone model exists, shop photo limit |
| 413 | body over 100kb, or an upload over the limit |
| 429 | too many code attempts, or a second code inside the cooldown |
| 500 | unexpected server error |

## Who can do what

| Action | user | merchant (under review / rejected / suspended) | merchant (approved) | distributor | admin | super_admin |
| --- | --- | --- | --- | --- | --- |
| Sign in, `GET /api/auth/me`, own devices | yes | yes | yes | yes | yes |
| Apply for a shop (`POST /api/merchants/apply`) | yes | already has one | already has one | no | no |
| Read and edit own shop profile, settings, files | no | yes | yes | no | no |
| Post a request, cancel it, pick an offer | yes | no | no | no | no |
| List requests | own only | no (`403 MERCHANT_NOT_APPROVED`) | open requests | all | all |
| Offer, edit or withdraw an offer | no | no | own offers, open requests only | no | no |
| See who is behind an offer | only the offer he picked | no | no | yes | yes |
| Read or send in a chat | participant only | participant only | participant only | participant only | participant only |
| Merchant review queue and decisions | no | no | no | with `merchant_reviews` | yes |
| Phone catalog writes | no | no | no | with `prices` | yes |
| Create admins, grant permissions | no | no | no | no | no | yes |
| Keep distributor selling prices, read the market view | market only | market only | market only | own prices | all, with `prices` | all |

Admin permissions are `prices`, `announcements` and `merchant_reviews`. A super admin holds all of
them and is the only account that can make admins and change what they may do.

## Endpoints

Full request and response schemas, with examples, are in Swagger at `/docs`. Below is the map.

### Health

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | `{ "status": "ok", "uptimeSeconds": 42 }`, outside `/api` |

### Auth

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/auth/otp/request` | `{ mobile }` → `{ sent, mobile, expiresInSeconds, resendAfterSeconds }` |
| POST | `/api/auth/otp/verify` | `{ mobile, code, name?, device? }` → access token, refresh token, user. Creates the account on first use |
| POST | `/api/auth/refresh` | `{ refreshToken }` → a new pair. The refresh token rotates; the old one stops working |
| POST | `/api/auth/logout` | `{ refreshToken? }`. With a token: that device. Without: every device |
| GET | `/api/auth/me` | The account plus `permissions` (`canTrade`, `canPostRequests`, `canReviewMerchants`, `canManagePrices`, `canManageAnnouncements`, `canManageAdmins`) |
| PATCH | `/api/auth/me` | `{ name?, email? }` |
| GET | `/api/auth/devices` | Signed-in devices, newest activity first |
| PATCH | `/api/auth/devices/:deviceId` | `{ pushToken?, label? }` |
| DELETE | `/api/auth/devices/:deviceId` | Signs that device out |

Login response:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIs...",
  "tokenType": "Bearer",
  "expiresIn": "15m",
  "refreshExpiresIn": "30d",
  "user": {
    "id": "6b2281616a0dea147d283a7e",
    "name": "كريم حسن",
    "mobile": "+201000000001",
    "email": null,
    "role": "merchant",
    "merchantStatus": "approved",
    "permissions": [],
    "createdAt": "2026-12-16T11:45:36.098Z"
  }
}
```

### Merchant profile

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/merchants/apply` | `{ contactName }` is enough. Sets the role to `merchant` and the status to `under_review` |
| GET | `/api/merchants/me` | The profile, its status and the reason |
| PATCH | `/api/merchants/me` | Shop fields: `contactName`, `shopNameAr`, `shopNameEn`, `commercialRegistryNumber`, `taxCardNumber`, `governorate`, `area`, `address`, `mapLocation` |
| PATCH | `/api/merchants/me/settings` | `{ language, notifications: { newOffers, newMessages, announcements, quietHours: { from, to } } }` |
| POST | `/api/merchants/me/registry-photo` | multipart, field `file`, JPEG/PNG/WebP. The document a shop is reviewed on |
| POST | `/api/merchants/me/national-id` | multipart, field `file`, JPEG/PNG/WebP. The document a merchant without a shop is reviewed on |
| POST | `/api/merchants/me/logo` | multipart, field `file` |
| POST | `/api/merchants/me/photos` | multipart, field `file`, up to 5 |
| DELETE | `/api/merchants/me/photos?key=<key>` | Removes one shop photo |
| GET | `/api/merchants/me/trading-check` | 200 only when an admin has approved the shop; 403 with the reason otherwise |

Profile shape:

```json
{
  "merchant": {
    "id": "6b22816131818e08eb101d77",
    "status": "approved",
    "statusReason": null,
    "reviewedAt": "2026-12-16T11:50:02.114Z",
    "reviewedBy": "6b2281616a0dea147d283a00",
    "contactName": "كريم حسن",
    "displayName": "موبايلات كريم",
    "hasShop": true,
    "identityDocument": "commercial_registry",
    "shopNameAr": "موبايلات كريم",
    "shopNameEn": "Karim Mobiles",
    "commercialRegistryNumber": "CR-2019-44571",
    "taxCardNumber": "512-884-993",
    "governorate": "القاهرة",
    "area": "مدينة نصر",
    "address": "شارع عباس العقاد، برج 14، الدور الثالث",
    "mapLocation": { "lat": 30.0588, "lng": 31.3401 },
    "files": {
      "registryPhoto": "http://localhost:4000/api/files/registry/6b2281.../m9x2k1ab.png",
      "registryPhotoKey": "registry/6b2281616a0dea147d283a7e/m9x2k1ab.png",
      "nationalIdPhoto": null,
      "nationalIdPhotoKey": null,
      "logo": null,
      "logoKey": null,
      "shopPhotos": [],
      "shopPhotoKeys": []
    },
    "settings": {
      "notifications": { "newOffers": true, "newMessages": true, "announcements": true, "quietHours": null },
      "language": "ar"
    },
    "account": {
      "id": "6b2281616a0dea147d283a7e",
      "name": "كريم حسن",
      "mobile": "+201000000001",
      "email": null,
      "lastActiveAt": "2026-12-16T12:01:44.002Z",
      "createdAt": "2026-12-16T11:45:36.190Z"
    },
    "createdAt": "2026-12-16T11:45:36.190Z",
    "updatedAt": "2026-12-16T12:01:44.002Z"
  }
}
```

### Admin: merchant review

Every route needs an admin holding `merchant_reviews` (a super admin passes).

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/admin/merchants?status=&page=&limit=` | `status` is `under_review` (default), `approved`, `rejected`, `suspended` or `all` |
| GET | `/api/admin/merchants/:id` | One merchant, including `identityDocument` and the document's link |
| POST | `/api/admin/merchants/:id/approve` | Safe twice: the second call answers `alreadyApproved: true`. `400 MERCHANT_PROFILE_INCOMPLETE` while neither identity document is on the profile (a commercial registry number with its photo, or a national ID photo), listing every missing field. Approving a suspended merchant is a `409`; reinstate instead |
| POST | `/api/admin/merchants/:id/reject` | `{ reason }` is **required** and is shown to the merchant. Rejecting an approved merchant revokes trading immediately |
| POST | `/api/admin/merchants/:id/suspend` | `{ reason }` required. Only from `approved` |
| POST | `/api/admin/merchants/:id/reinstate` | From `suspended` back to `approved` |

### Distributor

A distributor account keeps one **selling price** per phone model: what the distributor sells at,
not a wholesale price. Setting the same model again replaces the number instead of adding a row,
which is the write path the Excel import will use later.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/distributor/overview` | Company, `pricedModelCount`, last update |
| GET | `/api/distributor/selling-prices` | My selling prices with the phone model each belongs to |
| PUT | `/api/distributor/selling-prices/:phoneModelId` | `{ sellingPrice, currency?, note? }`. Upsert. A body that sends `price` instead is rejected |
| DELETE | `/api/distributor/selling-prices/:phoneModelId` | Removes my selling price |
| POST | `/api/admin/distributors` | Super admin only: `{ mobile, companyName }`. Creates the account or promotes an existing one |
| GET | `/api/admin/distributor-selling-prices?distributorId=&phoneModelId=` | `prices` permission: the selling prices the distributors entered |

### Market prices

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/market-prices?q=&brand=&page=&limit=` | Per phone model: `lowestSellingPrice`, `highestSellingPrice`, `distributorCount`, or nulls when nobody priced it |
| GET | `/api/market-prices/:phoneModelId` | Every distributor selling price for one model, cheapest first, with the company name |

Any signed-in account may read the market prices.

### Admin: announcements

Needs an admin holding `announcements` (a super admin passes).

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/admin/announcements` | `{ title, body, audience? }`. `audience` is `all` (default), `merchants` or `users`. Saved as a draft |
| GET | `/api/admin/announcements?status=&page=&limit=` | `status` is `draft`, `published` or `all` (default) |
| PATCH | `/api/admin/announcements/:id` | Edits title, body or audience |
| POST | `/api/admin/announcements/:id/publish` | Stamps `publishedAt`, puts it on the feed, pushes it to the sockets. Safe twice: the second call answers `alreadyPublished: true` |
| DELETE | `/api/admin/announcements/:id` | Removes it from the feed |

### Feed

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/feed?limit=20&before=<id>` | Published announcements for the caller's audience, newest first, with `hasMore` |
| GET | `/api/feed/:id` | One published announcement in the caller's audience |

A buyer sees announcements for `all` and `users`; a merchant sees `all` and `merchants`; an admin
sees everything, which is what the dashboard needs.

### Admin: admins and permissions

Super admin only.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/admin/admins` | Every admin and what each may do |
| POST | `/api/admin/admins` | `{ mobile, name?, permissions: [] }`. Creates the account or promotes an existing one |
| PATCH | `/api/admin/admins/:id/permissions` | `{ permissions: [] }` replaces the granted set |

### Requests

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/requests` | Buyer only. Every field optional; `{}` means "any phone" |
| GET | `/api/requests` | Merchant: open only. Buyer: own. Admin: all. Query: `status`, `brand`, `model`, `condition`, `page`, `limit` |
| GET | `/api/requests/mine` | Buyer only, with `offersCount` and `chatId` |
| GET | `/api/requests/:id` | Owner, admin, or an approved merchant for an open request or one he offered on. Adds `chatId` and, once closed, `winningOfferDetail` with the winning merchant |
| PATCH | `/api/requests/:id/cancel` | Owner only, open only |

Request body fields: `brand` (max 60), `model` (max 60), `storage` (max 20), `condition`
(`new` | `used`), `quantity` (1..1000, default 1), `priceHint` (number ≥ 0), `currency`
(3 letters, default `EGP`), `notes` (max 2000).

### Offers

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/requests/:id/offers` | Approved merchants only, open requests only, one live offer per merchant per request |
| GET | `/api/requests/:id/offers` | Anyone who can see the request. Sorted by price, then by creation. Withdrawn offers are omitted |
| PATCH | `/api/offers/:offerId` | Own offer, while the request is open |
| DELETE | `/api/offers/:offerId` | Withdraws it. A fresh offer later keeps the original alias |

Offer body fields: `price` (required), `currency`, `condition`, `warranty` (max 60),
`deliveryTimeDays` (0..365), `notes` (max 1000).

```json
{
  "count": 2,
  "request": { "id": "6b2281...", "status": "open", "winningOffer": null },
  "offers": [
    {
      "id": "6b2281...",
      "request": "6b2281...",
      "merchantAlias": "Merchant #2",
      "price": 43900,
      "currency": "EGP",
      "condition": "used",
      "warranty": "12 months shop warranty",
      "deliveryTimeDays": 3,
      "notes": "Mint condition, 98% battery health",
      "status": "active",
      "isMine": false,
      "pickedAt": null,
      "createdAt": "2026-12-16T11:45:36.545Z",
      "updatedAt": "2026-12-16T11:45:36.545Z"
    }
  ]
}
```

The `merchant` object appears only for an admin, or for the request owner on the offer he picked.

### Pick and close

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/requests/:id/pick` | `{ offerId }`, owner only. Closes the request, marks the winner `won` and the others `lost`, opens the chat, returns `{ request, winningOffer, chat }` |

The close is a conditional update, so two simultaneous picks cannot both win: the loser gets
`409 REQUEST_NOT_OPEN`.

### Chats

Participants only; anyone else gets `403 NOT_A_PARTICIPANT`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/chats` | My chats, newest activity first, with `counterpart` and `lastMessage` |
| GET | `/api/chats/:id` | One chat |
| GET | `/api/chats/:id/messages?limit=30&before=<message id>` | Oldest first, `hasMore` tells you whether older messages exist |
| POST | `/api/chats/:id/messages` | `{ body?, attachments? }`. `body` is 1..2000 characters; `attachments` is up to four keys from the upload endpoint. At least one of the two is required. Saved and pushed to the socket room |
| POST | `/api/chat/attachments` | Multipart `file`, one JPEG, PNG or WebP up to the upload limit. Returns `{ attachment: { key, url, mimeType, size } }`; send the `key` with the message |

A message with an image and no text is allowed, and the chat list shows its preview as `[image]`.

### Phone catalog

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/phone-models?q=&brand=&page=&limit=` | Any signed-in account. `q` matches brand, model and the aliases buyers type |
| GET | `/api/phone-models/compare?ids=a,b` | Two or three ids, with the spec fields that differ |
| GET | `/api/phone-models/:id` | One model with its specs |
| POST | `/api/admin/phone-models` | `prices` permission. `{ brand, model, aliases?, releaseYear?, specs? }` |
| PATCH | `/api/admin/phone-models/:id` | `prices` permission. Sends only the fields to change |
| DELETE | `/api/admin/phone-models/:id` | `prices` permission |

Specs: `screen`, `chipset`, `ramGb`, `storageOptionsGb` (array), `batteryMah`, `mainCamera`, `os`,
`network`.

### Merchant group

One shared room for every approved merchant. Approved merchants read and post; an admin may read it
to moderate and cannot post.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/groups/merchant` | `{ id, name, memberCount, messageCount, lastMessageAt, canPost }` |
| GET | `/api/groups/merchant/messages?limit=30&before=<message id>` | History, oldest first, with `hasMore` |
| POST | `/api/groups/merchant/messages` | `{ body?, attachments? }`, same rules as a private chat message. Also pushed to the socket room |
| GET | `/api/groups/merchant/messages/:id` | One message |

### Files

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/files/:prefix/:ownerId/:name` | A signed-in account is always needed. Logos and shop photos are readable by any signed-in account; a registry photo only by its owner and by an admin holding `merchant_reviews`; a chat image only by the uploader, by the two sides of the chat that carries it, and, for a merchant-group image, by anyone who may read the group |

Accepted types are JPEG, PNG, WebP, HEIC and HEIF. The declared type is checked first, but a HEIF
container is recognised from its bytes too, because a browser on Windows often sends
`application/octet-stream` for a `.heic`.

Every upload is re-encoded to WebP before it is stored, so the stored file, its URL and its
`Content-Type` are WebP whatever the client sent: a JPEG or a PNG comes back as `<name>.webp` served
as `image/webp`. Files stored before this rule keep their old extension and are still served with
their old type. A file whose type looks right but whose bytes are not an image is refused with
`400 INVALID_IMAGE` and nothing is stored; the type check (`400 UNSUPPORTED_FILE_TYPE`) and the size
limit (`413 PAYLOAD_TOO_LARGE`) both run before any decoding.

A chat image is **not** readable by every signed-in account: an account outside the chat gets
`403 FILE_FORBIDDEN`, and a request with no token gets `401`. Before the message is sent the
uploader can load his own upload; after it is sent both sides can. Keys are scoped to the uploader
(`chat/<userId>/<name>`), so a message cannot carry an image somebody else uploaded:
`403 ATTACHMENT_NOT_YOURS`. The upload endpoint answers `400 UNSUPPORTED_FILE_TYPE` for anything
that is not an image, `400 FILE_REQUIRED` with no file, and `413 PAYLOAD_TOO_LARGE` over the limit.
A message with more than four keys is refused by validation, and a key that is not on disk answers
`400 ATTACHMENT_NOT_FOUND`.

## Socket.io

Same port as the API, same access token, in the handshake:

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:4000', {
  auth: { token: accessToken },
  transports: ['websocket'],
});
```

A missing, invalid or expired token fails the handshake: the client gets `connect_error` with the
message `MISSING_TOKEN`, `INVALID_TOKEN` or `TOKEN_EXPIRED`.

### Client to server

| Event | Payload | Ack | What it does |
| --- | --- | --- | --- |
| `chat:join` | `{ chatId }` | `{ ok: true, chatId }` or `{ ok: false, error: { code, message } }` | Joins the room. Participants only |
| `chat:leave` | `{ chatId }` | none | Leaves the room |
| `chat:message` | `{ chatId, body?, attachments?, clientId? }` | `{ ok: true, clientId, message }` or `{ ok: false, error }` | Saves the message and broadcasts it. `clientId` comes back so the sender can match the ack to the message it rendered |
| `chat:typing` | `{ chatId }` | none | Relayed to the other participant |
| `group:join` | `{}` | `{ ok: true, groupId }` or `{ ok: false, error }` | Joins the global merchant group room. Approved merchants and admins only |
| `group:leave` | `{}` | none | Leaves the group room |
| `group:message` | `{ body?, attachments?, clientId? }` | `{ ok: true, clientId, message }` or `{ ok: false, error }` | Posts in the group and broadcasts it. Approved merchants only |
| `group:typing` | `{}` | none | Relayed to the rest of the group |
| `feed:join` | `{}` | `{ ok: true, audiences }` | Joins the feed rooms for the caller's audience |
| `feed:leave` | `{}` | none | Leaves the feed rooms |

### Server to client

| Event | Payload | When |
| --- | --- | --- |
| `session` | `{ userId, role, merchantStatus }` | Right after a successful connection |
| `chat:message` | `{ message }` | A new message in a room this socket joined, including messages sent over REST and the sender's own message |
| `chat:typing` | `{ chatId, userId, name }` | The other participant is typing |
| `group:message` | `{ message }` | A new message in the merchant group, including messages sent over REST |
| `group:typing` | `{ groupId, userId, name }` | Another merchant is typing in the group |
| `feed:announcement` | `{ announcement }` | An announcement was published to an audience this socket follows |

The sender of a message always comes from the socket's own token; anything the client puts in a
`sender` field is ignored.

## Tests

```bash
npm test
```

The suite talks to a real server over real HTTP and real Socket.io, against a real MongoDB. Nothing
is mocked, and no database is faked. Before running, make sure a `mongod` is reachable (default
`mongodb://127.0.0.1:27017`); the tests use the `phones_chat_test` database, drop it at the start of
each file, and never touch development data. Point them elsewhere with `TEST_MONGO_URI`.

**168 tests across 14 files:**

- `test/auth.e2e-spec.ts`: health, the generated Swagger document, code request and verify, the
  fixed code never leaving the server, local/international number normalisation, wrong code, expired
  code, attempt lockout, resend cooldown, single-use codes, `/me`, missing and invalid tokens,
  refresh rotation and reuse, access token used as a refresh token, logout, name update, device list
  and revocation, error envelope for unknown routes, malformed ids and malformed JSON.
- `test/merchants.e2e-spec.ts`: applying with only a contact name, duplicate shop, optional fields,
  settings defaults, quiet hours, the trading guard, the suspension reason reaching the merchant,
  registry photo upload and its access rules, logo access, the five-photo limit, photo removal,
  wrong file type, missing file, oversized file, buyer kept out.
- `test/admin.e2e-spec.ts`: super admin granting permissions, replacing a permission set, admin
  management kept to the super admin, permission guards, the review queue and its pagination,
  approval refused with neither the registry number nor the photo, refused on the number alone,
  refused on the photo alone, approved once both are on file, who approved and when, approving
  twice, reject with a required reason, suspend and reinstate, invalid transitions, 404 and 400
  paths.
- `test/requests.e2e-spec.ts`: full request, empty request, empty strings as open fields, validation,
  per-role listing scope, brand filtering that does not let a regex through, hidden requests,
  owner-only cancel, missing request, missing token, admin view.
- `test/offers.e2e-spec.ts`: offer creation and alias assignment, anonymity for the buyer and for a
  competing merchant, identity shown to an admin, duplicate guard, unapproved merchant, closed
  request, missing price, edit and withdraw, reviving a withdrawn offer, someone else's offer, pick
  and close with the winner revealed and the loser still anonymous, second pick, withdrawn offer,
  other request's offer, request detail after close.
- `test/chat.e2e-spec.ts`: one chat per deal, REST send and read, stranger kept out, empty message,
  history pagination with the `before` cursor, socket auth rejection, the `session` event, join
  rules, socket to socket delivery with the ack, REST to socket delivery, typing relay, a spoofed
  sender ignored, socket error acks, chat list with the last message preview.
- `test/catalog.e2e-spec.ts`: creating a model with specs, duplicate refusal, permission guards,
  search by brand, by model text and by alias, compare with the differing fields, compare argument
  validation, spec updates, delete, token required.
- `test/groups.e2e-spec.ts`: the group overview, a merchant posting and another reading, an
  unapproved merchant kept out, a buyer kept out, an admin reading but not posting, an empty message,
  a bad cursor, history pagination, the socket room join rules, delivery to every merchant in the
  room, a REST post reaching the socket, typing relay and a socket post from an unapproved merchant.
- `test/feed.e2e-spec.ts`: drafting an announcement, the announcements permission, a draft staying
  off every feed, publishing with its timestamp and the repeat publish, a merchants-only
  announcement reaching merchants and not buyers, editing, deleting, the admin list by status, feed
  pagination, the socket push reaching merchants and not buyers, and the feed needing a token.
- `test/distributor.e2e-spec.ts`: promoting an account to distributor, that promotion kept to a
  super admin, a merchant refused, a selling price set and replaced rather than duplicated, a body
  that sends `price` rejected with the field named and the stored number untouched, an unknown phone
  model, buyers and merchants kept out, the market range and the per-model detail, a model nobody
  priced, the admin view and its permission, removing a selling price, and a distributor kept out of
  the buyer request list.
- `test/chat-attachments.e2e-spec.ts`: uploading an image and getting the key back, a non-image
  refused, a missing file, the size limit, an image sent with no text, text and an image together,
  a message with neither, more than four images, someone else's key, a key that is not stored, the
  image loading for both sides of the chat and for nobody else, the same inside the merchant group
  for approved merchants and admins but not for a buyer or an unapproved merchant, an unapproved
  merchant kept out of the group, and an image message over the socket.
- `test/image-conversion.e2e-spec.ts`: a JPEG stored as WebP with its width and height intact and
  smaller than the original, a transparent PNG staying transparent, the registry photo, the logo and
  a shop photo converting too, bytes that are not an image refused as `INVALID_IMAGE` even when the
  type says PNG, and the wrong type and oversized refusals still happening before any conversion.
- `test/heic.e2e-spec.ts`: a real HEIC file (1280x854, kept as base64 under `test/fixtures`) stored
  as a WebP of the same dimensions and smaller than the original, a HEIC labelled
  `application/octet-stream` still accepted, an `image/heif` upload accepted, a broken HEIC refused
  as `INVALID_IMAGE`, an Android-style JPEG with EXIF rotation stored upright, HEIC accepted for the
  registry photo, the WebAssembly decoder reading the same file, and a non-image type still refused.
- `test/seed.e2e-spec.ts`: the demo world and the ids it prints, seeded accounts signing in with the
  right roles, the anonymous offers and the closed deal with its chat, and running twice without
  duplicating anything.

## Project layout

```
src/
  main.ts                     boot: config, app wiring, super admin, listen
  bootstrap.ts                one place for prefix, pipes, filters, CORS, Swagger
  app.module.ts               module graph
  config/                     typed, validated environment
  common/
    api-error.ts              ApiError and its factories
    constants.ts              roles, statuses, permissions, enums
    decorators/               @Public, @Roles, @Permissions, @CurrentUser
    guards/                   JwtAuthGuard, RolesGuard, PermissionsGuard, MerchantApprovedGuard
    filters/                  the one error envelope
    pipes/                    ParseObjectIdPipe
    serializers.ts            every API shape
    attachment.schema.ts      one chat image on a message
    security.module.ts        wires the guards globally
  schemas/                    User, MerchantProfile, DeviceSession, OtpCode, PhoneRequest,
                              Offer, Chat, Message
  auth/                       OTP login, tokens, devices (otp/ holds the sender interface)
  merchants/                  profile, settings, uploads
  admin/                      merchant review, admins and permissions
  requests/                   requests, plus deals/ for pick and close
  offers/                     offers
  chats/                      chat list, history, the message write path
  realtime/                   Socket.io gateway and the CORS adapter
  catalog/                    phone models, search, compare
  groups/                     the global merchant group
  feed/                       admin announcements and the reader feed
  distributor/                distributor prices and the market view
  storage/                    StorageService interface, local disk driver, R2 stub, file route,
                              chat image upload, the per-prefix read rules, and the WebP encoder
  seed/                       first-run super admin, demo world, run-seed script
test/                         the 168 HTTP and socket tests
```

## Decisions worth knowing

**Where this differs from the Express slice**

- **Login is a mobile number and a one-time code**, as the data document says, for every role. The
  email and password endpoints are gone. Email is now an optional field on the account.
- **`merchant` replaces `trader`**, and `pending` became `under_review`, following the data
  document's wording. The anonymous alias is `Merchant #1`, `Merchant #2`, and the offer field is
  `merchantAlias`.
- **`MERCHANT_NOT_APPROVED` replaces `TRADER_NOT_APPROVED`**, with the status and the admin's reason
  in the message.
- **Reject and suspend require a reason.** The data document makes the reason a field the merchant
  sees, so an empty one would leave him with nothing.
- **One identity document blocks approval, whichever it is.** A shop is reviewed on the commercial
  registry number and its photo; a merchant who trades without a shop is reviewed on a national ID
  photo. Both are checked in `src/admin/admin.service.ts`, and `test/admin.e2e-spec.ts` covers the
  number alone, the photo alone, and nothing at all; `test/shopless-merchant.e2e-spec.ts` covers the
  shop-less path end to end.
- **A merchant may trade without a shop, and that is a normal account.** Decided on 17 December: no
  shop name, no registry, the person is the account. Approval, rejection, suspension and
  reinstatement work exactly as they do for a shop; the shop fields stay optional and the market
  card shows the chosen display name. `approve` answers `400 MERCHANT_PROFILE_INCOMPLETE` listing
  every missing piece
  until both are on file. Everything else on the profile (the tax card, the address, the location,
  the logo and the shop photos) stays optional, so the admin approves on what the merchant has.
- **Admin is two roles now.** `admin` holds a granted set of permissions (`prices`,
  `announcements`, `merchant_reviews`); `super_admin` holds everything and is the only account that
  can create admins and change what they may do. Routes are guarded by permission.
- **Catalog writes sit under the `prices` permission**, because the prices admin owns product and
  price data. Moving them to their own permission is a one-line change in
  `src/catalog/catalog.controller.ts` plus one constant.
- **A distributor is its own role.** The distributor dashboard needs an account that can keep
  prices and nothing else, so `distributor` joins the role list. A super admin creates it from a
  mobile number and a company name. A merchant or an admin account cannot also be a distributor,
  and a distributor cannot post requests or join the merchant group.
- **The distributor dashboard itself is not built here.** It is a React and Ant Design frontend
  owned by the other team; this slice is the API it talks to, and the Excel import will call the
  same write path.
- **A distributor price is a selling price, not wholesale.** One number per model stays. It is
  called `sellingPrice` in the schema, the request bodies, the responses and the market view, and a
  body that sends `price` is rejected rather than quietly accepted, so nobody reads it as
  wholesale.

**Design decisions carried over**

- **One chat per request.** Picking is final, so a request has at most one chat.
- **Aliases are permanent inside a request.** `Merchant #1` keeps that name even if the offer is
  withdrawn and resubmitted.
- **Admins are not buyers.** Only `role: "user"` posts requests or picks offers.
- **No transactions.** Pick uses a conditional update plus follow-up writes, so it needs a plain
  single-node MongoDB. If a process dies between those writes, the request is closed and the chat
  exists, but an offer status could stay `active`; a repair script belongs in a later slice.
- **No rate limiting** beyond the OTP cooldown and attempt limit. Add a real limiter before this
  faces the public internet.
- **Chat images are readable by the people in the conversation, not by every signed-in account.**
  The rule lives in `src/storage/file-access.service.ts`: the uploader may always load his own
  upload, the two sides of a chat may load an image that chat carries, and a merchant-group image
  follows the group's read rule (approved merchants and admins). Anything else is `403`, which is
  stricter than the logo rule on purpose: a chat is private.
- **An image is uploaded before it is sent.** The upload returns a key scoped to the uploader, and
  the message carries the key. That keeps the send path small and lets the client show its own
  picture while it uploads, and it is why a message cannot reference someone else's image.
- **Every image is re-encoded to WebP on the server**, with `sharp`, in `src/storage/image.ts`. WebP
  is a fraction of the size of the same JPEG or PNG at the same visual quality, and the app then
  never has to convert anything. The encoder keeps the alpha channel, so a transparent PNG stays
  transparent, and it applies the EXIF orientation first, so a phone photo is not stored sideways.
  Quality 82 is the default; a 40 megapixel ceiling bounds the work.
- **HEIC and HEIF go through a WebAssembly decoder, not through the native one.** The prebuilt
  libvips that ships with sharp leaves the HEVC decoder out for licensing reasons: it reads a
  HEIC's header and then fails on the pixels with "Support for this compression format has not been
  built in: HEVC". So a HEIF container is decoded by `heic-decode` and handed to sharp as raw
  pixels. That is the one path that works on every platform, which is why it is not a fallback.
  An iPhone photo costs about 0.4s of decoding for 1.1 megapixels.
- **A file that is not really an image is refused, not stored.** The type and size checks run
  first, then the decoder has to accept the bytes; anything else is `400 INVALID_IMAGE`. The
  extension a client sends is never trusted on its own.
- **Local disk uploads** with keys in the database. Files are served through an authenticated route,
  so a client sends its token to load an image.

## What is deliberately left out

Each of these was deferred on purpose, and each has a boundary in the code so it can be added
without a rewrite:

- **Redis and BullMQ.** Nothing here needs a queue. Scheduled work, when it arrives, runs in-process
  first. The OTP store is the natural first thing to move to Redis: it is one collection behind one
  service (`src/auth/otp/otp.service.ts`).
- **Cloudflare R2.** `src/storage/storage.interface.ts` is the seam.
  `src/storage/r2.storage.ts` is the empty adapter; implementing its three methods and setting
  `STORAGE_DRIVER=r2` is the whole change. Nothing else stores file bytes.
- **Atlas Search.** Search is a plain case-insensitive regex over `brand`, `modelName` and `aliases`
  in `src/catalog/catalog.service.ts`. Atlas Search replaces the filter inside `search()` and keeps
  the endpoint.
- **Distributor dashboard.** A separate frontend. The backend side is the catalog and, later, the
  prices module.
- **Excel price import.** Not built. When it comes, it is another writer of the catalog and the
  prices collection: an import service that validates rows and calls the same create/update paths
  the admin CRUD uses today.
- **Real SMS.** `src/auth/otp/sms-otp-sender.ts` is the adapter, unimplemented because the provider
  is not chosen. Set `OTP_SENDER=sms` once it is.
- **Read receipts, unread counts, message editing and deletion, voice notes, video, files other
  than images, ratings, and anything involving money.**

## Questions the team's documents leave open

1. **Which SMS provider.** The stack document names a local Egyptian provider with Twilio Verify as
   the alternative, and compares price per message. Not chosen, so the adapter stays empty.
2. **Who reads the registry photo.** Both the number and the photo are required to approve an
   account. Nothing records whether the admin actually compared them, so a note on the review is
   still an open idea.
3. **What suspension is for.** The data document lists the status but not the trigger. Today a
   `merchant_reviews` admin can suspend an approved merchant with a reason, and reinstate him.
4. **The marketplace flow is not in the data document.** Requests, offers and chat were built from
   the brief, not from the document, so the document should grow a section for them.
5. **Where prices come from.** The distributor keeps one price per model through the API now. The
   Excel sheet that will replace the manual entry has not been seen, so the import is still out.
6. **Wholesale prices are not modelled at all.** A distributor price is the selling price, which is
   settled. If the client later wants a separate wholesale number, it is a second field next to
   `sellingPrice`, not a reinterpretation of this one.
6. **Photo rules.** The profile allows up to five shop photos. Whether a registry photo is required
   before a shop may appear in search is not stated anywhere.
7. **Push notifications.** The device sessions already carry a push token, but nothing sends yet:
   Firebase Cloud Messaging is in the stack document and not in this slice.
