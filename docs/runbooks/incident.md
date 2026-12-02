# Runbook — Incident response

## Trigger
- Alert: `/healthz` 503, 5xx rate > 1%, queue backlog, vendor probe FAIL.
- User report of login, chat, payment, or listing failures.

## First 5 minutes
1. Check API health: `curl -s https://api.trustbazar.com/healthz | jq`
2. Check the current release: `git log -1 --oneline` on the deployed commit.
3. Pull logs filtered by the failing `requestId` (RFC-7807 bodies include it).
4. Check vendor status: `pnpm -C backend healthcheck`.
5. Classify: API, database, Redis, vendor, or client release.

## Triage commands
- API error shape: look for `type`, `status`, `requestId` in pino JSON logs.
- Rate limiting: `rl:*` keys in Redis; memory fallback logs a warning.
- Queue depth: BullMQ queues (`notifications`, `media`, `webhooks`) in the worker.
- Audit chain: ops console → audit verification, or the `ops.audit_chain_broken` notification.

## Containment
- Disable a failing feature through the `featureFlags` config document (ops console).
- Roll back the release if the incident started with a deploy — see `rollback.md`.
- If a vendor is down, follow `vendor-outage.md`; do not retry in a tight loop.
- If abuse is involved, use the moderation ladder (warn → suspend → ban, 4-eyes for ban).

## Escalation
- P1 (payments/auth down): on-call lead + vendor account manager immediately.
- P2 (one feature degraded): on-call engineer, next business hour.
- P3 (cosmetic): normal backlog.

## Evidence to capture
- Incident start/end in BST, affected requestIds, error types, vendor status, deploy SHA.
- Write a short post-incident note; link the audit/ops case if enforcement was used.

## Recovery check
- `/healthz` 200 with `mongo`, `redis`, `audit` true.
- 5xx rate back below 1% for 15 minutes.
- One manual smoke: login → search → open listing → send chat message.
