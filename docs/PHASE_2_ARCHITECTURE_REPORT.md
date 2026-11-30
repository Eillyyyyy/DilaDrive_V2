# Phase 2 MVC architecture foundation

Phase 2 mapped the 14 approved tables with Spring Data JPA and Hibernate and established shared web and security infrastructure. The approved scope remains 25 use cases across nine modules. This report records the foundation work.

## Current package structure

All future backend work uses Spring MVC and package-by-layer organization. The [MVC refactoring report](MVC_REFACTORING_REPORT.md) has the current package tree and architecture diagram. The file paths below record the locations used during Phase 2.

## Files created or modified

| Files | Change |
|---|---|
| `backend/pom.xml` | Added Spring Data JPA, Bean Validation, Spring Security, JJWT and the Spring Boot test starter. Retained Spring Boot 3.5.7. |
| `backend/src/main/resources/application.properties` | Set Hibernate to `validate`, disabled Open Session in View, set UTC JDBC conversion and configured Problem Details and environment-based JWT settings. |
| `backend/src/main/java/com/diladrive/App.java` | Kept the application entry point and disabled generated default users. Moved migration and bootstrap wiring into `config`. |
| `config/DatabaseConfiguration.java`, `config/BootstrapConfiguration.java` | Moved the isolated-database guard and application runner into configuration. Registered BCrypt as a shared password encoder. |
| `account/repository/AccountRepository.java`, `account/repository/SuperAdminBootstrapRepository.java`, `account/service/SuperAdminBootstrapService.java` | Added a JPA role lookup and split the earlier bootstrap into a transactional service and repository. The repository retains explicit PostgreSQL locking and collision handling. Removed the old root `SuperAdminBootstrap.java`. |
| `account/entity`, `vehicle/entity`, `booking/entity`, `assignment/entity`, `trip/entity`, `quotation/entity`, `document/entity`, `notification/entity`, `pricing/entity`, `common/persistence/UuidEntity.java` | Added the 14 table mappings listed above and a reusable UUID identity mapping. |
| `auth/ActiveAccountService.java`, `security/JwtVerifier.java`, `security/JwtAuthenticationFilter.java`, `security/WebSecurityConfiguration.java`, `common/web/ApiExceptionHandler.java` | Added bearer authentication, server-side active account and role checks, Super Admin inheritance, method authorization and centralized validation, conflict and security error responses. |
| `backend/src/test/java/com/diladrive/FoundationIntegrationTest.java`, `account/service/SuperAdminBootstrapServiceTest.java`, `security/JwtVerifierTest.java` under the test source tree | Added JUnit unit tests and Spring Boot integration tests with real PostgreSQL and MockMvc. The MVC probe is test code. |
| `README.md`, `docs/PHASE_2_DATABASE_REPORT.md`, `docs/PHASE_2_ARCHITECTURE_REPORT.md` | Updated setup and verification instructions and recorded the architecture and results. |

## Migration and security decisions

The two SQL migrations and standalone schema retain their existing definitions. Flyway runs before Hibernate, with clean and baselining disabled. Hibernate uses schema validation. The Super Admin runner runs after application context initialization, locks account writes in a transaction, normalizes the email, hashes the credential and refuses to promote an existing account with the same email.

The servlet application requires an external Base64-encoded JWT signing key. The verifier accepts signed HS256 tokens with the configured issuer, audience, expiry and canonical account UUID. Every authenticated request resolves the active account's current role from PostgreSQL. An account's Super Admin role confers both Super Admin and Admin authorities. API errors use Problem Details and database conflicts map to HTTP 409 without disclosing stored values or SQL.

## Executed tests

The executable JAR built successfully with Java 21 and Spring Boot 3.5.7. Maven ran **15 tests with zero failures, errors or skips**, including integration tests against a freshly provisioned PostgreSQL 18.6 database in an isolated cluster on port 55483. The cluster was stopped after verification.

| Test group | Observed result |
|---|---|
| Super Admin bootstrap unit tests | Four passed. Covered normalization, encoded-only persistence after locking, idempotence, missing or invalid credentials and email collision. |
| JWT verifier unit tests | Six passed. Covered signature, algorithm and compression policy, issuer, audience, expiry, account UUID and signing key validation. |
| PostgreSQL and MVC integration tests | Five passed. Flyway applied V1 and V2, Hibernate initialized with 14 entity mappings, JPA read the five vehicle categories with unset pricing, and bootstrap was idempotent. MockMvc verified 401 for absent, invalid and inactive bearer credentials, 403 for ownership violations, 200 for allowed owner and Super Admin access, 400 for invalid request DTOs and 409 for a reservation conflict response. |
| Database regression scripts | The live catalog matched 14 tables, 155 columns, 26 direct foreign keys and two composite foreign keys. The SQL suite passed 57 checks, four additional check cases, 30 primary and unique constraints and 108 required columns, along with the foreign key, document and reservation cases. An overlapping hold in a second session blocked, then returned `23P01`. |
| Packaged database-only restart | Started without bootstrap credentials on the migrated database. Flyway reported the schema up to date and Hibernate initialized successfully. |
| Schema drift check | Renamed a column in a separate disposable validation database. The packaged application refused startup with Hibernate's missing-column error. The test confirmed the column stayed renamed until the test restored it. |

The first test run exposed a JJWT parser configuration issue. JJWT rejected an empty algorithm registry when applying the allowlist. The verifier now checks the permitted algorithm and compression status in its key locator. The next complete run passed. Maven Central downloads required the Windows trust store in this environment. Flyway 10.20.1 again warned that PostgreSQL 18 is newer than its tested range, and both migrations succeeded.

## Remaining work

Account Management is the next phase. Implement its controller, request and response DTOs, mappers, account and profile transactions, ownership and role policies, and token issuance and lifecycle. Then implement the remaining modules in phases using the [approved use cases](USE_CASES.md) and the [database service contracts](PHASE_2_DATABASE_REPORT.md). Those contracts cover booking holds and vehicle capacity, reassignment restrictions, pricing snapshots, trip proof, invoice and receipt generation, and notification delivery after commit.

Follow the [README](../README.md) for database-only startup, servlet configuration and test commands.
