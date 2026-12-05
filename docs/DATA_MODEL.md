# Deadline Buddy — Data Model

All primary structured data is persisted locally under `localStorage` (`deadlinebuddy_*` keys) and mirrored to `IndexedDB` (`DeadlineBuddyDB` v1) for Service Worker access. Schema version tracking uses `deadlinebuddy_schema_version` (`CURRENT_SCHEMA_VERSION = 2`).

## Core Entities

| Entity | Storage Key | Key Fields | Notes & Relationships |
|---|---|---|---|
| **User** | `deadlinebuddy_user` | `name`, `username`, `role`, `organization`, `section`, `avatarDataUrl` | Legacy `gradeLevel`/`strand`/`school` preserved if present, never required. |
| **Account** | `deadlinebuddy_accounts` | `id`, `name`, `username`, `password`, `role`, `organization`, `createdAt` | Used for instant offline login; `password` is stripped from `exportBackupJSON()`. |
| **Task** | `deadlinebuddy_tasks` | `id`, `title`, `description`, `type`, `priority`, `status`, `dueDate` (`YYYY-MM-DD` local), `dueTime` (`HH:MM`), `categoryId`, `subjectId` (legacy mirror), `projectId`, `subtasks[]`, `reminderOffsets[]`, `completedAt`, `createdAt`, `updatedAt` | `categoryId` & `projectId` are optional (`null` allowed). Completed tasks are retained for 30 days (`COMPLETED_TASK_KEEP_MS`). |
| **Checklist Item** | Nested in `Task.subtasks[]` | `id`, `title`, `completed` / `isCompleted` | Stored inline on each Task object. |
| **Category** | `deadlinebuddy_subjects` | `id`, `name`, `subjectName` (legacy), `contact`, `schedule`, `color` | Stored in `deadlinebuddy_subjects` for 100% backward compatibility with existing data and Supabase `student_data.subjects`. |
| **Project** | `deadlinebuddy_projects` | `id`, `name`, `categoryId`, `description`, `status`, `createdAt` | Groups related tasks via `Task.projectId`. |
| **Schedule** | `deadlinebuddy_schedules` | `id`, `title`, `date`, `startTime`, `endTime`, `categoryId`, `location`, `recurringDays`, `notes` | Distinct from Tasks; represents events, appointments, shifts, or routines. |
| **Notification** | `deadlinebuddy_notifications` | `id`, `taskId`, `type`, `title`, `message`, `triggerKey`, `isRead`, `timestamp` | Capped at 50 most recent alerts. |
| **Settings** | `deadlinebuddy_theme`, `deadlinebuddy_notif_prefs` | Theme (`'blue'` default or `'pink'`), notification tier toggles | Small preferences stored in `localStorage`. |
| **Offline Queue** | `deadlinebuddy_offline_queue` | `type` (`register` \| `update_password` \| `push_data`), `username`, `data` | Flushed automatically on `window.online` and app boot. |

