/**
 * @file app-shell-loader.js
 * @purpose Resolve entry module via build manifest, fallback to app-entry.
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends build-manifest.json (optional), ./app-entry.js
 * @sideEffects Sets runtime shell/build globals before boot import.
 */

function isUsableAppVersion(v) {
  const s = String(v || "").trim();
  return !!s && s !== "dev";
}

function resolveRuntimeVersion() {
  try {
    const u = new URL(import.meta.url);
    const q = u.searchParams.get("v");
    if (isUsableAppVersion(q)) return String(q);
  } catch {
    /* ignore */
  }
  if (typeof window !== "undefined") {
    if (isUsableAppVersion(window.__SB_BOOT_V)) {
      return String(window.__SB_BOOT_V);
    }
    if (isUsableAppVersion(window.__SB_APP_VERSION)) {
      return String(window.__SB_APP_VERSION);
    }
    if (isUsableAppVersion(window.__SB_BOOTSTRAP_VERSION)) {
      return String(window.__SB_BOOTSTRAP_VERSION);
    }
  }
  return "dev";
}

async function loadBuildManifest(v) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return null;
  }
  try {
    const base = new URL("../../build-manifest.json", import.meta.url).href;
    const url = `${base}?v=${encodeURIComponent(v)}&_t=${Date.now()}`;
    const res = await fetch(url, { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function resolveEntryFromManifest(manifest) {
  if (!manifest || typeof manifest !== "object") return null;
  const entry = manifest.entry;
  if (typeof entry !== "string" || !entry.trim()) return null;
  return entry.trim();
}

const runtimeVersion = resolveRuntimeVersion();
if (typeof window !== "undefined") {
  window.__SB_APP_VERSION = runtimeVersion;
  window.__SB_BOOTSTRAP_VERSION = runtimeVersion;
}

// build-manifest entry is deploy metadata; this loader always imports sibling app-entry.js.
void (await loadBuildManifest(runtimeVersion));
const v = encodeURIComponent(runtimeVersion);
await import(`./app-entry.js?v=${v}`);
