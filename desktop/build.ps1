$ErrorActionPreference = 'Stop'
$bin = Join-Path $PSScriptRoot 'bin'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler)) { throw 'Se requiere el compilador .NET Framework de Windows.' }
foreach ($name in @('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll')) {
    if (!(Test-Path -LiteralPath (Join-Path $bin $name))) { throw "Falta $name en desktop/bin." }
}
$arguments = @(
    '/nologo', '/target:winexe', '/platform:x64',
    "/out:$bin\BloodCut.exe",
    "/win32icon:$PSScriptRoot\..\assets\bloodcut.ico",
    '/reference:System.dll', '/reference:System.Core.dll',
    '/reference:System.Drawing.dll', '/reference:System.Windows.Forms.dll',
    "/reference:$bin\Microsoft.Web.WebView2.Core.dll",
    "/reference:$bin\Microsoft.Web.WebView2.WinForms.dll",
    (Join-Path $PSScriptRoot 'Program.cs')
)
& $compiler @arguments
if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación de la ventana de escritorio.' }
