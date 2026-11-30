# Phase 7 Quotation and Business Documents

## Existing implementation and scope

Phase 5 already locked bookings before approval and checked required quotations and Corporate purchase orders. It also blocked edits that would invalidate a recorded document. Phase 6 already confirmed final charges using the booking's archived rates, and protected those charges after invoice issuance. The existing four JPA models map to the `quotation`, `purchase_order`, `invoice` and `receipt` tables. The schema enforces booking and quotation identity for a linked PO, one current quotation per booking, unique revisions, and one immutable Invoice per Trip and Receipt per Invoice.

The verified pre-change checkpoint is `.phase2-local/phase7-before.zip`. Its SHA-256 is `FB2E74C2EB762EA419371E2D56205E5937927E39C5679B16313948E109692B22`. The implementation follows the existing [package-by-layer MVC architecture](MVC_REFACTORING_REPORT.md). Controllers delegate to transactional services, repositories own persistence, and DTOs and mapping keep JPA and private paths out of HTTP payloads.

## Quotation lifecycle and purchase orders

- Admin and Super Admin create drafts against pending bookings for Individual or Corporate Customers. The booked fare determines the quotation amount. Admin can edit a draft's validity and terms. Issuance records the issuer, time and document snapshot.
- The Customer can read issued revisions for their own booking and respond while the current quotation is issued, valid, and reconciles to the pending booking. Rejection requires a reason. Expired issued quotations display as `EXPIRED`; the state is persisted when Admin starts the replacement revision. A replacement for an issued quotation retains the previous quotation and marks it `SUPERSEDED` when it is still valid. An approved quotation requires a separately agreed correction process. Approval leaves the booking pending for Admin verification and assignment.
- An Admin can record a Corporate Customer's external PO against a pending booking. The amount must equal the booking estimate. When an approved quotation applies, the PO links to it and both amounts must match. The API records one original per booking and returns a conflict for a second one. PO replacement and correction require a separate policy.
- Purchase orders are accepted as static PDF only, up to 5 MiB and 50 pages. Validation parses PDF structure and rejects encrypted documents, actions, forms, annotations, attachments and external stream sources. The exact accepted bytes are stored under an opaque key. A transaction rollback removes a newly stored file. Keep the private storage directory outside public web roots. The application uses the [Apache PDFBox core library](https://pdfbox.apache.org/) under Apache License 2.0.

## Invoices and receipts

An Invoice requires a completed Booking and Trip, confirmed final charges, and no existing Invoice. Its immutable snapshot includes the base fare, actual toll and parking, extra minutes and charge, and confirmed total. The extra charge is the difference between the confirmed total and the other confirmed amounts. A later category rate change has no effect. An Invoice total is supplied by the Trip even if a client sends a request body.

Receipt issuance is the Admin's acknowledgment that the full Invoice amount was received externally. The payment date cannot be in the future. A reference can be supplied when applicable to the payment method. One Receipt can be issued per Invoice. The receipt stores its immutable payment fields and uses archived customer, company and trip data from the Invoice. The existing Receipt schema records the issuer's account ID, which is what the receipt PDF displays. The schema has no receipt-specific name or letterhead snapshot.

All document writes lock the Booking first. Quotation responses recheck the customer's active account under lock. Invoice issuance locks the Trip in the same order as charge confirmation. Receipt issuance serializes on the parent Booking and PostgreSQL enforces uniqueness again. Notifications use the existing Notification table inside the business transaction. Issuance and PO notices go to the Customer, and quotation response notices go to active Admins and Super Admins. Notification links open the booking and use the existing unread convention.

## REST contracts

Use the existing bearer token. Mutation endpoints require an active Admin or Super Admin except for the quotation response, which requires the active Customer who owns the booking.

| Operation | Endpoint | Success |
|---|---|---:|
| Create draft or next permitted revision | `POST /api/quotations?bookingId={bookingId}` | 201 |
| Update draft | `PUT /api/quotations/{id}` | 200 |
| Issue draft | `POST /api/quotations/{id}/issue` | 200 |
| List booking quotations | `GET /api/quotations?bookingId={bookingId}` | 200 |
| Read quotation | `GET /api/quotations/{id}` | 200 |
| Respond to quotation | `POST /api/quotations/{id}/response` | 200 |
| Record external PO | `POST /api/purchase-orders?bookingId={bookingId}` | 201 |
| Read PO | `GET /api/purchase-orders/{id}` | 200 |
| Preview or download original PO | `GET /api/purchase-orders/{id}/pdf?download=true` | 200 |
| Issue Invoice | `POST /api/invoices?tripId={tripId}` | 201 |
| Issue Receipt | `POST /api/receipts?invoiceId={invoiceId}` | 201 |
| List business documents | `GET /api/business-documents` | 200 |
| Read business document | `GET /api/business-documents/{type}/{id}` | 200 |
| Preview or download PDF | `GET /api/business-documents/{type}/{id}/pdf?download=true` | 200 |

Send a quotation draft body such as `{"validUntil":"2035-01-01T01:59:00Z","terms":"Synthetic terms"}`. The response includes `id`, `bookingId`, `number`, `revision`, `status`, `amount` and `validUntil`; issuance and response also populate the corresponding timestamps and snapshot. Issue with an empty body. A response body is `{"decision":"APPROVE"}` or `{"decision":"REJECT","rejectionReason":"Service date changed"}`.

PO recording uses multipart parts `metadata` with media type `application/json` and `document` with media type `application/pdf`. Synthetic metadata may be `{"reference":"SYN-PO-1","date":"2034-12-31","amount":0.12}`. Optionally send `quotationId` and `remarks`. The response includes the PO and booking IDs, external reference, date, amount, and recorded time. The original file can be fetched separately.

Issue an Invoice with an empty body. The response includes the Invoice reference as `number`, `tripId`, `bookingId`, `amount`, `issuedAt` and `snapshot`. A synthetic Receipt body is `{"amountReceived":3.49,"paymentMethod":"Transfer","paymentDate":"2035-01-01T00:00:00Z","paymentReference":"SYN-BANK"}`. The response includes the Receipt and Invoice IDs, reference, received amount, payment information, issuer and issue time. Admin-only notes are available in the PO and Receipt details.

The document list takes `type` (`QUOTATION`, `PURCHASE_ORDER`, `INVOICE`, `RECEIPT`), `reference` (case-insensitive literal booking-reference substring), inclusive `from` and `to` dates in Malaysia time, zero-based `page` and `size` (1–100, default 20). Dates use document issue or recording time. Draft quotations lack an issue time and appear in unbounded Admin lists. Responses contain `items`, `page`, `size` and `total`. Each item includes its type, ID, booking ID and reference, document reference, amount and document time. Detail responses contain the document `type` and type-specific `document` object.

Admins can read all records. Customers can read only their own and cannot access quotation drafts. Drivers receive HTTP 403. Inaccessible or absent documents return 404, invalid requests return 400, expired or conflicting writes return 409, and oversized PO files return 413. The PDF endpoint uses inline disposition by default and attachment when `download=true`. PDF responses use no-store caching and contain no private storage key.

## Files changed

- Added `QuotationController`, `PurchaseOrderController`, `InvoiceController`, `ReceiptController` and `BusinessDocumentController` in `controller` and their corresponding services and repositories in the existing layer packages.
- Extended the four existing models `Quotation`, `PurchaseOrder`, `Invoice` and `Receipt`. Added the input and response records in `dto` and `DocumentMapper` in `mapper`.
- Updated `AssignmentService` and `BookingDocumentRepository` to check the PO amount and the associated quotation when present. Updated `PrivateFiles` and `LocalPrivateFiles`, and added `PdfUploadValidation`, `DocumentPdf` and `PrivatePdfResponse`.
- Updated `backend/pom.xml` and `application.properties` for PDFBox and optional company details. Extended `Phase5IntegrationTest.java` to reuse the isolated PostgreSQL booking and trip fixtures. Updated the README with a link to this consolidated report.

## PDF rendering and limitations

Generated PDFs use a shared provisional A4 renderer and the issuance-time snapshot. Each Quotation and Invoice keeps its own customer, route, company details and issuer snapshot. The original uploaded PO and the immutable monetary and payment fields support historical retrieval. Generated PDFs preserve the stored field values across profile and company configuration changes. The provisional PDF uses a standard PDF font with limited character coverage. Characters outside that font's encoding are rendered as `?`. JSON detail retains the original Unicode text. Receipt display uses the issuing account ID because the schema lacks a Receipt issuer name snapshot.

The layout includes the Fadilah Transportation letterhead as text. It uses the approved company details supplied through configuration when present. Official logos, signature, company registration, address, tax data, bank data and official terms require approved company information or assets. Existing issued documents with incomplete legacy snapshots can display only the historical fields that were recorded.

Approved quotation corrections, PO replacement, Invoice voiding or correction and Receipt correction remain open policy decisions. Production booking creation still depends on an approved road routing provider.

## Executed verification

`mvn -f backend/pom.xml clean package` succeeded against a fresh isolated PostgreSQL 18.6 database with **76 tests passed, zero failures, zero errors and zero skips**. This preserves the 69-test baseline and adds seven Phase 7 tests. Flyway applied the two existing migrations and Hibernate validated the schema. Flyway emitted its existing warning that PostgreSQL 18.6 is newer than the version it has tested.

| Stage | Result on PostgreSQL | Coverage |
|---|---|---|
| UC018 Manage Quotation | 1 passed | Admin-only drafting, draft update, fare snapshot, issue and preserved superseded revision. |
| UC019 Respond to Quotation | 1 passed | Draft response rejection, ownership, validity boundary, required rejection reason, concurrent approval and Phase 5 approval dependency. |
| UC020 Manage Purchase Order | 1 passed | Corporate restriction, static original PDF, invalid and active PDF rejection, authorized byte-for-byte download, duplicate protection and Phase 5 approval dependency. |
| UC021 Generate Invoice | 1 passed | Role, completed-trip and confirmed-charge guards, concurrent issuance, persisted amount and breakdown, one notification, financial immutability. |
| UC022 Generate Receipt | 1 passed | Existing Invoice, role, rejected partial amount, concurrent issuance, persisted full amount, one notification and Receipt immutability. |
| UC023 View Business Document | 1 passed over HTTP | End-to-end Quotation, PO, Invoice and Receipt workflow, role and ownership checks, draft visibility, pagination, type/reference/date filters, summary and detail, inline and attachment PDFs, and exact original PO bytes. |
| PO transaction rollback | 1 passed | Forced rollback removed the storage file, database row and notification, and a subsequent retry succeeded. |

The UC023 smoke test sent network requests to a real embedded Tomcat server running on an ephemeral localhost port. It parsed and rendered three generated PDFs. The inspected samples carried the provisional letterhead and preserved the synthetic customer name after a profile update. The sample Quotation totaled MYR 0.12, and the sample Invoice and Receipt totaled MYR 3.49. Synthetic PDFs and renderings were saved to `.phase2-local/phase7-samples/`.

The packaged executable separately passed login, listing and PDF download for all four persisted document types. A PostgreSQL query confirmed the archived customer name and the Quotation, PO, Invoice and Receipt amounts. A duplicate Invoice request returned HTTP 409. The packaged smoke harness's initial five-second timeout elapsed during PDF retrieval. A rerun with a 30-second timeout passed.

During testing, the first Invoice run could not reach the stopped isolated PostgreSQL process. After restarting it, the Invoice assertion was adjusted for equivalent JSON numeric scales. The HTTP workflow found that the JDBC document time was returned as `Instant`; the projection now uses that type. The rollback test explicitly flushes JPA before querying for the in-flight notification. The reruns passed.

### Database regression

- A separate fresh PostgreSQL database applied the two existing Flyway migrations. The byte-level checkpoint comparison matched all six schema, migration and verification files.
- `verify_schema.ps1` confirmed 14 domain tables, 155 ERD and dictionary columns, 26 direct foreign keys and two composite foreign keys.
- `test_constraints.sql` passed 57 CHECK constraints and four additional cases, 26 direct foreign keys, 30 primary and unique constraints, 108 required columns, and reservation, document, partial uniqueness and composite-key guards.
- `test_concurrent_reservations.ps1` confirmed that the second writer waited and then failed with SQLSTATE `23P01`. One hold remained.

## Setup

Use the [existing setup](../README.md) with a separate V2 PostgreSQL database, configured JWT and scheduling buffer, and a writable `DILADRIVE_PRIVATE_FILES_DIR`. Set `DILADRIVE_DOCUMENTS_COMPANY_DETAILS` only when approved company details are available. The document layout is provisional. The business owner still needs to approve official company details, letterhead assets and templates.

```powershell
$env:DILADRIVE_RUN_DB_TESTS = 'true'
mvn -f backend/pom.xml clean package
java -jar backend/target/diladrive-api-2.0.0.jar
```

Phase 7 ends here. Phase 8 awaits approval.
