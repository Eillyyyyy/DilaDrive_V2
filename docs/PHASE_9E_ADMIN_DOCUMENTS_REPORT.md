# DilaDrive V2 Phase 9E Admin Documents Report

## 1. Implementation summary

The React Admin portal now supports quotations, purchase orders, invoices, receipts, protected document previews and notifications. Booking and Trip details surface related documents and eligible actions. The portal runs locally at [127.0.0.1:5173](http://127.0.0.1:5173/).

## 2. Checkpoint

The pre-edit archive is `C:/Users/syafi/AppData/Local/Temp/diladrive-9e-before-ba2390e2-c7a5-4239-b254-cbef29c1fa45.zip`. It has 207 entries and SHA-256 `85F32C4725AF9C68E884C585951767F266D251C3A9601CC42B7F094060C06417`. Extract it into a separate directory to review or recover the source snapshot. Reproducible build directories were excluded.

## 3. Files created and modified

| Area | Files and changes |
|---|---|
| Document UI | `pages/Documents.jsx`, `components/DocumentSupport.jsx`, `style.css` under `web-admin/src` provide lists, editor and review dialogs, related documents and protected PDF handling. |
| Routing and state | `main.jsx`, `routes/navigation.js`, `api/client.js`, `hooks/useResource.js` and `pages/Notifications.jsx` wire authenticated routes, link validation, response headers and refreshes. |
| Existing Admin screens | `pages/{Accounts,Vehicles,Bookings,Assignments,Trips}.jsx` open linked records and surface persisted operations data. |
| Spring MVC | `BookingView`, `TripView`, `BookingMapper`, `TripMapper`, `Booking`, `BookingService`, `AssignmentService` and `WebSecurityConfiguration` expose persisted fields and allow the portal to read the PDF filename header. |
| Verification | `Phase5IntegrationTest.java` covers the added read fields and authorization. This report and `phase-9e-screenshots/` record the results. |

## 4. Use case coverage

| Use case | Admin coverage |
|---|---|
| UC018 Manage Quotation | Create and edit drafts, review, issue and view revision history. Customer responses are scheduled for Customer Mobile. |
| UC020 Manage Purchase Order | Record and review an eligible Corporate booking’s purchase order and uploaded PDF. |
| UC021 Generate Invoice | Review the confirmed trip charge snapshot, generate and retrieve the invoice. |
| UC022 Generate Receipt | Confirm a full payment received outside the portal, generate and retrieve the receipt. |
| UC023 View Business Document | Browse the four document types, view detail and access eligible protected PDFs. |
| UC024 View Notification | Unread count, dropdown, paged inbox, individual mark-read and supported record links. |

## 5. Phase 9D read-contract corrections

| Persisted field | Portal use and access |
|---|---|
| Booking `createdAt` | Booking detail displays the stored creation time. |
| Admin booking `assignment` | Shows held or confirmed resource identities, persisted reservation interval and recorded confirmation time. Existing `assignedResource` keeps its confirmed-only semantics. |
| Admin trip fields and history | Displays proof upload time, assignment confirmation time and persisted historical reservation intervals where available. |

Integration assertions verify both Admin roles can see held identities and that customers cannot see them before confirmation. Missing timestamps remain unavailable. The implementation uses existing PostgreSQL fields and Flyway migrations.

## 6. Quotation Management

Eligible Individual and Corporate bookings can start a draft. The detail shows validity, status, stored amounts, customer decision when present and revision history. Drafts can be edited before issuance. A new revision follows the backend’s status rules. A current approved quotation blocks revision, and a required quotation must be approved before the dependent workflow proceeds.

## 7. Purchase Order Management

Recording is available for eligible pending Corporate bookings. The booking relationship and the required approved quotation are validated by the server. The purchase order amount must match the stored estimate. The portal sends JSON metadata and a PDF as multipart form data and surfaces server validation or duplicate conflicts.

## 8. Invoice Management

An eligible completed trip must have confirmed final charges. Review displays the stored fare snapshot and generation uses the trip ID. The portal checks for an existing invoice and handles the server conflict if concurrent requests race.

## 9. Receipt Management

An existing invoice is required. The form records the payment amount, method, date and reference as applicable, validates the full amount and requires manual confirmation before submission. Payment timestamps entered in the portal use Malaysia time. Duplicate receipts are guarded by the portal and server. Payment collection and partial receipts are outside the supported workflow.

## 10. Business Documents and PDF handling

Business Documents provides four tabs. The index pages on the server and filters by type, booking reference and date range. The quotation status filter applies to the current page and is labelled accordingly. PDF requests use the authenticated API. The preview and download use the returned PDF blob, release the object URL after use and honour the server’s `Content-Disposition` filename when supplied. The browser can fall back to download if embedding is unavailable. Purchase order previews use the stored upload. Generated invoices and receipts use the current backend PDFs.

## 11. Notification Management

The header and inbox show server unread counts, supported notification types, individual mark-read and inbox pagination. Deep links validate recognized routes and record IDs and retain the destination’s role checks. Missing records and unauthorized destinations have their own feedback. Bulk mark-read and Firebase push delivery lack a completed integration.

## 12. Booking and Trip integration

Booking details link to related documents and offer quotation and purchase order actions when eligible. Trip details show stored proof and assignment times alongside final charges and link to invoice or receipt workflows when their prerequisites are met. The server revalidates prerequisite state on mutation.

## 13. API contracts and business rules

Paths are relative to `/api` and use the existing Bearer session.

| Workflow | Contract |
|---|---|
| Quotation | `GET /quotations?bookingId=…`, `POST /quotations`, `PUT /quotations/{id}`, `POST /quotations/{id}/issue`. The server owns validity, revision and approval state. |
| Purchase order | `POST /purchase-orders` with `metadata` and `document` multipart parts. The server validates Corporate eligibility, relationship, PDF and amount. |
| Invoice | `POST /invoices?tripId=…`. Uses the stored confirmed fare and allows one invoice per trip. |
| Receipt | `POST /receipts?invoiceId=…`. Requires confirmed full payment and allows one receipt per invoice. |
| Documents | `GET /business-documents` and `GET /business-documents/{type}/{id}` for lists and details. `GET /business-documents/{type}/{id}/pdf` enforces record access. |
| Notifications | `GET /notifications`, `GET /notifications/unread-count` and individual mark-read through the existing notification controller. |

## 14. Visual screenshots and comparison

All 16 images are actual Chrome renders of the local React application with intercepted API responses and synthetic records. The PDF preview fixture is synthetic. Compared with handoff screens A-20 through A-26 and A-29, the portal retains the navy sidebar, turquoise actions, light content surface, document tables and review patterns. The list uses the supported booking-reference and date filters and a page-scoped status select. The handoff’s cross-field search, global status counts and prototype controls are absent. Forms use the existing responsive Admin dialogs.

| Workflow | Captures |
|---|---|
| Quotations | [List](phase-9e-screenshots/01-quotations.png), [create](phase-9e-screenshots/02-create-quotation.png), [review and issue](phase-9e-screenshots/03-issue-quotation.png), [detail](phase-9e-screenshots/04-quotation-detail.png) |
| Purchase orders | [List](phase-9e-screenshots/05-purchase-orders.png), [record](phase-9e-screenshots/06-record-po.png), [preview](phase-9e-screenshots/07-po-preview.png) |
| Invoices | [List](phase-9e-screenshots/08-invoices.png), [generate](phase-9e-screenshots/09-generate-invoice.png), [preview](phase-9e-screenshots/10-invoice-preview.png) |
| Receipts | [List](phase-9e-screenshots/11-receipts.png), [generate](phase-9e-screenshots/12-generate-receipt.png), [preview](phase-9e-screenshots/13-receipt-preview.png) |
| Documents and notifications | [Unified Documents](phase-9e-screenshots/14-business-documents.png), [dropdown](phase-9e-screenshots/15-notification-dropdown.png), [inbox](phase-9e-screenshots/16-notification-inbox.png) |

## 15. Actual build and test results

| Verification | Passed | Failed | Skipped | Evidence |
|---|---:|---:|---:|---|
| `npm run build` | 1 | 0 | 0 | Vite compiled 49 modules. |
| Chrome intercepted browser scenario | 1 | 0 | 0 | One script with workflow assertions covers quotations, PO, invoice and receipt guards, PDF previews and filenames, notification routing, pagination, access errors, narrow modal layout, session expiry and destination smoke checks. |
| Maven `Phase5IntegrationTest` | 38 | 0 | 0 | Temporary PostgreSQL 18 and isolated files tested server document rules, access and PDFs, plus booking, assignment and trip regressions and the additive DTO assertions. |

Phase 9B–9D browser verification in this phase was a route and session smoke check with intercepted data. Existing management mutations were not repeated against the development database.

## 16. Live database verification

The Admin app returned HTTP 200 on port 5173. The backend answered HTTP 401 to an unauthenticated probe earlier in the phase, but port 8080 was unreachable during the final check. Development datasource identity, Flyway history, table counts and authenticated document workflows remain unverified. A read-only PostgreSQL prompt was opened and produced no catalog results by report time. The owner’s prior confirmation that both administrator roles opened Dashboard applies to Phase 9D. This phase made no synthetic mutations against the development database.

## 17. Final Admin Web audit

All 14 destinations rendered in the intercepted Chrome smoke check. The table records contract coverage, with runtime limitations in sections 15 and 16.

| Destination | Connected actions and limits |
|---|---|
| Dashboard | Existing authenticated operational reads and links. |
| Booking Calendar | Stored booking and trip reads and record links. |
| Bookings | List, detail, authorized decisions and related documents. |
| Customers | Account list, profile and authorized verification actions. |
| Drivers | Account list, profile, protected documents and authorized verification actions. |
| Vehicles | Vehicle list, detail and authorized management actions. |
| Assignments | Approval, rejection, replacement and authorized persisted resource reads. |
| Trips | Stored timeline, protected proof, final charge confirmation and document links. |
| Quotations | Draft, edit, review, issue and history. |
| Business Documents | Document index, detail, PO upload, invoice and receipt generation, protected PDF. |
| Pricing | Existing category pricing read and authorized update. |
| Admin Accounts | Super Admin account management. |
| Settings | Existing session and profile information. Broader configuration remains outside the current Admin contract. |
| Notifications | Unread count, list, mark-read and authorized record links. |

## 18. Remaining blockers

- Restart the Spring Boot service with the intended local datasource, verify the development catalog and perform authenticated end-to-end acceptance with Admin and Super Admin.
- Customer Mobile booking estimate and creation require an approved road routing provider and configured category pricing.
- Firebase push delivery requires separate configuration and device testing. The in-app inbox is implemented.
- Official document template approval and target-browser PDF acceptance remain open. Backend generated PDF content was validated in isolation.

## 19. Readiness for Phase 10A Flutter Foundation

The Admin implementation, local frontend build, intercepted browser checks and isolated backend regression suite are complete. Live Admin acceptance remains open. Flutter work is pending explicit approval for Phase 10A.
