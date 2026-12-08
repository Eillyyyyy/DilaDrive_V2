# DilaDrive V2 Phase 11 Final System Acceptance Report

## Phase 11A Development Connectivity

The user confirmed seven live results. Super Admin, Admin, Customer and Driver login all passed. Actual database records displayed, the persisted notification inbox worked, and logout worked. These are user-confirmed results. Live database catalog verification, detailed authorization checks, physical Android runtime and Firebase acceptance remain open.

### Live environment

| Check | Result |
|---|---|
| Spring Boot | Java listens on loopback port 8080 with the `local` profile. The running process was left in place. |
| PostgreSQL transport | PostgreSQL accepts connections on port 5432. The Spring process had 10 established sockets to `127.0.0.1:5432`. |
| Datasource identity | The approved startup script requires the loopback database `diladrive_v2` and checks authenticated database and role before launch. The live catalog was unavailable to this session because PostgreSQL requested a password. |
| Flyway and schema | Source migrations define 14 domain tables. Live database ownership, migration rows and exact domain table set await the read-only catalog check below. |
| Web connectivity | Admin Web on 5173 and Flutter Web on 5192 returned HTTP 200. Live login CORS preflights returned HTTP 200 for both origins. The protected profile route returned HTTP 401 without a session. |
| Android tooling | `flutter doctor -v` passed using the installed Temurin 17 JDK. `flutter devices` and `adb devices -l` found no Android target. |

Phase 11A used read-only probes. No application source, migrations, pricing, accounts or development records were changed.

### Secure startup and catalog check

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

### Authenticated web acceptance

Use existing accounts and enter credentials only in the apps. The user confirmed the sign-in and live data checks summarized above. The table retains the detailed role-specific checks for future verification.

| Role | Live read and session checks |
|---|---|
| Admin | Dashboard, Customers, Drivers, Vehicles, Bookings, Assignments, Trips, Quotations, Business Documents, Pricing, Notifications and logout. The Admin Accounts destination must be restricted. |
| Super Admin | Dashboard, Admin Accounts and logout. Check that the existing account listing loads. |
| Customer | Automatic Customer Home routing, verification state, Profile, My Bookings, persisted Notifications, tab reload to verify session restoration, and logout. |
| Driver | Automatic Driver Home routing, Profile, assigned Trips, History, persisted Notifications, tab reload to verify session restoration, and logout. |

Open [Admin Web](http://127.0.0.1:5173/) and [Flutter Web](http://127.0.0.1:5192/). The previously built Flutter preview with the registration password visibility fix is also running on [port 5193](http://127.0.0.1:5193/).

If the previews need to be restarted, run each target from its project directory in a separate terminal.

```powershell
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort

flutter run -d web-server --web-hostname 127.0.0.1 --web-port 5192 --dart-define=API_BASE_URL=http://localhost:8080/api
```

### Physical Android

On the phone, enable Developer options and USB debugging, connect it with a data-capable USB cable, unlock it, and approve the USB debugging prompt for this workstation. Run `adb devices -l` and wait until an identifier appears with status `device`. Installation, launch, real API connectivity, Customer and Driver login, secure session storage, rendering, keyboard, camera and gallery checks remain open.

Once a USB target is detected, use its actual identifier with `adb -s <id> reverse tcp:8080 tcp:8080`, then run `flutter run -d <id> --dart-define=API_BASE_URL=http://127.0.0.1:8080/api` from `mobile-app`. The reverse rule keeps Spring bound to loopback.

### Integration decisions for later approval

| Area | Current implementation | Decision or evidence needed |
|---|---|---|
| Road routing | Spring contains the unavailable `RoutingService` fallback. Current source contains no production provider. | Approve a provider and deployment, Malaysia coverage, airport classification, timeout expectations and secret configuration. |
| Map tiles | Flutter accepts `MAP_TILE_URL` and `MAP_ATTRIBUTION`. The running preview has no detected map configuration flags. | Approve tile source, attribution, usage terms and applicable credentials. |
| Place search and geocoding | Flutter supports optional device geocoding and reverse geocoding on Android and iOS through `ENABLE_DEVICE_GEOCODING`. Flutter Web has no configured lookup integration. | Approve the mobile and Web lookup approach, provider configuration and any usage costs. |
| Category pricing | Flyway seeds five supported categories with null rates. Current development values await catalog or authorized Admin Pricing review. | Confirm approved customer rates per category and verify the live values. |
| Firebase | No Firebase dependency or delivery configuration was found in the application source. The persisted inbox uses the existing API. | Confirm the Firebase project and target platforms before adding a delivery integration. |
| Device tokens | The schema has a `device_token` table and the logout API can revoke a supplied token. No token-registration endpoint was found in the checked-in backend. | Approve token registration and refresh contracts, ownership and logout lifecycle. |

Live booking creation was outside the verified scope at Phase 11A. Detailed role-specific checks, catalog verification and physical Android evidence remain open.

## Phase 11B.1 Geoapify Maps and Routing

### Provider and checkpoint

Geoapify Free Plan is the approved provider. The published limit is 3,000 credits per day and up to five requests per second. Routing credits can increase with distance and request options. [Geoapify pricing](https://www.geoapify.com/pricing/) · [Routing API](https://apidocs.geoapify.com/docs/routing/)

The pre-edit archive is `C:/Users/syafi/AppData/Local/Temp/diladrive-11b1-before-6cc6b7bb-544b-4c3a-9b02-aff3dc20ab66.zip` with SHA-256 `10E3CEC2117BE5364C551D9D9F59F508C197E70DFA408004F319918699A67A59`. It includes backend sources and Flutter source and tests. Extract to a separate directory for inspection.

### Local configuration

Open **My Projects** in Geoapify, use the approved Free project, and create two keys under **API Keys**. Label them for DilaDrive backend and DilaDrive tiles. Keep the backend key in the backend process environment. Restrict the tile key to the Flutter Web origin used for testing, such as `http://127.0.0.1:5192`, using the provider's origin or referrer controls. Verify restriction behavior separately on Android if using the key there. A tile key is visible in client tile requests. Rotate any backend key previously shared in chat. [Geoapify My Projects](https://myprojects.geoapify.com/) · [Geoapify key restrictions](https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/) · [Map tiles and attribution](https://apidocs.geoapify.com/docs/maps/map-tiles/)

From the project root, enter the backend key locally in PowerShell. If the DilaDrive backend already owns port 8080, stop it with Ctrl+C in its original terminal when ready for the restart. The existing startup script prompts separately for database credentials.

```powershell
$geoapifySecret = Read-Host 'Geoapify backend key' -AsSecureString
$env:GEOAPIFY_API_KEY = [Net.NetworkCredential]::new('', $geoapifySecret).Password
$geoapifySecret.Dispose()
$env:GEOAPIFY_BASE_URL = 'https://api.geoapify.com'
$env:GEOAPIFY_AIRPORT_ZONES = '2.7500745,101.7019752,2.7559272,101.7089408;2.7416835,101.685183,2.7439603,101.6875649;3.131961,101.5520139,3.1340108,101.5545029'
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-backend.ps1
```

The startup script passes through an explicit zone override and supplies the three terminal zones above when a backend key is present and zones are unset. After startup, check the local Spring log for `Geoapify configured: yes; airport zones configured: yes; valid zones: 3`. This uses the settings bound and parsed by Spring. The log reports neither the key nor its value in client responses. Presence alone does not verify provider credentials.

The zone format is `south,west,north,east` in decimal degrees. The rectangles use Geoapify terminal feature bounds exposed by the public playground autocomplete. They are operational terminal zones with point-in-rectangle classification on the original pickup or drop-off pin. Street-level coverage around their edges remains to be verified in the live app. [Geoapify Routing Playground](https://apidocs.geoapify.com/playground/routing)

| Zone | Positive points checked | Nearby exclusions checked |
|---|---|---|
| KLIA T1 main building | 2.753009, 101.7055699 | Satellite terminal point at 2.7474325, 101.7128047 |
| KLIA T2 compact terminal feature | 2.742576, 101.686308 and 2.742851, 101.6864175 | Tune Hotel KLIA2 at 2.74274, 101.69127 |
| Subang Skypark terminal | 3.1329736, 101.5537714 | Airport-wide provider extent was omitted from configuration |

From `mobile-app`, enter the restricted tile key locally. If port 5192 is already in use, stop the old Flutter preview or authorize the exact replacement origin with Geoapify and use its port.

```powershell
$tileSecret = Read-Host 'Restricted Geoapify tile key' -AsSecureString
$tileUrl = 'https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=' + [Net.NetworkCredential]::new('', $tileSecret).Password
$tileSecret.Dispose()
flutter run -d web-server --web-hostname 127.0.0.1 --web-port 5192 --dart-define=API_BASE_URL=http://localhost:8080/api "--dart-define=MAP_TILE_URL=$tileUrl" '--dart-define=MAP_ATTRIBUTION=Powered by Geoapify | OpenStreetMap contributors | OpenMapTiles'
Remove-Variable tileUrl,tileSecret
```

On a connected Android device, use the same map defines. Select the Android device ID and use the API URL appropriate to its approved USB reverse or emulator connection.

### Backend integration

| Contract | Behavior |
|---|---|
| `GET /api/locations/autocomplete?text=…` | Verified Customer only. Three to 160 characters, up to five Malaysian suggestions. |
| `GET /api/locations/geocode?text=…` | Verified Customer only. Resolves a Malaysian address through Geoapify. |
| `POST /api/locations/reverse` | Validated latitude and longitude. Returns a Malaysian address within the accepted pin distance when available. |
| `POST /api/locations/route` | Validated coordinate pair, driving distance in kilometres, time in milliseconds, segmented geometry and configured airport classification. |
| Existing booking estimate, create and update endpoints | Use the same `RoutingService` adapter. Booking services retain their existing capacity, pricing, holds, scheduling and authorization rules. |

The adapter consumes GeoJSON longitude/latitude order and exposes named latitude and longitude fields for Flutter. Missing keys, rejected credentials, timeouts, quota errors and unusable routes produce application errors without provider response text. Runtime booking distance comes from the provider.

### Flutter integration

The five-step form keeps its existing Customer flow. Step 1 searches through the authenticated backend, accepts suggestions, resolves taps through reverse geocoding and displays pickup, drop-off, route segments, distance and estimated duration. Map movements do not send routing requests. The app draws the returned geometry even if a base tile source is absent. Android and Web share the same endpoints and FlutterMap widget. Attribution links cover Geoapify, OpenStreetMap and OpenMapTiles.

### Credit optimization

- The Flutter search field debounces around 500 ms and ignores stale responses. Route preview requests require a valid selected pair.
- The backend keeps a process-local cache of up to 256 identical provider requests for three minutes and spaces outbound requests at least 250 ms apart. Identical booking estimates and previews can reuse the same result during that window.
- The backend reserves up to 1,600 local daily credits in UTC, counting one reservation unit per geocode and ten per route. The local reservation counter resets on process restart and excludes client tile traffic. Use the Geoapify dashboard for provider-side limits and actual usage.
- A provider 429 triggers a 30-second cooldown. The application performs no automatic retries. Logs record aggregate budget usage without addresses or keys.

### Malaysia routing acceptance

The official public playground returned matching Malaysian autocomplete suggestions and live driving GeoJSON for all five requested pairs. Waypoints below are latitude, longitude. Each response used `MultiLineString` geometry. [Geoapify Routing Playground](https://apidocs.geoapify.com/playground/routing)

| Selected pair | Waypoints in latitude, longitude order | Road km | Seconds | Geometry points |
|---|---|---:|---:|---:|
| KL Sentral to KLIA Terminal 1 (Main Building) | (3.132584, 101.687996) → (2.753009, 101.705569) | 58.596 | 2990.699 | 777 |
| KLIA Terminal 1 (Main Building) to Putrajaya | (2.753009, 101.705569) → (2.917972, 101.684080) | 28.501 | 1558.752 | 512 |
| Shah Alam to Sultan Abdul Aziz Shah Airport | (3.073942, 101.518527) → (3.132973, 101.553771) | 16.242 | 776.348 | 212 |
| Petaling Jaya to Kuala Lumpur | (3.098879, 101.645420) → (3.151696, 101.694237) | 11.245 | 591.577 | 326 |
| Seri Kembangan to KLIA Terminal 1 (Main Building) | (3.017184, 101.681113) → (2.753009, 101.705569) | 39.705 | 2218.017 | 667 |

These are the earlier provider playground results. For the opt-in adapter smoke test, use a local terminal with the backend key and explicit zones, set `GEOAPIFY_RUN_LIVE=true` and run `mvn.cmd -f backend/pom.xml "-Dtest=GeoapifyLiveSmokeTest" test`. Remove the opt-in variable after the run. The authenticated audit separately verifies the running Spring API.

### Screenshots and regression verification

Flutter widget screenshots use intercepted location, route and booking responses. The base tile credentials were intentionally omitted from the fixtures. The route-only preview illustrates geometry rendering with synthetic coordinates. [Address suggestions](phase-11b1-screenshots/11-location-suggestions.png) · [Route preview](phase-11b1-screenshots/12-new-booking-locations.png)

| Check | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Phase5IntegrationTest on isolated PostgreSQL | 40 | 0 | 0 |
| Mocked Geoapify adapter tests | 4 | 0 | 0 |
| Opt-in live backend adapter smoke test | 0 | 0 | 1 |
| Flutter analyze | 1 | 0 | 0 |
| Flutter tests | 38 | 0 | 0 |
| Official Geoapify playground routes | 5 | 0 | 0 |
| Flutter Web debug build | 1 | 0 | 0 |
| Android debug APK build and v2 signature verification | 1 | 0 | 0 |

The PostgreSQL suite covers the existing booking workflows and the new location endpoint's authentication, verification, coordinate validation and missing-provider behavior. The Flutter suite checks authenticated autocomplete, route preview, geometry rendering and the existing booking submission flow with fixtures.

### Authenticated DilaDrive results

The user ran the audit against the actual development API. Customer and Admin authentication passed. Autocomplete, geocoding, reverse geocoding, road routing, travel duration, geometry and vehicle category retrieval passed. The airport flag was `false` for all six results in that run.

| Route | Road km | Seconds | Geometry points | Expected airport flag at verified terminal |
|---|---:|---:|---:|---|
| KL Sentral to KLIA T1 | 58.939 | 2998.812 | 811 | true |
| KLIA T1 to Putrajaya | 28.501 | 1558.760 | 512 | true |
| Shah Alam to Subang Airport | 16.207 | 921.873 | 332 | true with verified Skypark pickup/drop-off |
| Petaling Jaya to Kuala Lumpur | 11.245 | 591.582 | 326 | false |
| Seri Kembangan to KLIA T1 | 55.064 | 2497.274 | 725 | true |
| KL Sentral to KLIA T2 | 61.454 | 3277.864 | 887 | true |

The generic Subang search selected 3.134569, 101.545374, outside the Geoapify Skypark terminal feature. The terminal operator and the Civil Aviation Authority identify Skypark as the passenger terminal. The audit now requests Skypark by name. The existing compact terminal feature is retained. Its provider point is 3.1329736, 101.5537714. The generic pin remains excluded until evidence identifies it as an approved passenger pickup point. [Subang Skypark terminal operator](https://www.subangskypark.com/contact/) · [CAAM Subang aerodrome data](https://aip.caam.gov.my/aip/eAIP/2026-08-11/html/eAIP/WM-AD-2.WMSA-en-MS.html) · [Geoapify playground](https://apidocs.geoapify.com/playground/routing)

The supplied KLIA T1 and T2 pins both fall inside the documented rectangles, so the Subang mismatch cannot explain the KLIA failures. The launcher starts Java directly with the current environment and Spring binds `GEOAPIFY_AIRPORT_ZONES` with an empty default. Tests confirm latitude/longitude ordering and detection at either endpoint. An absent or different zone list in the old process is the leading explanation. Its effective settings were unavailable, so the source of the old configuration remains unconfirmed. The new local startup line makes that check observable.

In the next user-executed audit, the terminal-specific Subang lookup returned 3.133339, 101.554001, inside the Skypark zone. Shah Alam to Skypark returned 16.261 km, 779.062 seconds and 212 geometry points. The other five route measurements matched the first run. All six airport flags remained false, with five mismatches. Port 8080 still belonged to Java PID 19152, started at 01:09:11 MYT on 4 December 2026, before the correction. The local executable JAR also lacked the new startup diagnostic. This run confirmed the corrected Subang selection against the earlier backend build. Restart through the approved launcher with `-Build`, confirm the three-zone startup line, and rerun the classification audit.

The regression cases exclude Tune Hotel KLIA2, the KLIA satellite point, the generic Subang pin, Kampung Melayu Subang and a representative point on Jalan Lapangan Terbang Subang. One mocked road geometry crosses the KLIA zone while both endpoints are outside. Only the endpoints affect classification. [Malaysia Geographical Names Gazetteer](https://mygeoname.mygeoportal.gov.my/pdf/10.pdf#page=65) · [Jalan Lapangan Terbang Subang mapping](https://my.geoview.info/jalan_lapangan_terbang_subang%2C10052322556w)

| Live vehicle category | Maximum passengers | Customer rate per km |
|---|---:|---|
| Sedan | 4 | Unconfigured |
| MPV | 5 | Unconfigured |
| 10-seater Van | 8 | Unconfigured |
| 14-seater Van | 11 | Unconfigured |
| 18-seater Van | 15 | Unconfigured |

All five rates returned JSON `null`. The availability query excludes unpriced categories from recommendations and booking calculations reject selections whose rate is null. Approved customer rates are required before demonstration bookings.

### Live acceptance status

| Area | Evidence and pending checks |
|---|---|
| Local backend | Java was listening on 8080. The built JAR contained both the Geoapify adapter and location controller. The live protected profile route returned HTTP 401 without a session. The running process's Geoapify credentials and airport zone configuration were unverified. |
| Corrected backend startup | On 4 December 2026 at 01:38 MYT the launcher built successfully, started Java PID 20316 and logged `Geoapify configured: yes; airport zones configured: yes; valid zones: 3`. A local port check confirmed PID 20316 listening on 8080. The subsequent user-executed audit passed all six classification checks. |
| Regression tests | Six focused Maven adapter tests passed and the opt-in smoke test skipped because live credentials were unavailable to the test process. Flutter passed 39 tests and analysis found no issues. Both PowerShell scripts passed syntax validation. |
| Terminal classification and flight fields | Flutter displays the existing flight fields and time picker only when the backend classifies either pin as an airport. The widget tests cover optional omission and clearing an existing flight when a location changes, including returning to an airport. The booking service rejects flight details for non-airport routes. Live backend classification passed. Live flight UI still needs user-assisted verification. |
| Live rerun | The corrected-process audit returned true for the five terminal routes and false for the ordinary route. The earlier pricing audit verified five unconfigured rates. Both read-only audit modes prompt locally and leave booking records unchanged. |
| Security and quotas | Source and the historical isolated tests cover the Verified Customer gate and input validation. The adapter sends the backend key only to Geoapify and sanitizes provider errors. The process-local UTC counter resets after restart and excludes tiles. Persistence was deferred. Record provider dashboard usage before and after the checks, including tiles. Local counters cannot guarantee zero external cost. No current project usage was supplied. |
| Live Flutter evidence | Capture screenshots of suggestion selection, pin reverse geocoding, tiles and attribution, and the route summary. Compare the displayed distance and duration with the live API and change each pin, including rapid changes, to check stale responses. Check that provider failure presents a retryable error. Existing screenshots are fixture evidence. |
| Live booking | Once both pricing and route evidence are available, obtain permission for demonstration records and use an eligible priced vehicle and verified Customer. Verify estimate, vehicle recommendation, capacity and luggage, availability, distance-based fare, creation and hold, pending update and cancellation, Admin visibility, and the persisted backend-calculated distance and fare. No live booking was created in this pass. |

**Acceptance decision:** Authenticated live routing and airport classification passed against the corrected backend. The user reported all six expected flags: true for each of the five terminal routes and false for Petaling Jaya to Kuala Lumpur. The corrected Subang route returned 16.261 km, 779.062 seconds and 212 geometry points. The other five measurements are preserved in the authenticated routing table above. Live Flutter tiles and the opt-in provider smoke test remain open. Pricing and booking acceptance continue in Phase 11B.2.

## Phase 11B.2 — Pricing Configuration and Actual Booking Testing

### Scope and checkpoint

Configure the approved temporary FYP rates and verify general transport bookings using the existing development API, PostgreSQL and applications. Ordinary routes remain eligible independently of the airport flag. No commercial tariff, schema change or Firebase work is in scope.

The pre-change archive `C:/Users/syafi/AppData/Local/Temp/diladrive-phase-11b2-before-a77b206c-023e-467f-9e0f-a8c09b9c643a.zip` captures the affected pre-existing files and excludes database data, private files and keys. SHA-256 `5B1428D14523D7CA506CC37BBB23CA6C25AAE14871CE2DB9B149362AEA5DD156`. Repository baseline commit `50a6c9b`.

| Files | Change |
|---|---|
| `scripts/test-live-geoapify.ps1` | Apply and re-read approved FYP prices through the existing Admin API. Windows PowerShell 5.1 fixture verified retry behavior and avoided duplicate pricing writes. |
| `BookingPlanFareTest.java`, `Phase5IntegrationTest.java` | Deterministic fare, privileged pricing, historical snapshots and final-charge checks. |
| `booking_form.dart`, `customer_mobile_test.dart` | Display the backend-supplied rate per kilometre in the existing review and check it in the booking widget fixture. |
| This report | Consolidate live, fixture and build evidence. |

### Datasource and approved temporary pricing

Startup evidence from PID 20316 shows `jdbc:postgresql://localhost:5432/diladrive_v2` and the launcher's authenticated identity check returned `diladrive_v2|diladrive_v2_owner`. The full catalog and database owner remain to be independently verified.

| Category | Maximum passengers | Previous live rate | Approved temporary rate per km | Updated persisted rate |
|---|---:|---|---:|---|
| Sedan | 4 | null | RM2.00 | RM2.00 |
| MPV | 5 | null | RM2.50 | RM2.50 |
| 10-seater Van | 8 | null | RM3.50 | RM3.50 |
| 14-seater Van | 11 | null | RM4.50 | RM4.50 |
| 18-seater Van | 15 | null | RM5.50 | RM5.50 |

The user ran `ApplyFypPricing`, confirmed the development database name `diladrive_v2`, and reported that the authenticated Admin API re-read all five approved rates after updating the previously null values. No repeat pricing writes are needed. These are temporary FYP testing rates only.

Admin Web and Flutter Web returned HTTP 200 on ports 5173 and 5192 during this follow-up. The unauthenticated pricing API returned HTTP 401. To verify the independent UI, sign in to Admin Web and open **Business → Pricing**, refresh, then confirm the five configured rates against the table. The HTTP checks establish reachability. The authenticated Admin page remains unverified.

The backend rounds provider road distance to two decimals and multiplies by the category rate with two-decimal half-up monetary rounding. There is no minimum fare. The final charge adds actual toll, actual parking, and extra minutes at RM1.00 per minute (RM60/hour). Booking snapshots remain authoritative after a category price change. Toll and parking stay outside the booking estimate. The deterministic target totals at 50 km are RM100.00, RM125.00, RM175.00, RM225.00 and RM275.00. The Sedan RM158.50 final-charge fixture includes RM8.50 toll, RM5.00 parking and 45 minutes. No fixture charges are live evidence.

### Read-only readiness and proposed records

Reuse the Phase 11A catalog commands with the verified development connection. For account and vehicle readiness, the queries below return aggregate counts and capacities without account details. These are eligibility baselines. For a specific future MYT slot, the read-only booking estimate must still check availability, route duration, licence and road tax through service end, and scheduling buffer.

```sql
BEGIN READ ONLY;
SELECT a.role, c.customer_type, count(*)
FROM account a LEFT JOIN customer c ON c.account_id = a.id
WHERE a.status = 'ACTIVE'
  AND (a.role IN ('ADMIN', 'SUPER_ADMIN', 'DRIVER') OR c.verification_status = 'VERIFIED')
GROUP BY a.role, c.customer_type ORDER BY a.role, c.customer_type;
SELECT c.name, c.rate_per_km,
       count(v.id) FILTER (WHERE a.id IS NOT NULL
                                  AND d.licence_expiry_date >= (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date) AS eligible_today,
       array_agg(DISTINCT format('%s passengers, %s luggage points', v.passenger_capacity, v.luggage_capacity))
           FILTER (WHERE a.id IS NOT NULL
                         AND d.licence_expiry_date >= (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date) AS capacities
FROM vehicle_category c
LEFT JOIN vehicle v ON v.category_id = c.id AND v.status = 'ACTIVE'
    AND v.roadtax_expiry_date >= (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date
LEFT JOIN driver d ON d.account_id = v.driver_id
LEFT JOIN account a ON a.id = d.account_id AND a.role = 'DRIVER' AND a.status = 'ACTIVE'
GROUP BY c.name, c.rate_per_km, c.max_passengers ORDER BY c.max_passengers;
SELECT conrelid::regclass AS table_name, conname, contype
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace AND contype IN ('p','f','u','x')
ORDER BY 1, 2;
ROLLBACK;
```

Use the Phase 11B.1 Flutter launch block with the restricted client tile key entered locally. With the existing verified Individual Customer, select a suggestion and a map pin, confirm the reverse-geocoded address, and capture the markers, road polyline, distance and duration together with attribution. Change each endpoint and confirm that the preview updates.

Prepare both scenarios with two passengers, one small bag and future 30-minute MYT pickup slots in the existing Flutter flow. **Check availability** invokes `POST /api/bookings/estimate`. Stop at vehicle selection or review and capture the selected addresses, pickup slot, backend-recommended category, rate, road distance, duration and estimated fare. If the result has no eligible category, record that result and try another future slot. Estimates and availability for the two proposed demonstration slots remain unconfirmed.

| Proposed record | Route | Expected flight UI | Workflow requiring approval |
|---|---|---|---|
| A | Petaling Jaya to Kuala Lumpur | Fields hidden | Create, view, update, cancel and check release of the hold |
| B | KL Sentral to KLIA Terminal 1 | Optional fields visible | Create, verify, assign and check the Driver Trip |

Obtain explicit approval for the proposed records and selected slots before submission. Operational coverage for interstate journeys still requires owner confirmation.

### Acceptance matrix

Status key: **PASS** has independent API, database, build or automated test evidence. **USER-CONFIRMED** rests on the user's report of the live development workflow. No API response, catalog query or screenshot was collected for it in this session. **PARTIAL** means part of the expected result is user-confirmed and the rest is still open. **BLOCKED** checks remain outstanding.

| ID | Scenario | Environment | Preconditions | Expected | Status | Actual evidence or remaining issue |
|---|---|---|---|---|---|---|
| B2-01 | All five rates persisted | Live Admin API | Development datasource and authorized Admin | Five approved rates survive reread | PASS | User-executed authenticated update and re-read confirmed five approved values in `diladrive_v2`. |
| B2-02 | Admin Pricing displays rates | Live Admin browser | Rates persisted and Admin session | Five approved rates display after refresh | BLOCKED | Authenticated browser confirmation pending. |
| B2-03 | Pricing calculation accuracy | Unit and isolated PostgreSQL | Approved deterministic fixtures | Five base fares and RM158.50 final charge | PASS | Five 50 km fares, decimal rounding and no minimum passed. PostgreSQL verified RM158.50, proration and negative toll rejection. |
| B2-04 | Historical snapshot preservation | Isolated PostgreSQL | Booking with historical rate | Changing rate preserves booking and final-charge base | PASS | An authorized rate change preserved the historical 50.00 km, RM2.00/km and RM100.00 snapshots. |
| B2-05 | Live Flutter map rendering | Live Flutter browser | Restricted tile key and verified Customer | Tiles, markers and road polyline display | PASS | User confirmed actual Geoapify tiles, pickup and drop-off markers and the road polyline at `127.0.0.1:5192`. Attribution deduplication was implemented afterward. |
| B2-06 | Ordinary local route | Live development API and Flutter browser | Verified Customer | Ordinary route and booking review work | PASS | User confirmed Petaling Jaya to Kuala Lumpur, Kampus UiTM Jasin to Melaka Sentral, and Selama to Taiping. |
| B2-07 | Interstate route | Live development API | Approved service coverage | Live interstate road distance and duration | BLOCKED | Operational coverage for example route awaits confirmation. |
| B2-08 | Airport route | Live development API | Three zones and verified Customer | Approved terminal endpoints classify true | PASS | User-confirmed KLIA T1, T2 and Subang results. |
| B2-09 | Optional flight details | Flutter widget and live browser | Airport and ordinary preview | Airport fields optional, stale fields removed | BLOCKED | Existing widget coverage passed in 11B.1. Actual browser acceptance pending. |
| B2-10 | Passenger capacity | Isolated PostgreSQL | Vehicles with known capacity | Reject insufficient passenger capacity | PASS | The focused regression verified every count from 1–15 and no eligible category at 16. It also verified that vehicle capacity constrains eligibility in the existing negative suite. |
| B2-11 | Luggage capacity | Isolated PostgreSQL | Vehicles with known capacity | Weighted luggage must fit actual vehicle | PASS | A five-point load excluded the four-point Sedan. No vehicle fit the nine-point load. |
| B2-12 | Smallest suitable recommendation | Isolated PostgreSQL and live Customer API | Eligible overlapping categories | Recommend the smallest suitable category | PARTIAL | The user confirmed that live vehicle recommendation works after the demo fleet was seeded. The isolated PostgreSQL regression passed. The scripted 19-case post-seed matrix (`test-vehicle-recommendation.ps1`) has not been rerun and its outcomes remain unrecorded. |
| B2-13 | Explicit larger category | Isolated PostgreSQL and live API | Two eligible categories | Larger category only by explicit selection | PASS | The isolated estimate recommended Sedan and the explicit MPV selection persisted the MPV hold. Live selection awaits approval. |
| B2-14 | Unavailable vehicle handling | Isolated PostgreSQL and live API | Missing or ineligible pair | Clear unavailable result without a hold | PASS | Isolated tests rejected expired and inactive resources, insufficient capacity and an unconfigured rate. |
| B2-15 | Actual booking estimate | Live Flutter browser and development API | Persisted rates, verified Customer, eligible slot | Authoritative road distance and fare | PASS | The user confirmed consistent distance, duration and fare across the observed Selama–Taiping booking steps. |
| B2-16 | Actual booking creation | Live development API | Approved demo record and live Flutter map | PENDING booking and reference | USER-CONFIRMED | The user confirmed live booking creation in the development environment. The booking reference and persisted row were not independently read back. |
| B2-17 | Temporary resource hold | Live development API and catalog | Approved pending booking | Atomic driver/vehicle hold | USER-CONFIRMED | The user confirmed that the temporary resource hold was created. The `HELD` assignment row and its reserved window were not independently verified by catalog query. Isolated PostgreSQL coverage (B2-18, B2-23) remains the independent evidence for atomicity. |
| B2-18 | Overlapping reservation prevention | Isolated PostgreSQL | Concurrent conflicting requests | Exclusions prevent duplicate reservations | PASS | Concurrent requests produced one hold and the adjacent slot remained bookable. |
| B2-19 | Customer booking visibility | Live Flutter browser | Approved booking and Customer session | Owner sees booking without held driver identity | PARTIAL | The user's live update and cancellation of their own booking imply owner visibility. That the held driver and vehicle were hidden from the Customer was not separately confirmed. The current mapper only reveals the resource after confirmation. |
| B2-20 | Admin booking visibility | Live Admin browser | Approved booking and Admin session | New booking and persisted details visible | USER-CONFIRMED | Admin verification and assignment of the live booking required opening it in Admin Web. Persisted values were not compared field by field against the catalog. |
| B2-21 | Calendar visibility | Live Admin browser | Approved booking and Admin session | Calendar shows matching slot | BLOCKED | Approved live record required. |
| B2-22 | Pending booking update | Live development API | Approved pending booking and changed request | Recalculate and atomically replace hold | USER-CONFIRMED | The user confirmed live booking updates. Recalculation and the single-hold replacement were not independently verified by catalog query. |
| B2-23 | Failed update preserves hold | Isolated PostgreSQL | Existing booking and forced failed replacement | Booking and hold remain intact | PASS | A forced notification write failure preserved the original hold. |
| B2-24 | Pending cancellation | Live Flutter browser and API | Approved pending booking and cancellation | Confirmation and CANCELLED status | USER-CONFIRMED | The user confirmed live cancellation. |
| B2-25 | Resource release after cancellation | Live development API and catalog | Approved cancelled booking | Hold released and booking retained | BLOCKED | The service releases the hold in the cancellation transaction, and isolated tests cover it. The live `RELEASED` assignment status and retained booking row still need a read-only catalog check. |
| B2-26 | Admin approval and assignment | Live Admin browser and API | Approved separate pending booking | ASSIGNED, one trip and confirmed hold | USER-CONFIRMED | The user confirmed live Admin verification and assignment. One trip row and a `CONFIRMED` assignment were not independently read back. |
| B2-27 | Admin rejection | Isolated PostgreSQL | Pending record and Admin rejection reason | REJECTED, no trip and released hold | PASS | The isolated rejection verified the reason and released the hold. |
| B2-28 | Driver trip visibility | Live Flutter browser | Approved assignment and Driver session | Only assigned driver sees the trip | PARTIAL | The user confirmed that the assigned Driver sees the Trip. That an unassigned Driver cannot see it was not checked live. Isolated authorization tests (B2-33) cover it. |
| B2-29 | Customer trip visibility | Live Flutter browser | Approved assignment and Customer session | Confirmed trip and resource visible | BLOCKED | Approved assignment and Customer session required. |
| B2-30 | Reassignment rules | Isolated PostgreSQL | Multiple eligible drivers and controlled clock | Enforce 120-minute rule and retain history/fare | PASS | The 120-minute boundary, emergency reason, pickup cutoff, concurrency and retained fare passed in isolation. |
| B2-31 | Notification inbox persistence | Live API and browsers | Approved booking activities | Correct recipients, inbox, unread count and refresh | BLOCKED | Prior inbox user confirmation retained. The booking workflow ran live, but nobody checked which inbox entries it produced for each recipient. The Phase 11B.3 recipient matrix lists the expected entries for this check. |
| B2-32 | Corporate booking prerequisites | Isolated PostgreSQL | Individual and Corporate fixtures | Optional quotation and Corporate-only PO gates | PASS | Quotation and corporate PO prerequisites passed against isolated fixtures. |
| B2-33 | Role-based authorization | Isolated PostgreSQL and live API | Distinct authorized roles and account statuses | Reject unauthorized writes and cross-owner access | PASS | Isolated tests covered JWT and role, account status, verification, ownership and pricing authorization. Detailed live role scenarios remain open. |
| B2-34 | Database integrity | Live read-only PostgreSQL | Authorized catalog access and approved record | 14 tables, ownership, constraints and persisted values | BLOCKED | Startup verified database and connected role. Full catalog and record check pending. |
| B2-35 | Backend regression | Unit and isolated PostgreSQL | Isolated database and routing fixtures | Relevant suites pass | PASS | Main Maven run passed 79 tests, including 58 isolated PostgreSQL integration cases and 21 unit or provider-fixture cases. The subsequent focused passenger and luggage integration test passed separately, for 80 passes total. |
| B2-36 | Admin Web build | Local production build | Existing React dependencies | Vite bundle succeeds | PASS | `npm.cmd run build` produced the Vite production bundle. |
| B2-37 | Flutter analysis and tests | Local analysis and widget tests | Existing SDK and packages | No issues and tests pass | PASS | Offline pub get succeeded, format check found zero changes across 32 files, analyzer found no issues and 39 tests passed after the review change. |
| B2-38 | Flutter Web build | Local release build | Existing SDK and packages | Web bundle succeeds | PASS | JavaScript release build succeeded. The optional Wasm dry run flagged the existing Web secure-storage dependency. |
| B2-39 | Android APK build | Local debug build | Android SDK, Gradle and Java 17 | Debug APK succeeds | PASS | Flutter produced `build/app/outputs/flutter-apk/app-debug.apk`. |
| B2-40 | Physical Android runtime | Actual phone | Authorized connected Android device | Login, maps, booking and assigned trip | BLOCKED | `adb devices -l` detected no device. |

### Screenshots and acceptance

The user confirmed live Flutter tiles, both markers, road polyline and the booking progress indicator at `http://127.0.0.1:5192`. In the Selama–Taiping review for 24 December 2026 at 08:00 MYT, one passenger and no luggage received a 14-seater Van recommendation with quotation disabled. The estimate displayed 46.32 km and 47 minutes consistently across the observed steps. The fare matched the configured rate, with 46.32 × RM4.50 = RM208.44. This is user-reported browser evidence. It does not establish submission, a hold, assignment or Driver Trip visibility.

#### Selama–Taiping recommendation audit

The estimate query sorts qualifying resources by category passenger limit, then by actual vehicle passenger and luggage capacity. It excludes unpriced categories, inactive vehicles, missing or inactive drivers, insufficient capacity, road tax or licences expiring before service end, overlapping holds and assignments for either resource, and overdue confirmed trips that remain incomplete. The reserved window includes the configured buffer. The query returns categories with at least one qualifying pair, and the service recommends the first category. No allocation changes were made.

| Category | Live rate | Slot-level evidence |
|---|---:|---|
| Sedan | RM2.00/km | User's read-only pgAdmin audit found zero registered vehicles. |
| MPV | RM2.50/km | User's read-only pgAdmin audit found zero registered vehicles. |
| 10-seater Van | RM3.50/km | User's read-only pgAdmin audit found zero registered vehicles. |
| 14-seater Van | RM4.50/km | The only returned category. The user reported one active Toyota Hiace, 11 passenger seats and 16 luggage points, linked to an active driver. Road tax expires 6 April 2027 and the driver's licence expires 25 February 2027. |
| 18-seater Van | RM5.50/km | User's read-only pgAdmin audit found zero registered vehicles. |

The user-confirmed inventory explains the Selama–Taiping recommendation. The four other categories had no vehicles to evaluate. The estimate found the active Hiace eligible at request time. No recommendation algorithm change was warranted. This inventory evidence does not establish availability for a different slot or verify the full PostgreSQL catalog.

A read-only connection to the local development database reached PostgreSQL, which required a password. Run the following in the authorized `psql` session on `diladrive_v2`. Use the exact `estimatedEndAt` and `bufferMinutes` from the live estimate. The displayed 47 minutes is rounded. The query reports per-category reasons as counts of vehicles and reveals no driver identities. Counts can overlap. A rerun shows current availability for the slot, which may differ from the original estimate.

```sql
\prompt 'Exact estimatedEndAt with +08:00 offset: ' end_at
\prompt 'Exact bufferMinutes: ' buffer
BEGIN READ ONLY;
WITH slot AS (
    SELECT timestamptz '2026-12-24 08:00:00+08' AS pickup,
           :'end_at'::timestamptz AS service_end,
           :'end_at'::timestamptz + make_interval(mins => :'buffer'::integer) AS reserved_until
), flags AS (
    SELECT c.name, c.max_passengers, c.rate_per_km, v.id AS vehicle_id,
           v.status = 'ACTIVE' AS vehicle_active,
           c.max_passengers >= 1 AND v.passenger_capacity >= 1
             AND v.luggage_capacity >= 0 AS fits,
           v.passenger_capacity, v.luggage_capacity,
           d.account_id IS NOT NULL AS has_driver,
           a.role = 'DRIVER' AND a.status = 'ACTIVE' AS driver_active,
           d.licence_expiry_date >= (s.service_end AT TIME ZONE 'Asia/Kuala_Lumpur')::date AS licence_valid,
           v.roadtax_expiry_date >= (s.service_end AT TIME ZONE 'Asia/Kuala_Lumpur')::date AS road_tax_valid,
           EXISTS (SELECT 1 FROM assignment x
                   WHERE (x.vehicle_id = v.id OR x.driver_id = d.account_id)
                     AND x.status = 'HELD'
                     AND x.reserved_from < s.reserved_until AND x.reserved_until > s.pickup) AS blocked_by_hold,
           EXISTS (SELECT 1 FROM assignment x
                   WHERE (x.vehicle_id = v.id OR x.driver_id = d.account_id)
                     AND x.status IN ('CONFIRMED', 'COMPLETED')
                     AND ((x.reserved_from < s.reserved_until AND x.reserved_until > s.pickup)
                       OR (x.status = 'CONFIRMED' AND x.reserved_until <= now()
                         AND EXISTS (SELECT 1 FROM trip t WHERE t.assignment_id = x.id AND t.status <> 'COMPLETED'))))
             AS blocked_by_assignment
    FROM vehicle_category c CROSS JOIN slot s
    LEFT JOIN vehicle v ON v.category_id = c.id
    LEFT JOIN driver d ON d.account_id = v.driver_id
    LEFT JOIN account a ON a.id = d.account_id
)
SELECT name, rate_per_km, count(vehicle_id) AS vehicles,
       string_agg(DISTINCT format('%s passengers / %s luggage points', passenger_capacity, luggage_capacity), ', ')
           FILTER (WHERE vehicle_id IS NOT NULL) AS actual_capacities,
       count(*) FILTER (WHERE vehicle_id IS NOT NULL AND NOT vehicle_active) AS inactive_vehicles,
       count(*) FILTER (WHERE vehicle_id IS NOT NULL AND NOT fits) AS insufficient_capacity,
       count(*) FILTER (WHERE vehicle_id IS NOT NULL AND NOT has_driver) AS missing_driver,
       count(*) FILTER (WHERE has_driver AND driver_active IS NOT TRUE) AS inactive_or_invalid_driver,
       count(*) FILTER (WHERE has_driver AND licence_valid IS NOT TRUE) AS invalid_licence,
       count(*) FILTER (WHERE vehicle_id IS NOT NULL AND road_tax_valid IS NOT TRUE) AS invalid_road_tax,
       count(*) FILTER (WHERE blocked_by_hold) AS overlapping_hold,
       count(*) FILTER (WHERE blocked_by_assignment) AS assignment_conflict,
       count(*) FILTER (WHERE rate_per_km IS NOT NULL AND vehicle_active AND fits
                         AND has_driver AND driver_active AND licence_valid AND road_tax_valid
                         AND NOT blocked_by_hold AND NOT blocked_by_assignment) AS eligible
FROM flags GROUP BY name, rate_per_km, max_passengers ORDER BY max_passengers;
ROLLBACK;
```

The UI now displays the category passenger limit from the API, explains the recommended category, highlights the estimated total, uses singular and plural passenger labels, and renders one set of Geoapify, OpenStreetMap and OpenMapTiles attribution links. The category limit is separate from actual vehicle capacity. Flutter analysis reported no issues and all 40 tests passed. The isolated PostgreSQL recommendation regression passed and the read-only audit SQL ran successfully against that isolated schema. The latest UI changes have not yet been checked in the authenticated browser.

The user reached Review Booking for Kampus UiTM Jasin to Melaka Sentral, 31 December 2026 at 04:00 MYT, with nine passengers, three small bags, two medium bags and one large bag (ten points). Flutter recommended 14-seater Van at RM4.50/km and the user enabled the quotation request.

| Capture | Distance | Duration | Fare |
|---|---:|---:|---:|
| Route preview | 30.73 km | 26 min | |
| Vehicle selection | 30.44 km | 25 min | RM136.98 |
| Review | 30.73 km | 25 min | RM138.29 |

The two fares agree with their respective distances and rate. The captures were taken at different times and do not establish same-session drift. Preview and booking pass the same selected coordinates to the driving adapter and can share a cached route. Preview displays rounded raw provider distance; the booking service applies two-decimal half-up rounding before fare calculation. Vehicle selection and Review read the same estimate in Flutter. A separate estimate, create or update may recalculate after the short routing cache expires.

The development changes reuse a current preview when the coordinates are unchanged, use the same whole-minute presentation across steps, and preserve the current preview revision guard. Flutter sends the customer's accepted fare on create and existing acceptance object on update. The backend uses the supplied values as a comparison with its recalculated price, before creating or replacing a hold. A conflict keeps the previous quote on screen and offers an explicit refresh. The refreshed estimate returns to vehicle selection and requires a new confirmation. The existing create API still accepts older requests without the optional guard field. Live verification of the new guard requires deploying the updated backend and Flutter build.

The follow-up Maven run passed 50 tests, including 42 isolated PostgreSQL integration cases. The stale create fare regression returned HTTP 409 and verified that neither a booking nor an assignment hold was written. Flutter analyze reported no issues, 40 tests passed, and the Flutter Web release and Android debug APK builds succeeded. The widget tests verified that review reused the vehicle-selection estimate, a changed fare required a refresh and a second confirmation, and a late route response could not overwrite the latest selected location. No development records or FYP rates were changed during the follow-up.

The booking UI keeps the ocean-blue theme and five steps. The booking progress indicator, larger map on wide layouts, pickup and drop-off affordances, vehicle card selections, fare summary and quotation description follow the existing Mobile Design Handoff. The recommendation indicates a qualifying result at estimate time. A read-only live check still needs to confirm the actual vehicle's capacities, driver association, licence, road tax, buffer and reservation windows for the original slot. For a fresh check, use the exact start, end and buffer from the estimate. A later query establishes current eligibility for that slot. It cannot establish what was available at the time of the earlier captures.

For a repeatable Windows map launch, close the old preview on port 5192 and run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-flutter-web.ps1` from the repository root. Use its secure prompt with a client tile key restricted to `http://127.0.0.1:5192` and open that exact origin. The launcher supplies `MAP_TILE_URL` and attribution. The client tile key is visible in map requests by design. No project VS Code launch configuration was found. A Windows PowerShell 5.1 check with a fixture key verified the exact launcher arguments and project directory. Browser verification of tiles, markers, road polyline, zoom, pan and attribution requires the configured client key.

No Phase 11B.2 live screenshots are available yet. Capture refreshed Admin Pricing, authenticated Flutter maps with attribution, and approved booking and assignment states in `docs/phase-11b2-screenshots/` after local verification and redaction. Record provider dashboard usage before and after when available. Local counters reset after restart and exclude client tile traffic.

#### Approved demonstration fleet

The user authorized four additional Driver and Vehicle pairs for FYP testing. The original active 14-seater Toyota Hiace and associated Driver are excluded from this operation. The approved seats and luggage points are demonstration values.

| Registration | Category | Vehicle | Seats | Luggage points | Driver |
|---|---|---|---:|---:|---|
| DEMO001 | Sedan | Perodua Bezza | 4 | 6 | Demo Driver 01 |
| DEMO002 | MPV | Toyota Vellfire | 5 | 12 | Demo Driver 02 |
| DEMO003 | 10-seater Van | Toyota Hiace | 8 | 12 | Demo Driver 03 |
| DEMO004 | 18-seater Van | Toyota Coaster | 15 | 24 | Demo Driver 04 |

From the project root, with Spring Boot running, execute:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\seed-demo-fleet.ps1
```

The launcher correlates the Java process on loopback port 8080 with PostgreSQL client ports and verifies their database and role in a read-only transaction. It prompts for the local PostgreSQL password, Admin credentials, and a password for any new Drivers. The script checks existing identifiers, creates missing records via authenticated multipart endpoints, and re-reads the pairings. Clearly labelled PNG fixtures are generated in memory and use the normal private file handling. New licence and road tax fixture expiry is 31 December 2028. There are no pricing or booking calls.

PowerShell parsing and PNG checks passed. A mocked API exercise interrupted the second vehicle write, resumed successfully with all four pairs verified, and created no duplicates on a second rerun. The user subsequently ran the script live. It verified backend connections to `diladrive_v2` as `diladrive_v2_owner`, created DEMO001–DEMO004 with their four Drivers and verified them through authenticated API rereads. MVX1728 remains the original 14-seater in the test fleet.

#### Post-seed recommendation test

The authenticated retry passed inventory and Customer login. Geoapify returned “No road route could be calculated for these locations” for the first Selama–Taiping pin pair, so the 19 cases did not run live. The script now tries at most four pairs from the first two distinct Geoapify matches per locality in Perak, prints the selected pins, and reuses the first successful pair across the cases. A fixture with an unroutable first pair confirmed the fallback and all 19 simulated cases passed.

From the project root, with the Geoapify-enabled development backend running:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-vehicle-recommendation.ps1
```

Enter an active Admin or Super Admin account for the inventory check and a verified Customer account for estimates. The script checks persisted category rates and passenger and luggage capacities for all five plates, plus Driver association, account status, licence and road tax validity through the estimated end. It checks actual slot eligibility from the Customer estimate and reports an unavailable category as `BLOCKED` when the expected category is excluded. Existing hold and assignment diagnostics in the read-only SQL above can then help isolate the reason. For a different slot, add `-PickupAt 'yyyy-MM-ddTHH:mm'` using a future half-hour MYT time.

The default tries up to four future 09:00 MYT slots, preferring the first with all five categories. The script geocodes Selama and Taiping once, keeps the same coordinates for every estimate, and reuses the baseline for both one-passenger, zero-luggage cases. This lets the existing provider cache serve repeated routing requests. It prints the 10 passenger and nine luggage cases, actual backend distance, rate, fare and outcome. It checks the reported fare against two-decimal half-up rounding and makes no booking, hold, inventory or pricing writes.

All 19 cases passed in a Windows PowerShell mock run. The first authenticated post-seed attempt passed the inventory checks and stopped at the baseline estimate with HTTP 400. The previous script omitted the Spring validation details. The updated script serializes coordinates as decimal numbers with at most six fractional digits, sends the MYT slot with explicit seconds, and reports backend validation fields when available. A loopback HTTP fixture verified both the request format and that the script displays Spring-style field errors from a 400 response. On 7 December 2026, the development API was unreachable on port 8080. The original HTTP 400 cause and all 19 actual recommendation outcomes still require the authenticated rerun.

#### User-confirmed booking workflow

On 7 December 2026 the user reported that the following work in the development environment: vehicle recommendation, booking creation, temporary resource holds, booking updates, cancellation, Admin verification and assignment, and Driver Trip visibility. The acceptance matrix records these as **USER-CONFIRMED** or **PARTIAL**. No API responses, catalog rows or screenshots of these records were collected in this session. Independent evidence for the same rules still comes from the isolated PostgreSQL suite: B2-18 overlapping reservations, B2-23 hold preservation on failed update, B2-27 rejection, B2-30 reassignment and B2-33 authorization.

Acceptance remains open for the following checks:

- The scripted 19-case post-seed recommendation matrix (B2-12).
- Admin Pricing UI (B2-02).
- Interstate coverage (B2-07).
- Flight fields in the live browser (B2-09).
- Hiding the held driver from the Customer (B2-19).
- Calendar visibility (B2-21).
- Release of the hold after cancellation (B2-25).
- Customer Trip visibility (B2-29).
- Phase-specific inbox entries (B2-31).
- The full PostgreSQL catalog (B2-34).
- The physical Android runtime (B2-40).

With the user's confirmation of the core workflow, the Firebase readiness audit proceeds below. Firebase implementation still requires separate approval.

## Phase 11B.3 — Firebase Push Notification Readiness Audit

### Scope

This is a read-only audit of the source as of 7 December 2026, including the uncommitted working copy on top of `50a6c9b`. No source, configuration, migration or database record was changed. No Firebase project, credential or dependency was created. Implementation waits for review and approval of this plan.

### Current readiness status

**Overall: not ready. There is no Firebase integration in the source.** The persisted inbox, the `device_token` table and token revocation scoped to the account at logout are in place. Delivery, registration, client messaging and Firebase configuration are all missing.

| Area | Current implementation | Status |
|---|---|---|
| Persisted inbox | `notification` table, `Notification` entity, `NotificationRepository`, `NotificationService`, `NotificationController`. Every endpoint is scoped to the account (`GET /api/notifications`, `GET /api/notifications/unread-count`, `PUT /api/notifications/{id}/read`). | Ready. Reuse it as the source of every push. |
| Notification producers | Rows are written through `BookingNotifications` (`admins`, `send`, `sendTrip`) and directly in `AccountService.verify`. They are saved inside the same transaction as the business change, so a rollback also discards the inbox row. | Ready. There are only two places to hook into. |
| `device_token` table | `id`, `account_id`, globally unique `token`, `platform` (`ANDROID`, `IOS`, `WEB`), `revoked_at` and `updated_at`. | Ready. No schema change needed. |
| `DeviceToken` entity | It is mapped, but has no public constructor, no accessors, and `updated_at` is not updated automatically. | Incomplete. |
| Token repository | `DeviceLogoutRepository.revoke(accountId, token)` only. There are no register, refresh, lookup or invalid-token operations. | Missing. |
| Registration API | None. No endpoint writes `device_token`. | Missing. |
| Logout | `POST /api/auth/logout` accepts an optional `deviceToken` (at most 4,096 characters). It revokes that token only if the caller's account owns it, then revokes the JWT in memory after commit. | Backend ready. Flutter `TransportRepository.logout()` sends no body, so the token is never revoked. |
| Push delivery | No sender, no Firebase Admin SDK, no after-commit dispatch, no async executor. | Missing. |
| Spring dependencies | `pom.xml` has no `firebase-admin`. | Missing. |
| Flutter dependencies | `pubspec.yaml` has no `firebase_core`, `firebase_messaging` or `flutter_local_notifications`. | Missing. |
| Android configuration | `applicationId` and `namespace` are still the template placeholder `com.example.diladrive_v2`. There is no `google-services.json`, no Google Services Gradle plugin (AGP 9.1.0 and Kotlin 2.4.0 are declared), and no `POST_NOTIFICATIONS` permission or default notification channel in `AndroidManifest.xml`. `minSdk` follows the Flutter default. | Missing. Decide the package name before registering with Firebase. |
| Flutter session lifecycle | `SessionController` restores the JWT from secure storage, logs in, refreshes on resume and expires on 401. | Ready to hook into. |
| Flutter inbox and navigation | `Notifications` view, unread badge in `MobileShell` refreshed on app resume, and `notificationDestination()` mapping `targetRoute` to booking, trip and document screens with role checks. | Reusable for notification taps. `MaterialApp` has no `navigatorKey` and is rebuilt per session, so taps that arrive before the app's screens are built cannot navigate yet. |
| Firebase files and secrets | None found in backend, Flutter or Admin Web source. | No secrets to remove. |

### Existing notification events and recipients

These are all the events present in the source. Push delivery adds no new events or recipients. Each push mirrors exactly one inbox row.

| Type | Use case and trigger | Recipient | Stored `targetRoute` | Proposed push |
|---|---|---|---|---|
| `ACCOUNT_VERIFICATION` | UC004 Admin verifies or rejects a Customer | That Customer | none (Flutter falls back to Profile by type) | Android |
| `BOOKING_CREATED` | UC008 Customer creates a booking | All active Admin and Super Admin accounts | `/bookings/{id}` | None (inbox only, Admin Web) |
| `BOOKING_UPDATED` | UC010 Customer updates a pending booking | All active Admin and Super Admin accounts | `/bookings/{id}` | None (inbox only) |
| `BOOKING_CANCELLED` | UC011 Customer cancels | All active Admin and Super Admin accounts | `/bookings/{id}` | None (inbox only) |
| `BOOKING_REJECTED` | UC012 Admin rejects | Booking Customer | `/bookings/{id}` | Android |
| `BOOKING_APPROVED` | UC012/UC013 approve and assign | Booking Customer | `/bookings/{id}` | Android |
| `DRIVER_ASSIGNED` ("Trip assigned") | UC013 assignment | Assigned Driver | `/trips/{id}` | Android |
| `TRIP_REASSIGNED` | UC014 reassignment | Booking Customer | `/bookings/{id}` | Android |
| `DRIVER_REMOVED` | UC014 reassignment | Previous Driver | `/trips/{id}` | Android. Tapping it opens the inbox, because the removed Driver can no longer open the trip. |
| `DRIVER_ASSIGNED` ("Replacement trip assigned") | UC014 reassignment | Replacement Driver | `/trips/{id}` | Android |
| `TRIP_ON_THE_WAY`, `TRIP_ARRIVED_PICKUP`, `TRIP_PICKED_UP`, `TRIP_ARRIVED_DESTINATION`, `TRIP_COMPLETED` | UC016 Driver records a milestone | Booking Customer | `/trips/{id}` | Android |
| `TRIP_CHARGES_CONFIRMED` | Admin confirms final charges | Booking Customer | `/trips/{id}` | Android |
| `QUOTATION_ISSUED` | UC018 | Booking Customer | `/bookings/{id}` | Android |
| `QUOTATION_APPROVED`, `QUOTATION_REJECTED` | UC019 Customer responds | All active Admin and Super Admin accounts | `/bookings/{id}` | None (inbox only) |
| `PURCHASE_ORDER_RECORDED` | UC020 | Booking Customer (Corporate) | `/bookings/{id}` | Android |
| `INVOICE_GENERATED` | UC021 | Booking Customer | `/bookings/{id}` | Android |
| `RECEIPT_GENERATED` | UC022 | Booking Customer | `/bookings/{id}` | Android |

The Flutter app accepts only Customer and Driver sessions. Admin and Super Admin accounts therefore never register mobile tokens and receive no push. The sender also checks this independently (see Security).

### Proposed backend API contracts

All routes require a valid JWT through the existing security chain. They return `application/problem+json` errors consistent with the current handlers, and only an active `CUSTOMER` or `DRIVER` account may call them. The registration operations sit on the existing `NotificationController`, so no new module or inbox is created.

| Method and path | Request | Response | Behavior |
|---|---|---|---|
| `PUT /api/notifications/device-token` | `{ "token": string 1–4096, "platform": "ANDROID", "previousToken": string? }` | `204` | Upsert by `token`. Insert a new row, or reassign the existing row to the caller, clear `revoked_at` and set `updated_at = now()`. If `previousToken` is present and owned by the caller, revoke it in the same transaction. The call is idempotent. `IOS` and `WEB` are rejected with `400` while out of scope. |
| `DELETE /api/notifications/device-token` | `{ "token": string }` | `204` | Revokes the token only if the caller owns it. Returns `204` even when there is no match, so it does not reveal whether a token exists. Used when the user turns notifications off while signed in. |
| `POST /api/auth/logout` (existing) | `{ "deviceToken": string? }` | `204` | Unchanged. Flutter must start sending the current FCM token. |
| `GET /api/notifications`, `/unread-count`, `PUT /{id}/read` (existing) | Unchanged | Unchanged | A tap on a push marks the row read through the existing endpoint. |

The push payload sent to FCM contains:
- **Android notification:** `title` and `body`, copied from the inbox row's title and description. These contain only the event title and booking reference.
- **Data:** `notificationId`, `type`, `targetRoute` and `accountId`.
- **Android options:** `channel_id = diladrive_updates`, `tag = notificationId` (Android replaces a repeated message rather than stacking it), and high priority for trip milestones.

### Required Spring Boot changes (proposed, not implemented)

Every change follows the existing package-by-layer layout. None touches booking, pricing or assignment rules.

| Package | Change |
|---|---|
| `pom.xml` | Add `com.google.firebase:firebase-admin` at a version pinned and checked for vulnerabilities when this is implemented. |
| `config` | Add `PushConfiguration`. If `DILADRIVE_FCM_ENABLED=true`, build `FirebaseMessaging` from the credentials file named by `GOOGLE_APPLICATION_CREDENTIALS` (or `DILADRIVE_FIREBASE_CREDENTIALS`) and from `FIREBASE_PROJECT_ID`. Otherwise register a no-op gateway that logs `Push delivery disabled`, following the pattern of the earlier routing fallback. Add a small bounded `ThreadPoolTaskExecutor` with `@EnableAsync` for push work only. Startup logs whether push is configured, never the credential contents. |
| `dto` | Add `DeviceTokenInput`, with a validated token, the platform, and an optional previous token. |
| `repository` | Add `DeviceTokenRepository` (JdbcTemplate, like `DeviceLogoutRepository`), with these operations: <br>• `upsert(accountId, token, platform)` using `INSERT … ON CONFLICT (token) DO UPDATE SET account_id, platform, revoked_at = NULL, updated_at = now()` <br>• `revokeOwned` <br>• `activeTokens(accountId)` joined to `account` with `status = 'ACTIVE'` and role `CUSTOMER` or `DRIVER` <br>• `revokeInvalid(token)` <br>`DeviceLogoutRepository` keeps its current behavior. |
| `service` | Add `DeviceTokenService` for registration and ownership rules, and a `NotificationCreated(notificationId, accountId)` event record. <br>`BookingNotifications` and the single `AccountService.verify` call publish that event after each `notifications.save`. This is the only edit to existing services. <br>Add `PushNotificationService`, using `@TransactionalEventListener(phase = AFTER_COMMIT)` and `@Async`. It reloads the committed row, sends one message per active token, and maps FCM errors: <br>• `UNREGISTERED` / `INVALID_ARGUMENT` (bad token) revokes the token in a new transaction. <br>• `UNAVAILABLE`, `INTERNAL` or `QUOTA_EXCEEDED` is logged without the token value, with no retry loop. <br>• `SENDER_ID_MISMATCH` / authentication errors are logged once as a configuration fault. |
| `controller` | Add the two device-token routes to `NotificationController`. |
| `exception` | Reuse `ServiceProblem`. Firebase exceptions never reach clients. |

Guarantees from this design:

- **Push only after commit.** `AFTER_COMMIT` means a rolled-back booking, assignment or update sends nothing. The existing B2-23 forced-failure path therefore produces no push.
- **The inbox always survives push failures.** The row is committed before any send. Sends run asynchronously outside the request, so a Firebase outage cannot fail or slow a booking.
- **No duplicates.** There is one event per inbox row and one message per active token. `token` is globally unique, so one device never holds two rows. Android `tag = notificationId` collapses any repeated display. Flutter also ignores a `notificationId` it has already shown.
- **No cross-account leakage.** Each message is addressed only to tokens whose `account_id` equals the inbox row's `account_id`, read at send time. Re-registering a token moves it to the new owner. A Flutter tap is ignored unless `accountId` matches the signed-in session.

### Required Flutter changes (proposed, not implemented)

| Area | Change |
|---|---|
| Dependencies | Add `firebase_core`, `firebase_messaging` and `flutter_local_notifications` (FCM shows nothing on Android while the app is in the foreground). Pin versions compatible with Dart `>=3.4`, AGP 9.1.0 and Kotlin 2.4.0 when this is implemented, and raise `minSdk` if FlutterFire requires it. |
| Android build | Set the approved `applicationId` and `namespace`. Add the Google Services Gradle plugin. Place `google-services.json` in `android/app/`, kept out of git (see Firebase Console setup). Add `POST_NOTIFICATIONS`, the `default_notification_channel_id` metadata and a monochrome notification icon. |
| `services/push_messaging.dart` | Add a service-layer wrapper that handles initialization, permission requests, `getToken`, `onTokenRefresh`, `deleteToken`, foreground display, tap streams, and a top-level `@pragma('vm:entry-point')` background handler. The background handler makes no API calls and stores no message content. On `kIsWeb` and iOS the wrapper does nothing, and the inbox still works there. |
| `TransportRepository` | Add `registerDevice(token, previousToken)` and `unregisterDevice(token)`. `logout()` sends `{deviceToken}` when one is available. |
| `SessionController` | After a successful `login()` or `restore()` with a supported role, request permission (Android 13+). If granted, register the token. If denied, show a single inline notice and keep the inbox working. On `onTokenRefresh`, register with `previousToken`. On `logout()`, send the token, then call `deleteToken()`. On `expire()` (401), call `deleteToken()` locally, because the backend cannot be called. FCM then invalidates the token and the backend revokes it on the next send. |
| Navigation | Give `MaterialApp` a stable `GlobalKey<NavigatorState>`. Buffer the tap from `getInitialMessage()` (app was not running) or `onMessageOpenedApp` (app in the background) until `restoring` is false and a session exists. Drop it if `accountId` differs. Mark the row read, then push `notificationDestination(targetRoute, …)`. If that returns null, or for `DRIVER_REMOVED` and `ACCOUNT_VERIFICATION`, open the inbox or Profile, as the inbox does today. |
| Foreground | Show a local notification. Refresh the unread badge through the existing `badge()`. |
| Tests | Add widget and unit tests with a fake messaging wrapper covering: registration after login, `previousToken` on refresh, logout body and `deleteToken`, tap routing for each route type, ignored taps for a different account, duplicate `notificationId` suppression, and denied permission. |

### Required Firebase Console setup

1. Agree on the final Android package name, for example `com.diladrive.app`. Firebase binds `google-services.json` to it. Changing `applicationId` also changes the installed app identity, so any existing debug install must be uninstalled.
2. Create (or reuse) one Firebase project on the Spark (free) plan. FCM has no per-message charge. Disable Google Analytics unless it is required.
3. Add an Android app with that package name. A SHA-1 fingerprint is not required for FCM. Download `google-services.json` to `mobile-app/android/app/`, and add the file to `.gitignore`.
4. Under **Project settings → Cloud Messaging**, confirm that **Firebase Cloud Messaging API (V1)** is enabled. The legacy API is not used.
5. Under **Project settings → Service accounts**, generate one private key for the backend. Store it outside the repository, for example `%USERPROFILE%\.diladrive\firebase-admin.json`, with permissions limited to the current Windows user. Never paste it into chat, scripts or `application.properties`.
6. Supply `GOOGLE_APPLICATION_CREDENTIALS` (the file path), `FIREBASE_PROJECT_ID` and `DILADRIVE_FCM_ENABLED=true` to the backend process only. `start-backend.ps1` would get an optional prompt or path pass-through, matching the Geoapify approach.
7. Limit IAM membership on the Firebase project to the project owner. Rotate the service account key if it is ever exposed.

### Admin Web notifications

Admin Web loads `/notifications/unread-count` and the latest six notifications when the shell mounts, and reloads them after a notification is marked read. It does not poll and has no service worker. Admins receive `BOOKING_CREATED`, `BOOKING_UPDATED`, `BOOKING_CANCELLED` and the quotation response events.

**Recommendation: browser push is not necessary for the FYP scope.** Web push would need these, and adds little over the existing inbox for staff who already have the portal open:
- a Firebase Web app;
- a VAPID key;
- a service worker;
- a secure origin;
- browser permission prompts;
- a second token lifecycle for the `WEB` platform.

An optional improvement, subject to separate approval, is to re-request the existing unread-count endpoint about every 60 seconds while the tab is visible. That needs no Firebase, schema or backend change.

### Security considerations

- **Credentials.** The service account key lives only in a file outside the repository, referenced by an environment variable. It is never committed, logged or included in API responses. `google-services.json` and any generated `firebase_options.dart` contain client identifiers, not server secrets, but should still be kept out of git. Separately, the current uncommitted `application.properties` hardcodes the datasource password and a JWT signing secret, replacing the earlier environment placeholders. Restore the `${DB_URL}`, `${DB_USER}`, `${DB_PASSWORD}` and `${DILADRIVE_JWT_SECRET_BASE64}` placeholders before any commit, in keeping with the no-hardcoded-credentials rule.
- **Token ownership.** A token is bound to the authenticated caller only through the JWT. A client-supplied account ID is never trusted. Revocation and deletion are scoped to the account. Reassigning a token on a new login stops the previous account from receiving pushes on a shared device.
- **Send-time authorization.** Recipients are resolved from the inbox row's account, and only active `CUSTOMER` or `DRIVER` accounts are included. Deactivating an account or changing its role stops delivery without a cleanup job.
- **Payload minimization.** Titles and bodies contain only the event title and booking reference. No addresses, fares, phone numbers or names go to Google or the lock screen. Details load through the authenticated API after a tap.
- **Logging.** Never log token values, credential paths' contents or payload bodies. Log aggregate counts and FCM error codes only.
- **CORS.** The current wildcard origin policy in `WebSecurityConfiguration` is unrelated to FCM. It should still be restricted to the approved Admin Web and Flutter Web origins before any deployment.
- **Abuse limits.** Token length is capped at 4,096. Re-registering the same token is idempotent. The global unique index prevents token rows from multiplying.

### Physical Android testing plan

Prerequisites:
- An approved Android device that `adb devices -l` lists as `device`.
- `adb -s <id> reverse tcp:8080 tcp:8080`.
- The backend running with Firebase credentials.
- The approved package name with `google-services.json` in place.
- A verified Customer and two Drivers.

Use Android 13 or later to cover the runtime permission prompt. Test on an older device too if one is available. Record evidence as redacted screenshots in `docs/phase-11b3-screenshots/`. The token check uses aggregate SQL only:

```sql
BEGIN READ ONLY;
SELECT a.role, d.platform, (d.revoked_at IS NULL) AS active, count(*)
FROM device_token d JOIN account a ON a.id = d.account_id
GROUP BY a.role, d.platform, active ORDER BY 1, 2, 3;
ROLLBACK;
```

| ID | Scenario | Expected |
|---|---|---|
| F-01 | Install and launch the debug APK under the new package name | The app starts and sign-in works over USB reverse. |
| F-02 | First Customer login on Android 13 or later; allow the permission | Prompt shown once. One active `ANDROID` token appears for the `CUSTOMER` role. |
| F-03 | Deny the permission | The app stays usable. No token is registered. The inbox and badge still update. |
| F-04 | Foreground: Admin approves a booking | A local notification shows, the badge increments and the inbox row exists. |
| F-05 | Background: Driver records `ON_THE_WAY` | A system notification appears. Tapping it opens Trip detail and marks the row read. |
| F-06 | App not running (swiped away): Admin issues an invoice | A system notification appears. Tapping cold-starts the app, restores the session and opens the booking. |
| F-07 | Tap routing for each route type: booking, trip, verification, `DRIVER_REMOVED` | Each opens the correct screen. `DRIVER_REMOVED` opens the inbox. |
| F-08 | Assignment and reassignment | Only the assigned and replacement Drivers receive the trip pushes. The Customer receives the reassignment push. |
| F-09 | Logout, then trigger a Customer event | The token is revoked. No push arrives. The inbox row still exists at the next login. |
| F-10 | Shared device: Customer logs out, Driver logs in, then events for both accounts | Only Driver events arrive. A stale tap carrying the Customer's `accountId` is ignored. |
| F-11 | Token refresh: clear app data or reinstall, then log in | A new token is registered and the previous one is revoked, through `previousToken` or on the first `UNREGISTERED` response. |
| F-12 | Push disabled or credentials missing on the backend | Booking, assignment and trip actions succeed. Inbox rows persist. The startup log shows push disabled. |
| F-13 | Device offline when the event commits | The inbox row is present after reconnecting. FCM may deliver late within its retention window. |
| F-14 | Repeat an action that produces one event | Exactly one notification per device per event. |
| F-15 | Admin-only events (`BOOKING_CREATED`, quotation response) | No mobile push. Admin Web shows the inbox entry. |

Automated coverage to add with the implementation:
- Isolated PostgreSQL tests: rollback sends no push; gateway failure keeps the inbox row and returns 2xx; token upsert reassigns ownership; logout and `DELETE` revoke only the caller's tokens; `UNREGISTERED` revokes; inactive accounts and Admin accounts receive nothing.
- Flutter widget tests, as listed under Required Flutter changes.

### Decisions required before implementation

| Decision | Recommendation |
|---|---|
| Final Android `applicationId` | Approve a non-template ID such as `com.diladrive.app` before registering with Firebase. |
| Firebase project owner and Google account | The FYP owner's account, Spark plan. |
| Platforms | Android only. iOS and Flutter Web push are out of scope. The inbox covers them. |
| Admin Web | No browser push. Optional 60-second unread polling, approved separately. |
| `google-services.json` in git | Exclude it, and document local placement. |
| Credential delivery | Environment variable pointing to a file outside the repository, with an optional prompt in `start-backend.ps1`. |
| Library versions | Pin at implementation time after a compatibility and advisory check. |

**Readiness decision:** The schema, inbox, producers and logout contract can support FCM without new tables, modules or changes to booking, pricing or assignment rules. Implementation is on hold until the decisions above and this plan are approved.

## Phase 11B.4 — Firebase SDK Foundation (Android)

### Scope

This phase approves and applies the Android package name from the 11B.3 decisions, and adds the Firebase client SDK foundation. It does not add backend FCM delivery, device token registration, notification permission requests, foreground display or tap routing. These remain as proposed in 11B.3. No backend source, migration, database record, domain table, use case or module was changed. The shared Customer and Driver app, its UI, authentication, booking flows and the package-by-layer MVC structure are unchanged.

### Approved decisions

| Decision from 11B.3 | Outcome |
|---|---|
| Final Android `applicationId` | `com.diladrive.app`, registered in Firebase as "DilaDrive V2". |
| Firebase project | `diladrive-c2808` (project number `1089648634453`). |
| Platforms | Android only. Web and iOS skip Firebase. |
| `google-services.json` in git | Excluded through `mobile-app/.gitignore`, and placed locally in `mobile-app/android/app/`. |
| Library versions | `firebase_core` 5.2.0 and `firebase_messaging` 17.1.0, resolved by `flutter pub add` against Flutter 3.47.6 and Dart 3.13.5. Google Services Gradle plugin 4.4.4. |

### Changes

| File | Change |
|---|---|
| `android/app/build.gradle.kts` | `namespace` and `applicationId` changed from `com.example.diladrive_v2` to `com.diladrive.app`. Applies `com.google.gms.google-services`. |
| `android/settings.gradle.kts` | Declares `com.google.gms.google-services` version 4.4.4 with `apply false`, alongside the existing AGP 9.1.0 and Kotlin 2.4.0 declarations. |
| `android/app/src/main/kotlin/com/diladrive/app/MainActivity.kt` | Moved from `com/example/diladrive_v2/`. Package declaration updated. |
| `android/app/src/{main,debug,profile}/AndroidManifest.xml` | No change needed. They use the relative `.MainActivity` name and contain no package attribute. |
| `android/app/google-services.json` | Added locally (git-ignored). |
| `pubspec.yaml`, `pubspec.lock` | Added `firebase_core: ^5.2.0` and `firebase_messaging: ^17.1.0`. The Dart package name `diladrive_v2` is unchanged, so imports and tests keep working. |
| `lib/services/firebase_bootstrap.dart` | New service-layer wrapper. It calls `Firebase.initializeApp()` only when `!kIsWeb` and the target platform is Android. On other platforms it does nothing. Failures are logged and swallowed, so sign-in and booking never depend on Firebase. |
| `lib/main.dart` | `main()` awaits `FirebaseBootstrap.initialize()` before `runApp`. |
| `lib/views/customer/route_picker.dart` | The map tile `userAgentPackageName` now reports `com.diladrive.app`. |
| `test/firebase_bootstrap_test.dart` | New tests: Firebase is skipped on unsupported platforms, and Android startup survives when native Firebase is unavailable. |

No Firebase options, API keys or service account keys are in Dart or Gradle source. Android reads its client configuration from `google-services.json` at build time. No `firebase_options.dart` was generated, because Web Firebase is out of scope.

### Configuration verification

| Check | Result |
|---|---|
| `google-services.json` `project_id` | `diladrive-c2808` |
| Matching client `package_name` | `com.diladrive.app` (`mobilesdk_app_id` `1:1089648634453:android:4c276d81ca2a74ca88c2dc`). The file also lists `com.example.diladrive_customer` and `com.example.diladrive_mobile`, which this app does not use. |
| Generated `processDebugGoogleServices/values.xml` | `project_id` = `diladrive-c2808`, `google_app_id` = `1:1089648634453:android:4c276d81ca2a74ca88c2dc`, `gcm_defaultSenderId` = `1089648634453`. |
| Built APK (`aapt dump badging`) | `package: name='com.diladrive.app'`, launchable activity `com.diladrive.app.MainActivity`. |
| Remaining `com.example.diladrive_v2` references in `android/`, `lib/`, `web/` | None. |

### Test results (7 December 2026)

| Step | Command | Result |
|---|---|---|
| Dependency resolution | `flutter pub get` | Passed. |
| Static analysis | `flutter analyze` | No issues found. |
| Regression tests | `flutter test` | 42 passed, 0 failed (40 existing and 2 new). |
| Web build | `flutter build web` | Built `build/web`. Firebase is skipped on Web, so the Flutter Web preview is unaffected. |
| Android debug build | `flutter build apk --debug` | Built `build/app/outputs/flutter-apk/app-debug.apk`. |

Notes on the local build environment (machine setup only, not project changes):
- `JAVA_HOME` was not set, and the Android Studio `jbr` folder is incomplete (`lib/jvm.cfg` is missing). The build used the Gradle-provisioned Temurin JDK 21.0.7 in `%USERPROFILE%\.gradle\jdks\`.
- AVG Antivirus inspects HTTPS traffic and re-signs it with its own root certificate. Java does not trust that root, so the Firebase Maven downloads failed with `PKIX path building failed`. For this build only, `JAVA_TOOL_OPTIONS=-Djavax.net.ssl.trustStoreType=Windows-ROOT` made Java use the Windows certificate store. Either repair Android Studio's JDK and set `JAVA_HOME`, or turn off AVG HTTPS scanning for `dl.google.com` and `repo.maven.apache.org`, to build without this workaround.

### Remaining configuration requirements

1. **Reinstall on devices.** The installed app identity changed. Uninstall any `com.example.diladrive_v2` debug build before installing `com.diladrive.app`. Its secure storage, and so its saved session, does not carry over.
2. **Restrict the Android API key.** In the Google Cloud console for `diladrive-c2808`, restrict the key to Android apps with package `com.diladrive.app` and the debug and release SHA-1 fingerprints, and to the Firebase APIs in use.
3. **Remove unused Firebase Android apps.** Consider deleting `com.example.diladrive_customer` and `com.example.diladrive_mobile` from the Firebase project if they are not planned.
4. **Cloud Messaging API (V1).** Confirm it is enabled under Project settings → Cloud Messaging before delivery work starts.
5. **Physical device check.** Test F-01 (install and launch under the new package name, sign in over USB reverse) is still to be run on the approved device.
6. **Next phase, subject to approval.** Add `POST_NOTIFICATIONS`, the notification channel metadata and icon, `flutter_local_notifications`, `services/push_messaging.dart`, token registration and unregistration in `TransportRepository` and `SessionController`, and backend FCM delivery with the service account key supplied through `GOOGLE_APPLICATION_CREDENTIALS`, as specified in 11B.3.
7. **Pre-existing credential issue.** The 11B.3 finding still stands: the uncommitted `backend/src/main/resources/application.properties` hardcodes the datasource password and JWT secret. Restore the environment placeholders before any commit.

## Phase 11B.5 — Firebase Push Notification Implementation

### Scope and status

This phase implements the 11B.3 plan on top of the 11B.4 SDK foundation. It covers Android Customer and Driver push for Firebase project `diladrive-c2808` (Spark plan), package `com.diladrive.app`.

**Status: implemented and verified with automated tests and fixtures. Actual delivery to a physical Android device has not been verified.** All push tests below use a recording gateway (backend) or a fake messaging service (Flutter) in place of Firebase. No message was sent to FCM during this phase. Push must not be described as working until the physical device checks at the end of this section pass.

Unchanged:
- The 14 domain tables, 25 use cases and nine modules. There is no new migration and no database reset. The existing `device_token` and `notification` tables are reused as they are.
- Booking, assignment, pricing and document business rules. The only edits to existing services publish an event after each inbox row is saved.
- The existing Firebase apps in the console, and existing development records.
- The package-by-layer MVC structure on every tier.

### Security remediation

| Item | Change |
|---|---|
| Database credentials | `application.properties` again uses `${DB_URL}`, `${DB_USER}` and `${DB_PASSWORD}`, matching the committed version. The hardcoded values were removed without being printed. `start-backend.ps1` already prompts for the password and the `local` profile supplies the URL and user. Git history never contained the literal values. Because the password sat in a plaintext working-copy file, rotate it if that file was ever copied or shared. |
| JWT signing secret | `diladrive.security.jwt.secret-base64=${DILADRIVE_JWT_SECRET_BASE64:}` is restored. The launcher generates a random 32-byte key per run when none is supplied (existing behaviour), so restarting the backend signs everyone out. The previously hardcoded key is no longer used anywhere. |
| Compiled copy | `backend/target/classes/application.properties` is tracked in git. The rebuild replaced its literal values with the placeholders. Consider removing `backend/target/` from version control. |
| CORS | Wildcard origins were replaced by `diladrive.cors.allowed-origins`, read from `DILADRIVE_CORS_ALLOWED_ORIGINS`. The default allows `localhost` and `127.0.0.1` on ports 5173 (Admin Web), 5192 and 5193 (Flutter Web previews). `*` is ignored even if configured. Methods are limited to GET, POST, PUT, PATCH, DELETE and OPTIONS. Headers are limited to `Authorization`, `Content-Type` and `Accept`. Native Android sends no `Origin` header and is unaffected. |
| Firebase credentials | The service account key stays at `%USERPROFILE%\.diladrive\firebase-admin.json`, outside the repository. The backend reads it only from `DILADRIVE_FIREBASE_CREDENTIALS`, or from `GOOGLE_APPLICATION_CREDENTIALS` as a fallback. The launcher refuses a key path inside the repository. Logs record only whether push is configured and the project ID, never the key contents or token values. |
| Geoapify | Unchanged. `GEOAPIFY_API_KEY`, `GEOAPIFY_BASE_URL` and `GEOAPIFY_AIRPORT_ZONES` are bound as before. |

### Backend implementation

| File | Change |
|---|---|
| `pom.xml` | Adds `com.google.firebase:firebase-admin` 9.12.0, the current release, with no OSV advisories on 7 December 2026. The Firestore and Cloud Storage clients are excluded because only messaging is used. |
| `config/PushConfiguration.java` (new) | Selects the push gateway at startup. Push is on only when `DILADRIVE_FCM_ENABLED=true` and the credentials file is readable, is a service account key, and belongs to `FIREBASE_PROJECT_ID`. Every other case logs `Push delivery configured: no (...)` and uses a disabled gateway, so startup never fails because of Firebase. |
| `config/WebSecurityConfiguration.java` | Configurable CORS, as above. |
| `service/PushGateway.java` (new) | Delivery contract with outcomes `SENT`, `INVALID_TOKEN`, `MISCONFIGURED`, `FAILED` and `DISABLED`. Defines the minimal payload. |
| `service/FirebasePushGateway.java` (new) | FCM HTTP v1 via the Admin SDK. Builds the message and maps FCM errors to outcomes. |
| `service/NotificationCreated.java` (new) | Event carrying the inbox row ID, recipient account ID, type, title, message and target route. |
| `service/BookingNotifications.java`, `service/AccountService.java` | After each `notifications.save`, publish `NotificationCreated`. These are the only edits to existing services. |
| `service/PushNotificationService.java` (new) | `@TransactionalEventListener(AFTER_COMMIT)`. Hands each committed event to a bounded background pool (one to two threads, 500 queued). Reads the recipient's deliverable tokens at send time, sends one message per token, revokes invalid tokens, and logs counts only. |
| `repository/DeviceTokenRepository.java` (new) | JdbcTemplate access to `device_token`: an upsert that moves ownership to the caller, revocation scoped to the owner, and a deliverable-token query (active `ANDROID` token, `ACTIVE` account, role `CUSTOMER` or `DRIVER`). |
| `service/DeviceTokenService.java` (new) | Ownership and role rules for registration. The owner always comes from the JWT. |
| `dto/DeviceTokenInput.java` (new) | Validated `Register` (`token`, `platform`, optional `previousToken`) and `Revoke` (`token`) bodies. |
| `controller/NotificationController.java` | Adds the two device-token routes. |
| `scripts/start-backend.ps1` | Finds the key at the default location (or `GOOGLE_APPLICATION_CREDENTIALS`), refuses paths inside the repository, sets `FIREBASE_PROJECT_ID=diladrive-c2808` and `DILADRIVE_FCM_ENABLED=true`, and restores the previous environment on exit. `-NoPush` starts the backend with push off. |

### API contracts

All routes use the existing JWT chain and return `application/problem+json` errors.

| Method and path | Request | Response | Rules |
|---|---|---|---|
| `PUT /api/notifications/device-token` | `{ "token": string 1–4096, "platform": "ANDROID", "previousToken": string? }` | `204` | Active `CUSTOMER` or `DRIVER` only (`403` for Admin and Super Admin, `401` without an active session). `IOS` and `WEB` return `400`. Upserts by token: inserts, or moves an existing row to the caller, clears `revoked_at` and sets `updated_at`. A `previousToken` owned by the caller is revoked in the same transaction. A `previousToken` owned by someone else is ignored. Idempotent. |
| `DELETE /api/notifications/device-token` | `{ "token": string 1–4096 }` | `204` | Revokes only a token the caller owns. Returns `204` even when nothing matched, so token existence is not revealed. |
| `POST /api/auth/logout` (existing) | `{ "deviceToken": string? }` | `204` | Unchanged. Flutter now sends the current token. |
| Inbox routes (existing) | Unchanged | Unchanged | A tapped push marks its row read through `PUT /api/notifications/{id}/read`. |

The FCM message contains only:
- A notification `title` and `body`, copied from the inbox row. They contain the event name and booking reference, or a fixed account verification sentence. No addresses, fares, phone numbers, names or rejection reasons are included.
- `data`: `notificationId`, `accountId`, `type` and `targetRoute` (empty when none).
- Android options: `channel_id=diladrive_updates`, `tag=<notificationId>`, icon `ic_stat_notification`, a 24-hour time-to-live, and high priority for `TRIP_*` and `DRIVER_ASSIGNED`, normal priority otherwise.

### Delivery guarantees and limits

- **Push only after commit.** A rolled-back transaction publishes nothing. This was tested directly with a rolled-back transaction.
- **The inbox survives push failures.** The inbox row commits before any send. Sends run off the request thread, so a Firebase outage neither fails nor slows the business request. This was tested with a gateway that throws.
- **Error handling.** `UNREGISTERED` and `INVALID_ARGUMENT` revoke that token, scoped to the recipient so a token that has since moved to another account is untouched. `SENDER_ID_MISMATCH` and authentication or permission errors are reported once as a configuration fault and never revoke tokens. `UNAVAILABLE`, `INTERNAL` and quota errors are counted as failed. There are no retry loops.
- **Recipients are checked at send time.** Only active Customer and Driver accounts receive pushes. Admin-only events (`BOOKING_CREATED`, `BOOKING_UPDATED`, `BOOKING_CANCELLED` and quotation responses) produce no mobile push.
- **Shared devices.** Registering a token moves it to the account now signed in. Logout revokes the token on the server and deletes it on the device. The app ignores a tap whose `accountId` differs from the signed-in account. A narrow race remains: if a token moves between the send-time lookup and the FCM call, the previous account's notification title can appear once on that device, but the tap is ignored.
- **No exactly-once guarantee.** FCM acceptance (`SENT`) does not prove display. A message can be lost (queue full, process stopped with queued sends, device offline beyond the TTL) or repeated by FCM. Android `tag` replaces a repeated message with the same `notificationId`, and the app suppresses duplicate foreground displays and duplicate tap handling. The persisted inbox remains the authoritative record.

### Flutter Android implementation

| File | Change |
|---|---|
| `pubspec.yaml` | Adds `flutter_local_notifications` ^22.3.3. Version 23 needs `compileSdk 37`, beyond the AGP 9.1.0 supported maximum of 36, so 22.3.3 (`compileSdk 36`, same API) was pinned. |
| `android/app/build.gradle.kts` | Enables core library desugaring with `desugar_jdk_libs` 2.1.5, required by the plugin. |
| `AndroidManifest.xml` | `POST_NOTIFICATIONS` permission, plus FCM default channel `diladrive_updates`, default icon and accent colour metadata. |
| `res/drawable/ic_stat_notification.xml`, `res/values/notification_colors.xml`, `res/raw/keep.xml` (new) | Monochrome status-bar icon (Material car glyph), ocean-blue accent `#002B41`, and a keep rule so release shrinking retains the icon. |
| `models/push_notice.dart` (new) | Parses the data payload. It is rejected without `notificationId` and `accountId`. |
| `services/push_messaging.dart` (new) | `PushMessaging` interface and `DisabledPushMessaging`, used on Web, iOS and whenever Firebase fails to start. |
| `services/firebase_push_messaging.dart` (new) | Creates the `diladrive_updates` channel (high importance). Shows foreground messages through `flutter_local_notifications`, de-duplicated by `notificationId`. Emits taps from `onMessageOpenedApp` and local notifications. Reads the launching tap from `getInitialMessage()` or local launch details. Registers a top-level `@pragma('vm:entry-point')` background handler that does nothing (Android displays notification messages itself, with no API calls and no stored content). Uses FCM registration tokens. |
| `controllers/push_controller.dart` (new) | After sign-in: requests permission, gets the token and registers it. Re-registers with `previousToken` on refresh. Exposes the token for logout. Deletes the token locally on sign-out or expiry. Buffers taps until a session exists, drops taps for other accounts, and hands each `notificationId` over once. |
| `controllers/session_controller.dart` | Optional `PushController`. Calls `signedIn(accountId)` after a successful login or restore with a supported role. Sends `deviceToken` with logout. Calls `signedOut()` on logout and on expiry (401). |
| `repositories/transport_repository.dart` | `registerDevice(token, previousToken:)`, and `logout(deviceToken:)`. |
| `views/shared/mobile_shell.dart` | On a tap: marks the row read, refreshes the badge, and opens Trip or Booking detail through the existing `notificationDestination()`. `ACCOUNT_VERIFICATION` opens Profile. `DRIVER_REMOVED` and routes the role cannot open go to the inbox. A foreground message refreshes the badge, the embedded inbox and the Driver lists. Denied permission shows a single reminder that the inbox still works. |
| `main.dart` | Builds `FirebasePushMessaging` only when `FirebaseBootstrap.isReady` (Android). Otherwise uses the disabled implementation. Starts push before `runApp`, then restores the session. |

**Token API choice.** `firebase_messaging` 17 deprecates `getToken`, `deleteToken` and `onTokenRefresh` in favour of Firebase Installation ID registration (`register()` and `onRegistered`). Registration tokens are still supported and are what the backend addresses with `Message.setToken`, so they were used deliberately and the three calls are annotated. Moving to installation IDs on both sides (`setFid` exists in Admin SDK 9.12.0) is a follow-up.

Existing Customer and Driver screens, authentication, booking flows and the ocean-blue theme are unchanged. Flutter Web never initializes Firebase, has no push, and keeps the inbox.

### Admin Web

The inbox is unchanged and there is no browser push. A new `hooks/useVisiblePolling.js` re-reads `/notifications/unread-count` every 60 seconds while the tab is visible, stops while it is hidden, and refreshes immediately when the tab becomes visible again. The count is replaced in place, so the bell badge does not flicker. The latest-notifications list reloads only when the count changes.

### Test results (7 December 2026)

Mocked or fixture evidence only. None of these tests contacted FCM.

| Suite | Environment | Result |
|---|---|---|
| Backend full `mvn clean package` | Disposable PostgreSQL 18.6 cluster on `127.0.0.1:55432`, database `diladrive_v2_dev_push_test`, `DILADRIVE_RUN_DB_TESTS=true` | **117 run, 0 failures, 0 errors, 1 skipped** (opt-in live Geoapify smoke test). Includes all 42 `Phase5IntegrationTest` cases and the earlier phase suites. The cluster was deleted afterwards. |
| `Phase11PushIntegrationTest` (new, 9 cases) | Same disposable database, recording gateway | Registration auth and validation (401, 403, 400 for IOS, blank, oversize, unknown or missing platform). Idempotent upsert. `previousToken` revoked only when owned. Shared-device ownership transfer, with only the new owner receiving a push. `DELETE` and logout revoke only the caller's own tokens. Re-login reactivates. The verification push mirrors the committed inbox row with the minimal payload. A gateway exception keeps the business change and the inbox row. A rolled-back transaction sends nothing. Admin, inactive and revoked recipients receive nothing. `INVALID_TOKEN` revokes. |
| `PushNotificationServiceTest` (new, 7) | Unit, Mockito | Payload fields, per-token delivery, scoped revocation, one failing device does not stop others, misconfiguration never revokes, disabled stops, lookup failure and full queue are swallowed. |
| `FirebasePushGatewayTest` (new, 3) | Unit, message built locally | JSON payload shape (data keys, channel, tag, priority), empty route handling, and the FCM error mapping table. |
| `PushConfigurationTest` (new, 3) | Unit | Disabled when not enabled, missing file or project, malformed file, or non-service-account credentials. |
| Log check | Full backend log | No token values appeared in any log line. |
| Backend startup with the real key | Built JAR against the disposable database, `DILADRIVE_FCM_ENABLED=true`, key at the default path | Logged `Push delivery configured: yes (project diladrive-c2808)`. The key loaded and matched the project. No message was sent. CORS preflight from `http://127.0.0.1:5192` returned 200, from `https://evil.example` 403. Unauthenticated `PUT /api/notifications/device-token` returned 401. The temporary process was stopped. |
| `flutter analyze` | Local | No issues found. |
| `flutter test` | Local, fake `PushMessaging` | **60 passed, 0 failed** (42 existing and 18 new). New cases: payload parsing; registration after login and after restore; permission denial; refresh with `previousToken`; logout body and local deletion; expiry deletes locally without calling the API; Admin role never registers; disabled platform sends nothing; launch taps wait for sign-in; foreign-account taps dropped; duplicate IDs opened once; sign-out clears pending taps; tap marks read and opens Trip details; `DRIVER_REMOVED` opens the inbox; foreign tap makes no request; foreground message refreshes the badge; denied permission shows one reminder. |
| `flutter build web` | Local | Built. Firebase is not initialized on Web. |
| `flutter build apk --debug` | Gradle-provisioned JDK 21, `JAVA_TOOL_OPTIONS=-Djavax.net.ssl.trustStoreType=Windows-ROOT` (AVG HTTPS scanning, see 11B.4) | Built `app-debug.apk`. `aapt` shows package `com.diladrive.app`, `POST_NOTIFICATIONS`, default channel `diladrive_updates`, default icon and colour metadata, and `res/drawable/ic_stat_notification.xml`. |
| `npm run build` (Admin Web) | Local | Vite production bundle built. |

### Secure startup

One-time setup. Limit the key file to your Windows account and keep it out of the repository:

```powershell
icacls "$env:USERPROFILE\.diladrive\firebase-admin.json" /inheritance:r /grant:r "${env:USERNAME}:R"
```

Start the backend from the repository root. The launcher prompts for the PostgreSQL password, generates a JWT key for the run, detects the Firebase key and enables push:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-backend.ps1 -Build
```

Confirm `Push delivery configured: yes (project diladrive-c2808)` in the log. Add `-NoPush` to start with push disabled. Set `DILADRIVE_CORS_ALLOWED_ORIGINS` (comma separated) before starting if a preview uses another origin.

### Physical Android acceptance (historical 11B.5 status)

See Phase 11C for subsequent user-confirmed Android results and the remaining device checks.

Prerequisites:
- An Android 13 or later device that `adb devices -l` lists as `device`.
- The backend started as above, with the push log line showing `yes`.
- A verified Customer, two Drivers and an Admin.

From `mobile-app`:

```powershell
adb devices -l
adb -s <id> uninstall com.example.diladrive_v2   # only if the old package is installed
adb -s <id> reverse tcp:8080 tcp:8080
flutter run -d <id> --dart-define=API_BASE_URL=http://127.0.0.1:8080/api
```

If Gradle fails with `PKIX path building failed` or `JAVA_HOME is not set`, set `JAVA_HOME` to a JDK 21 and run `$env:JAVA_TOOL_OPTIONS='-Djavax.net.ssl.trustStoreType=Windows-ROOT'` in that terminal first.

Run the 11B.3 scenarios F-01 to F-15 and record redacted screenshots in `docs/phase-11b3-screenshots/`. Use the aggregate token query from 11B.3 for F-02, F-09 and F-11. Every row is **open**:

| ID | Check | Status |
|---|---|---|
| F-01 | Install and launch as `com.diladrive.app`, sign in over USB reverse | Open |
| F-02 | Permission prompt once; one active `ANDROID` token for the Customer | Open |
| F-03 | Deny permission: app usable, reminder shown, no token, inbox still updates | Open |
| F-04 | Foreground: local notification, badge increments | Open |
| F-05 | Background: system notification; tap opens Trip details and marks read | Open |
| F-06 | Terminated: tap cold-starts, restores the session and opens the record | Open |
| F-07 | Tap routing for booking, trip, verification and `DRIVER_REMOVED` | Open |
| F-08 | Assignment and reassignment recipients | Open |
| F-09 | Logout revokes; no push afterwards; inbox row still present | Open |
| F-10 | Shared device: Customer out, Driver in; only Driver pushes; stale tap ignored | Open |
| F-11 | Reinstall or clear data: new token registered, old one revoked | Open |
| F-12 | `-NoPush`: business actions and inbox unaffected | Open |
| F-13 | Device offline at commit: inbox present after reconnecting | Open |
| F-14 | One notification per device per event | Open |
| F-15 | Admin-only events: no mobile push; Admin Web badge updates within 60 seconds | Open |

### Remaining requirements

1. Complete F-01 to F-15 on a physical device before describing push notifications as working.
2. Confirm that **Firebase Cloud Messaging API (V1)** is enabled for `diladrive-c2808` (Project settings → Cloud Messaging).
3. Restrict the Android API key to `com.diladrive.app` and its SHA-1 fingerprints (from 11B.4).
4. Rotate the PostgreSQL password if the working copy with the literal value was ever shared. Consider untracking `backend/target/`.
5. Follow-ups, each subject to approval:
   - Move to Firebase Installation ID registration (`register()`/`onRegistered` and `setFid`).
   - Upgrade AGP so `flutter_local_notifications` 23 and `compileSdk 37` can be used.
   - Add an in-app setting that calls `DELETE /api/notifications/device-token` to turn notifications off while signed in.


## Phase 11C — Full System End-to-End Testing and Acceptance

### Baseline and evidence

The approved scope is 25 use cases across nine modules: Account, Vehicle, Booking, Assignment, Trip, Quotation, Documents, Notification and Pricing. The system uses the existing 14 domain tables, package-by-layer Spring Boot MVC, PostgreSQL with Flyway, React Admin Web and one Flutter app for Customer and Driver. Geoapify supplies maps and road routing. Firebase Cloud Messaging delivers Android push from the persisted inbox events. Super Admin inherits Admin permissions subject to the staff-management rules. UC012 and UC013 share an atomic approval/assignment workflow.

**USER-CONFIRMED physical Android results:** Customer and Driver sign-in, FCM token registration, foreground delivery, background delivery, terminated-state delivery, notification navigation and logout behavior. This confirmation covers the observed runs. The specific trigger, payload, token rows, logout revocation, account isolation and exact destination for every notification type were not independently recorded. Earlier user-confirmed booking and map observations are retained with that same evidence classification.

The frontend column distinguishes Flutter widget runs, Admin source review and user-confirmed live behavior. API, persistence, rules and authorization columns cite isolated regression coverage. Sources reviewed include the use-case registry, controllers and services, migration files, frontend pages and suites named below. A React production build validates bundling. It does not exercise authenticated screens. Each overall result is **PARTIAL** while a live or cross-layer acceptance check remains open.

### Acceptance matrix

| ID | Use case | Actor | Frontend status | API status and test evidence | Database status | Business rule and validation status | Authorization status | Remaining issue | Overall |
|---|---|---|---|---|---|---|---|---|
| UC001 | Create Account | Customer, Admin, Super Admin | Flutter widget, Admin source | Phase3 registration and staff creation | Fixture: Account and profile transactions | Covered: Corporate fields, duplicate email and rollback | Covered: Public Customer registration, staff role limits | Live Corporate registration and staff forms | PARTIAL |
| UC002 | View Account | Admin, Driver, Customer | Flutter widget, Admin source | Phase3 profiles and listings | Fixture: Account and private profile reads | Covered: Search, role filtering and profile mapping | Covered: Own profile and privileged listing limits | Live account views and role boundaries | PARTIAL |
| UC003 | Update Account | Admin, Driver, Customer | Flutter profile widget, Admin source | Phase3 profile updates | Fixture: Updates and rollback | Covered: Invalid changes and private licence handling | Covered: Own profile and staff scope | Live profile save and reload | PARTIAL |
| UC004 | Verify Account | Admin | Admin source | Phase3 verification, Phase11Push | Fixture: Decision and inbox commit together | Covered: Pending decision, rejection reason, concurrency | Covered: Admin gate | Live approve and reject separate Customers | PARTIAL |
| UC005 | Create Vehicle | Admin | Admin source | Phase4 registration | Fixture: Vehicle and private roadtax storage | Covered: Duplicate, bad inputs and concurrent registration | Covered: Admin gate | Live form and upload | PARTIAL |
| UC006 | View Vehicle | Admin | Admin source | Phase4 lists, detail and roadtax | Fixture: Vehicle and private file read | Covered: List and detail contracts | Covered: Admin-only reads | Live list and preview | PARTIAL |
| UC007 | Update Vehicle | Admin | Admin source | Phase4 update and replacement | Fixture: Vehicle and roadtax replacement | Covered: Cannot invalidate existing reservations | Covered: Admin gate | Live edit and preview | PARTIAL |
| UC008 | Create Booking | Customer | Flutter widget and prior user confirmation | Phase5 real HTTP and estimate tests | Fixture: Booking snapshots and one hold | Covered: Recommendations, capacity, fare, availability, concurrency | Covered: Verified Customer gate | Live record reconciliation and Corporate walkthrough | PARTIAL |
| UC009 | View Booking | Admin, Customer | Flutter widget, Admin source and prior user confirmation | Phase5 owned lists and calendar | Fixture: Persisted list and detail queries | Covered: Held resources hidden, calendar filters | Covered: Owner and Admin scope | Live calendar and hidden-resource check | PARTIAL |
| UC010 | Update Booking | Customer | Flutter widget and prior user confirmation | Phase5 pending edit and rollback | Fixture: Booking and hold replaced atomically | Covered: Fare acceptance and original hold on failure | Covered: Owner and pending-state checks | Live before/after hold reconciliation | PARTIAL |
| UC011 | Cancel Booking | Customer | Flutter source and prior user confirmation | Phase5 pending cancellation | Fixture: Booking retained and hold released | Covered: Repeat cancellation and race checks | Covered: Owner and pending-state checks | Live released hold readback | PARTIAL |
| UC012 | Verify Booking | Admin | Admin source and prior approval confirmation | Phase5 approve, reject and rollback | Fixture: Decision, trip, hold and inbox atomic | Covered: Rejection reason, quotation and PO prerequisites | Covered: Admin and state checks | Live rejection and reason | PARTIAL |
| UC013 | Assign Driver and Vehicle | Admin | Admin source and prior user confirmation | Phase5 same-hold confirmation and explicit replacement | Fixture: One Trip and confirmed assignment | Covered: Availability, race and notification rules | Covered: Admin gate | Live assignment and recipient readback | PARTIAL |
| UC014 | Reassign Trip | Admin | Admin source, Flutter removed-trip widgets | Phase5 timed and concurrent reassignment | Fixture: Assignment history and fare retained | Covered: 120-minute boundary, emergency reason and pickup cutoff | Covered: Admin gate and former Driver loses access | Live normal and emergency recipient checks | PARTIAL |
| UC015 | View Trip | Admin, Driver, Customer | Flutter widgets, Admin source and prior Driver confirmation | Phase5 scoped trip views | Fixture: Trip and assignment reads | Covered: Private fields omitted as applicable | Covered: Owner, assigned Driver and Admin scope | Live Customer and unassigned/former Driver checks | PARTIAL |
| UC016 | Update Trip Status | Driver | Flutter milestone widgets | Phase5 ordered updates and rollback | Fixture: Milestones and inbox commit together | Covered: Ordering, duplicate handling and proof gate | Covered: Assigned Driver scope | Live milestone sequence | PARTIAL |
| UC017 | Upload Proof of Service | Driver | Flutter upload and retry widgets | Phase5 proof replacement and completion | Fixture: Private file and trip proof reference | Covered: Invalid and missing files, rollback and concurrency | Covered: Assigned Driver and scoped download | Physical camera/gallery and live preview | PARTIAL |
| UC018 | Manage Quotation | Admin | Admin source | Phase5 draft, issue and revision | Fixture: Persisted quotations and booking linkage | Covered: Revision, issue and approval gate | Covered: Admin gate | Live drafts, issue and revision | PARTIAL |
| UC019 | Respond to Quotation | Customer | Flutter decision widgets | Phase5 quotation response gate | Fixture: Decision persists | Covered: Response governs booking approval | Covered: Customer ownership | Live accept and reject | PARTIAL |
| UC020 | Manage Purchase Order | Admin | Admin source | Phase5 private Corporate PO and rollback | Fixture: PO row, file and inbox atomic | Covered: Corporate-only and rollback on failure | Covered: Admin write, scoped access | Live upload, download and gate | PARTIAL |
| UC021 | Generate Invoice | Admin | Admin source | Phase5 invoice prerequisites and snapshot | Fixture: Invoice and historical charge snapshot | Covered: Confirmed trip charges, issuance rules | Covered: Admin gate | Live fare and invoice PDF | PARTIAL |
| UC022 | Generate Receipt | Admin | Admin source | Phase5 external payment and single issuance | Fixture: Receipt linked to invoice | Covered: Full manual external payment and repeat guard | Covered: Admin gate | Live payment confirmation and PDF | PARTIAL |
| UC023 | View Business Document | Admin, Customer | Flutter document widgets and Admin source | Phase5 HTTP filters, access and PDFs | Fixture: Document snapshots and private PO | Covered: PDF content, filters and private access | Covered: Owner/Admin boundary | Live PDF, PO and second-account denial | PARTIAL |
| UC024 | View Notification | Admin, Driver, Customer | Flutter widgets, Admin source and user-confirmed Android delivery/taps | Phase5 inbox and Phase11Push | Fixture: Inbox, read state and token lifecycle | Covered: Recipient scope, rollback, repeat-safe reads and delivery failure | Covered: Active recipient and token ownership | Live FCM edge cases and Admin badge timing | PARTIAL |
| UC025 | Manage Pricing | Admin | Admin source | Phase4 rates and Phase5 fare snapshots | Fixture: Rates and immutable historical booking values | Covered: Valid rates, category limits and future-only effects | Covered: Admin pricing gate | Live Admin pricing refresh and approved values | PARTIAL |

### Workflow and regression evidence

- **Account and fleet.** Phase3 covers Individual and Corporate registration, verification/rejection, role restrictions and rollback. Phase4 covers vehicle registration and updates, private roadtax and pricing. The Flutter registration fixture exercises the Corporate contract.
- **Booking and dispatch.** Phase5 exercises registration through Driver completion and Customer documents, along with actual local HTTP using a routing fixture. Separate cases cover corporate prerequisites, recommendation, availability, concurrent holds, hold replacement, cancellation, approval/rejection, assignment, normal and emergency reassignment, historical fare preservation and access after reassignment.
- **Trip and billing.** Phase5 covers ordered milestones, proof upload and replacement, final charges from historical fare, optional quotation, corporate PO, invoice and receipt after full manual payment confirmation. The browser and handset walkthroughs below remain open beyond the specific user confirmations.
- **Notifications.** Phase5 checks persisted inbox and recipient scope. Phase11Push checks token ownership and refresh, invalid-token revocation, rollback and inbox survival on delivery failure using a recording gateway. Flutter uses a fake messaging adapter for permission, foreground display and tap routing. The physical delivery observations are user-confirmed.

| Regression | Result |
|---|---|
| Full backend suite against disposable PostgreSQL | PASS, 116 passed, 0 failed, 1 skipped (opt-in direct Geoapify smoke). The 116 passes include 73 PostgreSQL integration cases. Maven used JDK 21 and the isolated `diladrive_v2_dev_phase11c_run` database. |
| Flutter analysis | PASS, no issues |
| Flutter tests | PASS, 60 passed |
| Flutter Web build | PASS, JavaScript release bundle. Wasm dry-run flagged the existing secure-storage Web dependency. The build also reported a Cupertino font warning. |
| Android debug APK build | PASS, JDK 21 with Windows certificate trust. Verified v2 signature, package `com.diladrive.app`, launch activity and notification permission. Built with the USB test API URL. |
| React Admin production build | PASS, Vite built 50 modules |

### Database, security and known issues

The disposable PostgreSQL 18.6 catalog contained 14 domain tables: `account`, `assignment`, `booking`, `customer`, `device_token`, `driver`, `invoice`, `notification`, `purchase_order`, `quotation`, `receipt`, `trip`, `vehicle` and `vehicle_category`. Flyway versions 1 and 2 succeeded and Hibernate validated the schema. The domain catalog returned 14 primary keys, 28 foreign keys, 16 unique constraints, 57 checks, 108 not-null constraints and two validated assignment exclusions (`no_driver_overlap` and `no_vehicle_overlap`). Migration review also identified the partial unique indexes for the active vehicle, live assignment and current quotation, and the composite foreign keys that tie a trip's assignment and a purchase order's quotation to the same booking. The isolated cluster was stopped after the checks.

Initial backend runs exposed environment setup issues: Maven's offline cache lacked matching repository metadata for Surefire, and the fixture needed the approved development database naming format and bootstrap credentials. The successful rerun resolved each through the test environment. Flyway warned that PostgreSQL 18.6 exceeds its tested range.

The isolated tests exercise JWT issuance, invalid and inactive sessions, logout revocation, current roles, protected files, recipient ownership, and cross-account access. Live catalog ownership, Flyway history, business rows and file access checks need authenticated read-only verification. The development database requires a password. Source uses environment placeholders for database credentials and the JWT key, an explicit CORS origin list, and external backend Firebase credentials. Runtime secret handling beyond the documented startup checks remains outside the current evidence. The live profile endpoint returned 401 without a session. Login preflights returned 200 for the configured Flutter Web origin and 403 for an unlisted origin. The Admin and Flutter preview ports had no reachable listener during this pass.

For the live catalog check, run the Phase 11A queries and add the following inside the same read-only transaction. The query reports constraint metadata only. Compare domain constraint counts with the isolated catalog and check both assignment exclusions are present.

```sql
SELECT contype, count(*)
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
  AND conrelid <> 'public.flyway_schema_history'::regclass
GROUP BY contype ORDER BY contype;
SELECT conname, convalidated
FROM pg_constraint
WHERE conrelid = 'public.assignment'::regclass AND contype = 'x'
ORDER BY conname;
```

The prior Android timeout was recovered by building with the physical-device API URL and forwarding port 8080 over USB. The earlier sign-in error was resolved by the user. Its cause was not independently established. A synthetic invalid login reproduced the generic 401 text about a bearer token, even though the login endpoint does not require a bearer token. This is an error-message clarity defect. The API behavior and UI were left as-is under the report-only scope. The historical airport zone failure was followed by the corrected user-run audit with all six expected flags. The tracked backend build-output directory and the documented Firebase lookup-to-send ownership race remain open findings from 11B.5. No business-rule or application change was made for this audit.

### Remaining live checks and Phase 11D readiness

| Phase | Disposition |
|---|---|
| 11A | Sign-ins, live data, inbox and logout retain user confirmation. Complete role-specific navigation, session reload, protected resource checks and live catalog reconciliation. Android login is now user-confirmed. Camera, gallery and secure session storage across restart remain open. |
| 11B.1 | User-run routing and corrected airport flags are recorded. Live tiles were later user-confirmed in 11B.2. Capture reverse lookup, tile attribution, pin changes and optional flight details in the actual app. Provider failure behavior and usage dashboard evidence remain open. The opt-in direct provider smoke test is tracked separately from the historical authenticated audit. |
| 11B.2 | Existing rate readback and reported recommendation, creation, holds, updates, cancellation and approval/assignment are retained as user-executed or user-confirmed. Complete the outstanding 19-case recommendation matrix, Admin Pricing display, approved interstate route, flight UI, hidden hold details, calendar, released holds, Customer trip view and recipient-specific inbox checks. |
| Firebase | F-01 sign-in is user-confirmed. F-02 token registration, F-04 foreground, F-05 background, F-06 terminated delivery, F-07 navigation and F-09 logout are user-confirmed to the extent reported. The exact prompt, per-role token counts, per-route tap and read state, and no delivery after logout remain open. F-03, F-08 and F-10 through F-15 have no physical confirmation. Keep the Console API enablement and key restrictions as separate configuration checks. |

**Phase 11D readiness: PARTIAL.** The automated evidence and user-confirmed Android runs support preparation for Phase 11D. Full live acceptance remains open until the checks below are recorded or explicitly deferred.

### Manual acceptance checklist

1. Start the approved backend, Admin Web and Flutter app. Confirm the Geoapify three-zone and Firebase enabled startup messages. Use existing accounts for read-only checks and obtain explicit approval for any live writes. Use disposable fixtures for destructive cases.
2. Sign in as Super Admin, Admin, Customer and Driver. Check the authorized menus, restricted Admin Accounts access, profile isolation and session restoration after a reload or app restart. Try a known different account's booking, trip, inbox and private document links and record the denial. Record database identity and ownership, Flyway versions, 14 domain tables and constraints using the read-only catalog procedure above.
3. With approved test records, verify one Customer and reject another. Check the visible status, rejection reason and recipient inbox. Exercise Individual and Corporate registration, Admin staff creation and a vehicle/roadtax change in an authorized environment.
4. Use approved ordinary, airport and interstate pins to check suggestions, reverse lookup, tiles/attribution, distance and duration. Confirm airport fields are optional and clear on ordinary routes. Run the existing 19-case recommendation audit for the approved fleet and compare the five rates in Admin Pricing.
5. Run one Individual and one Corporate journey. Check a pending booking in both apps and the Admin calendar, verify held resources are hidden from the Customer, update the booking, and cancel an approved test booking. Read back the released hold. Approve and assign a separate booking and read back exactly one Trip and confirmed assignment.
6. Exercise normal and emergency reassignment with approved test bookings before pickup. Check required emergency reason, preserved fare/history and access/notifications for the old Driver, replacement Driver and Customer. Run the Driver milestones in order and attach proof through the camera and gallery.
7. Exercise quotation issue, revision and Customer response. Verify Corporate PO gating and private download. Complete the trip, compare confirmed final fare to the historical fare and extras, generate the invoice, then generate one receipt after manually confirming full external payment. Compare PDFs and check a second Customer's access is denied.
8. Record the Firebase edge cases still open above. Use aggregate token queries for registration, logout and refresh, and check denied permission, account switch, offline recovery, push-disabled inbox, repeated events and Admin badge polling. Capture redacted evidence and keep device tokens, credentials and private document contents out of the report.


## Phase 11C.1 — Final Defect Resolution and Acceptance Preparation

### Resolved defects and repository hygiene

- **Authentication.** A failed POST to `/api/auth/login` now asks the user to check their email and password and contact their administrator if they still cannot sign in. Wrong credentials, an unknown email and an inactive account return the same 401 message. Protected requests without credentials prompt the user to sign in. A rejected session prompts them to sign in again, and 403 describes a permission denial. Status codes, the Bearer challenge, the password check, the active-account requirement and role checks retain their existing behavior. Flutter and React already display the API problem detail and have separate connectivity messages. The Flutter client also reports request timeouts separately.
- **Firebase.** The worker rechecks the current token owner, revocation status, Android platform and active Customer or Driver eligibility immediately before each send. It skips stale candidates and fails closed when a recheck is unavailable. The test covers a shared device switching owners and another device signing out while an earlier token is being sent. Token registration, refresh and owner-scoped revocation retain their existing contracts. Push still runs after the inbox transaction commits. The remaining window starts after the last read and includes a network send already in flight or queued by FCM. Android can display such a push before the app can check the recipient. The app already checks the active account before opening the target on tap. The change adds one database read per candidate and avoids holding database locks across a network call.
- **Repository hygiene.** Removed 256 generated `backend/target/` entries from the Git index. All 255 generated files present locally before that operation remained on disk. Ignore rules now cover that output, private-file directories, local environment files, Firebase configuration and common credential/signing filenames. Existing Firebase client configuration stays available locally. No commit or push was made.

| Changed files | Change |
|---|---|
| `backend/src/main/java/com/diladrive/config/WebSecurityConfiguration.java` | Safe, request-specific authentication and authorization messages |
| `backend/src/main/java/com/diladrive/repository/DeviceTokenRepository.java`, `backend/src/main/java/com/diladrive/service/PushNotificationService.java` | Shared token eligibility and a fresh per-device check before send |
| `backend/src/test/java/com/diladrive/Phase3IntegrationTest.java`, `backend/src/test/java/com/diladrive/FoundationIntegrationTest.java`, `backend/src/test/java/com/diladrive/service/PushNotificationServiceTest.java` | Assertions for auth messages, expired JWT and stale or unavailable push rechecks |
| `.gitignore`, Git index for `backend/target/` | Ignore rules and removal of generated artifacts from tracking |
| `docs/PHASE_11_FINAL_SYSTEM_ACCEPTANCE_REPORT.md` | Defects, evidence, limitations and acceptance checklist |

### Regression comparison

| Check | Phase 11C | Phase 11C.1 |
|---|---|---|
| Backend on isolated PostgreSQL | 116 passed, 0 failed, 1 skipped | 118 passed, 0 failed, 1 skipped. Two new push tests passed, as did the expanded authentication assertions. The opt-in live Geoapify test remained skipped. |
| Flutter analysis | No issues | No issues |
| Flutter tests | 60 passed | 60 passed |
| React production build | Passed | Passed, 50 modules |
| Flutter Web build | Passed | JavaScript release build passed. The existing Wasm dry-run and Cupertino font warnings recurred. |
| Android debug APK | Passed | Passed with JDK 21, Windows certificate trust and the USB test API URL. |
| Domain tables | 14 | 14 on disposable PostgreSQL. Flyway versions 1 and 2 both succeeded. |

### Manual acceptance checklist

Use separate Admin Web and Flutter sessions for each role. Start the backend with `scripts/start-backend.ps1` and the web previews as described in Phase 11A. For live Geoapify and Firebase checks, confirm the provider startup messages and use the approved Firebase project. For Android, verify the device with ADB and forward port 8080 as documented above. Use the patched backend for this checklist. Use disposable fixtures or explicitly approved live test records for writes. Capture redacted screenshots, status codes, test record references or aggregate SQL rows. Keep credentials, tokens and private file contents out of evidence. These scenarios are planned unless prior observations are explicitly identified as user-confirmed.

#### 1. Admin and Super Admin

| Use case | Prerequisites | Steps | Expected result | Required evidence |
|---|---|---|---|---|
| UC001–UC003 | Active Admin and Super Admin, disposable staff accounts | Sign in as Admin. Open Customers and Drivers, filter, open a profile and edit an allowed field on a test Driver. Try Admin Accounts. Sign in as Super Admin in another session, open Admin Accounts, create an ordinary Admin and refresh. As Admin, create a Driver using approved sample identity and licence files. | Changes persist. Admin cannot manage Admin Accounts. Super Admin can create and view ordinary Admin accounts. | Role-specific screen and denial, redacted creation and reload results |
| UC004 | Two pending test Customers | Open Customers, verify one, reject the other with a reason, and reload both records. Sign in as each Customer and open Notifications. | One approved and one rejected decision persist. The rejection reason and notifications appear for the correct accounts. | Redacted status, reason and corresponding inbox rows |
| UC005–UC007 | Eligible Driver, test vehicle details and sample roadtax | In Vehicles, register the vehicle, reload the list, open details and preview roadtax. Edit an allowed field and replace the file. Retry the duplicate plate on an approved fixture. | Details and replacement persist, duplicate is rejected and the file remains private. | Vehicle reference, reload and validation result, redacted preview |
| UC012–UC015 | Pending bookings with held resources and eligible replacement Drivers | Open a pending booking from Calendar. Reject one with a reason. Approve and assign a separate one, then open Trip details. On separate pre-pickup trips, try normal reassignment at or above 120 minutes and emergency reassignment inside 120 minutes. Submit emergency without a reason first. | Rejection releases the hold. Approval creates one trip and confirms the pair. Emergency requires a reason. Reassignment preserves fare and history and removes former Driver access. | Booking/Trip references, assignments and roles, reason validation, read-only assignment status |
| UC025 | Admin and five approved rates | Open Pricing and reload. Run the Pricing audit below. On isolated fixtures only, change a rate and compare an existing booking against a new estimate. | Five approved values agree, historical rate stays fixed, new estimate uses the changed rate. | Rate readback and before/after fare evidence |

#### 2. Customer

| Use case | Prerequisites | Steps | Expected result | Required evidence |
|---|---|---|---|---|
| UC001–UC004, session | Individual registration fixture, active and inactive test accounts, isolated backend restart or expired test session | Register an Individual, open Profile after login, edit an allowed field and reload. Try a wrong password, unknown email and inactive account separately. Sign in successfully, invalidate the session in isolation, then reopen a protected screen. Repeat sign-in with the test backend disconnected. | Registration starts pending. Allowed edits persist. All three invalid logins show the same sign-in message. Invalidated session prompts sign-in and disconnected backend shows a connectivity error. | Redacted screens and 401 status where available, no credentials |
| UC008–UC011 | Verified Customer, eligible fleet, approved pins and test slots | Use New Booking. Check ordinary and airport suggestions, tap to reverse lookup, check tile attribution and change the pin back to an ordinary location. Run the routing and recommendation audits below. Create a booking, reopen My Bookings, confirm held resource identity is hidden, change the schedule and accept the refreshed fare. Cancel and reload. | Airport details are optional and clear for ordinary pins. Capacity, availability and distance determine the recommendation. One hold follows the update and is released on cancellation. | Route/fare and audit output, booking reference, pre/post hold readback |
| UC009, UC015, UC023–UC024 | Two Customers and an assigned test booking with documents | As owner, open booking, trip, documents and Notifications. Reload and check session restoration. From the second account, try the same private record links. | Owner views load. Other account is denied. Inbox read state survives reload. | Redacted owner and denial responses, inbox badge/read state |

#### 3. Driver

| Use case | Prerequisites | Steps | Expected result | Required evidence |
|---|---|---|---|---|
| UC002–UC003, UC015 | Assigned Driver plus an unassigned Driver | Sign in on Android, check Profile and an allowed edit, open assigned Trips and History, then restart the app. As the other Driver, attempt the same Trip link. | Profile edit persists, role and session restore, assigned trip is visible only to eligible users. | Role, redacted trip detail and unauthorized result |
| UC016–UC017 | Assigned trip and approved proof image | Attempt an out-of-order milestone. Then advance On the Way → Arrived at Pickup → Passenger Picked Up → Arrived at Destination. Attempt completion without proof. Upload proof from the camera and exercise gallery replacement before completing. | Out-of-order action and completion without proof are rejected. Proof and milestone timestamps persist and the trip completes once. | Trip timeline, redacted proof preview, validation results |

#### 4. Corporate booking and business documents

| Use case | Prerequisites | Steps | Expected result | Required evidence |
|---|---|---|---|---|
| UC001, UC004, UC008, UC012, UC018–UC020 | Approved Corporate fixture and an Individual comparison booking | Register Corporate with company/contact fields, verify it, create a booking, then draft, issue and revise a quotation. Try approval while its response is pending. Reject one issued version and accept an eligible revised quotation. Try approval before the required PO, record the PO and retry. Check the Individual flow without a quotation. | Approval gates follow quotation and Corporate PO rules. Individual booking can proceed without an optional quotation. PO remains accessible only to authorized users. | Booking/quotation revisions, before/after gate and redacted PO metadata |
| UC015–UC017, UC021–UC023 | Completed approved trip with proof and recorded charge inputs | Open the trip in Admin Web and confirm final charges. Compare historical base fare and approved extras. Generate an invoice and view the PDF as owner. Attempt receipt before payment confirmation, then confirm full external payment, issue one receipt and retry. Try both documents as another Customer. | Historical fare stays fixed. Invoice and receipt snapshots match the confirmed values. Receipt is gated by full manual payment and repeat issuance. Other Customer gets no document. | Redacted fare calculation, document references, denial and repeat results |

#### 5. Firebase notifications

| Use case | Prerequisites | Steps | Expected result | Required evidence |
|---|---|---|---|---|
| UC004, UC012–UC016, UC021, UC024 (F-01–F-08) | Approved Android device with FCM, Customer and two Drivers | Sign in, allow notifications and record an aggregate token count. Trigger separate approved events while foregrounded, backgrounded and terminated. Tap each relevant destination and check its inbox read state. Reassign and verify recipients. Repeat on a disposable install with permission denied. | Eligible recipients receive their event. Correct routes open and mark the row read. A denied permission leaves the inbox usable. | Redacted state/tap captures, event references, counts by role and status |
| UC014, UC024 (F-09–F-11) | Shared test phone, two accounts, approved event triggers | Log out of account A, then trigger a new event for A. Sign in as B and trigger separate new events for A and B. Attempt any available stale A tap while B is active. On a disposable install, re-register after token refresh or reinstall. | New A events produce no push on the switched device after revocation is committed. B receives its own events. Stale taps cannot open A's record. Refresh activates the new token and old token revocation follows the supported path. | Redacted timeline distinguishing events initiated before and after logout, aggregate active/revoked counts |
| UC008, UC013, UC016, UC019, UC024 (F-12–F-15) | Isolated backend where push can be toggled and an open Admin browser | Start with `-NoPush` and trigger an approved event. Re-enable push for a separate offline-device and repeat-event test. Reconnect and check the inbox. Trigger an Admin-only event and leave the Admin tab visible for its refresh interval. | Inbox persists with push disabled and while offline. Repeat-safe actions preserve one inbox row per event. Admin-only event updates the web badge without mobile push. FCM delivery remains best effort. | Startup mode, inbox counts, device state, Admin badge before and after |

#### 6. Database integrity

| Use case | Prerequisites | Steps | Expected result | Required evidence |
|---|---|---|---|---|
| UC001–UC025 | Authorized read-only PostgreSQL access | Connect with the Phase 11A secure prompt. Run its database identity, Flyway and table queries, then the Phase 11C constraint queries in the same read-only transaction. Roll back when done. | Correct database and owner, 14 domain tables, successful versions 1 and 2, validated driver and vehicle exclusions. | Catalog rows and aggregate constraint counts |
| UC008–UC017, UC018–UC025 | Approved record references and authorized read-only access | Read back the tested booking/assignment/trip states, quotation revision, PO linkage, invoice/receipt links and notification counts. Use the Phase 11B.3 aggregate token query for Firebase checks. Compare with UI timestamps and references. | Business snapshots and links agree. One live assignment, one Trip and one permitted document issuance per applicable record. No cross-account references or unintended token ownership changes. | Redacted reference/status/count readbacks only |

Run the existing read-only audits from the repository root. The recommendation script requires the documented demo fleet and an eligible pickup slot. The pricing audit uses `Pricing` mode to read the values.

```powershell
& .\scripts\test-live-geoapify.ps1 -Mode Routing
& .\scripts\test-live-geoapify.ps1 -Mode Pricing
& .\scripts\test-vehicle-recommendation.ps1
```

The existing USER-CONFIRMED Android results retain their evidence status. Live regression of the patched backend on physical devices, authenticated browser acceptance and live catalog reconciliation remain manual. Phase 11D readiness stays **PARTIAL** pending those checks or their explicit deferral.



## Official Admin Web adoption — 8 December 2026

The approved Admin design from the `admin-ui-approved-design` worktree is the main Admin Web entry. The official preview runs on `http://127.0.0.1:5173/` and defaults to the existing backend at `http://localhost:8080/api`. HTTP verification confirmed the approved entry, a 200 Admin login preflight and a 401 anonymous protected profile response.

Only `web-admin/index.html`, `web-admin/package.json`, `web-admin/src/approved/` and `web-admin/tests/approved-rest.test.mjs` were transferred. The original design stylesheet was verified by SHA-256. The prior Admin source remains available and the approved entry uses the existing JWT/session and HTTP client without prototype services.

Six Admin REST adapter tests and the production build passed both before the switch and in main. Chrome used a fresh backend build and isolated PostgreSQL to check Admin and Super Admin login and access, all Admin sections, narrow navigation and logout. Browser writes verified quotation revision and history preservation, purchase order validation and protected PDF access, charge preview/confirmation, invoice generation and receipt issuance after full payment confirmation. No write tests ran against development data. Physical Android results and outstanding live acceptance retain their existing evidence classifications.

Backup: `C:/Users/syafi/Downloads/DilaDrive-V2-admin-backup-20261208-013318`. To roll back the entry point, stop the Admin preview, restore `index.html` and `package.json` from its `web-admin` copy, then rebuild. Archive the added approved source and adapter test if exact source rollback is needed. The backup includes uncommitted source and separate Git diffs. The isolated worktree, backend, schema, mobile app, Firebase and Geoapify settings were preserved. No commit, push or merge was performed.

## Standardized reference numbers

| Record | New example | Allocation |
| --- | --- | --- |
| Booking | `BK-26-0001` | Kuala Lumpur year of creation |
| Quotation | `QT-26-0001` | Kuala Lumpur year when the first draft is created |
| Quotation revisions | `QT-26-0001-R01`, `QT-26-0001-R02` | Same base and year, with a suffix derived from the existing revision counter |
| Invoice | `INV-26-0001` | Kuala Lumpur year of issue |
| Receipt | `RCT-26-0001` | Kuala Lumpur year of issue |
| Purchase order | Customer's external PO number | Stored verbatim. The UUID supplies the internal identifier, so an internal PO number is unnecessary |

`ReferenceNumbers` formats values from independent PostgreSQL bigint sequences keyed by type and full local calendar year. The initial value is 1 unless a conforming number already occupies that year's visible namespace. The first allocation initializes the sequence under a transaction-scoped advisory lock. PostgreSQL `nextval` then issues unique numbers across application processes and restarts. Formatting pads to a minimum of four digits. Record writes and inbox entries commit together, and Firebase delivery follows commit. An operation that rolls back can leave an unused number in an existing sequence. These references are unique and increasing in allocation order, and may contain gaps.

Quotation version 1 has no suffix. Version 2 has `R01`, and later versions increment that suffix. The existing booking lock and unique booking/revision constraint protect revision creation. The first new revision of a legacy quotation family allocates a short base and uses its existing revision ordinal. Subsequent drafts retain that base. Historical quotation numbers and issued snapshots remain as recorded, including in regenerated PDFs. Invoice and receipt numbers and snapshots receive the same protection. Historical inbox and push text reflects the reference sent at the time.

| Changed files | Purpose |
| --- | --- |
| `db/migration/V3__reference_numbering.sql`, `service/ReferenceNumbers.java` | Add the booking alias and native sequence allocator |
| `service/BookingService.java`, `QuotationService.java`, `InvoiceService.java`, `ReceiptService.java`, `PurchaseOrderService.java`, `BookingNotifications.java` | Allocate references and include document numbers in new inbox and push messages |
| `model/Booking.java`, `dto/BookingView.java`, `mapper/BookingMapper.java`, `repository/BookingRepository.java`, `TripRepository.java`, `BusinessDocumentRepository.java` | Preserve old booking references as searchable aliases and support exact UUID filtering and document-number lookup |
| `controller/TripController.java`, `BusinessDocumentController.java`, `PurchaseOrderController.java`, `service/TripService.java`, `BusinessDocumentService.java`, `dto/BusinessDocumentView.java`, `storage/PrivatePdfResponse.java` | Keep UUID-based routing and authorization while naming protected PDFs from the authorized document reference |
| `web-admin/src/approved/pages/bookings.jsx`, `business.jsx`, `services/api/read.js` | Search booking aliases in the approved Booking and Quotation screens, and retain the original booking label in issued document previews |
| `mobile-app/lib/services/document_opener.dart`, `views/customer/bookings.dart`, `documents.dart`, `views/shared/trips.dart` | Name PDF downloads from the displayed reference and use the booking UUID for exact trip and document lists |
| `backend/src/test/java/com/diladrive/Phase5IntegrationTest.java`, `FoundationIntegrationTest.java` | Verify independent numbering, concurrent allocation, rollover, width expansion, revisions, historical compatibility, search, notifications, PDFs and the 14-table schema |
| `web-admin/tests/approved-rest.test.mjs`, `mobile-app/test/customer_mobile_test.dart`, `driver_mobile_test.dart` | Verify full API references in the Admin adapter and Customer and Driver widgets |

### Live legacy booking migration plan pending approval

The migration adds infrastructure only. It does not rewrite any existing references. No migration or data update ran against the live development database. The read-only inventory attempt on port 5432 required credentials, so live counts remain unverified. Existing definitions were inspected in Flyway V1 and the application code. The 14 domain tables and UUID primary and foreign keys remain in place.

1. In a read-only transaction, confirm the database identity and count bookings grouped by Kuala Lumpur creation year and reference shape. Select only references matching `^BK-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$` case-insensitively. Report any other legacy shape separately. Inventory quotation, PO, invoice and receipt counts and take comparison hashes of their IDs, numbers, references and issued snapshots in stable UUID order. Check runtime grants to create and use sequences in the application schema.
2. Back up the live database and rehearse the commands on an isolated restored copy. Export the booking UUID, original reference and proposed reference mapping to an access-controlled location. Check candidate count, distinct old and proposed labels, and overlap with existing labels. Preview from the existing sequence watermark or, if the sequence is absent, the largest conforming reference for that year. Investigate any imported label ahead of an existing sequence and reconcile the sequence forward before proceeding. A live preview reads sequence state without calling `nextval`.
3. After approval, pause application writes and apply V3 with Flyway if it is pending. Within one maintenance transaction, lock `booking` for writes, recheck the inventory and process candidates ordered by local creation year, exact `created_at` and UUID. Allocate each number using the same PostgreSQL sequence as the application. This places legacy bookings after occupied numbers without moving references already assigned to newer records.
4. With the maintenance transaction still open, verify that every planned UUID has the expected new reference and its exact original reference in `legacy_reference`. Confirm unchanged UUIDs, relationships, total row counts and financial document hashes. Commit only after verification. Deploy the backend before distributing the client builds that use the exact `bookingId` filters. Reopen application traffic after checking search by both references, UUID deep links, notifications and historical PDF access. Keep the mapping with the backup.

The backfill logic for the approved maintenance transaction is below. Preview and compare the resulting mapping before committing.

```sql
BEGIN;
LOCK TABLE booking IN SHARE ROW EXCLUSIVE MODE;
DO $$
DECLARE
    row_to_update record;
    next_number text;
BEGIN
    FOR row_to_update IN
        SELECT id, reference, extract(year FROM created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::int AS local_year
        FROM booking
        WHERE legacy_reference IS NULL
          AND reference ~* '^BK-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        ORDER BY local_year, created_at, id
    LOOP
        next_number := public.next_diladrive_reference_number('BK', row_to_update.local_year)::text;
        UPDATE booking
        SET legacy_reference = row_to_update.reference,
            reference = 'BK-' || right(row_to_update.local_year::text, 2) || '-' ||
                        lpad(next_number, greatest(4, length(next_number)), '0')
        WHERE id = row_to_update.id;
    END LOOP;
END;
$$;
-- Verify against the reviewed mapping and document hashes before COMMIT.
```

If verification fails before commit, run `ROLLBACK`. Existing sequence counters can advance during a rolled-back attempt. Keep those gaps. If reversal is needed after commit and before traffic reopens, use the secured mapping to restore `booking.reference` by UUID and clear `legacy_reference` for exactly that batch. Check the current reference equals the mapped new value and confirm the restored labels are unoccupied before committing. After traffic reopens, prefer an application rollback with V3 retained and keep references already published to customers or used in financial snapshots. Leave Flyway history and sequences in place so redeployment cannot reuse issued references. Review any later data reversal with the updated audit trail and backup.

### Reference regression results

| Check | Result |
| --- | --- |
| Backend Maven suite on isolated PostgreSQL 18.6 | 120 passed, zero failures, one optional live Geoapify smoke test skipped. Flyway applied V1 through V3 and the schema test confirmed 14 domain tables. Coverage included Kuala Lumpur rollover, 16 concurrent allocations, sequence expansion, quotation history, PO preservation, authorization, reference filtering, notifications and PDF content. |
| Native sequence initialization under load | PostgreSQL 18.6 processed 384 allocations across four new yearly namespaces. There were 24 simultaneous clients per year, no failed transactions and all four final values were 96. |
| Restart persistence | The isolated PostgreSQL restart preserved the sequence at 17. A fresh backend test process reran the concurrent allocator test, passed and advanced it to 34 without reusing numbers. The disposable cluster was then stopped. |
| Legacy booking backfill and rollback rehearsal | Three UUID-style fixtures were renumbered in creation-time and UUID order across a Kuala Lumpur year boundary. An occupied `BK-26-0004` was preserved, and the issued legacy quotation retained its original number and snapshot. Reversal restored all three original booking labels. |
| Admin Web | Seven tests passed and the Vite production build succeeded. |
| Flutter Customer and Driver | Static analysis reported no issues. All 60 tests passed, including full reference display and notification navigation. |
| Android | The debug APK built successfully and passed APK Signature Scheme v2 verification. It uses the USB test API URL `http://127.0.0.1:8080/api`. The build used JDK 21 with class data sharing disabled and Windows certificate trust. |

The existing live Firebase delivery, physical device and authenticated live browser evidence retains its prior status. This verification used the isolated backend, notification fixtures, frontend tests and generated PDFs.
