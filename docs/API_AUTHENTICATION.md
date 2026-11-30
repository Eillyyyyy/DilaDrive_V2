# Authentication API

Base path `/api/auth`. All examples use JSON. Use HTTPS when deployed. Provide the signing key and database credentials through environment configuration.

## Login

`POST /api/auth/login` is public. Send `email` and `password`.

```json
{
  "email": "customer@example.test",
  "password": "<account password>"
}
```

A successful response is HTTP 200 with `Cache-Control: no-store`.

```json
{
  "accessToken": "<signed JWT>",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "accountId": "<account UUID>",
  "role": "CUSTOMER"
}
```

Send `Authorization: Bearer <accessToken>` on authenticated requests. Login normalizes the email. Invalid credentials and inactive accounts return 401. Missing or invalid fields return 400. Customer verification and account activity are separate states. An active customer can log in to access their account while their verification is pending or rejected. Booking eligibility will require verification.

Tokens are HS256 signed and include issuer, audience, subject, issued-at, expiry and a unique session ID. The account's role and activity are looked up in PostgreSQL on each authenticated request. `DILADRIVE_JWT_LIFETIME` accepts an ISO-8601 duration and defaults to `PT15M`. The existing issuer and audience environment settings apply to issuance and verification.

## Logout

`POST /api/auth/logout` requires the currently issued bearer token. The optional JSON field `deviceToken` identifies the device registration to revoke.

```json
{
  "deviceToken": "<current installation's registered FCM token>"
}
```

HTTP 204 means the bearer token was invalidated on the running server. If a device token was supplied, only the matching token owned by the caller is revoked. To log out without changing a device registration, omit the body and content type or send an empty JSON object with `Content-Type: application/json`. The client should discard the token locally. Reuse of a revoked token returns 401 on the same server process. Separate logins issue separate tokens.

Revocations are held in memory until expiry and are local to a server process. A restart or another replica can accept a previously logged-out token until it expires. Shared durable revocation and refresh-token handling are outside this phase.
