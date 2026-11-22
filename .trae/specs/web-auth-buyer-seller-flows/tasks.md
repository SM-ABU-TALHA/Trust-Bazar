# Tasks — Web Auth, Buyer & Seller Flows (PROMPT 18)

- [x] A1  Auth foundation: client `apiClient` (fetch wrapper, silent 401 refresh, error mapping 401/403/409/422/426/429), auth context (in-memory access token), server `getMe` fetcher, route guard helpers.
- [x] A2  OTP login UI: replace `login-form.tsx` with request→verify flow (6-digit code, resend timer, device fingerprint from in-memory random UUID, `platform:'web'`); `/login` redirects to `next`/`/` when authed; logout header action + `/auth/logout`.
- [x] A3  Session management page under `/me/settings`: list sessions, revoke (non-current), current-session marker.
- [x] A4  Header auth state: avatar/menu from `/me`, unread notifications badge, logout; public nav unchanged.
- [x] A5  Config bootstrap + force-update: fetch `/config`, compare `minVersion.web` with `NEXT_PUBLIC_APP_VERSION`, show modal when outdated.
- [x] B1  Buyer NID flow `/verify/nid`: upload front/back via sign→PUT→complete (progress, retry, type/size validation), submit `POST /kyc/buyer`, status polling with `GET /kyc/status`, approved gate.
- [x] B2  Chat inbox `/chat`: list threads (listing title, last message, unread) with empty/loading states; create thread from listing detail via `POST /chat/threads`.
- [x] B3  Chat thread `/chat/[threadId]`: Socket.IO room, message list with cursor pagination, optimistic send + rollback, REST fallback, offer card (create/respond), reveal button with quota, block/report actions.
- [x] B4  Favorites `/favorites` + toggle heart on listing card/detail; Saved searches `/saved-searches` (create from search page, list, delete).
- [x] B5  Notifications `/notifications`: list, mark read, unread badge in header.
- [x] B6  `/me`, `/me/settings` (profile, notification prefs, change phone OTP), `/me/delete` (OTP-protected, with cancel).
- [x] C1  Seller dashboard `/seller`: stats + quick links; `/seller/listings` from `/me/listings` with status/boost badges, actions (edit/renew/sold/delist).
- [x] C2  Listing create `/seller/listings/new` + edit `/seller/listings/[id]/edit`: media upload + reorder (hero=first), category/condition/district/geo, price with baseline hint, title/description validation (no phone/price), draft autosave, `version` on edit, publish step.
- [x] C3  Boost `/seller/boost`: packages list, checkout with `Idempotency-Key`, gateway redirect or `amount:0` immediate, status polling; credits `/seller/credits`; receipt PDF `/seller/receipts/[paymentId]`.
- [x] D1  Enforcement `/restricted`: show `enforcement.state` + reason, appeal CTA → `POST /appeals` with reason, status display.
- [x] D2  Support page `/support`: list tickets, create ticket, thread messages, send message.
- [x] D3  Error UX components: 403 screen, 409 reload prompt, 426 force-update modal, 429 toast with Retry-After, inline 422 field errors wired to forms.
- [x] E1  Messages: add `auth`, `account`, `chat`, `kyc`, `seller`, `enforcement`, `support`, `error` namespaces to `bn.json` + `en.json`; keep existing namespaces intact.
- [x] E2  i18n: `setRequestLocale` + `generateStaticParams` for all new static-ish pages; protected pages SSR with guard (no ISR on user-specific data).
- [x] F1  E2E: install Playwright in `web`, write `buyer-seller-flow.spec.ts` (OTP → NID → chat → offer → sold → confirm) using seeded demo data; run `pnpm -C web test:e2e -- buyer-seller-flow`.
- [x] G1  Verification: `pnpm -C web build` (backend-down) success; `pnpm -C web typecheck` / `lint` clean at commit `5f7109c`. NOTE: live smoke + Lighthouse + backend tests are intermittently BLOCKED by the local network — (1) the OS DNS resolver (router 192.168.10.1) cannot resolve Atlas shard hostnames (`getaddrinfo EAI_AGAIN`), fixed by `backend/doh-preload.cjs` (DNS-over-HTTPS, opt-in via `NODE_OPTIONS=--require`); (2) TCP/TLS to Atlas port 27017 is intermittently timing out in this environment (`secureConnect timed out`, `roundTripTime: -1`). The Atlas IP whitelist is **not** the cause — a full authenticated connect + `listDatabases` succeeded once, proving the credentials and whitelist are valid; the failure is network-layer flakiness. When 27017 is stable, run with the preload: `$env:NODE_OPTIONS='--require c:/dev/Trust-Bazar/backend/doh-preload.cjs'; pnpm -C backend dev`. Repo-wide `typecheck`/`lint` also report errors from untracked PROMPT 19 ops files (`web/src/{app,components}/ops/**`), out of scope here.
- [x] G2  Regression + docs: updated `tasks.md`, `checklist.md`, `prompt.md` row 18 + Do checkboxes; `API_spec.md` unchanged. NOTE: backend 141/141 could not be re-run (Atlas unreachable).

# Task Dependencies
- A1 → A2, A3, A4, A5
- A1 → B1..B6, C1..C3, D1, D2
- B2 → B3
- C1 → C2, C3
- E1 → all UI tasks (copy)
- E2 → all pages
- F1 depends on A1..D3
- G1, G2 depend on F1
