# DilaDrive V2

The Spring MVC backend uses package-by-layer organization and retains the approved 14 domain tables, 25 use cases and nine business modules. See the [MVC refactoring report](docs/MVC_REFACTORING_REPORT.md), [Authentication API](docs/API_AUTHENTICATION.md), [Account Management API](docs/API_ACCOUNT_MANAGEMENT.md) and [role permission matrix](docs/ACCOUNT_ROLE_PERMISSION_MATRIX.md).

## Backend architecture

Place all backend Java code by responsibility under `backend/src/main/java/com/diladrive`. Use `controller`, `model`, `repository`, `service`, `dto`, `mapper`, `security`, `config`, `exception`, `storage` and `util` as top-level Java packages. Keep `App.java` in the root package. Keep the layer packages flat across all business modules in future development.

Controllers validate DTOs and call services. Services enforce business rules and authorization and own transactions. Repositories handle queries, persistence and locking. Mappers build response DTOs from the model. Matching unit tests live in their layer package under `src/test/java`.

## Run the backend locally

For repeat local starts, run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start-backend.ps1` from the workspace root. The script checks the target database and port, prompts for missing local settings, builds when needed, and runs Spring Boot in the foreground. Use `-PsqlPath` or `-MavenPath` when those commands are outside PATH. Use `-Build` to force a rebuild. A generated JWT key is valid only for that run. A key provided through the environment is reused.

On Windows it prioritizes `mvn.cmd` and can discover the VS Code Java Extension Pack's Maven and Java 21 installations. It also checks the standard PostgreSQL 18 installation for `psql.exe`. The script defaults to the approved five-minute local scheduling buffer. Set `DILADRIVE_BUFFER_MINUTES` to override it for a different approved local configuration.

Use JDK 21, Maven and PostgreSQL 14 or newer. Reuse the local `diladrive_v2` database if it already exists. Check for the database and dedicated role as a PostgreSQL administrator before creating either.

```sql
SELECT datname FROM pg_database WHERE datname = 'diladrive_v2';
SELECT rolname FROM pg_roles WHERE rolname = 'diladrive_v2_owner';
```

If the role is missing, create it with `CREATE ROLE diladrive_v2_owner LOGIN;` and set its password with psql's `\password diladrive_v2_owner` prompt. If the database is missing, an administrator or role with database creation privileges can run `CREATE DATABASE diladrive_v2 OWNER diladrive_v2_owner;`.

Before starting, connect as the configured application role and inspect `SELECT current_database(), current_user;`, `\dt public.*`, and `SELECT to_regclass('public.flyway_schema_history');`. If history exists, inspect `SELECT installed_rank, version, script, checksum, success FROM public.flyway_schema_history ORDER BY installed_rank;`. An empty schema can use the existing Flyway migrations. Stop before startup if the schema has application objects without Flyway history, or if the history or schema conflicts with the supplied migrations. Keep existing data and resolve the discrepancy before migration.

The owner needs access to the `public` schema and permission to install `btree_gist`. If the server administrator manages extensions, have them provision `btree_gist`. Use Flyway through Spring Boot for normal startup. `database/schema.sql` is a standalone reference for a separate empty database.

From the workspace root in PowerShell, enter the database credentials, the approved scheduling buffer, and the initial Super Admin credentials. The first-start password must contain at least 12 characters and fit within 72 UTF-8 bytes.

```powershell
# Local profile defaults to jdbc:postgresql://localhost:5432/diladrive_v2.
# Set DB_URL explicitly to override the profile default.
$db = Get-Credential -UserName 'diladrive_v2_owner' -Message 'PostgreSQL development credentials'
$env:DB_USER = $db.UserName
$env:DB_PASSWORD = $db.GetNetworkCredential().Password
$env:DILADRIVE_BUFFER_MINUTES = Read-Host 'Approved scheduling buffer in minutes'
$admin = Get-Credential -Message 'Initial Super Admin email and password'
$env:DILADRIVE_SUPER_ADMIN_EMAIL = $admin.UserName
$env:DILADRIVE_SUPER_ADMIN_PASSWORD = $admin.GetNetworkCredential().Password

mvn -f backend/pom.xml clean package
java -jar backend/target/diladrive-api-2.0.0.jar --spring.profiles.active=local --spring.main.web-application-type=none

Remove-Item Env:DILADRIVE_SUPER_ADMIN_EMAIL, Env:DILADRIVE_SUPER_ADMIN_PASSWORD
```

Startup applies migrations, validates the schema with Hibernate, verifies or creates an active Super Admin, and exits in database-only mode. Later runs can omit the bootstrap credentials once an active Super Admin exists. The five category rates start unset.

To start the servlet server, supply `DILADRIVE_JWT_SECRET_BASE64` from your development secret store and omit `--spring.main.web-application-type=none`. Use a Base64-encoded random key of at least 32 bytes. Optional `DILADRIVE_JWT_ISSUER` and `DILADRIVE_JWT_AUDIENCE` default to `diladrive-v2` and `diladrive-v2-api`. The default access-token lifetime is 15 minutes and can be configured with `DILADRIVE_JWT_LIFETIME`.

After startup, verify the connection using the same host, port, database and role as Spring Boot. With the local defaults, connect using `psql -h localhost -p 5432 -U diladrive_v2_owner -d diladrive_v2 -W`, then run the following queries. The first should show `diladrive_v2` and `diladrive_v2_owner`. The second should return 14.

```sql
SELECT current_database(), current_user;
SELECT count(*) FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  AND table_name <> 'flyway_schema_history';
```

The API runs at `http://localhost:8080` by default. Sign in with `POST /api/auth/login`, then send `Authorization: Bearer <accessToken>` to access `GET /api/accounts/me` and authorized account routes. Use the API documentation for payloads and role permissions. Logged-out JWTs are revoked on the running server process.

The [Phase 7 report](docs/PHASE_7_BUSINESS_DOCUMENTS_REPORT.md) documents the quotation, purchase order, invoice, receipt and document download APIs. Set `DILADRIVE_PRIVATE_FILES_DIR` to a private storage directory for uploaded documents. The PDFs use provisional layouts and accept approved company details through `DILADRIVE_DOCUMENTS_COMPANY_DETAILS`.

## Verify a fresh test database

Start Spring Boot against a separate empty database named `diladrive_v2_dev_test`. Set `DB_URL` explicitly to that test database before starting, then set the corresponding PostgreSQL connection environment variables for psql.

```powershell
$env:PGHOST = 'localhost'
$env:PGPORT = '5432'
$env:PGDATABASE = 'diladrive_v2_dev_test'
$env:PGUSER = $env:DB_USER
$env:PGPASSWORD = $env:DB_PASSWORD

.\database\verify_schema.ps1
psql -X -f database/test_constraints.sql
.\database\test_concurrent_reservations.ps1
```

The constraint suite uses a transaction and rolls back its fixtures. The concurrent test commits temporary reservations through two connections and removes those fixtures when finished.

The default Maven test run executes the unit tests. To also run the PostgreSQL and MVC integration tests, use a disposable dedicated test database, retain the database and buffer environment settings from setup, and supply bootstrap credentials if the test database has no active Super Admin. The API integration tests write synthetic account fixtures.

```powershell
$env:DB_URL = 'jdbc:postgresql://localhost:5432/diladrive_v2_dev_test'
$env:DILADRIVE_RUN_DB_TESTS = 'true'
mvn -f backend/pom.xml test

Remove-Item Env:DILADRIVE_RUN_DB_TESTS, Env:PGPASSWORD, Env:DB_PASSWORD
```
"# DilaDrive_V2" 
