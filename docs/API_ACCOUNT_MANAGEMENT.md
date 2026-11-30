# Account Management API

Base path `/api/accounts`. Send JSON for requests with a body. All routes require an active account and a bearer token except public customer registration. Refer to the [role matrix](ACCOUNT_ROLE_PERMISSION_MATRIX.md) and the [Authentication API](API_AUTHENTICATION.md).

## UC001 Create Account

`POST /api/accounts/register` registers an individual or corporate customer.

```json
{
  "identity": {
    "email": "customer@example.test",
    "password": "<choose a password>",
    "fullName": "Customer Name",
    "phone": "0123456789"
  },
  "customer": {
    "type": "INDIVIDUAL"
  }
}
```

A corporate customer supplies `type: "CORPORATE"`, `companyName`, `companyAddress` and `contactPerson`. `companyRegNo` is optional. A new customer starts as `ACTIVE` with `PENDING` verification.

`POST /api/accounts` creates a staff account. Send the same `identity` object and set `role` to `DRIVER` or `ADMIN` as allowed by the role matrix. A driver additionally requires this `driver` object.

```json
{
  "icNumber": "<unique identity number>",
  "icImageKey": "private/drivers/ic.jpg",
  "licenceNumber": "<licence number>",
  "licenceImageKey": "private/drivers/licence.jpg",
  "licenceExpiryDate": "2030-12-31"
}
```

Passwords use the bootstrap credential policy of at least 12 characters and up to 72 UTF-8 bytes. Emails are normalized before persistence. On success, the API returns 201, the account summary and its `Location`. A duplicate normalized email or driver identity number returns 409. A failed profile write rolls back account creation.

## UC002 View Account

- `GET /api/accounts/me` returns the caller's account and profile.
- `GET /api/accounts/{id}` returns an account and profile to the owner or an administrator.
- `GET /api/accounts?page=0&size=20` returns administrator-only summaries as `items`, `page`, `size` and `total`. Size is 1–100. Results are ordered by most recent creation date with UUID as a tie-breaker.

The detail response contains `account`, `customer` and `driver`. The account summary contains `id`, `email`, `fullName`, `phone`, `role`, `status` and `createdAt`. The customer profile contains company and verification fields. The driver profile contains the licence number and expiry date. Password hashes, identity numbers and private document keys are excluded. A profile for a different role is null.

## UC003 Update Account

Use `PATCH /api/accounts/me` for self-service or `PATCH /api/accounts/{id}` for an authorized account update.

- Supply `fullName` or `phone` to change either field. Omit a field or send null to retain it. Send an empty phone to clear it.
- For a customer, an optional `customer` object replaces the company fields `companyName`, `companyRegNo`, `companyAddress` and `contactPerson`. Corporate requirements still apply.
- For a driver, an optional `driver` object replaces the licence details using `licenceNumber`, `licenceImageKey` and `licenceExpiryDate`.

Success returns HTTP 200 and the updated account detail. Email, password, identity number, account role and status, customer type and verification fields have no write path through this operation.

## UC004 Verify Account

`POST /api/accounts/{id}/verification` records an administrative decision on a pending customer. Acceptable payloads are `{"decision":"VERIFIED"}` and `{"decision":"REJECTED","reason":"<reason>"}`. A rejection needs a nonblank reason. The response is HTTP 200 with customer verification status, verifier UUID, decision time and rejection reason as applicable. The in-app notification is saved in the same database transaction. A decided customer returns 409 on another decision.

## Errors

| HTTP status | Meaning |
|---|---|
| 400 | Invalid payload, profile or verification decision. |
| 401 | Missing or invalid credentials or inactive caller. |
| 403 | The caller lacks the required role or ownership. |
| 404 | The caller has permission to look up the resource and it is missing. |
| 409 | Duplicate identity or an account verification decision already exists. |
