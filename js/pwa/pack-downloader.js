/**
 * @file pack-downloader.js
 * @purpose After unlock, proactively cache entitled asset packs (images-heavy) so locked packs are not downloaded until purchased.
 * @depends ../persistence/keys.js, navigator.serviceWorker (sw.js message API)
 * @sideEffects Reads/writes localStorage; posts messages to SW.
 */
import { STORAGE_KEYS } from "../persistence/keys.js";

/** JS + core assets required for cold offline boot — READY gates on this only. */
export const BOOT_PACK_ID = "core-elements";

/**
 * Pack ids are the same strings as entitlement ids.
 * Keep this list small + explicit: only include packs that have large assets worth prefetching.
 */
const KNOWN_PACK_IDS = [
  BOOT_PACK_ID,
  "primer",
  "core-elements-assets",
  "weddings",
  "daws",
  "watson",
  "mike",
  "demian",
  "mnemojic",
  "jngl",
  "fish",
  "minecraft",
  "cars",
  "sports",
  "movies",
  "voxel",
  "fmp",
];

/** Packs that require explicit entitlement even on legacy tier (not bundled with master unlock). */
const EXPLICIT_ENTITLEMENT_PACK_IDS = new Set(["voxel", "fmp"]);

const PACK_PRECACHE_ATTEMPTS = 3;
const PACK_PRECACHE_TIMEOUT_MS = 120000;
const PACK_RETRY_DELAY_MS = 2000;

/** @type {Promise<{ ok: boolean; failed: string[] }> | null} */
let _ensureBootPackPromise = null;
/** @type {Promise<{ ok: boolean; failed: string[] }> | null} */
let _ensureAllPacksPromise = null;

function safeJsonParse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function getPackCacheState() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEYS.PACK_CACHE_STATE);
  } catch {
    raw = null;
  }
  const parsed = raw ? safeJsonParse(raw) : null;
  return parsed && typeof parsed === "object" ? parsed : {};
}

function setPackCached(packId, version) {
  const state = getPackCacheState();
  state[String(packId)] = { version: String(version || ""), ts: Date.now() };
  try {
    localStorage.setItem(STORAGE_KEYS.PACK_CACHE_STATE, JSON.stringify(state));
  } catch {
    /* storage optional */
  }
}

function clearPackCached(packId) {
  const state = getPackCacheState();
  delete state[String(packId)];
  try {
    localStorage.setItem(STORAGE_KEYS.PACK_CACHE_STATE, JSON.stringify(state));
  } catch {
    /* storage optional */
  }
}

function dispatchPackProgress(detail) {
  try {
    window.dispatchEvent(
      new CustomEvent("switchblade-pack-progress", { detail }),
    );
  } catch {
    /* ignore */
  }
}

function bindSwPackProgressRelay() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  if (navigator.serviceWorker.__sbPackProgressRelay) return;
  navigator.serviceWorker.__sbPackProgressRelay = true;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const data = event && event.data ? event.data : null;
    if (!data || data.type !== "PACK_PROGRESS") return;
    dispatchPackProgress(data);
  });
}

bindSwPackProgressRelay();

async function getSwVersion() {
  const v = window.__SB_SW_VERSION;
  return v ? String(v) : null;
}

async function getController() {
  if (!("serviceWorker" in navigator)) return null;
  await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((r) => setTimeout(r, 8000)),
  ]);
  return navigator.serviceWorker.controller || null;
}

async function requestPackPrecache(packId, timeoutMs = PACK_PRECACHE_TIMEOUT_MS) {
  const controller = await getController();
  if (!controller) return false;
  if (!("serviceWorker" in navigator)) return false;
  const normalizedPackId = String(packId);
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const settle = (ok) => {
      if (settled) return;
      settled = true;
      navigator.serviceWorker.removeEventListener("message", onMessage);
      if (timer) clearTimeout(timer);
      resolve(!!ok);
    };
    const armTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        settle(false);
      }, timeoutMs);
    };
    const onMessage = (event) => {
      const data = event && event.data ? event.data : null;
      if (!data) return;
      if (
        data.type === "PACK_PROGRESS" &&
        String(data.packId || "") === normalizedPackId
      ) {
        armTimer();
        dispatchPackProgress(data);
        return;
      }
      if (data.type !== "PACK_DONE") return;
      if (String(data.packId || "") !== normalizedPackId) return;
      settle(!!data.ok);
    };
    armTimer();
    navigator.serviceWorker.addEventListener("message", onMessage);
    try {
      controller.postMessage({ type: "PRECACHE_PACK", packId: normalizedPackId });
    } catch {
      settle(false);
    }
  });
}

function resolveBootPackId() {
  const tier =
    typeof window.getSwitchbladeLicenseTier === "function"
      ? window.getSwitchbladeLicenseTier()
      : "unknown";
  if (tier !== "feature" && tier !== "legacy") return BOOT_PACK_ID;

  const ents =
    typeof window.getSwitchbladeLicenseEntitlements === "function"
      ? window.getSwitchbladeLicenseEntitlements()
      : [];
  const entSet = new Set((Array.isArray(ents) ? ents : []).map(String));
  if (entSet.has("primer") && !entSet.has("core-elements")) return "primer";
  return BOOT_PACK_ID;
}

function getDesiredPackIds() {
  const tier =
    typeof window.getSwitchbladeLicenseTier === "function"
      ? window.getSwitchbladeLicenseTier()
      : "unknown";
  if (tier !== "feature" && tier !== "legacy") return [];

  const ents =
    typeof window.getSwitchbladeLicenseEntitlements === "function"
      ? window.getSwitchbladeLicenseEntitlements()
      : [];
  const entSet = new Set((Array.isArray(ents) ? ents : []).map(String));

  const ids = tier === "legacy"
    ? KNOWN_PACK_IDS.filter(
        (id) => !EXPLICIT_ENTITLEMENT_PACK_IDS.has(id) || entSet.has(id),
      )
    : KNOWN_PACK_IDS.filter((id) => entSet.has(id));
  try {
    if (
      typeof window.isSwitchbladeDevModeActive === "function" &&
      window.isSwitchbladeDevModeActive() &&
      !ids.includes("fmp")
    ) {
      ids.push("fmp");
    }
  } catch {
    /* ignore */
  }
  return ids;
}

function isPackCachedAtVersion(packId, swVersion) {
  if (!swVersion) return false;
  const rec = getPackCacheState()[String(packId)];
  return !!(rec && rec.version && rec.version === swVersion);
}

/**
 * @param {string[]} packIds
 * @param {{ force?: boolean }} options
 * @returns {Promise<{ ok: boolean; failed: string[] }>}
 */
async function ensurePackIdsCached(packIds, options = {}) {
  const force = !!(options && options.force);
  const ids = Array.from(new Set((packIds || []).map(String).filter(Boolean)));
  if (!ids.length) return { ok: true, failed: [] };

  if (typeof navigator !== "undefined" && navigator.onLine === false && !force) {
    const swVersion = (await getSwVersion()) || "";
    const allCached = ids.every((id) => isPackCachedAtVersion(id, swVersion));
    return {
      ok: allCached,
      failed: allCached
        ? []
        : ids.filter((id) => !isPackCachedAtVersion(id, swVersion)),
    };
  }

  const swVersion = (await getSwVersion()) || "";
  const failed = [];
  const totalPacks = ids.length;
  let packIndex = 0;

  for (const packId of ids) {
    packIndex += 1;
    if (!force && isPackCachedAtVersion(packId, swVersion)) continue;

    dispatchPackProgress({
      type: "PACK_PROGRESS",
      packId,
      packIndex,
      packTotal: totalPacks,
      done: 0,
      total: 0,
      phase: "pack-start",
    });

    let ok = false;
    for (let attempt = 1; attempt <= PACK_PRECACHE_ATTEMPTS; attempt++) {
      ok = await requestPackPrecache(packId);
      if (ok) break;
      if (attempt < PACK_PRECACHE_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, PACK_RETRY_DELAY_MS * attempt));
      }
    }

    if (ok) {
      setPackCached(packId, swVersion || "unknown");
    } else {
      clearPackCached(packId);
      failed.push(packId);
    }
  }

  return { ok: failed.length === 0, failed };
}

/**
 * Boot pack only — gates Offline Ready (fast; no movie poster wall).
 * @param {{ force?: boolean; waitForBoot?: boolean }} [options]
 */
export async function ensureBootPackCached(options = {}) {
  const waitForBoot = options && options.waitForBoot === false ? false : true;
  if (waitForBoot) await whenBootRenderDone();
  return ensurePackIdsCached([resolveBootPackId()], options);
}

/**
 * Download all entitled packs with retries.
 * @param {{ force?: boolean; waitForBoot?: boolean }} [options]
 */
export async function ensureEntitledPacksCached(options = {}) {
  const force = !!(options && options.force);
  const waitForBoot = options && options.waitForBoot === false ? false : true;

  if (waitForBoot) await whenBootRenderDone();

  const desired = getDesiredPackIds();
  if (!desired.length) return { ok: true, failed: [] };

  return ensurePackIdsCached(desired, { force });
}

/** Idempotent: boot pack only (Offline Ready gate). */
export function ensureBootPackCachedOnce(options = {}) {
  if (!_ensureBootPackPromise) {
    _ensureBootPackPromise = ensureBootPackCached(options).finally(() => {
      _ensureBootPackPromise = null;
    });
  }
  return _ensureBootPackPromise;
}

/** Idempotent: all entitled packs (background asset sync). */
export function ensureEntitledPacksCachedOnce(options = {}) {
  if (!_ensureAllPacksPromise) {
    _ensureAllPacksPromise = ensureEntitledPacksCached(options).finally(() => {
      _ensureAllPacksPromise = null;
    });
  }
  return _ensureAllPacksPromise;
}

function whenBootRenderDone() {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && window.__sbBootRenderDone) {
      resolve();
      return;
    }
    const deadline = Date.now() + 30000;
    const tick = () => {
      if (typeof window !== "undefined" && window.__sbBootRenderDone) {
        resolve();
        return;
      }
      if (Date.now() >= deadline) {
        resolve();
        return;
      }
      setTimeout(tick, 100);
    };
    tick();
  });
}

async function syncEntitledPacksWhenReady(force = false) {
  await whenBootRenderDone();
  const boot = await ensureBootPackCached({ force, waitForBoot: false });
  void ensureEntitledPacksCached({ force, waitForBoot: false });
  return boot;
}

function handlePostUpdateRepopulate() {
  let pending = false;
  try {
    pending = sessionStorage.getItem("sb_post_update_repopulate") === "1";
    if (pending) sessionStorage.removeItem("sb_post_update_repopulate");
  } catch {
    pending = false;
  }
  if (!pending) return;

  void (async () => {
    await whenBootRenderDone();
    await ensureBootPackCached({ force: true, waitForBoot: false });
    void ensureEntitledPacksCached({ force: true, waitForBoot: false });
    try {
      window.dispatchEvent(
        new CustomEvent("switchblade-offline-packs-done", {
          detail: { ok: true, failed: [] },
        }),
      );
    } catch {
      /* ignore */
    }
    if (typeof window.refreshOfflineReadyStatus === "function") {
      void window.refreshOfflineReadyStatus();
    }
  })();
}

window.addEventListener("switchblade-auth-refresh", () => {
  void syncEntitledPacksWhenReady(false);
});

window.ensureSwitchbladeBootPack = ensureBootPackCached;
window.ensureSwitchbladeBootPackOnce = ensureBootPackCachedOnce;
window.ensureSwitchbladeOfflinePacks = ensureEntitledPacksCached;
window.ensureSwitchbladeOfflinePacksOnce = ensureEntitledPacksCachedOnce;

setTimeout(() => {
  void syncEntitledPacksWhenReady(false);
}, 400);

function kickBootPackEarlyIfLicensed() {
  try {
    const tier =
      typeof window.getSwitchbladeLicenseTier === "function"
        ? window.getSwitchbladeLicenseTier()
        : "none";
    if (tier !== "feature" && tier !== "legacy") return;
  } catch {
    return;
  }
  void ensureBootPackCachedOnce({ force: false, waitForBoot: false });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", kickBootPackEarlyIfLicensed, {
      once: true,
    });
  } else {
    kickBootPackEarlyIfLicensed();
  }
}

handlePostUpdateRepopulate();
