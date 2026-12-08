[CmdletBinding()]
param(
    [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
)

$ErrorActionPreference = 'Stop'
$api = 'http://127.0.0.1:8080/api'
$expiry = '2028-12-31'
$fleet = @(
    @{ Number = '01'; Plate = 'DEMO001'; Category = 'Sedan'; Brand = 'Perodua'; Model = 'Bezza'; Seats = 4; Luggage = 6 }
    @{ Number = '02'; Plate = 'DEMO002'; Category = 'MPV'; Brand = 'Toyota'; Model = 'Vellfire'; Seats = 5; Luggage = 12 }
    @{ Number = '03'; Plate = 'DEMO003'; Category = '10-seater Van'; Brand = 'Toyota'; Model = 'Hiace'; Seats = 8; Luggage = 12 }
    @{ Number = '04'; Plate = 'DEMO004'; Category = '18-seater Van'; Brand = 'Toyota'; Model = 'Coaster'; Seats = 15; Luggage = 24 }
)

function Get-BackendProcessId {
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort 8080 -ErrorAction SilentlyContinue |
        Where-Object LocalAddress -in @('127.0.0.1', '::1'))
    $processIds = @($listeners.OwningProcess | Sort-Object -Unique)
    if ($processIds.Count -ne 1 -or (Get-Process -Id $processIds[0]).ProcessName -ne 'java') {
        throw 'Start the local DilaDrive Java backend on loopback port 8080 first.'
    }
    $processIds[0]
}

function Confirm-DevelopmentDatabase([int]$BackendProcessId) {
    $sockets = @(Get-NetTCPConnection -OwningProcess $BackendProcessId -State Established -ErrorAction SilentlyContinue |
        Where-Object { $_.RemotePort -eq 5432 -and $_.RemoteAddress -in @('127.0.0.1', '::1') })
    $ports = @($sockets.LocalPort | Sort-Object -Unique)
    if (!$ports.Count) { throw 'No loopback PostgreSQL connections found for the backend on port 8080.' }
    $sql = @"
BEGIN READ ONLY;
SELECT client_port || '|' || datname || '|' || usename
FROM pg_stat_activity
WHERE client_addr IN ('127.0.0.1','::1') AND client_port IN ($($ports -join ','))
ORDER BY client_port;
WITH demo AS (
    SELECT 'driver' || suffix || '@example.com' AS email,
           'FYP-IC-' || suffix AS ic, 'FYP-LIC-' || suffix AS licence
    FROM unnest(ARRAY['01','02','03','04']) AS suffix
)
SELECT 'demo-identifier-conflict' WHERE EXISTS (
    SELECT 1 FROM driver d JOIN account a ON a.id = d.account_id
    JOIN demo r ON lower(a.email) = r.email OR d.ic_number = r.ic OR d.licence_number = r.licence
    WHERE lower(a.email) <> r.email OR d.ic_number <> r.ic OR d.licence_number <> r.licence
);
ROLLBACK;
"@
    Write-Host 'Confirming the live backend datasource. Enter the local PostgreSQL owner password when prompted.'
    $actual = @(& $PsqlPath -X -W -q -h 127.0.0.1 -p 5432 -U diladrive_v2_owner -d diladrive_v2 -At -v ON_ERROR_STOP=1 -c $sql)
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL datasource verification failed.' }
    if ($actual -contains 'demo-identifier-conflict') {
        throw 'A demonstration email, identity reference or licence already belongs to a different Driver record.'
    }
    $expected = @($ports | ForEach-Object { "$_|diladrive_v2|diladrive_v2_owner" })
    if ($actual.Count -ne $expected.Count -or (Compare-Object $expected $actual)) {
        throw 'The backend connections could not all be verified against the development database and owner role.'
    }
    Write-Host 'Verified live backend connections to diladrive_v2 as diladrive_v2_owner.'
}

function Invoke-Json([string]$Path, [string]$Method = 'GET', $Body) {
    $options = @{ Uri = "$api$Path"; Method = $Method; TimeoutSec = 20; ErrorAction = 'Stop' }
    if ($accessToken) { $options.Headers = @{ Authorization = "Bearer $accessToken" } }
    if ($PSBoundParameters.ContainsKey('Body')) {
        $options.ContentType = 'application/json'
        $options.Body = ConvertTo-Json -InputObject $Body -Depth 8 -Compress
    }
    try {
        $response = Invoke-RestMethod @options
        foreach ($item in $response) { $item }
    } catch {
        if ($_.Exception.Response) { throw "$Method $($Path.Split('?')[0]) returned HTTP $([int]$_.Exception.Response.StatusCode)." }
        throw "$Method $($Path.Split('?')[0]) failed before a response was received."
    }
}

function Get-AllRecords([string]$Path) {
    $separator = if ($Path.Contains('?')) { '&' } else { '?' }
    $page = 0
    do {
        $response = Invoke-Json "$Path${separator}page=$page&size=100"
        foreach ($item in $response.items) { $item }
        $page++
    } while ($page * 100 -lt $response.total)
}

function New-FixtureImage([string]$Label) {
    $bitmap = [Drawing.Bitmap]::new(980, 250)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $font = [Drawing.Font]::new('Arial', 18, [Drawing.FontStyle]::Bold)
    $stream = [IO.MemoryStream]::new()
    try {
        $graphics.Clear([Drawing.Color]::White)
        $graphics.DrawString("DILADRIVE FYP TEST DOCUMENT $([char]0x2014) NOT VALID FOR OFFICIAL USE",
            $font, [Drawing.Brushes]::DarkRed, [single]24, [single]36)
        $graphics.DrawString($Label, $font, [Drawing.Brushes]::Black, [single]24, [single]108)
        $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
        return ,($stream.ToArray())
    } finally {
        $stream.Dispose()
        $font.Dispose()
        $graphics.Dispose()
        $bitmap.Dispose()
    }
}

function Send-FixtureMultipart([string]$Path, [string]$PartName, $Payload, [hashtable]$Files) {
    $form = [Net.Http.MultipartFormDataContent]::new()
    try {
        $json = ConvertTo-Json -InputObject $Payload -Depth 8 -Compress
        $form.Add([Net.Http.StringContent]::new($json, [Text.Encoding]::UTF8, 'application/json'), $PartName)
        foreach ($part in $Files.Keys) {
            $image = [Net.Http.ByteArrayContent]::new((New-FixtureImage $Files[$part]))
            $image.Headers.ContentType = [Net.Http.Headers.MediaTypeHeaderValue]::new('image/png')
            $form.Add($image, $part, "$part.png")
        }
        try {
            $response = $client.PostAsync("$api$Path", $form).GetAwaiter().GetResult()
        } catch {
            throw "POST $Path failed before a response was received. Rerun to verify persisted records."
        }
        try {
            if (!$response.IsSuccessStatusCode) { throw "POST $Path returned HTTP $([int]$response.StatusCode)." }
            $response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
        } finally {
            $response.Dispose()
        }
    } finally {
        $form.Dispose()
    }
}

function Assert-Driver($Row, $Entry) {
    if ($Row.role -ne 'DRIVER' -or $Row.status -ne 'ACTIVE' -or $Row.fullName -cne $Entry.Name) {
        throw "Unexpected account matches $($Entry.Email). No existing accounts were edited."
    }
    $detail = Invoke-Json "/accounts/$($Row.id)"
    if ($detail.driver.licenceNumber -cne $Entry.Licence -or $detail.driver.licenceExpiryDate -ne $expiry) {
        throw "Unexpected Driver profile matches $($Entry.Email)."
    }
}

function Assert-Vehicle($Row, $Entry) {
    if (!$Entry.DriverId -or $Row.driver.id -ne $Entry.DriverId -or
        $Row.category.id -ne $Entry.CategoryId -or $Row.brand -cne $Entry.Brand -or $Row.model -cne $Entry.Model -or
        $Row.passengerCapacity -ne $Entry.Seats -or $Row.luggageCapacity -ne $Entry.Luggage -or
        $Row.status -ne 'ACTIVE' -or $Row.roadtaxExpiryDate -ne $expiry) {
        throw "Unexpected vehicle matches $($Entry.Plate). No existing vehicles were edited."
    }
}

Add-Type -AssemblyName System.Net.Http,System.Drawing
if ((Get-Date).ToString('yyyy-MM-dd') -ge $expiry) { throw 'The demonstration expiry date must be in the future.' }
try {
    $backendProcessId = Get-BackendProcessId
} catch {
    Write-Host 'DilaDrive backend is unavailable on loopback port 8080.' -ForegroundColor Yellow
    Write-Host 'From the project root, start .\scripts\start-backend.ps1 in a separate PowerShell terminal.'
    Write-Host 'Wait for Started App, leave that terminal open, then rerun this script.'
    exit 1
}
Confirm-DevelopmentDatabase $backendProcessId
$accessToken = $null
$client = $null
$demoPassword = $null
$stage = 'Admin login'
foreach ($entry in $fleet) {
    $entry.Email = "driver$($entry.Number)@example.com"
    $entry.Name = "Demo Driver $($entry.Number)"
    $entry.Licence = "FYP-LIC-$($entry.Number)"
    $entry.DriverResult = 'Not checked'
    $entry.VehicleResult = 'Not checked'
}
try {
    $email = Read-Host 'Existing DilaDrive Admin email'
    $adminSecret = Read-Host 'Admin password' -AsSecureString
    try {
        $login = Invoke-Json '/auth/login' POST @{
            email = $email.Trim()
            password = [Net.NetworkCredential]::new('', $adminSecret).Password
        }
    } finally {
        $adminSecret.Dispose()
        Remove-Variable email -ErrorAction SilentlyContinue
    }
    $accessToken = $login.accessToken
    Remove-Variable login
    if (!$accessToken) { throw 'Admin login returned no session.' }
    $profile = Invoke-Json '/accounts/me'
    if ($profile.account.role -notin @('ADMIN', 'SUPER_ADMIN') -or $profile.account.status -ne 'ACTIVE') {
        throw 'An active Admin or Super Admin account is required.'
    }
    $client = [Net.Http.HttpClient]::new([Net.Http.HttpClientHandler]@{ AllowAutoRedirect = $false; UseProxy = $false })
    $client.Timeout = [TimeSpan]::FromSeconds(30)
    $client.DefaultRequestHeaders.Authorization = [Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $accessToken)

    $stage = 'Fleet preflight'
    $categories = @(Invoke-Json '/vehicle-categories')
    $vehicles = @(Get-AllRecords '/vehicles')
    foreach ($entry in $fleet) {
        $matchedCategories = @($categories | Where-Object name -ceq $entry.Category)
        if ($matchedCategories.Count -ne 1 -or $matchedCategories[0].maxPassengers -ne $entry.Seats) {
            throw "Unexpected category configuration for $($entry.Category)."
        }
        $entry.CategoryId = $matchedCategories[0].id
        $search = [Uri]::EscapeDataString($entry.Email)
        $matches = @(Get-AllRecords "/accounts?search=$search" | Where-Object email -eq $entry.Email)
        if ($matches.Count -gt 1) { throw "Duplicate email $($entry.Email)." }
        if ($matches.Count -eq 1) {
            Assert-Driver $matches[0] $entry
            $entry.DriverId = $matches[0].id
            $entry.DriverResult = 'Existing'
            if ($vehicles | Where-Object { $_.driver.id -eq $entry.DriverId -and $_.registrationNumber -ne $entry.Plate }) {
                throw "Driver $($entry.Number) already has a different vehicle."
            }
        } else { $entry.DriverResult = 'Missing' }
        $plateMatches = @($vehicles | Where-Object registrationNumber -eq $entry.Plate)
        if ($plateMatches.Count -gt 1) { throw "Duplicate plate $($entry.Plate)." }
        if ($plateMatches.Count -eq 1) {
            Assert-Vehicle $plateMatches[0] $entry
            $entry.VehicleId = $plateMatches[0].id
            $entry.VehicleResult = 'Existing'
        } else { $entry.VehicleResult = 'Missing' }
    }

    if ($fleet | Where-Object DriverResult -eq 'Missing') {
        $stage = 'Demo password'
        $demoSecret = Read-Host 'Password for the new demonstration Drivers only' -AsSecureString
        try {
            $demoPassword = [Net.NetworkCredential]::new('', $demoSecret).Password
        } finally {
            $demoSecret.Dispose()
        }
        if ([string]::IsNullOrWhiteSpace($demoPassword) -or $demoPassword.Length -lt 12 -or
            [Text.Encoding]::UTF8.GetByteCount($demoPassword) -gt 72 -or $demoPassword.IndexOf([char]0) -ge 0) {
            throw 'Use a nonblank password of at least 12 characters and at most 72 UTF-8 bytes, without null characters.'
        }
    }

    foreach ($entry in $fleet) {
        if ((Get-BackendProcessId) -ne $backendProcessId) { throw 'The backend restarted. Rerun datasource verification.' }
        if ($entry.DriverResult -eq 'Missing') {
            $stage = "POST Driver $($entry.Number)"
            $entry.DriverResult = 'Unverified write'
            $row = Send-FixtureMultipart '/accounts' 'account' @{
                identity = @{ email = $entry.Email; fullName = $entry.Name; password = $demoPassword }
                role = 'DRIVER'
                driver = @{ icNumber = "FYP-IC-$($entry.Number)"; licenceNumber = $entry.Licence; licenceExpiryDate = $expiry }
            } @{ icImage = "FYP driver identity fixture $($entry.Number)"; licenceImage = "FYP driving licence fixture $($entry.Number)" }
            Assert-Driver $row $entry
            $entry.DriverId = $row.id
            $entry.DriverResult = 'Created'
        }
        if ((Get-BackendProcessId) -ne $backendProcessId) { throw 'The backend restarted. Rerun datasource verification.' }
        if ($entry.VehicleResult -eq 'Missing') {
            $stage = "POST Vehicle $($entry.Plate)"
            $entry.VehicleResult = 'Unverified write'
            $row = Send-FixtureMultipart '/vehicles' 'vehicle' @{
                driverId = $entry.DriverId; categoryId = $entry.CategoryId; registrationNumber = $entry.Plate
                brand = $entry.Brand; model = $entry.Model; passengerCapacity = $entry.Seats
                luggageCapacity = $entry.Luggage; roadtaxExpiryDate = $expiry; status = 'ACTIVE'
            } @{ roadtaxImage = "FYP road tax fixture $($entry.Plate)" }
            Assert-Vehicle $row $entry
            $entry.VehicleId = $row.id
            $entry.VehicleResult = 'Created'
        }
    }
    foreach ($entry in $fleet) {
        $stage = "API reread $($entry.Plate)"
        Assert-Driver (Invoke-Json "/accounts/$($entry.DriverId)").account $entry
        $row = Invoke-Json "/vehicles/$($entry.VehicleId)"
        if ($row.registrationNumber -cne $entry.Plate) { throw 'Vehicle registration changed during verification.' }
        Assert-Vehicle $row $entry
        $entry.Verified = 'Yes'
    }
} catch {
    throw "$stage failed. $($_.Exception.Message) See the fleet summary, then rerun to check incomplete writes."
} finally {
    $demoPassword = $null
    if ($client) { $client.Dispose() }
    if ($accessToken) {
        try { Invoke-Json '/auth/logout' POST @{} | Out-Null } catch { Write-Warning 'Session logout could not be confirmed.' }
        $accessToken = $null
    }
    $fleet | ForEach-Object { [pscustomobject]@{
        Plate = $_.Plate; Category = $_.Category; Driver = $_.DriverResult
        Vehicle = $_.VehicleResult; Verified = $_.Verified
    } } | Format-Table -AutoSize | Out-Host
}
