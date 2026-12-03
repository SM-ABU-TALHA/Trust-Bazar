# Checklist — PROMPT 13–16

## Shared contracts & data layer
- ☑ `OPERATOR_ROLES` = `kycReviewer|moderator|seniorModerator|superadmin`; `OPS_ROLES`, `DEVICE_PLATFORMS`, `KYC_REASON_CODES` exported
- ☑ `JOB_SCHEDULES` declares exactly the 12 named jobs; `ENFORCEMENT_LADDER` + `SUSPENSION_DAYS`
- ☑ `schemas/ops.ts`, `schemas/notifications.ts`, `schemas/payment.ts`, `schemas/moderation.ts` exported through `schemas/index.ts`
- ☑ `payments.packageId` / `listings.boost.packageId` are **strings** (`boost-*`) in model, validator and schema
- ☑ `payments` validator accepts string `packageId` + numeric `amount`; `receiptNo`/`dedupeKey` unique **sparse** (no null default)
- ☑ `notifications` has `dedupeKey/count/lastAt` + `ops` channel; `supportTickets.messages[]`; `users.pushTokens`; `kycSubmissions.claimedBy/lockUntil`; `moderationCases.pendingBan/banApprovals`

## Audit & ops auth
- ☑ Audit hash is computed in a **pre-validate** hook (`required:true` passes) and non-new docs are rejected on save/update/delete
- ☑ `verifyChain` ignores Mongoose `__v` and returns `{ok, checked, brokenAt?}`
- ☑ Operator JWT is 15 min (`typ:"ops"`, audience `trustbazar-ops`); TOTP ±1 step; missing secret → 401 (never 500)
- ☑ IP allowlist = global `OPS_IP_ALLOWLIST` ∪ per-operator `ipAllowlist`

## Payments
- ☑ `GET /boost/packages` returns the server catalog (string ids); checkout is seller-only, enforcement-gated, idempotency-key required
- ☑ Credits apply FIFO before the gateway (`amount = price − creditApplied`); `amount:0` completes immediately
- ☑ Webhooks mount with raw body **before** `express.json`, verify HMAC hex + IP, archive every delivery, dedupe `(gateway,eventId)`
- ☑ Payment state machine is monotonic (`success → failed` is a no-op)
- ☑ Success activates boost + issues `receiptNo` + notifies; receipt PDF is 12-month bounded
- ☑ Suspension pauses boost (`pausedAt`/`remainingMs`), resume restores `until = now + remainingMs`
- ☑ Recon: orphan success → credit (`source:"reconciliation"`, `reason:<trxId>`), never an activation

## Moderation & support
- ☑ Reports: 5/24h cap, duplicate open report merges, response never echoes the target/reporter
- ☑ Case SLA 48 h; claim lock 5 min; `409 case_claimed` for a second operator
- ☑ Ladder `warn → suspend(7d) → ban`; ban requires a **different** senior (202 → 403 → 200)
- ☑ Ban delists listings, freezes threads, forfeits boosts, keeps `nidHash`
- ☑ Appeal SLA 24 h (suspended) / 72 h; owner-only; reversal writes `enforcement.lift` without touching `appeal.create`
- ☑ Suspended users can still appeal and open support; support replies append embedded messages + notify owner

## Notifications & jobs
- ☑ `notifications.dedupeKey` unique sparse is the idempotency primitive; `coalesce` bumps `count/lastAt`
- ☑ Quiet hours 22:00–08:00 Asia/Dhaka drop push/sms; enforcement/security/ops bypass
- ☑ List / mark-read / device-token endpoints are owner-scoped (`404` for strangers)
- ☑ All 12 jobs are idempotent on re-run; failures emit `ops.job_failed`
- ☑ Scheduler: BullMQ repeatables when `WORKER && REDIS_URL`, else in-process timers; `server.ts` starts/stops it

## Ops APIs & platform
- ☑ Ops role gates enforced (`kycReviewer` / `moderator` / `seniorModerator` / `superadmin`)
- ☑ KYC: `?claim=true` lock, reject requires `reasonCode`, approve grants roles, reject sets 90-day expiry, view audited
- ☑ `GET /ops/audit` superadmin-only and read-only; `audit-verify` flags tampering and alerts ops inbox
- ☑ `PUT /ops/config` audits before/after and invalidates the `/config` cache in the same request
- ☑ Client-version gate returns `426` but skips `/config` and `/webhooks/`; geo-launch allowlist enforced on listing create/update

## Verification
- ☑ `pnpm typecheck` clean; `pnpm lint` clean; shared tests 22/22
- ☑ New suites: payments 11/11, moderation 9/9, notifications 10/10, ops 10/10
- ☑ Full backend suite 151/151 green (15 files)
- ☑ `migrate.ts` run twice → `0 created` on the second run
- ☑ Docs synced: `API_spec.md` v1.5 §13.6, `database.md` v2.0, `prompt.md` rows 13–16 ☑

## PROMPT 12 — Deals & KPI
- ☑ `POST /deals/:id/confirm` buyer-only; body `{}` or `{confirmed:true}`; `422 buyer_message_required`; `409` for direct/disputed/expired
- ☑ Confirm is atomic and idempotent: deal `confirmed`, listing `sold`, thread `soldBanner`, `confirmedDeals += 1`, one `deal.confirmed` notification + audit
- ☑ Buyer window is 7 days (`deal.expiresAt`); 15-min `undoUntil` only covers seller undo
- ☑ `POST /deals/:id/decline` creates a dispute case (`source:"dispute"`, 48 h SLA), links `disputeRef`, `disputes90d += 1`, retry-safe
- ☑ ≥3 disputes/90 d → `enforcement.history.auto_flag` + `seller.auto_flagged` audit + `ops.seller_auto_flagged`
- ☑ `deal-timeout` job: day-3 reminder (dedupe) and 7-day timeout; deal stays `unconfirmed`, late confirm `409`
- ☑ KPI: direct deals and timed-out `unconfirmed` rows excluded from `confirmedDeals`
- ☑ `deals.test.ts` 11/11; full backend 141/141; typecheck + lint clean
- ☑ Docs: `API_spec.md` v1.6 §13.7; `prompt.md` row 12 + PROMPT 12 checkboxes ☑

## PROMPT 17 — Web Foundation & Public Pages
- ☑ `web` app in the pnpm workspace: Next.js 16 App Router, React 19, TS 5.7, Tailwind v4 (`@theme` tokens), `@trust/shared` transpiled
- ☑ `next-intl` v4: `bn` default + `en`, `/` → `/bn`, `localePrefix: 'always'`, `NEXT_LOCALE` cookie (1 year) persists the toggle
- ☑ Design tokens (brand/ink/surface/line, type scale, radii, shadows) + UI kit `Button/Input/Modal/Toast/Badge/Card/Skeleton/EmptyState`
- ☑ Public routes: `/`, `/category/[slug]`, `/search`, `/listings/[id]`, `/login`, `/legal/{terms,privacy,prohibited}`; unknown routes/listing → 404 page
- ☑ Listing detail: gallery, price (৳ + bn digits), condition, seller card (verified badge, member since, other listings), map/contact CTA, boosted block above organic
- ☑ SEO: per-page metadata, OpenGraph/Twitter, canonical + hreflang alternates, `robots.txt`, `sitemap.xml` (62 URLs incl. hreflang pairs), `Product`/`BreadcrumbList`/`WebSite` JSON-LD
- ☑ States on every page: loading skeleton (search/category), empty, error + retry, offline banner
- ☑ Legal copy sourced from `Pre-Launch_Actions.md` drafts (bn/en, prohibited 16-item table)
- ☑ `pnpm -C frontend typecheck` + `pnpm -C frontend lint` clean (one benign `no-console` warning in `error.tsx`)
- ☑ `pnpm -C frontend build` succeeds with the backend down (soft-fail fetch paths)
- ☑ Live check (temp demo listing, removed afterwards): `/bn/listings/<id>` view-source has title + ৳, bn/en differ, cookie set on `/`, category/search/sitemap/robots 200
- ☑ Lighthouse SEO **100** (mobile + desktop) on `/bn/listings/<id>`
- ☑ Root regression: `pnpm typecheck` + `pnpm lint` clean; backend 151/151 (auth suite re-run once after a transient DNS `ESERVFAIL`)
- ☑ `.env.example` web vars (`API_BASE_URL`, `NEXT_PUBLIC_SITE_URL`, `WEB_PORT`); `API_spec.md` unchanged

## PROMPT 18 — Web Auth, Buyer & Seller Flows
- ☑ Auth: OTP login (request → verify), httpOnly cookie session, silent refresh on 401, logout, session list (`/auth/sessions`)
- ☑ Buyer routes: `/verify/nid`, `/chat`, `/chat/[threadId]`, `/favorites`, `/saved-searches`, `/notifications`, `/me`, `/me/settings`, `/me/delete`
- ☑ Seller routes: `/seller`, `/seller/listings`, `/seller/listings/new`, `/seller/listings/[id]/edit`, `/seller/boost`, `/seller/credits`, `/seller/receipts/[paymentId]`
- ☑ KYC upload UI: direct-to-R2 presigned PUT with progress, retry, validation messages
- ☑ Listing create/edit: image reorder (hero = first), category, condition, price with baseline hint, draft autosave
- ☑ Chat UI: Socket.IO, optimistic echo + rollback, offer cards, reveal button with remaining quota, block/report
- ☑ Enforcement screen `/restricted` with appeal CTA; support page
- ☑ Error UX: 401 silent refresh, 403 → screen, 409 → reload prompt, 422 → inline field, 426 → force update modal, 429 → toast with retry-after
- ☑ `pnpm -C frontend typecheck` → 0 errors
- ☑ `pnpm -C frontend lint` → clean
- ☑ `pnpm -C frontend build` → all routes compiled
- ☑ No token in `localStorage`; suspended account sees `/restricted`; all API failures render human bn/en messages
- ☑ Playwright buyer-seller E2E **3/3** green (full web E2E 11/11); force-update modal aligned via `NEXT_PUBLIC_APP_VERSION` in the test server

## PROMPT 19 — Ops Console UI
- ☑ `/ops/login`: email + password + TOTP, 15-minute memory-only bearer token (no cookie/localStorage), server-enforced IP allowlist
- ☑ `/ops/kyc` + `/ops/kyc/[id]`: queue, 5-minute claim countdown, view-only documents with no download controls, approve/reject reason codes
- ☑ `/ops/moderation`: filters, claims, dismiss/warn/suspend/delist, four-eyes ban propose/approve (self-approval blocked in UI and API)
- ☑ `/ops/appeals`: senior-only decisions with SLA timer; `/ops/support`: ticket threads + editable canned replies
- ☑ `/ops/audit`: read-only hash-chain viewer with filters; access itself is audited (superadmin-only)
- ☑ `/ops/config`: feature flags, min versions, boost packages, before/after audit + config cache invalidation
- ☑ SLA badges on-track / 80% / breached; role-aware nav (`kycReviewer` / `moderator` / `seniorModerator` / `superadmin`)
- ☑ Every KYC document view writes a `kyc.document_view` audit event, including the null-slot fallback
- ☑ Verification: backend ops **10/10** + moderation **9/9** (live Atlas), full backend **151/151**, Ops E2E **8/8**, full web E2E **11/11**

## PROMPT 20 — Mobile App (Expo)
- ☑ `mobile/` Expo SDK 58 + TypeScript workspace, Expo Router (typed routes), Metro pnpm-monorepo resolver, ESLint
- ☑ EAS profiles dev/preview/prod + channels (`mobile/eas.json`); OTA publishing needs a linked EAS project
- ☑ OTP login: phone → `/auth/otp/request` → `/auth/otp/verify`; access token in `expo-secure-store`, silent refresh via the native httpOnly cookie jar
- ☑ Screens: onboarding, home feed, search, category, listing detail, chat inbox/thread, offer modal, buyer NID + seller KYC, seller dashboard, create/edit listing, boost checkout, notifications, profile/settings, enforcement, support, appeals
- ☑ Native: image picker + camera capture (KYC selfie, listing photos), push token registration (`/notifications/device-token`), `tel:` dialer after phone reveal
- ☑ Deep links: `trustbazar://listings/:id`, `https://app.trustbazar.com/listings/:id` (associated domains + verified intent filter)
- ◐ Store readiness: privacy-policy link and `/config` force-update gate done; data-safety form, screenshots, final icon art pending store console
- ✗ Maps view not implemented (needs `expo-maps` + Google Maps key + dev build)
- ☑ Verification: typecheck + lint clean, `expo-doctor` 20/20, Android Hermes export succeeds (1267 modules, 2.8 MB)
- ◐ Not verifiable here: real-device OTP→chat, push receipt, camera/liveness, `eas build`, store submission

## PROMPT 21 — Testing & Hardening
- ☑ IDOR suite `backend/src/__tests__/idor.test.ts` — 6/6: listing drafts + mutations, thread read/write/reveal/block/report, offer create/respond, deal confirm/decline, payment/receipt, unauthenticated 401s
- ☑ Vendor resilience `backend/src/__tests__/resilience.test.ts` — 9/9: SMS 503 + prod rejection, Porichoy `pending-vendor`, Atlas Search `X-Degraded`, bKash/Nagad local checkout + empty settlement + webhook 200, R2 fail-fast, FCM push recorded with no outbound call, Redis memory fallback
- ☑ Security `backend/src/__tests__/security.test.ts` — 5/5: helmet headers, CORS allowlist, rate-limit headers + 429, PII redaction list, problem+json without internals
- ☑ Full backend suite under coverage: **18 files / 171 tests passed**; services lines/statements **88.38%**, functions 77.5%, branches 68.12% (gate: lines/statements 80)
- ☑ Security scans: `pnpm audit --prod` → 0 critical/high (1 low + 2 moderate remain in Expo tooling); no secret patterns and no `console.*` in `backend/src`
- ☑ Dependency overrides: `cross-spawn@7.1.0`, `engine.io@6.6.12`, `ws@8.23.0`, `zod@4.6.6`; all four workspaces typecheck after the zod 4 upgrade
- ☑ Load smoke `backend/scripts/load-smoke.ts`: sockets **1000/1000**, webhooks **500/500 with 0 × 5xx**. **Search p95 optimized** (`search.service.ts`: 30 s query cache + `$project` field projection + single-flight coalescing): 200-request burst on the live backend → **p50 43 ms / p95 506 ms / p99 507 ms**, passes the 1000 ms PRD budget (pre-opt baseline p95 4931 ms). Unique cold queries still incur the Atlas RTT (≈300–700 ms from this network).
- ◐ E2E re-run: 10/11 passed; the OTP verify step hit a 30 s timeout while the backend briefly returned 503 from Atlas. Isolated rerun skipped because `/config` was unreachable.
- ◐ Final full-suite rerun: 166/171 passed; the 5 failures were `MongoNetworkTimeoutError` / `PoolClearedOnNetworkError` and one socket ack timeout, not assertions.

## PROMPT 22 — Launch Readiness (credential-free slice)
- ☑ `.github/workflows/ci.yml`: lint, typecheck, shared tests, web build, backend integration gated on `MONGO_APP_URI`, `pnpm audit --prod --audit-level=high`
- ☑ Runbooks: incident, rollback, refresh-token mass revoke, vendor outage, payment dispute, data deletion (`docs/runbooks/`)
- ☑ Runtime launch config: isolated migrate ×2 (second run 0 new app/audit indexes) + seed ×2 (second run 0 upserts); fresh seed = 26 categories, 64 districts, 3 boost packages, both feature flags off, `geoLaunch: ["Dhaka"]`; listings **12/12** including geo create/update blocking + Dhaka publish; backend typecheck/lint clean
- ✗ Deferred with reasons: prod infra/monitoring/backups, legal sign-off, vendor contracts, EAS/store submission, deploy + migration release wiring

