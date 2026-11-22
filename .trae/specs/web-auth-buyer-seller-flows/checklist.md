# Checklist — PROMPT 18 Web Auth, Buyer & Seller Flows

## Auth
- [ ] OTP request + verify wired; `deviceFp` stable per session, `platform:'web'`
- [ ] Access token held in memory only; no token in `localStorage`/`sessionStorage`
- [ ] httpOnly refresh cookie used for `/auth/refresh`; silent 401 refresh retries once
- [ ] Logout calls `/auth/logout`, clears session, redirects to `/login`
- [ ] Session list + revoke (non-current only) under `/me/settings`

## Route protection & enforcement
- [ ] Protected pages fetch `/me` server-side and redirect 401→`/login`
- [ ] `enforcement.state` suspended/banned → redirect `/restricted`
- [ ] `/login` redirects authed users away
- [ ] Buyer chat/create-thread require approved buyer KYC; seller routes require seller role

## Buyer flows
- [ ] `/verify/nid` uploads 2 images via sign→PUT→complete, submits `/kyc/buyer`, polls status
- [ ] `/chat` inbox lists threads; create thread from listing detail
- [ ] `/chat/[threadId]` uses Socket.IO, optimistic echo + rollback, REST fallback
- [ ] Offer cards: create + respond (accept/decline/counter); deal confirm/decline
- [ ] Reveal button shows seller phone with remaining quota
- [ ] Block + report thread actions
- [ ] `/favorites` + heart toggle; `/saved-searches` create/list/delete
- [ ] `/notifications` list + mark read; header unread badge
- [ ] `/me`, `/me/settings`, `/me/delete` (OTP-protected + cancel)

## Seller flows
- [ ] `/seller` dashboard + `/seller/listings` with status/boost badges + actions
- [ ] Create/edit listing: media reorder (hero=first), category/condition/district/geo, price baseline hint, title/desc validation, draft autosave, `version` on edit, publish
- [ ] `/seller/boost` packages + checkout with `Idempotency-Key`, gateway/credits handling
- [ ] `/seller/credits` balance; `/seller/receipts/[paymentId]` PDF download

## Enforcement & support
- [ ] `/restricted` shows state + appeal CTA (`POST /appeals`)
- [ ] `/support` ticket list/create + messages

## Error UX
- [ ] 401 → silent refresh then logout on failure
- [ ] 403 → restricted/forbidden screen
- [ ] 409 → "data changed, reload" prompt
- [ ] 422 → per-field inline messages from `errors[]`
- [ ] 426 → force-update modal driven by `/config` `minVersion.web`
- [ ] 429 → toast with `Retry-After`
- [ ] All API failures render human bn/en messages

## i18n & content
- [ ] New namespaces (`auth`, `account`, `chat`, `kyc`, `seller`, `enforcement`, `support`, `error`) present in bn + en
- [ ] Protected pages use SSR with `setRequestLocale`; no token leakage to client bundle

## Verification
- [ ] `pnpm -C web typecheck` + `pnpm -C web lint` clean
- [ ] `pnpm -C web build` succeeds with backend down
- [ ] Live smoke: OTP → buyer NID → chat → offer → sold → confirm with temp data (removed after)
- [ ] `pnpm -C web test:e2e -- buyer-seller-flow` passes
- [ ] Lighthouse `/bn/listings/<id>` SEO ≥ 90 (no regression)
- [ ] Root: `pnpm typecheck`, `pnpm lint`, backend 141/141
- [ ] `prompt.md` row 18 + PROMPT 18 checkboxes ☑; `API_spec.md` unchanged
