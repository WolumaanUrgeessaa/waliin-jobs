$ErrorActionPreference = 'Continue'
$results = New-Object System.Collections.Generic.List[string]
$results.Add('=== Docker Windows service ===')
try {
    $service = Get-Service -Name 'com.docker.service' -ErrorAction Stop
    $results.Add(('Name={0} Status={1}' -f $service.Name, $service.Status))
} catch {
    $results.Add(('Service query: {0}' -f $_.Exception.Message))
}
foreach ($container in @('waliin-jobs-postgres', 'waliin-jobs-redis')) {
    $results.Add(('=== Container {0} ===' -f $container))
    $inspectOutput = & docker inspect --format 'status={{.State.Status}} running={{.State.Running}} started={{.State.StartedAt}} exit={{.State.ExitCode}} error={{.State.Error}}' $container 2>&1
    $inspectExit = $LASTEXITCODE
    $results.Add(('inspect exit={0}' -f $inspectExit))
    foreach ($line in $inspectOutput) { $results.Add([string]$line) }
    $portNumber = if ($container -eq 'waliin-jobs-postgres') { '5432' } else { '6379' }
    $portOutput = & docker port $container $portNumber 2>&1
    $portExit = $LASTEXITCODE
    $results.Add(('port mapping exit={0}' -f $portExit))
    foreach ($line in $portOutput) { $results.Add([string]$line) }
}
$results.Add('=== Host TCP reachability ===')
foreach ($port in @(5433, 6379)) {
    try {
        $reachable = Test-NetConnection -ComputerName localhost -Port $port -InformationLevel Quiet -WarningAction SilentlyContinue
        $results.Add(('PORT_{0}_REACHABLE={1}' -f $port, $reachable))
    } catch {
        $results.Add(('PORT_{0}_ERROR={1}' -f $port, $_.Exception.Message))
    }
}
$outputPath = Join-Path $PSScriptRoot 'admin-docker-diagnostics-output.txt'
$results | Set-Content -LiteralPath $outputPath -Encoding UTF8
Write-Output ('Diagnostic results saved to {0}' -f $outputPath)
