# Phase 2 database foundation

This report records the initial database implementation. The [architecture report](PHASE_2_ARCHITECTURE_REPORT.md) records the subsequent JPA, MVC, security and test changes.

Spring Boot applies the approved schema through Flyway and initializes the first Super Admin. PostgreSQL verification found 14 domain tables and one Flyway metadata table. The approved 25 use cases and nine modules retain their original scope. All database work ran on a new, isolated local PostgreSQL cluster on port 55482, which was stopped after testing. The existing DilaDrive database was untouched.

## Files created or modified

| Files | Change |
|---|---|
| `docs/Data_Dictionary.md`, `docs/ERD.drawio`, `docs/USE_CASES.md`, `docs/CODEX_PROMPT.md` | Copied the matching approved specifications from the adjacent `DilaDrive_V2_Final_Database` package into their expected workspace paths. |
| `database/schema.sql` | Replaced the nine-table prototype with a standalone copy of the approved schema and seeds, including the numeric validation fix. |
| `backend/src/main/resources/db/migration/V1__domain_schema.sql` | Added versioned DDL for the extension, tables, keys, constraints, indexes and document triggers. Flyway controls the transaction. |
| `backend/src/main/resources/db/migration/V2__vehicle_categories.sql` | Added the five approved categories with unset per-kilometre rates. |
| `backend/src/main/resources/schema.sql` | Removed the prototype auto-initialization script. |
| `backend/pom.xml`, `backend/src/main/resources/application.properties` | Added Flyway and its PostgreSQL support, configured environment credentials and disabled auto-DDL, clean and automatic baselining. |
| `backend/src/main/java/com/diladrive/App.java` | Added the PostgreSQL version and dedicated development database checks and required scheduling configuration. Retired the incompatible prototype controller and default admin seed. |
| `backend/src/main/java/com/diladrive/SuperAdminBootstrap.java` | Added serialized, transactional Super Admin bootstrap using BCrypt cost 12. An email collision fails startup and preserves the existing account. |
| `database/verify_schema.ps1`, `database/test_constraints.sql`, `database/test_concurrent_reservations.ps1` | Added live catalog, database constraint and two-session concurrency tests. |
| `README.md`, `docs/PHASE_2_DATABASE_REPORT.md`, `.gitignore` | Added run instructions and this report, and excluded the local validation cluster and scratch files. |

## Migration and schema results

- PostgreSQL 18.6, Spring Boot 3.5.7 and Java 21 were used for validation. Flyway 10.20.1 applied V1 and V2 successfully to an empty database and reported version 2 on restart.
- PostgreSQL reported `btree_gist` availability and database `CREATE` privilege before migration. A separate non-superuser database owner also applied both migrations and installed `btree_gist` 1.8. V1 created seven query indexes, three partial uniqueness indexes, two GiST exclusions and two document triggers. Primary and unique constraints create their own indexes.
- V2 seeded Sedan 4, MPV 5, 10-seater Van 8, 14-seater Van 11 and 18-seater Van 15. Every `rate_per_km` was NULL. The approved extra-hour amount was RM60. The buffer has no application default and uses a required environment setting. Values in test fixtures were solely for exercising database behavior.
- The live catalog matched 155 columns and data types from the ERD, and all 155 types and nullability flags from the dictionary. The 26 direct foreign keys matched the ERD. The two additional composite keys matched the dictionary and approved SQL.

| Tables | Verified relationships |
|---|---|
| `account`, `customer`, `driver` | Customer and driver profiles share the account primary key. Customer verification references the actor account. |
| `vehicle_category`, `vehicle` | Vehicles reference their category and optionally a driver. An active vehicle requires a driver and the driver can have only one active vehicle. |
| `booking`, `assignment`, `trip` | Booking references customer, category and verifier. Assignment references booking, vehicle, driver and assigning account. Trip references its unique booking and assignment and its charge confirmer. The composite key prevents pairing a trip with an assignment from a different booking. |
| `quotation`, `purchase_order` | Quotations are revisioned per booking. Purchase orders optionally reference a quotation. The composite key keeps that quotation in the same booking. Administrative actors reference accounts. |
| `invoice`, `receipt` | One invoice per trip and one receipt per invoice. Each references its issuer. Triggers enforce amount equality at issuance and block update and deletion of issued records. |
| `notification`, `device_token` | Both reference an account. Device tokens are globally unique. |

## Executed tests

| Test | Observed result |
|---|---|
| Spring Boot startup against empty PostgreSQL | V1 and V2 applied, and the startup process exited successfully. |
| Standalone schema | `database/schema.sql` applied to a separate empty database. Its tables, columns and foreign keys passed the same catalog comparison. |
| Category seed and schema comparison | All five categories, capacities and unset prices matched. All 14 tables, 155 columns, 26 direct keys and two composite keys matched. |
| CHECK constraints | 57 named checks and four additional negative cases passed. Exercised coordinate limits, role and account status, customer verification, capacity, date windows, fare snapshots, trip proof, confirmed charge math, quotation state, payment date and device platform. Boundary coordinates were accepted and values beyond them returned `23514`. |
| Required columns, keys and uniqueness | 108 required columns rejected NULL, 26 direct foreign keys rejected invalid references, two composite keys rejected mismatched existing parents, and all 30 declared primary or unique constraints rejected duplicates through their specified conflict targets. All three partial unique indexes rejected conflicting rows. |
| Scheduling | Adjacent half-open holds succeeded. Driver and vehicle overlaps independently returned `23P01`. A failed pending hold replacement rolled back and preserved the original hold. Release allowed another booking to reserve the same interval. |
| Concurrent overlapping requests | The second PostgreSQL session blocked on the first transaction. Once the first committed, the second failed with `23P01`. Exactly one hold remained before fixture cleanup. |
| Documents | Valid invoice and full receipt succeeded. Incorrect invoice and receipt amounts were rejected, a duplicate receipt returned `23505`, and updates and deletes of issued invoices and receipts were rejected. |
| Database isolation and configuration | Spring Boot rejected an out-of-scope database name and a negative buffer before creating schema objects. |
| Super Admin bootstrap | Missing credentials and a short password failed startup. A collision with an existing Admin failed and preserved the account. A valid mixed-case email with surrounding spaces normalized on insertion. The BCrypt cost-12 hash matched the supplied password and rejected a different password. Restart without bootstrap credentials preserved the same hash and exactly one active Super Admin. |
| Migration permissions | A non-superuser database owner with `CREATE` privilege installed `btree_gist` and recorded both migration versions successfully in Flyway history. |
| Maven | `mvn clean package` compiled and built the executable JAR. The Maven test lifecycle ran and reported zero Java test classes. SQL and startup checks were executed separately. |

## Issues and fixes

- The requested workspace docs were absent and its two SQL files implemented the older prototype. The adjacent final package matched all three scope counts. Its ERD depicts the 26 direct links. The approved SQL and dictionary also define the two composite booking-ownership keys.
- PostgreSQL sorts numeric `NaN` above ordinary numbers, so a positive or nonnegative check alone could accept it. The migration and standalone SQL now reject it for distance and monetary fields. The suite verified the category-rate case.
- Flyway 10.20.1 emitted a compatibility warning because its latest tested PostgreSQL version is 17. Migration and validation succeeded on 18.6. Confirm supported Flyway and PostgreSQL versions before standardizing deployment.
- PostgreSQL's Windows `pg_ctl` could not start the isolated cluster under the sandbox token. Direct `postgres.exe` startup on loopback succeeded. Maven's cached artifacts used two repository IDs. A temporary offline settings profile resolved both caches and the executable build succeeded.

## Backend service contracts and remaining work

The database rejects invalid rows and conflicting reservations. The JDBC bootstrap is the only implemented application write in this phase. The following service contracts describe where transaction, authorization or external evidence is still required.

| Area | Required service behavior |
|---|---|
| Accounts and ownership | Normalize email before writes, hash credentials, enforce active actor roles and record ownership, link profiles only to matching roles, and verify customers before booking. Super Admin inherits Admin permissions. Authorize private file uploads and downloads. |
| Vehicle selection and pricing | Lock the relevant records and validate active driver and vehicle, matching pair, category and passenger capacity, luggage points as small + 2 × medium + 3 × large, and licence/roadtax validity on the service date. Select the smallest suitable available vehicle. Block booking until the category rate is configured. Use trusted road distance rounded to two decimals and route duration, snapshot the approved rates and configured buffer, and allow flight details only for airport-related bookings. |
| Holds, confirmation and reassignment | Create or replace pending holds in the same transaction as booking changes. Release on cancellation or rejection and keep holds indefinitely while pending. Confirmation verifies required quotation or PO, then updates booking and assignment and creates the trip atomically. Use consistent lock order such as booking first, then affected drivers and vehicles in sorted ID order, with dependent rows updated inside the same transaction. Translate `23P01` and relevant `23505` errors into a conflict. Reassign normally at least 120 minutes before pickup, require an emergency reason inside the cutoff, and block at or after scheduled or actual pickup. Keep assignment history and update the trip's assignment atomically. |
| Trips and charges | Enforce authorized sequential milestones and chronological timestamps. Validate one private proof upload by the current driver before completion. Synchronize trip, assignment and booking statuses. Confirm actual toll and parking plus integer extra minutes at RM1 per minute. Lock the trip for both charge changes and invoice issuance and reject charge changes after invoicing. |
| Documents | Restrict external PO recording and the PO requirement to corporate bookings. Support optional quotation for both customer types and reconcile any approved quotation with the fare before confirmation. Preserve issued quotation content and snapshots while permitting authorized lifecycle responses. Require an administrator to attest to full external payment before issuing the one receipt. The database enforces invoice and receipt equality and immutability. |
| Notifications and delivery | Persist notifications in the business transaction. Deliver FCM after commit, handle delivery failure separately, and revoke tokens on logout. |

The database can accept a direct-SQL corporate-only PO violation or a booking with a supplied rate snapshot while its category rate is NULL. The fixtures exercised both behaviors to locate the enforcement boundary. Reassignment cutoff, authorization, proof upload validation, booking eligibility and other service-level rules require tests once their services exist. Approved API workflows and frontend integration remain subsequent work.

## Run instructions

Follow [the workspace README](../README.md) to create a separate development database, set credentials and the approved buffer, package the backend, apply migrations and execute the verification scripts. Use the packaged application's database-only mode for this phase.
