# DilaDrive V2 Phase 9C Admin Management Report

## 1. Implementation summary

Phase 9C adds Customers, Drivers, Vehicles, Admin Accounts and Pricing to the existing React portal at [http://127.0.0.1:5173/](http://127.0.0.1:5173/). Production requests use the Phase 9B Bearer client and session checks. The approved light login, authenticated shell, backend, Flyway migrations, PostgreSQL data and Flutter application were left as found.

## 2. Checkpoint

Before editing production source, archived the current `web-admin/` worktree, including uncommitted Phase 9B files and excluding reproducible `node_modules` and `dist`, to `C:/Users/syafi/AppData/Local/Temp/diladrive-9c-before-ba9e2419-fdd6-4a26-94f3-cc505b808345.zip`. The archive listing contains 26 entries. SHA-256 is `A960B06E65AA7A036207A3F81D67B9250B5845DE6DA475AC4132F78B00827F92`. Extract into a separate folder to inspect or recover the pre-phase source.

## 3. Files created and modified

| File | Change |
|---|---|
| `web-admin/src/main.jsx` | Wire the five management destinations and retain Super Admin route gating. |
| `web-admin/src/pages/Accounts.jsx` | Customer, Driver and Admin lists, protected account details, forms and decisions. |
| `web-admin/src/pages/Vehicles.jsx` | Vehicle list, filters, details and create/update with paged Driver selection. |
| `web-admin/src/pages/Pricing.jsx` | Live category rates, validation, review and update. |
| `web-admin/src/components/Management.jsx` | Paginated list shell, scrollable action modal, protected image modal, upload preview and multipart builder. |
| `web-admin/src/hooks/useResource.js`, `style.css` | Replace resource data using the returned pricing record and apply scoped management styles. |
| `docs/PHASE_9C_ADMIN_MANAGEMENT_REPORT.md`, `docs/phase-9c-screenshots/` | Consolidated report and rendered Chrome screenshots. |

## 4. Use case coverage

| Use case | Phase 9C surface |
|---|---|
| UC001 | Admin and Super Admin create Driver accounts. Super Admin creates ordinary Admin accounts. Customer registration remains mobile. |
| UC002–UC004 | Inspect account details, update permitted fields, verify or reject Pending Customers. |
| UC005–UC007 | Create, view and update vehicles and preview protected roadtax images. |
| UC025 | Admin and Super Admin configure or edit one category's distance rate. |

Coverage refers to implemented frontend paths and source-checked contracts. Runtime acceptance is recorded in sections 13 and 14.

## 5. Customer Management

Paged table uses server name/email/phone search and a verification filter. The list DTO omits type and verification, so the current page is enriched from authorized account details with at most six concurrent calls. Failed enrichment displays Unavailable. Individual and Corporate details show account and verification metadata. Corporate editing submits the complete nested company block. Pending verification has separate approval and rejection dialogs. Rejection requires a nonblank reason, then refetches the record to display the server's persisted reason. A 409 blocks resubmission from the stale decision dialog and reloads the list.

## 6. Driver Management

Paged Driver search and account-status filter. Detail shows licence information and authorized image actions. Create requires identity, password and confirmation, IC data, licence metadata and two files. Password checks follow the 12-character minimum and 72 UTF-8 byte limit. The confirmation stays on the client. Editing permits contact and licence changes with optional replacement licence image. Successful create offers a separate Vehicle modal with the new UUID selected, and a Vehicle failure leaves the successful Driver creation intact.

## 7. Vehicle Management

Paged server search, category, status and roadtax-validity filters. Detail includes capacity, association and authenticated roadtax preview. Create uses an existing Driver and a backend category. Driver choices are searchable and paged. Active status requests active options. The server remains authoritative for one active vehicle per Driver, eligibility and reservation conflicts. Passenger capacity uses the returned category maximum. Luggage must be a nonnegative integer and the form displays the 1/2/3 point rule. Update preserves the current association if no backend driver change is submitted and supports an optional roadtax replacement. Conflicts retain form values for review or retry.

## 8. Admin Accounts Management

Super Admin can list, search, view, create and update ordinary Admins. Reads filter by ADMIN. Creation fixes the role to ADMIN and excludes password confirmation from the payload. Edit sends full name and phone. The route stays gated during direct navigation and the action checks Super Admin again before sending.

## 9. Pricing Management

The page shows server-returned capacities, nullable distance rates and fixed extra rates. An unset distance rate appears as Unconfigured. Only `ratePerKm` can change. Input must be positive, at least RM0.01, with up to ten integer and two fractional digits. A separate confirmation precedes submission. The returned category replaces the displayed record. There is no default customer rate. The Pricing service changes the category rate only and the booking model stores fare snapshots. This was checked in source, with no live booking mutation used to test it.

## 10. API integration

| Surface | Requests |
|---|---|
| Account lists and details | `GET /api/accounts` with `role,search,page,size` and supported status filter, plus `GET /api/accounts/{id}`. |
| Account creation and updates | `POST /api/accounts` uses Admin JSON or Driver multipart `account,icImage,licenceImage`. `PATCH /api/accounts/{id}` uses supported JSON fields or multipart `account,licenceImage`. |
| Customer decision | `POST /api/accounts/{id}/verification` with `VERIFIED` or `REJECTED` and required rejection reason. |
| Vehicle lists and details | `GET /api/vehicles` with `search,categoryId,status,roadtaxValid,page,size` and `GET /api/vehicles/{id}`. |
| Vehicle create and update | `POST /api/vehicles` with `vehicle,roadtaxImage`. `PATCH /api/vehicles/{id}` with JSON or the same multipart parts for replacement. |
| Category rates | `GET /api/vehicle-categories`, `PUT /api/vehicle-categories/{id}/pricing`. |
| Private images | Bearer-only binary retrieval through `/api/accounts/{id}/documents/IC`, `/LICENCE` and `/api/vehicles/{id}/documents/roadtax`. Object URLs are revoked on close or replacement. |

List errors have retry states. Failed writes keep the modal and form state. The centralized client handles 401 by clearing the session. Backend error detail is shown for rejected writes. JPEG and PNG file MIME and extension are checked in the browser. The server determines effective size and content validity. Multipart boundaries are set by the browser.

## 11. Business rule validation

- Checked account roles, Pending transitions, profile shapes and file names against AccountController, AccountService and DTOs.
- Checked the vehicle statuses, association rules, filtered reads and held/confirmed reservation conflict against VehicleController, VehicleService and the schema. No unlink controls were added.
- Checked category rates and preserved fare snapshots against PricingService, BookingService and the booking model. Production does not use fixture values.
- Verified browser contract wiring using intercepted responses with synthetic records and images. No synthetic writes were sent to the development database.

## 12. Visual screenshots and comparison

Screenshots show the production React UI with intercepted synthetic data. I opened the approved Hub references A-12, A-16, A-19, A-27, A-28 and A-42 and compared the rendered pages. The navy sidebar, teal actions, neutral surfaces, compact tables and fixed modal header/footer are carried over. Production uses two form columns with single-column collapse on narrow screens. Details open in dialogs, search controls use explicit supported backend filters, and file selectors replace demo controls. Pricing shows server rate columns rather than prototype examples. External font requests were blocked during capture, so browser fallback typography may differ slightly.

| Surface | Screenshots |
|---|---|
| Customers | [List](phase-9c-screenshots/01-customers.png), [Individual detail](phase-9c-screenshots/02-individual.png), [Corporate detail](phase-9c-screenshots/03-corporate.png), [Update](phase-9c-screenshots/04-update-customer.png), [Verify](phase-9c-screenshots/05-verify.png), [Reject](phase-9c-screenshots/06-reject.png) |
| Drivers | [List](phase-9c-screenshots/07-drivers.png), [Create](phase-9c-screenshots/08-create-driver.png), [Update](phase-9c-screenshots/09-update-driver.png) |
| Vehicles | [List](phase-9c-screenshots/10-vehicles.png), [Create with Driver selected](phase-9c-screenshots/11-create-vehicle.png), [Update](phase-9c-screenshots/12-update-vehicle.png) |
| Admin Accounts | [List](phase-9c-screenshots/13-admins.png), [Create](phase-9c-screenshots/14-create-admin.png) |
| Pricing | [Configured and unconfigured](phase-9c-screenshots/15-pricing.png), [Edit](phase-9c-screenshots/16-edit-pricing.png), [Configure](phase-9c-screenshots/17-unconfigured.png) |

## 13. Actual build and test results

| Check | Result |
|---|---|
| React production build | **Pass.** Vite 6.4.6 transformed 42 modules with `npm run build`. |
| Browser automation | **Pass with intercepted APIs.** Customer pagination, empty state, details, update, approval, rejection and stale 409. Driver mandatory multipart images, account conflicts, validation, 403, 413, protected documents and update. Vehicle preselection, capacity validation, duplicate and association conflicts, retry, roadtax preview, update and reservation conflict. Admin creation and update, ordinary Admin direct-route denial, both roles reaching Pricing, invalid rate, confirmed update and displayed response. Checked narrow dialog width, modal-body scrolling, Escape and protected 401 redirect. No page exceptions in the successful run. |
| Database integration tests | No isolated credentialed database test or live mutation was run. Backend outcomes shown in error fixtures exercise frontend recovery. Persistence and concurrency require isolated integration coverage. |

## 14. Live database verification

PostgreSQL listened on 5432. Port 8080 was owned by a Java process, and GET `/api/accounts/me` without a token returned HTTP 401. The portal on port 5173 returned HTTP 200. These checks establish the listeners and unauthenticated response. They do not establish the datasource, migrations, role privileges or authenticated profile. A secure local terminal was opened with a password-hidden, read-only `psql` prompt for `diladrive_v2_owner`. No catalog results were available at report time. The owner agreed to check both portal roles locally. Successful login and profile retrieval had not been confirmed at report time. Credentials and tokens were not collected through chat or automation. The existing services and database were left running as found.

## 15. Blockers and unsupported features

Authenticated live acceptance needs secure DB verification and successful existing Admin and Super Admin login and profile retrieval. Customer creation/activation/reconsideration, staff state changes, promotion, password resets, deletion, vehicle unlink and automatic replacement, pricing history, discounts, payments and later operational modules remain outside the implemented surface.

## 16. Final acceptance and Phase 9D readiness

The frontend implementation and visual review are delivered for Phase 9C. Frontend build and intercepted browser checks passed. Live database and authorization acceptance remain pending. Phase 9D awaits explicit approval.
