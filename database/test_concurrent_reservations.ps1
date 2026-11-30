param([string]$Psql = 'psql')

$ErrorActionPreference = 'Stop'

function Invoke-Sql([string]$Sql) {
    $result = & $Psql -X -qAt -v ON_ERROR_STOP=1 -c $Sql
    if ($LASTEXITCODE -ne 0) { throw 'psql command failed' }
    return $result
}

if ((Invoke-Sql 'SELECT current_database()') -notmatch '^diladrive_v2_dev(_[a-z0-9_]+)?$') {
    throw 'Run tests on a dedicated Phase 2 database'
}

function Start-Session {
    $start = New-Object System.Diagnostics.ProcessStartInfo
    $start.FileName = $Psql
    $start.Arguments = '-X -qAt -v ON_ERROR_STOP=1 -v VERBOSITY=verbose'
    $start.UseShellExecute = $false
    $start.RedirectStandardInput = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    return [System.Diagnostics.Process]::Start($start)
}

function Read-Line($Session) {
    $line = $Session.StandardOutput.ReadLineAsync()
    if (!$line.Wait(10000) -or $null -eq $line.Result) { throw 'psql session did not reply' }
    return $line.Result
}

$prefix = [guid]::NewGuid().ToString('N')
$driver = "md5('${prefix}-driver')::uuid"
$customer = "md5('${prefix}-customer')::uuid"
$vehicle = "md5('${prefix}-vehicle')::uuid"
$first = $null
$second = $null

function Reservation([string]$Booking) {
    return @"
INSERT INTO assignment(booking_id, driver_id, vehicle_id, reserved_from, reserved_until, status)
VALUES (md5('${prefix}-$Booking')::uuid, $driver, $vehicle, '2099-01-01T00:00Z', '2099-01-01T01:00Z', 'HELD');
"@
}

try {
    Invoke-Sql @"
BEGIN;
INSERT INTO account(id,email,password_hash,full_name,role,status)
VALUES ($driver,'${prefix}-driver@example.test','fixture-only','Driver','DRIVER','ACTIVE'),
       ($customer,'${prefix}-customer@example.test','fixture-only','Customer','CUSTOMER','ACTIVE');
INSERT INTO driver VALUES ($driver,left('$prefix',30),'private/ic','test','private/licence','2100-01-01');
INSERT INTO customer(account_id,customer_type) VALUES ($customer,'INDIVIDUAL');
INSERT INTO vehicle VALUES ($vehicle,$driver,(SELECT id FROM vehicle_category WHERE name='Sedan'),
                            '$prefix','Brand','Model',4,3,'private/roadtax','2100-01-01','ACTIVE');
INSERT INTO booking(id, reference, customer_id, category_id, pickup_address, pickup_lat, pickup_lng,
                    dropoff_address, dropoff_lat, dropoff_lng, pickup_at, estimated_end_at,
                    buffer_minutes, passengers, distance_km, rate_snapshot, extra_hour_rate_snapshot, estimated_fare)
SELECT md5('$prefix-' || k)::uuid, '$prefix-' || k, $customer, c.id, 'Pickup', 0, 0,
       'Dropoff', 0, 0, '2099-01-01T00:00Z', '2099-01-01T01:00Z', 0, 1, 1, 1, 60, 1
FROM unnest(ARRAY['a','b']) AS k CROSS JOIN vehicle_category c WHERE c.name='Sedan';
COMMIT;
"@
    $first = Start-Session
    $first.StandardInput.WriteLine("BEGIN; $(Reservation 'a') SELECT 'held';")
    if ((Read-Line $first) -ne 'held') { throw 'First reservation did not acquire its hold' }

    $second = Start-Session
    $second.StandardInput.WriteLine('SELECT pg_backend_pid();')
    $backendPid = [int](Read-Line $second)
    $second.StandardInput.WriteLine("SET statement_timeout = '20s'; $(Reservation 'b')")
    $second.StandardInput.Close()

    $deadline = [DateTime]::UtcNow.AddSeconds(10)
    do {
        $blocked = Invoke-Sql "SELECT cardinality(pg_blocking_pids($backendPid))"
        if ($blocked -eq '0') { Start-Sleep -Milliseconds 100 }
    } until ($blocked -gt 0 -or [DateTime]::UtcNow -ge $deadline)
    if ($blocked -eq '0') { throw 'Second reservation never waited on the first transaction' }

    $first.StandardInput.WriteLine("COMMIT; SELECT 'committed';")
    if ((Read-Line $first) -ne 'committed') { throw 'First reservation did not commit' }
    if (!$second.WaitForExit(10000) -or $second.ExitCode -eq 0 -or
        $second.StandardError.ReadToEnd() -notmatch '23P01.*no_(driver|vehicle)_overlap') {
        throw 'Second reservation did not fail with an overlap exclusion'
    }
    if ((Invoke-Sql "SELECT count(*) FROM assignment WHERE driver_id=$driver AND status='HELD'") -ne '1') {
        throw 'Expected exactly one committed hold'
    }
    Write-Output 'PASS: second session blocked until the first committed, then failed with 23P01. One hold remained.'
} finally {
    foreach ($session in @($first,$second)) {
        if ($null -ne $session) {
            if (!$session.HasExited) { $session.Kill(); $session.WaitForExit() }
            $session.Dispose()
        }
    }
    Invoke-Sql "BEGIN; DELETE FROM assignment WHERE driver_id=$driver; DELETE FROM booking WHERE customer_id=$customer;
                DELETE FROM vehicle WHERE id=$vehicle; DELETE FROM driver WHERE account_id=$driver;
                DELETE FROM customer WHERE account_id=$customer; DELETE FROM account WHERE id IN ($driver,$customer); COMMIT;"
}
