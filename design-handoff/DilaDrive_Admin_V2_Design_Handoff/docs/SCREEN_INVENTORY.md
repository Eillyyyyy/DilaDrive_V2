# Screen inventory

Generated from the Design Board. Use cases marked "Supporting" have no use case.

## A. Admin Web

| ID | Screen | Actor | UC | Entry | Actions | Next | Rules |
|---|---|---|---|---|---|---|---|
| A-01 | Sign In | Admin | Supporting | Open the web portal | Sign in, validation | Dashboard | Admin accounts only; inactive accounts cannot sign in |
| A-02 | Dashboard | Admin | Supporting | After sign in; sidebar | Open attention items, jump to bookings | Bookings, Verify Booking | Counts come from persisted records |
| A-03 | Booking Calendar | Admin | UC009 | Sidebar, Booking Calendar | Browse days, open a booking | Booking detail | Status colours match badges |
| A-04 | Bookings list | Admin | UC009 | Sidebar, Bookings | Search, filter by status, open | Booking detail | Pending needs verification first |
| A-05 | Booking detail, Pending | Admin | UC009, UC012 | Bookings list | Verify and assign, reject, record PO, prepare quotation | Verify Booking | Held driver is hidden from the customer; verify and assign are one atomic step |
| A-06 | Booking detail, Assigned | Admin | UC009, UC014 | Bookings list | Reassign, view trip, view history | Assignment detail | Reassignment blocked at or after pickup |
| A-07 | Verify Booking | Admin | UC012, UC013 | Booking detail | Choose pair, confirm, reject with reason | Assignments | Reuses the held pair; requested quotation and PO must be ready |
| A-08 | Assignments | Admin | UC013, UC014 | Sidebar, Assignments | Filter by status, open | Assignment detail | Statuses: Held, Confirmed, Released, Reassigned, Completed |
| A-09 | Assignment detail and Reassign | Admin | UC014 | Assignments, Booking detail | Reassign with reason | Booking detail | 120-minute rule, emergency reason, notify customer, old and new driver |
| A-10 | Trips | Admin | UC015 | Sidebar, Trips | Filter, open | Trip detail | Read only for Admin |
| A-11 | Trip detail | Admin | UC015 | Trips | View milestones and proof | Invoice | Proof only after Arrived customerScreen Destination |
| A-12 | Customers | Admin | UC002, UC004 | Sidebar, Customers | Search, filter verification | Customer detail | Pending accounts are highlighted |
| A-13 | Individual Customer detail, Pending | Admin | UC002, UC004 | Customers | Update, approve or reject with reason | Customers | Reason required to reject |
| A-14 | Drivers | Admin | UC002 | Sidebar, Drivers | Search, open, Create Driver | Driver detail, Driver form | Licence expiry flagged |
| A-15 | Driver detail | Admin | UC002, UC003 | Drivers | Edit, activate or deactivate, view vehicle | Driver form | Inactive drivers cannot be assigned |
| A-16 | Create Driver Account modal | Admin | UC001 | Drivers | Create Driver, then optionally register a vehicle | Driver detail | Licence number required; IC format 000000-00-0000 |
| A-17 | Vehicles | Admin | UC006 | Sidebar, Vehicles | Search, open, Create Vehicle | Vehicle detail | Five approved categories |
| A-18 | Vehicle detail | Admin | UC006, UC007 | Vehicles | Edit, set status | Vehicle form | Roadtax expiry flagged |
| A-19 | Create Vehicle modal | Admin | UC005 | Vehicles | Save | Vehicle detail | Category, seats and luggage required |
| A-20 | Quotations | Admin | UC018 | Sidebar, Quotations | Filter, open | Quotation detail | Optional for both customer types |
| A-21 | Prepare Quotation | Admin | UC018 | Booking detail | Save draft, issue | Quotation detail | Amount equals the booking estimate; no surcharge |
| A-22 | Quotation detail | Admin | UC018 | Quotations | Issue, view customer response | Booking detail | Quotation revision after a booking change requires backend verification |
| A-23 | Business Documents | Admin | UC020, UC021, UC022 | Sidebar, Documents | Filter by type, open | Invoice, Receipt, PO | One receipt per invoice |
| A-24 | Invoice detail | Admin | UC021 | Documents, Trip detail | Generate receipt, download | Receipt | Built from confirmed final charges |
| A-25 | Receipt detail | Admin | UC022 | Documents, Invoice | View, download | Documents | Issued only after payment is confirmed outside the system |
| A-26 | Purchase Order detail | Admin | UC020 | Documents, Booking detail | View record | Booking detail | Corporate only; Admin records an external PO |
| A-27 | Pricing | Admin and Super Admin | UC025 | Sidebar, Pricing | View configured and unconfigured categories | Edit rate | Rates shown are mock data. |
| A-28 | Admin Accounts | Super Admin | UC001, UC002, UC003 | Sidebar, Admin Accounts | Create or edit Admin account | Admin Accounts | Super Admin manages Admin accounts. |
| A-29 | Notifications | Admin | UC024 | Bell, sidebar | Mark read, open linked record | Linked record | Deep links open the related record |
| A-30 | Settings | Admin | Supporting | Sidebar, Settings | View read-only settings | — | Read only |
| A-31 | Bookings, loading | Admin | UC009 | State | — | — | Loading state |
| A-32 | Bookings, empty | Admin | UC009 | State | — | — | Empty state |
| A-33 | Bookings, connection error | Admin | UC009 | State | Retry | — | Nothing is changed on error |

| A-34 | Update Driver Account modal | Admin | UC003 | Design Board | Update Driver Account modal | Return to list or detail | Mock data |
| A-35 | Update Vehicle modal | Admin | UC007 | Design Board | Update Vehicle modal | Return to list or detail | Mock data |
| A-36 | Create Admin Account modal | Super Admin | UC001 | Design Board | Create Admin Account modal | Return to list or detail | Mock data |
| A-37 | Update Admin Account modal | Super Admin | UC003 | Design Board | Update Admin Account modal | Return to list or detail | Mock data |
| A-38 | Individual Customer detail, Verified | Admin | UC002 | Design Board | Individual Customer detail, Verified | Return to list or detail | Mock data |
| A-39 | Corporate Customer detail, Verified | Admin | UC002 | Design Board | Corporate Customer detail, Verified | Return to list or detail | Mock data |
| A-40 | Individual Customer detail, Rejected | Admin | UC002 | Design Board | Individual Customer detail, Rejected | Return to list or detail | Mock data |
| A-41 | Update Individual Customer modal | Admin | UC003 | Design Board | Update Individual Customer modal | Return to list or detail | Mock data |
| A-42 | Update Corporate Customer modal | Admin | UC003 | Design Board | Update Corporate Customer modal | Return to list or detail | Mock data |
| A-43 | Edit category rate modal | Admin | UC025 | Design Board | Edit category rate modal | Return to list or detail | Mock data |
| A-44 | Rate validation | Admin | UC025 | Design Board | Rate validation | Return to list or detail | Mock data |
| A-45 | Rate confirmation | Admin | UC025 | Design Board | Rate confirmation | Return to list or detail | Mock data |
| A-46 | Rate updated | Admin | UC025 | Design Board | Rate updated | Return to list or detail | Mock data |
| A-47 | Paginated Customer list | Admin | UC002 | Design Board | Paginated Customer list | Return to list or detail | Mock data |
| A-48 | Configure an unconfigured category | Admin | UC025 | Design Board | Configure an unconfigured category | Return to list or detail | Mock data |

## B. Shared Mobile Authentication

| ID | Screen | Actor | UC | Entry | Actions | Next | Rules |
|---|---|---|---|---|---|---|---|
| B-01 | Sign In | Guest | Supporting | App launch | Sign in, create account | Customer Home or Driver Home | One login, no role tabs; role comes from the account |
| B-02 | Sign In, validation | Guest | Supporting | Submit empty form | Fix fields | Sign In | Inline errors |
| B-03 | Sign In, loading | Guest | Supporting | Submit | Wait | Home | Button disabled while signing in |
| B-04 | Sign In, wrong password | Guest | Supporting | Submit | Retry | Sign In | Generic message |
| B-05 | Sign In, inactive account | Guest | Supporting | Submit | — | Sign In | Inactive accounts are blocked |
| B-06 | Sign In, connection error | Guest | Supporting | Submit | Retry | Sign In | Nothing is changed |
| B-07 | Sign In, Admin account | Guest | Supporting | Submit | — | Sign In | Admin accounts use the web portal |
| B-08 | Create Account, Individual | Customer (registration) | UC001 | Sign In | Submit | Registered | Account starts Pending |
| B-09 | Create Account, Corporate | Customer (registration) | UC001 | Sign In | Submit | Registered | Company name, address, contact person required |
| B-10 | Create Account, validation | Customer (registration) | UC001 | Submit | Fix fields | Create Account | Inline errors |
| B-11 | Registration submitted | Customer (registration) | UC001 | After Create Account | Back to Sign In | Sign In | Verification by Admin before the first booking |

## C. Customer Mobile

| ID | Screen | Actor | UC | Entry | Actions | Next | Rules |
|---|---|---|---|---|---|---|---|
| C-01 | Home, verified | Customer | UC009, UC024 | Sign in; Home tab | Create booking, open trip, respond to quotation, bell | Create Booking, Booking detail, Quotation | Bell opens the same inbox as the Notifications tab |
| C-02 | Home, pending verification | Customer | UC004 | Sign in | Wait | — | Booking disabled until verified |
| C-03 | Home, rejected | Customer | UC004 | Sign in | Read reason | — | Reason from Admin shown |
| C-04 | Home, no bookings | Customer | UC009 | Empty state | Create booking | Create Booking | Empty state |
| C-05 | Home, loading | Customer | Supporting | State | — | — | Skeleton |
| C-06 | Home, connection error | Customer | Supporting | State | Try again | — | Nothing is changed |
| C-07 | My Bookings, Upcoming | Customer | UC009 | My Bookings tab | Open booking | Booking detail | Pending, Assigned, In Progress |
| C-08 | My Bookings, Past | Customer | UC009 | My Bookings tab | Open booking | Booking detail | Completed, Cancelled, Rejected |
| C-09 | My Bookings, empty | Customer | UC009 | Empty state | Create booking | Create Booking | Empty state |
| C-10 | Booking detail, Pending | Customer | UC009, UC010, UC011 | My Bookings | Edit, cancel | Edit, Cancel | Edit and cancel only while Pending; driver hidden |
| C-11 | Booking detail, Assigned | Customer | UC009 | My Bookings | View driver and vehicle | — | Cannot cancel after assignment |
| C-12 | Booking detail, In Progress | Customer | UC009 | My Bookings | Track progress | — | Milestones from the driver |
| C-13 | Booking detail, Completed | Customer | UC009, UC023 | My Bookings | Open invoice and receipt | Business Document | Invoice after final charges; receipt after payment |
| C-14 | Booking detail, Rejected | Customer | UC009 | My Bookings | Read reason | — | Reason from Admin |
| C-15 | Booking detail, Cancelled | Customer | UC009 | My Bookings | — | — | Reservation released |
| C-16 | Cancel booking, confirmation | Customer | UC011 | Booking detail | Confirm, go back | Cancel success | Pending only |
| C-17 | Cancel booking, success | Customer | UC011 | Cancel confirmation | Back | My Bookings | Reservation released |
| C-18 | Create Booking 1, Route | Customer | UC008 | Plus button | Search, pick on map, pick from list | Step 2 | Map-first; locations from search or pins |
| C-19 | Create Booking 2, Date and time | Customer | UC008 | Step 1 | Date chips, 30-minute slots | Step 3 | No past slots |
| C-20 | Create Booking 3, Passengers and luggage | Customer | UC008 | Step 2 | Steppers, flight, special request | Step 4 | Luggage units not shown to customers; flight only for airport trips |
| C-21 | Create Booking 4, Vehicle | Customer | UC008 | Step 3 | Choose category | Step 5 | Smallest suitable available is recommended; unavailable shown disabled |
| C-22 | Create Booking 5, Review | Customer | UC008 | Step 4 | Optional quotation, optional PO (Corporate), submit | Submitted | No minimum fare; toll, parking and extra time on final invoice |
| C-23 | Create Booking, conflict | Customer | UC008 | Submit | Change date or vehicle | Step 2 to 4 | Backend is authoritative; nothing is saved on failure |
| C-24 | Booking submitted | Customer | UC008 | Submit | View booking, Home | Booking detail | Status Pending |
| C-25 | Edit Booking | Customer | UC010 | Booking detail | Change and save | Updated | Pending only |
| C-26 | Edit Booking, confirm change | Customer | UC010 | Save | Confirm | Updated | Fare or vehicle change needs confirmation; original kept on failure |
| C-27 | Quotations | Customer | UC019 | Profile | Open quotation | Quotation | Draft quotations are not shown |
| C-28 | Quotation, Issued | Customer | UC019 | Home, Quotations | Approve, reject, download | Approved or rejected | Amount equals the booking estimate |
| C-29 | Approve quotation, confirm | Customer | UC019 | Quotation | Confirm | Success | — |
| C-30 | Reject quotation, reason | Customer | UC019 | Quotation | Enter reason, reject | Success | Reason required |
| C-31 | Quotation, Approved | Customer | UC019 | Quotations | — | — | Read only |
| C-32 | Quotation, Rejected | Customer | UC019 | Quotations | — | — | Read only |
| C-33 | Business Documents | Customer | UC023 | Profile, booking detail | Filter, open | Document | Quotation, Invoice, Receipt and applicable Corporate Purchase Order. |
| C-34 | Invoice | Customer | UC023 | Business Documents | Download (simulated) | — | Read only |
| C-35 | Receipt | Customer | UC023 | Business Documents | Download (simulated) | — | Issued after payment confirmed |
| C-36 | Business Documents, empty | Customer | UC023 | Empty state | — | — | Empty state |
| C-37 | Notification Inbox | Customer | UC024 | Notifications tab, bell | Open, mark all read | Linked screen | Deep link; unread badge |
| C-38 | Notification Inbox, empty | Customer | UC024 | Empty state | — | — | Empty state |
| C-39 | Profile, Individual | Customer | UC002 | Profile tab | Update Account, Documents, Sign Out | Update Account | Verified badge |
| C-40 | Profile, Corporate | Customer | UC002 | Profile tab | Update Account, Documents, Sign Out | Update Account | Company shown |
| C-41 | Individual Update Account | Customer | UC003 | Profile | Save | Success | Full name and phone are editable. |
| C-42 | Update Account, validation | Customer | UC003 | Save | Fix | Update Account | Inline errors |
| C-43 | Update Account, success | Customer | UC003 | Save | Back | Profile | — |
| C-44 | Sign Out, confirmation | Customer | Supporting | Profile | Confirm | Sign In | — |
| C-45 | Create Booking, not allowed | Customer | UC008 | Plus button | — | — | Only verified accounts can book |

| C-48 | Corporate Update Account | Customer | UC003 | Design Board | Corporate Update Account | Continue in preview | Mock data |
| C-49 | Corporate Purchase Order detail | Customer | UC023 | Design Board | Corporate Purchase Order detail | Continue in preview | Mock data |
| C-50 | Corporate Purchase Order preview | Customer | UC023 | Design Board | Corporate Purchase Order preview | Continue in preview | Mock data |
| C-51 | No eligible vehicle | Customer | UC008 | Design Board | No eligible vehicle | Continue in preview | Mock data |
| C-52 | Category pricing unconfigured | Customer | UC008 | Design Board | Category pricing unconfigured | Continue in preview | Mock data |
| C-53 | Route calculation failure | Customer | UC008 | Design Board | Route calculation failure | Continue in preview | Mock data |
| C-54 | Past pickup time | Customer | UC008 | Design Board | Past pickup time | Continue in preview | Mock data |
| C-55 | Booking update failed, Original preserved | Customer | UC010 | Design Board | Booking update failed, Original preserved | Continue in preview | Mock data |
| C-56 | Corporate Business Documents | Customer | UC023 | Design Board | Corporate Business Documents | Continue in preview | Mock data |
| C-57 | Customer trip milestones | Customer | UC015 | Design Board | Customer trip milestones | Continue in preview | Mock data |
| C-58 | Purchase Order access denied | Customer | UC023 | Design Board | Purchase Order access denied | Continue in preview | Mock data |

## D. Driver Mobile

| ID | Screen | Actor | UC | Entry | Actions | Next | Rules |
|---|---|---|---|---|---|---|---|
| D-01 | Home, next pickup | Driver | UC015, UC016 | Sign in | Mark next milestone, open trip | Trip detail | Only one next action; confirmation before each |
| D-02 | Home, no trips | Driver | UC015 | Sign in | — | — | Empty state |
| D-03 | Home, confirm milestone | Driver | UC016 | Home | Confirm | Home | Milestones in order |
| D-04 | Home, inactive driver | Driver | UC016 | Sign in | — | — | Inactive drivers cannot act |
| D-05 | Trips | Driver | UC015 | Trips tab | Open trip | Trip detail | Active trips only |
| D-06 | Trips, empty | Driver | UC015 | Empty state | — | — | Empty state |
| D-07 | Trip detail, Assigned | Driver | UC015, UC016 | Trips, Home | Next milestone | — | Six milestones |
| D-08 | Trip detail, In Progress | Driver | UC015, UC016, UC017 | Trips | Upload proof | Proof of Service | Proof only after Arrived at Destination |
| D-09 | Proof of Service | Driver | UC017 | Trip detail | Take photo, choose from gallery | Preview | One mandatory image |
| D-10 | Proof, photo selected | Driver | UC017 | Proof | Upload | Progress | Synthetic image only |
| D-11 | Proof, uploading | Driver | UC017 | Upload | Wait | Uploaded | Progress bar |
| D-12 | Proof, upload failed | Driver | UC017 | Upload | Retry | Uploaded | Retry keeps the photo |
| D-13 | Complete Trip, proof gate | Driver | UC016 | Trip detail | Upload proof, then confirm | Success | Completion requires proof |
| D-14 | Trip completed | Driver | UC016 | Confirm | Home | Home | Trip becomes Completed |
| D-15 | History | Driver | UC015 | History tab | Open | Trip detail | Completed only |
| D-16 | History, empty | Driver | UC015 | Empty state | — | — | Empty state |
| D-17 | Completed trip detail | Driver | UC015 | History | — | — | Read only |
| D-18 | Notification Inbox | Driver | UC024 | Header bell | Open, mark all read | Linked trip | Deep link |
| D-19 | Profile | Driver | UC002 | Profile tab | Update Account, Licence, Vehicle, Sign Out | Linked screens | — |
| D-20 | Update Account | Driver | UC003 | Profile | Save | Success | Email managed by Admin |
| D-21 | Licence information | Driver | UC003 | Profile | Replace image, save | Success | Licence number, expiry and image required |
| D-22 | Linked vehicle | Driver | Supporting | Profile | — | — | Supporting read-only profile feature. Confirm API authorization. |
| D-23 | Linked vehicle, none | Driver | Supporting | Profile | — | — | Supporting profile empty state. |
| D-24 | Sign Out, confirmation | Driver | Supporting | Profile | Confirm | Sign In | — |
| D-25 | Home, loading | Driver | Supporting | State | — | — | Skeleton |
| D-26 | Home, connection error | Driver | Supporting | State | Try again | — | Nothing is changed |

## E. Shared components and dialogs

E-01 Mobile components, E-02 Admin components and dialogs (see the Design Hub).

## F. Workflow demonstrations

F-A to F-I: registration, held-driver booking, quotation and PO, verify and assign, update and cancel, reassignment, driver milestones with proof, business documents, notifications.
