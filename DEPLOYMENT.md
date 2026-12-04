# Viorp deployment

## Branches and release streams

| Git branch | Web and API | Capacitor OTA | Native QA |
| --- | --- | --- | --- |
| `staging` | Northflank staging service and staging Supabase | Capgo `development` | Play Internal Testing / TestFlight |
| `main` | Northflank production service and production Supabase | Capgo `production` | Existing Play Internal Testing workflow for native changes |

Open feature PRs against `staging`. Verify the staging web deployment, authenticated API calls, and cold-launch OTA on native QA builds before opening a PR from `staging` to `main`. Require reviews and status checks, protect both branches from direct pushes, and allow production deployment only from `main` in the GitHub environment settings. Reviewers must verify that the production PR originates from this repository's `staging` branch and has QA sign-off.

`.github/workflows/staging.yml` and `production.yml` call `release.yml`. It starts a Northflank build for the push SHA and waits until that SHA is deployed before uploading OTA assets. Provision a **Combined Service** per environment, linked to its branch, with continuous integration on push disabled (Actions starts the build) and continuous delivery enabled (Northflank deploys successful builds). See [LAUNCH-RESOURCES.md](LAUNCH-RESOURCES.md) for runtime secrets, probes, and Zeabur rollback. Verify the staging service and workflow before switching the production domain.

`android-release.yml` remains the signed AAB and Play Internal Testing pipeline. Dispatch it from `staging` for an internal build on the development channel; native-path changes on `main` still trigger the production-channel build. Both variants use the same Play application ID, so coordinate uploads to the single internal track. Use the corresponding environment settings when building a TestFlight binary.

## Environment setup

Create GitHub environments named `staging` and `production`. In each, configure:

| Setting | Kind | Purpose |
| --- | --- | --- |
| `NORTHFLANK_TOKEN` | Secret | Scope to starting builds and reading build/deployment state for the target service |
| `NORTHFLANK_PROJECT_ID`, `NORTHFLANK_SERVICE_ID` | Variables | Target project and Combined Service |
| `NUXT_PUBLIC_SITE_URL` | Variable | HTTPS backend origin for the bundled app; use `https://viorp.com` in production |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Secrets or variables | Environment-specific browser-safe Supabase configuration; never use the service-role key |
| `CAPGO_TOKEN` | Secret | Upload/publish permission for the app and environment's Capgo channel |
| `CAPGO_PRIVATE_KEY` | Secret | Capgo v2 private PEM, paired with the public PEM embedded in the native binary |
| `CAPGO_PUBLIC_KEY` | Secret or variable | Matching PKCS#1 RSA public PEM (`BEGIN RSA PUBLIC KEY`); not confidential |
| `CAPGO_MIN_NATIVE_VERSION` | Variable | Minimum compatible native version carrying the updater and public key |
| `VIORP_NATIVE_VERSION` | Variable | Android versionName for the store build; set it when adding native capabilities or changing the key |
| `NUXT_PUBLIC_FCM_MIN_BUILD` | Variable | Enable FCM registration only on supported Android builds |

Keep the existing Android signing and publishing secrets: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`, and `PLAY_SERVICE_ACCOUNT_JSON`. Configure the Android and iOS version and key before releasing a new compatibility baseline. An app shipped without the public key has OTA disabled and must receive a store update to enable it.

## Native updates and rollback

`npm run build:mobile` generates `.output/public` and syncs it into the App. Capacitor serves those local assets without `server.url`. The app sends API requests to its configured HTTPS backend with a Supabase bearer token; browser builds keep same-origin cookie auth. An existing installation that used the live-site origin may need to sign in again after the store update because its auth storage belongs to a different origin.

Register `com.viorp.app` in Capgo and create the `development` and `production` channels. Configure each channel's **metadata** compatibility mode so Capgo enforces `CAPGO_MIN_NATIVE_VERSION`. Limit access to development builds and disable client channel switching. Generate a v2 key pair using the Capgo CLI, distribute the public key with the native binary, and keep the private key solely in deployment secrets. Verify the corresponding store build on an internal device before publishing OTA, including install and sign-in, background download, a cold restart, and automatic rollback if readiness is not reported.

The updater downloads and verifies the encrypted bundle in the background. The app records the pending bundle and applies it on the next app startup before mounting, not while an active session is on screen. A mounted bundle reports readiness to Capgo; failure to do so allows the updater to roll back a defective bundle. If a release must be withdrawn, point its Capgo channel back to a known-good compatible bundle and check a device on that channel. Retain the last known-good web image and Zeabur rollback path as well.

## Database and API compatibility

1. **Expand:** deploy additive, backward-compatible migrations first (new nullable columns, tables or RPCs). Verify old and new clients on staging. Backfill separately in bounded batches and deploy compatible readers/writers.
2. **Switch:** turn on the new behavior after the data and both release streams are verified. Keep the old shape available for older store builds, OTA rollback, and the previous web release.
3. **Contract:** remove obsolete schema or compatibility code only in a later, separately reviewed migration after confirming it no longer has consumers. Do not drop schema as part of rolling the application back.

Put new public API contracts under `/api/v1/`. Introduce incompatible changes as `/api/v2/` (or a later version), not as a change to an existing route's response or semantics. Keep existing unversioned routes working and retire versions only after mobile adoption and rollback windows are verified.
