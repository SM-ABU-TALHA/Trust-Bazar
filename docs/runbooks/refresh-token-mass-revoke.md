# Runbook — Refresh-token mass revoke

## Trigger
- Suspected token theft, leaked refresh cookie, or a compromised device fleet.
- Security incident where sessions must be invalidated immediately.

## How sessions work
- `users.sessions[]` holds up to 3 sessions (`id`, `deviceIdHash`, `refreshTokenHash`, expiry).
- Access JWTs are 15 minutes; revoking a session stops refresh and Socket.IO handshakes.
- Refresh tokens are stored hashed; deleting the session is sufficient.

## Single user revoke
```js
// mongosh (app cluster)
db.users.updateOne(
  { _id: ObjectId("<userId>") },
  { $set: { sessions: [] } }
)
```
Ask the user to log in again. Audit the action through the ops console/`auditEvents`.

## All users revoke (security incident)
```js
db.users.updateMany({}, { $set: { sessions: [] } })
```
1. Announce a forced re-login window.
2. Run the update during low traffic.
3. Rotate `JWT_REFRESH_SECRET` and `JWT_ACCESS_SECRET` if the signing keys leaked.
4. Restart the API so new tokens are signed with the rotated keys.
5. Watch login error rates; OTP SMS cost will spike.
6. Capture counts before/after: `db.users.countDocuments({ 'sessions.0': { $exists: true } })`.

## Verification
- An old access token reaches expiry within 15 minutes; refresh returns `401 token_revoked`.
- Socket.IO handshakes with old sessions fail with `unauthenticated`.
- New login works and writes one session.

## Evidence
- Operator, timestamp, reason, number of users affected, key rotation confirmation.
