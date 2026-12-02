# Runbook — Payment dispute / reconciliation

## Trigger
- Buyer reports a charge without a boost/receipt.
- Vendor webhook missed, duplicated, or marked success then failed.
- Ops reconciliation shows a mismatch.

## Sources of truth
- `payments` — state, amount, creditApplied, gateway refs.
- `webhookEvents` — raw archived events, idempotent by event id.
- `credits` — goodwill/refund grants with expiry.
- `auditEvents` — operator actions.

## First 15 minutes
1. Find the payment by buyer or gateway trx id:
   `db.payments.find({ $or: [{ gatewayRef: "<trxId>" }, { userId: ObjectId("<userId>") }] })`
2. Check archived events: `db.webhookEvents.find({ gateway: "bkash", ... }).sort({ receivedAt: -1 })`.
3. Confirm the webhook signature status; invalid signatures are archived but never applied.
4. If the payment succeeded but the boost is inactive, check `listings.boost` and `boostPackages`.

## Resolution
- Missing webhook: ask the vendor for the settlement row, then re-deliver the signed
  webhook. The handler is idempotent; a replay must not double-apply.
- Duplicate success: state should already be terminal; do not create a second boost.
- Refund: issue a credit grant through the ops flow, with a reason and audit entry.
- Chargeback/dispute: record the case, preserve webhook evidence, do not delete records.

## Escalation
- Gateway account manager for missing settlement or signature-key issues.
- Finance for refunds above the operator limit.

## Verification
- Payment state matches the gateway, boost active/expired correctly, receipt PDF renders.
- Buyer receives exactly one notification.
- Reconciliation job returns zero unexplained rows for the lookback window.
