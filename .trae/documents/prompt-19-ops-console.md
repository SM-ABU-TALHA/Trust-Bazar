# PROMPT 19 — Ops Console সম্পূর্ণকরণ Plan

## Context

PROMPT 19-এর সাতটি Ops screen, role isolation, claim/SLA UX, 4-eyes ban, KYC document audit, এবং audited config delivery করতে হবে। Existing `web/src/app/ops/**` unfinished: server components browser-only token/hooks ব্যবহার করছে, backend array responses-কে `{ items }` ধরছে, কয়ekটি action dead, এবং appeals/nav files malformed। Backend routes বেশিরভাগ আছে, তবে login-এ password নেই এবং UI-এর প্রয়োজনীয় কয়ekটি queue/detail field ও boost-package config missing।

সব existing PROMPT 18 fix ও unrelated local change অক্ষত থাকবে। `API_spec.md` edit করা হবে না; commit করা হবে না।

## Implementation

### 1. Backend/shared contract gaps শুধু প্রয়োজন মতো পূরণ

- `packages/shared/src/schemas/ops.ts`-এ bounded `password` এবং validated `boostPackages` update schema যোগ করব। Existing response envelope ও array list contract অপরিবর্তিত থাকবে।
- `backend/src/models/platform.model.ts`-এ optional stored `passwordHash` যোগ করব; `backend/src/services/ops/ops.service.ts` ও `backend/src/routes/ops.ts`-এ scrypt password verification + existing TOTP/IP allowlist enforcement একসাথে চলবে। Missing/invalid password, TOTP, inactive operator, ও blocked IP—সবক্ষেত্রে একই generic 401। Login response-এ `operatorId` যোগ হবে, token/role/expiresAt অপরিবর্তিত থাকবে।
- `backend/src/services/moderation/moderation.service.ts` ও Ops presenter-গুলোতে UI-এর জন্য additive fields দেব: KYC `createdAt`/`slaDue`/claim metadata; moderation `createdAt` ও `pendingBan`; appeal body/resolution/decision metadata; support message threads ও SLA metadata। Existing endpoints-ই ব্যবহার হবে, নতুন duplicate detail API নয়।
- `getConfig/updateConfig` existing `boostPackages` collection read/upsert করবে, cache invalidation ও before/after `config.update` audit বজায় থাকবে। Hard delete করা হবে না।
- KYC detail signed URL-এর প্রতিটি returned document slot-এর view-এর জন্য slot metadata-সহ `kyc.document_view` audit append করব; 5-minute signed URL ও existing decision audit অপরিবর্তিত থাকবে।
- `database.md` ও `database_schema.md`-এর operator field row-তে `passwordHash` যোগ করে model contract align করব। `API_spec.md` অপরিবর্তিত।

### 2. Ops session, routing, ও shell ঠিক করা

- `web/src/lib/ops-store.ts`-কে memory-only `{ token, role, operatorId, expiresAt }` session store করব—`localStorage`/cookie-তে token যাবে না। Full reload বা expiry-তে পুনরায় login লাগবে।
- `web/src/lib/ops-client.ts` backend RFC-7807 `type/title/detail/errors` parse করবে, `data` unwrap করবে, 401-এ unauthorized event দেবে; 403-কে session expiry ধরবে না। Idempotency key mutation retry-তে support থাকবে।
- `web/src/components/ops/ops-provider.tsx` login/logout, 401 listener, expiry timer, role checks ও redirect manage করবে। Real API/rate-limit error message preserve হবে।
- `web/src/app/ops/layout.tsx`-ই Ops route-group root `<html>/<body>` রাখবে (আলাদা `app/layout.tsx` নেই); ভেতরে `ToastProvider`, `OpsProvider`, এবং client `OpsShell` থাকবে। `nav.tsx` malformed definition ঠিক করে role-filtered `next/link` navigation, active state, login bypass, logout দেবে।
- `web/src/proxy.ts`-এ `/ops` ও `/ops/*` locale middleware bypass করবে; PROMPT 18-এর customer refresh-cookie flow স্পর্শ করব না। `/ops` role-এর প্রথম allowed screen-এ যাবে; unauthorized direct route-এ redirect loop নয়, clear 403/access-denied state দেখাবে।

### 3. Existing Ops pages-এর ভেতর client-side screens হিসেবে rebuild

`web/src/lib/ops-types.ts` actual backend DTO-এর সঙ্গে align করব। সব data page client component হবে, কারণ bearer token শুধু browser memory-তে থাকে। Reusable `Button`, `Badge`, `Card`, `Input`, `Skeleton`, `EmptyState`, `ToastProvider` ব্যবহার করব; shared claim countdown, SLA badge, queue error/loading, action dialog components যোগ করব।

- **Login:** email + password + six-digit TOTP, generic credential error, 429 retry-after, server-side IP allowlist notice।
- **KYC queue/detail:** status filter, API-specified `claim=true`, own/other claim detection, live 5-minute countdown, age/SLA badge। Actual `documents.front/back/selfie/liveness` render; liveness video-তে `controlsList="nodownload"`, কোনো download link নয়। Shared `KYC_REASON_CODES` দিয়ে approve/reject; conflict-এ refreshed state।
- **Moderation:** status/claim filters, real claim endpoint, dismiss/warn/suspend/delist forms এবং ban propose/approve workflow। `pendingBan.proposedBy === operatorId` হলে self-approval disabled; different senior/superadmin approve করতে পারবে। Backend 403/409 authoritative থাকবে।
- **Appeals:** senior/superadmin gate, appeal body ও existing decision details, uphold/reverse + bounded reason, live SLA state।
- **Support:** selectable ticket thread, editable canned replies, reply submit ও refreshed messages।
- **Audit:** submit-driven entityType/entityId/from/to/limit filters, read-only sequence/prevHash/hash ও before/after viewer; কোনো mutation control নয়।
- **Config:** feature flags, platform min versions, geo launch, structured boost-package editor (id/name/duration/price/placement/active), validation ও save confirmation।
- **SLA:** server `slaDue`/`createdAt` থেকে breached → 80% warning → on-track; Asia/Dhaka display এবং per-minute refresh।

### 4. Focused regression coverage

- `backend/src/__tests__/ops.test.ts` ও `moderation.test.ts` fixtures/login helpers-এ password যোগ করব; wrong/missing password, operatorId, added response fields, per-document audit, boost config, এবং existing role/4-eyes behavior cover করব। Password hash/verify-এর Atlas-independent unit test যোগ করব।
- `web/e2e/ops-console.spec.ts`-এ stateful `page.route` mocks ব্যবহার করব, তাই Atlas/backend availability লাগবে না। Login + session expiry; KYC/moderator/audit role isolation; KYC claim/documents/decision; ban proposal + self-approval block + different-senior approval; appeals SLA/decision; support canned reply/thread; audit filters; boost config save cover করব।

## Verification

1. `pnpm --filter @trust/shared typecheck && pnpm --filter @trust/shared lint`
2. `pnpm -C backend typecheck && pnpm -C backend lint`
3. `pnpm -C web typecheck && pnpm -C web lint`
4. Atlas-independent password tests ও `pnpm -C web test:e2e -- ops-console` চালাব; Playwright browser missing হলে existing install script ব্যবহার করব।
5. Atlas reachable হলে `pnpm -C backend test -- src/__tests__/ops.test.ts src/__tests__/moderation.test.ts`; unreachable হলে actual limitation স্পষ্টভাবে report করব, pass assume করব না।
6. Manual role matrix: kycReviewer moderation/audit পায় না; moderator KYC/appeals/audit পায় না; senior appeals ও different-operator ban approval পায়; superadmin audit/config পায়।
7. `git diff --check`, `API_spec.md`-এর empty diff, এবং final diff review—বিশেষ করে PROMPT 18 proxy/auth changes অক্ষত আছে কি না।
