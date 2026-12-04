# Deployment, git flow and change conventions

## Environments

| Branch | Web/API (Northflank) | Worker | OTA channel | Supabase |
|---|---|---|---|---|
| `staging` | `viorp-web-staging` | `viorp-worker-staging` | `development` | staging project/branch |
| `main` | `viorp-web` (https://viorp.com) | `viorp-worker` | `production` | production |

Workflows: `.github/workflows/staging.yml` and `production.yml` both call `_deploy.yml` (verify → web deploy → OTA bundle). `android-release.yml` still ships store builds to Play Internal Testing when native files change.

Repository secrets/variables: `NORTHFLANK_TOKEN`, `NORTHFLANK_PROJECT`, `CAPGO_TOKEN` (optional; without it the OTA zip is kept as a workflow artifact), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, variable `STAGING_SITE_URL`. Create GitHub environments `staging` and `production` (add required reviewers on `production` if you want a manual gate).

## Git flow

1. Branch from `staging`: `feature/<slug>` or `fix/<slug>`.
2. PR into `staging`. Merge deploys staging web + worker and publishes the OTA bundle to `development`.
3. Test on staging (web, PWA, and a device on the `development` channel).
4. PR `staging` → `main`. Merge deploys production and publishes OTA to `production`.
5. Hotfix: branch from `main`, PR into `main`, then merge `main` back into `staging`.

Never push directly to `main`.

## Native shells: zero-URL architecture

- `capacitor.config.ts` never sets `server.url` (except developer live reload with `CAPACITOR_LIVE_RELOAD=1`). The shell serves the bundled SPA from `webDir` (`.output/public`, built by `npm run generate` / `npm run build:mobile`). The OTA job fails if a `url:` appears.
- Origins: Android `https://localhost`, iOS `capacitor://localhost`. Both are in the API CORS allowlist (`server/utils/cors-origins.ts`).
- `/api/*` calls from native go to `NUXT_PUBLIC_API_URL` (defaults to `siteUrl`) with the Supabase access token as `Authorization: Bearer` (`plugins/acting-as.client.ts`). Sockets use `siteUrl`.
- Add `capacitor://localhost` and `https://localhost` to Supabase Auth → URL configuration → Redirect URLs.
- Web-only changes reach installed apps through OTA bundles once the app includes an updater plugin (`@capgo/capacitor-updater`, `CapacitorUpdater.notifyAppReady()` on boot). Native changes (plugins, permissions, `android/`, `ios/`) need a store release.

## Database: Expand and Contract

Every schema change ships in two or three deploys so old and new app versions (including OTA-lagging phones) keep working:

1. **Expand** (`supabase/migrations/YYYYMMDD_<name>.sql`): add nullable columns/new tables/new functions, backfill, add triggers that keep old and new shapes in sync. Never rename, drop, or tighten in this step. Use `if not exists` / `create or replace` so re-running is safe.
2. **Migrate**: deploy code that writes both shapes and reads the new one.
3. **Contract** (a later migration, after every client is on the new code — at least one OTA cycle and 14 days for store builds): drop old columns, add `not null`/check constraints.

Apply migrations to staging first, then production, before the code that depends on them is merged.

## API versioning

- `/api/v1/<route>` is the stable contract for native and third-party clients; it currently maps onto the `/api/<route>` handlers (`server/middleware/00-api-version.ts`). Unversioned `/api/<route>` remains for the web app.
- Additive changes (new optional fields, new routes) go into v1.
- Breaking changes (removed/renamed fields, changed semantics) ship as a new handler under `server/api/v2/<route>` while v1 keeps working until analytics show no v1 traffic from supported app versions.
