# Deadline Buddy — Implementation Report

## 1. Summary of Changes
- Transformed Deadline Buddy from a school-only tracker into **Deadline Buddy: Your Personal Task, Schedule, and Deadline Manager**.
- Set **Blue** as the default theme with zero-delay switching (`html.theme-switching`) between Blue and Pink.
- Fixed P0 **UTC date-shift bug** (`formatLocalDateKey` replacing `.toISOString().split('T')[0]` in `js/storage.js` and `reminders.html`).
- Added **versioned data migration** (`CURRENT_SCHEMA_VERSION = 2` in `js/storage.js`) preserving all existing user records.
- Hardened **Backup & Restore** (`exportBackupJSON` strips plaintext passwords; `importBackupJSON` validates structure and merges by ID).
- Escaped dynamic user strings with `escapeHtml()` in `dashboard.html` and `tasks.html`.
- Added **Reset Filters** in `tasks.html` and **time-range validation** (`endTime >= startTime`) in `subjects.html`.

## 2. Setup & Execution
- **Web / PWA**: Serve the root folder (e.g., `npx serve .` or Live Server) over `localhost` or HTTPS so the Service Worker registers.
- **Sync Distribution Folder**: Run `npm run build:www` to copy updated root assets into `www/`.
- **Android (Capacitor)**: Run `npm run build:www` followed by `npx cap copy android`, then open `android/` in Android Studio to build/run the APK.

## 3. Known Limitations & Next Steps
- Client-side offline accounts (`deadlinebuddy_accounts`) and the existing Supabase fallback table still store plaintext passwords; migrating to hashed server-side auth requires updating the remote Supabase SQL schema.
- Browser/iOS PWAs cannot guarantee background alarm delivery when completely closed and offline; only the Capacitor Android APK schedules native OS `AlarmManager` alarms.
- Multi-device sync uses last-write-wins (`on_conflict=username`); per-record version conflict resolution is recommended for future multi-device heavy usage.

