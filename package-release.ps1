param([string]$OutputRoot = (Join-Path $PSScriptRoot 'dist\release'))
$ErrorActionPreference = 'Stop'
$version = (Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'package.json') | ConvertFrom-Json).version
$dist = [IO.Path]::GetFullPath($OutputRoot)
$folder = Join-Path $dist "BloodCut-$version"
$zip = Join-Path $dist "BloodCut-$version-windows-x64.zip"
if ((Test-Path -LiteralPath $folder) -or (Test-Path -LiteralPath $zip)) { throw 'Ya existe esa versión en dist. Elige una carpeta de salida limpia.' }
if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot 'blood/bloodcut-engine.exe'))) { throw 'Compila el motor Blood primero.' }
New-Item -ItemType Directory -Path $folder -Force | Out-Null
foreach ($name in @('public','assets','blood','desktop','tests','server.mjs','tracking-worker.mjs','mask-worker.mjs','proxy-cache.mjs','mcp.mjs','package.json','start-bloodcut.ps1','stop-bloodcut.ps1','install.ps1','package-release.ps1','README.md','PARITY.md','LICENSE','THIRD-PARTY-NOTICES.md')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $folder -Recurse
}
Compress-Archive -LiteralPath $folder -DestinationPath $zip
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash
Set-Content -LiteralPath (Join-Path $dist 'SHA256SUMS.txt') -Value ($hash + '  ' + [IO.Path]::GetFileName($zip)) -Encoding ascii
Write-Output $hash
