# Client demo hosting (free)

| Part | Where |
|---|---|
| Database and uploaded files | MongoDB Atlas, free cluster |
| API | Render, from `render.yaml` |
| Dashboard, web copy of the app | Vercel, from `dashboard/vercel.json` and `app/vercel.json` |
| Android APK | EAS Build, `preview` profile |

This is for a demo only: every number signs in with one shared code, so keep real customer data out of it.

## 1. Database

1. In Atlas, create a free cluster in Frankfurt.
2. Database Access: add a user. Use a password of letters and digits only.
3. Network Access: allow `0.0.0.0/0`. Render's free plan has no fixed address.
4. Connect > Drivers: copy the connection string, put the password in, and add the database name before the `?`:
   `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/souq_demo?retryWrites=true&w=majority`

## 2. Server (Render)

1. In Render: New > Blueprint, pick this repository and the branch `app/v2-screens`.
2. Fill in the three values it asks for:
   - `MONGO_URI`: the string from step 1.
   - `ADMIN_MOBILE`: the super admin's number, `01XXXXXXXXX`. Set it right the first time; it is saved on the first boot.
   - `OTP_FIXED_CODE`: six digits, not `123456`.
3. Open `https://souq-mobile-demo-api.onrender.com/health`. The first boot fills the database with the demo data.

If Render adds letters to the service name because it was taken, put the real address in `app/vercel.json`
and `dashboard/vercel.json`.

Deploys are manual: Render > service > Manual Deploy. `TRUST_PROXY_HOPS` is 4, because Vercel sits in front.
The blueprint's `souq-mobile-demo-app` and `souq-mobile-demo-dashboard` are the older copies on Render.

## 3. App and dashboard (Vercel)

Both sites pass `/api` and `/socket.io` on to the Render server, so browsers and phones only need to reach
Vercel. Some networks cannot reach Render. The server itself stays on Render: it keeps live connections and
timers in memory, which Vercel's functions do not.

```
npx vercel login
cd app
npx vercel deploy --prod
cd ../dashboard
npx vercel deploy --prod
```

The addresses are `https://souq-mobile-demo-app.vercel.app` and `https://souq-mobile-demo-dashboard.vercel.app`.

On the first run, accept the folder's own settings and name the projects `souq-mobile-demo-app` and
`souq-mobile-demo-dashboard`. No environment variables are needed. Redeploy with the same command; a push
deploys nothing. Vercel's free plan is for non-commercial use.

## 4. APK

```
cd app
npm ci
eas build -p android --profile preview
```

The project belongs to one Expo account. To build under another, create a project with the slug `souq-mobile`
on expo.dev and set its id and account first: `set SOUQ_EAS_PROJECT_ID=<id>` and
`set SOUQ_EAS_OWNER=<account>` (Windows cmd).

`preview` talks to `https://souq-mobile-demo-app.vercel.app`, set in `app/eas.json`, so the phone does not need
to reach Render. `preview-lan` talks to a laptop on the same Wi-Fi.

## 5. Notifications when the app is closed

Without this, a phone is notified only while the app is running.

1. In console.firebase.google.com, add a project (Analytics is not needed).
2. Add an Android app with the package name `com.souqmobile.merchant`, and download `google-services.json` into the `app` folder.
3. Project settings > Service accounts > Generate new private key. This file is a secret: never commit it or send it to anyone.
4. In Render: `souq-mobile-demo-api` > Environment, add `FIREBASE_SERVICE_ACCOUNT` and paste the whole file as its value. Delete the file, then deploy.
5. Build a new APK (step 4 above). An APK built before `google-services.json` was there cannot be pushed to.

A phone whose owner used "Force stop" gets nothing until the app is opened again. Some phones (Xiaomi, Oppo,
Realme, Huawei) also need the app allowed to start by itself and its battery use set to unrestricted.

## Good to know

- The free server sleeps after 15 minutes without traffic and takes about a minute to wake. Open the `/health` link before a meeting.
- To start over with fresh demo data, drop the `souq_demo` database in Atlas and restart the API service.
