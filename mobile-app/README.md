# DilaDrive V2 mobile

This Flutter application uses the same mobile client for Customer and Driver accounts. The backend decides the authenticated role. Administrators use the Admin Web.

See the [API-to-screen mapping](../docs/MOBILE_API_SCREEN_MAPPING.md) and [implementation report](../docs/MOBILE_IMPLEMENTATION_REPORT.md). The Android runner is included. Use the installed Flutter 3.47.6 toolchain, Java 21 and Android SDK for the verified build commands.

```powershell
cd mobile-app
flutter pub get
dart format .
flutter analyze
flutter test
flutter build apk --debug
```

Start the [Spring Boot backend](../README.md) separately. The API base must include `/api`. For an Android emulator, the default is `http://10.0.2.2:8080/api` where the host backend is reachable through the emulator bridge.

```powershell
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8080/api
```

For a USB-connected physical device, use ADB reverse with the loopback-bound local backend.

```powershell
adb reverse tcp:8080 tcp:8080
flutter run --dart-define=API_BASE_URL=http://127.0.0.1:8080/api
```

For a network-accessible backend, pass its reachable hostname, for example `https://your-approved-host.example/api`. A physical device cannot reach a computer's localhost without a bridge. The debug Android manifest permits HTTP for local development. Use TLS for deployment.

## Maps and dispatch

The route picker accepts a configured `MAP_TILE_URL` template and `MAP_ATTRIBUTION`. Supply an approved tile service and required attribution. Optional `ENABLE_DEVICE_GEOCODING=true` uses the device geocoder for place search. Without those settings, the picker accepts an address and coordinates. Server-side road distance, duration, fare and availability still depend on the backend's approved routing provider. The app displays backend errors when routing is unavailable.

The notification inbox uses the existing backend. Firebase delivery and device registration require the corresponding backend capabilities and project configuration. PDF preview requires an Android PDF viewer. Download saves the authorized PDF to the application's private documents directory.
