/**
 * @file user-photos.js
 * @purpose IndexedDB library for custom photo grid: up to 3 albums, resized JPEGs + titles.
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends None.
 * @sideEffects IDB R/W, creates/revokes blob: URLs in app state.
 */

const DB_NAME = "switchblade_user_photos";
const DB_VERSION = 2;
const STORE = "pack";
const LIBRARY_ID = "library";
const LEGACY_PACK_ID = "default";
/** IndexedDB open timeout (ms) — hung open must not block boot forever. */
const IDB_OPEN_TIMEOUT_MS = 8000;

export const USER_PHOTOS_REVISION = "user-photos-v3";
export const MAX_ALBUMS = 3;
export const MAX_PHOTOS = 48;
const MAX_EDGE = 512;
const MAX_TITLE_LEN = 100;
const MAX_ALBUM_NAME_LEN = 80;

const ACCEPT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

/**
 * @param {string} t
 * @returns {string}
 */
function safeTitle(t) {
  const s = String(t ?? "")
    .replace(/[\r\n\0]/g, " ")
    .trim()
    .slice(0, MAX_TITLE_LEN);
  return s || "Foto";
}

/**
 * @param {string} t
 * @returns {string}
 */
function safeAlbumName(t, fallback) {
  const s = String(t ?? "")
    .replace(/[\r\n\0]/g, " ")
    .trim()
    .slice(0, MAX_ALBUM_NAME_LEN);
  return s || fallback;
}

/**
 * @param {string[]} raw
 * @returns {string[]}
 */
export function makeUniqueUserPhotoTitles(raw) {
  const seen = new Set();
  return raw.map((r) => {
    let s = safeTitle(r);
    const base = s;
    let n = 2;
    while (seen.has(s.toLowerCase())) {
      s = `${base} (${n})`;
      n += 1;
    }
    seen.add(s.toLowerCase());
    return s;
  });
}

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
        () => reject(new Error("switchblade_user_photos idb-open-timeout")),
        IDB_OPEN_TIMEOUT_MS,
      );
    }),
  ]);
}

/**
 * @returns {import("./user-photos.js").UserPhotosLibrary}
 */
export function defaultUserPhotosLibrary() {
  const now = Date.now();
  return {
    id: LIBRARY_ID,
    version: 2,
    activeSetId: "s0",
    updatedAt: now,
    sets: [
      {
        id: "s0",
        name: "Álbum 1",
        updatedAt: now,
        entries: [],
      },
    ],
  };
}

/**
 * @param {any} rec
 * @returns {import("./user-photos.js").UserPhotosLibrary}
 */
export function parseUserPhotosLibrary(rec) {
  if (!rec || rec.version !== 2 || !Array.isArray(rec.sets)) {
    return defaultUserPhotosLibrary();
  }
  let sets = rec.sets.slice(0, MAX_ALBUMS).map((s, i) => ({
    id: String(s.id || `s${i}`),
    name: safeAlbumName(s.name, `Álbum ${i + 1}`),
    updatedAt: Number(s.updatedAt) || Date.now(),
    entries: Array.isArray(s.entries)
      ? s.entries.slice(0, MAX_PHOTOS).map((e) => ({
          id: String(e.id || `up_${i}_${Date.now()}`),
          title: safeTitle(e.title),
          imageBlob: e.imageBlob,
          mime:
            e.mime && ACCEPT_TYPES.has(e.mime) ? e.mime : "image/jpeg",
        }))
      : [],
  }));
  if (sets.length === 0) {
    return defaultUserPhotosLibrary();
  }
  let activeSetId = String(rec.activeSetId || sets[0].id);
  if (!sets.some((s) => s.id === activeSetId)) activeSetId = sets[0].id;
  return {
    id: LIBRARY_ID,
    version: 2,
    activeSetId,
    updatedAt: Number(rec.updatedAt) || Date.now(),
    sets,
  };
}

/**
 * @param {any} v1Rec
 * @returns {import("./user-photos.js").UserPhotosLibrary}
 */
export function migrateV1PackToLibrary(v1Rec) {
  const now = Date.now();
  return {
    id: LIBRARY_ID,
    version: 2,
    activeSetId: "s0",
    updatedAt: now,
    sets: [
      {
        id: "s0",
        name: "Álbum 1",
        updatedAt: Number(v1Rec?.updatedAt) || now,
        entries: Array.isArray(v1Rec?.entries)
          ? v1Rec.entries.slice(0, MAX_PHOTOS)
          : [],
      },
    ],
  };
}

/**
 * @param {import("./user-photos.js").UserPhotosLibrary} library
 * @returns {import("./user-photos.js").UserPhotosSet | null}
 */
export function getActiveSetFromLibrary(library) {
  if (!library || !Array.isArray(library.sets) || library.sets.length === 0) {
    return null;
  }
  return (
    library.sets.find((s) => s.id === library.activeSetId) ||
    library.sets[0]
  );
}

async function idbGet(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const st = tx.objectStore(STORE);
    const r = st.get(key);
    r.onsuccess = () => resolve(r.result || null);
    r.onerror = () => reject(r.error);
  });
}

async function idbPut(db, rec) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const st = tx.objectStore(STORE);
    const r = st.put(rec);
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
  });
}

async function idbDelete(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const st = tx.objectStore(STORE);
    const r = st.delete(key);
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
  });
}

/**
 * Load library from IDB, migrating v1 pack if needed.
 * @returns {Promise<import("./user-photos.js").UserPhotosLibrary>}
 */
export async function getUserPhotosLibraryFromDb() {
  try {
    const db = await openDb();
    let libRec = await idbGet(db, LIBRARY_ID);
    if (libRec && libRec.version === 2) {
      db.close();
      return parseUserPhotosLibrary(libRec);
    }
    const legacy = await idbGet(db, LEGACY_PACK_ID);
    if (legacy && Array.isArray(legacy.entries)) {
      const library = migrateV1PackToLibrary(legacy);
      await idbPut(db, library);
      try {
        await idbDelete(db, LEGACY_PACK_ID);
      } catch { /* ignore */ }
      db.close();
      return library;
    }
    db.close();
    return defaultUserPhotosLibrary();
  } catch {
    return defaultUserPhotosLibrary();
  }
}

/**
 * @param {import("./user-photos.js").UserPhotosLibrary} library
 */
export async function saveUserPhotosLibraryToDb(library) {
  const parsed = parseUserPhotosLibrary(library);
  parsed.updatedAt = Date.now();
  parsed.sets.forEach((s) => {
    s.entries = s.entries.slice(0, MAX_PHOTOS);
    s.updatedAt = Date.now();
  });
  const db = await openDb();
  await idbPut(db, parsed);
  try {
    await idbDelete(db, LEGACY_PACK_ID);
  } catch { /* ignore */ }
  db.close();
}

/**
 * @param {File} file
 * @returns {Promise<{ imageBlob: ArrayBuffer, mime: string } | null>}
 */
export async function encodeImageFileToJpeg(file) {
  if (!file) return null;
  const t = file.type || "";
  if (!ACCEPT_TYPES.has(t) && !/\.(jpe?g|png|gif|webp)$/i.test(file.name)) {
    return null;
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  const w = bitmap.width;
  const h = bitmap.height;
  if (w < 1 || h < 1 || w > 8192 || h > 8192) {
    bitmap.close();
    return null;
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return null;
  }
  ctx.drawImage(bitmap, 0, 0, cw, ch);
  bitmap.close();
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        blob
          .arrayBuffer()
          .then((ab) => resolve({ imageBlob: ab, mime: "image/jpeg" }));
      },
      "image/jpeg",
      0.82,
    );
  });
}

/**
 * @param {any} slot — `appState.DATA.user_photos`
 */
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

const PLACEHOLDER_ITEMS = ["(Para adicionar fotos, abra Escolher tema → Minhas fotos → Editar)"];

/**
 * @param {any} up
 * @param {Array<{ title: string, imageBlob?: ArrayBuffer, mime?: string }>} entries
 */
function applyEntriesToTheme(up, entries) {
  if (!entries || entries.length === 0) {
    up.items = PLACEHOLDER_ITEMS.slice();
    up._objectUrls = [null];
    return;
  }
  up.items = entries.map((e) => e.title);
  up._objectUrls = entries.map((e) => {
    if (!e.imageBlob) return null;
    const mime = e.mime && ACCEPT_TYPES.has(e.mime) ? e.mime : "image/jpeg";
    try {
      return URL.createObjectURL(
        new Blob([e.imageBlob], { type: mime }),
      );
    } catch {
      return null;
    }
  });
}

/**
 * Load active album from IDB and attach blob URLs to `appState.DATA.user_photos`.
 * @param {any} appState
 */
export async function loadUserPhotosPackIntoAppState(appState) {
  const up = appState && appState.DATA && appState.DATA.user_photos;
  if (!up || !up.perCellBlobs) return;
  revokeObjectUrlsOnTheme(up);
  try {
    const library = await getUserPhotosLibraryFromDb();
    const active = getActiveSetFromLibrary(library);
    applyEntriesToTheme(up, active ? active.entries : []);
  } catch {
    applyEntriesToTheme(up, []);
  }
}

/**
 * @param {string} [setId] — optional set id; defaults to active set
 * @returns {Promise<{ id: string, title: string, imageBlob: ArrayBuffer, mime: string }[] | null>}
 */
export async function getUserPhotoEntriesFromDb(setId) {
  try {
    const library = await getUserPhotosLibraryFromDb();
    const set = setId
      ? library.sets.find((s) => s.id === setId)
      : getActiveSetFromLibrary(library);
    if (!set || !set.entries) return null;
    return set.entries;
  } catch {
    return null;
  }
}

/**
 * @deprecated Use saveUserPhotosLibraryToDb — kept for callers that save a single pack.
 * @param {Array<{ id: string, title: string, imageBlob: ArrayBuffer, mime: string }>} entries
 */
export async function saveUserPhotoPackToDb(entries) {
  const library = defaultUserPhotosLibrary();
  library.sets[0].entries = entries.slice(0, MAX_PHOTOS);
  await saveUserPhotosLibraryToDb(library);
}

/**
 * @param {File[]} files
 * @param {string[]} titles — parallel to `files` (or fewer → default names)
 * @returns {Promise<Array<{ id: string, title: string, imageBlob: ArrayBuffer, mime: string }>>}
 */
export async function buildEntriesFromFiles(files, titles) {
  const out = [];
  const usedIds = new Set();
  for (let i = 0; i < files.length && out.length < MAX_PHOTOS; i++) {
    const file = files[i];
    const enc = await encodeImageFileToJpeg(file);
    if (!enc) continue;
    const defaultTitle = file.name.replace(/\.[^.]+$/, "") || `Foto ${i + 1}`;
    const rawT = titles[i] != null ? titles[i] : defaultTitle;
    const id = `up_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}`;
    if (usedIds.has(id)) continue;
    usedIds.add(id);
    out.push({
      id,
      title: safeTitle(rawT),
      imageBlob: enc.imageBlob,
      mime: enc.mime,
    });
  }
  const tlist = out.map((e) => e.title);
  const unique = makeUniqueUserPhotoTitles(tlist);
  out.forEach((e, i) => {
    e.title = unique[i];
  });
  return out;
}

/**
 * @param {any} appState
 * @param {Array<{ id: string, title: string, imageBlob: ArrayBuffer, mime: string }>} entries
 */
export async function saveAndApplyUserPhotoPack(appState, entries) {
  await saveUserPhotoPackToDb(entries);
  await loadUserPhotosPackIntoAppState(appState);
}

export async function clearUserPhotosDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
