# Runbook — Data-deletion request

## Trigger
- User requests account deletion in-app, or contacts support.
- Legal/privacy request that needs a recorded outcome.

## In-app flow (preferred)
1. User requests deletion from account settings and confirms with an OTP.
2. Account enters a 14-day grace period (`users.deletedAt` set).
3. Listings are delisted and threads archived immediately.
4. Login is blocked during the grace period; the user can cancel before it ends.
5. After the grace period, the scheduled deletion job purges/anonymises data.

## Manual / support request
1. Verify identity: ask the user to complete the in-app flow or an OTP challenge.
2. Do not delete on the basis of an unverified email/phone message.
3. If the in-app flow is unavailable, record the request, verify identity, then
   use the ops tooling. Every manual action must land in `auditEvents`.

## What is deleted vs retained
- Deleted/anonymised: profile fields, media objects, favourites, saved searches,
  active listings, chat content where no legal hold applies.
- Retained for legal/financial obligations: payment receipts, audit events,
  KYC records until their retention window expires (approved 3 years, rejected 90 days).
- Never delete audit events or tamper with the hash chain.

## Verification
- User cannot log in after the grace period.
- Search/chat/listing endpoints no longer expose the account.
- Retention exceptions are documented in the request record.

## Evidence
- Request id, identity-verification method, operator, timestamps, collections touched,
  and the retention exception list.
