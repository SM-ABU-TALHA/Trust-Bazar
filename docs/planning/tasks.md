# Tasks — PROMPT 18: Web Auth, Buyer & Seller Flows

**Prereq:** PROMPT 17 complete & verified.
**Status legend:** ☐ todo · ◐ doing · ☑ done & verified

## A. Auth & session

- ☑ A1 OTP login flow: request → verify, httpOnly `tb_refresh` cookie, silent refresh on 401, logout (`/auth/logout`), session list (`/auth/sessions`).
- ☑ A2 `api-client.ts`: bearer token from in-memory store + cookie refresh, idempotency-key support, 401 → silent refresh → retry, `tb:unauthorized` event on hard failure.
- ☑ A3 `auth.ts`/`server-api.ts`: server-side `getServerUser`, `getServerAccessToken`, `serverFetch`, `requireUser` guard (redirects `/login` or `/restricted`).
- ☑ A4 `auth-provider.tsx` + `AuthProvider`/`useAuth`: client session, `/me` bootstrap, auto-login on OTP verify, logout clears token + redirects.

## B. Buyer routes

- ☑ B1 `/[locale]/verify/nid`: buyer NID KYC form (direct-to-R2 presigned PUT, front/back ID photos, consent, poll status).
- ☑ B2 `/[locale]/chat`: chat inbox (thread list, unread badges, empty state).
- ☑ B3 `/[locale]/chat/[threadId]`: chat thread (Socket.IO, optimistic echo/rollback, offer cards accept/decline/counter, reveal button + quota, block/report).
- ☑ B4 `/[locale]/favorites`, `/[locale]/saved-searches`, `/[locale]/notifications`: buyer account pages.

## C. Seller routes

- ☑ C1 `/[locale]/seller`: dashboard (active/sold counts, views, quick links).
- ☑ C2 `/[locale]/seller/listings`: listings table (status badges, boost indicator, edit links).
- ☑ C3 `/[locale]/seller/listings/new`: listing create (image reorder/hero, category, condition, price + baseline hint, draft autosave).
- ☑ C4 `/[locale]/seller/listings/[id]/edit`: listing edit (optimistic lock via `version`, stale reload prompt).
- ☑ C5 `/[locale]/seller/boost`: boost checkout (package select, credits apply, gateway redirect, poll).
- ☑ C6 `/[locale]/seller/credits`, `/[locale]/seller/receipts/[paymentId]`: credits balance + receipt download.

## D. Account & enforcement

- ☑ D1 `/[locale]/me`: profile summary (display name, phone, KYC status, seller stats).
- ☑ D2 `/[locale]/me/settings`: display name, notification prefs, session list + revoke.
- ☑ D3 `/[locale]/me/delete`: account deletion form.
- ☑ D4 `/[locale]/restricted`: enforcement screen (warned/suspended/banned) + appeal CTA.
- ☑ D5 `/[locale]/support`: support page.

## E. Error UX

- ☑ E1 401 → silent refresh, then redirect to `/login`.
- ☑ E2 403 → `/restricted` screen.
- ☑ E3 409 → conflict toast / reload prompt.
- ☑ E4 422 → inline field errors via `fieldErrorMessage`.
- ☑ E5 426 → force-update modal.
- ☑ E6 429 → toast with retry-after.

## F. Verification

- ☑ F1 `pnpm -C frontend typecheck` → 0 errors.
- ☑ F2 `pnpm -C frontend lint` → clean.
- ☑ F3 `pnpm -C frontend build` → all routes compiled.
- ☑ F4 All authenticated routes guarded by `requireUser`; no token in `localStorage`; suspended accounts see `/restricted`.

## G. Docs

- ☑ G1 `prompt.md` PROMPT 18 checkboxes ☑ + row 18 ☑.
- ☑ G2 `tasks.md` PROMPT 18 task list, all ☑ after verification. *(this file)*
- ☑ G3 `checklist.md` PROMPT 18 entry.
