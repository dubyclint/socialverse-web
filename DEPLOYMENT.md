# Deployment, git flow and change conventions

## Environments

| Branch | Web/API (Northflank) | Worker | OTA channel | Supabase |
|---|---|---|---|---|
| `staging` | `viorp-web-staging` | `viorp-worker-staging` | `development` | staging project/branch |
| `main` | `viorp-web` (https://viorp.com) | `viorp-worker` | `production` | production |

Workflows: `.github/workflows/staging.yml` and `production.yml` both call `_deploy.yml` (verify → web deploy → OTA bundle). `android-release.yml` ships store builds only when native files/config change: `staging` → Play internal testing (versionName `x.y.z-staging`, OTA channel `development`), `main` → closed testing `alpha` (OTA channel `production`). versionCode = 1000 + run number. Web-only changes reach Web/PWA on deploy and installed Android/iOS apps through the Capgo OTA bundle of the same push — no new AAB.

Repository secrets/variables: `NORTHFLANK_TOKEN`, `NORTHFLANK_PROJECT`, `CAPGO_TOKEN` (required for over-the-air updates; without it the OTA zip is only kept as a workflow artifact and native apps stay on their store bundle; create the app `com.viorp.app` with channels `development` and `production` in Capgo first), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, variable `STAGING_SITE_URL`. Create GitHub environments `staging` and `production` (add required reviewers on `production` if you want a manual gate).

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
- Hybrid OTA (`plugins/ota-updater.client.ts`, `autoUpdate: false`): on launch and on resume (at most every 15 min) the app asks Capgo Cloud for the channel's latest bundle. If Capgo fails for any reason (trial ended, 401/402/403/429, timeout, offline) it silently asks `/api/ota/manifest?channel=…`, which points at the newest `ota-<channel>-v<version>` GitHub release CI published from the same zip. Downloads are applied the next time the app goes to the background. Reactivating Capgo needs no app change: the first path simply succeeds again. CI keeps the 10 newest fallback releases per channel; the admin "Mobile app" settings tab can switch the fallback off.
- Remote config (`/api/app/config`, stored in `platform_configurations.mobile_app`, edited in Admin → Settings → Mobile app): `min_version` forces a store update below that native version, `latest_version` offers one, `maintenance` shows a banner, and `features.p2p|live_gifting|fast_kyc` are kill switches enforced by the APIs.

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

## Rendering engine (feed / Veep)

- Schema: `db-group10-rendering-engine.sql` (Expand only). `user` gains `primary_language`, `custom_languages` (≤5), `country_code`, `device_locale`, `sim_country_origin`, generated `composite_lang_geo`; `user_language_overrides` holds the 24-hour priority window; `posts` gains `language_tag`, `country_code`, velocity/momentum fields and language-detection fields. `posts.language/country` stay in sync by trigger until the Contract release drops them.
- Worker job `post-momentum` (every 60 s) runs `refresh_post_momentum()`: views/min over 10 min, completion rate, acceleration, half-life decay, and Momentum Persistence (`momentum_retained` holds a significant post until velocity drops 10%).
- Ranking (`server/utils/feed-ranker.ts`): language-first geo-cascade tiers (social graph/same country → same language elsewhere by velocity → other core languages ×0.6 → long-tail ×0.3), then the 24 h 70:30 override → 50:50 blend (`language_override_share`, `language_normal_share` in `feed_ranking` config). Veep Global calls `get_veep_global_stream()` for country slots (local ≤3, 1 per other country, ≤3 when admin-pushed or top-5% velocity).
- Language detection: posts with media or ≥20-char captions are queued in `language_detection_jobs`. The `viorp-language-detect` service (`workers/language-detect/`) claims jobs, runs FFmpeg → Silero VAD → faster-whisper → PaddleOCR → FastText `lid.176`, and writes `detected_language`, `language_confidence`, `is_universal_audio`, `tag_match_status` via `complete_language_detection()`. Without that service posts stay `pending` and ranking is unaffected.
