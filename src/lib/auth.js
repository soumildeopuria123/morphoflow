/* Local accounts: passwords are hashed in the browser and never leave this device. */
const ACCOUNTS_KEY = 'prismflow3d:accounts';
const SESSION_KEY = 'prismflow3d:session';
const PBKDF2_ITERATIONS = 150000;

const encoder = new TextEncoder();
const emailKey = (email) => String(email || '').trim().toLowerCase();

const toHex = (buffer) =>
  [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

function randomHex(bytes = 16) {
  const data = new Uint8Array(bytes);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(data);
  } else {
    for (let i = 0; i < data.length; i += 1) data[i] = Math.floor(Math.random() * 256);
  }
  return toHex(data);
}

function readAccounts() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (account) =>
        account && typeof account.id === 'string' && typeof account.email === 'string',
    );
  } catch {
    return [];
  }
}

function writeAccounts(accounts) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    /* storage may be blocked — the session still works until reload */
  }
  return accounts;
}

async function hashPassword(password, salt) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    /* Fallback for non-secure contexts (e.g. opening the built file directly). Demo-grade only. */
    let hash = 2166136261;
    const value = `${salt}:${password}`;
    for (let i = 0; i < value.length; i += 1) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `fallback-${(hash >>> 0).toString(16)}`;
  }
  const key = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    key,
    256,
  );
  return toHex(bits);
}

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());

export function listAccounts() {
  return readAccounts();
}

export async function createAccount({ name, email, password }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = emailKey(email);
  if (cleanName.length < 2) {
    return { error: 'Add your name so we know whose diagrams these are.' };
  }
  if (!isEmail(cleanEmail)) {
    return { error: 'That email doesn’t look right — check for a typo.' };
  }
  if (String(password || '').length < 8) {
    return { error: 'Use at least 8 characters for your password.' };
  }
  const accounts = readAccounts();
  if (accounts.some((account) => account.email === cleanEmail)) {
    return { error: 'That email already has an account here. Sign in instead.' };
  }
  const salt = randomHex(16);
  const hash = await hashPassword(password, salt);
  const account = {
    id: `acct-${randomHex(8)}`,
    name: cleanName,
    email: cleanEmail,
    salt,
    hash,
    createdAt: Date.now(),
  };
  writeAccounts([...accounts, account]);
  return { account };
}

export async function signInAccount({ email, password }) {
  const cleanEmail = emailKey(email);
  const account = readAccounts().find((entry) => entry.email === cleanEmail);
  if (!account) return { error: 'No account with that email on this device. Sign up instead.' };
  const hash = await hashPassword(String(password || ''), account.salt);
  if (hash !== account.hash) return { error: 'That password doesn’t match this account.' };
  return { account };
}

const publicAccount = ({ id, name, email }) => ({ id, name, email });

export function saveSession(account) {
  try {
    localStorage.setItem(SESSION_KEY, account.id);
  } catch {
    /* ignore */
  }
  return publicAccount(account);
}

export function loadSession() {
  try {
    const id = localStorage.getItem(SESSION_KEY);
    if (!id) return null;
    const account = readAccounts().find((entry) => entry.id === id);
    return account ? publicAccount(account) : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}
