/**
 * @file camera-pack.js * @purpose IndexedDB for the Camera theme: 24 tile JPEGs from one captured photo.
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends None.
 * @sideEffects IDB R/W, blob: URLs on `appState.DATA.camera`
 */

import { ensureCameraGridShape } from "../themes/data/camera.js";

const DB_NAME = "switchblade_camera_tiles";
const DB_VERSION = 1;
const STORE = "pack";
const PACK_ID = "default";

const ACCEPT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
  });
}

function revokeObjectUrlsOnTheme(slot) {
  if (!slot || !Array.isArray(slot._objectUrls)) return;
  slot._objectUrls.forEach((u) => {
    if (u && String(u).startsWith("blob:")) {
      try {
        URL.revokeObjectURL(u);
      } catch { /* ignore */ }
    }
  });
}

const PL = "(No photo)";

function emptyPlaceholder() {
  return {
    items: Array.from({ length: 24 }, () => PL),
    _objectUrls: Array(24).fill(null),
  };
}

/** Clears IDB and in-memory blob URLs so the grid can return to live camera preview. */
export async function clearCameraPackAndResetState(appState) {
  const cam = appState && appState.DATA && appState.DATA.camera;
  if (!cam) return;
  revokeObjectUrlsOnTheme(cam);
  try {
    await clearCameraDatabase();
  } catch {
    /* ignore */
  }
  Object.assign(cam, emptyPlaceholder());
}

/**
 * @param {any} appState
 */
export async function loadCameraPackIntoAppState(appState) {
  const cam = appState && appState.DATA && appState.DATA.camera;
  if (!cam || !cam.perCellBlobs) return;
  ensureCameraGridShape(cam);
  revokeObjectUrlsOnTheme(cam);
  let rec = null;
  try {
    const db = await openDb();
    rec = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const st = tx.objectStore(STORE);
      const r = st.get(PACK_ID);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => reject(r.error);
    });
    db.close();
  } catch {
    Object.assign(cam, emptyPlaceholder());
    return;
  }
  if (
    !rec ||
    !rec.entries ||
    !Array.isArray(rec.entries) ||
    rec.entries.length === 0
  ) {
    Object.assign(cam, emptyPlaceholder());
    return;
  }
  cam.items = rec.entries.map((e) => e.title);
  cam._objectUrls = rec.entries.map((e) => {
    if (!e.imageBlob) return null;
    const mime = e.mime && ACCEPT_TYPES.has(e.mime) ? e.mime : "image/jpeg";
    try {
      return URL.createObjectURL(new Blob([e.imageBlob], { type: mime }));
    } catch {
      return null;
    }
  });
  ensureCameraGridShape(cam);
}

/**
 * @param {Array<{ id: string, title: string, imageBlob: ArrayBuffer, mime: string }>} entries
 */
export async function saveCameraPackToDb(entries) {
  const db = await openDb();
  const pack = {
    id: PACK_ID,
    version: 1,
    updatedAt: Date.now(),
    entries: entries.slice(0, 24),
  };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const st = tx.objectStore(STORE);
    const r = st.put(pack);
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
  });
  db.close();
}

export function clearCameraDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
