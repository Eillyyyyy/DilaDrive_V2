# DilaDrive V2 mobile

This Flutter application uses the same mobile client for Customer and Driver accounts. The backend decides the authenticated role. Administrators use the Admin Web.

The approved Customer and Driver design is the default in this project on `main`. Run the normal Flutter entry point at `lib/main.dart`.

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
$adb = Join-Path $env:LOCALAPPDATA 'Android/sdk/platform-tools/adb.exe'
& $adb reverse tcp:8080 tcp:8080
flutter run --dart-define=API_BASE_URL=http://127.0.0.1:8080/api
```

For a network-accessible backend, pass its reachable hostname, for example `https://your-approved-host.example/api`. A physical device cannot reach a computer's localhost without a bridge. The debug Android manifest permits HTTP for local development. Use TLS for deployment.

## Maps and dispatch

Set `MAP_TILE_URL` to your approved Geoapify tile template with `{z}`, `{x}`, and `{y}` in the ignored
`mobile-app/.env.android.json` file. Use a restricted client tile credential because APK build defines
can be extracted. Set `GEOAPIFY_API_KEY` in the backend launch environment for Customer autocomplete,
reverse geocoding, routing and road-distance fare estimates. Keep the server key separate from the
client tile credential. Search and routing require a verified Customer session.

For a USB device, run from `mobile-app`:

```powershell
$adb = Join-Path $env:LOCALAPPDATA 'Android/sdk/platform-tools/adb.exe'
& $adb reverse tcp:8080 tcp:8080
flutter build apk --debug --dart-define-from-file=.env.android.json --dart-define=API_BASE_URL=http://127.0.0.1:8080/api
if ($LASTEXITCODE -eq 0) { & $adb install -r build/app/outputs/flutter-apk/app-debug.apk }
```

For an emulator, use `http://10.0.2.2:8080/api` for `API_BASE_URL`.

The notification inbox uses the existing backend. Firebase delivery and device registration require the corresponding backend capabilities and project configuration. PDF preview requires an Android PDF viewer. Download saves the authorized PDF to the application's private documents directory.
