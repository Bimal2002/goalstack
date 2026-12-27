# GoalStack on Google Play: everything to paste into Play Console

Build: `GoalStack-0.2.2-play.aab` (package `com.focusup.app`, version 0.2.2, versionCode 6, target API 36).
This is the **simple** version: the Accessibility reel counter is left out (see
`android/focusup-android/app/src/play/AndroidManifest.xml`). App limits work through Usage access and
Display over other apps instead. Google Drive sync is off in this build.

Rebuild: in `android/focusup-android`, run `gradlew bundlePlay` (output `app/build/outputs/bundle/play/app-play.aab`).
The full version (with the reel counter) is still built by `gradlew assembleRelease`, as before.

Play's rule (checked Dec 2026): new apps and updates must target Android 16 (API 36). GoalStack targets 36.
Source: https://support.google.com/googleplay/android-developer/answer/11926878

---

## Store listing

**App name** (30 max): `GoalStack: Goals, Alarm, Focus`

**Short description** (80 max):
`Plan your day, wake up with proof alarms, focus, and limit short-video apps.`

**Full description** (4000 max):

```
GoalStack turns big goals into today's three wins, gets you out of bed on time, and keeps your phone from eating your day.

TODAY'S TOP 3
• Pick the three tasks that would make today a win, and tick them off.
• Habits with weekly targets and streaks.
• A day score: win the day at 70.

ALARMS YOU CAN'T SNOOZE IN BED
• Choose how you prove you're up: walk a number of steps, solve maths, shake the phone, type a sentence, scan a code you put in another room, take a photo of a place, blink, smile, show a hand gesture or hold up fingers.
• A backup alarm, and your own alarm sound.
• Night mode keeps the screen ready for the alarm.

FOCUS
• Focus sessions with offline focus sounds: brown, pink and white noise, rain and ocean waves.
• Focus with a friend: share a code and both timers start together.
• Home screen widget and a Quick Settings tile.

APP LIMITS
• Set a daily time budget for Instagram, YouTube and TikTok.
• When you reach it, or during the hours you choose, GoalStack covers those apps with a calm lock screen.
• Earn extra minutes by focusing.

WORKS WITH GOALSTACK FOR WINDOWS
• Pair with the free GoalStack app for Windows over your home Wi-Fi to keep goals and focus in sync. No account needed.

PRIVATE BY DESIGN
• No account, no ads, no tracking.
• Your plans, alarms and photos stay on your phone. Camera checks run on the phone itself.

English and Hindi.
```

**App icon**: `play-icon-512.png` (512 x 512)
**Feature graphic**: `feature-graphic-1024x500.png`
**Phone screenshots**: `screenshots/` (1080 x 1920). These show the phone screens with sample data; you can replace
them with screenshots from your own phone.

**Category**: Productivity. **Tags**: Productivity, Alarm clock, Habit tracker.
**Contact email**: required, use the address you want customers to write to.
**Website**: https://github.com/Bimal2002/goalstack
**Privacy policy**: https://github.com/Bimal2002/goalstack/blob/master/PRIVACY.md

---

## App content (Policy > App content)

- **Privacy policy**: the URL above.
- **Ads**: No, the app has no ads.
- **App access**: All functionality is available without special access (no login).
- **Content rating** (IARC questionnaire): category "All other app types" (utility/productivity). Answer **No** to
  violence, sexuality, language, controlled substances, gambling, user-to-user communication, sharing location,
  digital purchases and web browsing. Expected rating: Everyone / 3+.
- **Target audience**: 18 and over (choosing under-13 brings in the Families policy). The app is not designed for children.
- **News app**: No. **Government app**: No. **Financial features**: none. **Health apps**: none (it is not a health or medical app).
- **Data safety**: see below.

### Data safety

Answer: **No, the app does not collect or share any user data.**

Why that is true for this build:
- There is no GoalStack server, no account, no analytics and no ads SDK.
- Plans, alarms, history and photos are stored only on the phone. Camera steps (photo of a place, blink, smile,
  gesture) are checked on the phone with bundled models; nothing is uploaded.
- App usage (which app is in front) is read on the phone to apply the limits the user set, and is never sent anywhere.
- Pairing with the user's own PC sends their own goals to their own computer on their local Wi-Fi. It never reaches
  the developer or a third party.
- Google Drive sync is switched off in this build. **If you later ship a build with Drive sync on**, update Data
  safety: "App activity / Other user-generated content" is transferred to the user's own Google Drive, encrypted in
  transit, optional, user can delete it.

Also answer: data is encrypted in transit (Yes, the PC link and Drive use the user's own devices/Google; if asked and
nothing is collected, this question is skipped). Users can ask for deletion: data is deleted by uninstalling or by
"Delete all data" in Settings.

---

## Sensitive permissions and declarations

Play Console asks about these when you upload the bundle.

| Permission | Why GoalStack needs it | What to answer |
|---|---|---|
| `USE_EXACT_ALARM` | Its core feature is an alarm clock that must ring at the exact minute. | Declaration: **Alarm clock app**. |
| `USE_FULL_SCREEN_INTENT` | The ringing alarm opens over the lock screen so the user can stop it with their proof step. | Declaration: **Alarm**. |
| Foreground service `mediaPlayback` (RingService) | Plays the alarm sound until the user finishes the proof step, even when the screen is off. | Type **Media playback**. Describe: "Plays the alarm sound while the alarm rings, until the user completes the wake-up task." Needs a short video link (see below). |
| Foreground service `specialUse` (AppWatchService) | Runs only when the user turns on app limits. It checks which app is in front and shows the lock screen over the apps the user chose to limit, at the times or after the budget the user set. | Type **Special use**, subtype "Digital wellbeing". Describe: "Shows a lock screen over apps the user chose to limit (Instagram, YouTube, TikTok), at the times and after the daily budget the user set. Runs only while app limits are on and the user can turn it off at any time." Needs a video link. |
| `PACKAGE_USAGE_STATS` (Usage access) | Sees which app is in front, to apply the user's own limits. Asked for only after an in-app explanation and an "I agree". Used only on the phone. | No form, but say this in the review notes. |
| `SYSTEM_ALERT_WINDOW` (Display over other apps) | Draws the lock screen over a limited app. | No form; mention in the review notes. |
| `CAMERA` | Only for the photo, blink, smile and gesture wake-up steps the user picks. | Normal runtime permission. |
| `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `VIBRATE` | Alarm notifications, re-arming alarms after a restart, waking the phone, vibration. | Nothing to declare. |

**Videos for the foreground service declaration**: record the phone screen (Android's built-in screen recorder),
upload to YouTube as Unlisted, and paste the links:
1. Alarm: set an alarm one minute ahead, lock the phone, let it ring, complete the step to stop it.
2. App limits: turn on limits with a budget of 1 minute, open Instagram or YouTube, show the GoalStack lock screen.

**Review notes** (App access / instructions for reviewers):
```
No login needed. Alarms: tap New alarm, add a step (for example Maths), save. App limits: open the Focus card, tap Set up blocking, read the explanation, tap I agree, then allow Usage access and Display over other apps. Usage data is used only on the device to apply the user's own limits and is never sent anywhere.
```

---

## App signing, Google sign-in and people who installed from GitHub

New Play apps must use **Play App Signing**. When you create the app, Play asks which key signs it for users:

- **Recommended: use your existing key.** Choose "Use existing app signing key from Java keystore" and follow
  Google's steps with the PEPK tool to upload `focusup-release.jks` (encrypted; the key stays yours). Then the Play
  version has the same signature as the APK on GitHub, so:
  - people who installed the GitHub APK can update from Play without uninstalling or losing data;
  - the Android Google sign-in client you set up (SHA-1 90:5B:60:F4:...) keeps working.
- **If you let Google create a new key** (the default), the Play version is signed differently:
  - people with the GitHub APK must uninstall it before installing from Play, which deletes the data on the phone
    unless they back it up first (Settings > Export backup) or sync it to the PC;
  - for Google sign-in, add a second Android OAuth client in Google Cloud with the **app signing key SHA-1** shown in
    Play Console (Setup > App integrity);
  - from then on, GitHub APKs and Play installs can't update each other.

Either way, the `.jks` file and its passwords become the **upload key**: keep a backup somewhere safe. If you lose it,
Play can reset an upload key, but not an app signing key you uploaded yourself.

## Testing before production (new personal accounts)

Google requires a closed test with at least 12 testers who stay opted in for 14 days before you can apply for
production. Upload the AAB to Testing > Closed testing, add the testers' Gmail addresses, share the opt-in link.
