[CmdletBinding()]
param(
    [ValidateSet('Routing', 'Pricing', 'ApplyFypPricing')]
    [string]$Mode = 'Routing'
)

$ErrorActionPreference = 'Stop'
$api = 'http://127.0.0.1:8080/api'

function Invoke-VerifiedRequest {
    param([string]$Path, [string]$Method = 'GET', $Data)
    $request = @{
        Uri = "$api$Path"
        Method = $Method
        Headers = @{ Authorization = "Bearer $script:accessToken" }
        TimeoutSec = 15
        ErrorAction = 'Stop'
    }
    if ($PSBoundParameters.ContainsKey('Data')) {
        $request.ContentType = 'application/json'
        $request.Body = $Data | ConvertTo-Json -Depth 8 -Compress
    }
    try {
        $response = Invoke-RestMethod @request
    } catch {
        $status = $_.Exception.Response
        if ($status) { throw "$Method $($Path.Split('?')[0]) returned HTTP $([int]$status.StatusCode)." }
        throw "Cannot reach DilaDrive at $api."
    }
    # Windows PowerShell can emit a JSON array as one pipeline item.
    foreach ($item in $response) {
        $item
    }
}

function Resolve-Place([string]$Address) {
    $encoded = [Uri]::EscapeDataString($Address)
    $results = @(Invoke-VerifiedRequest "/locations/geocode?text=$encoded")
    if (!$results.Count) { throw "No geocode result for $Address." }
    $results[0]
}

$email = Read-Host "Existing DilaDrive account email for $Mode"
$secret = Read-Host 'DilaDrive account password' -AsSecureString
$accessToken = $null
try {
    $loginBody = @{
        email = $email.Trim()
        password = [Net.NetworkCredential]::new('', $secret).Password
    } | ConvertTo-Json -Compress
    try {
        $login = Invoke-RestMethod -Method Post -Uri "$api/auth/login" -ContentType 'application/json' -Body $loginBody -TimeoutSec 15
    } catch {
        throw 'DilaDrive login failed. Confirm you can sign in to the app with this account.'
    } finally {
        Remove-Variable loginBody, email -ErrorAction SilentlyContinue
        $secret.Dispose()
    }
    $accessToken = $login.accessToken
    Remove-Variable login
    if (!$accessToken) { throw 'Login did not return an access token.' }
    $profile = Invoke-VerifiedRequest '/accounts/me'

    if ($Mode -in @('Pricing', 'ApplyFypPricing')) {
        if ($profile.account.role -notin @('ADMIN', 'SUPER_ADMIN')) {
            throw 'Use an authorized Admin or Super Admin account for Pricing.'
        }
        $categories = @(Invoke-VerifiedRequest '/vehicle-categories')
        if (!$categories.Count) { throw 'DilaDrive returned no vehicle categories.' }
        $categories | Select-Object name,maxPassengers,ratePerKm | Format-Table -AutoSize | Out-Host
        if ($Mode -eq 'Pricing') { return }

        # Temporary development acceptance data. Category IDs come from the live API.
        $approved = [ordered]@{
            'Sedan'         = @{ Seats = 4;  Rate = 2.00d }
            'MPV'           = @{ Seats = 5;  Rate = 2.50d }
            '10-seater Van' = @{ Seats = 8;  Rate = 3.50d }
            '14-seater Van' = @{ Seats = 11; Rate = 4.50d }
            '18-seater Van' = @{ Seats = 15; Rate = 5.50d }
        }
        if ($categories.Count -ne $approved.Count) { throw 'Unexpected category count. No rates changed.' }
        foreach ($category in $categories) {
            $target = $approved[$category.name]
            $id = [guid]::Empty
            if (!$target -or $category.maxPassengers -ne $target.Seats -or
                ![guid]::TryParse($category.id, [ref]$id) -or $id -eq [guid]::Empty -or
                ($null -ne $category.ratePerKm -and [decimal]$category.ratePerKm -ne $target.Rate)) {
                throw 'Unexpected category or existing pricing. No rates changed.'
            }
        }
        if (@($categories.name | Sort-Object -Unique).Count -ne $approved.Count -or
            @($categories.id | Sort-Object -Unique).Count -ne $approved.Count) {
            throw 'Duplicate category names or IDs. No rates changed.'
        }
        $database = Read-Host 'Check the running Spring startup log for database and role. Type diladrive_v2 to confirm the development database'
        if ($database -cne 'diladrive_v2') { throw 'Development datasource not confirmed. No rates changed.' }
        try {
            foreach ($category in $categories) {
                if ($null -eq $category.ratePerKm) {
                    $rate = $approved[$category.name].Rate
                    Invoke-VerifiedRequest "/vehicle-categories/$($category.id)/pricing" PUT @{ ratePerKm = $rate } | Out-Null
                    Write-Host "Saved $($category.name)"
                }
            }
        } finally {
            $updated = @(Invoke-VerifiedRequest '/vehicle-categories')
            $updated | Select-Object name,maxPassengers,ratePerKm | Format-Table -AutoSize | Out-Host
        }
        foreach ($category in $categories) {
            $persisted = @($updated | Where-Object id -eq $category.id)
            if ($persisted.Count -ne 1 -or $null -eq $persisted[0].ratePerKm -or
                [decimal]$persisted[0].ratePerKm -ne $approved[$category.name].Rate) {
                throw 'Persisted pricing differs from approval. Check the displayed rates before retrying.'
            }
        }
        Write-Host 'All five approved temporary FYP rates verified through the API.'
        return
    }
    if ($profile.account.role -ne 'CUSTOMER' -or $profile.customer.verificationStatus -ne 'VERIFIED') {
        throw 'Use an existing verified Customer account for Routing.'
    }

    $suggestions = @(Invoke-VerifiedRequest '/locations/autocomplete?text=KL%20Sentral')
    if (!$suggestions.Count) { throw 'No autocomplete results returned for KL Sentral.' }
    "Autocomplete: $($suggestions[0].address)"
    $pairs = @(
        @{ From = 'KL Sentral, Kuala Lumpur'; To = 'KLIA Terminal 1 Main Building, Sepang' },
        @{ From = 'KLIA Terminal 1 Main Building, Sepang'; To = 'Putrajaya, Malaysia' },
        @{ From = 'Shah Alam, Selangor'; To = 'Skypark Terminal, Sultan Abdul Aziz Shah Airport, Subang' },
        @{ From = 'Petaling Jaya, Selangor'; To = 'Kuala Lumpur, Malaysia' },
        @{ From = 'Seri Kembangan, Selangor'; To = 'KLIA Terminal 1 Main Building, Sepang' },
        @{ From = 'KL Sentral, Kuala Lumpur'; To = 'KLIA Terminal 2, Sepang' }
    )
    $places = @{}
    $airportMismatches = 0
    foreach ($pair in $pairs) {
        foreach ($address in @($pair.From, $pair.To)) {
            if (!$places.ContainsKey($address)) {
                Start-Sleep -Milliseconds 350
                $places[$address] = Resolve-Place $address
                [pscustomobject]@{
                    Query = $address
                    MatchedAddress = $places[$address].address
                    Latitude = $places[$address].latitude
                    Longitude = $places[$address].longitude
                } | ConvertTo-Json -Compress
            }
        }
        $pickup = $places[$pair.From]
        $dropoff = $places[$pair.To]
        if ($pair.From -eq 'KL Sentral, Kuala Lumpur' -and $pair.To -eq 'KLIA Terminal 1 Main Building, Sepang') {
            Start-Sleep -Milliseconds 350
            $reverse = Invoke-VerifiedRequest '/locations/reverse' POST @{
                latitude = $pickup.latitude
                longitude = $pickup.longitude
            }
            "Reverse geocode: $($reverse.address)"
        }
        Start-Sleep -Milliseconds 350
        $route = Invoke-VerifiedRequest '/locations/route' POST @{
            pickup = @{ latitude = $pickup.latitude; longitude = $pickup.longitude }
            dropoff = @{ latitude = $dropoff.latitude; longitude = $dropoff.longitude }
        }
        $pointCount = 0
        foreach ($segment in $route.geometry) { $pointCount += $segment.Count }
        if ($route.distanceKm -le 0 -or $route.durationMillis -le 0 -or $pointCount -lt 2) {
            throw 'DilaDrive returned an incomplete routing result.'
        }
        $expectedAirport = $pair.From -match 'KLIA|Skypark' -or $pair.To -match 'KLIA|Skypark'
        if ($route.airportRelated -ne $expectedAirport) { $airportMismatches++ }
        [pscustomobject]@{
            Pickup = $pickup.address
            Dropoff = $dropoff.address
            RoadKm = $route.distanceKm
            DurationSeconds = $route.durationMillis / 1000
            GeometryPoints = $pointCount
            AirportRelated = $route.airportRelated
            ExpectedAirportRelated = $expectedAirport
        } | ConvertTo-Json -Compress
    }
    if ($airportMismatches) { throw "Airport classification differed from expectations for $airportMismatches route(s)." }
} finally {
    if ($accessToken) {
        try {
            Invoke-VerifiedRequest '/auth/logout' POST @{} | Out-Null
        } catch {
            Write-Warning 'Server logout could not be confirmed.'
        }
        Remove-Variable accessToken
    }
}
