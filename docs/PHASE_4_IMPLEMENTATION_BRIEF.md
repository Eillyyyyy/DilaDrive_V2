# DILADRIVE V2 — PHASE 4: ACCOUNT HARDENING, VEHICLE AND PRICING MANAGEMENT

Phase 3 Authentication and Account Management has been implemented and tested.

The latest report confirms:

- 14 domain tables.
- 25 approved use cases.
- Nine business modules.
- Spring MVC and Layered Architecture.
- 14 JPA entity mappings.
- Authentication and JWT issuance.
- UC001–UC004 implementation.
- 31 executed Java tests with zero failures.
- Successful HTTP smoke testing and PostgreSQL persistence verification.

Continue from the existing codebase. Do not rebuild working components.

## 1. Review Existing Specifications

Read:

- README.md
- docs/PHASE_2_DATABASE_REPORT.md
- docs/PHASE_2_ARCHITECTURE_REPORT.md
- docs/PHASE_3_AUTH_ACCOUNT_REPORT.md
- docs/API_AUTHENTICATION.md
- docs/API_ACCOUNT_MANAGEMENT.md
- docs/ACCOUNT_ROLE_PERMISSION_MATRIX.md
- docs/Data_Dictionary.md
- docs/ERD.drawio
- docs/USE_CASES.md
- Existing Flyway migrations
- Existing Java source code and tests

Resolve implementation details using the approved specifications.

Do not invent business rules where the specifications are incomplete.

## 2. Mandatory MVC Architecture

Maintain Spring MVC with layered architecture and package-by-layer organization. Put Java classes in the shared layer packages under `com.diladrive` as specified in the [current architecture](MVC_REFACTORING_REPORT.md).

Use appropriate:

- Controller
- Service
- Repository
- Entity
- Request DTO
- Response DTO
- Mapper

Controllers must not access repositories directly.

Services must own business rules, authorization and transactions.

Never expose JPA entities, password hashes or private storage paths directly through APIs.

Maintain Hibernate ddl-auto=validate and Flyway migration management.

## 3. Stage A — Complete Account Management Gaps

### Secure File Storage

Implement a reusable private file storage service.

For the FYP development environment, configurable local private storage is acceptable.

The storage implementation must support future replacement with another storage provider.

Implement:

- Actual multipart file upload.
- Server-generated unique storage keys.
- Configurable storage directory outside public web resources.
- File size validation.
- File extension, MIME type and actual file content validation.
- JPEG and PNG image support.
- Protection against path traversal.
- Authorization and ownership checks.
- Authorized private file viewing and downloading.
- Safe file replacement.
- Cleanup of newly created files when database operations fail.
- Prevention of arbitrary client-supplied storage keys.

Do not add another domain table.

Use the existing document-related attributes in the approved schema.

Integrate actual IC and driving licence uploads into Driver account creation and permitted licence updates.

Ensure Admin and Super Admin can view authorized Driver documents.

Driver may access their own authorized documents.

Customer must not access Driver identity documents.

### Account Search and Filtering

Complete administrative account listing with:

- Search by name, email and phone.
- Role filtering.
- Customer verification status filtering.
- Account status filtering.
- Pagination.
- Stable sorting.

Ensure normal Admin cannot retrieve or manage privileged staff accounts unless explicitly permitted by the approved role policy.

Do not silently introduce password recovery, account lifecycle changes or customer reverification workflows.

Report these as pending business decisions.

Retain the existing single-server JWT revocation mechanism and document its limitations.

Execute regression and security tests before proceeding.

## 4. Stage B — UC005 Create Vehicle

Actor: Admin and inherited Super Admin.

Implement Vehicle registration using the existing vehicle and vehicle_category tables.

Required vehicle information:

- Existing Driver.
- Vehicle category.
- Registration number.
- Brand.
- Model.
- Passenger capacity.
- Luggage capacity in points.
- Roadtax expiry date.
- Actual roadtax image upload.
- Vehicle status.

Business rules:

- Driver must exist and have the DRIVER role.
- Active Vehicle requires an eligible active Driver.
- A Driver can have only one active Vehicle.
- Vehicle registration number must be normalized and unique.
- Passenger capacity must be positive.
- Passenger capacity must not exceed the selected category maximum.
- Luggage capacity must follow the approved schema.
- Validate roadtax information.
- Validate private roadtax image upload.
- Prevent duplicate active Vehicle assignment.
- Create the Vehicle using a transactional service.
- Clean up newly uploaded files if Vehicle creation fails.

Do not create another Driver account during Vehicle registration.

The Driver must already exist through UC001.

## 5. Stage C — UC006 View Vehicle

Implement administrative Vehicle listing and details.

Include:

- Vehicle registration number.
- Brand and model.
- Category.
- Assigned Driver information.
- Passenger capacity.
- Luggage capacity.
- Roadtax expiry date.
- Vehicle status.
- Authorized roadtax image viewing.

Support:

- Search by registration number, brand, model and Driver name.
- Category filtering.
- Vehicle status filtering.
- Roadtax validity filtering.
- Pagination.
- Stable sorting.

Do not expose private storage paths.

Do not expose Driver IC information through Vehicle responses.

## 6. Stage D — UC007 Update Vehicle

Allow authorized Admin and Super Admin to update permitted Vehicle information.

Support:

- Brand and model.
- Registration number.
- Vehicle category.
- Passenger capacity.
- Luggage capacity.
- Roadtax expiry.
- Roadtax image replacement.
- Vehicle status.

Enforce:

- Unique registration number.
- Category capacity restrictions.
- One active Vehicle per Driver.
- Valid Driver and Vehicle relationship.
- Safe document replacement.
- Transactional updates.

Prevent changes that invalidate existing HELD or CONFIRMED reservations.

Check existing assignment records before allowing category changes, Driver changes, capacity reductions, deactivation or maintenance status.

Do not silently release reservations or reassign trips.

If a change would affect an existing reservation, return a meaningful conflict response.

Do not implement booking reassignment in this phase.

## 7. Stage E — UC025 Manage Pricing

Use the existing vehicle_category table.

Initial approved categories:

- Sedan: maximum 4 passengers.
- MPV: maximum 5 passengers.
- 10-seater Van: maximum 8 passengers.
- 14-seater Van: maximum 11 passengers.
- 18-seater Van: maximum 15 passengers.

Implement administrative pricing retrieval and updates.

Business rules:

- Customer fare is distance-based.
- Customer rate per kilometre is configured by Admin.
- Do not invent customer pricing rates.
- Do not use the owner's RM2/km Driver payout as the Customer rate.
- Category rates remain unset until configured.
- Configured rates must be positive and finite.
- No minimum fare.
- Extra charge is RM60 per hour.
- Extra charge is prorated at RM1 per minute.
- Toll follows actual charges.
- Parking is added to the final fare.
- Use BigDecimal for monetary calculations.
- Preserve historical booking pricing snapshots.
- Pricing updates must affect future bookings only.
- Keep category maximum capacities unchanged unless explicitly approved.

Do not implement Driver commission, payroll or payout calculation.

Do not implement booking fare calculation endpoints yet.

## 8. API Design

Implement consistent REST endpoints for:

- Private document upload and authorized retrieval.
- Vehicle creation.
- Vehicle listing.
- Vehicle details.
- Vehicle update.
- Vehicle category retrieval.
- Pricing configuration update.

Use consistent DTOs, Bean Validation, Problem Details responses and HTTP status codes.

Document all final endpoint paths, request bodies and response examples.

Preserve existing authentication and account API compatibility where possible.

If a security correction requires an API contract change, document the exact change and frontend integration impact.

## 9. Mandatory Testing

Execute all existing Phase 2 and Phase 3 regression tests.

Add and execute tests for:

### Private File Storage

- Valid image upload.
- Invalid file type.
- Spoofed image content.
- Oversized file.
- Path traversal attempt.
- Arbitrary storage key rejection.
- Unauthorized document access.
- Authorized document access.
- Failed database operation and file cleanup.
- Safe document replacement.

### Vehicle Creation

- Valid Vehicle registration.
- Duplicate registration number.
- Invalid Driver.
- Inactive Driver.
- Second active Vehicle for the same Driver.
- Passenger capacity exceeding category maximum.
- Invalid luggage capacity.
- Missing roadtax document.
- Unauthorized Vehicle creation.
- Concurrent active Vehicle creation.

### Vehicle Viewing and Updating

- Administrative listing.
- Search and filtering.
- Pagination.
- Authorized details.
- Unauthorized access.
- Valid Vehicle update.
- Duplicate registration update.
- Invalid capacity update.
- Roadtax image replacement.
- Vehicle changes conflicting with active reservations.

### Pricing

- Authorized pricing retrieval.
- Valid pricing update.
- Invalid negative or zero rate.
- Unauthorized pricing update.
- Unset category rates.
- Preservation of historical booking snapshots.
- Preservation of approved category capacities.

Run tests against an isolated PostgreSQL database.

Use actual HTTP smoke tests for implemented workflows.

Do not claim unexecuted tests passed.

## 10. Database Restrictions

Preserve exactly 14 domain tables.

Preserve the 25 approved use cases and nine modules.

Do not modify previously applied Flyway migrations.

Do not introduce new tables without approval.

Preserve database constraints, indexes, triggers and reservation exclusion rules.

Do not modify the original DilaDrive project or database.

## 11. Scope Restrictions

Do not implement:

- Create Booking.
- Booking verification.
- Driver and Vehicle assignment.
- Trip reassignment.
- Trip milestones.
- Quotation management.
- Invoice or Receipt generation.
- Payment Management.
- Incident Management.
- Driver commission.
- Payroll.
- Contract Management.
- Firebase push delivery.
- Frontend redesign.

## 12. Deliverables

Keep all Phase 4 documentation in a single file, `docs/PHASE_4_VEHICLE_PRICING_REPORT.md`. Include the Vehicle Management API, Pricing Management API, Private File Storage API and changes to the Account Management API as sections in that report. Use the same report for setup and run instructions.

Include:

1. Files created and modified.
2. MVC package structure.
3. Implemented use cases.
4. API contracts.
5. File storage architecture.
6. Security and authorization rules.
7. Database compatibility results.
8. Actual test results.
9. Known limitations.
10. Remaining business decisions.
11. Run instructions.

Complete and test each stage before proceeding to the next.

Stop after Phase 4 and wait for approval before implementing Booking and Assignment Management.
