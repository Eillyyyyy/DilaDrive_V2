# DilaDrive V2 Phase 9B Admin Foundation Report

## Implementation summary

The existing React/Vite portal now serves the approved Admin login and application shell at [http://127.0.0.1:5173/](http://127.0.0.1:5173/). The authenticated foundation covers session handling, Dashboard reads, a paged Notifications inbox and read-only Settings. Later modules appear in navigation with an explicit unavailable state. The backend, database, migrations and shared Flutter application were left as found.

## Checkpoint and file scope

The pre-edit Admin workspace was archived at `C:/Users/syafi/AppData/Local/Temp/diladrive-9b-checkpoint-fc53c9cd-72ab-4a95-90c7-927e1641f64c.zip` against Git baseline `50a6c9b`. SHA-256 is `0299E6C142FB841D627756BC9E7ADA9FDCEFB24D772E71A92E7D22017DB61336`. The archive listing was checked and contains all five original Admin files. Extract into a separate folder to review or recover the pre-phase Admin source. Existing repository configuration and uncommitted changes outside the Admin scope were preserved.

| Files | Purpose |
|---|---|
| `web-admin/index.html`, `package.json`, `package-lock.json`, `.gitignore` | Retained Vite entry, handoff typography and Lucide icons, reproducible install and ignored build/caches. |
| `web-admin/src/main.jsx`, `style.css` | Production portal entry, screen composition and reused handoff visual styles. |
| `src/api/client.js`, `auth/session.jsx`, `hooks/useResource.js` | Shared API transport, tab-scoped session, expiry and abortable reads. |
| `src/layouts/Shell.jsx`, `routes/navigation.js`, `utils/format.js` | Responsive shell, allowlisted routes, role labels and Malaysia timestamps. |
| `src/pages/Login.jsx`, `Dashboard.jsx`, `Notifications.jsx` | Phase 9B screens. Removed `src/pages/Records.jsx` and its obsolete action paths. |
| `src/components/ui.jsx` | Shared visual and interaction components. |
| `docs/phase-9b-screenshots/*.png` | Six screenshots of the implemented portal, using test responses for authenticated states. |

## Backend and database readiness

| Check | Result |
|---|---|
| Local PostgreSQL | Port 5432 listened. A read-only `psql` probe for `diladrive_v2` as `diladrive_v2_owner` returned `fe_sendauth: no password supplied`. Authenticated identity, ownership, grants, Flyway history, the 14 tables and the existing Super Admin were not verified. |
| Backend process | No listener on 8080 at the audit check. Startup was held because database authentication and existing-admin verification were incomplete. The startup script can enter initial bootstrap when no active Super Admin is found and can build a missing/stale JAR. Neither path was authorized for this phase. |
| Required local procedure | Supply the owner credential via a secure local prompt, check the catalog and active Super Admin read-only, then run the existing `scripts/start-backend.ps1` against the intended existing build with `DILADRIVE_BUFFER_MINUTES=5`. Confirm the effective datasource, port and successful startup before using the existing account for login and `/api/accounts/me`. |
| Frontend base | Configure `VITE_API_URL` with the API prefix. Default is `http://localhost:8080/api`. The Vite preview on 5173 returned HTTP 200. |

## API integration, authentication and authorization

| Area | Implemented behavior |
|---|---|
| Sign in | Real `POST /api/auth/login` with email/password. Blank and invalid inputs, password visibility, busy state, invalid credentials, connection error and unsupported-role feedback. Session uses the returned access token, token type, expiry and account ID. |
| Portal access | Accepts ADMIN and SUPER_ADMIN. Requires an active matching account from `GET /api/accounts/me` before mounting the shell. Customer and Driver tokens are discarded and a best-effort server logout is sent. Admin Accounts is visible to Super Admin only, with direct route enforcement. |
| Session | Restores in the current tab and revalidates on reload. Expiry and protected 401 clear locally. Logout calls `POST /api/auth/logout` and clears locally even on connection failure. No refresh-token flow. |
| Shared client | Bearer, JSON, multipart with browser-generated boundary, protected binary Blob, query strings, paged responses and ProblemDetail. Includes fallbacks for 400/401/403/404/409/413/503 and connection failures. |
| Dashboard | Uses server response `total` for bookings, MYT pickup date, filtered statuses and account verification. Pending records and bookings by pickup show bounded lists. Driver availability is shown as unavailable because there is no verified aggregate for it. No revenue or invented operating totals. |
| Notifications | Unread count, recent notifications, paged inbox and individual mark-read. The route mapping accepts validated booking/trip paths, then opens the matching module landing page with an explanation while detail routes are pending. Invalid destinations are handled in place. |

## Design implementation and reusable components

The approved navy sidebar, teal selection and actions, white surfaces, neutral canvas, compact tables, badges, rounded cards, modal proportions and Lucide icon family were carried over. Layout collapses on desktop and opens as a drawer on narrow screens. Profile shows account name and role, opens read-only Settings and offers logout confirmation.

The Admin Login correction replaces the original handoff login styling with a light blue-grey canvas, centered branding, a turquoise car logo and a white card. The card has a left-aligned heading, mail and lock field icons, a password visibility control and a full-width turquoise sign-in button. Copyright sits below the card. The login submit and session flow are unchanged. The reference image was unavailable in the session, so spacing and proportions were based on the written specification.

Shared production components include Button, Input, Select, Search, StatusBadge, Card, DataTable, Pagination, Modal, Confirm, Loading, Empty, ErrorState, Feedback, FileUpload and DocumentPreview. The native dialog uses a fixed header/footer around a scrollable body and a responsive two-column form style for wide modals. Document preview supports safe image display and binary download. Embedded PDF rendering and domain upload workflows are deferred.

## Screenshots and visual comparison

Chrome captures are from the actual React application. Authenticated captures use intercepted test data. Screenshot requests for external fonts were blocked, so they show the fallback where Inter was unavailable. The comparison used the approved Design Hub login, dashboard and representative modal plus the sidebar/dropdown source styles.

| Screenshot | Comparison |
|---|---|
| [Login](phase-9b-screenshots/01-login.png) | Updated capture with the restored sign-in subtitle and copyright, a 420 px maximum card width, and white text on the turquoise Sign In button. Scoped selectors take precedence over the shared input reset. Chrome confirmed centered icons, 44 px left input padding, 50 px password right padding, and centered layouts without overflow at 1440 × 1000 and 320 × 568. |
| [Dashboard](phase-9b-screenshots/02-dashboard.png) | Matches the metric grid, cards and status bars. The sidebar mock counters and demo controls are absent. The attention list shows pending bookings only, pickup order follows the backend, and the separate operational upcoming panel is deferred. |
| [Sidebar](phase-9b-screenshots/03-sidebar.png) | Approved groups, icons and turquoise selection. The Admin view omits the Super Admin-only destination. |
| [Notifications dropdown](phase-9b-screenshots/04-notifications.png) | Same anchored rounded panel, tinted unread row and inbox link. Uses a shared bell icon for list items and individual read actions. |
| [Confirmation modal](phase-9b-screenshots/05-modal.png) | Native confirmation uses approved radius, overlay and separated regions. This capture depicts logout, without later-phase management form fields. |
| [Narrow dashboard](phase-9b-screenshots/06-mobile-dashboard.png) | Checked at 390 × 844 with the drawer closed after navigation and no horizontal page overflow. |

## Actual build and test results

| Test | Evidence |
|---|---|
| Production build | **Pass.** `npm run build`, Vite 6.4.6, 38 modules. |
| Local application | **Pass.** Vite served `http://127.0.0.1:5173/` and an HTTP probe returned 200. |
| Browser suite with intercepted responses | **Pass.** Required fields, password toggle, invalid credentials, network failure, ADMIN and SUPER_ADMIN, CUSTOMER and DRIVER rejection, Bearer and account profile, unauthorized Admin Accounts, session restore, expiry, protected 401, logout/cancel, notification unread/dropdown/mark-read/pagination, active navigation, sidebar collapse and narrow layout. No page exceptions in the successful run. |
| API transport with intercepted responses | **Pass.** Multipart content type and named file part, authenticated Blob, ProblemDetail for 400/401/403/404/409/413/503 and 401 callback. |
| Login design correction | **Pass.** React production build and Chrome desktop/mobile checks. Required fields, password visibility, login POST, invalid credentials and connection failure were rechecked using intercepted responses. |
| Live integration | **Blocked.** PostgreSQL requested credentials and the backend was not running. Real JWT issuance, account fetch, CORS behavior, live aggregates, mark-read and logout remain unverified. |

## Remaining blockers and Phase 9C readiness

Phase 9B code, local visual review and mocked acceptance checks are complete. Secure local database authentication, catalog verification, backend startup, and real Admin/Super Admin login with profile retrieval remain the live acceptance gate. Full operational Dashboard, booking/trip notification detail links and management pages remain out of phase. Unsupported account-status controls, bulk mark-read and push were excluded.

Phase 9C should begin only after approval. Carry forward the live verification gate before accepting account, vehicle and pricing integration.

Follow-up after the login spacing correction. Phase 9C frontend implementation is in place. The local frontend returned HTTP 200. The backend returned HTTP 401 for a request without a token and HTTP 200 for the portal's CORS preflight, with Authorization allowed. Authenticated role/profile and PostgreSQL catalog verification are still pending.
