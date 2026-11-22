# Web Auth, Buyer & Seller Flows Spec (PROMPT 18)

## Why
PROMPT 17 shipped the public storefront. Buyers and sellers still cannot authenticate,
run KYC, create listings, chat, or manage their accounts on the web. PROMPT 18 closes
the authenticated journey against the already-implemented backend (PROMPTS 01–16) — no
backend changes are made.

## What Changes
- **Auth layer**: OTP request/verify, httpOnly refresh cookie session, in-memory access
  token (never `localStorage`), silent refresh on 401, logout, session list + revoke.
- **Authenticated routes** (`/verify/nid`, `/chat`, `/chat/[threadId]`, `/favorites`,
  `/saved-searches`, `/notifications`, `/me`, `/me/settings`, `/me/delete`,
  `/seller`, `/seller/listings`, `/seller/listings/new`, `/seller/listings/[id]/edit`,
  `/seller/boost`, `/seller/credits`, `/seller/receipts/[paymentId]`, `/restricted`,
  `/support`).
- **KYC upload**: presigned PUT to R2 (or local `/media/blob`), progress + retry +
  validation, then `/media/:id/complete`.
- **Listing create/edit**: image reorder (hero = first), category/condition/price
  baseline hint, draft autosave, optimistic `version` lock.
- **Chat**: Socket.IO room per thread, optimistic echo + rollback, offer cards, reveal
  with remaining quota, block/report.
- **Enforcement**: `/restricted` screen with appeal CTA; suspended users redirected off
  protected routes.
- **Error UX**: 401 silent refresh, 403 → restricted screen, 409 → reload prompt,
  422 → inline field, 426 → force-update modal, 429 → toast with `Retry-After`.
- **Messages**: new `auth`, `account`, `chat`, `kyc`, `seller`, `enforcement`,
  `support`, `error` namespaces (bn + en).
- **E2E**: Playwright `buyer-seller-flow` spec.

## Impact
- Affected code: `web/src` only (lib, components, app routes, messages).
- Backend: unchanged. Contracts below are sourced from existing routes/schemas.

## Route contracts (backend, unmodified)

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/auth/otp/request` | public | `{phone}` → `{otpId, expiresAt}` |
| POST | `/auth/otp/verify` | public | `{otpId, code, deviceFp, platform}` → `{accessToken, user, ...}` + `Set-Cookie: refresh` |
| POST | `/auth/refresh` | cookie | returns fresh `accessToken` + refresh cookie |
| POST | `/auth/logout` | user | revokes current session, clears cookie (204) |
| GET | `/auth/sessions` | user | `{items:[{id, deviceFp, platform, createdAt, isCurrent}]}` |
| DELETE | `/auth/sessions/:sessionId` | user | 204 |
| GET | `/me` | user | current user incl. `enforcement.state`, `roles`, `profile` |
| PATCH | `/me` | user | `updateProfileSchema` |
| PATCH | `/me/seller-prefs` | seller | |
| PATCH | `/me/notification-prefs` | user | |
| POST | `/me/delete` | user | OTP-protected deletion |
| POST | `/me/delete/cancel` | public(otp) | |
| GET | `/me/favorites` | user | paginated cards |
| POST/DELETE | `/listings/:id/favorite` | user | |
| GET/POST/DELETE | `/me/saved-searches` | user | `{query:{...}, name}` |
| POST | `/media/sign` | user | `{purpose, contentType, sizeBytes, count}` → `{items:[{id, putUrl, expires}]}` |
| POST | `/media/:id/complete` | user | returns processed media (url, hash) |
| POST | `/kyc/buyer` | user | `{nidFrontMediaId, nidBackMediaId, consentVersion}` (202) |
| POST | `/kyc/seller` | user | `+ selfieMediaId, livenessId?` (202) |
| GET | `/kyc/status` | user | buyer/seller KYC state |
| POST | `/listings` | seller | `createListingSchema` (201) |
| GET | `/me/listings` | seller | seller's listings with status/boost |
| PATCH | `/listings/:id` | seller | `updateListingSchema` requires `version` |
| POST | `/listings/:id/publish` | seller | move draft→active |
| POST | `/listings/:id/sold` | seller | `markSoldSchema` |
| POST | `/listings/:id/renew` | seller | |
| DELETE | `/listings/:id` | seller | delist (204) |
| POST | `/chat/threads` | buyer-kyc | `{listingId}` → thread |
| GET | `/chat/threads` | user | inbox |
| POST | `/chat/threads/:id/messages` | user | `{clientMsgId, body}` (201) |
| GET | `/chat/threads/:id/messages?before&limit` | user | paginated |
| POST | `/chat/threads/:id/reveal` | buyer-kyc | reveals seller phone |
| POST | `/chat/threads/:id/block` | user | |
| POST | `/chat/threads/:id/report` | user | |
| POST | `/chat/threads/:id/offers` | buyer-kyc | `{amount}` |
| POST | `/offers/:id/respond` | seller | `{action:'accept'|'decline'|'counter', counterAmount?}` |
| POST | `/deals/:id/confirm` | buyer | |
| POST | `/deals/:id/decline` | buyer | |
| GET | `/boost/packages` | user | server catalog |
| POST | `/boost/checkout` | seller | `Idempotency-Key` header → `{paymentId, state, gatewayUrl, creditApplied, amount}` |
| GET | `/me/credits` | user | credit balance |
| GET | `/payments/:id` | user | payment detail |
| GET | `/payments/:id/receipt` | user | PDF |
| GET | `/notifications` | user | `{items, meta.unread}` |
| POST | `/notifications/:id/read` | user | 204 |
| POST | `/appeals` | user | appeal for current ban/suspension |
| POST | `/support/tickets`, GET `/me/support/tickets`, ... | user | support |
| GET | `/config` | public | `{minVersion:{web,...}, featureFlags, geoLaunch, apiVersion}` |

Socket.IO: `path /socket.io`, auth via `auth.token = <accessToken>`. Events:
`thread:join`, `thread:leave`, `message:send` (ack), `chat:error`; server emits
`message:new`, `offer:new`, `thread:sold`.

## Decisions

1. **Access token storage**: kept in a React context (in-memory only). Refresh token
   stays in the httpOnly cookie (`path /api/v1/auth`). Nothing auth-related in
   `localStorage` or `sessionStorage` (only the OTP draft/listing draft, which are not
   secrets).
2. **Silent refresh**: an `authFetch` wrapper retries once on 401 by POSTing
   `/auth/refresh` (cookie-only), then replays the original request with the new
   `accessToken`. A second 401 forces logout → `/login`.
3. **Route protection**: protected pages call `getMe()` server-side and redirect to
   `/login` (unauth) or `/restricted` (`enforcement.state !== 'none' && !== 'warned'`).
   `/login` redirects to `/` when already authenticated.
4. **Session gating**: chat/listing create require `kyc.status === 'approved'` for
   buyers and the `seller` role for seller flows; gates mirror backend 403s.
5. **Geo**: listing create uses browser geolocation (optional) with a district picker
   fallback; geo coordinates required by `geoPointSchema`.
6. **Chat fallback**: messages go over Socket.IO with optimistic echo; on socket error,
   fall back to REST `POST /chat/threads/:id/messages`. `clientMsgId` is the idempotency
   key (8–64 chars).
7. **Media upload**: `POST /media/sign` (count = number of files) → PUT each to `putUrl`
   → `POST /media/:id/complete`. Local dev hits `/media/blob?key=...&expires=...&sig=...`;
   production hits the R2 presigned URL directly.
8. **Error mapping**: shared `apiClient` returns `{error:{code, status, fields?}}`; UI
   maps per the error-UX table. 426 is driven by `GET /config` `minVersion.web` vs the
   build's `NEXT_PUBLIC_APP_VERSION`.
9. **No backend changes**: any contract gap is worked around client-side or documented.
   Backend tests stay 141/141.

## ADDED Requirements

### Requirement: OTP login with cookie session
The web SHALL request an OTP, verify it with `deviceFp`/`platform`, store the access
token in memory, and persist the refresh token exclusively in the httpOnly cookie
issued by the backend. The access token SHALL NOT be written to `localStorage` or
`sessionStorage`.

#### Scenario: login success
- WHEN a user submits a valid OTP
- THEN `accessToken` is held in the auth context, the refresh cookie is set, and the
  user is redirected to `/` (or `next`).

#### Scenario: 401 refresh
- WHEN an authenticated fetch returns 401
- THEN the client POSTs `/auth/refresh` once, retries the request, and on a second 401
  clears the session and redirects to `/login`.

### Requirement: Protected routes and enforcement gate
Protected pages SHALL call `/me` server-side and redirect unauthenticated users to
`/login` and suspended/banned users to `/restricted`.

#### Scenario: suspended user
- WHEN `me.enforcement.state` is `suspended` or `banned`
- THEN every protected route redirects to `/restricted`, which shows the appeal CTA.

### Requirement: Buyer KYC via presigned media
The buyer NID flow SHALL upload front/back images through `POST /media/sign` → PUT →
`/media/:id/complete`, then submit `POST /kyc/buyer` with the two media ids and
`consentVersion`.

#### Scenario: upload progress & retry
- WHEN a PUT fails on a network error
- THEN the UI shows a retry control and resends the same signed URL while valid.

### Requirement: Listing create/edit with optimistic lock
The listing form SHALL collect title, description, price, condition, categoryId,
district, geo, and an ordered `mediaIds` array (hero = first). Edit requests SHALL
include the current `version`; a 409 SHALL prompt the user to reload.

#### Scenario: stale edit
- WHEN the server returns 409 on PATCH
- THEN the UI shows a "data changed, reload" prompt and does not overwrite.

### Requirement: Chat with optimistic echo
The chat thread SHALL connect to Socket.IO, echo the message optimistically keyed by
`clientMsgId`, and roll it back on send failure.

#### Scenario: send failure
- WHEN `message:send` ack returns `{ok:false}` or the socket errors
- THEN the optimistic bubble is marked failed and a retry is offered.

### Requirement: Error UX matrix
The client SHALL render human bn/en messages for 401, 403, 409, 422 (per-field), 426
(force-update modal), and 429 (toast with `Retry-After`).

#### Scenario: 422 validation
- WHEN a mutation returns 422 with `errors[{field, code}]`
- THEN each field shows the translated inline message.

## MODIFIED Requirements
- The existing `login-form.tsx` presentation shell is replaced by the full OTP flow
  (request → 6-digit verify → session).
- `site-header` auth state reflects `/me` (avatar/login/logout, unread badge).
- `api.ts` keeps its server-only public fetchers; a new client `apiClient` module
  handles authenticated calls with refresh + error mapping.

## REMOVED Requirements
None.

## Verification
- `pnpm -C web typecheck` + `pnpm -C web lint` clean.
- `pnpm -C web build` succeeds (backend down — soft-fail pages unchanged).
- Manual: OTP → buyer NID → chat → offer → mark sold → confirm end-to-end against the
  running backend (temp demo data, removed after).
- Lighthouse SEO ≥ 90 on a protected public-ish route unaffected; no regression on
  `/bn/listings/<id>`.
- Root regression: `pnpm typecheck`, `pnpm lint`, backend 141/141.
- E2E: `pnpm -C web test:e2e -- buyer-seller-flow` passes.
