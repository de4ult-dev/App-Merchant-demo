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

## Pages

Each admin sees only the areas their permissions cover; the super admin sees everything.

| Page | Who | API |
| --- | --- | --- |
| Home (11): what waits for review, support threads, the market's last 24 h, shortcuts | Every admin | `/admin/stats`, `/admin/merchants`, `/admin/support` |
| Merchants: list by status with server search, details with documents, verify / reject / suspend / reinstate | `merchant_reviews` | `/admin/merchants*` |
| Support inbox, linked to the merchant page | `merchant_reviews` | `/admin/support*` |
| Pricing: today's price per model and per colour/storage variant, last change, who changed it, history | `prices` | `/admin/prices*` |
| Phone catalog: add / edit / delete models, aliases, colours, storage and specs | `prices` | `/admin/phone-models*` |
| News: write, cover image, phones in the story, draft / publish, edit, delete, app preview | `announcements` | `/admin/announcements*` |
| Admins & permissions: add an admin, change what each one looks after | Super admin | `/admin/admins*` |

**Pricing:** the platform enters the prices; merchants only read them. Every admin's price is saved under one source,
"سوق موبايل", so the app shows one price per model, and the admin who changed it is recorded. A change of more than
20% asks for confirmation before it's saved (a missing or extra zero is the usual typo).

## Notes

- The brand filters list the brands of the first 50 catalog models (there is no brands endpoint).
- Removing a phone model doesn't check what still points at it; old offers and prices keep their text without the model.
- There is no way to remove an admin; taking away all their permissions leaves them unable to do anything.
