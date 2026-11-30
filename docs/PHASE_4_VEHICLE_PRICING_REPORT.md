# Phase 4 account hardening, vehicles and pricing

This report records source paths at the time of this phase. Use the [current package-by-layer architecture](MVC_REFACTORING_REPORT.md) for future backend work.

Phase 4 extends the existing Spring Boot backend. It hardens UC001–UC004, implements UC005–UC007 and configures rates through UC025. It uses the approved 14 tables and the existing Flyway and Hibernate configuration.

## Code and architecture

| Area | Main files and responsibilities |
|---|---|
| Account | `account/controller/AccountController.java`, `account/dto/AccountInput.java`, `account/service/AccountService.java`, `account/service/AccountRules.java`, `account/repository/AccountRepository.java` and `account/entity/Driver.java` implement multipart Driver requests, authorization and search. |
| Vehicles | `vehicle/controller/VehicleController.java`, `vehicle/service/VehicleService.java`, `vehicle/repository/VehicleRepository.java`, `vehicle/entity/Vehicle.java`, `vehicle/dto/VehicleInput.java`, `vehicle/dto/VehicleView.java`, `vehicle/dto/VehiclePage.java` and `vehicle/mapper/VehicleMapper.java` implement the MVC layers. The reservation read query belongs to `assignment/repository/VehicleReservationRepository.java`. |
| Pricing | `pricing/controller/PricingController.java`, `pricing/service/PricingService.java`, `pricing/repository/VehicleCategoryRepository.java`, `pricing/entity/VehicleCategory.java`, `pricing/dto/PricingInput.java`, `pricing/dto/CategoryPrice.java` and `pricing/mapper/PricingMapper.java` list categories and configure the allowed price field. |
| Shared code | `common/storage/PrivateFiles.java`, `LocalPrivateFiles.java`, `PrivateImageResponse.java` and `FileProblem.java` define private storage and its HTTP response. `common/persistence/SearchPattern.java` escapes literal search input. `common/ServiceProblem.java` and `common/web/ApiExceptionHandler.java` format application errors. `auth/ActiveAccountService.java` reuses the live account lookup for Admin authorization. |
| Tests and configuration | `application.properties` adds multipart limits, strict request fields and private storage settings. `Phase3IntegrationTest.java` and `AccountRulesTest.java` exercise the updated account contract. `Phase4IntegrationTest.java`, `LocalPrivateFilesTest.java`, `VehicleServiceTest.java` and `PricingInputTest.java` exercise the new behavior. |

Controllers receive and validate DTOs. Services decide access, own transactions and map persisted state into response DTOs. Repositories encapsulate persistence, filtering and locks. No public API returns JPA entities, password hashes or storage keys.

## API contracts

Authenticate with `POST /api/auth/login` and send `Authorization: Bearer <token>` on protected calls. Validation failures use Problem Details with HTTP 400. Missing resources return 404, insufficient access returns 403 and uniqueness or reservation conflicts return 409. An invalid or missing bearer token returns 401.

### Account changes

| Method and path | Contract |
|---|---|
| `POST /api/accounts` | Driver creation uses multipart with a JSON `account` part and files named `icImage` and `licenceImage`. Super Admin creation of an Admin still uses JSON. |
| `GET /api/accounts` | Admin listing supports `search` over name, email and phone, plus `role`, `status`, `verificationStatus`, `page` and `size`. Sorting uses newest creation time first, then UUID. Regular Admins can see themselves and non-privileged accounts. Super Admins can see privileged accounts. |
| `GET /api/accounts/{id}` | Existing detail contract. A regular Admin requesting another privileged account receives 404. |
| `PATCH /api/accounts/me` or `PATCH /api/accounts/{id}` | JSON remains supported for profile metadata. Replacing a licence image uses multipart with JSON `account` and file `licenceImage`. The JSON part needs the driver licence number and expiry date. |
| `GET /api/accounts/{id}/documents/{document}` | Use `IC` or `LICENCE`. Administrators and the owning Driver can view. Append `?download=true` for an attachment. |

Example Driver creation JSON part.

```json
{
  "identity": {"email":"driver@example.test","password":"<driver password>","fullName":"Driver Name"},
  "role":"DRIVER",
  "driver":{"icNumber":"<identity number>","licenceNumber":"<licence number>","licenceExpiryDate":"2030-12-31"}
}
```

Driver creation returns 201 with the existing account summary and a `Location` header. The old `icImageKey` and `licenceImageKey` inputs return 400. Frontend integrations must send the actual files and let the multipart client set the boundary. No client UI files were changed. Customer registration and verification request formats carry over from Phase 3.

### Vehicle Management

| Method and path | Contract |
|---|---|
| `POST /api/vehicles` | Multipart with JSON `vehicle` and `roadtaxImage`. Returns 201, vehicle detail and a `Location` header. |
| `GET /api/vehicles` | Lists vehicles as `items`, `page`, `size` and `total`. Filter with `search`, `categoryId`, `status` or `roadtaxValid`. Search covers registration number, brand, model and Driver name. Results sort by registration, then UUID. Page starts at 0 and size defaults to 20 with a maximum of 100. |
| `GET /api/vehicles/{id}` | Returns vehicle detail. |
| `PATCH /api/vehicles/{id}` | Accepts partial JSON for metadata or multipart `vehicle` JSON and `roadtaxImage` for replacement. Returns 200. Omitted fields retain their values. |
| `GET /api/vehicles/{id}/documents/roadtax` | Returns the authorized image. Append `?download=true` for an attachment. |

Vehicle operations require an active Admin or Super Admin. Example vehicle creation metadata.

```json
{
  "driverId":"<existing Driver account UUID>",
  "categoryId":"<vehicle category UUID>",
  "registrationNumber":"VAB 123",
  "brand":"Toyota",
  "model":"Vios",
  "passengerCapacity":4,
  "luggageCapacity":5,
  "roadtaxExpiryDate":"2030-12-31",
  "status":"ACTIVE"
}
```

Example detail response.

```json
{
  "id":"<vehicle UUID>",
  "registrationNumber":"VAB123",
  "brand":"Toyota",
  "model":"Vios",
  "category":{"id":"<category UUID>","name":"Sedan","maxPassengers":4},
  "driver":{"id":"<Driver UUID>","fullName":"Driver Name"},
  "passengerCapacity":4,
  "luggageCapacity":5,
  "roadtaxExpiryDate":"2030-12-31",
  "status":"ACTIVE",
  "roadtaxDocument":"/api/vehicles/<vehicle UUID>/documents/roadtax"
}
```

Registration numbers are uppercased and whitespace is removed. Creation requires an existing Driver profile. Active vehicles require an active Driver. The original PostgreSQL unique index settles concurrent registrations for the same Driver. Passenger capacity must fit the category. Luggage capacity is a nonnegative number of points. Small, medium and large luggage count as 1, 2 and 3 points. Roadtax validity filters compare the expiry date with the Kuala Lumpur date.

Updates lock the vehicle row. Driver or category changes and moves to inactive or maintenance are blocked while a HELD or CONFIRMED reservation references the vehicle. Reductions are blocked if they no longer fit an affected reservation, as is a shorter roadtax expiry that would end before the estimated service end date. A blocked update returns 409 and preserves bookings and assignments.

### Private document storage

The feature routes above bind every upload and retrieval to an account or vehicle operation. The client sends files and never chooses the persistent key. Uploads accept JPEG or PNG based on extension, declared MIME, actual decoded format and image dimensions. The service re-encodes accepted images and generates UUID keys. It bounds bytes and pixels, validates stored keys, rejects traversal and checks local paths for links. Responses use `Cache-Control: no-store` and declare the image type.

The provider is behind the `PrivateFiles` interface. The local provider writes new files under configurable private storage. On rollback it removes files produced by that transaction. During replacement it retains the old file until commit. Retrieval uses the key read internally from the owning database record. The current provider supports images. Future document types can extend the storage boundary when their validation rules are approved.

### Pricing

Both routes require an active Admin or Super Admin.

| Method and path | Contract |
|---|---|
| `GET /api/vehicle-categories` | Returns the approved categories sorted by passenger capacity. `ratePerKm` is null until configured. |
| `PUT /api/vehicle-categories/{id}/pricing` | Accepts `{"ratePerKm": <approved amount>}`. Returns 200 and the same category DTO as retrieval. |

Example category response before configuration.

```json
{"id":"<category UUID>","name":"Sedan","maxPassengers":4,"ratePerKm":null,"extraHourRate":60.00,"extraMinuteRate":1.00}
```

Rates use `BigDecimal` and must be positive and fit PostgreSQL's `numeric(12,2)`. No default customer rate is supplied. Approved category capacities are Sedan 4, MPV 5, 10-seater Van 8, 14-seater Van 11 and 18-seater Van 15. Only `rate_per_km` changes through the API. The fixed extra rate is RM60 per hour and RM1 per minute. The booking pricing rules remain distance-based with no minimum fare. Actual toll and parking are added to the final fare in the corresponding later workflow. This phase introduces no booking quote endpoint. Existing booking snapshots keep the values that were recorded when the bookings were created.

## Setup and run

Follow the [existing database and JWT setup](../README.md) using a dedicated V2 database and JDK 21. Set `DILADRIVE_PRIVATE_FILES_DIR` to a directory outside public web resources and accessible only to the backend account. The development default is `.phase2-local/private-files` relative to the Java process. The optional `DILADRIVE_PRIVATE_IMAGE_MAX_BYTES` defaults to 5 MiB per image. The HTTP multipart limits are 10 MB per file and 22 MB per request.

```powershell
$env:DILADRIVE_PRIVATE_FILES_DIR = Join-Path (Get-Location) '.phase2-local/private-files'
mvn -f backend/pom.xml clean package
java -jar backend/target/diladrive-api-2.0.0.jar
```

For example, use an HTTP multipart client with `account.json` containing the Driver metadata shown above.

```powershell
curl.exe -H "Authorization: Bearer $token" -F "account=@account.json;type=application/json" -F "icImage=@ic.png;type=image/png" -F "licenceImage=@licence.png;type=image/png" http://localhost:8080/api/accounts
```

For integration tests use a disposable dedicated V2 database, a separate test storage directory and `DILADRIVE_RUN_DB_TESTS=true`. Keep the existing bootstrap environment setup for a new test database. Run `mvn -f backend/pom.xml clean package` to execute Java tests and build the JAR. Run the scripts in `database/` against a fresh migrated database before adding application fixtures or configuring category prices.

## Executed stage tests

All staged integration tests used isolated PostgreSQL 18.6 on loopback port 55485. Counts include selected regression tests in each run.

| Stage | Result | Main checks |
|---|---:|---|
| A, Account hardening | 18 passed | Valid private uploads, invalid type and content, size limit, path traversal, rejection of client-supplied keys, owner and Admin reads, denial to Customers, file cleanup after duplicate driver identity, licence replacement, account filtering and privileged account visibility. |
| B, UC005 | 3 passed | Normalized registration, uniqueness, active Driver and category eligibility, passenger and luggage limits, required roadtax image, unauthorized creation and conflicting concurrent registrations. |
| C, UC006 | 4 passed | Search, category and status filters, roadtax validity, paged listing, detail and private image access. |
| D, UC007 | 6 passed | Successful updates, duplicate plate and invalid capacity, transactional roadtax replacement, preservation of the old file on rollback and rejection of changes incompatible with HELD and CONFIRMED reservations. |
| E, UC025 | 7 passed | Unset category rates, authorized retrieval and update, invalid rates, historical booking snapshot preservation and unchanged category capacities. |

The final clean Maven build packaged the executable JAR and ran **43 tests with zero failures, errors or skips**. It included the Phase 2 and Phase 3 Java regressions, new PostgreSQL MVC tests and the JPEG storage test. On the fresh test database, Flyway applied V1 and V2 and Hibernate initialized with schema validation. This phase adds no migrations. Flyway 10.20.1 warned that PostgreSQL 18.6 is newer than its tested range. Migration and all PostgreSQL-backed Java tests succeeded.

A separate fresh database passed the catalog, constraint and concurrent reservation scripts. The catalog matched 14 domain tables, 155 columns, 26 direct foreign keys and two composite foreign keys. The SQL suite passed 57 checks, 30 primary and unique constraints and 108 required columns, including the document guards. The second overlapping reservation waited for the first to commit and returned `23P01`. The existing DilaDrive project and database were untouched.

The packaged JAR also passed a loopback HTTP smoke test. An Admin created a Driver and a Vehicle with real multipart images, the Driver retrieved their IC and replaced their licence, and the Admin searched accounts and vehicles, viewed vehicle detail, replaced and downloaded roadtax, and configured a category rate. A Driver request for the administrative roadtax route returned 403. A separate PostgreSQL query confirmed the updated licence number, vehicle model and synthetic test rate were persisted. The isolated validation cluster was stopped after the run.

## Limitations and remaining decisions

- JWT logout revocation remains local to the running server. A restart or another replica can accept a revoked token until expiry.
- The local storage directory needs restrictive filesystem permissions and a backup aligned with PostgreSQL. An ambiguous database commit or process crash can leave orphan files requiring reconciliation. File keys from the older client-supplied workflow may point to unavailable images. Existing licence references can be replaced through the authorized multipart API. Re-provisioning legacy Driver IC files needs a defined workflow.
- Password recovery, account lifecycle changes and customer reverification remain pending. The legacy React and Flutter clients still need API integration, including bearer authentication and multipart forms.
- Future booking and assignment writers should take the same vehicle lock while checking eligibility and creating or changing reservations. Phase 4 reads existing reservations and does not implement those writers.
- Booking and Assignment Management await approval.
