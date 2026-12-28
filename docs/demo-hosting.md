# Client demo hosting (free)

| Part | Where |
|---|---|
| Database and uploaded files | MongoDB Atlas, free cluster |
| API, dashboard, web copy of the app | Render, from `render.yaml` |
| Android APK | EAS Build, `preview` profile |

This is for a demo only: every number signs in with one shared code, so keep real customer data out of it.

## 1. Database

1. In Atlas, create a free cluster in Frankfurt.
2. Database Access: add a user. Use a password of letters and digits only.
3. Network Access: allow `0.0.0.0/0`. Render's free plan has no fixed address.
4. Connect > Drivers: copy the connection string, put the password in, and add the database name before the `?`:
   `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/souq_demo?retryWrites=true&w=majority`

## 2. Server and dashboard

1. In Render: New > Blueprint, pick this repository and the branch `app/v2-screens`.
2. Fill in the three values it asks for:
   - `MONGO_URI`: the string from step 1.
   - `ADMIN_MOBILE`: the super admin's number, `01XXXXXXXXX`. Set it right the first time; it is saved on the first boot.
   - `OTP_FIXED_CODE`: six digits, not `123456`.
3. Open `https://souq-mobile-demo-api.onrender.com/health`. The first boot fills the database with the demo data.

If Render adds letters to a service name because it was taken, put the real addresses in `VITE_API_URL`,
`EXPO_PUBLIC_API_URL` and `CORS_ORIGIN` on Render and in `app/eas.json`, then redeploy.

Deploys are manual: Render > service > Manual Deploy.

## 3. APK

```
cd app
npm ci
eas build -p android --profile preview
```

The project belongs to one Expo account. To build under another, create a project with the slug `souq-mobile`
on expo.dev and set its id and account first: `set SOUQ_EAS_PROJECT_ID=<id>` and
`set SOUQ_EAS_OWNER=<account>` (Windows cmd).

`preview` talks to the hosted server. `preview-lan` talks to a laptop on the same Wi-Fi.

## Good to know

- The free server sleeps after 15 minutes without traffic and takes about a minute to wake. Open the `/health` link before a meeting.
- To start over with fresh demo data, drop the `souq_demo` database in Atlas and restart the API service.
