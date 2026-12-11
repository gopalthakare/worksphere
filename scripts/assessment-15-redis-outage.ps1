$ErrorActionPreference = 'Stop'
$apiBase = if ($env:WORKSPHERE_API_BASE_URL) { $env:WORKSPHERE_API_BASE_URL.TrimEnd('/') } else { 'http://127.0.0.1:4000' }
$redisStopped = $false

function Assert-ApiEndpoint([string]$Path) {
    $response = Invoke-WebRequest -Uri "$apiBase$Path" -Method Get -TimeoutSec 10 -UseBasicParsing
    if ($response.StatusCode -ne 200) {
        throw "Expected HTTP 200 from $Path; received $($response.StatusCode)."
    }
    Write-Host "PASS $Path -> HTTP $($response.StatusCode)"
}

try {
    docker compose stop redis
    $redisStopped = $true
    Start-Sleep -Seconds 2
    Assert-ApiEndpoint '/api/v1/health'
    Assert-ApiEndpoint '/api/v1/ready'
    Write-Host 'PASS Redis outage did not affect API liveness or PostgreSQL readiness.'
}
finally {
    if ($redisStopped) {
        docker compose start redis
        Write-Host 'Redis start requested; verify its Compose health check is healthy.'
    }
}
