/**
 * STORAGE SERVICE - Deadline Buddy
 * Handles all localStorage operations and JSON Backup Export/Import.
 */

const STORAGE_KEYS = {
    USER: 'deadlinebuddy_user',
    ACCOUNTS: 'deadlinebuddy_accounts',
    SAVED_LOGIN: 'deadlinebuddy_saved_login',
    THEME: 'deadlinebuddy_theme',
    SUBJECTS: 'deadlinebuddy_subjects',
    PROJECTS: 'deadlinebuddy_projects',
    SCHEDULES: 'deadlinebuddy_schedules',
    TASKS: 'deadlinebuddy_tasks',
    NOTIFICATIONS: 'deadlinebuddy_notifications'
};

const COMPLETED_TASK_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const SCHEMA_VERSION_KEY = 'deadlinebuddy_schema_version';
const CURRENT_SCHEMA_VERSION = 3;

function formatLocalDateKey(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function runStorageMigrations() {
    try {
        const storedVer = parseInt(localStorage.getItem(SCHEMA_VERSION_KEY) || '1', 10);
        if (storedVer >= CURRENT_SCHEMA_VERSION) return;

        // v1 -> v2: Preserve existing tasks & backfill categoryId from legacy subjectId
        const rawTasks = localStorage.getItem(STORAGE_KEYS.TASKS);
        if (rawTasks) {
            const parsed = JSON.parse(rawTasks);
            if (Array.isArray(parsed)) {
                let changed = false;
                const migrated = parsed.map(t => {
                    if (!t || typeof t !== 'object') return t;
                    if (t.subjectId && t.categoryId === undefined) {
                        changed = true;
                        return { ...t, categoryId: t.subjectId };
                    }
                    return t;
                });
                if (changed) {
                    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(migrated));
                }
            }
        }

        // v1 -> v2: Ensure user object has universal role fallback without deleting legacy fields
        const rawUser = localStorage.getItem(STORAGE_KEYS.USER);
        if (rawUser) {
            const u = JSON.parse(rawUser);
            if (u && typeof u === 'object' && !u.role) {
                u.role = 'Personal Workspace';
                if (!u.name && u.fullName) u.name = u.fullName;
                localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(u));
            }
        }

        // v2 -> v3: Ensure new Blue default applies on existing browsers unless user explicitly chose a theme
        if (storedVer < 3 && !localStorage.getItem('deadlinebuddy_theme_user_set')) {
            localStorage.setItem(STORAGE_KEYS.THEME, 'blue');
        }

        localStorage.setItem(SCHEMA_VERSION_KEY, String(CURRENT_SCHEMA_VERSION));
    } catch (err) {
        console.warn('[Storage] Migration warning:', err);
    }
}

// --- IndexedDB Structured Storage Layer for PWA & Service Worker ---
const DB_NAME = 'DeadlineBuddyDB';
const DB_VERSION = 1;

const AppDB = {
    open() {
        return new Promise((resolve) => {
            if (typeof indexedDB === 'undefined') return resolve(null);
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains('tasks')) db.createObjectStore('tasks', { keyPath: 'id' });
                if (!db.objectStoreNames.contains('subjects')) db.createObjectStore('subjects', { keyPath: 'id' });
                if (!db.objectStoreNames.contains('user')) db.createObjectStore('user', { keyPath: 'key' });
                if (!db.objectStoreNames.contains('notifications')) db.createObjectStore('notifications', { keyPath: 'id' });
                if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        });
    },

    async putAll(storeName, items) {
        const db = await this.open();
        if (!db) return;
        try {
            const tx = db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            store.clear();
            if (Array.isArray(items)) {
                items.forEach(item => {
                    if (item && item.id !== undefined) store.put(item);
                });
            }
        } catch (_) {}
    },

    async putSingle(storeName, key, value) {
        const db = await this.open();
        if (!db) return;
        try {
            const tx = db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            store.put({ key, ...value });
        } catch (_) {}
    },

    async getAll(storeName) {
        const db = await this.open();
        if (!db) return [];
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(storeName, 'readonly');
                const store = tx.objectStore(storeName);
                const req = store.getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => resolve([]);
            } catch (_) {
                resolve([]);
            }
        });
    }
};

window.AppDB = AppDB;

// Seed universal personal/work/study demo data only if storage is empty
function initStorage() {
    if (!localStorage.getItem(STORAGE_KEYS.USER)) {
        const defaultUser = {
            name: 'Alex Rivera',
            username: 'alex',
            role: 'Personal Workspace',
            organization: ''
        };
        localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(defaultUser));
    }

    if (!localStorage.getItem(STORAGE_KEYS.SUBJECTS)) {
        const defaultCategories = [
            { id: 1, name: 'Personal', subjectName: 'Personal', contact: '', schedule: '', color: '#ff8ba7' },
            { id: 2, name: 'Work', subjectName: 'Work', contact: '', schedule: 'Mon–Fri 9:00 AM - 5:00 PM', color: '#3da9fc' },
            { id: 3, name: 'Study', subjectName: 'Study', contact: '', schedule: '', color: '#8b5cf6' },
            { id: 4, name: 'Business', subjectName: 'Business', contact: '', schedule: '', color: '#10b981' },
            { id: 5, name: 'Finance', subjectName: 'Finance', contact: '', schedule: '', color: '#f59e0b' }
        ];
        localStorage.setItem(STORAGE_KEYS.SUBJECTS, JSON.stringify(defaultCategories));
    }

    if (!localStorage.getItem(STORAGE_KEYS.PROJECTS)) {
        const defaultProjects = [
            { id: 201, name: 'Website Redesign', categoryId: 2, description: 'Launch updated portfolio and client portal', status: 'Active' },
            { id: 202, name: 'Monthly Home & Bills', categoryId: 1, description: 'Recurring personal errands and bill payments', status: 'Active' }
        ];
        localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(defaultProjects));
    }

    if (!localStorage.getItem(STORAGE_KEYS.SCHEDULES)) {
        const todayStr = formatLocalDateKey(new Date());
        const defaultSchedules = [
            { id: 301, title: 'Weekly Planning & Review', date: todayStr, startTime: '09:00', endTime: '09:45', categoryId: 1, location: 'Desk / Home', notes: 'Review upcoming tasks and priorities for the week', recurringDays: 'Mon' }
        ];
        localStorage.setItem(STORAGE_KEYS.SCHEDULES, JSON.stringify(defaultSchedules));
    }

    if (!localStorage.getItem(STORAGE_KEYS.TASKS)) {
        const today = new Date();
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);
        const inThreeDays = new Date(today);
        inThreeDays.setDate(today.getDate() + 3);

        const defaultTasks = [
            {
                id: 101,
                subjectId: 2,
                categoryId: 2,
                projectId: 201,
                title: 'Prepare Weekly Progress Report',
                description: 'Summarize completed milestones, pending action items, and next week priorities.',
                taskType: 'Work',
                type: 'Work',
                priority: 'High',
                status: 'In Progress',
                dueDate: formatLocalDateKey(tomorrow),
                dueTime: '17:00',
                notes: 'Share summary before end of day',
                createdAt: new Date().toISOString(),
                subtasks: [
                    { id: 1, title: 'Gather completed milestone notes', isCompleted: true },
                    { id: 2, title: 'Update timeline dates', isCompleted: false },
                    { id: 3, title: 'Send final PDF', isCompleted: false }
                ]
            },
            {
                id: 102,
                subjectId: 5,
                categoryId: 5,
                projectId: 202,
                title: 'Pay Monthly Internet & Utility Bills',
                description: 'Review monthly statements and settle payments before the due date.',
                taskType: 'Finance',
                type: 'Finance',
                priority: 'Medium',
                status: 'Pending',
                dueDate: formatLocalDateKey(inThreeDays),
                dueTime: '18:00',
                notes: 'Save payment confirmation screenshot',
                createdAt: new Date().toISOString(),
                subtasks: [
                    { id: 1, title: 'Check billing amount', isCompleted: true },
                    { id: 2, title: 'Complete online payment', isCompleted: false }
                ]
            }
        ];
        localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(defaultTasks));
    }

    if (!localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS)) {
        localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify([]));
    }

    runStorageMigrations();
}

// User Operations
function getUser() {
    initStorage();
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.USER));
}

function saveUser(user) {
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    if (typeof AppDB !== 'undefined') {
        AppDB.putSingle('user', 'current', user);
    }
}

function getAccounts() {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.ACCOUNTS)) || [];
}

function saveAccounts(accounts) {
    localStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(accounts));
}

function findAccount(username) {
    const cleanUsername = (username || '').trim().toLowerCase();
    return getAccounts().find(acc => (acc.username || '').toLowerCase() === cleanUsername) || null;
}

// --- Offline Queue: actions saved locally when offline, synced when back online ---
const OFFLINE_QUEUE_KEY = 'deadlinebuddy_offline_queue';

function getOfflineQueue() {
    try { return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY)) || []; }
    catch (_) { return []; }
}

function saveOfflineQueue(q) {
    try { localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q)); }
    catch (_) {}
}

function enqueueOfflineAction(action) {
    const q = getOfflineQueue();
    // Deduplicate by type+username — replace existing same-user action
    const idx = q.findIndex(a => a.type === action.type && a.username === action.username);
    if (idx >= 0) q[idx] = action;
    else q.push(action);
    saveOfflineQueue(q);
}

/**
 * Attempt to flush all queued offline actions to Supabase.
 * Called on window 'online' event and on each app load when navigator.onLine is true.
 */
async function processOfflineQueue() {
    const q = getOfflineQueue();
    if (!q.length) return;
    const remaining = [];
    for (const action of q) {
        try {
            if (action.type === 'register') {
                await supabaseRegisterUser(action.data).catch(() => {});
            } else if (action.type === 'update_password') {
                await supabaseFetch(`users?username=eq.${encodeURIComponent(action.username)}`, 'PATCH', {
                    password: action.newPassword
                }).catch(() => {});
            } else if (action.type === 'push_data') {
                const payload = {
                    username: action.username,
                    subjects: JSON.parse(localStorage.getItem(STORAGE_KEYS.SUBJECTS) || '[]'),
                    tasks: JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || '[]'),
                    updated_at: new Date().toISOString()
                };
                const res = await supabaseFetch('student_data?on_conflict=username', 'POST', payload, {
                    'Prefer': 'resolution=merge-duplicates'
                });
                if (!res || res.error) remaining.push(action);
                continue;
            }
        } catch (_) {
            remaining.push(action);
        }
    }
    saveOfflineQueue(remaining);
}

// Auto-flush queue whenever connectivity is restored
if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
        setTimeout(processOfflineQueue, 1500);
    });
}

// --- Supabase Cloud Sync & Authentication Layer ---
const SUPABASE_CONFIG = {
    url: 'https://baswqlchousnnnlguejk.supabase.co',
    anonKey: 'sb_publishable_F6PlSbHGTt4SrXoT1Yi0ZQ_ndnT85me'
};

async function supabaseFetch(endpoint, method = 'GET', body = null, extraHeaders = {}, timeoutMs = 12000) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const url = `${SUPABASE_CONFIG.url}/rest/v1/${endpoint}`;
        const headers = {
            'apikey': SUPABASE_CONFIG.anonKey,
            'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
            'Content-Type': 'application/json',
            ...extraHeaders
        };
        const options = { method, headers, signal: controller.signal };
        if (body) options.body = JSON.stringify(body);
        const res = await fetch(url, options);
        clearTimeout(timer);
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            console.warn('[Supabase] Request failed:', res.status, errText);
            return { error: true, status: res.status, message: errText };
        }
        const text = await res.text();
        return { success: true, data: text ? JSON.parse(text) : null };
    } catch (e) {
        clearTimeout(timer);
        if (e.name === 'AbortError') {
            console.warn('[Supabase] Request timed out:', endpoint);
            return { error: true, status: 0, message: 'timeout' };
        }
        console.warn('[Supabase] Network/fetch error:', e);
        return null;
    }
}

async function supabaseFindUser(username) {
    const clean = (username || '').trim().toLowerCase();
    if (!clean) return null;
    const res = await supabaseFetch(`users?username=eq.${encodeURIComponent(clean)}&select=*`);
    if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
        return res.data[0];
    }
    return null;
}

async function supabaseRegisterUser(accountData) {
    const clean = (accountData.username || '').trim().toLowerCase();
    // 1. Try secure RPC first (keep universal defaults compatible with existing remote columns)
    const rpcRes = await supabaseFetch('rpc/register_student', 'POST', {
        p_username: clean,
        p_password: accountData.password || '',
        p_name: (accountData.name || '').trim(),
        p_grade: accountData.role || 'Personal',
        p_section: accountData.organization || 'General'
    });
    if (rpcRes && rpcRes.success && rpcRes.data) {
        if (rpcRes.data.error) {
            return { success: false, error: rpcRes.data.error };
        }
        return { success: true, user: rpcRes.data };
    }

    // 2. Direct table fallback
    const payload = {
        username: clean,
        password: accountData.password || '',
        name: (accountData.name || '').trim(),
        grade: accountData.role || 'Personal',
        section: accountData.organization || 'General'
    };
    const res = await supabaseFetch('users', 'POST', payload, {
        'Prefer': 'return=representation'
    });
    if (res && res.success) {
        await supabaseFetch('student_data', 'POST', {
            username: clean,
            subjects: getSubjects() || [],
            tasks: getTasks() || [],
            reminders: []
        }).catch(() => {});
        return { success: true, user: res.data ? res.data[0] : payload };
    }
    return { success: false, error: res?.message || 'Could not register in cloud database.' };
}

async function supabasePullData(username) {
    const clean = (username || '').trim().toLowerCase();
    if (!clean) return null;
    const res = await supabaseFetch(`student_data?username=eq.${encodeURIComponent(clean)}&select=*`);
    if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
        const row = res.data[0];
        let updated = false;
        if (Array.isArray(row.subjects) && row.subjects.length > 0) {
            localStorage.setItem(STORAGE_KEYS.SUBJECTS, JSON.stringify(row.subjects));
            if (typeof AppDB !== 'undefined') AppDB.putAll('subjects', row.subjects);
            updated = true;
        }
        if (Array.isArray(row.tasks) && row.tasks.length > 0) {
            localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(row.tasks));
            if (typeof AppDB !== 'undefined') AppDB.putAll('tasks', row.tasks);
            updated = true;
        }
        return updated;
    }
    return false;
}

let supabaseSyncTimeout = null;
function supabasePushCurrentData() {
    if (supabaseSyncTimeout) clearTimeout(supabaseSyncTimeout);
    supabaseSyncTimeout = setTimeout(async () => {
        const user = getUser();
        const username = (user?.username || '').trim().toLowerCase();
        if (!username || username === 'default') return;
        const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
        if (!isOnline) {
            // Queue the push for when connectivity returns
            enqueueOfflineAction({ type: 'push_data', username });
            return;
        }
        const payload = {
            username,
            subjects: getSubjects(),
            tasks: getTasks(),
            updated_at: new Date().toISOString()
        };
        const res = await supabaseFetch('student_data?on_conflict=username', 'POST', payload, {
            'Prefer': 'resolution=merge-duplicates'
        });
        if (!res || res.error) {
            // Failed — queue for retry
            enqueueOfflineAction({ type: 'push_data', username });
        }
    }, 1000);
}

async function supabaseLogin(username, password) {
    const clean = (username || '').trim().toLowerCase();

    // Helper: build & cache account object from any user data shape
    function buildAndCacheAccount(userData, pwd) {
        const account = {
            id: Date.now(),
            name: userData.name || username,
            username: userData.username || clean,
            password: pwd,
            role: userData.role || userData.grade || 'Personal Workspace',
            organization: userData.organization || (userData.section && userData.section !== 'General' ? userData.section : ''),
            createdAt: userData.created_at || userData.createdAt || new Date().toISOString()
        };
        const accounts = getAccounts();
        const idx = accounts.findIndex(a => (a.username || '').toLowerCase() === clean);
        if (idx >= 0) accounts[idx] = account;
        else accounts.push(account);
        saveAccounts(accounts);
        return account;
    }

    // ── STEP 1: Local cache check (instant, works 100% offline) ──────────────
    const localAcc = findAccount(clean);
    if (localAcc) {
        if (localAcc.password !== password) {
            return { success: false, error: 'Wrong password. Please check your password and try again.' };
        }
        // Logged in from local cache — kick off background cloud sync if online
        const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : false;
        if (isOnline) {
            // Pull latest data from cloud in background (non-blocking)
            supabasePullData(clean).catch(() => {});
        }
        return { success: true, account: localAcc, source: 'local' };
    }

    // ── STEP 2: No local account — try network (first-time login on this device) ──
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!isOnline) {
        return {
            success: false,
            error: 'You are offline and have no account saved on this device. Connect to the internet to log in for the first time.'
        };
    }

    // Try secure RPC first
    try {
        const rpcRes = await supabaseFetch('rpc/login_student', 'POST', {
            p_username: clean,
            p_password: password
        });
        if (rpcRes && rpcRes.success) {
            if (rpcRes.data) {
                const account = buildAndCacheAccount(rpcRes.data, password);
                supabasePullData(clean).catch(() => {});
                return { success: true, account };
            }
            if (rpcRes.data === null) {
                return { success: false, error: 'Invalid username or password.' };
            }
        }
    } catch (_) {}

    // Direct table fallback
    try {
        const remoteUser = await supabaseFindUser(clean);
        if (remoteUser) {
            if (remoteUser.password !== password) {
                return { success: false, error: 'Wrong password. Please check your password and try again.' };
            }
            const account = buildAndCacheAccount(remoteUser, password);
            supabasePullData(clean).catch(() => {});
            return { success: true, account };
        }
    } catch (_) {}

    // Network responded but user not found
    return { success: false, error: 'No account found with that username. Please sign up first or check your username.' };
}

async function supabaseRegister(accountData) {
    const clean = (accountData.username || '').trim().toLowerCase();

    // Always create locally first so the user can use the app immediately
    let localAccount;
    try {
        localAccount = createAccount(accountData);
    } catch (e) {
        // Username conflict — might already exist locally
        const existing = findAccount(clean);
        if (existing) {
            throw new Error('That username is already taken. Please choose a different username.');
        }
        throw e;
    }

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (isOnline) {
        // Try to sync to cloud immediately
        try {
            await supabaseRegisterUser(accountData);
        } catch (_) {
            // Cloud sync failed — queue it for later
            enqueueOfflineAction({ type: 'register', username: clean, data: accountData });
        }
    } else {
        // Queue the registration to sync when back online
        enqueueOfflineAction({ type: 'register', username: clean, data: accountData });
    }

    return localAccount;
}

async function supabaseResetPassword(username, name, newPassword) {
    const clean = (username || '').trim().toLowerCase();
    const cleanName = (name || '').trim().toLowerCase();

    // Check remote user first if online
    if (typeof navigator !== 'undefined' && navigator.onLine) {
        // Try secure RPC first
        const rpcRes = await supabaseFetch('rpc/reset_student_password', 'POST', {
            p_username: clean,
            p_name: cleanName,
            p_new_password: newPassword
        });
        if (rpcRes && rpcRes.success && rpcRes.data) {
            if (rpcRes.data.error) {
                return { success: false, error: rpcRes.data.error };
            }
            updateAccount(clean, { password: newPassword });
            return { success: true };
        }

        // Direct table fallback
        const remoteUser = await supabaseFindUser(clean);
        if (remoteUser) {
            const regName = (remoteUser.name || '').trim().toLowerCase();
            if (cleanName && regName && regName !== cleanName) {
                return { success: false, error: 'The full name does not match the registered account.' };
            }
            await supabaseFetch(`users?username=eq.${encodeURIComponent(clean)}`, 'PATCH', {
                password: newPassword
            });
            updateAccount(clean, { password: newPassword });
            return { success: true };
        }
    }

    // Local fallback
    const localAcc = findAccount(clean);
    if (!localAcc) {
        return { success: false, error: 'No account found with that username.' };
    }
    const registeredName = (localAcc.name || '').trim().toLowerCase();
    if (cleanName && registeredName && registeredName !== cleanName) {
        return { success: false, error: 'The full name does not match the registered account.' };
    }
    updateAccount(clean, { password: newPassword });
    return { success: true };
}

function createAccount(accountData) {
    const username = (accountData.username || '').trim();
    if (!username) throw new Error('Username is required.');
    if (findAccount(username)) throw new Error('That username is already used.');

    const account = {
        id: Date.now(),
        name: (accountData.name || '').trim(),
        username,
        password: accountData.password || '',
        role: (accountData.role || '').trim() || 'Personal Workspace',
        organization: (accountData.organization || '').trim(),
        createdAt: new Date().toISOString()
    };

    const accounts = getAccounts();
    accounts.push(account);
    saveAccounts(accounts);
    return account;
}

function updateAccount(username, updates) {
    const accounts = getAccounts();
    const index = accounts.findIndex(acc => (acc.username || '').toLowerCase() === (username || '').toLowerCase());
    if (index === -1) return null;

    accounts[index] = {
        ...accounts[index],
        ...updates,
        username: accounts[index].username
    };
    saveAccounts(accounts);
    return accounts[index];
}

function getSavedLogin() {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.SAVED_LOGIN)) || null;
}

function saveSavedLogin(loginData) {
    localStorage.setItem(STORAGE_KEYS.SAVED_LOGIN, JSON.stringify(loginData));
}

function clearSavedLogin() {
    localStorage.removeItem(STORAGE_KEYS.SAVED_LOGIN);
}

function getTheme() {
    const theme = localStorage.getItem(STORAGE_KEYS.THEME);
    return theme === 'pink' ? 'pink' : 'blue';
}

function saveTheme(theme, isExplicit = true) {
    const normalized = theme === 'pink' ? 'pink' : 'blue';
    localStorage.setItem(STORAGE_KEYS.THEME, normalized);
    if (isExplicit) {
        localStorage.setItem('deadlinebuddy_theme_user_set', '1');
    }
}

// Subject Operations
function getSubjects() {
    initStorage();
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.SUBJECTS)) || [];
}

function saveSubjects(subjects) {
    localStorage.setItem(STORAGE_KEYS.SUBJECTS, JSON.stringify(subjects));
    if (typeof AppDB !== 'undefined') {
        AppDB.putAll('subjects', subjects);
    }
    if (typeof supabasePushCurrentData === 'function') {
        supabasePushCurrentData();
    }
}

function addSubject(subData) {
    const subjects = getSubjects();
    const newSub = {
        id: Date.now(),
        subjectName: subData.subjectName.trim(),
        teacherName: subData.teacherName ? subData.teacherName.trim() : '',
        notes: subData.notes ? subData.notes.trim() : ''
    };
    subjects.push(newSub);
    saveSubjects(subjects);
    return newSub;
}

function updateSubject(id, subData) {
    const subjects = getSubjects();
    const index = subjects.findIndex(s => s.id === parseInt(id));
    if (index !== -1) {
        subjects[index] = {
            ...subjects[index],
            subjectName: subData.subjectName.trim(),
            teacherName: subData.teacherName ? subData.teacherName.trim() : '',
            notes: subData.notes ? subData.notes.trim() : ''
        };
        saveSubjects(subjects);
    }
}

function deleteSubject(id) {
    const tasks = getTasks();
    const attachedTasks = tasks.filter(t => String(t.subjectId || t.categoryId) === String(id));
    if (attachedTasks.length > 0) {
        throw new Error(`Cannot delete category. It has ${attachedTasks.length} active task(s). Delete or reassign tasks first.`);
    }

    const subjects = getSubjects().filter(s => String(s.id) !== String(id));
    saveSubjects(subjects);
}

// Project Operations
function getProjects() {
    initStorage();
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.PROJECTS)) || [];
}

function saveProjects(projects) {
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
    if (typeof supabasePushCurrentData === 'function') {
        supabasePushCurrentData();
    }
}

// Schedule Operations
function getSchedules() {
    initStorage();
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.SCHEDULES)) || [];
}

function saveSchedules(schedules) {
    localStorage.setItem(STORAGE_KEYS.SCHEDULES, JSON.stringify(schedules));
    if (typeof supabasePushCurrentData === 'function') {
        supabasePushCurrentData();
    }
}

// Task Operations
function getTasks() {
    initStorage();
    return cleanExpiredCompletedTasks(JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS)) || []);
}

function saveTasks(tasks) {
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    if (typeof AppDB !== 'undefined') {
        AppDB.putAll('tasks', tasks);
    }
    if (typeof PushManagerService !== 'undefined' && typeof PushManagerService.syncTasksToServer === 'function') {
        PushManagerService.syncTasksToServer(tasks);
    }
    if (typeof supabasePushCurrentData === 'function') {
        supabasePushCurrentData();
    }
}

function cleanExpiredCompletedTasks(tasks) {
    const now = Date.now();
    let changed = false;
    const cleaned = tasks.filter(task => {
        if (task.status !== 'Completed') {
            if (task.completedAt) {
                task.completedAt = null;
                changed = true;
            }
            return true;
        }

        if (!task.completedAt) {
            task.completedAt = new Date().toISOString();
            changed = true;
            return true;
        }

        const completedTime = new Date(task.completedAt).getTime();
        if (Number.isNaN(completedTime)) {
            task.completedAt = new Date().toISOString();
            changed = true;
            return true;
        }

        const shouldRemove = now - completedTime >= COMPLETED_TASK_KEEP_MS;
        if (shouldRemove) changed = true;
        return !shouldRemove;
    });

    if (changed) saveTasks(cleaned);
    return cleaned;
}

function getTaskById(id) {
    const tasks = getTasks();
    return tasks.find(t => t.id === parseInt(id)) || null;
}

function saveTaskForm(taskData) {
    const tasks = getTasks();
    const rawCat = taskData.categoryId !== undefined ? taskData.categoryId : taskData.subjectId;
    const parsedSubjectId = rawCat ? parseInt(rawCat, 10) : null;
    const parsedProjectId = taskData.projectId ? parseInt(taskData.projectId, 10) : null;

    if (taskData.id) {
        // Edit existing
        const index = tasks.findIndex(t => t.id === parseInt(taskData.id));
        if (index !== -1) {
            const nextStatus = taskData.status || 'Pending';
            const wasCompleted = tasks[index].status === 'Completed';
            tasks[index] = {
                ...tasks[index],
                subjectId: Number.isNaN(parsedSubjectId) ? null : parsedSubjectId,
                categoryId: Number.isNaN(parsedSubjectId) ? null : parsedSubjectId,
                projectId: Number.isNaN(parsedProjectId) ? null : parsedProjectId,
                title: taskData.title.trim(),
                description: taskData.description ? taskData.description.trim() : '',
                taskType: taskData.taskType || 'Personal',
                type: taskData.taskType || taskData.type || 'Personal',
                priority: taskData.priority || 'Medium',
                status: nextStatus,
                completedAt: nextStatus === 'Completed' ? (wasCompleted && tasks[index].completedAt ? tasks[index].completedAt : new Date().toISOString()) : null,
                dueDate: taskData.dueDate,
                dueTime: taskData.dueTime || '23:59',
                notes: taskData.notes ? taskData.notes.trim() : ''
            };
            saveTasks(tasks);
            if (typeof LocalNotificationService !== 'undefined') {
                if (nextStatus === 'Completed') {
                    LocalNotificationService.cancelTaskReminders(tasks[index].id);
                } else {
                    LocalNotificationService.scheduleTaskReminders(tasks[index]);
                }
            }
            return tasks[index];
        }
    } else {
        // Create new
        const newTask = {
            id: Date.now(),
            subjectId: Number.isNaN(parsedSubjectId) ? null : parsedSubjectId,
            categoryId: Number.isNaN(parsedSubjectId) ? null : parsedSubjectId,
            projectId: Number.isNaN(parsedProjectId) ? null : parsedProjectId,
            title: taskData.title.trim(),
            description: taskData.description ? taskData.description.trim() : '',
            taskType: taskData.taskType || 'Personal',
            type: taskData.taskType || taskData.type || 'Personal',
            priority: taskData.priority || 'Medium',
            status: taskData.status || 'Pending',
            completedAt: taskData.status === 'Completed' ? new Date().toISOString() : null,
            dueDate: taskData.dueDate,
            dueTime: taskData.dueTime || '23:59',
            notes: taskData.notes ? taskData.notes.trim() : '',
            createdAt: new Date().toISOString(),
            subtasks: []
        };
        tasks.push(newTask);
        saveTasks(tasks);
        if (typeof LocalNotificationService !== 'undefined') {
            LocalNotificationService.scheduleTaskReminders(newTask);
        }
        return newTask;
    }
}

function updateTaskStatus(id, newStatus) {
    const tasks = getTasks();
    const index = tasks.findIndex(t => t.id === parseInt(id));
    if (index !== -1) {
        tasks[index].status = newStatus;
        tasks[index].completedAt = newStatus === 'Completed' ? new Date().toISOString() : null;
        saveTasks(tasks);
        if (typeof LocalNotificationService !== 'undefined') {
            if (newStatus === 'Completed') {
                LocalNotificationService.cancelTaskReminders(id);
            } else {
                LocalNotificationService.scheduleTaskReminders(tasks[index]);
            }
        }
    }
}

function deleteTask(id) {
    const tasks = getTasks().filter(t => t.id !== parseInt(id));
    saveTasks(tasks);
    if (typeof LocalNotificationService !== 'undefined') {
        LocalNotificationService.cancelTaskReminders(id);
    }
    if (typeof PushManagerService !== 'undefined') {
        PushManagerService.syncTasksToServer(tasks, [String(id)]).catch(() => {});
    }
}

// Subtask Operations
function addSubtask(taskId, title) {
    const tasks = getTasks();
    const task = tasks.find(t => t.id === parseInt(taskId));
    if (task) {
        if (!task.subtasks) task.subtasks = [];
        task.subtasks.push({
            id: Date.now(),
            title: title.trim(),
            isCompleted: false
        });
        saveTasks(tasks);
    }
}

function toggleSubtask(taskId, subtaskId) {
    const tasks = getTasks();
    const task = tasks.find(t => t.id === parseInt(taskId));
    if (task && task.subtasks) {
        const sub = task.subtasks.find(s => s.id === parseInt(subtaskId));
        if (sub) {
            sub.isCompleted = !sub.isCompleted;
            saveTasks(tasks);
        }
    }
}

function deleteSubtask(taskId, subtaskId) {
    const tasks = getTasks();
    const task = tasks.find(t => t.id === parseInt(taskId));
    if (task && task.subtasks) {
        task.subtasks = task.subtasks.filter(s => s.id !== parseInt(subtaskId));
        saveTasks(tasks);
    }
}

// Notifications Operations
function getNotifications() {
    initStorage();
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS)) || [];
}

function saveNotifications(notifs) {
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(notifs));
    if (typeof AppDB !== 'undefined') {
        AppDB.putAll('notifications', notifs);
    }
}

function clearNotifications() {
    saveNotifications([]);
}

// Export Backup JSON (excludes plaintext passwords)
function exportBackupJSON() {
    const safeAccounts = getAccounts().map(({ password, ...rest }) => rest);
    const data = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        user: getUser(),
        accounts: safeAccounts,
        theme: getTheme(),
        subjects: getSubjects(),
        categories: getSubjects(),
        projects: getProjects(),
        schedules: getSchedules(),
        tasks: getTasks(),
        notifications: getNotifications(),
        exportedAt: new Date().toISOString()
    };
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `deadline-buddy-saved-records-${formatLocalDateKey(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    if (typeof showFeedbackToast === 'function') {
        showFeedbackToast('Backup downloaded successfully.', 'success');
    }
}

// Import Backup JSON with validation and safe merge (preserves existing records if not duplicated)
function importBackupJSON(jsonStr, options = { mode: 'merge' }) {
    try {
        const data = JSON.parse(jsonStr);
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw new Error('The selected file is not a valid Deadline Buddy backup.');
        }

        const hasKnownPayload = ['tasks', 'categories', 'subjects', 'projects', 'schedules', 'user']
            .some(k => data[k] !== undefined);
        if (!hasKnownPayload) {
            throw new Error('Backup file does not contain recognized Deadline Buddy records.');
        }

        const mergeById = (existing, incoming, validator) => {
            if (!Array.isArray(incoming)) return existing;
            const validIncoming = incoming.filter(validator);
            if (options && options.mode === 'replace') return validIncoming;
            const map = new Map(existing.map(item => [String(item.id), item]));
            validIncoming.forEach(item => map.set(String(item.id), item));
            return Array.from(map.values());
        };

        if (data.user && typeof data.user === 'object') saveUser(data.user);
        if (data.theme) saveTheme(data.theme);

        const incomingCats = data.categories || data.subjects;
        if (Array.isArray(incomingCats)) {
            saveSubjects(mergeById(getSubjects(), incomingCats, c => c && c.id !== undefined && (c.name || c.subjectName)));
        }
        if (Array.isArray(data.projects)) {
            saveProjects(mergeById(getProjects(), data.projects, p => p && p.id !== undefined && p.name));
        }
        if (Array.isArray(data.schedules)) {
            saveSchedules(mergeById(getSchedules(), data.schedules, s => s && s.id !== undefined && s.title));
        }
        if (Array.isArray(data.tasks)) {
            saveTasks(mergeById(getTasks(), data.tasks, t => t && t.id !== undefined && typeof t.title === 'string' && t.title.trim().length > 0));
        }
        if (Array.isArray(data.notifications)) {
            saveNotifications(mergeById(getNotifications(), data.notifications, n => n && n.id !== undefined));
        }

        runStorageMigrations();
        if (typeof showFeedbackToast === 'function') {
            showFeedbackToast('Saved records restored successfully.', 'success');
        }
        return { success: true };
    } catch (err) {
        console.error('Import failed:', err);
        if (typeof showFeedbackToast === 'function') {
            showFeedbackToast('Unable to restore saved records. Please choose a valid Deadline Buddy backup file.', 'error');
        }
        return { success: false, error: err.message || 'Invalid backup file.' };
    }
}

function seedDemoData() {
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.SUBJECTS);
    localStorage.removeItem(STORAGE_KEYS.PROJECTS);
    localStorage.removeItem(STORAGE_KEYS.SCHEDULES);
    localStorage.removeItem(STORAGE_KEYS.TASKS);
    localStorage.removeItem(STORAGE_KEYS.NOTIFICATIONS);
    initStorage();
    if (typeof AppDB !== 'undefined') {
        AppDB.putSingle('user', 'current', getUser());
        AppDB.putAll('subjects', getSubjects());
        AppDB.putAll('tasks', getTasks());
        AppDB.putAll('notifications', getNotifications());
    }
    if (typeof showFeedbackToast === 'function') {
        showFeedbackToast('Sample records restored.', 'success');
    }
}

// Auto-init on script load
initStorage();

// -----------------------------------------------------------------------------
// Storage NAMESPACE - used by subjects.html, task-form.html, and other pages.
// Bridges bare functions above with the dot-notation API the pages expect,
// and normalises field names between storage format and UI format.
// -----------------------------------------------------------------------------
const Storage = {
    db: AppDB,

    // -- Helpers --------------------------------------------------------------
    generateId() {
        return Date.now() + Math.floor(Math.random() * 9999);
    },

    // -- User -----------------------------------------------------------------
    getUser()          { return getUser(); },
    saveUser(u)        { return saveUser(u); },
    getAccounts()      { return getAccounts(); },
    findAccount(u)     { return findAccount(u); },
    createAccount(a)   { return createAccount(a); },
    updateAccount(u, updates) { return updateAccount(u, updates); },
    getSavedLogin()    { return getSavedLogin(); },
    saveSavedLogin(l)  { return saveSavedLogin(l); },
    clearSavedLogin()  { return clearSavedLogin(); },
    getTheme()         { return getTheme(); },
    saveTheme(t)       { return saveTheme(t); },

    // -- Categories (backward-compatible with legacy Subjects) ----------------
    getCategories() {
        return getSubjects().map(s => ({
            id:          s.id,
            name:        s.name || s.subjectName || '',
            contact:     s.contact || s.teacherName || s.teacher || '',
            schedule:    s.schedule || s.notes || '',
            color:       s.color || '#ff8ba7',
            // legacy aliases
            subjectName: s.name || s.subjectName || '',
            teacherName: s.contact || s.teacherName || s.teacher || '',
            notes:       s.schedule || s.notes || ''
        }));
    },
    saveCategory(data)        { return this.saveSubject(data); },
    updateCategory(id, data)  { return this.updateSubject(id, data); },
    deleteCategory(id)        { return this.deleteSubject(id); },

    getSubjects() {
        return this.getCategories();
    },

    saveSubject(data) {
        const subjects = getSubjects();
        const name = (data.name || data.subjectName || '').trim();
        const contact = (data.contact || data.teacher || data.teacherName || '').trim();
        const schedule = (data.schedule || data.notes || '').trim();
        const newSub = {
            id:          Date.now(),
            name,
            contact,
            schedule,
            color:       data.color || '#ff8ba7',
            subjectName: name,
            teacherName: contact,
            notes:       schedule
        };
        subjects.push(newSub);
        saveSubjects(subjects);
        return newSub;
    },

    updateSubject(id, data) {
        const subjects = getSubjects();
        const idx = subjects.findIndex(s => String(s.id) === String(id));
        if (idx !== -1) {
            const name = (data.name || data.subjectName || '').trim();
            const contact = (data.contact || data.teacher || data.teacherName || '').trim();
            const schedule = (data.schedule || data.notes || '').trim();
            subjects[idx] = {
                ...subjects[idx],
                name,
                contact,
                schedule,
                color:       data.color || subjects[idx].color || '#ff8ba7',
                subjectName: name,
                teacherName: contact,
                notes:       schedule
            };
            saveSubjects(subjects);
        }
    },

    deleteSubject(id) {
        const subjects = getSubjects().filter(s => String(s.id) !== String(id));
        saveSubjects(subjects);
    },

    // -- Projects -------------------------------------------------------------
    getProjects() {
        return getProjects();
    },
    saveProject(data) {
        const projects = getProjects();
        const proj = {
            id:          Date.now(),
            name:        (data.name || '').trim(),
            categoryId:  data.categoryId ? parseInt(data.categoryId, 10) : null,
            description: (data.description || '').trim(),
            status:      data.status || 'Active',
            createdAt:   new Date().toISOString()
        };
        projects.push(proj);
        saveProjects(projects);
        return proj;
    },
    updateProject(id, data) {
        const projects = getProjects();
        const idx = projects.findIndex(p => String(p.id) === String(id));
        if (idx !== -1) {
            projects[idx] = {
                ...projects[idx],
                name:        data.name !== undefined ? data.name.trim() : projects[idx].name,
                categoryId:  data.categoryId !== undefined ? (data.categoryId ? parseInt(data.categoryId, 10) : null) : projects[idx].categoryId,
                description: data.description !== undefined ? data.description.trim() : projects[idx].description,
                status:      data.status || projects[idx].status
            };
            saveProjects(projects);
        }
    },
    deleteProject(id) {
        const projects = getProjects().filter(p => String(p.id) !== String(id));
        saveProjects(projects);
    },

    // -- Schedules ------------------------------------------------------------
    getSchedules() {
        return getSchedules();
    },
    saveSchedule(data) {
        const schedules = getSchedules();
        const item = {
            id:            Date.now(),
            title:         (data.title || '').trim(),
            date:          data.date || '',
            startTime:     data.startTime || '09:00',
            endTime:       data.endTime || '',
            categoryId:    data.categoryId ? parseInt(data.categoryId, 10) : null,
            location:      (data.location || '').trim(),
            notes:         (data.notes || '').trim(),
            recurringDays: (data.recurringDays || '').trim()
        };
        schedules.push(item);
        saveSchedules(schedules);
        return item;
    },
    updateSchedule(id, data) {
        const schedules = getSchedules();
        const idx = schedules.findIndex(s => String(s.id) === String(id));
        if (idx !== -1) {
            schedules[idx] = {
                ...schedules[idx],
                title:         data.title !== undefined ? data.title.trim() : schedules[idx].title,
                date:          data.date !== undefined ? data.date : schedules[idx].date,
                startTime:     data.startTime !== undefined ? data.startTime : schedules[idx].startTime,
                endTime:       data.endTime !== undefined ? data.endTime : schedules[idx].endTime,
                categoryId:    data.categoryId !== undefined ? (data.categoryId ? parseInt(data.categoryId, 10) : null) : schedules[idx].categoryId,
                location:      data.location !== undefined ? data.location.trim() : schedules[idx].location,
                notes:         data.notes !== undefined ? data.notes.trim() : schedules[idx].notes,
                recurringDays: data.recurringDays !== undefined ? data.recurringDays.trim() : schedules[idx].recurringDays
            };
            saveSchedules(schedules);
        }
    },
    deleteSchedule(id) {
        const schedules = getSchedules().filter(s => String(s.id) !== String(id));
        saveSchedules(schedules);
    },

    // -- Tasks ----------------------------------------------------------------
    getTasks()         { return getTasks(); },

    saveTask(data) {
        const tasks = getTasks();
        // Parse ISO dueDate into separate date + time parts so server calculateReminderDate works
        const dueDateISO = data.dueDate || new Date().toISOString();
        const dueDateObj = new Date(dueDateISO);
        const dueDateStr  = formatLocalDateKey(dueDateObj) || formatLocalDateKey(new Date());
        const dueTimeHrs  = String(dueDateObj.getHours()).padStart(2, '0');
        const dueTimeMins = String(dueDateObj.getMinutes()).padStart(2, '0');
        const dueTimeStr  = `${dueTimeHrs}:${dueTimeMins}`;          // HH:MM

        const rawCat = data.categoryId !== undefined ? data.categoryId : data.subjectId;
        const catId = rawCat ? parseInt(rawCat, 10) : null;
        const projId = data.projectId ? parseInt(data.projectId, 10) : null;

        const newTask = {
            id:              Date.now(),
            userId:          'default',
            subjectId:       Number.isNaN(catId) ? null : catId,
            categoryId:      Number.isNaN(catId) ? null : catId,
            projectId:       Number.isNaN(projId) ? null : projId,
            title:           (data.title || '').trim(),
            type:            data.type || data.taskType || 'Personal',
            description:     (data.description || '').trim(),
            priority:        data.priority || 'Medium',
            status:          data.status || 'Pending',
            completedAt:     data.status === 'Completed' ? new Date().toISOString() : null,
            dueDate:         dueDateStr,
            dueTime:         dueTimeStr,
            reminderOffsets: Array.isArray(data.reminderOffsets) && data.reminderOffsets.length > 0
                                 ? data.reminderOffsets
                                 : ['1_day_before', '1_hour_before'],
            notes:           (data.notes || '').trim(),
            createdAt:       new Date().toISOString(),
            subtasks:        data.subtasks || []
        };
        tasks.push(newTask);
        saveTasks(tasks);
        if (typeof LocalNotificationService !== 'undefined') {
            LocalNotificationService.scheduleTaskReminders(newTask);
        }
        // Sync new task + its reminder offsets to the backend scheduler
        if (typeof PushManagerService !== 'undefined' && typeof PushManagerService.syncTasksToServer === 'function') {
            PushManagerService.syncTasksToServer(tasks).catch(() => {});
        }
        return newTask;
    },

    updateTask(id, data) {
        const tasks = getTasks();
        const idx = tasks.findIndex(t => String(t.id) === String(id));
        if (idx !== -1) {
            const nextStatus = data.status || tasks[idx].status;
            const wasCompleted = tasks[idx].status === 'Completed';

            // Re-parse dueDate into separate date + time parts if provided
            let dueDateStr  = tasks[idx].dueDate;
            let dueTimeStr  = tasks[idx].dueTime || '23:59';
            if (data.dueDate) {
                const dueDateObj = new Date(data.dueDate);
                if (!isNaN(dueDateObj.getTime())) {
                    dueDateStr  = formatLocalDateKey(dueDateObj);
                    const hrs   = String(dueDateObj.getHours()).padStart(2, '0');
                    const mins  = String(dueDateObj.getMinutes()).padStart(2, '0');
                    dueTimeStr  = `${hrs}:${mins}`;
                }
            }

            const rawCat = data.categoryId !== undefined ? data.categoryId : data.subjectId;
            const nextCatId = rawCat !== undefined ? (rawCat ? parseInt(rawCat, 10) : null) : tasks[idx].subjectId;
            const nextProjId = data.projectId !== undefined ? (data.projectId ? parseInt(data.projectId, 10) : null) : (tasks[idx].projectId || null);

            tasks[idx] = {
                ...tasks[idx],
                userId:          tasks[idx].userId || 'default',
                subjectId:       Number.isNaN(nextCatId) ? null : nextCatId,
                categoryId:      Number.isNaN(nextCatId) ? null : nextCatId,
                projectId:       Number.isNaN(nextProjId) ? null : nextProjId,
                title:           data.title !== undefined ? (data.title || '').trim() : tasks[idx].title,
                type:            data.type || data.taskType || tasks[idx].type,
                description:     data.description !== undefined ? (data.description || '').trim() : tasks[idx].description,
                priority:        data.priority || tasks[idx].priority,
                status:          nextStatus,
                completedAt:     nextStatus === 'Completed' ? (wasCompleted && tasks[idx].completedAt ? tasks[idx].completedAt : new Date().toISOString()) : null,
                dueDate:         dueDateStr,
                dueTime:         dueTimeStr,
                reminderOffsets: Array.isArray(data.reminderOffsets) && data.reminderOffsets.length > 0
                                     ? data.reminderOffsets
                                     : (tasks[idx].reminderOffsets || ['1_day_before', '1_hour_before']),
                notes:           data.notes !== undefined ? (data.notes || '').trim() : tasks[idx].notes,
                subtasks:        data.subtasks !== undefined ? data.subtasks : tasks[idx].subtasks,
                updatedAt:       new Date().toISOString()
            };
            saveTasks(tasks);
            if (typeof LocalNotificationService !== 'undefined') {
                if (nextStatus === 'Completed') {
                    LocalNotificationService.cancelTaskReminders(id);
                } else {
                    LocalNotificationService.scheduleTaskReminders(tasks[idx]);
                }
            }
            // Sync updated task to backend scheduler (cancels old reminders, creates new ones)
            if (typeof PushManagerService !== 'undefined' && typeof PushManagerService.syncTasksToServer === 'function') {
                PushManagerService.syncTasksToServer(tasks).catch(() => {});
            }
        }
    },

    deleteTask(id)            { return deleteTask(id); },
    updateTaskStatus(id, s)   { return updateTaskStatus(id, s); },
    getTaskById(id)           { return getTaskById(id); },

    // -- Subtasks -------------------------------------------------------------
    addSubtask(taskId, title)              { return addSubtask(taskId, title); },
    toggleSubtask(taskId, subtaskId)       { return toggleSubtask(taskId, subtaskId); },
    deleteSubtask(taskId, subtaskId)       { return deleteSubtask(taskId, subtaskId); },

    // -- Notifications --------------------------------------------------------
    getNotifications()    { return getNotifications(); },
    saveNotifications(n)  { return saveNotifications(n); },
    clearNotifications()  { return clearNotifications(); },

    // -- Backup / Restore -----------------------------------------------------
    exportBackupJSON()          { return exportBackupJSON(); },
    importBackupJSON(jsonStr)   { return importBackupJSON(jsonStr); },
    seedDemoData()              { return seedDemoData(); },

    // -- Supabase Cloud Sync --------------------------------------------------
    supabaseLogin(u, p)         { return supabaseLogin(u, p); },
    supabaseRegister(d)         { return supabaseRegister(d); },
    supabaseResetPassword(u, n, p) { return supabaseResetPassword(u, n, p); },
    syncFromCloud(u)            { return supabasePullData(u); },
    syncToCloud()               { return supabasePushCurrentData(); },
    processOfflineQueue()       { return processOfflineQueue(); },
    getOfflineQueue()           { return getOfflineQueue(); }
};

// On first load while online, flush any queued offline actions
if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
        if (navigator.onLine) {
            setTimeout(processOfflineQueue, 2000);
        }
    });
}
