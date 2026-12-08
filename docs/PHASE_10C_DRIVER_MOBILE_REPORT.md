# DilaDrive V2 Phase 10C Driver Mobile Report

## 1. Implementation summary

The shared Flutter app now connects Driver Home, assigned trips, trip history, milestone actions, proof of service, profile editing, protected personal documents and notifications to the existing Spring API. Customer and Driver continue to use the shared login and authorized role selection. The implementation reuses the ocean-blue theme and existing application layers.

## 2. Checkpoint

The pre-edit Flutter snapshot is `C:/Users/syafi/AppData/Local/Temp/diladrive-10c-before-069ce9f9-c42d-4117-973f-9260e298e8f4.zip` with SHA-256 `0E4DFC58B403AD50F7EFDC0E5953547E894CA6FA767664EB22AD4F5478A52CC9`. Extract it into a separate directory to inspect or recover the source.

## 3. Files created and modified

| Area | Files and changes |
|---|---|
| Driver presentation | `lib/views/driver/{driver_trips,driver_profile}.dart` implements Home, lists, profile, edit and private document views. |
| Shared presentation | `lib/views/shared/{mobile_shell,trips,notifications}.dart` connects Driver destinations and retains the Customer trip view. `lib/widgets/common.dart` handles authorization errors that arrive immediately after refresh. |
| Contracts and files | `lib/routes/destinations.dart`, `lib/repositories/transport_repository.dart`, `lib/services/{api_client,private_image_picker}.dart` and `lib/models/private_image.dart` handle authorized routes, API requests and portable multipart images. |
| Verification | `mobile-app/test/{driver_mobile_test,foundation_widget_test}.dart`, the new end-to-end scenario in `Phase5IntegrationTest.java`, the screenshot directory and this report. |

The backend change is confined to a test source file. No migration or application configuration is required by the Driver implementation.

## 4. Use case coverage

| Use case | Driver coverage |
|---|---|
| UC002 | Authorized account and licence information, IC and licence image preview. |
| UC003 | Own contact and licence edits, including licence image replacement. |
| UC015 | Authorized active and upcoming trips, detailed operational fields and completed history. |
| UC016 | Confirmation, server-recorded sequential milestones and persisted completion. |
| UC017 | Image selection, preview, authenticated upload, retry, replacement and protected read. |
| UC024 | Shared inbox, unread count, individual read and validated Driver destinations. |

## 5. Driver Home and navigation

The Home, Trips, History and Profile destinations remain in order. The header and Profile open the same Driver inbox. Home greets the Driver in Malaysia time and shows the current or next assigned trip, a direct View Trip action, upcoming trips and a recent completed-trip preview. The previews use bounded server pages and omit inferred totals. Empty states appear when the authorized pages contain no trips.

## 6. Assigned Trips

`GET /api/trips` uses Driver-scoped Active and Upcoming filters, status and booking-reference query parameters, and server pagination. The API supplies the customer name, route addresses, pickup time, capacity-related fields, flight details where recorded and vehicle brand, model and registration. The detail renders the customer phone only when the backend returns it. The Driver trip response omits estimated service end and category name. The interface uses authorized addresses for external navigation.

## 7. Trip status progression

The action follows `ASSIGNED → ON_THE_WAY → ARRIVED_PICKUP → PICKED_UP → ARRIVED_DESTINATION → COMPLETED`. The app confirms the next action, guards duplicate submissions and sends `PATCH /api/trips/{id}/status` with the target status. It reloads the server record and uses persisted timestamps. A server conflict reloads the authorized record. Initial assignment, proof-upload and history metadata are shown only if present in the authorized response.

## 8. Proof of Service

After arrival, Android offers camera and gallery. Web offers file selection through the gallery path. JPEG and PNG bytes are previewed in Flutter. The default client size limit is 5 MiB, matching the server default, and the server validates the actual image and configured limit. Upload uses multipart `PUT /api/trips/{id}/proof` with part `image`. A failed upload keeps the selected image and shows Retry. A successful upload refreshes server proof state. Replacement remains available at Arrived at Destination. Protected `GET /api/trips/{id}/proof` opens stored proof through the authorized API.

## 9. Trip completion

Complete Trip is enabled only at Arrived at Destination when the authorized trip response reports persisted proof. It requires confirmation and uses the same milestone endpoint. Trip detail displays the recorded completion time. The source list refreshes when the detail closes, and switching between driver destinations reloads their server data. Financial actions remain with Admin.

## 10. Trip History

History uses the server Completed scope, reference search and server paging. Records show pickup and completion times, the route, assigned vehicle and final status. The backend sorts by scheduled pickup, so the UI starts at the latest scheduled page and reverses that page. Historical details are read-only, including authorized proof preview.

## 11. Driver Profile and account updates

The profile hero shows name, email, phone, role and account status alongside the licence card. Account editing sends `PATCH /api/accounts/me` for name and phone and includes the nested `driver` licence DTO when applicable. Licence image replacement sends JSON part `account` and image part `licenceImage`. The app refreshes the authenticated profile after saving. The response omits the IC number and provides no standalone linked-vehicle endpoint. Vehicle information comes from trips.

## 12. Protected documents

The Driver can open their own protected `/api/accounts/{id}/documents/IC` and `/api/accounts/{id}/documents/LICENCE` responses. The app requests the images with its Bearer token and shows them in a zoomable view. Account ID and authorization come from the profile and API. Test images are synthetic.

## 13. Notification integration

The inbox uses the existing API for pagination, unread count and individual mark-read. It accepts a Driver trip endpoint only for a matching UUID route and can open the authorized profile from recognized account targets. The protected trip read decides access, so a stale assignment notification cannot restore access. Firebase push delivery remains separate.

## 14. Reassignment consistency

The Spring service preserves assignment history, updates the trip’s current assignment and persists notifications. The previous Driver’s detail route returns an unavailable state when access is lost. The shell refreshes Driver records on resume and on return from the inbox. Customer and Admin use the same underlying trip and assignment records.

## 15. Cross-platform workflow verification

The added isolated scenario registers and verifies a Customer, creates and assigns a booking, reads the Driver trip, compares milestone results as Customer and Admin, uploads proof, completes the trip, confirms charges, generates invoice and receipt, and retrieves the Customer’s protected PDFs. It uses synthetic routing. Live cross-platform verification remains open.

## 16. Visual screenshots and comparison

Flutter captures use a 430 × 932 logical viewport with synthetic trip and account data. The screens follow the Driver handoff’s greeting, ocean-blue trip and profile cards, rounded lists, timeline and confirmation actions. Native Material controls and authorization-driven empty states reflect the Flutter design.

| Screen group | Captures |
|---|---|
| Home and Trips | [Driver Home](phase-10c-screenshots/01-driver-home.png), [empty Home](phase-10c-screenshots/02-empty-driver-home.png), [assigned trips](phase-10c-screenshots/03-assigned-trips.png), [trip detail](phase-10c-screenshots/04-trip-detail.png) |
| Progress | [Assigned](phase-10c-screenshots/05-assigned-milestone.png), [On the Way](phase-10c-screenshots/06-on-the-way.png), [Arrived at Pickup](phase-10c-screenshots/07-arrived-at-pickup.png), [Passenger Picked Up](phase-10c-screenshots/08-passenger-picked-up.png), [Arrived at Destination](phase-10c-screenshots/09-arrived-at-destination.png) |
| Proof and completion | [Selection](phase-10c-screenshots/10-proof-selection.png), [image preview](phase-10c-screenshots/11-image-preview.png), [failure and retry](phase-10c-screenshots/12-upload-failure.png), [completion confirmation](phase-10c-screenshots/13-complete-confirmation.png), [completed trip](phase-10c-screenshots/14-completed-trip.png) |
| History and account | [History](phase-10c-screenshots/15-trip-history.png), [historical detail](phase-10c-screenshots/16-historical-trip-detail.png), [profile](phase-10c-screenshots/17-driver-profile.png), [update account](phase-10c-screenshots/18-update-account.png), [licence preview](phase-10c-screenshots/19-licence-preview.png), [notifications](phase-10c-screenshots/20-driver-notifications.png) |

## 17. Actual build and test results

| Check | Passed | Failed | Skipped | Evidence |
|---|---:|---:|---:|---|
| `flutter pub get` | 1 | 0 | 0 | Existing dependencies resolved. |
| `dart format` | 1 | 0 | 0 | Modified Dart files formatted. |
| `flutter analyze` | 1 | 0 | 0 | No issues found. |
| `flutter test` | 38 | 0 | 0 | 31 Phase 10A and 10B regressions plus seven Driver flow tests. |
| `flutter build apk --debug --no-pub` | 1 | 0 | 0 | [Debug APK](../mobile-app/build/app/outputs/flutter-apk/app-debug.apk) built and Android v2 signature verified. |
| Chrome smoke | 1 | 0 | 0 | Actual Flutter Web application with intercepted Driver responses. |
| Isolated PostgreSQL integration | 50 | 0 | 0 | Existing account and operational tests plus the registration-to-receipt scenario. |

Driver fixture tests cover Home and history, middleware-facing trip requests, ordered confirmation and conflicts, reassignment access loss, camera and gallery selection through a test picker, upload failure and retry, completion gating, narrow-layout permission error, multipart licence replacement, private document preview and notification links. The Customer regressions passed in the same run.

The PostgreSQL 18 run included 11 account tests in `Phase3IntegrationTest` and 39 in `Phase5IntegrationTest`. The isolated cluster was stopped after the run.

Chrome loaded the actual [Flutter Web preview](http://127.0.0.1:5192/) and signed in using intercepted responses. The profile, unread count and three Driver trip scopes loaded without page errors. This checks the browser application with synthetic data.

## 18. Android runtime verification

ADB detected no connected physical Android device or emulator. Runtime camera, gallery, secure-storage plugin and Android rendering acceptance remain open. From `mobile-app`, use the launch command for the target.

```powershell
# Flutter Web
flutter run -d web-server --web-hostname 127.0.0.1 --web-port 5192 --dart-define=API_BASE_URL=http://localhost:8080/api

# Android emulator
flutter run -d emulator-5554 --dart-define=API_BASE_URL=http://10.0.2.2:8080/api
```

For an authorized USB device, substitute its ID from `flutter devices`.

```powershell
adb -s YOUR_DEVICE_ID reverse tcp:8080 tcp:8080
flutter run -d YOUR_DEVICE_ID --dart-define=API_BASE_URL=http://127.0.0.1:8080/api
```

## 19. Remaining integration blockers

Port 8080 was unreachable. The approved startup script reached its hidden PostgreSQL password prompt and could not proceed from the unattended shell. The development database identity, Flyway history, existing accounts and authenticated requests remain unverified. Run the following from the repository root and use the local secure prompt.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-backend.ps1
```

Production routing, place lookup, tiles and category pricing still require the Phase 10B integration setup. An Android device is needed for runtime acceptance. Firebase push delivery remains pending.

## 20. Consolidated Phase 11 readiness checklist

- [ ] Verify the intended PostgreSQL datasource, Flyway history and role accounts through the approved startup procedure.
- [ ] Test authenticated Admin, Customer and Driver requests, including reassignment and old Driver access rejection, against the intended environment.
- [ ] Approve and configure routing, place lookup and map tiles, then verify configured category rates and eligible resources.
- [ ] Complete Android rendering, authentication, camera, gallery, upload, secure storage and private document runtime checks.
- [ ] Configure and verify Firebase delivery separately from the persisted inbox.

Phase 11 awaits explicit approval.
