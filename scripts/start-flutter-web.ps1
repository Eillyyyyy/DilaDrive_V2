[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$flutter = Get-Command flutter -ErrorAction Stop
$origin = 'http://127.0.0.1:5192'
$port = 5192
if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) {
    throw "Port $port is in use. Close the old Flutter preview before launching."
}

$secret = Read-Host "Restricted Geoapify tile key for $origin" -AsSecureString
try {
    $tileKey = [Net.NetworkCredential]::new('', $secret).Password.Trim()
} finally {
    $secret.Dispose()
}
if (!$tileKey) { throw 'A restricted client tile key is required.' }

Push-Location (Join-Path $PSScriptRoot '../mobile-app')
try {
    $tileUrl = 'https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=' + [Uri]::EscapeDataString($tileKey)
    $launchArgs = @('run', '-d', 'web-server', '--web-hostname', '127.0.0.1', '--web-port', "$port",
        '--dart-define=API_BASE_URL=http://localhost:8080/api',
        "--dart-define=MAP_TILE_URL=$tileUrl",
        '--dart-define=MAP_ATTRIBUTION=Powered by Geoapify | OpenStreetMap contributors | OpenMapTiles')
    Write-Host "Open $origin after Flutter starts."
    & $flutter.Source @launchArgs
    if ($LASTEXITCODE) { throw "Flutter exited with code $LASTEXITCODE." }
} finally {
    Remove-Variable tileKey,tileUrl,launchArgs -ErrorAction SilentlyContinue
    Pop-Location
}
