<p align="center"><img src="docs/logo.svg" width="96" alt="GoalStack logo"></p>

# GoalStack

Two apps that work together, with no GoalStack account and no server:

| Folder | App | Builds |
|---|---|---|
| [`desktop/`](desktop/) | **GoalStack** for Windows: goals by day, week, month and year, focus timer, alarms, desktop widgets, animated wallpaper | `.exe` installer (Tauri 2 + React) |
| [`android/`](android/) | **GoalStack** for Android: morning alarm you must prove you're awake for, short-video limits, the Today planner | `.apk` (Java + WebView) |

The phone and the PC pair with a QR code and sync over home Wi-Fi. The desktop can also back up to your own Google Drive.

## Build

- Desktop: see [desktop/README.md](desktop/README.md). In short: `cd desktop`, `npm ci`, `npm run tauri build`.
- Android: see [android/README.md](android/README.md). The phone screens live in `android/focusup-app` and are copied into the APK by `android/focusup-android`.

## Release (both apps, one command)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\release.ps1 -Version 0.2.0
```

It sets the version in both apps, builds the Windows installer and the signed APK, commits, tags `v0.2.0`, pushes, and creates a GitHub release with both files attached. Add `-Draft` to check the release before it goes public, `-SkipPush` to only build, or `-Notes "..."` for your own release notes.

One-time setup:
1. Install GitHub CLI and sign in: `winget install GitHub.cli`, then `gh auth login`.
2. Keep the Android signing files in `android/focusup-android/` (`focusup-release.jks` and `keystore.properties`). They are ignored by git and the script refuses to commit them. **Back them up somewhere safe:** without them you cannot publish updates that install over the old app.

You can also build only the Windows installer on GitHub's servers: Actions > "Build Windows installer" > Run workflow.
