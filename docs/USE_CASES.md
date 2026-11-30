# DilaDrive V2 — Use Cases

| ID | Module | Use case | Actor |
|---|---|---|---|
| UC001 | Account | Create Account | Admin, Super Admin, Customer |
| UC002 | Account | View Account | Admin, Driver, Customer |
| UC003 | Account | Update Account | Admin, Driver, Customer |
| UC004 | Account | Verify Account | Admin |
| UC005 | Vehicle | Create Vehicle | Admin |
| UC006 | Vehicle | View Vehicle | Admin |
| UC007 | Vehicle | Update Vehicle | Admin |
| UC008 | Booking | Create Booking | Customer |
| UC009 | Booking | View Booking | Admin, Customer |
| UC010 | Booking | Update Booking | Customer |
| UC011 | Booking | Cancel Booking | Customer |
| UC012 | Booking | Verify Booking | Admin |
| UC013 | Assignment | Assign Driver and Vehicle | Admin |
| UC014 | Assignment | Reassign Trip | Admin |
| UC015 | Trip | View Trip | Admin, Driver, Customer |
| UC016 | Trip | Update Trip Status | Driver |
| UC017 | Trip | Upload Proof of Service | Driver |
| UC018 | Quotation | Manage Quotation | Admin |
| UC019 | Quotation | Respond to Quotation | Customer |
| UC020 | Documents | Manage Purchase Order | Admin |
| UC021 | Documents | Generate Invoice | Admin |
| UC022 | Documents | Generate Receipt | Admin |
| UC023 | Documents | View Business Document | Admin, Customer |
| UC024 | Notification | View Notification | Admin, Driver, Customer |
| UC025 | Pricing | Manage Pricing | Admin |

Super Admin inherits Admin permissions. UC012 and UC013 are one atomic workflow. Receipt requires manually confirmed full external payment. Incident, payment gateway, payroll and live GPS excluded.
