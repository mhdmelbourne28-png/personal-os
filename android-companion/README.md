# Personal OS — Native Android Companion App & Glance Home-Screen Widget

Native Kotlin Android companion (`run.cloud.personalos.companion`) built with **Jetpack Compose**, **Android Health Connect (`1.1.0`)**, **Jetpack Glance (`1.1.1`)**, and **WorkManager**. Works for **$0** with zero Google Cloud billing upgrade required.

## What It Does
1. **Automatic Watch Wake-Up Detection:** Reads `SleepSessionRecord` (`endTime` = wake-up timestamp), `RestingHeartRateRecord`, and aggregated `StepsRecord` from **Android Health Connect** (synced from your **Nothing Smartwatch / CMF Watch** via **Nothing X**).
2. **Watch-Mirrored Exercise & Affirmations Notification:** A 15-minute `WorkManager` job fires a high-priority morning notification **once per day** right after your watch sleep session ends—delivering your readiness-adjusted workout and morning affirmations directly to your phone and Nothing Smartwatch.
3. **Jetpack Glance Home-Screen Widget:** Resizable dark-slate dashboard widget showing wake-up time, readiness score (`PEAK` / `STEADY` / `RECOVER`), daily morning affirmation, tailored workout, and 1-tap **Sync Watch** / **Open OS** controls.
4. **Full Web OS Bridge:** Launches `https://my-personal-os.cloud.run` in Chrome Custom Tabs and supports authenticated sync to `POST /api/integrations/health-connect/phone-sync`.

> **Deprecation Notice:** Legacy **Google Fit APIs are deprecated**. This app uses **Android Health Connect** exclusively.
> - Android Health Connect Get Started: https://developer.android.com/health-and-fitness/health-connect/get-started
> - Read Raw Data & Background Reads: https://developer.android.com/health-and-fitness/health-connect/read-data
> - Track Sleep Sessions: https://developer.android.com/health-and-fitness/health-connect/features/sleep-sessions

## Build & Sideload to Your Android Phone
```bash
cd android-companion
gradle testDebugUnitTest assembleDebug
```
The debug APK is generated at:
`android-companion/app/build/outputs/apk/debug/app-debug.apk`

### Install on Your Phone
- **USB (`adb`):** `adb install -r app/build/outputs/apk/debug/app-debug.apk`
- **Or copy APK directly to your phone** and tap to install.
- In **Nothing X**, enable **Sync to Health Connect**.
- Open **Personal OS Companion** -> tap **Grant Watch Access** -> tap **Pin Home Widget** -> tap **Test Wake Alert**!
