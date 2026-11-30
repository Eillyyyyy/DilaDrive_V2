# Phase 3 Authentication and Account Management

This report records source paths at the time of this phase. Use the [current package-by-layer architecture](MVC_REFACTORING_REPORT.md) for future backend work.

Phase 3 implements login, logout, JWT issuance and UC001–UC004 in the existing Spring MVC backend. Flyway migrations, Hibernate schema validation and the approved 14 tables were reused. The 25 use cases and nine modules remain in scope. The existing DilaDrive project and database were untouched.

## Implementation

| Stage | Delivered |
|---|---|
| Authentication | Normalized email and BCrypt credential checks, HS256 access tokens, live account status and role checks, process-local JWT revocation, and ownership-scoped FCM token revocation when supplied to logout. |
| UC001 Create Account | Public individual and corporate customer self-registration and authorized staff creation. Account and role-specific profile writes are transactional. Customer verification starts pending. The secure Super Admin bootstrap is retained. |
| UC002 View Account | Owner or administrator details and administrator-only paged account summaries. Responses omit password hashes, identity numbers and private file keys. |
| UC003 Update Account | Owner and authorized administrator profile edits. The service locks the target account and preserves role, lifecycle and verification fields. Corporate requirements and private driver document-key validation remain enforced. |
| UC004 Verify Account | Administrator approval or rejection of a pending customer, including the verifier ID, timestamp and required rejection reason. The service serializes decisions and persists the in-app notification in the same transaction. |

The approved actor list specifies the roles participating in each use case. It leaves staff creation targets, profile edit fields and repeat decisions open. Phase 3 uses the documented permission matrix, limits staff creation to driver creation by administrators and Admin creation by Super Admin, and treats a completed verification as final for this API. Account activity and customer verification remain independent, so pending and rejected customers can sign in to view their status. Booking eligibility still requires verified customers when Booking is implemented.

## Files changed

| Area | Files |
|---|---|
| Authentication | Added `auth/AuthController.java`, `AuthService.java`, `DeviceLogoutRepository.java`, `LoginRequest.java` and `TokenResponse.java`. Updated `security/JwtVerifier.java`, `JwtAuthenticationFilter.java` and `WebSecurityConfiguration.java`, and added `RevokedTokens.java`. |
| Account | Added `account/controller/AccountController.java` and `AccountExceptionHandler.java`, DTOs under `account/dto`, `account/mapper/AccountMapper.java`, repositories for Customer and Driver, `AccountEmail.java`, and the service, rules and exceptions in `account/service`. Updated the Account, Customer and Driver JPA entities and AccountRepository. |
| Notification | Updated the existing Notification entity and added `notification/repository/NotificationRepository.java` for the verification transaction. |
| Configuration | Updated `application.properties` with JWT lifetime and suppressed the Hibernate SQL exception logger that included duplicate identity values. HTTP conflicts retain the existing sanitized Problem Details response. |
| Tests | Added `Phase3IntegrationTest.java`, `AccountRulesTest.java` and `RevokedTokensTest.java`. Existing JWT, bootstrap and foundation tests remain in the full suite. |
| Documentation | Updated `README.md` and added this report, `API_AUTHENTICATION.md`, `API_ACCOUNT_MANAGEMENT.md` and `ACCOUNT_ROLE_PERMISSION_MATRIX.md`. |

## Executed tests by stage

Each stage ran selected unit tests and MockMvc integration tests against an isolated PostgreSQL 18.6 cluster on port 55484. Counts are per run and include selected regression tests from earlier stages.

| Stage | Result | Evidence |
|---|---|---|
| Authentication | 9 passed | JWT and revocation unit tests plus login, current account activity, logout replay rejection and owner-scoped device revocation. |
| UC001 | 6 passed | Staff role rules, corporate and private-key validation, normalized unique email, persisted BCrypt hash and transactional rollback on duplicate driver identity. |
| UC002 | 8 passed | Customer self-view, administrative detail and pagination, forbidden cross-account access, missing resource and rejected out-of-range pagination. |
| UC003 | 10 passed | Customer profile and contact persistence, invalid corporate update leaving persisted values unchanged, and ownership and staff update protections. |
| UC004 | 13 passed | Mandatory rejection reason, denied customer decision, persisted verification metadata and notification, repeated decision conflict, and concurrent requests producing one decision and one notification. |

The final `mvn clean package` run used a fresh database and passed **31 tests** with zero failures, errors or skips. Flyway applied V1 and V2 before Hibernate initialized. The run also confirmed a driver can update their own licence without exposing the private keys, and forced a notification insert failure to verify the customer decision rolled back to `PENDING`.

The packaged JAR passed a loopback HTTP smoke test for customer registration, customer and admin login, self-view, update, approval, logout and rejection of the logged-out bearer token. A separate PostgreSQL query confirmed the changed name, verified status and one notification. The initial PowerShell request to log out used its default form content type and received 415. The rerun used an empty JSON object and passed. The live schema check matched 14 domain tables, 155 columns, 26 direct foreign keys and two composite foreign keys. The isolated cluster was stopped after verification.

## Remaining issues and limitations

- JWT revocation is process-local. A token rejected after logout can be accepted by a different replica or after restart until expiry. Shared durable revocation and refresh tokens require a separate design. The five business stages introduce no database tables or migrations.
- The API handles private file keys supplied by the client. Upload, object verification and private download delivery are still pending. The API does not return stored private keys.
- Verification stores notifications in PostgreSQL. Firebase delivery and the notification inbox endpoint remain future work. Reverification, account lifecycle changes, credential changes and recovery have no approved workflow in this phase.
- Frontend clients were left untouched. Vehicle and Pricing Management await approval.

See the [README](../README.md) for setup, testing and startup, and the [Authentication API](API_AUTHENTICATION.md), [Account Management API](API_ACCOUNT_MANAGEMENT.md) and [role matrix](ACCOUNT_ROLE_PERMISSION_MATRIX.md) for contracts.
