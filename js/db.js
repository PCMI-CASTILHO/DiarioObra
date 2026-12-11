const DB_NAME = 'DiarioObraDB';
const DB_VERSION = 2;
const STORE_REGISTROS = 'registros';
const STORE_DRAFTS = 'drafts';
const ACTIVE_DRAFT_KEY = 'active';
const LEGACY_DRAFT_KEY = 'diarioDraft';

let dbPromise = null;

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transação abortada'));
  });
}

export function initDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = req.result;
      const tx = req.transaction;

      let regStore;
      if (!db.objectStoreNames.contains(STORE_REGISTROS)) {
        regStore = db.createObjectStore(STORE_REGISTROS, { keyPath: 'id' });
      } else {
        regStore = tx.objectStore(STORE_REGISTROS);
      }

      if (!regStore.indexNames.contains('sincronizado')) {
        regStore.createIndex('sincronizado', 'sincronizado', { unique: false });
      }
      if (!regStore.indexNames.contains('chave')) {
        regStore.createIndex('chave', 'chave', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'key' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

export async function getAllRecords() {
  const db = await initDB();
  const tx = db.transaction(STORE_REGISTROS, 'readonly');
  return reqToPromise(tx.objectStore(STORE_REGISTROS).getAll());
}

export async function getRecord(id) {
  const db = await initDB();
  const tx = db.transaction(STORE_REGISTROS, 'readonly');
  return reqToPromise(tx.objectStore(STORE_REGISTROS).get(Number(id)));
}

export async function getRecordByChave(chave) {
  if (!chave) return null;
  const db = await initDB();
  const tx = db.transaction(STORE_REGISTROS, 'readonly');
  const idx = tx.objectStore(STORE_REGISTROS).index('chave');
  const res = await reqToPromise(idx.get(chave));
  return res || null;
}

export async function putRecord(record) {
  const db = await initDB();
  const tx = db.transaction(STORE_REGISTROS, 'readwrite');
  tx.objectStore(STORE_REGISTROS).put(record);
  await txDone(tx);
  return record;
}

export async function deleteRecordById(id) {
  const db = await initDB();
  const tx = db.transaction(STORE_REGISTROS, 'readwrite');
  tx.objectStore(STORE_REGISTROS).delete(Number(id));
  await txDone(tx);
}

export async function clearAllRecords() {
  const db = await initDB();
  const tx = db.transaction(STORE_REGISTROS, 'readwrite');
  tx.objectStore(STORE_REGISTROS).clear();
  await txDone(tx);
}

export async function saveDraftDB(draft) {
  const db = await initDB();
  const tx = db.transaction(STORE_DRAFTS, 'readwrite');
  tx.objectStore(STORE_DRAFTS).put({ key: ACTIVE_DRAFT_KEY, ...draft, savedAt: Date.now() });
  await txDone(tx);
}

export async function loadDraftDB() {
  const db = await initDB();
  const tx = db.transaction(STORE_DRAFTS, 'readonly');
  const existing = await reqToPromise(tx.objectStore(STORE_DRAFTS).get(ACTIVE_DRAFT_KEY));
  if (existing) return existing;

  // Migração única de rascunho legado no localStorage
  try {
    const legacyRaw = localStorage.getItem(LEGACY_DRAFT_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (parsed && parsed.formData) {
        await saveDraftDB(parsed);
        localStorage.removeItem(LEGACY_DRAFT_KEY);
        return parsed;
      }
    }
  } catch {}
  return null;
}

export async function clearDraftDB() {
  const db = await initDB();
  const tx = db.transaction(STORE_DRAFTS, 'readwrite');
  tx.objectStore(STORE_DRAFTS).delete(ACTIVE_DRAFT_KEY);
  await txDone(tx);
  try { localStorage.removeItem(LEGACY_DRAFT_KEY); } catch {}
}
