# Souq Mobile — merchant app

The React Native app for the merchant demo, built against the API in [`../backend`](../backend).
Screen numbers in the code (01, 02, 13 …) are the numbers in the design files and the screen map.

**Stack (as agreed in the tech-stack document):** Expo SDK 58 + TypeScript, Expo Router, NativeWind
(Tailwind) with the Souq Mobile design tokens, react-i18next (Arabic first, English), TanStack Query,
Zustand, React Hook Form + Zod, FlashList, lucide icons, Readex Pro.

## Phase 1 (this PR)

| # | Screen | Route | API |
| --- | --- | --- | --- |
| 12 | Splash | `/` | `GET /auth/me`, `GET /merchants/me` |
| 13 | Login | `/login` | `POST /auth/otp/request` |
| 14 | OTP | `/otp` | `POST /auth/otp/verify` |
| 15 / 15b | Register (shop / no shop) | `/register`, `/edit-shop` | `POST /merchants/apply`, `PATCH /merchants/me`, `POST /merchants/me/registry-photo`, `…/national-id`, `…/logo` |
| 16 | Under review (and rejected / suspended) | `/review` | `GET /merchants/me` (steps) |
| 01 | Today's prices | `/prices` | `GET /market-prices`, `…/summary`, `…/changes/today`, `GET /phone-models` (brands) |
| 02 | Phone details | `/phone/[id]` | `GET /market-prices/:id`, `PUT/DELETE /following/models/:id` |
| 03 | Compare | `/compare?ids=a,b` | `GET /phone-models/compare` |
| 17 | Search | `/search` | `GET /market-prices?q=` |
| 18 | Changed today | `/changes?direction=up` | `GET /market-prices/changes/today` |
| 19 | Notifications | `/notifications` | `GET /notifications`, `…/counts`, `POST …/:id/read`, `…/read-all` |
| 10 | Account (part) | `/account` | language and sign out |

## Phase 2 — market and messages

| # | Screen | Route | API |
| --- | --- | --- | --- |
| 04 | Market room (chat + trade posts in one timeline) | `/market` tab | `GET /groups/merchant`, `…/messages`, `GET /market/posts`; Socket.IO `group:join`, `group:message`, `group:typing` |
| 21 | Attach sheet | sheet on 04 | `POST /chat/attachments` for photos |
| 22 | Long-press menu | sheet on 04 | reply, reply privately, copy, close my offer |
| 05 | New post / edit post | `/post/new?type=sale\|wanted`, `?edit=<id>` | `GET /phone-models`, `POST /market/posts`, `PATCH /market/posts/:id` |
| 20 | Open offers | `/offers` | `GET /market/posts?type=&brand=` |
| 23 | Close the deal | `/close/[id]?chatWith=` | `POST /market/posts/:id/close` |
| 06 | Messages | `/messages` tab | `GET /chats` |
| 07 | Private chat | `/chat/[id]` | `GET /chats/:id`, `…/messages`, `POST …/read`, `POST /market/posts/:id/chat`; Socket.IO `chat:join`, `chat:message`, `chat:typing` |
| 29 | Market rules (gate on first visit) | `/rules` | `GET /legal/market-rules`, `POST …/accept` |

Market and Messages show the "under review" lock for a merchant who is not approved yet.

## Phase 3 — news and account

| # | Screen | Route | API |
| --- | --- | --- | --- |
| 08 | News | `/news` tab | `GET /feed?category=&before=` |
| 09 | Article | `/news/[id]` | `GET /feed/:id`, `GET /saved/ids`, `PUT/DELETE /saved/announcement/:id` |
| 10 | Account (full) | `/account` tab | `GET /merchants/me/counters` |
| 31 | Language sheet | sheet on 10 | `PATCH /merchants/me/settings` (`language`) |
| 24 | My offers (active / closed) | `/my-offers` | `GET /market/posts/mine` |
| 25 | Following (brands and phones) | `/following` | `GET /following`, `PUT/DELETE /following/models/:id`, `…/brands/:brand` |
| 26 | Saved (news / offers) | `/saved` | `GET /saved?kind=`, `DELETE /saved/:kind/:id` |
| 27 | Shop details | `/shop` | `POST /merchants/me/logo`; editing opens 15/15b |
| 28 | Notification settings | `/notification-settings` | `PATCH /merchants/me/settings` (`notifications`) |
| 30 | Contact us, with the in-app support thread | `/contact`, `/support` | `GET/POST /support/messages` |

Also in phase 3:

- **20b** Open offers for one model: `/offers?q=<model>&label=<brand model>`, opened from the phone page (02).
- **17** Search before typing: recent searches (kept on the phone) and brand chips. `/search?pick=follow` follows the picked phone (used by 25).
- **Push notifications:** after sign-in the app asks for permission and sends the phone's FCM/APNs token to
  `PATCH /auth/devices/:deviceId`. Tapping a notification opens the screen it is about. This needs a development or
  store build with Firebase set up (`google-services.json` / `googleServicesFile` in `app.json`); in Expo Go and on
  web it quietly does nothing.
- **Support number:** set `EXPO_PUBLIC_SUPPORT_PHONE` for the Call and WhatsApp buttons on screen 30.

## Run it on your phone

1. Start the backend on your laptop (see `../backend/README.md`): `npm run build && npm run seed:demo && npm start`.
   It listens on port 4000.
2. Here:
   ```bash
   npm install
   npx expo start
   ```
3. Open **Expo Go** on the phone (same Wi-Fi as the laptop) and scan the QR code.

You don't need to type the laptop's address: in development the app calls port 4000 on the same
machine that runs `npx expo start`. To use another server, copy `.env.example` to `.env` and set
`EXPO_PUBLIC_API_URL`.

Sign in with a seeded number, e.g. `01000000001` (approved merchant) or `01000000003` (under
review). The code is `123456` (the backend writes it to its log).

## How it's organised

```
src/app/          routes (Expo Router); guards in _layout.tsx decide who sees what
src/api/          fetch client with token refresh, endpoint functions, response types
src/state/        auth session and app language (Zustand)
src/i18n/         ar.ts and en.ts — every string lives here
src/theme/        tokens.json from the design system, colours, type scale
src/ui/           Txt, Icon, Button, TextField, PriceRow, PriceChange, Segmented …
src/features/     larger pieces shared by routes (the shop form, spec rows)
```

### Arabic and right-to-left

- Arabic is the default. The layout direction follows the app language through a `direction`
  style on the root view, so switching language is instant and works in Expo Go (which ignores
  `I18nManager.forceRTL`).
- All text goes through `<Txt>`: it picks the Arabic or English type scale and the Readex Pro file
  for the weight, and aligns to the start of the current language.
- Numbers, models and mobile numbers stay left-to-right (`ltr` prop, or `ltr()` from `lib/format`).
- Prices use Western digits with separators: `24,850`.

## Checks

```bash
npm run typecheck
npm run lint
npx expo export -p web   # builds; used to screenshot the screens
```

## Notes for the backend team

- The price list (`GET /market-prices`) has no "today's move" per model, so the app reads
  `GET /market-prices/changes/today` once and joins by model id. Adding `todayDelta` to each row
  would save that call.
- A merchant without a shop is shown to others by `contactName` (`displayName` falls back to it),
  so screen 15b asks for the full name only; there is no separate "name merchants see" field.
- Group and chat messages carry `sender.name` from the account, which is often empty for merchants.
  The room would read better with the shop `displayName` (as market posts already have in `seller`).
- Trade posts are not part of the group's socket stream, so the room refreshes posts every 30 s.
  A `group:post` event (or a post message in the group) would make new offers appear at once.
- There is no reply-to field on messages: a reply is sent with a first line `> name: text` and the
  app draws it as a quote. A `replyTo` id on group and chat messages would be cleaner.
- `PUT /saved/offer/:id` saves request offers, not market posts, so "save offer" is left out of the
  long-press menu (22) for now. Reporting a message (22) has no endpoint yet.
- The chat has no read receipt from the other side, so sent messages show one tick.
- `GET /merchants/me` returns only 4 of the notification settings (`newOffers`, `newMessages`, `announcements`,
  `quietHours`). The rest are saved by `PATCH /merchants/me/settings` but not returned, so screen 28 also keeps them on
  the phone. Returning the full `settings.notifications` would fix that.
- The backend stores push tokens but nothing sends push yet (no FCM sender). When it does, the app expects the
  notification's `data` to carry `type` plus the same fields as the in-app notification (`chatId`, `phoneModelId`,
  `announcementId`, `status`) to open the right screen.
- Saved "offers" are request offers (see above), so the Offers tab on screen 26 shows those, with Remove only.
- There is no news search endpoint, so the search button from the design is not on screen 08.
