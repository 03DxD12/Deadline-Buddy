# Deadline Buddy — System Gap Analysis

## 1. Baseline Technologies Found
- **Frontend**: Vanilla HTML5, CSS3 (`css/style.css`), Vanilla ES6+ JavaScript (`js/*.js`), FontAwesome (`css/fontawesome.min.css`, `webfonts/`).
- **Local Storage**: `localStorage` (`deadlinebuddy_*` keys) + `IndexedDB` (`DeadlineBuddyDB` in `js/storage.js`).
- **PWA / Offline**: `manifest.json`, `service-worker.js` (`deadline-buddy-shell-v22`), `js/pwa.js`.
- **Android Native**: Capacitor v6 (`capacitor.config.json`, `@capacitor/android`, `@capacitor/local-notifications`).
- **Optional Cloud / Server**: Supabase REST/RPC (`js/storage.js`), optional Node/Express + `web-push` server (`server/index.js`, `server/db.js`, `server/scheduler.js`).

---

## 2. Category-by-Category Evaluation

| Category | Item | Classification | Evidence & Current Behavior | Problem / Risk | Solution Implemented or Recommended | Priority |
|---|---|---|---|---|---|---|
| **A. Task Management** | CRUD, status, priority, checklists, optional category/project | **PRESENT** | `js/storage.js`, `tasks.html`, `task-form.html`, `task-details.html` | Previously forced a school subject (`required`). | **Implemented**: Category & Project are optional; universal types supported. | P0 (Done) |
| **A. Task Management** | Search, filter & reset filters | **PRESENT** | `tasks.html` (keyword, status tab, category, project, type + Reset Filters) | No reset button existed previously. | **Implemented**: Added `#resetFiltersBtn` in `tasks.html`. | P1 (Done) |
| **A. Task Management** | Soft-delete / archive recovery | **PARTIALLY IMPLEMENTED** | Completed tasks kept for 30 days (`COMPLETED_TASK_KEEP_MS`), delete uses `confirm()`. | Accidental deletion is permanent. | Recommended: Add soft-deleted trash/archive bin in a future update. | P2 |
| **B. Categories & Projects** | Separated Categories & Projects | **PRESENT** | `subjects.html` 3-tab UI + `Storage.getCategories()` / `Storage.getProjects()` | Previously school subjects only. | **Implemented**: Categories classify; Projects group tasks; deleting category preserves tasks as General. | P0 (Done) |
| **C. Schedule & Calendar** | General schedules + time validation | **PRESENT** | `subjects.html` Schedules tab + `calendar.html` | Previously allowed `endTime < startTime`. | **Implemented**: Time-range validation added in `subjects.html`; `calendar.html` renders tasks + schedules. | P1 (Done) |
| **C. Schedule & Calendar** | Advanced recurring exceptions | **PARTIALLY IMPLEMENTED** | `schedule.recurringDays` matches `MWF`, `TTH`, `Mon..Sun` on Dashboard. | Does not support per-occurrence skip/modify or end-date rules. | Recommended: Add structured `recurrence_rule` + exception dates if needed. | P2 |
| **D. Deadline & Date Handling** | Local timezone date parsing & midnight boundaries | **PRESENT** | `js/deadline.js` (`parseTaskDueDateTime`, `toLocalDateKey`), `js/storage.js` (`formatLocalDateKey`) | **Defect Found**: `saveTask`, `updateTask`, `initStorage`, `reminders.html` used `.toISOString().split('T')[0]`, shifting early-morning local dates 1 day backward in UTC+ timezones. | **Fixed (P0)**: Replaced UTC `.toISOString().split('T')[0]` with `formatLocalDateKey()` / `toLocalDateKey()`. | P0 (Done) |
| **E. Notifications & Reminders** | Android native alarms + Browser alerts | **PARTIALLY IMPLEMENTED** | `js/local-notifications.js`, `js/notifications.js`, `service-worker.js` | Browser/iOS timers cannot guarantee wake-up when app is closed offline. | **Documented**: Android APK uses `AlarmManager`; browser/iOS limitations explicitly documented. | P1 |
| **F. Offline Functionality** | Offline task/schedule CRUD + offline auth queue | **PRESENT** | `service-worker.js`, `js/storage.js` (`OFFLINE_QUEUE_KEY`, `processOfflineQueue`) | First-time login on a brand-new device requires internet once. | **Present**: Offline signup, cached login, and background sync queue work offline. | P1 |
| **G. Storage & Data Protection** | Versioned migration & Backup validation | **PRESENT** | `js/storage.js` (`runStorageMigrations`, `exportBackupJSON`, `importBackupJSON`) | **Defect Found**: `importBackupJSON` lacked schema/record validation; no schema version key existed. | **Fixed (P0)**: Added `CURRENT_SCHEMA_VERSION = 2`, safe merge-by-ID validation, and password stripping on export. | P0 (Done) |
| **H. Cloud Synchronization** | Offline queue & conflict handling | **PARTIALLY IMPLEMENTED** | `js/storage.js` (`supabasePushCurrentData`, `processOfflineQueue`) | Uses last-write-wins (`on_conflict=username`) without per-record version/conflict prompt. | Recommended: Add per-record `version` / `updated_at` conflict detection in future multi-device work. | P2 |
| **I. Security & Privacy** | Output escaping & credential handling | **PARTIALLY IMPLEMENTED** | `js/app.js` (`escapeHtml`), `dashboard.html`, `tasks.html`, `js/storage.js` | **Risks Found**: (1) Unescaped `innerHTML` in task cards; (2) Client `localStorage` & fallback `users` table store plaintext passwords; (3) `exportBackupJSON` previously exported `accounts` with passwords. | **Fixed (P0)**: Escaped task/category/project strings in `dashboard.html` & `tasks.html`; stripped passwords from `exportBackupJSON()`. **Remaining Risk**: Hashing passwords requires updating the remote Supabase RPC/DB schema. | P0 |
| **J. UI & Accessibility** | Keyboard nav, focus rings, reduced motion, zero-delay theme | **PRESENT** | `css/style.css`, `calendar.html`, `js/app.js`, `profile.html` | Calendar cells lacked keyboard support; `.modal-close` < 40px; `transition: all` existed. | **Fixed**: Keyboard day cells, `40x40px` hit targets, `focus-visible`, Blue default theme with zero-delay swap. | P1 (Done) |
| **K. Performance** | Small/medium list rendering | **PRESENT** | Vanilla DOM rendering | Very large collections (1000+ tasks) are not paginated. | Acceptable for personal planner scale; add pagination only if needed. | P2 |

