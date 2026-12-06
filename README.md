# DMRC Station Earnings

Offline-first station register built with React, TypeScript, Vite, IndexedDB, and PostgreSQL.

## Architecture

- The browser writes register changes to IndexedDB first.
- The app synchronizes snapshots with the PostgreSQL API whenever the server is reachable.
- PostgreSQL stores one revisioned JSONB register per station. A stale revision is rejected; local edits are retained and the app pauses synchronization rather than silently overwriting another PC's work.
- The API and PostgreSQL run on the designated PC. Other approved PCs must reach the HTTPS app/API through the private VPN or LAN. PostgreSQL itself must not be exposed to the network.
- Station assignment is set by an administrator when approving a device. Users cannot choose a different station in the app.

## Local server setup

1. Install Node.js 20.19+ and PostgreSQL on the designated PC. As a local PostgreSQL administrator, create the database owner/admin role, restricted app role, and database (replace the example passwords):

   ```sql
   CREATE ROLE dmrc_admin LOGIN PASSWORD 'replace_this_password';
   CREATE ROLE dmrc_app LOGIN PASSWORD 'replace_this_password';
   CREATE DATABASE dmrc_earning OWNER dmrc_admin;
   ```

   Use `dmrc_admin` only for migrations and device administration. The migration grants `dmrc_app` only database connection, schema usage, and the required application table permissions.
2. Copy `.env.example` to `.env`, then set `DATABASE_URL` to the restricted application role, `DATABASE_ADMIN_URL` to the administrator role, and a unique `DEVICE_SESSION_SECRET` of at least 32 bytes. Keep `.env` private; it is ignored by Git.
3. Install dependencies and initialize the schema:

   ```powershell
   npm ci
   npm run db:migrate
   ```

   The migration seeds the initial station IDs `noida-electronic-city` and `sector-62-noida`.
4. Build and start the application server:

   ```powershell
   npm run build
   npm run server
   ```

   The API and built app listen on `127.0.0.1:3001` by default. Put them behind an HTTPS reverse proxy reachable only over your private VPN/LAN. Configure the proxy to forward the app and `/api` requests to this port. Browsers require HTTPS for device-key storage and signing.
5. In development, run `npm run dev` in one terminal and `npm run server` in another. Vite proxies `/api` to the local server.

Do not expose PostgreSQL port 5432 to the internet or directly to client PCs. The browser communicates only with the HTTPS API.

## Approving PCs

On first use, the app creates a P-256 key for that browser profile and registers its public key as pending in PostgreSQL. The device ID is a SHA-256 fingerprint of that public key; it is not a Windows hardware serial number.

On the server PC, inspect pending devices and station IDs:

```powershell
npm run devices -- devices
npm run devices -- stations
```

Approve a device for one station:

```powershell
npm run devices -- approve <device-id> noida-electronic-city
```

The device can then check approval in the app and open its assigned register. Revoke a device with:

```powershell
npm run devices -- revoke <device-id>
```

The key is non-exportable inside the browser once created and is stored in IndexedDB. This binds approval to an app/browser profile, not to an immutable physical PC identity. Clearing browser site data creates a new device ID and requires approval again. If hardware-level enforcement is required, use managed Windows device certificates or a native agent instead of a browser-only PWA.

## Offline and conflict behavior

Register edits continue to save locally when offline. When connectivity returns, sync starts automatically and also retries periodically while the app is open. If a server revision changed since this PC last synchronized, the server rejects the write and the app keeps the local copy. Sync then remains paused; there is intentionally no last-write-wins merge or automatic conflict resolution. Preserve the local data and have the administrator reconcile the copies before resuming work on that station.

## Existing browser data

The first approved device for a station can seed an empty server register from its existing IndexedDB data. If both the server and a PC already have different unsynchronized data, the app reports a conflict rather than choosing a copy. Existing data from the old Supabase deployment is not migrated by this implementation.

## Verification commands

```powershell
npm run build
npm run test:server
npx eslint src server
```
