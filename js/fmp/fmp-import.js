/**
 * @file fmp-import.js
 * @purpose Parse a delivered FMP zip / WebP folder and install it as the active set.
 * Sibling modules are loaded with ?v= only (no static island imports).
 */

const FMP_SET_STEM_COUNT = 16;
const FMP_SET_TILE_COUNT = 16;

function appVer() {
  const v =
    (typeof window !== "undefined" && window.__SB_APP_VERSION) ||
    (typeof window !== "undefined" && window.__SB_BOOTSTRAP_VERSION) ||
    "dev";
  return encodeURIComponent(String(v));
}

async function loadZip() {
  return import(`./fmp-zip.js?v=${appVer()}`);
}

async function loadStore() {
  return import(`./fmp-custom-store.js?v=${appVer()}`);
}

function basename(path) {
  const s = String(path || "").replace(/\\/g, "/");
  const parts = s.split("/");
  return parts[parts.length - 1] || "";
}

function normalizeName(path) {
  return basename(path)
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/_+/g, "-");
}

export function parseFmpSetFilename(filename) {
  const name = normalizeName(filename);
  if (name.includes("__macosx") || name.startsWith(".")) return null;
  let m = name.match(/^(.+)-source\.webp$/);
  if (m && m[1]) return { stem: m[1], kind: "source" };
  m = name.match(/^(.+)-(\d{1,2})\.webp$/);
  if (m && m[1]) {
    const n = Number(m[2]);
    if (n >= 1 && n <= 16) return { stem: m[1], kind: String(n).padStart(2, "0") };
  }
  return null;
}

function fileKey(stem, kind) {
  return kind === "source" ? `${stem}-source` : `${stem}-${kind}`;
}

function completeStems(files) {
  const byStem = new Map();
  for (const key of Object.keys(files)) {
    const parsed = parseFmpSetFilename(key + ".webp");
    if (!parsed) continue;
    if (!byStem.has(parsed.stem)) {
      byStem.set(parsed.stem, { source: false, tiles: new Set() });
    }
    const rec = byStem.get(parsed.stem);
    if (parsed.kind === "source") rec.source = true;
    else rec.tiles.add(parsed.kind);
  }
  const complete = [];
  for (const [stem, rec] of byStem) {
    if (rec.source && rec.tiles.size === FMP_SET_TILE_COUNT) complete.push(stem);
  }
  complete.sort();
  return complete;
}

export function buildFmpSetFromNamedBlobs(items) {
  const files = {};
  for (const item of items) {
    const parsed = parseFmpSetFilename(item.name);
    if (!parsed) continue;
    files[fileKey(parsed.stem, parsed.kind)] = item.blob;
  }
  return { files, stems: completeStems(files) };
}

export async function parseFmpZipBuffer(buffer) {
  const zip = await loadZip();
  const entries = await zip.unzipEntries(buffer);
  const items = [];
  for (const ent of entries) {
    if (!/\.webp$/i.test(ent.name)) continue;
    items.push({
      name: ent.name,
      blob: new Blob([ent.bytes], { type: "image/webp" }),
    });
  }
  return buildFmpSetFromNamedBlobs(items);
}

export async function parseFmpFileList(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 1 && /\.zip$/i.test(files[0].name || "")) {
    return parseFmpZipBuffer(await files[0].arrayBuffer());
  }
  const items = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name || "")) {
      const parsed = await parseFmpZipBuffer(await f.arrayBuffer());
      for (const [key, blob] of Object.entries(parsed.files)) {
        items.push({ name: key + ".webp", blob });
      }
      continue;
    }
    items.push({ name: f.webkitRelativePath || f.name, blob: f });
  }
  return buildFmpSetFromNamedBlobs(items);
}

export function fmpSetErrorMessage(parsed) {
  const n = parsed.stems.length;
  if (n >= FMP_SET_STEM_COUNT) return "";
  if (n === 0) {
    return "Nenhuma foto FMP completa, use nome-source.webp e os arquivos de nome-01.webp a nome-16.webp";
  }
  return `Encontramos ${n} foto completa${n === 1 ? "" : "s"}, são necessárias ${FMP_SET_STEM_COUNT}.`;
}

export async function installFmpParsedSet(parsed, name) {
  const err = fmpSetErrorMessage(parsed);
  if (err) throw new Error(err);
  const store = await loadStore();
  const stems = parsed.stems.slice(0, FMP_SET_STEM_COUNT);
  const files = {};
  for (const stem of stems) {
    files[fileKey(stem, "source")] = parsed.files[fileKey(stem, "source")];
    for (let i = 1; i <= 16; i++) {
      const kind = String(i).padStart(2, "0");
      files[fileKey(stem, kind)] = parsed.files[fileKey(stem, kind)];
    }
  }
  await store.saveFmpCustomSet({ name: name || "Conjunto personalizado", stems, files });
}

export async function fmpCustomSetStatus() {
  const store = await loadStore();
  const rec = await store.loadFmpCustomSet();
  const stored = !!(rec && Array.isArray(rec.stems) && rec.stems.length === 16);
  const enabled = stored && rec.useCustom !== false;
  if (!stored) {
    return { stored: false, enabled: false, label: "Conjunto padrão" };
  }
  return {
    stored: true,
    enabled,
    label: enabled ? `Conjunto personalizado (${rec.stems.length} fotos)` : "Conjunto padrão",
    name: rec.name || "Conjunto personalizado",
  };
}

export async function removeFmpCustomSet() {
  const store = await loadStore();
  await store.clearFmpCustomSet();
}

let _wired = false;

async function refreshFmpSetStatus() {
  const statusEl = document.getElementById("fmp-set-status");
  const wrap = document.getElementById("fmp-set-in-use-wrap");
  const sel = document.getElementById("fmp-set-in-use");
  const removeBtn = document.getElementById("fmp-set-remove");
  try {
    const st = await fmpCustomSetStatus();
    if (statusEl) statusEl.textContent = "Em uso: " + st.label;
    if (wrap) wrap.hidden = !st.stored;
    if (sel) sel.value = st.enabled ? "custom" : "builtin";
    if (removeBtn) removeBtn.disabled = !st.stored;
  } catch {
    if (statusEl) statusEl.textContent = "Conjunto padrão em uso";
    if (wrap) wrap.hidden = true;
    if (removeBtn) removeBtn.disabled = true;
  }
}

async function onFmpSetFiles(fileList) {
  const statusEl = document.getElementById("fmp-set-status");
  const errEl = document.getElementById("fmp-set-error");
  if (errEl) errEl.textContent = "";
  if (!fileList || !fileList.length) return;
  if (statusEl) statusEl.textContent = "Carregando conjunto…";
  try {
    const parsed = await parseFmpFileList(fileList);
    await installFmpParsedSet(parsed, "Conjunto personalizado");
    await refreshFmpSetStatus();
    if (typeof window.reloadFmpCustomCatalog === "function") {
      await window.reloadFmpCustomCatalog();
    }
  } catch (err) {
    if (errEl) errEl.textContent = err && err.message ? String(err.message) : "Falha ao carregar conjunto";
    await refreshFmpSetStatus();
  }
}

function bindFmpSetEditor() {
  if (_wired) return;
  _wired = true;
  const input = document.getElementById("fmp-set-file-input");
  const removeBtn = document.getElementById("fmp-set-remove");
  const closeBtn = document.getElementById("fmp-set-close");
  const sel = document.getElementById("fmp-set-in-use");
  input?.addEventListener("change", (ev) => {
    const files = ev.target && ev.target.files;
    void onFmpSetFiles(files);
    if (ev.target) ev.target.value = "";
  });
  sel?.addEventListener("change", async () => {
    const store = await loadStore();
    const useCustom = sel.value === "custom";
    try {
      await store.setFmpCustomSetEnabled(useCustom);
      await refreshFmpSetStatus();
      if (typeof window.reloadFmpCustomCatalog === "function") {
        await window.reloadFmpCustomCatalog();
      }
    } catch {
      await refreshFmpSetStatus();
    }
  });
  removeBtn?.addEventListener("click", async (ev) => {
    ev.preventDefault();
    try {
      await removeFmpCustomSet();
      await refreshFmpSetStatus();
      if (typeof window.reloadFmpCustomCatalog === "function") {
        await window.reloadFmpCustomCatalog();
      }
    } catch {
      /* ignore */
    }
  });
  closeBtn?.addEventListener("click", (ev) => {
    ev.preventDefault();
    const m = document.getElementById("fmp-set-editor-modal");
    if (m) m.style.display = "none";
  });
}

export async function openFmpSetEditor() {
  bindFmpSetEditor();
  await refreshFmpSetStatus();
  const m = document.getElementById("fmp-set-editor-modal");
  if (m) m.style.display = "flex";
}
