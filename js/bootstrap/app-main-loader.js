/**
 * @file app-main-loader.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Load the main app bundle only after unlock (hard gate). Binds SwitchbladeUI once app-main has registered globals.
 * @depends ../config/constants.js, ../app-main.js (dynamic), ../ui/bindings.js (dynamic)
 * @sideEffects window globals from app-main; window.SwitchbladeUI.
 */

let _loadPromise = null;
let _loaded = false;

try {
  if (typeof window !== "undefined") {
    window.__SB_TRACE_APP_MAIN_LOADER = "loader-module";
  }
} catch {
  /* ignore trace init failures */
}

function isUsableAppVersion(v) {
  const s = String(v || "").trim();
  return !!s && s !== "dev";
}

function resolveBootstrapVersion() {
  try {
    const u = new URL(import.meta.url);
    const q = u.searchParams.get("v");
    if (isUsableAppVersion(q)) return q;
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

/**
 * @param {string} appMainUrl
 */
async function probeAppMainUrl(appMainUrl) {
  const res = await fetchWithTimeout(appMainUrl, {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!res.ok) {
    throw new Error(
      `app-main.js returned HTTP ${res.status}. Upload js/app-main.js for v${resolveBootstrapVersion()} to the server.`,
    );
  }
  const ct = String(res.headers.get("content-type") || "").toLowerCase();
  if (ct.includes("text/html")) {
    throw new Error(
      "app-main.js returned HTML (usually a 404 page), not JavaScript. Check hosting uploaded the full js/ folder.",
    );
  }
}

/** APP_MAIN_DEPENDENCIES:BEGIN — auto-sync via node scripts/check-module-delivery.mjs --fix-probes */
const APP_MAIN_DEPENDENCIES = [
  "../../MEMDECK.js",
  "../camera/split-photo-grid.js",
  "../config/addon-purchase-urls.js",
  "../config/constants.js",
  "../config/movie-poster-themes.js",
  "../config/sport-composite-themes.js",
  "../config/tilt-nav-constants.js",
  "../core/grid-tap-contract.js",
  "../core/runtime-helpers.js",
  "../dev-gated-registry.js",
  "../dev-mode.js",
  "../fmp/fmp-lazy.js",
  "../help/mode-instructions.js",
  "../licensing/entitlement-access.js",
  "../licensing/feature-keys.js",
  "../modes/mode-controller.js",
  "../peek/emoji-official-names.js",
  "../peek/peek-quinta-source.js",
  "../persistence/booktest-books.js",
  "../persistence/camera-pack.js",
  "../persistence/keys.js",
  "../persistence/storage.js",
  "../persistence/user-photos.js",
  "../themes/data/animals.js",
  "../themes/data/camera.js",
  "../themes/data/cards.js",
  "../themes/data/cars.js",
  "../themes/data/casino.js",
  "../themes/data/celebs.js",
  "../themes/data/chess.js",
  "../themes/data/cities.js",
  "../themes/data/colors.js",
  "../themes/data/dead-or-alive.js",
  "../themes/data/emojis.js",
  "../themes/data/esp.js",
  "../themes/data/fastfood.js",
  "../themes/data/fish.js",
  "../themes/data/flags.js",
  "../themes/data/fmp.js",
  "../themes/data/football-nations.js",
  "../themes/data/fruitandveg.js",
  "../themes/data/games.js",
  "../themes/data/gestures.js",
  "../themes/data/instruments.js",
  "../themes/data/jngl.js",
  "../themes/data/landmarks.js",
  "../themes/data/lgbt-history-details.js",
  "../themes/data/lgbt-history.js",
  "../themes/data/military-terrain.js",
  "../themes/data/minecraft.js",
  "../themes/data/mlb.js",
  "../themes/data/movies-action-details.js",
  "../themes/data/movies-action.js",
  "../themes/data/movies-comedy-details.js",
  "../themes/data/movies-comedy.js",
  "../themes/data/movies-details.js",
  "../themes/data/movies-drama-details.js",
  "../themes/data/movies-drama.js",
  "../themes/data/movies-family-details.js",
  "../themes/data/movies-family.js",
  "../themes/data/movies-fantasy-details.js",
  "../themes/data/movies-fantasy.js",
  "../themes/data/movies-horror-details.js",
  "../themes/data/movies-horror.js",
  "../themes/data/movies-romance-details.js",
  "../themes/data/movies-romance.js",
  "../themes/data/movies-scifi-details.js",
  "../themes/data/movies-scifi.js",
  "../themes/data/movies-thriller-details.js",
  "../themes/data/movies-thriller.js",
  "../themes/data/movies.js",
  "../themes/data/names.js",
  "../themes/data/nba.js",
  "../themes/data/nfl.js",
  "../themes/data/nhl.js",
  "../themes/data/nl-details.js",
  "../themes/data/nl.js",
  "../themes/data/numbers.js",
  "../themes/data/origami.js",
  "../themes/data/pirates.js",
  "../themes/data/premier.js",
  "../themes/data/rugby-league.js",
  "../themes/data/rugby-union.js",
  "../themes/data/runes.js",
  "../themes/data/science.js",
  "../themes/data/shapes.js",
  "../themes/data/starsigns.js",
  "../themes/data/tactical.js",
  "../themes/data/tools.js",
  "../themes/data/urban-shaman.js",
  "../themes/data/user-photos.js",
  "../themes/data/user1.js",
  "../themes/data/user2.js",
  "../themes/data/user3.js",
  "../themes/data/wedding-goth.js",
  "../themes/data/wedding-indian.js",
  "../themes/data/wedding-lux.js",
  "../themes/data/wedding-rustique.js",
  "../themes/theme-registry.js",
  "../tilt-nav.js",
  "../ui/bindings.js",
  "../voxel/voxel-lazy.js",
];
/** APP_MAIN_DEPENDENCIES:END */

function relativeToProjectPath(absUrl) {
  try {
    return new URL(absUrl).pathname.replace(/^\//, "");
  } catch {
    return absUrl;
  }
}

/** Per-file probe timeout (ms) — hung fetch must not block auth boot forever. */
const PROBE_FETCH_TIMEOUT_MS = 5000;

/** Overall theme-registry hydration cap (ms). */
const THEME_REGISTRY_TIMEOUT_MS = 30000;

function logBootPhase(phase, detail) {
  try {
    if (typeof window !== "undefined") {
      window.__SB_BOOT_PHASE = phase;
      if (detail) window.__SB_BOOT_PHASE_DETAIL = String(detail);
    }
  } catch {
    /* ignore */
  }
}

/**
 * @template T
 * @param {Promise<T>} promise
 * @param {number} ms
 * @param {string} [label]
 * @returns {Promise<T>}
 */
function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => {
        reject(
          new Error(
            label
              ? `${label} timed out after ${ms}ms`
              : `Operation timed out after ${ms}ms`,
          ),
        );
      }, ms);
    }),
  ]);
}

/**
 * @param {string} url
 * @param {RequestInit} init
 * @param {number} [timeoutMs]
 * @returns {Promise<Response>}
 */
async function fetchWithTimeout(url, init, timeoutMs = PROBE_FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Skip upload-integrity probes when offline — fetch would fail even if SW has cached files. */
function shouldSkipNetworkProbes() {
  try {
    return typeof navigator !== "undefined" && navigator.onLine === false;
  } catch {
    return false;
  }
}

/** Fast path after backup import when SW already controls the page. */
function shouldSkipDependencyProbes() {
  if (shouldSkipNetworkProbes()) return true;
  try {
    if (sessionStorage.getItem("sb_offline_boot_drill") === "1") return true;
    if (
      typeof navigator !== "undefined" &&
      navigator.serviceWorker &&
      navigator.serviceWorker.controller &&
      sessionStorage.getItem("sb_post_backup_import") === "1"
    ) {
      sessionStorage.removeItem("sb_post_backup_import");
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

/**
 * @param {unknown} importErr
 * @returns {Error}
 */
function formatImportFailure(importErr) {
  const msg =
    importErr && typeof importErr === "object" && "message" in importErr
      ? String(importErr.message)
      : String(importErr);
  if (
    /does not provide an export named/i.test(msg) ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg)
  ) {
    return new Error(
      "App files on the server don't match this version (v" +
        resolveBootstrapVersion() +
        "). Tap Repair update to reset caches, or ask support to re-upload the full js/ folder.",
    );
  }
  return importErr instanceof Error ? importErr : new Error(msg);
}

/**
 * app-main.js statically imports the files above. If any 404s (or returns an
 * HTML error page), the browser fails the whole bundle with a vague
 * "Failed to fetch dynamically imported module: app-main.js" that names the
 * parent, not the culprit. Probe them so the on-screen error names the actual
 * missing file (almost always an incomplete upload).
 * @returns {Promise<string>}
 */
async function findBrokenAppMainDependency() {
  const v = encodeURIComponent(resolveBootstrapVersion());
  const checks = APP_MAIN_DEPENDENCIES.map(async (rel) => {
    const url = new URL(rel, import.meta.url);
    url.searchParams.set("v", v);
    const probeUrl = url.href;
    try {
      const res = await fetchWithTimeout(probeUrl, {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) {
        return `${relativeToProjectPath(probeUrl)} (HTTP ${res.status})`;
      }
      const ct = String(res.headers.get("content-type") || "").toLowerCase();
      if (ct.includes("text/html")) {
        return `${relativeToProjectPath(probeUrl)} (server returned an HTML page, not JavaScript)`;
      }
      return "";
    } catch {
      return `${relativeToProjectPath(probeUrl)} (could not be reached or timed out)`;
    }
  });
  const results = await Promise.all(checks);
  return results.find(Boolean) || "";
}

export function isAppMainLoaded() {
  return _loaded;
}

/** Clears in-flight load state so unlock retry can re-import app-main. */
export function resetAppMainLoadState() {
  _loadPromise = null;
  _loaded = false;
}

/**
 * Idempotent: safe to await from multiple callers.
 * @returns {Promise<void>}
 */
export async function ensureAppMainLoaded() {
  if (_loaded) return;

  if (!_loadPromise) {
    _loadPromise = (async () => {
      const v = encodeURIComponent(resolveBootstrapVersion());

      try {
        if (typeof window !== "undefined") {
          window.__SB_TRACE_APP_MAIN_LOADER = "loader-v-" + String(v);
          sessionStorage.removeItem("sb_repair_boot");
        }
      } catch {
        /* ignore */
      }

      logBootPhase("probe-start");
      if (!shouldSkipDependencyProbes()) {
        const brokenEarly = await findBrokenAppMainDependency();
        if (brokenEarly) {
          logBootPhase("probe-fail", brokenEarly);
          throw new Error(
            `A required app file is missing on the server: ${brokenEarly}. Re-upload the full js/ folder (this file did not get uploaded), then reload.`,
          );
        }
      }
      logBootPhase("probe-ok");

      const themeRegUrl = new URL(`../themes/theme-registry.js?v=${v}`, import.meta.url)
        .href;
      logBootPhase("theme-registry-start");
      const themeMod = await import(themeRegUrl);
      if (typeof themeMod.ensureThemeRegistryLoaded !== "function") {
        logBootPhase("theme-registry-fail", "missing ensureThemeRegistryLoaded");
        throw new Error("theme-registry.js missing ensureThemeRegistryLoaded()");
      }
      try {
        await withTimeout(
          themeMod.ensureThemeRegistryLoaded(resolveBootstrapVersion()),
          THEME_REGISTRY_TIMEOUT_MS,
          "Theme registry load",
        );
      } catch (themeErr) {
        logBootPhase(
          "theme-registry-fail",
          themeErr && themeErr.message ? themeErr.message : themeErr,
        );
        if (!shouldSkipDependencyProbes()) {
          const broken = await findBrokenAppMainDependency();
          if (broken) {
            throw new Error(
              `A required app file is missing on the server: ${broken}. Re-upload the full js/ folder (this file did not get uploaded), then reload.`,
            );
          }
        }
        throw formatImportFailure(themeErr);
      }
      logBootPhase("theme-registry-ok");

      const appMainUrl = new URL(`../app-main.js?v=${v}`, import.meta.url).href;
      if (!shouldSkipNetworkProbes()) {
        logBootPhase("app-main-probe-start");
        await probeAppMainUrl(appMainUrl);
        logBootPhase("app-main-probe-ok");
      }

      logBootPhase("app-main-import-start");
      try {
        await import(appMainUrl);
      } catch (importErr) {
        logBootPhase(
          "app-main-import-fail",
          importErr && importErr.message ? importErr.message : importErr,
        );
        if (!shouldSkipDependencyProbes()) {
          const broken = await findBrokenAppMainDependency();
          if (broken) {
            throw new Error(
              `A required app file is missing on the server: ${broken}. Re-upload the full js/ folder (this file did not get uploaded), then reload.`,
            );
          }
        }
        throw formatImportFailure(importErr);
      }
      logBootPhase("app-main-import-ok");

      const bindingsUrl = new URL(`../ui/bindings.js?v=${v}`, import.meta.url).href;
      logBootPhase("bindings-start");
      const { bindSwitchbladeUINamespace } = await import(bindingsUrl);
      bindSwitchbladeUINamespace();
      logBootPhase("bindings-ok");

      _loaded = true;
      logBootPhase("complete");
    })();
  }

  try {
    await _loadPromise;
  } catch (e) {
    _loadPromise = null;
    throw e;
  }
}
