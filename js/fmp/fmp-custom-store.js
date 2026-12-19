/**
 * @file fmp-custom-store.js
 * @purpose IndexedDB storage for a customer FMP mosaic set (16 sources × 16 tiles).
 */

const DB_NAME = "switchblade_fmp_custom";
const DB_VERSION = 1;
const STORE = "pack";
const SET_ID = "set";
const IDB_OPEN_TIMEOUT_MS = 8000;

/** @type {string[]} */
let _blobUrls = [];

function openDb() {
  return Promise.race([
    new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "id" });
        }
      };
    }),
    new Promise((_, reject) => {
      setTimeout(
        () => reject(new Error("switchblade_fmp_custom idb-open-timeout")),
        IDB_OPEN_TIMEOUT_MS,
      );
    }),
  ]);
}

function revokeBlobUrls() {
  for (const u of _blobUrls) {
    try {
      URL.revokeObjectURL(u);
    } catch {
      /* ignore */
    }
  }
  _blobUrls = [];
}

function blobUrl(blob) {
  const u = URL.createObjectURL(asBlob(blob));
  _blobUrls.push(u);
  return u;
}

function asBlob(value) {
  if (value instanceof Blob) return value;
  if (value instanceof ArrayBuffer) return new Blob([value], { type: "image/webp" });
  if (value && value.buffer instanceof ArrayBuffer) {
    return new Blob([value.buffer], { type: "image/webp" });
  }
  return new Blob([], { type: "image/webp" });
}

export function fmpFileKey(stem, kind) {
  return kind === "source" ? `${stem}-source` : `${stem}-${kind}`;
}

async function putRecord(record) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE).put(record);
  });
  db.close();
}

/**
 * @param {{ name?: string, stems: string[], files: Record<string, Blob> }} set
 */
export async function saveFmpCustomSet(set) {
  const record = {
    id: SET_ID,
    name: String(set.name || "Conjunto personalizado"),
    stems: set.stems.slice(),
    files: set.files,
    useCustom: true,
    updatedAt: Date.now(),
  };
  await putRecord(record);
}

export async function loadFmpCustomSet() {
  const db = await openDb();
  const rec = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    tx.onerror = () => reject(tx.error);
    const req = tx.objectStore(STORE).get(SET_ID);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return rec;
}

export async function clearFmpCustomSet() {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE).delete(SET_ID);
  });
  db.close();
  revokeBlobUrls();
}

function recIsComplete(rec) {
  return !!(rec && Array.isArray(rec.stems) && rec.stems.length === 16 && rec.files);
}

/** Existing uploads with no flag stay active (previous behaviour). */
export function fmpCustomSetIsEnabled(rec) {
  return recIsComplete(rec) && rec.useCustom !== false;
}

/**
 * Keep the uploaded files on device; switch which set FMP uses.
 * @param {boolean} enabled
 * @returns {Promise<boolean>}
 */
export async function setFmpCustomSetEnabled(enabled) {
  const rec = await loadFmpCustomSet();
  if (!recIsComplete(rec)) return false;
  rec.useCustom = !!enabled;
  rec.updatedAt = Date.now();
  await putRecord(rec);
  return true;
}

/**
 * @returns {Promise<null | { stems: string[], sourceUrl: (stem: string) => string, tileUrl: (stem: string, index1: number) => string, name: string }>}
 */
export async function loadFmpCustomRuntime() {
  const rec = await loadFmpCustomSet();
  if (!fmpCustomSetIsEnabled(rec)) {
    return null;
  }
  revokeBlobUrls();
  const files = rec.files;
  const pad = (n) => String(n).padStart(2, "0");
  const sourceUrls = {};
  const tileUrls = {};
  for (const stem of rec.stems) {
    const src = files[fmpFileKey(stem, "source")];
    if (src) sourceUrls[stem] = blobUrl(src);
    for (let i = 1; i <= 16; i++) {
      const tile = files[fmpFileKey(stem, pad(i))];
      if (tile) tileUrls[fmpFileKey(stem, pad(i))] = blobUrl(tile);
    }
  }
  return {
    name: rec.name || "Conjunto personalizado",
    stems: rec.stems.slice(),
    sourceUrl(stem) {
      return sourceUrls[stem] || "";
    },
    tileUrl(stem, index1) {
      return tileUrls[fmpFileKey(stem, pad(index1))] || "";
    },
  };
}
