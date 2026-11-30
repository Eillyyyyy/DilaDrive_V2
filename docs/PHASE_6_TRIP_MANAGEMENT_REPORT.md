# Phase 6 Trip Management

Phase 6 extends the Trip that Phase 5 creates during booking approval. Before this phase, Trip persisted assignments, milestones, proof and final charge fields, but offered no Trip API. The implementation uses the same 14 domain tables and the [package-by-layer MVC structure](MVC_REFACTORING_REPORT.md). The source checkpoint is `.phase2-local/phase6-before.zip` with SHA-256 `3666C3EC48BB4D6F509E6AEC639CEAC7383D58B6DA5DDCA8440CF9568523B685`.

## UC015 Trip views

Admins and Super Admins can list and inspect trips and see assignment history in detail. Customers see only trips for their bookings, including the current Driver name and vehicle, route addresses, scheduled pickup, status, milestones, estimated fare and confirmed final fare. Drivers see trips linked to their current assignment, including completed history, customer contact, passengers, luggage and operational notes. Reassignment immediately removes the previous Driver's access. API payloads exclude account credentials, IC numbers, private paths and storage keys.

## UC016 Milestones

The current active Driver records the next state in the sequence `ASSIGNED → ON_THE_WAY → ARRIVED_PICKUP → PICKED_UP → ARRIVED_DESTINATION → COMPLETED`. The server supplies chronological timestamps. Duplicate, skipped, backward and post-completion transitions return 409. At `ON_THE_WAY` Booking becomes `IN_PROGRESS`. At `COMPLETED` Booking and the current Assignment also become `COMPLETED`, and the assignment history is retained. Milestone notifications are stored in the same transaction for the Customer's in-app inbox. Their read timestamp starts unset, and their navigation target points to the Trip.

Driver writes lock Booking first, then Driver account, Vehicle and Trip. Phase 5 reassignment uses the same Booking lock, and milestones recheck the current assignment. Resources attached to an unfinished trip past the reserved end are blocked for new holds and assignments. The Driver also cannot start an already confirmed later trip while another unfinished overrun still uses the same resource. Early completion preserves the original buffered window as an application-level availability check. Late completion clears the overrun block. Existing reservations are retained. Dispatch escalation and remediation of later reservations affected by overruns require a separate policy.

## UC017 Proof of Service

The current Driver can add or replace one proof image after `ARRIVED_DESTINATION` and before completion. The existing private storage validates JPEG and PNG content, MIME, extension, size and dimensions and generates an opaque reference. The backend rereads and decodes the saved file for completion. Missing or corrupt proof is a 409. Only the authorized Driver and administrators can retrieve the image, using private no-store responses. Customers have no approved proof retrieval policy.

Database rollback triggers compensation for the new file. The old file is retained until commit and deleted afterward. This is coordinated compensation across PostgreSQL and local storage. An abrupt process crash or failed filesystem cleanup can leave an orphan file for operational cleanup.

## Final charges

An Admin or Super Admin can preview and confirm charges for a completed trip. Base fare comes from the persisted booking estimate. Toll and parking are supplied explicitly and rounded to two decimals with HALF_UP. The Admin also enters the chargeable extra minutes. The server multiplies them by the booked RM60/hour rate prorated at RM1/minute, then adds the rounded amounts. The scheduling buffer and measured duration do not add charges automatically. Explicit entry of chargeable minutes is the operational policy used here. Any different policy needs business approval.

Preview computes a breakdown without writing. Confirmation locks Booking then Trip, saves the breakdown and Admin identity and timestamp, and notifies the customer in the same transaction. A second confirmation returns 409. The schema can store changed values before invoicing, but this API treats confirmation as final because no correction workflow is approved. An existing invoice returns a specific 409 and its financial snapshot remains protected. This phase creates no invoice.

## REST contract

All routes use the existing bearer JWT. Dates in filters are inclusive Kuala Lumpur calendar dates. Pagination starts at page 0 with size 20 by default and 100 maximum.

| Method and route | Input and result |
|---|---|
| `GET /api/trips` | `status`, `from`, `to`, `reference`, `page`, `size`. Drivers can additionally select `scope=TODAY`, `UPCOMING`, `ACTIVE` or `COMPLETED`. Dates apply to scheduled pickup. `ACTIVE` includes unfinished assigned trips, and `UPCOMING` further requires a future pickup. Returns `items`, `page`, `size` and `total`. |
| `GET /api/trips/{id}` | Role-scoped detail. Admin detail includes assignment history. |
| `PATCH /api/trips/{id}/status` | Driver sends `{"status":"ON_THE_WAY"}`. The 200 Trip DTO contains server timestamps in `milestones`. |
| `PUT /api/trips/{id}/proof` | Driver sends an `image` part in a multipart request. The 200 Trip DTO shows `proofAvailable: true`. |
| `GET /api/trips/{id}/proof` | Authorized raw image response. Use `?download=true` for an attachment. |
| `POST /api/trips/{id}/charges/preview` | Admin-only calculation for a completed Trip. Supply `tollFee`, `parkingFee` and `extraMinutes`. |
| `POST /api/trips/{id}/charges/confirm` | Admin-only. Uses the same input and returns the saved breakdown with `confirmedBy` and `confirmedAt`. |

Validation failures return 400, unauthenticated requests 401, denied roles 403, inaccessible details and unavailable files 404, state conflicts 409, oversized images 413 and unsupported request media types 415. Invalid image content in a supported multipart request returns 400.

Excerpt of a Trip response after the first milestone.

```json
{
  "id":"<trip UUID>",
  "bookingReference":"<booking reference>",
  "status":"ON_THE_WAY",
  "milestones":{"onTheWayAt":"2035-01-01T08:00:05+08:00","arrivedPickupAt":null},
  "estimatedFare":0.12,
  "finalFare":null
}
```

Example preview input and result with a synthetic test base fare.

```json
{"tollFee":0.125,"parkingFee":0.235,"extraMinutes":3}
```

```json
{"baseFare":0.12,"tollFee":0.13,"parkingFee":0.24,"extraMinutes":3,"extraHourRate":60.00,"extraCharge":3.00,"finalFare":3.49,"confirmedBy":null,"confirmedAt":null}
```

An Admin detail can display the confirmed breakdown. Customers see the confirmed total for their own trips. The backend calculates totals from the three accepted fields.

## Implementation inventory

- Added `controller/TripController.java`, `service/TripService.java`, `dto/TripInput.java`, `dto/TripView.java` and `mapper/TripMapper.java`.
- Extended `model/Trip.java`, `model/Booking.java`, `model/Assignment.java`, `repository/TripRepository.java` and `repository/AssignmentRepository.java`. Updated `repository/ResourceAvailabilityRepository.java` and `service/ReservationResources.java` for unfinished overruns and buffered completed windows.
- Reused the private storage and response helpers. Updated `storage/LocalPrivateFiles.java`, `exception/FileProblem.java` and `exception/ApiExceptionHandler.java` for decode-on-read and oversized image handling.
- Extended `Phase5IntegrationTest.java` to reuse the approved-booking fixture, deterministic routing and clock, PostgreSQL and a dedicated private test directory.

## Staged verification

| Stage | Result | Coverage |
|---|---:|---|
| UC015 | IMPLEMENTED AND TESTED · 1 passed | Role-scoped detail and history, unauthorized access, filters and sensitive data exclusion. |
| UC016 | IMPLEMENTED AND TESTED · 3 passed | Server timestamps, sequence, synchronization, invalid and duplicate transitions, overrun handling, notification rollback and reassignment races including passenger pickup. |
| UC017 | IMPLEMENTED AND TESTED · 2 passed | Real multipart images, invalid and oversized uploads, access rules, replacement, rollback cleanup, missing and corrupt files, completion and concurrency. |
| Charge support | IMPLEMENTED AND TESTED · 1 passed | Snapshot fare, zero and prorated extra minutes, rounding, request validation, Admin confirmation, invoice protection and persistence. |

## Full regression and packaged HTTP verification

- `mvn -f backend/pom.xml clean package` succeeded with 69 tests, zero failures, zero errors and zero skips. This includes the 62 pre-change tests and seven new Phase 6 tests. Flyway applied both existing migrations to a fresh PostgreSQL database and Hibernate schema validation succeeded.
- The packaged executable passed a real HTTP workflow on a separate PostgreSQL database. Starting with a seeded booking and held assignment, Admin approval created the trip. The driver found it on the dashboard, recorded the milestones, received HTTP 409 when attempting completion without proof, and uploaded a PNG by multipart before completing the trip. Admin retrieved the proof and the customer received HTTP 403. Admin previewed and confirmed the charges, and the customer saw the confirmed test fare of RM 4.87. PostgreSQL had all three statuses at `COMPLETED`, the matching fare and six customer trip notifications. The proof file existed in private storage.
- `database/verify_schema.ps1` verified 14 domain tables, all 155 ERD and Data Dictionary columns, 26 direct foreign keys and two additional composite foreign keys.
- `database/test_constraints.sql` verified 57 CHECK constraints and four additional CHECK cases, 26 direct foreign keys, 30 primary-key and unique constraints and 108 required columns. Reservation and document guards, partial uniqueness and composite-key cases also passed.
- `database/test_concurrent_reservations.ps1` verified that a conflicting session waited for the first transaction to commit and then failed with PostgreSQL SQLSTATE `23P01`. One hold remained.

## Setup and remaining decisions

Use the [existing setup](../README.md) and its JWT, database and scheduling buffer settings. Configure `DILADRIVE_PRIVATE_FILES_DIR` to a writable private directory outside public web roots. For isolated PostgreSQL integration tests, set `DILADRIVE_RUN_DB_TESTS=true` and use a separate proof directory.

```powershell
mvn -f backend/pom.xml clean package
java -jar backend/target/diladrive-api-2.0.0.jar
```

Live routing still requires approval and integration. Phase 6 works on trips with persisted booking and assignment data. Dispatch escalation for overruns, any pre-invoice charge correction, and customer proof access remain open decisions. The next planned phase is Quotation and Business Documents, pending approval.
