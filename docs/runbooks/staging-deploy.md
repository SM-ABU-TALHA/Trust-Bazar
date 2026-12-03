# Staging deploy runbook

Staging runs on Render from the [blueprint](../../render.yaml): one API service,
one Next.js web service, one Redis instance. MongoDB stays on Atlas (app +
audit clusters). Deploys are triggered by GitHub Actions on pushes to
`staging` — Render's own auto-deploy is disabled so the pipeline can gate it.

## 1. First-time setup

1. Push the repo to GitHub and create a `staging` branch.
2. Render → **Blueprints** → **New Blueprint Instance** → select this repo.
   Render reads `render.yaml` and creates `trust-bazar-api`,
   `trust-bazar-web`, `trust-bazar-redis`.
3. Fill every `sync: false` variable in the Render dashboard for the API and
   web services (see [.env.staging.example](../../.env.staging.example)).
   Generate fresh secrets for staging — never reuse production values:
   ```bash
   openssl rand -hex 32   # JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, ENCRYPTION_KEY
   openssl rand -hex 16   # PEPPER
   ```
4. Confirm the service names did not collide. Render URLs are
   `https://<service-name>.onrender.com`; if a name was taken, update
   `APP_BASE_URL`, `CORS_ORIGINS`, `NEXT_PUBLIC_API_BASE_URL`,
   `API_BASE_URL`, `NEXT_PUBLIC_SITE_URL` accordingly and redeploy the web
   service (NEXT_PUBLIC_* are baked in at build time).
5. **Storage is R2-only.** Create the three buckets (KYC, listings, profile),
   an R2 API token, and a bucket CORS rule that allows `PUT` from the web
   origin. Without the `R2_*` values the API refuses to boot (`STORAGE_DRIVER=r2`).
6. Set `MONGO_DB_GUARD=trust_bazar_staging` and
   `MONGO_AUDIT_DB_GUARD=trust_bazar_staging_audit`, then point both Mongo URIs
   at the staging databases. Boot aborts on any mismatch.
7. Set `OPS_IP_ALLOWLIST` to your operator IPs — an empty value allows any IP
   to reach `/ops`.
8. Atlas: allow Render's egress IPs (or `0.0.0.0/0` for staging only) on the
   Atlas project access list.

## 2. One-off database setup

Run these against staging once (Render Shell on the API service, or locally
with the staging env loaded):

```bash
pnpm -C backend migrate          # indexes + $jsonSchema validators (idempotent)
pnpm -C backend seed             # categories, districts, boost packages, config
pnpm -C backend operator:create --email kyc@staging.trustbazar.com \
  --password '<strong-password>' --role kycReviewer --totp-secret '<base32>'
```

`migrate` is safe to re-run on every release; `seed` is non-destructive.

## 3. GitHub configuration

Secrets (Settings → Secrets and variables → Actions):

| Name | Purpose |
|---|---|
| `RENDER_API_DEPLOY_HOOK` | Render API service → Settings → Deploy Hook URL |
| `RENDER_WEB_DEPLOY_HOOK` | Render web service deploy hook URL |

Variables:

| Name | Example |
|---|---|
| `STAGING_API_URL` | `https://trust-bazar-api.onrender.com` (no `/api/v1`) |
| `STAGING_WEB_URL` | `https://trust-bazar-web.onrender.com` |

Deploys are skipped with a warning while the hooks are unset, so the workflow
never fails before staging exists. `workflow_dispatch` re-runs the same flow.

## 4. Smoke checklist after each deploy

- `GET /livez` → `200 {"status":"alive"}` (Render health check target)
- `GET /readyz` → `200 {"status":"healthy","checks":{"mongo":true,"redis":true}}`
- `GET /healthz` → same payload as `/readyz` (legacy alias)
- `GET /api/v1/config` → `200` with seeded `minVersion` / `featureFlags`
- `OPTIONS /api/v1/config` with `Origin: <web url>` → `access-control-allow-origin` echoes it
- OTP login on the web app → refresh cookie set with `SameSite=None; Secure`
- Seller KYC submit → ops queue → approve → seller role + listing publish
- Upload a KYC document, redeploy, then confirm the same signed URL still resolves (R2 durability)

The `smoke` job automates the first three; the rest is a manual pass.

## 5. Rollback

1. Render → service → **Events** → pick the previous successful deploy →
   **Redeploy**.
2. Schema changes are additive/idempotent, so rolling back the app does not
   require a database revert. If a migration must be undone, write a forward
   fix — never drop collections in place.
3. Re-run the smoke checklist.

## 6. Known staging limits

- **Single process**: `WORKER=true` on the single API instance runs the job
  scheduler inline. Do not scale the API above one instance without moving
  jobs into a dedicated worker service (Socket.IO also has no Redis adapter).
- **Free Redis**: the free plan has memory limits; use a paid plan for
  realistic load tests.
- **No vendor credentials** means OTP SMS is written to the in-process dev
  outbox only when `SMS_*` is unset — configure a provider for staging SMS.
