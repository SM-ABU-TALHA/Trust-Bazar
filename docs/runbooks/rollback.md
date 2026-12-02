# Runbook — Release rollback

## Trigger
- A release causes 5xx, auth failures, broken payments, or a failed smoke test.
- Decision owned by the on-call lead; do not wait for a full root cause.

## Pre-checks
1. Identify the last known-good release SHA and the current SHA.
2. Confirm the incident started after the deploy (compare timestamps).
3. Check whether the release included a migration. If yes, read the migration before rolling back.

## API rollback
1. Redeploy the previous API image/commit through the hosting platform.
2. If migrations are additive/idempotent, leave them in place.
3. If a migration is destructive, stop and escalate — do not roll back the app alone.
4. Verify: `curl -s https://api.trustbazar.com/healthz | jq`.

## Web rollback
1. Promote the previous deployment in the hosting platform.
2. Purge CDN cache for `app.trustbazar.com` if assets are content-hashed incorrectly.
3. Verify: open `/bn`, `/search`, and the ops login page.

## Mobile
- Mobile ships through EAS/store review. Use the `/config` `minVersion` gate to block
  a bad build instead of forcing an emergency store rollback.

## Database
- Never drop collections or restore snapshots without the on-call lead + DBA approval.
- Atlas snapshot restore is a last resort; it loses writes after the snapshot time.

## Post-rollback
- Re-run: `pnpm -C backend test`, one login/search/chat smoke.
- Record the SHA, rollback time, and the reason in the incident note.
- File a follow-up with the failing test or missing guard that allowed the release.
