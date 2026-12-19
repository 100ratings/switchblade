/**
 * @file grid-tap-contract.js
 * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Single owner for cross-theme grid tap fundamentals (select, deselect, quad-tap, cards rank prime).
 * @depends Injected deps from app-main at init (appState, DOM sync, force refresh).
 * @sideEffects DOM classList + appState fields when handlers run.
 */

export const TILE_TAP_CONTRACT_REVISION = "tile-tap-v4";

/**
 * @param {object} deps
 * @param {() => object} deps.getAppState
 * @param {() => void} deps.syncSelectedPeekUI
 * @param {(pattern: number | number[]) => void} deps.vibrate
 * @param {(mode: string | null | undefined, item: object | null) => void} deps.setModuleLastPeek
 * @param {(mode: string, raw: string) => string} deps.canonicalListForceValue
 * @param {() => void} deps.refreshForceZone
 * @param {() => void} deps.renderGrid
 * @param {(raw: string) => object} deps.createGridItemObject
 */
export function createGridTapContract(deps) {
  const {
    getAppState,
    syncSelectedPeekUI,
    vibrate,
    setModuleLastPeek,
    canonicalListForceValue,
    refreshForceZone,
    renderGrid,
    createGridItemObject,
  } = deps;

  function clearGridTileSelectionHighlights() {
    document
      .querySelectorAll(".selected, .selected-color, .selected-pateo")
      .forEach((el) =>
        el.classList.remove("selected", "selected-color", "selected-pateo"),
      );
    syncSelectedPeekUI();
  }

  function getGridTileSelectionClass() {
    const appState = getAppState();
    return appState.currentMode === "colors" ? "selected-color" : "selected";
  }

  function applyGridTileSelection(tile) {
    if (!tile) return;
    document
      .querySelectorAll(".selected, .selected-color, .selected-pateo")
      .forEach((el) => {
        if (el !== tile) {
          el.classList.remove("selected", "selected-color", "selected-pateo");
        }
      });
    tile.classList.add(getGridTileSelectionClass());
    syncSelectedPeekUI();
  }

  /** Quad-tap force: four consecutive taps on the same tile (any pace). */
  function resetConsecutiveSameTileTaps() {
    const appState = getAppState();
    appState._consecTapKey = null;
    appState._consecTapCount = 0;
  }

  function noteConsecutiveSameTileTap(tile) {
    const appState = getAppState();
    const key = String(tile?.dataset?.value || "");
    if (!key) {
      resetConsecutiveSameTileTaps();
      return 0;
    }
    if (appState._consecTapKey === key) {
      appState._consecTapCount = (appState._consecTapCount || 0) + 1;
    } else {
      appState._consecTapKey = key;
      appState._consecTapCount = 1;
    }
    return appState._consecTapCount;
  }

  function applyQuadTapTargetedForce(tile) {
    const appState = getAppState();
    appState.MODULE_STATES[appState.currentMode].forceValue = canonicalListForceValue(
      appState.currentMode,
      tile.dataset.value,
    );
    appState.forceHasBeenUsed = !1;
    refreshForceZone();
    renderGrid();
    tile.classList.add("force-set-confirm");
    vibrate([50, 50, 50, 50]);
    const forced = createGridItemObject(
      appState.MODULE_STATES[appState.currentMode].forceValue,
    );
    if (forced && forced.text) {
      appState.peekHistory = appState.peekHistory.filter((c) => c !== forced.text);
    }
    setModuleLastPeek(appState.currentMode, null);
    setTimeout(() => {
      tile.classList.remove("force-set-confirm");
      renderGrid();
    }, 300);
    appState.tileTapCount = 0;
    appState.lastTappedBox = null;
    appState.lastTappedTileKey = null;
    resetConsecutiveSameTileTaps();
  }

  /**
   * Peek/full-range tap preamble: same-tile deselect; switch clears previous highlight only.
   * Radial deselect applies the corner cue. Foolproof keeps lastPeek for shuffle placement.
   * @returns {"deselected"|"continue"}
   */
  function peekTileTapPreamble(tappedTile) {
    const appState = getAppState();
    if (!tappedTile) return "continue";
    const prev = document.querySelector(
      ".selected, .selected-color, .selected-pateo",
    );
    if (prev === tappedTile) {
      prev.classList.remove("selected", "selected-color", "selected-pateo");
      if (appState.peekSystem === "radial") {
        document
          .querySelectorAll(".radial-peek")
          .forEach((el) => el.classList.remove("radial-peek"));
        tappedTile.classList.add("radial-peek");
      } else if (appState.peekSystem !== "foolproof") {
        setModuleLastPeek(appState.currentMode, null);
      }
      vibrate(40);
      syncSelectedPeekUI();
      return "deselected";
    }
    if (prev) {
      prev.classList.remove("selected", "selected-color", "selected-pateo");
      syncSelectedPeekUI();
    }
    return "continue";
  }

  function cardsClearPendingRankPrime() {
    const appState = getAppState();
    appState.pendingCardValue = null;
    appState.pendingCardPrimeTile = null;
    document
      .querySelectorAll(".force-prime")
      .forEach((el) => el.classList.remove("force-prime"));
  }

  function cardsPrimeRankFromDoubleTap(tile, isDoubleTap) {
    const appState = getAppState();
    if (!tile || appState.currentMode !== "cards") return false;
    if (!isDoubleTap) return false;
    const val = String(tile.dataset.value || "");
    if (val.length < 2) return false;
    clearGridTileSelectionHighlights();
    document
      .querySelectorAll(".force-prime")
      .forEach((el) => el.classList.remove("force-prime"));
    appState.pendingCardValue = val.substring(0, val.length - 1);
    appState.pendingCardPrimeTile = tile;
    appState.tileTapCount = 0;
    appState.lastTappedBox = null;
    appState.lastTappedTileKey = null;
    vibrate([30, 30]);
    return true;
  }

  function cardsHasPendingRankPrime() {
    const appState = getAppState();
    return (
      appState.currentMode === "cards" &&
      appState.pendingCardValue != null &&
      appState.pendingCardValue !== "" &&
      appState.pendingCardPrimeTile != null
    );
  }

  /**
   * Cards: double-tap rank prime, then single-tap different tile for suit → sets forceValue.
   * @param {HTMLElement} tile
   * @param {{ isDoubleTap?: boolean, onForceSet?: () => void }} [opts]
   * @returns {boolean} true when the tap was consumed
   */
  function tryCardsRankSuitForcePriming(tile, { isDoubleTap = false, onForceSet } = {}) {
    const appState = getAppState();
    if (!tile || appState.currentMode !== "cards") return false;
    if (cardsPrimeRankFromDoubleTap(tile, isDoubleTap)) return true;
    if (!cardsHasPendingRankPrime() || appState.pendingCardPrimeTile === tile) {
      return false;
    }
    const raw = String(tile.dataset.value || "");
    const suit = raw.substring(raw.length - 1);
    if (!suit) return false;
    if (!appState.pendingCardValue) {
      const primeRaw = String(appState.pendingCardPrimeTile.dataset.value || "");
      appState.pendingCardValue = primeRaw.slice(0, -1);
    }
    const combined = appState.pendingCardValue + suit;
    appState.MODULE_STATES[appState.currentMode].forceValue = combined;
    if (typeof onForceSet === "function") onForceSet();
    cardsClearPendingRankPrime();
    renderGrid();
    tile.classList.add("force-set-confirm");
    vibrate([50, 50, 50, 50]);
    setTimeout(() => {
      tile.classList.remove("force-set-confirm");
      renderGrid();
    }, 300);
    return true;
  }

  return {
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
  };
}

try {
  if (typeof window !== "undefined") {
    window.__SB_TILE_TAP_CONTRACT_REVISION = TILE_TAP_CONTRACT_REVISION;
  }
} catch {
  /* ignore */
}
