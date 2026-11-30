# MVC package-by-layer refactoring

DilaDrive V2 now uses traditional Spring MVC with package-by-layer organization under `com.diladrive`. The previous layout placed Java classes under business feature packages. This refactor moved 90 existing Java files across the production and test trees. It retained all 102 original Java source files and extracted the existing nested logout request into `dto/LogoutRequest.java`. The approved scope remains 14 domain tables, 25 use cases and nine business modules.

## Checkpoint

The workspace has no Git metadata, so the pre-refactor checkpoint is `.phase2-local/mvc-before-refactor.zip`. It contains the backend source and Maven descriptor, README, docs and database scripts as they existed before the move. The archive was reopened and verified to contain the Phase 5 sources.

SHA-256 `0CED5EA4D53BD5F532D58A6FB76C6F6D90891C7DC73F59C5A24B5D9A88C8A190`.

## Current architecture

```mermaid
flowchart LR
    View["React and Flutter clients"] --> Security["security"]
    Security --> Controller["controller"]
    Controller --> Service["service"]
    Controller --- DTO["dto"]
    Service --> Repository["repository"]
    Service --> Mapper["mapper"]
    Repository --> Model["model"]
    Mapper --> Model
    Mapper --> DTO
    Repository --> PostgreSQL[(PostgreSQL)]
    Service --> Storage["storage"]
    Config["config"] -. wires .-> Security
    Exception["exception"] -. handles errors .-> Controller
```

Controllers bind and validate DTOs, call services and return HTTP responses. Services authorize operations and own business rules and transaction boundaries. Repositories perform persistence, queries and locking. JPA models represent stored state. Mappers produce DTOs. Security implements bearer authentication, while config wires Spring and database setup. Exception and storage hold global error handling and private file infrastructure. Reusable data-independent helpers go in util. Future backend development follows these layer packages.

## Actual source tree

```text
backend/src/main/java/com/diladrive
  App.java
  config/
    BootstrapConfiguration.java
    DatabaseConfiguration.java
    RoutingConfiguration.java
    WebSecurityConfiguration.java
  controller/
    AccountController.java
    AssignmentController.java
    AuthController.java
    BookingController.java
    PricingController.java
    VehicleController.java
  dto/
    AccountDetails.java
    AccountInput.java
    AccountPage.java
    AccountView.java
    AssignmentInput.java
    AssignmentView.java
    BookingInput.java
    BookingPage.java
    BookingView.java
    CategoryPrice.java
    LoginRequest.java
    LogoutRequest.java
    PricingInput.java
    TokenResponse.java
    VehicleInput.java
    VehiclePage.java
    VehicleView.java
  exception/
    AccountConflictException.java
    AccountExceptionHandler.java
    AccountInputException.java
    AccountNotFoundException.java
    ApiExceptionHandler.java
    FileProblem.java
    ServiceProblem.java
  mapper/
    AccountMapper.java
    BookingMapper.java
    PricingMapper.java
    VehicleMapper.java
  model/
    Account.java
    Assignment.java
    Booking.java
    Customer.java
    DeviceToken.java
    Driver.java
    Invoice.java
    Notification.java
    PurchaseOrder.java
    Quotation.java
    Receipt.java
    Trip.java
    UuidEntity.java
    Vehicle.java
    VehicleCategory.java
  repository/
    AccountRepository.java
    AssignmentRepository.java
    BookingDocumentRepository.java
    BookingRepository.java
    CustomerRepository.java
    DeviceLogoutRepository.java
    DriverRepository.java
    NotificationRepository.java
    ResourceAvailabilityRepository.java
    SuperAdminBootstrapRepository.java
    TripRepository.java
    VehicleCategoryRepository.java
    VehicleRepository.java
    VehicleReservationRepository.java
  security/
    JwtAuthenticationFilter.java
    JwtVerifier.java
    RevokedTokens.java
  service/
    AccountRules.java
    AccountService.java
    ActiveAccountService.java
    AssignmentService.java
    AuthService.java
    BookingEligibility.java
    BookingNotifications.java
    BookingPlan.java
    BookingService.java
    PricingService.java
    ReassignmentPolicy.java
    ReservationResources.java
    RoutingService.java
    SuperAdminBootstrapService.java
    VehicleService.java
  storage/
    LocalPrivateFiles.java
    PrivateFiles.java
    PrivateImageResponse.java
  util/
    AccountEmail.java
    SearchPattern.java

backend/src/test/java/com/diladrive
  FoundationIntegrationTest.java
  Phase3IntegrationTest.java
  Phase4IntegrationTest.java
  Phase5IntegrationTest.java
  dto/
    PricingInputTest.java
  security/
    JwtVerifierTest.java
    RevokedTokensTest.java
  service/
    AccountRulesTest.java
    ReassignmentPolicyTest.java
    SuperAdminBootstrapServiceTest.java
    VehicleServiceTest.java
  storage/
    LocalPrivateFilesTest.java
```

## Moved files and source compatibility

| Destination | Previous placement | Existing files moved |
|---|---|---:|
| `controller` | Feature controllers and `auth/AuthController` | 6 |
| `model` | Feature entities and `common/persistence/UuidEntity` | 15 |
| `repository` | Feature repositories and `auth/DeviceLogoutRepository` | 14 |
| `service` | Feature services, authentication services, routing interface and service tests | 19 |
| `dto` | Feature DTOs, auth DTOs and pricing validation test | 17 |
| `mapper` | Account, booking, pricing and vehicle mappers | 4 |
| `security` | Existing JWT components and their tests remain in this layer | 0 |
| `config` | Routing configuration and web security configuration | 2 |
| `exception` | Feature, common web and storage exceptions and advice | 7 |
| `storage` | Private storage components and test in `common/storage` | 4 |
| `util` | Account email and literal search helpers | 2 |

The model package has the 14 existing JPA entities plus the shared `UuidEntity` mapped superclass. The repository package has both the existing Spring Data interfaces and JDBC repositories. Tests for package-private service, storage and JWT methods remain colocated with the corresponding layer in the test source tree. The Spring Boot entry point and the four integration suite classes retain the root package.

Updated Java declarations, imports, nested-type references and exception handler references. `AccountController` is public so the existing scoped advice can refer to it from `exception`. The JWT verifier constructor and filter construction are accessible to the moved Spring configuration. Token verification internals and test-only hooks remain package-private. The extracted logout DTO retains the same validation and JSON field. The queries still use the same entity names and SQL, and all migration and schema SQL files matched the checkpoint byte for byte.

A source audit compared the original and reorganized Java bodies after normalizing package declarations, imports and the listed visibility and extraction changes. It found every original file exactly once, valid package paths and no obsolete feature package references. Controllers have no repository imports. Empty feature directories were removed. The README and existing architecture instructions now direct future work to the layer packages. Earlier phase reports identify their source paths as historical. The database ERD still describes the same schema.

## Regression results

The clean Maven run compiled 91 production sources and 12 test sources. The fresh PostgreSQL 18.6 test database applied Flyway V1 and V2 with Hibernate schema validation enabled. Spring scanned 12 Spring Data repository interfaces and started all four integration contexts, including the servlet security chain and booking HTTP fixture. Surefire recorded **60 tests passed, zero failures, zero errors and zero skips** across 22 unit tests and 38 PostgreSQL-backed integration tests. This includes the 43 tests from Phases 2–4 and the 17 preserved Phase 5 tests.

The PowerShell output capture stopped when Mockito wrote its dynamic-agent warning to stderr. All 12 Surefire reports and the repackaged artifact were produced. A subsequent `mvn -DskipTests verify` independently returned build success for the package. Flyway continued to warn that PostgreSQL 18 is newer than the version it had tested.

The packaged JAR started in database-only mode against a second clean database. The catalog script matched 14 domain tables, 155 columns, 26 direct foreign keys and two composite foreign keys. The SQL suite passed 57 named checks, four additional check cases, 30 primary and unique constraints and 108 required columns. The database concurrency script observed the second overlapping reservation wait and then return PostgreSQL `23P01`. The existing application database was untouched.

The packaged servlet passed a loopback HTTP smoke test for JWT login and logout, account registration, edits and verification, private document retrieval and denial, vehicle creation, search, update and roadtax replacement, and category pricing. PostgreSQL queries confirmed the updated vehicle, test rate and verified customer data. The isolated validation cluster was stopped after verification.

## API compatibility and paused work

Controller mappings, request and response field names, roles, transactions and error behavior carry forward. React and Flutter sources were left as they were. Existing Phase 5 booking and assignment code and its tests were preserved. No additional Phase 5 feature work was done. Production booking estimates and creation still need an approved routing provider, and the integration suite uses its existing deterministic test provider. Further Phase 5 work awaits approval.
