# DilaDrive V2 Phase 10B Customer Mobile Report

## 1. Implementation summary

The shared Flutter app connects Customer Home, bookings, trips, quotations, documents, profile editing and notifications to the existing Spring API. The five-step booking form uses authorized server estimates and mutations. Live booking acceptance depends on the backend, routing and category pricing described below.

## 2. Checkpoint

The pre-edit archive is `C:/Users/syafi/AppData/Local/Temp/diladrive-10b-before-9af1a2bc-de63-40ec-b144-709009d306d1.zip`. Its SHA-256 is `4696F4482AA511B80375E6CE64C66B7E9BB61BA9B21BC2CAEBAC4F9CA2E2C294`. Extract it into a separate directory to inspect or recover the source snapshot.

## 3. Files created and modified

| Area | Files and changes |
|---|---|
| Customer views | `lib/views/customer/{customer_home,booking_form,bookings,route_picker,documents,update_account}.dart` connects the Home, forms, account and record views. |
| Shared views | `lib/views/shared/{mobile_shell,profile,notifications,trips}.dart` opens Customer workflows inside the existing role shell. `lib/widgets/common.dart` fixes asynchronous list refresh within the shared state widget. |
| Contracts and files | `lib/routes/destinations.dart`, `lib/repositories/transport_repository.dart`, and `lib/services/{place_lookup,document_opener,pdf_file_native,pdf_file_web}.dart` handle routes, profile updates, place lookups and protected PDFs. |
| Verification | `test/customer_mobile_test.dart`, `test/foundation_widget_test.dart`, this report and the screenshot directory. `pubspec.yaml` declares the already resolved Web API package directly for browser PDFs. |

## 4. Use case coverage

| Use case | Customer implementation |
|---|---|
| UC003 | Individual and Corporate account updates. |
| UC008–UC011 | Five-step creation, list and detail, pending update and pending cancellation. |
| UC015 | Read-only trip detail and stored milestone progress. |
| UC019 | Quotation detail, validity, approval and rejection. |
| UC023 | Authorized document listing, detail and PDF access. |
| UC024 | Shared inbox, read state, unread count and validated Customer destinations. |

## 5. Live backend connectivity

The development API could not be reached on port 8080. The session had no approved development database or JWT credentials. Development datasource identity, schema, Flyway history, accounts and authenticated API results remain unverified. The backend source allows cross-origin Bearer requests. Live CORS and Android networking remain unverified.

Start the approved local backend from the repository root and enter any requested credentials in its secure console prompt:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-backend.ps1
```

## 6. Routing and pricing readiness

The checked-in Spring `RoutingService` accepts coordinates and returns distance, duration and airport classification. Its production fallback returns HTTP 503. The booking estimate response exposes road distance and pickup/end times without a route polyline. Spring currently exposes no place search, geocoding or reverse-geocoding endpoint.

Flutter can display approved tiles using `MAP_TILE_URL` and `MAP_ATTRIBUTION`. Android and iOS can opt into the existing platform geocoder with `ENABLE_DEVICE_GEOCODING=true`. The picker requires a resolved address and valid coordinates and uses reverse geocoding on map-pin selection. New place lookup on Flutter Web needs an approved integration.

| Provider option | Configuration and cost model |
|---|---|
| Self-hosted OSRM and a separate managed or self-hosted geocoder | Requires Malaysia road data, a deployment and update process, approved tile hosting, address search and reverse-geocoding configuration, and airport classification. Hosting and maintenance costs apply. The public Nominatim service has a separate usage policy. [OSRM API](https://project-osrm.org/docs/v5.24.0/api/) · [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) |
| Managed Google Maps Platform | Routes, Places and Geocoding need a project, restricted credentials, billing, quotas and compliance with map/data display terms. Usage charges depend on the service SKU and volume. [Routes billing](https://developers.google.com/maps/documentation/routes/usage-and-billing) · [Pricing](https://developers.google.com/maps/billing-and-pricing/pricing) |

The source requires an Admin role for `GET /api/vehicle-categories`. Customer eligibility and pricing come from `POST /api/bookings/estimate`, which omits unpriced categories. Current development rates remain unverified. Driver compensation does not supply a Customer fare.

## 7. Customer Home

Home displays the signed-in name, the booking card, verification status when applicable, the next eligible upcoming booking among the returned records, recent scheduled bookings and eligible issued quotations from the latest document page. My Bookings and Notifications retain their existing positions around the central plus. The header bell and Profile entry open the same Customer inbox.

## 8. Five-step booking workflow

| Step | Behavior |
|---|---|
| Pickup and drop-off | Configurable map, resolved search suggestions, reverse-geocoded pins and both selected addresses. The map shows endpoint markers when tiles are available. The server contract needs an extension for a road-path overlay. |
| Trip details | Malaysia-time pickup date and 30-minute slot, passengers, small/medium/large luggage, special requests and optional flight details with separate hour/minute choices. |
| Vehicle selection | Calls the create or update estimate endpoint. Displays returned road distance, service duration, available priced categories and the server recommendation. |
| Review | Displays the selected route, schedule, passenger and luggage details, category and estimate, with optional quotation and Corporate PO flags. Submission requires confirmation. |
| Confirmation | Displays the server-returned booking reference and status, with View Booking and return actions. |

## 9. Booking availability and pricing rules

The client sends passenger and luggage counts. The backend considers capacity, vehicle and driver eligibility, licence and roadtax dates, reserved interval and scheduling buffer. Luggage units count 1, 2 and 3 for small, medium and large. Availability and rates are checked again at mutation time. The backend owns estimated fare, additional time at RM60 per hour prorated by minute, toll and parking rules. When the API returns no suitable priced categories, the form blocks progression without assigning a substitute.

## 10. View, Update and Cancel Booking

My Bookings pages by booking reference, status and time period through `GET /api/bookings`. Booking detail uses the authorized `assignedResource` response and surfaces rejection reasons. Pending updates use the same form with a fresh `POST /api/bookings/{id}/estimate` and send `PUT /api/bookings/{id}`. A category or fare change requires customer acceptance. Cancellation uses `POST /api/bookings/{id}/cancel` after confirmation. The backend owns transactional hold replacement and release, and returns any document or state restriction.

## 11. Customer Trip tracking

Trip detail reads authorized driver and vehicle information, renders the six milestone states and displays stored timestamps when the API provides them. It offers manual refresh, final fare when available and a link to related documents. Customer trip views expose read operations only.

## 12. Quotation response

Quotation detail shows the booking reference, amount, terms, revision, validity, status and PDF actions. The UI gates decisions on an active issued quotation for a Pending booking with a matching amount. It sends the decision to `POST /api/quotations/{id}/response` and requires a rejection reason. The server rechecks eligibility and retains Admin booking approval.

## 13. Business Documents

Profile and Booking Detail expose owned Quotation, applicable Corporate Purchase Order, Invoice and Receipt records. Type filters and pagination use the server collection. The protected PDF endpoint uses the Bearer header and returns binary content. Android preview opens the downloaded bytes with the device PDF viewer. Android download saves to private app storage. Web uses a temporary blob URL for preview or download.

## 14. Profile updates

`PATCH /api/accounts/me` receives the name and phone, plus nested company fields for Corporate accounts. Email, role, type and verification are displayed read-only. The app reloads the authorized profile after saving.

## 15. Notification integration

The shared inbox keeps the existing notification list, unread count and individual mark-read API. Recognized record URLs require a UUID and use protected detail APIs. Corporate PO links require Corporate context. Account verification links open the Customer profile when a supported target is present. Current Spring booking and trip producers link to those records, including quotation notifications linked to a booking. Other recognized paths provide destinations if the server sends them. Firebase remains a separate integration.

## 16. Cross-platform consistency

Flutter and Admin Web consume the same Spring records. Customer registration and verification, creation and assignment, quotation decisions, cancellation and document ownership are covered by varying combinations of fixture and server checks. Live Admin-to-Customer acceptance is still open.

## 17. Visual screenshots and comparison

The Flutter widget renderer captures use synthetic records and a 430 × 932 logical viewport. The views follow the handoff ocean-blue theme, rounded cards, central create action, ordered booking steps and profile layout. Screens without approved tiles show the unavailable map state. Chrome rendered the protected synthetic invoice in its PDF viewer. The Android viewer and physical device rendering require device verification.

| Flow | Captures |
|---|---|
| Home and lists | [Home](phase-10b-screenshots/17-customer-home.png), [My Bookings](phase-10b-screenshots/18-my-bookings.png), [inbox](phase-10b-screenshots/20-notifications.png) |
| Booking setup | [Create locations](phase-10b-screenshots/12-new-booking-locations.png), [search](phase-10b-screenshots/02-location-search.png), [suggestions](phase-10b-screenshots/11-location-suggestions.png), [trip details](phase-10b-screenshots/03-trip-details.png), [pickup time](phase-10b-screenshots/23-pickup-time-selector.png) |
| Selection and confirmation | [No vehicle](phase-10b-screenshots/04-no-vehicle.png), [vehicle selection](phase-10b-screenshots/05-vehicle-selection.png), [review](phase-10b-screenshots/06-booking-review.png), [creation success](phase-10b-screenshots/13-new-booking-success.png) |
| Existing bookings | [Detail](phase-10b-screenshots/08-booking-detail.png), [edit](phase-10b-screenshots/01-edit-pickup-dropoff.png), [update confirmation](phase-10b-screenshots/07-server-confirmation.png), [cancel confirmation](phase-10b-screenshots/09-cancel-confirmation.png), [trip milestones](phase-10b-screenshots/10-trip-timeline.png) |
| Documents and quotations | [Document list](phase-10b-screenshots/19-business-documents.png), [protected PDF actions](phase-10b-screenshots/24-pdf-actions.png), [Chrome PDF preview](phase-10b-screenshots/25-web-pdf-preview.png), [quotation detail](phase-10b-screenshots/21-quotation-detail.png), [quotation response](phase-10b-screenshots/22-quotation-response.png) |
| Profile | [Individual](phase-10b-screenshots/14-individual-profile.png), [Corporate](phase-10b-screenshots/15-corporate-profile.png), [update account](phase-10b-screenshots/16-update-account.png) |

## 18. Actual build and test results

| Check | Passed | Failed | Skipped | Scope |
|---|---:|---:|---:|---|
| `flutter pub get` | 1 | 0 | 0 | Resolved dependencies and lockfile. |
| `dart format` | 1 | 0 | 0 | Modified Dart source and tests. |
| `flutter analyze` | 1 | 0 | 0 | No issues found. |
| `flutter test` | 31 | 0 | 0 | Phase 10A regressions and Customer tests with mocked HTTP and lookup. |
| Flutter Web and Chrome smoke | 1 | 0 | 0 | The app signed in and displayed a protected PDF using intercepted Customer API responses. |
| `flutter build apk --debug --no-pub` | 1 | 0 | 0 | [Android debug APK](../mobile-app/build/app/outputs/flutter-apk/app-debug.apk) built and its v2 signature verified. |
| Maven `Phase5IntegrationTest` | 38 | 0 | 0 | PostgreSQL 18 on loopback in a disposable cluster, with synthetic accounts, resources and routing. |

Flutter tests cover verification, navigation, location validation, estimate failures, unavailable categories, creation, edit conflict and acceptance, pending cancellation, authorized trip display, quotation decisions and expiry, protected PDF requests, profile payloads, notification routing and shared authentication. No fixture mutations ran against the development database.

The final isolated suite ran successfully after supplying a synthetic bootstrap account and resolving the missing Maven test provider. Its routing fixture covers server-side behavior under controlled distance and duration inputs.

## 19. Android device verification

No physical or emulator device was listed by ADB during Phase 10B. The launch commands below assume a running emulator or connected USB device.

```powershell
cd mobile-app
flutter run -d web-server --web-hostname 127.0.0.1 --web-port 5191 --dart-define=API_BASE_URL=http://localhost:8080/api
flutter run -d emulator-5554 --dart-define=API_BASE_URL=http://10.0.2.2:8080/api
```

For an authorized USB device, replace `YOUR_DEVICE_ID` with the value from `flutter devices`. Reverse forwarding keeps the approved backend bound to the development machine’s loopback interface.

```powershell
adb -s YOUR_DEVICE_ID reverse tcp:8080 tcp:8080
flutter run -d YOUR_DEVICE_ID --dart-define=API_BASE_URL=http://127.0.0.1:8080/api
```

## 20. Remaining blockers

- Development PostgreSQL identity, Flyway history, authenticated requests and the full cross-role acceptance sequences.
- Approved routing, place lookup, tiles and any desired route geometry contract, plus verified configured category rates and available resources.
- Android runtime and PDF viewer acceptance on a connected device.

## 21. Readiness for Phase 10C

The Customer routes and shared session foundation are implemented. Live Customer acceptance requires the items above. Phase 10C awaits explicit approval.
