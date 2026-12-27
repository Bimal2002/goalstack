<#
  GoalStack release: build the Windows installer and the Android APK, push the
  code to GitHub, and publish a GitHub release with both files attached.

  Run from the goalstack folder:
      powershell -ExecutionPolicy Bypass -File scripts\release.ps1 -Version 0.2.0
  Options:
      -Notes "text"        release notes (default: GitHub writes them from the commits)
      -NotesFile path      release notes from a Markdown file
      -SkipApk             desktop only
      -SkipPush            build and collect the files, but do not push or publish
      -Draft               create the release as a draft, so you can check it first

  One-time setup: install GitHub CLI and sign in (gh auth login). The Android
  signing key (focusup-release.jks + keystore.properties) and any .env with a
  Google client stay on this PC: the script refuses to commit them.

  On a PC with little memory (like 8 GB) the build runs one compile job at a
  time. The first build takes 20 to 30 minutes; later ones are much faster.
#>
param(
  [Parameter(Mandatory = $true)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version,
  [string]$Notes = "",
  [string]$NotesFile = "",
  [switch]$SkipApk,
  [switch]$SkipPush,
  [switch]$Draft
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Desk = Join-Path $Root "desktop"
$AndroidDir = Join-Path $Root "android\focusup-android"
Set-Location $Root
$Tag = "v$Version"
$Out = Join-Path $Root "release\$Tag"

# Windows PowerShell's Set-Content -Encoding utf8 adds a BOM, which breaks tauri.conf.json: write without one.
function Write-Utf8($path, $text) { [System.IO.File]::WriteAllText((Resolve-Path $path), $text, (New-Object System.Text.UTF8Encoding($false))) }
function Step($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }
function Fail($t) { Write-Host "ERROR: $t" -ForegroundColor Red; exit 1 }

# ---------- Checks before anything changes ----------
Step "Checking tools"
foreach ($c in @("git", "npm", "cargo")) { if (-not (Get-Command $c -ErrorAction SilentlyContinue)) { Fail "$c is not installed or not on PATH." } }
if (-not $SkipPush) {
  if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { Fail "GitHub CLI (gh) is not installed. Get it from https://cli.github.com" }
  gh auth status 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) { Fail "GitHub CLI is not signed in. Run: gh auth login" }
  if (git tag --list $Tag) { Fail "Tag $Tag already exists. Pick a new version." }
}

# ---------- Version numbers ----------
Step "Setting version $Version"
Set-Location $Desk
$conf = "src-tauri\tauri.conf.json"
Write-Utf8 $conf ((Get-Content $conf -Raw) -replace '"version":\s*"[^"]+"', "`"version`": `"$Version`"")
$pkg = Get-Content package.json -Raw
$pkg = [regex]::Replace($pkg, '"version":\s*"[^"]+"', "`"version`":`"$Version`"", 1)
Write-Utf8 package.json $pkg
$cargo = Get-Content src-tauri\Cargo.toml -Raw
$cargo = [regex]::Replace($cargo, '(?m)^version\s*=\s*"[^"]+"', "version = `"$Version`"", 1)
Write-Utf8 src-tauri\Cargo.toml $cargo

New-Item -ItemType Directory -Force $Out | Out-Null

# ---------- Windows installer ----------
Step "Building the Windows installer (low-memory mode)"
if (-not (Test-Path "node_modules")) { npm ci; if ($LASTEXITCODE -ne 0) { Fail "npm ci failed." } }
$env:CARGO_BUILD_JOBS = "1"
$env:CARGO_INCREMENTAL = "0"
$env:CARGO_PROFILE_RELEASE_DEBUG = "0"
$env:CARGO_PROFILE_RELEASE_LTO = "false"
$env:CARGO_PROFILE_RELEASE_CODEGEN_UNITS = "16"
# Google sign-in: the client is built in from desktop\.env (kept out of git). Without it the Drive section is hidden.
$envFile = Join-Path $Desk ".env"
if (-not ((Test-Path $envFile) -and (Select-String -Path $envFile -Pattern '^VITE_GOOGLE_CLIENT_ID=\S+' -Quiet))) {
  Write-Host "Note: desktop\.env has no VITE_GOOGLE_CLIENT_ID, so this build has no Google Drive backup. See desktop\README.md." -ForegroundColor Yellow
}
# Auto-update: the installer is signed with the update key so installed apps accept it.
# The private key stays outside the repo (back it up: without it, installed apps can't update).
$UpdateKey = Join-Path $HOME ".tauri\goalstack-updater.key"
if (-not (Test-Path $UpdateKey)) { Fail "Update signing key not found at $UpdateKey. Restore it from your backup (or create a new one with: npx tauri signer generate -w `"$UpdateKey`", then put the new .pub text in desktop\src-tauri\tauri.conf.json; older installs then need a manual reinstall)." }
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content $UpdateKey -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""
npm run tauri build
if ($LASTEXITCODE -ne 0) { Fail "Desktop build failed." }
Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY -ErrorAction SilentlyContinue
$setup = Get-ChildItem "src-tauri\target\release\bundle\nsis\*_${Version}_x64-setup.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $setup) { $setup = Get-ChildItem "src-tauri\target\release\bundle\nsis\*setup.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1 }
$exeOut = Join-Path $Out "GoalStack-$Version-setup.exe"
Copy-Item $setup.FullName $exeOut -Force
Write-Host "Installer: $exeOut"
$sigFile = "$($setup.FullName).sig"
if (-not (Test-Path $sigFile)) { Fail "The update signature ($sigFile) was not made." }
$Repo = (gh repo view --json nameWithOwner -q .nameWithOwner 2>$null)
if (-not $Repo) { $Repo = "Bimal2002/goalstack" }
$latest = [ordered]@{
  version  = $Version
  notes    = $(if ($Notes) { $Notes } else { "GoalStack $Version" })
  pub_date = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
  platforms = @{ "windows-x86_64" = @{ signature = (Get-Content $sigFile -Raw).Trim(); url = "https://github.com/$Repo/releases/download/v$Version/GoalStack-$Version-setup.exe" } }
}
$latestOut = Join-Path $Out "latest.json"
Write-Utf8 (New-Item -ItemType File -Force $latestOut).FullName ($latest | ConvertTo-Json -Depth 5)
Write-Host "Update manifest: $latestOut"
Set-Location $Root

# ---------- Android APK ----------
$apkOut = $null
if (-not $SkipApk) {
  Step "Building the Android APK"
  if (-not (Test-Path "$AndroidDir\gradlew.bat")) { Fail "Android project not found at $AndroidDir (or use -SkipApk)." }
  if (-not (Test-Path "$AndroidDir\keystore.properties")) { Fail "android\focusup-android\keystore.properties is missing, so the APK cannot be signed. Copy it and focusup-release.jks there (they stay out of git)." }
  if (-not $env:JAVA_HOME -or -not (Test-Path "$env:JAVA_HOME\bin\java.exe")) {
    $jdk = Get-ChildItem "C:\Program Files\Java", "C:\Program Files\Eclipse Adoptium" -Directory -ErrorAction SilentlyContinue |
      Where-Object { Test-Path "$($_.FullName)\bin\java.exe" } | Select-Object -First 1
    if (-not $jdk -and (Test-Path "C:\Program Files\Android\Android Studio\jbr\bin\java.exe")) { $jdk = Get-Item "C:\Program Files\Android\Android Studio\jbr" }
    if (-not $jdk) { Fail "No Java (JDK 17 or newer) found. Install one or set JAVA_HOME." }
    $env:JAVA_HOME = $jdk.FullName
  }
  # Android version: name = this version, code = previous code + 1.
  $gp = "$AndroidDir\gradle.properties"
  $g = Get-Content $gp -Raw
  $code = [int]([regex]::Match($g, 'proofVersionCode=(\d+)').Groups[1].Value) + 1
  $g = $g -replace 'proofVersionCode=\d+', "proofVersionCode=$code" -replace 'proofVersionName=[^\r\n]+', "proofVersionName=$Version"
  Write-Utf8 $gp $g
  $p = Start-Process -FilePath "$AndroidDir\gradlew.bat" -WorkingDirectory $AndroidDir -NoNewWindow -Wait -PassThru `
    -ArgumentList "assembleRelease", "--no-daemon", "-x", "lintVitalAnalyzeRelease", "-x", "lintVitalReportRelease", "-x", "lintVitalRelease", "`"-Dorg.gradle.jvmargs=-Xmx800m -XX:ReservedCodeCacheSize=64m -XX:+UseSerialGC -XX:CICompilerCount=2`"", "-Dorg.gradle.workers.max=1"
  if ($p.ExitCode -ne 0) { Fail "Android build failed." }
  $apkOut = Join-Path $Out "GoalStack-$Version.apk"
  Copy-Item "$AndroidDir\app\build\outputs\apk\release\app-release.apk" $apkOut -Force
  Write-Host "APK: $apkOut"
}

if ($SkipPush) {
  Step "Done (not pushed). Files are in $Out"
  exit 0
}

# ---------- Commit and push ----------
Step "Committing and pushing to GitHub"
$secretPattern = '(^|/)(\.env(\..*)?|google\.json|keystore\.properties|local\.properties)$|\.(jks|keystore|pem|p12|pfx)$'
git add -A
$staged = git diff --cached --name-only
$bad = $staged | Where-Object { $_ -match $secretPattern }
if ($bad) {
  git reset -q
  Fail "These files look like secrets and must not be committed: $($bad -join ', '). Add them to .gitignore."
}
$big = $staged | Where-Object { (Test-Path $_) -and (Get-Item $_).Length -gt 50MB }
if ($big) { git reset -q; Fail "These files are over 50 MB, too big for git: $($big -join ', ')" }
if ($staged) { git commit -m "Release $Tag" | Out-Null }
git tag -a $Tag -m "GoalStack $Tag"
$branch = git rev-parse --abbrev-ref HEAD
git push -u origin $branch
if ($LASTEXITCODE -ne 0) { Fail "git push failed." }
git push origin $Tag
if ($LASTEXITCODE -ne 0) { Fail "Pushing the tag failed." }

# ---------- GitHub release ----------
Step "Publishing the GitHub release $Tag"
$files = @($exeOut, $latestOut)
if ($apkOut) { $files += $apkOut }
$ghArgs = @("release", "create", $Tag) + $files + @("--title", "GoalStack $Tag")
if ($NotesFile) { $ghArgs += @("--notes-file", $NotesFile) }
elseif ($Notes) { $ghArgs += @("--notes", $Notes) }
else { $ghArgs += "--generate-notes" }
if ($Draft) { $ghArgs += "--draft" }
gh @ghArgs
if ($LASTEXITCODE -ne 0) { Fail "Creating the release failed. The code and tag are pushed; run 'gh release create $Tag ...' again." }

Step "Released $Tag"
gh release view $Tag --web 2>$null
