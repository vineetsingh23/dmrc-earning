# DMRC Station Earnings

React + TypeScript + Vite web app (installable PWA) for the daily earning register of a metro station.
Data is saved in the browser's IndexedDB first. When a server is configured, every PC must be approved by the administrator,
is bound to one station, and sends its saved changes to Supabase whenever it is online.

## Run the app

```
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

Employee sign-in requires the server. Without `VITE_API_URL`, the register stays locked and the login page explains how to configure the server.

## Server (Supabase, device approval, sync)

1. Create a Supabase project. In its SQL Editor, run `server/schema.sql` to create the tables, indexes, and atomic sync function. Rerun it for an existing setup to add the employee accounts table; the script is safe to repeat.
2. `cd server && npm install && cp .env.example .env`, then set `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SESSION_SECRET` and `ADMIN_TOKEN`.
   Get the secret key from the Supabase project's API settings. Generate `SESSION_SECRET` and `ADMIN_TOKEN` yourself (for example, `openssl rand -hex 32`); Supabase does not provide these. Keep all secrets only in `server/.env`; never use them as `VITE_` variables or expose them in the browser. Older service-role keys are also accepted as `SUPABASE_SERVICE_ROLE_KEY`.
3. `npm start` listens on port 4000. `npm test` checks the device-login code.
4. In the project folder copy `.env.example` to `.env.local` (`VITE_API_URL=http://localhost:4000`) and restart `npm run dev`.
   For a deployed app use the https address of the server and put the app's address in `ALLOWED_ORIGIN`.

### Employee login

1. A PC must first be approved by the administrator for its station using the device-approval steps below.
2. On that PC, choose **Create an employee login** and enter a unique employee ID and a password of at least 8 characters. The account is assigned to the PC's approved station.
3. Each employee signs in with their employee ID and password. Passwords are stored as salted scrypt hashes; the server also checks the approved PC and station on each sync request.

### Approving a PC

1. Open the app on the PC. It creates its own device key and shows the login page.
2. Choose the station and press **Request access**. The page shows a device ID.
3. The administrator lists the requests and approves one (the station is bound to the PC from then on):

```
curl -H "x-admin-token: $ADMIN_TOKEN" http://localhost:4000/api/admin/devices
curl -X POST -H "x-admin-token: $ADMIN_TOKEN" -H "content-type: application/json" \
     -d '{"stationName":"Sector 62 Noida","label":"Cash counter PC"}' \
     http://localhost:4000/api/admin/devices/<device_id>/approve
curl -X POST -H "x-admin-token: $ADMIN_TOKEN" http://localhost:4000/api/admin/devices/<device_id>/revoke
```

4. On **Check again** the PC opens its station by itself, with no station choice. A revoked PC is refused at its next sign-in
   and its data is no longer accepted.

How it works: the device key is created with WebCrypto and cannot be exported from the browser. The server checks a signed one-time
challenge, so a copied device ID is useless without the key. The key lives in the browser profile: clearing site data or
using another browser makes a new, unapproved device. A PC that was verified before may open its register without the server for 14 days.

### Sync

Each save also puts the changed rows into a queue in IndexedDB (same transaction). The app sends the queue shortly after saving,
when the connection returns, when the app opens and every minute while the server cannot be reached. The newest change per row wins
on the server. Status and a *Send now* button are on the Settings page. Sync goes one way (PC → server); the PC's own data is not
replaced from the server.

## Desktop installation and offline use

Deploy `dist` to a secure HTTPS origin (localhost also works) and use the browser's *Install app* action in Chrome or Edge.
The service worker caches the app after its first online load; updates are offered in the app. A `file://` page cannot register a
service worker.

## Side bar

dashboard, shift entry, tvm entry, penalty, outstanding, outsource earning, final earning, morning report, user guide
