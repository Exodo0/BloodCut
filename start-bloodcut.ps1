$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$port = if ($env:BLOODCUT_PORT) { $env:BLOODCUT_PORT } else { '4317' }
$url = "http://127.0.0.1:$port"
function Test-BloodCutSession {
    try { $s = Invoke-RestMethod "$url/api/session" -TimeoutSec 2; return [bool]$s.token } catch { return $false }
}
if (!(Get-Command node -ErrorAction SilentlyContinue)) { throw 'Instala Node.js 20 o posterior.' }
if (!(Test-Path -LiteralPath (Join-Path $root 'blood/bloodcut-engine.exe')) -and !$env:BLOODCUT_ENGINE) {
    throw 'Falta el motor Blood. Consulta blood/README.md.'
}
$desktop = Join-Path $root 'desktop\bin\BloodCut.exe'
if (Test-Path -LiteralPath $desktop) { Start-Process -FilePath $desktop; return }
if (!(Test-BloodCutSession)) {
    $node = (Get-Command node).Source
    $script = Join-Path $root 'server.mjs'
    Start-Process -FilePath $node -ArgumentList ('"' + $script + '"') -WorkingDirectory $root -WindowStyle Hidden
    for ($i=0; $i -lt 50 -and !(Test-BloodCutSession); $i++) { Start-Sleep -Milliseconds 200 }
    if (!(Test-BloodCutSession)) { throw 'BloodCut no pudo iniciar. Ejecuta npm start para ver el error.' }
}
$edge = @(
    (Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Microsoft\Edge\Application\msedge.exe'),
    (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe')
) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if ($edge) { Start-Process -FilePath $edge -ArgumentList "--app=$url" }
else { Start-Process $url }
