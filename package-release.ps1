param([string]$OutputRoot = (Join-Path $PSScriptRoot 'dist\release'))
$ErrorActionPreference = 'Stop'
$version = (Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'package.json') | ConvertFrom-Json).version
$dist = [IO.Path]::GetFullPath($OutputRoot)
$folder = Join-Path $dist "BloodCut-$version"
$zip = Join-Path $dist "BloodCut-$version-windows-x64.zip"
if ((Test-Path -LiteralPath $folder) -or (Test-Path -LiteralPath $zip)) { throw 'Ya existe esa versión en dist. Elige una carpeta de salida limpia.' }
if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot 'blood/bloodcut-engine.exe'))) { throw 'Compila el motor Blood primero.' }
if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime_binding.node'))) { throw 'Ejecuta npm ci para preparar ONNX Runtime.' }
New-Item -ItemType Directory -Path $folder -Force | Out-Null
foreach ($name in @('public','assets','blood','desktop','tests','benchmarks','server.mjs','film-frame.mjs','project-bundle.mjs','media-relink.mjs','scene-detection.mjs','beat-detection.mjs','beat-worker.mjs','tracking-worker.mjs','mask-worker.mjs','background-worker.mjs','background-removal.mjs','proxy-cache.mjs','mcp.mjs','package.json','package-lock.json','start-bloodcut.ps1','stop-bloodcut.ps1','install.ps1','package-release.ps1','README.md','PARITY.md','LICENSE','THIRD-PARTY-NOTICES.md')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $folder -Recurse
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'project-recovery.mjs') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'project-library.mjs') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'project-timeline-import.mjs') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'speech.mjs') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'speech-synthesis.ps1') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'export-queue.mjs') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'caption-words-ass.mjs') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'text-reveal-ass.mjs') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'caption-font-metrics.mjs') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'hsl-worker.mjs') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'audio-sync.mjs') -Destination $folder
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'hardware-encoders.mjs') -Destination $folder
$modules = Join-Path $folder 'node_modules'
New-Item -ItemType Directory -Path $modules | Out-Null
foreach ($item in Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'node_modules')) {
    if ($item.Name -ne 'onnxruntime-node') {
        Copy-Item -LiteralPath $item.FullName -Destination $modules -Recurse
    } else {
        $runtime = Join-Path $modules 'onnxruntime-node'
        New-Item -ItemType Directory -Path $runtime | Out-Null
        foreach ($part in Get-ChildItem -LiteralPath $item.FullName | Where-Object Name -ne 'bin') {
            Copy-Item -LiteralPath $part.FullName -Destination $runtime -Recurse
        }
        $binary = Join-Path $runtime 'bin/napi-v6/win32'
        New-Item -ItemType Directory -Path $binary -Force | Out-Null
        Copy-Item -LiteralPath (Join-Path $item.FullName 'bin/napi-v6/win32/x64') -Destination $binary -Recurse
    }
}
Compress-Archive -LiteralPath $folder -DestinationPath $zip
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash
Set-Content -LiteralPath (Join-Path $dist 'SHA256SUMS.txt') -Value ($hash + '  ' + [IO.Path]::GetFileName($zip)) -Encoding ascii
Write-Output $hash
