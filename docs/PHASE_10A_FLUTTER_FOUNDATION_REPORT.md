# DilaDrive V2 Phase 10A Flutter Foundation Report

## 1. Implementation summary

The shared Flutter app now opens the Customer or Driver home after the Spring API authorizes the session. Customer registration, verification states, role-specific profile views and persisted notifications use the existing backend contracts. The foundation uses the original ocean-blue palette and fills the device viewport.

## 2. Checkpoint

The pre-edit mobile archive is `C:/Users/syafi/AppData/Local/Temp/diladrive-10a-before-4526740c-7ebd-4ed3-8ce3-4f37e78988dd.zip`. SHA-256 is `ED07D62EA279AF6D8D4AF3605389BC749C95EB1172075A3587438FA0C0E40550`. Extract it to a separate directory to inspect or recover the pre-edit source.

## 3. Flutter project structure

The app reuses the existing package-by-layer structure. `controllers` manages session state through `ChangeNotifier`. `services` handles HTTP and secured file access. `repositories` supplies contract-specific requests. `models`, `routes`, `theme` and `widgets` retain their existing responsibilities. Shared views use actor-specific account data, and the earlier booking and trip source remains in its view directories for the later phases.

## 4. Files created and modified

| Area | Files and changes |
|---|---|
| Session and API | `lib/config/environment.dart`, `lib/controllers/session_controller.dart`, `lib/services/api_client.dart` and `lib/repositories/transport_repository.dart` handle target selection, profile validation, cleanup and contract-specific requests. |
| Presentation | `lib/views/shared/{sign_in,mobile_shell,profile,notifications}.dart`, `lib/routes/destinations.dart` and `lib/theme/app_theme.dart` provide the shared flows and approved palette. |
| Verification | `test/mobile_contract_test.dart`, `test/foundation_widget_test.dart`, the screenshot directory and this consolidated report. |
| Web preview | `web/index.html` adds a minimal Flutter Web entry point for development. |

## 5. API configuration

| Target | Debug API base |
|---|---|
| Android emulator | `http://10.0.2.2:8080/api` |
| Physical Android | Pass the development computer’s LAN address through `API_BASE_URL`. The device needs access to port 8080 on the same network. |
| Flutter Web | `http://localhost:8080/api` or a supplied `API_BASE_URL`. |

The central client handles JSON, Bearer authentication, multipart requests, protected binary responses, paging, problem details, timeouts and connection errors. HTTP works in debug builds, including through the existing Android debug manifest. Other builds require an explicit HTTPS API URL.

The Flutter web development server served the app at [127.0.0.1:5190](http://127.0.0.1:5190/). Chrome rendered the sign-in view without page errors. To open the preview from `mobile-app`, run `flutter run -d web-server --web-hostname 127.0.0.1 --web-port 5190`.

## 6. Authentication and session management

`POST /auth/login` obtains a Bearer token. `GET /accounts/me` determines the supported role and current profile before the app opens. Both Admin roles are rejected and the app attempts `POST /auth/logout` with the issued token before clearing it. Customer and Driver tokens use secure storage. Restoring a session requires the same profile check, and a protected 401 clears the session. Sign out attempts server revocation and clears local access.

## 7. Customer registration

UC001 uses `POST /accounts/register` with nested `identity` and `customer` objects. The Individual and Corporate forms share identity validation and confirmation. Corporate requires company name, company address and contact person. Company registration number is optional. The password validator checks the 12-character minimum, 72-byte UTF-8 limit and null-character constraint. The UI reports duplicate email inline and confirms pending verification after success.

## 8. Verification gate

Pending, Verified and Rejected are shown from the server profile. Rejected accounts display the persisted reason. All three states retain access to permitted profile and notifications features. The app refreshes the profile on resume and before the booking entry checks verification. Pending and Rejected get a gate message. Verified accounts see an explicit unavailable screen until Phase 10B builds the feature.

## 9. Customer application shell

The navigation order is Home, My Bookings, Create Booking, Notifications and Profile. The central plus opens the verification-gated Create Booking entry. The header bell opens the same inbox as the Notifications tab. Home shows the authenticated customer’s name and verification state.

## 10. Driver application shell

The navigation order is Home, Trips, History and Profile. Home shows the authenticated driver’s name and provides the header bell. Trips and History display explicit unavailable states. The home copy explains that assignments follow Admin confirmation.

## 11. Profile foundation

UC002 uses the authorized account payload for name, email, phone and role. The customer card shows account type, verification and applicable company details. The driver card shows the disclosed licence number and expiry. The Update Account and Customer Business Documents entries explain their availability. The shared Sign Out action uses confirmation.

## 12. Shared notification inbox

UC024 uses `GET /notifications`, `GET /notifications/unread-count` and `PUT /notifications/{id}/read`. The shared view offers a paged list, type icons, timestamps, read state, an unread count and loading, empty and retry states. Record URLs are checked against the mobile role and an ID pattern. Supported future destinations display an unavailable message. Firebase device delivery remains separate from the persisted inbox.

## 13. Visual screenshots and comparison

The screenshots use the real Flutter renderer at a 430 × 932 logical test viewport with synthetic accounts and intercepted HTTP. Compared with the mobile handoff source, the views retain the ocean-blue tokens, matching role navigation, rounded cards, shared sign-in fields and confirmation patterns. Native Material controls differ from the HTML prototype, and Home replaces future booking and trip content with explicit availability states. Device-level visual equivalence has yet to be verified.

| Flow | Captures |
|---|---|
| Shared authentication | [Login](phase-10a-screenshots/01-shared-login.png), [Individual registration](phase-10a-screenshots/02-individual-registration.png), [Corporate registration](phase-10a-screenshots/03-corporate-registration.png), [Registration success](phase-10a-screenshots/04-registration-success.png), [Sign out confirmation](phase-10a-screenshots/13-logout-confirmation.png) |
| Customer | [Pending Home](phase-10a-screenshots/05-pending-home.png), [Verified Home](phase-10a-screenshots/06-verified-home.png), [Rejected state](phase-10a-screenshots/07-rejected-home.png), [Profile](phase-10a-screenshots/08-customer-profile.png), [Notifications](phase-10a-screenshots/09-customer-notifications.png) |
| Driver | [Home](phase-10a-screenshots/10-driver-home.png), [Profile](phase-10a-screenshots/11-driver-profile.png), [Notifications](phase-10a-screenshots/12-driver-notifications.png) |

## 14. Actual build and test results

| Check | Passed | Failed | Skipped | Result |
|---|---:|---:|---:|---|
| `flutter pub get` | 1 | 0 | 0 | Existing dependencies resolved. |
| `dart format` | 1 | 0 | 0 | Modified Dart source and tests formatted. |
| `flutter analyze` | 1 | 0 | 0 | No issues found. |
| `flutter test` | 15 | 0 | 0 | Unit, contract and widget checks with synthetic HTTP and secure-storage fixtures. |
| `flutter build apk --debug --no-pub` | 1 | 0 | 0 | Final build produced [app-debug.apk](../mobile-app/build/app/outputs/flutter-apk/app-debug.apk). Android `apksigner` verified its v2 signature. |

The tests cover login validation, password visibility, both mobile roles, both Admin rejections, session restoration and expiry, server sign-out, Individual and Corporate submission, duplicate email, all verification states, navigation, inbox count and mark-read, connection failure and an inset keyboard layout.

Earlier Android build attempts hit an incomplete Android Studio JDK, a Java 21 shared-archive warning, a TLS trust error downloading an AndroidX dependency and a Gradle allocation failure. The successful attempt used the existing Temurin 17 JDK, Windows trusted roots and a 3 GB Gradle heap for that process.

## 15. Android device verification

Flutter 3.47.6 and Dart 3.13.5 were detected, alongside Android SDK and build-tools 37.0.0. The existing project uses Gradle 9.3.1 and JVM target 17. `flutter doctor -v` passed its toolchain checks with the already installed Temurin 17 JDK selected for the Gradle process. On this workstation, select it for the current PowerShell process:

```powershell
$env:JAVA_HOME = Join-Path $env:APPDATA 'Code/User/globalStorage/pleiades.java-extension-pack-jdk/java/17'
$env:Path = "$(Join-Path $env:JAVA_HOME 'bin');$env:Path"
```

No physical device was connected. A temporary WHPX emulator was tried with both installed Android 37 system images. The guest stayed offline in ADB after cold-boot retries and could not install or launch the APK. The actual app launch was verified in Flutter Web, and the Android build was verified independently.

From `mobile-app`, launch on a booted emulator with the ID shown by `flutter devices`. The example uses the default emulator ID.

```powershell
flutter run -d emulator-5554 --dart-define=API_BASE_URL=http://10.0.2.2:8080/api
```

For a physical device, use its ID from `flutter devices` and the development computer’s LAN IPv4 address. The approved backend startup script binds to localhost, so a physical LAN test needs a separate local listener or forwarding configuration before this command works.

```powershell
flutter run -d 'DEVICE_ID' '--dart-define=API_BASE_URL=http://PC_LAN_IP:8080/api'
```

## 16. Live backend verification

The Spring API source and Flyway V1 and V2 were inspected. The final HTTP probe could not connect to Spring Boot on port 8080. The live datasource, migration history, administrator accounts and authenticated mobile requests could not be verified. The development credential variables were unavailable to this session. From the repository root, run the approved startup script with secure local credential entry:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-backend.ps1
```

No development database mutations or isolated Spring integration tests were run for this phase. The tests use HTTP fixtures.

## 17. Remaining blockers

- Verify the development Spring datasource and run authenticated Customer and Driver device checks against it.
- Connect a physical Android device or provision an Android virtual device for runtime, keyboard and secure-storage plugin checks.
- Firebase device push, approved road routing and configured category pricing remain integration prerequisites for their respective later flows.

## 18. Readiness for Phase 10B

The shared app provides the authentication and presentation foundation for Customer booking work. Live API connectivity, routing and category pricing require verification before booking acceptance. Phase 10B awaits explicit approval.
