const DB_NAME = 'prismflow3d';
const STORE = 'projects';
const USERS_KEY = 'prismflow3d:users';
const ACTIVE_KEY = 'prismflow3d:active-user';
const LEGACY_KEY = 'autosave';
const LEGACY_LS_KEY = 'prismflow3d:autosave';

const docKey = (userId) => `autosave:${userId}`;
const lsKey = (userId) => `prismflow3d:user:${userId}:autosave`;

const DEFAULT_USERS = [
  { id: 'user-1', name: 'User 1' },
  { id: 'user-2', name: 'User 2' },
];

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readDb(key) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function writeDb(key, payload) {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(payload, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function deleteDb(key) {
  const db = await openDb();
  try {
    await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } finally {
    db.close();
  }
}

/* ------------------------------ users ------------------------------ */

export function loadUsers() {
  let list = null;
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed.filter(
          (user) => user && typeof user.id === 'string' && typeof user.name === 'string',
        );
      }
    }
  } catch {
    /* storage may be blocked — fall back to the defaults */
  }
  if (!list || !list.length) {
    list = DEFAULT_USERS.map((user) => ({ ...user }));
    saveUsers(list);
  }
  return list;
}

export function saveUsers(users) {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch {
    /* the list still works in memory for this session */
  }
  return users;
}

export function loadActiveUserId(users) {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    if (raw && users.some((user) => user.id === raw)) return raw;
  } catch {
    /* fall through to the first user */
  }
  return users[0]?.id || DEFAULT_USERS[0].id;
}

export function saveActiveUserId(userId) {
  try {
    localStorage.setItem(ACTIVE_KEY, userId);
  } catch {
    /* ignore */
  }
  return userId;
}

/* ---------------------------- autosaves ---------------------------- */

export async function saveAutosave(userId, doc) {
  const payload = { ...doc, owner: userId, updatedAt: Date.now() };
  try {
    localStorage.setItem(lsKey(userId), JSON.stringify(payload));
  } catch {
    /* storage may be full or blocked — IndexedDB below is the fallback */
  }
  try {
    await writeDb(docKey(userId), payload);
    return { ok: true, at: payload.updatedAt };
  } catch {
    return { ok: false, at: payload.updatedAt, fallback: true };
  }
}

export async function loadAutosave(userId, { migrate = true } = {}) {
  try {
    const value = await readDb(docKey(userId));
    if (value) return value;
  } catch {
    /* fall through to localStorage */
  }
  try {
    const raw = localStorage.getItem(lsKey(userId));
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore malformed autosave */
  }
  if (migrate && userId === DEFAULT_USERS[0].id) return adoptLegacyAutosave(userId);
  return null;
}

/* One-time move of the pre-users autosave into the first user's slot so nobody loses a diagram. */
async function adoptLegacyAutosave(userId) {
  let legacy = null;
  try {
    legacy = await readDb(LEGACY_KEY);
  } catch {
    /* ignore */
  }
  if (!legacy) {
    try {
      const raw = localStorage.getItem(LEGACY_LS_KEY);
      if (raw) legacy = JSON.parse(raw);
    } catch {
      /* ignore */
    }
  }
  if (!legacy || !Array.isArray(legacy.nodes)) return null;
  await saveAutosave(userId, legacy);
  try {
    localStorage.removeItem(LEGACY_LS_KEY);
  } catch {
    /* ignore */
  }
  try {
    await deleteDb(LEGACY_KEY);
  } catch {
    /* ignore */
  }
  return { ...legacy, owner: userId };
}

/* Is there a diagram from the pre-account "User 1" profile on this device? */
export function hasLocalWorkspace() {
  try {
    return (
      !!localStorage.getItem(lsKey(DEFAULT_USERS[0].id)) ||
      !!localStorage.getItem(LEGACY_LS_KEY)
    );
  } catch {
    return false;
  }
}

/* Copy the pre-account diagram into an account. Only ever called when the person ticks the box. */
export async function claimLocalWorkspace(accountId) {
  if (!accountId || accountId === DEFAULT_USERS[0].id) return false;
  const own = await loadAutosave(accountId, { migrate: false });
  if (own && Array.isArray(own.nodes)) return false;
  const local = await loadAutosave(DEFAULT_USERS[0].id);
  if (!local || !Array.isArray(local.nodes)) return false;
  await saveAutosave(accountId, local);
  await clearAutosave(DEFAULT_USERS[0].id);
  return true;
}

export async function clearAutosave(userId) {
  try {
    localStorage.removeItem(lsKey(userId));
  } catch {
    /* ignore */
  }
  try {
    await deleteDb(docKey(userId));
  } catch {
    /* ignore */
  }
}
