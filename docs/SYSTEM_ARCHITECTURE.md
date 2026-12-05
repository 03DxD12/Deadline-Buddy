# Deadline Buddy — System Architecture

Deadline Buddy uses an **offline-first modular architecture** built on Vanilla HTML/CSS/JS, `localStorage` + `IndexedDB`, a PWA Service Worker, Capacitor Android native integration, and optional Supabase cloud synchronization.

## Architecture Diagram

```mermaid
flowchart TB
    subgraph Presentation["Presentation Layer (HTML + CSS)"]
        UI_Dash["dashboard.html (Personal Dashboard)"]
        UI_Tasks["tasks.html / task-form.html / task-details.html"]
        UI_Org["subjects.html (Categories, Projects & Schedules)"]
        UI_Cal["calendar.html (Monthly Calendar)"]
        UI_Rem["reminders.html (Reminders & Sessions)"]
        UI_Prof["profile.html (Profile, Theme, Backup)"]
    end

    subgraph Domain["Domain & Shared UI Services (js/)"]
        AppJS["js/app.js (Theme, Nav, Toasts, escapeHtml)"]
        DeadlineJS["js/deadline.js (Local Date Parsing, Urgency, Countdown)"]
        NotifJS["js/notifications.js (In-App & Browser Alert Loop)"]
    end

    subgraph Data["Data & Sync Layer (js/storage.js)"]
        StorageAPI["Storage Namespace (CRUD, Validation, Migration v2)"]
        Backup["Backup & Restore (JSON Export / Validated Merge Import)"]
        Queue["Offline Queue (deadlinebuddy_offline_queue)"]
        LS[("localStorage (Primary Sync Store & Settings)")]
        IDB[("IndexedDB (DeadlineBuddyDB for SW)")]
    end

    subgraph Platform["Platform Layer"]
        SW["service-worker.js (App Shell Cache v22 + Background Sync)"]
        PWA["js/pwa.js (Android/iOS/Desktop Install + Lifecycle)"]
        Cap["js/local-notifications.js (Capacitor Android AlarmManager)"]
    end

    subgraph Cloud["Optional Cloud & Push Layer"]
        Supa["Supabase REST/RPC (Auth & student_data Sync)"]
        Server["server/index.js (Optional Express + Web Push)"]
    end

    Presentation --> Domain
    Presentation --> StorageAPI
    Domain --> StorageAPI
    StorageAPI --> LS
    StorageAPI --> IDB
    StorageAPI --> Backup
    StorageAPI --> Queue
    Queue --> Supa
    Presentation --> Platform
    Cap --> StorageAPI
    SW --> IDB
    Server --> SW
```

## Layer Responsibilities
1. **Presentation Layer**: 9 responsive HTML pages (`index.html`, `dashboard.html`, `tasks.html`, `task-form.html`, `task-details.html`, `subjects.html`, `calendar.html`, `reminders.html`, `profile.html`) styled by `css/style.css` with Blue default and instant Pink switching.
2. **Domain & Shared UI Layer**: `js/deadline.js` computes urgency/countdowns in local time; `js/app.js` manages navigation, themes, toasts, and HTML escaping; `js/notifications.js` polls active tasks every 30s while open.
3. **Data Layer**: `js/storage.js` manages versioned migrations (`CURRENT_SCHEMA_VERSION = 2`), `localStorage`, `IndexedDB` mirroring (`AppDB`), validated JSON backup/restore, and the offline sync queue.
4. **Platform Layer**: `service-worker.js` caches all 29 shell assets for offline loading; `js/pwa.js` handles cross-platform install flows; `js/local-notifications.js` schedules native Android `AlarmManager` notifications via Capacitor.
5. **Optional Cloud Layer**: Supabase REST/RPC provides optional account sync when online; `server/` provides optional Node/Express Web Push scheduling.

