/**
 * @file theme-registry.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Assembles all theme/grid definitions (ModuleRegistry shape) for Switchblade.
 * @depends ./data/*.js (dynamic import per theme at unlock — not static at parse time).
 * @sideEffects None until ensureThemeRegistryLoaded() completes.
 *
 * New theme: add entry to THEME_REGISTRY_ENTRIES below, then add the same theme id to
 * `MODULE_SELECTOR_CATS_BASE` in `js/app-main.js` so Select Theme, default swipe order, and
 * Reorder Themes stay aligned (see comment on that constant).
 */

/** @type {{ id: string, file: string, exportName: string }[]} Source of truth for probe/deploy lists. */
export const THEME_REGISTRY_ENTRIES = [
  { id: "cards", file: "cards.js", exportName: "cardsTheme" },
  { id: "numbers", file: "numbers.js", exportName: "numbersTheme" },
  { id: "cities", file: "cities.js", exportName: "citiesTheme" },
  { id: "colors", file: "colors.js", exportName: "colorsTheme" },
  { id: "emojis", file: "emojis.js", exportName: "emojisTheme" },
  { id: "names", file: "names.js", exportName: "namesTheme" },
  { id: "celebs", file: "celebs.js", exportName: "celebsTheme" },
  { id: "flags", file: "flags.js", exportName: "flagsTheme" },
  { id: "starsigns", file: "starsigns.js", exportName: "starsignsTheme" },
  { id: "runes", file: "runes.js", exportName: "runesTheme" },
  { id: "esp", file: "esp.js", exportName: "espTheme" },
  { id: "user1", file: "user1.js", exportName: "user1Theme" },
  { id: "user2", file: "user2.js", exportName: "user2Theme" },
  { id: "user3", file: "user3.js", exportName: "user3Theme" },
  { id: "chess", file: "chess.js", exportName: "chessTheme" },
  { id: "animals", file: "animals.js", exportName: "animalsTheme" },
  { id: "cars", file: "cars.js", exportName: "carsTheme" },
  { id: "casino", file: "casino.js", exportName: "casinoTheme" },
  { id: "fastfood", file: "fastfood.js", exportName: "fastfoodTheme" },
  { id: "fruitandveg", file: "fruitandveg.js", exportName: "fruitandvegTheme" },
  { id: "games", file: "games.js", exportName: "gamesTheme" },
  { id: "gestures", file: "gestures.js", exportName: "gesturesTheme" },
  { id: "instruments", file: "instruments.js", exportName: "instrumentsTheme" },
  { id: "landmarks", file: "landmarks.js", exportName: "landmarksTheme" },
  { id: "movies", file: "movies.js", exportName: "moviesTheme" },
  { id: "movies_action", file: "movies-action.js", exportName: "moviesActionTheme" },
  { id: "movies_comedy", file: "movies-comedy.js", exportName: "moviesComedyTheme" },
  { id: "movies_drama", file: "movies-drama.js", exportName: "moviesDramaTheme" },
  { id: "movies_horror", file: "movies-horror.js", exportName: "moviesHorrorTheme" },
  { id: "movies_scifi", file: "movies-scifi.js", exportName: "moviesScifiTheme" },
  { id: "movies_fantasy", file: "movies-fantasy.js", exportName: "moviesFantasyTheme" },
  { id: "movies_thriller", file: "movies-thriller.js", exportName: "moviesThrillerTheme" },
  { id: "movies_romance", file: "movies-romance.js", exportName: "moviesRomanceTheme" },
  { id: "movies_family", file: "movies-family.js", exportName: "moviesFamilyTheme" },
  { id: "origami", file: "origami.js", exportName: "origamiTheme" },
  { id: "pirates", file: "pirates.js", exportName: "piratesTheme" },
  { id: "shapes", file: "shapes.js", exportName: "shapesTheme" },
  { id: "tools", file: "tools.js", exportName: "toolsTheme" },
  { id: "science", file: "science.js", exportName: "scienceTheme" },
  { id: "dead_or_alive", file: "dead-or-alive.js", exportName: "deadOrAliveTheme" },
  { id: "urban_shaman", file: "urban-shaman.js", exportName: "urbanShamanTheme" },
  { id: "fish", file: "fish.js", exportName: "fishTheme" },
  { id: "minecraft", file: "minecraft.js", exportName: "minecraftTheme" },
  { id: "football_nations", file: "football-nations.js", exportName: "footballNationsTheme" },
  { id: "premier", file: "premier.js", exportName: "premierTheme" },
  { id: "rugby_league", file: "rugby-league.js", exportName: "rugbyLeagueTheme" },
  { id: "rugby_union", file: "rugby-union.js", exportName: "rugbyUnionTheme" },
  { id: "nfl", file: "nfl.js", exportName: "nflTheme" },
  { id: "nba", file: "nba.js", exportName: "nbaTheme" },
  { id: "nhl", file: "nhl.js", exportName: "nhlTheme" },
  { id: "mlb", file: "mlb.js", exportName: "mlbTheme" },
  { id: "tactical", file: "tactical.js", exportName: "tacticalTheme" },
  { id: "tactical_terrain", file: "military-terrain.js", exportName: "militaryTerrainTheme" },
  { id: "jngl", file: "jngl.js", exportName: "jnglTheme" },
  { id: "user_photos", file: "user-photos.js", exportName: "userPhotosTheme" },
  { id: "camera", file: "camera.js", exportName: "cameraTheme" },
  { id: "wedding_lux", file: "wedding-lux.js", exportName: "weddingLuxTheme" },
  { id: "wedding_rustique", file: "wedding-rustique.js", exportName: "weddingRustiqueTheme" },
  { id: "wedding_indian", file: "wedding-indian.js", exportName: "weddingIndianTheme" },
  { id: "wedding_goth", file: "wedding-goth.js", exportName: "weddingGothTheme" },
  { id: "lgbt_history", file: "lgbt-history.js", exportName: "lgbtHistoryTheme" },
  { id: "nl", file: "nl.js", exportName: "nlTheme" },
  { id: "fmp", file: "fmp.js", exportName: "fmpTheme" },
];

/** Shared across module instances (loader uses ?v= URL; app-main static import does not). */
const REGISTRY_GLOBAL_KEY = "__SB_THEME_REGISTRY__";
const HYDRATE_GLOBAL_KEY = "__SB_THEME_REGISTRY_HYDRATE__";

let __themeRegistrySingleton = null;
/** @type {Promise<Record<string, object>> | null} */
let __hydratePromise = null;

/** @returns {Record<string, object> | null} */
function readSharedRegistry() {
  if (__themeRegistrySingleton) return __themeRegistrySingleton;
  try {
    if (typeof globalThis !== "undefined" && globalThis[REGISTRY_GLOBAL_KEY]) {
      return globalThis[REGISTRY_GLOBAL_KEY];
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** @param {Record<string, object>} registry */
function writeSharedRegistry(registry) {
  __themeRegistrySingleton = registry;
  try {
    if (typeof globalThis !== "undefined") {
      globalThis[REGISTRY_GLOBAL_KEY] = registry;
    }
  } catch {
    /* ignore */
  }
}

/**
 * Parallel dynamic import of all theme data modules (version-pinned). Must run before app-main.js
 * evaluates getThemeRegistry() at module top level.
 * @param {string} [versionTag]
 * @returns {Promise<Record<string, object>>}
 */
export async function ensureThemeRegistryLoaded(versionTag) {
  const existing = readSharedRegistry();
  if (existing) return existing;

  if (!__hydratePromise) {
    try {
      if (typeof globalThis !== "undefined" && globalThis[HYDRATE_GLOBAL_KEY]) {
        __hydratePromise = globalThis[HYDRATE_GLOBAL_KEY];
      }
    } catch {
      /* ignore */
    }
  }

  if (!__hydratePromise) {
    __hydratePromise = (async () => {
      const pickUsable = (v) => {
        const s = String(v || "").trim();
        return s && s !== "dev" ? s : "";
      };
      const rawV =
        pickUsable(versionTag) ||
        (typeof window !== "undefined" && pickUsable(window.__SB_BOOT_V)) ||
        (typeof window !== "undefined" && pickUsable(window.__SB_APP_VERSION)) ||
        (typeof window !== "undefined" &&
          pickUsable(window.__SB_BOOTSTRAP_VERSION)) ||
        "dev";
      const v = encodeURIComponent(String(rawV));
      // A versioned, losslessly generated snapshot replaces 63 individual module
      // imports on this release. Keep the original loader as a safe fallback.
      if (rawV === "4.2.462") {
        try {
          const snapshot = await import(`./registry-snapshot.js?v=${v}`);
          const data = snapshot.registry;
          if (snapshot.release === rawV && data &&
              Object.keys(data).length === THEME_REGISTRY_ENTRIES.length &&
              THEME_REGISTRY_ENTRIES.every(entry => Object.prototype.hasOwnProperty.call(data, entry.id) && data[entry.id] && typeof data[entry.id] === "object")) {
            writeSharedRegistry(data);
            try { performance.mark("sb-theme-snapshot-ready"); } catch (_) {}
            return data;
          }
        } catch (err) {
          console.warn("[Switchblade] theme snapshot unavailable, using individual modules", err);
        }
      }
      /** @type {Record<string, object>} */
      const registry = {};
      await Promise.all(
        THEME_REGISTRY_ENTRIES.map(async (entry) => {
          const mod = await import(`./data/${entry.file}?v=${v}`);
          const theme = mod[entry.exportName];
          if (!theme) {
            throw new Error(
              `Módulo de tema js/themes/data/${entry.file} sem exportação ${entry.exportName}`,
            );
          }
          registry[entry.id] = theme;
        }),
      );
      writeSharedRegistry(registry);
      return registry;
    })();
    try {
      if (typeof globalThis !== "undefined") {
        globalThis[HYDRATE_GLOBAL_KEY] = __hydratePromise;
      }
    } catch {
      /* ignore */
    }
  }
  try {
    return await __hydratePromise;
  } catch (e) {
    __hydratePromise = null;
    try {
      if (typeof globalThis !== "undefined") {
        delete globalThis[HYDRATE_GLOBAL_KEY];
      }
    } catch {
      /* ignore */
    }
    throw e;
  }
}

/** @returns {Record<string, object>} */
export function getThemeRegistry() {
  const registry = readSharedRegistry();
  if (!registry) {
    throw new Error(
      "Theme registry not loaded — ensureThemeRegistryLoaded() must run before app-main.js",
    );
  }
  return registry;
}

/** Legacy name: theme = grid content pack (formerly called "module"). */
export function getModuleRegistry() {
  return getThemeRegistry();
}

/** Clears cached registry so a retry can re-import theme data. */
export function resetThemeRegistryLoadState() {
  __themeRegistrySingleton = null;
  __hydratePromise = null;
  try {
    if (typeof globalThis !== "undefined") {
      delete globalThis[REGISTRY_GLOBAL_KEY];
      delete globalThis[HYDRATE_GLOBAL_KEY];
    }
  } catch {
    /* ignore */
  }
}
