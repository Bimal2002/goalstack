<#
  Puts a GoalStack logo pack into both apps: Windows icons (app, tray, installer, Store tiles),
  the Android launcher icon, the phone app's own icon and the README logo.

      powershell -ExecutionPolicy Bypass -File scripts\apply-logo.ps1 -LogoDir path\to\goalstack-logo
  The folder is the unzipped logo pack (goalstack-icon.svg, png\goalstack-1024.png, android\...).
  Then build again (release.ps1 / store-msix.ps1).
#>
param([Parameter(Mandatory = $true)][string]$LogoDir)
$ErrorActionPreference = "Stop"
function Fail($t) { Write-Host "ERROR: $t" -ForegroundColor Red; exit 1 }
$Root = Split-Path -Parent $PSScriptRoot
$L = (Resolve-Path $LogoDir).Path
foreach ($f in "png\goalstack-1024.png", "goalstack-icon.svg", "android\ic_launcher-mdpi.png") {
  if (-not (Test-Path (Join-Path $L $f))) { Fail "$f is missing in $L" }
}

# Windows: tauri icon redraws icon.ico, the PNG sizes and the Store tiles (Square*Logo, StoreLogo).
Push-Location (Join-Path $Root "desktop")
npx tauri icon (Join-Path $L "png\goalstack-1024.png")
if ($LASTEXITCODE -ne 0) { Pop-Location; Fail "tauri icon failed." }
# Use the hand-made .ico (sharper at 16-48 px) when the pack has one.
if (Test-Path (Join-Path $L "goalstack.ico")) { Copy-Item (Join-Path $L "goalstack.ico") "src-tauri\icons\icon.ico" -Force }
Remove-Item "src-tauri\icons\android", "src-tauri\icons\ios" -Recurse -Force -ErrorAction SilentlyContinue
Pop-Location

# Android launcher: legacy PNGs plus adaptive-icon layers.
$res = Join-Path $Root "android\focusup-android\app\src\main\res"
foreach ($d in "mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi") {
  $dir = Join-Path $res "mipmap-$d"; New-Item -ItemType Directory -Force $dir | Out-Null
  Copy-Item (Join-Path $L "android\ic_launcher-$d.png") "$dir\ic_launcher.png" -Force
  if (Test-Path (Join-Path $L "android\foreground-$d.png")) {
    Copy-Item (Join-Path $L "android\foreground-$d.png") "$dir\ic_launcher_foreground.png" -Force
    Copy-Item (Join-Path $L "android\background-$d.png") "$dir\ic_launcher_background.png" -Force
  }
}
if (Test-Path (Join-Path $L "android\foreground-mdpi.png")) {
  $any = Join-Path $res "mipmap-anydpi-v26"; New-Item -ItemType Directory -Force $any | Out-Null
  $xml = "<?xml version=`"1.0`" encoding=`"utf-8`"?>`n<adaptive-icon xmlns:android=`"http://schemas.android.com/apk/res/android`">`n  <background android:drawable=`"@mipmap/ic_launcher_background`" />`n  <foreground android:drawable=`"@mipmap/ic_launcher_foreground`" />`n</adaptive-icon>`n"
  [System.IO.File]::WriteAllText("$any\ic_launcher.xml", $xml, (New-Object System.Text.UTF8Encoding($false)))
}

# Phone app (web part): its own icon, and the README logo.
$web = Join-Path $Root "android\focusup-app"
Copy-Item (Join-Path $L "goalstack-icon.svg") "$web\icon.svg" -Force
if (Test-Path (Join-Path $L "png\goalstack-256.png")) { Copy-Item (Join-Path $L "png\goalstack-256.png") "$web\icon-192.png" -Force }
if (Test-Path (Join-Path $L "png\goalstack-512.png")) { Copy-Item (Join-Path $L "png\goalstack-512.png") "$web\icon-512.png" -Force }
New-Item -ItemType Directory -Force (Join-Path $Root "docs") | Out-Null
Copy-Item (Join-Path $L "goalstack-icon.svg") (Join-Path $Root "docs\logo.svg") -Force
Copy-Item (Join-Path $L "png\store-300.png") (Join-Path $Root "store\store-logo-300.png") -Force -ErrorAction SilentlyContinue
Write-Host "Logo applied. Build again to see it in the apps." -ForegroundColor Green
