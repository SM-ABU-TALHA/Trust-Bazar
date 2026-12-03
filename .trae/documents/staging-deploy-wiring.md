# Staging Deploy Wiring (Render blueprint)

## Context

Repo has CI gates and runbooks but **no deploy pipeline, no Dockerfile/blueprint, and no staging env template** ([ci.yml](file:///c:/dev/Trust-Bazar/.github/workflows/ci.yml) ends at audit). Launch readiness me deploy + migration release wiring deferred. এখন staging-এ Render blueprint দিয়ে API + web + Redis চালানোর wiring যোগ করা হবে; real credentials ছাড়াই সব config/CI প্রস্তুত থাকবে।

দুটো hard blocker code-এ আছে: CORS origin আরookie policy hardcoded (`app.trustbazar.com` + localhost only)। Render staging URL (`*.onrender.com`) allow করতে config-driven করতে হবে, নাহলে web→API call ও refresh cookie ভাঙবে।

## Implementation

### 1. Backend staging-safe runtime/config
- `backend/package.json`: add `"start": "tsx src/server.ts"` (Render `startCommand`).
- `backend/src/config/index.ts`:
  - `COOKIE_DOMAIN: z.string().default('')` (staging host-only cookie; existing test configs unaffected)
  - `COOKIE_SAME_SITE: z.enum(['lax','none','strict']).default('lax')`
  - `CORS_ORIGINS: z.string().optional()` (comma-separated extra origins)
- New `backend/src/lib/cors.ts` → `allowedOrigins(config)`: production default `https://app.trustbazar.com`, dev adds `http://localhost:3000`, plus every entry in `CORS_ORIGINS`.
- Use it in [app.ts](file:///c:/dev/Trust-Bazar/backend/src/app.ts) CORS and [socket.ts](file:///c:/dev/Trust-Bazar/backend/src/realtime/socket.ts) (same list, no drift).
- [auth.ts](file:///c:/dev/Trust-Bazar/backend/src/routes/auth.ts) `refreshCookieOptions`: `sameSite` from config; `none` হলে `secure: true` force (STAGING cross-site cookie)।
- [security.test.ts](file:///c:/dev/Trust-Bazar/backend/src/__tests__/security.test.ts): add case — `CORS_ORIGINS` entry allowed, unknown origin denied.

### 2. `render.yaml` (repo root)
- `trust-bazar-api`: web service, runtime node, `buildCommand: pnpm install --frozen-lockfile`, `startCommand: pnpm -C backend start`, `healthCheckPath: /healthz`, `autoDeploy: false`.
- `trust-bazar-web`: `buildCommand: pnpm install --frozen-lockfile && pnpm -C web build`, `startCommand: pnpm -C web start`.
- `trust-bazar-redis`: `type: redis`, free plan, `ipAllowList: []`; API-তে `REDIS_URL: fromService`.
- Secrets (`sync: false`): MONGO_APP_URI/AUDIT, JWT/PEPPER/ENCRYPTION, APP_BASE_URL, COOKIE_DOMAIN/SAME_SITE, CORS_ORIGINS, R2_{...}, vendor keys, NEXT_PUBLIC_*।

### 3. `.github/workflows/staging-deploy.yml`
- Trigger: `push` to `staging` + `workflow_dispatch`.
- Job 1 gates: install → lint → typecheck → shared tests (reuse CI steps).
- Job 2 deploy: `RENDER_API_DEPLOY_HOOK` / `RENDER_WEB_DEPLOY_HOOK` secret থাকলে `curl -fsS -X POST`; না থাকলে `::warning::` দিয়ে skip (credential-free থাকবে সবুজ)।
- Job 3 smoke: `STAGING_API_URL`/`STAGING_WEB_URL` (vars) থাকলে `/healthz` 200 না হওয়া পর্যন্ত poll, তারপর web `/` 200 + `/api/v1/config` 200 assert।

### 4. Env template + runbook
- `.env.staging.example`: staging-specific values + কোনগুলো Render dashboard-এ `sync:false`।
- `docs/runbooks/staging-deploy.md`: blueprint apply, env set করার order (URL প্রথম deploy-এর পরে), one-off `pnpm -C backend migrate` + `seed` + `operator:create`, smoke checklist, rollback (previous deploy + `migrate` idempotent), known limits (local storage ephemeral → R2 recommended)।

## Verification
- `pnpm typecheck`, `pnpm lint`, `pnpm -C backend exec vitest run src/__tests__/security.test.ts`.
- Local production-mode boot: `NODE_ENV=production COOKIE_SAME_SITE=none CORS_ORIGINS=https://trust-bazar-web.onrender.com pnpm -C backend start` → `curl /healthz`, preflight `OPTIONS` with staging Origin returns `access-control-allow-origin`, unknown Origin rejected; cookie header-এ `SameSite=None; Secure`.
- `pnpm -C web build` with CI-style `NEXT_PUBLIC_*` (existing gate)।
- `render.yaml` YAML parse check (node/python parser) — না থাকলে honest note।
- কোনো real deploy/credential নয়, no commit, `API_spec.md` অপরিবর্তিত।
