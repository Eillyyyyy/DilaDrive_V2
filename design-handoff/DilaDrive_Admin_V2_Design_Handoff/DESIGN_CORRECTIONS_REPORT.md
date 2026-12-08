# DilaDrive V2 design corrections report

| Issue | Correction | Screen IDs |
|---|---|---|
| Driver and Vehicle page forms | Fixed header and footer, scrolling body, desktop columns, inline validation and document previews. Separate Driver creation followed by optional Vehicle registration and linking. | A-16, A-19, A-34, A-35 |
| Admin form gallery coverage | Super Admin create and update account modals. | A-28, A-36, A-37 |
| Customer account coverage | Individual and Corporate detail and update states. Pending, Verified and Rejected badges and rejection reason. | A-12, A-13, A-38–A-42 |
| Admin list pagination | Page number, size, totals and Previous/Next with existing search and filters. | A-04, A-12, A-14, A-17, A-28, A-47 |
| Pricing permissions and states | Admin and Super Admin, mock configured and unconfigured states, edit, validation, confirmation and success. | A-27, A-43–A-46, A-48 |
| Missing Corporate PO | Owned Corporate list filter, detail, preview and unauthorized state. Admin records the external PO. | C-33, C-49, C-50, C-56, C-58 |
| Customer profile editing | Individual and Corporate forms use the fields in AccountInput. | C-41–C-43, C-48 |
| Booking alternatives | Five steps, no vehicle, unconfigured rate, routing failure, past pickup, conflict, edit, fare confirmation, cancel and original preserved on failure. | C-16–C-26, C-51–C-55 |
| Trip interaction and navigation | Read-only Admin and Customer progress. Driver milestones, proof and retry. Five Customer tabs with one shared inbox. | A-11, C-01, C-37, C-57, D-07–D-14 |

## Actor corrections

- UC001 covers Customer registration, Admin creating Driver and Super Admin creating Admin. Login is supporting.
- UC006 belongs to Admin. Driver linked vehicle is a supporting, read-only feature.
- UC015 belongs to Admin, Customer and Driver.
- UC016 and UC017 belong to Driver. Admin views recorded milestones and proof.
- UC023 belongs to Admin and Customer and covers Quotation, Purchase Order, Invoice and Receipt.
- UC025 belongs to Admin, including inherited Super Admin permissions.

## Contracts requiring verification

- Customer activation, deactivation and reconsideration. Verification decisions in the current backend require Pending status.
- Staff status actions, Driver linked vehicle authorization and Vehicle registration/link sequencing.
- Quotation replacement or revision. The current booking service can block updates when existing documents require revision.
- Target-environment authorization, pagination, PDF delivery and error payloads. Prototypes use mock data.
