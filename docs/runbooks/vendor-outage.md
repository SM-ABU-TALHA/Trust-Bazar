# Runbook — Vendor outage

## Detection
`pnpm -C backend healthcheck` prints OK / SKIP / FAIL per dependency. Also watch
`/healthz` and vendor error logs (`porichoy submit failed`, `sms provider failed`).

## SMS (primary + secondary)
- Behaviour: primary → secondary → dev outbox in non-prod; production returns
  `503 degraded` with `retryable: true`.
- Action: switch to the secondary provider in config; confirm both SMS providers
  are configured. Never loop-retry OTP sends.
- User impact: login/OTP and critical SMS notifications are delayed.

## Porichoy (e-KYC)
- Behaviour: submission is parked as `pending-vendor`; the API returns 202.
- Action: check vendor status page/credentials; when restored, ops can re-drive
  submissions from the KYC queue. Do not approve KYC manually without the vendor result.
- User impact: new seller/buyer verification is delayed; existing users are unaffected.

## bKash / Nagad
- Behaviour: checkout URLs are built locally; settlement pulls return `[]` while
  sandbox/live credentials are absent. Webhooks with a bad signature return 401.
- Action: pause boost purchases through the `featureFlags` config if the gateway
  is confirmed down; keep credits usable. Reconcile after recovery with the ops
  payment recon endpoint and `webhookEvents`.
- User impact: new boost payments may fail; existing boosts continue.

## Cloudflare R2 / Wasabi
- Behaviour: `STORAGE_DRIVER=r2` with missing vars fails fast at boot with the
  missing variable names. With valid vars, presigned URLs are generated locally.
- Action: if uploads fail, verify bucket credentials and lifecycle rules. Do not
  switch production to the local driver.
- User impact: new listing/KYC/profile media uploads fail; existing media still serves.

## Atlas Search
- Behaviour: automatic regex/text fallback with `X-Degraded: search`; no 5xx.
- Action: verify the `listings_search` index exists and is synced. Search remains
  available at reduced relevance.

## FCM push
- Behaviour: push is recorded as a channel but FCM delivery is not wired until
  `FCM_SERVER_KEY` and the HTTP sender exist. In-app notifications still work.
- Action: use in-app/SMS for critical events; enable push after credentials land.

## Recovery check
- `pnpm -C backend healthcheck` all configured vendors OK.
- One OTP login, one KYC submit (sandbox), one boost checkout, one search.
