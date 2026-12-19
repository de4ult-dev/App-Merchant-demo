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

Market, Messages and News tabs are placeholders until phase 2 and 3. Market and Messages already
show the "under review" lock for a merchant who is not approved yet.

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
