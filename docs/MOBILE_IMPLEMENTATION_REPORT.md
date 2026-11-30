# DilaDrive V2 Flutter mobile implementation

## Scope and design

The existing Flutter prototype now uses the Spring Boot API in a shared Customer and Driver Android app, organized by layer under `mobile-app/lib`. The backend, migrations, production routing configuration, Admin Web and the development database were preserved. The [API-to-screen mapping](MOBILE_API_SCREEN_MAPPING.md) records the controller contracts used.

The implementation takes the Deep Ocean Blue tokens, typography hierarchy and outlined icon cues from the supplied handoff. Layouts fill the available width and scroll around the keyboard. It uses Material 3 and system typography. Each role has the four requested bottom destinations. Both roles reach the same inbox through the Home bell and Profile. The form uses Malaysia-time 30-minute pickup slots and server availability and fares. The handoff's incident screen, role selection, quotation threshold, notification navigation tab, and payment assumptions were excluded.

## Implemented screens and mobile use cases

Verification in the table refers to the Dart client using actual HTTP, or to Flutter widget tests when stated. Android camera, file viewer, keystore behavior and system geocoding require on-device verification.

| Use case | Screens and actual result |
|---|---|
| UC001 Create Account | **VERIFIED WORKING** for Individual registration and Pending state through the isolated backend. Corporate registration form **IMPLEMENTED BUT UNTESTED**. |
| UC002 View Account | **VERIFIED WORKING** for Customer and Driver JWT sessions and role-specific profile data. Licence image viewing **IMPLEMENTED BUT UNTESTED** on a device. |
| UC003 Update Account | **VERIFIED WORKING** for persisted Customer profile change. Corporate fields and Driver licence update, including multipart replacement, **IMPLEMENTED BUT UNTESTED**. |
| UC008 Create Booking | **PARTIALLY IMPLEMENTED.** Route, schedule, availability, selection, review and submission are wired to the real API. The real routing-unavailable response was verified as HTTP 503. Production routing and a successful booking submission remain blocked. The optional map and place search also need approved configuration and device checks. |
| UC009 View Booking | **VERIFIED WORKING** for list and owned detail against a prepared assignment. Upcoming/Past tabs, reference and status filters, and page controls are implemented. |
| UC010 Update Booking | **IMPLEMENTED BUT UNTESTED.** Uses the shared form and explicit fare/category acceptance when the estimate changes. A successful update requires an available routing provider. |
| UC011 Cancel Booking | **VERIFIED WORKING.** Cancelling a pending synthetic booking returned `CANCELLED` and persisted that state. |
| UC015 View Trip | **VERIFIED WORKING** for Driver upcoming and completed views and Customer trip detail. Today/Active scopes are wired. External map navigation **IMPLEMENTED BUT UNTESTED** on a device. |
| UC016 Update Trip Status | **VERIFIED WORKING.** All five sequential transitions passed. Completion before proof returned 409. |
| UC017 Upload Proof of Service | **VERIFIED WORKING** for real multipart PNG upload, authorized retrieval, and completion afterward. Android camera/gallery picking, preview controls and progress rendering **IMPLEMENTED BUT UNTESTED** on a device. |
| UC019 Respond to Quotation | **VERIFIED WORKING** for listing an issued quotation and posting approval. The rejection dialog, reason and historical display are implemented. |
| UC023 View Business Document | **VERIFIED WORKING** for Customer list, detail and PDF downloads for Quotation, Invoice and Receipt. Original PO retrieval and opening PDFs in an Android viewer **IMPLEMENTED BUT UNTESTED** in this pass. |
| UC024 View Notification | **VERIFIED WORKING** for fetched inbox, unread count, and persisted single-item read state. Both roles' navigation and badge passed widget tests. Deep links dispatch only supported booking/trip paths and depend on the destination API authorization. |

## Validation

- `flutter pub get` resolved the application dependencies. `dart format .` ran successfully.
- `flutter analyze` reported no issues. `flutter test` passed six tests, including the Customer and Driver navigation and inbox widgets, bearer request/401 behavior, Malaysia pickup slots, milestone sequence and deep-link allowlisting.
- Real HTTP verification used the existing executable Spring Boot backend on localhost port 58095, connected to a separate PostgreSQL 18 database named `diladrive_v2_dev_mobile`. The datasource identity was queried directly. Prepared synthetic bookings isolated the trip/document checks from the unavailable production routing provider. No fixtures were put in the initialized `diladrive_v2` database. Customer/Driver sign-in, JWT-protected routes, multipart upload, logout and token rejection were exercised through the Dart client. PostgreSQL confirmed the completed trip workflow, cancelled booking, approved quotation, matching invoice and receipt amounts, and a saved read timestamp.
- ADB listed no connected Android devices. On-device testing and Firebase delivery verification were not performed. The local development backend on port 8080 was not used for fixtures.

## Open items

- Firebase token registration, refresh, notifications and push taps are **NOT IMPLEMENTED**. There is no supported backend registration or send endpoint and no Firebase project configuration in the workspace. Logout uses the existing endpoint and the inbox remains available over REST.
- Production routing, approved map tile service and device place lookup configuration are pending. No sample fare, capacity or route was substituted for the server calculation. Maps use the configured tile layer and optional device geocoder. In an unconfigured build the route picker accepts coordinates.
- Device verification is pending for camera, external map links, private PDF viewer and Android secure storage. See [mobile setup](../mobile-app/README.md) for emulator, USB device, and API base URL settings.
- Incident reporting, online payment, customer payment proof, Driver self-registration, Admin mobile and unsupported password recovery are **OUT OF SCOPE**.
