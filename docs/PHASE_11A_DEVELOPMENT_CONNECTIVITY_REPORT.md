# DilaDrive V2 Phase 11A Development Connectivity Report

## Live environment

| Check | Result |
|---|---|
| Spring Boot | Java listens on loopback port 8080 with the `local` profile. The running process was left in place. |
| PostgreSQL transport | PostgreSQL accepts connections on port 5432. The Spring process had 10 established sockets to `127.0.0.1:5432`. |
| Datasource identity | The approved startup script requires the loopback database `diladrive_v2` and checks authenticated database and role before launch. The live catalog was unavailable to this session because PostgreSQL requested a password. |
| Flyway and schema | Source migrations define 14 domain tables. Live database ownership, migration rows and exact domain table set await the read-only catalog check below. |
| Web connectivity | Admin Web on 5173 and Flutter Web on 5192 returned HTTP 200. Live login CORS preflights returned HTTP 200 for both origins. The protected profile route returned HTTP 401 without a session. |
| Android tooling | `flutter doctor -v` passed using the installed Temurin 17 JDK. `flutter devices` and `adb devices -l` found no Android target. |

Phase 11A used read-only probes. No application source, migrations, pricing, accounts or development records were changed.

## Secure startup and catalog check

If the running backend is later closed, launch the existing script from the repository root and use its secure terminal prompt.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-backend.ps1
```

Leave the backend terminal open. In another PowerShell terminal, use the same database host, port and role from startup. The following uses the defaults and prompts locally for the password.

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\psql.exe' -X -W -h 127.0.0.1 -p 5432 -U diladrive_v2_owner -d diladrive_v2
```

Run these read-only queries at the `psql` prompt. Share the result rows only. The account query returns counts by role and status.

```sql
BEGIN READ ONLY;
SELECT current_database() AS database_name, current_user AS connected_role,
       pg_get_userbyid(datdba) AS database_owner
FROM pg_database WHERE datname = current_database();
SELECT version, description, success
FROM public.flyway_schema_history ORDER BY installed_rank;
SELECT count(*) AS public_domain_table_count,
       array_agg(tablename ORDER BY tablename) AS table_names
FROM pg_tables
WHERE schemaname = 'public' AND tablename <> 'flyway_schema_history';
SELECT role, status, count(*) FROM public.account
WHERE role IN ('ADMIN', 'SUPER_ADMIN') GROUP BY role, status ORDER BY role, status;
SELECT name, rate_per_km FROM public.vehicle_category ORDER BY max_passengers;
ROLLBACK;
```

## Authenticated web acceptance

Use existing accounts and enter credentials only in the apps. The following checks await user-assisted results against the actual backend.

| Role | Live read and session checks |
|---|---|
| Admin | Dashboard, Customers, Drivers, Vehicles, Bookings, Assignments, Trips, Quotations, Business Documents, Pricing, Notifications and logout. The Admin Accounts destination must be restricted. |
| Super Admin | Dashboard, Admin Accounts and logout. Check that the existing account listing loads. |
| Customer | Automatic Customer Home routing, verification state, Profile, My Bookings, persisted Notifications, tab reload to verify session restoration, and logout. |
| Driver | Automatic Driver Home routing, Profile, assigned Trips, History, persisted Notifications, tab reload to verify session restoration, and logout. |

Open [Admin Web](http://127.0.0.1:5173/) and [Flutter Web](http://127.0.0.1:5192/). The previously built Flutter preview with the registration password visibility fix is also running on [port 5193](http://127.0.0.1:5193/).

If the previews need to be restarted, run each target from its project directory in a separate terminal.

```powershell
# web-admin
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort

# mobile-app
flutter run -d web-server --web-hostname 127.0.0.1 --web-port 5192 --dart-define=API_BASE_URL=http://localhost:8080/api
```

## Physical Android

On the phone, enable Developer options and USB debugging, connect it with a data-capable USB cable, unlock it, and approve the USB debugging prompt for this workstation. Run `adb devices -l` and wait until an identifier appears with status `device`. Installation, launch, real API connectivity, Customer and Driver login, secure session storage, rendering, keyboard, camera and gallery checks remain open.

Once a USB target is detected, use its actual identifier with `adb -s <id> reverse tcp:8080 tcp:8080`, then run `flutter run -d <id> --dart-define=API_BASE_URL=http://127.0.0.1:8080/api` from `mobile-app`. The reverse rule keeps Spring bound to loopback.

## Integration decisions for later approval

| Area | Current implementation | Decision or evidence needed |
|---|---|---|
| Road routing | Spring contains the unavailable `RoutingService` fallback. Current source contains no production provider. | Approve a provider and deployment, Malaysia coverage, airport classification, timeout expectations and secret configuration. |
| Map tiles | Flutter accepts `MAP_TILE_URL` and `MAP_ATTRIBUTION`. The running preview has no detected map configuration flags. | Approve tile source, attribution, usage terms and applicable credentials. |
| Place search and geocoding | Flutter supports optional device geocoding and reverse geocoding on Android and iOS through `ENABLE_DEVICE_GEOCODING`. Flutter Web has no configured lookup integration. | Approve the mobile and Web lookup approach, provider configuration and any usage costs. |
| Category pricing | Flyway seeds five supported categories with null rates. Current development values await catalog or authorized Admin Pricing review. | Confirm approved customer rates per category and verify the live values. |
| Firebase | No Firebase dependency or delivery configuration was found in the application source. The persisted inbox uses the existing API. | Confirm the Firebase project and target platforms before adding a delivery integration. |
| Device tokens | The schema has a `device_token` table and the logout API can revoke a supplied token. No token-registration endpoint was found in the checked-in backend. | Approve token registration and refresh contracts, ownership and logout lifecycle. |

Live booking creation remains outside the verified scope while production routing is unavailable. Phase 11A acceptance remains open for authenticated web, catalog and physical Android evidence.
