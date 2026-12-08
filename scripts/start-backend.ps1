[CmdletBinding()]
param(
    [string]$PsqlPath,
    [string]$MavenPath,
    [switch]$Build,
    [switch]$NoPush
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$variables = @('JAVA_HOME', 'DB_URL', 'DB_USER', 'DB_PASSWORD', 'PGPASSWORD',
    'DILADRIVE_BUFFER_MINUTES', 'DILADRIVE_SUPER_ADMIN_EMAIL',
    'DILADRIVE_SUPER_ADMIN_PASSWORD', 'DILADRIVE_JWT_SECRET_BASE64', 'GEOAPIFY_AIRPORT_ZONES',
    'DILADRIVE_FCM_ENABLED', 'DILADRIVE_FIREBASE_CREDENTIALS', 'FIREBASE_PROJECT_ID')
$previous = @{}
foreach ($name in $variables) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }

$userProfilePath = [Environment]::GetFolderPath('UserProfile')
$roaming = [Environment]::GetFolderPath('ApplicationData')
if ($env:USERPROFILE) { $userProfilePath = $env:USERPROFILE }
if ($env:APPDATA) { $roaming = $env:APPDATA }
if (-not $roaming) { $roaming = Join-Path $userProfilePath 'AppData/Roaming' }
$extensionTools = Join-Path $roaming 'Code/User/globalStorage/pleiades.java-extension-pack-jdk'

function Find-Executable([string[]]$Candidates, [string]$Tool) {
    foreach ($candidate in $Candidates) {
        if ([string]::IsNullOrWhiteSpace($candidate)) { continue }
        $command = Get-Command -Name $candidate -CommandType Application -ErrorAction SilentlyContinue |
            Select-Object -First 1
        if ($command -and (Test-Path -LiteralPath $command.Path -PathType Leaf)) {
            return [string]$command.Path
        }
    }
    throw "$Tool executable was not found. Check PATH or supply its explicit executable path."
}

function Find-Java21 {
    $candidates = @()
    if ($env:JAVA_HOME) { $candidates += Join-Path $env:JAVA_HOME 'bin/java.exe' }
    $candidates += 'java.exe'
    $candidates += Join-Path $extensionTools 'java/21/bin/java.exe'
    $candidates += @(Get-ChildItem (Join-Path $userProfilePath '.gradle/jdks') -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'bin/java.exe' })
    foreach ($candidate in $candidates) {
        try { $path = Find-Executable @($candidate) 'Java' }
        catch { continue }
        # java reports its version on stderr even when it succeeds.
        $version = cmd.exe /d /c ('""{0}" -version 2>&1"' -f $path)
        if ($LASTEXITCODE -eq 0 -and ($version -join ' ') -match '\bversion "21(?:[.+-]|")') {
            return $path
        }
    }
    throw 'Java 21 was not found. Set JAVA_HOME to a JDK 21 installation.'
}

function Find-Maven {
    if ($MavenPath) {
        if ([IO.Path]::GetFileName($MavenPath) -eq 'mvn') {
            return Find-Executable @("$MavenPath.cmd") 'Maven'
        }
        return Find-Executable @($MavenPath) 'Maven'
    }
    $candidates = @('mvn.cmd', (Join-Path $extensionTools 'maven/latest/bin/mvn.cmd'))
    $candidates += @(Get-ChildItem (Join-Path $userProfilePath '.m2/wrapper/dists') -Recurse -Filter 'mvn.cmd' -File -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | ForEach-Object FullName)
    return Find-Executable $candidates 'Maven'
}

function Test-BootJar([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    try {
        $archive = [IO.Compression.ZipFile]::OpenRead($Path)
        try {
            return $null -ne $archive.GetEntry('org/springframework/boot/loader/launch/JarLauncher.class')
        } finally { $archive.Dispose() }
    } catch [IO.InvalidDataException] { return $false }
}

function Read-Secret([string]$Prompt) {
    $secure = Read-Host $Prompt -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer); $secure.Dispose() }
}

function Invoke-Database([string]$Sql) {
    $savedPgPassword = $env:PGPASSWORD
    try {
        $env:PGPASSWORD = $env:DB_PASSWORD
        $result = & $script:psql -X -w -h $dbHost -p $dbPort -U $env:DB_USER -d diladrive_v2 -At -v ON_ERROR_STOP=1 -c $Sql
        if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL preflight failed. Check the role, password, database and permissions.' }
        $result
    } finally {
        $env:PGPASSWORD = $savedPgPassword
    }
}

Push-Location $root
try {
    $java = Find-Java21
    $env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $java)
    $psqlCandidates = if ($PsqlPath) { @($PsqlPath) } else {
        @('psql.exe', (Join-Path $env:ProgramFiles 'PostgreSQL/18/bin/psql.exe'))
    }
    $script:psql = Find-Executable $psqlCandidates 'PostgreSQL client'
    if (-not $env:DB_URL) { $env:DB_URL = 'jdbc:postgresql://localhost:5432/diladrive_v2' }
    if ($env:DB_URL -notmatch '^jdbc:postgresql://(localhost|127\.0\.0\.1|\[::1\])(?::([0-9]{1,5}))?/diladrive_v2$') {
        throw 'This startup script requires a loopback JDBC URL for diladrive_v2 without query parameters.'
    }
    $dbHost = $Matches[1].Trim('[', ']')
    $dbPort = if ($Matches[2]) { [int]$Matches[2] } else { 5432 }
    if ($dbPort -lt 1 -or $dbPort -gt 65535) { throw 'The PostgreSQL port is out of range.' }
    if (-not $env:DB_USER) { $env:DB_USER = 'diladrive_v2_owner' }
    if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 8080) {
        throw 'Port 8080 is already in use. The running process was left alone.'
    }
    if (-not $env:DB_PASSWORD) { $env:DB_PASSWORD = Read-Secret "PostgreSQL password for $env:DB_USER" }
    if (-not $env:DB_PASSWORD) { throw 'DB_PASSWORD is required.' }

    $identity = Invoke-Database "SELECT current_database() || '|' || current_user;"
    if ($identity -cne "diladrive_v2|$($env:DB_USER)") { throw 'The authenticated database or role did not match the startup settings.' }
    $history = Invoke-Database "SELECT to_regclass('public.flyway_schema_history') IS NOT NULL;"
    $objects = @(Invoke-Database @'
SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f','S')
ORDER BY c.relname;
'@)
    if ($history -ne 't' -and $objects.Count -gt 0) {
        throw 'The public schema contains objects without Flyway history. Inspect the schema before startup.'
    }
    if ($history -eq 't') {
        $failed = Invoke-Database 'SELECT count(*) FROM public.flyway_schema_history WHERE NOT success;'
        if ($failed -ne '0') { throw 'Flyway history contains a failed migration. Inspect it before starting.' }
    }
    $extension = Invoke-Database "SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname='btree_gist') OR has_database_privilege(current_database(), 'CREATE');"
    if ($extension -ne 't') { throw 'Ask a PostgreSQL administrator to provision btree_gist or grant database CREATE to the approved role.' }
    if ($history -ne 't' -and (Invoke-Database "SELECT has_schema_privilege('public', 'USAGE') AND has_schema_privilege('public', 'CREATE');") -ne 't') {
        throw 'The configured role needs USAGE and CREATE on public before Flyway can initialize it.'
    }

    if (-not $env:DILADRIVE_BUFFER_MINUTES) {
        $env:DILADRIVE_BUFFER_MINUTES = '5'
    }
    $buffer = 0
    if (-not [int]::TryParse($env:DILADRIVE_BUFFER_MINUTES, [ref]$buffer) -or $buffer -lt 0) {
        throw 'DILADRIVE_BUFFER_MINUTES must be a nonnegative integer.'
    }

    $hasAdmin = $objects -contains 'account'
    if ($hasAdmin) {
        $hasAdmin = (Invoke-Database "SELECT EXISTS (SELECT 1 FROM public.account WHERE role='SUPER_ADMIN' AND status='ACTIVE');") -eq 't'
    }
    if (-not $hasAdmin) {
        if (-not $env:DILADRIVE_SUPER_ADMIN_EMAIL) { $env:DILADRIVE_SUPER_ADMIN_EMAIL = Read-Host 'Initial Super Admin email' }
        if (-not $env:DILADRIVE_SUPER_ADMIN_PASSWORD) { $env:DILADRIVE_SUPER_ADMIN_PASSWORD = Read-Secret 'Initial Super Admin password' }
        if ($env:DILADRIVE_SUPER_ADMIN_EMAIL.Trim() -notmatch '^\S+@\S+$' -or $env:DILADRIVE_SUPER_ADMIN_EMAIL.Trim().Length -gt 255) {
            throw 'A valid initial Super Admin email is required.'
        }
        $password = $env:DILADRIVE_SUPER_ADMIN_PASSWORD
        if ([string]::IsNullOrWhiteSpace($password) -or $password.Length -lt 12 -or
                $password.Contains([char]0) -or [Text.Encoding]::UTF8.GetByteCount($password) -gt 72) {
            throw 'The initial Super Admin password must have at least 12 characters and at most 72 UTF-8 bytes.'
        }
    }
    if (-not $env:DILADRIVE_JWT_SECRET_BASE64) {
        $key = New-Object byte[] 32
        $random = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $random.GetBytes($key); $env:DILADRIVE_JWT_SECRET_BASE64 = [Convert]::ToBase64String($key) }
        finally { $random.Dispose(); [Array]::Clear($key, 0, $key.Length) }
        Write-Host 'Generated a JWT signing key for this development run.'
    } else {
        try { $keyLength = [Convert]::FromBase64String($env:DILADRIVE_JWT_SECRET_BASE64).Length }
        catch { throw 'DILADRIVE_JWT_SECRET_BASE64 must be valid Base64.' }
        if ($keyLength -lt 32) { throw 'The JWT signing key must be at least 32 decoded bytes.' }
    }

    $jar = Join-Path $root 'backend/target/diladrive-api-2.0.0.jar'
    $buildStamp = Join-Path $root 'backend/target/.local-build'
    $stale = -not (Test-BootJar $jar)
    if (-not $stale) {
        $builtAt = (Get-Item -LiteralPath $jar).LastWriteTimeUtc
        if (Test-Path -LiteralPath $buildStamp) {
            $builtAt = (Get-Item -LiteralPath $buildStamp).LastWriteTimeUtc
        }
        $stale = [bool](Get-ChildItem backend/src/main,backend/pom.xml -File -Recurse |
            Where-Object LastWriteTimeUtc -gt $builtAt | Select-Object -First 1)
    }
    if ($Build -or $stale) {
        $maven = Find-Maven
        & $maven -B -f backend/pom.xml '-DskipTests' package
        if ($LASTEXITCODE -ne 0) { throw 'Backend build failed.' }
        if (-not (Test-BootJar $jar)) { throw 'The build did not produce an executable Spring Boot JAR.' }
        Set-Content -LiteralPath $buildStamp -Value '' -Encoding ASCII
    }
    if ($env:GEOAPIFY_API_KEY -and [string]::IsNullOrWhiteSpace($env:GEOAPIFY_AIRPORT_ZONES)) {
        # Passenger terminal feature bounds for KLIA T1, KLIA T2 and Subang Skypark Terminal 3.
        $env:GEOAPIFY_AIRPORT_ZONES = '2.7500745,101.7019752,2.7559272,101.7089408;2.7416835,101.685183,2.7439603,101.6875649;3.131961,101.5520139,3.1340108,101.5545029'
    }
    # Firebase push: enabled only when a service account key exists outside the repository.
    # Default location: %USERPROFILE%\.diladrive\firebase-admin.json. The key is never read or printed here.
    $env:DILADRIVE_FCM_ENABLED = 'false'
    if (-not $NoPush) {
        if (-not $env:DILADRIVE_FIREBASE_CREDENTIALS) {
            $defaultKey = Join-Path $userProfilePath '.diladrive/firebase-admin.json'
            if ($env:GOOGLE_APPLICATION_CREDENTIALS) { $env:DILADRIVE_FIREBASE_CREDENTIALS = $env:GOOGLE_APPLICATION_CREDENTIALS }
            elseif (Test-Path -LiteralPath $defaultKey -PathType Leaf) { $env:DILADRIVE_FIREBASE_CREDENTIALS = $defaultKey }
        }
        if ($env:DILADRIVE_FIREBASE_CREDENTIALS) {
            $keyPath = [IO.Path]::GetFullPath($env:DILADRIVE_FIREBASE_CREDENTIALS)
            $repoPath = [IO.Path]::GetFullPath($root).TrimEnd([char[]]'\/') + [IO.Path]::DirectorySeparatorChar
            if ($keyPath.StartsWith($repoPath, [StringComparison]::OrdinalIgnoreCase)) {
                throw 'Keep the Firebase service account key outside the repository.'
            }
            if (-not (Test-Path -LiteralPath $keyPath -PathType Leaf)) { throw 'The Firebase service account key file was not found.' }
            $env:DILADRIVE_FIREBASE_CREDENTIALS = $keyPath
            if (-not $env:FIREBASE_PROJECT_ID) { $env:FIREBASE_PROJECT_ID = 'diladrive-c2808' }
            $env:DILADRIVE_FCM_ENABLED = 'true'
            Write-Host "Firebase push requested for project $env:FIREBASE_PROJECT_ID. Check the 'Push delivery configured' log line."
        } else {
            Write-Host 'Firebase push disabled: no service account key found. The notification inbox still works.'
        }
    }
    Write-Host "Starting DilaDrive V2 on http://localhost:8080 using $identity"
    & $java -jar $jar --spring.profiles.active=local --server.address=localhost --server.port=8080
    if ($LASTEXITCODE -ne 0) { throw "Spring Boot exited with code $LASTEXITCODE." }
} finally {
    foreach ($name in $variables) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
    Pop-Location
}
