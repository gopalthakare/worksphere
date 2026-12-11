[CmdletBinding()]
param(
    [string]$DatabaseService = "postgres",
    [string]$RestoreDatabase = "worksphere_restore_test",
    [string]$FrontendUrl = "https://worksphere-production-95382e68.up.railway.app",
    [string]$ApiReadyUrl = "https://api-production-8be45b78.up.railway.app/api/v1/ready"
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

function Invoke-Checked {
    param([string]$Description, [scriptblock]$Command)
    Write-Host "`n== $Description ==" -ForegroundColor Cyan
    & $Command
    if ($LASTEXITCODE -ne 0) {
        throw "$Description failed (exit code $LASTEXITCODE)."
    }
}

# Prevent database dumps from being committed.
$ignoreEntry = "/backups/*.dump"
$gitIgnore = Join-Path $ProjectRoot ".gitignore"
if (Test-Path $gitIgnore) {
    $ignoreText = Get-Content $gitIgnore -Raw
    if ($ignoreText -notmatch [regex]::Escape($ignoreEntry)) {
        Add-Content -Path $gitIgnore -Value "`n# Assessment 14 database backup artifacts`n$ignoreEntry"
    }
}

# Confirm the Compose database service is running.
Invoke-Checked "Check PostgreSQL container" {
    docker compose exec -T $DatabaseService sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
}

# Create a timestamped custom-format backup inside the container.
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupDir = Join-Path $ProjectRoot "backups"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$backupName = "worksphere-assessment14-$stamp.dump"
$containerBackup = "/tmp/$backupName"
$hostBackup = Join-Path $backupDir $backupName

Invoke-Checked "Create PostgreSQL backup" {
    docker compose exec -T $DatabaseService sh -c "pg_dump -U `"`$POSTGRES_USER`" -d `"`$POSTGRES_DB`" -Fc -f '$containerBackup'"
}
Invoke-Checked "Copy backup to project" {
    docker compose cp "${DatabaseService}:$containerBackup" $hostBackup
}

# Recreate ONLY the dedicated restore-test database. Never targets the source DB.
Invoke-Checked "Recreate isolated restore-test database" {
    docker compose exec -T $DatabaseService sh -c "dropdb --if-exists -U `"`$POSTGRES_USER`" '$RestoreDatabase' && createdb -U `"`$POSTGRES_USER`" '$RestoreDatabase'"
}
Invoke-Checked "Copy backup into PostgreSQL container" {
    docker compose cp $hostBackup "${DatabaseService}:$containerBackup"
}
Invoke-Checked "Restore backup into isolated test database" {
    docker compose exec -T $DatabaseService sh -c "pg_restore -U `"`$POSTGRES_USER`" -d '$RestoreDatabase' --no-owner --no-privileges '$containerBackup'"
}

# Verify restored schema has tables.
Write-Host "`n== Verify restored schema ==" -ForegroundColor Cyan

$tableCount = docker compose exec -T $DatabaseService psql -U worksphere -d $RestoreDatabase -t -A -c "SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public';"

if ($LASTEXITCODE -ne 0) {
    throw "Restore verification query failed."
}

$tableCount = ($tableCount | Out-String).Trim()

if (-not ($tableCount -match '^\d+$') -or [int]$tableCount -lt 1) {
    throw "Restore verification failed: no public tables were found."
}

Write-Host "Restore verified: $tableCount public tables." -ForegroundColor Green
Write-Host "Backup file: $hostBackup" -ForegroundColor Green

# Production HTTPS/readiness smoke checks. These are read-only HTTP GET requests.
Write-Host "`n== Production HTTPS smoke checks ==" -ForegroundColor Cyan
foreach ($url in @($FrontendUrl, $ApiReadyUrl)) {
    try {
        $response = Invoke-WebRequest -Uri $url -Method Get -TimeoutSec 30 -MaximumRedirection 5
        Write-Host "$($response.StatusCode) $url" -ForegroundColor Green
    }
    catch {
        Write-Warning "HTTP check failed for $url : $($_.Exception.Message)"
    }
}

Write-Host "`nCompleted. The restore-test database is '$RestoreDatabase'; the original database was not modified." -ForegroundColor Green
