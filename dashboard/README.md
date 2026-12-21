# Souq Mobile · Admin dashboard

The web dashboard for the platform's admins. React 19 + Vite + Ant Design 6, Arabic (RTL) by default with an
English toggle, using the same design tokens as the app (`app/src/theme/tokens.json`).

## Run it

The backend must be running first (see `backend/README.md`).

```
cd dashboard
npm install
npm run dev
```

Open http://localhost:5173 and sign in with an admin number. The OTP is the same as the app's
(`123456` in the demo). Demo admins from `npm run seed:demo`:

| Number | Who | Can |
| --- | --- | --- |
| `01000000000` | Super admin (`ADMIN_MOBILE`) | Everything |
| `01000000010` | Mona Adel | Merchant reviews and the support inbox |
| `01000000011` | Tarek Fahmy | Catalog and prices |

Any other number signs in to an ordinary account, which the dashboard refuses.

If the backend isn't on `http://localhost:4000`, copy `.env.example` to `.env` and set `VITE_API_URL`.

## Phases

| Phase | Pages | API |
| --- | --- | --- |
| **1 (this)** | Sign in, Home (11), Merchants: list by status, details with documents, verify / reject / suspend / reinstate, Support inbox | `/auth/*`, `/admin/merchants*`, `/admin/support*` |
| 2 | Phone catalog, distributor prices | `/admin/phone-models*`, `/admin/distributor-selling-prices` |
| 3 | News, admins and permissions | `/admin/announcements*`, `/admin/admins*` |

Pages show only when the signed-in admin has the permission they need (`merchant_reviews`, `prices`,
`announcements`); a super admin sees everything. Pages of later phases are in the menu as "Soon".

## Notes for the backend

- `GET /admin/merchants` has no search and returns at most 100 per call, so the list loads 100 and searches them
  in the browser. A `q` parameter would let it search everyone.
- There is no stats endpoint; Home counts by asking the merchant list for one row per status and reading `total`.
- Verifying needs the identity photo (`MERCHANT_PROFILE_INCOMPLETE` otherwise). The app's registration still uploads
  that photo as multipart, which fails on phones, so many new sign-ups arrive without it.
- A support thread has the merchant's user id but not their merchant profile id, so the thread can't link back to
  the merchant page yet.
