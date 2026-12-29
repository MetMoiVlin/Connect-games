const DB_NAME = 'connect-words-library';
const STORE = 'snapshots';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readSnapshot() {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get('current');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

async function saveSnapshot(snapshot) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).put(snapshot, 'current');
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export async function loadEdits({ requireOnline = false } = {}) {
  try {
    const response = await fetch('./api/library', { cache: 'no-store' });
    if (!response.ok) throw new Error('Library unavailable');
    const result = await response.json();
    if (!Array.isArray(result.entries)) throw new Error('Invalid library');
    if (!Array.isArray(result.settings)) throw new Error('Invalid library settings');
    try { await saveSnapshot(result); } catch { /* Current session can still use the data. */ }
    return result;
  } catch {
    if (requireOnline) throw new Error('Could not refresh the saved library.');
    try {
      const saved = await readSnapshot();
      return Array.isArray(saved) ? { entries: saved, settings: [] } : saved || { entries: [], settings: [] };
    } catch { return { entries: [], settings: [] }; }
  }
}
