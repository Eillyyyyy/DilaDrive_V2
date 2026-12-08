[CmdletBinding()]
param([string]$PickupAt)

$ErrorActionPreference = 'Stop'
$api = 'http://127.0.0.1:8080/api'
$token = $null
$fleet = @(
    @{ Name = 'Sedan';         Plate = 'DEMO001'; Seats = 4;  Bags = 6;  Rate = 2.00d }
    @{ Name = 'MPV';           Plate = 'DEMO002'; Seats = 5;  Bags = 12; Rate = 2.50d }
    @{ Name = '10-seater Van'; Plate = 'DEMO003'; Seats = 8;  Bags = 12; Rate = 3.50d }
    @{ Name = '14-seater Van'; Plate = 'MVX1728'; Seats = 11; Bags = 16; Rate = 4.50d }
    @{ Name = '18-seater Van'; Plate = 'DEMO004'; Seats = 15; Bags = 24; Rate = 5.50d }
)

function Invoke-AuditApi([string]$Path, [string]$Method = 'GET', $Body) {
    $request = @{ Uri = "$api$Path"; Method = $Method; TimeoutSec = 20; MaximumRedirection = 0 }
    if ($token) { $request.Headers = @{ Authorization = "Bearer $token" } }
    if ($PSBoundParameters.ContainsKey('Body')) {
        $request.ContentType = 'application/json'
        $request.Body = ConvertTo-Json -InputObject $Body -Depth 6 -Compress
    }
    $response = Invoke-RestMethod @request
    foreach ($item in $response) { $item }
}

function Connect-AuditAccount([string]$Role) {
    $email = Read-Host "Existing $Role email"
    $secret = Read-Host "$Role password" -AsSecureString
    try {
        $login = Invoke-AuditApi '/auth/login' POST @{
            email = $email.Trim()
            password = [Net.NetworkCredential]::new('', $secret).Password
        }
    } catch {
        $response = $_.Exception.Response
        if (!$response) {
            throw "$Role login could not connect to $api. Check that Spring Boot has started."
        }
        $status = [int]$response.StatusCode
        if ($status -in 401,403) {
            throw "$Role login was rejected (HTTP $status). Check the email and password for an active account."
        }
        throw "$Role login failed (HTTP $status). Check the backend startup terminal for the matching request."
    } finally {
        $secret.Dispose()
    }
    if (!$login.accessToken) { throw "$Role login returned no session token." }
    $script:token = $login.accessToken
}

function Disconnect-AuditAccount {
    if (!$token) { return }
    try { Invoke-AuditApi '/auth/logout' POST @{} | Out-Null }
    catch { Write-Warning 'Server logout could not be confirmed.' }
    finally { $script:token = $null }
}

function Get-FleetInventory {
    Connect-AuditAccount 'Admin or Super Admin'
    try {
        $profile = Invoke-AuditApi '/accounts/me'
        if ($profile.account.role -notin @('ADMIN', 'SUPER_ADMIN') -or $profile.account.status -ne 'ACTIVE') {
            throw 'Use an active Admin or Super Admin for the fleet inventory.'
        }
        $categories = @(Invoke-AuditApi '/vehicle-categories')
        $page = 0
        $vehicles = @(do {
            $response = Invoke-AuditApi "/vehicles?page=$page&size=100"
            $response.items
            $page++
        } while ($page * 100 -lt $response.total))
        foreach ($entry in $fleet) {
            $category = @($categories | Where-Object name -ceq $entry.Name)
            $vehicle = @($vehicles | Where-Object registrationNumber -ceq $entry.Plate)
            if ($category.Count -ne 1 -or $vehicle.Count -ne 1 -or
                $category[0].maxPassengers -ne $entry.Seats -or
                $category[0].ratePerKm -ne $entry.Rate -or
                $vehicle[0].category.id -ne $category[0].id -or
                $vehicle[0].passengerCapacity -ne $entry.Seats -or $vehicle[0].luggageCapacity -ne $entry.Bags) {
                throw "BLOCKED: persisted rate, category or capacities for $($entry.Plate) differ from the test requirements."
            }
            $entry.Id = $category[0].id
            $entry.Vehicle = $vehicle[0]
            if ($entry.Vehicle.driver.id) {
                $entry.Driver = Invoke-AuditApi "/accounts/$($entry.Vehicle.driver.id)"
            }
        }
        $vehicles
    } finally {
        Disconnect-AuditAccount
    }
}

function Resolve-AuditPlaces([string]$Query, [string]$Locality) {
    $matches = @(Invoke-AuditApi "/locations/geocode?text=$([Uri]::EscapeDataString($Query))")
    $seen = @{}
    foreach ($place in $matches) {
        if ($place.address -notmatch [regex]::Escape($Locality) -or $place.address -notmatch '\bPerak\b' -or
            $null -eq $place.latitude -or $null -eq $place.longitude) { continue }
        $latitude = [Math]::Round([decimal]$place.latitude, 6)
        $longitude = [Math]::Round([decimal]$place.longitude, 6)
        $key = "$latitude,$longitude"
        if ($seen.ContainsKey($key)) { continue }
        $seen[$key] = $true
        @{ address = [string]$place.address; latitude = $latitude; longitude = $longitude }
    }
    if (!$seen.Count) { throw "No usable Geoapify result for $Query." }
}

function Get-AuditEstimate([string]$Slot, [int]$Passengers, [int]$Points) {
    $body = @{
        pickup = $pickup; dropoff = $dropoff; pickupAt = "${Slot}:00"; passengers = $Passengers
        luggage = @{ small = $Points; medium = 0; large = 0 }
        quotationRequired = $false; purchaseOrderRequired = $false
    }
    try {
        @{ Estimate = (Invoke-AuditApi '/bookings/estimate' POST $body) }
    } catch {
        $failure = $_
        $response = $failure.Exception.Response
        if ($response) {
            $problem = $null
            try {
                $problem = $failure.ErrorDetails.Message | ConvertFrom-Json
            } catch {}
            if (!$problem) {
                try {
                    $stream = $response.GetResponseStream()
                    $reader = [IO.StreamReader]::new($stream)
                    try { $problem = $reader.ReadToEnd() | ConvertFrom-Json }
                    finally { $reader.Dispose() }
                } catch {}
            }
            $fields = @($problem.errors | Where-Object {
                $_.field -match '^[a-zA-Z0-9.\[\]]+$' -and $_.code -match '^[a-zA-Z0-9]+$'
            } | ForEach-Object { "$($_.field) ($($_.code))" })
            $reason = [string]$problem.detail
            if ($fields.Count) { $reason += " Fields: $($fields -join ', ')." }
            return @{ HttpStatus = [int]$response.StatusCode; Reason = $reason }
        }
        @{ HttpStatus = 0 }
    }
}

function Get-SlotEligibility($Entry, $Estimate) {
    if ($Entry.Vehicle.status -ne 'ACTIVE') { return 'Vehicle not active' }
    if (!$Entry.Vehicle.driver.id) { return 'No associated Driver' }
    if ($Entry.Driver.account.status -ne 'ACTIVE' -or $Entry.Driver.account.role -ne 'DRIVER') {
        return 'Associated Driver not active or invalid role'
    }
    $endDate = ([DateTimeOffset]::Parse($Estimate.estimatedEndAt)).ToOffset([TimeSpan]::FromHours(8)).Date
    if ([datetime]$Entry.Driver.driver.licenceExpiryDate -lt $endDate) { return 'Licence expires before service end' }
    if ([datetime]$Entry.Vehicle.roadtaxExpiryDate -lt $endDate) { return 'Road tax expires before service end' }
    if ($Estimate.categories.id -contains $Entry.Id) { return 'Category available' }
    'Category unavailable at this slot. Review holds, assignments and scheduling buffer.'
}

$vehicles = @(Get-FleetInventory)
try {
    Connect-AuditAccount 'verified Customer'
    $profile = Invoke-AuditApi '/accounts/me'
    if ($profile.account.role -ne 'CUSTOMER' -or $profile.account.status -ne 'ACTIVE' -or
        $profile.customer.verificationStatus -ne 'VERIFIED') {
        throw 'Use an active verified Customer.'
    }

    $pickups = @(Resolve-AuditPlaces 'Selama, Perak, Malaysia' 'Selama' | Select-Object -First 2)
    Start-Sleep -Milliseconds 350
    $dropoffs = @(Resolve-AuditPlaces 'Taiping, Perak, Malaysia' 'Taiping' | Select-Object -First 2)
    Start-Sleep -Milliseconds 350
    $now = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(8)).DateTime
    if ($PickupAt) {
        $requested = [datetime]::ParseExact($PickupAt, 'yyyy-MM-ddTHH:mm', [Globalization.CultureInfo]::InvariantCulture)
        if ($requested -le $now -or $requested.Minute % 30) { throw 'Use a future MYT pickup on a half-hour slot.' }
        $slots = @($requested)
    } else {
        $slots = @(1..4 | ForEach-Object { $now.Date.AddDays($_).AddHours(9) })
    }
    $firstSlot = $slots[0].ToString('yyyy-MM-ddTHH:mm')
    $firstCheck = $null
    :routeSearch foreach ($pickup in $pickups) {
        foreach ($dropoff in $dropoffs) {
            Write-Host "Checking pins: $($pickup.address) [$($pickup.latitude), $($pickup.longitude)] to $($dropoff.address) [$($dropoff.latitude), $($dropoff.longitude)]."
            $firstCheck = Get-AuditEstimate $firstSlot 1 0
            if ($firstCheck.Estimate) { break routeSearch }
            if ($firstCheck.HttpStatus -ne 400 -or $firstCheck.Reason -notmatch 'No road route could be calculated') {
                throw "BLOCKED: baseline estimate failed (HTTP $($firstCheck.HttpStatus)) for $firstSlot MYT. $($firstCheck.Reason)"
            }
            Start-Sleep -Milliseconds 350
        }
    }
    if (!$firstCheck.Estimate) {
        throw 'BLOCKED: None of the tested Selama and Taiping pin pairs returned a road route.'
    }
    $base = $null
    foreach ($candidate in $slots) {
        $slot = $candidate.ToString('yyyy-MM-ddTHH:mm')
        $check = if ($slot -eq $firstSlot) { $firstCheck } else { Get-AuditEstimate $slot 1 0 }
        if ($check.HttpStatus) {
            throw "BLOCKED: baseline estimate returned HTTP $($check.HttpStatus) for $slot MYT. $($check.Reason)"
        }
        if (!$check.Estimate) { throw 'BLOCKED: baseline estimate did not return a response.' }
        if (!$base -or @($check.Estimate.categories).Count -gt @($base.categories).Count) {
            $base = $check.Estimate
            $chosen = $slot
        }
        if (@($base.categories).Count -eq $fleet.Count) { break }
    }
    Write-Host "Route: $($pickup.address) to $($dropoff.address)"
    Write-Host "Pickup: $chosen MYT. Service end: $($base.estimatedEndAt). Buffer: $($base.bufferMinutes) minutes."
    $eligibility = foreach ($entry in $fleet) {
        $entry.Eligibility = Get-SlotEligibility $entry $base
        [pscustomobject]@{
            Category = $entry.Name; Plate = $entry.Plate; Seats = $entry.Seats; Luggage = $entry.Bags
            Rate = $entry.Rate; Eligibility = $entry.Eligibility
        }
    }
    $eligibility | Format-Table -AutoSize -Wrap | Out-Host
    $cases = @(
        foreach ($count in 1,4,5,6,8,9,11,12,15,16) { @{ Type = 'Passengers'; Passengers = $count; Points = 0 } }
        foreach ($points in 0,6,7,12,13,16,17,24,25) { @{ Type = 'Luggage'; Passengers = 1; Points = $points } }
    )
    $results = @(foreach ($case in $cases) {
        $expected = $fleet | Where-Object { $_.Seats -ge $case.Passengers -and $_.Bags -ge $case.Points } | Select-Object -First 1
        $reply = if ($case.Passengers -eq 1 -and $case.Points -eq 0) { @{ Estimate = $base } }
                 else { Get-AuditEstimate $chosen $case.Passengers $case.Points }
        $estimate = $reply.Estimate
        $actual = $estimate.categories | Where-Object id -eq $estimate.recommendedCategoryId | Select-Object -First 1
        $status = 'PASS'
        $reason = ''
        if (!$estimate) {
            if ($case.Passengers -ne 16 -or $reply.HttpStatus -ne 400) {
                $status = 'BLOCKED'; $reason = "Estimate request failed (HTTP $($reply.HttpStatus)). $($reply.Reason)"
            } else { $reason = 'Backend validation rejected 16 passengers.' }
        } elseif ($estimate.distanceKm -le 0 -or $estimate.luggagePoints -ne $case.Points -or
            [bool]$estimate.recommendedCategoryId -ne [bool]@($estimate.categories).Count -or
            ($estimate.recommendedCategoryId -and !$actual)) {
            $status = 'FAIL'; $reason = 'Invalid distance, luggage points or recommendation in estimate.'
        } elseif ($actual -and (
            $actual.ratePerKm -ne ($fleet | Where-Object Id -eq $actual.id).Rate -or
            $actual.estimatedFare -ne [Math]::Round([decimal]$estimate.distanceKm * [decimal]$actual.ratePerKm, 2, [MidpointRounding]::AwayFromZero))) {
            $status = 'FAIL'; $reason = 'Rate or estimated fare does not match the verified backend pricing.'
        } elseif ($actual.name -ne $expected.Name) {
            if ($expected -and $estimate.categories.id -notcontains $expected.Id) {
                $status = 'BLOCKED'
                $reason = "Expected category was excluded for this estimate. Baseline: $($expected.Eligibility)"
            } elseif ($actual -and ($vehicles | Where-Object {
                $_.id -notin $fleet.Vehicle.id -and $_.category.id -eq $actual.id -and $_.status -eq 'ACTIVE' -and
                $_.passengerCapacity -ge $case.Passengers -and $_.luggageCapacity -ge $case.Points
            })) {
                $status = 'BLOCKED'; $reason = 'Additional inventory may change this fleet-only expectation.'
            } else {
                $status = 'FAIL'; $reason = 'Recommendation differs from the expected available category.'
            }
        }
        [pscustomobject]@{
            Test = $case.Type; Passengers = $case.Passengers; LuggagePoints = $case.Points
            Expected = $(if ($expected) { $expected.Name } else { 'None' })
            Actual = $(if ($actual) { $actual.name } elseif (!$estimate) { "HTTP $($reply.HttpStatus)" } else { 'None' })
            RoadKm = $estimate.distanceKm; RatePerKm = $actual.ratePerKm; EstimatedFare = $actual.estimatedFare
            Status = $status; Reason = $reason
        }
    })
    $results | Format-Table -AutoSize -Wrap | Out-Host
    foreach ($outcome in 'PASS','FAIL','BLOCKED') {
        Write-Host "$outcome $(@($results | Where-Object Status -eq $outcome).Count)"
    }
    if ($results.Status -contains 'FAIL') { exit 1 }
    if ($results.Status -contains 'BLOCKED') { exit 2 }
} finally {
    Disconnect-AuditAccount
}
