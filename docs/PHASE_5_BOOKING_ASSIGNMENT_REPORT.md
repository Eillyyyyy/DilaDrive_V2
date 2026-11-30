# Phase 5 booking and assignment management

The resumed implementation follows the [current package-by-layer architecture](MVC_REFACTORING_REPORT.md).

Phase 5 uses the existing Spring MVC, Spring Data JPA, security, PostgreSQL and Flyway foundation. Booking and Assignment are existing business modules. The blueprint retains 14 domain tables, 25 approved use cases and nine modules. The workflow creates the initial Trip record during confirmation. Trip milestones, proof uploads, document management and push delivery remain outside this phase.

## Resume audit and use-case status

The checkpoint was created before changes at `.phase2-local/phase5-resume-checkpoint.zip`. Its SHA-256 is `772CB33F79EC916CCB16527274C6419926451611E16CAA5D3E93969E22E2A467`. The existing controllers, repositories, transactions, fixtures and APIs were preserved. The audit found one scheduling edge case. A pickup could pass during route calculation or while a write waited on resource locks. The service now rechecks the server clock before returning an estimate or committing a new or replacement hold. A newly elapsed slot returns 409 and leaves existing booking, assignment and notification records intact. A separate added test covers the missing reassignment-versus-vehicle-deactivation race.

| Use case | Status | Remaining dependency |
|---|---|---|
| UC008 Create Booking | IMPLEMENTED AND TESTED with deterministic routing | Live routing is BLOCKED. Production estimates and new reservations require an approved provider. |
| UC009 View Booking | IMPLEMENTED AND TESTED | Current list, detail and Admin date-range API are available. |
| UC010 Update Booking | IMPLEMENTED AND TESTED with deterministic routing | Live routing is BLOCKED, and updates that affect recorded documents require their future revision workflow. |
| UC011 Cancel Booking | IMPLEMENTED AND TESTED | Current pending bookings can be cancelled without recalculating routes. |
| UC012 Verify Booking | IMPLEMENTED AND TESTED | Document-dependent approvals require qualifying persisted records. Their authoring APIs are pending. |
| UC013 Assign Driver and Vehicle | IMPLEMENTED AND TESTED | Runs atomically with approval using the persisted route. |
| UC014 Reassign Trip | IMPLEMENTED AND TESTED | Uses the existing reservation window. Trip milestone management is pending. |

## MVC packages and files

| Area | Changes |
|---|---|
| Booking | `controller/BookingController.java`, DTOs `BookingInput`, `BookingView` and `BookingPage`, `mapper/BookingMapper.java`, `service/BookingService.java` and its policy and notification collaborators, `BookingRepository`, `BookingDocumentRepository` and the `Booking` model. |
| Assignment | `controller/AssignmentController.java`, DTOs `AssignmentInput` and `AssignmentView`, services `AssignmentService`, `ReservationResources` and `ReassignmentPolicy`, repositories `AssignmentRepository` and `ResourceAvailabilityRepository` and the `Assignment` model. Both controllers reuse the Booking mapper. |
| Trip and shared code | `repository/TripRepository.java`, the `Trip` model, existing account and category repositories, `Notification` and centralized Problem Details. |
| Routing and tests | `service/RoutingService.java`, `config/RoutingConfiguration.java`, `Phase5IntegrationTest.java` and `service/ReassignmentPolicyTest.java`. The integration class supplies deterministic routing and clock fixtures only in the test application. |

Source changes during the resume were limited to `service/BookingService.java`, `config/RoutingConfiguration.java` and `Phase5IntegrationTest.java`. Route mappings, JSON contracts and persistence mappings carry forward.

## Routing, schedules and estimated fare

**Live routing status: BLOCKED.** The workspace has no approved production routing provider or credentials. To enable live routing, register a production Spring bean implementing `com.diladrive.service.RoutingService` under the existing package-by-layer architecture. Provide the approved provider's actual endpoint, credentials if required, request timeouts, road-distance and duration mapping, and trusted airport endpoint classification in that adapter. Mark the provider bean `@Primary` if it is configured alongside the fallback. There are no provider-specific environment variables in this build. Until the adapter is configured and verified, the fallback returns HTTP 503 Problem Details instructing the client to contact the administrator. It supplies no route and writes no booking. The deterministic fixture remains test-only.

Pickup and flight request times are local to Asia/Kuala_Lumpur. Pickup is restricted to the minute 00 or 30 with zero seconds and fractions, and must not be in the past. The application stores instants in PostgreSQL. The estimated service end uses trusted route duration. The reservation ends at that time plus the configured `DILADRIVE_BUFFER_MINUTES` snapshot. Intervals are half open. Licence and roadtax must be valid through the Kuala Lumpur date on which estimated service ends.

Distance and estimated fare use `BigDecimal` with HALF_UP rounding to two decimals. The formula uses the rounded road distance and configured category rate. There is no minimum fare. The booking records the rate, fixed RM60/hour extra rate, distance, estimated fare and buffer snapshots. The fixed extra charge is RM1 per minute. Tolls, parking and final fare belong to later Trip Management. Neither a live routing credential nor a default customer price is added.

Luggage points equal small + 2 × medium + 3 × large. The eligibility query uses each vehicle's stored capacity along with active Driver and Vehicle status, dated documents, configured rates and overlapping holds or confirmations. An estimate ranks available categories by approved maximum passengers and does not reserve anything. Creation selects within the explicit category and rechecks availability under locks. A caller can select a larger category. The server does not substitute a category.

## Booking API

Send the existing JWT as `Authorization: Bearer <token>` and JSON for requests with bodies. UTC offsets in responses display Kuala Lumpur time. Money fields named `estimatedFare` are estimates.

| Use case | Method and path | Contract |
|---|---|---|
| UC008 Estimate | `POST /api/bookings/estimate` | Accepts booking details. A category is optional. Returns the road distance, window, luggage points, priced categories and `recommendedCategoryId`. An unavailable estimate can return an empty category array. |
| UC008 Create | `POST /api/bookings` | Requires a selected `categoryId`. Returns 201 with a booking DTO and `Location`. |
| UC009 List | `GET /api/bookings` | Supports `reference`, `status`, inclusive local dates `from` and `to`, `page` and `size`. Sorts by pickup time then UUID. Responses contain `items`, `page`, `size` and `total`. |
| UC009 Detail | `GET /api/bookings/{id}` | Returns 200 with addresses, coordinates, customer name, category and fare snapshots, status, flags and decision fields. Driver and vehicle details are omitted until confirmed. |
| UC010 Update | `PUT /api/bookings/{id}` | Accepts `{"booking": {...}, "acceptance": {"categoryId": "...", "estimatedFare": ...}}`. Acceptance is required when the category or fare changes. The server recalculates the price and compares the accepted values without taking a client price as authoritative. |
| UC010 Estimate update | `POST /api/bookings/{id}/estimate` | Owner-only estimate for a pending booking. Excludes its own hold from availability so the customer can obtain the estimate to accept. |
| UC011 Cancel | `POST /api/bookings/{id}/cancel` | Owner-only cancellation of a pending booking. Returns the cancelled booking and releases its hold. |
| UC012 Review | `POST /api/bookings/{id}/decision` | Admin-only. Send `{"decision":"REJECT","reason":"Unable to serve"}` or `{"decision":"APPROVE"}`. The latter runs UC013 in the same transaction. |
| UC013 Confirm | Same Admin decision endpoint | Reuses the eligible held pair by default. To select an eligible alternative in the existing category, include `replacementVehicleId` in the approval body. Returns the assigned booking. |
| UC014 Alternatives | `GET /api/bookings/{id}/replacement-resources` | Admin-only. Returns `currentAssignmentId` and eligible `resources` in the booked category. Also supports pending bookings that need a replacement for approval. The list is advisory. |
| UC014 Reassign | `POST /api/bookings/{id}/reassign` | Admin-only. Requires `expectedAssignmentId` and `replacementVehicleId`. The response contains `previousAssignmentId`, `assignmentId`, `tripId` and the updated booking. |

Example booking body. The dates and coordinates illustrate the API shape.

```json
{
  "pickup": {"address": "Pickup location", "latitude": 3.142, "longitude": 101.686},
  "dropoff": {"address": "Drop-off location", "latitude": 3.157, "longitude": 101.712},
  "pickupAt": "2035-01-01T10:00",
  "passengers": 2,
  "luggage": {"small": 1, "medium": 1, "large": 0},
  "categoryId": "<selected category UUID>",
  "specialRequest": "Wheelchair folded for storage",
  "quotationRequired": false,
  "purchaseOrderRequired": false
}
```

For an airport-related route, the optional field `flight` accepts `number` and local `at`. Both must be supplied together. Purchase order requests are restricted to corporate customers. Creating or editing a booking requires an active, verified customer. Active customers can read their own bookings regardless of verification state. Administrators can read all bookings. A customer receives 404 when querying another customer's booking.

Excerpt of a 201 booking response using synthetic test inputs.

```json
{
  "id": "<booking UUID>",
  "reference": "BK-<reference UUID>",
  "status": "PENDING",
  "pickupAt": "2035-01-01T10:00:00+08:00",
  "estimatedEndAt": "2035-01-01T10:45:00+08:00",
  "bufferMinutes": 15,
  "distanceKm": 1.24,
  "rateSnapshot": 0.10,
  "extraHourRateSnapshot": 60.00,
  "estimatedFare": 0.12,
  "assignedResource": null
}
```

HTTP 400 covers invalid payloads, 401 covers missing or invalid credentials, 403 covers denied roles, and 404 covers missing or inaccessible owner records. HTTP 409 covers business conflicts such as availability, stale reassignment requests, missing document prerequisites or absent rates. HTTP 503 covers unavailable trusted routing.

The state created by UC008 is `PENDING` with one `HELD` assignment. Failed edits leave both rows intact. An accepted edit marks the previous hold `RELEASED` and inserts its replacement in the same transaction. If the booking has any recorded quotation or purchase order, the edit returns 409 until the document revision workflow is available. Cancellation or rejection marks the hold `RELEASED` and retains the booking as `CANCELLED` or `REJECTED`. Holds have no automatic expiry.

Approval validates the customer, persisted schedule and resource pair. A required quotation must be approved and match the estimated fare. An optional approved quotation must also reconcile. A required corporate purchase order must be recorded against the booking. These checks are tested with database fixtures because the document creation routes are outside this phase. Approval then confirms the existing hold or explicitly replaces it, records the decision, creates one `ASSIGNED` Trip and saves the customer and Driver notifications atomically.

Example emergency reassignment body.

```json
{
  "expectedAssignmentId": "<current assignment UUID>",
  "replacementVehicleId": "<eligible vehicle UUID>",
  "emergency": true,
  "reason": "Original vehicle unavailable"
}
```

At least 120 minutes before scheduled pickup, normal reassignment is allowed. Inside 120 minutes, the emergency flag and nonblank reason are required. Reassignment closes at scheduled pickup or when the Trip records actual pickup. The service keeps the original row as `REASSIGNED`, creates a new `CONFIRMED` row, updates the Trip reference and notifies the customer and both Drivers. The response returns the former assignment ID. Historical rows remain associated through the booking UUID, with no new schema field. The booked category and fare snapshots are retained.

## Transactions and locking

Writes run in service transactions. Existing bookings are locked first. Customer eligibility is rechecked under the customer account lock when creating, updating or approving. Affected Driver account rows are locked by ascending UUID, then affected Vehicle rows by ascending UUID, using the same Vehicle lock as Phase 4. The resource pair, capacities, validity dates and overlapping assignments are checked again under those locks. Reassignment locks its Trip after the resources and rechecks the time and actual pickup before writing. The expected assignment UUID stops a stale concurrent request from overwriting a newer decision.

PostgreSQL's existing live-assignment uniqueness and Driver and Vehicle exclusion constraints remain the final checks. Constraint conflicts use sanitized HTTP 409 responses. Cancellation, rejection and the old-hold release during an edit are transactional. Notifications use the existing table with booking or trip navigation references. Later quotation, purchase order and trip writers must coordinate with the same booking-lock convention.

## Executed staged tests

The use cases were tested sequentially against isolated PostgreSQL 18.6 on loopback port 55486. Counts include earlier booking tests rerun in each staged run.

| Stage | Result | Verified behavior |
|---|---:|---|
| UC008 | 3 passed | Verified customer checks, trusted route and rounding fixtures, priced category recommendation, larger explicit category, non-authoritative client pricing, invalid inputs and resource eligibility, snapshots, buffer, notifications, overlap and simultaneous submissions. |
| UC009 | 4 passed | Owner-only access, administrative date/reference/status filters, pagination and withholding the held pair. |
| UC010 | 5 passed | Owner checks, conflicting update preserving the old hold, category and fare acceptance, and replacement hold persistence. |
| UC011 | 6 passed | Owner-only cancellation, release and reuse, duplicate cancellation protection, and Admin notification. |
| UC012 and UC013 | 10 passed | One Trip and confirmed hold, required documents and quotation reconciliation, safe rejection and replacement, authorization, approval versus cancellation, and transaction rollback on failed notification. |
| UC014 | 14 passed | Exact cutoff, emergency rules, scheduled and actual pickup blocks, unavailable and simultaneous replacements, history and notifications, plus a TCP HTTP smoke test of booking through reassignment with the deterministic test routing provider. |

The original Phase 5 clean Maven build packaged the executable JAR and ran **60 tests with zero failures, errors or skips**. This includes the 43 earlier-phase tests, 16 PostgreSQL-backed Phase 5 integration tests and one reassignment-policy unit test. That run forced a failed notification during a pending edit and verified that the original booking time and hold rolled back. A test raced booking creation against Phase 4 vehicle deactivation and confirmed that the database never stored a live hold on an inactive vehicle. The HTTP workflow used an actual loopback socket and real persistence with synthetic road routing.

After the architecture refactor and Phase 5 resume, a fresh `clean package` succeeded with **62 passed, zero failures, errors or skips** on isolated PostgreSQL 18.6. It includes the original 60 tests plus two PostgreSQL integration tests. The first advances the deterministic clock during routing and verifies that neither creation nor a replacement writes a booking, hold or notification for the elapsed slot. The second races reassignment with replacement-vehicle deactivation and verifies one operation succeeds, the other returns 409, and the Trip still points to the sole confirmed assignment. The loopback HTTP workflow with the deterministic routing provider was rerun as part of this suite.

The resumed packaged-JAR smoke test used the production routing configuration. Estimate and create returned actionable HTTP 503 responses without adding a booking. Existing-booking estimate and update also returned 503. The same test used prepared PostgreSQL fixtures to verify the Admin calendar, booking detail, eligible replacements, approval, reassignment, rejection and cancellation over HTTP. Database queries verified the final booking statuses, the Trip linked to the replacement and the preserved original assignment. No live routing provider was verified. The isolated validation cluster was stopped after verification.

## Database compatibility

The packaged backend applied V1 and V2 on a separate, freshly provisioned PostgreSQL database. Hibernate validated the schema at startup. The catalog script matched all 14 domain tables, 155 columns, 26 direct foreign keys and two composite foreign keys. The constraint regression passed 57 named checks, four additional check cases, 30 primary and unique constraints and 108 required columns, including document integrity checks. The separate concurrency script observed the second overlapping reservation waiting, then returning PostgreSQL `23P01` after the first committed. The approved list still contains 25 use cases across nine modules. No migrations, database constraints or existing project data were changed. Flyway warned that PostgreSQL 18.6 is newer than its tested range.

All three catalog, constraint and reservation-concurrency scripts were rerun successfully during the resume. The schema SQL, V1 and V2 migration files and ERD also matched the checkpoint byte for byte.

## Remaining limitations and decisions

- Enable production estimates, new bookings and route-changing updates by supplying an approved road routing provider, its credentials if needed, and a trusted way to classify airport endpoints.
- Bookings that require a quotation or purchase order cannot be confirmed until qualifying records exist. Their creation and revision workflows remain pending.
- Confirming or reassigning a booking leaves trip milestones, proof, final charges and push delivery for later phases. Driver notifications carry the intended trip navigation target. The Phase 5 backend supplies no Driver Trip detail API.
- Disabling a vehicle with an active reservation does not reassign that reservation silently. Availability estimates are advisory and a race can result in 409 even when the earlier estimate was valid.
- Existing frontend clients still require integration with the approved REST contract.
- The next planned feature phase is Trip Management. It awaits approval.

## Setup

Use the [existing setup](../README.md) with a dedicated V2 database, its existing JWT settings and an explicitly configured `DILADRIVE_BUFFER_MINUTES`. The real production routing dependency remains to be supplied. To run PostgreSQL-backed integration tests, provision a disposable database and set `DILADRIVE_RUN_DB_TESTS=true`. Use a separate private file directory for the earlier phase regressions. Run `mvn -f backend/pom.xml clean package` for tests and the executable backend. Run the catalog and SQL regression scripts against a separately provisioned, freshly migrated database.

```powershell
mvn -f backend/pom.xml clean package
java -jar backend/target/diladrive-api-2.0.0.jar
```
