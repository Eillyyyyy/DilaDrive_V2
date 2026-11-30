# DilaDrive V2 — Final Data Dictionary

14 tables / 25 use cases / 9 modules. PostgreSQL 14+; MYR; timestamps displayed in Asia/Kuala_Lumpur. NULL means optional or not yet applicable. Foreign keys default to NO ACTION. Image URL fields hold private storage keys, never public IC URLs.

## 1. account

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| email | varchar(255) | No | UNIQUE NOT NULL | Login email address |
| password_hash | text | No | NOT NULL | One-way password hash |
| full_name | text | No | NOT NULL | Account holder name |
| phone | varchar(30) | Yes | — | Contact telephone number |
| role | varchar(20) | No | NOT NULL | Authorization role |
| status | varchar(20) | No | NOT NULL | Lifecycle state (see table rules) |
| created_at | timestamptz | No | NOT NULL DEFAULT now() | Timestamp of created |

Additional row rules:
- `role IN ('ADMIN','SUPER_ADMIN','CUSTOMER','DRIVER')`
- `status IN ('ACTIVE','INACTIVE')`
- `email = lower(btrim(email)) AND email <> ''`

## 2. customer

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| account_id | uuid | No | PRIMARY KEY REFERENCES account(id) | Linked account identifier |
| customer_type | varchar(20) | No | NOT NULL | Customer type |
| company_name | text | Yes | — | Company name |
| company_reg_no | text | Yes | — | Company reg no |
| company_address | text | Yes | — | Company address |
| contact_person | text | Yes | — | Contact person |
| verification_status | varchar(20) | No | NOT NULL DEFAULT 'PENDING' | Verification status |
| verified_by | uuid | Yes | REFERENCES account(id) | Account of administrator performing verified |
| verified_at | timestamptz | Yes | — | Timestamp of verified |
| rejection_reason | text | Yes | — | Rejection reason |

Additional row rules:
- `customer_type IN ('INDIVIDUAL','CORPORATE')`
- `verification_status IN ('PENDING','VERIFIED','REJECTED')`
- `customer_type <> 'CORPORATE' OR (nullif(btrim(company_name),'') IS NOT NULL AND nullif(btrim(company_address),'') IS NOT NULL AND nullif(btrim(contact_person),'') IS NOT NULL)`
- `(verification_status = 'PENDING' AND verified_by IS NULL AND verified_at IS NULL AND rejection_reason IS NULL) OR (verification_status = 'VERIFIED' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND rejection_reason IS NULL) OR (verification_status = 'REJECTED' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND nullif(btrim(rejection_reason),'') IS NOT NULL)`

## 3. driver

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| account_id | uuid | No | PRIMARY KEY REFERENCES account(id) | Linked account identifier |
| ic_number | varchar(30) | No | UNIQUE NOT NULL | Ic number |
| ic_image_url | text | No | NOT NULL | Private storage key for ic image |
| licence_number | text | No | NOT NULL | Licence number |
| licence_image_url | text | No | NOT NULL | Private storage key for licence image |
| licence_expiry_date | date | No | NOT NULL | Licence expiry date |

Additional row rules:

## 4. vehicle_category

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| name | text | No | UNIQUE NOT NULL | Name |
| max_passengers | integer | No | NOT NULL CHECK (max_passengers > 0) | Max passengers |
| rate_per_km | numeric(12,2) | Yes | CHECK (rate_per_km > 0) | Rate per km |
| extra_hour_rate | numeric(12,2) | No | NOT NULL DEFAULT 60 CHECK (extra_hour_rate = 60) | Extra hour rate |

Additional row rules:

## 5. vehicle

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| driver_id | uuid | Yes | REFERENCES driver(account_id) | Assigned or associated driver |
| category_id | uuid | No | REFERENCES vehicle_category(id) NOT NULL | Selected vehicle category |
| plate_number | text | No | UNIQUE NOT NULL | Plate number |
| brand | text | No | NOT NULL | Brand |
| model | text | No | NOT NULL | Model |
| passenger_capacity | integer | No | NOT NULL CHECK (passenger_capacity > 0) | Passenger capacity |
| luggage_capacity | integer | No | NOT NULL CHECK (luggage_capacity >= 0) | Maximum luggage points |
| roadtax_image_url | text | No | NOT NULL | Private storage key for roadtax image |
| roadtax_expiry_date | date | No | NOT NULL | Roadtax expiry date |
| status | varchar(20) | No | NOT NULL | Lifecycle state (see table rules) |

Additional row rules:
- `status IN ('ACTIVE','INACTIVE','MAINTENANCE')`
- `status <> 'ACTIVE' OR driver_id IS NOT NULL`

## 6. booking

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| reference | text | No | UNIQUE NOT NULL | Business reference number |
| customer_id | uuid | No | REFERENCES customer(account_id) NOT NULL | Booking owner |
| category_id | uuid | No | REFERENCES vehicle_category(id) NOT NULL | Selected vehicle category |
| pickup_address | text | No | NOT NULL | Pickup address |
| pickup_lat | numeric(9,6) | No | NOT NULL CHECK (pickup_lat BETWEEN -90 AND 90) | Pickup lat |
| pickup_lng | numeric(9,6) | No | NOT NULL CHECK (pickup_lng BETWEEN -180 AND 180) | Pickup lng |
| dropoff_address | text | No | NOT NULL | Dropoff address |
| dropoff_lat | numeric(9,6) | No | NOT NULL CHECK (dropoff_lat BETWEEN -90 AND 90) | Dropoff lat |
| dropoff_lng | numeric(9,6) | No | NOT NULL CHECK (dropoff_lng BETWEEN -180 AND 180) | Dropoff lng |
| pickup_at | timestamptz | No | NOT NULL | Timestamp of pickup |
| estimated_end_at | timestamptz | No | NOT NULL | Timestamp of estimated end |
| buffer_minutes | integer | No | NOT NULL CHECK (buffer_minutes >= 0) | Scheduling buffer snapshot in minutes; application configuration, no new table |
| passengers | integer | No | NOT NULL CHECK (passengers > 0) | Passengers |
| luggage_small | integer | No | NOT NULL DEFAULT 0 CHECK (luggage_small >= 0) | Count of small luggage |
| luggage_medium | integer | No | NOT NULL DEFAULT 0 CHECK (luggage_medium >= 0) | Count of medium luggage |
| luggage_large | integer | No | NOT NULL DEFAULT 0 CHECK (luggage_large >= 0) | Count of large luggage |
| special_request | text | Yes | — | Special request |
| flight_number | text | Yes | — | Flight number |
| flight_at | timestamptz | Yes | — | Timestamp of flight |
| distance_km | numeric(12,2) | No | NOT NULL CHECK (distance_km > 0) | Distance km |
| rate_snapshot | numeric(12,2) | No | NOT NULL CHECK (rate_snapshot > 0) | Accepted per-km rate at booking |
| extra_hour_rate_snapshot | numeric(12,2) | No | NOT NULL CHECK (extra_hour_rate_snapshot = 60) | Accepted extra hourly rate at booking |
| estimated_fare | numeric(12,2) | No | NOT NULL CHECK (estimated_fare >= 0) | Accepted estimated fare snapshot |
| quotation_required | boolean | No | NOT NULL DEFAULT false | Whether quotation approval is required |
| po_required | boolean | No | NOT NULL DEFAULT false | Whether corporate PO is required |
| status | varchar(20) | No | NOT NULL DEFAULT 'PENDING' | Lifecycle state (see table rules) |
| verified_by | uuid | Yes | REFERENCES account(id) | Account of administrator performing verified |
| verified_at | timestamptz | Yes | — | Timestamp of verified |
| rejection_reason | text | Yes | — | Rejection reason |
| created_at | timestamptz | No | NOT NULL DEFAULT now() | Timestamp of created |

Additional row rules:
- `status IN ('PENDING','ASSIGNED','IN_PROGRESS','COMPLETED','CANCELLED','REJECTED')`
- `estimated_fare = round(distance_km * rate_snapshot,2)`
- `(flight_number IS NULL) = (flight_at IS NULL)`
- `status <> 'REJECTED' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL AND nullif(btrim(rejection_reason),'') IS NOT NULL)`
- `status NOT IN ('ASSIGNED','IN_PROGRESS','COMPLETED') OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)`

## 7. assignment

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| booking_id | uuid | No | REFERENCES booking(id) NOT NULL | Related booking |
| driver_id | uuid | No | REFERENCES driver(account_id) NOT NULL | Assigned or associated driver |
| vehicle_id | uuid | No | REFERENCES vehicle(id) NOT NULL | Allocated vehicle |
| assigned_by | uuid | Yes | REFERENCES account(id) | Account of administrator performing assigned |
| reserved_from | timestamptz | No | NOT NULL | Reserved from |
| reserved_until | timestamptz | No | NOT NULL | Reserved until |
| status | varchar(20) | No | NOT NULL | Lifecycle state (see table rules) |
| assigned_at | timestamptz | Yes | — | Timestamp of assigned |
| reassignment_reason | text | Yes | — | Reassignment reason |
| emergency_flag | boolean | No | NOT NULL DEFAULT false | Whether reassignment uses emergency exception |

Additional row rules:
- `status NOT IN ('CONFIRMED','REASSIGNED','COMPLETED') OR (assigned_by IS NOT NULL AND assigned_at IS NOT NULL)`
- `NOT emergency_flag OR nullif(btrim(reassignment_reason),'') IS NOT NULL`

## 8. trip

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| assignment_id | uuid | No | REFERENCES assignment(id) UNIQUE NOT NULL | Current assignment |
| booking_id | uuid | No | REFERENCES booking(id) UNIQUE NOT NULL | Related booking |
| status | varchar(30) | No | NOT NULL | Lifecycle state (see table rules) |
| on_the_way_at | timestamptz | Yes | — | Timestamp of on the way |
| arrived_pickup_at | timestamptz | Yes | — | Timestamp of arrived pickup |
| picked_up_at | timestamptz | Yes | — | Timestamp of picked up |
| arrived_destination_at | timestamptz | Yes | — | Timestamp of arrived destination |
| completed_at | timestamptz | Yes | — | Timestamp of completed |
| proof_image_url | text | Yes | — | Private storage key for proof image |
| proof_uploaded_at | timestamptz | Yes | — | Timestamp of single proof upload |
| base_fare | numeric(12,2) | Yes | CHECK (base_fare >= 0) | Confirmed base transport charge |
| toll_fee | numeric(12,2) | Yes | CHECK (toll_fee >= 0) | Toll fee |
| parking_fee | numeric(12,2) | Yes | CHECK (parking_fee >= 0) | Parking fee |
| extra_minutes | integer | Yes | CHECK (extra_minutes >= 0) | Admin-confirmed billable extra minutes; RM1/minute |
| extra_hour_rate | numeric(12,2) | Yes | CHECK (extra_hour_rate = 60) | Extra hour rate |
| final_fare | numeric(12,2) | Yes | CHECK (final_fare >= 0) | Confirmed total trip charges |
| charges_confirmed_by | uuid | Yes | REFERENCES account(id) | Account of administrator performing charges confirmed |
| charges_confirmed_at | timestamptz | Yes | — | Timestamp of charges confirmed |

Additional row rules:
- `status IN ('ASSIGNED','ON_THE_WAY','ARRIVED_PICKUP','PICKED_UP','ARRIVED_DESTINATION','COMPLETED')`
- `status <> 'COMPLETED' OR (completed_at IS NOT NULL AND on_the_way_at IS NOT NULL AND arrived_pickup_at IS NOT NULL AND picked_up_at IS NOT NULL AND arrived_destination_at IS NOT NULL AND nullif(btrim(proof_image_url),'') IS NOT NULL AND proof_uploaded_at IS NOT NULL)`
- `(charges_confirmed_at IS NULL AND charges_confirmed_by IS NULL) OR (status = 'COMPLETED' AND charges_confirmed_at IS NOT NULL AND charges_confirmed_by IS NOT NULL AND base_fare IS NOT NULL AND toll_fee IS NOT NULL AND parking_fee IS NOT NULL AND extra_minutes IS NOT NULL AND extra_hour_rate IS NOT NULL AND final_fare IS NOT NULL AND final_fare = base_fare + toll_fee + parking_fee + round(extra_minutes * extra_hour_rate / 60,2))`

## 9. quotation

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| booking_id | uuid | No | REFERENCES booking(id) NOT NULL | Related booking |
| number | text | No | UNIQUE NOT NULL | Unique issued document number |
| revision | integer | No | NOT NULL DEFAULT 1 | Quotation revision sequence |
| status | varchar(20) | No | NOT NULL | Lifecycle state (see table rules) |
| amount | numeric(12,2) | No | NOT NULL CHECK (amount >= 0) | Document total in MYR |
| valid_until | timestamptz | No | NOT NULL | Valid until |
| terms | text | Yes | — | Quotation terms and conditions |
| issued_by | uuid | Yes | REFERENCES account(id) | Account of administrator performing issued |
| issued_at | timestamptz | Yes | — | Timestamp of issued |
| responded_at | timestamptz | Yes | — | Timestamp of responded |
| rejection_reason | text | Yes | — | Rejection reason |
| snapshot | jsonb | Yes | — | Immutable document data at issuance |

Additional row rules:
- `status IN ('DRAFT','ISSUED','APPROVED','REJECTED','EXPIRED','SUPERSEDED')`
- `revision > 0`
- `status = 'DRAFT' OR (issued_by IS NOT NULL AND issued_at IS NOT NULL AND snapshot IS NOT NULL AND valid_until > issued_at)`
- `status NOT IN ('APPROVED','REJECTED') OR responded_at IS NOT NULL`
- `status <> 'REJECTED' OR nullif(btrim(rejection_reason),'') IS NOT NULL`

## 10. purchase_order

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| booking_id | uuid | No | REFERENCES booking(id) NOT NULL | Related booking |
| quotation_id | uuid | Yes | REFERENCES quotation(id) | Related quotation, if applicable |
| reference | text | No | NOT NULL | Business reference number |
| po_date | date | No | NOT NULL | Po date |
| amount | numeric(12,2) | No | NOT NULL CHECK (amount >= 0) | Document total in MYR |
| document_url | text | No | NOT NULL | Private storage key for document |
| recorded_by | uuid | No | REFERENCES account(id) NOT NULL | Account of administrator performing recorded |
| recorded_at | timestamptz | No | NOT NULL DEFAULT now() | Timestamp of recorded |
| remarks | text | Yes | — | Optional administrative notes |

Additional row rules:

## 11. invoice

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| trip_id | uuid | No | REFERENCES trip(id) UNIQUE NOT NULL | Related trip |
| number | text | No | UNIQUE NOT NULL | Unique issued document number |
| amount | numeric(12,2) | No | NOT NULL CHECK (amount >= 0) | Document total in MYR |
| issued_by | uuid | No | REFERENCES account(id) NOT NULL | Account of administrator performing issued |
| issued_at | timestamptz | No | NOT NULL DEFAULT now() | Timestamp of issued |
| snapshot | jsonb | No | NOT NULL | Immutable document data at issuance |

Additional row rules:

## 12. receipt

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| invoice_id | uuid | No | REFERENCES invoice(id) UNIQUE NOT NULL | Related invoice |
| number | text | No | UNIQUE NOT NULL | Unique issued document number |
| amount_received | numeric(12,2) | No | NOT NULL CHECK (amount_received >= 0) | Full payment received in MYR |
| payment_method | text | No | NOT NULL | Payment method |
| payment_date | timestamptz | No | NOT NULL | Payment date |
| payment_reference | text | Yes | — | Payment reference |
| issued_by | uuid | No | REFERENCES account(id) NOT NULL | Account of administrator performing issued |
| issued_at | timestamptz | No | NOT NULL DEFAULT now() | Timestamp of issued |
| remarks | text | Yes | — | Optional administrative notes |

Additional row rules:
- `payment_date <= issued_at`

## 13. notification

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| account_id | uuid | No | REFERENCES account(id) NOT NULL | Linked account identifier |
| title | text | No | NOT NULL | Notification heading |
| description | text | No | NOT NULL | Notification message body |
| type | text | No | NOT NULL | Notification event type |
| target_route | text | Yes | — | Authorized application deep link |
| read_at | timestamptz | Yes | — | Timestamp of read |
| created_at | timestamptz | No | NOT NULL DEFAULT now() | Timestamp of created |

Additional row rules:

## 14. device_token

| Column | Type | Nullable | Key / default / inline constraint | Meaning |
|---|---|---|---|---|
| id | uuid | No | PRIMARY KEY DEFAULT gen_random_uuid() | Unique record identifier |
| account_id | uuid | No | REFERENCES account(id) NOT NULL | Linked account identifier |
| token | text | No | UNIQUE NOT NULL | FCM registration token |
| platform | text | No | NOT NULL | Device operating system |
| revoked_at | timestamptz | Yes | — | Token revocation timestamp |
| updated_at | timestamptz | No | NOT NULL DEFAULT now() | Timestamp of updated |

Additional row rules:
- `platform IN ('ANDROID','IOS','WEB')`

## Cross-table rules and implementation contract
- One active vehicle per driver; one live assignment per booking; GiST exclusion constraints prevent overlapping driver or vehicle reservations. Holds have no expiration and are released on cancellation/rejection or replaced atomically on edit/confirmation. Reservation interval includes configured buffer; use half-open intervals. Historical assignments retained.
- Trip has one booking and current assignment; composite FK enforces matching booking. Update current assignment atomically on reassignment. PO quotation composite FK enforces same booking. One invoice per trip and one receipt per invoice. Quotation revision unique per booking; only one current quotation. Invoice/receipt immutable; database triggers validate amounts at issuance.
- Application must enforce actor role, active account, ownership, customer verification, corporate-only PO, required optional documents before confirmation, vehicle category/capacity, licence and roadtax validity at service date, smallest suitable available vehicle, matching driver/vehicle pair, and status transitions. Lock relevant records in transactions; handle exclusion conflicts. No direct client DB writes.
- Pending booking edit/cancel only. Hold until admin decision, no automatic expiration. Reassignment at least 120 minutes before pickup normal; inside cutoff emergency reason required; at/after scheduled pickup or actual pickup blocked. Driver receives assignment directly. One proof required before completion; validate private upload and chronological milestones. Booking/trip/assignment status synchronized atomically. Do not alter final charges after invoice issuance (service enforcement).
- Customer fare = round(distance_km * rate_snapshot,2); no minimum. Actual toll/parking added; extra_minutes * 60 / 60. Approved quotation must reconcile with fare before confirmation; no silent changes. Rates initially NULL; block booking until configured. Buffer is application configuration, snapshotted on booking; no default approved. Routing duration comes from trusted routing provider, not straight-line distance. Luggage points S+2M+3L; actual capacity set per vehicle. Sedan max 4 (owner recommendation 2–3). Other maxima 5/8/11/15.
- Corporate registration number optional to accommodate institutions without company registration; name/address/contact required. Quotation optional both customer types; PO optional corporate only, external document. Receipt full payment outside system, admin confirmation only. No payment table, incident, contract, commission or payroll.
- Notifications persisted in same transaction as business event; FCM after commit, failure does not roll back. Token unique, revoke on logout. No durable push retry table in scope.
- Normalization: account/profile separation, category rates shared, no duplicated names in operational tables. Deliberate snapshots for price/document history; assignment driver and trip booking keys preserve history/consistency. Derived luggage points and extra charge not stored. Booking/trip statuses synchronized. JSONB document snapshots intentional immutable representation, not operational source of truth.
- SQL not executed against PostgreSQL in this environment. Cross-row rules identified above are service requirements, not all enforced by SQL. No claim of end-to-end verification.
