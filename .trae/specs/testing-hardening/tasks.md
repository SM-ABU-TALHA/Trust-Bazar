# Tasks — PROMPT 21 Testing & Hardening

Legend: `[ ]` pending · `[~]` in progress · `[x]` done & verified

## Phase 1 — PROMPT 21

- [x] **T1. IDOR suite** — create `backend/src/__tests__/idor.test.ts` (unique DB `trust_bazar_test_idor`).
  - Cases: listing draft/mutations; thread message read/write/reveal/block/report; offer create/respond; deal confirm/decline by seller+stranger; payment get/receipt; all endpoints unauthenticated → 401.
  - Verify: `pnpm -C backend exec vitest run src/__tests__/idor.test.ts` (unsandboxed).

- [x] **T2. Resilience drills** — create `backend/src/__tests__/resilience.test.ts` (unique DB `trust_bazar_test_resilience`).
  - Drills: SMS down → 503 degraded; Porichoy down → `pending-vendor`; Atlas Search down → 200 + `X-Degraded`; bKash/Nagad → local checkout + `[]` settlement + 200 webhook; R2 fail-fast on missing vars; FCM not wired → push channel recorded; Redis down → memory rate limiter.
  - Verify: `pnpm -C backend exec vitest run src/__tests__/resilience.test.ts` (unsandboxed).

- [x] **T3. Security assertions** — create `backend/src/__tests__/security.test.ts`; export `REDACT_PATHS` from `backend/src/lib/logger.ts`.
  - Assert: helmet headers, CORS allowlist, rate-limit headers + 429, PII redaction list, no stack leak.
  - Shell: `pnpm audit --prod`, secrets scan, `console.log`/PII grep.
  - Verify: `pnpm -C backend exec vitest run src/__tests__/security.test.ts` + shell evidence.

- [x] **T4. Load smoke** — create `backend/scripts/load-smoke.ts`.
  - Modes: OTP login or `LOAD_ACCESS_TOKEN`; seed/cleanup `LOADTEST-` listings; 1000 sockets in batches; 200 search requests with p95 < 1000 ms; 500 webhooks with zero 5xx.
  - Verify: `pnpm -C backend tsx scripts/load-smoke.ts --sockets 1000 --search 200 --webhooks 500` (unsandboxed, stack running). Record actual socket ceiling if lower.
  - **Result:** sockets 1000/1000 connected; webhooks 500/500, 0 × 5xx; search p95 1773 ms under socket load and 1447 ms isolated — **over the 1000 ms budget**. Local Atlas RTT is the bottleneck (p50 ≈ 660 ms).

- [x] **T5. Coverage gate** — install `@vitest/coverage-v8` 2.1.9; add `test:coverage` to `backend/package.json`; configure coverage in `backend/vitest.config.ts` (include `src/services/**`, lines/statements 80, functions 75, branches 65 after measuring the baseline).
  - Verify: `pnpm -C backend run test:coverage` (unsandboxed); captured 171/171 tests, lines/statements **88.38%**, functions 77.5%, branches 68.12%. A later rerun hit 5 Atlas network timeouts, not coverage-threshold failures.

- [x] **T6. Docs** — update `prompt.md` PROMPT 21 checkboxes/status and append a PROMPT 21 section to `checklist.md` with real numbers. `API_spec.md` untouched.

## Phase 2 — PROMPT 22 credential-free

- [x] **T7. CI workflow** — create `.github/workflows/ci.yml` (lint, typecheck, tests with mongo+redis services, web build, prod audit). No deploy/cloud credentials.
- [x] **T8. Runbooks** — create `docs/runbooks/{incident,rollback,refresh-token-mass-revoke,vendor-outage,payment-dispute,data-deletion}.md` with triggers, commands, escalation, recovery checks.
- [x] **T9. PROMPT 22 status** — mark only T7/T8 as done in `prompt.md`/`checklist.md`; leave credential/contract items unchecked with reasons.

## Final verification

- [x] `pnpm -C backend test` — 171/171 in the coverage run; later rerun 166/171 due 5 Atlas network timeouts (no assertion failures).
- [x] `pnpm -C web test:e2e` — 10/11 passed; 1 OTP step timed out while the backend briefly returned 503 from Atlas.
- [x] `pnpm audit --prod` — 0 critical/high (1 low + 2 moderate remain in Expo tooling).
- [x] `pnpm typecheck && pnpm lint` — clean (one pre-existing web console warning).
- [x] Report honest limitations (search p95 breach, E2E timeout, FCM/store/vendor credentials).
- [x] No Git commit.
