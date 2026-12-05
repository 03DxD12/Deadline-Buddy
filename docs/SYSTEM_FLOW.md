# Deadline Buddy — System Flows

## 1. Main User Flow

```mermaid
flowchart TD
    Open["Open Deadline Buddy (index.html)"] --> HasSaved{"Logged in or<br/>cached locally?"}
    HasSaved -->|Yes| Dash["Personal Dashboard (dashboard.html)"]
    HasSaved -->|No| Auth["Sign Up / Log In (Online or Offline)"]
    Auth --> Dash
    Dash --> Action{"Select Action"}
    Action -->|Create Task| TaskForm["task-form.html"]
    Action -->|Manage Categories / Projects / Schedules| Org["subjects.html"]
    Action -->|View Calendar| Cal["calendar.html"]
    Action -->|Manage Reminders| Rem["reminders.html"]
    Action -->|Settings & Backup| Prof["profile.html"]
```

## 2. Task Creation & Deadline Flow

```mermaid
flowchart LR
    Input["Enter Title, Optional Category/Project, Due Date & Time"] --> Validate["Validate Title & Due Date"]
    Validate --> SaveLocal["Save via Storage.saveTask() using formatLocalDateKey()"]
    SaveLocal --> Mirror["Mirror to IndexedDB (AppDB)"]
    SaveLocal --> Alarm["Schedule Native Android Alarms (if Capacitor)"]
    SaveLocal --> Sync{"navigator.onLine?"}
    Sync -->|Yes| PushCloud["Push to Supabase student_data"]
    Sync -->|No| Enqueue["Queue in deadlinebuddy_offline_queue"]
```

## 3. Task Status Flow

```mermaid
stateDiagram-v2
    [*] --> Pending: Task Created
    Pending --> InProgress: User starts work
    Pending --> Completed: User marks Done
    InProgress --> Completed: User marks Done
    Completed --> Pending: User reopens task
    Pending --> Overdue: Due date/time passed (derived)
    InProgress --> Overdue: Due date/time passed (derived)
    Overdue --> Completed: User marks Done
```

## 4. Reminder & Notification Flow

```mermaid
flowchart TD
    Config["Task / Schedule Saved"] --> Platform{"Running inside<br/>Capacitor Android?"}
    Platform -->|Yes| Native["Schedule OS AlarmManager (1d, 1h, 20m, overdue)"]
    Platform -->|No - Browser/PWA| Perm{"Notification<br/>permission granted?"}
    Perm -->|Yes| WebAlerts["In-App Toast + Browser Notification + SW Check"]
    Perm -->|No| InApp["In-App Toast & Badge Only (Show Permission Guidance)"]
```

