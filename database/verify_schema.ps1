param([string]$Psql = 'psql')

$ErrorActionPreference = 'Stop'

function Read-Catalog([string]$Sql) {
    $rows = & $Psql -X -qAt -v ON_ERROR_STOP=1 -c $Sql
    if ($LASTEXITCODE -ne 0) { throw 'Could not query the PostgreSQL catalog' }
    return $rows
}

function Assert-Match($Name, $Expected, $Actual) {
    $difference = Compare-Object ($Expected | Sort-Object) ($Actual | Sort-Object)
    if ($difference) { throw "$Name differs from spec: $($difference | Out-String)" }
    Write-Output "PASS: $($Actual.Count) $Name"
}

$docs = Join-Path $PSScriptRoot '../docs'
[xml]$erd = Get-Content (Join-Path $docs 'ERD.drawio') -Raw
$tables = $erd.SelectNodes('//mxCell[@vertex="1"]')
$expectedColumns = foreach ($table in $tables) {
    foreach ($line in ($table.value -split '<br/>|<hr/>' | Select-Object -Skip 1)) {
        if ($line -notmatch '^(?:(?:PK|FK|UQ) )*(\w+) : (.+)$') {
            throw "Cannot parse ERD column '$line'"
        }
        "$($table.id)|$($Matches[1])|$($Matches[2])"
    }
}
$dictionaryTable = ''
$dictionaryColumns = foreach ($line in (Get-Content (Join-Path $docs 'Data_Dictionary.md') -Encoding UTF8)) {
    if ($line -match '^## \d+\. (\w+)$') { $dictionaryTable = $Matches[1] }
    if ($line -match '^\| (\w+) \| ([a-z0-9(),]+) \| (Yes|No) \|') {
        "$dictionaryTable|$($Matches[1])|$($Matches[2])|$($Matches[3])"
    }
}
$expectedLinks = $erd.SelectNodes('//mxCell[@edge="1"]') | ForEach-Object {
    "$($_.source)|$($_.target)|$($_.value)"
}
$actualTables = Read-Catalog @'
SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> 'flyway_schema_history'
'@
$actualColumns = Read-Catalog @'
SELECT c.relname || '|' || a.attname || '|' ||
       replace(replace(format_type(a.atttypid,a.atttypmod),'character varying','varchar'),
               'timestamp with time zone','timestamptz') ||
       CASE WHEN a.attnotnull THEN '|No' ELSE '|Yes' END
FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
WHERE c.relnamespace='public'::regnamespace AND c.relkind='r'
  AND c.relname <> 'flyway_schema_history' AND a.attnum>0 AND NOT a.attisdropped
'@
$actualLinks = Read-Catalog @'
SELECT parent.relname || '|' || child.relname || '|' || a.attname
FROM pg_constraint fk JOIN pg_class child ON child.oid=fk.conrelid
JOIN pg_class parent ON parent.oid=fk.confrelid
JOIN pg_attribute a ON a.attrelid=fk.conrelid AND a.attnum=fk.conkey[1]
WHERE fk.connamespace='public'::regnamespace AND fk.contype='f' AND cardinality(fk.conkey)=1
'@
$compositeLinks = Read-Catalog @'
SELECT conrelid::regclass || '|' || pg_get_constraintdef(oid)
FROM pg_constraint WHERE connamespace='public'::regnamespace AND contype='f' AND cardinality(conkey)>1
'@

Assert-Match 'domain tables' $tables.id $actualTables
Assert-Match 'ERD columns and types' $expectedColumns ($actualColumns -replace '\|(Yes|No)$','')
Assert-Match 'dictionary columns, types and nullability' $dictionaryColumns $actualColumns
Assert-Match 'direct ERD foreign keys' $expectedLinks $actualLinks
Assert-Match 'additional composite foreign keys' @(
    'trip|FOREIGN KEY (assignment_id, booking_id) REFERENCES assignment(id, booking_id)'
    'purchase_order|FOREIGN KEY (quotation_id, booking_id) REFERENCES quotation(id, booking_id)'
) $compositeLinks
