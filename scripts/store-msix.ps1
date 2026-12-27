<#
  Builds GoalStack as an MSIX package for the Microsoft Store.
  The Store signs the package for you, so no certificate is needed.

  Run from the goalstack folder, with the three values from Partner Center
  (your app > Product management > Product identity):
      powershell -ExecutionPolicy Bypass -File scripts\store-msix.ps1 -Version 0.2.2 `
        -IdentityName "12345YourName.GoalStack" `
        -Publisher "CN=ABCD1234-5678-90AB-CDEF-1234567890AB" `
        -PublisherDisplayName "Your publisher name"

  Output: release\store\GoalStack-<version>.msix  (upload it in Partner Center > Packages)
  Use -SkipBuild to package the app you built last.

  New logo: in desktop, run `npx tauri icon path\to\logo.png` (1024x1024 PNG). That redraws every icon,
  including the Store tiles this script uses. Then build again.
#>
param(
  [Parameter(Mandatory = $true)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version,
  [Parameter(Mandatory = $true)][string]$IdentityName,
  [Parameter(Mandatory = $true)][ValidatePattern('^CN=')][string]$Publisher,
  [Parameter(Mandatory = $true)][string]$PublisherDisplayName,
  [switch]$SkipBuild
)
$ErrorActionPreference = "Stop"
function Step($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }
function Fail($t) { Write-Host "ERROR: $t" -ForegroundColor Red; exit 1 }
function Esc($t) { [System.Security.SecurityElement]::Escape($t) }

$Root = Split-Path -Parent $PSScriptRoot
$Desk = Join-Path $Root "desktop"
$Out = Join-Path $Root "release\store"
$Layout = Join-Path $Out "layout"

$makeappx = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\makeappx.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $makeappx) { Fail "makeappx.exe not found. Install the Windows 10/11 SDK (Visual Studio Installer > Individual components > Windows SDK)." }

if (-not $SkipBuild) {
  Step "Building GoalStack $Version (app only, no installer)"
  Set-Location $Desk
  if (-not (Test-Path "node_modules")) { npm ci; if ($LASTEXITCODE -ne 0) { Fail "npm ci failed." } }
  $env:CARGO_BUILD_JOBS = "1"; $env:CARGO_INCREMENTAL = "0"; $env:CARGO_PROFILE_RELEASE_DEBUG = "0"
  $env:CARGO_PROFILE_RELEASE_LTO = "false"; $env:CARGO_PROFILE_RELEASE_CODEGEN_UNITS = "16"
  npm run tauri build -- --no-bundle
  if ($LASTEXITCODE -ne 0) { Fail "Build failed." }
  Set-Location $Root
}
$exe = Join-Path $Desk "src-tauri\target\release\focusup-desk.exe"
if (-not (Test-Path $exe)) { Fail "The app was not built ($exe). Run without -SkipBuild." }

Step "Laying out the package"
if (Test-Path $Layout) { Remove-Item $Layout -Recurse -Force }
New-Item -ItemType Directory -Force "$Layout\Assets" | Out-Null
Copy-Item $exe "$Layout\GoalStack.exe"
$icons = Join-Path $Desk "src-tauri\icons"
foreach ($i in "StoreLogo", "Square44x44Logo", "Square71x71Logo", "Square150x150Logo", "Square310x310Logo") { Copy-Item "$icons\$i.png" "$Layout\Assets\$i.png" }
# Wide tile: made from the square logo, so a new logo only needs `npx tauri icon new-logo.png` in desktop.
Add-Type -AssemblyName System.Drawing
$sq = [System.Drawing.Image]::FromFile("$icons\Square150x150Logo.png")
$wide = New-Object System.Drawing.Bitmap 310, 150
$gfx = [System.Drawing.Graphics]::FromImage($wide); $gfx.Clear([System.Drawing.Color]::Transparent); $gfx.InterpolationMode = "HighQualityBicubic"
$gfx.DrawImage($sq, 80, 0, 150, 150); $gfx.Dispose(); $sq.Dispose()
$wide.Save("$Layout\Assets\Wide310x150Logo.png", [System.Drawing.Imaging.ImageFormat]::Png); $wide.Dispose()
$m = Get-Content (Join-Path $Root "store\AppxManifest.template.xml") -Raw
$m = $m.Replace("{{IDENTITY_NAME}}", (Esc $IdentityName)).Replace("{{PUBLISHER}}", (Esc $Publisher)).Replace("{{PUBLISHER_DISPLAY_NAME}}", (Esc $PublisherDisplayName)).Replace("{{VERSION}}", "$Version.0")
[System.IO.File]::WriteAllText("$Layout\AppxManifest.xml", $m, (New-Object System.Text.UTF8Encoding($false)))

Step "Packing"
$msix = Join-Path $Out "GoalStack-$Version.msix"
& $makeappx.FullName pack /o /d $Layout /p $msix
if ($LASTEXITCODE -ne 0) { Fail "makeappx failed." }
Remove-Item $Layout -Recurse -Force
Write-Host "`nStore package: $msix" -ForegroundColor Green
Write-Host "Upload it in Partner Center > your app > Packages. The Store signs it."
