/**
 * @file fmp-session.js
 * @purpose FMP operational mode: source grid, album swipe, select-all, 180° rotate reveal.
 */

const REVEAL_ALBUM_INDEX = 2;
const ROTATE_STAGGER_MS = 140;

/** @type {any} */
let _appState = null;
/** @type {"source" | "albums"} */
let _phase = "source";
/** @type {string | null} */
let _targetStem = null;
/** @type {Array<{ kind: string, stem: string | null, items: string[], urls: string[], title: string }>} */
let _pages = [];
let _albumIndex = 0;
/** @type {boolean[]} */
let _selected = Array(16).fill(false);
/** Per-tile 180° state — independent of selection ticks. */
let _rotatedFlags = Array(16).fill(false);
/** @type {string | null} */
let _zoomStemOrTile = null;
let _zoomWasSource = false;
/** True after the performer reaches the reveal album (rotate / tell page). */
let _revealDone = false;
/** @type {string} */
let _depsPinVer = "";
/** @type {any} */
let _cachedDeps = null;
let _renderGrid = null;

function getFmpAppVersionForImport() {
  const v =
    (typeof window !== "undefined" && window.__SB_APP_VERSION) ||
    (typeof window !== "undefined" && window.__SB_BOOTSTRAP_VERSION) ||
    "dev";
  return encodeURIComponent(String(v));
}

async function loadFmpDeps() {
  const ver = getFmpAppVersionForImport();
  if (_depsPinVer && _depsPinVer !== ver) {
    try {
      const prev = await import(`./fmp-deps.js?v=${_depsPinVer}`);
      prev.clearFmpDepsCache?.();
    } catch {
      /* ignore */
    }
    _cachedDeps = null;
  }
  _depsPinVer = ver;
  if (_cachedDeps) return _cachedDeps;
  const mod = await import(`./fmp-deps.js?v=${ver}`);
  _cachedDeps = await mod.loadFmpDeps();
  return _cachedDeps;
}

function vibrate(ms) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch {
    /* ignore */
  }
}

function ensureSlot(appState) {
  const slot = appState?.DATA?.fmp;
  if (!slot) return null;
  if (!Array.isArray(slot.items) || slot.items.length !== 16) {
    slot.items = Array.from({ length: 16 }, () => "Foto");
  }
  if (!Array.isArray(slot._objectUrls) || slot._objectUrls.length !== 16) {
    slot._objectUrls = Array(16).fill(null);
  }
  slot.gridCols = 4;
  slot.gridRows = 4;
  return slot;
}

function currentPage() {
  return _pages[_albumIndex] || null;
}

function applyPage(catalog) {
  if (!_appState) return;
  const slot = ensureSlot(_appState);
  if (!slot) return;
  if (_phase === "source") {
    slot.items = catalog.fmpSourceItems();
    slot._objectUrls = catalog.fmpSourceUrls();
    return;
  }
  const page = currentPage();
  if (!page) {
    slot.items = catalog.fmpSourceItems();
    slot._objectUrls = catalog.fmpSourceUrls();
    return;
  }
  slot.items = page.items.slice();
  slot._objectUrls = page.urls.slice();
}

function paintChrome(catalog, chrome, syncOpts) {
  chrome.setFmpChromeVisible(true);
  chrome.setFmpBottomActionsVisible(true);
  chrome.setFmpNavEnabled(true, true);
  if (_phase === "source") {
    chrome.setFmpAlbumTitle(catalog.FMP_SOURCE_TITLE);
  } else {
    const page = currentPage();
    chrome.setFmpAlbumTitle(page?.title || catalog.FMP_SOURCE_TITLE);
  }
  chrome.syncFmpTileChrome(_selected, _rotatedFlags, syncOpts);
}

function rerender(catalog, chrome) {
  applyPage(catalog);
  if (typeof _renderGrid === "function") _renderGrid();
  paintChrome(catalog, chrome);
}

function resetSelection() {
  _selected = Array(16).fill(false);
  _rotatedFlags = Array(16).fill(false);
}

function resetTrickState() {
  _targetStem = null;
  _pages = [];
  _albumIndex = 0;
  _revealDone = false;
}

function noteRevealProgress() {
  if (_phase !== "albums") return;
  const page = currentPage();
  if (page?.kind === "reveal") _revealDone = true;
}

function diagonalStaggerSteps(indices, cols = 4) {
  const groups = new Map();
  for (const i of indices) {
    const diag = Math.floor(i / cols) + (i % cols);
    if (!groups.has(diag)) groups.set(diag, []);
    groups.get(diag).push(i);
  }
  const steps = Array(16).fill(-1);
  [...groups.keys()]
    .sort((a, b) => a - b)
    .forEach((diag, seq) => {
      for (const i of groups.get(diag)) steps[i] = seq;
    });
  return steps;
}

function buildAlbumPages(catalog) {
  const pages = [];
  for (let i = 0; i < catalog.fmpActiveStems().length; i++) {
    const base = catalog.FMP_ALBUM_TITLE;
    if (i === REVEAL_ALBUM_INDEX && _targetStem) {
      pages.push({
        kind: "reveal",
        stem: _targetStem,
        items: catalog.fmpAlbumItems(_targetStem),
        urls: catalog.fmpAlbumUrls(_targetStem),
        title: base + catalog.FMP_TELL_SUFFIX,
      });
    } else {
      const decoy = catalog.fmpRandomAlbum(16);
      pages.push({
        kind: "decoy",
        stem: null,
        items: decoy.items,
        urls: decoy.urls,
        title: base,
      });
    }
  }
  _pages = pages;
}

function stemFromSourceValue(value) {
  return String(value || "").trim();
}

export function isFmpSessionActive() {
  return !!(
    _appState &&
    _appState.operationalMode === "fmp" &&
    _appState.currentMode === "fmp"
  );
}

export function getFmpPhase() {
  return _phase;
}

export function enterFmpMode(appState, renderGrid) {
  _appState = appState;
  _renderGrid = typeof renderGrid === "function" ? renderGrid : null;
  _phase = "source";
  _targetStem = null;
  _pages = [];
  _albumIndex = 0;
  _zoomStemOrTile = null;
  _zoomWasSource = false;
  _revealDone = false;
  resetSelection();
  void loadFmpDeps().then(async (d) => {
    try {
      window.reloadFmpCustomCatalog = reloadFmpCustomCatalog;
    } catch {
      /* ignore */
    }
    try {
      const runtime = await d.store.loadFmpCustomRuntime();
      d.catalog.applyFmpRuntimeCatalog(runtime);
    } catch {
      d.catalog.applyFmpRuntimeCatalog(null);
    }
    d.chrome.bindFmpChrome({
      onCollections: () => {
        void goToSource();
      },
      onSelect: () => {
        void toggleSelectAll();
      },
      onSelectAll: () => {
        void toggleSelectAll();
      },
      onRotate: () => {
        void rotateSelected();
      },
      onPrev: () => {
        void goPrev();
      },
      onNext: () => {
        void goNext();
      },
      onZoomClose: () => {
        void closeZoom();
      },
    });
    rerender(d.catalog, d.chrome);
    try {
      if (typeof window.ensureSwitchbladeOfflinePacks === "function") {
        void window.ensureSwitchbladeOfflinePacks();
      }
    } catch {
      /* ignore */
    }
  });
}

export async function reloadFmpCustomCatalog() {
  const d = await loadFmpDeps();
  try {
    const runtime = await d.store.loadFmpCustomRuntime();
    d.catalog.applyFmpRuntimeCatalog(runtime);
  } catch {
    d.catalog.applyFmpRuntimeCatalog(null);
  }
  if (!isFmpSessionActive()) return;
  _phase = "source";
  resetTrickState();
  resetSelection();
  rerender(d.catalog, d.chrome);
}

export async function leaveFmpMode(_reason) {
  const d = _cachedDeps;
  d?.chrome?.closeFmpZoom?.();
  d?.chrome?.setFmpChromeVisible?.(false);
  const title = document.querySelector(".urban_shaman-header .urban_shaman-title");
  if (title) title.textContent = "Momentos";
  _phase = "source";
  resetTrickState();
  resetSelection();
  _appState = null;
  _renderGrid = null;
}

async function goToSource() {
  const d = await loadFmpDeps();
  _phase = "source";
  resetSelection();
  if (_revealDone) {
    resetTrickState();
  }
  d.chrome.closeFmpZoom();
  rerender(d.catalog, d.chrome);
  vibrate(30);
}

async function enterAlbums(startIndex = 0) {
  if (!_targetStem) return;
  const d = await loadFmpDeps();
  buildAlbumPages(d.catalog);
  _phase = "albums";
  const last = Math.max(0, _pages.length - 1);
  _albumIndex = startIndex < 0 ? last : Math.min(startIndex, last);
  resetSelection();
  noteRevealProgress();
  d.chrome.closeFmpZoom();
  rerender(d.catalog, d.chrome);
  vibrate(30);
}

async function goPrev() {
  if (!isFmpSessionActive()) return;
  const d = await loadFmpDeps();
  if (d.chrome.isFmpZoomOpen()) {
    await closeZoom();
    return;
  }
  if (_phase === "source") {
    if (!_targetStem) return;
    await enterAlbums(-1);
    return;
  }
  if (_albumIndex <= 0) {
    await goToSource();
    return;
  }
  _albumIndex -= 1;
  resetSelection();
  noteRevealProgress();
  rerender(d.catalog, d.chrome);
  vibrate(30);
}

async function goNext() {
  if (!isFmpSessionActive()) return;
  const d = await loadFmpDeps();
  if (d.chrome.isFmpZoomOpen()) {
    await closeZoom();
    return;
  }
  if (_phase === "source") {
    if (!_targetStem) return;
    await enterAlbums(0);
    return;
  }
  if (_albumIndex >= _pages.length - 1) {
    await goToSource();
    return;
  }
  _albumIndex += 1;
  resetSelection();
  noteRevealProgress();
  rerender(d.catalog, d.chrome);
  vibrate(30);
}

async function toggleSelectAll() {
  const allOn = _selected.every(Boolean);
  _selected = Array(16).fill(!allOn);
  const d = await loadFmpDeps();
  d.chrome.syncFmpTileChrome(_selected, _rotatedFlags);
  vibrate(30);
}

async function rotateSelected() {
  const targets = [];
  if (_selected.some(Boolean)) {
    _selected.forEach((on, i) => {
      if (on) targets.push(i);
    });
  } else {
    for (let i = 0; i < 16; i++) targets.push(i);
  }
  for (const i of targets) {
    _rotatedFlags[i] = !_rotatedFlags[i];
  }
  _selected = Array(16).fill(false);
  noteRevealProgress();
  const d = await loadFmpDeps();
  d.chrome.syncFmpTileChrome(_selected, _rotatedFlags, {
    staggerMs: ROTATE_STAGGER_MS,
    staggerStep: diagonalStaggerSteps(targets),
  });
  vibrate(40);
}

async function closeZoom() {
  const d = await loadFmpDeps();
  _zoomStemOrTile = null;
  _zoomWasSource = false;
  d.chrome.closeFmpZoom();
}

export async function onFmpTileTap(tile) {
  if (!isFmpSessionActive()) return;
  const d = await loadFmpDeps();
  if (d.chrome.isFmpZoomOpen()) {
    await closeZoom();
    return;
  }
  const boxes = Array.from(document.querySelectorAll("#grid-container > .box"));
  const idx = boxes.indexOf(tile);
  if (idx < 0) return;
  let peekTarget = null;
  if (_phase === "source") {
    const stem = stemFromSourceValue(tile.dataset.value);
    const prevTarget = _targetStem;
    if (stem) _targetStem = stem;
    if (_targetStem && _targetStem !== prevTarget) {
      peekTarget = {
        stem: _targetStem,
        url: d.catalog.fmpSourceUrl(_targetStem),
      };
    }
  }
  try {
    if (typeof window.openSpriteZoomOverlay === "function") {
      window.openSpriteZoomOverlay(tile);
    }
  } catch {
    /* ignore */
  }
  paintChrome(d.catalog, d.chrome);
  vibrate(40);
  return peekTarget;
}

/**
 * @param {"left" | "right"} dir
 * @returns {boolean} true if the swipe was consumed
 */
export async function onFmpSwipe(dir) {
  if (!isFmpSessionActive()) return false;
  if (dir === "left") await goNext();
  else await goPrev();
  return true;
}

export async function resetFmpOnShuffle() {
  if (!isFmpSessionActive()) return;
  const d = await loadFmpDeps();
  _phase = "source";
  resetTrickState();
  resetSelection();
  d.chrome.closeFmpZoom();
  rerender(d.catalog, d.chrome);
}

export function afterFmpGridRender() {
  if (!isFmpSessionActive() || !_cachedDeps) return;
  paintChrome(_cachedDeps.catalog, _cachedDeps.chrome);
}
