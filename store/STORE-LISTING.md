# GoalStack on the Microsoft Store

Everything to paste into Partner Center, plus the steps. Screenshots are in `store/screenshots/` (1920x1080 PNG).

## 1. Create the account and reserve the name (once)
1. Go to https://storedeveloper.microsoft.com and choose **Individual**. Sign in with a personal Microsoft account (not a work account). Individual accounts are free. You verify with an ID card and a selfie.
2. In Partner Center (https://partner.microsoft.com/dashboard/apps-and-games/overview) choose **Apps and games > New product > MSIX or PWA app**.
3. Reserve the name **GoalStack**. If it's taken, try **GoalStack Planner**.
4. Open the app's **Product management > Product identity** page. Copy these three values:
   - **Package/Identity/Name** (like `12345YourName.GoalStack`)
   - **Package/Identity/Publisher** (like `CN=ABCD1234-...`)
   - **Package/Properties/PublisherDisplayName** (your publisher name)

## 2. Build the package
In the goalstack folder:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\store-msix.ps1 -Version 0.2.2 -IdentityName "<Package/Identity/Name>" -Publisher "<Package/Identity/Publisher>" -PublisherDisplayName "<PublisherDisplayName>"
```
This makes `release\store\GoalStack-0.2.2.msix`. Don't sign it: the Store signs it for free.
Each new upload needs a higher version (0.2.3, 0.3.0 ...). The Store updates people's apps automatically.

## 3. Fill in the submission
**Pricing and availability:** Free. Markets: all, or start with India.

**Properties**
- Category: **Productivity**. Subcategory: none.
- Privacy policy URL: `https://github.com/Bimal2002/goalstack/blob/master/PRIVACY.md`
- Website: `https://github.com/Bimal2002/goalstack`
- Support contact: `https://github.com/Bimal2002/goalstack/issues`
- System requirements: Windows 10 version 2004 or later, x64. Minimum 4 GB memory.
- Does the app access, collect or transmit personal information? **No** (all data stays on the device; Drive backup goes to the user's own Drive).

**Age ratings (IARC questionnaire):** category **Productivity / Utility**. Answer **No** to everything: violence, fear, sexuality, gambling, language, controlled substances, crude humour, user-to-user interaction or content sharing, sharing the user's location, digital purchases, unrestricted internet browsing. Expected result: **3+ / Everyone**.

**Packages:** upload `GoalStack-0.2.2.msix`. Device family: Windows 10/11 Desktop.

**Restricted capability (runFullTrust):** Partner Center asks why. Paste:
> GoalStack is a desktop (Win32) app built with Tauri. It needs full trust to run as a normal desktop program: it shows desktop widgets and an animated wallpaper behind the desktop icons, sets the Windows wallpaper when the user asks, shows a full-screen alarm, and links to the user's phone over the local network.

**Store listing (English)**

Short title: GoalStack

Short description (up to 100 characters):
> Plan your year, month, week and day. Focus timer, alarms, widgets and a live animated wallpaper.

Description:
> GoalStack turns big life goals into today's three wins, keeps you focused while you work, and puts your progress right on your desktop.
>
> PLAN YOUR LIFE, LIVE YOUR DAY
> • Year, month, week and day plans that feed into each other, so finishing today's task moves your bigger goals.
> • Life areas (health, career, money, relationships, learning and more) with progress and pace: see where you should be by now.
> • Habits with streaks, a daily score, a weekly review and a year recap.
>
> FOCUS
> • Pomodoro, deep work and custom timers.
> • Focus guard pauses distracting apps and websites during a session.
> • Focus sounds made by the app: brown, pink and white noise, rain and ocean waves. They work offline.
> • Focus with a friend: share a code and both timers start together.
>
> YOUR DESKTOP, YOUR GOALS
> • Desktop widgets for your top 3, timer, day score, habits, countdowns and more.
> • An animated wallpaper behind your icons with your goals and timer, or set any GoalStack scene as your normal wallpaper.
> • Full-screen alarms and gentle reminders.
>
> PRIVATE BY DESIGN
> • No account and no GoalStack server. Everything stays on your PC.
> • Optional backup and sync to your own Google Drive.
> • Pair the free GoalStack Android app over your Wi-Fi for wake-up alarms with steps and short-video limits.
>
> English and Hindi.

What's new in this version:
> Google sign-in for Drive backup, Hindi, focus with a friend, focus sounds, and wallpaper fixes.

Features (up to 20, one per line):
> Year, month, week and day planning
> Life areas with progress and pace
> Habits, streaks and daily score
> Pomodoro and deep-work focus timer
> Focus guard for apps and websites
> Offline focus sounds
> Focus with a friend
> Desktop widgets
> Animated wallpaper behind your icons
> Full-screen alarms
> Weekly review and year recap
> Optional Google Drive backup
> Phone app link over Wi-Fi
> English and Hindi

Search terms (up to 7): goal planner, habit tracker, pomodoro, focus timer, daily planner, desktop widgets, live wallpaper

Screenshots: upload `today.png`, `year.png`, `week.png`, `month.png`, `focus.png`, `wallpaper.png`, `insights.png` in that order.
Logos: Partner Center takes the app tile icons from the package. For the listing's 1:1 box art use `desktop/src-tauri/icons/icon.png` if asked.

## 4. Before you submit
- Install the .msix on your PC once. Double-click it after the Store has signed it, or use the "Download" link Partner Center gives for the signed package after certification.
- Note: the Store version keeps its data in its own place, so it does not see data from the installer (.exe) version. Move it with Settings > Your data > Export backup, then Import backup, or with Google Drive backup.

## How the Store version differs
| | Installer (.exe) | Microsoft Store |
|---|---|---|
| Updates | GoalStack checks GitHub and asks you | The Store updates it by itself |
| Start with Windows | Switch in GoalStack Settings | Windows Settings > Apps > Startup |
| Wallpaper, widgets, alarms, focus guard, phone link | Same | Same |
| Signing / SmartScreen warning | Unsigned, shows "unknown publisher" | Signed by Microsoft, no warning |
