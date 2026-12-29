$ErrorActionPreference = 'Stop'
$data = if ($env:BLOODCUT_DATA) { $env:BLOODCUT_DATA } else { Join-Path $PSScriptRoot '.bloodcut' }
$pidFile = Join-Path $data 'server.pid'
if (!(Test-Path -LiteralPath $pidFile)) { Write-Output 'No hay servidor registrado.'; return }
$serverPid = [int](Get-Content -LiteralPath $pidFile -Raw)
$process = Get-CimInstance Win32_Process -Filter "ProcessId = $serverPid" -ErrorAction SilentlyContinue
$script = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'server.mjs'))
if ($process -and $process.Name -eq 'node.exe' -and $process.CommandLine -and $process.CommandLine.Contains($script)) {
    Stop-Process -Id $serverPid
    Write-Output 'Servidor BloodCut detenido.'
} else { Write-Output 'El proceso registrado ya no corresponde a BloodCut.' }
