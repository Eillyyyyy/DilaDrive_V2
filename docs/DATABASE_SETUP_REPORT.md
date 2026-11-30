# Local database setup and backend initialization

## Environment and configuration

- Temurin Java 21.0.7 and Apache Maven 3.10.0 were verified through their installed executables. The reusable script accepts the Maven and PostgreSQL client paths when they are outside PATH, and uses `JAVA_HOME` when set.
- The PostgreSQL 18 Windows service is running. `pg_isready` reported that `localhost:5432` accepts connections. No local listener on port 8080 was observed during preflight.
- The existing Spring Boot `local` profile defaults to `jdbc:postgresql://localhost:5432/diladrive_v2` and `diladrive_v2_owner`. The script accepts a loopback override for the same database. The repository still uses the two existing Flyway migrations and Hibernate validation.
- An authenticated connection attempt to the requested database and role failed with `fe_sendauth: no password supplied`. The current terminal environment did not provide database credentials. Target database identity and role ownership therefore remain unverified.

## Initialization and verification status

| Check | Actual result |
|---|---|
| Database and role existence, ownership and permissions | Blocked at authentication. |
| Public schema preflight and `btree_gist` | Untested on the requested database. The reported manual reset could not be independently verified. |
| Flyway results and Hibernate validation | Untested on the requested database. |
| Domain table names, row counts, columns, primary keys, foreign keys, constraints and indexes | Untested on the requested database. |
| Vehicle category seed data and unset rates | Existing migration reviewed. Actual target rows remain unverified. |
| Super Admin bootstrap | Existing email validation, BCrypt encoding and active-account guard were reviewed. No account was initialized in this pass. |
| Backend on port 8080 | Untested. Startup depends on successful database preflight and the required bootstrap settings. |
| Login, JWT issuance, account profile and listing, vehicle categories, unauthorized access and logout | Untested. |

No changes were applied to PostgreSQL. No fixture records were inserted.

## Executed checks

- The Maven `clean package` build succeeded. It ran 22 tests with zero failures or errors. The 57 database-dependent cases were skipped because this build had no disposable integration database configured.
- PowerShell parsed the startup script successfully. An execution test verified that it rejects a legacy JDBC target before attempting a connection and restores the caller's environment.

## Startup script

`scripts/start-backend.ps1` checks loopback database identity, blocks an untracked public schema and failed migrations, checks required privileges and the availability of port 8080, and prompts securely for missing passwords. It can create a per-run JWT key in memory. It reuses the existing bootstrapping service for Super Admin setup. Flyway still performs startup validation. The script restores its environment changes when it exits.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start-backend.ps1
```

The README describes `-PsqlPath`, `-MavenPath` and `-Build`. The following files were created or changed.

- `scripts/start-backend.ps1`
- `docs/DATABASE_SETUP_REPORT.md`
- `README.md`

## Remaining inputs

Provide authenticated local access to `diladrive_v2` for the application role. If the role is missing or does not own its intended database or schema, administrator access will be needed. Provide the selected Super Admin email and password on first startup if no active Super Admin exists. Passwords should be supplied in the local process environment or through the secure startup prompts.

## Windows executable discovery follow-up

- The launcher now selects a single existing application path. Maven prefers `mvn.cmd` and discovers the VS Code Java Extension Pack installation. The script verifies Java 21, checks PostgreSQL 18's standard directory for `psql.exe`, and retains the explicit executable overrides.
- Executed checks discovered two applications for the ambiguous `mvn` name and selected one `mvn.cmd`. The resolved Maven 3.10.2 ran with Temurin 21.0.13. The PostgreSQL fallback ran `psql --version` and reported 18.6. Explicit paths and rejection of a missing executable were also exercised.
- The five-minute local buffer is now the script default. The selected Super Admin email can be supplied in `DILADRIVE_SUPER_ADMIN_EMAIL` or entered at the first-run prompt. Passwords remain environment-provided or securely prompted.
- The exact startup command reached its port check and stopped because PID 13100 already occupied `127.0.0.1:8080`. An HTTP request to that listener's `/api/accounts/me` returned 401. Its datasource and ownership were unverified, and the listener was left running.
- The in-place build failed when Spring Boot could not rename the workspace JAR and left a thin JAR in `backend/target`. The launcher now detects thin JARs and rebuilds them on the next available startup. A separate build with the discovered VS Code Maven and JDK succeeded with 22 tests passed and 57 database-dependent cases skipped. The JAR check rejected the thin workspace artifact and accepted the executable from the separate build.
- PostgreSQL accepted connections on 5432, but the application role still returned `fe_sendauth: no password supplied`. No migration, Super Admin creation or domain-table verification was performed on `diladrive_v2` in this follow-up.

## Final verification of the running backend

| Check | Actual result |
|---|---|
| Listener and application identity | **Passed.** Java PID 23900 listens on `127.0.0.1:8080`. Windows process metadata identifies the executable JAR from the DilaDrive V2 workspace and the `local` Spring profile. |
| HTTP reachability and unauthenticated protection | **Passed.** `GET /api/accounts/me`, `GET /api/vehicle-categories` and `GET /api/notifications` each returned 401 without a JWT. |
| PostgreSQL availability | **Passed.** PostgreSQL accepts connections on `localhost:5432`. |
| Passwordless PostgreSQL connection attempt | **Failed.** `psql` reported `fe_sendauth: no password supplied` for the application role. |
| Authenticated PostgreSQL identity and Flyway history | **Passed.** `diladrive_v2` accepted `diladrive_v2_owner`. Flyway history records successful V1 and V2 migrations. |
| Domain tables, constraints and indexes | **Passed.** Catalog checks matched 14 tables, 155 columns and nullability, 14 primary keys, 26 direct and two composite foreign keys, 57 CHECK constraints, two reservation exclusion constraints, and all 12 named domain indexes. Both financial integrity triggers were enabled and `btree_gist` was installed. |
| Vehicle categories | **Passed.** Sedan 4, MPV 5, 10-seater Van 8, 14-seater Van 11, and 18-seater Van 15. |
| Active Super Admin and BCrypt hash format | **Passed.** The selected account is active with role `SUPER_ADMIN` and a BCrypt-formatted stored hash. |
| Super Admin login | **Failed.** Both attempts with credentials entered through local secure prompts returned HTTP 401. The cause was not established. |
| JWT-authenticated profile, category and protected API access | **Untested.** Login did not issue a JWT. |

Row counts were one account, five vehicle categories and two Flyway history rows. Assignment, booking, customer, device token, driver, invoice, notification, purchase order, quotation, receipt, trip and vehicle each had zero rows.

The listener was left running. No database or application source changes were made in this verification pass. Frontend integration readiness remains unconfirmed until login succeeds and JWT-authenticated requests can be matched to the verified database records.
