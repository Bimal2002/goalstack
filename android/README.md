# GoalStack

**Get up. Stay focused.** GoalStack is one Android app with two halves that work together:

1. **RiseProof alarm**: the alarm only stops after you complete the steps you picked (scan a code, walk, blink, gestures, math and more), each checked by the phone.
2. **Reel counter and blocker**: counts the short videos you watch in **Instagram Reels, YouTube Shorts and TikTok**, shows the number on a home-screen dial, and locks those feeds when your own limits say so.

They connect: short videos stay **locked until your morning routine is done** (plus a protected first hour), can lock again for a **wind-down before your next alarm**, and when you're over your budget you can **earn a few minutes back** by walking, shaking the phone, blinking or solving math.

Everything stays on the phone: no account, no server, no tracking. Only daily numbers are saved.

- App ID: `com.focusup.app` · Version 1.1 · Android 8.0+ (targets Android 16, API 36)
- **`GoalStack-1.1-simple.apk`**: installs normally from a file. Blocks the **whole** Instagram / YouTube / TikTok app when your limits say so, and estimates reels from time spent.
- **`GoalStack-1.1.apk`** (full): adds the exact **reel counter** that blocks only Reels/Shorts. Google Play Protect blocks installing this one from a file in some countries (see below), so install it over USB or from Google Play.
- Both use the same key, so you can install the full one over the simple one later and keep your alarms.
- `focusup-app/`: the app's screens (HTML/JS/CSS, same as RiseProof's, plus the focus screens)
- `focusup-android/`: the Android side (alarms, reel counter, widget, Quick Settings tile) and build scripts

### New in this version (not built into an APK yet)
- **Same look as GoalStack**: serif headings, frosted cards, 8 backgrounds and 6 accent colours (Settings > Appearance), line icons instead of emoji.
- **Today**: a light planner on the home screen with your top 3, habits, quick add and the shared day score
  (top 3 30, habits 25, focus 20, morning alarm proved 15, under the reel budget 10; a day is won at 70).
- **Connect to PC**: Settings > Your PC scans the QR code in GoalStack (Settings > Phone). Tasks, habits, the alarm result and the reel count
  sync over the home Wi-Fi only. A focus session on the PC locks Reels and Shorts here too, checked when you open a short-video feed.
  Only `PcLink.java` makes network requests, and only to a private network address from the pairing code; the page still can't reach the network.

---

## 1. Install and set up on a phone

### Why Google blocked the first APK
Play Protect's *enhanced fraud protection* (India, Brazil, Singapore, Thailand and other countries) blocks any app that
declares an **Accessibility Service** when it's installed from a browser, WhatsApp or a file manager. The full APK has one
(the reel counter). The **simple APK leaves it out**, so it installs like RiseProof did.

### Simple APK (recommended to start)
1. Copy `GoalStack-1.1-simple.apk` to the phone and open it. Allow "install unknown apps" if asked.
   If an older GoalStack is half-installed, uninstall it first.
2. Open GoalStack and allow **notifications**. Fix anything under **"Fix before your next alarm"**.
3. Tap **Set up blocking** on the home screen and allow both:
   - **Usage access** › GoalStack › on (lets it see which app is open)
   - **Display over other apps** › GoalStack › on (lets it show the lock screen)
4. **Test blocking**: start a **Focus 30 min** session from the home screen and open Instagram. A GoalStack lock screen
   covers it. "Go to home screen" leaves; end the focus session in GoalStack.
5. A small "GoalStack" notification stays while it's watching your limits; that's what keeps it running.
   On Xiaomi/Oppo/Vivo/Realme/OnePlus also set GoalStack's battery to **No restrictions** and allow **Autostart**.

### Full APK (exact reel counts, Reels-only blocking)
Install it over USB from your PC (USB installs aren't blocked) or via Google Play internal testing:
1. Phone: Settings › About phone › tap **Build number** 7 times › Developer options › **USB debugging** on.
2. PC: download Google's **SDK Platform-Tools** (developer.android.com/tools/releases/platform-tools), unzip, connect the phone.
3. In that folder: `adb install -r "C:\StartUp Idea\GoalStack\GoalStack-1.1.apk"` and tap **Allow** on the phone.
4. Then **turn on the reel counter**: on the home screen tap **Turn on reel counter**, read the screen, tap **I agree, open settings**,
   then tap **GoalStack reel counter** and switch it on.
   - **Switch greyed out / "Restricted setting"?** Android 13+ does this for any app installed from an APK file.
     Open **Settings › Apps › GoalStack**, tap **⋮** (top right) › **Allow restricted settings**, then switch it on again.
     (The disclosure screen has an "Open App info" button for this.) Apps installed from Google Play don't need this step.
4. **Test it**: open Instagram Reels or YouTube Shorts and swipe through 3 or 4 videos, then open GoalStack. The dial should show them,
   and *Settings › Reel limits* shows "Last short video counted: … just now".
5. **Add the widget**: long-press the home screen › Widgets › GoalStack › drag **Reels today** onto the screen.
   It shows the dial (green → amber → red as you near your budget), the count per app, lock status, next alarm, and a **Focus 30 min** button.
6. **Add the Quick Settings tile** (optional): pull down the notification shade twice › ✏️ edit › drag **Focus 30 min** into your tiles.
7. **Create an alarm** like in RiseProof and press **Test now**.

### Set your limits (Settings › Reel limits)

| Setting | Default | What it does |
|---|---|---|
| Daily reel budget | 30 | 0 = just count. When you reach it, Reels/Shorts/TikTok get closed until 4 am. |
| Apps | all three | Pick which apps are counted and blocked. |
| Morning lock | on, +1 hour | From the moment your alarm rings until the routine is done, plus the extra time you choose. |
| Wind-down | off, 1 hour | Locks short videos for the chosen time before your next alarm. |
| Earn it back | walk 80 steps → 10 min, 3× a day | Unlock a little time while locked by budget, morning lock or wind-down. A focus session can't be bought off. |

When a feed is locked, GoalStack steps you **back out of Reels/Shorts** (DMs, feed, normal YouTube videos keep working) and shows the
lock screen. TikTok is sent to the home screen, since the whole app is the feed.

---

## 2. Build a new APK

`bash tools/build-apk.sh` builds the full APK; `FLAVOR=simple bash tools/build-apk.sh` builds the simple one.
Android Studio / Gradle builds the full one.

You need this every time you change the code. Always sign with the **same** `focusup-release.jks`, or Android won't install the update over the old app.

### Windows, Android Studio (recommended)
1. Install **Android Studio**, open it once so it installs the SDK.
2. **File › Open** › pick the `focusup-android` folder. Wait for Gradle sync (accept SDK 36 / licences if asked).
3. **Build › Generate Signed App Bundle or APK › APK**, key store `focusup-android\focusup-release.jks`, passwords and alias are in
   `focusup-android\keystore.properties`. Pick **release** › Create.
   Or from a terminal in `focusup-android`: `gradlew.bat assembleRelease` → `app\build\outputs\apk\release\app-release.apk`.

### Linux or WSL (no Android Studio), the way `GoalStack-1.0.apk` was built
```bash
sudo apt install openjdk-17-jdk aapt dalvik-exchange zipalign apksigner curl openssl
cd focusup-android && bash tools/build-apk.sh
```
Output: `focusup-android/GoalStack-<version>.apk`. The first run downloads the Android framework jar (~140 MB).

### Releasing an update
Raise `proofVersionCode` by 1 and set `proofVersionName` in `focusup-android/gradle.properties`, then build.

### Changing the app
- Screens and logic: `focusup-app/` (`index.html`, `app.js`, `styles.css`). You can preview them in Chrome:
  `cd focusup-app && python -m http.server 8000`, open http://localhost:8000 (counting needs the Android app).
- Android: `focusup-android/app/src/main/java/com/focusup/app/`.

**Back up `focusup-release.jks` and `keystore.properties`** somewhere safe and never share or upload them.

---

## 3. How it works

| Part | File | What it does |
|---|---|---|
| Reel counter | `ReelWatchService.java`, `res/xml/reel_watch_service.xml` | Accessibility Service that **only receives events from Instagram, YouTube and TikTok** (`packageNames`). Detects the full-screen Reels/Shorts player by its view IDs, counts a video when the vertical pager settles on a new item (or after half a screen of scrolling), and adds up minutes in the feed. Reads no text and stores no content. |
| Rules and counts | `Focus.java` | Daily counts per app (60 days kept), your limits, morning lock / wind-down / focus / earned-time logic. The day resets at 4 am. |
| Blocking | `ReelWatchService.maybeBlock` | When locked: Back (Instagram, YouTube) or Home (TikTok), then opens GoalStack's lock screen. Never blocks Settings, uninstall or the accessibility switch. |
| Simple mode | `AppWatchService.java` | Foreground service; with **Usage access** it reads which app is in front once a second (screen on only), adds up minutes in Instagram/YouTube/TikTok, and when locked covers the app with a full-screen GoalStack view (**Display over other apps**). Reels ≈ seconds ÷ 24. Stops itself when the reel counter is on. |
| Widget | `FocusWidget.java`, `res/layout/widget_focus.xml` | Draws the dial and updates after new videos are counted, on app open and every 30 minutes. |
| Quick Settings tile | `FocusTile.java` | One tap: 30-minute focus session. |
| Alarm link | `AlarmReceiver.java` → `Focus.alarmFired`; web app → `routineDone` | Starts the morning lock when an alarm rings; the protected hour starts when the routine is done. |
| Alarms | `Scheduler.java`, `RingService.java`, `BootReceiver.java` | Unchanged from RiseProof (exact `setAlarmClock` alarms, ringing service, reboot handling). |
| Bridge | `ProofBridge.java` | The only methods the page can call; inputs validated. |

### Known limits of version 1.0
- **App updates can break detection.** Instagram and YouTube sometimes rename their screens' view IDs. If counting stops, check
  *Settings › Reel limits* ("Last short video counted"), then add the new IDs to `IG_IDS` / `YT_IDS` in `ReelWatchService.java`.
  TikTok is counted whenever its feed scrolls, so its profile/search screens may add a few extra.
- Some phone makers (Xiaomi, Oppo, Vivo, Realme…) stop accessibility services to save battery. Set GoalStack's battery use to
  "No restrictions"/allow Autostart; the home screen warns when the counter is on but not running.
- Not yet: Facebook / Snapchat / regional apps, Chrome (youtube.com/shorts), iOS, family plan.

---

## 4. Privacy and Google Play

- No data leaves your home. The WebView loads only bundled files; every outside request is blocked. The only network use is the optional sync with your own PC on the same Wi-Fi (`PcLink.java`, private addresses only). No analytics, ads or accounts.
- Permissions: the RiseProof set (camera, notifications, exact alarm, full-screen alarm, foreground service, vibrate, wake lock,
  boot completed, internet for WebView only) plus the **Accessibility Service** you turn on yourself.
- **Before publishing on Google Play** (Accessibility use is reviewed closely):
  1. `isAccessibilityTool="false"` is already declared. In Play Console fill in the **Accessibility API declaration**:
     "Counts and optionally blocks the short-video feeds the user selects (digital wellbeing). Core feature, user-enabled, on-device only."
  2. The in-app disclosure (before Settings opens, with an "I agree" button) is already in place; keep it.
  3. Record a short **video** of: disclosure → enabling → counting → lock screen, and link it in the declaration.
  4. Data safety form: "No data collected, no data shared" (true for this build).
  5. Also declare USE_EXACT_ALARM / full-screen intent under "Alarm clock app", as for RiseProof.
  6. Expect at least one review round. Plan B: publish without the Accessibility part (alarm only) and keep the APK for the full app.
- Android developer verification (rolling out 2026–2027): register as a developer before sharing the APK widely.
