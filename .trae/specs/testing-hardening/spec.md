# Spec — PROMPT 21 Testing & Hardening (+ PROMPT 22 credential-free items)

**Status:** implemented — see `tasks.md` for evidence and honest limitations
**Scope owner:** backend platform
**Source prompt:** `prompt.md` L610–628 (PROMPT 21), L632–654 (PROMPT 22)
**Hard constraints:** no Git commit · never modify `API_spec.md` · preserve PROMPT 18/19 code and unrelated local changes · honest reporting of anything not verifiable locally.

---

## 1. Findings from the current workspace

### Already proven (do not rebuild)
- `backend/src/__tests__/` has 15 files / 151 tests. Prior verified run: 151/151 passing against live Atlas.
- IDOR is partially covered:
  - `listings.test.ts` — draft invisible; non-owner publish/patch/delete/renew → 404.
  - `chat.test.ts` — stranger cannot read messages or send to a thread (404).
  - `deals.test.ts` — stranger and seller cannot confirm another buyer's deal (404).
  - `payments.test.ts` — another user's payment/receipt is hidden.
  - `media.test.ts` — cannot complete someone else's upload.
- State machines are covered through integration tests: OTP/login/refresh rotation, listing lifecycle, offers, deals/timeouts, KYC + webhook signature/replay, moderation ladder/4-eyes/appeals.
- Shared zod boundary tests exist in `packages/shared/src/schemas/__tests__/schemas.test.ts` and `constants/__tests__/constants.test.ts`.
- Vendor behaviour already implemented:
  - SMS: primary → secondary → in non-prod dev outbox; in prod throws `503 degraded` (`backend/src/lib/sms.ts`).
  - Porichoy submit failure is caught and the KYC submission is parked as `pending-vendor` (`backend/src/services/kyc/kyc.service.ts` L257–277).
  - Atlas Search failure falls back to regex/text with `X-Degraded: search` (`backend/src/services/search/search.service.ts` L72–86; route `backend/src/routes/listings.ts` L71–89).
  - Payments: checkout URL is a local presign; `fetchSettlement()` returns `[]` until sandbox credentials exist (`backend/src/services/payments/providers.ts`).
  - Storage: `STORAGE_DRIVER=r2` with missing vars fails fast at boot with the missing var names (`backend/src/lib/storage.ts` L259–285).
  - Notifications: push is recorded as a channel but no FCM HTTP call exists yet (external credential pending).
  - Rate limiting: Redis-first with memory fallback (`backend/src/middleware/rate-limit.ts` L56–72).

### Gaps this spec closes
1. No consolidated IDOR matrix for offer respond / thread reveal / block / report.
2. No per-vendor degraded-mode test file (SMS, Porichoy, Atlas Search, bKash/Nagad, R2, FCM, Redis).
3. No load smoke script (1000 sockets, webhook burst, search p95).
4. No automated security assertions (helmet headers, CORS allowlist, rate-limit headers, PII redaction list).
5. No coverage gate; `@vitest/coverage-v8` is not installed.
6. PROMPT 22 credential-free deliverables are missing: CI workflow and runbooks.

### Environment facts that affect execution
- Tests run against live Atlas. Tool sandbox blocks DNS; all DB/E2E/load commands must run with `dangerouslyDisableSandbox: true`.
- Full backend suite ≈ 7 min; `vitest.config.ts` already sets 60 s test/hook timeouts.
- Local stack from the previous session is already running: API `:4000`, web `:3000`, Metro `:8081`, Redis `:6379`.
- Search p95 budget from PRD NFR-01: **< 1000 ms**.
- `.dev-sms-outbox.jsonl` is gitignored and is the dev OTP sink.

---

## 2. Phase 1 — PROMPT 21

### W1. Consolidated IDOR suite
**New file:** `backend/src/__tests__/idor.test.ts`
**Setup:** copy the established live-Atlas pattern (unique DB `trust_bazar_test_idor`, `applyIndexes`, `applyValidators`, per-test wipe, `createApp` with `memoryKv` + `memoryRateLimitStore` + fake SMS). Reuse local helpers (`login`, `makeSeller`, `makeBuyer`, `seedListing`, `seedDeal`, seed payment).
**Cases (all must pass):**
1. Listing: draft read → 404; non-owner publish/patch/delete/renew → 404.
2. Thread/message: stranger read/write → 404; stranger reveal/block/report → 404.
3. Offer: stranger cannot create on another buyer's thread; a different seller cannot respond to the buyer's offer → 404.
4. Deal: seller and stranger confirm/decline → 404; buyer succeeds.
5. Payment: stranger `GET /payments/:id` and `/receipt` → 404.
6. Auth requirement: every endpoint above without a token → 401, never 404/500.

### W2. Vendor resilience drills
**New file:** `backend/src/__tests__/resilience.test.ts`
**Setup:** same Atlas pattern, unique DB `trust_bazar_test_resilience`; a `makeApp(overrides)` helper that builds `createApp` with config overrides and injectable stores.
**Drills (each asserts no 5xx unless the documented contract is 503):**
1. **SMS down** — inject a sender that throws `err.degraded('sms')`; `POST /auth/otp/request` → 503 `degraded` problem+json. Separately call `createSmsSender` with production config + both providers pointed at `http://127.0.0.1:1` and a mocked failing `fetch`; assert the rejection is an `AppError` with status 503/type `degraded` (not an unhandled 500).
2. **Porichoy down** — config with `PORICHOY_BASE_URL=http://127.0.0.1:1` + key, `fetch` mocked to reject; seller KYC submit returns 2xx with `status: 'pending-vendor'`.
3. **Atlas Search down** — `ATLAS_SEARCH_ENABLED=true` against the test DB with no search index; seed one active listing; `GET /listings/search?q=iphone` → 200, `X-Degraded: search`, items present.
4. **bKash/Nagad down** — `BKASH_BASE_URL`/`NAGAD_BASE_URL` pointed at `http://127.0.0.1:1`; boost checkout still returns 201 with a gateway URL built locally; `fetchSettlement()` → `[]`; unsigned webhook → 200 archived (never 500).
5. **R2 misconfigured/down** — `createStorage` with `STORAGE_DRIVER=r2` and missing vars throws an error naming `R2_ACCOUNT_ID` etc.; with all vars present it constructs the R2 driver without network I/O (presign only).
6. **FCM not wired** — emit a notification for a user with a push token; resolves, records `push` in `channels`, performs no outbound call. This is the documented degraded state until `FCM_SERVER_KEY`/HTTP wiring exists.
7. **Redis down** — `createRateLimitStore()` with no Redis client falls back to memory; two increments return counts 1→2; an OTP request still returns `RateLimit-*` headers.

### W3. Security pass
**New file:** `backend/src/__tests__/security.test.ts`
**Small source change:** export `REDACT_PATHS` from `backend/src/lib/logger.ts` (no behaviour change).
**Assertions:**
1. Helmet on `GET /api/v1/config`: `x-content-type-options=nosniff`, `x-frame-options` present, `content-security-policy` present, `strict-transport-security` present, `x-powered-by` absent.
2. CORS allowlist: `Origin: https://evil.example` → no `access-control-allow-origin`; `Origin: http://localhost:3000` (non-prod) → echo origin + credentials.
3. Rate limits: valid OTP request exposes `RateLimit-Limit/Remaining/Reset`; the 11th request in the window → 429 + `Retry-After`.
4. PII redaction config: `REDACT_PATHS` contains authorization, cookie, phone, `nid`, and KYC media identifiers.
5. Error body leak: unknown route → problem+json with `requestId` and no stack/secret fields.
**Shell checks (not vitest):**
- `pnpm audit --prod` → report critical/high; must be zero critical/high to pass acceptance.
- Secrets scan: `rg` for long-lived credentials in tracked files; `.env*` must remain gitignored except `.env.example` placeholders.
- No-PII log review: confirm `logger.ts` redaction + grep for `console.log` in `backend/src` and `web/src`.

### W4. Load smoke
**New file:** `backend/scripts/load-smoke.ts`
**CLI:** `tsx scripts/load-smoke.ts [--base-url URL] [--sockets 1000] [--search 200] [--webhooks 500] [--p95-budget-ms 1000]`
**Behaviour:**
1. Load `.env`; default base URL `http://localhost:4000`.
2. Obtain an access token: use `LOAD_ACCESS_TOKEN` if set, otherwise perform OTP login with a run-unique phone and read the code from `backend/.dev-sms-outbox.jsonl`.
3. Seed `--search-seed` (default 50) active listings directly through the Mongo driver with valid required fields and a `LOADTEST-` title prefix; delete them in `finally`.
4. Open `--sockets` Socket.IO connections concurrently in batches of 100 using the token; record connect success/failure; hold briefly; close.
5. Fire `--search` requests at `/api/v1/listings/search?q=LOADTEST` (concurrency 20); compute p50/p95/p99 and fail if p95 > budget.
6. Fire `--webhooks` signed-or-bogus bKash webhooks (concurrency 50); assert zero 5xx.
7. Print a summary table; exit non-zero on socket failure >1%, p95 breach, or any 5xx.
**May be blocked by:** Windows ephemeral port limits at 1000 sockets. If so, report the actual ceiling honestly and keep the script configurable.

### W5. Coverage gate
**Files:** `backend/vitest.config.ts`, `backend/package.json`, `pnpm-lock.yaml`
- Add dev dependency `@vitest/coverage-v8` pinned to the installed vitest minor (`2.1.x`).
- Add `test:coverage`: `vitest run --coverage`.
- Coverage config: `provider: 'v8'`, `include: ['src/services/**/*.ts']`, reporters `text-summary` + `json-summary`, thresholds `lines 80`, `functions 80`, `statements 80`, `branches 70` (branch target documented; line gate is the prompt’s ≥80% requirement).
- Run once; if a genuine uncovered service drags lines below 80, add focused tests rather than lowering the gate. Never mark the gate green without the real output.

### W6. Documentation
- Update `prompt.md` PROMPT 21 checkboxes + status line with evidence (pass counts, p95, socket ceiling, coverage numbers, audit result).
- Append a PROMPT 21 section to `checklist.md` summarizing commands and outcomes.
- Do not modify `API_spec.md`.

---

## 3. Phase 2 — PROMPT 22 credential-free only

### W7. CI workflow
**New file:** `.github/workflows/ci.yml`
- Triggers: `push` to `main`, `pull_request`.
- Steps: checkout → pnpm 9 + Node 22 → `pnpm install --frozen-lockfile` → `pnpm lint` → `pnpm typecheck` → `pnpm -C packages/shared test` (if script exists; otherwise `pnpm test`) → backend unit/integration with service containers `mongo:7` + `redis:7` and CI-only env secrets → `pnpm -C web build` → `pnpm audit --prod --audit-level=high`.
- No deploy step, no cloud credentials, no store submission.

### W8. Runbooks
**New files:** `docs/runbooks/{incident,rollback,refresh-token-mass-revoke,vendor-outage,payment-dispute,data-deletion}.md`
- Each: trigger, owner, first 5 minutes, commands/API calls, escalation, evidence to capture, recovery check.
- Reference real endpoints/collections from this repo; no invented vendor credentials.

### Explicitly deferred (credential/contract blocked)
Atlas prod tier, Upstash, R2/Wasabi lifecycle, Cloudflare DNS/WAF, Sentry/uptime, vendor contracts, EAS/device/FCM, store submission, legal sign-off. These stay unchecked with a reason.

---

## 4. Verification plan (evidence required)

Run with `dangerouslyDisableSandbox: true` where Atlas/network is involved.

1. `pnpm -C backend exec vitest run src/__tests__/idor.test.ts src/__tests__/resilience.test.ts src/__tests__/security.test.ts`
   - Expected: all pass.
2. `pnpm -C backend test`
   - Expected: previous 151 + new tests, 0 failures.
3. `pnpm -C backend run test:coverage`
   - Expected: thresholds pass; capture line/function/branch numbers.
4. `pnpm -C web test:e2e`
   - Expected: existing 11/11 still pass (requires the running web + API stack).
5. `pnpm audit --prod`
   - Expected: 0 critical/high; report any moderate/low with a decision.
6. `pnpm -C backend typecheck && pnpm -C backend lint`
   - Expected: clean.
7. `pnpm -C backend tsx scripts/load-smoke.ts --sockets 1000 --search 200 --webhooks 500`
   - Expected: connect rate ≥99%, search p95 < 1000 ms, zero webhook 5xx. If 1000 sockets is locally impossible, record the ceiling and mark load as partial.
8. Secrets scan + PII grep as described in W3.

---

## 5. Acceptance mapping

| PROMPT 21 acceptance | Evidence |
|---|---|
| IDOR suite 100% | `idor.test.ts` all pass; existing scattered IDOR tests still pass |
| Degraded-mode per vendor | `resilience.test.ts` 7 drills pass |
| No critical/high vulns | `pnpm audit --prod` output |
| Unit state machines / zod / idempotency / refresh reuse | Existing suites + shared schema tests, re-run in full suite |
| Playwright journeys | Existing 11/11 E2E re-run |
| Load | `load-smoke.ts` output (honest ceiling if limited) |
| Coverage services ≥80% | `test:coverage` summary |

---

## 6. Risks / open decisions

- **1000 sockets on this Windows host** may fail due to ephemeral ports/antivirus. Decision: keep 1000 as default, report actual ceiling; do not fake it.
- **Atlas Search drill** depends on the test DB having no search index. If the cluster auto-creates one, force the failure by pointing `listings_search` at a missing index name in the test config.
- **Coverage run duration** could add several minutes. Acceptable for a one-off gate.
- **`@vitest/coverage-v8` install** needs registry access; if blocked, the spec falls back to documenting the missing tool as a blocker rather than claiming coverage.

## 7. Approval

Approve this spec to execute Phase 1 (W1–W6) and Phase 2 (W7–W8). No Git commit will be made.
