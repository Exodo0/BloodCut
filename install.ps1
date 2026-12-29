param(
    [string]$InstallRoot,
    [switch]$NoShortcut
)
$ErrorActionPreference = 'Stop'
if (!$InstallRoot) {
    $version = (Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'package.json') | ConvertFrom-Json).version
    $InstallRoot = Join-Path $env:LOCALAPPDATA "Programs\BloodCut-$version"
}
foreach ($tool in @('node','ffmpeg','ffprobe')) {
    if (!(Get-Command $tool -ErrorAction SilentlyContinue)) { throw "Instala $tool y añádelo a PATH antes de continuar." }
}
if (Test-Path -LiteralPath $InstallRoot) { throw "La carpeta ya existe. Elige otra con -InstallRoot: $InstallRoot" }
New-Item -ItemType Directory -Path $InstallRoot | Out-Null
foreach ($name in @('public','assets','blood','desktop','tests','node_modules','package.json','package-lock.json','start-bloodcut.ps1','stop-bloodcut.ps1','package-release.ps1','README.md','PARITY.md','LICENSE','THIRD-PARTY-NOTICES.md')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $InstallRoot -Recurse
}
Get-ChildItem -LiteralPath $PSScriptRoot -File -Filter '*.mjs' | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination $InstallRoot
}
if (!$NoShortcut) {
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'BloodCut.lnk'))
    $shortcut.TargetPath = Join-Path $InstallRoot 'desktop\bin\BloodCut.exe'
    $shortcut.WorkingDirectory = $InstallRoot
    $shortcut.IconLocation = (Join-Path $InstallRoot 'assets\bloodcut.ico')
    $shortcut.Save()
}
Write-Output "BloodCut instalado en $InstallRoot"
