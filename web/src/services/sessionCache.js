/**
 * Cache hasil per sesi tab di IndexedDB (tanpa login, tanpa server).
 *
 * - sessionId di sessionStorage: bertahan saat refresh, hilang saat tab ditutup.
 * - Data sesi lain yang tidak aktif > 30 menit dibersihkan saat aplikasi dibuka.
 * - Semua fungsi aman dipanggil walau IndexedDB tidak tersedia (menjadi no-op).
 */

const DB_NAME = 'cek-cahaya';
const DB_VERSION = 1;
const SESSION_KEY = 'cek-cahaya-session';
const SESSIONS_META = 'sessions';
const STALE_MS = 30 * 60 * 1000;
const HEARTBEAT_MS = 60 * 1000;

function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const SESSION_ID = (() => {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = uuid();
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return uuid();
  }
})();

export const newId = uuid;

let dbPromise = null;
function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB tidak tersedia'));
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        const items = db.createObjectStore('items', { keyPath: 'id' });
        items.createIndex('sessionId', 'sessionId');
        db.createObjectStore('meta');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

/** Jalankan fn(stores) dalam satu transaksi; resolve dengan nilai yang di-set lewat `out` setelah commit. */
async function tx(names, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(names, mode);
    const out = { value: undefined };
    const stores = Object.fromEntries(names.map((n) => [n, t.objectStore(n)]));
    fn(stores, out);
    t.oncomplete = () => resolve(out.value);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

const safe = (p, fallback) =>
  p.catch((err) => {
    if (import.meta.env.DEV) console.warn('[sessionCache]', err);
    return fallback;
  });

// ---------- housekeeping sesi ----------

async function touchAndPrune() {
  const now = Date.now();
  const stale = await tx(['meta'], 'readwrite', ({ meta }, out) => {
    const req = meta.get(SESSIONS_META);
    req.onsuccess = () => {
      const sessions = req.result || {};
      sessions[SESSION_ID] = now;
      out.value = Object.keys(sessions).filter((id) => id !== SESSION_ID && now - sessions[id] > STALE_MS);
      out.value.forEach((id) => delete sessions[id]);
      meta.put(sessions, SESSIONS_META);
    };
  });
  for (const id of stale || []) {
    await tx(['items', 'meta'], 'readwrite', ({ items, meta }) => {
      items.index('sessionId').openCursor(IDBKeyRange.only(id)).onsuccess = (e) => {
        const cur = e.target.result;
        if (cur) {
          cur.delete();
          cur.continue();
        }
      };
      meta.delete(IDBKeyRange.bound(`${id}:`, `${id}:￿`));
    });
  }
}

const ready = safe(touchAndPrune(), null);
if (typeof window !== 'undefined') {
  setInterval(() => safe(touchAndPrune(), null), HEARTBEAT_MS);
}

// ---------- item ----------

/** Semua item sesi ini untuk satu scope, urut sesuai urutan ditambahkan. */
export async function loadItems(scope) {
  await ready;
  const all = await safe(
    tx(['items'], 'readonly', ({ items }, out) => {
      const req = items.index('sessionId').getAll(IDBKeyRange.only(SESSION_ID));
      req.onsuccess = () => {
        out.value = req.result;
      };
    }),
    []
  );
  return (all || []).filter((r) => r.scope === scope).sort((a, b) => a.order - b.order);
}

export function putItem(record) {
  return safe(
    tx(['items'], 'readwrite', ({ items }) => {
      items.put({ ...record, sessionId: SESSION_ID });
    }),
    null
  );
}

/** Gabungkan perubahan ke record yang ada; diabaikan jika record belum tersimpan. */
export function updateItem(id, changes) {
  return safe(
    tx(['items'], 'readwrite', ({ items }) => {
      const req = items.get(id);
      req.onsuccess = () => {
        if (req.result) items.put({ ...req.result, ...changes });
      };
    }),
    null
  );
}

export function deleteItem(id) {
  return safe(
    tx(['items'], 'readwrite', ({ items }) => {
      items.delete(id);
    }),
    null
  );
}

export function clearScope(scope) {
  return safe(
    tx(['items', 'meta'], 'readwrite', ({ items, meta }) => {
      items.index('sessionId').openCursor(IDBKeyRange.only(SESSION_ID)).onsuccess = (e) => {
        const cur = e.target.result;
        if (!cur) return;
        if (cur.value.scope === scope) cur.delete();
        cur.continue();
      };
      meta.delete(`${SESSION_ID}:${scope}`);
    }),
    null
  );
}

// ---------- meta per scope ----------

export async function loadMeta(scope) {
  await ready;
  return safe(
    tx(['meta'], 'readonly', ({ meta }, out) => {
      const req = meta.get(`${SESSION_ID}:${scope}`);
      req.onsuccess = () => {
        out.value = req.result ?? null;
      };
    }),
    null
  );
}

export function saveMeta(scope, value) {
  return safe(
    tx(['meta'], 'readwrite', ({ meta }) => {
      meta.put(value, `${SESSION_ID}:${scope}`);
    }),
    null
  );
}

// ---------- citra ----------

/**
 * Salinan citra yang diperkecil untuk disimpan (sisi terpanjang <= maxDim, JPEG).
 * Mengembalikan juga ukuran asli untuk ditampilkan di detail.
 */
export async function makeStoredImage(file, maxDim = 1600) {
  const bmp = await createImageBitmap(file);
  const { width, height } = bmp;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal mengompres citra'))), 'image/jpeg', 0.88)
  );
  return { blob, width, height };
}
