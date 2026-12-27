# GoalStack

A Windows desktop app that turns life goals into today's plan, keeps you focused while you work, and puts your progress on your desktop as live widgets and an animated wallpaper.

*Plan your life, live your day, see your progress everywhere.*

Everything stays on your PC: no account, no server, no tracking.

![Today screen](docs/today-aurora.jpg)

## Design

- **Look:** frosted glass cards on a deep, softly lit background, an elegant serif for headings and a clean sans-serif for text, pill buttons, and one consistent line-icon set ([Lucide](https://lucide.dev)). No emoji in the interface.
- **Background setups:** 8 backdrops (Midnight, Aurora, Dusk, Deep ocean, Pine forest, Graphite, plus light Warm sand and Paper) and 6 accent colours (amber, lavender, ice, mint, coral, rose), in Settings → Appearance. Every window, widget and the Today banner follow the choice.
- **First run:** a short welcome asks your name, lets you pick a backdrop and accent, and starts you with an example plan or a blank slate.
- **Today banner:** an illustrated winter-night village. Click the string-light ornaments to light them; when all are lit, the star on the tree glows.
- **Share my day:** one click makes a story-sized card (1080×1350) of your score, streak, top 3 and year progress, to download as a PNG or copy straight into Instagram, WhatsApp or X. It is drawn on your PC; nothing is uploaded.

## What's in this first version

| Area | What it does |
|---|---|
| **Goal system** | Five linked levels: Life → Year → Month → Week → Day. Seven life areas (editable). Four goal types: yes/no (rolls up linked goals), number target, milestone checklist, habit (times per week). Progress rolls up automatically, and each goal shows a pace marker that turns amber when you fall behind the calendar. A day task can add to a number goal when ticked (for example "Read 20 pages" adds 20 to "Read 100 pages"). |
| **Tabs** | Today (plan + rearrangeable widget dashboard), Week (7-day strip + priorities), Month (score calendar + milestones), Year (area rings + goals), Life (vision per area + life in weeks), Focus, Alarms, Wallpaper, Insights, Settings. |
| **Daily score** | 0–100 from top 3 done (40), habits (30) and focus minutes vs your target (30). 70+ wins the day; streaks count won days. |
| **Focus timer** | Pomodoro 25/5 (long break every 4), deep work 50/10 and 90/15, custom, stopwatch. Each session is started on a goal and its minutes count toward it. Optional focus guard shows a calm pause screen when you open an app from your distracting list. |
| **Alarms** | Repeat by weekday, snooze, four built-in sounds plus your own MP3, full-screen ring or quiet notification, and an alarm can start a focus session on today's top task. Task reminders at a set time. |
| **Desktop widgets** | 11 widgets (Top 3, Clock & next alarm, Focus timer, Habits, Week rings, Goal bars, Year progress, Life in weeks, Countdown, Quote, Day score). Pin any of them from the dashboard (📌). They sit on the desktop behind other windows, stay clickable, snap to a 10 px grid, and come in S/M/L sizes and glass/solid/minimal styles. |
| **Animated wallpaper** | Plays behind the desktop icons. Six built-in scenes drawn in code (aurora, particles, starfield, rain on glass, ocean sunset, live sky that follows the time), your own MP4/WebM/GIF, or your own photo with slow zoom, mouse parallax or light particles. Live info layer (top 3, year progress, countdown, quote, focus timer). Time-of-day switching, a calm focus scene during sessions, evening fireworks when you win the day. Pauses for full-screen apps and on battery, 30 fps cap. One wallpaper window per monitor. |
| **Tray & hotkeys** | Lives in the tray and starts with Windows (minimised). Closing the window keeps alarms, timer, widgets and wallpaper running. `Ctrl+Alt+Space` opens quick add anywhere ("call bank tomorrow 10:30 #money !", where `!` = top 3). `Ctrl+Alt+F` starts or pauses focus. |
| **Insights** | Weekly report card with a grade, 12-month heatmap of day scores, pace of every goal (actual vs expected), and a life-area balance radar. |
| **Data** | One JSON file in `%APPDATA%\com.focusup.desk\`, saved safely, with a daily backup kept for 14 days. Export/import from Settings. |

## Defaults I chose for the open questions

The concept doc left five questions open. This version uses these defaults; each is easy to change:

1. **Name:** GoalStack.
2. **Windows:** Windows 10 and 11 (both use the same WebView2).
3. **Building:** a GitHub Actions workflow builds the installer, so your PC needs only Node.js. You can also build locally (see below).
4. **Theme:** Midnight backdrop with amber accent by default; 8 backdrops (2 light) and 6 accents in Settings.
5. **Money and language:** rupee symbol (changeable in Settings) and English.

## Run it

### Quick look in your browser (no Rust needed)

```powershell
npm install
npm run dev
```

Open http://localhost:1420. Everything works except the parts that need Windows itself (widgets on the desktop, wallpaper behind icons, focus guard, hotkeys, tray); those show a preview or a note instead. Data is kept in the browser.

### Full desktop app on your PC

One-time setup (about 6 GB):

1. Install the **Visual Studio Build Tools** with the "Desktop development with C++" workload.
2. Install **Rust** from https://rustup.rs.
3. WebView2 is already on Windows 10/11.

Then:

```powershell
npm install
npm run tauri dev
```

To build the installer: `npm run tauri build`. The setup `.exe` lands in `src-tauri\target\release\bundle\nsis\`.

### Build the installer on GitHub instead

After you push this folder to GitHub, open the repository's **Actions** tab, pick **Build Windows installer**, and click **Run workflow**. When it finishes, download the installer from the run's **Artifacts**. Pushing a tag such as `v0.1.0` also creates a draft release with the installer attached.

Without a paid code-signing certificate, Windows SmartScreen shows "unknown publisher" the first time: click **More info**, then **Run anyway**.

## How the code is organised

```
GoalStack-Desk/
├─ src/                     the screens (React + TypeScript)
│  ├─ main.tsx              one page, many windows: the URL hash picks the screen
│  ├─ App.tsx               main window with the 10 tabs
│  ├─ lib/
│  │  ├─ model.ts           data types, defaults, example plan
│  │  ├─ dates.ts           day/week/month/year period keys and ranges
│  │  ├─ progress.ts        roll-up, pace, day score, streaks
│  │  ├─ actions.ts         goal, quick-add and focus-timer actions
│  │  ├─ engine.ts          background loop in the main window: timer, alarms, reminders, guard, hotkeys
│  │  ├─ store.ts           shared state, synced between all windows, saved by the main window
│  │  ├─ platform.ts        Tauri wrappers with browser fallbacks
│  │  └─ sound.ts           alarm sounds made with Web Audio (no audio files)
│  ├─ views/                Today, Plan (week/month/year), Life, Focus, Alarms, Wallpaper, Insights, Settings
│  ├─ widgets/              the 11 widgets and the desktop-widget window manager
│  ├─ wallpaper/            canvas scenes and the wallpaper renderer with its info layer
│  └─ windows/              ring, focus guard, quick add and desktop widget windows
├─ src-tauri/               the Windows core (Rust, Tauri 2)
│  ├─ src/lib.rs            data file + backups, tray, start with Windows, wallpaper windows
│  └─ src/win.rs            behind-the-icons wallpaper layer, full-screen/battery checks, foreground app
├─ scripts/make-icon.mjs    draws the app icon
└─ .github/workflows/       Windows installer build
```

## Phone link (GoalStack for Android)

Settings > Phone pairs the GoalStack phone app with a QR code. After that the two stay in step over the home Wi-Fi, with no account and nothing sent to the internet:

- today's tasks, top 3 and habits sync both ways (the newer change wins);
- the phone reports its morning alarm result and short-video count, which count towards the shared day score;
- a focus session on the PC locks Reels and Shorts on the phone for the same time, and a focus started from the phone's Quick Settings tile starts one here.

The shared day score is the same on both: top 3 (30), habits (25), focus minutes (20), morning alarm proved (15), under the reel budget (10). Parts with nothing to measure are left out, so without a phone nothing changes. A day is won at 70.

How it works: `src-tauri/src/phone.rs` opens a small HTTP server only after a phone is paired. It answers only devices on the home network that send the pairing key, and hands each sync to `src/lib/phone.ts`, which merges it. Windows asks once whether GoalStack may use the network: allow Private networks.

## Google sign-in and Drive backup (set up once by the app's owner)

Your customers only ever see one **Sign in with Google** button, on the PC (Settings > Google Drive backup and sync) and on the phone (Settings). After they sign in, GoalStack copies their plan to a hidden app folder in **their own** Google Drive and keeps the phone and PC in step. GoalStack can't see their other Drive files (it asks only for the `drive.appdata` permission), and there is no GoalStack server.

To make that button work, you, as the owner, create one Google sign-in client and build it into the apps. **Until you do, the Drive section is hidden** on the PC and the phone, so customers never see anything they can't use.

### 1. Google Cloud project (about 15 minutes)
1. Open https://console.cloud.google.com/ and create a project named **GoalStack**.
2. **APIs & Services > Library**: search **Google Drive API** and click **Enable**.
3. **Google Auth Platform > Branding**: app name **GoalStack**, your support email, and the developer contact email. Add these links:
   - App home page: `https://github.com/Bimal2002/goalstack`
   - Privacy policy: `https://github.com/Bimal2002/goalstack/blob/master/PRIVACY.md`
   Leave the logo empty. Adding one makes Google ask for brand verification.
4. **Google Auth Platform > Audience**: choose **External**.
5. **Google Auth Platform > Data access**: add the scope `https://www.googleapis.com/auth/drive.appdata` ("See, create, and delete its own configuration data in your Google Drive"). Google lists it as **non-sensitive**.
6. **Google Auth Platform > Audience > Publish app** (to "In production"). With only non-sensitive scopes Google doesn't make you go through app verification, so any Google account can sign in. While the app is still "Testing", only the test users you add can sign in, and their sign-in expires after 7 days.

### 2. Windows client
1. **Clients > Create client > Desktop app**, named "GoalStack Windows". Copy the **Client ID** and **Client secret**.
2. Create a file named `.env` in the `desktop` folder, next to `package.json`, on your PC only:
   ```
   VITE_GOOGLE_CLIENT_ID=1234-abc.apps.googleusercontent.com
   VITE_GOOGLE_CLIENT_SECRET=GOCSPX-...
   ```
   `.env` is in `.gitignore` and `release.ps1` refuses to commit it. Google doesn't treat a desktop app's secret as a real secret, because it ships inside the app, but keep it out of the public repo anyway.
3. For builds on GitHub Actions, add repository secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` under Settings > Secrets and variables > Actions. The workflow passes them to the build.

### 3. Android client
1. **Clients > Create client > Android**, named "GoalStack Android":
   - Package name: `com.focusup.app` (the app's internal id, unchanged after the rename).
   - SHA-1: `90:5B:60:F4:7B:A7:48:26:C0:97:AC:8C:55:05:00:C2:03:18:99:B6` (the release key's fingerprint. It's public, not a secret. For another key, run `keytool -list -v -keystore focusup-release.jks`).
   Nothing gets copied into the phone app: Google recognises it by package name and fingerprint.
2. Turn the phone's sign-in on: add the line `googleDrive=true` to `android/focusup-android/keystore.properties` (local only, never committed), or set the environment variable `GOALSTACK_GOOGLE_DRIVE=true`.
3. If you later publish on Google Play with Play App Signing, add a second Android client with the SHA-1 that Play Console shows under App signing.

### 4. Build and release
Run `scripts\release.ps1` as usual. If `.env` is missing, it warns you that the build will have no Drive section. Installs made before this have no built-in client, so customers need the new version.

### How it works
- PC: backs up every 10 minutes when something changed. It keeps the latest copy plus one copy per day for 14 days, and any of them can be restored. The sign-in is stored in `google.json` in the app's data folder. It is never included in exports or Drive copies.
- Phone and PC sync: the phone writes `goalstack-sync-phone.json` and the PC answers with `goalstack-sync-pc.json` every 3 minutes in that hidden folder. Both must use the same Google account. Wi-Fi sync works without any of this.
- The phone also uses Android's own backup to the Google account (Settings > Google > Backup on the phone).

## Good to know

- **Alarms only ring while the PC is on and awake.** Morning wake-up stays the phone's job (GoalStack on Android).
- **The wallpaper layer** uses the same Explorer trick as Lively Wallpaper. Windows 11 24H2 changed that layer and the code handles both layouts, but it is the part most worth testing on your PC first. Turning the wallpaper off restores your normal one.
- **Focus guard** only reads the name of the program in front (for example `steam.exe`), never what is on screen.

## Next phases (from the concept doc)

- **Phase 5, reviews:** guided morning, evening, Sunday, monthly and yearly reviews.
- **Phase 6, GoalStack link:** QR pairing with the Android app over home Wi-Fi, a "Phone today" widget, focus everywhere, and a combined day-won score.
- Later: website blocking during focus, a Windows wake timer for alarms, SQLite storage if the data grows large, and a scene gallery.
#   g o a l s t a c k 
 
 