# DilaDrive V2 Phase 9D Admin Operations Report

## 1. Implementation summary

The React Admin portal at [http://127.0.0.1:5173/](http://127.0.0.1:5173/) now includes Booking Calendar, Bookings, Assignments and Trips, with authorized record dialogs, decision workflows, protected proof and final charge confirmation. It reuses Phase 9B authentication and the Phase 9C list and modal components. Login, account management, pricing, Flutter, backend source and development schema stayed in place.

## 2. Checkpoint

Before editing production files, archived the current Admin worktree, including uncommitted features and excluding reproducible `node_modules` and `dist`. Archive `C:/Users/syafi/AppData/Local/Temp/diladrive-9d-before-e60f39ab-f824-418c-947b-be402777fdbd.zip` contains 30 entries. SHA-256 `74CCEC439AD8AE3EF21BA4AF3DD34DCE583ECFE985C31B502A41A7B243AF95E9`. Extract into a separate folder to review or recover.

## 3. Files created and modified

| File | Changes |
|---|---|
| `web-admin/src/pages/{Calendar,Bookings,Assignments,Trips}.jsx` | Operations lists, detail, calendar, decisions, reassignment, trip timeline, proof and final charges. |
| `web-admin/src/components/{Operations,Management}.jsx` | Shared operations filters, summaries and server resource states. Reuses management list and modal primitives. |
| `web-admin/src/hooks/useResource.js`, `utils/format.js` | Abortable multi-page reads, refresh keys and date grouping in Malaysia time. |
| `web-admin/src/main.jsx`, `routes/navigation.js`, `pages/{Dashboard,Notifications}.jsx` | Authenticated detail routes, supported Dashboard reads and notification targets. |
| `web-admin/src/style.css` | Calendar and timeline styles from the handoff plus responsive operations styles. |
| `docs/PHASE_9D_ADMIN_OPERATIONS_REPORT.md`, `docs/phase-9d-screenshots/` | This consolidated report and rendered captures. |

## 4. Use case coverage

| Use case | Evidence |
|---|---|
| UC009 View Booking | Server-filtered/paged list, month/week calendar, authorized booking details. |
| UC012 Verify Booking | Pending-only decision UI, backend contract, approval and rejection tests. |
| UC013 Assign Driver and Vehicle | Atomic approval using the existing hold or a server-listed replacement. Read limits documented below. |
| UC014 Reassign Trip | Current assignment ID, eligible replacement, emergency/reason, server conflict and refreshed history. |
| UC015 View Trip | Role-scoped list and detail, read-only timeline, protected proof and assignment history. |

Customer booking writes, Driver status or proof writes, and Phase 9E document generation are outside this phase.

## 5. Booking Calendar

Month and week show seven columns, status colors, day counts, stored pickup time, reference and customer. Month caps the visible events per cell and opens a day dialog for overflow. Week shows the full week. Previous, next and Today update the visible range. All pages of the displayed range are requested and deduplicated by booking ID. Pickup-day bucketing and time display use Asia/Kuala_Lumpur. The summary cards use distinct server totals for all, today's pickups, Pending and Assigned.

## 6. Booking Management

Supports booking reference search, status and inclusive pickup-date filters with server pagination. Booking detail shows stored route and distance, scheduling buffer, passenger and luggage information, fare snapshots, document requirements, verified-by ID, decision and rejection reason. The authorized account read supplies customer type, contact and verification details. The booking creation date is absent from BookingView. Quotation and PO reads show recorded evidence. The backend decides whether they satisfy the approval gates.

## 7. Verification and Assignment

Verify and Assign sends one `APPROVE` decision. Leaving replacement blank requests reuse of the existing hold. Eligible alternatives are scoped by the backend to the booked category. The selected replacement can be inspected through authorized Vehicle and Driver reads for capacity and expiry dates. Rejection requires a reason and sends `REJECT` through the same endpoint. The backend owns hold release, trip creation and notifications. The UI refreshes booking/list or calendar totals only after a successful response.

Assignments uses the booking list as its source. Pending booking rows identify the temporary hold workflow. Other rows show the current resource and corresponding state when returned. Trip detail provides actual historical assignment IDs, drivers, vehicles and statuses. This is a booking-indexed view because there is no global assignments endpoint. Held identities, per-assignment reservation timestamps and assigned timestamp are absent from the relevant DTOs. The detail labels the occupied period as an estimate derived from stored pickup, estimated end and buffer.

## 8. Reassignment

The modal shows the current resource and estimates time remaining locally for guidance. It reads eligible pairs and the expected assignment ID from the server, and submits the selected pair, emergency flag and reason. The backend enforces the 120-minute threshold, cutoff and post-pickup rule. A conflict refreshes the booking and eligible options while preserving draft values. On success the booking, trip and history are fetched again. The existing assignment is retained in backend history.

## 9. Trip Management

Trip search uses booking reference, status and pickup range. It uses server pagination with Admin-scoped reads. The six-milestone view displays all timestamp fields returned by TripView. Assigned is shown without a timestamp because that field is absent. Progress controls belong to the Driver client.

## 10. Proof of Service and final charges

Privately retrieves one proof image as a Bearer-authorized Blob. The reused preview supports download, revokes temporary object URLs and handles unavailable evidence. The proof upload timestamp is absent from the Trip DTO and response headers. Completed trips with unconfirmed charges allow entry of actual toll, parking and extra minutes. The server previews the itemized result and a separate confirmation submits those values. The confirmed response is re-read in trip detail. Base fare and extra-hour rate come from stored snapshots. Invoice, receipt and payment actions are outside this phase.

## 11. Dashboard and Notifications

Dashboard booking rows open their detail, and the assigned-pickups panel lists five server-returned assigned pickups from today in Malaysia time. It is labelled as a list rather than an upcoming total. Count cards use server totals. Driver availability remains unavailable. Notification clicks mark each unread item through the existing endpoint, then navigate to valid Booking or Trip UUID routes. Authorization remains with the API. Missing or inaccessible records show a retryable error without stale data.

## 12. API integration

| Surface | Existing requests |
|---|---|
| Bookings/calendar | `GET /api/bookings` with `reference,status,from,to,page,size`, and `GET /api/bookings/{id}`. |
| Customer and requirements | `GET /api/accounts/{id}`, `GET /api/quotations?bookingId=…`, and paged `GET /api/business-documents?type=PURCHASE_ORDER&reference=…` filtered by returned booking ID. |
| Decision and replacement | `POST /api/bookings/{id}/decision`, `GET /api/bookings/{id}/replacement-resources`, and `POST /api/bookings/{id}/reassign`. Optional replacement detail reads use `GET /api/vehicles/{id}` and `GET /api/accounts/{id}`. |
| Trip detail/history | `GET /api/trips` with `reference,status,from,to,page,size` and `GET /api/trips/{id}`. Driver-only scope is omitted. |
| Proof and charges | `GET /api/trips/{id}/proof`, `POST /api/trips/{id}/charges/preview`, and `POST /api/trips/{id}/charges/confirm`. |
| Inbox | Existing `GET /api/notifications`, `GET /api/notifications/unread-count`, `PUT /api/notifications/{id}/read`. |

## 13. Business rule validation

- BookingService and AssignmentService define visible assignment states, same-category replacements, locked confirmation and resource conflict checks. The frontend does not substitute local eligibility or fare changes.
- ReassignmentPolicy enforces 120 minutes, emergency reason and cutoff. AssignmentService controls passenger-pickup restrictions and preserves the existing trip and history.
- TripService and tests enforce ordered Driver milestones, proof restrictions, snapshot-based final charges and a one-time confirmation. Admin requests use read-only progress endpoints and charge operations only.
- Visual and browser fixtures were intercepted. Backend mutations and concurrency checks ran in a separate database.

## 14. Visual comparison

Opened approved Hub references A-03, A-04, A-07, A-08, A-09 and A-11, and inspected rendered production captures. The navy/teal theme, table styles, colored calendar events, rounded modal panels and milestone timeline carry over. Production adds summary totals above the calendar and uses the shared scrollable dialog for record details. Assignment history shows only fields returned by the API, with availability and eligibility controlled by the backend. Captures use synthetic data and font fallback from blocked external font requests.

| Surface | Screenshots |
|---|---|
| Calendar | [Month](phase-9d-screenshots/01-calendar-month.png), [Week](phase-9d-screenshots/02-calendar-week.png) |
| Booking | [List](phase-9d-screenshots/03-bookings.png), [Detail](phase-9d-screenshots/04-booking-detail.png), [Verify and Assign](phase-9d-screenshots/05-verify-assign.png), [Reject](phase-9d-screenshots/06-reject.png) |
| Assignments | [List](phase-9d-screenshots/07-assignments.png), [History](phase-9d-screenshots/08-assignment-history.png), [Normal reassignment](phase-9d-screenshots/09-reassignment-normal.png), [Emergency reassignment](phase-9d-screenshots/10-reassignment-emergency.png) |
| Trips | [List](phase-9d-screenshots/11-trips.png), [Timeline](phase-9d-screenshots/12-trip-timeline.png), [Proof](phase-9d-screenshots/13-proof.png), [Final charges](phase-9d-screenshots/14-final-charges.png) |

## 15. Actual build and test results

| Check | Result |
|---|---|
| React production build | **Passed.** Vite 6.4.6 transformed 47 modules with `npm run build`. |
| Intercepted Chrome test | **Passed.** Verified month/week, MYT midnight grouping, overflow, multi-page calendar, booking paging/search/filters and detail, held approval and replacement/document conflict states, rejection and stale decisions, assignment history, normal and emergency reassignment, missing reason, cutoff and post-pickup block, conflicts retaining input, read-only Trip detail, protected proof, charge preview and confirmation, notification deep links, missing record, 401 and narrow layout. Captured 14 screenshots. |
| Isolated PostgreSQL and Spring Boot | **Passed.** Eight existing Phase5IntegrationTest cases (0 failures/errors/skipped) ran against disposable PostgreSQL 18 on loopback port 55439 in a temporary checkout. Included booking ownership/calendar filters, atomic held assignment with notifications, document gates, trip detail scopes, private proof and completion, snapshot charges, serialized reassignment/status checks and vehicle deactivation/reassignment locking. PostgreSQL was stopped after the run. |
| Development database writes | No synthetic mutations or concurrency tests ran against the development database. |

## 16. Live database verification

The portal returned HTTP 200 on 5173 and the backend returned HTTP 401 for unauthenticated `/api/accounts/me` on 8080. The owner confirmed that **both existing Admin and Super Admin accounts opened Dashboard** in the local portal. Phase 9B session code requires successful matching active profile retrieval before it renders Dashboard. No token or password was collected. A separate password-hidden local `psql` prompt was opened for `diladrive_v2_owner`; its read-only checks cover ownership, Flyway history, the 14 tables, active administrator counts and local connections. Catalog results had not been received at report time, so exact development datasource and schema are still unverified.

## 17. Remaining blockers

- Current admin DTOs omit held pair identities, booking creation date, assignment timestamps and proof upload timestamp. Historical assignments are per trip. These read gaps need backend contract work if the missing fields are required.
- Production road routing still uses the unavailable fallback unless an approved RoutingService is installed. Stored operations reads work without recalculating distance. Customer booking estimate and creation need approved routing and configured category pricing.
- Live management mutation acceptance remains unverified. Enterprise deployments should validate the actual catalog and datasource against the intended local/target environment.

## 18. Final acceptance and Phase 9E readiness

Frontend build, intercepted UI checks and isolated persistence tests passed. Both existing administrator roles opened Dashboard according to the owner. Record the remaining live catalogue and mutation checks separately from those results. Stop at Phase 9D. Phase 9E requires approval.
