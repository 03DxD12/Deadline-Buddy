# Deadline Buddy — Test Plan & Execution Record

## 1. Automated Tests Executed (Node.js)
Tests run against `js/deadline.js` and `js/storage.js` in a simulated DOM/localStorage environment (`tests/run-tests.js` or inline Node verification):
- **Date & Timezone Boundary Tests**:
  - Local midnight & early-morning (`00:30` local time) task saving preserves exact local `YYYY-MM-DD` without UTC day-shift.
  - Overdue detection for past dates vs. completed overdue tasks (`Completed` never marked `Overdue`).
  - Today, Due Soon, and Upcoming urgency calculations.
- **Data Migration & Integrity Tests**:
  - Legacy v1 `subjectId`-only task migrates cleanly to `categoryId` while keeping all existing fields.
  - Deleting a category or project preserves existing tasks without crashing.
- **Backup & Restore Validation Tests**:
  - `exportBackupJSON` strips `password` from `accounts`.
  - `importBackupJSON` rejects invalid JSON / non-backup payloads and merges valid records without duplicating IDs.
- **Syntax & Build Checks**:
  - All 7 files in `js/*.js` pass JavaScript syntax parsing.
  - `npm run build:www` and `npx cap copy android` succeed.

## 2. Manual / Device Tests (Not Executed in Terminal Environment)
The following tests require a live browser or physical Android/iOS device and are **not** marked as passed until manually verified:
- **Browser UI & Responsive Check**: Desktop (1280px), Tablet (768px), Mobile (375px) across all 9 pages.
- **Offline PWA & Service Worker**: Airplane mode navigation, offline signup, and reconnect auto-sync in Chrome/Safari.
- **Notifications**:
  - Android Capacitor APK `LocalNotificationService` alarm delivery when app is closed and offline.
  - Browser `Notification` permission granted/denied flows.
  - iOS Safari standalone mode Web Push behavior.

