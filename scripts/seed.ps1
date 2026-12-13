<#
.SYNOPSIS
Runs the seed CLI (backend/cmd/seed) with its settings taken from an env file.

.EXAMPLE
scripts\seed.ps1                          # reads .env.prod in the repo root
scripts\seed.ps1 -EnvFile .env               # local values instead
scripts\seed.ps1 -Yes                     # no confirmation prompt

.NOTES
Only the seed's variables are read (specification/operations.md §1). A
variable already set in the session wins over the file. The file is parsed,
never executed, nothing is written to disk, and the variables this script
sets are removed again when it ends.
#>
param(
    [string]$EnvFile = (Join-Path (Split-Path $PSScriptRoot -Parent) '.env.prod'),
    [switch]$Yes
)
$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $EnvFile)) { throw "env file not found: $EnvFile" }

$seedVars = @('APP_ENV', 'DATABASE_URL', 'KEY_ENCRYPTION_SECRET', 'KEY_ENCRYPTION_VERSION',
    'KEY_ENCRYPTION_SECRET_PREVIOUS', 'KEY_HASH_SECRET',
    'R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET')

$setHere = @()
foreach ($line in Get-Content -LiteralPath $EnvFile) {
    $line = $line.TrimStart()
    if ($line -match '^(#|$)') { continue }
    $line = $line -replace '^export\s+', ''
    if ($line -notmatch '^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') { continue }
    $key = $Matches[1]; $value = $Matches[2]
    if ($value -match '^"([^"]*)"\s*(?:#.*)?$') { $value = $Matches[1] }
    elseif ($value -match "^'([^']*)'\s*(?:#.*)?$") { $value = $Matches[1] }
    else { $value = ($value -replace '\s+#.*$', '').TrimEnd() }
    if ($seedVars -notcontains $key) { continue }
    if ([Environment]::GetEnvironmentVariable($key)) { continue } # the session's value wins
    [Environment]::SetEnvironmentVariable($key, $value)
    $setHere += $key
}

try {
    $dbHost = if (-not $env:DATABASE_URL) {
        '<unset>'
    } elseif ($env:DATABASE_URL -match '@([^?]+)') {
        $Matches[1]
    } elseif ($env:DATABASE_URL -match '(?:^|\s)host=([^\s]+)') {
        $Matches[1]
    } else {
        '<set>'
    }
    $bucket = if ($env:R2_BUCKET) { $env:R2_BUCKET } else { '<unset: covers are skipped outside production>' }
    Write-Host 'Seed target'
    Write-Host "  env file : $EnvFile"
    Write-Host "  APP_ENV  : $(if ($env:APP_ENV) { $env:APP_ENV } else { '<unset>' })"
    Write-Host "  database : $(if ($dbHost) { $dbHost } else { '<unset>' })"
    Write-Host "  R2 bucket: $bucket"

    if (-not $Yes) {
        $answer = Read-Host 'Seed this database? [y/N]'
        if ($answer -notmatch '^[Yy]$') { Write-Host 'Cancelled.'; exit 1 }
    }

    Push-Location (Join-Path (Split-Path $PSScriptRoot -Parent) 'backend')
    try {
        go run ./cmd/seed
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } finally {
        Pop-Location
    }
} finally {
    foreach ($key in $setHere) { [Environment]::SetEnvironmentVariable($key, $null) }
}
