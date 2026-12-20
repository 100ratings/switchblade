import { themePt, itemPt } from "./pt-br.js";
/**
 * @file app-main.js
  * @sync deploy-marker 2026-06-08-everything0626-key-v1
 * @purpose Main Switchblade application logic (state, grid, gestures, settings, window API).
 * @depends ./core/runtime-helpers.js, ./core/grid-tap-contract.js, ./themes/theme-registry.js, ./peek/peek-quinta-source.js, ./peek/emoji-official-names.js, ../MEMDECK.js, ./persistence/storage.js, ./modes/mode-controller.js
 * @sideEffects Full app: DOM, localStorage via Storage wrapper, window globals for HTML onclick.
 */
import { v, Vt } from "./core/runtime-helpers.js";
import {
  createGridTapContract,
  TILE_TAP_CONTRACT_REVISION,
} from "./core/grid-tap-contract.js";
import { getThemeRegistry } from "./themes/theme-registry.js";
import {
  getQuintaSlotForNumber,
  getPeekQuintaSourceString,
  buildPeekHistoryQuintaDotsHtml,
} from "./peek/peek-quinta-source.js";
import { getEmojiOfficialName } from "./peek/emoji-official-names.js";

import MEMDECK from "../MEMDECK.js";
import * as Storage from "./persistence/storage.js";
import {
  applyBooktestBooksToAppState,
  loadBooktestStateFromStorage,
  MAX_BOOKS,
  parseBooktestImportFileText,
  saveBooktestStateToStorage,
} from "./persistence/booktest-books.js";
import { createModeRuntime } from "./modes/mode-controller.js";
import {
  loadUserPhotosPackIntoAppState,
  getUserPhotosLibraryFromDb,
  saveUserPhotosLibraryToDb,
  clearUserPhotosDatabase,
  encodeImageFileToJpeg,
  makeUniqueUserPhotoTitles,
} from "./persistence/user-photos.js";

/** Duplicated from user-photos.js — avoids Tier-B export skew if an old sibling is cached at unlock. */
const MAX_ALBUMS = 3;
const MAX_PHOTOS = 48;
import {
  loadCameraPackIntoAppState,
  saveCameraPackToDb,
  clearCameraDatabase,
  clearCameraPackAndResetState,
} from "./persistence/camera-pack.js";
import { buildCameraEntriesFromCanvas } from "./camera/split-photo-grid.js";
import {
  isThemeEntitled,
  isOperationalModeEntitled,
  isGuestModeEntitled,
  isSwitchbladeFeatureGated,
} from "./licensing/entitlement-access.js";
import {
  isSportCompositeTheme,
  SPORT_COMPOSITE_THEME_ORDER,
  teamColorsForSportTile,
  teamHexBorderGradient,
  teamHexCoverGradient,
} from "./config/sport-composite-themes.js";
import {
  isMoviePosterTheme,
  MOVIE_SELECTOR_ORDER,
  MOVIE_THEME_SELECTOR_LABELS,
  MOVIE_GENRE_BG_BODY_CLASSES,
} from "./config/movie-poster-themes.js";
import {
  DEV_GATED_THEMES,
  DEV_GATED_OPERATIONAL_MODES,
  isThemeHiddenByDevGate,
  isOperationalModeHiddenByDevGate,
} from "./dev-gated-registry.js";
import {
  isDevModeUnlocked,
  isDevModeActive,
  setDevModeActive,
  unlockDevModeWithCode,
  revokeDevModeAccess,
} from "./dev-mode.js";
import { STORAGE_KEYS } from "./persistence/keys.js";
import {
  TILT_NAV_KIND_TILT,
  TILT_NAV_KIND_TICKER,
  TILT_SENSITIVITY_MIN,
  TILT_SENSITIVITY_MAX,
} from "./config/tilt-nav-constants.js";
import {
  canUseTiltNavigation,
  isTiltSessionActive,
  startTiltNavigationSession,
  stopTiltSession,
  setTiltSensitivityLive,
  requestTiltOrientationPermissionFromGesture,
  beginTiltOrientationPermissionFromGesture,
  beginVoxelOrientationPermissionFromGesture,
  requestVoxelOrientationPermissionFromGesture,
  ensureTiltOrientationListener,
} from "./tilt-nav.js";
import {
  addonPurchaseUrlForTheme,
  addonPurchaseUrlForOperationalMode,
  addonPurchaseUrlForGuestKind,
  ADDON_PURCHASE_DEFAULT_URL,
} from "./config/addon-purchase-urls.js";
import { getModeInstructionsHtml } from "./help/mode-instructions.js";
import { loadVoxelSession } from "./voxel/voxel-lazy.js";
import { loadFmpSession, openFmpSetEditor } from "./fmp/fmp-lazy.js";

window.MEMDECK = MEMDECK;
try {
  if (typeof window !== "undefined") {
    window.__SB_APP_MAIN_BOOT = "4.2.274";
    const rv =
      typeof window.__SB_APP_VERSION === "string" && window.__SB_APP_VERSION
        ? window.__SB_APP_VERSION
        : "na";
    window.__SB_TRACE_APP_MAIN = "app-main-" + String(rv);
  }
} catch {
  /* ignore trace init failures */
}

/** Themes still in {@link ModuleRegistry} / on disk, but not in the picker or swipe order. */
const THEMES_HIDDEN_FROM_NAV = ["minecraft", "fish"];
const USER_HIDDEN_THEMES_KEY = "fp_hidden_themes";
function stripHiddenThemesFromModesOrder(t) {
  return t.filter(
    (o) => !THEMES_HIDDEN_FROM_NAV.includes(o) && !isThemeHiddenByDevGate(o),
  );
}
function isStackOnlyModesOrder(order) {
  if (!Array.isArray(order)) return false;
  const cleaned = order.map((id) => String(id || "").trim()).filter(Boolean);
  if (!cleaned.length) return false;
  const sig = cleaned.join("|");
  return (
    sig === "numbers|cards" ||
    sig === "cards|numbers" ||
    sig === "booktest_pages|booktest_words" ||
    sig === "jngl" ||
    sig === "fmp"
  );
}
function migrateStoredThemeId(themeId) {
  const id = String(themeId || "").trim();
  if (id === "scrubble") return "jngl";
  if (id === "monsters") return "animals";
  if (id === "basketball") return "nba";
  return id;
}

/** Max backup JSON size accepted on import (bytes). */
const BACKUP_IMPORT_MAX_BYTES = 2 * 1024 * 1024;

/** fp_* keys never restored from backup files (auth + SW cache). */
const BACKUP_IMPORT_SKIP_KEYS = new Set([
  STORAGE_KEYS.LICENSE_ENTITLEMENTS,
  STORAGE_KEYS.LICENSE_JWT,
  STORAGE_KEYS.PACK_CACHE_STATE,
]);

/**
 * Validate and normalize a parsed backup object before writing to storage.
 * @param {unknown} parsed
 * @returns {{ data: Record<string, string>, adjusted: boolean, adjustments: string[] }}
 */
function sanitizeBackupForImport(parsed) {
  const adjustments = [];
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("O backup deve ser um objeto JSON com ajustes fp_*");
  }
  /** @type {Record<string, string>} */
  const out = {};
  for (const key of Object.keys(parsed)) {
    if (!key.startsWith("fp_")) continue;
    if (BACKUP_IMPORT_SKIP_KEYS.has(key)) {
      adjustments.push(`ignorado ${key}`);
      continue;
    }
    const val = parsed[key];
    if (typeof val !== "string") {
      adjustments.push(`valor de texto inválido ignorado ${key}`);
      continue;
    }
    out[key] = val;
  }
  if (out[STORAGE_KEYS.GRID_MODIFIER] != null) {
    const n = parseInt(out[STORAGE_KEYS.GRID_MODIFIER], 10);
    const clamped = n === -1 || n === 1 ? n : 0;
    if (String(clamped) !== out[STORAGE_KEYS.GRID_MODIFIER]) {
      out[STORAGE_KEYS.GRID_MODIFIER] = String(clamped);
      adjustments.push("tamanho da grade ajustado");
    }
  }
  return { data: out, adjusted: adjustments.length > 0, adjustments };
}

function normalizeModesOrderForStorage(order) {
  let next = Array.isArray(order) ? order.slice() : [];
  next = next
    .map((id) => migrateStoredThemeId(id))
    .filter((id) => !!id)
    .map((id) => String(id));
  if (next.includes("user")) {
    next = next.filter((id) => id !== "user");
    next.push("user1", "user2", "user3");
  }
  if (next.includes("monsters")) {
    next = next.map((id) => (id === "monsters" ? "animals" : id));
  }
  if (isStackOnlyModesOrder(next)) {
    return [...AppConstants.DEFAULT_ORDER];
  }
  next = stripHiddenThemesFromModesOrder(next);
  next = Array.from(new Set(next));
  const seen = new Set(next);
  (AppConstants.DEFAULT_ORDER || []).forEach((themeId) => {
    if (!seen.has(themeId)) {
      next.push(themeId);
      seen.add(themeId);
    }
  });
  return next;
}

/**
 * Standard themes usable in Voxel (entitlement still required).
 * Keep in sync with `STANDARD_VOXEL_THEME_IDS` in `js/voxel/voxel-flat-themes.js`.
 * Do not import that module from app-main — stable URL + cached sibling = export errors.
 */
const STANDARD_VOXEL_THEME_IDS = [
  "emojis",
  "cards",
  "chess",
  "flags",
  "numbers",
  "starsigns",
  "runes",
  "colors",
  "esp",
  "animals",
  "casino",
  "fastfood",
  "fruitandveg",
  "games",
  "gestures",
  "instruments",
  "landmarks",
  "movies",
  "lgbt_history",
  "origami",
  "pirates",
  "shapes",
  "tools",
  "cars",
  "names",
  "cities",
  "celebs",
  "user1",
  "user2",
  "user3",
];
const STANDARD_VOXEL_THEME_SET = new Set(STANDARD_VOXEL_THEME_IDS);
function isVoxelTheme(themeId) {
  return STANDARD_VOXEL_THEME_SET.has(String(themeId || "").trim());
}
function findFirstEntitledVoxelTheme(modesOrder, isEntitled) {
  for (const id of modesOrder || []) {
    const t = String(id || "").trim();
    if (isVoxelTheme(t) && isEntitled(t)) return t;
  }
  for (const t of STANDARD_VOXEL_THEME_IDS) {
    if (isEntitled(t)) return t;
  }
  return null;
}

/**
 * Full mode catalog for pickers / storage validation (excludes dev-gated modes when dev is off).
 * @returns {typeof AppConstants.OPERATIONAL_MODES}
 */
function getOperationalModesCatalog() {
  return AppConstants.OPERATIONAL_MODES.filter(
    (m) => !isOperationalModeHiddenByDevGate(m.val),
  );
}

/** Themes that cannot pair with Ultramem (DOA/JNGL rules; camera swap clone unreliable). */
const ULTRAMEM_INCOMPATIBLE_THEMES = new Set(["dead_or_alive", "jngl", "camera"]);

/** Themes unavailable in TILT (swipe, picker, and persisted module). */
const TILT_BLOCKED_THEMES = new Set(["camera", "user_photos", "jngl", "fmp"]);
function isUltramemIncompatibleTheme(themeId) {
  return ULTRAMEM_INCOMPATIBLE_THEMES.has(String(themeId));
}
const SHAKE_SHUFFLE_NO_REPLACE_THEMES = new Set([
  "dead_or_alive",
  "science",
  "urban_shaman",
  "tactical",
  "tactical_terrain",
  "camera",
  "user_photos",
  "fmp",
]);
function shouldUseShakeShuffleGridExpansion() {
  return (
    !!appState &&
    !!appState.isShakeShuffleEnabled &&
    !appState.isMnemojicGuestMode &&
    appState.operationalMode !== "jngl" &&
    !SHAKE_SHUFFLE_NO_REPLACE_THEMES.has(String(appState.currentMode || ""))
  );
}

/**
 * Select Theme (module grid) category layout — **single source of truth** for:
 * - default theme swipe order (`AppConstants.DEFAULT_ORDER` / fresh `MODES_ORDER`)
 * - Reorder Themes baseline (same array until the user saves a custom order)
 *
 * **When you add a theme:** register it in `js/themes/theme-registry.js`, then append its id
 * here in the same category (and visual position within that category) you want on Select Theme.
 * Do not hand-maintain a separate `DEFAULT_ORDER` list or the swipe grid and picker will drift apart.
 *
 * `Object.keys` iteration order is VISUAL → IMAGES → SPORTS → WEDDINGS → SPECIAL → TEXT → USER (insertion order).
 * MIKE guest mode replaces SPECIAL with tactical + tactical_terrain only — see `zt()`.
 */
const MODULE_SELECTOR_CATS_BASE = {
  VISUAL: [
    "emojis",
    "cards",
    "chess",
    "flags",
    "numbers",
    "starsigns",
    "runes",
    "colors",
    "esp",
  ],
  IMAGES: [
    "animals",
    "casino",
    "fastfood",
    "fruitandveg",
    "games",
    "gestures",
    "instruments",
    "landmarks",
    "lgbt_history",
    "nl",
    "origami",
    "pirates",
    "shapes",
    "tools",
    "cars",
  ],
  MOVIES: [...MOVIE_SELECTOR_ORDER],
  SPORTS: [...SPORT_COMPOSITE_THEME_ORDER],
  WEDDINGS: ["wedding_lux", "wedding_rustique", "wedding_indian", "wedding_goth"],
  SPECIAL: ["science", "dead_or_alive", "urban_shaman", "tactical", "tactical_terrain", "jngl", "fmp"],
  TEXT: ["names", "cities", "celebs"],
  USER: ["user1", "user2", "user3", "user_photos", "camera"],
};

/** Full Range: user-editable text themes + My photos — list order is stack order. */
const SPORT_THEME_SELECTOR_LABELS = {
  football_nations: "COPA DO MUNDO",
  premier: "PREMIER",
  rugby_league: "RUGBY LEAGUE",
  rugby_union: "RUGBY UNION",
  nfl: "NFL",
  nba: "NBA",
  nhl: "NHL",
  mlb: "MLB",
};

const SPORT_THEME_DROPDOWN_LABELS = {
  football_nations: "Copa do Mundo",
  premier: "Premier",
  rugby_league: "Rugby League",
  rugby_union: "Rugby Union",
  nfl: "NFL",
  nba: "NBA",
  nhl: "NHL",
  mlb: "MLB",
};

/** Full Range: user-editable list themes + My photos — M-gesture stack order. */
const USER_LIST_FULL_STACK_THEMES = new Set([
  "user1",
  "user2",
  "user3",
  "user_photos",
]);

const MNEMOJIC_STACK = [
  "⏰",
  "👅",
  "🌵",
  "🎺",
  "🍌",
  "🐧",
  "🤵",
  "🧲",
  "🚲",
  "🍩",
  "💎",
  "🛸",
  "🍞",
  "👻",
  "🤠",
  "🍤",
  "🔑",
  "🌋",
  "🍿",
  "🧠",
  "🏋️",
  "🍍",
  "🚀",
  "🪩",
];

function defaultModesOrderFromSelectorCats() {
  return stripHiddenThemesFromModesOrder(
    Object.keys(MODULE_SELECTOR_CATS_BASE).flatMap(
      (k) => MODULE_SELECTOR_CATS_BASE[k],
    ),
  );
}

const ModuleRegistry = getThemeRegistry();
const modeRuntime = createModeRuntime();

function getUrbanShamanWatsonNote(itemLabel) {
  var g = window.__urbanShamanWatsonNotes;
  var items =
    appState &&
    appState.DATA &&
    appState.DATA.urban_shaman &&
    appState.DATA.urban_shaman.items;
  if (!g || !items) return null;
  return g.get(itemLabel, items);
}
  var AppConstants,
    appState,
    mt = v(() => {
      /* Theme registry: getThemeRegistry() above replaces ee() */
      ((AppConstants = {
        DEFAULT_ORDER: defaultModesOrderFromSelectorCats(),
        WEDDING_LUX_COLORS: ["#F7F5F0", "#FBFBF7", "#D7CDC3", "#F6F2EA", "#E7D4C4"],
        WEDDING_RUSTIQUE_COLORS: ["#EBE7DE", "#F9F8F5", "#D2C9BC", "#FEFEFE", "#D7CDBF"],
        WEDDING_INDIAN_COLORS: ["#F0DAB9", "#FAF3E4", "#FEFEFE", "#DBC7B0"],
        WEDDING_GOTH_COLORS: ["#D9D4CE", "#F5F3EE", "#EEEAE5", "#F3F1EB", "#E4DFD9"],
        LGBT_HISTORY_COLORS: [
          "#B5A6BD",
          "#ADDCDC",
          "#D9BDAA",
          "#BCB3AC",
          "#DCB5AD",
          "#BCB3B3",
          "#C0C0C8",
          "#FFFFFF",
          "#D1EDF7",
        ],
        ORIGAMI_COLORS: [
          "#2d1e24",
          "#292f17",
          "#1d2626",
          "#412311",
          "#0a0a0a",
          "#181c25",
          "#354036",
          "#3d1c1c",
          "#4d3815",
          "#263442",
        ],
        MNEMONICA_STACK: [
          "4C",
          "2H",
          "7D",
          "3C",
          "4H",
          "6D",
          "AS",
          "5H",
          "9S",
          "2S",
          "QH",
          "3D",
          "QC",
          "8H",
          "6S",
          "5S",
          "9H",
          "KC",
          "2D",
          "JH",
          "3S",
          "8S",
          "6H",
          "10C",
          "5D",
          "KD",
          "2C",
          "3H",
          "8D",
          "5C",
          "KS",
          "JD",
          "8C",
          "10S",
          "KH",
          "JC",
          "7S",
          "10H",
          "AD",
          "4S",
          "7H",
          "4D",
          "AC",
          "9C",
          "JS",
          "QD",
          "7C",
          "QS",
          "10D",
          "6C",
          "AH",
          "9D",
        ],
        TRANSMISSION_SPEED: 200,
        TRANSPARENT_PXL:
          "data:image/svg+xml;base64,PHN2ZyB2aWV3Qm94PSIwIDAgMSAxIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxyZWN0IHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InRyYW5zcGFyZW50Ii8+PC9zdmc+",
        BASE_DEFAULTS: {
          cards: "A\u2660",
          numbers: "1",
          cities: "London",
          emojis: "\u{1F600}",
          names: "James",
          celebs: "Einstein",
          flags: "United Kingdom",
          starsigns: "Aries",
          runes: "Fehu",
          esp: "Red Circle",
          chess: "White King",
          animals: "Lion",
          cars: "Mercedes-Benz",
          wedding_lux: "The White Dress",
          wedding_rustique: "The Wedding Dress",
          wedding_indian: "The Wedding Dress",
          wedding_goth: "The Wedding Dress",
          casino: "Roulette wheel",
          fastfood: "Cheeseburger",
          fruitandveg: "Red apple",
          games: "Red meeple",
          gestures: "Thumbs up",
          instruments: "Grand piano",
          landmarks: "Pyramids of Giza",
          movies: "The Shawshank Redemption (1994)",
          lgbt_history: "Karl Heinrich Ulrichs",
          nl: "Stroopwafel",
          origami: "Red crane",
          pirates: "Spanish Doubloon gold coin",
          shapes: "Circle",
          tools: "Claw hammer",
          science: "\u{1F52C}",
          dead_or_alive: "Dead 1",
          user1: "Your Choice",
          user2: "Intuitive",
          user3: "Italian",
          colors: "#ffffff",
          urban_shaman: "Paper crown",
          minecraft: "Grass Block",
          fish: "Largemouth Bass",
          football_nations: "Algeria",
          premier: "Arsenal",
          rugby_league: "Castleford Tigers",
          rugby_union: "Bath Rugby",
          nfl: "Arizona Cardinals",
          nba: "Atlanta Hawks",
          nhl: "Anaheim Ducks",
          mlb: "Arizona Diamondbacks",
          tactical: "Aircraft Carrier",
          jngl: "A",
          fmp: "balloon",
          user_photos: "(Para adicionar fotos, abra Escolher tema → Minhas fotos → Editar)",
          camera: "Tile 1",
        },
        OPERATIONAL_MODES: [
          { val: "full", label: "Modo completo", emoji: "\u267E" },
          { val: "peek_only", label: "Só Peek", emoji: "\u{1F50E}" },
          {
            val: "force_only",
            label: "Só Force",
            emoji: "\u26A0\uFE0F",
          },
          { val: "quinta", label: "Modo Quinta", emoji: "5\uFE0F\u20E3" },
          {
            val: "multi_shuffle_force",
            label: "Embaralhamento múltiplo",
            emoji: "\u{1F4A2}",
          },
          {
            val: "pateo_manual",
            label: "PATEO Manual",
            emoji: "\u{1F4AA}",
          },
          {
            val: "pateo_auto",
            label: "PATEO automático",
            emoji: "\u{1F9BE}",
          },
          { val: "ultramem", label: "ULTRAMEM", emoji: "\u{1F48E}" },
          { val: "wavelength", label: "WAVELENGTH", emoji: "\u{1F30A}" },
          { val: "booktest", label: "Booktest", emoji: "\u{1F4D6}" },
          { val: "jngl", label: "JNGL", emoji: "\u{1F33F}" },
          { val: "tilt", label: "TILT", emoji: "\u{1F4F1}" },
          { val: "voxel", label: "Voxel", emoji: "\u{1F3A4}" },
          { val: "fmp", label: "FMP", emoji: "\u{1F4F7}" },
          ...window.MEMDECK.getStackOptions()
        ],
      }),
        (appState = {
          wakeLock: null,
          MODES_ORDER: [...AppConstants.DEFAULT_ORDER],
          USER_NAMES: {
            user1: "A escolha",
            user2: "Personalidade",
            user3: "Culinária",
            user_photos: "Minhas fotos",
            camera: "Câmera",
          },
          DATA: JSON.parse(JSON.stringify(ModuleRegistry)),
          btnConfig: { type: "text", value: "EMBARALHAR" },
          gridSizeModifier: 0,
          shuffleTriggerCount: 4,
          operationalMode: "full",
          forceHasBeenUsed: !1,
          forceAvailable: !0,
          peekSystem: "one_shot",
          peekShuffleLimit: "unlimited",
          peekShufflesRemaining: null,
          MODULE_STATES: AppConstants.DEFAULT_ORDER.reduce(
            (t, o) => (
              (t[o] = {
                lastPeek: null,
                forceValue: AppConstants.BASE_DEFAULTS[o],
                defaultForce: AppConstants.BASE_DEFAULTS[o],
                forceSeqIndex: -1,
                forceSeqSig: null,
              }),
              t
            ),
            {},
          ),
          currentModeIndex: 0,
          currentMode: AppConstants.DEFAULT_ORDER[0],
          isForceMode: !1,
          initialForceUsed: !1,
          isQuintaMode: !1,
          isHennessyMode: !1,
          isMnemonicaMode: !1,
          isMnemonicaPlusMode: !1,
          isMemdeckMode: !1,
          mnemonicaPlusOffset: 0,
          mnemonicaPendingTargetMode: null,
          mnemonicaPlusForceTopLeft: !1,
          isMultiShuffleForceMode: !1,
          msfState: 0,
          msfTarget: 0,
          msfShuffles: 0,
          isPateoManualMode: !1,
          isPateoAutoMode: !1,
          pateoAutoTurn: "user",
          isStealthForce: !1,
          isVibrationEnabled: !0,
          isAnimationEnabled: !0,
          isShakeShuffleEnabled: !1,
          peekPosition: 1,
          pendingCardValue: null,
          pendingCardPrimeTile: null,
          tileTapCount: 0,
          lastTappedBox: null,
          /** Stable id for multi-tap (quad-force) when the grid node is recreated between taps. */
          lastTappedTileKey: null,
          consecutiveShuffleCount: 0,
          btnFastTapCount: 0,
          btnFastTapTimer: null,
          /** Memdeck: quad-tap shuffle clears mode state. */
          memdeckShuffleTapCount: 0,
          memdeckShuffleTapTimer: null,
          _tacticalPowerGlitch: null,
          _tacticalStaggerShuffleNext: !1,
          _tacticalStaggerTimers: null,
          _cameraViewMode: "live",
          /** When false, camera tiles show solved order; true after user taps Shuffle. */
          _cameraPuzzleShuffled: !1,
          /** Last theme that produced a visible grid (theme-swipe rollback). */
          _lastRenderableTheme: "cards",
          _revertThemeInProgress: !1,
          editingUserMode: null,
          quintaState: null,
          swipeRevertData: null,
          peekHistory: [],
          peekHistoryOpenedFromSettings: !1,
          prevTopIndices: [],
          prevBottomIndices: [],
          psychicItems: [],
          psychicPhase: 0,
          psychicThought: 8,
          psychicPrediction: null,
          psychicCorrectGuesses: 0,
          ultramemFirstTile: null,
          ultramemGrid: null,
          ultramemSwappedIndices: [],
          /** Bumped when a swap animation is superseded or shuffle/mode resets ultramem — stale timeouts must no-op. */
          ultramemAnimTicket: 0,
          reservedItems: [],
          isDawsGuestMode: false,
          isWatsonGuestMode: false,
          isMikeGuestMode: false,
          isMnemojicGuestMode: false,
          dawsSelectedItem: null,
          dawsSelectedGroup: null,
          dawsShuffleCount: 0,
          mnemojicStartIndex: 0,
          isMaxMode: false,
          maxPhase: 1,
          maxForceUsed: false,
          maxAudioCtx: null,
          maxAudioBuffer: null,
          maxAudioPlaybackUrl: null,
          maxAudioReversePlaybackUrl: null,
          maxAudioDiag: {
            status: "idle",
            recorderMime: "—",
            chunkCount: 0,
            nonEmptyChunks: 0,
            totalBytes: 0,
            decodedDurationSec: "—",
            contextState: "—",
            route: "none",
            lastError: "—",
            lastUpdatedMs: 0,
          },
          isGestureCuingMode: false,
          gestureCuingStep: 0,
          gestureType: null, // "carat" or "v" - tracks which gesture was used
          cuedValue: null,
          cuedSuit: null,
          oneTimeForceValue: null,
          // Memdeck (MD) Mode State
          memdeckCard: null,
          memdeckNum: null,
          memdeckForcePrimed: false,
          // Force can only be armed after crossing modules and pressing Shuffle there.
          memdeckPendingArmModule: null,
          // Visual duplicate shown in force zone after cross-module swipe (pre-shuffle arm).
          memdeckPendingDisplayValue: null,
          // After a memdeck force executes, the next Shuffle clears cross-force state for a fresh cycle.
          memdeckPostForceResetPending: false,
          // True once a new memdeck card/number capture occurs after a force execution.
          memdeckHasFreshCapture: false,
          // Memdeck Cue Mode State
          memdeckCueMode: false,
          memdeckCueStep: 0,
          memdeckCuedValue: null,
          memdeckCuedCard: null,
          memdeckStackOffset: 0,
          memdeckCueDisplayCard: null,
          // IRL top card storage (invisible variable for memdeck modes)
          IRLtopcard: null,
          // Memdeck Full Stack Mode State
          memdeckFullStackMode: false,
          memdeckFullStackStartIndex: 0,
          // User list / photos Full Stack (Full Range only)
          userListFullStackMode: false,
          userListFullStackStartIndex: 0,
          userListFullStackShuffleTapCount: 0,
          userListFullStackShuffleTapTimer: null,
          /** Supersedes in-flight urban_shaman / user_photos animated shuffle callbacks. */
          _albumShuffleAnimToken: 0,
          booktestForcePrimed: false,
          booktestCrossTarget: null,
          booktestShuffleStreak: 0,
          booktestAutoForceArmed: false,
          /** Persistent Quinta cue for Booktest word-first flow (slot 0..3 maps to A/B/C/D). */
          booktestPersistent11CueActive: false,
          booktestPersistent11CuePrimed: false,
          booktestPersistent11CueArmNextShuffle: false,
          booktestPersistent11CueSlot: null,
          /** Per-render marker: when true, displayed "11" is synthetic and should be inert. */
          booktestSynthetic11Enabled: false,
          booktestSynthetic11TileIndex: -1,
          wavelengthAnchorIndex: -1,
          wavelengthAwaitingOpposite: false,
          wavelengthSwapConsumed: false,
          /**
           * After cross-shuffle, next tile tap should morph to MODULE_STATES[currentMode].forceValue
           * via yt() (same spectator contract as Auto row + shuffle, but driven by word↔page priming).
           */
          booktestPendingCrossForceReveal: false,
          /** True while finger moves horizontally on the grid — suppresses accidental tile picks during swipes. */
          booktestHorizontalPan: false,
          // Double-tap detection
          lastTapTime: 0,
          lastTappedTile: null,
          DOUBLE_TAP_THRESHOLD: 300,
          isPSMode: false,
          customEditorOrigin: null,
          jnglPath: [],
          _jnglSvgEl: null,
          jnglRevealCountdown: null,
          jnglRevealWordForZigzag: null,
          jnglZigzagRevealWord: null,
          _shakeMotionListenerBound: !1,
          _shakeLastMagnitude: 0,
          _shakeLastTimestamp: 0,
          _shakeHitCount: 0,
          _shakeFirstHitAt: 0,
          _shakeCooldownUntil: 0,
          tiltSensitivity: 5,
          tiltNavKind: "tilt",
          tiltPrimed: !1,
          tiltSessionActive: !1,
          tiltSelectedIndex: -1,
          _tiltGridCols: 5,
          _tiltGridRows: 6,
          voxelPhase: "idle",
          voxelArmedIndex: -1,
          voxelDiag: {
            phase: "idle",
            armedIndex: -1,
            lastTranscript: "",
            lastMatch: "",
            lastItem: "",
            lastMatchScore: 0,
          },
        }));
    });
  var Eo = Vt(() => {
    var MAX_ADJECTIVES = ["Abrasive", "Brittle", "Caustic", "Dormant", "Elastic", "Ferrous", "Granular", "Hollow", "Inert", "Jagged", "Kinetic", "Luminous", "Molten", "Nebulous", "Opaque", "Porous", "Radiant", "Silken", "Tactile", "Umbral", "Vapid", "Waxen", "Yielding", "Zealous", "Acute", "Basal", "Coarse", "Dense", "Fibrous", "Glacial", "Humid", "Ionic", "Laminar", "Muted", "Nodular", "Oblique", "Planar", "Rigid", "Scalene", "Tensile", "Viscous", "Volatile", "Flexile", "Obtuse", "Convex", "Concave", "Striated", "Turgid", "Viscid", "Pliant"];
    /**
     * $1 Unistroke Recognizer Logic
     */
    function _Point(x, y) { this.X = x; this.Y = y; }
    function _Resample(points, n) {
      let pts = [...points];
      let I = _PathLength(pts) / (n - 1);
      let D = 0;
      let newpoints = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        let d = _Distance(pts[i - 1], pts[i]);
        if ((D + d) >= I) {
          let qx = pts[i - 1].X + ((I - D) / d) * (pts[i].X - pts[i - 1].X);
          let qy = pts[i - 1].Y + ((I - D) / d) * (pts[i].Y - pts[i - 1].Y);
          let q = new _Point(qx, qy);
          newpoints.push(q);
          pts.splice(i, 0, q);
          D = 0;
        } else D += d;
      }
      if (newpoints.length == n - 1) newpoints.push(pts[pts.length - 1]);
      return newpoints;
    }
    function _IndicativeAngle(points) {
      let c = _Centroid(points);
      return Math.atan2(points[0].Y - c.Y, points[0].X - c.X);
    }
    function _RotateBy(points, radians) {
      let c = _Centroid(points);
      let cos = Math.cos(radians);
      let sin = Math.sin(radians);
      let newpoints = [];
      for (let i = 0; i < points.length; i++) {
        let qx = (points[i].X - c.X) * cos - (points[i].Y - c.Y) * sin + c.X;
        let qy = (points[i].X - c.X) * sin + (points[i].Y - c.Y) * cos + c.Y;
        newpoints.push(new _Point(qx, qy));
      }
      return newpoints;
    }
    function _ScaleTo(points, size) {
      let formatCardString = _BoundingBox(points);
      let newpoints = [];
      for (let i = 0; i < points.length; i++) {
        let qx = points[i].X * (size / formatCardString.Width);
        let qy = points[i].Y * (size / formatCardString.Height);
        newpoints.push(new _Point(qx, qy));
      }
      return newpoints;
    }
    function _TranslateTo(points, pt) {
      let c = _Centroid(points);
      let newpoints = [];
      for (let i = 0; i < points.length; i++) {
        let qx = points[i].X + pt.X - c.X;
        let qy = points[i].Y + pt.Y - c.Y;
        newpoints.push(new _Point(qx, qy));
      }
      return newpoints;
    }
    function _Centroid(points) {
      let x = 0, y = 0;
      for (let i = 0; i < points.length; i++) {
        x += points[i].X;
        y += points[i].Y;
      }
      return new _Point(x / points.length, y / points.length);
    }
    function _BoundingBox(points) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < points.length; i++) {
        minX = Math.min(minX, points[i].X);
        minY = Math.min(minY, points[i].Y);
        maxX = Math.max(maxX, points[i].X);
        maxY = Math.max(maxY, points[i].Y);
      }
      return { X: minX, Y: minY, Width: maxX - minX, Height: maxY - minY };
    }
    function _PathLength(points) {
      let d = 0;
      for (let i = 1; i < points.length; i++) d += _Distance(points[i - 1], points[i]);
      return d;
    }
    function _Distance(p1, p2) {
      let dx = p2.X - p1.X;
      let dy = p2.Y - p1.Y;
      return Math.sqrt(dx * dx + dy * dy);
    }
    function _PathDistance(pts1, pts2) {
      let d = 0;
      for (let i = 0; i < pts1.length; i++) d += _Distance(pts1[i], pts2[i]);
      return d / pts1.length;
    }
    const _Phi = 0.5 * (-1.0 + Math.sqrt(5.0));
    function _DistanceAtBestAngle(points, template) {
      let a = -0.785, b = 0.785, threshold = 0.035;
      let x1 = _Phi * a + (1.0 - _Phi) * b;
      let f1 = _DistanceAtAngle(points, template, x1);
      let x2 = (1.0 - _Phi) * a + _Phi * b;
      let f2 = _DistanceAtAngle(points, template, x2);
      while (Math.abs(b - a) > threshold) {
        if (f1 < f2) {
          b = x2; x2 = x1; f2 = f1;
          x1 = _Phi * a + (1.0 - _Phi) * b;
          f1 = _DistanceAtAngle(points, template, x1);
        } else {
          a = x1; x1 = x2; f1 = f2;
          x2 = (1.0 - _Phi) * a + _Phi * b;
          f2 = _DistanceAtAngle(points, template, x2);
        }
      }
      return Math.min(f1, f2);
    }
    function _DistanceAtAngle(points, template, radians) {
      let newpoints = _RotateBy(points, radians);
      return _PathDistance(newpoints, template.points);
    }
    // Generate circle points programmatically
    function _generateCirclePoints(cx, cy, r, numPoints, clockwise = true) {
      let points = [];
      for (let i = 0; i < numPoints; i++) {
        let angle = (clockwise ? 1 : -1) * (2 * Math.PI * i / numPoints);
        points.push(new _Point(cx + r * Math.cos(angle), cy + r * Math.sin(angle)));
      }
      return points;
    }
    
    const _templates = [
      { name: "v", points: [new _Point(0, 0), new _Point(50, 100), new _Point(100, 0)] }, // Upright handleTileInteraction
      { name: "v", points: [new _Point(100, 0), new _Point(50, 100), new _Point(0, 0)] }, // Upright handleTileInteraction (reversed)
      { name: "carat", points: [new _Point(0, 100), new _Point(50, 0), new _Point(100, 100)] }, // Carat ^
      { name: "carat", points: [new _Point(100, 100), new _Point(50, 0), new _Point(0, 100)] }, // Carat ^ (reversed)
      // PS mode gestures
      { name: "p", points: [new _Point(12, 100), new _Point(12, 8), new _Point(60, 8), new _Point(78, 24), new _Point(60, 40), new _Point(12, 40)] },
      { name: "p", points: [new _Point(12, 100), new _Point(12, 8), new _Point(62, 8), new _Point(80, 24), new _Point(62, 42), new _Point(12, 42)] },
      { name: "s", points: [new _Point(82, 10), new _Point(42, 4), new _Point(12, 22), new _Point(38, 44), new _Point(70, 58), new _Point(42, 76), new _Point(12, 94), new _Point(52, 98), new _Point(86, 82)] },
      { name: "s", points: [new _Point(15, 12), new _Point(48, 2), new _Point(82, 18), new _Point(58, 40), new _Point(24, 58), new _Point(52, 76), new _Point(82, 96), new _Point(42, 98), new _Point(10, 84)] },
      // Capital-M templates (outer stems + deep center valley)
      { name: "M", points: [new _Point(0, 100), new _Point(0, 0), new _Point(50, 100), new _Point(100, 0), new _Point(100, 100)] },
      { name: "M", points: [new _Point(100, 100), new _Point(100, 0), new _Point(50, 100), new _Point(0, 0), new _Point(0, 100)] },
      { name: "M", points: [new _Point(0, 0), new _Point(0, 100), new _Point(0, 0), new _Point(50, 100), new _Point(100, 0), new _Point(100, 100)] },
      { name: "M", points: [new _Point(100, 0), new _Point(100, 100), new _Point(100, 0), new _Point(50, 100), new _Point(0, 0), new _Point(0, 100)] },
      // Softer/rounded M variants (common on touch screens; valley less deep)
      { name: "M", points: [new _Point(0, 100), new _Point(0, 0), new _Point(50, 65), new _Point(100, 0), new _Point(100, 100)] },
      { name: "M", points: [new _Point(100, 100), new _Point(100, 0), new _Point(50, 65), new _Point(0, 0), new _Point(0, 100)] },
      // Lowercase-m-like continuous stroke (two humps), treated as M for mode toggle.
      { name: "M", points: [new _Point(0, 100), new _Point(10, 15), new _Point(35, 70), new _Point(50, 20), new _Point(65, 70), new _Point(90, 15), new _Point(100, 100)] },
      { name: "M", points: [new _Point(100, 100), new _Point(90, 15), new _Point(65, 70), new _Point(50, 20), new _Point(35, 70), new _Point(10, 15), new _Point(0, 100)] },
      // Capital-Z templates for Full Range <-> WAVELENGTH toggle.
      { name: "Z", points: [new _Point(0, 0), new _Point(100, 0), new _Point(0, 100), new _Point(100, 100)] },
      { name: "Z", points: [new _Point(100, 100), new _Point(0, 100), new _Point(100, 0), new _Point(0, 0)] },
      { name: "Z", points: [new _Point(0, 10), new _Point(100, 10), new _Point(0, 90), new _Point(100, 90)] },
      { name: "Z", points: [new _Point(100, 90), new _Point(0, 90), new _Point(100, 10), new _Point(0, 10)] },
      { name: "T", points: [new _Point(0, 0), new _Point(100, 0), new _Point(50, 0), new _Point(50, 100)] },
      { name: "T", points: [new _Point(100, 0), new _Point(0, 0), new _Point(50, 0), new _Point(50, 100)] },
      { name: "T", points: [new _Point(0, 8), new _Point(100, 8), new _Point(50, 8), new _Point(50, 92)] },
      { name: "T", points: [new _Point(100, 8), new _Point(0, 8), new _Point(50, 8), new _Point(50, 92)] },
      { name: "circle", points: _generateCirclePoints(50, 50, 40, 32, true) }, // Circle clockwise
      { name: "circle", points: _generateCirclePoints(50, 50, 40, 32, false) }, // Circle counter-clockwise
      // X — Full Range <-> Voxel toggle (continuous stroke: \ then /)
      { name: "X", points: [new _Point(0, 0), new _Point(100, 100), new _Point(100, 0), new _Point(0, 100)] },
      { name: "X", points: [new _Point(100, 100), new _Point(0, 0), new _Point(0, 100), new _Point(100, 0)] },
      { name: "X", points: [new _Point(0, 100), new _Point(100, 0), new _Point(100, 100), new _Point(0, 0)] },
      { name: "X", points: [new _Point(100, 0), new _Point(0, 100), new _Point(0, 0), new _Point(100, 100)] },
      { name: "X", points: [new _Point(8, 8), new _Point(92, 92), new _Point(50, 50), new _Point(92, 8), new _Point(8, 92)] },
      { name: "X", points: [new _Point(92, 92), new _Point(8, 8), new _Point(50, 50), new _Point(8, 92), new _Point(92, 8)] }
    ].map(t => {
      let p = _Resample(t.points, 64);
      p = _RotateBy(p, -_IndicativeAngle(p));
      p = _ScaleTo(p, 250);
      p = _TranslateTo(p, new _Point(0, 0));
      return { name: t.name, points: p };
    });

    function _mwStrokeHint(points) {
      if (!points || points.length < 10) return null;
      let pts = _Resample(points, 64);
      let box = _BoundingBox(pts);
      if (!box || box.Height < 24) return null;
      let minY = box.Y;
      let h = box.Height || 1;
      let nY = (idx) => (pts[idx].Y - minY) / h;
      // Profile samples: start, first quarter, middle, third quarter, end.
      let y0 = nY(0);
      let y1 = nY(16);
      let y2 = nY(32);
      let y3 = nY(48);
      let y4 = nY(63);
      let edgeAvg = (y0 + y4) / 2;
      let mScore = 0;
      let wScore = 0;
      if (edgeAvg > 0.55) mScore += 2;
      if (edgeAvg < 0.45) wScore += 2;
      if (y2 > 0.55) mScore += 2;
      if (y2 < 0.45) wScore += 2;
      if (y1 < 0.5) mScore += 1;
      if (y3 < 0.5) mScore += 1;
      if (y1 > 0.5) wScore += 1;
      if (y3 > 0.5) wScore += 1;
      if (mScore - wScore >= 2) return "M";
      if (wScore - mScore >= 2) return "Z";
      return null;
    }
    function _vcaretPolarityHint(points) {
      if (!points || points.length < 8) return null;
      let pts = _Resample(points, 21);
      if (!pts || pts.length < 8) return null;
      let first = pts[0];
      let last = pts[pts.length - 1];
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        minY = Math.min(minY, pts[i].Y);
        maxY = Math.max(maxY, pts[i].Y);
      }
      let span = maxY - minY;
      if (span < 14) return null;
      let edgeY = (first.Y + last.Y) / 2;
      let start = Math.floor(pts.length * 0.35);
      let end = Math.ceil(pts.length * 0.65);
      let midSum = 0;
      let midCount = 0;
      for (let i = start; i <= end && i < pts.length; i++) {
        midSum += pts[i].Y;
        midCount++;
      }
      if (!midCount) return null;
      let midY = midSum / midCount;
      // Screen Y grows downward:
      // - caret (^) has middle above edges  -> edgeY - midY positive
      // - v has middle below edges          -> edgeY - midY negative
      let delta = edgeY - midY;
      let gate = Math.max(4, span * 0.12);
      if (delta > gate) return "carat";
      if (delta < -gate) return "v";
      return null;
    }
    function _RecognizeGesture(points, opts = null) {
      if (points.length < 10) return null;
      const options = opts || {};
      let p = _Resample(points, 64);
      let radians = _IndicativeAngle(p);
      p = _RotateBy(p, -radians);
      p = _ScaleTo(p, 250);
      p = _TranslateTo(p, new _Point(0, 0));

      let bestDist = Infinity;
      let bestName = "";
      let secondBestDist = Infinity;
      let secondBestName = "";

      for (const t of _templates) {
        let d = _DistanceAtBestAngle(p, t);
        if (d < bestDist) {
          secondBestDist = bestDist;
          secondBestName = bestName;
          bestDist = d;
          bestName = t.name;
        } else if (d < secondBestDist) {
          secondBestDist = d;
          secondBestName = t.name;
        }
      }
      if ((bestName === "v" || bestName === "carat") && bestDist < 120) {
        let vhint = _vcaretPolarityHint(points);
        return vhint || bestName; // Resolve ambiguous v/carat by raw stroke polarity.
      }
      if (bestName === "circle" && bestDist < 120) {
        return bestName; // Return circle gesture
      }
      if ((bestName === "p" || bestName === "s") && bestDist < 140) {
        return bestName; // Return PS mode gestures
      }
      const mwHint = _mwStrokeHint(points);
      const mwCompeting =
        (bestName === "M" && secondBestName === "Z") ||
        (bestName === "Z" && secondBestName === "M");
      const mwGap = secondBestDist - bestDist;
      // Safety rail: when M is only marginally better than S, treat it as ambiguous
      // to avoid accidental Mnemojic/full-range toggles on intended S strokes.
      const mVsSCompeting = bestName === "M" && secondBestName === "s";
      const mVsSGap = secondBestDist - bestDist;
      const M_MIN_GAP_OVER_S = 18;
      const preferMOnTie = options.preferMOnTie === true;
      if (
        bestName === "M" &&
        bestDist < 180 &&
        (!mVsSCompeting || mVsSGap >= M_MIN_GAP_OVER_S) &&
        (!mwCompeting || mwGap >= 10 || mwHint === "M" || preferMOnTie)
      ) {
        return bestName; // Return capital-M mode-toggle gesture
      }
      if (
        bestName === "Z" &&
        bestDist < 176 &&
        (!mwCompeting || mwGap >= 12 || mwHint === "Z")
      ) {
        if (preferMOnTie && mwCompeting && mwGap < 14 && mwHint !== "Z") return "M";
        return bestName; // Return capital-Z mode-toggle gesture
      }
      if (bestName === "T" && bestDist < 175) {
        return bestName;
      }
      if (bestName === "X" && bestDist < 168) {
        return bestName;
      }
      return null;
    }
    function _isEmojiMModeToggleActive() {
      if (appState.currentMode !== "emojis") return false;
      return appState.operationalMode === "full" || appState.isMnemojicGuestMode;
    }
    function _toggleEmojiMnemojicFromGesture() {
      if (!_isEmojiMModeToggleActive()) return false;
      if (appState.isMnemojicGuestMode) {
        vt("full");
        appState.currentMode = "emojis";
        appState.currentModeIndex = appState.MODES_ORDER.indexOf("emojis");
        if (appState.currentModeIndex < 0) appState.currentModeIndex = 0;
        let modeSel = document.getElementById("mode-select");
        modeSel && (modeSel.value = "emojis");
        Storage.setItem("fp_operational_mode", appState.operationalMode);
        Storage.setItem("fp_mnemojic_guest_mode", "false");
        Storage.setItem("fp_current_module", appState.currentMode);
        Storage.setItem("fp_current_mode", appState.currentMode);
        Ot();
        renderGrid();
        vibrate([60, 40, 60]);
        return true;
      }
      if (!isGuestModeEntitled("mnemojic")) {
        vibrate(100);
        return true;
      }
      appState.isMnemojicGuestMode = true;
      appState.isMikeGuestMode = false;
      appState.isWatsonGuestMode = false;
      appState.isDawsGuestMode = false;
      appState.isMaxMode = false;
      appState.maxPhase = 1;
      appState.maxForceUsed = false;
      appState.maxAudioCtx = null;
      appState.maxAudioBuffer = null;
      appState.dawsSelectedItem = null;
      appState.dawsSelectedGroup = null;
      appState.dawsShuffleCount = 0;
      appState.operationalMode = "peek_only";
      appState.isForceMode = false;
      appState.forceHasBeenUsed = false;
      appState.consecutiveShuffleCount = 0;
      // Entering Mnemojic should land on a fair random start.
      appState.mnemojicStartIndex = Math.floor(Math.random() * MNEMOJIC_STACK.length);
      let emojisIdx = appState.MODES_ORDER.indexOf("emojis");
      appState.currentModeIndex = emojisIdx !== -1 ? emojisIdx : 0;
      appState.currentMode = "emojis";
      let modeSel = document.getElementById("mode-select");
      modeSel && (modeSel.value = "emojis");
      let opSel = document.getElementById("op-mode-select");
      opSel && (opSel.value = "peek_only");
      Storage.setItem("fp_operational_mode", appState.operationalMode);
      Storage.setItem("fp_mnemojic_guest_mode", "true");
      Storage.setItem("fp_current_module", appState.currentMode);
      Storage.setItem("fp_current_mode", appState.currentMode);
      Ot();
      renderGrid();
      vibrate([60, 40, 60]);
      return true;
    }
    function isFullRangeFamilyMode() {
      return appState.operationalMode === "full";
    }
    function _getUserListFullStackItems() {
      const slot = appState.DATA[appState.currentMode];
      if (!slot || !Array.isArray(slot.items)) return [];
      return slot.items.filter((v) => String(v ?? "").trim() !== "");
    }
    function _isUserListFullStackEligible() {
      return (
        isFullRangeFamilyMode() &&
        USER_LIST_FULL_STACK_THEMES.has(appState.currentMode) &&
        _getUserListFullStackItems().length > 0
      );
    }
    function _isUserListFullStackGestureActive() {
      return _isUserListFullStackEligible();
    }
    function resetUserListFullStackMode() {
      appState.userListFullStackMode = false;
      appState.userListFullStackStartIndex = 0;
      appState.userListFullStackShuffleTapCount = 0;
      if (appState.userListFullStackShuffleTapTimer) {
        clearTimeout(appState.userListFullStackShuffleTapTimer);
        appState.userListFullStackShuffleTapTimer = null;
      }
    }
    function clearUserListFullStackIfInactive() {
      if (!appState.userListFullStackMode) return;
      if (!_isUserListFullStackEligible()) {
        resetUserListFullStackMode();
      }
    }
    function _isWavelengthWModeToggleActive() {
      return appState.operationalMode === "full" || appState.operationalMode === "wavelength";
    }
    function _isTiltModeToggleActive() {
      return appState.operationalMode === "full" || appState.operationalMode === "tilt";
    }
    function _isVoxelXModeToggleActive() {
      return appState.operationalMode === "full" || appState.operationalMode === "voxel";
    }
    function _isVoxelGestureBlockedInFullRange() {
      return (
        appState.operationalMode === "full" &&
        (appState.isForceMode || !!appState.pendingCardValue)
      );
    }
    const FULL_RANGE_POST_FORCE_LOCKOUT_MS = 2000;
    function _isTiltGestureBlockedInFullRange() {
      return (
        appState.operationalMode === "full" &&
        (appState.isForceMode ||
          !!appState.pendingCardValue ||
          !!window.postForceLockout)
      );
    }
    function _isPlausibleCapitalTGesture(points) {
      if (!points || points.length < 10) return false;
      const pts = _Resample(points, 32);
      const box = _BoundingBox(pts);
      if (!box || box.Width < 24 || box.Height < 36) return false;
      const minY = box.Y;
      const h = box.Height || 1;
      const minX = box.X;
      const w = box.Width || 1;
      const norm = pts.map((p) => ({
        x: (p.X - minX) / w,
        y: (p.Y - minY) / h,
      }));
      const topPts = norm.filter((p) => p.y < 0.38);
      if (topPts.length < 3) return false;
      const topXSpread =
        Math.max(...topPts.map((p) => p.x)) - Math.min(...topPts.map((p) => p.x));
      if (topXSpread < 0.34) return false;
      const stemPts = norm.filter((p) => p.x > 0.28 && p.x < 0.72);
      if (stemPts.length < 4) return false;
      const stemYSpread =
        Math.max(...stemPts.map((p) => p.y)) - Math.min(...stemPts.map((p) => p.y));
      if (stemYSpread < 0.42) return false;
      const topStemPts = stemPts.filter((p) => p.y < 0.42);
      if (topStemPts.length < 2) return false;
      return true;
    }
    function _toggleTiltFromGesture() {
      if (!_isTiltModeToggleActive()) return false;
      if (appState.operationalMode === "tilt") {
        vt("full");
      } else if (appState.operationalMode === "full") {
        if (_isTiltGestureBlockedInFullRange()) return false;
        if (!isOperationalModeEntitled("tilt")) {
          vibrate(100);
          Je(addonPurchaseUrlForOperationalMode("tilt"));
          return true;
        }
        vt("tilt");
        ensureTiltOrientationListener();
      } else {
        return false;
      }
      Storage.setItem("fp_operational_mode", appState.operationalMode);
      Ot();
      renderGrid();
      vibrate([60, 40, 60]);
      return true;
    }
    function _toggleWavelengthFromGesture() {
      if (!_isWavelengthWModeToggleActive()) return false;
      if (appState.operationalMode === "wavelength") {
        vt("full");
      } else if (appState.operationalMode === "full") {
        vt("wavelength");
      } else {
        return false;
      }
      Storage.setItem("fp_operational_mode", appState.operationalMode);
      Ot();
      renderGrid();
      vibrate([60, 40, 60]);
      return true;
    }
    function _toggleVoxelFromGesture() {
      if (!_isVoxelXModeToggleActive()) return false;
      if (appState.operationalMode === "voxel") {
        vt("full");
      } else if (appState.operationalMode === "full") {
        if (_isVoxelGestureBlockedInFullRange()) return false;
        if (!isOperationalModeEntitled("voxel")) {
          vibrate(100);
          Je(addonPurchaseUrlForOperationalMode("voxel"));
          return true;
        }
        vt("voxel");
      } else {
        return false;
      }
      Storage.setItem("fp_operational_mode", appState.operationalMode);
      Ot();
      renderGrid();
      vibrate([60, 40, 60]);
      return true;
    }
    let _gesturePoints = [];

    mt();
    /* Theme catalog from getThemeRegistry() (js/themes/theme-registry.js + data/*) */
    appState.wakeLock = null;
    appState._noSleepVideo = null;
    appState._noSleepArmed = !1;
    function _ensureNoSleepVideoElement() {
      if (appState._noSleepVideo) return appState._noSleepVideo;
      let t = document.createElement("video");
      t.setAttribute("playsinline", "");
      t.setAttribute("muted", "");
      t.muted = !0;
      t.loop = !0;
      t.preload = "auto";
      t.style.cssText = "position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;left:-9999px;top:-9999px;";
      // Tiny silent mp4 used as a Firefox wake-lock fallback.
      t.src =
        "data:video/mp4;base64,AAAAHGZ0eXBpc29tAAAAAGlzb20ybXA0MQAAADxtb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAAPoAAAB9AABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAACaW1kYXQAAAAMZGF0YQAAAAA=";
      document.body && document.body.appendChild(t);
      appState._noSleepVideo = t;
      return t;
    }
    async function _armNoSleepFallback() {
      try {
        let t = _ensureNoSleepVideoElement();
        if (!t) return;
        t.paused && (await t.play().catch(() => { }));
        appState._noSleepArmed = !t.paused;
      } catch { }
    }
    async function ne() {
      try {
        if (
          "wakeLock" in navigator &&
          navigator.wakeLock &&
          typeof navigator.wakeLock.request == "function"
        ) {
          appState.wakeLock = await navigator.wakeLock.request("screen");
          return;
        }
      } catch { }
      await _armNoSleepFallback();
    }
    document.addEventListener("visibilitychange", async () => {
      document.visibilityState === "visible" &&
        (appState.wakeLock !== null || appState._noSleepArmed) &&
        (await ne());
    });
    window.addEventListener(
      "click",
      () => {
        appState.wakeLock || ne();
      },
      { once: !0 },
    );
    window.addEventListener(
      "touchstart",
      () => {
        appState.wakeLock || ne();
      },
      { once: !0 },
    );
    var z = ModuleRegistry;
    /**
     * Populates the main module-selector grid (appState.g. cards, numbers, esp, etc.)
     * Adds regular app modules from MODES_ORDER.
     */
    function zt(openModal = !0) {
      let t = document.getElementById("module-grid");
      if (!t) return;
      t.innerHTML = "";
      const isThemeBlockedByCurrentMode = (themeId) => {
        let opMode = appState.operationalMode;
        if (opMode === "mnemonica" && themeId !== "cards") return !0;
        if (opMode === "mnemonica_plus" && themeId !== "cards" && themeId !== "numbers") return !0;
        if (
          window.MEMDECK &&
          window.MEMDECK.isMemdeckMode(opMode) &&
          themeId !== "cards" &&
          themeId !== "numbers"
        ) return !0;
        if (opMode === "booktest" && themeId !== "booktest_pages" && themeId !== "booktest_words") return !0;
        if (opMode === "quinta" && themeId !== "numbers") return !0;
        if (opMode === "jngl" && themeId !== "jngl") return !0;
        if (appState.isMaxMode && themeId !== "science") return !0;
        if (appState.isDawsGuestMode && themeId !== "dead_or_alive") return !0;
        if (appState.isWatsonGuestMode && themeId !== "urban_shaman") return !0;
        if (appState.isMikeGuestMode && !["tactical", "tactical_terrain"].includes(themeId)) return !0;
        if (appState.isMnemojicGuestMode && themeId !== "emojis") return !0;
        if (opMode === "ultramem" && isUltramemIncompatibleTheme(themeId))
          return !0;
        if (isThemeTiltBlocked(themeId)) return !0;
        if (opMode === "voxel" && !isVoxelTheme(themeId)) return !0;
        return !1;
      };

      if (appState.operationalMode === "booktest") {
        if (!["booktest_pages", "booktest_words"].includes(appState.currentMode)) {
          appState.currentMode = "booktest_pages";
          appState.currentModeIndex = 0;
        }
        rebuildHiddenModeSelect();
        let ms = document.getElementById("mode-select");
        ms && (ms.value = appState.currentMode);
        Ot();
        appState._selectedTheme = appState.currentMode;
        let header = document.createElement("div");
        header.className = "module-category-header";
        header.textContent = "BOOKTEST";
        t.appendChild(header);
        ["booktest_pages", "booktest_words"].forEach((o) => {
          let s = document.createElement("div");
          s.className = "module-tile";
          s.dataset.id = o;
          if (!isThemeEntitled(o)) s.classList.add("disabled");
          if (o === appState._selectedTheme) s.classList.add("active-theme");
          let n = document.createElement("div");
          n.className = "module-tile-icon";
          n.style.fontSize = "5vh";
          n.innerHTML =
            o === "booktest_pages"
              ? "\u{1F4D4}"
              : "\u{1F4DD}";
          let i = document.createElement("div");
          i.className = "module-tile-label";
          i.textContent = o === "booktest_pages" ? "PÁGINAS" : "PALAVRAS";
          s.appendChild(n);
          s.appendChild(i);
          s.onclick = () => {
            if (s.classList.contains("disabled")) {
              vibrate(100);
              Je(addonPurchaseUrlForTheme(o));
              return;
            }
            appState._selectedTheme = o;
            document
              .querySelectorAll("#module-grid .module-tile")
              .forEach((x) => x.classList.remove("active-theme"));
            s.classList.add("active-theme");
            Gt(o);
          };
          t.appendChild(s);
        });
        openModal && ae("module-selector-modal");
        return;
      }

      appState._selectedTheme = appState.currentMode;

      var _Wt = function (m) {
        let o = appState.DATA[m];
        if (o && o.perCellBlobs) {
          if (m === "camera") {
            return '<span style="font-size:5vh">\u{1F4F7}\uFE0F</span>';
          }
          let u0 = o._objectUrls && o._objectUrls[0];
          return u0
            ? `<div style="width: 6vh; height: 6vh; background: #000; border: 1px solid #555; display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: 6px;"><img src="${u0}" alt="" style="width: 100%; height: 100%; object-fit: cover;" /></div>`
            : '<span style="font-size:5vh">\u{1F5BC}\uFE0F</span>';
        }
        if (o && (o.src || o.sources)) {
          let s = o.src,
            n = o.cols || 5,
            i = o.rows || 5;
          let bgColor = (m === "science" || m === "dead_or_alive" || m === "jngl") ? "#fff" : "#000";
          let previewBorder = (m === "tactical" || m === "tactical_terrain") ? "1px solid #39ff14" : "1px solid #555";
          if (m === "wedding_lux") bgColor = "#FBFBF7";
          if (m === "wedding_rustique") bgColor = "#f4f0e6";
          if (m === "wedding_indian") bgColor = "#FAF3E4";
          if (m === "wedding_goth") bgColor = "#FEEFD1";
          if (m === "lgbt_history") bgColor = "#D1EDF7";
          return (
            o.sources &&
            ((s = o.sources[0].src),
              (n = o.sources[0].cols),
              (i = o.sources[0].rows)),
            `<div style="width: 6vh; height: 6vh; background: ${bgColor}; border: ${previewBorder}; box-shadow: ${(m === "tactical" || m === "tactical_terrain") ? "0 0 4px rgba(57,255,20,0.2)" : "none"}; display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: 6px;">
                      <img src="${AppConstants.TRANSPARENT_PXL}" style="width: 100%; height: auto; max-width: 100%; max-height: 100%; aspect-ratio: 1/1; object-fit: contain; background-image: url('${s}'); background-size: ${n * 100}% ${i * 100}%; background-position: 0% 0%; background-repeat: no-repeat;">
                  </div>`
          );
        }
        return m === "esp"
          ? appState.DATA.esp.items[4].svg
          : m === "cards"
            ? '<span style="color:#e74c3c; font-size:4.5vh;">A\u2665</span>'
            : m === "numbers"
              ? '<span style="font-size:4.5vh;">37</span>'
              : m === "colors"
                ? '<div style="width:4.5vh; height:4.5vh; border-radius:50%; background:#3498db; border:1px solid #555;"></div>'
                : m === "flags"
                  ? `<span style="font-size:5vh">${appState.DATA.flags.items[9].appState}</span>`
                  : m === "starsigns"
                    ? `<span style="font-size:5vh; color:#9b59b6">${appState.DATA.starsigns.items[4].appState}</span>`
                    : m === "runes"
                      ? `<span style="font-size:5vh; color:#e67e22">${appState.DATA.runes.items[0].appState}</span>`
                      : m === "chess"
                        ? `<span style="font-size:5vh; color:#fff">${appState.DATA.chess.items[4].appState}</span>`
                        : m === "emojis"
                          ? '<span style="font-size:5vh">\u{1F34E}</span>'
                          : m === "cities"
                            ? '<span style="font-size:4.5vh">\u{1F3D9}\uFE0F</span>'
                            : m === "names"
                              ? '<span style="font-size:4.5vh">\u{1F464}</span>'
                              : m === "celebs"
                                ? '<span style="font-size:4.5vh">\u{1F31F}</span>'
                                : m === "science"
                                  ? '<span style="font-size:4.5vh">\u{1F52C}</span>'
                                  : m.startsWith("user")
                                    ? '<span style="font-size:4.5vh">\u{1F4DD}</span>'
                                    : "<span>?</span>";
      };

      const cats = { ...MODULE_SELECTOR_CATS_BASE };
      if (appState.isMikeGuestMode) {
        cats.SPECIAL = ["tactical", "tactical_terrain"];
      }

      Object.keys(cats).forEach(catName => {
        const themeIds = cats[catName].filter(
          (o) => appState.DATA[o] && !isThemeHiddenByDevGate(o),
        );
        if (!themeIds.length) return;

        // Header
        let header = document.createElement("div");
        header.className = "module-category-header";
        header.textContent = themePt(catName);
        t.appendChild(header);

        // Tiles
        themeIds.forEach(o => {
          let s = document.createElement("div");
          s.className = "module-tile";
          s.dataset.id = o;
          if (o === appState._selectedTheme) s.classList.add("active-theme");

          if (isThemeBlockedByCurrentMode(o)) s.classList.add("disabled");
          if (!isThemeEntitled(o)) s.classList.add("disabled");

          let n = document.createElement("div");
          n.className = "module-tile-icon";
          n.innerHTML = _Wt(o);
          let i = document.createElement("div");
          i.className = "module-tile-label";
          i.textContent =
            o === "jngl"
              ? "JNGL"
              : o === "fmp"
                ? "FMP"
              : o === "wedding_lux"
                ? "CASAMENTO DE LUXO"
              : o === "wedding_rustique"
                ? "CASAMENTO RÚSTICO"
              : o === "wedding_indian"
                ? "CASAMENTO INDIANO"
              : o === "wedding_goth"
                ? "CASAMENTO GÓTICO"
              : o === "tactical"
                ? "TÁTICO"
                : o === "tactical_terrain"
                  ? "TERRENO"
              : SPORT_THEME_SELECTOR_LABELS[o]
                ? SPORT_THEME_SELECTOR_LABELS[o]
              : MOVIE_THEME_SELECTOR_LABELS[o]
                ? MOVIE_THEME_SELECTOR_LABELS[o]
              : o === "lgbt_history"
                ? "HISTÓRIA LGBT"
              : o === "nl"
                ? "HOLANDA"
              : o === "user_photos"
                ? appState.USER_NAMES.user_photos || "Minhas fotos"
              : o === "camera"
                ? appState.USER_NAMES.camera || "Câmera"
              : o.startsWith("user") && appState.USER_NAMES[o]
                ? appState.USER_NAMES[o]
                : themePt(o);
          s.appendChild(n);
          s.appendChild(i);
          /* user_photos must be before startsWith("user") — id starts with "user" too. */
          if (o === "user_photos") {
            s.classList.add("module-tile--user-memdeck");
            let editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "user-memdeck-edit-btn";
            editBtn.setAttribute("aria-label", "Editar minhas fotos");
            editBtn.innerHTML =
              '<span class="user-memdeck-edit-icon" aria-hidden="true">\u270E</span> EDITAR';
            editBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              ev.preventDefault();
              appState._userPhotosEditorReturn = "module";
              window.openUserPhotosEditor();
            });
            s.appendChild(editBtn);
          } else if (o === "fmp") {
            s.classList.add("module-tile--user-memdeck");
            let editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "user-memdeck-edit-btn";
            editBtn.setAttribute("aria-label", "Carregar conjunto FMP");
            editBtn.innerHTML =
              '<span class="user-memdeck-edit-icon" aria-hidden="true">\u270E</span> EDITAR';
            editBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              ev.preventDefault();
              void openFmpSetEditor();
            });
            s.appendChild(editBtn);
          } else if (o.startsWith("user")) {
            s.classList.add("module-tile--user-memdeck");
            let editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "user-memdeck-edit-btn";
            editBtn.setAttribute("aria-label", "Editar lista pessoal");
            editBtn.innerHTML =
              '<span class="user-memdeck-edit-icon" aria-hidden="true">\u270E</span> EDITAR';
            editBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              ev.preventDefault();
              appState.customEditorOrigin = "theme-selector";
              yo(o);
            });
            s.appendChild(editBtn);
          }
          s.onclick = (e) => {
            if (e.target.closest(".user-memdeck-edit-btn")) return;
            if (s.classList.contains("disabled")) {
              vibrate(100);
              if (isThemeBlockedByCurrentMode(o)) {
                showModeUnavailableNotice();
                return;
              }
              if (!isThemeEntitled(o)) Je(addonPurchaseUrlForTheme(o));
              return;
            }
            appState._selectedTheme = o;
            document.querySelectorAll("#module-grid .module-tile").forEach(x => x.classList.remove("active-theme"));
            s.classList.add("active-theme");
            Gt(o);
          };
          t.appendChild(s);
        });
      });

      openModal && ae("module-selector-modal");
    }
    /**
     * Handles user selecting a regular module.
     * Updates currentMode and closes mode selector.
     */
    function Gt(t) {
      if (!isThemeEntitled(t)) {
        vibrate(100);
        return;
      }
      if (appState.isWatsonGuestMode && t !== "urban_shaman") {
        vibrate(100);
        showModeUnavailableNotice();
        return;
      }
      if (appState.isMikeGuestMode && !["tactical", "tactical_terrain"].includes(t)) {
        vibrate(100);
        showModeUnavailableNotice();
        return;
      }
      if (appState.isMnemojicGuestMode && t !== "emojis") {
        vibrate(100);
        showModeUnavailableNotice();
        return;
      }
      if (appState.operationalMode === "jngl" && t !== "jngl") {
        vibrate(100);
        showModeUnavailableNotice();
        return;
      }
      if (appState.operationalMode === "fmp" && t !== "fmp") {
        vibrate(100);
        showModeUnavailableNotice();
        return;
      }
      if (
        appState.operationalMode === "ultramem" &&
        isUltramemIncompatibleTheme(t)
      ) {
        vibrate(100);
        showModeUnavailableNotice();
        return;
      }
      if (isThemeTiltBlocked(t)) {
        vibrate(100);
        showModeUnavailableNotice();
        return;
      }
      const leavingCamera =
        appState.currentMode === "camera" && t !== "camera";
      if (leavingCamera) clearCameraOperationalChrome();
      (resetUserListFullStackMode(),
        (appState.currentMode = t),
        (appState.currentModeIndex = appState.MODES_ORDER.indexOf(t)),
        (appState.currentModeIndex < 0 &&
          t === "tactical_terrain" &&
          (appState.currentModeIndex = appState.MODES_ORDER.indexOf("tactical"))),
        (appState.isMaxMode = false),
        (appState.maxPhase = 1),
        (appState.maxForceUsed = false),
        (document.getElementById("mode-select").value = t),
        t === "camera" &&
          appState.operationalMode !== "tilt" &&
          xSyncCameraViewModeFromData(),
        Ot());
      // Update UI to show selected state without closing
      document.querySelectorAll("#module-grid .module-tile").forEach(tl => {
        tl.classList.toggle("active-theme", tl.dataset.id === t);
      });
      // Auto-save logic
      Storage.setItem("fp_current_module", t);
      Storage.setItem("fp_current_mode", appState.currentMode);
      // Don't call Q() here as it closes the settings modal; still refresh the main grid
      // so the new theme (e.g. camera live preview) appears before Save.
      if (appState.operationalMode === "tilt") resetTiltForThemeChange("theme-select");
      if (appState.operationalMode === "voxel") {
        void loadVoxelSession().then((v) => v.leaveVoxelMode("theme-change"));
      }
      renderGrid();
      if (t === "camera") xArmCameraLivePreviewIfEligible();
    }
    /**
     * Populates the operational mode selector grid (Full Range, Peek Only, etc.)
     * Also dynamically builds the DAWS Guest Mode tile.
     */
    function jt(openModal = !0) {
      let t = document.getElementById("mode-grid");
      if (!t) return;
      t.innerHTML = "";

      const cats = {
        "GENERAL": ["full", "peek_only", "force_only"],
        "STACKS": ["mnemonica", "mnemonica_plus"],
        "ADVANCED": ["quinta", "multi_shuffle_force", "pateo_manual", "pateo_auto", "ultramem", "wavelength", "booktest", "jngl", "tilt", "voxel", "fmp"],
        "MEMDECK": ["memdeck_mnemonica", "memdeck_aronson", "memdeck_identity", "memdeck_si_stebbins", "memdeck_redford", "memdeck_breakthrough", "memdeck_8kings", "memdeck_user"],
      };
      const hasActiveGuestMode =
        appState.isDawsGuestMode ||
        appState.isMaxMode ||
        appState.isWatsonGuestMode ||
        appState.isMikeGuestMode ||
        appState.isMnemojicGuestMode;

      Object.keys(cats).forEach(catName => {
        // Find which modes in this category actually exist in AppConstants
        let relevantModes = getOperationalModesCatalog().filter(
          (m) =>
            cats[catName].includes(m.val) &&
            !isOperationalModeHiddenByDevGate(m.val),
        );
        if (relevantModes.length === 0) return;

        // Render Header
        let header = document.createElement("div");
        header.className = "module-category-header";
        header.textContent = themePt(catName);
        t.appendChild(header);

        // Render Tiles
        relevantModes.forEach(o => {
          let s = document.createElement("div");
          s.className = "module-tile";
          if (!hasActiveGuestMode && o.val === appState.operationalMode)
            s.classList.add("active-theme");

          let n = document.createElement("div");
          n.className = "module-tile-icon";
          n.style.fontSize = "5vh";
          n.textContent = o.emoji;

          let i = document.createElement("div");
          i.className = "module-tile-label";
          i.textContent = o.label.toUpperCase();

          s.appendChild(n);
          s.appendChild(i);

          if (!isOperationalModeEntitled(o.val)) s.classList.add("disabled");
          if (
            o.val === "ultramem" &&
            isUltramemIncompatibleTheme(appState.currentMode)
          ) {
            s.classList.add("module-tile--unavailable");
          }

          if (o.val === "memdeck_user") {
            s.classList.add("module-tile--user-memdeck");
            let editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "user-memdeck-edit-btn";
            editBtn.setAttribute("aria-label", "Editar baralho personalizado");
            editBtn.innerHTML =
              '<span class="user-memdeck-edit-icon" aria-hidden="true">\u270E</span> EDITAR';
            editBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              ev.preventDefault();
              openUserMemdeckEditor();
            });
            s.appendChild(editBtn);
          }
          if (o.val === "booktest") {
            s.classList.add("module-tile--user-memdeck");
            let editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "user-memdeck-edit-btn";
            editBtn.setAttribute("aria-label", "Editar livros");
            editBtn.innerHTML =
              '<span class="user-memdeck-edit-icon" aria-hidden="true">\u270E</span> EDITAR';
            editBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              ev.preventDefault();
              openBooktestEditor();
            });
            s.appendChild(editBtn);
          }
          if (o.val === "fmp") {
            s.classList.add("module-tile--user-memdeck");
            let editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "user-memdeck-edit-btn";
            editBtn.setAttribute("aria-label", "Carregar conjunto FMP");
            editBtn.innerHTML =
              '<span class="user-memdeck-edit-icon" aria-hidden="true">\u270E</span> EDITAR';
            editBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              ev.preventDefault();
              void openFmpSetEditor();
            });
            s.appendChild(editBtn);
          }

          s.onclick = (e) => {
            if (e.target.closest(".user-memdeck-edit-btn")) return;
            if (s.classList.contains("module-tile--unavailable")) {
              vibrate(100);
              showModeUnavailableNotice();
              return;
            }
            if (s.classList.contains("disabled")) {
              vibrate(100);
              Je(addonPurchaseUrlForOperationalMode(o.val));
              return;
            }
            t.querySelectorAll(".module-tile").forEach(tl => tl.classList.remove("active-theme"));
            s.classList.add("active-theme");
            vt(o.val);
          };
          t.appendChild(s);
        });
      });

      let guestHeader = document.createElement("div");
      guestHeader.className = "module-category-header";
      guestHeader.textContent = "MODOS CONVIDADOS";
      t.appendChild(guestHeader);

      let dawsTile = document.createElement("div");
      dawsTile.className = "module-tile";
      if (appState.isDawsGuestMode) dawsTile.classList.add("active-theme");
      let dawsIcon = document.createElement("div");
      dawsIcon.className = "module-tile-icon";
      dawsIcon.style.fontSize = "5vh";
      dawsIcon.textContent = "\u{1F480}";
      let dawsLabel = document.createElement("div");
      dawsLabel.className = "module-tile-label";
      dawsLabel.textContent = "NOCTARIUM";
      dawsTile.appendChild(dawsIcon);
      dawsTile.appendChild(dawsLabel);
      if (!isGuestModeEntitled("daws")) dawsTile.classList.add("disabled");
      dawsTile.onclick = () => {
        if (dawsTile.classList.contains("disabled")) {
          vibrate(100);
          Je(addonPurchaseUrlForGuestKind("daws"));
          return;
        }
        appState.isDawsGuestMode = true;
        appState.isWatsonGuestMode = false;
        appState.isMikeGuestMode = false;
        appState.isMnemojicGuestMode = false;
        appState.isMaxMode = false;
        appState.maxPhase = 1;
        appState.maxForceUsed = false;
        appState.dawsSelectedItem = null;
        appState.dawsSelectedGroup = null;
        appState.dawsShuffleCount = 0;
        appState.operationalMode = "peek_only";
        let doaIdx = appState.MODES_ORDER.indexOf("dead_or_alive");
        if (doaIdx !== -1) appState.currentModeIndex = doaIdx;
        appState.currentMode = "dead_or_alive";
        document.getElementById("mode-select").value = "dead_or_alive";
        document.getElementById("op-mode-select").value = "peek_only";
        t.querySelectorAll(".module-tile").forEach((tl) =>
          tl.classList.remove("active-theme"),
        );
        dawsTile.classList.add("active-theme");
      };
      t.appendChild(dawsTile);

      let maxTile = document.createElement("div");
      maxTile.className = "module-tile";
      if (appState.isMaxMode) maxTile.classList.add("active-theme");
      let maxIcon = document.createElement("div");
      maxIcon.className = "module-tile-icon";
      maxIcon.style.fontSize = "5vh";
      maxIcon.textContent = "\u{1F52C}";
      let maxLabel = document.createElement("div");
      maxLabel.className = "module-tile-label";
      maxLabel.textContent = "PHONOCYPHER";
      maxTile.appendChild(maxIcon);
      maxTile.appendChild(maxLabel);
      if (!isGuestModeEntitled("demian")) maxTile.classList.add("disabled");
      maxTile.onclick = () => {
        if (maxTile.classList.contains("disabled")) {
          vibrate(100);
          Je(addonPurchaseUrlForGuestKind("demian"));
          return;
        }
        appState.isMaxMode = true;
        appState.maxPhase = 1;
        appState.maxForceUsed = false;
        appState.maxAudioCtx = null;
        appState.maxAudioBuffer = null;
        appState.isDawsGuestMode = false;
        appState.isWatsonGuestMode = false;
        appState.isMikeGuestMode = false;
        appState.isMnemojicGuestMode = false;
        appState.operationalMode = "force_only";
        appState.isForceMode = true;
        appState.forceHasBeenUsed = false;
        let sciIdx = appState.MODES_ORDER.indexOf("science");
        if (sciIdx !== -1) appState.currentModeIndex = sciIdx;
        appState.currentMode = "science";
        appState.MODULE_STATES.science.forceValue = "Five-Pointed Star";
        appState.MODULE_STATES.science.defaultForce = "Five-Pointed Star";
        appState.MODULE_STATES.science.forceSeqIndex = -1;
        appState.MODULE_STATES.science.forceSeqSig = null;
        document.getElementById("mode-select").value = "science";
        document.getElementById("op-mode-select").value = "force_only";
        t.querySelectorAll(".module-tile").forEach((tl) =>
          tl.classList.remove("active-theme"),
        );
        maxTile.classList.add("active-theme");
      };
      t.appendChild(maxTile);

      let watsonTile = document.createElement("div");
      watsonTile.className = "module-tile";
      if (appState.isWatsonGuestMode) watsonTile.classList.add("active-theme");
      let watsonIcon = document.createElement("div");
      watsonIcon.className = "module-tile-icon";
      watsonIcon.style.fontSize = "5vh";
      watsonIcon.textContent = "\u{1F50D}";
      let watsonLabel = document.createElement("div");
      watsonLabel.className = "module-tile-label";
      watsonLabel.textContent = "METROMANCY";
      watsonTile.appendChild(watsonIcon);
      watsonTile.appendChild(watsonLabel);
      if (!isGuestModeEntitled("watson")) watsonTile.classList.add("disabled");
      watsonTile.onclick = () => {
        if (watsonTile.classList.contains("disabled")) {
          vibrate(100);
          Je(addonPurchaseUrlForGuestKind("watson"));
          return;
        }
        appState.isWatsonGuestMode = true;
        appState.isDawsGuestMode = false;
        appState.isMikeGuestMode = false;
        appState.isMnemojicGuestMode = false;
        appState.isMaxMode = false;
        appState.maxPhase = 1;
        appState.maxForceUsed = false;
        appState.maxAudioCtx = null;
        appState.maxAudioBuffer = null;
        appState.dawsSelectedItem = null;
        appState.dawsSelectedGroup = null;
        appState.dawsShuffleCount = 0;
        appState.operationalMode = "peek_only";
        let usIdx = appState.MODES_ORDER.indexOf("urban_shaman");
        if (usIdx !== -1) appState.currentModeIndex = usIdx;
        appState.currentMode = "urban_shaman";
        document.getElementById("mode-select").value = "urban_shaman";
        document.getElementById("op-mode-select").value = "peek_only";
        t.querySelectorAll(".module-tile").forEach((tl) =>
          tl.classList.remove("active-theme"),
        );
        watsonTile.classList.add("active-theme");
      };
      t.appendChild(watsonTile);

      let mikeTile = document.createElement("div");
      mikeTile.className = "module-tile";
      if (appState.isMikeGuestMode) mikeTile.classList.add("active-theme");
      let mikeIcon = document.createElement("div");
      mikeIcon.className = "module-tile-icon";
      mikeIcon.style.fontSize = "5vh";
      mikeIcon.textContent = "\u{1F3AF}";
      let mikeLabel = document.createElement("div");
      mikeLabel.className = "module-tile-label";
      mikeLabel.textContent = "SENTINEL";
      mikeTile.appendChild(mikeIcon);
      mikeTile.appendChild(mikeLabel);
      if (!isGuestModeEntitled("mike")) mikeTile.classList.add("disabled");
      mikeTile.onclick = () => {
        if (mikeTile.classList.contains("disabled")) {
          vibrate(100);
          Je(addonPurchaseUrlForGuestKind("mike"));
          return;
        }
        appState.isMikeGuestMode = true;
        appState.isWatsonGuestMode = false;
        appState.isDawsGuestMode = false;
        appState.isMnemojicGuestMode = false;
        appState.isMaxMode = false;
        appState.maxPhase = 1;
        appState.maxForceUsed = false;
        appState.maxAudioCtx = null;
        appState.maxAudioBuffer = null;
        appState.dawsSelectedItem = null;
        appState.dawsSelectedGroup = null;
        appState.dawsShuffleCount = 0;
        appState.operationalMode = "peek_only";
        let tacIdx = appState.MODES_ORDER.indexOf("tactical");
        if (tacIdx !== -1) appState.currentModeIndex = tacIdx;
        appState.currentMode = "tactical";
        document.getElementById("mode-select").value = "tactical";
        document.getElementById("op-mode-select").value = "peek_only";
        t.querySelectorAll(".module-tile").forEach((tl) =>
          tl.classList.remove("active-theme"),
        );
        mikeTile.classList.add("active-theme");
      };
      t.appendChild(mikeTile);

      let mnemojicTile = document.createElement("div");
      mnemojicTile.className = "module-tile";
      if (appState.isMnemojicGuestMode) mnemojicTile.classList.add("active-theme");
      let mnemojicIcon = document.createElement("div");
      mnemojicIcon.className = "module-tile-icon";
      mnemojicIcon.style.fontSize = "5vh";
      mnemojicIcon.textContent = "🪩";
      let mnemojicLabel = document.createElement("div");
      mnemojicLabel.className = "module-tile-label";
      mnemojicLabel.textContent = "MNEMOJIC";
      mnemojicTile.appendChild(mnemojicIcon);
      mnemojicTile.appendChild(mnemojicLabel);
      if (!isGuestModeEntitled("mnemojic")) mnemojicTile.classList.add("disabled");
      mnemojicTile.onclick = () => {
        if (mnemojicTile.classList.contains("disabled")) {
          vibrate(100);
          Je(addonPurchaseUrlForGuestKind("mnemojic"));
          return;
        }
        appState.isMnemojicGuestMode = true;
        appState.isMikeGuestMode = false;
        appState.isWatsonGuestMode = false;
        appState.isDawsGuestMode = false;
        appState.isMaxMode = false;
        appState.maxPhase = 1;
        appState.maxForceUsed = false;
        appState.maxAudioCtx = null;
        appState.maxAudioBuffer = null;
        appState.dawsSelectedItem = null;
        appState.dawsSelectedGroup = null;
        appState.dawsShuffleCount = 0;
        appState.operationalMode = "peek_only";
        appState.isForceMode = false;
        appState.forceHasBeenUsed = false;
        appState.consecutiveShuffleCount = 0;
        // Entering Mnemojic should land on a fair random start.
        appState.mnemojicStartIndex = Math.floor(Math.random() * MNEMOJIC_STACK.length);
        let emojisIdx = appState.MODES_ORDER.indexOf("emojis");
        if (emojisIdx !== -1) appState.currentModeIndex = emojisIdx;
        appState.currentMode = "emojis";
        document.getElementById("mode-select").value = "emojis";
        document.getElementById("op-mode-select").value = "peek_only";
        t.querySelectorAll(".module-tile").forEach((tl) =>
          tl.classList.remove("active-theme"),
        );
        mnemojicTile.classList.add("active-theme");
      };
      t.appendChild(mnemojicTile);

      syncHiddenOpModeSelectTiltOption();
      syncHiddenOpModeSelectVoxelOption();
      syncHiddenOpModeSelectFmpOption();
      openModal && ae("mode-selector-modal");
    }
    /** When entering Voxel, use first entitled standard Voxel theme if the current theme is not Voxel-capable. */
    function ensureVoxelCompatibleThemeSync() {
      if (appState.operationalMode !== "voxel") return;
      const cur = String(appState.currentMode || "");
      if (isVoxelTheme(cur) && isThemeEntitled(cur)) return;
      const pick = findFirstEntitledVoxelTheme(
        appState.MODES_ORDER,
        isThemeEntitled,
      );
      if (pick && pick !== cur) Gt(pick);
    }

    let _voxelConfigurePromise = null;

    /**
     * Handles user selecting an operational mode.
     * If DAWS mode is selected, this is bypassed. If a regular mode is selected, DAWS state is cleared.
     */
    function vt(t) {
      stopTiltSession("mode-change");
      if (appState.operationalMode === "voxel" && t !== "voxel") {
        void loadVoxelSession().then((v) => v.leaveVoxelMode("mode-change"));
      }
      if (appState.operationalMode === "fmp" && t !== "fmp") {
        void loadFmpSession().then((v) => v.leaveFmpMode("mode-change"));
      }
      if (isOperationalModeHiddenByDevGate(t)) {
        vibrate(100);
        return;
      }
      if (!isOperationalModeEntitled(t)) {
        vibrate(100);
        return;
      }
      if (t !== "booktest") {
        appState.booktestForcePrimed = false;
        appState.booktestCrossTarget = null;
        appState.booktestShuffleStreak = 0;
        appState.booktestAutoForceArmed = false;
        appState.booktestPendingCrossForceReveal = false;
        // Safety: never let a Booktest-armed force state bleed into other operational modes.
        if (appState.isForceMode && appState.operationalMode === "booktest") {
          appState.isForceMode = false;
          appState.forceHasBeenUsed = false;
        }
        appState.booktestPersistent11CueActive = false;
        appState.booktestPersistent11CuePrimed = false;
        appState.booktestPersistent11CueArmNextShuffle = false;
        appState.booktestPersistent11CueSlot = null;
        appState.booktestSynthetic11Enabled = false;
        appState.booktestSynthetic11TileIndex = -1;
      }
      appState.wavelengthAnchorIndex = -1;
      appState.wavelengthAwaitingOpposite = false;
      appState.wavelengthSwapConsumed = false;
      if (t === "voxel") {
        ensureVoxelCompatibleThemeSync();
        void loadVoxelSession().then((v) => v.enterVoxelMode(appState));
      } else if (appState.voxelPhase && appState.voxelPhase !== "idle") {
        void loadVoxelSession().then((m) => m.leaveVoxelMode("mode-change"));
      }
      let opEl = document.getElementById("op-mode-select");
      opEl &&
        [...opEl.options].some((opt) => opt.value === t) &&
        (opEl.value = t);
      ((appState.operationalMode = t),
        (appState.isDawsGuestMode = false),
        (appState.isWatsonGuestMode = false),
        (appState.isMikeGuestMode = false),
        (appState.isMnemojicGuestMode = false),
        (appState.dawsSelectedItem = null),
        (appState.dawsSelectedGroup = null),
        (appState.dawsShuffleCount = 0),
        (appState.mnemojicStartIndex = 0),
        (appState.isMaxMode = false),
        (appState.maxPhase = 1),
        (appState.maxForceUsed = false),
        (appState.currentMode === "tactical_terrain" &&
          ((appState.currentMode = "tactical"),
            document.getElementById("mode-select") &&
              (document.getElementById("mode-select").value =
                appState.currentMode))),
        (appState.isMemdeckMode = window.MEMDECK && window.MEMDECK.isMemdeckMode(t)),
        (appState.isMnemonicaMode = (t === "mnemonica")),
        (appState.isMnemonicaPlusMode = (t === "mnemonica_plus")),
        (appState.isMemdeckMode && (appState.currentMode !== "cards" && appState.currentMode !== "numbers") && (appState.currentMode = "cards")),
        t === "booktest" &&
        (applyBooktestBooksToAppState(appState, loadBooktestStateFromStorage()),
          (appState.booktestShuffleStreak = 0),
          (appState.booktestAutoForceArmed = false),
          (appState.booktestPendingCrossForceReveal = false),
          (appState.booktestPersistent11CueActive = false),
          (appState.booktestPersistent11CuePrimed = false),
          (appState.booktestPersistent11CueArmNextShuffle = false),
          (appState.booktestPersistent11CueSlot = null),
          (appState.booktestSynthetic11Enabled = false),
          (appState.booktestSynthetic11TileIndex = -1),
          (appState.MODES_ORDER = ["booktest_pages", "booktest_words"]),
          ["booktest_pages", "booktest_words"].includes(appState.currentMode) ||
          (appState.currentMode = "booktest_pages"),
          (appState.currentModeIndex = appState.MODES_ORDER.indexOf(
            appState.currentMode,
          )),
          (appState.memdeckFullStackMode = false),
          (appState.memdeckFullStackStartIndex = 0),
          rebuildHiddenModeSelect(),
          document.getElementById("mode-select") &&
            (document.getElementById("mode-select").value =
              appState.currentMode)),
        t === "jngl" &&
          ((appState.MODES_ORDER = ["jngl"]),
            ["jngl"].includes(appState.currentMode) ||
              (appState.currentMode = "jngl"),
            (appState.currentModeIndex = appState.MODES_ORDER.indexOf(
              appState.currentMode,
            )),
            (appState.memdeckFullStackMode = false),
            (appState.memdeckFullStackStartIndex = 0),
            rebuildHiddenModeSelect(),
            document.getElementById("mode-select") &&
              (document.getElementById("mode-select").value =
                appState.currentMode)),
        t === "fmp" &&
          ((appState.MODES_ORDER = ["fmp"]),
            (appState.currentMode = "fmp"),
            (appState.currentModeIndex = 0),
            (appState.memdeckFullStackMode = false),
            (appState.memdeckFullStackStartIndex = 0),
            rebuildHiddenModeSelect(),
            document.getElementById("mode-select") &&
              (document.getElementById("mode-select").value =
                appState.currentMode)),
        (t !== "booktest" &&
          t !== "jngl" &&
          t !== "fmp" &&
          t !== "mnemonica" &&
          t !== "mnemonica_plus" &&
          !(window.MEMDECK && window.MEMDECK.isMemdeckMode(t)) &&
          restoreFullModesOrderFromStorage()),
        K(),
        modeRuntime.onOperationalModeApplied(appState));
      if (t !== "full") {
        resetUserListFullStackMode();
      }
      if (t === "tilt") {
        initTiltOperationalModeState("mode-change");
      }
      renderGrid();
      if (t === "fmp") {
        void loadFmpSession().then((v) => v.enterFmpMode(appState, renderGrid));
      }
      updatePeekHistorySessionStatus();
      refreshTiltUi();
      syncHiddenOpModeSelectTiltOption();
      syncHiddenOpModeSelectVoxelOption();
      syncHiddenOpModeSelectFmpOption();
      if (t === "tilt") {
        scheduleVerifyTiltSwipePresentation();
      }
    }

    function rebuildHiddenOpModeSelect() {
      const sel = document.getElementById("op-mode-select");
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = "";
      for (const m of getOperationalModesCatalog()) {
        const opt = document.createElement("option");
        opt.value = m.val;
        opt.textContent = m.label;
        sel.appendChild(opt);
      }
      const next =
        [...sel.options].some((o) => o.value === appState.operationalMode)
          ? appState.operationalMode
          : [...sel.options].some((o) => o.value === prev)
            ? prev
            : "full";
      sel.value = next;
      syncHiddenOpModeSelectTiltOption();
      syncHiddenOpModeSelectVoxelOption();
      syncHiddenOpModeSelectFmpOption();
    }

    function syncHiddenOpModeSelectTiltOption() {
      const sel = document.getElementById("op-mode-select");
      if (!sel) return;
      const tiltOpt = sel.querySelector('option[value="tilt"]');
      if (!tiltOpt) return;
      const entitled = isOperationalModeEntitled("tilt");
      tiltOpt.hidden = false;
      tiltOpt.disabled = !entitled;
    }

    function syncHiddenOpModeSelectVoxelOption() {
      const sel = document.getElementById("op-mode-select");
      if (!sel) return;
      const voxelOpt = sel.querySelector('option[value="voxel"]');
      if (!voxelOpt) return;
      const entitled = isOperationalModeEntitled("voxel");
      voxelOpt.hidden = false;
      voxelOpt.disabled = !entitled;
    }

    function syncHiddenOpModeSelectFmpOption() {
      const sel = document.getElementById("op-mode-select");
      if (!sel) return;
      const fmpOpt = sel.querySelector('option[value="fmp"]');
      if (!fmpOpt) return;
      const entitled = isOperationalModeEntitled("fmp");
      fmpOpt.hidden = false;
      fmpOpt.disabled = !entitled;
    }

    function leaveCameraThemeIfNeeded(previousMode) {
      if (previousMode === "camera" && appState.currentMode !== "camera") {
        clearCameraOperationalChrome();
      }
    }

    function clampLicenseStateAfterAuth() {
      if (!isSwitchbladeFeatureGated()) return;
      const prevTheme = appState.currentMode;
      if (appState.isMaxMode && !isGuestModeEntitled("demian")) {
        appState.isMaxMode = false;
      }
      if (appState.isDawsGuestMode && !isGuestModeEntitled("daws")) {
        appState.isDawsGuestMode = false;
      }
      if (appState.isWatsonGuestMode && !isGuestModeEntitled("watson")) {
        appState.isWatsonGuestMode = false;
      }
      if (appState.isMikeGuestMode && !isGuestModeEntitled("mike")) {
        appState.isMikeGuestMode = false;
      }
      if (appState.isMnemojicGuestMode && !isGuestModeEntitled("mnemojic")) {
        appState.isMnemojicGuestMode = false;
      }
      let op = appState.operationalMode;
      if (
        op === "tilt" &&
        !isOperationalModeEntitled("tilt") &&
        isOperationalModeEntitled("voxel")
      ) {
        op = "voxel";
      } else if (isOperationalModeHiddenByDevGate(op) || !isOperationalModeEntitled(op)) {
        op = "full";
      }
      if (!isThemeEntitled(appState.currentMode)) {
        appState.currentMode = "cards";
        const idx = appState.MODES_ORDER.indexOf("cards");
        appState.currentModeIndex = idx >= 0 ? idx : 0;
      }
      leaveCameraThemeIfNeeded(prevTheme);
      vt(op);
    }

    function clampSessionAfterDevModeChange() {
      const op = appState.operationalMode;
      if (
        op !== "booktest" &&
        op !== "jngl" &&
        op !== "fmp" &&
        op !== "mnemonica" &&
        op !== "mnemonica_plus" &&
        !(window.MEMDECK && window.MEMDECK.isMemdeckMode(op))
      ) {
        restoreFullModesOrderFromStorage();
      }
      if (!isThemeEntitled(appState.currentMode)) {
        appState.currentMode = "cards";
        const idx = appState.MODES_ORDER.indexOf("cards");
        appState.currentModeIndex = idx >= 0 ? idx : 0;
        rebuildHiddenModeSelect();
        const ms = document.getElementById("mode-select");
        ms && (ms.value = appState.currentMode);
      }
      let nextOp = appState.operationalMode;
      if (isOperationalModeHiddenByDevGate(nextOp) || !isOperationalModeEntitled(nextOp)) {
        nextOp = "full";
      }
      vt(nextOp);
      renderGrid();
      syncHiddenOpModeSelectTiltOption();
      syncHiddenOpModeSelectVoxelOption();
      syncHiddenOpModeSelectFmpOption();
    }

    function refreshDeveloperModePanel() {
      const unlockPanel = document.getElementById("dev-mode-unlock-panel");
      const controlsPanel = document.getElementById("dev-mode-controls-panel");
      const statusLine = document.getElementById("dev-mode-status-line");
      const toggleBtn = document.getElementById("dev-mode-toggle-btn");
      const gatedList = document.getElementById("dev-mode-gated-list");
      const unlocked = isDevModeUnlocked();
      if (unlockPanel) unlockPanel.hidden = unlocked;
      if (controlsPanel) controlsPanel.hidden = !unlocked;
      if (statusLine) {
        statusLine.textContent = isDevModeActive()
          ? "Modo de desenvolvedor ativo, recursos em teste visíveis"
          : "Modo de desenvolvedor desativado, recursos em teste ocultos";
      }
      if (toggleBtn) {
        toggleBtn.textContent = isDevModeActive()
          ? "DESATIVAR MODO DE DESENVOLVEDOR"
          : "ATIVAR MODO DE DESENVOLVEDOR";
      }
      if (gatedList) {
        const labels = {
          football_nations: "Copa do Mundo (football_nations)",
          premier: "Premier (premier)",
          rugby_league: "Rugby League (rugby_league)",
          rugby_union: "Rugby Union (rugby_union)",
          nfl: "NFL (nfl)",
          nba: "NBA (nba)",
          nhl: "NHL (nhl)",
          mlb: "MLB (mlb)",
          voxel: "Modo de voz Voxel (voxel)",
        };
        gatedList.innerHTML = "";
        DEV_GATED_THEMES.forEach((id) => {
          const li = document.createElement("li");
          li.textContent = labels[id] || id;
          gatedList.appendChild(li);
        });
        DEV_GATED_OPERATIONAL_MODES.forEach((id) => {
          const li = document.createElement("li");
          li.textContent = labels[id] || id;
          gatedList.appendChild(li);
        });
      }
      const voxelDlBtn = document.getElementById("dev-mode-voxel-download-btn");
      if (voxelDlBtn) {
        voxelDlBtn.hidden = true;
      }
    }

    function sbHideMediaToast() {
      const el = document.getElementById("sb-media-toast");
      const retry = document.getElementById("sb-media-toast-retry");
      if (appState._mediaToastTimer) {
        clearTimeout(appState._mediaToastTimer);
        appState._mediaToastTimer = null;
      }
      if (retry) {
        retry.hidden = true;
        retry.onclick = null;
      }
      if (el) {
        el.hidden = true;
        el.classList.remove("sb-media-toast--prominent");
        el.setAttribute("role", "status");
      }
    }
    function sbShowMediaToast(message, onRetry, options = null) {
      const el = document.getElementById("sb-media-toast");
      const msg = document.getElementById("sb-media-toast-msg");
      const retryBtn = document.getElementById("sb-media-toast-retry");
      const dismissBtn = document.getElementById("sb-media-toast-dismiss");
      const opts = options && typeof options === "object" ? options : {};
      const prominent = !!opts.prominent;
      const autoHideMs = Number(opts.autoHideMs) > 0 ? Number(opts.autoHideMs) : 0;
      if (!el || !msg) return !1;
      if (appState._mediaToastTimer) {
        clearTimeout(appState._mediaToastTimer);
        appState._mediaToastTimer = null;
      }
      msg.textContent = message;
      el.classList.toggle("sb-media-toast--prominent", prominent);
      el.setAttribute("role", prominent ? "alert" : "status");
      el.hidden = false;
      if (retryBtn) {
        if (typeof onRetry === "function") {
          retryBtn.hidden = false;
          retryBtn.onclick = () => {
            sbHideMediaToast();
            onRetry();
          };
        } else {
          retryBtn.hidden = true;
          retryBtn.onclick = null;
        }
      }
      if (dismissBtn) {
        dismissBtn.onclick = () => sbHideMediaToast();
      }
      if (autoHideMs > 0) {
        appState._mediaToastTimer = setTimeout(() => {
          appState._mediaToastTimer = null;
          sbHideMediaToast();
        }, autoHideMs);
      }
      return !0;
    }
    function showModeUnavailableNotice() {
      const text = "Indisponível neste modo";
      const shown = sbShowMediaToast(text, null, {
        prominent: !0,
        autoHideMs: 3200,
      });
      if (!shown) alert(text);
    }

    async function refreshSwitchbladeSettingsInfo() {
      const appEl = document.getElementById("sb-settings-app-version");
      const swEl = document.getElementById("sb-settings-sw-version");
      const moduleEl = document.getElementById("sb-settings-module-version");
      const buildEl = document.getElementById("sb-settings-app-build-id");
      const swBuildEl = document.getElementById("sb-settings-sw-build-id");
      const channelEl = document.getElementById("sb-settings-release-channel");
      const coherenceEl = document.getElementById("sb-settings-version-coherence");
      const traceEntryEl = document.getElementById("sb-settings-trace-entry");
      const traceAuthEl = document.getElementById("sb-settings-trace-auth");
      const traceLoaderEl = document.getElementById("sb-settings-trace-loader");
      const traceMainEl = document.getElementById("sb-settings-trace-main");
      const traceConstantsEl = document.getElementById("sb-settings-trace-constants");
      const quintaEl = document.getElementById("sb-settings-quinta-token");
      const tierEl = document.getElementById("sb-settings-tier");
      const devModeEl = document.getElementById("sb-settings-dev-mode");
      const packsEl = document.getElementById("sb-settings-active-packs");
      const entsEl = document.getElementById("sb-settings-entitlements");
      const onlineEl = document.getElementById("sb-settings-online");
      const storageEl = document.getElementById("sb-settings-storage");
      const swAttemptedEl = document.getElementById("sb-settings-sw-register-attempted");
      const swErrorEl = document.getElementById("sb-settings-sw-register-error");
      const swScopeEl = document.getElementById("sb-settings-sw-scope");
      const swStateEl = document.getElementById("sb-settings-sw-state");
      const swControllerEl = document.getElementById("sb-settings-sw-controller");
      const swFetchEl = document.getElementById("sb-settings-sw-fetch");
      const maxAudioStatusEl = document.getElementById("sb-settings-max-audio-status");
      const maxAudioRouteEl = document.getElementById("sb-settings-max-audio-route");
      const maxAudioCaptureEl = document.getElementById("sb-settings-max-audio-capture");
      const maxAudioErrorEl = document.getElementById("sb-settings-max-audio-error");
      const runtimeWarningEl = document.getElementById("sb-settings-runtime-warning");
      const runtimeVersion =
        typeof window !== "undefined" &&
        typeof window.__SB_APP_VERSION === "string" &&
        window.__SB_APP_VERSION
          ? String(window.__SB_APP_VERSION)
          : "";
      let moduleVersion = "—";
      if (runtimeVersion) {
        try {
          const cv = encodeURIComponent(runtimeVersion);
          const constantsMod = await import(`./config/constants.js?v=${cv}`);
          moduleVersion =
            constantsMod && constantsMod.APP_VERSION_LABEL
              ? String(constantsMod.APP_VERSION_LABEL)
              : "—";
        } catch {
          moduleVersion = "—";
        }
      }
      if (appEl) appEl.textContent = runtimeVersion || "—";
      if (moduleEl) moduleEl.textContent = moduleVersion;
      if (swEl) {
        swEl.textContent =
          typeof window.__SB_SW_VERSION === "string" && window.__SB_SW_VERSION
            ? window.__SB_SW_VERSION
            : "—";
      }
      if (buildEl) {
        buildEl.textContent =
          typeof window !== "undefined" &&
          typeof window.__SB_BUILD_ID === "string" &&
          window.__SB_BUILD_ID
            ? window.__SB_BUILD_ID
            : "—";
      }
      if (swBuildEl) {
        swBuildEl.textContent =
          typeof window !== "undefined" &&
          typeof window.__SB_SW_BUILD_ID === "string" &&
          window.__SB_SW_BUILD_ID
            ? window.__SB_SW_BUILD_ID
            : "—";
      }
      if (channelEl) {
        channelEl.textContent =
          typeof window !== "undefined" &&
          typeof window.__SB_RELEASE_CHANNEL === "string" &&
          window.__SB_RELEASE_CHANNEL
            ? window.__SB_RELEASE_CHANNEL
            : "production";
      }
      if (coherenceEl) {
        const swVersion =
          typeof window !== "undefined" &&
          typeof window.__SB_SW_VERSION === "string"
            ? String(window.__SB_SW_VERSION)
            : "";
        const moduleOk =
          !runtimeVersion || moduleVersion === "—"
            ? false
            : runtimeVersion === moduleVersion;
        const swOk = !swVersion || !runtimeVersion || swVersion === runtimeVersion;
        coherenceEl.textContent = moduleOk && swOk ? "OK" : "DIVERGÊNCIA";
      }
      if (traceEntryEl) {
        traceEntryEl.textContent =
          typeof window !== "undefined" &&
          typeof window.__SB_TRACE_ENTRY === "string" &&
          window.__SB_TRACE_ENTRY
            ? window.__SB_TRACE_ENTRY
            : "—";
      }
      if (traceAuthEl) {
        traceAuthEl.textContent =
          typeof window !== "undefined" &&
          typeof window.__SB_TRACE_AUTH_GATE === "string" &&
          window.__SB_TRACE_AUTH_GATE
            ? window.__SB_TRACE_AUTH_GATE
            : "—";
      }
      if (traceLoaderEl) {
        traceLoaderEl.textContent =
          typeof window !== "undefined" &&
          typeof window.__SB_TRACE_APP_MAIN_LOADER === "string" &&
          window.__SB_TRACE_APP_MAIN_LOADER
            ? window.__SB_TRACE_APP_MAIN_LOADER
            : "—";
      }
      if (traceMainEl) {
        traceMainEl.textContent =
          typeof window !== "undefined" &&
          typeof window.__SB_TRACE_APP_MAIN === "string" &&
          window.__SB_TRACE_APP_MAIN
            ? window.__SB_TRACE_APP_MAIN
            : "—";
      }
      if (traceConstantsEl) {
        traceConstantsEl.textContent =
          typeof window !== "undefined" &&
          typeof window.__SB_TRACE_CONSTANTS === "string" &&
          window.__SB_TRACE_CONSTANTS
            ? window.__SB_TRACE_CONSTANTS
            : "—";
      }
      if (quintaEl) {
        quintaEl.textContent =
          typeof window !== "undefined" &&
          typeof window.__SB_PEEK_QUINTA_TOKEN === "string" &&
          window.__SB_PEEK_QUINTA_TOKEN
            ? window.__SB_PEEK_QUINTA_TOKEN
            : "—";
      }
      let tier = "—";
      if (typeof window.getSwitchbladeLicenseTier === "function") {
        try {
          tier = String(window.getSwitchbladeLicenseTier());
        } catch {
          tier = "—";
        }
      }
      if (tierEl) tierEl.textContent = tier;
      if (devModeEl) {
        devModeEl.textContent = !isDevModeUnlocked()
          ? "Bloqueado"
          : isDevModeActive()
            ? "Ativo"
            : "Desbloqueado (inativo)";
      }
      let entList = [];
      if (typeof window.getSwitchbladeLicenseEntitlements === "function") {
        try {
          const a = window.getSwitchbladeLicenseEntitlements();
          entList = Array.isArray(a) ? a.map(String) : [];
        } catch {
          entList = [];
        }
      }
      if (entsEl) {
        entsEl.textContent =
          entList.length > 0 ? entList.join(", ") : "(nenhum)";
      }
      if (packsEl) {
        if (tier === "legacy") {
          packsEl.textContent = "Todos os pacotes (acesso antigo)";
        } else if (tier === "feature") {
          packsEl.textContent =
            entList.length > 0 ? entList.join(", ") : "(apenas chave principal)";
        } else if (tier === "none" || tier === "unknown") {
          packsEl.textContent = "—";
        } else {
          packsEl.textContent = entList.length ? entList.join(", ") : "—";
        }
      }
      if (onlineEl) {
        onlineEl.textContent = navigator.onLine ? "Online" : "Offline";
      }
      if (storageEl) {
        storageEl.textContent = "…";
        try {
          if (navigator.storage && navigator.storage.estimate) {
            const est = await navigator.storage.estimate();
            const u = est.usage != null ? (est.usage / 1048576).toFixed(1) : "?";
            const q =
              est.quota != null ? (est.quota / 1073741824).toFixed(1) : "?";
            storageEl.textContent = `${u} MB / ${q} GB`;
          } else {
            storageEl.textContent = "Não disponível";
          }
        } catch {
          storageEl.textContent = "Indisponível";
        }
      }
      const swDiag =
        typeof window !== "undefined" &&
        window.__SB_SW_DIAG &&
        typeof window.__SB_SW_DIAG === "object"
          ? window.__SB_SW_DIAG
          : {};
      if (swAttemptedEl) {
        swAttemptedEl.textContent = swDiag.attempted ? "Sim" : "Não";
      }
      if (swErrorEl) {
        swErrorEl.textContent =
          typeof swDiag.registerError === "string" && swDiag.registerError
            ? swDiag.registerError
            : "—";
      }
      if (swScopeEl) {
        swScopeEl.textContent =
          typeof swDiag.scope === "string" && swDiag.scope ? swDiag.scope : "—";
      }
      if (swStateEl) {
        swStateEl.textContent =
          typeof swDiag.registrationState === "string" &&
          swDiag.registrationState
            ? swDiag.registrationState
            : "—";
      }
      if (swControllerEl) {
        swControllerEl.textContent = swDiag.hasController ? "Sim" : "Não";
      }
      if (swFetchEl) {
        swFetchEl.textContent =
          typeof swDiag.scriptFetchSummary === "string" &&
          swDiag.scriptFetchSummary
            ? swDiag.scriptFetchSummary
            : "—";
      }
      const maxAudioDiag =
        appState && appState.maxAudioDiag && typeof appState.maxAudioDiag === "object"
          ? appState.maxAudioDiag
          : null;
      if (maxAudioStatusEl) {
        maxAudioStatusEl.textContent = maxAudioDiag
          ? String(maxAudioDiag.status || "—")
          : "—";
      }
      if (maxAudioRouteEl) {
        maxAudioRouteEl.textContent = maxAudioDiag
          ? String(maxAudioDiag.route || "—")
          : "—";
      }
      if (maxAudioCaptureEl) {
        if (maxAudioDiag) {
          const cc = Number(maxAudioDiag.chunkCount || 0);
          const ne = Number(maxAudioDiag.nonEmptyChunks || 0);
          const tb = Number(maxAudioDiag.totalBytes || 0);
          const dur = String(maxAudioDiag.decodedDurationSec || "—");
          const mime = String(maxAudioDiag.recorderMime || "—");
          const ctxState = String(maxAudioDiag.contextState || "—");
          maxAudioCaptureEl.textContent =
            `mime=${mime}; chunks=${cc}/${ne}; bytes=${tb}; dur=${dur}; ctx=${ctxState}`;
        } else {
          maxAudioCaptureEl.textContent = "—";
        }
      }
      if (maxAudioErrorEl) {
        maxAudioErrorEl.textContent = maxAudioDiag
          ? String(maxAudioDiag.lastError || "—")
          : "—";
      }
      if (runtimeWarningEl) {
        const isBlank = (v) => {
          const s = String(v == null ? "" : v).trim();
          return !s || s === "—" || s === "-";
        };
        const swVersionBlank = isBlank(swEl ? swEl.textContent : "");
        const swAttemptBlank = isBlank(
          swAttemptedEl ? swAttemptedEl.textContent : "",
        );
        const swScopeBlank = isBlank(swScopeEl ? swScopeEl.textContent : "");
        const swFetchBlank = isBlank(swFetchEl ? swFetchEl.textContent : "");
        const shouldWarn =
          !isBlank(runtimeVersion) &&
          swVersionBlank &&
          swAttemptBlank &&
          swScopeBlank &&
          swFetchBlank;
        runtimeWarningEl.hidden = !shouldWarn;
      }
    }

    const OFFLINE_READY_FALLBACK_URLS = [
      "./index.html",
      "./js/bootstrap/app-shell-loader.js",
      "./js/app-main.js",
    ];

    function isOfflineBootBinaryAsset(url) {
      return /\.(webp|png|jpe?g|gif|ico|bmp|avif|ttf|woff2?|tar\.gz)$/i.test(
        String(url || ""),
      );
    }

    async function loadOfflineBootPrecacheUrls() {
      try {
        const v = encodeURIComponent(
          resolveOfflineCacheVersion() || APP_VERSION_LABEL || "dev",
        );
        const mod = await import(`./pwa/offline-boot-manifest.js?v=${v}`);
        if (mod && Array.isArray(mod.OFFLINE_BOOT_PRECACHE_URLS)) {
          return mod.OFFLINE_BOOT_PRECACHE_URLS.filter(
            (u) => !isOfflineBootBinaryAsset(u),
          );
        }
      } catch {
        /* ignore */
      }
      return OFFLINE_READY_FALLBACK_URLS.slice();
    }

    function resolveOfflineCacheVersion() {
      if (
        typeof window !== "undefined" &&
        typeof window.__SB_APP_VERSION === "string" &&
        window.__SB_APP_VERSION
      ) {
        return String(window.__SB_APP_VERSION);
      }
      if (
        typeof window !== "undefined" &&
        typeof window.__SB_SW_VERSION === "string" &&
        window.__SB_SW_VERSION
      ) {
        return String(window.__SB_SW_VERSION);
      }
      return "";
    }

    function isCoreElementsPackCachedForSw() {
      try {
        const swVersion = resolveOfflineCacheVersion();
        if (!swVersion) return false;
        const raw = Storage.getItem(STORAGE_KEYS.PACK_CACHE_STATE);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        const rec = parsed && parsed["core-elements"];
        return !!(rec && rec.version && String(rec.version) === String(swVersion));
      } catch {
        return false;
      }
    }

    function cacheKeyWithoutSearch(reqUrl) {
      try {
        const u = new URL(reqUrl, window.location.href);
        return u.origin + u.pathname;
      } catch {
        return null;
      }
    }

    async function isOfflineAssetCached(url) {
      if (typeof caches === "undefined" || typeof caches.match !== "function")
        return false;
      try {
        const full = new URL(url, window.location.href).toString();
        const req = new Request(full);
        const cacheNames = await caches.keys();
        for (const cacheName of cacheNames) {
          if (!/^switchblade-v/i.test(String(cacheName))) continue;
          const cache = await caches.open(cacheName);
          const hit = await cache.match(req, { ignoreSearch: true });
          if (hit) return true;
        }
        const globalHit = await caches.match(req, { ignoreSearch: true });
        if (globalHit) return true;
        const pathname = new URL(full).pathname;
        const noSearch = cacheKeyWithoutSearch(full);
        if (noSearch) {
          const pathHit = await caches.match(noSearch);
          if (pathHit) return true;
        }
        for (const cacheName of cacheNames) {
          if (!/^switchblade-v/i.test(String(cacheName))) continue;
          const cache = await caches.open(cacheName);
          const keys = await cache.keys();
          for (const cachedReq of keys) {
            try {
              if (new URL(cachedReq.url).pathname === pathname) return true;
            } catch {
              /* ignore */
            }
          }
        }
      } catch {
        return false;
      }
      return false;
    }

    function isRuntimeOfflineBootProven() {
      try {
        return (
          typeof navigator !== "undefined" &&
          navigator.onLine === false &&
          !!document
            .getElementById("main-app-content")
            ?.classList.contains("authorized")
        );
      } catch {
        return false;
      }
    }

    function isAssetsPackCachedForSw() {
      try {
        const swVersion = resolveOfflineCacheVersion();
        if (!swVersion) return false;
        const raw = Storage.getItem(STORAGE_KEYS.PACK_CACHE_STATE);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        const rec = parsed && parsed["core-elements-assets"];
        return !!(rec && rec.version && String(rec.version) === String(swVersion));
      } catch {
        return false;
      }
    }

    async function runOfflineBootDrill() {
      try {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          return { ok: true, skipped: "offline" };
        }
        if (isRuntimeOfflineBootProven()) return { ok: true, skipped: "proven" };
        // App is already running — full cache check is enough; never re-import app-main here.
        if (
          typeof window !== "undefined" &&
          (window.__SB_TRACE_APP_MAIN_LOADER ||
            (typeof document !== "undefined" &&
              document.getElementById("main-app-content")?.classList.contains(
                "authorized",
              )))
        ) {
          return { ok: true, skipped: "session-active" };
        }
        const rawV =
          resolveOfflineCacheVersion() || APP_VERSION_LABEL || "dev";
        const v = encodeURIComponent(rawV);
        try {
          sessionStorage.setItem("sb_offline_boot_drill", "1");
          const themeMod = await import(`../themes/theme-registry.js?v=${v}`);
          if (typeof themeMod.ensureThemeRegistryLoaded !== "function") {
            return { ok: false, reason: "theme-registry unavailable" };
          }
          await themeMod.ensureThemeRegistryLoaded(rawV);
          return { ok: true };
        } finally {
          try {
            sessionStorage.removeItem("sb_offline_boot_drill");
          } catch {
            /* ignore */
          }
        }
      } catch (err) {
        const reason =
          err && err.message ? String(err.message) : String(err || "falha no teste de inicialização");
        return { ok: false, reason };
      }
    }

    async function evaluateOfflineReadyState(options = {}) {
      const bootPackOk =
        !!(options && options.bootPackOk) || isCoreElementsPackCachedForSw();
      const swSupported =
        typeof navigator !== "undefined" && "serviceWorker" in navigator;
      const swControlled = !!(
        swSupported &&
        navigator.serviceWorker &&
        navigator.serviceWorker.controller
      );
      const cacheSupported =
        typeof caches !== "undefined" && typeof caches.match === "function";
      const requiredUrls = await loadOfflineBootPrecacheUrls();
      const checks = await Promise.all(
        requiredUrls.map((u) => isOfflineAssetCached(u)),
      );
      const missing = requiredUrls.filter((_, i) => !checks[i]);
      const runtimeOfflineReady = isRuntimeOfflineBootProven();
      const packsOk =
        bootPackOk || runtimeOfflineReady || missing.length === 0;
      const ready =
        swControlled &&
        cacheSupported &&
        missing.length === 0 &&
        (runtimeOfflineReady || bootPackOk);
      const assetsPackOk = isAssetsPackCachedForSw();
      return {
        ready,
        swControlled,
        cacheSupported,
        missing,
        packsOk,
        bootPackOk,
        runtimeOfflineReady,
        assetsPackOk,
      };
    }

    async function refreshOfflineReadyStatus() {
      const dotEl = document.getElementById("offline-ready-indicator-dot");
      const labelEl = document.getElementById("offline-ready-indicator-label");
      const lineEl = document.getElementById("offline-ready-status-line");
      const guidanceEl = document.getElementById("offline-ready-guidance-text");
      const progressWrap = document.getElementById("offline-ready-progress-wrap");
      const progressBar = document.getElementById("offline-ready-progress-bar");
      const progressLabel = document.getElementById("offline-ready-progress-label");
      if (!dotEl && !labelEl && !lineEl && !guidanceEl) return;

      let packProgressHandler = null;

      const setProgress = (visible, pct, text) => {
        if (progressWrap) progressWrap.hidden = !visible;
        if (progressBar && typeof pct === "number") {
          progressBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
        }
        if (progressLabel && text) progressLabel.textContent = text;
      };

      const clearPackProgressHandler = () => {
        if (packProgressHandler) {
          window.removeEventListener(
            "switchblade-pack-progress",
            packProgressHandler,
          );
          packProgressHandler = null;
        }
      };

      const setUI = (dot, color, label, line, guidance) => {
        if (dotEl) {
          dotEl.textContent = dot;
          dotEl.style.color = color;
          dotEl.style.marginRight = "8px";
          dotEl.style.fontSize = "14px";
          dotEl.style.verticalAlign = "middle";
        }
        if (labelEl) labelEl.textContent = label;
        if (lineEl) lineEl.textContent = line;
        if (guidanceEl) guidanceEl.textContent = guidance;
      };

      setUI(
        "●",
        "#f39c12",
        "USO OFFLINE EM VERIFICAÇÃO…",
        "Verificando a instalação…",
        "Verificando a instalação, aguarde…",
      );
      setProgress(false, 0, "");
      let bootPackOk = isCoreElementsPackCachedForSw();
      try {
        if (
          typeof navigator !== "undefined" &&
          navigator.onLine !== false &&
          typeof window.ensureSwitchbladeBootPackOnce === "function"
        ) {
          setUI(
            "●",
            "#f39c12",
            "USO OFFLINE, BAIXANDO…",
            "Salvando arquivos essenciais neste dispositivo…",
            "A instalação offline costuma levar menos de um minuto, as imagens dos temas continuam baixando em segundo plano",
          );
          setProgress(true, 0, "Iniciando instalação offline…");

          packProgressHandler = (event) => {
            const d = event && event.detail ? event.detail : {};
            const packId = String(d.packId || "files");
            if (d.phase === "pack-start") {
              const packNum = d.packIndex || 1;
              const packTotal = d.packTotal || 1;
              setProgress(
                true,
                0,
                `Pacote ${packNum} of ${packTotal}: ${packId}…`,
              );
              return;
            }
            const total = Number(d.total) || 0;
            const done = Number(d.done) || 0;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const currentUrl = String(d.currentUrl || "").replace(/^\.\//, "");
            const now = Date.now();
            if (!packProgressHandler._lastAt) {
              packProgressHandler._lastAt = now;
              packProgressHandler._lastDone = done;
            } else if (done !== packProgressHandler._lastDone) {
              packProgressHandler._lastAt = now;
              packProgressHandler._lastDone = done;
            }
            const stalledMs = now - (packProgressHandler._lastAt || now);
            const stallNote =
              stalledMs >= 30000 && total > 0 && done < total
                ? " em andamento (conexão lenta)"
                : "";
            setProgress(
              true,
              pct,
              total > 0
                ? `${packId}: ${done} / ${total} arquivos (${pct}%)${currentUrl ? ` — ${currentUrl.split("/").pop()}` : ""}${stallNote}`
                : `Baixando ${packId}…`,
            );
          };
          window.addEventListener(
            "switchblade-pack-progress",
            packProgressHandler,
          );

          const bootResult = await window.ensureSwitchbladeBootPackOnce({
            force: false,
          });
          bootPackOk = !!(bootResult && bootResult.ok);
          clearPackProgressHandler();
          setProgress(false, bootPackOk ? 100 : 0, "");

          if (typeof window.ensureSwitchbladeOfflinePacksOnce === "function") {
            void window.ensureSwitchbladeOfflinePacksOnce({
              force: false,
              waitForBoot: false,
            });
          }
        }
        const status = await evaluateOfflineReadyState({ bootPackOk });
        let ready = status.ready;
        let drillReason = "";
        if (
          ready &&
          !status.runtimeOfflineReady &&
          typeof navigator !== "undefined" &&
          navigator.onLine !== false &&
          status.missing.length === 0
        ) {
          setUI(
            "●",
            "#f39c12",
            "USO OFFLINE, VERIFICANDO…",
            "Verificando a inicialização offline neste aparelho…",
            "Testando se os arquivos salvos permitem abrir o app offline…",
          );
          const drill = await runOfflineBootDrill();
          if (!drill.ok) {
            ready = false;
            drillReason = drill.reason || "falha no teste de inicialização";
          }
        }
        if (ready) {
          const assetsNote = status.assetsPackOk
            ? "As imagens dos temas já estão neste dispositivo"
            : "As imagens são salvas separadamente quando há conexão, alguns temas podem aparecer sem imagens até o download terminar";
          setUI(
            "✓",
            "#27ae60",
            "PRONTO PARA USO OFFLINE",
            status.runtimeOfflineReady
              ? "O Switchblade já está funcionando offline neste aparelho"
              : "Arquivos essenciais salvos e service worker ativo",
            status.runtimeOfflineReady
              ? `${assetsNote} A inicialização no modo avião está funcionando`
              : `O Switchblade está pronto para uso offline. ${assetsNote}`,
          );
        } else if (status.runtimeOfflineReady) {
          setUI(
            "✓",
            "#27ae60",
            "PRONTO PARA USO OFFLINE",
            "O Switchblade já está funcionando offline neste aparelho",
            "O app funciona no modo avião, mas algumas imagens ainda podem precisar de uma conexão para serem salvas",
          );
        } else {
          const missingPreview = status.missing
            .slice(0, 6)
            .map((p) => p.replace(/^\.\//, ""))
            .join(", ");
          const reason = drillReason
            ? `Falha no teste de inicialização (${drillReason}). Mantenha a conexão e reabra esta tela`
            : !status.swControlled
            ? "O service worker ainda não está ativo, abra o app com internet e recarregue"
            : !status.cacheSupported
              ? "Este dispositivo ou navegador não permite salvar o cache"
              : status.missing.length > 0
                ? `Faltam ${status.missing.length} arquivo(s) no cache${missingPreview ? `: ${missingPreview}${status.missing.length > 6 ? "…" : ""}` : ""}. Stay online and wait for the install to finish.`
                : !bootPackOk && !status.packsOk
                  ? "Instalação offline incompleta, mantenha a conexão e tente novamente"
                  : "Falha na verificação offline, conecte-se e tente novamente";
          setUI(
            "✕",
            "#e74c3c",
            "USO OFFLINE INDISPONÍVEL",
            reason,
            "Conecte-se, toque em Verificar atualizações e aguarde a confirmação de uso offline antes de testar o modo avião",
          );
        }
      } catch {
        clearPackProgressHandler();
        setProgress(false, 0, "");
        setUI(
          "✕",
          "#e74c3c",
          "USO OFFLINE NÃO VERIFICADO",
          "Não foi possível verificar o uso offline neste aparelho agora",
          "Conecte-se, toque em Verificar atualizações e verifique novamente a disponibilidade offline",
        );
      } finally {
        clearPackProgressHandler();
      }
    }

    window.refreshOfflineReadyStatus = refreshOfflineReadyStatus;

    let _didInitialBootToGrid = !1;
    let settingsHelpReturnModalId = "settings-modal";
    const FIRST_OPEN_SWIPE_HINT_KEY =
      Storage.STORAGE_KEYS?.FIRST_OPEN_SWIPE_HINT_SEEN ||
      "fp_first_open_swipe_hint_seen";
    let _firstOpenSwipeHintVisible = !1;
    function bootToGridViewOnce() {
      if (_didInitialBootToGrid) return;
      _didInitialBootToGrid = !0;
      try {
        [
          "settings-modal",
          "logic-modal",
          "customization-modal",
          "peek-history-modal",
          "module-selector-modal",
          "mode-selector-modal",
          "user-memdeck-editor-modal",
          "user-photos-editor-modal",
          "booktest-editor-modal",
          "credits-modal",
          "instructions-modal",
          "mode-instructions-modal",
          "reorder-modal",
          "btn-config-modal",
          "custom-modal",
          "backup-modal",
          "force-item-modal",
          "tilt-cards-picker-overlay",
          "addon-purchase-modal",
          "unlock-code-modal",
          "dev-mode-modal",
          "settings-help-modal",
          "diagnostics-modal",
        ].forEach((id) => {
          let el = document.getElementById(id);
          if (el) el.style.display = "none";
        });
        let ls = document.getElementById("faux-lockscreen");
        if (ls) {
          ls.classList.remove("active", "exiting", "auto-dim");
          ls.setAttribute("aria-hidden", "true");
        }
      } catch {
        /* ignore */
      }
    }

    function hasSeenFirstOpenSwipeHint() {
      try {
        return Storage.getItem(FIRST_OPEN_SWIPE_HINT_KEY) === "true";
      } catch {
        return !1;
      }
    }

    function markFirstOpenSwipeHintSeen() {
      try {
        Storage.setItem(FIRST_OPEN_SWIPE_HINT_KEY, "true");
      } catch {
        /* ignore */
      }
    }

    function hideFirstOpenSwipeHint(persistSeen = !1) {
      let hint = document.getElementById("first-open-swipe-hint");
      if (!hint) return;
      if (persistSeen) markFirstOpenSwipeHintSeen();
      hint.classList.remove("show");
      hint.setAttribute("aria-hidden", "true");
      _firstOpenSwipeHintVisible = !1;
      setTimeout(() => {
        if (!_firstOpenSwipeHintVisible) hint.style.display = "none";
      }, 180);
    }

    function showFirstOpenSwipeHint() {
      let hint = document.getElementById("first-open-swipe-hint");
      if (!hint || _firstOpenSwipeHintVisible) return;
      hint.style.display = "flex";
      hint.setAttribute("aria-hidden", "false");
      requestAnimationFrame(() => {
        hint.classList.add("show");
      });
      _firstOpenSwipeHintVisible = !0;
    }

    function maybeShowFirstOpenSwipeHint() {
      if (hasSeenFirstOpenSwipeHint()) return;
      let shell = document.getElementById("main-app-content");
      if (!shell || !shell.classList.contains("authorized")) return;
      showFirstOpenSwipeHint();
    }

    function bindFirstOpenSwipeHint() {
      let hint = document.getElementById("first-open-swipe-hint");
      let dismissBtn = document.getElementById("first-open-swipe-hint-close");
      if (!hint || !dismissBtn || hint.dataset.bound === "1") return;
      hint.dataset.bound = "1";
      dismissBtn.addEventListener("click", () => {
        hideFirstOpenSwipeHint(!0);
      });
      let swipeStartX = null;
      let swipeStartY = null;
      hint.addEventListener(
        "touchstart",
        (e) => {
          if (!_firstOpenSwipeHintVisible || e.touches.length > 1) {
            swipeStartX = null;
            swipeStartY = null;
            return;
          }
          let touch = e.changedTouches[0];
          if (!touch) return;
          swipeStartX = touch.screenX;
          swipeStartY = touch.screenY;
        },
        { passive: !0 },
      );
      hint.addEventListener(
        "touchend",
        (e) => {
          if (!_firstOpenSwipeHintVisible || swipeStartX == null || swipeStartY == null)
            return;
          let touch = e.changedTouches[0];
          if (!touch) return;
          let dx = touch.screenX - swipeStartX;
          let dy = touch.screenY - swipeStartY;
          swipeStartX = null;
          swipeStartY = null;
          if (Math.abs(dy) > Math.abs(dx) * 1.25 && dy < -50) {
            hideFirstOpenSwipeHint(!0);
            recoverSwitchbladePresentation("first-open-settings-swipe");
            pe();
          }
        },
        { passive: !0 },
      );
    }
    bindFirstOpenSwipeHint();

    let fastBootGridAuthPending = false;
    window.addEventListener("switchblade-auth-refresh", () => {
      const wasFastBoot = fastBootGridAuthPending;
      fastBootGridAuthPending = false;
      const beforeTheme = appState.currentMode;
      const beforeOp = appState.operationalMode;
      try {
        clampLicenseStateAfterAuth();
      } catch (err) {
        console.warn("[Switchblade] license clamp", err);
      }
      try {
        // Refresh theme tiles without forcing the theme picker open on startup.
        zt(!1);
        // Refresh mode tiles without forcing the mode picker open on startup.
        jt(!1);
        rebuildHiddenOpModeSelect();
        // Boot owns the first render after IDB load; an early renderGrid here can
        // open getUserMedia while fp_current_mode is still "camera" from storage.
        const skipFastBootRedraw = wasFastBoot && beforeTheme === appState.currentMode &&
          beforeOp === appState.operationalMode && instantGridEligible() &&
          !!document.querySelector("#grid-container .box");
        if (!window.__sbBootRenderDone || skipFastBootRedraw) {
          if (appState.currentMode !== "camera") {
            clearCameraOperationalChrome();
          } else {
            _cameraLiveUserArmed = !1;
            xStopGridCameraStream();
          }
          bootToGridViewOnce();
          maybeShowFirstOpenSwipeHint();
          return;
        }
        K();
        xSyncCameraViewModeFromData();
        if (appState.currentMode !== "camera") {
          clearCameraOperationalChrome();
        } else {
          _cameraLiveUserArmed = !1;
          xStopGridCameraStream();
        }
        renderGrid();
        // Startup UX: always land on the main grid, not a modal/picker.
        bootToGridViewOnce();
        maybeShowFirstOpenSwipeHint();
      } catch (err) {
        console.warn("[Switchblade] license UI refresh", err);
      }
    });

    window.addEventListener("switchblade-tilt-session-changed", () => {
      try {
        refreshPeekHistoryTiltUi();
        void refreshSwitchbladeSettingsInfo();
      } catch (err) {
        console.warn("[Switchblade] TILT session UI", err);
      }
    });

    try {
      if (typeof window.syncSwitchbladeDevModeFromStorage === "function") {
        window.syncSwitchbladeDevModeFromStorage();
      }
    } catch {
      /* ignore */
    }

    window.addEventListener("switchblade-dev-mode-changed", () => {
      stopTiltSession("dev-mode");
      if (!isOperationalModeEntitled("voxel")) {
        void loadVoxelSession().then((v) => v.leaveVoxelMode("dev-mode"));
      }
      void loadFmpSession().then((v) => {
        if (!isOperationalModeEntitled("fmp")) {
          v.leaveFmpMode("dev-mode");
        }
      });
      try {
        refreshDeveloperModePanel();
        refreshPeekHistoryTiltUi();
        clampSessionAfterDevModeChange();
      } catch (err) {
        console.warn("[Switchblade] dev mode clamp", err);
      }
      try {
        zt(!1);
        jt(!1);
        rebuildHiddenOpModeSelect();
      } catch (err) {
        console.warn("[Switchblade] dev mode UI refresh", err);
      }
      void refreshSwitchbladeSettingsInfo();
    });

    /**
     * Generates HTML for the tile icons to be used in grids.
     * Parses spritesheets or SVG items from module data.
     */
    function Wt(t) {
      let o = appState.DATA[t];
      if (o && o.perCellBlobs) {
        let u0 = o._objectUrls && o._objectUrls[0];
        return u0
          ? `<div style="width: 6vh; height: 6vh; background: #000; border: 1px solid #555; display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: 6px;"><img src="${u0}" alt="" style="width: 100%; height: 100%; object-fit: cover;" /></div>`
          : '<span style="font-size:5vh">\u{1F5BC}\uFE0F</span>';
      }
      if (o && (o.src || o.sources)) {
        let s = o.src,
          n = o.cols || 5,
          i = o.rows || 5;
        let bgColor = (t === "science" || t === "dead_or_alive" || t === "jngl") ? "#fff" : "#000";
        return (
          o.sources &&
          ((s = o.sources[0].src),
            (n = o.sources[0].cols),
            (i = o.sources[0].rows)),
          `<div style="width: 6vh; height: 6vh; background: ${bgColor}; border: 1px solid #555; display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: 6px;">
                            <img src="${AppConstants.TRANSPARENT_PXL}" style="width: 100%; height: auto; max-width: 100%; max-height: 100%; aspect-ratio: 1/1; object-fit: contain; background-image: url('${s}'); background-size: ${n * 100}% ${i * 100}%; background-position: 0% 0%; background-repeat: no-repeat;">
                        </div>`
        );
      }
      return t === "esp"
        ? appState.DATA.esp.items[4].svg
        : t === "cards"
          ? '<span style="color:#e74c3c; font-size:4.5vh;">A\u2665</span>'
          : t === "numbers"
            ? '<span style="font-size:4.5vh;">37</span>'
            : t === "colors"
              ? '<div style="width:4.5vh; height:4.5vh; border-radius:50%; background:#3498db; border:1px solid #555;"></div>'
              : t === "flags"
                ? `<span style="font-size:5vh">${appState.DATA.flags.items[9].appState}</span>`
                : t === "starsigns"
                  ? `<span style="font-size:5vh; color:#9b59b6">${appState.DATA.starsigns.items[4].appState}</span>`
                  : t === "runes"
                    ? `<span style="font-size:5vh; color:#e67e22">${appState.DATA.runes.items[0].appState}</span>`
                    : t === "chess"
                      ? `<span style="font-size:5vh; color:#fff">${appState.DATA.chess.items[4].appState}</span>`
                      : t === "emojis"
                        ? '<span style="font-size:5vh">\u{1F34E}</span>'
                        : t === "cities"
                          ? '<span style="font-size:4.5vh">\u{1F3D9}\uFE0F</span>'
                          : t === "names"
                            ? '<span style="font-size:4.5vh">\u{1F464}</span>'
                            : t === "celebs"
                              ? '<span style="font-size:4.5vh">\u{1F31F}</span>'
                              : t === "science"
                                ? '<span style="font-size:4.5vh">\u{1F52C}</span>'
                                : t === "jngl"
                                  ? '<span style="font-size:4.5vh; font-weight:800; color:#c9a227;">A</span>'
                                : t.startsWith("user")
                                  ? '<span style="font-size:4.5vh">\u{1F4DD}</span>'
                                  : "<span>?</span>";
    }
    appState.MODES_ORDER = [...AppConstants.DEFAULT_ORDER];
    appState.HIDDEN_THEMES = new Set();
    appState.USER_NAMES = {
      user1: "A escolha",
      user2: "Personalidade",
      user3: "Culinária",
      user_photos: "Minhas fotos",
      camera: "Câmera",
    };
    appState.DATA = JSON.parse(JSON.stringify(z));
    Object.assign(appState.DATA, {
      booktest_pages: {
        gridCols: 4,
        gridRows: 6,
        cols: 4,
        rows: 6,
        items: ["—"],
      },
      booktest_words: {
        gridCols: 3,
        gridRows: 6,
        cols: 3,
        rows: 6,
        items: ["—"],
      },
    });
    appState.btnConfig = { type: "text", value: "EMBARALHAR" };
    appState.shuffleTriggerCount = 4;
    appState.operationalMode = "full";
    appState.forceHasBeenUsed = !1;
    appState.forceAvailable = !0;
    const VALID_PEEK_SYSTEMS = new Set([
      "one_shot",
      "flip_flop",
      "foolproof",
      "radial",
      "peek_history_only",
    ]);
    function normalizePeekSystem(peekSystemValue) {
      const v = String(peekSystemValue || "").trim();
      return VALID_PEEK_SYSTEMS.has(v) ? v : "one_shot";
    }
    const VALID_PEEK_SHUFFLE_LIMITS = new Set([
      "unlimited",
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
    function normalizePeekShuffleLimit(limitValue) {
      const v = String(limitValue || "").trim();
      return VALID_PEEK_SHUFFLE_LIMITS.has(v) ? v : "unlimited";
    }
    function getPeekShuffleLimitCount() {
      if (normalizePeekShuffleLimit(appState.peekShuffleLimit) === "unlimited") {
        return null;
      }
      return parseInt(appState.peekShuffleLimit, 10);
    }
    function initPeekShuffleCountdownOnSelection() {
      appState.peekShufflesRemaining = getPeekShuffleLimitCount();
    }
    function setModuleLastPeek(mode, item) {
      const m = mode != null ? mode : appState.currentMode;
      const o = appState.MODULE_STATES[m];
      if (!o) return;
      o.lastPeek = item || null;
      if (item) { forgetInstantGrid(); initPeekShuffleCountdownOnSelection(); }
      else appState.peekShufflesRemaining = null;
    }
    const {
      clearGridTileSelectionHighlights,
      getGridTileSelectionClass,
      applyGridTileSelection,
      resetConsecutiveSameTileTaps,
      noteConsecutiveSameTileTap,
      applyQuadTapTargetedForce,
      peekTileTapPreamble,
      cardsClearPendingRankPrime,
      cardsPrimeRankFromDoubleTap,
      cardsHasPendingRankPrime,
      tryCardsRankSuitForcePriming,
    } = createGridTapContract({
      getAppState: () => appState,
      syncSelectedPeekUI: UG,
      vibrate,
      setModuleLastPeek,
      canonicalListForceValue,
      refreshForceZone: j,
      renderGrid,
      createGridItemObject,
    });
    void TILE_TAP_CONTRACT_REVISION;
    function consumePeekShuffleOnShuffle() {
      const o = appState.MODULE_STATES[appState.currentMode];
      if (!o || !o.lastPeek) return;
      const n = getPeekShuffleLimitCount();
      if (n == null) return;
      if (appState.peekShufflesRemaining == null) {
        appState.peekShufflesRemaining = n;
      }
      if (appState.peekShufflesRemaining <= 0) {
        o.lastPeek = null;
        appState.peekShufflesRemaining = null;
        return;
      }
      appState.peekShufflesRemaining--;
    }
    appState.peekSystem = "one_shot";
    appState.peekShuffleLimit = "unlimited";
    appState.peekShufflesRemaining = null;
    // Quinta logic: default to classic set size 5.
    appState.quintaSetSize = 5;
    appState.MODULE_STATES = {};
    function $t() {
      AppConstants.DEFAULT_ORDER.forEach((t) => {
        appState.MODULE_STATES[t] = {
          lastPeek: null,
          forceValue: AppConstants.BASE_DEFAULTS[t],
          defaultForce: AppConstants.BASE_DEFAULTS[t],
          forceSeqIndex: -1,
          forceSeqSig: null,
        };
      });
    }
    function ensureModuleState(themeId) {
      if (appState.MODULE_STATES[themeId]) return;
      let base = AppConstants.BASE_DEFAULTS[themeId];
      if (base == null) {
        let data = appState.DATA && appState.DATA[themeId];
        base = data && Array.isArray(data.items) && data.items.length ? data.items[0] : "—";
      }
      appState.MODULE_STATES[themeId] = {
        lastPeek: null,
        forceValue: base,
        defaultForce: base,
        forceSeqIndex: -1,
        forceSeqSig: null,
      };
    }
    $t();
    THEMES_HIDDEN_FROM_NAV.forEach((t) => {
      appState.MODULE_STATES[t] = {
        lastPeek: null,
        forceValue: AppConstants.BASE_DEFAULTS[t],
        defaultForce: AppConstants.BASE_DEFAULTS[t],
        forceSeqIndex: -1,
        forceSeqSig: null,
      };
    });
    appState.MODULE_STATES.booktest_pages = {
      lastPeek: null,
      forceValue: "—",
      defaultForce: "—",
      forceSeqIndex: -1,
      forceSeqSig: null,
    };
    appState.MODULE_STATES.booktest_words = {
      lastPeek: null,
      forceValue: "—",
      defaultForce: "—",
      forceSeqIndex: -1,
      forceSeqSig: null,
    };
    function loadHiddenThemesFromStorage() {
      let raw = Storage.getItem(USER_HIDDEN_THEMES_KEY);
      let nextHidden = new Set();
      if (raw)
        try {
          let parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach((themeId) => {
              let id = String(themeId || "").trim();
              if (id && !THEMES_HIDDEN_FROM_NAV.includes(id)) nextHidden.add(id);
            });
          }
        } catch {
          /* ignore malformed hidden-theme storage */
        }
      appState.HIDDEN_THEMES = nextHidden;
      return appState.HIDDEN_THEMES;
    }
    function saveHiddenThemesToStorage() {
      Storage.setItem(
        USER_HIDDEN_THEMES_KEY,
        JSON.stringify(Array.from(appState.HIDDEN_THEMES || [])),
      );
    }
    function isUserHiddenTheme(themeId) {
      let id = String(themeId || "");
      return !!(appState.HIDDEN_THEMES && appState.HIDDEN_THEMES.has(id));
    }
    function isThemeHiddenFromSwipe(themeId) {
      let id = String(themeId || "");
      return THEMES_HIDDEN_FROM_NAV.includes(id) || isUserHiddenTheme(id);
    }
    function ensureCurrentThemeCanBeSwiped() {
      if (canThemeBeSwipedTo(appState.currentMode)) return !0;
      const prevTheme = appState.currentMode;
      let order = appState.MODES_ORDER || [];
      let len = order.length;
      if (!len) return !1;
      let start = appState.currentModeIndex;
      if (!Number.isInteger(start) || start < 0 || start >= len) {
        start = order.indexOf(appState.currentMode);
      }
      if (start < 0) start = 0;
      for (let step = 1; step <= len; step++) {
        let idx = (start + step) % len;
        let candidate = order[idx];
        if (canThemeBeSwipedTo(candidate)) {
          appState.currentMode = candidate;
          appState.currentModeIndex = idx;
          Storage.setItem("fp_current_mode", candidate);
          Storage.setItem("fp_current_module", candidate);
          let ms = document.getElementById("mode-select");
          if (ms) ms.value = candidate;
          leaveCameraThemeIfNeeded(prevTheme);
          return !0;
        }
      }
      return !1;
    }

    /** Shared TILT entry/restore init (mode select, settings exit, cold boot). */
    function initTiltOperationalModeState(reason) {
      appState.tiltPrimed = false;
      loadTiltPrefsFromStorage();
      if (isTiltSessionActive()) stopTiltSession(reason || "mode-change");
      clearTiltTileLocks();
      clearTiltSelectionHighlight();
      ensureCurrentThemeCanBeSwiped();
    }

    function finalizeSettingsCloseToGrid() {
      if (appState.operationalMode === "tilt") {
        ensureCurrentThemeCanBeSwiped();
        refreshTiltUi();
      }
      renderGrid();
      if (appState.currentMode === "camera") {
        xArmCameraLivePreviewIfEligible();
      }
      if (appState.operationalMode === "tilt") {
        scheduleVerifyTiltSwipePresentation();
      }
    }

    function toggleModeHidden(themeId) {
      let id = String(themeId || "").trim();
      if (!id) return;
      if (!appState.HIDDEN_THEMES) appState.HIDDEN_THEMES = new Set();
      if (appState.HIDDEN_THEMES.has(id)) {
        appState.HIDDEN_THEMES.delete(id);
      } else {
        appState.HIDDEN_THEMES.add(id);
        let hasAtLeastOneSwipable = (appState.MODES_ORDER || []).some((modeId) =>
          canThemeBeSwipedTo(modeId),
        );
        if (!hasAtLeastOneSwipable) {
          appState.HIDDEN_THEMES.delete(id);
          alert("Deixe pelo menos um tema visível para navegar com o dedo");
          vibrate(80);
          return;
        }
      }
      if (!ensureCurrentThemeCanBeSwiped()) {
        appState.HIDDEN_THEMES.delete(id);
        alert("Deixe pelo menos um tema visível para navegar com o dedo");
        vibrate(80);
        return;
      }
      saveHiddenThemesToStorage();
      rebuildHiddenModeSelect();
      So();
      syncUIState();
      renderGrid();
    }
    function Jt() {
      loadHiddenThemesFromStorage();
      let t = Storage.getItem("fp_modes_order");
      if (t)
        try {
          let d = JSON.parse(t);
          (d = normalizeModesOrderForStorage(d),
            d.includes("runes") || d.splice(d.length - 4, 0, "runes"),
            d.includes("urban_shaman") || d.push("urban_shaman"),
            d.includes("cars") || d.push("cars"),
            d.includes("tactical") || d.push("tactical"),
            d.includes("jngl") || d.push("jngl"),
            d.includes("user_photos") || d.push("user_photos"),
            d.includes("camera") || d.push("camera"),
            (appState.MODES_ORDER = d),
            Storage.setItem(
              "fp_modes_order",
              JSON.stringify(appState.MODES_ORDER),
            ));
        } catch {
          appState.MODES_ORDER = [...AppConstants.DEFAULT_ORDER];
        }
      let o = Storage.getItem("fp_user_names");
      if (o)
        try {
          appState.USER_NAMES = JSON.parse(o);
          for (const [id, original] of Object.entries({user1:"The Choice", user2:"Personality", user3:"Cuisine", user_photos:"My photos", camera:"Camera"})) {
            if (appState.USER_NAMES[id] === original) appState.USER_NAMES[id] = themePt(id);
          }
        } catch { }
      if (!appState.USER_NAMES.user_photos)
        appState.USER_NAMES.user_photos = "Minhas fotos";
      if (appState.USER_NAMES.camera == null)
        appState.USER_NAMES.camera = "Câmera";
      let s = Storage.getItem("fp_shuffle_count");
      if (s)
        try {
          appState.shuffleTriggerCount = parseInt(s);
        } catch { }
      let n = Storage.getItem("fp_btn_config");
      if (n)
        try {
          appState.btnConfig = JSON.parse(n);
        } catch { }
      let i = Storage.getItem("fp_operational_mode");
      if (i === "user_photos" || i === "camera") {
        appState.operationalMode = "full";
        try {
          Storage.setItem("fp_operational_mode", "full");
        } catch {
          /* ignore */
        }
      } else if (i) {
        appState.operationalMode =
          isOperationalModeHiddenByDevGate(i) || !isOperationalModeEntitled(i) ? "full" : i;
      }
      let r = Storage.getItem("fp_animation_enabled");
      if (r != null) {
        try {
          appState.isAnimationEnabled = JSON.parse(r);
        } catch { }
      } else {
        // Default ON + persist so it survives reloads even if user never opens settings.
        appState.isAnimationEnabled = true;
        try {
          Storage.setItem("fp_animation_enabled", "true");
        } catch {
          /* ignore */
        }
      }
      let f = Storage.getItem("fp_stealth_force");
      if (f)
        try {
          appState.isStealthForce = JSON.parse(f);
        } catch { }
      let a = Storage.getItem("fp_peek_system");
      (a && (appState.peekSystem = normalizePeekSystem(a)),
        (() => {
          const lim = Storage.getItem(STORAGE_KEYS.PEEK_SHUFFLE_LIMIT);
          if (lim) appState.peekShuffleLimit = normalizePeekShuffleLimit(lim);
        })(),
        ["user1", "user2", "user3"].forEach((d) => {
          let h = Storage.getItem(`fp_${d}_list`);
          if (h)
            try {
              let l = JSON.parse(h);
              appState.DATA[d] &&
                ((appState.DATA[d].items = l),
                  l.length > 0 && (appState.MODULE_STATES[d].forceValue = l[0]));
            } catch { }
        }));
      let u = Storage.getItem("fp_module_forces");
      if (u)
        try {
          let d = JSON.parse(u);
          Object.keys(d).forEach((h) => {
            appState.MODULE_STATES[h] &&
              ((appState.MODULE_STATES[h].defaultForce = d[h]),
                (appState.MODULE_STATES[h].forceSeqIndex = -1),
                (appState.MODULE_STATES[h].forceSeqSig = null),
                d[h] && d[h].includes(",")
                  ? ((appState.MODULE_STATES[h].forceValue = canonicalListForceValue(
                      h,
                      d[h].split(",")[0].trim(),
                    )),
                    (appState.MODULE_STATES[h].forceSeqIndex = 0),
                    (appState.MODULE_STATES[h].forceSeqSig = d[h]
                      .split(",")
                      .map((x) => x.trim())
                      .join("\n")))
                  : (appState.MODULE_STATES[h].forceValue = canonicalListForceValue(
                      h,
                      d[h],
                    )));
          });
        } catch { }
      let storedMode = Storage.getItem("fp_current_mode");
      if (storedMode) {
        appState.currentMode = migrateStoredThemeId(storedMode);
      }
      // Quinta set size (5/4/3/2) — defaults to 5.
      try {
        const qszRaw = Storage.getItem("fp_quinta_set_size");
        const qsz = qszRaw != null ? parseInt(qszRaw, 10) : 5;
        appState.quintaSetSize = [2, 3, 4, 5].includes(qsz) ? qsz : 5;
      } catch {
        appState.quintaSetSize = 5;
      }
      applyBooktestBooksToAppState(
        appState,
        loadBooktestStateFromStorage(),
      );
    }
    Jt();

    // Keep the Animations toggle in sync + persist immediately on change.
    try {
      const animToggle = document.getElementById("animation-toggle");
      if (animToggle) {
        animToggle.checked = !!appState.isAnimationEnabled;
        const onAnimToggle = () => {
          appState.isAnimationEnabled = !!animToggle.checked;
          Storage.setItem(
            "fp_animation_enabled",
            appState.isAnimationEnabled ? "true" : "false",
          );
        };
        // Some mobile browsers are flaky with `change` on custom-styled toggles; listen to both.
        animToggle.addEventListener("change", onAnimToggle);
        animToggle.addEventListener("input", onAnimToggle);
      }
    } catch {
      /* ignore */
    }
    try {
      const shakeToggle = document.getElementById("shake-shuffle-toggle");
      if (shakeToggle) {
        shakeToggle.checked = !!appState.isShakeShuffleEnabled;
        shakeToggle.addEventListener("change", async () => {
          if (!shakeToggle.checked) {
            appState.isShakeShuffleEnabled = !1;
            resetShakeShuffleDetectionState();
            Storage.setItem("fp_shake_shuffle", "false");
            return;
          }
          let granted = await requestShakeShufflePermissionFromGesture(shakeToggle);
          if (!granted) return;
          appState.isShakeShuffleEnabled = !0;
          resetShakeShuffleDetectionState();
          Storage.setItem("fp_shake_shuffle", "true");
          initializeShakeShuffleMotionListener();
          vibrate(30);
        });
      }
      if (appState.isShakeShuffleEnabled) {
        initializeShakeShuffleMotionListener();
      }
    } catch {
      /* ignore */
    }
    try {
      bindPeekHistoryTiltControls();
      _voxelConfigurePromise = bindVoxelSession();
      if (isOperationalModeEntitled("voxel")) {
        void loadVoxelSession().then((v) => v.precacheVoxelSpeechWhenEntitled());
      }
      rebuildHiddenOpModeSelect();
      if (appState.operationalMode === "voxel") {
        if (!isOperationalModeEntitled("voxel")) {
          vt("full");
        } else {
          ensureVoxelCompatibleThemeSync();
          void loadVoxelSession().then((v) => v.enterVoxelMode(appState));
        }
      }
      if (appState.operationalMode === "fmp") {
        if (!isOperationalModeEntitled("fmp")) {
          vt("full");
        } else {
          void loadFmpSession().then((v) => v.enterFmpMode(appState, renderGrid));
        }
      }
    } catch {
      /* ignore */
    }
    appState.currentMode = migrateStoredThemeId(appState.currentMode);
    if (appState.currentMode && appState.MODES_ORDER.includes(appState.currentMode)) {
      appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode);
    } else {
      appState.currentModeIndex = 0;
      appState.currentMode = appState.MODES_ORDER[appState.currentModeIndex];
    }
    ensureModuleState(appState.currentMode);
    ensureCurrentThemeCanBeSwiped();
    Storage.setItem("fp_current_mode", appState.currentMode);
    Storage.setItem("fp_current_module", appState.currentMode);
    appState.isForceMode = !1;
    appState.initialForceUsed = !1;
    appState.isQuintaMode = appState.operationalMode === "quinta";
    // Safeguard: Force the Numbers theme if Quinta mode is active
    if (appState.isQuintaMode && appState.currentMode !== "numbers") {
      appState.currentMode = "numbers";
      appState.currentModeIndex = appState.MODES_ORDER.indexOf("numbers");
    }
    appState.mnemonicaPendingTargetMode = null;
    appState.isMultiShuffleForceMode =
      appState.operationalMode === "multi_shuffle_force";
    appState.msfState = 0;
    appState.msfTarget = 0;
    appState.msfShuffles = 0;
    appState.isPateoManualMode = appState.operationalMode === "pateo_manual";
    appState.isPateoAutoMode = appState.operationalMode === "pateo_auto";
    appState.pateoAutoTurn = "user";
    appState.peekPosition = 1;
    cardsClearPendingRankPrime();
    appState.tileTapCount = 0;
    appState.lastTappedBox = null;
    appState.lastTappedTileKey = null;
    appState.consecutiveShuffleCount = 0;
    appState.btnFastTapCount = 0;
    appState.btnFastTapTimer = null;
    appState.editingUserMode = null;
    appState.quintaState = null;
    appState.swipeRevertData = null;
    appState.peekHistory = [];
    appState.peekHistoryOpenedFromSettings = !1;
    appState.prevTopIndices = [];
    appState.prevBottomIndices = [];
    appState.psychicItems = [];
    appState.psychicPhase = 0;
    appState.psychicThought = 8;
    appState.psychicPrediction = null;
    appState.psychicCorrectGuesses = 0;
    function ht() {
      if (appState.operationalMode === "voxel") return !1;
      if (appState.operationalMode === "wavelength") return !1;
      return appState.isPateoManualMode || appState.isPateoAutoMode
        ? !1
        : appState.operationalMode === "force_only"
          ? !appState.forceHasBeenUsed
          : appState.operationalMode === "force_random"
            ? appState.forceAvailable
            : isFullRangeFamilyMode()
              ? appState.isForceMode && !appState.forceHasBeenUsed
              : appState.isForceMode;
    }
    function Et(t) {
      return (
        z.chess.items.find(
          (s) => s.n.toLowerCase() === t.toLowerCase(),
        ) || z.chess.items[1]
      );
    }
    function vibrate(t) {
      appState.isVibrationEnabled && navigator.vibrate && navigator.vibrate(t);
    }
    function qt() {
      if (
        !confirm(
          "Restaurar os padrões apagará todas as listas personalizadas e os ajustes. Deseja continuar?",
        )
      )
        return;
      clearUserPhotosDatabase()
        .catch(() => {})
        .then(() => clearCameraDatabase().catch(() => {}))
        .then(() => {
          const devUnlock = Storage.getItem(STORAGE_KEYS.DEV_MODE_UNLOCKED);
          const devActive = Storage.getItem(STORAGE_KEYS.DEV_MODE_ACTIVE);
          localStorage.clear();
          if (devUnlock != null && devUnlock !== "") {
            Storage.setItem(STORAGE_KEYS.DEV_MODE_UNLOCKED, devUnlock);
          }
          if (devActive != null && devActive !== "") {
            Storage.setItem(STORAGE_KEYS.DEV_MODE_ACTIVE, devActive);
          }
          try {
            if (typeof window.syncSwitchbladeDevModeFromStorage === "function") {
              window.syncSwitchbladeDevModeFromStorage();
            }
          } catch {
            /* ignore */
          }
          location.reload();
        });
    }
    function Yt() {
      let t = {};
      for (let i = 0; i < localStorage.length; i++) {
        let r = localStorage.key(i);
        r.startsWith("fp_") && (t[r] = Storage.getItem(r));
      }
      let o = new Blob([JSON.stringify(t, null, 2)], {
        type: "application/json",
      }),
        s = URL.createObjectURL(o),
        n = document.createElement("a");
      ((n.href = s),
        (n.download = `switchblade_backup_${new Date().toISOString().slice(0, 10)}.json`),
        document.body.appendChild(n),
        n.click(),
        document.body.removeChild(n),
        URL.revokeObjectURL(s),
        vibrate([50, 100, 50]));
    }
    function Kt() {
      document.getElementById("import-input").click();
    }
    function Qt(t) {
      let o = t.target.files[0];
      if (!o) return;
      if (o.size > BACKUP_IMPORT_MAX_BYTES) {
        alert("O arquivo de backup é grande demais");
        t.target.value = "";
        return;
      }
      let s = new FileReader();
      s.onerror = function () {
        alert("Não foi possível ler o backup");
        t.target.value = "";
      };
      s.onload = function (n) {
        try {
          let parsed = JSON.parse(n.target.result);
          let { data, adjusted, adjustments } = sanitizeBackupForImport(parsed);
          if (!Object.keys(data).length) {
            alert("O backup não tem ajustes válidos");
            t.target.value = "";
            return;
          }
          if (
            !confirm(
              "Importar este backup substituirá seus ajustes atuais. Deseja continuar?",
            )
          ) {
            t.target.value = "";
            return;
          }
          Object.keys(data).forEach((r) => {
            Storage.setItem(r, data[r]);
          });
          try {
            Storage.removeItem(STORAGE_KEYS.PACK_CACHE_STATE);
          } catch {
            /* ignore */
          }
          try {
            sessionStorage.setItem("sb_post_backup_import", "1");
          } catch {
            /* ignore */
          }
          let msg =
            "Ajustes importados, o app será recarregado";
          if (adjusted) {
            msg +=
              "Algumas entradas foram ajustadas por compatibilidade (" +
              adjustments.join(", ") +
              ").";
          }
          alert(msg);
          location.reload();
        } catch (i) {
          alert(
            i && i.message
              ? String(i.message)
              : "Arquivo de backup inválido",
          );
          console.error(i);
        }
        t.target.value = "";
      };
      s.readAsText(o);
    }
    function Je(t) {
      let o =
        typeof t === "string" && t.length
          ? t
          : ADDON_PURCHASE_DEFAULT_URL,
        s = document.getElementById("addon-purchase-link");
      s && (s.href = o);
      let n = document.getElementById("addon-purchase-modal");
      n && (n.style.display = "flex");
    }
    function Qe() {
      let t = document.getElementById("addon-purchase-link");
      t && (t.href = ADDON_PURCHASE_DEFAULT_URL);
      let o = document.getElementById("addon-purchase-modal");
      o && (o.style.display = "none");
    }
    function Xt() {
      Qe();
      ((document.getElementById("settings-modal").style.display = "none"),
        (document.getElementById("credits-modal").style.display =
          "flex"));
      void refreshSwitchbladeSettingsInfo();
    }
    function Zt() {
      (Qe(),
        (document.getElementById("credits-modal").style.display = "none"),
        (document.getElementById("settings-modal").style.display =
          "flex"));
    }
    function fillModeInstructionsModal() {
      let t = document.getElementById("mode-instructions-dynamic"),
        n = document.getElementById("mode-instructions-mode-label");
      if (!t) return;
      let i = appState.operationalMode,
        o = AppConstants.OPERATIONAL_MODES.find((s) => s.val === i);

      // Mode Instructions: prioritize guest modes / theme-specific docs over raw operational mode label.
      let key = i;
      let label = o ? o.label : i;
      if (appState.isDawsGuestMode) {
        key = "daws";
        label = "NOCTARIUM";
      } else if (appState.isMaxMode) {
        key = "demian";
        label = "PHONOCYPHER";
      } else if (appState.isWatsonGuestMode) {
        key = "watson";
        label = "METROMANCY";
      } else if (appState.isMikeGuestMode) {
        key = "mike";
        label = "SENTINEL";
      } else if (appState.isMnemojicGuestMode) {
        key = "mnemojic";
        label = "MNEMOJIC";
      } else if (appState.currentMode === "user_photos") {
        key = "user_photos";
        label = "Minhas fotos";
      } else if (appState.currentMode === "camera") {
        key = "camera";
        label = "Câmera";
      } else if (window.MEMDECK && window.MEMDECK.isMemdeckMode(i)) {
        key = "memdeck";
        label = "Baralho memorizado";
      }

      n && (n.textContent = label);
      t.innerHTML = getModeInstructionsHtml(key);
    }
    async function openSettingsHelpModal(helpId) {
      let titleEl = document.getElementById("settings-help-title"),
        bodyEl = document.getElementById("settings-help-body");
      if (!titleEl || !bodyEl) return;
      const fallback = {
        title: "Ajuda do ajuste",
        body: "Ainda não há ajuda para este ajuste",
      };
      let help = fallback;
      try {
        const rv =
          typeof window !== "undefined" &&
          typeof window.__SB_APP_VERSION === "string" &&
          window.__SB_APP_VERSION
            ? String(window.__SB_APP_VERSION)
            : "dev";
        const v = encodeURIComponent(rv);
        const mod = await import(`./help/settings-option-help.js?v=${v}`);
        if (mod && typeof mod.getSettingsOptionHelp === "function") {
          const resolved = mod.getSettingsOptionHelp(helpId);
          if (resolved && typeof resolved === "object") {
            help = resolved;
          }
        }
      } catch {
        help = fallback;
      }
      titleEl.textContent = help.title || "Ajuda do ajuste";
      bodyEl.textContent =
        help.body || "Ainda não há ajuda para este ajuste";
      const activeModal = [
        "tilt-settings-modal",
        "voxel-settings-modal",
        "logic-modal",
        "customization-modal",
        "btn-config-modal",
        "settings-modal",
      ].find((id) => document.getElementById(id)?.style.display === "flex");
      settingsHelpReturnModalId = activeModal || "settings-modal";
      ae("settings-help-modal");
    }
    function closeSettingsHelpModal() {
      ae(settingsHelpReturnModalId || "settings-modal");
    }
    function ae(t) {
      [
        "settings-modal",
        "logic-modal",
        "customization-modal",
        "peek-history-modal",
        "module-selector-modal",
        "mode-selector-modal",
        "user-memdeck-editor-modal",
        "user-photos-editor-modal",
        "booktest-editor-modal",
        "credits-modal",
        "instructions-modal",
        "mode-instructions-modal",
        "unlock-code-modal",
        "dev-mode-modal",
        "reorder-modal",
        "btn-config-modal",
        "custom-modal",
        "backup-modal",
        "force-item-modal",
        "addon-purchase-modal",
        "settings-help-modal",
        "offline-ready-modal",
        "diagnostics-modal",
      ].forEach((n) => {
        let i = document.getElementById(n);
        i && (i.style.display = "none");
      });
      let s = document.getElementById(t);
      s &&
        ((s.style.display = "flex"),
          t === "peek-history-modal" &&
          ((appState.peekHistoryOpenedFromSettings = !0), ce()),
          t === "mode-instructions-modal" && fillModeInstructionsModal());
    }
    function ie(t) {
      Qe();
      const closing = document.getElementById(t);
      if (closing) closing.style.display = "none";
      const returnId =
        t === "tilt-settings-modal" || t === "voxel-settings-modal"
          ? "logic-modal"
          : "settings-modal";
      const returnEl = document.getElementById(returnId);
      if (returnEl) returnEl.style.display = "flex";
    }
    var P,
      re = document.getElementById("pwa-install-banner"),
      gt = document.getElementById("ios-install-tutorial");
    window.addEventListener("beforeinstallprompt", (t) => {
      if (
        window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone
      ) {
        return;
      }
      if (Storage.getItem("fp_pwa_installed")) return;
      (t.preventDefault(),
        (P = t),
        Storage.getItem("pwa-dismissed") ||
        setTimeout(() => {
          P && (re.style.display = "block");
        }, 3e3));
      let o = document.getElementById("settings-install-btn-container");
      o && (o.style.display = "block");
    });
    window.addEventListener("appinstalled", () => {
      try {
        Storage.setItem("fp_pwa_installed", "true");
      } catch {
        /* ignore */
      }
      if (re) re.style.display = "none";
      let o = document.getElementById("settings-install-btn-container");
      if (o) o.style.display = "none";
      P = null;
    });
    function eo() {
      P &&
        (P.prompt(),
          P.userChoice.then((t) => {
            (t.outcome === "accepted"
              ? console.log("User accepted the A2HS prompt")
              : console.log("User dismissed the A2HS prompt"),
              (P = null),
              (re.style.display = "none"));
          }));
    }
    function to() {
      ((re.style.display = "none"),
        Storage.setItem("pwa-dismissed", "true"));
    }
    function oo() {
      let t =
        /iPad|iPhone|iPod/.test(navigator.userAgent) &&
        !window.MSStream,
        o =
          window.matchMedia("(display-mode: standalone)").matches ||
          window.navigator.standalone;
      t && !o && gt && (gt.style.display = "block");
    }
    setTimeout(oo, 2e3);
    function so() {
      appState.peekHistoryOpenedFromSettings = !1;
      let t = document.getElementById("peek-history-modal");
      ((t.style.display = "flex"),
        appState.isAnimationEnabled &&
        ((t.style.transition =
          "transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.2s"),
          (t.style.transform = "translateY(-100vh)"),
          (t.style.opacity = "0"),
          t.offsetHeight,
          (t.style.transform = "translateY(0)"),
          (t.style.opacity = "1"),
          setTimeout(() => {
            t.style.transition = "";
          }, 200)),
        ce());
    }
    function le() {
      let t = document.getElementById("peek-history-modal");
      appState.isAnimationEnabled
        ? ((t.style.transition = "transform 0.2s ease-in, opacity 0.2s"),
          (t.style.transform = "translateY(100vh)"),
          (t.style.opacity = "0"),
          setTimeout(() => {
            ((t.style.display = "none"),
              (t.style.transition = ""),
              (t.style.transform = ""),
              (t.style.opacity = ""),
              appState.peekHistoryOpenedFromSettings &&
              (document.getElementById("settings-modal").style.display =
                "flex"));
          }, 200))
        : ((t.style.display = "none"),
          appState.peekHistoryOpenedFromSettings &&
          (document.getElementById("settings-modal").style.display =
            "flex"));
    }
    function shamanNoteEscape(e) {
      if (e == null) return "";
      return String(e)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }
    function nlTileFrontHtml(spriteImgHtml, labelText) {
      return (
        `<div class="nl-tile-media">${spriteImgHtml}</div>` +
        `<div class="nl-tile-label">${shamanNoteEscape(labelText)}</div>`
      );
    }
    /** Title-case Unicode emoji-test name for display. */
    function formatEmojiOfficialNameForUi(name) {
      if (!name) return "";
      return name.replace(/\b\w/g, (c) => c.toUpperCase());
    }
    function formatModeOrThemeIdLabel(value) {
      if (!value) return "—";
      return String(value)
        .split("_")
        .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ""))
        .join(" ");
    }
    function getPeekHistoryThemeLabel() {
      let themeId = appState.currentMode;
      if (!themeId) return "—";
      if (["user1", "user2", "user3", "user_photos", "camera"].includes(themeId)) {
        return appState.USER_NAMES[themeId] || formatModeOrThemeIdLabel(themeId);
      }
      if (themeId === "jngl") return "JNGL";
      if (themeId === "tactical_terrain") return "Terreno";
      if (themeId === "booktest_pages") return "Booktest (páginas)";
      if (themeId === "booktest_words") return "Booktest (palavras)";
      return themePt(themeId);
    }
    function getPeekHistoryOperationalModeLabel() {
      if (appState.isDawsGuestMode) return "Noctarium";
      if (appState.isMaxMode) return "Phonocypher";
      if (appState.isWatsonGuestMode) return "Metromancy";
      if (appState.isMikeGuestMode) return "Sentinel";
      if (appState.isMnemojicGuestMode) return "Mnemojic";
      let modeId = appState.operationalMode;
      let modeDef = AppConstants.OPERATIONAL_MODES.find((entry) => entry.val === modeId);
      return modeDef && modeDef.label ? modeDef.label : formatModeOrThemeIdLabel(modeId);
    }
    function getPeekHistoryMemdeckTopCardLabel() {
      if (!appState.isMemdeckMode || !window.MEMDECK) return "—";
      let topCard = window.MEMDECK.getCardAtPositionWithOffset(
        appState.operationalMode,
        1,
        appState.memdeckStackOffset || 0,
      );
      if (!topCard && appState.IRLtopcard) topCard = appState.IRLtopcard;
      return topCard || "—";
    }
    function isPeekHistoryMemdeckTopCardVisible() {
      return !!appState.isMemdeckMode;
    }

    function updatePeekHistorySessionStatus() {
      let modeEl = document.getElementById("peek-history-current-mode");
      let themeEl = document.getElementById("peek-history-current-theme");
      let memdeckTopChipEl = document.getElementById("peek-history-memdeck-top-chip");
      let memdeckTopCardEl = document.getElementById("peek-history-memdeck-top-card");
      modeEl && (modeEl.textContent = getPeekHistoryOperationalModeLabel());
      themeEl && (themeEl.textContent = getPeekHistoryThemeLabel());
      if (memdeckTopChipEl) {
        memdeckTopChipEl.hidden = !isPeekHistoryMemdeckTopCardVisible();
      }
      if (memdeckTopCardEl) {
        memdeckTopCardEl.textContent = getPeekHistoryMemdeckTopCardLabel();
      }
    }
    function finalizePeekHistoryItemHtml(bodyHtml, originalEntry) {
      let src = getPeekQuintaSourceString(originalEntry, {
        currentMode: appState.currentMode,
      });
      if (src === null)
        return bodyHtml.replace('<div class="peek-history-emoji-quinta-slot"></div>', "");
      let dotsHtml = buildPeekHistoryQuintaDotsHtml(src, shamanNoteEscape);
      if (bodyHtml.includes("peek-history-emoji-quinta-slot")) {
        return bodyHtml.replace(
          '<div class="peek-history-emoji-quinta-slot"></div>',
          '<div class="peek-history-quinta-row peek-history-booktest-quinta-row peek-history-emoji-quinta-row">' +
            dotsHtml +
            "</div>",
        );
      }
      return (
        '<div class="peek-history-entry-stack">' +
        bodyHtml +
        '<div class="peek-history-quinta-row peek-history-booktest-quinta-row">' +
        dotsHtml +
        "</div></div>"
      );
    }
    function applyUrbanShamanPeekMeta(h) {
      if (h && typeof h === "object" && h.mode === "urban_shaman" && h.n) {
        let w = getUrbanShamanWatsonNote(h.n);
        if (w) {
          h.usKeyword = w.keyword;
          h.usEmotion = w.sentence;
        }
      }
    }
    function buildBooktestPeekEntry(rawVal) {
      if (appState.operationalMode !== "booktest") return null;
      if (appState.currentMode === "booktest_pages") {
        let w =
          (appState._booktestPageToWord &&
            appState._booktestPageToWord[rawVal]) ||
          "";
        return { n: String(rawVal), btWord: w, btKind: "page" };
      }
      if (appState.currentMode === "booktest_words") {
        let p =
          (appState._booktestWordToPage &&
            appState._booktestWordToPage[rawVal]) ||
          "";
        return { n: String(rawVal), btPage: p, btKind: "word" };
      }
      return null;
    }
    function pushPeekHistoryFromRawValue(rawVal) {
      let entry = createGridItemObject(rawVal);
      setModuleLastPeek(appState.currentMode, entry);
      if (!entry || !entry.text) return;
      let historyEntry = entry.text;
      let btSnap = buildBooktestPeekEntry(rawVal);
      if (!btSnap) {
        if (typeof historyEntry === "string") {
          historyEntry = { mode: appState.currentMode, n: historyEntry };
        }
        applyUrbanShamanPeekMeta(historyEntry);
      }
      appState.peekHistory.unshift(btSnap || historyEntry);
      if (appState.peekHistory.length > 5) appState.peekHistory.pop();
    }
    function pushFmpPeekHistory(peek) {
      if (!peek || !peek.stem) return;
      appState.peekHistory.unshift({
        mode: "fmp",
        n: String(peek.stem),
        fmpSrc: peek.url || "",
      });
      if (appState.peekHistory.length > 5) appState.peekHistory.pop();
    }
    function isThemeTiltBlocked(themeId) {
      return (
        appState.operationalMode === "tilt" &&
        TILT_BLOCKED_THEMES.has(String(themeId || ""))
      );
    }

    function clearJnglPresentationForTilt() {
      appState.jnglPath = [];
      appState._jnglSvgEl = null;
      jnglStripChainClasses();
      const dim = document.getElementById("jngl-screen-dim");
      if (dim) dim.classList.remove("jngl-screen-dim--on");
      document.body.classList.remove("jngl-screen-dim");
      const grid = document.getElementById("grid-container");
      if (grid) grid.classList.remove("jngl-chain-active");
      jnglUpdateWordBar();
    }

    function resetTiltForThemeChange(reason) {
      closeTiltThemePicker();
      if (isTiltSessionActive()) stopTiltSession(reason || "theme-change");
      appState.tiltSessionActive = false;
      appState.tiltPrimed = false;
      appState.tiltSelectedIndex = -1;
      clearTiltTileLocks();
      clearTiltSelectionHighlight();
      if (appState.operationalMode === "tilt") {
        clearJnglPresentationForTilt();
        clearCameraOperationalChrome();
      }
    }

    /** Undo stuck theme-swipe opacity/transform and stop tilt without leaving TILT mode. */
    function recoverSwitchbladePresentation(reason) {
      clearGridSwipeTransitionStyles();
      if (appState.operationalMode === "tilt") clearCameraOperationalChrome();
      const overlay = document.getElementById("urban_shaman-overlay");
      if (overlay) {
        overlay.classList.remove("show", "zoom-out");
        overlay.style.display = "none";
      }
      if (isTiltSessionActive()) stopTiltSession(reason || "ui-recover");
      closeTiltThemePicker();
      appState.tiltSessionActive = false;
      appState.tiltSelectedIndex = -1;
      clearTiltTileLocks();
      clearTiltSelectionHighlight();
      const grid = document.getElementById("grid-container");
      if (grid) {
        grid.style.opacity = "";
        grid.style.transform = "";
        grid.style.transition = "";
        grid.style.visibility = "";
        grid.style.pointerEvents = "";
      }
      const main = document.getElementById("main-app-content");
      if (main) {
        main.style.opacity = "";
        main.style.pointerEvents = "";
        main.style.visibility = "";
      }
      if (appState.operationalMode === "tilt") clearJnglPresentationForTilt();
    }

    function clearGridSwipeTransitionStyles() {
      const grid = document.getElementById("grid-container");
      if (!grid) return;
      grid.style.transition = "";
      grid.style.transform = "";
      grid.style.opacity = "";
    }

    /** True if the grid is effectively invisible (stuck black). TILT checks grid only — not main-app-content (flex sizing false positives). */
    function isPresentationStuckInvisible() {
      if (typeof window === "undefined" || !window.getComputedStyle) return false;
      if (appState.operationalMode === "tilt" && document.body) {
        if (document.body.classList.contains("camera-mode-active")) return true;
        if (document.body.classList.contains("jngl-screen-dim")) return true;
      }
      const grid = document.getElementById("grid-container");
      if (!grid) return true;
      const cs = window.getComputedStyle(grid);
      if (!cs) return false;
      const op = parseFloat(cs.opacity);
      if (
        (Number.isFinite(op) && op < 0.05) ||
        cs.visibility === "hidden" ||
        cs.display === "none"
      ) {
        return true;
      }
      if (appState.operationalMode === "tilt") return false;
      const main = document.getElementById("main-app-content");
      if (!main) return false;
      const mcs = window.getComputedStyle(main);
      if (!mcs) return false;
      const mop = parseFloat(mcs.opacity);
      return (
        (Number.isFinite(mop) && mop < 0.05) ||
        mcs.visibility === "hidden" ||
        mcs.display === "none"
      );
    }

    function isTiltThemePresentationBroken() {
      if (appState.operationalMode !== "tilt") return false;
      const stuck = isPresentationStuckInvisible();
      const noTiles = !gridHasRenderableTiles();
      return stuck || noTiles;
    }

    let _tiltVerifySwipeToken = 0;
    let _tiltRecoverDepth = 0;

    function scheduleVerifyTiltSwipePresentation() {
      if (appState.operationalMode !== "tilt") return;
      const token = ++_tiltVerifySwipeToken;
      const runVerify = () => {
        if (token !== _tiltVerifySwipeToken) return;
        if (appState.operationalMode !== "tilt") return;
        try {
          verifyTiltSwipePresentation();
        } catch (e) {
          console.warn("[Switchblade] swipe watchdog", e);
        }
      };
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => requestAnimationFrame(runVerify));
      } else {
        setTimeout(runVerify, 0);
      }
    }

    /**
     * Safety net after a TILT theme swipe: if the grid ends up invisible, empty,
     * or covered by a stuck overlay, force-recover and fall back to a renderable
     * theme so the app can never be left black/locked. Runs after the animation.
     */
    function verifyTiltSwipePresentation() {
      if (appState.operationalMode !== "tilt") return;
      if (_tiltRecoverDepth > 0) return;
      ensureTiltUserThemeSafeView();
      const stuck = isPresentationStuckInvisible();
      const noTiles = !gridHasRenderableTiles();
      if (!stuck && !noTiles) {
        markThemeRenderSucceeded();
        // #region agent log
        _sbDbgTilt("H-ok", "app-main:verifyTiltSwipePresentation", "theme-ok", {
          mode: appState.currentMode,
          boxCount: document.querySelectorAll("#grid-container > .box").length,
        });
        // #endregion
        return;
      }
      // #region agent log
      _sbDbgTilt("H-E", "app-main:verifyTiltSwipePresentation", "watchdog-recover", {
        mode: appState.currentMode,
        lastRenderable: appState._lastRenderableTheme,
        stuck,
        noTiles,
        bodyCamera: !!document.body?.classList.contains("camera-mode-active"),
        bodyJnglDim: !!document.body?.classList.contains("jngl-screen-dim"),
      });
      // #endregion
      _tiltRecoverDepth += 1;
      try {
        recoverSwitchbladePresentation("swipe-watchdog");
        clearGridSwipeTransitionStyles();
        if (
          !revertToLastRenderableTheme("swipe-watchdog") &&
          isTiltThemePresentationBroken()
        ) {
          const fallback =
            appState.MODES_ORDER.find((m) => canThemeBeSwipedTo(m)) || "cards";
          appState.currentMode = fallback;
          appState.currentModeIndex = Math.max(
            0,
            appState.MODES_ORDER.indexOf(fallback),
          );
          Storage.setItem("fp_current_mode", fallback);
          Storage.setItem("fp_current_module", fallback);
          ensureModuleState(fallback);
          renderGrid();
        }
        clearGridSwipeTransitionStyles();
        clearCameraOperationalChrome();
      } finally {
        _tiltRecoverDepth = Math.max(0, _tiltRecoverDepth - 1);
      }
    }

    function ensureTiltUserThemeSafeView() {
      if (appState.operationalMode !== "tilt") return;
      if (appState.currentMode === "camera") {
        appState._cameraViewMode = "tiles";
      }
    }

    function gridHasRenderableTiles() {
      const grid = document.getElementById("grid-container");
      if (!grid) return false;
      if (grid.querySelector(".box")) return true;
      return !!(
        appState.currentMode === "camera" &&
        appState._cameraViewMode === "live" &&
        grid.querySelector(".camera-preview-box")
      );
    }

    function markThemeRenderSucceeded() {
      if (gridHasRenderableTiles()) {
        appState._lastRenderableTheme = appState.currentMode;
      }
    }

    /** @returns {boolean} */
    function revertToLastRenderableTheme(reason) {
      const prev = appState._lastRenderableTheme;
      if (!prev || !appState.DATA[prev] || appState._revertThemeInProgress) return false;
      if (prev === appState.currentMode && gridHasRenderableTiles()) return false;
      console.warn("[Switchblade] revert theme →", prev, reason || "");
      appState._revertThemeInProgress = true;
      try {
        appState.currentMode = prev;
        appState.currentModeIndex = Math.max(
          0,
          appState.MODES_ORDER.indexOf(prev),
        );
        Storage.setItem("fp_current_mode", prev);
        Storage.setItem("fp_current_module", prev);
        let ms = document.getElementById("mode-select");
        ms && (ms.value = prev);
        ensureModuleState(prev);
        renderGrid();
      } finally {
        appState._revertThemeInProgress = false;
      }
      return gridHasRenderableTiles();
    }

    function clearTiltTileLocks() {
      document.querySelectorAll("#grid-container > .box.tilt-tile-locked").forEach((el) => {
        el.classList.remove("tilt-tile-locked");
      });
      clearTiltSteerHighlight();
    }

    function getTiltTileSelectionClass() {
      return appState.currentMode === "colors" ? "selected-color" : "selected";
    }

    function clearTiltSteerHighlight() {
      document.querySelectorAll("#grid-container > .box.tilt-steer-highlight").forEach((el) => {
        el.classList.remove("tilt-steer-highlight");
      });
    }

    function clearTiltSelectionHighlight() {
      clearTiltSteerHighlight();
      document
        .querySelectorAll(".selected, .selected-color")
        .forEach((el) => {
          if (el.classList.contains("tilt-tile-locked")) return;
          el.classList.remove("selected", "selected-color");
        });
      document.querySelectorAll(".radial-peek").forEach((el) => {
        if (el.classList.contains("tilt-tile-locked")) return;
        el.classList.remove("radial-peek");
      });
    }

    function lockTiltTileHighlight(tileEl) {
      if (!tileEl) return;
      clearTiltTileLocks();
      clearTiltSteerHighlight();
      document
        .querySelectorAll(".selected, .selected-color")
        .forEach((el) => el.classList.remove("selected", "selected-color"));
      document
        .querySelectorAll(".radial-peek")
        .forEach((el) => el.classList.remove("radial-peek"));
      tileEl.classList.add(getTiltTileSelectionClass(), "tilt-tile-locked");
    }

    function clearVoxelTileLocks() {
      document.querySelectorAll(".voxel-tile-locked").forEach((el) => {
        el.classList.remove(
          "voxel-tile-locked",
          "selected",
          "selected-color",
          "voxel-armed",
        );
      });
      document.querySelectorAll(".voxel-armed").forEach((el) => {
        el.classList.remove("voxel-armed");
      });
    }

    function clearVoxelArmedHighlight(tileEl) {
      const targets = tileEl
        ? [tileEl]
        : Array.from(document.querySelectorAll(".voxel-armed"));
      for (const el of targets) {
        if (!el) continue;
        el.classList.remove("voxel-armed");
        if (!el.classList.contains("voxel-tile-locked")) {
          el.classList.remove("selected", "selected-color");
        }
      }
    }

    function setVoxelArmedTileHighlight(tileEl) {
      if (!tileEl) return;
      document.querySelectorAll(".voxel-armed").forEach((el) => {
        if (el === tileEl) return;
        el.classList.remove("voxel-armed");
        if (!el.classList.contains("voxel-tile-locked")) {
          el.classList.remove("selected", "selected-color");
        }
      });
      document
        .querySelectorAll(".selected, .selected-color")
        .forEach((el) => {
          if (el === tileEl || el.classList.contains("voxel-tile-locked")) return;
          el.classList.remove("selected", "selected-color");
        });
      tileEl.classList.add(getTiltTileSelectionClass(), "voxel-armed");
    }

    function lockVoxelTileHighlight(tileEl) {
      if (!tileEl) return;
      clearVoxelTileLocks();
      tileEl.classList.remove("voxel-armed");
      tileEl.classList.add(getTiltTileSelectionClass(), "voxel-tile-locked");
    }

    function listEntitledMemdeckStacksForVoxel() {
      return MEMDECK.getStackOptions().filter((o) => isOperationalModeEntitled(o.val));
    }

    function syncVoxelStackPrefsFromStorage() {
      appState.voxelStackModeEnabled =
        Storage.getItem(STORAGE_KEYS.VOXEL_STACK_MODE_ENABLED) === "1";
      const raw = Storage.getItem(STORAGE_KEYS.VOXEL_STACK_MODE_MEMDECK);
      appState.voxelStackModeMemdeck = raw ? String(raw).trim() : null;
    }

    function resolveVoxelStackDisplayItem(spokenItem) {
      syncVoxelStackPrefsFromStorage();
      if (!appState.voxelStackModeEnabled) return spokenItem;
      if (String(appState.currentMode || "") !== "cards") return spokenItem;
      const stackId = appState.voxelStackModeMemdeck;
      if (!stackId || !isOperationalModeEntitled(stackId)) return spokenItem;
      const pos = MEMDECK.getPositionOfCard(stackId, spokenItem);
      if (!pos) return spokenItem;
      const predecessor = MEMDECK.getCardAtPositionWithOffset(stackId, pos, -1);
      if (!predecessor) return spokenItem;
      appState.voxelStackLastTransform = { spoken: spokenItem, display: predecessor, stackId };
      return predecessor;
    }

    function applyVoxelMatchToTile(tileEl, item, tileIndex) {
      const displayItem = resolveVoxelStackDisplayItem(item);
      const raw = createGridItemObject(displayItem);
      At(tileEl, raw, tileIndex);
      if (typeof tileIndex === "number") {
        if (!appState.voxelTileOverrides) appState.voxelTileOverrides = {};
        appState.voxelTileOverrides[tileIndex] = displayItem;
      }
    }

    function loadTiltPrefsFromStorage() {
      let raw = Storage.getItem(STORAGE_KEYS.TILT_SENSITIVITY);
      if (raw == null || raw === "") {
        const hRaw = Storage.getItem(STORAGE_KEYS.TILT_SENSITIVITY_HORIZ);
        const vRaw = Storage.getItem(STORAGE_KEYS.TILT_SENSITIVITY_VERT);
        const legacy = Storage.getItem(STORAGE_KEYS.TIP_SENSITIVITY);
        raw = hRaw != null && hRaw !== "" ? hRaw : vRaw != null && vRaw !== "" ? vRaw : legacy;
      }
      const n = parseInt(raw, 10);
      if (n >= TILT_SENSITIVITY_MIN && n <= TILT_SENSITIVITY_MAX) {
        appState.tiltSensitivity = n;
      }
      const kindRaw = Storage.getItem(STORAGE_KEYS.TILT_NAV_KIND);
      appState.tiltNavKind =
        kindRaw === TILT_NAV_KIND_TICKER ? TILT_NAV_KIND_TICKER : TILT_NAV_KIND_TILT;
    }

    function finishTiltSessionFromIdle(lockedTileEl) {
      appState.tiltPrimed = false;
      appState.tiltSessionActive = false;
      if (lockedTileEl) {
        const navTiles = document.querySelectorAll(
          "#grid-container > .box:not(.flipped)",
        );
        const idx = Array.from(navTiles).indexOf(lockedTileEl);
        appState.tiltSelectedIndex = idx >= 0 ? idx : -1;
        lockTiltTileHighlight(lockedTileEl);
      } else {
        appState.tiltSelectedIndex = -1;
        clearTiltSelectionHighlight();
      }
      refreshTiltUi();
      if (appState.isVibrationEnabled) vibrate(30);
    }

    function refreshTiltUi() {
      syncHiddenOpModeSelectTiltOption();
      const tiltOpenBtn = document.getElementById("logic-tilt-settings-open-btn");
      const slider = document.getElementById("settings-tilt-sensitivity");
      const valueEl = document.getElementById("settings-tilt-sensitivity-value");
      const sensLabel = document.getElementById("settings-tilt-sensitivity-label");
      const navKindSel = document.getElementById("settings-tilt-nav-kind");
      const tickerHint = document.getElementById("settings-tilt-ticker-hint");
      const entitled = isOperationalModeEntitled("tilt");
      if (tiltOpenBtn) {
        tiltOpenBtn.hidden = !entitled;
      }
      if (!entitled) {
        appState.tiltPrimed = false;
        if (isTiltSessionActive()) stopTiltSession("mode-change");
        if (slider) slider.disabled = true;
        return;
      }
      if (appState.operationalMode !== "tilt" && isTiltSessionActive()) {
        stopTiltSession("mode-change");
      }
      if (slider) {
        slider.disabled = false;
        slider.value = String(appState.tiltSensitivity);
      }
      if (valueEl) valueEl.textContent = String(appState.tiltSensitivity);
      const isTicker = appState.tiltNavKind === TILT_NAV_KIND_TICKER;
      if (sensLabel) sensLabel.innerHTML = "TILT<br>SENSIB.";
      if (navKindSel) {
        navKindSel.disabled = false;
        navKindSel.value = isTicker ? TILT_NAV_KIND_TICKER : TILT_NAV_KIND_TILT;
      }
      if (tickerHint) tickerHint.hidden = !isTicker;
    }

    function refreshPeekHistoryTiltUi() {
      refreshTiltUi();
    }

    function bindTiltControls() {
      const slider = document.getElementById("settings-tilt-sensitivity");
      const valueEl = document.getElementById("settings-tilt-sensitivity-value");
      const navKindSel = document.getElementById("settings-tilt-nav-kind");

      loadTiltPrefsFromStorage();

      const onNavKindChange = () => {
        if (!navKindSel) return;
        const v =
          navKindSel.value === TILT_NAV_KIND_TICKER
            ? TILT_NAV_KIND_TICKER
            : TILT_NAV_KIND_TILT;
        appState.tiltNavKind = v;
        Storage.setItem(STORAGE_KEYS.TILT_NAV_KIND, v);
        if (isTiltSessionActive()) stopTiltSession("mode-change");
        appState.tiltPrimed = false;
        refreshTiltUi();
      };

      if (navKindSel) {
        navKindSel.addEventListener("change", onNavKindChange);
      }

      const onSensInput = () => {
        if (!slider) return;
        const n = parseInt(slider.value, 10);
        if (n >= TILT_SENSITIVITY_MIN && n <= TILT_SENSITIVITY_MAX) {
          appState.tiltSensitivity = n;
          Storage.setItem(STORAGE_KEYS.TILT_SENSITIVITY, String(n));
          if (valueEl) valueEl.textContent = String(n);
          setTiltSensitivityLive(n);
        }
      };

      if (slider) {
        slider.addEventListener("input", onSensInput);
        slider.addEventListener("change", onSensInput);
      }

      refreshTiltUi();
    }

    function bindPeekHistoryTiltControls() {
      bindTiltControls();
    }

    async function bindVoxelSession() {
      const voxel = await loadVoxelSession();
      voxel.configureVoxelSession({
        onTileUpdate: (tileEl, item, tileIndex) => {
          applyVoxelMatchToTile(tileEl, item, tileIndex);
        },
        onPhaseChange: (phase) => {
          appState.voxelPhase = phase;
          document.body.classList.toggle("voxel-listening", phase === "armedListening");
          refreshVoxelDiagnostics();
        },
        onDiagnostics: (patch) => {
          appState.voxelDiag = { ...appState.voxelDiag, ...patch };
          refreshVoxelDiagnostics();
        },
        vibrate: (ms) => {
          if (appState.isVibrationEnabled) vibrate(ms);
        },
        requestOrientationPermission: requestVoxelOrientationPermissionFromGesture,
        onOrientationLockWarning: (reason) => {
          const text =
            reason === "denied"
              ? "Trava desligada, permita o acesso a Movimento e Orientação e toque novamente no bloco"
              : "Sensores de movimento não detectados, permita o acesso a Movimento e Orientação e toque novamente em um bloco";
          const shown = sbShowMediaToast(text, null, {
            prominent: true,
            autoHideMs: 4200,
          });
          if (!shown) vibrate(100);
        },
        lockTileHighlight: lockVoxelTileHighlight,
        clearTileLocks: clearVoxelTileLocks,
        armTileHighlight: setVoxelArmedTileHighlight,
        clearArmedTileHighlight: clearVoxelArmedHighlight,
      });
      const dlBtn = document.getElementById("voxel-settings-download-btn");
      if (dlBtn && !dlBtn.dataset.bound) {
        dlBtn.dataset.bound = "1";
        dlBtn.addEventListener("click", () => {
          void window.downloadVoxelSpeechPack();
        });
      }
      const localeSel = document.getElementById("voxel-speech-locale-select");
      if (localeSel && !localeSel.dataset.bound) {
        localeSel.dataset.bound = "1";
        localeSel.addEventListener("change", () => {
          void window.applyVoxelSpeechLocale(localeSel.value);
        });
      }
      const relaxedChk = document.getElementById("voxel-relaxed-recognition");
      if (relaxedChk && !relaxedChk.dataset.bound) {
        relaxedChk.dataset.bound = "1";
        relaxedChk.addEventListener("change", () => {
          void window.applyVoxelRelaxedRecognition(relaxedChk.checked);
        });
      }
      const lockSensSlider = document.getElementById("voxel-rotation-lock-sensitivity");
      if (lockSensSlider && !lockSensSlider.dataset.bound) {
        lockSensSlider.dataset.bound = "1";
        lockSensSlider.addEventListener("input", () => {
          const n = parseInt(lockSensSlider.value, 10);
          if (n >= 1 && n <= 15) {
            void window.applyVoxelRotationLockSensitivity(n);
          }
        });
      }
      const stackModeChk = document.getElementById("voxel-stack-mode-enabled");
      if (stackModeChk && !stackModeChk.dataset.bound) {
        stackModeChk.dataset.bound = "1";
        stackModeChk.addEventListener("change", () => {
          void applyVoxelStackModeEnabledChange(stackModeChk.checked);
        });
      }
      const stackModeSel = document.getElementById("voxel-stack-mode-memdeck");
      if (stackModeSel && !stackModeSel.dataset.bound) {
        stackModeSel.dataset.bound = "1";
        stackModeSel.addEventListener("change", () => {
          void applyVoxelStackModeMemdeckChange(stackModeSel.value);
        });
      }
      const wlBtn = document.getElementById("voxel-settings-wordlist-btn");
      if (wlBtn && !wlBtn.dataset.bound) {
        wlBtn.dataset.bound = "1";
        wlBtn.addEventListener("click", () => {
          void refreshVoxelWordlistPanel(true);
        });
      }
      void refreshVoxelSettingsPanel();
    }

    async function refreshVoxelSettingsPanel() {
      const localeSel = document.getElementById("voxel-speech-locale-select");
      const hint = document.getElementById("voxel-settings-locale-hint");
      const packStatus = document.getElementById("voxel-settings-pack-status");
      const dlBtn = document.getElementById("voxel-settings-download-btn");
      if (!localeSel) return;

      let locale = "pt";
      let stackRevision = "—";
      try {
        const v = encodeURIComponent(
          (typeof window !== "undefined" && window.__SB_APP_VERSION) || "dev",
        );
        const localeMod = await import(`./voxel/voxel-locale.js?v=${v}`);
        locale = localeMod.getVoxelSpeechLocale();
        if (localeSel.options.length === 0 && localeMod.listVoxelSpeechLocaleOptions) {
          for (const opt of localeMod.listVoxelSpeechLocaleOptions()) {
            const el = document.createElement("option");
            el.value = opt.id;
            const size = opt.sizeHint ? ` (${opt.sizeHint})` : "";
            const large = opt.largeDownload ? " (download grande)" : "";
            el.textContent = `${opt.label || opt.nativeLabel}${size}${large}`;
            localeSel.appendChild(el);
          }
        }
        localeSel.value = locale;
        appState.voxelSpeechLocale = locale;
        const relaxedChk = document.getElementById("voxel-relaxed-recognition");
        if (relaxedChk) {
          relaxedChk.checked = localeMod.getVoxelRelaxedRecognition();
          appState.voxelRelaxedRecognition = relaxedChk.checked;
        }
        const lockSensSlider = document.getElementById("voxel-rotation-lock-sensitivity");
        const lockSensValue = document.getElementById("voxel-rotation-lock-sensitivity-value");
        const lockSens = localeMod.getVoxelRotationLockSensitivity();
        if (lockSensSlider) {
          lockSensSlider.value = String(lockSens);
          lockSensSlider.setAttribute("aria-valuenow", String(lockSens));
        }
        if (lockSensValue) lockSensValue.textContent = String(lockSens);
        appState.voxelRotationLockSensitivity = lockSens;
        const verMod = await import(`./voxel/voxel-version.js?v=${v}`);
        stackRevision = verMod.VOXEL_STACK_REVISION || "—";
        const srcMod = await import(`./voxel/voxel-wordlist-source.js?v=${v}`);
        const themes = srcMod.listCompiledThemesForLocale(locale);
        const cfg = localeMod.getVoxelSpeechLocaleConfig(locale);
        if (hint) {
          const wlNote =
            cfg.wordlistLocale && cfg.wordlistLocale !== locale
              ? ` Usa listas em inglês britânico compartilhadas com o inglês americano`
              : "";
          const largeNote = cfg.largeDownload
            ? " O modelo sueco tem cerca de 289 MB"
            : "";
          if (themes.length) {
            hint.textContent = `${themes.length} temas em ${cfg.label} (${themes.slice(0, 6).map(themePt).join(", ")}${themes.length > 6 ? ", …" : ""}).${wlNote}${largeNote}`;
          } else {
            hint.textContent = `Ainda não há listas para ${cfg.label} nesta versão${largeNote}`;
          }
        }
        const packMod = await import(`./voxel/voxel-pack.js?v=${v}`);
        const sharedReady = await packMod.isVoxelSpeechSharedReady();
        const modelReady = await packMod.isVoxelSpeechModelCached(locale);
        if (packStatus) {
          const cfg = localeMod.getVoxelSpeechLocaleConfig(locale);
          packStatus.textContent = [
            `versão: ${stackRevision}`,
            `sistema: ${sharedReady ? "salvo" : "não baixado"}`,
            `modelo de voz: ${modelReady ? "salvo" : "não baixado"}`,
          ].join(" · ");
        }
        if (dlBtn) {
          dlBtn.textContent =
            sharedReady && modelReady
              ? "PACOTE PRONTO (BAIXAR DE NOVO)"
              : `BAIXAR PACOTE DE VOZ`;
        }
        const entitledStacks = listEntitledMemdeckStacksForVoxel();
        const stackSection = document.getElementById("voxel-stack-mode-section");
        const stackModeChk = document.getElementById("voxel-stack-mode-enabled");
        const stackModeSel = document.getElementById("voxel-stack-mode-memdeck");
        const stackThemeHint = document.getElementById("voxel-stack-mode-theme-hint");
        if (stackSection) {
          stackSection.hidden = entitledStacks.length === 0;
        }
        let selectedStackId = null;
        if (entitledStacks.length) {
          selectedStackId = localeMod.getVoxelStackModeMemdeck();
          if (!selectedStackId || !entitledStacks.some((s) => s.val === selectedStackId)) {
            selectedStackId = entitledStacks[0].val;
            localeMod.setVoxelStackModeMemdeck(selectedStackId);
          }
          if (stackModeSel) {
            const prevVal = stackModeSel.value;
            stackModeSel.innerHTML = "";
            for (const opt of entitledStacks) {
              const el = document.createElement("option");
              el.value = opt.val;
              el.textContent = opt.label;
              stackModeSel.appendChild(el);
            }
            stackModeSel.value = selectedStackId;
            stackModeSel.disabled = entitledStacks.length <= 1;
            if (prevVal !== selectedStackId) {
              /* selection reconciled */
            }
          }
        }
        const stackEnabled = localeMod.getVoxelStackModeEnabled();
        if (stackModeChk) stackModeChk.checked = stackEnabled;
        appState.voxelStackModeEnabled = stackEnabled;
        appState.voxelStackModeMemdeck = selectedStackId;
        if (stackThemeHint) {
          stackThemeHint.hidden = !(
            stackEnabled &&
            String(appState.currentMode || "") !== "cards"
          );
        }
      } catch (err) {
        if (packStatus) {
          packStatus.textContent = `Ajustes do Voxel indisponíveis: ${err?.message || err}`;
        }
      }
      refreshVoxelDiagnostics();
    }

    async function applyVoxelSpeechLocaleChange(nextLocale) {
      const v = encodeURIComponent(
        (typeof window !== "undefined" && window.__SB_APP_VERSION) || "dev",
      );
      const localeMod = await import(`./voxel/voxel-locale.js?v=${v}`);
      const prev = localeMod.getVoxelSpeechLocale();
      const loc = localeMod.normalizeVoxelSpeechLocale(nextLocale);
      if (prev === loc) return;
      localeMod.setVoxelSpeechLocale(loc);
      try {
        const depsMod = await import(`./voxel/voxel-deps.js?v=${v}`);
        depsMod.clearVoxelDepsCache?.();
        const engineMod = await import(`./voxel/voxel-engine.js?v=${v}`);
        engineMod.disposeVoxelModel?.();
      } catch {
        /* ignore */
      }
      if (appState.operationalMode === "voxel") {
        void loadVoxelSession().then((vx) => vx.resetVoxelOnShuffle?.());
      }
      await refreshVoxelSettingsPanel();
    }

    async function applyVoxelRelaxedRecognitionChange(enabled) {
      const v = encodeURIComponent(
        (typeof window !== "undefined" && window.__SB_APP_VERSION) || "dev",
      );
      const localeMod = await import(`./voxel/voxel-locale.js?v=${v}`);
      const next = !!enabled;
      const prev = localeMod.getVoxelRelaxedRecognition();
      if (prev === next) return;
      localeMod.setVoxelRelaxedRecognition(next);
      appState.voxelRelaxedRecognition = next;
      if (appState.operationalMode === "voxel") {
        void loadVoxelSession().then((vx) => vx.resetVoxelOnShuffle?.());
      }
    }

    async function applyVoxelRotationLockSensitivityChange(value) {
      const v = encodeURIComponent(
        (typeof window !== "undefined" && window.__SB_APP_VERSION) || "dev",
      );
      const parsed = Math.max(1, Math.min(15, parseInt(String(value), 10) || 10));
      const lockSensValue = document.getElementById("voxel-rotation-lock-sensitivity-value");
      if (lockSensValue) lockSensValue.textContent = String(parsed);
      const orientMod = await import(`./voxel/voxel-orientation.js?v=${v}`);
      orientMod.configureVoxelRotationLockSensitivity(parsed);
      if (parsed === appState.voxelRotationLockSensitivity) return;
      const localeMod = await import(`./voxel/voxel-locale.js?v=${v}`);
      localeMod.setVoxelRotationLockSensitivity(parsed);
      appState.voxelRotationLockSensitivity = parsed;
    }

    async function applyVoxelStackModeEnabledChange(enabled) {
      const v = encodeURIComponent(
        (typeof window !== "undefined" && window.__SB_APP_VERSION) || "dev",
      );
      const localeMod = await import(`./voxel/voxel-locale.js?v=${v}`);
      const next = !!enabled;
      const prev = localeMod.getVoxelStackModeEnabled();
      if (prev === next) return;
      localeMod.setVoxelStackModeEnabled(next);
      if (next) {
        const entitledStacks = listEntitledMemdeckStacksForVoxel();
        if (entitledStacks.length) {
          let id = localeMod.getVoxelStackModeMemdeck();
          if (!id || !entitledStacks.some((s) => s.val === id)) {
            id = entitledStacks[0].val;
            localeMod.setVoxelStackModeMemdeck(id);
          }
          appState.voxelStackModeMemdeck = id;
        }
      }
      appState.voxelStackModeEnabled = next;
      await refreshVoxelSettingsPanel();
    }

    async function applyVoxelStackModeMemdeckChange(memdeckId) {
      const v = encodeURIComponent(
        (typeof window !== "undefined" && window.__SB_APP_VERSION) || "dev",
      );
      const id = String(memdeckId || "").trim();
      if (!id || !isOperationalModeEntitled(id)) return;
      const localeMod = await import(`./voxel/voxel-locale.js?v=${v}`);
      const prev = localeMod.getVoxelStackModeMemdeck();
      if (prev === id) return;
      localeMod.setVoxelStackModeMemdeck(id);
      appState.voxelStackModeMemdeck = id;
      await refreshVoxelSettingsPanel();
    }

    async function refreshVoxelWordlistPanel(forceShow) {
      const area = document.getElementById("voxel-settings-wordlist");
      if (!area) return;
      const mode = String(appState.currentMode || "");
      try {
        const voxel = await loadVoxelSession();
        const d = await voxel.loadVoxelRuntimeDeps();
        const themeData = appState.DATA && appState.DATA[mode];
        const lexicon = d.lexicon.buildLexicon(mode, themeData, d.numbersPhrases, d.speechLocale);
        const g = d.resolveGrammarApi?.() ?? d.grammar ?? d.lexicon;
        const grammarPhrases =
          typeof g?.collectGrammarPhrasesForTheme === "function"
            ? g.collectGrammarPhrasesForTheme(mode, lexicon, d.numbersPhrases)
            : [];
        area.value = d.wordlist.formatWordlistReport(mode, lexicon, grammarPhrases);
        if (forceShow) area.hidden = false;
      } catch (err) {
        area.hidden = false;
        area.value = `Falha ao abrir a lista: ${err?.message || err}. Envie a pasta js/voxel/ completa`;
      }
    }

    function refreshVoxelDiagnostics() {
      const el = document.getElementById("voxel-settings-diag");
      if (!el) return;
      const d = appState.voxelDiag || {};
      const locale = appState.voxelSpeechLocale || "—";
      const stackParts = [];
      if (appState.voxelStackModeEnabled) {
        const stackOpt = MEMDECK.getStackOptions().find(
          (o) => o.val === appState.voxelStackModeMemdeck,
        );
        const stackLabel = stackOpt?.label || appState.voxelStackModeMemdeck || "—";
        const xf = appState.voxelStackLastTransform;
        stackParts.push(
          xf
            ? `baralho ativo · ${stackLabel} · ${xf.spoken}→${xf.display}`
            : `baralho ativo · ${stackLabel}`,
        );
      } else {
        stackParts.push("baralho desativado");
      }
      el.textContent = [
        ...stackParts,
        `idioma: ${locale}`,
        `fase: ${({idle:"em espera",loading:"carregando",listening:"ouvindo",locked:"travado",error:"erro"})[d.phase || appState.voxelPhase || "idle"] || d.phase || appState.voxelPhase}`,
        `microfone ativo: ${d.micActive === true ? "sim" : d.micActive === false ? "não" : "—"}`,
        `ativado: ${d.armedIndex ?? appState.voxelArmedIndex ?? -1}`,
        `léxico: ${d.lexiconSize ?? "—"}`,
        `mic→vosk: ${d.micContextRate ?? "?"}→${d.feedRate ?? 16000}Hz`,
        `vosk: ${d.partialEvents ?? 0}p/${d.resultEvents ?? 0}f blocos:${d.audioChunks ?? 0} pendentes:${d.pendingSamples ?? 0} erro de envio:${d.feedErrors ?? 0}${d.lastFeedError ? ` (${d.lastFeedError})` : ""}`,
        `ouvido: ${d.lastTranscript || "—"}`,
        `resultado: ${d.lastMatch || "—"} → ${itemPt(appState.currentMode,d.lastItem) || "—"}`,
        `pontuação: ${d.lastMatchScore != null ? Number(d.lastMatchScore).toFixed(2) : "—"}`,
        `gramática: ${d.grammarActive ? `sim (${d.grammarPhraseCount ?? "?"})` : "não"}${d.relaxedRecognition ? " · flexível" : ""}`,
        `orientação: ${d.orientationPerm ?? (d.orientationLock === "no-sensor" ? "sem sensor" : d.orientationLock ? "ativa" : "inativa")}${d.sensorSource ? ` · ${d.sensorSource}` : ""}${d.baselineReady != null ? ` · base:${d.baselineReady ? "ok" : "…"}` : ""}${d.lockSensitivity != null ? ` · sensib.:${d.lockSensitivity}` : ""}${d.lockAxisDeg != null ? ` · eixo:${d.lockAxisDeg}°` : ""}${d.orientEvents != null ? ` · oEv:${d.orientEvents}` : ""}${d.motionEvents != null ? ` · mEv:${d.motionEvents}` : ""}${d.lastDHoriz != null ? ` · dH:${Number(d.lastDHoriz).toFixed(0)} dV:${Number(d.lastDVert).toFixed(0)}` : ""}${d.lastDAlpha != null ? ` dA:${Number(d.lastDAlpha).toFixed(0)}` : ""}${d.gravityAngleDelta != null ? ` gΔ:${Number(d.gravityAngleDelta).toFixed(0)}` : ""}`,
      ].join(" · ");
      const wlArea = document.getElementById("voxel-settings-wordlist");
      if (wlArea && !wlArea.hidden) void refreshVoxelWordlistPanel(false);
    }

    /** @deprecated Use refreshVoxelDiagnostics */
    function refreshVoxelDevDiagnostics() {
      refreshVoxelDiagnostics();
    }

    function applyTiltSelectionHighlight(tileEl) {
      if (!tileEl) return;
      clearTiltSteerHighlight();
      document
        .querySelectorAll(".selected, .selected-color")
        .forEach((el) => {
          if (el.classList.contains("tilt-tile-locked")) return;
          el.classList.remove("selected", "selected-color");
        });
      tileEl.classList.add(getTiltTileSelectionClass());
    }

    function recordTiltPeekFromTile(tileEl) {
      const val = tileEl && tileEl.dataset && tileEl.dataset.value;
      if (val == null) return;
      const u = createGridItemObject(val);
      const mode = appState.currentMode;
      if (
        (setModuleLastPeek(mode, u), u && u.text)
      ) {
        let ph = u.text;
        typeof ph === "string" && (ph = { mode, n: ph });
        applyUrbanShamanPeekMeta(ph);
        const btSnap = buildBooktestPeekEntry(val);
        appState.peekHistory.unshift(btSnap || ph);
        if (appState.peekHistory.length > 5) appState.peekHistory.pop();
      }
    }

    function enumeratePlayingCards() {
      const suits = ["\u2660", "\u2665", "\u2663", "\u2666"];
      const values = [
        "A",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "J",
        "Q",
        "K",
      ];
      const cards = [];
      values.forEach((v) => {
        suits.forEach((s) => {
          cards.push(v + s);
        });
      });
      return cards;
    }

    const TILT_THEME_PICKER = {
      cards: {
        gridModClass: "tilt-picker-grid--cards",
        expectedCount: 52,
        ariaLabel: "Seletor de cartas do baralho completo",
        enumerate: enumeratePlayingCards,
        normalizeValue: (v) => formatCardString(v),
      },
    };

    function buildTiltThemePickerGrid(pickerMode) {
      const cfg = TILT_THEME_PICKER[pickerMode];
      if (!cfg) return false;
      const grid = document.getElementById("tilt-cards-picker-grid");
      if (!grid) return false;
      grid.innerHTML = "";
      grid.classList.remove("tilt-picker-grid--cards");
      grid.classList.add(cfg.gridModClass);
      grid.setAttribute("aria-label", cfg.ariaLabel);
      const items = cfg.enumerate();
      items.forEach((label, idx) => {
        const tile = document.createElement("div");
        tile.className = `box ${pickerMode} tilt-picker-cell`;
        const item = createGridItemObject(cfg.normalizeValue(label));
        At(tile, item, idx);
        grid.appendChild(tile);
      });
      return items.length === cfg.expectedCount;
    }

    /** TILT cards picker: cursor and delay-lock grace start on 7♥ (7H). */
    function findTiltCardsPickerSevenHTile() {
      const grid = document.getElementById("tilt-cards-picker-grid");
      if (!grid) return null;
      const sevenH = formatCardString("7H");
      return grid.querySelector(`.box[data-value="${CSS.escape(sevenH)}"]`);
    }

    function openTiltThemePicker(originTileEl, pickerMode) {
      appState._tiltThemePickerOriginTile = originTileEl || null;
      appState._tiltThemePickerMode = pickerMode || null;
      const overlay = document.getElementById("tilt-cards-picker-overlay");
      if (overlay) {
        overlay.style.display = "flex";
        overlay.classList.add("show");
        overlay.setAttribute("aria-hidden", "false");
      }
      document.body.classList.add("tilt-cards-picker-active");
    }

    function closeTiltThemePicker() {
      appState._tiltThemePickerOriginTile = null;
      appState._tiltThemePickerMode = null;
      const overlay = document.getElementById("tilt-cards-picker-overlay");
      const grid = document.getElementById("tilt-cards-picker-grid");
      if (grid) {
        grid.innerHTML = "";
        grid.classList.remove("tilt-picker-grid--cards");
      }
      if (overlay) {
        overlay.style.display = "none";
        overlay.classList.remove("show");
        overlay.setAttribute("aria-hidden", "true");
      }
      document.body.classList.remove("tilt-cards-picker-active");
    }

    function commitTiltThemePickerSelection(originTile, rawValue, pickerMode) {
      const cfg = TILT_THEME_PICKER[pickerMode];
      if (!cfg || !originTile || rawValue == null || rawValue === "") return;
      const item = createGridItemObject(cfg.normalizeValue(rawValue));
      At(originTile, item);
      lockTiltTileHighlight(originTile);
      recordTiltPeekFromTile(originTile);
      const navTiles = document.querySelectorAll(
        "#grid-container > .box:not(.flipped)",
      );
      const idx = Array.from(navTiles).indexOf(originTile);
      appState.tiltSelectedIndex = idx >= 0 ? idx : -1;
    }

    async function tryArmTiltThemePickerSession(tileEl, pickerMode) {
      const cfg = TILT_THEME_PICKER[pickerMode];
      if (!cfg) return false;
      const isTicker = appState.tiltNavKind === TILT_NAV_KIND_TICKER;
      const granted = await requestTiltOrientationPermissionFromGesture(tileEl);
      if (!granted) {
        vibrate(100);
        return false;
      }
      ensureTiltOrientationListener();

      openTiltThemePicker(tileEl, pickerMode);
      if (!buildTiltThemePickerGrid(pickerMode)) {
        closeTiltThemePicker();
        return false;
      }

      vibrate(40);

      let tiltStartTile;
      if (!isTicker) {
        tiltStartTile = findTiltCardsPickerSevenHTile();
        if (!tiltStartTile) {
          closeTiltThemePicker();
          return false;
        }
      }

      const sens = appState.tiltSensitivity;
      const started = startTiltNavigationSession({
        appState,
        navKind: appState.tiltNavKind,
        navContainerId: "tilt-cards-picker-grid",
        startCursorAtGridCenter: false,
        startTileEl: tiltStartTile,
        sensitivity: sens,
        sensitivityHoriz: sens,
        sensitivityVert: sens,
        onSelectionChange: (tile, index) => {
          appState.tiltSelectedIndex = index;
          applyTiltSelectionHighlight(tile);
          if (appState.isVibrationEnabled && !isTicker) vibrate(20);
        },
        onSessionEnd: (reason, lockedTile) => {
          appState.tiltSessionActive = false;
          const originTile = appState._tiltThemePickerOriginTile;
          const mode = appState._tiltThemePickerMode || pickerMode;
          if (reason === "idle") {
            const pickedVal =
              lockedTile && lockedTile.dataset ? lockedTile.dataset.value : null;
            closeTiltThemePicker();
            clearTiltSelectionHighlight();
            if (pickedVal && originTile) {
              commitTiltThemePickerSelection(originTile, pickedVal, mode);
            }
            appState.tiltPrimed = false;
            refreshTiltUi();
            if (appState.isVibrationEnabled) vibrate(30);
            return;
          }
          closeTiltThemePicker();
          const clearPrime =
            reason === "shuffle" ||
            reason === "theme-swipe" ||
            reason === "theme-change" ||
            reason === "mode-change" ||
            reason === "toggle-off";
          if (clearPrime) appState.tiltPrimed = false;
          if (reason !== "re-arm") {
            appState.tiltSelectedIndex = -1;
            clearTiltSelectionHighlight();
          }
          refreshTiltUi();
        },
      });
      if (started) {
        appState.tiltPrimed = false;
        refreshTiltUi();
      } else {
        closeTiltThemePicker();
      }
      return started;
    }

    async function tryArmTiltSessionFromTileTap(tileEl) {
      if (!canUseTiltNavigation(appState)) return false;
      if (appState.operationalMode !== "tilt") return false;
      if (!isTiltSessionActive() && !appState.tiltPrimed) return false;

      if (isTiltSessionActive()) stopTiltSession("re-arm");
      clearTiltTileLocks();

      if (appState.isForceMode) return false;
      if (appState.pendingCardValue) return false;

      if (appState.currentMode === "cards") {
        return tryArmTiltThemePickerSession(tileEl, "cards");
      }

      const isTicker = appState.tiltNavKind === TILT_NAV_KIND_TICKER;
      const granted = await requestTiltOrientationPermissionFromGesture(tileEl);
      if (!granted) {
        vibrate(100);
        return false;
      }
      ensureTiltOrientationListener();

      recordTiltPeekFromTile(tileEl);
      if (!isTicker) applyTiltSelectionHighlight(tileEl);
      vibrate(40);

      const sens = appState.tiltSensitivity;
      const started = startTiltNavigationSession({
        appState,
        navKind: appState.tiltNavKind,
        startTileEl: tileEl,
        sensitivity: sens,
        sensitivityHoriz: sens,
        sensitivityVert: sens,
        onSelectionChange: (tile, index) => {
          appState.tiltSelectedIndex = index;
          applyTiltSelectionHighlight(tile);
          if (appState.isVibrationEnabled && !isTicker) vibrate(20);
        },
        onSessionEnd: (reason, lockedTile) => {
          appState.tiltSessionActive = false;
          if (reason === "idle") {
            finishTiltSessionFromIdle(lockedTile);
            return;
          }
          const clearPrime =
            reason === "shuffle" ||
            reason === "theme-swipe" ||
            reason === "theme-change" ||
            reason === "mode-change" ||
            reason === "toggle-off";
          if (clearPrime) appState.tiltPrimed = false;
          if (reason !== "re-arm") {
            appState.tiltSelectedIndex = -1;
            clearTiltSelectionHighlight();
          }
          refreshTiltUi();
        },
      });
      if (started) {
        appState.tiltPrimed = false;
        refreshTiltUi();
      }
      return started;
    }

    function ce() {
      refreshPeekHistoryTiltUi();
      let t = document.getElementById("peek-history-list");
      updatePeekHistorySessionStatus();
      if (((t.innerHTML = ""), appState.peekHistory.length === 0)) {
        t.innerHTML =
          '<div class="peek-history-empty">Sem histórico</div>';
        return;
      }
      (appState.peekHistory.forEach((o) => {
        let s = document.createElement("div");
        s.className = "peek-history-item";
        let n = o;
        let emojiCandidate = null;
        if (typeof o === "string") {
          emojiCandidate = o;
        } else if (o && typeof o === "object") {
          if (typeof o.n === "string") emojiCandidate = o.n;
          else if (typeof o.text === "string") emojiCandidate = o.text;
        }
        if (typeof o == "object")
          if (
            o.n &&
            o.svg &&
            (o.mode === "esp" ||
              (!o.mode && appState.currentMode === "esp"))
          )
            n = `<div style="display:flex; align-items:center; justify-content:center; gap:20px;">
                                        <div style="display:flex; align-items:center; justify-content:center;">${o.svg.replace('class="esp-svg"', 'style="height: 4.5vh; display: block;"')}</div>
                                         <span>${o.n}</span>
                                        </div>`;
          else if (o.n && o.svg)
            n = shamanNoteEscape(String(o.n));
          else if (
            typeof o == "object" &&
            o.btKind === "page" &&
            o.n
          ) {
            n = `<div class="peek-history-booktest"><strong>p.${shamanNoteEscape(String(o.n))}</strong><div class="peek-history-booktest-sub">Word: ${shamanNoteEscape(o.btWord || "—")}</div></div>`;
          } else if (
            typeof o == "object" &&
            o.btKind === "word" &&
            o.n
          ) {
            n = `<div class="peek-history-booktest"><strong>${shamanNoteEscape(String(o.n))}</strong><div class="peek-history-booktest-sub">Page: ${shamanNoteEscape(o.btPage || "—")}</div></div>`;
          } else if (
            (o.mode === "jngl" || o.mode === "scrubble") &&
            (o.jnglWord || o.scrubbleWord) &&
            o.n
          ) {
            n = `<div class="peek-history-jngl-word"><span class="peek-history-jngl-word-label">Palavra</span><strong class="peek-history-jngl-word-text">${shamanNoteEscape(String(o.n))}</strong></div>`;
          } else if (o.mode === "fmp" && (o.fmpSrc || o.n)) {
            let fmpImg = o.fmpSrc
              ? String(o.fmpSrc)
              : "assets/fmp/" + String(o.n || "") + "-source.webp";
            n =
              '<div class="peek-history-percell" style="display:flex;align-items:center;justify-content:center;width:100%;">' +
              '<div style="width:7vh;height:10.5vh;border-radius:4px;overflow:hidden;border:1px solid #444;flex-shrink:0;background:#111;">' +
              '<img src="' +
              fmpImg.replace(/&/g, "&amp;").replace(/"/g, "&quot;") +
              '" alt="" style="width:100%;height:100%;object-fit:contain;display:block;"/>' +
              "</div></div>";
          } else if (
            o.n != null &&
            o.mode &&
            appState.DATA[o.mode] &&
            appState.DATA[o.mode].perCellBlobs
          ) {
            let i = appState.DATA[o.mode],
              r = i.items.indexOf(o.n);
            if (r !== -1) {
              let srcUrl = i._objectUrls && i._objectUrls[r];
              let imgSrc = srcUrl ? String(srcUrl) : AppConstants.TRANSPARENT_PXL;
              n =
                '<div class="peek-history-percell" style="display:flex;align-items:center;justify-content:center;gap:12px;width:100%;flex-wrap:wrap;">' +
                '<div style="width:4.5vh;height:4.5vh;border-radius:4px;overflow:hidden;border:1px solid #444;flex-shrink:0;background:#0a0a0a;">' +
                '<img src="' +
                imgSrc.replace(/&/g, "&amp;").replace(/"/g, "&quot;") +
                '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;"/>' +
                "</div>" +
                '<span style="font-size:14px;max-width:100%;word-break:break-word;">' +
                shamanNoteEscape(String(o.n)) +
                "</span></div>";
            } else
              n = shamanNoteEscape(String(o.n));
          } else if (o.n && appState.DATA[o.mode] && (appState.DATA[o.mode].src || appState.DATA[o.mode].sources)) {
            let i = appState.DATA[o.mode],
              r = i.items.indexOf(o.n);
            if (r !== -1) {
              let src, cols, rows;
              if (i.sources && i.sources.length > 0) {
                let totalCells = i.sources[0].cols * i.sources[0].rows,
                  sourceIndex = Math.floor(r / totalCells),
                  source = i.sources[sourceIndex] || i.sources[0],
                  cellInSource = r % totalCells;
                src = source.src;
                cols = source.cols;
                rows = source.rows;
                r = cellInSource;
              } else {
                src = i.src;
                cols = i.cols || 5;
                rows = i.rows || 5;
              }
              let f = Math.floor(r / cols),
                u = ((r % cols) / (cols - 1)) * 100,
                d = (f / (rows - 1)) * 100;
              let bgColor =
                o.mode === "science" ||
                o.mode === "dead_or_alive" ||
                o.mode === "jngl" ||
                o.mode === "scrubble"
                  ? "#fff"
                  : "#000";
              let usMeta = "";
              let capAttr = "";
              if (o.mode === "urban_shaman" && o.usKeyword && o.usEmotion) {
                usMeta = `<div class="peek-history-urban-shaman-meta"><strong>${shamanNoteEscape(o.usKeyword)}</strong><div class="peek-history-urban-shaman-emotion">${shamanNoteEscape(o.usEmotion)}</div></div>`;
                capAttr = ' class="peek-history-urban-shaman-caption"';
              }
              n = `<div style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; width:100%;"><div style="display:flex; align-items:center; justify-content:center; gap:20px;">
                                             <div style="width: 4.5vh; height: 4.5vh; background: ${bgColor}; border: 1px solid #333; display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: 4px;">
                                                <img src="${AppConstants.TRANSPARENT_PXL}" style="width: 100%; height: auto; max-width: 100%; max-height: 100%; aspect-ratio: 1/1; object-fit: contain; background-image: url('${src}'); background-size: ${cols * 100}% ${rows * 100}%; background-position: ${u}% ${d}%; background-repeat: no-repeat;">
                                             </div>
                                             <span${capAttr}>${shamanNoteEscape(itemPt(o.mode,o.n))}</span>
                                            </div>${usMeta}</div>`;
            } else n = o.n;
          } else
            o.appState && o.n
              ? (n = `${o.appState} ${itemPt(o.mode || appState.currentMode,o.n)}`)
              : o.n != null
                ? (n = shamanNoteEscape(String(o.n)))
                : o.text && (n = o.text);
        if (
          typeof emojiCandidate === "string" &&
          appState.DATA.emojis &&
          Array.isArray(appState.DATA.emojis.items) &&
          appState.DATA.emojis.items.includes(emojiCandidate)
        ) {
          let officialRaw = getEmojiOfficialName(emojiCandidate);
          let officialUi = itemPt("emojis",emojiCandidate) || formatEmojiOfficialNameForUi(officialRaw);
          n = `<div class="peek-history-emoji-layout"><span class="peek-history-emoji-glyph">${shamanNoteEscape(emojiCandidate)}</span><div class="peek-history-emoji-details"><div class="peek-history-emoji-official-name">${shamanNoteEscape(officialUi || "Emoji")}</div><div class="peek-history-emoji-quinta-slot"></div></div></div>`;
        }
        (typeof n == "string" &&
          n.startsWith("#") &&
          (n.length === 4 || n.length === 7) &&
          (n = `<div style="display:inline-block; width: 4.5vh; height: 4.5vh; border-radius: 5px; background-color: ${n}; border: 1px solid rgba(255,255,255,0.3); vertical-align: middle;"></div>`),
          (s.innerHTML = finalizePeekHistoryItemHtml(String(n), o)),
          t.appendChild(s));
      }));
    }
    function clearPeekHistoryOnly() {
      appState.peekHistory = [];
      ce();
      vibrate(30);
    }
    function triggerPeekHistoryResetShake() {
      let modalContent = document.querySelector("#peek-history-modal .peek-history-modal-content");
      if (!modalContent) return;
      modalContent.classList.remove("peek-history-shake");
      void modalContent.offsetWidth;
      modalContent.classList.add("peek-history-shake");
      if (appState._peekResetShakeTimer) clearTimeout(appState._peekResetShakeTimer);
      appState._peekResetShakeTimer = setTimeout(() => {
        modalContent.classList.remove("peek-history-shake");
        appState._peekResetShakeTimer = null;
      }, 320);
    }
    function handlePeekHistoryResetSlider(sliderEl) {
      if (!sliderEl) return;
      let sliderValue = Number(sliderEl.value);
      if (!Number.isFinite(sliderValue) || sliderValue < 100) return;
      sliderEl.value = "0";
      no();
      triggerPeekHistoryResetShake();
    }
    function handlePeekHistoryResetSliderRelease(sliderEl) {
      if (!sliderEl) return;
      let sliderValue = Number(sliderEl.value);
      if (!Number.isFinite(sliderValue)) {
        sliderEl.value = "0";
        return;
      }
      if (sliderValue < 100) sliderEl.value = "0";
    }
    function cleanupUltramemSwapOverlay() {
      try {
        if (typeof appState._ultramemSwapCleanup === "function") {
          let fn = appState._ultramemSwapCleanup;
          appState._ultramemSwapCleanup = null;
          fn();
        }
      } catch (e) {
        /* ignore */
      }
      let layer = document.getElementById("ultramem-swap-layer");
      layer && layer.parentNode && layer.parentNode.removeChild(layer);
      document.querySelectorAll(".box.ultramem-swap-source-hidden").forEach((el) =>
        el.classList.remove("ultramem-swap-source-hidden"),
      );
    }
    function invalidateUltramemSwapAnimation() {
      cleanupUltramemSwapOverlay();
      appState.ultramemAnimTicket = (appState.ultramemAnimTicket | 0) + 1;
      window.ultramemDelaying = false;
      appState.ultramemFirstTile = null;
    }
    function no() {
      let resetSlider = document.getElementById("peek-history-reset-slider");
      resetSlider && (resetSlider.value = "0");
      (invalidateUltramemSwapAnimation(),
        (appState.ultramemGrid = null),
        (appState.ultramemSwappedIndices = []),
        (appState.memdeckCueMode = false),
        (appState.memdeckCueStep = 0),
        (appState.memdeckCuedValue = null),
        (appState.memdeckCuedCard = null),
        (appState.memdeckCueDisplayCard = null),
        (appState.memdeckStackOffset = 0),
        (appState.IRLtopcard = null),
        (appState.memdeckCard = null),
        (appState.memdeckNum = null),
        (appState.memdeckForcePrimed = false),
        (appState.memdeckPendingArmModule = null),
        (appState.memdeckPendingDisplayValue = null),
        (appState.memdeckPostForceResetPending = false),
        (appState.memdeckHasFreshCapture = false),
        (appState.memdeckFullStackMode = false),
        (appState.memdeckFullStackStartIndex = 0),
        resetUserListFullStackMode(),
        (appState.peekHistory = []),
        ce());
      ((appState.jnglPath = []),
        jnglStripChainClasses(),
        jnglSyncChainActiveClass());
      if (appState._jnglSvgEl) {
        let svg = appState._jnglSvgEl;
        while (svg.firstChild) svg.removeChild(svg.firstChild);
      }
      (document.querySelectorAll(".box").forEach((t) => {
        t.classList.remove(
          "flipped",
          "selected",
          "selected-color",
          "selected-pateo",
          "marked",
          "ultramem-swapped",
          "ultramem-swap-source-hidden",
          "back-red-suit",
          "jngl-chain",
          "radial-peek",
        );
      }),
        Object.keys(appState.MODULE_STATES).forEach((m) =>
          setModuleLastPeek(m, null),
        ),
        (appState.peekShufflesRemaining = null),
        vibrate(40),
        UG());
    }
    function UG() {
      let g = document.getElementById("grid-container");
      g &&
        g.classList.toggle(
          "has-selection",
          !!g.querySelector(
            ".selected, .selected-color, .box.jngl-box.jngl-chain",
          ),
        );
    }
    function buildMovieZoomMetadataHtml(itemLabel, details) {
      let title = itemLabel.replace(/\s*\(\d{4}\)\s*$/, "").trim() || itemLabel;
      let yearMatch = itemLabel.match(/\((\d{4})\)/);
      let year = yearMatch ? yearMatch[1] : "";
      let d = details && typeof details === "object" ? details : {};
      let metaParts = [];
      if (year) metaParts.push(year);
      if (d.runtime && d.runtime !== "—") metaParts.push(d.runtime);
      if (d.genres && d.genres !== "—") metaParts.push(d.genres);
      if (d.director && d.director !== "Unknown" && d.director !== "See Wikipedia") {
        metaParts.push(d.director);
      }
      let metaRow = metaParts.map((p) => shamanNoteEscape(String(p))).join(" · ");
      let ratingRow =
        d.rating && Number(d.rating) > 0
          ? `<div class="sprite-zoom-poster-rating">★ ${shamanNoteEscape(String(d.rating))}</div>`
          : "";
      let overview = d.overview ? shamanNoteEscape(String(d.overview)) : "";
      return `
            <div class="sprite-zoom-poster-title">${shamanNoteEscape(title)}</div>
            ${metaRow ? `<div class="sprite-zoom-poster-meta">${metaRow}</div>` : ""}
            ${ratingRow}
            <div class="sprite-zoom-poster-label">SINOPSE</div>
            <div class="sprite-zoom-poster-body" role="textbox" aria-readonly="true" tabindex="0">${overview}</div>
          `;
    }
    function openSpriteZoomOverlay(t) {
      let img = t.querySelector("img.sprite-img");
      if (!img) return;
      if (appState.currentMode === "camera") return;
      let overlay = document.getElementById("urban_shaman-overlay");
      let overlayImg = document.getElementById("urban_shaman-overlay-img");
      let metadata = document.getElementById("urban_shaman-metadata");
      let mode = appState.currentMode;

      if (mode === "fmp") {
        overlay.classList.remove(
          "sprite-zoom-variant--urban",
          "sprite-zoom-variant--poster",
        );
        overlay.classList.add("sprite-zoom-variant--species", "sprite-zoom-variant--fmp");
        overlayImg.style.cssText = "";
        overlayImg.src = img.currentSrc || img.src || AppConstants.TRANSPARENT_PXL;
        overlayImg.style.objectFit = "contain";
        metadata.innerHTML = "";
        overlay.style.display = "flex";
        void overlay.offsetWidth;
        overlay.classList.add("show");
        vibrate(60);
        return;
      }

      let itemLabel = t.dataset.value || "";

      if (mode === "user_photos") {
        overlay.classList.remove("sprite-zoom-variant--urban");
        overlay.classList.add("sprite-zoom-variant--species");
        overlayImg.style.cssText = "";
        overlayImg.src = img.currentSrc || img.src || AppConstants.TRANSPARENT_PXL;
        overlayImg.style.objectFit = "contain";
        metadata.innerHTML = `
            <div class="sprite-zoom-species-title">${shamanNoteEscape(itemPt(mode,itemLabel))}</div>
            <div class="sprite-zoom-species-label">LEGENDA</div>
            <div class="sprite-zoom-species-body" role="textbox" aria-readonly="true" tabindex="0">Edite a legenda da sua foto em Ajustes → Escolher tema → Minhas fotos</div>
          `;
        overlay.style.display = "flex";
        void overlay.offsetWidth;
        overlay.classList.add("show");
        vibrate(60);
        return;
      }

      if (isMoviePosterTheme(mode)) {
        let movieTheme = appState.DATA[mode];
        let details =
          movieTheme &&
          movieTheme.itemAnnotations &&
          movieTheme.itemAnnotations[itemLabel];
        let posterSrc =
          movieTheme &&
          movieTheme.posterPaths &&
          movieTheme.posterPaths[itemLabel];
        overlay.classList.remove(
          "sprite-zoom-variant--urban",
          "sprite-zoom-variant--species",
        );
        overlay.classList.add("sprite-zoom-variant--poster");
        overlayImg.style.cssText = "";
        overlayImg.src = posterSrc || AppConstants.TRANSPARENT_PXL;
        overlayImg.style.objectFit = "cover";
        metadata.innerHTML = buildMovieZoomMetadataHtml(itemLabel, details);
        overlay.style.display = "flex";
        void overlay.offsetWidth;
        overlay.classList.add("show");
        vibrate(60);
        return;
      }

      overlayImg.style.backgroundImage = img.style.backgroundImage;
      overlayImg.style.backgroundPosition = img.style.backgroundPosition;
      overlayImg.style.backgroundSize = img.style.backgroundSize;
      overlayImg.src = AppConstants.TRANSPARENT_PXL;
      overlayImg.style.backgroundRepeat = "no-repeat";

      overlay.classList.remove(
        "sprite-zoom-variant--urban",
        "sprite-zoom-variant--species",
        "sprite-zoom-variant--poster",
      );

      let captionTheme = appState.DATA[mode];
      let captionAnnotations =
        captionTheme && captionTheme.itemAnnotations;
      if (captionAnnotations && !isMoviePosterTheme(mode)) {
        overlay.classList.add("sprite-zoom-variant--species");
        let ann = captionAnnotations[itemLabel];
        let body = ann != null ? String(ann) : "";
        let captionLabel =
          mode === "lgbt_history" ? "SOBRE" : mode === "nl" ? "PORTUGUÊS" : "DETALHES";
        metadata.innerHTML = `
            <div class="sprite-zoom-species-title">${shamanNoteEscape(itemPt(mode,itemLabel))}</div>
            <div class="sprite-zoom-species-label">${captionLabel}</div>
            <div class="sprite-zoom-species-body" role="textbox" aria-readonly="true" tabindex="0">${shamanNoteEscape(body)}</div>
          `;
      } else {
        overlay.classList.add("sprite-zoom-variant--urban");
        let randomID = Math.floor(100 + Math.random() * 900);
        let now = new Date();
        let months = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
        let dateStr = `${now.getDate()} DE ${months[now.getMonth()]} DE ${now.getFullYear()}`;
        let timeStr = now.toLocaleTimeString("pt-BR", { hour: '2-digit', minute: '2-digit' });

        let watsonNote = getUrbanShamanWatsonNote(itemLabel);
        let noteInner = watsonNote
          ? `<strong>${shamanNoteEscape(watsonNote.keyword)}</strong> \u2014 ${shamanNoteEscape(watsonNote.sentence)}`
          : "";

        metadata.innerHTML = `
            <div style="font-weight: 600; margin-bottom: 2px;">DSC0${randomID}.JPG</div>
            <div style="font-size: 12px; opacity: 0.8;">${dateStr}  &bull;  ${timeStr}  &bull;  4032 &times; 3024  &bull;  12.2 MP</div>
            <div class="urban-shaman-note-label">NOTA</div>
            <div class="urban-shaman-note-field" role="textbox" aria-readonly="true" tabindex="0">${noteInner}</div>
          `;
      }

      overlay.style.display = "flex";
      void overlay.offsetWidth;
      overlay.classList.add("show");
      vibrate(60);
    }
    window.openUrbanShamanZoom = openSpriteZoomOverlay;
    window.openSpriteZoomOverlay = openSpriteZoomOverlay;
    window.closeUrbanShamanZoom = function () {
      let overlay = document.getElementById("urban_shaman-overlay");
      overlay.classList.add("zoom-out");
      setTimeout(() => {
        overlay.classList.remove(
          "show",
          "zoom-out",
          "sprite-zoom-variant--urban",
          "sprite-zoom-variant--species",
          "sprite-zoom-variant--poster",
          "sprite-zoom-variant--fmp",
        );
        overlay.style.display = "none";
      }, 300);
    };
    function ht() {
      if (appState.operationalMode === "voxel") return !1;
      if (appState.operationalMode === "wavelength") return !1;
      return appState.isPateoManualMode || appState.isPateoAutoMode
        ? !1
        : appState.operationalMode === "force_only"
          ? !appState.forceHasBeenUsed
          : appState.operationalMode === "force_random"
            ? appState.forceAvailable
            : isFullRangeFamilyMode()
              ? appState.isForceMode && !appState.forceHasBeenUsed
              : appState.isForceMode;
    }
    function Et(t) {
      return (
        z.chess.items.find(
          (s) => s.n.toLowerCase() === t.toLowerCase(),
        ) || z.chess.items[1]
      );
    }
    function vibrate(t) {
      (appState.isVibrationEnabled && navigator.vibrate && navigator.vibrate(t),
        UG());
    }
    var _gridCameraStream = null;
    var _gridCameraFacing = "environment";
    var _cameraShutterBusy = !1;
    var _cameraLiveUserArmed = !1;
    const CAMERA_GRID_REVISION = "camera-grid-v3";
    /** Bumped on stop so in-flight getUserMedia results are discarded. */
    var _gridCameraGeneration = 0;
    /** Serializes camera open so rapid UI/sync calls do not stack parallel getUserMedia (causes NotReadableError spam). */
    var _gridCameraAcquireChain = Promise.resolve();
    function xGridCameraShouldRunLive() {
      return (
        appState.currentMode === "camera" &&
        appState._cameraViewMode === "live" &&
        _cameraLiveUserArmed &&
        appState.operationalMode !== "tilt" &&
        !document.hidden
      );
    }
    function xArmCameraLivePreviewIfEligible() {
      if (appState.currentMode !== "camera") return;
      if (appState.operationalMode === "tilt") return;
      xSyncCameraViewModeFromData();
      if (appState._cameraViewMode === "live") {
        _cameraLiveUserArmed = !0;
        xStartCameraForGrid();
      }
    }
    function xSetCameraShutterDisabled(disabled) {
      let btn = document.getElementById("camera-shutter");
      if (!btn) return;
      btn.disabled = !!disabled;
      btn.setAttribute("aria-busy", disabled ? "true" : "false");
    }
    function xHideCameraFreezeFrame() {
      let img = document.getElementById("camera-freeze-img");
      if (img) {
        img.removeAttribute("src");
        img.hidden = !0;
      }
      document.body && document.body.classList.remove("camera--freeze");
    }
    function xShowCameraFreezeFrame(canvas) {
      let wrap = document.getElementById("grid-wrap");
      if (!wrap || !canvas) return;
      let img = document.getElementById("camera-freeze-img");
      if (!img) {
        img = document.createElement("img");
        img.id = "camera-freeze-img";
        img.className = "camera-freeze-img";
        img.alt = "";
        let grid = document.getElementById("grid-container");
        wrap.insertBefore(img, grid || null);
      }
      let srcCanvas = canvas;
      if (_gridCameraFacing === "user") {
        let mc = document.createElement("canvas");
        mc.width = canvas.width;
        mc.height = canvas.height;
        let mctx = mc.getContext("2d");
        if (mctx) {
          mctx.translate(mc.width, 0);
          mctx.scale(-1, 1);
          mctx.drawImage(canvas, 0, 0);
          srcCanvas = mc;
        }
      }
      img.src = srcCanvas.toDataURL("image/jpeg", 0.92);
      img.hidden = !1;
      document.body && document.body.classList.add("camera--freeze");
    }
    function xStopGridCameraStream() {
      _gridCameraGeneration += 1;
      if (_gridCameraStream) {
        _gridCameraStream.getTracks().forEach((t) => t.stop());
        _gridCameraStream = null;
      }
      let v = document.getElementById("camera-grid-video");
      if (v) {
        const src = v.srcObject;
        if (src && src.getTracks) {
          src.getTracks().forEach((t) => t.stop());
        }
        v.srcObject = null;
        v.classList.remove("camera-grid-video--mirror");
      }
    }
    function xGridVideoHasLiveTracks(v) {
      const o = v && v.srcObject;
      if (!o || !o.getTracks) return !1;
      return o.getTracks().some((t) => t.readyState === "live");
    }
    async function xAcquireGridCameraStream() {
      if (!_cameraLiveUserArmed || !window.__sbBootRenderDone) {
        const blocked = new Error("A prévia será liberada ao abrir a câmera");
        blocked.name = "CameraStreamBlocked";
        throw blocked;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Câmera indisponível, use HTTPS ou localhost");
      }
      const facing = _gridCameraFacing;
      const attempts = [
        {
          audio: !1,
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        { audio: !1, video: { facingMode: { ideal: facing } } },
        { audio: !1, video: { facingMode: facing } },
        { audio: !1, video: { width: { ideal: 1280 }, height: { ideal: 720 } } },
        { audio: !1, video: !0 },
      ];
      let last = null;
      for (const c of attempts) {
        try {
          return await navigator.mediaDevices.getUserMedia(c);
        } catch (e) {
          last = e;
        }
      }
      if (navigator.mediaDevices.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const cams = devices.filter(
            (d) => d.kind === "videoinput" && d.deviceId,
          );
          for (const d of cams) {
            for (const exact of [!1, !0]) {
              try {
                return await navigator.mediaDevices.getUserMedia({
                  audio: !1,
                  video: exact
                    ? { deviceId: { exact: d.deviceId } }
                    : { deviceId: { ideal: d.deviceId } },
                });
              } catch (e) {
                last = e;
              }
            }
          }
        } catch (e) {
          last = e;
        }
      }
      throw last || new Error("Falha ao acessar a câmera");
    }
    function xStartCameraForGrid() {
      if (!xGridCameraShouldRunLive()) {
        xStopGridCameraStream();
        return;
      }
      let v = document.getElementById("camera-grid-video");
      if (!v) return;
      _gridCameraAcquireChain = _gridCameraAcquireChain
        .then(() => xStartCameraForGridWork(v))
        .catch(() => {});
    }
    async function xStartCameraForGridWork(v) {
      const gen = _gridCameraGeneration;
      if (!xGridCameraShouldRunLive()) {
        xStopGridCameraStream();
        return;
      }
      // Mirror selfie (front) camera for an intuitive viewfinder.
      v.classList.toggle("camera-grid-video--mirror", _gridCameraFacing === "user");
      if (xGridVideoHasLiveTracks(v)) {
        if (!xGridCameraShouldRunLive()) {
          xStopGridCameraStream();
          return;
        }
        try {
          await v.play();
        } catch (e) { }
        return;
      }
      xStopGridCameraStream();
      _gridCameraGeneration = gen;
      await new Promise((r) => setTimeout(r, 120));
      if (gen !== _gridCameraGeneration || !xGridCameraShouldRunLive()) {
        return;
      }
      try {
        const stream = await xAcquireGridCameraStream();
        if (gen !== _gridCameraGeneration || !xGridCameraShouldRunLive()) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        _gridCameraStream = stream;
        v.setAttribute("playsinline", "");
        v.muted = !0;
        v.srcObject = _gridCameraStream;
        // Re-apply after restart: xStopGridCameraStream clears srcObject before new stream attach.
        v.classList.toggle("camera-grid-video--mirror", _gridCameraFacing === "user");
        await v.play();
        sbHideMediaToast();
      } catch (e) {
        if (e && e.name === "CameraStreamBlocked") return;
        console.warn("Prévia da câmera", e);
        const name = e && e.name ? String(e.name) : "";
        const friendly =
          name === "NotAllowedError" || name === "PermissionDeniedError"
            ? "Acesso à câmera negado, permita o uso da câmera neste site e tente novamente"
            : name === "NotReadableError" || name === "TrackStartError"
              ? "Câmera ocupada ou indisponível, feche os outros apps que usam a câmera e tente novamente"
              : "Falha ao iniciar a câmera, use HTTPS ou localhost e verifique as permissões";
        sbShowMediaToast(friendly, () => xStartCameraForGrid());
      }
    }
    function xSyncCameraViewModeFromData() {
      if (appState.currentMode !== "camera") return;
      if (appState.operationalMode === "tilt") {
        appState._cameraViewMode = "tiles";
        return;
      }
      let cam = appState.DATA && appState.DATA.camera;
      let u = cam && cam._objectUrls;
      let has =
        u && u[0] && String(u[0]).indexOf("blob:") === 0;
      appState._cameraViewMode = has ? "tiles" : "live";
    }
    function xSyncCameraUI() {
      let bar = document.getElementById("camera-bottom-bar");
      let live = document.getElementById("camera-bottom-live");
      let tiles = document.getElementById("camera-bottom-tiles");
      let chrome = document.getElementById("camera-chrome");
      if (appState.operationalMode === "tilt") {
        clearCameraOperationalChrome();
        return;
      }
      if (appState.currentMode !== "camera") {
        if (bar) bar.hidden = !0;
        if (chrome) chrome.hidden = !0;
        if (document.body) {
          document.body.classList.remove(
            "camera--previewing",
            "camera-tiles-mode",
            "camera-mode-active",
          );
        }
        xStopGridCameraStream();
        return;
      }
      if (document.body) {
        document.body.classList.add("camera-mode-active");
        document.body.classList.toggle(
          "camera--previewing",
          appState._cameraViewMode === "live",
        );
        document.body.classList.toggle(
          "camera-tiles-mode",
          appState._cameraViewMode === "tiles",
        );
      }
      if (chrome) chrome.hidden = !1;
      if (bar) bar.hidden = !1;
      if (tiles) {
        tiles.hidden = !1;
        let sh = document.getElementById("camera-tiles-shuffle"),
          re = document.getElementById("camera-tiles-reset"),
          nw = document.getElementById("camera-tiles-new");
        let onLive = appState._cameraViewMode === "live";
        [sh, re].forEach((btn) => {
          if (!btn) return;
          btn.disabled = onLive;
        });
        if (nw) nw.disabled = !1;
      }
      if (appState._cameraViewMode === "live") {
        if (live) live.hidden = !1;
        if (!xGridCameraShouldRunLive()) {
          xStopGridCameraStream();
        }
      } else {
        if (live) live.hidden = !0;
        xStopGridCameraStream();
      }
    }
    function applyShuffleBtnLabelFromConfig(btn) {
      if (!btn) return;
      btn.innerHTML = "";
      if (appState.btnConfig.type === "icon") {
        btn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>';
        return;
      }
      if (appState.btnConfig.type === "custom") {
        btn.innerText = appState.btnConfig.value.toUpperCase();
        return;
      }
      btn.innerText = "EMBARALHAR";
    }
    function syncUIState() {
      let t = document.getElementById("randomise-btn");
      let shakeGridFill = shouldUseShakeShuffleGridExpansion();
      if (document.body) {
        document.body.classList.toggle("shake-shuffle-grid-fill", shakeGridFill);
      }
      if (t && shakeGridFill) {
        t.style.display = "none";
        jnglUpdateWordBar();
        xSyncCameraUI();
        window.updateGridModifierUI && window.updateGridModifierUI();
        return;
      }
      if (appState.isMaxMode && appState.maxPhase === 3) {
        t.style.display = "none";
      } else if (appState.isMaxMode && appState.maxPhase >= 4) {
        t.innerHTML = '<div>voltar ao início do experimento</div>';
        t.style.display = "block";
      } else if (appState.isMaxMode && appState.maxForceUsed) {
        t.innerHTML = '<div>avançar para a próxima fase</div>';
        t.style.display = "block";
      } else if (appState.isMaxMode || appState.currentMode === "science") {
        t.innerHTML = '<div>embaralhar conjunto</div><div class="science-seed">semente aleatória: 1375937368</div>';
        t.style.display = "block";
        t.classList.remove("urban_shaman-shuffle", "jngl-shuffle", "tactical-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle", "wedding_lux-shuffle", "wedding_rustique-shuffle", "wedding_indian-shuffle", "wedding_goth-shuffle");
      } else if (appState.currentMode === "dead_or_alive") {
        // Dead or Alive uses a full-bleed image button via CSS; never show text/icon/custom label.
        t.innerHTML = "";
        t.innerText = "";
        t.removeAttribute("aria-label");
        t.style.display = "block";
        t.classList.remove("urban_shaman-shuffle", "jngl-shuffle", "tactical-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle", "wedding_lux-shuffle", "wedding_rustique-shuffle", "wedding_indian-shuffle", "wedding_goth-shuffle");
      } else if (appState.currentMode === "urban_shaman" || appState.currentMode === "user_photos") {
        t.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom:0"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg><span>Embaralhar álbum</span>';
        t.style.display = "flex";
        t.classList.add("urban_shaman-shuffle");
        t.classList.remove("jngl-shuffle", "tactical-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle", "wedding_lux-shuffle", "wedding_rustique-shuffle", "wedding_indian-shuffle", "wedding_goth-shuffle");
      } else if (appState.currentMode === "wedding_lux") {
        applyShuffleBtnLabelFromConfig(t);
        t.removeAttribute("aria-label");
        t.style.display = "flex";
        t.classList.remove("urban_shaman-shuffle", "jngl-shuffle", "tactical-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle");
        t.classList.add("wedding_lux-shuffle");
      } else if (appState.currentMode === "wedding_rustique") {
        applyShuffleBtnLabelFromConfig(t);
        t.removeAttribute("aria-label");
        t.style.display = "flex";
        t.classList.remove("urban_shaman-shuffle", "jngl-shuffle", "tactical-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle", "wedding_lux-shuffle", "wedding_indian-shuffle", "wedding_goth-shuffle");
        t.classList.add("wedding_rustique-shuffle");
      } else if (appState.currentMode === "wedding_indian") {
        applyShuffleBtnLabelFromConfig(t);
        t.removeAttribute("aria-label");
        t.style.display = "flex";
        t.classList.remove("urban_shaman-shuffle", "jngl-shuffle", "tactical-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle", "wedding_lux-shuffle", "wedding_rustique-shuffle");
        t.classList.add("wedding_indian-shuffle");
      } else if (appState.currentMode === "wedding_goth") {
        applyShuffleBtnLabelFromConfig(t);
        t.removeAttribute("aria-label");
        t.style.display = "flex";
        t.classList.remove("urban_shaman-shuffle", "jngl-shuffle", "tactical-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle", "wedding_lux-shuffle", "wedding_rustique-shuffle", "wedding_indian-shuffle");
        t.classList.add("wedding_goth-shuffle");
      } else if (appState.currentMode === "tactical" || appState.currentMode === "tactical_terrain") {
        applyShuffleBtnLabelFromConfig(t);
        t.removeAttribute("aria-label");
        t.style.display = "flex";
        t.classList.remove("urban_shaman-shuffle", "jngl-shuffle", "wedding_lux-shuffle", "wedding_rustique-shuffle", "wedding_indian-shuffle", "wedding_goth-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle");
        t.classList.add("tactical-shuffle");
      } else if (isSportCompositeTheme(appState.currentMode)) {
        t.innerText = "EMBARALHAR";
        t.removeAttribute("aria-label");
        t.style.display = "flex";
        t.classList.remove("urban_shaman-shuffle", "jngl-shuffle", "tactical-shuffle", "wedding_lux-shuffle", "wedding_rustique-shuffle", "wedding_indian-shuffle", "wedding_goth-shuffle", "sport-composite-shuffle");
        t.classList.add("sport-composite-shuffle");
      } else if (appState.currentMode === "jngl") {
        applyShuffleBtnLabelFromConfig(t);
        t.removeAttribute("aria-label");
        t.style.display = "flex";
        t.classList.remove("urban_shaman-shuffle", "tactical-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle", "wedding_lux-shuffle", "wedding_rustique-shuffle", "wedding_indian-shuffle", "wedding_goth-shuffle", "movies-shuffle");
        t.classList.add("jngl-shuffle");
      } else if (isMoviePosterTheme(appState.currentMode)) {
        t.innerText = "EMBARALHAR";
        t.removeAttribute("aria-label");
        t.style.display = "flex";
        t.style.textTransform = "uppercase";
        t.classList.remove("urban_shaman-shuffle", "jngl-shuffle", "tactical-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle", "wedding_lux-shuffle", "wedding_rustique-shuffle", "wedding_indian-shuffle", "wedding_goth-shuffle");
        t.classList.add("movies-shuffle");
      } else {
        t.classList.remove("urban_shaman-shuffle", "jngl-shuffle", "tactical-shuffle", "football_nations-shuffle", "premier-shuffle", "basketball-shuffle", "nfl-shuffle", "sport-composite-shuffle", "wedding_lux-shuffle", "wedding_rustique-shuffle", "wedding_indian-shuffle", "wedding_goth-shuffle", "movies-shuffle");
        t.removeAttribute("aria-label");
        t.style.display = "block";
        ((t.innerHTML = ""),
          appState.btnConfig.type === "icon"
            ? (t.innerHTML =
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>')
            : appState.btnConfig.type === "custom"
              ? (t.innerText = appState.btnConfig.value.toUpperCase())
              : (t.innerText = "EMBARALHAR"));
      }
      if (t) {
        t.classList.remove(
          "style-green",
          "style-red",
          "style-purple",
          "style-orange",
          "style-grey",
        );
        if (
          appState.currentMode !== "jngl" &&
          appState.btnConfig.style &&
          appState.btnConfig.style !== "default"
        )
          t.classList.add("style-" + appState.btnConfig.style);
      }
      if (t && appState.currentMode === "camera") t.style.display = "none";
      jnglUpdateWordBar();
      xSyncCameraUI();
      window.updateGridModifierUI && window.updateGridModifierUI();
    }
    function ao() {
      ((document.getElementById("customization-modal").style.display =
        "none"),
        (document.getElementById("btn-config-modal").style.display =
          "flex"),
        appState.btnConfig.type === "text"
          ? (document.getElementById("btn-type-text").checked = !0)
          : appState.btnConfig.type === "icon"
            ? (document.getElementById("btn-type-icon").checked = !0)
            : appState.btnConfig.type === "custom" &&
            (document.getElementById("btn-type-custom").checked = !0),
        appState.btnConfig.type === "custom" &&
        (document.getElementById("custom-btn-text-input").value =
          appState.btnConfig.value),
        updateBtnStyleUI(),
        wt());
    }
    function Tt() {
      ((document.getElementById("btn-config-modal").style.display =
        "none"),
        (document.getElementById("customization-modal").style.display =
          "flex"));
    }
    function wt() {
      let t = document.getElementById("btn-type-custom").checked;
      document.getElementById("custom-btn-text-input").style.display = t
        ? "block"
        : "none";
    }
    function io() {
      let t = "text";
      if (
        (document.getElementById("btn-type-icon").checked && (t = "icon"),
          document.getElementById("btn-type-custom").checked &&
          (t = "custom"),
          (appState.btnConfig.type = t),
          t === "custom")
      ) {
        let o =
          document.getElementById("custom-btn-text-input").value.trim() ||
          "EMBARALHAR";
        appState.btnConfig.value = o;
      } else appState.btnConfig.value = "EMBARALHAR";
      (Storage.setItem("fp_btn_config", JSON.stringify(appState.btnConfig)),
        syncUIState(),
        Tt());
    }
    /** Draw a camera tile object not already present in `arr` (same semantics as getRandomItem for uniqueness). */
    function xPickCameraTileUniqueFromPool(arr, pool) {
      let b = 0;
      for (; b < 100; b++) {
        let k = pool[Math.floor(Math.random() * pool.length)];
        if (!I(k, arr)) return k;
      }
      for (let i = 0; i < pool.length; i++) {
        if (!I(pool[i], arr)) return pool[i];
      }
      return pool[Math.floor(Math.random() * pool.length)];
    }
    /**
     * one_shot layout for camera: same index / adjacency / prev* rules as stock one_shot,
     * but cells use JPEG tile objects from the current photo pool instead of getRandomItem.
     */
    function xRenderOneShotCameraGrid(h, a, u, items, s, n) {
      const d = a * u;
      if (!appState._cameraPuzzleShuffled) {
        appState.prevTopIndices = [];
        appState.prevBottomIndices = [];
        for (let g = 0; g < d && g < items.length; g++) {
          h[g] = createGridItemObject(items[g]);
        }
        return;
      }
      const pool = [];
      for (let g = 0; g < d && g < items.length; g++) {
        pool.push(createGridItemObject(items[g]));
      }
      for (; pool.length < d;) pool.push({ text: "?" });
      L(pool);
      const l = a * 2,
        c = (u - 2) * a;
      let p = [];
      if (appState.isForceMode && n) {
        let M = n;
        appState.currentMode === "cards" && (M = formatCardString(n));
        let w = createGridItemObject(M);
        p.push(w, w);
        let b = 0;
        for (; p.length < l && b < 100;) {
          let k = xPickCameraTileUniqueFromPool(p, pool);
          (I(k, p) || p.push(k), b++);
        }
        for (; p.length < l;) p.push(xPickCameraTileUniqueFromPool(p, pool));
        let C = !1,
          A = 0;
        for (; !C && A < 50;) {
          L(p);
          let k = [];
          for (let D = 0; D < p.length; D++)
            (p[D].text === w.text ||
              (typeof p[D].text == "object" &&
                p[D].text.n === w.text.n)) &&
              k.push(D);
          if (k.length >= 2) {
            let D = k[0],
              _ = k[1],
              X = Math.floor(D / a),
              Z = D % a,
              Ht = Math.floor(_ / a),
              Nt = _ % a;
            Math.abs(X - Ht) + Math.abs(Z - Nt) > 1 &&
              !appState.prevTopIndices.includes(D) &&
              !appState.prevTopIndices.includes(_) &&
              ((C = !0), (appState.prevTopIndices = [D, _]));
          } else C = !0;
          A++;
        }
      } else {
        let M = 0;
        for (; p.length < l && M < 100;) {
          let w = xPickCameraTileUniqueFromPool(p, pool);
          (I(w, p) || p.push(w), M++);
        }
        for (; p.length < l;) p.push(xPickCameraTileUniqueFromPool(p, pool));
        L(p);
      }
      let m = [];
      if (s) {
        m.push(s, s);
        let M = 0;
        for (; m.length < a * 2 && M < 100;) {
          let C = xPickCameraTileUniqueFromPool(m, pool);
          (I(C, m) || m.push(C), M++);
        }
        for (; m.length < a * 2;) m.push(xPickCameraTileUniqueFromPool(m, pool));
        let w = !1,
          b = 0;
        for (; !w && b < 50;) {
          L(m);
          let C = [];
          for (let A = 0; A < m.length; A++)
            (m[A].text === s.text ||
              (typeof m[A].text == "object" &&
                m[A].text.n === s.text.n)) &&
              C.push(A);
          if (C.length >= 2) {
            let A = C[0],
              k = C[1],
              D = Math.floor(A / a),
              _ = A % a,
              X = Math.floor(k / a),
              Z = k % a;
            Math.abs(D - X) + Math.abs(_ - Z) > 1 &&
              !appState.prevBottomIndices.includes(A) &&
              !appState.prevBottomIndices.includes(k) &&
              ((w = !0), (appState.prevBottomIndices = [A, k]));
          } else w = !0;
          b++;
        }
      } else {
        let M = 0;
        for (; m.length < a * 2 && M < 100;) {
          let w = xPickCameraTileUniqueFromPool(m, pool);
          (I(w, m) || m.push(w), M++);
        }
        for (; m.length < a * 2;) m.push(xPickCameraTileUniqueFromPool(m, pool));
        L(m);
      }
      let g = [],
        y = c - l;
      for (let safety = 0; g.length < y && safety < 100;) {
        let M = xPickCameraTileUniqueFromPool(g, pool);
        (I(M, g) || g.push(M), safety++);
      }
      for (; g.length < y;) g.push(xPickCameraTileUniqueFromPool(g, pool));
      L(g);
      for (let M = 0; M < d; M++)
        M < l
          ? (h[M] = p[M])
          : M < c
            ? (h[M] = g[M - l])
            : (h[M] = m[M - c]);
    }
    /** Bottom-left cell index for a row-major grid (cols × rows). */
    function getGridBottomLeftIndex(cols, rows) {
      const c = Math.max(1, Number(cols) || 1);
      const r = Math.max(1, Number(rows) || 1);
      return c * r - c;
    }
    /**
     * Foolproof: peek → bottom-left, force (when armed) → top-left.
     * @param {Array} h grid slot array (mutated)
     */
    function applyFoolproofPeekPlacement(h, cols, rows, lastPeek, forceVal, isForceMode) {
      const d = Math.max(1, Number(cols) || 1) * Math.max(1, Number(rows) || 1);
      const peekIdx = getGridBottomLeftIndex(cols, rows);
      if (!h || peekIdx < 0 || peekIdx >= d || peekIdx >= h.length) return;
      if (lastPeek && lastPeek.text != null) {
        h[peekIdx] = lastPeek;
      }
      if (isForceMode && forceVal != null && forceVal !== "") {
        let g = forceVal;
        appState.currentMode === "cards" && (g = formatCardString(forceVal));
        h[0] = createGridItemObject(g);
      }
    }
    /** Final foolproof pass — skip modes that own the full grid layout. */
    function shouldApplyFoolproofFinalPass() {
      if (appState.operationalMode === "ultramem") return false;
      if (appState.operationalMode === "psychic") return false;
      if (appState.currentMode === "numbers" && appState.isQuintaMode) return false;
      if (appState.isMultiShuffleForceMode) return false;
      if (appState.isPateoManualMode || appState.isPateoAutoMode) return false;
      if (appState.isDawsGuestMode) return false;
      if (appState.isMnemojicGuestMode) return false;
      return true;
    }
    /**
     * Re-applies last peek after the camera grid is filled from tile JPEGs (non–one_shot).
     * one_shot uses xRenderOneShotCameraGrid so the mosaic + one_shot placement stay aligned.
     * @param {Array} h grid slot array (mutated)
     */
    function xApplyLastPeekToCameraGrid(h, a, u, lastPeek, forceVal, isForceMode) {
      if (!lastPeek || lastPeek.text == null) return;
      const d = a * u;
      const ps = appState.peekSystem;
      if (ps === "peek_history_only") return;
      if (ps === "foolproof") {
        applyFoolproofPeekPlacement(h, a, u, lastPeek, forceVal, isForceMode);
        return;
      }
      if (ps === "radial") {
        let pPos = appState.radialPeekPos;
        if (typeof pPos === "number" && pPos >= 0 && pPos < d) h[pPos] = lastPeek;
        return;
      }
      let l;
      if (appState.isHennessyMode) {
        const gRow = (u - 2) * a;
        l = appState.peekPosition === 0 ? gRow : gRow + a - 1;
      } else l = appState.peekPosition === 0 ? d - a : d - 1;
      const cIdx = l - a * 2;
      if (isForceMode && forceVal != null && forceVal !== "") {
        let y = forceVal;
        appState.currentMode === "cards" && (y = formatCardString(forceVal));
        h[l] = createGridItemObject(y);
        if (cIdx >= 0 && cIdx < d) h[cIdx] = lastPeek;
      } else h[l] = lastPeek;
    }
    /**
     * CORE RENDERING: The Main Grid Render & Shuffle Mechanism!
     * Re-generates the playing field. Also executes the complex DAWS Guest Mode
     * alternating shuffle logic, forces items properly into the grid array, and renders the DOM.
     */

    // Resume a normal text grid, not the private state of a trick.
    const INSTANT_GRID_KEY = "fp_instant_grid_v1";
    const INSTANT_GRID_MODES = ["emojis", "numbers", "cities", "names", "celebs"];
    const INSTANT_GRID_SETTINGS = ["fp_current_theme", "fp_current_module", "fp_operational_mode", "fp_peek_system",
      "fp_grid_modifier", "fp_text_size", "fp_icon_size", "fp_btn_config", "fp_shake_shuffle",
      "fp_daws_guest_mode", "fp_watson_guest_mode", "fp_mike_guest_mode", "fp_mnemojic_guest_mode", "fp_max_mode"];
    function instantGridFingerprint() {
      return JSON.stringify(INSTANT_GRID_SETTINGS.map(k => localStorage.getItem(k)));
    }
    function instantGridEligible() {
      const mode = appState.currentMode;
      const data = appState.DATA[mode];
      return INSTANT_GRID_MODES.includes(mode) && data &&
        !data.src && !data.sources && !data.perCellBlobs &&
        ["full", "peek_only"].includes(appState.operationalMode) &&
        !appState.isForceMode && !appState.forceHasBeenUsed &&
        !appState.MODULE_STATES[mode]?.lastPeek &&
        !appState.isDawsGuestMode && !appState.isWatsonGuestMode && !appState.isMikeGuestMode &&
        !appState.isMnemojicGuestMode && !appState.isMaxMode &&
        !appState.isQuintaMode && !appState.isMemdeckMode &&
        !appState.isPateoManualMode && !appState.isPateoAutoMode &&
        !appState.userListFullStackMode && !appState.oneTimeForceValue;
    }
    function forgetInstantGrid() {
      try { localStorage.removeItem(INSTANT_GRID_KEY); } catch (_) {}
    }
    function saveInstantGrid() {
      try {
        if (!instantGridEligible()) { forgetInstantGrid(); return; }
        const grid = document.getElementById("grid-container");
        const button = document.getElementById("randomise-btn");
        const cols = appState._tiltGridCols, rows = appState._tiltGridRows;
        const boxes = Array.from(grid?.children || []);
        if (!button || appState.btnConfig.type === "icon" ||
            !Number.isInteger(cols) || !Number.isInteger(rows) ||
            cols < 1 || rows < 1 || cols > 20 || rows > 20 || boxes.length !== cols * rows ||
            boxes.some(b => b.className !== "box " + appState.currentMode)) {
          forgetInstantGrid(); return;
        }
        const values = boxes.map(b => b.dataset.value);
        const labels = boxes.map(b => b.querySelector(".box-front")?.textContent);
        if (!values.every(v => typeof v === "string" && v.length > 0 && v.length <= 150) ||
            !labels.every(v => typeof v === "string" && v.length > 0 && v.length <= 150)) {
          forgetInstantGrid(); return;
        }
        localStorage.setItem(INSTANT_GRID_KEY, JSON.stringify({
          v: 1, release: "4.2.461", mode: appState.currentMode,
          fingerprint: instantGridFingerprint(), peek: appState.peekSystem, cols, rows, values, labels,
          shake: shouldUseShakeShuffleGridExpansion(), button: button.textContent || "",
          buttonStyle: appState.btnConfig.style || "default"
        }));
      } catch (_) { /* storage is optional */ }
    }
    function takeInstantGrid(cols, rows) {
      const cached = window.__SB_INSTANT_GRID;
      if (window.__sbBootRenderDone !== false || !cached) return null;
      window.__SB_INSTANT_GRID = null;
      try {
        if (!instantGridEligible() || cached.mode !== appState.currentMode ||
            cached.peek !== appState.peekSystem || cached.cols !== cols || cached.rows !== rows ||
            cached.fingerprint !== instantGridFingerprint()) return null;
        const data = appState.DATA[cached.mode];
        if (cached.mode === "numbers") {
          if (!cached.values.every(v => /^\d+$/.test(v) && +v >= 1 && +v <= 98)) return null;
          return cached.values.map(v => createGridItemObject(+v));
        }
        if (!Array.isArray(data.items) || !cached.values.every(v => data.items.includes(v))) return null;
        return cached.values.map(v => createGridItemObject(v));
      } catch (_) { return null; }
    }
    function renderGrid() {
      forgetInstantGrid();
      clearUserListFullStackIfInactive();
      if (appState.currentMode !== "jngl" || appState.operationalMode !== "jngl") {
        appState.jnglRevealCountdown = null;
        appState.jnglRevealWordForZigzag = null;
        appState.jnglZigzagRevealWord = null;
      }
      document.body.classList.toggle(
        "radial-active",
        appState.operationalMode !== "tilt" && appState.peekSystem === "radial",
      );
      document.body.classList.toggle(
        "dead-or-alive-active",
        appState.currentMode === "dead_or_alive",
      );
      document.body.classList.toggle(
        "science-active",
        appState.currentMode === "science" || appState.isMaxMode,
      );
      document.body.classList.toggle(
        "urban_shaman-active",
        appState.currentMode === "urban_shaman" ||
          appState.currentMode === "user_photos" ||
          appState.currentMode === "fmp",
      );
      document.body.classList.toggle(
        "user_photos-active",
        appState.currentMode === "user_photos",
      );
      document.body.classList.toggle(
        "fmp-active",
        appState.operationalMode === "fmp" && appState.currentMode === "fmp",
      );
      document.body.classList.toggle(
        "fish-active",
        appState.currentMode === "fish",
      );
      document.body.classList.toggle(
        "movies-active",
        isMoviePosterTheme(appState.currentMode),
      );
      for (const bgClass of Object.values(MOVIE_GENRE_BG_BODY_CLASSES)) {
        document.body.classList.toggle(
          bgClass,
          MOVIE_GENRE_BG_BODY_CLASSES[appState.currentMode] === bgClass,
        );
      }
      document.body.classList.toggle(
        "lgbt-history-active",
        appState.currentMode === "lgbt_history",
      );
      document.body.classList.toggle(
        "nl-active",
        appState.currentMode === "nl",
      );
      document.body.classList.toggle(
        "minecraft-active",
        appState.currentMode === "minecraft",
      );
      document.body.classList.toggle(
        "sport-composite-active",
        isSportCompositeTheme(appState.currentMode),
      );
      if (isSportCompositeTheme(appState.currentMode)) ensureFootballNationFont();
      document.body.classList.toggle(
        "wedding-lux-active",
        appState.currentMode === "wedding_lux",
      );
      document.body.classList.toggle(
        "wedding-rustique-active",
        appState.currentMode === "wedding_rustique",
      );
      document.body.classList.toggle(
        "wedding-indian-active",
        appState.currentMode === "wedding_indian",
      );
      document.body.classList.toggle(
        "wedding-goth-active",
        appState.currentMode === "wedding_goth",
      );
      document.body.classList.toggle(
        "tactical-active",
        appState.currentMode === "tactical" || appState.currentMode === "tactical_terrain",
      );
      document.body.classList.toggle(
        "jngl-active",
        appState.currentMode === "jngl",
      );
      document.body.classList.toggle(
        "ultramem-active",
        appState.operationalMode === "ultramem",
      );
      document.body.classList.toggle(
        "voxel-active",
        appState.operationalMode === "voxel",
      );
      let rb = document.getElementById("randomise-btn");
      if (rb) {
        if (appState.currentMode === "camera" || shouldUseShakeShuffleGridExpansion() || appState.operationalMode === "fmp") {
          rb.style.display = "none";
        } else {
        rb.classList.toggle("science-shuffle", appState.currentMode === "science" || appState.isMaxMode);
        rb.classList.toggle("jngl-shuffle", appState.currentMode === "jngl");
        rb.classList.toggle("tactical-shuffle", appState.currentMode === "tactical" || appState.currentMode === "tactical_terrain");
        rb.classList.toggle("sport-composite-shuffle", isSportCompositeTheme(appState.currentMode));
        rb.classList.toggle("urban_shaman-shuffle", appState.currentMode === "urban_shaman" || appState.currentMode === "user_photos");
        rb.classList.toggle("wedding_lux-shuffle", appState.currentMode === "wedding_lux");
        rb.classList.toggle("wedding_rustique-shuffle", appState.currentMode === "wedding_rustique");
        rb.classList.toggle("wedding_indian-shuffle", appState.currentMode === "wedding_indian");
        rb.classList.toggle("wedding_goth-shuffle", appState.currentMode === "wedding_goth");
        rb.classList.toggle("movies-shuffle", isMoviePosterTheme(appState.currentMode));
        if (appState.currentMode === "science" || appState.isMaxMode) {
          rb.style.textTransform = "lowercase";
        } else if (appState.currentMode === "jngl") {
          applyShuffleBtnLabelFromConfig(rb);
          rb.removeAttribute("aria-label");
          rb.style.textTransform = "uppercase";
          rb.style.display = "flex";
        } else if (appState.currentMode === "tactical" || appState.currentMode === "tactical_terrain") {
          rb.innerText = "EMBARALHAR";
          rb.removeAttribute("aria-label");
          rb.style.textTransform = "uppercase";
          rb.style.display = "flex";
        } else if (isSportCompositeTheme(appState.currentMode)) {
          rb.innerText = "EMBARALHAR";
          rb.removeAttribute("aria-label");
          rb.style.textTransform = "uppercase";
          rb.style.display = "flex";
        } else if (appState.currentMode === "wedding_lux") {
          rb.innerText = "EMBARALHAR";
          rb.removeAttribute("aria-label");
          rb.style.textTransform = "uppercase";
          rb.style.display = "flex";
        } else if (appState.currentMode === "wedding_rustique") {
          rb.innerText = "EMBARALHAR";
          rb.removeAttribute("aria-label");
          rb.style.textTransform = "uppercase";
          rb.style.display = "flex";
        } else if (appState.currentMode === "wedding_indian") {
          rb.innerText = "EMBARALHAR";
          rb.removeAttribute("aria-label");
          rb.style.textTransform = "uppercase";
          rb.style.display = "flex";
        } else if (appState.currentMode === "wedding_goth") {
          rb.innerText = "EMBARALHAR";
          rb.removeAttribute("aria-label");
          rb.style.textTransform = "uppercase";
          rb.style.display = "flex";
        } else if (appState.currentMode === "urban_shaman" || appState.currentMode === "user_photos") {
          rb.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom:0"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg><span>Embaralhar álbum</span>';
          rb.style.display = "flex";
        } else {
          rb.innerText = "EMBARALHAR";
          rb.removeAttribute("aria-label");
          rb.style.textTransform = "";
        }
        }
      }
      let t = document.getElementById("grid-container");
      if (!t) return;
      ensureModuleState(appState.currentMode);
      ensureTiltUserThemeSafeView();
      let tacticalPrevCells = null;
      try {
      t.classList.remove("camera-live-grid");
      if (appState._tacticalStaggerTimers && appState._tacticalStaggerTimers.length) {
        appState._tacticalStaggerTimers.forEach((id) => clearTimeout(id));
        appState._tacticalStaggerTimers = null;
      }
      if (appState._tacticalStaggerShuffleNext && (appState.currentMode === "tactical" || appState.currentMode === "tactical_terrain")) {
        let prevNodes = t.querySelectorAll(".box");
        if (prevNodes.length > 0) {
          tacticalPrevCells = [];
          prevNodes.forEach((box) => {
            let v = box.dataset.value;
            tacticalPrevCells.push(
              v != null && v !== "" ? createGridItemObject(v) : null,
            );
          });
        }
      }
      (t.classList.toggle(
        "dead-or-alive-grid",
        appState.currentMode === "dead_or_alive",
      ),
        (t.innerHTML = ""),
        (appState.jnglPath = []),
        (appState._jnglSvgEl = null),
        jnglSyncChainActiveClass(),
        jnglUpdateWordBar(),
        appState.isPateoManualMode || appState.isPateoAutoMode
          ? t.classList.add("pateo-mode")
          : t.classList.remove("pateo-mode"));
      if (appState.currentMode === "jngl" && appState.operationalMode === "jngl") {
        let svg = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "svg",
        );
        svg.setAttribute("class", "jngl-lines-layer");
        svg.setAttribute("aria-hidden", "true");
        t.appendChild(svg);
        appState._jnglSvgEl = svg;
      }
      UG();
      let o = appState.MODULE_STATES[appState.currentMode],
        s = o.lastPeek,
        n = o.forceValue,
        i = document.getElementById("randomise-btn");

      if (
        s &&
        s.text &&
        typeof s.text === "object" &&
        s.text.svg &&
        appState.currentMode !== "esp"
      ) {
        setModuleLastPeek(appState.currentMode, null);
        s = null;
      }
      if (
        appState.currentMode === "jngl" &&
        s &&
        s.text &&
        typeof s.text === "object" &&
        typeof s.text.n === "string" &&
        s.text.n.length > 1
      ) {
        setModuleLastPeek(appState.currentMode, null);
        s = null;
      }
      if (appState.currentMode === "jngl" && appState.DATA && appState.DATA.jngl) {
        let jItems = appState.DATA.jngl.items;
        if (jItems && jItems.length && n != null && n !== "" && jItems.indexOf(n) === -1) {
          o.forceValue = jItems[0];
          n = o.forceValue;
        }
      }
      if (
        appState.currentMode !== "jngl" &&
        !(appState.isMaxMode && appState.maxPhase === 2) &&
        appState.DATA[appState.currentMode] &&
        appState.DATA[appState.currentMode].items &&
        n != null &&
        n !== ""
      ) {
        let c = canonicalListForceValue(appState.currentMode, n);
        o.forceValue = c;
        n = c;
      }

      // Duplicate Prevention: Reserved Items Track
      appState.reservedItems = [];
      if (appState.isForceMode && n) appState.reservedItems.push(createGridItemObject(n));
      if (s) appState.reservedItems.push(s);
      i &&
        (i.style.display =
          appState.currentMode === "camera" ||
          appState.operationalMode === "fmp" ||
          shouldUseShakeShuffleGridExpansion()
            ? "none"
            : "block");
      let a = 5,
        u = 6;
      if (appState.DATA[appState.currentMode]) {
        let l = appState.DATA[appState.currentMode];
        ((a = l.gridCols || l.cols || 5),
          (u = l.gridRows || l.rows || 6));
      }
      if (
        appState.gridSizeModifier &&
        !appState.isPateoManualMode &&
        !appState.isPateoAutoMode &&
        !appState.isMnemojicGuestMode &&
        appState.operationalMode !== "psychic" &&
        appState.currentMode !== "camera" &&
        appState.currentMode !== "fmp"
      ) {
        a += appState.gridSizeModifier;
        u += appState.gridSizeModifier;
        if (a < 1) a = 1;
        if (u < 1) u = 1;
      }
      let d = a * u;
      if (
        appState.operationalMode === "ultramem" &&
        (!appState.ultramemGrid || appState.ultramemGrid.length !== d)
      ) {
        appState.ultramemGrid = [];
        for (let l = 0; l < d; l++) appState.ultramemGrid.push(getRandomItem(!0));
      }

      // TILT: no on-grid peek cues. Dead-or-Alive: radial disabled → one_shot.
      const effectivePeekSystem =
        appState.operationalMode === "tilt"
          ? "peek_history_only"
          : appState.currentMode === "dead_or_alive" && appState.peekSystem === "radial"
            ? "one_shot"
            : appState.peekSystem;
      (appState.operationalMode === "psychic"
        ? (appState.psychicPhase === 0 || appState.psychicPhase === 7
            ? ((a = 2), (u = 4), (d = 8))
            : ((a = 2), (u = 2), (d = 4)),
          syncUIState())
        : (syncUIState(),
          (appState.isPateoManualMode || appState.isPateoAutoMode) &&
          (appState.currentMode === "starsigns"
            ? ((a = 3), (u = 4), (d = 12))
            : ((a = 2), (u = 4), (d = 8)))),
        shouldUseShakeShuffleGridExpansion() &&
          !appState.isPateoManualMode &&
          !appState.isPateoAutoMode &&
          ((u += 1), (d = a * u)),
        (t.style.gridTemplateColumns = `repeat(${a}, 1fr)`),
        (t.style.gridTemplateRows = `repeat(${u}, 1fr)`));
      if (appState.currentMode === "fmp") {
        t.style.gridTemplateRows = `repeat(${u}, auto)`;
        t.style.alignContent = "start";
      }
      appState._tiltGridCols = a;
      appState._tiltGridRows = u;
      let h = new Array(d).fill(null);
      appState.booktestSynthetic11Enabled = false;
      appState.booktestSynthetic11TileIndex = -1;
      if (
        appState.currentMode === "camera" &&
        appState._cameraViewMode === "live" &&
        !appState.isMaxMode &&
        appState.operationalMode !== "tilt"
      ) {
        t.innerHTML = "";
        t.classList.add("camera-live-grid");
        t.style.gridTemplateColumns = `repeat(${a}, 1fr)`;
        t.style.gridTemplateRows = `repeat(${u}, 1fr)`;
        t.style.perspective = "";
        for (let l = 0; l < d; l++) {
          let c = document.createElement("div");
          c.className = "camera camera-preview-box";
          t.appendChild(c);
        }
        jnglUpdateWordBar();
        UG();
        i && (i.style.display = "none");
        markThemeRenderSucceeded();
        xSyncCameraUI();
        return;
      }
      if (appState.operationalMode === "ultramem") h = appState.ultramemGrid;
      else if (appState.operationalMode === "psychic")
        if (appState.psychicPhase === 0) {
          appState.psychicItems = [];
          let l = 0;
          for (; appState.psychicItems.length < 8 && l < 100;) {
            let c = getRandomItem(!0);
            (I(c, appState.psychicItems) || appState.psychicItems.push(c), l++);
          }
          for (; appState.psychicItems.length < 8;) appState.psychicItems.push(getRandomItem(!0));
          for (let c = 0; c < 8; c++) h[c] = appState.psychicItems[c];
        } else if (appState.psychicPhase === 7) {
          let l = appState.psychicThought - 1;
          (l < 0 || l > 7) && (l = 7);
          let c = appState.psychicItems[l],
            p = appState.psychicItems.filter((m, g) => g !== l);
          L(p);
          for (let m = 0; m < 8; m++)
            m === 6 ? (h[m] = c) : (h[m] = p.pop());
        } else if (appState.psychicPhase % 2 === 1)
          for (let l = 0; l < 4; l++) h[l] = { text: "?" };
        else {
          let l = [];
          (appState.psychicPhase === 2 &&
            (l = [
              appState.psychicItems[0],
              appState.psychicItems[2],
              appState.psychicItems[4],
              appState.psychicItems[6],
            ]),
            appState.psychicPhase === 4 &&
            (l = [
              appState.psychicItems[0],
              appState.psychicItems[1],
              appState.psychicItems[4],
              appState.psychicItems[5],
            ]),
            appState.psychicPhase === 6 &&
            (l = [
              appState.psychicItems[0],
              appState.psychicItems[1],
              appState.psychicItems[2],
              appState.psychicItems[3],
            ]),
            L(l));
          for (let c = 0; c < 4; c++) h[c] = l[c];
        }
      else if (appState.currentMode === "numbers" && appState.isQuintaMode) {
        // Generating the Restricted Pool
        let pool = [];
        for (let i = 1; i <= 30; i++) {
          if (i !== 11) pool.push(i);
        }
        L(pool); // Shuffle the pool

        // Handling Grid Overflow (Duplicates)
        let l = [];
        let poolIndex = 0;
        for (let i = 0; i < d; i++) {
          l.push(pool[poolIndex % pool.length]);
          poolIndex++;
        }

        // Dynamic Force Targeting (Row vs. Column)
        let m; // Target index
        if (a === 3) {
          // Narrow grid override (Row-based)
          let row = -1;
          // Swap A/B positions: A = top row, B = 2nd row
          if (appState.quintaState === "A") row = 0;
          else if (appState.quintaState === "B") row = 1;
          else if (appState.quintaState === "C") row = u - 2;
          else if (appState.quintaState === "D") row = u - 1;

          m = row * a + Math.floor(Math.random() * a);
        } else {
          // Standard grid (Column-based)
          let c = -1;
          // Swap A/B positions: A = 1st column, B = 2nd column
          if (appState.quintaState === "A") c = 0;
          else if (appState.quintaState === "B") c = 1;
          else if (appState.quintaState === "C") c = a - 2;
          else if (appState.quintaState === "D") c = a - 1;

          m = Math.floor(Math.random() * u) * a + c;
        }

        // Final Placement Loop
        let g = 0;
        for (let y = 0; y < d; y++) {
          if (y === m) {
            h[y] = { text: "11" };
          } else {
            h[y] = { text: l[g].toString() };
            g++;
          }
        }
      } else if (appState.isMultiShuffleForceMode) {
        let l = appState.MODULE_STATES[appState.currentMode].forceValue,
          c = null;
        if (l) {
          let y = l;
          (appState.currentMode === "cards" && (y = formatCardString(l)), (c = createGridItemObject(y)));
        }
        let p = [],
          m = appState.isForceMode;
        appState.isForceMode = !0;
        let g = 0;
        for (; p.length < d && g < 500;) {
          let y = getRandomItem();
          (y && !I(y, p) && p.push(y), g++);
        }
        for (; p.length < d;) p.push(getRandomItem(!0));
        if (((appState.isForceMode = m), appState.msfState === 4)) c && (p[0] = c);
        else if (appState.msfState === 0) {
          let y = a * 2,
            M = [];
          c && M.push(c, c);
          let w = 0;
          for (; M.length < y && w < 100;) {
            let b = getRandomItem();
            (b && !I(b, M) && M.push(b), w++);
          }
          for (; M.length < y;) M.push(getRandomItem(!0));
          L(M);
          for (let b = 0; b < y; b++) p[b] = M[b];
        }
        for (let y = 0; y < d; y++) h[y] = p[y];
      } else if (appState.isPateoManualMode || appState.isPateoAutoMode) {
        appState.isPateoAutoMode && (appState.pateoAutoTurn = "user");
        let l = appState.MODULE_STATES[appState.currentMode].forceValue,
          c = null;
        if (l) {
          let y = l;
          (appState.currentMode === "cards" && (y = formatCardString(l)), (c = createGridItemObject(y)));
        }
        let p = [],
          m = appState.isForceMode,
          usedCanonicalStarsigns = !1;
        // Pateo + Starsigns: all 12 signs, zodiac chronological order, no duplicates.
        // Force is already in the set — do not splice an extra copy (that drops another sign).
        if (appState.currentMode === "starsigns") {
          let r = appState.DATA.starsigns?.items || appState.DATA.starsigns;
          if (Array.isArray(r) && r.length >= 12) {
            p = r.slice(0, 12).map((f) => ({ text: f }));
            usedCanonicalStarsigns = !0;
          }
        }
        if (!p.length) {
          appState.isForceMode = !0;
          let g = 0;
          for (; p.length < d - 1 && g < 500;) {
            let y = getRandomItem();
            (y && !I(y, p) && p.push(y), g++);
          }
          for (; p.length < d - 1;) p.push(getRandomItem(!0));
        }
        if (((appState.isForceMode = m), c && !usedCanonicalStarsigns)) {
          let y = Math.floor(Math.random() * d);
          p.splice(y, 0, c);
        }
        for (let y = 0; y < d; y++) h[y] = p[y];
      } else if (appState.isDawsGuestMode && appState.dawsSelectedItem) {
        let doaItems = appState.DATA.dead_or_alive.items;
        let deadItems = doaItems.slice(0, 25);
        let aliveItems = doaItems.slice(25, 50);
        let selGroup = appState.dawsSelectedGroup;
        let sc = appState.dawsShuffleCount;
        let pool = [];
        if (sc % 2 !== 0) {
          pool = selGroup === "dead" ? [...aliveItems] : [...deadItems];
        } else {
          let sameGroup =
            selGroup === "dead" ? [...deadItems] : [...aliveItems];
          pool = sameGroup.filter((itm) => itm !== appState.dawsSelectedItem);
        }
        L(pool);
        let selObj = createGridItemObject(appState.dawsSelectedItem);
        for (let idx = 0; idx < d; idx++) {
          if (sc % 2 !== 0 && idx === 0) {
            h[idx] = selObj;
          } else {
            let pick = pool[idx % pool.length];
            h[idx] = { text: { n: pick, mode: "dead_or_alive" } };
          }
        }
        if (sc % 2 !== 0) {
          let arr = h.slice(0, d);
          L(arr);
          for (let idx = 0; idx < d; idx++) h[idx] = arr[idx];
        }
      } else if (appState.isMnemojicGuestMode) {
        const stackLen = MNEMOJIC_STACK.length;
        const start = ((appState.mnemojicStartIndex % stackLen) + stackLen) % stackLen;
        for (let idx = 0; idx < d; idx++) {
          const emoji = MNEMOJIC_STACK[(start + idx) % stackLen];
          h[idx] = { text: emoji };
        }
      } else if (effectivePeekSystem === "one_shot") {
        let l = a * 2,
          c = (u - 2) * a,
          p = [];
        if (appState.isForceMode && n) {
          let M = n;
          appState.currentMode === "cards" && (M = formatCardString(n));
          let w = createGridItemObject(M);
          p.push(w, w);
          let b = 0;
          for (; p.length < l && b < 100;) {
            let k = getRandomItem();
            (I(k, p) || p.push(k), b++);
          }
          for (; p.length < l;) p.push(getRandomItem(!0));
          let C = !1,
            A = 0;
          for (; !C && A < 50;) {
            L(p);
            let k = [];
            for (let D = 0; D < p.length; D++)
              (p[D].text === w.text ||
                (typeof p[D].text == "object" &&
                  p[D].text.n === w.text.n)) &&
                k.push(D);
            if (k.length >= 2) {
              let D = k[0],
                _ = k[1],
                X = Math.floor(D / a),
                Z = D % a,
                Ht = Math.floor(_ / a),
                Nt = _ % a;
              Math.abs(X - Ht) + Math.abs(Z - Nt) > 1 &&
                !appState.prevTopIndices.includes(D) &&
                !appState.prevTopIndices.includes(_) &&
                ((C = !0), (appState.prevTopIndices = [D, _]));
            } else C = !0;
            A++;
          }
        } else {
          let M = 0;
          for (; p.length < l && M < 100;) {
            let w = getRandomItem();
            (I(w, p) || p.push(w), M++);
          }
          for (; p.length < l;) p.push(getRandomItem(!0));
          L(p);
        }
        let m = [];
        if (s) {
          m.push(s, s);
          let M = 0;
          for (; m.length < a * 2 && M < 100;) {
            let C = getRandomItem();
            (I(C, m) || m.push(C), M++);
          }
          for (; m.length < a * 2;) m.push(getRandomItem(!0));
          let w = !1,
            b = 0;
          for (; !w && b < 50;) {
            L(m);
            let C = [];
            for (let A = 0; A < m.length; A++)
              (m[A].text === s.text ||
                (typeof m[A].text == "object" &&
                  m[A].text.n === s.text.n)) &&
                C.push(A);
            if (C.length >= 2) {
              let A = C[0],
                k = C[1],
                D = Math.floor(A / a),
                _ = A % a,
                X = Math.floor(k / a),
                Z = k % a;
              Math.abs(D - X) + Math.abs(_ - Z) > 1 &&
                !appState.prevBottomIndices.includes(A) &&
                !appState.prevBottomIndices.includes(k) &&
                ((w = !0), (appState.prevBottomIndices = [A, k]));
            } else w = !0;
            b++;
          }
        } else {
          let M = 0;
          for (; m.length < a * 2 && M < 100;) {
            let w = getRandomItem();
            (I(w, m) || m.push(w), M++);
          }
          for (; m.length < a * 2;) m.push(getRandomItem(!0));
          L(m);
        }
        let g = [],
          y = c - l;
        for (let safety = 0; g.length < y && safety < 100;) {
          let M = getRandomItem();
          (I(M, g) || g.push(M), safety++);
        }
        for (; g.length < y;) g.push(getRandomItem(!0));
        L(g);
        for (let M = 0; M < d; M++)
          M < l
            ? (h[M] = p[M])
            : M < c
              ? (h[M] = g[M - l])
              : (h[M] = m[M - c]);
      } else if (effectivePeekSystem === "peek_history_only") {
        let l = -1;
        if (
          ((appState.peekPosition = appState.peekPosition === 0 ? 1 : 0),
            appState.isHennessyMode)
        ) {
          let g = (u - 2) * a;
          l = appState.peekPosition === 0 ? g : g + a - 1;
        } else l = appState.peekPosition === 0 ? d - a : d - 1;
        let p = a,
          m = [];
        for (; m.length < p;) {
          let g = getRandomItem();
          I(g, m) || m.push(g);
        }
        if (appState.isForceMode) {
          let g = Math.floor(Math.random() * (p - 1)) + 1;
          m[g] = m[0];
        }
        for (let g = 0; g < d; g++)
          if (appState.isForceMode)
            if (g === l) {
              let y = n;
              (appState.currentMode === "cards" && (y = formatCardString(n)),
                (h[g] = createGridItemObject(y)));
            } else g < p ? (h[g] = m[g]) : (h[g] = getRandomItem());
          else g < p ? (h[g] = m[g]) : (h[g] = getRandomItem());
        if (appState.mnemonicaPlusForceTopLeft) {
          h[0] = createGridItemObject(formatCardString(appState.mnemonicaPlusForceTopLeft));
          appState.mnemonicaPlusForceTopLeft = !1;
        }
      } else if (effectivePeekSystem === "foolproof") {
        let c = [],
          p = appState.isForceMode;
        appState.isForceMode = !0;
        let m = 0;
        for (; c.length < d && m < 500;) {
          let g = getRandomItem();
          if (g && !I(g, c)) {
            let y = G(s),
              M = G(g);
            (!s || y !== M) && c.push(g);
          }
          m++;
        }
        for (; c.length < d;) c.push(getRandomItem(!0));
        appState.isForceMode = p;
        applyFoolproofPeekPlacement(c, a, u, s, n, p);
        for (let g = 0; g < d; g++) h[g] = c[g];
      } else if (effectivePeekSystem === "radial") {
        let l = null;
        if (appState.isForceMode && n) {
          let g = n;
          (appState.currentMode === "cards" && (g = formatCardString(n)), (l = createGridItemObject(g)));
        }
        let c = [],
          p = appState.isForceMode;
        appState.isForceMode = !0;
        let m = 0;
        for (; c.length < d && m < 500;) {
          let g = getRandomItem();
          if (g && !I(g, c)) {
            let y = G(s),
              M = G(g),
              FV = G(l);
            if ((!s || y !== M) && (!l || FV !== M)) c.push(g);
          }
          m++;
        }
        for (; c.length < d;) c.push(getRandomItem(!0));
        appState.isForceMode = p;
        let fPos = -1;
        if (l) {
          fPos = Math.floor(Math.random() * (a * 2));
          c[fPos] = l;
        }
        let pPos = -1;
        if (s) {
          let bottomStart = d - a * 2;
          pPos = bottomStart + Math.floor(Math.random() * (a * 2));
          c[pPos] = s;
        }
        for (let g = 0; g < d; g++) h[g] = c[g];
        appState.radialForcePos = fPos;
        appState.radialPeekPos = pPos;
      } else {
        let l = -1;
        if (
          ((appState.peekPosition = appState.peekPosition === 0 ? 1 : 0),
            appState.isHennessyMode)
        ) {
          let g = (u - 2) * a;
          l = appState.peekPosition === 0 ? g : g + a - 1;
        } else l = appState.peekPosition === 0 ? d - a : d - 1;

        let c = l - a * 2;
        c < 0 && (c = -1);
        let p = a,
          m = [];
        for (; m.length < p;) {
          let g = getRandomItem();
          I(g, m) || m.push(g);
        }
        if (appState.isForceMode) {
          let g = Math.floor(Math.random() * (p - 1)) + 1;
          m[g] = m[0];
        }
        for (let g = 0; g < d; g++)
          if (appState.isForceMode)
            if (g === l) {
              let y = n;
              (appState.currentMode === "cards" && (y = formatCardString(n)),
                (h[g] = createGridItemObject(y)));
            } else
              g === c && s !== null
                ? (h[g] = s)
                : g < p
                  ? (h[g] = m[g])
                  : (h[g] = getRandomItem());
          else
            g === l && s !== null
              ? (h[g] = s)
              : g < p
                ? (h[g] = m[g])
                : (h[g] = getRandomItem());

        if (appState.mnemonicaPlusForceTopLeft) {
          h[0] = createGridItemObject(formatCardString(appState.mnemonicaPlusForceTopLeft));
          appState.mnemonicaPlusForceTopLeft = !1;
        }
      }
      /* ===== MAX MODE Phase 2 (Words) and Phase 3 (Audio) ===== */
      if (appState.isMaxMode && appState.maxPhase === 2) {
        t.innerHTML = "";
        a = 3; u = 5; d = 15;
        t.style.gridTemplateColumns = `repeat(${a}, 1fr)`;
        t.style.gridTemplateRows = `repeat(${u}, 1fr)`;
        t.style.alignContent = "stretch";
        let pool = MAX_ADJECTIVES.filter(w => w.toLowerCase() !== "viscous");
        L(pool);
        let words = pool.slice(0, d);
        for (let l = 0; l < d; l++) {
          let c = document.createElement("div");
          c.className = "max-word-tile";
          c.dataset.value = words[l];
          c.innerText = words[l].toUpperCase();
          let handleForce = function (d) {
            if (window.postForceLockout) return;
            if (d && d.preventDefault) d.preventDefault();

            if (!appState.maxForceUsed) {
              c.innerHTML = "VISCOUS";
              c.classList.add("selected");
              appState.forceHasBeenUsed = true;
              appState.maxForceUsed = true;
              if (typeof vibrate === "function") vibrate(40);
              if (typeof syncUIState === "function") syncUIState();
            }
          };
          c.onclick = handleForce;
          c.ontouchstart = handleForce;
          t.appendChild(c);
        }
        syncUIState();
        return;
      }
      if (appState.isMaxMode && appState.maxPhase === 3) {
        t.style.gridTemplateColumns = "1fr";
        t.style.gridTemplateRows = "1fr";
        t.innerHTML = "";
        let audioDiv = document.createElement("div");
        audioDiv.className = "max-audio-ui";
        audioDiv.innerHTML = `
                <div class="max-timer" id="max-timer">5.0</div>
                <button class="max-record-btn" id="max-record-btn">GRAVAR</button>
                <div class="max-audio-controls">
                  <button class="max-play-btn" id="max-play-btn" disabled>OUVIR</button>
                  <button class="max-reverse-btn" id="max-reverse-btn" disabled>INVERTER</button>
                </div>
              `;
        t.appendChild(audioDiv);
        syncUIState();
        let rbPhase3 = document.getElementById("randomise-btn");
        if (rbPhase3) {
          rbPhase3.innerHTML = '<div>VOLTAR AO INÍCIO</div>';
          rbPhase3.style.display = "block";
          rbPhase3.style.textTransform = "uppercase";
        }
        // Audio recorder logic
        let ctx = new (window.AudioContext || window.webkitAudioContext)();
        appState.maxAudioCtx = ctx;
        const isIOSMaxAudioDevice = () => {
          if (/iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream) {
            return true;
          }
          return (
            typeof navigator.maxTouchPoints === "number" &&
            navigator.maxTouchPoints > 1 &&
            navigator.platform === "MacIntel"
          );
        };
        const revokeMaxAudioObjectUrl = (key) => {
          const url = appState[key];
          if (!url) return;
          try {
            URL.revokeObjectURL(url);
          } catch {
            /* ignore stale object URL cleanup */
          }
          appState[key] = null;
        };
        const audioBufferToWavBlob = (buffer) => {
          const numChannels = buffer.numberOfChannels;
          const sampleRate = buffer.sampleRate;
          const length = buffer.length;
          const bitDepth = 16;
          const bytesPerSample = bitDepth / 8;
          const blockAlign = numChannels * bytesPerSample;
          const dataSize = length * blockAlign;
          const wavBuffer = new ArrayBuffer(44 + dataSize);
          const view = new DataView(wavBuffer);
          const writeAscii = (offset, text) => {
            for (let i = 0; i < text.length; i++) {
              view.setUint8(offset + i, text.charCodeAt(i));
            }
          };
          writeAscii(0, "RIFF");
          view.setUint32(4, 36 + dataSize, true);
          writeAscii(8, "WAVE");
          writeAscii(12, "fmt ");
          view.setUint32(16, 16, true);
          view.setUint16(20, 1, true);
          view.setUint16(22, numChannels, true);
          view.setUint32(24, sampleRate, true);
          view.setUint32(28, sampleRate * blockAlign, true);
          view.setUint16(32, blockAlign, true);
          view.setUint16(34, bitDepth, true);
          writeAscii(36, "data");
          view.setUint32(40, dataSize, true);
          const channels = [];
          for (let ch = 0; ch < numChannels; ch++) {
            channels.push(buffer.getChannelData(ch));
          }
          let offset = 44;
          for (let i = 0; i < length; i++) {
            for (let ch = 0; ch < numChannels; ch++) {
              const sample = Math.max(-1, Math.min(1, channels[ch][i]));
              view.setInt16(
                offset,
                sample < 0 ? sample * 0x8000 : sample * 0x7fff,
                true,
              );
              offset += 2;
            }
          }
          return new Blob([wavBuffer], { type: "audio/wav" });
        };
        const buildMaxReversedWavObjectUrl = (buffer) => {
          const numChannels = buffer.numberOfChannels;
          const length = buffer.length;
          const sampleRate = buffer.sampleRate;
          const revBuffer = {
            numberOfChannels: numChannels,
            length,
            sampleRate,
            getChannelData(ch) {
              const inp = buffer.getChannelData(ch);
              const out = new Float32Array(length);
              for (let i = 0; i < length; i++) {
                out[i] = inp[length - 1 - i];
              }
              return out;
            },
          };
          return URL.createObjectURL(audioBufferToWavBlob(revBuffer));
        };
        const playMaxHtmlAudio = async (url) => {
          const a = new Audio(url);
          a.preload = "auto";
          a.playsInline = true;
          a.setAttribute("playsinline", "");
          await a.play();
          return a;
        };
        const updateMaxAudioDiag = (patch) => {
          const prev =
            appState.maxAudioDiag && typeof appState.maxAudioDiag === "object"
              ? appState.maxAudioDiag
              : {};
          appState.maxAudioDiag = {
            ...prev,
            ...patch,
            lastUpdatedMs: Date.now(),
          };
        };
        const setMaxAudioFailure = (status, errorText) => {
          updateMaxAudioDiag({
            status,
            route: "none",
            lastError: String(errorText || "unknown"),
          });
        };
        const ensureMaxAudioContextRunning = async () => {
          if (!ctx || ctx.state === "closed") {
            ctx = new (window.AudioContext || window.webkitAudioContext)();
            appState.maxAudioCtx = ctx;
          }
          if (ctx.state !== "running") {
            try {
              await ctx.resume();
            } catch {
              /* iOS may reject resume outside trusted gesture */
            }
          }
          updateMaxAudioDiag({ contextState: String(ctx.state || "unknown") });
          return ctx;
        };
        const decodeAudioDataCompat = (audioCtx, arrBuf) => {
          return new Promise((resolve, reject) => {
            // Some WebKit builds mutate/consume the input buffer on decode.
            const srcBuf = arrBuf.slice(0);
            try {
              const maybePromise = audioCtx.decodeAudioData(srcBuf);
              if (maybePromise && typeof maybePromise.then === "function") {
                maybePromise.then(resolve).catch(reject);
                return;
              }
            } catch {
              /* fall back to callback style */
            }
            try {
              audioCtx.decodeAudioData(srcBuf, resolve, reject);
            } catch (err) {
              reject(err);
            }
          });
        };
        const pickMaxRecorderMimeType = () => {
          try {
            if (typeof MediaRecorder === "undefined") return "";
            if (typeof MediaRecorder.isTypeSupported !== "function") return "";
            const prefs = [
              "audio/mp4;codecs=mp4a.40.2",
              "audio/mp4",
              "audio/webm;codecs=opus",
              "audio/webm",
            ];
            for (const mt of prefs) {
              if (MediaRecorder.isTypeSupported(mt)) return mt;
            }
          } catch {
            /* ignore detection errors */
          }
          return "";
        };
        const MIN_RECORDING_BYTES = 2048;
        const MIN_DECODE_DURATION_SEC = 0.2;
        let recordBtn = document.getElementById("max-record-btn");
        let playBtn = document.getElementById("max-play-btn");
        let reverseBtn = document.getElementById("max-reverse-btn");
        let timerEl = document.getElementById("max-timer");
        revokeMaxAudioObjectUrl("maxAudioPlaybackUrl");
        revokeMaxAudioObjectUrl("maxAudioReversePlaybackUrl");
        appState.maxAudioBuffer = null;
        updateMaxAudioDiag({
          status: "ready_to_record",
          route: "none",
          recorderMime: "—",
          chunkCount: 0,
          nonEmptyChunks: 0,
          totalBytes: 0,
          decodedDurationSec: "—",
          contextState: String(ctx.state || "unknown"),
          lastError: "—",
        });
        const maxPhase3RecordOnce = async () => {
          try {
            await ensureMaxAudioContextRunning();
            let stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            sbHideMediaToast();
            const recorderMimeType = pickMaxRecorderMimeType();
            let recorder = recorderMimeType
              ? new MediaRecorder(stream, { mimeType: recorderMimeType })
              : new MediaRecorder(stream);
            let chunks = [];
            recorder.ondataavailable = (ev) => chunks.push(ev.data);
            recorder.onerror = (ev) => {
              const errText =
                ev && ev.error && ev.error.message
                  ? ev.error.message
                  : "media-recorder-error";
              setMaxAudioFailure("record_error", errText);
            };
            recorder.onstop = async () => {
              stream.getTracks().forEach(tk => tk.stop());
              let successCode = () => {
                appState.maxPhase = 4;
                let rb = document.getElementById("randomise-btn");
                if (rb) {
                  rb.innerHTML = '<div>voltar ao início do experimento</div>';
                  rb.style.display = "block";
                  rb.style.textTransform = "lowercase";
                }
              };
              const nonEmpty = chunks.filter((c) => c && Number(c.size) > 0);
              const totalBytes = nonEmpty.reduce((sum, c) => sum + Number(c.size || 0), 0);
              const blobType =
                (recorder && recorder.mimeType) ||
                recorderMimeType ||
                "audio/mp4";
              updateMaxAudioDiag({
                recorderMime: blobType,
                chunkCount: chunks.length,
                nonEmptyChunks: nonEmpty.length,
                totalBytes,
                status: "recorded",
                lastError: "—",
              });
              if (!nonEmpty.length || totalBytes < MIN_RECORDING_BYTES) {
                appState.maxAudioBuffer = null;
                playBtn.disabled = true;
                reverseBtn.disabled = true;
                timerEl.textContent = "ERRO";
                recordBtn.classList.remove("recording");
                setMaxAudioFailure(
                  "capture_too_small",
                  `capture-bytes:${totalBytes}`,
                );
                sbShowMediaToast(
                  "A gravação está vazia ou curta demais, toque em GRAVAR novamente",
                  () => maxPhase3RecordOnce(),
                );
                successCode();
                return;
              }
              let blob = new Blob(nonEmpty, { type: blobType });
              revokeMaxAudioObjectUrl("maxAudioPlaybackUrl");
              revokeMaxAudioObjectUrl("maxAudioReversePlaybackUrl");
              appState.maxAudioPlaybackUrl = URL.createObjectURL(blob);
              let arrBuf = await blob.arrayBuffer();
              try {
                const runningCtx = await ensureMaxAudioContextRunning();
                const buffer = await decodeAudioDataCompat(runningCtx, arrBuf);
                const dur = Number(buffer && buffer.duration ? buffer.duration : 0);
                if (!buffer || !Number.isFinite(dur) || dur < MIN_DECODE_DURATION_SEC) {
                  appState.maxAudioBuffer = null;
                  playBtn.disabled = false; // HTMLAudio fallback still works
                  reverseBtn.disabled = true;
                  timerEl.textContent = "PRONTO";
                  recordBtn.classList.remove("recording");
                  setMaxAudioFailure(
                    "decode_too_short",
                    `decoded-seconds:${dur.toFixed(3)}`,
                  );
                  updateMaxAudioDiag({
                    status: "ready_play_only",
                    route: "html-audio",
                    decodedDurationSec: dur.toFixed(3),
                  });
                  sbShowMediaToast(
                    "O áudio pode ser reproduzido, mas não pode ser invertido neste dispositivo",
                    () => maxPhase3RecordOnce(),
                  );
                  successCode();
                  return;
                }
                appState.maxAudioBuffer = buffer;
                if (isIOSMaxAudioDevice()) {
                  appState.maxAudioReversePlaybackUrl =
                    buildMaxReversedWavObjectUrl(buffer);
                } else {
                  appState.maxAudioReversePlaybackUrl = null;
                }
                playBtn.disabled = false;
                reverseBtn.disabled = false;
                timerEl.textContent = "PRONTO";
                recordBtn.classList.remove("recording");
                updateMaxAudioDiag({
                  status: "ready_full",
                  route: isIOSMaxAudioDevice() ? "html-audio" : "webaudio",
                  decodedDurationSec: dur.toFixed(3),
                  lastError: "—",
                });
                successCode();
              } catch (err) {
                console.error("Decode sync error:", err);
                appState.maxAudioBuffer = null;
                playBtn.disabled = false; // allow fallback via HTMLAudio
                reverseBtn.disabled = true;
                timerEl.textContent = "PRONTO";
                setMaxAudioFailure(
                  "decode_failed",
                  err && err.message ? err.message : String(err),
                );
                updateMaxAudioDiag({
                  status: "ready_play_only",
                  route: "html-audio",
                });
                sbShowMediaToast(
                  "Gravação salva, a reprodução invertida não está disponível neste aparelho",
                  () => maxPhase3RecordOnce(),
                );
                recordBtn.classList.remove("recording");
                successCode();
              }
            };
            recorder.start();
            appState.maxAudioBuffer = null;
            revokeMaxAudioObjectUrl("maxAudioReversePlaybackUrl");
            playBtn.disabled = true;
            reverseBtn.disabled = true;
            recordBtn.classList.add("recording");
            recordBtn.disabled = true;
            updateMaxAudioDiag({
              status: "recording",
              route: "none",
              recorderMime: recorder.mimeType || recorderMimeType || "—",
              chunkCount: 0,
              nonEmptyChunks: 0,
              totalBytes: 0,
              decodedDurationSec: "—",
              lastError: "—",
            });
            let remaining = 5.0;
            let iv = setInterval(() => {
              remaining -= 0.1;
              if (remaining <= 0) { clearInterval(iv); remaining = 0; }
              timerEl.textContent = remaining.toFixed(1);
            }, 100);
            setTimeout(() => {
              if (recorder && recorder.state !== "inactive") {
                recorder.stop();
              }
              clearInterval(iv);
              recordBtn.disabled = false;
            }, 5000);
          } catch (err) {
            console.error("Mic access error:", err);
            setMaxAudioFailure(
              "mic_error",
              err && err.message ? err.message : String(err),
            );
            sbShowMediaToast(
              "Microfone indisponível ou bloqueado, permita o acesso e tente novamente",
              () => maxPhase3RecordOnce(),
            );
            timerEl.textContent = "5.0";
            recordBtn.disabled = false;
            recordBtn.classList.remove("recording");
          }
        };
        recordBtn.onclick = () => {
          maxPhase3RecordOnce();
        };
        playBtn.onclick = async () => {
          if (!appState.maxAudioBuffer && !appState.maxAudioPlaybackUrl) return;
          try {
            if (isIOSMaxAudioDevice() && appState.maxAudioPlaybackUrl) {
              await playMaxHtmlAudio(appState.maxAudioPlaybackUrl);
              updateMaxAudioDiag({ status: "playing", route: "html-audio" });
              return;
            }
            if (appState.maxAudioBuffer) {
              const runningCtx = await ensureMaxAudioContextRunning();
              let src = runningCtx.createBufferSource();
              src.buffer = appState.maxAudioBuffer;
              src.connect(runningCtx.destination);
              src.start();
              updateMaxAudioDiag({ status: "playing", route: "webaudio" });
              return;
            }
            if (!appState.maxAudioPlaybackUrl) {
              throw new Error("no-playback-url");
            }
            await playMaxHtmlAudio(appState.maxAudioPlaybackUrl);
            updateMaxAudioDiag({ status: "playing", route: "html-audio" });
          } catch (err) {
            console.error("Play error:", err);
            setMaxAudioFailure(
              "play_failed",
              err && err.message ? err.message : String(err),
            );
            sbShowMediaToast(
              "Falha na reprodução, toque em GRAVAR e tente novamente",
              () => maxPhase3RecordOnce(),
            );
          }
        };
        reverseBtn.onclick = async () => {
          if (!appState.maxAudioBuffer && !appState.maxAudioReversePlaybackUrl) return;
          try {
            if (isIOSMaxAudioDevice()) {
              let revUrl = appState.maxAudioReversePlaybackUrl;
              if (!revUrl && appState.maxAudioBuffer) {
                revUrl = buildMaxReversedWavObjectUrl(appState.maxAudioBuffer);
                appState.maxAudioReversePlaybackUrl = revUrl;
              }
              if (!revUrl) {
                throw new Error("no-reverse-url");
              }
              await playMaxHtmlAudio(revUrl);
              updateMaxAudioDiag({ status: "playing_reverse", route: "html-audio" });
              return;
            }
            const runningCtx = await ensureMaxAudioContextRunning();
            let buf = appState.maxAudioBuffer;
            let revBuf = runningCtx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
            for (let ch = 0; ch < buf.numberOfChannels; ch++) {
              let inp = buf.getChannelData(ch);
              let out = revBuf.getChannelData(ch);
              for (let i = 0; i < inp.length; i++) out[i] = inp[inp.length - 1 - i];
            }
            let src = runningCtx.createBufferSource();
            src.buffer = revBuf;
            src.connect(runningCtx.destination);
            src.start();
            updateMaxAudioDiag({ status: "playing_reverse", route: "webaudio" });
          } catch (err) {
            console.error("Reverse play error:", err);
            setMaxAudioFailure(
              "reverse_failed",
              err && err.message ? err.message : String(err),
            );
            sbShowMediaToast(
              "Falha ao reproduzir ao contrário, toque em GRAVAR e tente novamente",
              () => maxPhase3RecordOnce(),
            );
          }
        };
        return;
      }
      if (appState.oneTimeForceValue) {
        // Place the cued card in exactly 2 random positions within the top two rows
        const topTwoRowsSize = Math.min(a * 2, d);
        if (topTwoRowsSize >= 2) {
          // Generate two distinct random positions within top two rows
          const pos1 = Math.floor(Math.random() * topTwoRowsSize);
          let pos2 = Math.floor(Math.random() * (topTwoRowsSize - 1));
          if (pos2 >= pos1) pos2++; // Ensure pos2 is different from pos1
          
          const cuedCard = createGridItemObject(formatCardString(appState.oneTimeForceValue));
          h[pos1] = cuedCard;
          h[pos2] = cuedCard;
          
          // Fill remaining positions in top two rows with random non-duplicate cards
          const usedCards = [cuedCard];
          for (let g = 0; g < topTwoRowsSize; g++) {
            if (g !== pos1 && g !== pos2) {
              let randomCard;
              let attempts = 0;
              do {
                randomCard = getRandomItem();
                attempts++;
              } while (I(randomCard, usedCards) && attempts < 100);
              h[g] = randomCard;
              usedCards.push(randomCard);
            }
          }
        } else if (topTwoRowsSize === 1) {
          // Edge case: only one position available
          h[0] = createGridItemObject(formatCardString(appState.oneTimeForceValue));
        }
        appState.oneTimeForceValue = null;
      }
      // Memdeck cue mode: display cued card only TWICE in top two rows (rest are random)
      if (appState.memdeckCueDisplayCard && appState.isMemdeckMode) {
        // Place the cued card in exactly 2 random positions within the top two rows
        const topTwoRowsSize = Math.min(a * 2, d); // Total positions in top two rows
        if (topTwoRowsSize >= 2) {
          // Generate two distinct random positions within top two rows
          const pos1 = Math.floor(Math.random() * topTwoRowsSize);
          let pos2 = Math.floor(Math.random() * (topTwoRowsSize - 1));
          if (pos2 >= pos1) pos2++; // Ensure pos2 is different from pos1
          
          const cuedCard = createGridItemObject(formatCardString(appState.memdeckCueDisplayCard));
          h[pos1] = cuedCard;
          h[pos2] = cuedCard;
          
          // Fill remaining positions in top two rows with random non-duplicate cards
          const usedCards = [cuedCard];
          for (let g = 0; g < topTwoRowsSize; g++) {
            if (g !== pos1 && g !== pos2) {
              let randomCard;
              let attempts = 0;
              do {
                randomCard = getRandomItem();
                attempts++;
              } while (I(randomCard, usedCards) && attempts < 100);
              h[g] = randomCard;
              usedCards.push(randomCard);
            }
          }
        } else if (topTwoRowsSize === 1) {
          // Edge case: only one position available
          h[0] = createGridItemObject(formatCardString(appState.memdeckCueDisplayCard));
        }
        // Clear the display flag after one render
        appState.memdeckCueDisplayCard = null;
      }
      // Memdeck pending cross-force indicator: show duplicate in force zone after swipe (before shuffle arm).
      if (
        appState.isMemdeckMode &&
        appState.memdeckPendingArmModule &&
        appState.currentMode === appState.memdeckPendingArmModule &&
        appState.memdeckPendingDisplayValue != null &&
        String(appState.memdeckPendingDisplayValue).trim() !== ""
      ) {
        const topTwoRowsSize = Math.min(a * 2, d);
        const pendingRaw = String(appState.memdeckPendingDisplayValue).trim();
        const pendingDisplay =
          appState.currentMode === "cards"
            ? formatCardString(pendingRaw)
            : pendingRaw;
        if (topTwoRowsSize >= 2) {
          const pos1 = Math.floor(Math.random() * topTwoRowsSize);
          let pos2 = Math.floor(Math.random() * (topTwoRowsSize - 1));
          if (pos2 >= pos1) pos2++;
          const pendingItem = createGridItemObject(pendingDisplay);
          h[pos1] = pendingItem;
          h[pos2] = pendingItem;
          const usedItems = [pendingItem];
          for (let g = 0; g < topTwoRowsSize; g++) {
            if (g !== pos1 && g !== pos2) {
              let randomItem;
              let attempts = 0;
              do {
                randomItem = getRandomItem();
                attempts++;
              } while (I(randomItem, usedItems) && attempts < 100);
              h[g] = randomItem;
              usedItems.push(randomItem);
            }
          }
        } else if (topTwoRowsSize === 1) {
          h[0] = createGridItemObject(pendingDisplay);
        }
      }
      // FULL STACK MODE: Generate sequential stack cards
      if (appState.isMemdeckMode && appState.memdeckFullStackMode && appState.currentMode === "cards") {
        const mode = appState.operationalMode;
        const stack = window.MEMDECK.getOffsetStack(mode, 0); // Get full stack with no offset
        
        for (let i = 0; i < d; i++) {
          const stackIndex = (appState.memdeckFullStackStartIndex + i) % 52;
          const card = stack[stackIndex];
          h[i] = createGridItemObject(formatCardString(card));
        }
      }
      // USER LIST FULL STACK: sequential list/album order from random start (Full Range)
      if (_isUserListFullStackEligible() && appState.userListFullStackMode) {
        const stackItems = _getUserListFullStackItems();
        const stackLen = stackItems.length;
        for (let i = 0; i < d; i++) {
          h[i] = createGridItemObject(
            stackItems[(appState.userListFullStackStartIndex + i) % stackLen],
          );
        }
      }
      if (
        appState.currentMode === "jngl" &&
        appState.operationalMode === "jngl" &&
        appState.jnglZigzagRevealWord
      ) {
        let word = String(appState.jnglZigzagRevealWord).toUpperCase();
        let six = word.slice(0, 6);
        let blockedLetters = new Set(
          six
            .split("")
            .map((ch) => String(ch || "").trim().toUpperCase())
            .filter(Boolean),
        );
        let zigzagIdx = new Set();
        for (let r = 0; r < 6 && r < u; r++) {
          let col = r % 2 === 0 ? 1 : 2;
          if (col >= a) continue;
          let idx = r * a + col;
          if (idx >= d || r >= six.length) continue;
          let ch = six[r];
          if (ch) {
            h[idx] = createGridItemObject(ch);
            zigzagIdx.add(idx);
          }
        }
        let protect = new Set(zigzagIdx);
        if (
          appState.isForceMode &&
          n != null &&
          n !== "" &&
          appState.prevTopIndices &&
          appState.prevTopIndices.length === 2
        ) {
          protect.add(appState.prevTopIndices[0]);
          protect.add(appState.prevTopIndices[1]);
        }
        if (
          appState.peekSystem === "radial" &&
          typeof appState.radialForcePos === "number" &&
          appState.radialForcePos >= 0
        ) {
          protect.add(appState.radialForcePos);
        }
        if (appState.peekSystem === "foolproof") {
          if (appState.isForceMode && n) protect.add(0);
          if (s && s.text != null) protect.add(getGridBottomLeftIndex(a, u));
        }
        if (
          appState.isForceMode &&
          n != null &&
          n !== "" &&
          appState.peekSystem !== "one_shot" &&
          appState.peekSystem !== "foolproof" &&
          appState.peekSystem !== "radial" &&
          appState.peekSystem !== "peek_history_only"
        ) {
          let lPeek = -1;
          if (appState.isHennessyMode) {
            let gRow = (u - 2) * a;
            lPeek =
              appState.peekPosition === 0 ? gRow : gRow + a - 1;
          } else {
            lPeek =
              appState.peekPosition === 0 ? d - a : d - 1;
          }
          if (lPeek >= 0 && lPeek < d) protect.add(lPeek);
        }
        for (let i = 0; i < d; i++) {
          if (zigzagIdx.has(i)) continue;
          if (!protect.has(i)) {
            h[i] = createGridItemObject(jnglRandomTileLetter(blockedLetters));
            continue;
          }
          let currentLetter = String(G(h[i]) || "").toUpperCase();
          if (blockedLetters.has(currentLetter)) {
            h[i] = createGridItemObject(jnglRandomTileLetter(blockedLetters));
          }
        }
        appState.jnglZigzagRevealWord = null;
      }
      if (appState.currentMode === "camera" && appState._cameraViewMode === "tiles") {
        let items = (appState.DATA.camera && appState.DATA.camera.items) || [];
        if (appState.peekSystem === "one_shot") {
          xRenderOneShotCameraGrid(h, a, u, items, s, n);
        } else if (!appState._cameraPuzzleShuffled) {
          for (let g = 0; g < d && g < items.length; g++) {
            h[g] = createGridItemObject(items[g]);
          }
          xApplyLastPeekToCameraGrid(h, a, u, s, n, appState.isForceMode);
        } else {
          let arr = [];
          for (let g = 0; g < d && g < items.length; g++) {
            arr.push(createGridItemObject(items[g]));
          }
          L(arr);
          for (let g = 0; g < d; g++) h[g] = arr[g];
          xApplyLastPeekToCameraGrid(h, a, u, s, n, appState.isForceMode);
        }
      }
      if (appState.currentMode === "fmp") {
        let fmpItems = (appState.DATA.fmp && appState.DATA.fmp.items) || [];
        for (let gi = 0; gi < d && gi < fmpItems.length; gi++) {
          h[gi] = createGridItemObject(fmpItems[gi]);
        }
      }
      if (
        appState.operationalMode === "booktest" &&
        appState.currentMode === "booktest_pages" &&
        appState.booktestPersistent11CueActive &&
        [0, 1, 2, 3].includes(Number(appState.booktestPersistent11CueSlot))
      ) {
        const cueIdx = booktestCueGridIndexFromSlot(
          appState.booktestPersistent11CueSlot,
          a,
          u,
        );
        if (cueIdx >= 0 && cueIdx < h.length) {
          const pageItems =
            (appState.DATA.booktest_pages &&
              Array.isArray(appState.DATA.booktest_pages.items) &&
              appState.DATA.booktest_pages.items) ||
            [];
          const hasReal11 = pageItems.some((v) => String(v).trim() === "11");
          const non11Pool = pageItems.filter((v) => String(v).trim() !== "11");
          const replacementValue =
            non11Pool.length > 0
              ? String(non11Pool[Math.floor(Math.random() * non11Pool.length)])
              : "—";
          for (let bi = 0; bi < h.length; bi++) {
            if (bi === cueIdx) continue;
            if (String(G(h[bi]) ?? "").trim() === "11") {
              h[bi] = { text: replacementValue };
            }
          }
          h[cueIdx] = {
            text: "11",
            _booktestSyntheticCue11: !hasReal11,
          };
          appState.booktestSynthetic11Enabled = !hasReal11;
          appState.booktestSynthetic11TileIndex = hasReal11 ? -1 : cueIdx;
        }
      }
      if (
        effectivePeekSystem === "foolproof" &&
        s &&
        s.text != null &&
        shouldApplyFoolproofFinalPass()
      ) {
        applyFoolproofPeekPlacement(h, a, u, s, n, appState.isForceMode);
      }
      const resumedGrid = takeInstantGrid(a, u);
      if (resumedGrid) h = resumedGrid;
      let tacticalStaggerHere =
        (appState.currentMode === "tactical" || appState.currentMode === "tactical_terrain") &&
        tacticalPrevCells &&
        tacticalPrevCells.length === d;
      if (tacticalStaggerHere) appState._tacticalStaggerTimers = [];
      for (let l = 0; l < d; l++) {
        let c = document.createElement("div");
        if (
          ((c.className = `box ${appState.currentMode}`),
            appState.operationalMode === "ultramem" &&
            c.classList.add("ultramem-mode"),
            appState.currentMode === "chess")
        ) {
          let m = Math.floor(l / a),
            g = l % a;
          (m + g) % 2 === 0 && c.classList.add("chess-alt");
        }
        if (effectivePeekSystem === "radial") {
          if (l === appState.radialForcePos) c.classList.add("radial-force");
          if (l === appState.radialPeekPos) c.classList.add("radial-peek");
        }

        // Dead or Alive: guarantee a mix of masks (not all tiles the same).
        if (appState.currentMode === "dead_or_alive" && DOA_TORN_MASKS && DOA_TORN_MASKS.length) {
          // Rotate mask set each render so shuffles feel "alive", but keep per-tile determinism.
          let rot = Math.floor(Date.now() / 1000) % DOA_TORN_MASKS.length;
          let mi = (l + rot) % DOA_TORN_MASKS.length;
          c.style.setProperty("--doa-torn-mask", `url('${DOA_TORN_MASKS[mi]}')`);
        }

        let p = h[l];
        p || (p = getRandomItem());
        if (
          tacticalStaggerHere &&
          tacticalPrevCells[l] != null
        ) {
          At(c, tacticalPrevCells[l], l);
          po(c);
          t.appendChild(c);
          let pNew = p;
          let delay = Math.floor(Math.random() * (TACTICAL_STAGGER_MAX_MS + 1));
          appState._tacticalStaggerTimers.push(
            setTimeout(() => {
              At(c, pNew, l);
            }, delay),
          );
        } else {
          At(c, p, l);
          if (
            p &&
            p._booktestSyntheticCue11 === true &&
            appState.booktestSynthetic11Enabled &&
            l === appState.booktestSynthetic11TileIndex
          ) {
            c.dataset.booktestSynthetic11 = "1";
          } else {
            delete c.dataset.booktestSynthetic11;
          }
          po(c);
          t.appendChild(c);
        }
      }
      if (appState.operationalMode === "fmp") {
        void loadFmpSession().then((v) => v.afterFmpGridRender());
      }
      if (appState._tacticalStaggerShuffleNext)
        appState._tacticalStaggerShuffleNext = !1;
      if (
        appState.isMaxMode &&
        appState.maxPhase === 1 &&
        appState.currentMode === "science" &&
        appState.maxForceUsed
      ) {
        const forcedValue =
          appState.MODULE_STATES &&
          appState.MODULE_STATES.science &&
          appState.MODULE_STATES.science.forceValue
            ? String(appState.MODULE_STATES.science.forceValue).trim().toLowerCase()
            : "";
        if (forcedValue) {
          let matched = null;
          t.querySelectorAll(".box.science-box").forEach((tile) => {
            tile.classList.remove("selected");
            if (!matched) {
              const tileValue = (tile.dataset.value || "").trim().toLowerCase();
              if (tileValue === forcedValue) matched = tile;
            }
          });
          if (matched) matched.classList.add("selected");
        }
      }
      /* Ultramem: add swapped cue after paint so border-radius transition runs (class on create = no transition). */
      if (
        appState.operationalMode === "ultramem" &&
        appState.ultramemSwappedIndices &&
        appState.ultramemSwappedIndices.length > 0
      ) {
        let gridEl = t;
        let applyUltramemSwappedCue = () => {
          if (appState.operationalMode !== "ultramem") return;
          let g = gridEl && gridEl.isConnected ? gridEl : document.getElementById("grid-container");
          if (!g) return;
          let ix = appState.ultramemSwappedIndices;
          let boxes = [];
          for (let ci = 0; ci < g.children.length; ci++) {
            let ch = g.children[ci];
            ch.classList && ch.classList.contains("box") && boxes.push(ch);
          }
          for (let ii = 0; ii < ix.length; ii++) {
            let si = ix[ii];
            if (si >= 0 && si < boxes.length) boxes[si].classList.add("ultramem-swapped");
          }
        };
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(() => requestAnimationFrame(applyUltramemSwappedCue));
        } else {
          setTimeout(applyUltramemSwappedCue, 32);
        }
      }
      if (isTiltSessionActive()) {
        const tiltTiles = document.querySelectorAll(
          "#grid-container > .box:not(.flipped)",
        );
        if (
          appState.tiltSelectedIndex < 0 ||
          appState.tiltSelectedIndex >= tiltTiles.length
        ) {
          stopTiltSession("grid-changed");
          appState.tiltSelectedIndex = -1;
        }
      }
      markThemeRenderSucceeded();
      if (isSportCompositeTheme(appState.currentMode)) {
        scheduleFitFootballNationNames(t);
      }
      xSyncCameraUI();
      saveInstantGrid();
      } catch (renderErr) {
        console.warn("[Switchblade] renderGrid", appState.currentMode, renderErr);
        recoverSwitchbladePresentation("render-grid-error");
        if (t) t.innerHTML = "";
        clearGridSwipeTransitionStyles();
        if (revertToLastRenderableTheme("render-grid-error")) return;
        const fallback =
          appState.MODES_ORDER.find((m) => canThemeBeSwipedTo(m)) || "cards";
        if (appState.currentMode !== fallback && !appState._revertThemeInProgress) {
          appState.currentMode = fallback;
          appState.currentModeIndex = Math.max(
            0,
            appState.MODES_ORDER.indexOf(fallback),
          );
          Storage.setItem("fp_current_mode", fallback);
          Storage.setItem("fp_current_module", fallback);
          ensureModuleState(fallback);
          appState._revertThemeInProgress = true;
          try {
            renderGrid();
          } finally {
            appState._revertThemeInProgress = false;
          }
        }
      }
    }
    function L(t) {
      for (let o = t.length - 1; o > 0; o--) {
        let s = Math.floor(Math.random() * (o + 1));
        [t[o], t[s]] = [t[s], t[o]];
      }
    }
    function G(t) {
      return !t || !t.text
        ? null
        : typeof t.text == "object"
          ? t.text.n
          : t.text;
    }
    function I(t, o) {
      let s = G(t);
      for (let n of o) if (s === G(n)) return !0;
      return !1;
    }
    function ensureFootballNationFont() {
      if (!document.getElementById("sb-football-fugaz-font")) {
        let link = document.createElement("link");
        link.id = "sb-football-fugaz-font";
        link.rel = "stylesheet";
        link.href =
          "https://fonts.googleapis.com/css2?family=Fugaz+One&display=swap";
        document.head.appendChild(link);
      }
      if (document.fonts && document.fonts.load) {
        document.fonts.load('400 1em "Fugaz One"').catch(() => {});
      }
      ensureFootballNationNameResizeObserver();
    }
    let _fitFootballNamesRaf = 0;
    let _footballNameResizeObs = null;
    function fitFootballNationNameEl(el) {
      if (!el || !el.isConnected) return;
      let cs = getComputedStyle(el),
        maxPx = parseFloat(cs.getPropertyValue("--football-name-max")) || 18,
        minPx = parseFloat(cs.getPropertyValue("--football-name-min")) || 7;
      el.classList.remove("football-nation-name--wrap");
      el.style.fontSize = "";
      el.style.letterSpacing = "";
      el.style.whiteSpace = "nowrap";
      let size = maxPx;
      el.style.fontSize = size + "px";
      while (size > minPx && el.scrollWidth > el.clientWidth + 1) {
        size -= 0.5;
        el.style.fontSize = size + "px";
      }
      if (el.scrollWidth > el.clientWidth + 1) {
        el.classList.add("football-nation-name--wrap");
        el.style.fontSize = minPx + "px";
        el.style.letterSpacing = "-0.03em";
      }
    }
    function fitFootballNationNames(root) {
      let scope = root && root.querySelectorAll ? root : document;
      scope.querySelectorAll(".football-nation-name").forEach(fitFootballNationNameEl);
    }
    function scheduleFitFootballNationNames(root) {
      if (_fitFootballNamesRaf) cancelAnimationFrame(_fitFootballNamesRaf);
      _fitFootballNamesRaf = requestAnimationFrame(() => {
        _fitFootballNamesRaf = 0;
        let run = () => fitFootballNationNames(root);
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(run).catch(run);
        } else {
          run();
        }
      });
    }
    function ensureFootballNationNameResizeObserver() {
      if (_footballNameResizeObs) return;
      let grid = document.getElementById("grid-container");
      if (!grid || typeof ResizeObserver === "undefined") return;
      _footballNameResizeObs = new ResizeObserver(() => {
        if (isSportCompositeTheme(appState.currentMode)) {
          scheduleFitFootballNationNames(grid);
        }
      });
      _footballNameResizeObs.observe(grid);
    }
    function footballNationTileHtml(name, idx, data) {
      let cols = data.cols || 8,
        rows = data.rows || 6,
        src =
          data.src ||
          (data.sources && data.sources[0] && data.sources[0].src) ||
          "",
        col = idx % cols,
        row = Math.floor(idx / cols),
        bgX = cols > 1 ? (col / (cols - 1)) * 100 : 0,
        bgY = rows > 1 ? (row / (rows - 1)) * 100 : 0,
        safe = String(data === appState.DATA.football_nations ? itemPt("flags", name) : name)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/"/g, "&quot;"),
        flagStyle = `background-image:url('${src}');background-size:${cols * 100}% ${rows * 100}%;background-position:${bgX}% ${bgY}%;`;
      let tileClass = "football-nation-tile";
      let tileStyle = "";
      const brand = teamColorsForSportTile(name, data);
      if (brand) {
        tileClass += " football-nation-tile--team-colors";
        const coverGrad = teamHexCoverGradient(
          brand.primary,
          brand.secondary,
          brand.coverFade,
        );
        const borderGrad = teamHexBorderGradient(
          brand.primary,
          brand.secondary,
          brand.borderFade,
        );
        tileStyle += `--team-hex-cover:${coverGrad};--team-hex-border:${borderGrad};`;
      }
      if (typeof data.logoScale === "number" && data.logoScale > 0 && data.logoScale < 1) {
        tileClass += " football-nation-tile--logo-scaled";
        tileStyle += `--football-logo-scale:${data.logoScale};`;
      }
      if (data.flagFill) {
        tileClass += " football-nation-tile--flag-fill";
      }
      const tileStyleAttr = tileStyle ? ` style="${tileStyle}"` : "";
      const hexBorderStyle = brand
        ? ` style="background:${teamHexBorderGradient(brand.primary, brand.secondary, brand.borderFade)};"`
        : "";
      const flagCoverStyle = brand
        ? ` style="background:${teamHexCoverGradient(brand.primary, brand.secondary, brand.coverFade)};"`
        : "";
      return `<div class="${tileClass}"${tileStyleAttr}><div class="football-hex-frame"><div class="football-hex-border"${hexBorderStyle} aria-hidden="true"></div><div class="football-flag-cover"${flagCoverStyle}><img class="football-flag-sprite" src="${AppConstants.TRANSPARENT_PXL}" alt="" style="${flagStyle}" /></div></div><div class="football-divider" aria-hidden="true"></div><span class="football-nation-name">${safe}</span></div>`;
    }
    function gBC(o) {
      let s = "",
        n = "",
        i = !1,
        isEl = !1;
      if (appState.currentMode === "colors") {
        let u = document.createElement("div");
        ((u.className = "color-dot"),
          (u.style.backgroundColor = o.text),
          (s = u),
          (n = o.text),
          (isEl = !0));
      } else if (appState.currentMode === "cards")
        ((s = `<span>${o.text}</span>`), (i = o.isRed), (n = o.text));
      else if (appState.currentMode === "flags")
        ((s = `<span class="flag-emoji">${o.text.appState}</span><span class="flag-name">${itemPt("flags",o.text.n)}</span>`),
          (n = o.text.n));
      else if (appState.currentMode === "starsigns")
        ((s = starsignDisplayHtml(o.text)), (n = o.text.n));
      else if (appState.currentMode === "runes")
        ((s = `<span class="rune-symbol">${o.text.appState}</span><span class="rune-name">${o.text.n}</span>`),
          (n = o.text.n));
      else if (appState.currentMode === "chess") {
        let u = o.text.c === "w" ? "white" : "black";
        ((s = `<span class="chess-icon ${u}">${o.text.appState}</span><span class="chess-name ${u}">${itemPt("chess",o.text.n).split(" ")[0]}</span>`),
          (n = o.text.n));
      } else if (appState.currentMode === "esp")
        ((s = `${o.text.svg}`), (n = o.text.n));
      else if (
        typeof o.text === "object" &&
        o.text !== null &&
        o.text.svg &&
        appState.currentMode !== "esp"
      ) {
        const items = appState.DATA[appState.currentMode]?.items;
        const fallback = themeForceValueFallback(
          appState.currentMode,
          items,
        );
        s = fallback != null ? String(fallback) : "?";
        n = s;
      } else if (
        isSportCompositeTheme(appState.currentMode) &&
        appState.DATA[appState.currentMode]
      ) {
        let u = appState.DATA[appState.currentMode],
          d = typeof o.text == "object" ? o.text.n : o.text,
          h = u.items.indexOf(d);
        (h === -1 && (h = 0),
          u.items.length && (d = u.items[h]),
          (s = footballNationTileHtml(d, h, u)),
          (n = d));
      } else if (
        appState.DATA[appState.currentMode] &&
        appState.DATA[appState.currentMode].perCellBlobs
      ) {
        let u = appState.DATA[appState.currentMode],
          d = typeof o.text == "object" ? o.text.n : o.text,
          h = u.items.indexOf(d);
        h === -1 && (h = 0);
        u.items.length && (d = u.items[h]);
        let src = u._objectUrls && u._objectUrls[h];
        s = src
          ? `<img class="sprite-img" src="${src}" alt="" style="object-fit:cover;width:100%;height:100%;" />`
          : `<div class="sprite-img user-photo-placeholder" style="min-height:3rem;background:#e8e8e8;border-radius:2px" role="img" aria-label="Sem imagem"></div>`;
        n = d;
      } else if (
        isMoviePosterTheme(appState.currentMode) &&
        appState.DATA[appState.currentMode] &&
        appState.DATA[appState.currentMode].posterPaths &&
        !movieThemeGridUsesSpriteSheet(appState.currentMode)
      ) {
        let u = appState.DATA[appState.currentMode],
          d = typeof o.text == "object" ? o.text.n : o.text,
          h = u.items.indexOf(d);
        h === -1 && (h = 0);
        u.items.length && (d = u.items[h]);
        let src = u.posterPaths[d];
        s = src
          ? `<img class="sprite-img movies-poster-img" src="${src}" alt="" />`
          : `<div class="sprite-img user-photo-placeholder" style="min-height:3rem;background:#1a1a1a;border-radius:8px" role="img" aria-label="Sem cartaz"></div>`;
        n = d;
      } else if (
        appState.DATA[appState.currentMode] &&
        (appState.DATA[appState.currentMode].src || appState.DATA[appState.currentMode].sources)
      ) {
        let u = appState.DATA[appState.currentMode],
          d = typeof o.text == "object" ? o.text.n : o.text,
          h = u.items.indexOf(d);
        h === -1 && (h = 0);
        u.items.length && (d = u.items[h]);
        let l, c, p, m;
        if (u.sources) {
          let b = u.sources[0].cols * u.sources[0].rows,
            C = Math.floor(h / b),
            A = u.sources[C] || u.sources[0];
          ((l = A.src), (c = A.cols), (p = A.rows), (m = h % b));
        } else
          ((l = u.src), (c = u.cols || 5), (p = u.rows || 5), (m = h));
        let g = Math.floor(m / c),
          M = ((m % c) / (c - 1)) * 100,
          w = (g / (p - 1)) * 100;
        let spriteImg = `<img class="sprite-img" src="${AppConstants.TRANSPARENT_PXL}" style="background-image: url('${l}'); background-size: ${c * 100}% ${p * 100}%; background-position: ${M}% ${w}%;">`;
        s =
          appState.currentMode === "nl"
            ? nlTileFrontHtml(spriteImg, d)
            : spriteImg;
        n = d;
      } else ((s = ["numbers","emojis"].includes(appState.currentMode) ? o.text : itemPt(appState.currentMode,o.text)), (n = o.text));
      return { html: s, val: n, isRed: i, isEl: isEl };
    }
    function sBB(el, o) {
      let back = el.querySelector(".box-back");
      if (!back) return;
      let c = gBC(o);
      back.innerHTML = "";
      if (c.isEl) back.appendChild(c.html);
      else back.innerHTML = c.html;
      if (c.isRed) el.classList.add("back-red-suit");
      else el.classList.remove("back-red-suit");
    }
    function applyMoviesPosterRotation(tileEl, tileIndex) {
      let pre =
        appState._preserveMoviesTileRotations &&
        typeof tileIndex === "number" &&
        appState._preserveMoviesTileRotations[tileIndex];
      let rotDeg = pre != null ? pre : (Math.random() * 4 - 2).toFixed(2);
      tileEl.style.setProperty("--movies-poster-rotate", rotDeg + "deg");
    }
    /** Grid tiles: sprite sheets (1–4 images). Zoom overlay: posterPaths full posters. */
    function movieThemeGridUsesSpriteSheet(mode) {
      const data = appState.DATA[mode];
      return (
        isMoviePosterTheme(mode) &&
        data &&
        (data.sources || data.src)
      );
    }
    /**
     * @param {HTMLElement} t
     * @param {unknown} o
     * @param {number} [tileIndex] Grid index — used with {@link appState._preserveOrigamiTileBgs} so Ultramem swap re-renders keep origami/animals/wedding tile backgrounds.
     */
    function At(t, o, tileIndex) {
      let c = gBC(o);
        ((t.dataset.value = c.val), (t.innerHTML = ""));
      if (
        appState.DATA[appState.currentMode] &&
        (appState.DATA[appState.currentMode].perCellBlobs ||
          isMoviePosterTheme(appState.currentMode) ||
          appState.DATA[appState.currentMode].src ||
          appState.DATA[appState.currentMode].sources) &&
        !isSportCompositeTheme(appState.currentMode)
      )
        t.classList.add("sprite-cell");
      let r = document.createElement("div");
      if (
        ((r.className = "box-inner"),
          appState.currentMode === "origami" ||
          appState.currentMode === "animals" ||
          appState.currentMode === "wedding_lux" ||
          appState.currentMode === "wedding_rustique" ||
          appState.currentMode === "wedding_indian" ||
          appState.currentMode === "wedding_goth" ||
          appState.currentMode === "science" ||
          appState.currentMode === "jngl" ||
          appState.currentMode === "dead_or_alive" ||
          appState.currentMode === "urban_shaman" ||
          appState.currentMode === "user_photos" ||
          appState.currentMode === "camera" ||
          appState.currentMode === "fmp" ||
          appState.currentMode === "fish" ||
          appState.currentMode === "lgbt_history" ||
          appState.currentMode === "nl" ||
          appState.currentMode === "minecraft" ||
          isMoviePosterTheme(appState.currentMode) ||
          appState.currentMode === "tactical" ||
          appState.currentMode === "tactical_terrain" ||
          isSportCompositeTheme(appState.currentMode))
      ) {
        if (isMoviePosterTheme(appState.currentMode)) {
          t.classList.add("movies-box");
        } else {
          t.classList.add(appState.currentMode + "-box");
        }
        if (appState.currentMode === "dead_or_alive") {
          let pX = Math.floor(Math.random() * 100),
            pY = Math.floor(Math.random() * 100);
          t.style.setProperty("--paper-bg-pos", `${pX}% ${pY}%`);
        } else if (appState.currentMode === "user_photos" || appState.currentMode === "camera" || appState.currentMode === "fmp") {
          t.style.removeProperty("background");
        } else if (appState.currentMode === "lgbt_history") {
          let preLgbt =
            appState._preserveOrigamiTileBgs &&
            typeof tileIndex === "number" &&
            appState._preserveOrigamiTileBgs[tileIndex];
            if (preLgbt) {
            t.style.setProperty("background-color", preLgbt, "important");
          } else {
            let u =
              AppConstants.LGBT_HISTORY_COLORS[
              Math.floor(Math.random() * AppConstants.LGBT_HISTORY_COLORS.length)
              ];
            t.style.setProperty("background-color", u, "important");
          }
        } else if (appState.currentMode === "origami" || appState.currentMode === "animals") {
          let pre =
            appState._preserveOrigamiTileBgs &&
            typeof tileIndex === "number" &&
            appState._preserveOrigamiTileBgs[tileIndex];
          if (pre) t.style.background = pre;
          else {
            let u =
              AppConstants.ORIGAMI_COLORS[
              Math.floor(Math.random() * AppConstants.ORIGAMI_COLORS.length)
              ];
            t.style.background = `radial-gradient(circle, #000 0%, ${u} 100%)`;
          }
        } else if (appState.currentMode === "wedding_lux") {
          let preW =
            appState._preserveOrigamiTileBgs &&
            typeof tileIndex === "number" &&
            appState._preserveOrigamiTileBgs[tileIndex];
          if (preW) t.style.background = preW;
          else {
            const light = ["#FBFBF7", "#F7F5F0", "#F6F2EA"];
            const dark = ["#D7CDC3", "#E7D4C4"];
            const bottom =
              light[Math.floor(Math.random() * light.length)] || "#FBFBF7";
            const top = dark[Math.floor(Math.random() * dark.length)] || "#D7CDC3";
            t.style.background = `linear-gradient(0deg, ${bottom} 0%, ${top} 100%)`;
          }
        } else if (appState.currentMode === "wedding_rustique") {
          let preW =
            appState._preserveOrigamiTileBgs &&
            typeof tileIndex === "number" &&
            appState._preserveOrigamiTileBgs[tileIndex];
          if (preW) t.style.background = preW;
          else {
            let u =
              AppConstants.WEDDING_RUSTIQUE_COLORS[
              Math.floor(Math.random() * AppConstants.WEDDING_RUSTIQUE_COLORS.length)
              ];
            t.style.background = `linear-gradient(0deg, #FEFEFE 0%, ${u} 58%, #D2C9BC 100%)`;
          }
        } else if (appState.currentMode === "wedding_indian") {
          let preW =
            appState._preserveOrigamiTileBgs &&
            typeof tileIndex === "number" &&
            appState._preserveOrigamiTileBgs[tileIndex];
          if (preW) t.style.background = preW;
          else {
            const light = ["#FEFEFE", "#FAF3E4"];
            const dark = ["#DBC7B0", "#F0DAB9"];
            const bottom =
              light[Math.floor(Math.random() * light.length)] || "#FEFEFE";
            const top = dark[Math.floor(Math.random() * dark.length)] || "#DBC7B0";
            t.style.background = `linear-gradient(0deg, ${bottom} 0%, ${top} 100%)`;
          }
        } else if (appState.currentMode === "wedding_goth") {
          let preW =
            appState._preserveOrigamiTileBgs &&
            typeof tileIndex === "number" &&
            appState._preserveOrigamiTileBgs[tileIndex];
          if (preW) t.style.background = preW;
          else {
            const light = ["#F5F3EE", "#F3F1EB", "#EEEAE5"];
            const dark = ["#D9D4CE", "#E4DFD9"];
            const bottom =
              light[Math.floor(Math.random() * light.length)] || "#F5F3EE";
            const top = dark[Math.floor(Math.random() * dark.length)] || "#D9D4CE";
            t.style.background = `linear-gradient(0deg, ${bottom} 0%, ${top} 100%)`;
          }
        } else if (isMoviePosterTheme(appState.currentMode)) {
          t.style.removeProperty("background");
        } else if (appState.currentMode === "nl") {
          t.style.removeProperty("background");
        }
      }
      let f = document.createElement("div");
      f.className = "box-front";
      let a = document.createElement("div");
      ((a.className = "box-back"), (a.innerText = "\u2715"));
      if (c.isEl) f.appendChild(c.html);
      else f.innerHTML = c.html;
      (r.appendChild(f), r.appendChild(a), t.appendChild(r));
      if (c.isRed) t.classList.add("red-suit");
      else t.classList.remove("red-suit", "back-red-suit");
      let dataMode = appState.DATA[appState.currentMode];
      let spriteZoomLens =
        appState.currentMode === "urban_shaman" ||
        appState.currentMode === "user_photos" ||
        (dataMode && dataMode.itemAnnotations);
      if (spriteZoomLens) {
        let lens = document.createElement("div");
        lens.className = "magnify-lens";
        lens.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';
        let trigger = (ev) => {
          ev.stopPropagation();
          ev.preventDefault();
          window.zoomClick = true;
          openSpriteZoomOverlay(t);
          setTimeout(() => { window.zoomClick = false; }, 100);
        };
        lens.onclick = trigger;
        lens.ontouchstart = trigger;
        t.appendChild(lens);
      }
      if (isMoviePosterTheme(appState.currentMode)) applyMoviesPosterRotation(t, tileIndex);
    }
    /** JNGL: ~⅓ of draws are A/E/I/O/U; rest from remaining letters (Y,W,H count as non-AEIOU here). */
    function jnglRandomTileLetter(forbiddenSet = null) {
      let data = appState.DATA.jngl,
        items = (data && data.items) || [];
      if (!items.length) return "A";
      let vowList = (data && data.coreVowels) || ["A", "E", "I", "O", "U"],
        consList = items.filter((c) => vowList.indexOf(c) === -1),
        useVowel = Math.random() < 1 / 3;
      let allowedItems = forbiddenSet instanceof Set
        ? items.filter((c) => !forbiddenSet.has(String(c).toUpperCase()))
        : items;
      let allowedVowels = forbiddenSet instanceof Set
        ? vowList.filter((c) => !forbiddenSet.has(String(c).toUpperCase()))
        : vowList;
      let allowedCons = forbiddenSet instanceof Set
        ? consList.filter((c) => !forbiddenSet.has(String(c).toUpperCase()))
        : consList;
      if (useVowel && allowedVowels.length) {
        return allowedVowels[Math.floor(Math.random() * allowedVowels.length)];
      }
      if (allowedCons.length) {
        return allowedCons[Math.floor(Math.random() * allowedCons.length)];
      }
      if (allowedItems.length) {
        return allowedItems[Math.floor(Math.random() * allowedItems.length)];
      }
      return items[Math.floor(Math.random() * items.length)] || "A";
    }
    function getRandomItem(t = !1) {
      let o = appState.isForceMode && !t,
        s = appState.MODULE_STATES[appState.currentMode].forceValue,
        n,
        i = 0;
      do {
        if ((i++, appState.currentMode === "cards")) {
          let r = appState.DATA.cards.values[Math.floor(Math.random() * 13)],
            f = appState.DATA.cards.suits[Math.floor(Math.random() * 4)];
          ((n = { text: r + f, isRed: f === "\u2665" || f === "\u2666" }),
            o && s && n.text === formatCardString(s) && (n = null));
        } else if (appState.currentMode === "numbers") {
          let r;
          (appState.isQuintaMode
            ? (r = Math.floor(Math.random() * 41) + 10)
            : (appState.isMnemonicaMode || appState.isMnemonicaPlusMode || (window.MEMDECK && window.MEMDECK.isMemdeckMode(appState.operationalMode)))
              ? (r = Math.floor(Math.random() * 52) + 1)
              : (r = Math.floor(Math.random() * 98) + 1),
            (n = { text: r }),
            o && s && r == s && (n = null));
        } else if (appState.currentMode === "colors") {
          let r = appState.DATA.colors.items || appState.DATA.colors,
            f = r[Math.floor(Math.random() * r.length)];
          ((n = { text: f }),
            o && s && f.toLowerCase() === s.toLowerCase() && (n = null));
        } else if (appState.currentMode === "flags") {
          let r = appState.DATA.flags.items || appState.DATA.flags,
            f = r[Math.floor(Math.random() * r.length)];
          ((n = { text: f }), o && s && f.n === s && (n = null));
        } else if (appState.currentMode === "starsigns") {
          let r = appState.DATA.starsigns.items || appState.DATA.starsigns,
            f = r[Math.floor(Math.random() * r.length)];
          ((n = { text: f }), o && s && f.n === s && (n = null));
        } else if (appState.currentMode === "runes") {
          let r = appState.DATA.runes.items || appState.DATA.runes,
            f = r[Math.floor(Math.random() * r.length)];
          ((n = { text: f }), o && s && f.n === s && (n = null));
        } else if (appState.currentMode === "esp") {
          let r = appState.DATA.esp.items || appState.DATA.esp,
            f = r[Math.floor(Math.random() * r.length)];
          ((n = { text: f }), o && s && f.n === s && (n = null));
        } else if (appState.currentMode === "chess") {
          let r = appState.DATA.chess.items || appState.DATA.chess,
            f = r[Math.floor(Math.random() * r.length)];
          ((n = { text: f }), o && s && f.n === s && (n = null));
        } else if (appState.currentMode === "jngl") {
          let f = jnglRandomTileLetter();
          ((n = { text: { n: f, mode: "jngl" } }),
            o && s && f === s && (n = null));
        } else if (appState.DATA[appState.currentMode] && appState.DATA[appState.currentMode].items) {
          let r = appState.DATA[appState.currentMode].items,
            f = r[Math.floor(Math.random() * r.length)];
          (appState.DATA[appState.currentMode].src ||
            appState.DATA[appState.currentMode].sources ||
            appState.DATA[appState.currentMode].perCellBlobs)
            ? (n = { text: { n: f, mode: appState.currentMode } })
            : (n = { text: f }),
            o &&
              s &&
              canonicalListForceValue(appState.currentMode, f) ===
                canonicalListForceValue(appState.currentMode, s) &&
              (n = null);
        } else {
          let r = appState.DATA[appState.currentMode];
          if (!r) return { text: "?" };
          let f = r.items || r;
          if (!f || f.length === 0) return { text: "?" };
          let a = f[Math.floor(Math.random() * f.length)];
          ((n = { text: a }), o && s && a === s && (n = null));
        }
        if (n && appState.reservedItems && appState.reservedItems.length > 0) {
          if (I(n, appState.reservedItems)) n = null;
        }
      } while (!n && i < 10);
      if (!n) {
        if (appState.currentMode === "cards") {
          let r = appState.DATA.cards.values[0],
            f = appState.DATA.cards.suits[0];
          n = { text: r + f, isRed: !1 };
        } else
          appState.currentMode === "numbers"
            ? (n = { text: 1 })
            : ["flags", "starsigns", "runes"].includes(appState.currentMode)
              ? (n = { text: { n: "?", appState: "?" } })
              : (n = { text: "?" });
        if (i >= 10) return getRandomItem(!0);
      }
      return n;
    }
    function ro(t) {
      let o;
      if (t === "cards") {
        let s = appState.DATA.cards.values[Math.floor(Math.random() * 13)],
          n = {
            "\u2660": "vibrate",
            "\u2665": "ModuleRegistry",
            "\u2663": "C",
            "\u2666": "D",
          },
          i = appState.DATA.cards.suits[Math.floor(Math.random() * 4)];
        o = s + n[i];
      } else if (t === "numbers")
        appState.isQuintaMode
          ? (o = Math.floor(Math.random() * 41) + 10)
          : (appState.isMnemonicaMode || appState.isMnemonicaPlusMode || (window.MEMDECK && window.MEMDECK.isMemdeckMode(appState.operationalMode)))
            ? (o = Math.floor(Math.random() * 52) + 1)
            : (o = Math.floor(Math.random() * 98) + 1);
      else if (t === "colors")
        o =
          appState.DATA.colors.items[
          Math.floor(Math.random() * appState.DATA.colors.items.length)
          ];
      else if (
        t === "monsters" ||
        t === "casino" ||
        t === "flags" ||
        t === "starsigns" ||
        t === "runes" ||
        t === "chess" ||
        t === "esp"
      ) {
        let s = t === "chess" ? z.chess.items : appState.DATA[t].items,
          n = s[Math.floor(Math.random() * s.length)];
        o = n.n || n;
      } else {
        let s = appState.DATA[t].items;
        o = s[Math.floor(Math.random() * s.length)];
      }
      return o;
    }
    /**
     * For themes with a flat `items[]` (fish, minecraft, emojis, etc.), map a saved/default
     * string onto the canonical list entry so force matching and gBC stay in sync.
     */
    function themeForceValueFallback(mode, items) {
      if (!items || !items.length) return null;
      const base = AppConstants.BASE_DEFAULTS[mode];
      if (base != null && String(base).trim() !== "") {
        if (typeof items[0] === "object") {
          const baseLower = String(base).toLowerCase();
          const baseHit = items.find(
            (x) => String(x?.n ?? x).toLowerCase() === baseLower,
          );
          if (baseHit != null) return baseHit.n ?? baseHit;
        } else if (items.includes(base)) {
          return base;
        }
      }
      return typeof items[0] === "object" ? items[0].n ?? items[0] : items[0];
    }
    function canonicalListForceValue(mode, raw) {
      if (raw == null) return raw;
      let str = String(raw).trim();
      if (!str) return str;
      // Numbers full-range draws 1–98 (or 1–52 in stack modes); theme.items is layout-only (1–24).
      if (mode === "numbers") {
        const n = parseInt(str, 10);
        if (!Number.isNaN(n) && n >= 1) return String(n);
      }
      let data = appState.DATA[mode];
      let items = data && data.items;
      if (!items || !items.length) return str;
      const lower = str.toLowerCase();
      if (typeof items[0] === "object") {
        const found = items.find(
          (x) => String(x?.n ?? x).toLowerCase() === lower,
        );
        return found != null ? found.n ?? found : themeForceValueFallback(mode, items);
      }
      let i = items.indexOf(str);
      if (i !== -1) return items[i];
      let found = items.find((x) => String(x).toLowerCase() === lower);
      return found != null ? found : themeForceValueFallback(mode, items);
    }
    function lo() {
      let t = {};
      (Object.keys(appState.MODULE_STATES).forEach(
        (o) => (t[o] = appState.MODULE_STATES[o].defaultForce),
      ),
        Storage.setItem("fp_module_forces", JSON.stringify(t)));
    }
    function N(t) {
      let o = appState.MODULE_STATES[t].defaultForce;
      if (o && o.includes(",")) {
        let s = o.split(",").map((r) => r.trim()),
          n = appState.MODULE_STATES[t].forceValue,
          nCanon = canonicalListForceValue(t, n);
        let st = appState.MODULE_STATES[t];
        let sig = s.join("\n");
        if (st.forceSeqSig !== sig) {
          st.forceSeqSig = sig;
          st.forceSeqIndex = -1;
        }
        let si = -1;
        if (typeof st.forceSeqIndex === "number" && st.forceSeqIndex >= 0) {
          si = st.forceSeqIndex;
        } else {
          for (let k = 0; k < s.length; k++) {
            if (canonicalListForceValue(t, s[k]) === nCanon) {
              si = k;
              break;
            }
          }
        }
        let nextIndex = ((si | 0) + 1) % s.length;
        st.forceSeqIndex = nextIndex;
        return canonicalListForceValue(t, s[nextIndex]);
      }
      if (o != null && String(o).trim() !== "")
        return canonicalListForceValue(t, String(o).trim());
      return ro(t);
    }
    /**
     * Double-tap detection for memdeck cue mode value selection.
     * Returns true if a double-tap is detected within the threshold.
     */
    function detectDoubleTap(tile) {
      const now = Date.now();
      const timeSinceLastTap = now - appState.lastTapTime;
      const isSameTile = appState.lastTappedTile === tile;
      
      if (timeSinceLastTap < appState.DOUBLE_TAP_THRESHOLD && isSameTile) {
        // Double-tap detected
        appState.lastTapTime = 0;
        appState.lastTappedTile = null;
        return true;
      }
      
      // Store for potential second tap
      appState.lastTapTime = now;
      appState.lastTappedTile = tile;
      return false;
    }
    function jnglChainInteractionActive() {
      if (appState.currentMode !== "jngl") return !1;
      if (appState.operationalMode !== "jngl") return !1;
      if (appState.operationalMode === "wavelength") return !1;
      if (appState.isPateoManualMode || appState.isPateoAutoMode) return !1;
      if (appState.operationalMode === "ultramem") return !1;
      if (appState.operationalMode === "booktest") return !1;
      if (appState.isMemdeckMode) return !1;
      if (appState.isDawsGuestMode) return !1;
      if (appState.isMaxMode && appState.maxPhase === 2) return !1;
      if (appState.isGestureCuingMode) return !1;
      if (appState.isMultiShuffleForceMode) return !1;
      if (
        appState.operationalMode === "mnemonica" ||
        appState.operationalMode === "mnemonica_plus"
      )
        return !1;
      if (appState.currentMode === "numbers" && appState.isQuintaMode) return !1;
      if (appState.operationalMode === "psychic") return !1;
      if (appState.operationalMode === "force_only") return !1;
      return !0;
    }
    /** Column count used for JNGL adjacency — must match renderGrid() (incl. grid size modifier). */
    function jnglGridCols() {
      let l = appState.DATA && appState.DATA.jngl;
      if (!l) return 4;
      let a = l.gridCols || l.cols || 5;
      if (
        appState.gridSizeModifier &&
        !appState.isPateoManualMode &&
        !appState.isPateoAutoMode &&
        appState.operationalMode !== "psychic"
      ) {
        a += appState.gridSizeModifier;
        if (a < 1) a = 1;
      }
      if (appState.operationalMode === "psychic") {
        a = 2;
      } else if (appState.isPateoManualMode || appState.isPateoAutoMode) {
        a = 2;
      }
      return a;
    }
    function jnglTilesAdjacent8(idx1, idx2, cols) {
      let r1 = Math.floor(idx1 / cols),
        c1 = idx1 % cols,
        r2 = Math.floor(idx2 / cols),
        c2 = idx2 % cols;
      let dr = Math.abs(r1 - r2),
        dc = Math.abs(c1 - c2);
      return dr <= 1 && dc <= 1 && !(dr === 0 && dc === 0);
    }
    function jnglBoxIndex(el) {
      return Array.from(
        document.querySelectorAll("#grid-container > .box"),
      ).indexOf(el);
    }
    function jnglStripChainClasses() {
      document
        .querySelectorAll(".box.jngl-box.jngl-chain")
        .forEach((el) => el.classList.remove("jngl-chain"));
    }
    function jnglSyncChainActiveClass() {
      let g = document.getElementById("grid-container"),
        dim = document.getElementById("jngl-screen-dim"),
        on =
          appState.currentMode === "jngl" &&
          appState.operationalMode === "jngl" &&
          appState.jnglPath &&
          appState.jnglPath.length > 0;
      g &&
        (on
          ? g.classList.add("jngl-chain-active")
          : g.classList.remove("jngl-chain-active"));
      dim && dim.classList.toggle("jngl-screen-dim--on", on);
      document.body.classList.toggle("jngl-screen-dim", on);
    }
    function jnglApplyChainClasses() {
      jnglStripChainClasses();
      (appState.jnglPath || []).forEach((el) =>
        el.classList.add("jngl-chain"),
      );
      jnglSyncChainActiveClass();
      jnglUpdateWordBar();
    }
    function jnglUpdateWordBar() {
      let bar = document.getElementById("jngl-word-bar"),
        preview = document.getElementById("jngl-word-preview");
      if (!bar || !preview) return;
      if (appState.currentMode !== "jngl" || appState.operationalMode !== "jngl") {
        bar.hidden = !0;
        bar.classList.remove("jngl-word-bar--empty");
        bar.removeAttribute("aria-hidden");
        preview.textContent = "";
        return;
      }
      bar.removeAttribute("hidden");
      let path = appState.jnglPath;
      let show = path && path.length > 0;
      bar.classList.toggle("jngl-word-bar--empty", !show);
      bar.setAttribute("aria-hidden", show ? "false" : "true");
      preview.textContent = show
        ? path.map((el) => el.dataset.value).filter(Boolean).join("")
        : "";
    }
    function jnglCancelPathSelection() {
      if (appState.currentMode !== "jngl") return;
      let path = appState.jnglPath;
      if (!path || path.length === 0) return;
      path.length = 0;
      jnglClearDoubleTapPriming();
      document
        .querySelectorAll(".radial-peek")
        .forEach((el) => el.classList.remove("radial-peek"));
      jnglApplyChainClasses();
      jnglRedrawConnectionLines();
      UG();
    }
    function jnglRedrawConnectionLines() {
      let svg = appState._jnglSvgEl,
        container = document.getElementById("grid-container");
      if (!svg || !container) return;
      let cr = container.getBoundingClientRect(),
        w = Math.max(1, cr.width),
        h = Math.max(1, cr.height);
      svg.setAttribute("width", String(w));
      svg.setAttribute("height", String(h));
      svg.style.width = `${w}px`;
      svg.style.height = `${h}px`;
      let path = appState.jnglPath || [];
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      if (path.length < 2) return;
      let NS = "http://www.w3.org/2000/svg",
        pts = path.map((el) => {
          let r = el.getBoundingClientRect();
          return [
            r.left + r.width / 2 - cr.left,
            r.top + r.height / 2 - cr.top,
          ];
        }),
        d = "";
      for (let i = 0; i < pts.length - 1; i++) {
        let x1 = pts[i][0],
          y1 = pts[i][1],
          x2 = pts[i + 1][0],
          y2 = pts[i + 1][1],
          mx = (x1 + x2) / 2,
          my = (y1 + y2) / 2,
          dx = x2 - x1,
          dy = y2 - y1,
          len = Math.hypot(dx, dy) || 1,
          bulge = Math.min(22, len * 0.28) * (i % 2 === 0 ? 1 : -1),
          cx = mx + (-dy / len) * bulge,
          cy = my + (dx / len) * bulge;
        i === 0 && (d += `M ${x1} ${y1} `);
        d += `Q ${cx} ${cy} ${x2} ${y2} `;
      }
      d = d.trim();
      let defs = document.createElementNS(NS, "defs"),
        filter = document.createElementNS(NS, "filter");
      filter.setAttribute("id", "jngl-line-glow");
      filter.setAttribute("x", "-80%");
      filter.setAttribute("y", "-80%");
      filter.setAttribute("width", "260%");
      filter.setAttribute("height", "260%");
      let blur = document.createElementNS(NS, "feGaussianBlur");
      blur.setAttribute("in", "SourceGraphic");
      blur.setAttribute("stdDeviation", "3.5");
      blur.setAttribute("result", "jnglGlowBlur");
      let merge = document.createElementNS(NS, "feMerge"),
        mn1 = document.createElementNS(NS, "feMergeNode"),
        mn2 = document.createElementNS(NS, "feMergeNode");
      mn1.setAttribute("in", "jnglGlowBlur");
      mn2.setAttribute("in", "SourceGraphic");
      merge.appendChild(mn1);
      merge.appendChild(mn2);
      filter.appendChild(blur);
      filter.appendChild(merge);
      defs.appendChild(filter);
      let grad = document.createElementNS(NS, "linearGradient");
      grad.setAttribute("id", "jngl-line-grad");
      grad.setAttribute("gradientUnits", "userSpaceOnUse");
      grad.setAttribute("x1", "0");
      grad.setAttribute("y1", "0");
      grad.setAttribute("x2", String(w));
      grad.setAttribute("y2", String(h));
      [
        ["0%", "#15803d"],
        ["40%", "#4ade80"],
        ["100%", "#facc15"],
      ].forEach(([off, col]) => {
        let st = document.createElementNS(NS, "stop");
        st.setAttribute("offset", off);
        st.setAttribute("stop-color", col);
        grad.appendChild(st);
      });
      defs.appendChild(grad);
      svg.appendChild(defs);
      function addPath(stroke, sw, op, glow) {
        let p = document.createElementNS(NS, "path");
        p.setAttribute("d", d);
        p.setAttribute("fill", "none");
        p.setAttribute("stroke", stroke);
        p.setAttribute("stroke-width", String(sw));
        p.setAttribute("stroke-linecap", "round");
        p.setAttribute("stroke-linejoin", "round");
        op != null && p.setAttribute("stroke-opacity", String(op));
        glow && p.setAttribute("filter", "url(#jngl-line-glow)");
        svg.appendChild(p);
      }
      addPath("#052e16", 18, 0.92, !1);
      addPath("url(#jngl-line-grad)", 10, null, !1);
      addPath("#f7fee7", 4.5, 1, !0);
      let g = document.createElementNS(NS, "g");
      g.setAttribute("class", "jngl-line-nodes");
      pts.forEach(([px, py]) => {
        let outer = document.createElementNS(NS, "circle");
        outer.setAttribute("cx", String(px));
        outer.setAttribute("cy", String(py));
        outer.setAttribute("r", "11");
        outer.setAttribute("fill", "rgba(6, 78, 59, 0.5)");
        outer.setAttribute("stroke", "#bbf7d0");
        outer.setAttribute("stroke-width", "2");
        g.appendChild(outer);
        let inner = document.createElementNS(NS, "circle");
        inner.setAttribute("cx", String(px));
        inner.setAttribute("cy", String(py));
        inner.setAttribute("r", "5");
        inner.setAttribute("fill", "#ffffff");
        g.appendChild(inner);
      });
      svg.appendChild(g);
    }
    function jnglPrimeLinesNextFrame() {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => jnglRedrawConnectionLines());
      });
    }
    function jnglClearDoubleTapPriming() {
      appState.lastTapTime = 0;
      appState.lastTappedTile = null;
    }
    function jnglShow100ptFloat() {
      let path = appState.jnglPath || [];
      path.forEach((el) => {
        let r = el.getBoundingClientRect(),
          float = document.createElement("div");
        float.className = "jngl-100pt-float";
        float.textContent = "100pt";
        float.style.left = `${r.left + r.width / 2}px`;
        float.style.top = `${r.top}px`;
        document.body.appendChild(float);
        requestAnimationFrame(() =>
          float.classList.add("jngl-100pt-float--animate"),
        );
        setTimeout(() => float.remove(), 900);
      });
    }
    /**
     * Pushes the current JNGL letter path as one peek-history word and clears selection.
     * Call while tile elements are still in the DOM (e.g. before shuffle re-render).
     * @param {{ show100pt?: boolean, armTickCrossReveal?: boolean }} [opts]
     */
    function jnglCommitPathToPeekHistory(opts) {
      opts = opts || {};
      let path = appState.jnglPath;
      if (
        appState.operationalMode !== "jngl" ||
        appState.currentMode !== "jngl" ||
        !path ||
        path.length === 0
      )
        return;
      let word = path.map((el) => el.dataset.value).filter(Boolean).join("");
      if (!word) return;
      if (opts.show100pt) jnglShow100ptFloat();
      if (opts.armTickCrossReveal) {
        appState.jnglRevealCountdown = 2;
        appState.jnglRevealWordForZigzag = word;
      }
      let entry = { mode: "jngl", n: word, jnglWord: !0 };
      /* Do not store the full word in lastPeek: the grid treats lastPeek as one tile
         (sprite letter) and would show the whole string in a single cell on shuffle. */
      setModuleLastPeek("jngl", null);
      appState.peekHistory.unshift(entry);
      appState.peekHistory.length > 5 && appState.peekHistory.pop();
      ce();
      path.length = 0;
      jnglClearDoubleTapPriming();
      document
        .querySelectorAll(".radial-peek")
        .forEach((el) => el.classList.remove("radial-peek"));
      jnglApplyChainClasses();
      jnglRedrawConnectionLines();
      UG();
    }
    /**
     * JNGL: chained adjacent selection, connector lines, double-tap last tile to commit word to peek history.
     * @returns {boolean} true if this handler consumed the event.
     */
    function handleJnglTileInteraction(t) {
      if (!t.classList.contains("jngl-box")) return !1;
      let path = appState.jnglPath || (appState.jnglPath = []),
        cols = jnglGridCols(),
        last = path.length ? path[path.length - 1] : null;
      if (path.length >= 1 && last === t) {
        if (path.length === 1) {
          jnglClearDoubleTapPriming();
          path.length = 0;
          document
            .querySelectorAll(".radial-peek")
            .forEach((el) => el.classList.remove("radial-peek"));
          jnglApplyChainClasses();
          jnglRedrawConnectionLines();
          UG();
          vibrate(30);
          return !0;
        }
        if (detectDoubleTap(t)) {
          jnglCommitPathToPeekHistory({ show100pt: !0 });
          vibrate([40, 40]);
          return !0;
        }
        vibrate(25);
        return !0;
      }
      if (path.some((el) => el === t)) {
        vibrate(20);
        return !0;
      }
      jnglClearDoubleTapPriming();
      if (path.length === 0) {
        path.push(t);
      } else {
        let iLast = jnglBoxIndex(last),
          iT = jnglBoxIndex(t);
        if (iLast < 0 || iT < 0) {
          path.length = 0;
          path.push(t);
        } else if (jnglTilesAdjacent8(iLast, iT, cols)) path.push(t);
        else {
          path.length = 0;
          path.push(t);
        }
      }
      jnglApplyChainClasses();
      jnglPrimeLinesNextFrame();
      UG();
      vibrate(35);
      return !0;
    }

    /**
     * ULTRAMEM: flies two deep-cloned tiles along mirrored arcs (Web Animations API) so they do not pass through each other.
     * @param {HTMLElement} el1
     * @param {HTMLElement} el2
     * @param {number} swapTicket Must match {@link appState.ultramemAnimTicket} for callbacks to commit.
     * @param {() => void} onCommit Swaps grid entries, records swapped indices, clears delaying, re-renders.
     */
    function runUltramemArcCloneSwap(el1, el2, swapTicket, onCommit) {
      cleanupUltramemSwapOverlay();
      if (
        swapTicket !== appState.ultramemAnimTicket ||
        !el1 ||
        !el2 ||
        !el1.isConnected ||
        !el2.isConnected
      ) {
        window.ultramemDelaying = false;
        return;
      }
      let reduced =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        onCommit();
        return;
      }
      let noArcMode =
        appState.currentMode === "urban_shaman" ||
        appState.currentMode === "user_photos" ||
        appState.currentMode === "tactical" ||
        appState.currentMode === "tactical_terrain" ||
        appState.currentMode === "fish" ||
        appState.currentMode === "lgbt_history" ||
        appState.currentMode === "nl" ||
        appState.currentMode === "minecraft" ||
        isMoviePosterTheme(appState.currentMode);
      if (noArcMode) {
        onCommit();
        return;
      }
      let r1 = el1.getBoundingClientRect(),
        r2 = el2.getBoundingClientRect();
      if (r1.width < 2 || r1.height < 2 || r2.width < 2 || r2.height < 2) {
        onCommit();
        return;
      }
      let dx = r2.left - r1.left,
        dy = r2.top - r1.top,
        dist = Math.hypot(dx, dy) || 1,
        bulge = Math.min(110, dist * 0.38),
        perpX = (-dy / dist) * bulge,
        perpY = (dx / dist) * bulge,
        duration = 820,
        /** Soft ease along timeline; path is sampled in quadArcKeyframes(). */
        easing = "cubic-bezier(0.45, 0.02, 0.22, 1)";
      /** Quadratic Bézier from (0,0) to (ex,ey) with control (cx,cy); sampled for WAAPI so motion is a true arc, not a kinked polyline. */
      function quadArcKeyframes(ex, ey, cex, cey, sampleCount) {
        let kfs = [];
        for (let i = 0; i <= sampleCount; i++) {
          let t = i / sampleCount,
            u = 1 - t,
            x = 2 * u * t * cex + t * t * ex,
            y = 2 * u * t * cey + t * t * ey,
            sn = Math.sin(Math.PI * t),
            s = 1 + 0.042 * sn * sn;
          kfs.push({
            offset: t,
            transform: `translate3d(${x}px,${y}px,0) scale(${s})`,
          });
        }
        return kfs;
      }
      let cx1 = dx * 0.5 + perpX,
        cy1 = dy * 0.5 + perpY,
        cx2 = -dx * 0.5 - perpX,
        cy2 = -dy * 0.5 - perpY,
        arcSamples = 24;
      let layer = document.createElement("div");
      ((layer.id = "ultramem-swap-layer"),
        layer.classList.add("ultramem-swap-layer"),
        document.body.appendChild(layer));
      function wrapClone(el, rect) {
        let wrap = document.createElement("div");
        ((wrap.className = "ultramem-swap-clone-wrap"),
          (wrap.style.left = rect.left + "px"),
          (wrap.style.top = rect.top + "px"),
          (wrap.style.width = rect.width + "px"),
          (wrap.style.height = rect.height + "px"));
        let c = el.cloneNode(!0);
        (c.classList.add("ultramem-swap-clone"),
          c.querySelectorAll(".magnify-lens").forEach((lens) => lens.remove()),
          wrap.appendChild(c),
          layer.appendChild(wrap));
        return wrap;
      }
      let w1 = wrapClone(el1, r1),
        w2 = wrapClone(el2, r2);
      (el1.classList.add("ultramem-swap-source-hidden"),
        el2.classList.add("ultramem-swap-source-hidden"));
      let a1 = null,
        a2 = null;
      let teardown = () => {
        try {
          a1 && a1.cancel();
        } catch (e) {
          /* ignore */
        }
        try {
          a2 && a2.cancel();
        } catch (e) {
          /* ignore */
        }
        el1.isConnected && el1.classList.remove("ultramem-swap-source-hidden");
        el2.isConnected && el2.classList.remove("ultramem-swap-source-hidden");
        layer.parentNode && layer.parentNode.removeChild(layer);
        appState._ultramemSwapCleanup = null;
      };
      appState._ultramemSwapCleanup = teardown;
      try {
        a1 = w1.animate(quadArcKeyframes(dx, dy, cx1, cy1, arcSamples), {
          duration,
          easing,
        });
        a2 = w2.animate(quadArcKeyframes(-dx, -dy, cx2, cy2, arcSamples), {
          duration,
          easing,
        });
      } catch (e) {
        (teardown(), onCommit());
        return;
      }
      Promise.all([a1.finished, a2.finished])
        .then(() => {
          if (swapTicket !== appState.ultramemAnimTicket) return;
          (teardown(), onCommit());
        })
        .catch(() => {
          if (swapTicket !== appState.ultramemAnimTicket) return;
          teardown();
        });
    }
    /**
     * CORE INTERACTION: The Tile Click Handler!
     * Responsible for flipping tiles. Handles Peek vs Force logic, DAWS selection tracking,
     * ULTRAMEM flipping, and updates state counters.
     */
    function handleTileInteraction(t) {
      if (appState.operationalMode === "fmp") {
        void loadFmpSession()
          .then((v) => v.onFmpTileTap(t))
          .then((peek) => {
            if (peek && peek.stem) pushFmpPeekHistory(peek);
          });
        return;
      }
      if (appState.operationalMode === "voxel") {
        const orientPerm =
          appState._voxelOrientPermPromise || beginVoxelOrientationPermissionFromGesture();
        appState._voxelOrientPermPromise = null;
        void (async () => {
          try {
            if (_voxelConfigurePromise) await _voxelConfigurePromise;
            const v = await loadVoxelSession();
            await v.onVoxelTileTap(
              t,
              appState,
              appState.DATA[appState.currentMode],
              { orientPerm },
            );
          } catch (err) {
            console.warn("[Voxel] tile tap", err);
          }
        })();
        return;
      }
      if (appState.isGestureCuingMode && appState.currentMode === "cards") {
        let val = t.dataset.value;
        if (appState.gestureCuingStep === 1) {
          appState.cuedValue = val.slice(0, -1);
          appState.gestureCuingStep = 2;
          t.classList.add("selected");
          vibrate(40);
        } else if (appState.gestureCuingStep === 2) {
          let suit = val.slice(-1);
          const cuedCard = appState.cuedValue + suit;
          
          // Exit gesture cuing mode
          appState.isGestureCuingMode = false;
          appState.gestureCuingStep = 0;
          appState.cuedValue = null;
          appState.cuedSuit = null;
          
          // Handle memdeck modes differently
          if (appState.isMemdeckMode) {
            // Get the position of the cued card
            const cuedPosition = window.MEMDECK.getPositionOfCard(appState.operationalMode, cuedCard);
            
            // Determine which card to use as IRLtopcard based on gesture type
            let targetCard;
            let targetPosition;
            
            if (appState.gestureType === "v") {
              // V gesture: use the NEXT card in the stack after the cued card
              targetPosition = (cuedPosition % 52) + 1; // Wrap around from 52 to 1
              targetCard = window.MEMDECK.getCardAtPosition(appState.operationalMode, targetPosition);
            } else {
              // Carat gesture (default): use the cued card directly
              targetCard = cuedCard;
              targetPosition = cuedPosition;
            }
            
            // Store the target card in the invisible IRLtopcard variable
            appState.IRLtopcard = targetCard;
            
            // Calculate stack offset for memdeck modes
            appState.memdeckStackOffset = targetPosition - 1; // 0-based offset
            
            // Clear gesture type
            appState.gestureType = null;
            
            vibrate([50, 50]);
            renderGrid(); // Return to normal memdeck behaviour without shuffle
          } else {
            // Non-memdeck mode: use oneTimeForceValue and shuffle
            appState.oneTimeForceValue = cuedCard;
            appState.gestureType = null; // Clear gesture type
            vibrate([50, 50]);
            performShuffle();
          }
        }
        return;
      }
      if (appState.isMaxMode && appState.maxPhase === 2) {
        let prev = document.querySelector(".max-word-tile.selected");
        if (prev) prev.classList.remove("selected");
        if (prev === t) { vibrate(40); return; }
        t.classList.add("selected");
        vibrate(40);
        return;
      }
      if (appState.isDawsGuestMode) {
        let prev = document.querySelector(".selected");
        if (prev) prev.classList.remove("selected");
        if (prev === t) {
          appState.dawsSelectedItem = null;
          appState.dawsSelectedGroup = null;
          appState.dawsShuffleCount = 0;
          vibrate(40);
          return;
        }
        t.classList.add("selected");
        let val = t.dataset.value;
        appState.dawsSelectedItem = val;
        appState.dawsSelectedGroup =
          appState.DATA.dead_or_alive.items.indexOf(val) >= 25
            ? "alive"
            : "dead";
        appState.dawsShuffleCount = 0;
        vibrate(40);
        return;
      }
      if (appState.operationalMode === "ultramem") {
        if (
          window.ultramemDelaying ||
          appState.ultramemSwappedIndices.length > 0
        )
          return;
        let idx = Array.from(document.querySelectorAll(".box")).indexOf(
          t,
        );
        if (appState.ultramemFirstTile === null) {
          appState.ultramemFirstTile = idx;
          t.classList.add("marked");
          vibrate(40);
        } else if (appState.ultramemFirstTile === idx) {
          t.classList.remove("marked");
          appState.ultramemFirstTile = null;
          vibrate(40);
        } else {
          appState.ultramemAnimTicket = (appState.ultramemAnimTicket | 0) + 1;
          const swapTicket = appState.ultramemAnimTicket;
          let firstIndex = appState.ultramemFirstTile;
          let secondIndex = idx;
          let boxes = document.querySelectorAll(".box");
          let el1 = boxes[firstIndex];
          let el2 = boxes[secondIndex];
          el1.classList.add("marked");
          t.classList.add("marked");
          appState.ultramemFirstTile = null;
          window.ultramemDelaying = true;
          vibrate(35);
          let commitUltramemSwap = () => {
            if (swapTicket !== appState.ultramemAnimTicket) return;
            [appState.ultramemGrid[firstIndex], appState.ultramemGrid[secondIndex]] =
              [appState.ultramemGrid[secondIndex], appState.ultramemGrid[firstIndex]];
            if (!appState.ultramemSwappedIndices.includes(firstIndex))
              appState.ultramemSwappedIndices.push(firstIndex);
            if (!appState.ultramemSwappedIndices.includes(secondIndex))
              appState.ultramemSwappedIndices.push(secondIndex);
            window.ultramemDelaying = false;
            vibrate(50);
            let preserveBgs = null;
            let preserveMovieRots = null;
            let cm = appState.currentMode;
            if (
              cm === "origami" ||
              cm === "animals" ||
              cm === "lgbt_history" ||
              cm === "wedding_lux" ||
              cm === "wedding_rustique" ||
              cm === "wedding_indian" ||
              cm === "wedding_goth"
            ) {
              let nodes = document.querySelectorAll("#grid-container > .box");
              preserveBgs = [];
              for (let bi = 0; bi < nodes.length; bi++) {
                let st = nodes[bi].style;
                let bg =
                  st &&
                  (st.backgroundColor && String(st.backgroundColor).trim()
                    ? st.backgroundColor
                    : st.background && String(st.background).trim()
                      ? st.background
                      : null);
                preserveBgs[bi] = bg ? String(bg) : null;
              }
            } else if (isMoviePosterTheme(cm)) {
              let nodes = document.querySelectorAll("#grid-container > .box");
              preserveMovieRots = [];
              for (let bi = 0; bi < nodes.length; bi++) {
                let rot = nodes[bi].style.getPropertyValue("--movies-poster-rotate");
                preserveMovieRots[bi] = rot && String(rot).trim() ? String(rot).trim() : null;
              }
            }
            appState._preserveOrigamiTileBgs = preserveBgs;
            appState._preserveMoviesTileRotations = preserveMovieRots;
            try {
              renderGrid();
            } finally {
              appState._preserveOrigamiTileBgs = null;
              appState._preserveMoviesTileRotations = null;
            }
          };
          let startArc = () => {
            runUltramemArcCloneSwap(el1, el2, swapTicket, commitUltramemSwap);
          };
          if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => requestAnimationFrame(startArc));
          } else {
            setTimeout(startArc, 48);
          }
        }
        return;
      }

      if (appState.operationalMode === "booktest") {
        const val = t.dataset.value;
        const mode = appState.currentMode;
        if (
          mode === "booktest_pages" &&
          appState.booktestSynthetic11Enabled &&
          String(val).trim() === "11"
        ) {
          vibrate(20);
          return;
        }
        if (appState.booktestAutoForceArmed) {
          document
            .querySelectorAll(".selected, .selected-color")
            .forEach((el) =>
              el.classList.remove("selected", "selected-color"),
            );
          yt(t);
          t.classList.add("selected");
          appState.booktestAutoForceArmed = false;
          appState.isForceMode = false;
          appState.isStealthForce && Mt(t);
          vibrate(40);
          return;
        }
        if (appState.booktestPendingCrossForceReveal) {
          document
            .querySelectorAll(".selected, .selected-color")
            .forEach((el) =>
              el.classList.remove("selected", "selected-color"),
            );
          yt(t);
          t.classList.add("selected");
          appState.booktestPendingCrossForceReveal = false;
          appState.isForceMode = false;
          appState.isStealthForce && Mt(t);
          const fv = appState.MODULE_STATES[mode].forceValue;
          let pk = createGridItemObject(fv);
          if (
            appState.operationalMode === "booktest" ||
            appState.operationalMode === "peek_only" ||
            isFullRangeFamilyMode() ||
            appState.operationalMode === "force_only" ||
            appState.operationalMode === "force_random"
          ) {
            if ((setModuleLastPeek(mode, pk), pk && pk.text)) {
              let ph = pk.text;
              typeof ph === "string" &&
                (ph = { mode: appState.currentMode, n: ph });
              applyUrbanShamanPeekMeta(ph);
              let btSnap = buildBooktestPeekEntry(String(fv));
              (appState.peekHistory.unshift(btSnap || ph),
                appState.peekHistory.length > 5 &&
                  appState.peekHistory.pop());
            }
          }
          vibrate(40);
          return;
        }
        appState.booktestShuffleStreak = 0;
        appState.booktestPersistent11CueActive = false;
        appState.booktestPersistent11CuePrimed = false;
        appState.booktestPersistent11CueArmNextShuffle = false;
        appState.booktestPersistent11CueSlot = null;
        appState.booktestSynthetic11Enabled = false;
        appState.booktestSynthetic11TileIndex = -1;
        if (appState.booktestForcePrimed) {
          const tgt = appState.booktestCrossTarget;
          if (tgt && tgt !== "") {
            // Cross-force must only ever touch Booktest force state (pages/words),
            // never unrelated themes.
            const msP = appState.MODULE_STATES.booktest_pages;
            const msW = appState.MODULE_STATES.booktest_words;
            const p2w = appState._booktestPageToWord;
            const w2p = appState._booktestWordToPage;
            const ct = String(tgt);
            if (mode === "booktest_pages") {
              if (msP) msP.forceValue = ct;
              if (msW && p2w) {
                const w = p2w[ct];
                if (w != null && w !== "") msW.forceValue = w;
              }
            } else if (mode === "booktest_words") {
              if (msW) msW.forceValue = ct;
              if (msP && w2p) {
                const p = w2p[ct];
                if (p != null && p !== "") msP.forceValue = p;
              }
            }
            yt(t);
            document
              .querySelectorAll(".selected, .selected-color")
              .forEach((el) =>
                el.classList.remove("selected", "selected-color"),
              );
            t.classList.add("selected");
            appState.booktestForcePrimed = false;
            appState.booktestCrossTarget = null;
            appState.isForceMode = false;
            vibrate(40);
            return;
          }
          appState.booktestForcePrimed = false;
          appState.booktestCrossTarget = null;
        }
        if (mode === "booktest_pages") {
          appState.booktestCrossTarget =
            (appState._booktestPageToWord &&
              appState._booktestPageToWord[val]) ||
            null;
        } else {
          appState.booktestCrossTarget =
            (appState._booktestWordToPage &&
              appState._booktestWordToPage[val]) ||
            null;
          const nonSpaceLen = String(val ?? "").replace(/\s/g, "").length;
          if (
            nonSpaceLen > 0 &&
            appState.booktestCrossTarget != null &&
            appState.booktestCrossTarget !== ""
          ) {
            appState.booktestPersistent11CueSlot = getQuintaSlotForNumber(nonSpaceLen);
            appState.booktestPersistent11CuePrimed = true;
          }
        }
        if (peekTileTapPreamble(t) === "deselected") return;
        applyGridTileSelection(t);
        if (
          appState.operationalMode === "booktest" ||
          appState.operationalMode === "peek_only" ||
          isFullRangeFamilyMode() ||
          appState.operationalMode === "force_only" ||
          appState.operationalMode === "force_random"
        ) {
          let pk = createGridItemObject(val);
          if (
            (setModuleLastPeek(mode, pk), pk && pk.text)
          ) {
            let ph = pk.text;
            typeof ph === "string" && (ph = { mode: appState.currentMode, n: ph });
            applyUrbanShamanPeekMeta(ph);
            let btSnap = buildBooktestPeekEntry(val);
            (appState.peekHistory.unshift(btSnap || ph),
              appState.peekHistory.length > 5 &&
                appState.peekHistory.pop());
          }
        }
        vibrate(40);
        return;
      }

      // MEMDECK (MD) MODE INTERACTION
      // Handles playing card and number module operations for the new Memdeck modes.
      if (appState.isMemdeckMode) {
        const val = t.dataset.value;
        const mode = appState.operationalMode;

        // PRIORITY 0: Handle Cue Mode
        if (appState.memdeckCueMode) {
          // Cue mode only works in cards mode - switch automatically
          if (appState.currentMode !== "cards") {
            appState.currentMode = "cards";
            appState.currentModeIndex = appState.MODES_ORDER.indexOf("cards");
          }
          
          if (appState.memdeckCueStep === 1) {
            // Awaiting value - check for double-tap
            if (detectDoubleTap(t)) {
              // Double-tap confirmed - extract value
              appState.memdeckCuedValue = val.slice(0, -1); // Remove suit
              appState.memdeckCueStep = 2; // Move to suit selection
              
              // Visual feedback
              t.classList.add("cue-selected");
              vibrate([50, 50]);
              
              // Clear selection after delay
              setTimeout(() => t.classList.remove("cue-selected"), 500);
            } else {
              // First tap - visual feedback
              t.classList.add("cue-pending");
              setTimeout(() => t.classList.remove("cue-pending"), 200);
              vibrate(30);
            }
            return;
          }
          
          if (appState.memdeckCueStep === 2) {
            // Awaiting suit - single tap
            const suit = val.slice(-1);
            appState.memdeckCuedCard = appState.memdeckCuedValue + suit;
            
            // Calculate stack offset
            const position = window.MEMDECK.getPositionOfCard(mode, appState.memdeckCuedCard);
            appState.memdeckStackOffset = position - 1; // 0-based offset
            
            // Exit cue mode
            appState.memdeckCueMode = false;
            appState.memdeckCueStep = 0;
            
            // Set up force zone display (without entering force mode)
            appState.memdeckCueDisplayCard = appState.memdeckCuedCard;
            
            // Trigger shuffle with cued card in force zone
            vibrate([50, 50, 50]);
            performShuffle();
            return;
          }
          
          return; // Don't process normal memdeck logic while in cue mode
        }

        // 1. Force Primed Check: executes the one-time force based on the previously set card or number.
        if (appState.memdeckForcePrimed) {
          let targetForce = (appState.currentMode === "cards") ? appState.memdeckCard : appState.memdeckNum.toString();
          
          // Safety check: Only apply force if targetForce is valid (not null, not "null", not empty)
          if (targetForce && targetForce !== "null" && targetForce !== "") {
            // Update the module state's forceValue so yt() uses the correct calculated value
            appState.MODULE_STATES[appState.currentMode].forceValue = targetForce;
            yt(t); // Trigger flip animation and state update
            
            // Select the force tile to show it was the forced selection
            document.querySelectorAll(".selected").forEach(el => el.classList.remove("selected"));
            t.classList.add("selected");
            
            // Return to normal operation after force execution
            appState.memdeckForcePrimed = false;
            appState.memdeckPendingArmModule = null;
            appState.memdeckPendingDisplayValue = null;
            appState.memdeckPostForceResetPending = true;
            appState.memdeckHasFreshCapture = false;
            vibrate(40);
            return;
          }
        }

        // 2. Memory Logic: selects a card/number to "remember" for the subsequent cross-module force.
        if (appState.currentMode === "cards") {
          // Touching a card remembers it and calculates its position in the current stack.
          // Format the card string to ensure it matches the stack format (e.g., "JH" -> "J♥")
          const formattedVal = formatCardString(val);
          appState.memdeckCard = formattedVal;
          // Use offset-aware function to calculate position
          const position = window.MEMDECK.getPositionOfCardWithOffset(mode, formattedVal, appState.memdeckStackOffset);
          // Capture mapping only; force arming is deferred until cross-module Shuffle.
          if (position !== null && position !== undefined) {
            appState.memdeckNum = position;
            appState.memdeckForcePrimed = false;
            appState.memdeckPendingArmModule = null;
            appState.memdeckPendingDisplayValue = null;
            appState.memdeckHasFreshCapture = true;
          }
          vibrate(40);
        } else if (appState.currentMode === "numbers") {
          // Touching a number remembers it and calculates the card at that index in the current stack.
          const num = parseInt(val);
          if (!isNaN(num)) {
            appState.memdeckNum = num;
            // Use offset-aware function to get card at position
            const card = window.MEMDECK.getCardAtPositionWithOffset(mode, num, appState.memdeckStackOffset);
            // Capture mapping only; force arming is deferred until cross-module Shuffle.
            if (card !== null && card !== undefined) {
              appState.memdeckCard = card;
              appState.memdeckForcePrimed = false;
              appState.memdeckPendingArmModule = null;
              appState.memdeckPendingDisplayValue = null;
              appState.memdeckHasFreshCapture = true;
            }
            vibrate(40);
          }
        }
        
        // Highlight selection for performer verification
        document.querySelectorAll(".selected").forEach(el => el.classList.remove("selected"));
        t.classList.add("selected");
        return;
      }

      if (jnglChainInteractionActive() && handleJnglTileInteraction(t))
        return;
      if (
        appState.operationalMode === "jngl" &&
        appState.currentMode === "jngl" &&
        t.classList.contains("jngl-box")
      )
        return;

      let o = {};
      let shouldStoreRevert = !((appState.operationalMode === "mnemonica" || appState.operationalMode === "mnemonica_plus") && !appState.isForceMode);
      if (shouldStoreRevert) {
        Object.keys(appState.MODULE_STATES).forEach((a) => {
          o[a] = { ...appState.MODULE_STATES[a] };
        });
        appState.swipeRevertData = {
          modulesCopy: o,
          quintaState: appState.quintaState,
          isForceMode: appState.isForceMode,
          consecutiveShuffleCount: appState.consecutiveShuffleCount,
        };
      }
      if (t.classList.contains("flipped") || window.postForceLockout)
        return;
      if (appState.operationalMode === "tilt") {
        if (isTiltSessionActive() || appState.tiltPrimed) {
          void tryArmTiltSessionFromTileTap(t);
          return;
        }
        let prevSel = document.querySelector(".selected, .selected-color");
        if (
          prevSel &&
          (prevSel.classList.remove("selected", "selected-color"), prevSel === t)
        ) {
          vibrate(40);
          return;
        }
        let pk = createGridItemObject(t.dataset.value);
        if (
          (setModuleLastPeek(appState.currentMode, pk), pk && pk.text)
        ) {
          let ph = pk.text;
          typeof ph === "string" && (ph = { mode: appState.currentMode, n: ph });
          applyUrbanShamanPeekMeta(ph);
          let btSnap = buildBooktestPeekEntry(t.dataset.value);
          appState.peekHistory.unshift(btSnap || ph);
          if (appState.peekHistory.length > 5) appState.peekHistory.pop();
        }
        document
          .querySelectorAll(".selected, .selected-color")
          .forEach((el) => el.classList.remove("selected", "selected-color"));
        t.classList.add(getTiltTileSelectionClass());
        vibrate(40);
        return;
      }
      function s(a) {
        let u = appState.MODULE_STATES[appState.currentMode].forceValue;
        return (
          appState.currentMode === "cards" && (u = formatCardString(u)),
          Array.from(a).find((d) => d.dataset.value === u)
        );
      }
      function n() {
        document.querySelectorAll(".box:not(.flipped)").length;
      }
      function i(a) {
        appState.pateoAutoTurn = "user_animating";
        let u = appState.MODULE_STATES[appState.currentMode].forceValue;
        appState.currentMode === "cards" && (u = formatCardString(u));
        let d = String(u).toLowerCase(),
          h = Array.from(a).find(
            (m) => String(m.dataset.value).toLowerCase() === d,
          ),
          l = null;
        h
          ? (l = Array.from(a).find((m) => m !== h))
          : (l = a[Math.floor(Math.random() * 2)]);
        let c = 0,
          p = setInterval(() => {
            (a[0].classList.toggle("selected-pateo", c % 2 === 0),
              a[1].classList.toggle("selected-pateo", c % 2 !== 0),
              c++);
          }, 150);
        setTimeout(() => {
          (clearInterval(p),
            a.forEach((m) => m.classList.remove("selected-pateo")),
            l.classList.add("flipped"),
            vibrate([50]),
            n(),
            setTimeout(() => {
              r();
            }, 2e3));
        }, 1500);
      }
      function r() {
        let a = document.querySelectorAll(".box:not(.flipped)");
        if (a.length <= 1) return;
        appState.pateoAutoTurn = "app_animating";
        let u = appState.MODULE_STATES[appState.currentMode].forceValue;
        appState.currentMode === "cards" && (u = formatCardString(u));
        let d = Array.from(a),
          h = setInterval(() => {
            d.forEach((p) => p.classList.remove("selected-pateo"));
            let l = d[Math.floor(Math.random() * d.length)],
              c;
            do c = d[Math.floor(Math.random() * d.length)];
            while (l === c && d.length > 1);
            (l.classList.add("selected-pateo"),
              c && c.classList.add("selected-pateo"));
          }, 100);
        setTimeout(() => {
          (clearInterval(h),
            d.forEach((m) => m.classList.remove("selected-pateo")));
          let l = String(u).toLowerCase(),
            c = d.filter(
              (m) => String(m.dataset.value).toLowerCase() !== l,
            );
          L(c);
          let p = c.slice(0, 2);
          (p.length < 2 && (p = d.slice(0, 2)),
            p.forEach((m) => m.classList.add("selected-pateo")),
            vibrate([50, 50]),
            (appState.pateoAutoTurn = "user_reacting"));
        }, 2e3);
      }
      if (appState.isPateoAutoMode) {
        if (
          appState.pateoAutoTurn === "user_animating" ||
          appState.pateoAutoTurn === "app_animating"
        )
          return;
        if (appState.pateoAutoTurn === "user_reacting") {
          t.classList.contains("selected-pateo") &&
            (document
              .querySelectorAll(".selected-pateo")
              .forEach((u) => u.classList.remove("selected-pateo")),
              t.classList.add("flipped"),
              vibrate([50]),
              n(),
              (appState.pateoAutoTurn = "user"));
          return;
        }
        if (appState.pateoAutoTurn === "user") {
          let a = document.querySelectorAll(".selected-pateo");
          if (t.classList.contains("selected-pateo")) {
            (t.classList.remove("selected-pateo"), vibrate(40));
            return;
          }
          if (!t.classList.contains("selected-pateo")) {
            (a.length >= 2 && a[0].classList.remove("selected-pateo"),
              t.classList.add("selected-pateo"),
              vibrate(40));
            let u = document.querySelectorAll(".selected-pateo");
            u.length === 2 && i(u);
          }
        }
        return;
      }
      if (appState.isPateoManualMode) {
        let a = document.querySelectorAll(".selected-pateo");
        if (t.classList.contains("selected-pateo") && a.length === 2) {
          (t.classList.remove("selected-pateo"),
            t.classList.add("flipped"),
            a.forEach((u) => {
              u.classList.remove("selected-pateo");
            }),
            vibrate([50]));
          return;
        }
        t.classList.contains("selected-pateo") ||
          (a.length >= 2 && a[0].classList.remove("selected-pateo"),
            t.classList.add("selected-pateo"),
            vibrate(40));
        return;
      }
      if (
        appState.operationalMode === "booktest" &&
        t &&
        t.dataset &&
        t.dataset.booktestSynthetic11 === "1"
      ) {
        vibrate(20);
        return;
      }
      let _tileKey = String((t && t.dataset && t.dataset.value) || "");
      let _sameTapTarget =
        t === appState.lastTappedBox ||
        (_tileKey !== "" &&
          appState.lastTappedTileKey != null &&
          appState.lastTappedTileKey === _tileKey);
      const _consecSameTileTap = noteConsecutiveSameTileTap(t);
      ((appState.consecutiveShuffleCount = 0),
        _sameTapTarget
          ? appState.tileTapCount++
          : ((appState.tileTapCount = 1),
            (appState.lastTappedBox = t),
            (appState.lastTappedTileKey = _tileKey || null)));
      let f = appState.isForceMode;
      if (
        (appState.operationalMode === "force_only"
          ? (f = !0)
          : appState.operationalMode === "force_random" &&
          (f = appState.forceAvailable),
          isFullRangeFamilyMode() && appState.forceHasBeenUsed && (f = !1),
          /* Dead-or-Alive is force-capable in normal modes; only disallow force in the Daws guest experience. */
          appState.isDawsGuestMode && appState.currentMode === "dead_or_alive" && (f = !1),
          (appState.operationalMode === "mnemonica" || appState.operationalMode === "mnemonica_plus"))
      ) {
        document.querySelectorAll(".selected").forEach((a) => a.classList.remove("selected"));

        if (f) {
          if (!(appState.operationalMode === "force_only" && appState.forceHasBeenUsed)) {
            yt(t);
            if (appState.isStealthForce) Mt(t);
            if (appState.operationalMode === "force_only") appState.forceHasBeenUsed = !0;
          }
        }

        if (appState.currentMode === "numbers") {
          t.classList.add("selected");
          let a = parseInt(t.dataset.value);
          if (a >= 1 && a <= 52) {
            let originalIdx;
            if (appState.operationalMode === "mnemonica_plus") {
              originalIdx = (a - 1 + appState.mnemonicaPlusOffset) % 52;
            } else {
              originalIdx = a - 1;
            }
            appState.MODULE_STATES.cards.forceValue = AppConstants.MNEMONICA_STACK[originalIdx];
            appState.mnemonicaPendingTargetMode = "cards";
            appState.isForceMode = !1;
          }
        } else if (appState.currentMode === "cards") {
          const cardsDoubleTap = detectDoubleTap(t);
          if (cardsPrimeRankFromDoubleTap(t, cardsDoubleTap)) return;
          let u = t.dataset.value,
            d = u.substring(u.length - 1),
            h = {
              "\u2660": "vibrate",
              "\u2665": "ModuleRegistry",
              "\u2663": "C",
              "\u2666": "D",
            };
          if (h[d]) {
            let finalCardStr;
            if (cardsHasPendingRankPrime() && appState.pendingCardPrimeTile !== t) {
              appState.pendingCardValue ||
                (appState.pendingCardValue = appState.pendingCardPrimeTile.dataset.value.slice(0, -1));
              finalCardStr = appState.pendingCardValue + h[d];
              cardsClearPendingRankPrime();

              let c = AppConstants.MNEMONICA_STACK.indexOf(finalCardStr);
              if (c !== -1) {
                if (appState.operationalMode === "mnemonica_plus") {
                  appState.mnemonicaPlusOffset = c;
                  appState.MODULE_STATES.cards.forceValue = finalCardStr;
                  appState.mnemonicaPendingTargetMode = null;
                  appState.isForceMode = !1;
                  appState.mnemonicaPlusForceTopLeft = finalCardStr;
                  renderGrid();
                  vibrate(40);
                  return;
                } else {
                  appState.MODULE_STATES.numbers.forceValue = (c + 1).toString();
                  appState.mnemonicaPendingTargetMode = "numbers";
                  appState.isForceMode = !1;
                }
              }
            } else {
              t.classList.add("selected");
              finalCardStr = u.substring(0, u.length - 1) + h[d];
              let c = AppConstants.MNEMONICA_STACK.indexOf(finalCardStr);
              if (c !== -1) {
                let pos;
                if (appState.operationalMode === "mnemonica_plus") {
                  pos = ((c - appState.mnemonicaPlusOffset + 52) % 52) + 1;
                } else {
                  pos = c + 1;
                }
                appState.MODULE_STATES.numbers.forceValue = pos.toString();
                appState.mnemonicaPendingTargetMode = "numbers";
                appState.isForceMode = !1;
              }
            }
          }
        }
        vibrate(40);
        return;
      }
      if (appState.isMultiShuffleForceMode) {
        if (_consecSameTileTap >= 4) {
          applyQuadTapTargetedForce(t);
          return;
        }
        if (
          tryCardsRankSuitForcePriming(t, { isDoubleTap: detectDoubleTap(t) })
        ) {
          return;
        }
        if (appState.msfState === 1) {
          let u = document.getElementById("grid-container"),
            h = Array.from(u.children).indexOf(t),
            l = appState.DATA[appState.currentMode],
            c = l.gridCols || l.cols || 5,
            p = h % c,
            m = Math.floor(h / c);
          if (p === c - 1) {
            ((appState.msfTarget = m + 1),
              (appState.msfState = 2),
              (appState.msfShuffles = 0));
            return;
          }
        }
        return;
      }
      if (appState.currentMode === "numbers" && appState.isQuintaMode) {
        if (peekTileTapPreamble(t) === "deselected") return;
        applyGridTileSelection(t);
        let a = parseInt(t.dataset.value);
        (co(a), vibrate(40));
        let d = createGridItemObject(t.dataset.value);
        if (
          (setModuleLastPeek(appState.currentMode, d), d && d.text)
        ) {
          let l = d.text;
          typeof l === "string" && (l = { mode: appState.currentMode, n: l });
          applyUrbanShamanPeekMeta(l);
          let btSnap = buildBooktestPeekEntry(t.dataset.value);
          (appState.peekHistory.unshift(btSnap || l),
            appState.peekHistory.length > 5 && appState.peekHistory.pop());
        }
        return;
      }
      if (appState.isMnemojicGuestMode) {
        vibrate(20);
        return;
      }
      if (appState.operationalMode === "wavelength") {
        let boxes = Array.from(document.querySelectorAll("#grid-container > .box"));
        let idx = boxes.indexOf(t);
        if (idx < 0) return;
        let dims = getWavelengthGridDimensions();
        let cols = dims.cols;
        let rows = dims.rows;
        let row = Math.floor(idx / cols);
        let centerStart = rows % 2 === 0 ? rows / 2 - 1 : Math.floor(rows / 2);
        let centerEnd = rows % 2 === 0 ? rows / 2 : centerStart;
        if (row >= centerStart && row <= centerEnd) {
          vibrate(20);
          return;
        }
        if (appState.wavelengthSwapConsumed) {
          document
            .querySelectorAll(".selected, .selected-color")
            .forEach((el) =>
              el.classList.remove("selected", "selected-color"),
            );
          let highlightClass =
            appState.currentMode === "colors" ? "selected-color" : "selected";
          t.classList.add(highlightClass);
          appState.wavelengthAnchorIndex = -1;
          appState.wavelengthAwaitingOpposite = false;
          vibrate(40);
          return;
        }
        let zone = row < centerStart ? "top" : "bottom";
        let selectionClass =
          appState.currentMode === "colors" ? "selected-color" : "selected";
        let anchorIndex = Number(appState.wavelengthAnchorIndex);
        let hasAnchor =
          appState.wavelengthAwaitingOpposite &&
          anchorIndex >= 0 &&
          anchorIndex < boxes.length;
        if (!hasAnchor) {
          document
            .querySelectorAll(".selected, .selected-color")
            .forEach((el) =>
              el.classList.remove("selected", "selected-color"),
            );
          t.classList.add(selectionClass);
          appState.wavelengthAnchorIndex = idx;
          appState.wavelengthAwaitingOpposite = true;
          vibrate(40);
          return;
        }
        let anchorRow = Math.floor(anchorIndex / cols);
        let anchorZone = anchorRow < centerStart ? "top" : "bottom";
        if (zone === anchorZone) {
          document
            .querySelectorAll(".selected, .selected-color")
            .forEach((el) =>
              el.classList.remove("selected", "selected-color"),
            );
          t.classList.add(selectionClass);
          appState.wavelengthAnchorIndex = idx;
          appState.wavelengthAwaitingOpposite = true;
          vibrate(40);
          return;
        }
        let anchorTile = boxes[anchorIndex];
        if (!anchorTile) {
          appState.wavelengthAnchorIndex = idx;
          appState.wavelengthAwaitingOpposite = true;
          t.classList.add(selectionClass);
          vibrate(40);
          return;
        }
        document
          .querySelectorAll(".selected, .selected-color")
          .forEach((el) =>
            el.classList.remove("selected", "selected-color"),
          );
        t.classList.add(selectionClass);
        let replacement = createGridItemObject(t.dataset.value);
        At(anchorTile, replacement, anchorIndex);
        anchorTile.classList.add(selectionClass);
        appState.wavelengthAnchorIndex = -1;
        appState.wavelengthAwaitingOpposite = false;
        appState.wavelengthSwapConsumed = true;
        vibrate(40);
        return;
      }
      if (appState.operationalMode === "peek_only") {
        if (peekTileTapPreamble(t) === "deselected") {
          appState.tileTapCount = 0;
          appState.lastTappedBox = null;
          appState.lastTappedTileKey = null;
          return;
        }
        let u = createGridItemObject(t.dataset.value);
        if (
          (setModuleLastPeek(appState.currentMode, u), u && u.text)
        ) {
          let h = u.text;
          typeof h === "string" && (h = { mode: appState.currentMode, n: h });
          applyUrbanShamanPeekMeta(h);
          let btSnap = buildBooktestPeekEntry(t.dataset.value);
          (appState.peekHistory.unshift(btSnap || h),
            appState.peekHistory.length > 5 && appState.peekHistory.pop());
        }
        applyGridTileSelection(t);
        vibrate(40);
        return;
      }
      if (appState.isMaxMode) {
        appState.operationalMode = "force_only";
        appState.isForceMode = true;
        f = true;
      }
      if (
        appState.operationalMode === "force_only" &&
        appState.forceHasBeenUsed
      ) {
        if (_consecSameTileTap >= 4) {
          applyQuadTapTargetedForce(t);
          return;
        }
        if (
          tryCardsRankSuitForcePriming(t, {
            isDoubleTap: detectDoubleTap(t),
            onForceSet: () => {
              appState.forceHasBeenUsed = false;
            },
          })
        ) {
          return;
        }
      }
      if (f) {
        if (peekTileTapPreamble(t) === "deselected") return;
        const forceRevealBlocked =
          appState.operationalMode === "force_only" &&
          appState.forceHasBeenUsed &&
          !(appState.isMaxMode && appState.maxPhase === 2 && !appState.maxForceUsed);
        if (!forceRevealBlocked) {
          yt(t);
          if (
            appState.operationalMode === "force_only" ||
            isFullRangeFamilyMode()
          ) {
            appState.forceHasBeenUsed = !0;
          }
        }
        if (isFullRangeFamilyMode()) {
          appState.isForceMode = !1;
          if (appState.swipeRevertData) {
            appState.swipeRevertData.isForceMode = !1;
          }
          _gesturePoints = [];
          window.postForceLockout = !0;
          setTimeout(() => {
            window.postForceLockout = !1;
          }, FULL_RANGE_POST_FORCE_LOCKOUT_MS);
        }
        applyGridTileSelection(t);
        // user_photos taps should still enter peek history even when force path is active.
        if (appState.currentMode === "user_photos") {
          pushPeekHistoryFromRawValue(t.dataset.value);
        }
        appState.isStealthForce && Mt(t);
        vibrate(40);
        // MAX MODE: after force reveal, immediately advance
        if (appState.isMaxMode && appState.forceHasBeenUsed) {
          appState.maxForceUsed = true;
          syncUIState();
        }
      } else {
        if (_consecSameTileTap >= 4) {
          applyQuadTapTargetedForce(t);
          return;
        }
        if (
          tryCardsRankSuitForcePriming(t, {
            isDoubleTap: detectDoubleTap(t),
            onForceSet: j,
          })
        ) {
          return;
        }
        if (peekTileTapPreamble(t) === "deselected") {
          appState.tileTapCount = 0;
          appState.lastTappedBox = null;
          appState.lastTappedTileKey = null;
          return;
        }
        let d = createGridItemObject(t.dataset.value);
        if (
          (setModuleLastPeek(appState.currentMode, d), d && d.text)
        ) {
          let l = d.text;
          typeof l === "string" && (l = { mode: appState.currentMode, n: l });
          applyUrbanShamanPeekMeta(l);
          let btSnap = buildBooktestPeekEntry(t.dataset.value);
          (appState.peekHistory.unshift(btSnap || l),
            appState.peekHistory.length > 5 && appState.peekHistory.pop());
        }
        applyGridTileSelection(t);
        vibrate(40);
      }
    }
    function co(t) {
      function mod(n, m) {
        return ((n % m) + m) % m;
      }
      function truncTowardZero(x) {
        return x < 0 ? Math.ceil(x) : Math.floor(x);
      }
      function quintaSlotFromResult(result, setSize) {
        const val = truncTowardZero(Number(result));
        const irlSet = [2, 3, 4, 5].includes(setSize) ? setSize : 5;

        // SET 3 / SET 2: parity only.
        if (irlSet === 3 || irlSet === 2) return val % 2 === 0 ? 0 : 1; // A/B

        const isMatch = (n, base) => {
          const r = mod(n, base);
          return r === 0 || r === 2 || n === 2; // keep redundant `n===2` for parity with source logic
        };

        if (irlSet === 4) {
          if (val % 2 === 0) return isMatch(val, 6) ? 0 : 2; // A : C
          const v = val + 1;
          return isMatch(v, 6) ? 1 : 3; // B : D
        }

        // SET 5 (Quinta)
        if (val % 2 === 0) return isMatch(val, 8) ? 0 : 3; // A : D
        const v = val + 1;
        return isMatch(v, 8) ? 1 : 2; // B : C
      }

      let s = quintaSlotFromResult(t, appState.quintaSetSize);
      appState.quintaState = s === 0 ? "A" : s === 1 ? "B" : s === 2 ? "C" : "D";
    }
    function booktestCueGridIndexFromSlot(slot, cols, rows) {
      const s = Number(slot);
      if (![0, 1, 2, 3].includes(s)) return -1;
      const cCount = Math.max(1, Number(cols) || 1);
      const rCount = Math.max(1, Number(rows) || 1);
      if (cCount === 3) {
        let row = 0;
        if (s === 0) row = 0;
        else if (s === 1) row = 1;
        else if (s === 2) row = Math.max(0, rCount - 2);
        else row = Math.max(0, rCount - 1);
        return row * cCount + Math.floor(Math.random() * cCount);
      }
      let col = 0;
      if (s === 0) col = 0;
      else if (s === 1) col = Math.min(1, Math.max(0, cCount - 1));
      else if (s === 2) col = Math.max(0, cCount - 2);
      else col = Math.max(0, cCount - 1);
      return Math.floor(Math.random() * rCount) * cCount + col;
    }
    function j() {
      appState.isForceMode = !0;
    }
    function createGridItemObject(t) {
      if (appState.currentMode === "flags") return { text: _t(t) };
      if (appState.currentMode === "starsigns") return { text: Pt(t) };
      if (appState.currentMode === "runes") return { text: Ft(t) };
      if (appState.currentMode === "chess") return { text: Et(t) };
      if (appState.currentMode === "esp") return { text: Ut(t) };
      if (appState.DATA[appState.currentMode] && (appState.DATA[appState.currentMode].perCellBlobs || appState.DATA[appState.currentMode].src || appState.DATA[appState.currentMode].sources))
        return { text: { n: t, mode: appState.currentMode } };
      if (appState.currentMode === "cards") {
        let o = formatCardString(t),
          s = o.includes("\u2665") || o.includes("\u2666");
        return { text: o, isRed: s };
      }
      return { text: t };
    }

    // Dead or Alive: ragged edge masks (cheap, looks organic). Applied via CSS variable on each tile.
    var DOA_TORN_MASKS = [
      "assets/images/tornmask-01.webp",
      "assets/images/tornmask-02.webp",
      "assets/images/tornmask-03.webp",
      "assets/images/tornmask-04.webp",
      "assets/images/tornmask-05.webp",
      "assets/images/tornmask-06.webp",
      "assets/images/tornmask-07.webp",
      "assets/images/tornmask-08.webp",
      "assets/images/tornmask-09.webp",
      "assets/images/tornmask-10.webp",
    ];
    function yt(t) {
      let o = appState.MODULE_STATES[appState.currentMode].forceValue;
      if (appState.isMaxMode && appState.maxPhase === 2) {
        o = "Viscous";
        t.innerHTML = o.toUpperCase();
        t.style.setProperty("background-color", "white", "important");
        t.style.setProperty("color", "red", "important");
        t.style.setProperty("font-weight", "900", "important");
        t.style.setProperty("box-shadow", "0 0 20px rgba(255,0,0,0.8)", "important");
        t.dataset.value = o;
        return;
      }
      if (appState.currentMode === "cards") {
        let s = formatCardString(o);
        ((t.innerHTML = `<span>${s}</span>`),
          t.classList.remove("red-suit", "black-suit"),
          t.classList.add(
            s.includes("\u2665") || s.includes("\u2666")
              ? "red-suit"
              : "black-suit",
          ),
          (t.dataset.value = s));
      } else if (appState.currentMode === "colors") {
        let s = t.querySelector(".color-dot");
        (s && (s.style.backgroundColor = o.toLowerCase()),
          (t.dataset.value = o.toLowerCase()));
      } else if (appState.currentMode === "flags") {
        let s = _t(o);
        ((t.innerHTML = `<span class="flag-emoji">${s.appState}</span><span class="flag-name">${itemPt("flags",s.n)}</span>`),
          (t.dataset.value = s.n));
      } else if (appState.currentMode === "starsigns") {
        let s = Pt(o);
        ((t.innerHTML = starsignDisplayHtml(s)), (t.dataset.value = s.n));
      } else if (appState.currentMode === "runes") {
        let s = Ft(o);
        ((t.innerHTML = `<span class="rune-symbol">${s.appState}</span><span class="rune-name">${s.n}</span>`),
          (t.dataset.value = s.n));
      } else if (appState.currentMode === "chess") {
        let s = Et(o),
          n = s.c === "w" ? "white" : "black";
        ((t.innerHTML = `<span class="chess-icon ${n}">${s.appState}</span><span class="chess-name ${n}">${itemPt("chess",s.n).split(" ")[0]}</span>`),
          (t.dataset.value = s.n));
      } else if (appState.currentMode === "esp") {
        let s = Ut(o);
        ((t.innerHTML = `${s.svg}`), (t.dataset.value = s.n));
      } else if (
        appState.DATA[appState.currentMode] &&
        appState.DATA[appState.currentMode].perCellBlobs
      ) {
        let s = appState.DATA[appState.currentMode],
          n = s.items.indexOf(o);
        n === -1 && (n = 0);
        let url = s._objectUrls && s._objectUrls[n];
        t.classList.add(appState.currentMode + "-box");
        t.style.removeProperty("background");
        let img = t.querySelector("img.sprite-img");
        if (img && url) {
          img.removeAttribute("style");
          img.setAttribute("src", url);
        } else if (img && !url) {
          img.removeAttribute("src");
          img.style.cssText = "min-height:3rem;background:#e8e8e8;border-radius:2px";
        } else {
          t.innerHTML = url
            ? `<div class="box-inner"><div class="box-front"><img class="sprite-img" src="${url}" alt="" style="object-fit:cover;width:100%;height:100%;" /></div><div class="box-back">\u2715</div></div>`
            : `<div class="box-inner"><div class="box-front"><div class="sprite-img user-photo-placeholder" style="min-height:3rem;background:#e8e8e8;border-radius:2px" role="img" aria-label=""></div></div><div class="box-back">\u2715</div></div>`;
        }
        ((t.dataset.value = o), t.classList.add("sprite-cell"));
      } else if (
        isMoviePosterTheme(appState.currentMode) &&
        appState.DATA[appState.currentMode] &&
        appState.DATA[appState.currentMode].posterPaths &&
        !movieThemeGridUsesSpriteSheet(appState.currentMode)
      ) {
        let s = appState.DATA[appState.currentMode],
          n = s.items.indexOf(o);
        (n === -1 && (n = 0),
          t.classList.add("movies-box"),
          t.style.removeProperty("background"));
        let label = s.items[n] || o,
          src = s.posterPaths[label],
          img = t.querySelector("img.sprite-img");
        if (img && src) {
          img.removeAttribute("style");
          img.setAttribute("src", src);
          img.classList.add("movies-poster-img");
        } else if (img && !src) {
          img.removeAttribute("src");
          img.style.cssText =
            "min-height:3rem;background:#1a1a1a;border-radius:8px";
        } else {
          t.innerHTML = src
            ? `<div class="box-inner"><div class="box-front"><img class="sprite-img movies-poster-img" src="${src}" alt="" /></div><div class="box-back">\u2715</div></div>`
            : `<div class="box-inner"><div class="box-front"><div class="sprite-img user-photo-placeholder" style="min-height:3rem;background:#1a1a1a;border-radius:8px" role="img" aria-label="Sem cartaz"></div></div><div class="box-back">\u2715</div></div>`;
        }
        (applyMoviesPosterRotation(t, null),
          (t.dataset.value = label),
          t.classList.add("sprite-cell"));
      } else if (
        isSportCompositeTheme(appState.currentMode) &&
        appState.DATA[appState.currentMode] &&
        appState.DATA[appState.currentMode].items
      ) {
        let s = appState.DATA[appState.currentMode],
          n = s.items.indexOf(o);
        (n === -1 && (n = 0),
          t.classList.add(appState.currentMode + "-box"),
          t.style.removeProperty("background"));
        let html = footballNationTileHtml(o, n, s),
          front = t.querySelector(".box-front");
        (front
          ? (front.innerHTML = html)
          : (t.innerHTML = `<div class="box-inner"><div class="box-front">${html}</div><div class="box-back">\u2715</div></div>`),
          (t.dataset.value = o));
      } else if (
        appState.DATA[appState.currentMode] &&
        (appState.DATA[appState.currentMode].src || appState.DATA[appState.currentMode].sources)
      ) {
        let s = appState.DATA[appState.currentMode],
          n = s.items.indexOf(o);
        n === -1 && (n = 0);
        let i, r, f, a;
        if (s.sources) {
          let c = s.sources[0].cols * s.sources[0].rows,
            p = Math.floor(n / c),
            m = s.sources[p] || s.sources[0];
          ((i = m.src), (r = m.cols), (f = m.rows), (a = n % c));
        } else
          ((i = s.src), (r = s.cols || 5), (f = s.rows || 5), (a = n));
        let u = Math.floor(a / f),
          h = ((a % r) / (r - 1)) * 100,
          l = (u / (f - 1)) * 100;
        if (isMoviePosterTheme(appState.currentMode)) {
          t.classList.add("movies-box");
          t.style.removeProperty("background");
        } else if (
          appState.currentMode === "origami" ||
          appState.currentMode === "dead_or_alive" ||
          appState.currentMode === "urban_shaman" ||
          appState.currentMode === "fish" ||
          appState.currentMode === "lgbt_history" ||
          appState.currentMode === "nl" ||
          appState.currentMode === "minecraft" ||
          appState.currentMode === "tactical" ||
          appState.currentMode === "tactical_terrain"
        ) {
          t.classList.add(appState.currentMode + "-box");
          if (appState.currentMode === "dead_or_alive") {
            let pX = Math.floor(Math.random() * 100),
              pY = Math.floor(Math.random() * 100);
            t.style.setProperty("--paper-bg-pos", `${pX}% ${pY}%`);
            // Apply a random torn mask per tile (used by CSS mask-image).
            if (DOA_TORN_MASKS && DOA_TORN_MASKS.length) {
              let mi = Math.floor(Math.random() * DOA_TORN_MASKS.length);
              let maskUrl = DOA_TORN_MASKS[mi];
              t.style.setProperty("--doa-torn-mask", `url('${maskUrl}')`);
            }
          } else if (appState.currentMode === "lgbt_history") {
            let u =
              AppConstants.LGBT_HISTORY_COLORS[
              Math.floor(Math.random() * AppConstants.LGBT_HISTORY_COLORS.length)
              ];
            t.style.setProperty("background-color", u, "important");
          } else if (
            appState.currentMode === "fish" ||
            appState.currentMode === "minecraft" ||
            appState.currentMode === "tactical" ||
            appState.currentMode === "tactical_terrain"
          ) {
            t.style.removeProperty("background");
          } else if (appState.currentMode === "nl") {
            t.style.removeProperty("background");
          } else {
            let c =
              AppConstants.ORIGAMI_COLORS[
              Math.floor(Math.random() * AppConstants.ORIGAMI_COLORS.length)
              ];
            t.style.background = `radial-gradient(circle, #000 0%, ${c} 100%)`;
          }
        }
        let img = t.querySelector("img.sprite-img");
        if (img) {
          ((img.style.backgroundImage = `url('${i}')`),
            (img.style.backgroundSize = `${r * 100}% ${f * 100}%`),
            (img.style.backgroundPosition = `${h}% ${l}%`));
          if (appState.currentMode === "nl") {
            let nlLbl = t.querySelector(".nl-tile-label");
            if (nlLbl) nlLbl.textContent = o;
          }
        } else {
          let spriteImg = `<img class="sprite-img" src="${AppConstants.TRANSPARENT_PXL}" style="background-image: url('${i}'); background-size: ${r * 100}% ${f * 100}%; background-position: ${h}% ${l}%;">`;
          let frontHtml =
            appState.currentMode === "nl"
              ? nlTileFrontHtml(spriteImg, o)
              : spriteImg;
          t.innerHTML = `<div class="box-inner"><div class="box-front">${frontHtml}</div><div class="box-back">\u2715</div></div>`;
        }
        if (isMoviePosterTheme(appState.currentMode)) {
          applyMoviesPosterRotation(t, null);
        }
        ((t.dataset.value = o), t.classList.add("sprite-cell"));
      } else ((t.innerText = ["numbers","emojis"].includes(appState.currentMode) ? o : itemPt(appState.currentMode,o)), (t.dataset.value = o));
    }
    function Mt(t) {
      let o = t.dataset.value,
        s = 5;
      (appState.currentMode === "colors" && (s = 4),
        appState.DATA[appState.currentMode] && (appState.DATA[appState.currentMode].src || appState.DATA[appState.currentMode].sources || appState.DATA[appState.currentMode].perCellBlobs) && (s = 4),
        (appState.isPateoManualMode || appState.isPateoAutoMode) && (s = 2));
      let n = s * 2,
        i = document.getElementById("grid-container"),
        r = Array.from(i.children);
      for (let f = 0; f < n && f < r.length; f++) {
        let a = r[f];
        if (a !== t && a.dataset.value === o) {
          a.innerHTML = "";
          let u = getRandomItem(!0);
          At(a, u, f);
        }
      }
    }
    var Y = document.getElementById("randomise-btn"),
      _shuffleBtnSettingsTimer = null,
      _shuffleBtnOpenedSettings = !1;
    /** Cancel pending shuffle-button long-press → settings (pe). */
    function clearShuffleBtnSettingsTimer() {
      if (_shuffleBtnSettingsTimer) {
        clearTimeout(_shuffleBtnSettingsTimer);
        _shuffleBtnSettingsTimer = null;
      }
    }
    /** Arm 2s hold on shuffle button → settings; cleared on release or when shuffle runs. */
    function armShuffleBtnSettingsTimer() {
      clearShuffleBtnSettingsTimer();
      _shuffleBtnOpenedSettings = !1;
      _shuffleBtnSettingsTimer = setTimeout(() => {
        _shuffleBtnSettingsTimer = null;
        _shuffleBtnOpenedSettings = !0;
        pe();
      }, 2e3);
    }
    /** Max random delay (ms) before each tile swaps. */
    var TACTICAL_STAGGER_MAX_MS = 700;
    /** Lazy-load guard for PowerGlitch script injection. */
    var _powerGlitchLoadPromise = null;
    function ensurePowerGlitchLoaded() {
      if (typeof window.PowerGlitch !== "undefined") return Promise.resolve(true);
      if (_powerGlitchLoadPromise) return _powerGlitchLoadPromise;
      _powerGlitchLoadPromise = new Promise((resolve) => {
        try {
          var s = document.createElement("script");
          s.src = "./js/powerglitch.min.js";
          s.async = true;
          s.onload = () => resolve(true);
          s.onerror = () => resolve(false);
          (document.head || document.documentElement).appendChild(s);
        } catch (e) {
          resolve(false);
        }
      });
      return _powerGlitchLoadPromise;
    }
    /**
     * PowerGlitch `timing.duration` (ms). Must stay ≥ stagger max so tiles don’t outlast the effect;
     * keep {@link TACTICAL_SHUFFLE_STOP_PAD_MS} after this for `stopGlitch`.
     */
    var TACTICAL_GLITCH_DURATION_MS =
      TACTICAL_STAGGER_MAX_MS + 220;
    /** Extra ms after glitch duration before `stopGlitch` (last stagger + layout settle). */
    var TACTICAL_SHUFFLE_STOP_PAD_MS = 90;
    /**
     * Lazily attach [PowerGlitch](https://7ph.github.io/powerglitch/#/usage) to #main-app-content for tactical shuffle FX.
     * @returns {{ startGlitch: function, stopGlitch: function } | null}
     */
    function xTacticalPowerGlitchPatchLayout(mainEl) {
      let mid = mainEl.parentElement,
        outer = mid && mid.parentElement;
      if (!mid || !outer) return;
      outer.style.flex = "1 1 auto";
      outer.style.width = "100%";
      outer.style.minHeight = "0";
      outer.style.display = "flex";
      outer.style.flexDirection = "column";
      outer.style.alignSelf = "stretch";
      mid.style.flex = "1 1 auto";
      mid.style.width = "100%";
      mid.style.minHeight = "0";
      mid.style.alignSelf = "stretch";
      mainEl.style.flex = "1 1 auto";
      mainEl.style.width = "100%";
      mainEl.style.minHeight = "0";
    }
    function xTacticalPowerGlitchEnsure() {
      if (appState._tacticalPowerGlitch) return appState._tacticalPowerGlitch;
      if (
        typeof window.PowerGlitch === "undefined" ||
        (appState.currentMode !== "tactical" &&
          appState.currentMode !== "tactical_terrain")
      )
        return null;
      let el = document.getElementById("main-app-content");
      if (!el) return null;
      try {
        appState._tacticalPowerGlitch = window.PowerGlitch.glitch(el, {
          playMode: "manual",
          hideOverflow: false,
          timing: {
            duration: TACTICAL_GLITCH_DURATION_MS,
            iterations: 1,
          },
          glitchTimeSpan: { start: 0.05, end: 0.98 },
          shake: { velocity: 20, amplitudeX: 0.02, amplitudeY: 0 },
          slice: {
            count: 8,
            velocity: 11,
            minHeight: 0.02,
            maxHeight: 0.12,
            hueRotate: !1,
            cssFilters: "",
          },
        });
        xTacticalPowerGlitchPatchLayout(el);
      } catch {
        appState._tacticalPowerGlitch = null;
      }
      return appState._tacticalPowerGlitch;
    }
    function performShuffle() {
      clearShuffleBtnSettingsTimer();
      appState._albumShuffleAnimToken =
        (appState._albumShuffleAnimToken || 0) + 1;
      if (
        appState.currentMode === "camera" &&
        appState._cameraViewMode === "live"
      ) {
        return;
      }
      if (appState.operationalMode === "voxel") {
        void loadVoxelSession().then((v) => v.resetVoxelOnShuffle());
        appState.voxelTileOverrides = null;
      }
      if (appState.operationalMode === "fmp") {
        void loadFmpSession().then((v) => v.resetFmpOnShuffle());
        return;
      }
      consumePeekShuffleOnShuffle();
      clearGridTileSelectionHighlights();
      resetConsecutiveSameTileTaps();
      if (
        appState.currentMode === "camera" &&
        appState._cameraViewMode === "tiles"
      ) {
        appState._cameraPuzzleShuffled = !0;
      }
      if (appState.currentMode === "jngl" && appState.operationalMode === "jngl") {
        if (
          typeof appState.jnglRevealCountdown === "number" &&
          appState.jnglRevealCountdown > 0
        ) {
          appState.jnglRevealCountdown -= 1;
          if (appState.jnglRevealCountdown === 0) {
            appState.jnglZigzagRevealWord = appState.jnglRevealWordForZigzag;
            appState.jnglRevealWordForZigzag = null;
            appState.jnglRevealCountdown = null;
          }
        }
      }
      if (
        appState.currentMode === "jngl" &&
        appState.operationalMode === "jngl" &&
        appState.jnglPath &&
        appState.jnglPath.length > 0
      )
        jnglCommitPathToPeekHistory({ show100pt: !1 });
      (invalidateUltramemSwapAnimation(),
        (appState.ultramemGrid = null),
        (appState.ultramemSwappedIndices = []));
      appState.wavelengthAnchorIndex = -1;
      appState.wavelengthAwaitingOpposite = false;
      appState.wavelengthSwapConsumed = false;
      if (appState.operationalMode === "booktest") {
        let appliedCrossShuffleForce = false;
        let modeNow = appState.currentMode;
        if (
          appState.booktestForcePrimed &&
          appState.booktestCrossTarget != null &&
          appState.booktestCrossTarget !== ""
        ) {
          const ct = String(appState.booktestCrossTarget);
          const p2w = appState._booktestPageToWord;
          const w2p = appState._booktestWordToPage;
          const msP = appState.MODULE_STATES.booktest_pages;
          const msW = appState.MODULE_STATES.booktest_words;
          if (modeNow === "booktest_pages") {
            if (msP) msP.forceValue = ct;
            if (msW && p2w) {
              const w = p2w[ct];
              if (w != null && w !== "") msW.forceValue = w;
            }
          } else if (modeNow === "booktest_words") {
            if (msW) msW.forceValue = ct;
            if (msP && w2p) {
              const p = w2p[ct];
              if (p != null && p !== "") msP.forceValue = p;
            }
          }
          appliedCrossShuffleForce = true;
        }
        if (
          appliedCrossShuffleForce &&
          modeNow === "booktest_pages" &&
          appState.booktestPersistent11CuePrimed &&
          [0, 1, 2, 3].includes(Number(appState.booktestPersistent11CueSlot))
        ) {
          // Do not show cue on the force shuffle itself; arm it for the next shuffle press.
          appState.booktestPersistent11CueActive = false;
          appState.booktestPersistent11CueArmNextShuffle = true;
        }
        if (
          !appliedCrossShuffleForce &&
          modeNow === "booktest_pages" &&
          appState.booktestPersistent11CueArmNextShuffle &&
          [0, 1, 2, 3].includes(Number(appState.booktestPersistent11CueSlot))
        ) {
          appState.booktestPersistent11CueActive = true;
          appState.booktestPersistent11CueArmNextShuffle = false;
        }
        if (appliedCrossShuffleForce) appState.booktestPersistent11CuePrimed = false;
        appState.booktestForcePrimed = false;
        appState.booktestCrossTarget = null;
        if (appliedCrossShuffleForce) {
          appState.booktestShuffleStreak = 0;
          appState.booktestPendingCrossForceReveal = true;
          j();
          vibrate([35, 35, 35, 35]);
        }
        if (appState.booktestAutoForceArmed) {
          appState.booktestAutoForceArmed = false;
          appState.booktestShuffleStreak = 0;
          // Cross-shuffle just called j(); do not clear global force or the next
          // renderGrid() will ignore forceValue and the grid won't force.
          if (!appliedCrossShuffleForce) appState.isForceMode = false;
        }
        let bfp = appState._booktestForcePage;
        let bfw = appState._booktestForceWord;
        if (bfp && bfw && !appliedCrossShuffleForce) {
          appState.booktestShuffleStreak++;
          if (appState.booktestShuffleStreak >= 4) {
            appState.booktestShuffleStreak = 0;
            appState.MODULE_STATES.booktest_pages &&
              (appState.MODULE_STATES.booktest_pages.forceValue = bfp);
            appState.MODULE_STATES.booktest_words &&
              (appState.MODULE_STATES.booktest_words.forceValue = bfw);
            appState.booktestAutoForceArmed = true;
            appState.booktestPendingCrossForceReveal = false;
            j();
            vibrate([35, 35, 35, 35]);
          }
        } else if (!bfp || !bfw) {
          appState.booktestShuffleStreak = 0;
        }
        if (appliedCrossShuffleForce) j();
      }
      if (!appState.isAnimationEnabled) {
        renderGrid();
        return;
      }
      if (appState.currentMode === "tactical" || appState.currentMode === "tactical_terrain") {
        appState._tacticalStaggerShuffleNext = !0;
        let ma = document.getElementById("main-app-content");
        ma && ma.dataset.glitched && xTacticalPowerGlitchPatchLayout(ma);
        ensurePowerGlitchLoaded().then(() => {
          let tacticalPg = xTacticalPowerGlitchEnsure();
          tacticalPg && tacticalPg.startGlitch();
          setTimeout(() => {
            tacticalPg && tacticalPg.stopGlitch();
          }, TACTICAL_GLITCH_DURATION_MS + TACTICAL_SHUFFLE_STOP_PAD_MS);
        });
        renderGrid();
        return;
      }
      let t = document.getElementById("grid-container");
      if (!t) {
        try {
          renderGrid();
        } catch (err) {
          console.warn("[Switchblade] shuffle renderGrid (no grid)", err);
        }
        return;
      }
      const _shouldLockShuffleLayout =
        appState.currentMode === "urban_shaman" || appState.currentMode === "user_photos";
      let _unlockShuffleLayout = null;
      const _finishAlbumShuffleLayout = () => {
        if (t) t.style.perspective = "";
        _unlockShuffleLayout && _unlockShuffleLayout();
      };
      if (_shouldLockShuffleLayout) {
        const _prevHeight = t.style.height;
        const _prevOverflowY = t.style.overflowY;
        const _rect = t.getBoundingClientRect();
        const _lockHeight = Math.max(1, Math.round(_rect.height));
        t.style.height = `${_lockHeight}px`;
        t.style.overflowY = "hidden";
        _unlockShuffleLayout = () => {
          t.style.height = _prevHeight;
          t.style.overflowY = _prevOverflowY;
        };
      }
      const _animToken = appState._albumShuffleAnimToken;
      t.style.perspective = "1000px";
      let o = document.querySelectorAll("#grid-container .box"),
        s = 0;
      const shuffleAxis = isSportCompositeTheme(appState.currentMode) ? "X" : "Y";
      o.forEach((n) => {
        let i = Math.random() * 0.15;
        if (i > s) s = i;
        n.style.transition = `transform 0.15s ease-in ${i}s, opacity 0.1s ease-in ${i + 0.05}s`;
        n.style.transform = `rotate${shuffleAxis}(90deg) scale(0.9)`;
        n.style.opacity = "0";
      });
      setTimeout(() => {
        if (_animToken !== appState._albumShuffleAnimToken) {
          _finishAlbumShuffleLayout();
          return;
        }
        try {
          renderGrid();
        } catch (err) {
          console.warn(
            "[Switchblade] animated shuffle renderGrid",
            appState.currentMode,
            err,
          );
          recoverSwitchbladePresentation("animated-shuffle-render");
          _finishAlbumShuffleLayout();
          return;
        }
        if (_animToken !== appState._albumShuffleAnimToken) {
          _finishAlbumShuffleLayout();
          return;
        }
        let n = document.querySelectorAll("#grid-container .box");
        let i = 0;
        n.forEach((r) => {
          r.style.transition = "none";
          r.style.transform = `rotate${shuffleAxis}(-90deg) scale(0.9)`;
          r.style.opacity = "0";
          r.offsetHeight;
          let f = Math.random() * 0.15;
          if (f > i) i = f;
          r.style.transition = `transform 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${f}s, opacity 0.1s ease-out ${f}s`;
          r.style.transform = `rotate${shuffleAxis}(0deg) scale(1)`;
          r.style.opacity = "1";
        });
        setTimeout(() => {
          if (_animToken !== appState._albumShuffleAnimToken) {
            _finishAlbumShuffleLayout();
            return;
          }
          document.querySelectorAll("#grid-container .box").forEach((r) => {
            r.style.transition = "";
            r.style.transform = "";
            r.style.opacity = "";
          });
          _finishAlbumShuffleLayout();
          if (isSportCompositeTheme(appState.currentMode)) {
            scheduleFitFootballNationNames(t);
          }
        }, i * 1e3 + 300);
      }, s * 1e3 + 200);
    }
    window.performShuffle = performShuffle;
    window.CAMERA_GRID_REVISION = CAMERA_GRID_REVISION;
    let _themeSwipeAnimId = 0;
    function uo(t) {
      if (appState.operationalMode === "tilt") resetTiltForThemeChange("theme-swipe");
      const animId = ++_themeSwipeAnimId;
      let o = document.getElementById("grid-container");
      const finishSwipePresentation = () => {
        if (animId !== _themeSwipeAnimId) return;
        if (o) clearGridSwipeTransitionStyles();
      };
      const afterThemeStep = () => {
        if (animId !== _themeSwipeAnimId) return;
        finishSwipePresentation();
        if (appState.operationalMode !== "tilt" && o && !gridHasRenderableTiles()) {
          recoverSwitchbladePresentation("theme-swipe-empty");
          if (
            !revertToLastRenderableTheme("theme-swipe-empty") &&
            !gridHasRenderableTiles()
          ) {
            renderGrid();
          }
        }
        if (appState.operationalMode === "tilt") {
          scheduleVerifyTiltSwipePresentation();
        }
      };
      const runThemeStep = () => {
        try {
          St();
        } catch (err) {
          console.warn("[Switchblade] theme swipe St()", err);
          try {
            renderGrid();
          } catch (err2) {
            console.warn("[Switchblade] theme swipe renderGrid()", err2);
            recoverSwitchbladePresentation("theme-swipe-fail");
            if (appState.operationalMode === "tilt") {
              afterThemeStep();
              return;
            }
            appState.operationalMode = "full";
            Storage.setItem("fp_operational_mode", "full");
            let opSel = document.getElementById("op-mode-select");
            if (opSel) opSel.value = "full";
            renderGrid();
          }
        }
      };
      const tiltInstantSwipe = appState.operationalMode === "tilt";
      if (!o || !appState.isAnimationEnabled || tiltInstantSwipe) {
        runThemeStep();
        afterThemeStep();
        return;
      }
      o.style.transition = "transform 0.15s ease-out, opacity 0.15s ease-out";
      o.style.transform =
        t === "left" ? "translateX(-40px)" : "translateX(40px)";
      o.style.opacity = "0";
      setTimeout(() => {
        if (animId !== _themeSwipeAnimId) return;
        try {
          runThemeStep();
        } finally {
          if (o && animId === _themeSwipeAnimId) {
            o.style.transition = "none";
            o.style.transform =
              t === "left" ? "translateX(40px)" : "translateX(-40px)";
            o.offsetHeight;
            o.style.transition =
              "transform 0.15s ease-out, opacity 0.15s ease-out";
            o.style.transform = "translateX(0)";
            o.style.opacity = "1";
          }
          afterThemeStep();
        }
      }, 150);
    }
    function resetShakeShuffleDetectionState() {
      appState._shakeLastMagnitude = 0;
      appState._shakeLastTimestamp = 0;
      appState._shakeHitCount = 0;
      appState._shakeFirstHitAt = 0;
      appState._shakeCooldownUntil = 0;
    }
    function initializeShakeShuffleMotionListener() {
      if (appState._shakeMotionListenerBound) return;
      if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) return;
      window.addEventListener(
        "devicemotion",
        (event) => {
          if (!appState.isShakeShuffleEnabled) return;
          if (appState.isMnemojicGuestMode) return;
          if (appState.operationalMode === "jngl") return;
          if (document.visibilityState === "hidden") return;
          let now = Date.now();
          if (now < (appState._shakeCooldownUntil || 0)) return;
          let accel = event.accelerationIncludingGravity || event.acceleration;
          if (!accel) return;
          let x = Number(accel.x) || 0;
          let y = Number(accel.y) || 0;
          let z = Number(accel.z) || 0;
          let magnitude = Math.sqrt(x * x + y * y + z * z);
          let delta = Math.abs(magnitude - (appState._shakeLastMagnitude || 0));
          appState._shakeLastMagnitude = magnitude;
          if (delta < 12.8) return;
          if (now - (appState._shakeLastTimestamp || 0) < 130) return;
          appState._shakeLastTimestamp = now;
          if (
            !appState._shakeHitCount ||
            now - (appState._shakeFirstHitAt || 0) > 1500
          ) {
            appState._shakeHitCount = 1;
            appState._shakeFirstHitAt = now;
            return;
          }
          appState._shakeHitCount += 1;
          if (appState._shakeHitCount < 2) return;
          appState._shakeHitCount = 0;
          appState._shakeFirstHitAt = 0;
          appState._shakeCooldownUntil = now + 950;
          J();
        },
        { passive: !0 },
      );
      appState._shakeMotionListenerBound = !0;
    }
    async function requestShakeShufflePermissionFromGesture(toggleEl) {
      if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) return !0;
      if (
        typeof DeviceMotionEvent.requestPermission === "function"
      ) {
        try {
          let result = await DeviceMotionEvent.requestPermission();
          if (result === "granted") return !0;
        } catch {
          /* fall through to deny */
        }
        toggleEl && (toggleEl.checked = !1);
        appState.isShakeShuffleEnabled = !1;
        resetShakeShuffleDetectionState();
        Storage.setItem("fp_shake_shuffle", "false");
        vibrate(100);
        return !1;
      }
      return !0;
    }
    function resetMemdeckModeState() {
      appState.memdeckCueMode = false;
      appState.memdeckCueStep = 0;
      appState.memdeckCuedValue = null;
      appState.memdeckCuedCard = null;
      appState.memdeckCueDisplayCard = null;
      appState.memdeckStackOffset = 0;
      appState.IRLtopcard = null;
      appState.memdeckCard = null;
      appState.memdeckNum = null;
      appState.memdeckForcePrimed = false;
      appState.memdeckPendingArmModule = null;
      appState.memdeckPendingDisplayValue = null;
      appState.memdeckPostForceResetPending = false;
      appState.memdeckHasFreshCapture = false;
      appState.memdeckFullStackMode = false;
      appState.memdeckFullStackStartIndex = 0;
      appState.memdeckShuffleTapCount = 0;
      if (appState.memdeckShuffleTapTimer) {
        clearTimeout(appState.memdeckShuffleTapTimer);
        appState.memdeckShuffleTapTimer = null;
      }
      if (appState.MODULE_STATES.cards) {
        appState.MODULE_STATES.cards.forceValue = appState.MODULE_STATES.cards.defaultForce;
        appState.MODULE_STATES.cards.forceSeqIndex = -1;
        appState.MODULE_STATES.cards.forceSeqSig = null;
      }
      if (appState.MODULE_STATES.numbers) {
        appState.MODULE_STATES.numbers.forceValue = appState.MODULE_STATES.numbers.defaultForce;
        appState.MODULE_STATES.numbers.forceSeqIndex = -1;
        appState.MODULE_STATES.numbers.forceSeqSig = null;
      }
      cardsClearPendingRankPrime();
      document
        .querySelectorAll(".selected, .force-prime, .cue-selected, .cue-pending")
        .forEach((el) =>
          el.classList.remove("selected", "force-prime", "cue-selected", "cue-pending"),
        );
    }
    /**
     * Core Shuffle Button Handler.
     * Increments swipe tracks, triggers visual button animations, and runs the shuffle/render (renderGrid)
     * Also tracks fast taps to trigger the secret peek history view.
     */
    function J(t) {
      if (t && typeof t.preventDefault === "function") {
        t.preventDefault();
      }
      // Memdeck: quad-tap shuffle clears memdeck state and pair-force context.
      if (appState.operationalMode === "tilt") {
        closeTiltThemePicker();
        if (isTiltSessionActive()) stopTiltSession("shuffle");
        clearTiltTileLocks();
        clearTiltSelectionHighlight();
        appState.tiltSelectedIndex = -1;
        appState.tiltPrimed = true;
        vibrate([50, 50, 50]);
        performShuffle();
        refreshTiltUi();
        return;
      }
      if (appState.isMemdeckMode) {
        // First shuffle after a successful memdeck force resets cross-force state.
        if (appState.memdeckPostForceResetPending) {
          // If a new capture has already been made, preserve it so the freshly-started cycle
          // still forces on the first post-shuffle touch.
          if (!appState.memdeckHasFreshCapture) {
            appState.memdeckCard = null;
            appState.memdeckNum = null;
            appState.memdeckForcePrimed = false;
            appState.memdeckPendingArmModule = null;
            appState.memdeckPendingDisplayValue = null;
          }
          appState.memdeckPostForceResetPending = false;
        }
        // Memdeck force arming gate: arm only when Shuffle is pressed on the crossed-to module.
        if (
          appState.memdeckPendingArmModule &&
          appState.currentMode === appState.memdeckPendingArmModule
        ) {
          appState.memdeckForcePrimed = true;
          appState.memdeckPendingArmModule = null;
          appState.memdeckPendingDisplayValue = null;
        }
        appState.memdeckShuffleTapCount++;
        clearTimeout(appState.memdeckShuffleTapTimer);
        appState.memdeckShuffleTapTimer = setTimeout(() => {
          appState.memdeckShuffleTapCount = 0;
        }, 350);
        if (appState.memdeckShuffleTapCount === 4) {
          resetMemdeckModeState();
          appState.isForceMode = false;
          appState.forceHasBeenUsed = false;
          if (appState.swipeRevertData) appState.swipeRevertData.isForceMode = false;
          vibrate([100, 35, 100, 35, 100]);
          renderGrid();
          syncUIState();
          return;
        }
      }

      // User-list Full Stack: rotate start only; quad-tap is a no-op
      if (_isUserListFullStackEligible() && appState.userListFullStackMode) {
        appState.userListFullStackShuffleTapCount++;
        clearTimeout(appState.userListFullStackShuffleTapTimer);
        appState.userListFullStackShuffleTapTimer = setTimeout(() => {
          appState.userListFullStackShuffleTapCount = 0;
        }, 350);
        if (appState.userListFullStackShuffleTapCount === 4) {
          appState.userListFullStackShuffleTapCount = 0;
          return;
        }
        const stackLen = _getUserListFullStackItems().length;
        appState.userListFullStackStartIndex = Math.floor(Math.random() * stackLen);
        vibrate([50]);
        performShuffle();
        return;
      }

      // Full Stack Mode: randomize start index only
      if (appState.isMemdeckMode && appState.memdeckFullStackMode) {
        appState.memdeckFullStackStartIndex = Math.floor(Math.random() * 52);
        vibrate([50]);
        performShuffle();
        return;
      }
      if (appState.isMaxMode) {
        if (appState.maxPhase >= 3) {
          // Loop back to beginning
          appState.maxPhase = 1;
          appState.maxForceUsed = false;
          appState.maxAudioBuffer = null;
          if (appState.maxAudioPlaybackUrl) {
            try {
              URL.revokeObjectURL(appState.maxAudioPlaybackUrl);
            } catch {
              /* ignore stale object URL cleanup */
            }
          }
          appState.maxAudioPlaybackUrl = null;
          if (appState.maxAudioReversePlaybackUrl) {
            try {
              URL.revokeObjectURL(appState.maxAudioReversePlaybackUrl);
            } catch {
              /* ignore stale object URL cleanup */
            }
          }
          appState.maxAudioReversePlaybackUrl = null;
          appState.forceHasBeenUsed = false;
          appState.MODULE_STATES.science.forceValue = "Five-Pointed Star";
          appState.MODULE_STATES.science.defaultForce = "Five-Pointed Star";
          appState.MODULE_STATES.science.forceSeqIndex = -1;
          appState.MODULE_STATES.science.forceSeqSig = null;
          vibrate([50]);
          let gridEl = document.getElementById("grid-container");
          gridEl.style.transition = "transform 0.3s ease-out, opacity 0.3s ease-out";
          gridEl.style.transform = "translateX(-100%)";
          gridEl.style.opacity = "0";
          setTimeout(() => {
            renderGrid();
            syncUIState();
            gridEl.style.transition = "none";
            gridEl.style.transform = "translateX(100%)";
            gridEl.offsetHeight;
            gridEl.style.transition = "transform 0.3s ease-out, opacity 0.3s ease-out";
            gridEl.style.transform = "translateX(0)";
            gridEl.style.opacity = "1";
            setTimeout(() => {
              gridEl.style.transition = "";
              gridEl.style.transform = "";
              gridEl.style.opacity = "";
            }, 300);
          }, 300);
          return;
        }
        if (appState.maxForceUsed) {
          // Phase transition
          appState.maxPhase++;
          appState.maxForceUsed = false;
          appState.forceHasBeenUsed = false;
          let gridEl = document.getElementById("grid-container");
          gridEl.style.transition = "transform 0.3s ease-out, opacity 0.3s ease-out";
          gridEl.style.transform = "translateX(-100%)";
          gridEl.style.opacity = "0";
          setTimeout(() => {
            if (appState.maxPhase === 2) {
              // Phase 2: word grid
              appState.MODULE_STATES.science.forceValue = "Viscous";
            }
            renderGrid();
            syncUIState();
            gridEl.style.transition = "none";
            gridEl.style.transform = "translateX(100%)";
            gridEl.offsetHeight;
            gridEl.style.transition = "transform 0.3s ease-out, opacity 0.3s ease-out";
            gridEl.style.transform = "translateX(0)";
            gridEl.style.opacity = "1";
            setTimeout(() => {
              gridEl.style.transition = "";
              gridEl.style.transform = "";
              gridEl.style.opacity = "";
            }, 300);
          }, 300);
          vibrate([50]);
          return;
        }
        // Normal shuffle
        vibrate([50]);
        performShuffle();
        return;
      }
      if (appState.isDawsGuestMode) {
        if (appState.dawsSelectedItem) appState.dawsShuffleCount++;
        vibrate([50]);
        performShuffle();
        return;
      }
      if (appState.isMnemojicGuestMode) {
        // Mnemojic: shuffle means jump to a random start point in the fixed stack.
        // Avoid immediate repeats so it feels properly shuffled.
        const len = MNEMOJIC_STACK.length;
        const current = ((appState.mnemojicStartIndex % len) + len) % len;
        let next = current;
        for (let tries = 0; tries < 6 && next === current; tries++) {
          next = Math.floor(Math.random() * len);
        }
        appState.mnemojicStartIndex = next;
        vibrate([50]);
        performShuffle();
        return;
      }
      if (appState.isPateoManualMode || appState.isPateoAutoMode) {
        let o = document.querySelectorAll(".box:not(.flipped)");
        if (
          o.length > 1 &&
          o.length < document.querySelectorAll(".box").length
        )
          return;
      }
      if (appState.operationalMode === "psychic") {
        appState.psychicPhase === 0
          ? ((appState.psychicPhase = 1),
            (appState.psychicCorrectGuesses = 0),
            vibrate([50]),
            performShuffle())
          : appState.psychicPhase === 7 &&
          ((appState.psychicPhase = 0), (appState.psychicThought = 8), vibrate([50]), performShuffle());
        return;
      }
      if (appState.operationalMode === "force_random") {
        (appState.forceHasBeenUsed &&
          ((appState.MODULE_STATES[appState.currentMode].forceValue = N(appState.currentMode)),
            (appState.forceHasBeenUsed = !1)),
          (appState.forceAvailable = !0),
          vibrate([50, 50]),
          performShuffle());
        return;
      }
      if (appState.isMultiShuffleForceMode) {
        if (appState.msfState === 0) appState.msfState = 1;
        else if (appState.msfState === 2) {
          // Lock-in shuffle: performer-only, not counted toward spectator shuffles.
          appState.msfState = 3;
          appState.msfShuffles = 0;
        } else if (appState.msfState === 3) {
          appState.msfShuffles++;
          appState.msfShuffles === appState.msfTarget && (appState.msfState = 4);
        } else if (appState.msfState === 4) {
          ((appState.msfState = 0), (appState.msfTarget = 0), (appState.msfShuffles = 0));
          let o = appState.MODULE_STATES[appState.currentMode].defaultForce;
          o &&
            o.includes(",") &&
            (appState.MODULE_STATES[appState.currentMode].forceValue = N(
              appState.currentMode,
            ));
        }
        (vibrate([50]), performShuffle());
        return;
      }
      if (appState.operationalMode === "mnemonica" || appState.operationalMode === "mnemonica_plus") {
        (!appState.isForceMode &&
          appState.mnemonicaPendingTargetMode === appState.currentMode &&
          (j(),
            vibrate([50, 50, 50, 50]),
            (appState.mnemonicaPendingTargetMode = null)),
          performShuffle());
        return;
      }
      if (appState.operationalMode === "force_only") {
        if (appState.forceHasBeenUsed) {
          let o = appState.MODULE_STATES[appState.currentMode].defaultForce;
          o &&
            (appState.MODULE_STATES[appState.currentMode].forceValue = o.includes(",")
              ? N(appState.currentMode)
              : canonicalListForceValue(
                  appState.currentMode,
                  String(o).trim(),
                ));
          appState.forceHasBeenUsed = !1;
        }
        performShuffle();
        return;
      } else if (appState.operationalMode !== "full") {
        /* JNGL operational mode: shuffle streak / force-toggle matches full-mode behaviour */
        const jnglShuffleCountsStreak = appState.operationalMode === "jngl";
        if (jnglShuffleCountsStreak) {
          if (appState.isForceMode) {
            (appState.btnFastTapCount++,
              clearTimeout(appState.btnFastTapTimer),
              (appState.btnFastTapTimer = setTimeout(() => {
                appState.btnFastTapCount = 0;
              }, 350)),
              appState.btnFastTapCount === 4 &&
              ((appState.isForceMode = !1),
                vibrate([50, 50, 50, 50]),
                (appState.btnFastTapCount = 0)));
          } else {
            (appState.consecutiveShuffleCount++,
              appState.consecutiveShuffleCount === appState.shuffleTriggerCount &&
              (j(),
                vibrate([50, 50, 50, 50]),
                (appState.consecutiveShuffleCount = 0)));
          }
        }
        performShuffle();
        return;
      }
      (isFullRangeFamilyMode() &&
        appState.forceHasBeenUsed &&
        ((appState.MODULE_STATES[appState.currentMode].forceValue = N(appState.currentMode)),
          (appState.forceHasBeenUsed = !1)),
        appState.isForceMode
          ? (appState.btnFastTapCount++,
            clearTimeout(appState.btnFastTapTimer),
            (appState.btnFastTapTimer = setTimeout(() => {
              appState.btnFastTapCount = 0;
            }, 350)),
            appState.btnFastTapCount === 4 &&
            ((appState.isForceMode = !1),
              vibrate([50, 50, 50, 50]),
              (appState.btnFastTapCount = 0)))
          : (appState.consecutiveShuffleCount++,
            appState.consecutiveShuffleCount === appState.shuffleTriggerCount &&
            (j(),
              vibrate([50, 50, 50, 50]),
              (appState.consecutiveShuffleCount = 0))),
        performShuffle());
    }
    if (Y) {
      Y.addEventListener(
        "touchstart",
        () => {
          Y.classList.add("pressed");
          setTimeout(() => Y.classList.remove("pressed"), 150);
          armShuffleBtnSettingsTimer();
        },
        { passive: !0 },
      );
      Y.addEventListener(
        "touchend",
        (t) => {
          Y.classList.remove("pressed");
          clearShuffleBtnSettingsTimer();
          if (!_shuffleBtnOpenedSettings) J(t);
        },
        { passive: !1 },
      );
      Y.addEventListener(
        "touchcancel",
        () => {
          Y.classList.remove("pressed");
          clearShuffleBtnSettingsTimer();
          _shuffleBtnOpenedSettings = !1;
        },
        { passive: !0 },
      );
      Y.addEventListener("mousedown", (t) => {
        Y.classList.add("pressed");
        if ("ontouchstart" in window) return;
        armShuffleBtnSettingsTimer();
      });
      Y.addEventListener("mouseup", (t) => {
        Y.classList.remove("pressed");
        if ("ontouchstart" in window) return;
        clearShuffleBtnSettingsTimer();
        if (!_shuffleBtnOpenedSettings) J(t);
      });
      Y.addEventListener("mouseleave", () => {
        Y.classList.remove("pressed");
        if ("ontouchstart" in window) return;
        clearShuffleBtnSettingsTimer();
        _shuffleBtnOpenedSettings = !1;
      });
    }
    var jnglWordTick = document.getElementById("jngl-word-tick"),
      jnglWordCross = document.getElementById("jngl-word-cross");
    jnglWordTick &&
      jnglWordTick.addEventListener("click", (ev) => {
        (ev.preventDefault(), ev.stopPropagation());
        appState.currentMode === "jngl" &&
          appState.operationalMode === "jngl" &&
          appState.jnglPath &&
          appState.jnglPath.length > 0 &&
          (jnglCommitPathToPeekHistory({
            show100pt: !0,
            armTickCrossReveal: !0,
          }),
            vibrate([40, 40]));
      });
    jnglWordCross &&
      jnglWordCross.addEventListener("click", (ev) => {
        (ev.preventDefault(), ev.stopPropagation());
        appState.currentMode === "jngl" &&
          appState.operationalMode === "jngl" &&
          appState.jnglPath &&
          appState.jnglPath.length > 0 &&
          (jnglCommitPathToPeekHistory({
            show100pt: !1,
            armTickCrossReveal: !0,
          }),
            vibrate(25));
      });
    /**
     * Booktest uses touchend for normal taps so horizontal pans can switch PAGES/WORDS without
     * firing a tile. When a force is armed, the reveal must happen on initial contact (same as
     * other modules), not on finger lift.
     */
    function booktestForceRevealShouldFireOnPressDown() {
      return (
        appState.operationalMode === "booktest" &&
        (appState.isForceMode ||
          appState.booktestAutoForceArmed ||
          appState.booktestPendingCrossForceReveal ||
          appState.booktestForcePrimed)
      );
    }
    function po(t) {
      const NON_FORCE_TOUCH_DELAY_MS = 300;
      const TAP_DISTANCE_THRESHOLD_PX = 10;
      let o,
        s,
        n = !1,
        touchTimerId = null,
        touchCommitted = !1,
        touchMovedTooFar = !1,
        touchTrackingId = null;
      function clearPendingTouchSelection() {
        touchTimerId != null &&
          (clearTimeout(touchTimerId), (touchTimerId = null));
      }
      function trackedTouchFromEvent(i) {
        if (!i || !i.changedTouches || i.changedTouches.length === 0) return null;
        if (touchTrackingId == null) return i.changedTouches[0];
        return (
          Array.from(i.changedTouches).find((ch) => ch.identifier === touchTrackingId) ||
          null
        );
      }
      function markTouchMovedIfNeeded(x, y) {
        if (touchMovedTooFar) return;
        Math.sqrt(Math.pow(x - o, 2) + Math.pow(y - s, 2)) >= TAP_DISTANCE_THRESHOLD_PX &&
          ((touchMovedTooFar = !0), clearPendingTouchSelection());
      }
      function commitTouchSelection(i) {
        if (touchCommitted || touchMovedTooFar) return !1;
        if (
          appState.operationalMode === "booktest" &&
          appState.booktestHorizontalPan
        ) {
          i && i.preventDefault && i.preventDefault();
          clearPendingTouchSelection();
          return !1;
        }
        i && i.preventDefault && i.preventDefault();
        clearPendingTouchSelection();
        touchCommitted = !0;
        handleTileInteraction(t);
        return !0;
      }
      (t.addEventListener(
        "touchstart",
        (i) => {
          if (i.target.closest(".magnify-lens")) return;
          const firstTouch = i.touches && i.touches[0];
          if (!firstTouch) return;
          if (appState.operationalMode === "voxel") {
            appState._voxelOrientPermPromise = beginVoxelOrientationPermissionFromGesture();
          }
          const memdeckForceImmediateNow =
            appState.isMemdeckMode && appState.memdeckForcePrimed;
          const forceArmedNow =
            ht() &&
            (appState.operationalMode !== "booktest" ||
              booktestForceRevealShouldFireOnPressDown());
          const wavelengthImmediateNow =
            appState.operationalMode === "wavelength";
          ((o = firstTouch.clientX),
            (s = firstTouch.clientY),
            (n = !1),
            (touchCommitted = !1),
            (touchMovedTooFar = !1),
            clearPendingTouchSelection(),
            (touchTrackingId =
              i.changedTouches && i.changedTouches[0]
                ? i.changedTouches[0].identifier
                : firstTouch.identifier),
            (memdeckForceImmediateNow || forceArmedNow || wavelengthImmediateNow) &&
              !jnglChainInteractionActive()
              ? (i.preventDefault(),
                memdeckForceImmediateNow &&
                  typeof window.__sbMarkSkipNextGridTouchEnd === "function" &&
                  window.__sbMarkSkipNextGridTouchEnd(),
                handleTileInteraction(t),
                (n = !0),
                (touchCommitted = !0))
              : (touchTimerId = setTimeout(() => {
                  commitTouchSelection(null);
                }, NON_FORCE_TOUCH_DELAY_MS)));
        },
        { passive: !1 },
      ),
        t.addEventListener(
          "touchmove",
          (i) => {
            if (n || touchCommitted || touchMovedTooFar) return;
            const mv =
              touchTrackingId == null
                ? (i.touches && i.touches[0]) || null
                : Array.from(i.touches || []).find(
                    (ch) => ch.identifier === touchTrackingId,
                  ) || null;
            mv && markTouchMovedIfNeeded(mv.clientX, mv.clientY);
          },
          { passive: !0 },
        ),
        t.addEventListener(
          "touchend",
          (i) => {
            if (n || i.target.closest(".magnify-lens")) return;
            const ended = trackedTouchFromEvent(i);
            ended && markTouchMovedIfNeeded(ended.clientX, ended.clientY);
            touchMovedTooFar || commitTouchSelection(i);
            clearPendingTouchSelection();
            touchTrackingId = null;
          },
          { passive: !1 },
        ),
        t.addEventListener(
          "touchcancel",
          () => {
            clearPendingTouchSelection();
            touchTrackingId = null;
            touchMovedTooFar = !0;
            if (appState.operationalMode === "voxel") {
              appState._voxelOrientPermPromise = null;
            }
          },
          { passive: !0 },
        ),
        t.addEventListener("mousedown", (i) => {
          if (i.target.closest(".magnify-lens")) return;
          "ontouchstart" in window ||
            ((o = i.clientX),
              (s = i.clientY),
              (n = !1),
              ht() &&
                !jnglChainInteractionActive() &&
                (appState.operationalMode !== "booktest" ||
                  booktestForceRevealShouldFireOnPressDown()) &&
                (handleTileInteraction(t), (n = !0)));
        }),
        t.addEventListener("mouseup", (i) => {
          if ("ontouchstart" in window || n || i.target.closest(".magnify-lens")) return;
          Math.sqrt(
            Math.pow(i.clientX - o, 2) + Math.pow(i.clientY - s, 2),
          ) < TAP_DISTANCE_THRESHOLD_PX && handleTileInteraction(t);
        }));
    }
    var Ct = 0,
      Dt = 0,
      kt = 0,
      xt = 0,
      _gridSwipeStartClientY = null,
      _gridSwipeEndClientY = null,
      _wavelengthSuppressGestureForTouch = false,
      _gridSwipeTouchId = null,
      _gridTwoFingerStartCenter = null,
      _gridTwoFingerLastCenter = null,
      _gridHadMultiTouch = false,
      _wasMultiTouch = false,
      _skipNextGridTouchEnd = false,
      It = document.getElementById("grid-container");
    if (typeof window !== "undefined") {
      window.__sbMarkSkipNextGridTouchEnd = function () {
        _skipNextGridTouchEnd = true;
      };
      window.__sbSkipNextGridTouchEnd = function () {
        if (!_skipNextGridTouchEnd) return false;
        _skipNextGridTouchEnd = false;
        return true;
      };
    }
    function _resetGridMultiGestureState() {
      _gridSwipeTouchId = null;
      _gridSwipeStartClientY = null;
      _gridSwipeEndClientY = null;
      _wavelengthSuppressGestureForTouch = false;
      _gridTwoFingerStartCenter = null;
      _gridTwoFingerLastCenter = null;
      _gridHadMultiTouch = false;
      _wasMultiTouch = false;
      appState.booktestHorizontalPan = false;
      if (typeof window !== "undefined") {
        window.__sbGridMultiGestureActive = false;
      }
    }
    if (typeof window !== "undefined" && window.__sbGridMultiGestureActive == null) {
      window.__sbGridMultiGestureActive = false;
    }
    function _touchCenterFromList(touchList) {
      if (!touchList || !touchList.length) return null;
      let sx = 0,
        sy = 0;
      for (let i = 0; i < touchList.length; i++) {
        sx += touchList[i].screenX;
        sy += touchList[i].screenY;
      }
      return { x: sx / touchList.length, y: sy / touchList.length };
    }
    function _isSwipeLike(points) {
      if (!points || points.length < 2) return false;
      const firstPoint = points[0];
      const lastPoint = points[points.length - 1];
      const dx = lastPoint.X - firstPoint.X;
      const dy = lastPoint.Y - firstPoint.Y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance <= 50) return false;
      let totalPathLength = 0;
      for (let i = 1; i < points.length; i++) {
        const px = points[i].X - points[i - 1].X;
        const py = points[i].Y - points[i - 1].Y;
        totalPathLength += Math.sqrt(px * px + py * py);
      }
      return totalPathLength > 0 && distance / totalPathLength > 0.6;
    }
    It.addEventListener(
      "touchstart",
      (t) => {
        if (window.zoomClick) {
          window.zoomClick = false;
          return;
        }
        
        _wasMultiTouch = t.touches.length >= 2;
        _gridHadMultiTouch = false;
        if (typeof window !== "undefined") window.__sbGridMultiGestureActive = false;
        appState.booktestHorizontalPan = false;
        _gridSwipeTouchId =
          t.changedTouches && t.changedTouches[0]
            ? t.changedTouches[0].identifier
            : null;
        _gridSwipeStartClientY =
          t.changedTouches && t.changedTouches[0]
            ? t.changedTouches[0].clientY
            : null;
        _gridSwipeEndClientY = null;
        _wavelengthSuppressGestureForTouch =
          appState.operationalMode === "wavelength" &&
          (t.touches.length >= 2 ||
            isWavelengthCenterBandClientY(_gridSwipeStartClientY));

        ((Ct = t.changedTouches[0].screenX),
          (kt = t.changedTouches[0].screenY));

        if (
          appState.isMemdeckMode ||
          appState.operationalMode === "booktest" ||
          appState.isPSMode ||
          _isEmojiMModeToggleActive() ||
          _isUserListFullStackGestureActive() ||
          _isWavelengthWModeToggleActive() ||
          _isTiltModeToggleActive() ||
          _isVoxelXModeToggleActive()
        ) {
          _gesturePoints = [new _Point(t.changedTouches[0].clientX, t.changedTouches[0].clientY)];
        }
      },
      { passive: !1 },
    );
    It.addEventListener("touchmove", (t) => {
      if (t.touches.length >= 2) _wasMultiTouch = true;
      if (
        appState.operationalMode === "wavelength" &&
        t.touches.length >= 2
      ) {
        _wavelengthSuppressGestureForTouch = true;
      }
      if (
        appState.operationalMode === "booktest" &&
        t.touches.length === 1
      ) {
        const mv = t.touches[0];
        const idOk =
          _gridSwipeTouchId == null ||
          mv.identifier === _gridSwipeTouchId;
        if (idOk) {
          const dx = Math.abs(mv.screenX - Ct);
          const dy = Math.abs(mv.screenY - kt);
          if (dx > 28 && dx > dy * 1.25) appState.booktestHorizontalPan = true;
        }
      }
      if (
        appState.isMemdeckMode ||
        appState.operationalMode === "booktest" ||
        appState.isPSMode ||
        _isEmojiMModeToggleActive() ||
        _isUserListFullStackGestureActive() ||
        _isWavelengthWModeToggleActive() ||
        _isTiltModeToggleActive() ||
        _isVoxelXModeToggleActive()
      ) {
        _gesturePoints.push(new _Point(t.changedTouches[0].clientX, t.changedTouches[0].clientY));
      }
    }, { passive: !1 });
    It.addEventListener(
      "touchend",
      (t) => {
        const trackedTouch = _gridSwipeTouchId == null
          ? (t.changedTouches && t.changedTouches[0]) || null
          : Array.from(t.changedTouches || []).find(
              (ch) => ch.identifier === _gridSwipeTouchId,
            ) || null;
        if (!trackedTouch) return;
        _gridSwipeTouchId = null;
        if (
          typeof window.__sbSkipNextGridTouchEnd === "function" &&
          window.__sbSkipNextGridTouchEnd()
        ) {
          return;
        }

        ((Dt = trackedTouch.screenX),
          (xt = trackedTouch.screenY));
        _gridSwipeEndClientY = trackedTouch.clientY;
        if (
          appState.operationalMode === "wavelength" &&
          isWavelengthCenterBandClientY(_gridSwipeEndClientY)
        ) {
          _wavelengthSuppressGestureForTouch = true;
        }

        if (
          appState.operationalMode === "wavelength" &&
          _wavelengthSuppressGestureForTouch
        ) {
          const wavelengthIsSwipe = _isSwipeLike(_gesturePoints);
          if (!wavelengthIsSwipe) {
            const wavelengthGesture = _RecognizeGesture(_gesturePoints);
            if (
              wavelengthGesture === "Z" &&
              _isWavelengthWModeToggleActive()
            ) {
              _toggleWavelengthFromGesture();
              _gesturePoints = [];
              _resetGridMultiGestureState();
              return;
            }
          }
          _gesturePoints = [];
          _resetGridMultiGestureState();
          return;
        }
        if (appState.isMemdeckMode && appState.memdeckForcePrimed) {
          _gesturePoints = [];
          _resetGridMultiGestureState();
          return;
        }

        if (
          appState.isMemdeckMode ||
          appState.operationalMode === "booktest" ||
          _isEmojiMModeToggleActive() ||
          _isUserListFullStackGestureActive() ||
          _isWavelengthWModeToggleActive() ||
          _isTiltModeToggleActive() ||
          _isVoxelXModeToggleActive()
        ) {
          // Swipes are handled by mo(); non-swipe gestures are routed below.
          const isSwipe = _isSwipeLike(_gesturePoints);
          if (isSwipe) {
            mo();
          } else {
            const gestureResult = _RecognizeGesture(_gesturePoints, {
              preferMOnTie:
                _isEmojiMModeToggleActive() &&
                _isWavelengthWModeToggleActive(),
            });
            if (appState.isPSMode && (gestureResult === "p" || gestureResult === "s")) {
              if (gestureResult === "p") {
                so();
              } else {
                pe();
              }
              _gesturePoints = [];
              _resetGridMultiGestureState();
              return;
            }
            if (
              (gestureResult === "v" || gestureResult === "carat") &&
              (appState.isMemdeckMode || appState.operationalMode === "booktest")
            ) {
              if (appState.operationalMode !== "booktest") {
                // Trigger Card Cuing Mode for memdeck v/carat gestures only.
                appState.currentMode = "cards";
                appState.currentModeIndex = appState.MODES_ORDER.indexOf("cards");
                Storage.setItem("fp_current_mode", "cards");
                Storage.setItem("fp_current_module", "cards");

                appState.isGestureCuingMode = true;
                appState.gestureCuingStep = 1;
                appState.gestureType = gestureResult; // Store "carat" or "v"
                appState.cuedValue = null;
                appState.cuedSuit = null;

                // Flash the shuffle button to indicate cue mode entry
                const shuffleBtn = document.getElementById("randomise-btn");
                if (shuffleBtn) {
                  shuffleBtn.classList.add("pressed");
                  setTimeout(() => shuffleBtn.classList.remove("pressed"), 150);
                }

                vibrate([50, 50, 50]); // Distinct feedback for mode entry
                renderGrid(); // Refresh UI to ensure we are in cards mode
              } else {
                mo();
              }
            } else if (gestureResult === "M" && appState.isMemdeckMode) {
              appState.memdeckFullStackMode = !appState.memdeckFullStackMode;
              if (appState.memdeckFullStackMode) {
                appState.memdeckFullStackStartIndex = Math.floor(Math.random() * 52);
              } else {
                appState.memdeckFullStackStartIndex = 0;
              }
              appState.memdeckShuffleTapCount = 0;
              if (appState.memdeckShuffleTapTimer) {
                clearTimeout(appState.memdeckShuffleTapTimer);
                appState.memdeckShuffleTapTimer = null;
              }
              renderGrid();
              syncUIState();
              vibrate(appState.memdeckFullStackMode ? [45, 45, 45] : [75, 35, 75]);
              _gesturePoints = [];
              _resetGridMultiGestureState();
              return;
            } else if (gestureResult === "M" && _isUserListFullStackGestureActive()) {
              appState.userListFullStackMode = !appState.userListFullStackMode;
              if (appState.userListFullStackMode) {
                const stackLen = _getUserListFullStackItems().length;
                appState.userListFullStackStartIndex = Math.floor(Math.random() * stackLen);
              } else {
                appState.userListFullStackStartIndex = 0;
              }
              appState.userListFullStackShuffleTapCount = 0;
              if (appState.userListFullStackShuffleTapTimer) {
                clearTimeout(appState.userListFullStackShuffleTapTimer);
                appState.userListFullStackShuffleTapTimer = null;
              }
              renderGrid();
              syncUIState();
              vibrate(appState.userListFullStackMode ? [45, 45, 45] : [75, 35, 75]);
              _gesturePoints = [];
              _resetGridMultiGestureState();
              return;
            } else if (gestureResult === "M" && _isEmojiMModeToggleActive()) {
              _toggleEmojiMnemojicFromGesture();
            } else if (gestureResult === "Z" && _isWavelengthWModeToggleActive()) {
              _toggleWavelengthFromGesture();
            } else if (
              gestureResult === "T" &&
              _isTiltModeToggleActive() &&
              _isPlausibleCapitalTGesture(_gesturePoints)
            ) {
              _toggleTiltFromGesture();
            } else if (gestureResult === "X" && _isVoxelXModeToggleActive()) {
              _toggleVoxelFromGesture();
            } else {
              // Circle and out-of-scope gestures are normal navigation.
              mo();
            }
          }
          _gesturePoints = [];
        } else {
          if (appState.isPSMode) {
            const isSwipe = _isSwipeLike(_gesturePoints);
            if (!isSwipe) {
              const psGesture = _RecognizeGesture(_gesturePoints);
              if (psGesture === "p") {
                so();
                _gesturePoints = [];
                _resetGridMultiGestureState();
                return;
              }
              if (psGesture === "s") {
                pe();
                _gesturePoints = [];
                _resetGridMultiGestureState();
                return;
              }
              if (psGesture === "X" && _isVoxelXModeToggleActive()) {
                _toggleVoxelFromGesture();
                _gesturePoints = [];
                _resetGridMultiGestureState();
                return;
              }
            }
            _gesturePoints = [];
          }
          mo();
        }
        _resetGridMultiGestureState();
      },
      { passive: !1 },
    );
    It.addEventListener(
      "touchcancel",
      () => {
        _resetGridMultiGestureState();
      },
      { passive: !1 },
    );
    window.addEventListener(
      "touchend",
      (e) => {
        if (!e.touches || e.touches.length === 0) {
          // Defer reset until the current touchend finishes bubbling through tile/grid handlers.
          setTimeout(() => {
            _resetGridMultiGestureState();
          }, 0);
        }
      },
      { passive: !0, capture: !0 },
    );
    window.addEventListener(
      "touchcancel",
      () => {
        setTimeout(() => {
          _resetGridMultiGestureState();
        }, 0);
      },
      { passive: !0, capture: !0 },
    );
    // #region agent log
    function _sbDbgTilt(hypothesisId, location, message, data) {
      const entry = {
        sessionId: "95e020",
        hypothesisId,
        location,
        message,
        data,
        timestamp: Date.now(),
      };
      try {
        if (typeof window !== "undefined") {
          if (!Array.isArray(window.__SB_TILT_DBG)) window.__SB_TILT_DBG = [];
          window.__SB_TILT_DBG.push(entry);
          if (window.__SB_TILT_DBG.length > 80) window.__SB_TILT_DBG.shift();
        }
        try {
          sessionStorage.setItem("sb_tilt_dbg_last", JSON.stringify(entry));
        } catch {
          /* ignore */
        }
      } catch {
        /* ignore */
      }
    }
    // #endregion

    function clearCameraOperationalChrome() {
      const bar = document.getElementById("camera-bottom-bar");
      const chrome = document.getElementById("camera-chrome");
      if (bar) bar.hidden = true;
      if (chrome) chrome.hidden = true;
      _cameraShutterBusy = !1;
      _cameraLiveUserArmed = !1;
      xSetCameraShutterDisabled(!1);
      xHideCameraFreezeFrame();
      if (document.body) {
        document.body.classList.remove(
          "camera--previewing",
          "camera--freeze",
          "camera-tiles-mode",
          "camera-mode-active",
        );
      }
      xStopGridCameraStream();
    }

    function canThemeBeSwipedTo(themeId) {
      if (isThemeHiddenFromSwipe(themeId)) return false;
      if (!isThemeEntitled(themeId)) return false;
      if (
        appState.operationalMode === "ultramem" &&
        isUltramemIncompatibleTheme(themeId)
      ) {
        return false;
      }
      if (isThemeTiltBlocked(themeId)) return false;
      return true;
    }
    /**
     * After a horizontal swipe updates {@link appState.currentMode}, skip any theme
     * that is not currently reachable (license-locked and/or Ultramem-blocked).
     * @param {"left" | "right"} swipeDir
     */
    function bumpSwipeTargetOffUnavailableThemes(swipeDir) {
      let order = appState.MODES_ORDER || [];
      let len = order.length;
      if (!len) return;
      let steps = 0;
      while (
        !canThemeBeSwipedTo(appState.currentMode) &&
        steps < len
      ) {
        if (swipeDir === "left") {
          appState.currentModeIndex = (appState.currentModeIndex + 1) % len;
        } else {
          appState.currentModeIndex =
            (appState.currentModeIndex - 1 + len) % len;
        }
        appState.currentMode = order[appState.currentModeIndex];
        steps++;
      }
      Storage.setItem("fp_current_mode", appState.currentMode);
      Storage.setItem("fp_current_module", appState.currentMode);
      let ms = document.getElementById("mode-select");
      ms && (ms.value = appState.currentMode);
      if (appState.operationalMode === "tilt" && steps > 0) {
        // #region agent log
        _sbDbgTilt("H-A", "app-main:bumpSwipeTarget", "skipped-unavailable", {
          steps,
          finalMode: appState.currentMode,
          swipeDir,
        });
        // #endregion
      }
    }
    function getWavelengthGridDimensions() {
      let data = appState.DATA[appState.currentMode] || {};
      let cols = data.gridCols || data.cols || 5;
      let rows = data.gridRows || data.rows || 6;
      if (
        appState.gridSizeModifier &&
        !appState.isPateoManualMode &&
        !appState.isPateoAutoMode &&
        !appState.isMnemojicGuestMode &&
        appState.operationalMode !== "psychic" &&
        appState.currentMode !== "camera"
      ) {
        cols += appState.gridSizeModifier;
        rows += appState.gridSizeModifier;
        if (cols < 1) cols = 1;
        if (rows < 1) rows = 1;
      }
      return {
        cols: Math.max(1, Number(cols) || 1),
        rows: Math.max(1, Number(rows) || 1),
      };
    }
    function isWavelengthCenterBandClientY(clientY) {
      if (appState.operationalMode !== "wavelength") return false;
      let grid = document.getElementById("grid-container");
      if (!grid) return false;
      let rect = grid.getBoundingClientRect();
      if (!rect || rect.height <= 0) return false;
      let y = Number(clientY);
      if (!Number.isFinite(y)) return false;
      if (y < rect.top || y > rect.bottom) return false;
      let rows = getWavelengthGridDimensions().rows;
      let rel = (y - rect.top) / Math.max(1, rect.height);
      let row = Math.floor(rel * rows);
      if (row < 0) row = 0;
      if (row >= rows) row = rows - 1;
      let centerStart = rows % 2 === 0 ? rows / 2 - 1 : Math.floor(rows / 2);
      let centerEnd = rows % 2 === 0 ? rows / 2 : centerStart;
      return row >= centerStart && row <= centerEnd;
    }

    /**
     * Swipe Detection Handler.
     * Prevents left/right swiping in locked guest modes (including Demian/MAX),
     * otherwise allows switching modes.
     */
    function mo() {
      if (window.zoomClick) {
        window.zoomClick = false;
        return;
      }
      let n = Dt - Ct,
        i = xt - kt;
      const isHorizontalSwipe = Math.abs(n) > Math.abs(i) * 1.25;
      if (
        appState.operationalMode === "wavelength" &&
        isHorizontalSwipe &&
        (isWavelengthCenterBandClientY(_gridSwipeStartClientY) ||
          isWavelengthCenterBandClientY(_gridSwipeEndClientY))
      ) {
        return;
      }
      if (
        (appState.isDawsGuestMode ||
          appState.isMaxMode ||
          appState.isWatsonGuestMode ||
          appState.isMnemojicGuestMode ||
          (appState.isMikeGuestMode &&
            !["tactical", "tactical_terrain"].includes(appState.currentMode))) &&
        Math.abs(n) > Math.abs(i) * 1.25
      )
        return;

      if (appState.operationalMode === "fmp") {
        if (Math.abs(n) > Math.abs(i) * 1.25 && Math.abs(n) > 50) {
          const swipeDirection = n < 0 ? "left" : "right";
          void loadFmpSession().then((v) => v.onFmpSwipe(swipeDirection));
          return;
        }
      }

      if (appState.operationalMode === "booktest") {
        if (Math.abs(n) > Math.abs(i) * 1.25 && Math.abs(n) > 50) {
          const current = appState.currentMode;
          const target =
            current === "booktest_pages"
              ? "booktest_words"
              : "booktest_pages";
          const swipeDirection = n < 0 ? "left" : "right";
          if (appState.booktestCrossTarget) {
            appState.booktestForcePrimed = true;
            j();
          }
          appState.currentMode = target;
          appState.currentModeIndex =
            appState.MODES_ORDER.indexOf(target);
          Storage.setItem("fp_current_mode", target);
          Storage.setItem("fp_current_module", target);
          vibrate(40);
          uo(swipeDirection);
          return;
        }
      }

      // MIKE guest mode: allow swipe between Tactical and Terrain only.
      if (appState.isMikeGuestMode) {
        if (Math.abs(n) > Math.abs(i) * 1.25 && Math.abs(n) > 50) {
          const current = appState.currentMode;
          const target = current === "tactical" ? "tactical_terrain" : "tactical";
          const swipeDirection = n < 0 ? "left" : "right";
          appState.currentMode = target;
          ensureModuleState(target);
          appState.currentModeIndex = appState.MODES_ORDER.indexOf(target);
          if (appState.currentModeIndex < 0) {
            // MIKE mode does not persist Terrain into MODES_ORDER; fallback index so St() is stable.
            appState.currentModeIndex = appState.MODES_ORDER.indexOf("tactical");
          }
          Storage.setItem("fp_current_mode", target);
          Storage.setItem("fp_current_module", target);
          let modeSel = document.getElementById("mode-select");
          if (modeSel) modeSel.value = target;
          vibrate(40);
          uo(swipeDirection);
          return;
        }
      }

      // MEMDECK (MD) NAVIGATION & FORCE PRIMING
      // In MD modes, only Card and Number modules are accessible.
      // Swiping between them only sets which module can arm on Shuffle.
      if (appState.isMemdeckMode) {
        if (Math.abs(n) > Math.abs(i) * 1.25 && Math.abs(n) > 50) { // Horizontal swipe detection
          const current = appState.currentMode;
          // Toggle between 'cards' and 'numbers'
          const target = (current === "cards") ? "numbers" : "cards";
          
          // Determine swipe direction for animation
          const swipeDirection = n < 0 ? "left" : "right";
          
          appState.currentMode = target;
          appState.currentModeIndex = appState.MODES_ORDER.indexOf(target);
          
          // Stage cross-module arming target; actual force arming occurs on Shuffle.
          if (appState.memdeckCard || appState.memdeckNum) {
            appState.memdeckForcePrimed = false;
            appState.memdeckPendingArmModule = target;
            appState.memdeckPendingDisplayValue =
              target === "cards"
                ? formatCardString(appState.memdeckCard || "")
                : String(appState.memdeckNum ?? "");
          }
          
          Storage.setItem("fp_current_mode", target);
          Storage.setItem("fp_current_module", target);
          
          vibrate(40);
          uo(swipeDirection); // Use animated transition like other modes
          return;
        }
      }

      let t = !1,
        o = null,
        s = !1;
      (Math.abs(n) > Math.abs(i) * 1.25
        ? n < -50 && !appState.isQuintaMode
          ? ((appState.currentModeIndex =
            (appState.currentModeIndex + 1) % appState.MODES_ORDER.length),
            (t = !0),
            (o = "left"),
            (appState.currentMode = appState.MODES_ORDER[appState.currentModeIndex]),
            Storage.setItem("fp_current_mode", appState.currentMode),
            Storage.setItem("fp_current_module", appState.currentMode))
          : n > 50 && !appState.isQuintaMode &&
          ((appState.currentModeIndex =
            (appState.currentModeIndex - 1 + appState.MODES_ORDER.length) %
            appState.MODES_ORDER.length),
            (t = !0),
            (o = "right"),
            (appState.currentMode = appState.MODES_ORDER[appState.currentModeIndex]),
            Storage.setItem("fp_current_mode", appState.currentMode),
            Storage.setItem("fp_current_module", appState.currentMode))
        : Math.abs(i) > Math.abs(n) * 1.25 && i > 50
          ? (s = "down")
          : Math.abs(i) > Math.abs(n) * 1.25 && i < -50 && (s = "up"),
        appState.isPSMode && (s = !1),
        t &&
        (appState.operationalMode === "tilt" &&
          // #region agent log
          _sbDbgTilt("H1", "app-main:mo", "tilt-swipe-start", {
            dir: o,
            toMode: appState.currentMode,
            toIndex: appState.currentModeIndex,
          }),
        // #endregion
        bumpSwipeTargetOffUnavailableThemes(o),
        appState.swipeRevertData &&
          (appState.swipeRevertData.modulesCopy
            ? Object.keys(appState.swipeRevertData.modulesCopy).forEach(
              (r) => {
                appState.MODULE_STATES[r] &&
                  ((appState.MODULE_STATES[r].lastPeek =
                    appState.swipeRevertData.modulesCopy[r].lastPeek),
                    (appState.MODULE_STATES[r].forceValue =
                      appState.swipeRevertData.modulesCopy[r].forceValue));
              },
            )
            : appState.swipeRevertData.mode &&
            appState.MODULE_STATES[appState.swipeRevertData.mode] &&
            ((appState.MODULE_STATES[appState.swipeRevertData.mode].lastPeek =
              appState.swipeRevertData.peek),
              (appState.MODULE_STATES[appState.swipeRevertData.mode].forceValue =
                appState.swipeRevertData.forceValue)),
            (appState.quintaState = appState.swipeRevertData.quintaState),
            appState.swipeRevertData.isForceMode !== void 0 &&
            ((appState.isForceMode = appState.swipeRevertData.isForceMode),
              (appState.consecutiveShuffleCount =
                appState.swipeRevertData.consecutiveShuffleCount))),
          uo(o)),
        !t && s === "down"
          ? so()
          : !t && s === "up" && (recoverSwitchbladePresentation("settings-swipe"), pe()),
        (appState.swipeRevertData = null));
    }
    function peekHistoryHasScrollableContent() {
      let t = document.getElementById("peek-history-list");
      if (!t) return !1;
      return t.scrollHeight > t.clientHeight + 1;
    }
    var ue = document.getElementById("peek-history-modal"),
      fe = 0,
      _peekTouchId = null,
      _peekMulti = false,
      _peekSwipeDisabledForScroll = !1;
    ue.addEventListener(
      "touchstart",
      (t) => {
        _peekSwipeDisabledForScroll = peekHistoryHasScrollableContent();
        fe = t.changedTouches[0].screenY;
        _peekTouchId =
          t.changedTouches && t.changedTouches[0]
            ? t.changedTouches[0].identifier
            : null;
        _peekMulti = t.touches.length >= 2;
      },
      { passive: !0 },
    );
    ue.addEventListener("touchmove", (t) => {
      if (t.touches.length >= 2) _peekMulti = true;
    }, { passive: !0 });
    ue.addEventListener(
      "touchend",
      (t) => {
        if (_peekSwipeDisabledForScroll) {
          _peekTouchId = null;
          return;
        }
        const ended =
          _peekTouchId == null
            ? (t.changedTouches && t.changedTouches[0]) || null
            : Array.from(t.changedTouches || []).find(
                (ch) => ch.identifier === _peekTouchId,
              ) || null;
        if (!ended) return;
        _peekTouchId = null;
        ended.screenY - fe > 50 && le();
      },
      { passive: !0 },
    );
    var Lt = document.getElementById("settings-modal"),
      Bt = 0,
      _settingsTouchId = null,
      _settingsMulti = false;
    Lt.addEventListener(
      "touchstart",
      (t) => {
        Bt = t.changedTouches[0].screenY;
        _settingsTouchId =
          t.changedTouches && t.changedTouches[0]
            ? t.changedTouches[0].identifier
            : null;
        _settingsMulti = t.touches.length >= 2;
      },
      { passive: !0 },
    );
    Lt.addEventListener("touchmove", (t) => {
      if (t.touches.length >= 2) _settingsMulti = true;
    }, { passive: !0 });
    Lt.addEventListener(
      "touchend",
      (t) => {
        const ended =
          _settingsTouchId == null
            ? (t.changedTouches && t.changedTouches[0]) || null
            : Array.from(t.changedTouches || []).find(
                (ch) => ch.identifier === _settingsTouchId,
              ) || null;
        if (!ended) return;
        _settingsTouchId = null;
        ended.screenY - Bt > 50 && Q();
      },
      { passive: !0 },
    );
    ue.addEventListener(
      "touchend",
      (t) => {
        if (_peekSwipeDisabledForScroll) {
          _peekTouchId = null;
          return;
        }
        const ended =
          _peekTouchId == null
            ? (t.changedTouches && t.changedTouches[0]) || null
            : Array.from(t.changedTouches || []).find(
                (ch) => ch.identifier === _peekTouchId,
              ) || null;
        if (!ended) return;
        _peekTouchId = null;
        ended.screenY - fe < -50 && le();
      },
      { passive: !0 },
    );
    ue.addEventListener(
      "touchcancel",
      () => {
        _peekTouchId = null;
        _peekMulti = false;
        _peekSwipeDisabledForScroll = !1;
      },
      { passive: !0 },
    );
    Lt.addEventListener(
      "touchcancel",
      () => {
        _settingsTouchId = null;
        _settingsMulti = false;
      },
      { passive: !0 },
    );
    function St() {
      resetUserListFullStackMode();
      (
        appState.isMikeGuestMode && appState.currentMode === "tactical_terrain"
          ? (appState.currentMode = "tactical_terrain")
          : (appState.currentMode = appState.MODES_ORDER[appState.currentModeIndex]),
        !isThemeEntitled(appState.currentMode) &&
          ((appState.currentMode =
            appState.MODES_ORDER.find((m) => canThemeBeSwipedTo(m)) || "cards"),
          (appState.currentModeIndex = Math.max(
            0,
            appState.MODES_ORDER.indexOf(appState.currentMode),
          ))),
        ensureModuleState(appState.currentMode),
        ensureTiltUserThemeSafeView(),
        (appState.isMnemonicaMode || appState.isMnemonicaPlusMode || (window.MEMDECK && window.MEMDECK.isMemdeckMode(appState.operationalMode)) || appState.operationalMode === "booktest") ||
        ((appState.isForceMode = !1), (appState.consecutiveShuffleCount = 0)),
        invalidateUltramemSwapAnimation(),
        (appState.ultramemGrid = null),
        (appState.ultramemSwappedIndices = []),
        (appState.pendingCardValue = null),
        (appState.tileTapCount = 0),
        (appState.lastTappedTileKey = null),
        (appState.prevTopIndices = []),
        (appState.prevBottomIndices = []),
        appState.operationalMode === "psychic" &&
        ((appState.psychicPhase = 0),
          (appState.psychicThought = 8),
          (appState.psychicCorrectGuesses = 0)),
        appState.isMultiShuffleForceMode &&
        ((appState.msfState = 0), (appState.msfTarget = 0), (appState.msfShuffles = 0)),
        Storage.setItem("fp_current_mode", appState.currentMode));
      if (appState.currentMode !== "camera") {
        clearCameraOperationalChrome();
      }
      renderGrid();
      if (appState.currentMode === "camera") {
        xArmCameraLivePreviewIfEligible();
      }
      if (appState.operationalMode !== "tilt" && !gridHasRenderableTiles()) {
        recoverSwitchbladePresentation("theme-st-empty");
        if (
          !revertToLastRenderableTheme("theme-st-empty") &&
          !gridHasRenderableTiles()
        ) {
          const fallback =
            appState.MODES_ORDER.find((m) => canThemeBeSwipedTo(m)) || "cards";
          appState.currentMode = fallback;
          appState.currentModeIndex = Math.max(
            0,
            appState.MODES_ORDER.indexOf(fallback),
          );
          Storage.setItem("fp_current_mode", fallback);
          Storage.setItem("fp_current_module", fallback);
          ensureModuleState(fallback);
          renderGrid();
        }
      }
    }
    function pe() {
      let t = document.getElementById("settings-modal");
      ((t.style.display = "flex"),
        appState.isAnimationEnabled &&
        ((t.style.transition =
          "transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.2s"),
          (t.style.transform = "translateY(100vh)"),
          (t.style.opacity = "0"),
          t.offsetHeight,
          (t.style.transform = "translateY(0)"),
          (t.style.opacity = "1"),
          setTimeout(() => {
            t.style.transition = "";
          }, 200)),
        ensureModuleState(appState.currentMode),
        (appState.peekSystem = normalizePeekSystem(appState.peekSystem)),
        (document.getElementById("peek-system-select").value =
          appState.peekSystem),
        (document.getElementById("peek-shuffle-limit-select") &&
          (document.getElementById("peek-shuffle-limit-select").value =
            normalizePeekShuffleLimit(appState.peekShuffleLimit))),
        (document.getElementById("quinta-set-size-select") &&
          (document.getElementById("quinta-set-size-select").value =
            String(appState.quintaSetSize || 5))),
        (document.getElementById("stealth-force-toggle").checked =
          appState.isStealthForce),
        (document.getElementById("vibrate-toggle").checked =
          appState.isVibrationEnabled),
        (document.getElementById("animation-toggle").checked =
          appState.isAnimationEnabled),
        (document.getElementById("trigger-count").value =
          appState.shuffleTriggerCount));
      document.getElementById("ps-mode-toggle").checked =
        appState.isPSMode;
      let shakeToggle = document.getElementById("shake-shuffle-toggle");
      shakeToggle && (shakeToggle.checked = appState.isShakeShuffleEnabled);
      rebuildHiddenModeSelect();
      let s = Storage.getItem("fp_text_size") || "1.8vh";
      const textSizeSelect = document.getElementById("text-size-select");
      if (textSizeSelect) textSizeSelect.value = s;

      K();
    }
    function ho() {
      if (
        appState.isMnemonicaMode ||
        appState.isMnemonicaPlusMode ||
        appState.isMemdeckMode ||
        appState.operationalMode === "booktest" ||
        appState.operationalMode === "jngl" ||
        appState.operationalMode === "fmp" ||
        appState.isQuintaMode ||
        appState.isDawsGuestMode ||
        appState.isWatsonGuestMode ||
        appState.isMikeGuestMode ||
        appState.isMnemojicGuestMode ||
        appState.isMaxMode
      ) {
        alert("Não é possível reordenar os temas enquanto este modo restringe a seleção");
        vibrate(70);
        return;
      }
      if (isStackOnlyModesOrder(appState.MODES_ORDER)) {
        restoreFullModesOrderFromStorage();
      }
      ((document.getElementById("customization-modal").style.display =
        "none"),
        (document.getElementById("reorder-modal").style.display = "flex"),
        So());
    }
    function go() {
      ((document.getElementById("reorder-modal").style.display = "none"),
        (document.getElementById("customization-modal").style.display =
          "flex"),
        Storage.setItem(
          "fp_modes_order",
          JSON.stringify(appState.MODES_ORDER),
        ),
        saveHiddenThemesToStorage());
    }
    function yo(t) {
      if (!appState.customEditorOrigin) appState.customEditorOrigin = "functions";
      appState.editingUserMode = t;
      if (appState.customEditorOrigin === "theme-selector") {
        document.getElementById("module-selector-modal").style.display = "none";
      } else {
        document.getElementById("customization-modal").style.display = "none";
      }
      document.getElementById("custom-modal").style.display = "flex";
      document.getElementById("user-module-name").value = appState.USER_NAMES[t];
      document.getElementById("user-list-input").value = appState.DATA[t].items.map(value => itemPt(t,value)).join("\n");
      document.getElementById("custom-modal-title").innerText = "EDITAR " + (appState.USER_NAMES[t] || themePt(t)).toUpperCase();
    }
    function Rt() {
      document.getElementById("custom-modal").style.display = "none";
      if (appState.customEditorOrigin === "theme-selector") {
        document.getElementById("module-selector-modal").style.display = "flex";
        zt();
      } else {
        document.getElementById("customization-modal").style.display = "flex";
      }
      appState.customEditorOrigin = null;
    }
    function Mo() {
      let t =
        document.getElementById("user-module-name").value.trim() ||
        "Usuário " + appState.editingUserMode.slice(-1);
      ((appState.USER_NAMES[appState.editingUserMode] = t),
        Storage.setItem(
          "fp_user_names",
          JSON.stringify(appState.USER_NAMES),
        ));
      let s = document
        .getElementById("user-list-input")
        .value.split(
          `
`,
        )
        .map((n) => n.trim())
        .filter((n) => n.length > 0);
      (s.length < 1 && (s = ["Opção 1", "Opção 2", "Opção 3"]),
        appState.DATA[appState.editingUserMode] &&
        (appState.DATA[appState.editingUserMode].items = s),
        (appState.MODULE_STATES[appState.editingUserMode].defaultForce = s[0]),
        (appState.MODULE_STATES[appState.editingUserMode].forceSeqIndex = -1),
        (appState.MODULE_STATES[appState.editingUserMode].forceSeqSig = null),
        (appState.MODULE_STATES[appState.editingUserMode].forceValue = s[0]),
        Storage.setItem(
          `fp_${appState.editingUserMode}_list`,
          JSON.stringify(s),
        ));
      const fromSelector = appState.customEditorOrigin === "theme-selector";
      Rt();
      if (!fromSelector) pe();
    }
    function So() {
      let t = document.getElementById("mode-reorder-list");
      t.innerHTML = "";
      appState.MODES_ORDER.forEach((o, s) => {
        let n = document.createElement("div");
        n.className = "reorder-item";
        if (isUserHiddenTheme(o)) n.classList.add("reorder-item-hidden");
        n.draggable = !0;
        n.dataset.id = o; // Use ID instead of index
        let i = ["user1", "user2", "user3", "user_photos", "camera"].includes(o)
          ? appState.USER_NAMES[o] || o
          : o === "jngl"
            ? "JNGL"
            : themePt(o);
        let hideButtonLabel = isUserHiddenTheme(o) ? "MOSTRAR" : "OCULTAR";
        n.innerHTML = `<div style="display:flex; align-items:center;" class="drag-trigger"><span class="reorder-handle">\u2630</span><span>${i}</span></div><div class="reorder-controls"><button type="button" onclick="moveMode(${s}, -1)">\u2191</button><button type="button" onclick="moveMode(${s}, 1)">\u2193</button><button type="button" class="reorder-hide-btn ${isUserHiddenTheme(o) ? "reorder-hide-btn-active" : ""}" onclick="toggleModeHidden('${o}')">${hideButtonLabel}</button></div>`;

        const syncOrder = () => {
          let r = Array.from(t.querySelectorAll(".reorder-item")).map(
            (f) => f.dataset.id,
          );
          // De-duplicate and ensure all are valid
          r = [...new Set(r)].filter(
            (f) =>
              AppConstants.DEFAULT_ORDER.includes(f) ||
              ["user1", "user2", "user3", "user_photos", "camera"].includes(f),
          );
          appState.MODES_ORDER = r;
          Storage.setItem(
            "fp_modes_order",
            JSON.stringify(appState.MODES_ORDER),
          );
          appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode);
        };

        n.addEventListener("dragstart", () =>
          n.classList.add("dragging"),
        );
        n.addEventListener("dragend", () => {
          n.classList.remove("dragging");
          syncOrder();
        });

        n.addEventListener("dragover", (r) => {
          r.preventDefault();
          let f = t.querySelector(".dragging"),
            a = Array.from(
              t.querySelectorAll(".reorder-item:not(.dragging)"),
            ),
            u = a.find(
              (h) =>
                r.clientY <=
                h.getBoundingClientRect().top +
                h.getBoundingClientRect().height / 2,
            );
          t.insertBefore(f, u);
        });

        // Improved Touch Support: Only drag on handle area
        const handle = n.querySelector(".drag-trigger");
        const controls = n.querySelector(".reorder-controls");
        if (controls) {
          controls.addEventListener("mousedown", (r) => {
            r.stopPropagation();
          });
          controls.addEventListener("touchstart", (r) => {
            r.stopPropagation();
          });
          controls.querySelectorAll("button").forEach((btn) => {
            btn.addEventListener("dragstart", (r) => {
              r.preventDefault();
            });
            btn.addEventListener("click", (r) => {
              r.stopPropagation();
            });
          });
        }
        handle.addEventListener(
          "touchstart",
          (r) => {
            n.classList.add("dragging");
            n.touchDragging = true;
          },
          { passive: false },
        );

        handle.addEventListener(
          "touchmove",
          (r) => {
            if (n.touchDragging) {
              r.preventDefault(); // Block scrolling only if dragging from handle
              let f = r.touches[0].clientY,
                a = document.elementFromPoint(r.touches[0].clientX, f);

              // Auto-scroll logic
              let rect = t.getBoundingClientRect();
              if (f < rect.top + 50) {
                t.scrollTop -= 10;
              } else if (f > rect.bottom - 50) {
                t.scrollTop += 10;
              }

              if (a) {
                let u = a.closest(".reorder-item");
                if (u && u !== n) {
                  let h = u.getBoundingClientRect();
                  f < h.top + h.height / 2
                    ? t.insertBefore(n, u)
                    : t.insertBefore(n, u.nextSibling);
                }
              }
            }
          },
          { passive: false },
        );

        handle.addEventListener(
          "touchend",
          () => {
            if (n.touchDragging) {
              n.classList.remove("dragging");
              n.touchDragging = false;
              syncOrder();
              So(); // Re-render to update onclick indices
            }
          },
          { passive: false },
        );

        t.appendChild(n);
      });
    }
    /**
     * Handles rearranging the order of mode modules in the settings.
     * Persists the new order in localStorage.
     */
    function moveMode(t, o) {
      let s = appState.MODES_ORDER,
        n = t + o;
      if (n >= 0 && n < s.length) {
        let i = s.splice(t, 1)[0];
        (s.splice(n, 0, i),
          So(),
          Storage.setItem(
            "fp_modes_order",
            JSON.stringify(appState.MODES_ORDER),
          ),
          (appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode)));
      }
    }

    var booktestEditDraft = null;

    function renderBooktestEditorForm() {
      let state = booktestEditDraft;
      if (!state) return;
      let tabs = document.getElementById("booktest-editor-tabs");
      let nameEl = document.getElementById("booktest-editor-book-name");
      let rowsEl = document.getElementById("booktest-editor-rows");
      if (!tabs || !nameEl || !rowsEl) return;
      tabs.replaceChildren();
      state.books.forEach((book) => {
        let wrap = document.createElement("div");
        wrap.className = "booktest-tab-wrap";
        let b = document.createElement("button");
        b.type = "button";
        b.className = "booktest-tab";
        if (book.id === state.activeBookId) b.classList.add("booktest-tab-active");
        b.textContent = (book.name || book.id).slice(0, 18);
        b.onclick = () => {
          booktestEditDraft.activeBookId = book.id;
          renderBooktestEditorForm();
        };
        wrap.appendChild(b);
        if (state.books.length > 1) {
          let del = document.createElement("button");
          del.type = "button";
          del.className = "booktest-tab-delete";
          del.setAttribute("aria-label", "Excluir livro");
          del.title = "Excluir livro";
          del.textContent = "\u2715";
          del.onclick = (ev) => {
            ev.stopPropagation();
            ev.preventDefault();
            if (
              !confirm(
                "Deseja mesmo excluir este livro?",
              )
            )
              return;
            booktestEditorDeleteBookById(book.id);
          };
          wrap.appendChild(del);
        }
        tabs.appendChild(wrap);
      });
      let active =
        state.books.find((x) => x.id === state.activeBookId) ||
        state.books[0];
      nameEl.value = active.name;
      nameEl.oninput = () => {
        active.name = nameEl.value;
        let tabA = tabs.querySelector(".booktest-tab-active");
        if (tabA) tabA.textContent = nameEl.value.slice(0, 18) || active.id;
      };
      rowsEl.replaceChildren();
      active.entries.forEach((entry, idx) => {
        entry.autoForce = !!(
          entry.autoForce ||
          (entry.forcePage && entry.forceWord)
        );
        let row = document.createElement("div");
        row.className = "booktest-entry-row";
        let p = document.createElement("input");
        p.type = "text";
        p.className = "booktest-entry-page";
        p.placeholder = "Página";
        p.value = entry.page;
        p.oninput = () => {
          active.entries[idx].page = p.value;
        };
        let w = document.createElement("input");
        w.type = "text";
        w.className = "booktest-entry-word";
        w.placeholder = "Palavra";
        w.value = entry.word;
        w.oninput = () => {
          active.entries[idx].word = w.value;
        };
        let labF = document.createElement("label");
        labF.className = "booktest-entry-force";
        labF.title =
          "Forçar esta página e palavra juntas após quatro embaralhamentos seguidos";
        let cbF = document.createElement("input");
        cbF.type = "checkbox";
        cbF.checked = entry.autoForce;
        cbF.onchange = () => {
          active.entries[idx].autoForce = cbF.checked;
          if (cbF.checked) {
            active.entries.forEach((en, j) => {
              if (j !== idx) en.autoForce = false;
            });
          }
          renderBooktestEditorForm();
        };
        labF.appendChild(cbF);
        labF.appendChild(document.createTextNode(" Automático"));
        let rm = document.createElement("button");
        rm.type = "button";
        rm.className = "booktest-entry-remove";
        rm.setAttribute("aria-label", "Remover linha");
        rm.textContent = "\u2715";
        rm.onclick = () => {
          active.entries.splice(idx, 1);
          if (active.entries.length === 0)
            active.entries.push({
              page: "",
              word: "",
              autoForce: false,
            });
          renderBooktestEditorForm();
        };
        row.appendChild(p);
        row.appendChild(w);
        row.appendChild(labF);
        row.appendChild(rm);
        rowsEl.appendChild(row);
      });
    }

    function openBooktestEditor() {
      booktestEditDraft = JSON.parse(
        JSON.stringify(loadBooktestStateFromStorage()),
      );
      renderBooktestEditorForm();
      ae("booktest-editor-modal");
    }

    function closeBooktestEditor() {
      booktestEditDraft = null;
      ae("mode-selector-modal");
      jt();
    }

    function booktestEditorAddRow() {
      if (!booktestEditDraft) return;
      let active =
        booktestEditDraft.books.find(
          (b) => b.id === booktestEditDraft.activeBookId,
        ) || booktestEditDraft.books[0];
      active.entries.push({
        page: "",
        word: "",
        autoForce: false,
      });
      renderBooktestEditorForm();
    }

    function booktestEditorAddBook() {
      if (!booktestEditDraft || booktestEditDraft.books.length >= MAX_BOOKS)
        return;
      let id = "b" + Date.now();
      booktestEditDraft.books.push({
        id,
        name: "Livro " + (booktestEditDraft.books.length + 1),
        entries: [{ page: "", word: "", autoForce: false }],
      });
      booktestEditDraft.activeBookId = id;
      renderBooktestEditorForm();
    }

    function booktestEditorDeleteBookById(bookId) {
      if (!booktestEditDraft || booktestEditDraft.books.length <= 1) return;
      let idx = booktestEditDraft.books.findIndex((b) => b.id === bookId);
      if (idx < 0) return;
      booktestEditDraft.books.splice(idx, 1);
      if (booktestEditDraft.activeBookId === bookId)
        booktestEditDraft.activeBookId = booktestEditDraft.books[0].id;
      renderBooktestEditorForm();
    }

    function booktestEditorTriggerImport() {
      let inp = document.getElementById("booktest-import-file");
      if (inp) inp.click();
    }

    function booktestEditorOnImportFile(ev) {
      let input = ev.target;
      let f = input && input.files && input.files[0];
      if (input) input.value = "";
      if (!f || !booktestEditDraft) return;
      let reader = new FileReader();
      reader.onload = () => {
        let { entries, skippedInvalid, skippedDup } = parseBooktestImportFileText(
          String(reader.result || ""),
        );
        if (entries.length === 0) {
          alert(
            "Nenhuma linha válida. Informe a página, uma vírgula e a palavra (ex. 12, jardim). Só a primeira palavra após a vírgula será usada. Linhas iniciadas por # serão ignoradas",
          );
          return;
        }
        if (
          !confirm(
            "Substituir todas as linhas do livro atual por " +
              entries.length +
              " entrada" +
              (entries.length === 1 ? "" : "s") +
              " deste arquivo?",
          )
        )
          return;
        let active =
          booktestEditDraft.books.find(
            (b) => b.id === booktestEditDraft.activeBookId,
          ) || booktestEditDraft.books[0];
        active.entries = entries;
        renderBooktestEditorForm();
        if (skippedInvalid || skippedDup) {
          alert(
            "Importação concluída" +
              (skippedInvalid
                ? " Ignoradas " + skippedInvalid + " linha(s) inválida(s)"
                : "") +
              (skippedDup
                ? " Ignoradas " + skippedDup + " página(s) repetida(s), mantendo a primeira"
                : ""),
          );
        }
      };
      reader.onerror = () => {
        alert("Não foi possível ler o arquivo");
      };
      reader.readAsText(f);
    }

    function saveBooktestEditor() {
      if (!booktestEditDraft) return;
      for (let bi = 0; bi < booktestEditDraft.books.length; bi++) {
        let book = booktestEditDraft.books[bi];
        let seen = {};
        let autoForceRows = 0;
        for (let ei = 0; ei < book.entries.length; ei++) {
          let page = String(book.entries[ei].page ?? "").trim();
          let word = String(book.entries[ei].word ?? "").trim();
          let af = !!(
            book.entries[ei].autoForce ||
            (book.entries[ei].forcePage && book.entries[ei].forceWord)
          );
          if (!page && !word) {
            if (af) {
              alert(
                "Desative a forçagem automática nas linhas vazias ou preencha a página e a palavra" +
                  (book.name || book.id) +
                  '").',
              );
              return;
            }
            continue;
          }
          if (!page || !word) {
            alert(
              "Cada linha precisa de uma página e uma palavra (livro \"" +
                (book.name || book.id) +
                '").',
            );
            return;
          }
          if (af) autoForceRows++;
          if (seen[page]) {
            alert(
              "Página repetida \"" +
                page +
                " \" em \"" +
                (book.name || book.id) +
                '".',
            );
            return;
          }
          seen[page] = true;
        }
        if (autoForceRows > 1) {
          alert(
            "Só uma linha por livro pode ter forçagem automática (livro \"" +
              (book.name || book.id) +
              '").',
          );
          return;
        }
        book.entries = book.entries
          .map((e) => ({
            page: String(e.page ?? "").trim(),
            word: String(e.word ?? "").trim(),
            autoForce: !!(
              e.autoForce ||
              (e.forcePage && e.forceWord)
            ),
          }))
          .filter((e) => e.page && e.word);
        if (book.entries.length === 0) {
          alert(
            "O livro \"" +
              (book.name || book.id) +
              "\" precisa de pelo menos uma página com sua palavra",
          );
          return;
        }
      }
      saveBooktestStateToStorage(booktestEditDraft);
      applyBooktestBooksToAppState(appState, booktestEditDraft);
      appState.booktestShuffleStreak = 0;
      appState.booktestAutoForceArmed = false;
      appState.booktestPersistent11CueActive = false;
      appState.booktestPersistent11CuePrimed = false;
      appState.booktestPersistent11CueArmNextShuffle = false;
      appState.booktestPersistent11CueSlot = null;
      appState.booktestSynthetic11Enabled = false;
      appState.booktestSynthetic11TileIndex = -1;
      closeBooktestEditor();
      if (appState.operationalMode === "booktest") renderGrid();
    }

    function fillUserMemdeckStackInputs() {
      let container = document.getElementById("user-memdeck-inputs-grid");
      if (!container) return;
      container.replaceChildren();
      let cards = MEMDECK.getUserStack();
      for (let i = 0; i < 52; i++) {
        let pos = i + 1;
        let row = document.createElement("div");
        row.className = "user-memdeck-input-row";
        let lab = document.createElement("label");
        lab.className = "user-memdeck-pos-label";
        lab.htmlFor = "user-memdeck-card-" + pos;
        lab.textContent = String(pos);
        let inp = document.createElement("input");
        inp.type = "text";
        inp.id = "user-memdeck-card-" + pos;
        inp.className = "user-memdeck-card-input";
        inp.setAttribute("data-position", String(pos));
        inp.value = cards[i] || "";
        inp.spellcheck = false;
        inp.setAttribute("autocomplete", "off");
        inp.setAttribute("autocapitalize", "off");
        row.appendChild(lab);
        row.appendChild(inp);
        container.appendChild(row);
      }
    }

    function openUserMemdeckEditor() {
      fillUserMemdeckStackInputs();
      ae("user-memdeck-editor-modal");
    }

    function closeUserMemdeckEditor() {
      ae("mode-selector-modal");
      jt();
    }

    function saveUserMemdeckEditor() {
      let container = document.getElementById("user-memdeck-inputs-grid");
      if (!container) return;
      let inputs = container.querySelectorAll("input.user-memdeck-card-input");
      if (inputs.length !== 52) {
        alert("Erro no editor, feche e abra a edição novamente");
        return;
      }
      let order = Array.from(inputs).map((el) =>
        MEMDECK.standardizeCard(el.value.trim()),
      );
      if (order.some((c) => !c)) {
        alert("Preencha as 52 posições com cartas");
        return;
      }
      if (!MEMDECK.setUserStack(order)) {
        alert(
          "Use 52 cartas diferentes, com os naipes ♥ ♦ ♠ ♣ ou H/D/S/C (por exemplo, A♥ ou AH)",
        );
        return;
      }
      ae("mode-selector-modal");
      jt();
      if (appState.operationalMode === "memdeck_user") {
        renderGrid();
      }
    }

    var _userPhotosEditDraft = null;
    var _userPhotosEditThumbUrls = [];
    function _userPhotosGetEditingSet() {
      if (!_userPhotosEditDraft || !_userPhotosEditDraft.sets.length) return null;
      return (
        _userPhotosEditDraft.sets.find(
          (s) => s.id === _userPhotosEditDraft.editingSetId,
        ) || _userPhotosEditDraft.sets[0]
      );
    }
    function _revokeUserPhotosEditThumbs() {
      _userPhotosEditThumbUrls.forEach((u) => {
        if (u && String(u).startsWith("blob:")) {
          try {
            URL.revokeObjectURL(u);
          } catch { /* ignore */ }
        }
      });
      _userPhotosEditThumbUrls = [];
    }
    function _userPhotosSyncCaptionsFromDom() {
      let list = document.getElementById("user-photos-editor-list");
      let active = _userPhotosGetEditingSet();
      if (!list || !active) return;
      list.querySelectorAll(".user-photos-editor-title-input").forEach(
        (inp) => {
          let i = parseInt(inp.getAttribute("data-idx") || "0", 10);
          if (active.entries[i]) active.entries[i].title = inp.value;
        },
      );
    }
    function _userPhotosSyncAlbumInUseSelect() {
      let sel = document.getElementById("user-photos-album-in-use");
      if (!sel || !_userPhotosEditDraft) return;
      sel.replaceChildren();
      _userPhotosEditDraft.sets.forEach((set) => {
        let opt = document.createElement("option");
        opt.value = set.id;
        opt.textContent = set.name || set.id;
        sel.appendChild(opt);
      });
      if (
        _userPhotosEditDraft.sets.some(
          (s) => s.id === _userPhotosEditDraft.activeSetId,
        )
      ) {
        sel.value = _userPhotosEditDraft.activeSetId;
      } else if (_userPhotosEditDraft.sets.length) {
        sel.value = _userPhotosEditDraft.sets[0].id;
        _userPhotosEditDraft.activeSetId = _userPhotosEditDraft.sets[0].id;
      }
      sel.onchange = () => {
        _userPhotosEditDraft.activeSetId = sel.value;
      };
    }
    function _userPhotosRerenderPhotoList() {
      let list = document.getElementById("user-photos-editor-list");
      if (!list) return;
      _revokeUserPhotosEditThumbs();
      list.innerHTML = "";
      let active = _userPhotosGetEditingSet();
      if (!active) return;
      let entries = active.entries || [];
      entries.forEach((entry, idx) => {
        let url = URL.createObjectURL(
          new Blob([entry.imageBlob], {
            type: entry.mime || "image/jpeg",
          }),
        );
        _userPhotosEditThumbUrls.push(url);
        let row = document.createElement("div");
        row.className = "user-photos-editor-row";
        let safeTitle = String(entry.title)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/"/g, "&quot;");
        row.innerHTML =
          `<div class="user-photos-editor-thumb-wrap"><img class="user-photos-editor-thumb" src="${url}" alt="" /></div>` +
          `<input type="text" class="user-photos-editor-title-input" maxlength="100" data-idx="${idx}" value="${safeTitle}" />` +
          `<button type="button" class="user-photos-editor-remove" data-idx="${idx}" aria-label="Remover">✕</button>`;
        list.appendChild(row);
      });
      list.querySelectorAll(".user-photos-editor-remove").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          let i = parseInt(btn.getAttribute("data-idx") || "0", 10);
          if (!isNaN(i) && active.entries) {
            active.entries.splice(i, 1);
            _userPhotosRerenderPhotoList();
          }
        });
      });
    }
    function renderUserPhotosEditorForm() {
      let state = _userPhotosEditDraft;
      if (!state) return;
      let tabs = document.getElementById("user-photos-editor-tabs");
      let nameEl = document.getElementById("user-photos-album-name");
      if (!tabs || !nameEl) return;
      tabs.replaceChildren();
      state.sets.forEach((set) => {
        let wrap = document.createElement("div");
        wrap.className = "user-photos-album-tab-wrap";
        let b = document.createElement("button");
        b.type = "button";
        b.className = "user-photos-album-tab";
        if (set.id === state.editingSetId)
          b.classList.add("user-photos-album-tab-active");
        b.textContent = (set.name || set.id).slice(0, 18);
        b.onclick = () => {
          _userPhotosSyncCaptionsFromDom();
          state.editingSetId = set.id;
          renderUserPhotosEditorForm();
        };
        wrap.appendChild(b);
        if (state.sets.length > 1) {
          let del = document.createElement("button");
          del.type = "button";
          del.className = "user-photos-album-tab-delete";
          del.setAttribute("aria-label", "Excluir álbum");
          del.title = "Excluir álbum";
          del.textContent = "\u2715";
          del.onclick = (ev) => {
            ev.stopPropagation();
            ev.preventDefault();
            if (
              !confirm("Deseja mesmo excluir este álbum?")
            )
              return;
            userPhotosEditorDeleteAlbumById(set.id);
          };
          wrap.appendChild(del);
        }
        tabs.appendChild(wrap);
      });
      if (state.sets.length < MAX_ALBUMS) {
        let addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "user-photos-album-tab-add";
        addBtn.textContent = "+";
        addBtn.setAttribute("aria-label", "Adicionar álbum");
        addBtn.onclick = () => userPhotosEditorAddAlbum();
        tabs.appendChild(addBtn);
      }
      let editing = _userPhotosGetEditingSet();
      nameEl.value = editing ? editing.name : "";
      nameEl.oninput = () => {
        if (editing) {
          editing.name = nameEl.value;
          let tabA = tabs.querySelector(".user-photos-album-tab-active");
          if (tabA)
            tabA.textContent = nameEl.value.slice(0, 18) || editing.id;
          _userPhotosSyncAlbumInUseSelect();
        }
      };
      _userPhotosSyncAlbumInUseSelect();
      _userPhotosRerenderPhotoList();
    }
    function userPhotosEditorAddAlbum() {
      if (!_userPhotosEditDraft || _userPhotosEditDraft.sets.length >= MAX_ALBUMS)
        return;
      _userPhotosSyncCaptionsFromDom();
      let id = "s" + Date.now();
      _userPhotosEditDraft.sets.push({
        id,
        name: "Álbum " + (_userPhotosEditDraft.sets.length + 1),
        entries: [],
      });
      _userPhotosEditDraft.editingSetId = id;
      renderUserPhotosEditorForm();
    }
    function userPhotosEditorDeleteAlbumById(albumId) {
      if (!_userPhotosEditDraft || _userPhotosEditDraft.sets.length <= 1) return;
      _userPhotosSyncCaptionsFromDom();
      let idx = _userPhotosEditDraft.sets.findIndex((s) => s.id === albumId);
      if (idx < 0) return;
      _userPhotosEditDraft.sets.splice(idx, 1);
      if (_userPhotosEditDraft.activeSetId === albumId)
        _userPhotosEditDraft.activeSetId = _userPhotosEditDraft.sets[0].id;
      if (_userPhotosEditDraft.editingSetId === albumId)
        _userPhotosEditDraft.editingSetId = _userPhotosEditDraft.sets[0].id;
      renderUserPhotosEditorForm();
    }
    function openUserPhotosEditor() {
      if (!appState._userPhotosEditorReturn)
        appState._userPhotosEditorReturn = "module";
      (async function () {
        _revokeUserPhotosEditThumbs();
        _userPhotosEditDraft = null;
        let library = await getUserPhotosLibraryFromDb();
        _userPhotosEditDraft = {
          activeSetId: library.activeSetId,
          editingSetId: library.activeSetId,
          sets: library.sets.map((s) => ({
            id: s.id,
            name: s.name,
            entries: (s.entries || []).map((e) => ({
              id: e.id,
              title: e.title,
              imageBlob: e.imageBlob,
              mime: e.mime,
            })),
          })),
        };
        renderUserPhotosEditorForm();
        let tnm = document.getElementById("user-photos-theme-name");
        tnm &&
          (tnm.value =
            appState.USER_NAMES.user_photos != null
              ? appState.USER_NAMES.user_photos
              : "Minhas fotos");
        ae("user-photos-editor-modal");
      })();
    }
    function closeUserPhotosEditor() {
      _revokeUserPhotosEditThumbs();
      _userPhotosEditDraft = null;
      let m = document.getElementById("user-photos-editor-modal");
      m && (m.style.display = "none");
      appState._userPhotosEditorReturn = null;
      let mod = document.getElementById("module-selector-modal");
      mod && (mod.style.display = "flex");
    }
    async function saveUserPhotosEditor() {
      if (!_userPhotosEditDraft) return;
      let thn = document.getElementById("user-photos-theme-name");
      let thv =
        thn && thn.value.trim() ? thn.value.trim() : "Minhas fotos";
      ((appState.USER_NAMES.user_photos = thv),
        Storage.setItem("fp_user_names", JSON.stringify(appState.USER_NAMES)));
      _userPhotosSyncCaptionsFromDom();
      let albumNameEl = document.getElementById("user-photos-album-name");
      let editingSet = _userPhotosGetEditingSet();
      if (albumNameEl && editingSet) editingSet.name = albumNameEl.value;
      let inUse = document.getElementById("user-photos-album-in-use");
      if (inUse && inUse.value) _userPhotosEditDraft.activeSetId = inUse.value;
      for (let si = 0; si < _userPhotosEditDraft.sets.length; si++) {
        let set = _userPhotosEditDraft.sets[si];
        set.name = String(set.name || "").trim() || "Álbum " + (si + 1);
        let titles = (set.entries || []).map((e) => e.title);
        let unique = makeUniqueUserPhotoTitles(titles);
        set.entries.forEach((e, i) => (e.title = unique[i]));
        set.entries = set.entries.slice(0, MAX_PHOTOS);
      }
      if (
        !_userPhotosEditDraft.sets.some(
          (s) => s.id === _userPhotosEditDraft.activeSetId,
        )
      ) {
        _userPhotosEditDraft.activeSetId = _userPhotosEditDraft.sets[0].id;
      }
      await saveUserPhotosLibraryToDb({
        id: "library",
        version: 2,
        activeSetId: _userPhotosEditDraft.activeSetId,
        updatedAt: Date.now(),
        sets: _userPhotosEditDraft.sets,
      });
      await loadUserPhotosPackIntoAppState(appState);
      _revokeUserPhotosEditThumbs();
      _userPhotosEditDraft = null;
      let modal = document.getElementById("user-photos-editor-modal");
      modal && (modal.style.display = "none");
      appState._userPhotosEditorReturn = null;
      let mod = document.getElementById("module-selector-modal");
      mod && (mod.style.display = "flex");
      if (appState.currentMode === "user_photos") renderGrid();
      if (mod && mod.style.display === "flex") zt();
    }
    window.userPhotosOnAddFiles = async function (ev) {
      let files = ev && ev.target && ev.target.files;
      if (!files || !files.length || !_userPhotosEditDraft) return;
      let active = _userPhotosGetEditingSet();
      if (!active) return;
      if (!active.entries) active.entries = [];
      for (let i = 0; i < files.length; i++) {
        if (active.entries.length >= MAX_PHOTOS) break;
        let enc = await encodeImageFileToJpeg(files[i]);
        if (!enc) continue;
        let name = (files[i].name || "photo").replace(/\.[^.]+$/, "") || "Foto";
        let id = `up_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}`;
        active.entries.push({
          id,
          title: name,
          imageBlob: enc.imageBlob,
          mime: enc.mime,
        });
      }
      let ut = makeUniqueUserPhotoTitles(
        active.entries.map((e) => e.title),
      );
      active.entries.forEach((e, i) => (e.title = ut[i]));
      if (ev.target) ev.target.value = "";
      _userPhotosRerenderPhotoList();
    };

    /** Clear saved tiles, return to live preview + shutter (used by New photo and openCameraCapture). */
    async function xCameraGoToNewPhotoLive() {
      appState._cameraPuzzleShuffled = !1;
      _cameraShutterBusy = !1;
      xSetCameraShutterDisabled(!1);
      xHideCameraFreezeFrame();
      xStopGridCameraStream();
      try {
        await clearCameraPackAndResetState(appState);
      } catch (e) {
        console.error(e);
      }
      appState._cameraViewMode = "live";
      _cameraLiveUserArmed = !0;
      if (appState.currentMode === "camera") {
        renderGrid();
        xStartCameraForGrid();
      }
    }

    async function xWaitForCameraGridVideoReady(timeoutMs = 10000) {
      let v = document.getElementById("camera-grid-video");
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (v && v.readyState >= 2 && v.videoWidth >= 2 && v.videoHeight >= 2) {
          return v;
        }
        await new Promise((r) => setTimeout(r, 80));
      }
      return v && v.readyState >= 2 ? v : null;
    }

    async function xCameraShutterFromVideo() {
      if (_cameraShutterBusy) return;
      if (
        appState.currentMode === "camera" &&
        appState._cameraViewMode === "live" &&
        !_cameraLiveUserArmed
      ) {
        _cameraLiveUserArmed = !0;
        xSyncCameraUI();
        await xWaitForCameraGridVideoReady();
      }
      let v = document.getElementById("camera-grid-video");
      if (!v || v.readyState < 2) {
        alert("A câmera ainda não está pronta");
        return;
      }
      let vw = v.videoWidth,
        vh = v.videoHeight;
      if (vw < 2 || vh < 2) {
        alert("Nenhum quadro de vídeo");
        return;
      }
      let canvas = document.createElement("canvas");
      canvas.width = vw;
      canvas.height = vh;
      let ctx = canvas.getContext("2d");
      if (!ctx) {
        alert("Não foi possível ler a imagem");
        return;
      }
      ctx.drawImage(v, 0, 0, vw, vh);
      _cameraShutterBusy = !0;
      xSetCameraShutterDisabled(!0);
      try {
        // Keep the captured frame visible while encoding (iOS Safari can take several seconds).
        xShowCameraFreezeFrame(canvas);
        await new Promise((r) => requestAnimationFrame(() => r()));
        xStopGridCameraStream();
        const entries = await buildCameraEntriesFromCanvas(canvas, 4, 6);
        await saveCameraPackToDb(entries);
        await loadCameraPackIntoAppState(appState);
        appState._cameraViewMode = "tiles";
        appState._cameraPuzzleShuffled = !1;
        xHideCameraFreezeFrame();
        vibrate(50);
        if (appState.currentMode === "camera") renderGrid();
        else {
          xSyncCameraUI();
        }
      } catch (e) {
        console.error(e);
        xHideCameraFreezeFrame();
        alert("Não foi possível processar a foto, tente novamente");
        if (appState.currentMode === "camera") {
          appState._cameraViewMode = "live";
          renderGrid();
        }
      } finally {
        _cameraShutterBusy = !1;
        xSetCameraShutterDisabled(!1);
      }
    }
    window.openCameraCapture = async function () {
      appState._selectedTheme = "camera";
      if (!appState.MODES_ORDER.includes("camera")) {
        appState.MODES_ORDER.push("camera");
        Storage.setItem("fp_modes_order", JSON.stringify(appState.MODES_ORDER));
      }
      appState.currentMode = "camera";
      appState.currentModeIndex = appState.MODES_ORDER.indexOf("camera");
      if (appState.currentModeIndex === -1) appState.currentModeIndex = 0;
      let ms = document.getElementById("mode-select");
      if (ms) {
        ms.value = "camera";
        Storage.setItem("fp_current_mode", "camera");
        Storage.setItem("fp_current_module", "camera");
      }
      _gridCameraFacing = "environment";
      let msel = document.getElementById("module-selector-modal");
      msel && (msel.style.display = "none");
      let st = document.getElementById("settings-modal");
      st && (st.style.display = "none");
      Ot();
      K();
      await xCameraGoToNewPhotoLive();
    };
    window.closeCameraCapture = function () { };
    window.cameraCaptureFlip = function () { };
    window.cameraCaptureShutter = function () {
      xCameraShutterFromVideo();
    };
    window.cameraShutterInGrid = xCameraShutterFromVideo;
    window.cameraFlipInGrid = function () {
      _gridCameraFacing =
        _gridCameraFacing === "environment" ? "user" : "environment";
      xStopGridCameraStream();
      if (
        appState.currentMode === "camera" &&
        appState._cameraViewMode === "live"
      ) {
        _cameraLiveUserArmed = !0;
        xStartCameraForGrid();
      }
    };
    window.cameraResetPuzzle = function () {
      if (appState.currentMode !== "camera") return;
      if (appState._cameraViewMode === "live") return;
      appState._cameraPuzzleShuffled = !1;
      renderGrid();
    };
    window.cameraNewPhotoInGrid = async function () {
      if (appState.currentMode !== "camera") return;
      await xCameraGoToNewPhotoLive();
    };

    /**
     * Resets internal grids and clears flipped classes when switching modules.
     * Automatically loads the default force for the newly selected module.
     */
    function Ot() {
      (invalidateUltramemSwapAnimation(),
        (appState.ultramemGrid = null),
        (appState.ultramemSwappedIndices = []),
        document
          .querySelectorAll(".box")
          .forEach((o) => o.classList.remove("marked")));
      if (appState.isMaxMode) return;
      let modeSel = document.getElementById("mode-select");
      let t = modeSel ? modeSel.value : appState.currentMode;
      if (!isThemeEntitled(t)) {
        vibrate(100);
        t = "cards";
        if (modeSel) modeSel.value = t;
        appState.currentMode = t;
        appState.currentModeIndex = appState.MODES_ORDER.indexOf(t);
        if (appState.currentModeIndex < 0) appState.currentModeIndex = 0;
        Storage.setItem("fp_current_mode", t);
        Storage.setItem("fp_current_module", t);
      }
      (K(),
        (appState.isPateoManualMode || appState.isPateoAutoMode) &&
        document
          .querySelectorAll(".selected-pateo, .flipped")
          .forEach((o) =>
            o.classList.remove("selected-pateo", "flipped"),
          ));
    }
    /** Repopulates the hidden #mode-select from appState.MODES_ORDER (needed after Booktest / reorder). */
    function rebuildHiddenModeSelect() {
      let o = document.getElementById("mode-select");
      if (!o) return;
      o.innerHTML = "";
      appState.MODES_ORDER.forEach((n) => {
        if (appState.isWatsonGuestMode && n !== "urban_shaman") return;
        if (appState.isMikeGuestMode && !["tactical", "tactical_terrain"].includes(n)) return;
        if (appState.isMnemojicGuestMode && n !== "emojis") return;
        let i = document.createElement("option");
        ((i.value = n),
          ["user1", "user2", "user3", "user_photos", "camera"].includes(n)
            ? (i.text =
                (appState.USER_NAMES[n] || n) + " \u270F\uFE0F")
            : n === "booktest_pages"
              ? (i.text = "Booktest (páginas)")
            : n === "booktest_words"
              ? (i.text = "Booktest (palavras)")
              : n === "jngl"
                ? (i.text = "JNGL")
              : n === "wedding_lux"
                ? (i.text = "Casamento de luxo")
              : n === "wedding_rustique"
                ? (i.text = "Casamento rústico")
              : n === "wedding_indian"
                ? (i.text = "Casamento indiano")
              : n === "wedding_goth"
                ? (i.text = "Casamento gótico")
              : n === "tactical"
                ? (i.text = "Tático")
                : n === "tactical_terrain"
                  ? (i.text = "Terreno")
                : SPORT_THEME_DROPDOWN_LABELS[n]
                  ? (i.text = SPORT_THEME_DROPDOWN_LABELS[n])
                : (i.text = themePt(n)),
          n === appState.currentMode && (i.selected = !0),
          o.appendChild(i));
      });
      if (appState.isMikeGuestMode && !o.querySelector('option[value="tactical_terrain"]')) {
        let i = document.createElement("option");
        i.value = "tactical_terrain";
        i.text = "Terreno";
        if (appState.currentMode === "tactical_terrain") i.selected = !0;
        o.appendChild(i);
      }
    }
    /** Reloads full module list from storage when leaving stack-only operational modes (see {@link vt}). */
    function restoreFullModesOrderFromStorage() {
      let i = Storage.getItem("fp_modes_order");
      if (i)
        try {
          let r = JSON.parse(i);
          r = normalizeModesOrderForStorage(r);
          (r.includes("runes") || r.splice(r.length - 4, 0, "runes"),
            r.includes("urban_shaman") || r.push("urban_shaman"),
            r.includes("tactical") || r.push("tactical"),
            r.includes("jngl") || r.push("jngl"),
            (appState.MODES_ORDER = r),
            Storage.setItem(
              "fp_modes_order",
              JSON.stringify(appState.MODES_ORDER),
            ));
        } catch {
          appState.MODES_ORDER = [...AppConstants.DEFAULT_ORDER];
        }
      else appState.MODES_ORDER = [...AppConstants.DEFAULT_ORDER];
      ((appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode)),
        appState.currentModeIndex === -1 && (appState.currentModeIndex = 0));
      rebuildHiddenModeSelect();
    }

    /**
     * Helper function that toggles visibility of the Force input box.
     * Hides the force wrapper entirely if Quinta Mode is active in Numbers.
     */
    function K() {
      const prevTheme = appState.currentMode;
      let modeSel = document.getElementById("mode-select");
      let opSel = document.getElementById("op-mode-select");
      let t = modeSel ? modeSel.value : appState.currentMode;
      let o = appState.operationalMode;
      if (
        opSel &&
        o &&
        [...opSel.options].some((opt) => opt.value === o)
      ) {
        opSel.value = o;
      }
      // Quinta set size selector should always be available (peek-history dots, etc. aren't Quinta-only).
      let qLabel = document.getElementById("quinta-set-size-label");
      let qSel = document.getElementById("quinta-set-size-select");
      if (qLabel && qSel) {
        qLabel.style.display = "block";
        qSel.style.display = "block";
      }
      if (
        (o === "mnemonica" || o === "mnemonica_plus") &&
        t !== "cards" &&
        t !== "numbers"
      ) {
        appState.currentMode = "cards";
        modeSel && (modeSel.value = "cards");
        appState.currentModeIndex = appState.MODES_ORDER.indexOf("cards");
      }
      if (
        o === "booktest" &&
        t !== "booktest_pages" &&
        t !== "booktest_words"
      ) {
        appState.currentMode = "booktest_pages";
        modeSel && (modeSel.value = "booktest_pages");
        appState.currentModeIndex =
          appState.MODES_ORDER.indexOf("booktest_pages");
      }
      if (o === "jngl" && t !== "jngl") {
        appState.currentMode = "jngl";
        modeSel && (modeSel.value = "jngl");
        appState.currentModeIndex = appState.MODES_ORDER.indexOf("jngl");
      }
      if (o === "ultramem" && isUltramemIncompatibleTheme(t)) {
        let order = appState.MODES_ORDER || [];
        let pick =
          order.find(
            (m) => !isUltramemIncompatibleTheme(m) && isThemeEntitled(m),
          ) || "cards";
        appState.currentMode = pick;
        modeSel && (modeSel.value = pick);
        appState.currentModeIndex = Math.max(0, order.indexOf(pick));
      }
      leaveCameraThemeIfNeeded(prevTheme);
    }
    /**
     * VERY IMPORTANT CORE INIT FUNCTION: Bootstraps the application after mode selection or page load.
     * Loads all persisted values from localStorage, sets up mode specific overrides (Mnemonica, Quinta), and kicks off the grid render.
     */
    function Q() {
      try {
      (invalidateUltramemSwapAnimation(),
        (appState.ultramemGrid = null),
        (appState.ultramemSwappedIndices = []),
        Storage.setItem("fp_operational_mode", appState.operationalMode),
        (appState.peekSystem = normalizePeekSystem(
          document.getElementById("peek-system-select").value,
        )),
        Storage.setItem("fp_peek_system", appState.peekSystem));
      const peekLimitSel = document.getElementById("peek-shuffle-limit-select");
      if (peekLimitSel) {
        appState.peekShuffleLimit = normalizePeekShuffleLimit(peekLimitSel.value);
        Storage.setItem(
          STORAGE_KEYS.PEEK_SHUFFLE_LIMIT,
          appState.peekShuffleLimit,
        );
      }
      // Persist Quinta set size (5/4/3/2).
      try {
        const qSel = document.getElementById("quinta-set-size-select");
        if (qSel) {
          const v = parseInt(qSel.value, 10);
          appState.quintaSetSize = [2, 3, 4, 5].includes(v) ? v : 5;
          Storage.setItem("fp_quinta_set_size", String(appState.quintaSetSize));
        }
      } catch { }
      rebuildHiddenModeSelect();
      K();
      let t = document.getElementById("mode-select").value;
      ((appState.currentMode = t),
        (appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode)),
        Storage.setItem("fp_current_module", appState.currentMode),
        Storage.setItem("fp_current_mode", appState.currentMode));
      Storage.setItem("fp_daws_guest_mode", appState.isDawsGuestMode ? "true" : "false");
      Storage.setItem("fp_watson_guest_mode", appState.isWatsonGuestMode ? "true" : "false");
      Storage.setItem("fp_mike_guest_mode", appState.isMikeGuestMode ? "true" : "false");
      Storage.setItem("fp_mnemojic_guest_mode", appState.isMnemojicGuestMode ? "true" : "false");
      Storage.setItem("fp_max_mode", appState.isMaxMode ? "true" : "false");
      Storage.setItem("fp_mnemonica_plus_offset", appState.mnemonicaPlusOffset.toString());
      let o = appState.MODULE_STATES[t].defaultForce;
      if (appState.isMaxMode) {
        o = appState.MODULE_STATES[t].forceValue || "Five-Pointed Star";
      }
      if (
        ((appState.MODULE_STATES[t].defaultForce = o),
          (appState.MODULE_STATES[t].forceSeqIndex = -1),
          (appState.MODULE_STATES[t].forceSeqSig = null),
          o && o.includes(",")
            ? ((appState.MODULE_STATES[t].forceValue = o.split(",")[0].trim()),
              (appState.MODULE_STATES[t].forceSeqIndex = 0),
              (appState.MODULE_STATES[t].forceSeqSig = o
                .split(",")
                .map((x) => x.trim())
                .join("\n")))
            : (appState.MODULE_STATES[t].forceValue = o),
          lo(),
          (appState.isQuintaMode = appState.operationalMode === "quinta"),
          (appState.isMnemonicaMode = appState.operationalMode === "mnemonica"),
          (appState.isMnemonicaPlusMode = appState.operationalMode === "mnemonica_plus"),
          (appState.isMemdeckMode = window.MEMDECK && window.MEMDECK.isMemdeckMode(appState.operationalMode)),
          (appState.isMultiShuffleForceMode =
            appState.operationalMode === "multi_shuffle_force"),
          (appState.isPateoManualMode = appState.operationalMode === "pateo_manual"),
          (appState.isPateoAutoMode = appState.operationalMode === "pateo_auto"),
          (appState.isStealthForce = document.getElementById(
            "stealth-force-toggle",
          ).checked),
          Storage.setItem("fp_stealth_force", appState.isStealthForce),
          appState.isQuintaMode &&
          appState.currentMode !== "numbers" &&
          (appState.currentMode = "numbers"),
          appState.isMultiShuffleForceMode &&
          ((appState.msfState = 0), (appState.msfTarget = 0), (appState.msfShuffles = 0)),
          appState.isMnemonicaMode)
      )
        ((appState.MODES_ORDER = ["numbers", "cards"]),
          ["numbers", "cards"].includes(appState.currentMode) ||
          (appState.currentMode = "numbers"),
          (appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode)));
      else if (appState.isMnemonicaPlusMode) {
        ((appState.MODES_ORDER = ["cards", "numbers"]),
          ["cards", "numbers"].includes(appState.currentMode) ||
          (appState.currentMode = "cards"),
          (appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode)));
      } else if (appState.operationalMode === "booktest") {
        (applyBooktestBooksToAppState(
          appState,
          loadBooktestStateFromStorage(),
        ),
          (appState.MODES_ORDER = ["booktest_pages", "booktest_words"]),
          ["booktest_pages", "booktest_words"].includes(
            appState.currentMode,
          ) || (appState.currentMode = "booktest_pages"),
          (appState.currentModeIndex = appState.MODES_ORDER.indexOf(
            appState.currentMode,
          )),
          (appState.memdeckCard = null),
          (appState.memdeckNum = null),
          (appState.memdeckForcePrimed = false),
          (appState.memdeckPendingArmModule = null),
          (appState.memdeckPendingDisplayValue = null),
          (appState.memdeckPostForceResetPending = false),
          (appState.memdeckHasFreshCapture = false),
          (appState.memdeckFullStackMode = false),
          (appState.memdeckFullStackStartIndex = 0),
          (appState.booktestForcePrimed = false),
          (appState.booktestCrossTarget = null),
          (appState.booktestShuffleStreak = 0),
          (appState.booktestAutoForceArmed = false),
          (appState.booktestPendingCrossForceReveal = false),
          (appState.booktestPersistent11CueActive = false),
          (appState.booktestPersistent11CuePrimed = false),
          (appState.booktestPersistent11CueArmNextShuffle = false),
          (appState.booktestPersistent11CueSlot = null),
          (appState.booktestSynthetic11Enabled = false),
          (appState.booktestSynthetic11TileIndex = -1),
          (appState.isForceMode = false));
      } else if (appState.operationalMode === "jngl") {
        ((appState.MODES_ORDER = ["jngl"]),
          appState.currentMode === "jngl" || (appState.currentMode = "jngl"),
          (appState.currentModeIndex = appState.MODES_ORDER.indexOf(
            appState.currentMode,
          )),
          (appState.memdeckCard = null),
          (appState.memdeckNum = null),
          (appState.memdeckForcePrimed = false),
          (appState.memdeckPendingArmModule = null),
          (appState.memdeckPendingDisplayValue = null),
          (appState.memdeckPostForceResetPending = false),
          (appState.memdeckHasFreshCapture = false),
          (appState.memdeckFullStackMode = false),
          (appState.memdeckFullStackStartIndex = 0),
          (appState.booktestForcePrimed = false),
          (appState.booktestCrossTarget = null),
          (appState.booktestShuffleStreak = 0),
          (appState.booktestAutoForceArmed = false),
          (appState.booktestPendingCrossForceReveal = false),
          (appState.booktestPersistent11CueActive = false),
          (appState.booktestPersistent11CuePrimed = false),
          (appState.booktestPersistent11CueArmNextShuffle = false),
          (appState.booktestPersistent11CueSlot = null),
          (appState.booktestSynthetic11Enabled = false),
          (appState.booktestSynthetic11TileIndex = -1),
          (appState.isForceMode = false));
      } else if (appState.operationalMode === "fmp") {
        ((appState.MODES_ORDER = ["fmp"]),
          (appState.currentMode = "fmp"),
          (appState.currentModeIndex = 0),
          (appState.isForceMode = false));
      } else if (appState.isMemdeckMode) {
        ((appState.MODES_ORDER = ["cards", "numbers"]),
          ["cards", "numbers"].includes(appState.currentMode) ||
          (appState.currentMode = "cards"),
          (appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode)),
          (appState.memdeckCard = null),
          (appState.memdeckNum = null),
          (appState.memdeckForcePrimed = false),
          (appState.memdeckPendingArmModule = null),
          (appState.memdeckPendingDisplayValue = null),
          (appState.memdeckPostForceResetPending = false),
          (appState.memdeckHasFreshCapture = false),
          (appState.isForceMode = false));
      } else {
        appState.booktestForcePrimed = false;
        appState.booktestCrossTarget = null;
        appState.booktestShuffleStreak = 0;
        appState.booktestAutoForceArmed = false;
        appState.booktestPendingCrossForceReveal = false;
        appState.booktestPersistent11CueActive = false;
        appState.booktestPersistent11CuePrimed = false;
        appState.booktestPersistent11CueArmNextShuffle = false;
        appState.booktestPersistent11CueSlot = null;
        appState.booktestSynthetic11Enabled = false;
        appState.booktestSynthetic11TileIndex = -1;
        // Reset full stack mode when leaving memdeck mode
        if (appState.memdeckFullStackMode) {
          appState.memdeckFullStackMode = false;
          appState.memdeckFullStackStartIndex = 0;
        }
        let i = Storage.getItem("fp_modes_order");
        if (i)
          try {
            let r = JSON.parse(i);
            (r = normalizeModesOrderForStorage(r),
              r.includes("runes") || r.splice(r.length - 4, 0, "runes"),
              r.includes("urban_shaman") || r.push("urban_shaman"),
              r.includes("tactical") || r.push("tactical"),
              r.includes("jngl") || r.push("jngl"),
              (appState.MODES_ORDER = r),
              Storage.setItem(
                "fp_modes_order",
                JSON.stringify(appState.MODES_ORDER),
              ));
          } catch {
            appState.MODES_ORDER = [...AppConstants.DEFAULT_ORDER];
          }
        else appState.MODES_ORDER = [...AppConstants.DEFAULT_ORDER];
        ((appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode)),
          appState.currentModeIndex === -1 && (appState.currentModeIndex = 0));
      }
      ((appState.isVibrationEnabled =
        document.getElementById("vibrate-toggle").checked),
        (appState.isAnimationEnabled =
          document.getElementById("animation-toggle").checked),
        Storage.setItem(
          "fp_animation_enabled",
          appState.isAnimationEnabled,
        ));
      appState.isPSMode =
        document.getElementById("ps-mode-toggle").checked;
      Storage.setItem("fp_ps_mode", appState.isPSMode ? "true" : "false");
      appState.isShakeShuffleEnabled =
        !!document.getElementById("shake-shuffle-toggle")?.checked;
      if (!appState.isShakeShuffleEnabled) resetShakeShuffleDetectionState();
      Storage.setItem(
        "fp_shake_shuffle",
        appState.isShakeShuffleEnabled ? "true" : "false",
      );
      appState.isShakeShuffleEnabled && initializeShakeShuffleMotionListener();
      let s = parseInt(document.getElementById("trigger-count").value);
      if (
        (s >= 2 &&
          s <= 10 &&
          ((appState.shuffleTriggerCount = s),
            Storage.setItem(
              "fp_shuffle_count",
              appState.shuffleTriggerCount,
            )),
          appState.operationalMode === "peek_only")
      )
        appState.isForceMode = !1;
      else if (appState.operationalMode === "force_only") {
        appState.isForceMode = !0;
        let i = appState.MODULE_STATES[appState.currentMode].defaultForce;
        i && i.includes(",")
          ? (appState.MODULE_STATES[appState.currentMode].forceValue =
              canonicalListForceValue(
                appState.currentMode,
                i.split(",")[0].trim(),
              ))
          : (appState.MODULE_STATES[appState.currentMode].forceValue = i
              ? canonicalListForceValue(appState.currentMode, i)
              : i);
      } else appState.isForceMode = !1;
      ((appState.consecutiveShuffleCount = 0),
        (appState.tileTapCount = 0),
        (appState.lastTappedTileKey = null),
        (appState.forceHasBeenUsed = !1),
        (appState.forceAvailable = !0));
      let n = appState.persistentTextSize || "1.8vh";
      (Storage.setItem("fp_text_size", n),
        document.documentElement.style.setProperty(
          "--text-module-size",
          n,
        ),
        (appState.psychicPhase = 0),
        (appState.psychicThought = 8),
        (document.getElementById("settings-modal").style.display =
          "none"));
      finalizeSettingsCloseToGrid();
      } catch (err) {
        console.warn("[Switchblade] settings close", err);
        recoverSwitchbladePresentation("settings-close-error");
        try {
          const settingsModal = document.getElementById("settings-modal");
          if (settingsModal) settingsModal.style.display = "none";
        } catch {
          /* ignore */
        }
        finalizeSettingsCloseToGrid();
      }
    }
    /**
     * Transforms short card suits (H, D, S, C) into Unicode symbols for playing cards.
     */
    function formatCardString(t) {
      if (!t) return "";
      if (
        t.includes("\u2665") ||
        t.includes("\u2666") ||
        t.includes("\u2660") ||
        t.includes("\u2663")
      )
        return t;
      let o = { H: "\u2665", D: "\u2666", S: "\u2660", C: "\u2663" },
        s = t.slice(-1).toUpperCase();
      return o[s] ? t.slice(0, -1).toUpperCase() + o[s] : t;
    }
    /**
     * Looks up a specific Flag emoji/object by string name using `appState.DATA.flags`.
     */
    function _t(t) {
      return (
        appState.DATA.flags.items.find(
          (s) => s.n.toLowerCase() === t.toLowerCase(),
        ) || appState.DATA.flags.items[0]
      );
    }
    const STARSIGN_ZODIAC_DATES = {
      Aries: "21 de março a 19 de abril",
      Taurus: "20 de abril a 20 de maio",
      Gemini: "21 de maio a 20 de junho",
      Cancer: "21 de junho a 22 de julho",
      Leo: "23 de julho a 22 de agosto",
      Virgo: "23 de agosto a 22 de setembro",
      Libra: "23 de setembro a 22 de outubro",
      Scorpio: "23 de outubro a 22 de novembro",
      Sagittarius: "23 de novembro a 21 de dezembro",
      Capricorn: "22 de dezembro a 19 de janeiro",
      Aquarius: "20 de janeiro a 19 de fevereiro",
      Pisces: "20 de fevereiro a 20 de março",
    };
    function isStarsignPateoDisplayMode() {
      return (
        appState.operationalMode === "pateo_manual" ||
        appState.operationalMode === "pateo_auto" ||
        appState.isPateoManualMode ||
        appState.isPateoAutoMode
      );
    }
    function resolveStarsignDates(s) {
      if (!s) return "";
      if (s.dates) return s.dates;
      let name = typeof s === "string" ? s : s.n;
      if (!name) return "";
      let fromData = appState.DATA?.starsigns?.items?.find(
        (x) => x.n.toLowerCase() === name.toLowerCase(),
      );
      if (fromData?.dates) return fromData.dates;
      return STARSIGN_ZODIAC_DATES[name] || "";
    }
    function starsignDisplayHtml(s) {
      let dates = resolveStarsignDates(s);
      if (isStarsignPateoDisplayMode() && dates) {
        return `<span class="sign-emoji">${s.appState}</span><span class="sign-label-stack"><span class="sign-name sign-name--pateo">${itemPt("starsigns",s.n)}</span><span class="sign-dates">${dates}</span></span>`;
      }
      return `<span class="sign-emoji">${s.appState}</span><span class="sign-name">${itemPt("starsigns",s.n)}</span>`;
    }
    /**
     * Looks up a Star Sign emoji/object by string name using `appState.DATA.starsigns`.
     */
    function Pt(t) {
      return (
        appState.DATA.starsigns.items.find(
          (s) => s.n.toLowerCase() === t.toLowerCase(),
        ) || appState.DATA.starsigns.items[0]
      );
    }
    /**
     * Looks up a Rune emoji/object by string name using `appState.DATA.runes`.
     */
    function Ft(t) {
      return (
        appState.DATA.runes.items.find(
          (s) => s.n.toLowerCase() === t.toLowerCase(),
        ) || appState.DATA.runes.items[0]
      );
    }
    /**
     * Looks up an ESP shape SVG/object by string name using `appState.DATA.esp`.
     */
    function Ut(t) {
      return (
        appState.DATA.esp.items.find(
          (s) => s.n.toLowerCase() === t.toLowerCase(),
        ) || appState.DATA.esp.items[0]
      );
    }
    // -- FINAL BOOTSTRAP AND HELPERS --
    // Restore persisted module and operational mode
    (function () {
      let savedModule = Storage.getItem("fp_current_module");
      let savedOpMode = Storage.getItem("fp_operational_mode");
      if (savedOpMode === "scrubble") {
        savedOpMode = "jngl";
        Storage.setItem("fp_operational_mode", "jngl");
      }
      if (savedOpMode === "user_photos" || savedOpMode === "camera") {
        savedOpMode = "full";
        Storage.setItem("fp_operational_mode", "full");
      }
      if (savedModule === "scrubble") {
        savedModule = "jngl";
        Storage.setItem("fp_current_module", "jngl");
      }
      let savedPeek = Storage.getItem("fp_peek_system");
      let savedStealth = Storage.getItem("fp_stealth_force");
      let savedAnim = Storage.getItem("fp_animation_enabled");
      let savedShakeShuffle = Storage.getItem("fp_shake_shuffle");
      let savedCount = Storage.getItem("fp_shuffle_count");
      let savedOrder = Storage.getItem("fp_modes_order");
      if (savedOrder)
        try {
          let r = JSON.parse(savedOrder);
          r = normalizeModesOrderForStorage(r);
          r.includes("runes") || r.splice(r.length - 4, 0, "runes");
          if (!r.includes("dead_or_alive"))
            r.splice(r.length - 3, 0, "dead_or_alive");
          r.includes("urban_shaman") || r.push("urban_shaman");
          r.includes("tactical") || r.push("tactical");
          r.includes("jngl") || r.push("jngl");
          appState.MODES_ORDER = r;
          Storage.setItem(
            "fp_modes_order",
            JSON.stringify(appState.MODES_ORDER),
          );
        } catch {
          appState.MODES_ORDER = [...AppConstants.DEFAULT_ORDER];
        }
      if (savedOpMode === "voxel" && !isOperationalModeEntitled("voxel")) {
        savedOpMode = "full";
        Storage.setItem("fp_operational_mode", "full");
      }
      if (savedOpMode === "tilt" && !isOperationalModeEntitled("tilt")) {
        savedOpMode = "full";
        Storage.setItem("fp_operational_mode", "full");
      }
      if (
        savedOpMode &&
        getOperationalModesCatalog().some((m) => m.val === savedOpMode)
      ) {
        (appState.operationalMode = savedOpMode),
        (appState.isQuintaMode = savedOpMode === "quinta"),
        (appState.isMnemonicaMode = savedOpMode === "mnemonica"),
        (appState.isMnemonicaPlusMode = savedOpMode === "mnemonica_plus"),
        (appState.isMemdeckMode = window.MEMDECK && window.MEMDECK.isMemdeckMode(savedOpMode)),
        (appState.isMultiShuffleForceMode = savedOpMode === "multi_shuffle_force"),
        (appState.isPateoManualMode = savedOpMode === "pateo_manual"),
        (appState.isPateoAutoMode = savedOpMode === "pateo_auto");
      }
      if (savedPeek) appState.peekSystem = normalizePeekSystem(savedPeek);
      const savedPeekShuffleLimit = Storage.getItem(STORAGE_KEYS.PEEK_SHUFFLE_LIMIT);
      if (savedPeekShuffleLimit) {
        appState.peekShuffleLimit = normalizePeekShuffleLimit(savedPeekShuffleLimit);
      }
      if (savedStealth !== null)
        appState.isStealthForce = savedStealth === "true";
      if (savedAnim !== null) {
        appState.isAnimationEnabled = savedAnim === "true";
      } else {
        // Default ON for first-run; persist so it survives reloads.
        appState.isAnimationEnabled = true;
        try {
          Storage.setItem("fp_animation_enabled", "true");
        } catch {
          /* ignore */
        }
      }
      if (savedShakeShuffle !== null) {
        appState.isShakeShuffleEnabled = savedShakeShuffle === "true";
      }
      let savedPsMode = Storage.getItem("fp_ps_mode");
      if (savedPsMode === null) savedPsMode = Storage.getItem("fp_two_finger_swipe");
      if (savedPsMode !== null)
        appState.isPSMode = savedPsMode === "true";
      if (savedCount) {
        let c = parseInt(savedCount);
        if (c >= 2 && c <= 10) appState.shuffleTriggerCount = c;
      }
      if (savedModule && appState.MODES_ORDER.includes(savedModule)) {
        appState.currentMode = savedModule;
        appState.currentModeIndex = appState.MODES_ORDER.indexOf(savedModule);
      }
      if (appState.operationalMode === "tilt" && isOperationalModeEntitled("tilt")) {
        initTiltOperationalModeState("boot-restore");
      }
      let savedDaws = Storage.getItem("fp_daws_guest_mode");
      let savedMax = Storage.getItem("fp_max_mode");
      let savedWatson = Storage.getItem("fp_watson_guest_mode");
      let savedMike = Storage.getItem("fp_mike_guest_mode");
      let savedMnemojic = Storage.getItem("fp_mnemojic_guest_mode");
      appState.isDawsGuestMode = false;
      appState.isWatsonGuestMode = false;
      appState.isMikeGuestMode = false;
      appState.isMnemojicGuestMode = false;
      if (savedMax === "true") {
        appState.isMaxMode = true;
        appState.maxPhase = 1;
        appState.maxForceUsed = false;
        appState.isDawsGuestMode = false;
        appState.operationalMode = "force_only";
        appState.isForceMode = true;
        appState.forceHasBeenUsed = false;
        appState.currentMode = "science";
        appState.currentModeIndex = appState.MODES_ORDER.indexOf("science");
        appState.MODULE_STATES.science.forceValue = "Five-Pointed Star";
        appState.MODULE_STATES.science.defaultForce = "Five-Pointed Star";
        appState.MODULE_STATES.science.forceSeqIndex = -1;
        appState.MODULE_STATES.science.forceSeqSig = null;
      } else if (savedWatson === "true") {
        appState.isWatsonGuestMode = true;
        appState.isMaxMode = false;
        appState.maxPhase = 1;
        appState.maxForceUsed = false;
        appState.isDawsGuestMode = false;
        appState.dawsSelectedItem = null;
        appState.dawsSelectedGroup = null;
        appState.dawsShuffleCount = 0;
        appState.operationalMode = "peek_only";
        let usIdx = appState.MODES_ORDER.indexOf("urban_shaman");
        if (usIdx !== -1) appState.currentModeIndex = usIdx;
        appState.currentMode = "urban_shaman";
        document.getElementById("mode-select").value = "urban_shaman";
        document.getElementById("op-mode-select").value = "peek_only";
      } else if (savedMike === "true") {
        appState.isMikeGuestMode = true;
        appState.isMaxMode = false;
        appState.maxPhase = 1;
        appState.maxForceUsed = false;
        appState.isDawsGuestMode = false;
        appState.isWatsonGuestMode = false;
        appState.dawsSelectedItem = null;
        appState.dawsSelectedGroup = null;
        appState.dawsShuffleCount = 0;
        appState.operationalMode = "peek_only";
        let tacIdx = appState.MODES_ORDER.indexOf("tactical");
        if (tacIdx !== -1) appState.currentModeIndex = tacIdx;
        appState.currentMode = "tactical";
        document.getElementById("mode-select").value = "tactical";
        document.getElementById("op-mode-select").value = "peek_only";
      } else if (savedMnemojic === "true") {
        appState.isMnemojicGuestMode = true;
        appState.isMaxMode = false;
        appState.maxPhase = 1;
        appState.maxForceUsed = false;
        appState.isDawsGuestMode = false;
        appState.isWatsonGuestMode = false;
        appState.isMikeGuestMode = false;
        appState.dawsSelectedItem = null;
        appState.dawsSelectedGroup = null;
        appState.dawsShuffleCount = 0;
        appState.mnemojicStartIndex = 0;
        appState.operationalMode = "peek_only";
        appState.isForceMode = false;
        appState.forceHasBeenUsed = false;
        appState.consecutiveShuffleCount = 0;
        let emojisIdx = appState.MODES_ORDER.indexOf("emojis");
        if (emojisIdx !== -1) appState.currentModeIndex = emojisIdx;
        appState.currentMode = "emojis";
        document.getElementById("mode-select").value = "emojis";
        document.getElementById("op-mode-select").value = "peek_only";
      } else if (savedDaws === "true") {
        appState.isDawsGuestMode = true;
        appState.dawsSelectedItem = null;
        appState.dawsSelectedGroup = null;
        appState.dawsShuffleCount = 0;
      }
    })();
    if (appState.operationalMode === "booktest") {
      applyBooktestBooksToAppState(
        appState,
        loadBooktestStateFromStorage(),
      );
      appState.MODES_ORDER = ["booktest_pages", "booktest_words"];
      let sm =
        Storage.getItem("fp_current_mode") ||
        Storage.getItem("fp_current_module");
      if (sm === "booktest_pages" || sm === "booktest_words")
        appState.currentMode = sm;
      else if (
        !["booktest_pages", "booktest_words"].includes(appState.currentMode)
      )
        appState.currentMode = "booktest_pages";
      appState.currentModeIndex = appState.MODES_ORDER.indexOf(
        appState.currentMode,
      );
    } else if (appState.operationalMode === "jngl") {
      appState.MODES_ORDER = ["jngl"];
      let sm =
        Storage.getItem("fp_current_mode") ||
        Storage.getItem("fp_current_module");
      if (sm === "jngl" || sm === "scrubble") appState.currentMode = "jngl";
      else if (appState.currentMode !== "jngl") appState.currentMode = "jngl";
      appState.currentModeIndex = appState.MODES_ORDER.indexOf(
        appState.currentMode,
      );
    } else if (appState.operationalMode === "fmp") {
      appState.MODES_ORDER = ["fmp"];
      appState.currentMode = "fmp";
      appState.currentModeIndex = 0;
    } else if (
      appState.isMnemonicaMode ||
      appState.isMnemonicaPlusMode ||
      appState.isMemdeckMode
    ) {
      if (appState.isMemdeckMode || appState.isMnemonicaPlusMode) {
        appState.MODES_ORDER = ["cards", "numbers"];
      } else {
        appState.MODES_ORDER = ["numbers", "cards"];
      }
      if (!["numbers", "cards"].includes(appState.currentMode)) {
        appState.currentMode = (appState.isMemdeckMode || appState.isMnemonicaPlusMode) ? "cards" : "numbers";
      }
      appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode);
    }
    ensureModuleState(appState.currentMode);
    var U = appState.MODULE_STATES[appState.currentMode].defaultForce;
    U && U.includes(",")
      ? (appState.MODULE_STATES[appState.currentMode].forceValue =
          canonicalListForceValue(
            appState.currentMode,
            U.split(",")[0].trim(),
          ))
      : (appState.MODULE_STATES[appState.currentMode].forceValue = U
          ? canonicalListForceValue(appState.currentMode, U)
          : U);
    (appState.operationalMode === "force_only" ||
      appState.operationalMode === "force_random") &&
      (appState.isForceMode = !0);

    // Load Settings
    appState.gridSizeModifier =
      parseInt(Storage.getItem("fp_grid_modifier")) || 0;
    appState.persistentTextSize =
      Storage.getItem("fp_text_size") || "1.8vh";
    appState.persistentIconSize = Storage.getItem("fp_icon_size") || "1";
    let savedConfig = Storage.getItem("fp_btn_config");
    if (savedConfig)
      try {
        let parsed = JSON.parse(savedConfig);
        appState.btnConfig = Object.assign(appState.btnConfig || {}, parsed);
      } catch (err) { }

    // Apply Initial Styles
    document.documentElement.style.setProperty(
      "--text-module-size",
      appState.persistentTextSize,
    );
    document.documentElement.style.setProperty(
      "--icon-scale",
      appState.persistentIconSize,
    );
    if (appState.isShakeShuffleEnabled) {
      initializeShakeShuffleMotionListener();
    }
    (function applyRepairBootIfRequested() {
      try {
        if (sessionStorage.getItem("sb_repair_boot") === "1") {
          sessionStorage.removeItem("sb_repair_boot");
          Storage.setItem("fp_operational_mode", "full");
          Storage.setItem("fp_current_mode", "cards");
          Storage.setItem("fp_current_module", "cards");
          appState.operationalMode = "full";
          appState.currentMode = "cards";
          appState.currentModeIndex = Math.max(
            0,
            appState.MODES_ORDER.indexOf("cards"),
          );
          appState._lastRenderableTheme = "cards";
          appState.tiltPrimed = false;
          appState.tiltSessionActive = false;
        }
      } catch {
        /* ignore */
      }
    })();
    function bootAwaitWithTimeout(promise, ms) {
      return Promise.race([
        promise,
        new Promise((resolve) => setTimeout(() => resolve(undefined), ms)),
      ]);
    }
    function reconcilePhotoCameraForcesAfterIdbLoad() {
      for (const mode of ["user_photos", "camera"]) {
        const st = appState.MODULE_STATES[mode];
        const data = appState.DATA[mode];
        if (!st || !data || !Array.isArray(data.items)) continue;
        if (st.forceValue != null && String(st.forceValue).trim() !== "") {
          st.forceValue = canonicalListForceValue(mode, st.forceValue);
        }
        if (st.defaultForce != null && String(st.defaultForce).trim() !== "") {
          st.defaultForce = canonicalListForceValue(mode, st.defaultForce);
        }
      }
      try {
        const forces = {};
        Object.keys(appState.MODULE_STATES).forEach((id) => {
          forces[id] = appState.MODULE_STATES[id].defaultForce;
        });
        Storage.setItem("fp_module_forces", JSON.stringify(forces));
      } catch {
        /* ignore */
      }
    }
    (async function loadUserPhotosThenInitialRender() {
      window.__sbBootRenderDone = false;
      _cameraLiveUserArmed = !1;
      xStopGridCameraStream();
      const photosBoot = loadUserPhotosPackIntoAppState(appState);
      const cameraBoot = loadCameraPackIntoAppState(appState);
      let photosBootTimedOut = false;
      function renderInitialScreen() {
        recoverSwitchbladePresentation("boot");
        xSyncCameraViewModeFromData();
        rebuildHiddenModeSelect();
        K();
        syncUIState();
        try {
          renderGrid();
        } catch (err) {
          console.warn("[Switchblade] initial renderGrid()", err);
          appState.operationalMode = "full";
          Storage.setItem("fp_operational_mode", "full");
          recoverSwitchbladePresentation("boot-fail");
          renderGrid();
        }
      }
      try {
        // Plain themes do not depend on photo databases: paint before waiting for them.
        const earlyPaint = instantGridEligible();
        if (earlyPaint) {
          renderInitialScreen();
          fastBootGridAuthPending = true;
          // The regular grid is now usable. Photo databases can hydrate independently.
          // Refresh only a photo theme if the user switches to it during hydration.
          void Promise.allSettled([photosBoot, cameraBoot]).then(() => {
            reconcilePhotoCameraForcesAfterIdbLoad();
            if (appState.currentMode === "camera" || appState.currentMode === "user_photos") {
              xSyncCameraViewModeFromData();
              renderGrid();
              syncUIState();
            }
          }).catch((err) => console.warn("[Switchblade] background photo hydration", err));
        } else {
          const results = await Promise.all([
            bootAwaitWithTimeout(photosBoot.then(() => true), 6000),
            bootAwaitWithTimeout(cameraBoot, 6000),
          ]);
          if (results[0] === undefined) photosBootTimedOut = true;
          reconcilePhotoCameraForcesAfterIdbLoad();
          renderInitialScreen();
        }
        if (appState.operationalMode === "tilt") {
          scheduleVerifyTiltSwipePresentation();
          try {
            verifyTiltSwipePresentation();
          } catch (verifyErr) {
            console.warn("[Switchblade] boot TILT verify", verifyErr);
          }
        }
        const bootGrid = document.getElementById("grid-container");
        const bootGridEmpty = !bootGrid?.querySelector(".box");
        const bootTiltBroken =
          appState.operationalMode === "tilt" && isTiltThemePresentationBroken();
        if (bootGridEmpty || bootTiltBroken) {
          appState.operationalMode = "full";
          Storage.setItem("fp_operational_mode", "full");
          recoverSwitchbladePresentation("boot-empty");
          renderGrid();
        }
      } catch (e) {
        console.warn("[Switchblade] boot render pipeline", e);
        try {
          appState.operationalMode = "full";
          Storage.setItem("fp_operational_mode", "full");
          recoverSwitchbladePresentation("boot-pipeline-fail");
          renderGrid();
        } catch {
          /* ignore */
        }
      } finally {
        window.__sbBootRenderDone = true;
        if (typeof window.__SB_INSTANT_FINISH === "function") window.__SB_INSTANT_FINISH();
        void photosBoot
          .then(() => {
            if (!photosBootTimedOut) return;
            if (appState.currentMode !== "user_photos") return;
            try {
              renderGrid();
              syncUIState();
            } catch (reRenderErr) {
              console.warn(
                "[Switchblade] post-idb user_photos re-render",
                reRenderErr,
              );
            }
          })
          .catch((idbErr) => {
            console.warn("[Switchblade] user_photos IDB load failed", idbErr);
          });
        if (typeof window.ensureSwitchbladeBootPackOnce === "function") {
          void window.ensureSwitchbladeBootPackOnce({ force: false });
        }
        if (typeof window.ensureSwitchbladeOfflinePacksOnce === "function") {
          void window.ensureSwitchbladeOfflinePacksOnce({
            force: false,
            waitForBoot: false,
          });
        }
      }
    })();
    window.addEventListener("pageshow", (ev) => {
      if (ev && ev.persisted) {
        _cameraLiveUserArmed = !1;
        xStopGridCameraStream();
      }
      if (!window.__sbBootRenderDone) return;
      recoverSwitchbladePresentation("pageshow");
      const grid = document.getElementById("grid-container");
      if (grid && !grid.querySelector(".box")) {
        try {
          renderGrid();
        } catch {
          /* ignore */
        }
      } else if (grid) {
        clearGridSwipeTransitionStyles();
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (!window.__sbBootRenderDone) {
        if (document.hidden) xStopGridCameraStream();
        return;
      }
      if (document.hidden) {
        saveInstantGrid();
        xStopGridCameraStream();
        return;
      }
      if (xGridCameraShouldRunLive()) xStartCameraForGrid();
    });
    window.addEventListener("pagehide", () => {
      if (window.__sbBootRenderDone) saveInstantGrid();
      xStopGridCameraStream();
    });

    // Define Global Helper Functions
    window.setBtnStyle = function (style) {
      appState.btnConfig.style = style;
      Storage.setItem("fp_btn_config", JSON.stringify(appState.btnConfig));
      updateBtnStyleUI();
      syncUIState();
    };

    window.updateBtnStyleUI = function () {
      let style = appState.btnConfig.style || "default";
      document.querySelectorAll(".style-btn").forEach((btn) => {
        btn.classList.toggle(
          "active",
          btn.classList.contains("btn-" + style),
        );
      });
    };

    window.setGridModifier = function (val) {
      if (appState.currentMode === "camera" && val !== 0) return;
      appState.gridSizeModifier = val;
      Storage.setItem("fp_grid_modifier", val);
      renderGrid();
      updateGridModifierUI();
    };

    window.updateGridModifierUI = function () {
      let val = appState.gridSizeModifier || 0;
      let cameraNoTileResize = appState.currentMode === "camera";
      let buttons = {
        "-1": "btn-tiles-less",
        0: "btn-tiles-regular",
        1: "btn-tiles-more",
      };
      Object.keys(buttons).forEach((k) => {
        let btn = document.getElementById(buttons[k]);
        if (!btn) return;
        let ki = parseInt(k, 10);
        let isLessOrMore = ki === -1 || ki === 1;
        if (cameraNoTileResize && isLessOrMore) {
          btn.disabled = !0;
          btn.style.opacity = "0.42";
          btn.style.cursor = "not-allowed";
          btn.style.borderColor = "#3a3a3a";
          btn.style.background = "#252525";
          btn.style.color = "#555";
          return;
        }
        btn.disabled = !1;
        btn.style.opacity = "";
        btn.style.cursor = "";
        btn.style.color = "";
        btn.style.borderColor = ki === val ? "#3498db" : "#444";
        btn.style.background =
          ki === val ? "rgba(52, 152, 219, 0.1)" : "#333";
      });
    };

    window.setTextSize = function (val) {
      appState.persistentTextSize = val;
      document.documentElement.style.setProperty(
        "--text-module-size",
        val,
      );
      Storage.setItem("fp_text_size", val);
      updateTextSizeUI();
    };

    window.updateTextSizeUI = function () {
      let val = appState.persistentTextSize || "1.8vh";
      let buttons = {
        "1.6vh": "btn-text-small",
        "1.8vh": "btn-text-medium",
        "2vh": "btn-text-large",
      };
      Object.keys(buttons).forEach((k) => {
        let btn = document.getElementById(buttons[k]);
        if (btn) {
          btn.style.borderColor = k === val ? "#3498db" : "#444";
          btn.style.background =
            k === val ? "rgba(52, 152, 219, 0.1)" : "#333";
        }
      });
    };

    window.setIconSize = function (val) {
      appState.persistentIconSize = val;
      document.documentElement.style.setProperty("--icon-scale", val);
      Storage.setItem("fp_icon_size", val);
      updateIconSizeUI();
    };

    window.updateIconSizeUI = function () {
      let val = appState.persistentIconSize || "1";
      let buttons = {
        0.7: "btn-icon-small",
        0.85: "btn-icon-medium",
        1: "btn-icon-large",
      };
      Object.keys(buttons).forEach((k) => {
        let btn = document.getElementById(buttons[k]);
        if (btn) {
          btn.style.borderColor = k === val ? "#3498db" : "#444";
          btn.style.background =
            k === val ? "rgba(52, 152, 219, 0.1)" : "#333";
        }
      });
    };

    // Hook into modal opening to update UI highlighting
    const wrappedOpenSubModal = function (id) {
      ae(id);
      if (id === "customization-modal") {
        updateGridModifierUI();
        updateTextSizeUI();
        updateIconSizeUI();
      }
      if (id === "btn-config-modal") {
        updateBtnStyleUI();
      }
      if (id === "diagnostics-modal") {
        void refreshSwitchbladeSettingsInfo();
      }
      if (id === "utilities-info-modal" || id === "offline-ready-modal") {
        void refreshOfflineReadyStatus();
      }
      if (id === "voxel-settings-modal") {
        void refreshVoxelSettingsPanel();
      }
      if (id === "tilt-settings-modal") {
        refreshTiltUi();
      }
      if (id === "dev-mode-modal") {
        refreshDeveloperModePanel();
      }
      if (id === "peek-history-modal") {
        updatePeekHistorySessionStatus();
        refreshTiltUi();
      }
    };

    window.openModuleSelector = zt;
    window.applySelectedTheme = function () {
      if (appState._selectedTheme) {
        if (
          appState.operationalMode === "jngl" &&
          appState._selectedTheme !== "jngl"
        ) {
          vibrate(100);
          return;
        }
        if (
          appState.isMikeGuestMode &&
          !["tactical", "tactical_terrain"].includes(appState._selectedTheme)
        ) {
          vibrate(100);
          return;
        }
        if (appState.isMnemojicGuestMode && appState._selectedTheme !== "emojis") {
          vibrate(100);
          return;
        }
        if (
          appState._selectedTheme !== "tactical_terrain" &&
          !appState.MODES_ORDER.includes(appState._selectedTheme)
        ) {
          appState.MODES_ORDER.push(appState._selectedTheme);
          Storage.setItem("fp_modes_order", JSON.stringify(appState.MODES_ORDER));
        }
        appState.currentMode = appState._selectedTheme;
        ensureModuleState(appState.currentMode);
        appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode);
        if (appState.currentModeIndex < 0 && appState.currentMode === "tactical_terrain") {
          appState.currentModeIndex = appState.MODES_ORDER.indexOf("tactical");
        }
        if (appState._selectedTheme === "camera") {
          xSyncCameraViewModeFromData();
        }

        // Refresh the dropdown in the background settings modal
        let select = document.getElementById("mode-select");
        if (select) {
          select.innerHTML = "";
          appState.MODES_ORDER.forEach((n) => {
            if (appState.isWatsonGuestMode && n !== "urban_shaman") return;
            if (appState.isMikeGuestMode && !["tactical", "tactical_terrain"].includes(n)) return;
            if (appState.isMnemojicGuestMode && n !== "emojis") return;
            let opt = document.createElement("option");
            opt.value = n;
            opt.text = ["user1", "user2", "user3", "user_photos", "camera"].includes(n)
              ? (appState.USER_NAMES[n] || n) + " \u270F\uFE0F"
              : n === "jngl"
                ? "JNGL"
                : n === "tactical"
                  ? "Tático"
                  : n === "tactical_terrain"
                    ? "Terreno"
                : n === "booktest_pages"
                  ? "Booktest (páginas)"
                : n === "booktest_words"
                  ? "Booktest (palavras)"
                : themePt(n);
            if (n === appState.currentMode) opt.selected = true;
            select.appendChild(opt);
          });
          if (
            appState.isMikeGuestMode &&
            !select.querySelector('option[value="tactical_terrain"]')
          ) {
            let opt = document.createElement("option");
            opt.value = "tactical_terrain";
            opt.text = "Terreno";
            if (appState.currentMode === "tactical_terrain") opt.selected = true;
            select.appendChild(opt);
          }
          select.value = appState._selectedTheme;
        }

        appState.currentModeIndex = appState.MODES_ORDER.indexOf(appState.currentMode);
        if (appState.currentModeIndex === -1) appState.currentModeIndex = 0;
      }
      K();
      ie("module-selector-modal"); // Return to settings
    };
    window.openForceItemModal = function () {
      let theme = appState._selectedTheme || appState.currentMode;
      appState._fiTheme = theme;
      document.getElementById("fi-theme-label").textContent =
        "TEMA: " + themePt(theme).toUpperCase();
      // Populate inputs from existing defaultForce
      let existing = appState.MODULE_STATES[theme]
        ? appState.MODULE_STATES[theme].defaultForce
        : "";
      let items = existing
        ? existing
          .split(",")
          .map((s) => s.trim())
          .filter((s) => s)
        : [AppConstants.BASE_DEFAULTS[theme] || ""];
      if (items.length === 0) items = [AppConstants.BASE_DEFAULTS[theme] || ""];
      let container = document.getElementById("fi-inputs-container");
      container.innerHTML = "";
      items.forEach((val, idx) => {
        window._addFiRow(container, val);
      });
      // Render grid
      window._renderFiGrid(theme);
      // Show modal
      [
        "module-selector-modal",
        "settings-modal",
        "logic-modal",
        "customization-modal",
      ].forEach((id) => {
        let el = document.getElementById(id);
        if (el) el.style.display = "none";
      });
      document.getElementById("force-item-modal").style.display = "flex";
    };
    function forceLabelPt(value) {
      const theme = appState._fiTheme || appState.currentMode;
      return ["cards", "numbers", "emojis"].includes(theme) ? value : itemPt(theme,value);
    }
    function forceValuePt(text) {
      const theme = appState._fiTheme || appState.currentMode;
      const entries = appState.DATA[theme]?.items || [];
      for (const entry of entries) {
        const id = typeof entry === "string" ? entry : entry?.n;
        if (id && String(forceLabelPt(id)).toLocaleLowerCase("pt-BR") === text.toLocaleLowerCase("pt-BR")) return id;
      }
      return text;
    }
    window._addFiRow = function (container, val) {
      let row = document.createElement("div");
      row.className = "force-input-row";
      let idx = container.children.length + 1;
      let input = document.createElement("input");
      input.type = "text";
      input.value = forceLabelPt(val || "");
      input.placeholder = "Item a forçar " + idx;
      input.addEventListener("focus", function () {
        window._fiFocusedInput = this;
      });
      let removeBtn = document.createElement("button");
      removeBtn.className = "fi-remove-btn";
      removeBtn.innerHTML = "&minus;";
      removeBtn.onclick = function () {
        if (container.children.length > 1) {
          row.remove();
        }
      };
      row.appendChild(input);
      row.appendChild(removeBtn);
      container.appendChild(row);
      window._fiFocusedInput = input;
    };
    window.addForceItemSlot = function () {
      let container = document.getElementById("fi-inputs-container");
      window._addFiRow(container, "");
    };
    window.removeForceItemSlot = function (idx) {
      let container = document.getElementById("fi-inputs-container");
      if (container.children.length > 1 && container.children[idx]) {
        container.children[idx].remove();
      }
    };
    window._renderFiGrid = function (theme) {
      let grid = document.getElementById("fi-grid");
      grid.innerHTML = "";
      let data = appState.DATA[theme];
      if (!data) return;
      /* user_photos: only caption list for force pickers. Add/manage images in Select theme → Edit only. */
      if (theme === "user_photos" || theme === "camera") {
        grid.style.gridTemplateColumns = "repeat(2, 1fr)";
        let items =
          data.items && data.items.length
            ? data.items
            : theme === "camera"
              ? ["(Sem foto, toque em Nova foto abaixo da grade e use o obturador)"]
              : ["(Para adicionar fotos, abra Escolher tema → Minhas fotos → Editar)"];
        items.forEach((item) => {
          let cell = document.createElement("div");
          cell.className = "force-item-cell";
          cell.textContent = ["emojis","numbers"].includes(theme) ? item : itemPt(theme,item);
          cell.onclick = () => window._selectFiItem(item);
          grid.appendChild(cell);
        });
        return;
      }
      // Cards special case
      if (theme === "cards") {
        let suits = ["\u2660", "\u2665", "\u2663", "\u2666"];
        let values = [
          "A",
          "2",
          "3",
          "4",
          "5",
          "6",
          "7",
          "8",
          "9",
          "10",
          "J",
          "Q",
          "K",
        ];
        grid.style.gridTemplateColumns = "repeat(4, 1fr)";
        values.forEach((v) => {
          suits.forEach((s) => {
            let label = v + s;
            let cell = document.createElement("div");
            cell.className = "force-item-cell";
            cell.style.color =
              s === "\u2665" || s === "\u2666" ? "#e74c3c" : "#fff";
            cell.textContent = label;
            cell.onclick = () => window._selectFiItem(label);
            grid.appendChild(cell);
          });
        });
        return;
      }
      // Colors
      if (theme === "colors") {
        grid.style.gridTemplateColumns = "repeat(3, 1fr)";
        data.items.forEach((c) => {
          let cell = document.createElement("div");
          cell.className = "force-item-cell";
          cell.style.flexDirection = "column";
          cell.innerHTML = `<div style="width:30px;height:30px;border-radius:50%;background:${c};border:1px solid #555;"></div><div class="fi-label">${c}</div>`;
          cell.onclick = () => window._selectFiItem(c);
          grid.appendChild(cell);
        });
        return;
      }
      // Object items (flags, starsigns, runes, chess, esp)
      if (
        data.items &&
        data.items.length > 0 &&
        typeof data.items[0] === "object"
      ) {
        grid.style.gridTemplateColumns = "repeat(4, 1fr)";
        data.items.forEach((item) => {
          let cell = document.createElement("div");
          cell.className = "force-item-cell";
          cell.style.flexDirection = "column";
          cell.style.fontSize = "1.6vh";
          if (item.svg) {
            cell.innerHTML = `<div style="height:30px;display:flex;align-items:center;">${item.svg.replace('class="esp-svg"', 'style="height:25px;display:block;"')}</div><div class="fi-label">${itemPt(theme,item.n)}</div>`;
          } else if (item.appState) {
            cell.innerHTML = `<span style="font-size:3vh;">${item.appState}</span><div class="fi-label">${itemPt(theme,item.n)}</div>`;
          } else {
            cell.textContent = itemPt(theme,item.n);
          }
          cell.onclick = () => window._selectFiItem(item.n);
          grid.appendChild(cell);
        });
        return;
      }
      // Sprite-based modules (perCellBlobs / user_photos: use string list below; photos only in My photos → Edit)
      if (data.src || data.sources) {
        grid.style.gridTemplateColumns = "repeat(2, 1fr)";
        let fullBleedSprite =
          theme === "fish" ||
          theme === "minecraft" ||
          theme === "tactical" ||
          theme === "urban_shaman";
        if (isSportCompositeTheme(theme)) ensureFootballNationFont();
        data.items.forEach((name, idx) => {
          let cell = document.createElement("div");
          cell.className =
            "force-item-cell" +
            (fullBleedSprite ? " force-item-cell--fullbleed-sprite" : "") +
            (isSportCompositeTheme(theme) ? " force-item-cell--football-nations" : "");
          cell.style.flexDirection = "column";
          cell.style.padding = "4px 2px";
          if (isSportCompositeTheme(theme)) {
            cell.style.background =
              "linear-gradient(180deg, rgba(27, 75, 165, 0.99) 0%, rgba(14, 48, 117, 0.99) 100%)";
            cell.style.borderRadius = "8px";
            cell.innerHTML = footballNationTileHtml(name, idx, data);
          } else {
            let imgSrc, cols, rows, localIdx;
            if (data.sources) {
              let perSheet = data.sources[0].cols * data.sources[0].rows;
              let sheetIdx = Math.floor(idx / perSheet);
              let sheet = data.sources[sheetIdx] || data.sources[0];
              imgSrc = sheet.src;
              cols = sheet.cols;
              rows = sheet.rows;
              localIdx = idx % perSheet;
            } else {
              imgSrc = data.src;
              cols = data.cols || 5;
              rows = data.rows || 5;
              localIdx = idx;
            }
            let row = Math.floor(localIdx / cols);
            let col = localIdx % cols;
            let bgX = cols > 1 ? (col / (cols - 1)) * 100 : 0;
            let bgY = rows > 1 ? (row / (rows - 1)) * 100 : 0;
            let bgColor = (theme === "science" || theme === "dead_or_alive" || theme === "jngl") ? "#fff" : theme === "tactical" ? "#000" : "transparent";
            let labelStyle = (theme === "science" || theme === "dead_or_alive" || theme === "jngl") ? "color:#333;font-weight:700;" : theme === "tactical" ? "color:#39ff14;font-weight:600;" : "color:#aaa;";
            cell.style.backgroundColor = bgColor;
            cell.style.borderRadius = "6px";
            cell.innerHTML = `<img src="${AppConstants.TRANSPARENT_PXL}" class="fi-sprite" style="background-image:url('${imgSrc}');background-size:${cols * 100}% ${rows * 100}%;background-position:${bgX}% ${bgY}%;"><div class="fi-label" style="${labelStyle}">${shamanNoteEscape(itemPt(theme,name))}</div>`;
          }
          cell.onclick = () => window._selectFiItem(name);
          grid.appendChild(cell);
        });
        if (isSportCompositeTheme(theme)) scheduleFitFootballNationNames(grid);
        return;
      }
      // Simple string items (emojis, numbers, user lists, …)
      grid.style.gridTemplateColumns =
        theme === "emojis" ? "repeat(4, 1fr)" : "repeat(1, 1fr)";
      data.items.forEach((item) => {
        let cell = document.createElement("div");
        cell.className = "force-item-cell";
        cell.textContent = ["emojis","numbers"].includes(theme) ? item : itemPt(theme,item);
        cell.onclick = () => window._selectFiItem(item);
        grid.appendChild(cell);
      });
    };
    window._selectFiItem = function (value) {
      // Fill the focused input, or the last input
      let container = document.getElementById("fi-inputs-container");
      let inputs = container.querySelectorAll("input");
      let target = window._fiFocusedInput;
      if (!target || !container.contains(target)) {
        target = inputs[inputs.length - 1];
      }
      if (target) {
        target.value = forceLabelPt(value);
        target.focus();
      }
    };
    window.saveForceItems = function () {
      let container = document.getElementById("fi-inputs-container");
      let inputs = container.querySelectorAll("input");
      let values = Array.from(inputs)
        .map((i) => forceValuePt(i.value.trim()))
        .filter((v) => v);
      let theme = appState._fiTheme || appState.currentMode;
      if (values.length === 0) values = [AppConstants.BASE_DEFAULTS[theme] || ""];
      let joined = values.join(",");
      appState.MODULE_STATES[theme].defaultForce = joined;
      appState.MODULE_STATES[theme].forceSeqIndex = values.length > 1 ? 0 : -1;
      appState.MODULE_STATES[theme].forceSeqSig =
        values.length > 1 ? values.map((x) => String(x).trim()).join("\n") : null;
      appState.MODULE_STATES[theme].forceValue = canonicalListForceValue(
        theme,
        values[0],
      );
      // Persist
      let forces = {};
      Object.keys(appState.MODULE_STATES).forEach((k) => {
        if (appState.MODULE_STATES[k].defaultForce !== AppConstants.BASE_DEFAULTS[k]) {
          forces[k] = appState.MODULE_STATES[k].defaultForce;
        }
      });
      Storage.setItem("fp_module_forces", JSON.stringify(forces));
      // Close and go back to theme selector
      document.getElementById("force-item-modal").style.display = "none";
      document.getElementById("module-selector-modal").style.display =
        "flex";
    };
    window.closeForceItemModal = function () {
      document.getElementById("force-item-modal").style.display = "none";
      document.getElementById("module-selector-modal").style.display =
        "flex";
    };

    window.openModeSelector = jt;
    window.openUserMemdeckEditor = openUserMemdeckEditor;
    window.closeUserMemdeckEditor = closeUserMemdeckEditor;
    window.saveUserMemdeckEditor = saveUserMemdeckEditor;
    window.openFmpSetEditor = () => void openFmpSetEditor();
    window.openUserPhotosEditor = openUserPhotosEditor;
    window.closeUserPhotosEditor = closeUserPhotosEditor;
    window.saveUserPhotosEditor = saveUserPhotosEditor;
    window.openBooktestEditor = openBooktestEditor;
    window.closeBooktestEditor = closeBooktestEditor;
    window.saveBooktestEditor = saveBooktestEditor;
    window.booktestEditorAddRow = booktestEditorAddRow;
    window.booktestEditorAddBook = booktestEditorAddBook;
    window.booktestEditorTriggerImport = booktestEditorTriggerImport;
    document
      .getElementById("booktest-import-file")
      ?.addEventListener("change", booktestEditorOnImportFile);
    window.openSubModal = wrappedOpenSubModal;
    window.closeSubModal = ie;
    window.closeSettingsHelpModal = closeSettingsHelpModal;
    window.installPWA = eo;
    window.dismissPWABanner = to;
    window.factoryReset = qt;
    window.saveSettings = Q;
    window.handleModeChange = Ot;
    window.openCreditsModal = Xt;
    window.closeCreditsModal = Zt;
    window.closeAddonPurchaseModal = Qe;
    window.openReorderModal = ho;
    window.closeReorderModal = go;
    window.moveMode = moveMode;
    window.toggleModeHidden = toggleModeHidden;
    window.openBtnConfigModal = ao;
    window.closeBtnConfigModal = Tt;
    window.handleBtnTypeChange = wt;
    window.saveBtnConfig = io;
    window.openCustomModal = yo;
    window.saveCustomList = Mo;
    window.closeCustomModal = Rt;
    window.exportConfig = Yt;
    window.triggerImport = Kt;
    window.importConfig = Qt;
    window.resetPeekHistory = no;
    window.clearPeekHistory = clearPeekHistoryOnly;
    window.handleSlideToReset = handlePeekHistoryResetSlider;
    window.handleSlideToResetRelease = handlePeekHistoryResetSliderRelease;
    window.closePeekHistoryModal = le;
    window.addEventListener("online", () => {
      void refreshOfflineReadyStatus();
    });
    window.addEventListener("offline", () => {
      void refreshOfflineReadyStatus();
    });
    void refreshOfflineReadyStatus();
    window.__sbLockscreenQuintaContext = () => ({
      peekHistory: appState.peekHistory,
      currentMode: appState.currentMode,
    });
    window.updateSettingsVisibility = K;
    window.applySettingsUnlockCode = async function () {
      let t = document.getElementById("settings-unlock-code-input"),
        n = document.getElementById("settings-unlock-code-msg");
      if (!t || !n || typeof window.applySwitchbladeUnlockInput !== "function") return;
      (n.hidden = !0),
        (n.textContent = "");
      let i = await window.applySwitchbladeUnlockInput(t.value, n);
      if (i) {
        t.value = "";
        (n.textContent =
          "Acesso salvo. Reabra os menus para ver os novos temas e modos"),
          (n.style.color = "#2ecc71"),
          (n.hidden = !1),
          K(),
          jt(),
          zt();
      } else (n.style.color = "#e74c3c"), (n.hidden = !n.textContent);
    };
    window.applyDeveloperUnlockCode = async function () {
      const input = document.getElementById("dev-mode-code-input");
      const msg = document.getElementById("dev-mode-msg");
      if (!input || !msg) return;
      msg.hidden = true;
      msg.textContent = "";
      const ok = await unlockDevModeWithCode(input.value);
      if (ok) {
        input.value = "";
        msg.textContent =
          "Acesso de desenvolvedor salvo neste aparelho, use o botão para ativar ou desativar";
        msg.style.color = "#2ecc71";
        msg.hidden = false;
        refreshDeveloperModePanel();
      } else {
        msg.textContent = "Código de desenvolvedor inválido";
        msg.style.color = "#e74c3c";
        msg.hidden = false;
      }
    };
    window.toggleDeveloperModeActive = function () {
      if (!isDevModeUnlocked()) return;
      setDevModeActive(!isDevModeActive());
      refreshDeveloperModePanel();
    };
    window.downloadVoxelSpeechPack = async function () {
      const msg = document.getElementById("voxel-settings-msg");
      if (msg) {
        msg.textContent = "Baixando o pacote de voz do Voxel…";
        msg.style.color = "#ccc";
        msg.hidden = false;
      }
      const v = encodeURIComponent(
        (typeof window !== "undefined" && window.__SB_APP_VERSION) || "dev",
      );
      const localeMod = await import(`./voxel/voxel-locale.js?v=${v}`);
      const locale = localeMod.getVoxelSpeechLocale();
      appState.voxelSpeechLocale = locale;
      const { ensureVoxelSpeechPackReady } = await import(`./voxel/voxel-pack.js?v=${v}`);
      const result = await ensureVoxelSpeechPackReady(true, locale);
      if (msg) {
        msg.textContent = result.ready
          ? `Pacote de voz em ${localeMod.getVoxelSpeechLocaleConfig(result.locale || locale).label} pronto para uso offline`
          : result.message || "Falha no download";
        msg.style.color = result.ready ? "#2ecc71" : "#e74c3c";
        msg.hidden = false;
      }
      void refreshVoxelSettingsPanel();
    };
    window.applyVoxelSpeechLocale = async function (nextLocale) {
      const msg = document.getElementById("voxel-settings-msg");
      if (msg) {
        msg.hidden = true;
        msg.textContent = "";
      }
      await applyVoxelSpeechLocaleChange(nextLocale);
      if (msg) {
        const v = encodeURIComponent(
          (typeof window !== "undefined" && window.__SB_APP_VERSION) || "dev",
        );
        const localeMod = await import(`./voxel/voxel-locale.js?v=${v}`);
        const loc = localeMod.getVoxelSpeechLocale();
        appState.voxelSpeechLocale = loc;
        msg.textContent = `Idioma definido como ${localeMod.getVoxelSpeechLocaleConfig(loc).label}. Baixe o pacote de voz se ainda não tiver feito isso`;
        msg.style.color = "#ccc";
        msg.hidden = false;
      }
    };
    window.applyVoxelRelaxedRecognition = async function (enabled) {
      await applyVoxelRelaxedRecognitionChange(enabled);
    };
    window.applyVoxelRotationLockSensitivity = async function (value) {
      await applyVoxelRotationLockSensitivityChange(value);
    };
    window.revokeDeveloperAccess = function () {
      if (
        !confirm(
          "Revogar o acesso de desenvolvedor neste dispositivo? Será necessário digitar o código novamente",
        )
      ) {
        return;
      }
      revokeDevModeAccess();
      const msg = document.getElementById("dev-mode-msg");
      if (msg) {
        msg.textContent = "Acesso de desenvolvedor removido deste aparelho";
        msg.style.color = "#aaa";
        msg.hidden = false;
      }
      refreshDeveloperModePanel();
    };
    refreshDeveloperModePanel();
    window.selectOpMode = vt;

    document.addEventListener("click", (ev) => {
      const target =
        ev.target instanceof Element
          ? ev.target.closest(".settings-help-btn")
          : null;
      if (!target) return;
      const helpId = target.getAttribute("data-help-id");
      if (!helpId) return;
      openSettingsHelpModal(helpId);
    });

    // Final UI refresh
    updateGridModifierUI();
    updateTextSizeUI();
    updateBtnStyleUI();
    updateIconSizeUI();
  }); // Close Vt factory
  Eo();
