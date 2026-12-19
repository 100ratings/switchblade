/**
 * @file tilt-nav.js
 * @purpose TILT operational mode: tap sets level; tilt moves a cursor; tile under cursor is selected.
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends ./config/tilt-nav-constants.js
 * @sideEffects deviceorientation listener; switchblade-tilt-session-changed event.
 */

import {
  TILT_NAV_KIND_TILT,
  TILT_NAV_KIND_TICKER,
  TILT_SENSITIVITY_MIN,
  TILT_SENSITIVITY_MAX,
} from "./config/tilt-nav-constants.js";

export const TILT_NAV_REVISION = "tilt-nav-v34";

export {
  TILT_NAV_KIND_TILT,
  TILT_NAV_KIND_TICKER,
  TILT_SENSITIVITY_MIN,
  TILT_SENSITIVITY_MAX,
};

const STILLNESS_MS = 2000;
const MAX_TILT_DELTA = 35;
const TILT_CURSOR_ID = "tilt-nav-cursor";
const TILT_CURSOR_RADIUS = 12;

let _sessionActive = false;
let _baselineHoriz = null;
let _baselineVert = null;
let _awaitingBaseline = false;
let _selectedTile = null;
let _selectedIndex = -1;
let _sensitivityHoriz = 5;
let _sensitivityVert = 5;
let _velHoriz = 0;
let _velVert = 0;
let _cursorX = 0;
let _cursorY = 0;
let _cursorEl = null;
let _moveRaf = 0;
let _lastMoveTs = 0;
let _lastSelectionMoveTs = 0;
/** Tile from the arming tap; idle does not run until the cursor leaves this tile. */
let _startTile = null;
let _idleTracking = false;
let _orientationBound = false;
let _appStateRef = null;
let _onSelectionChange = null;
let _onSessionEnd = null;
/** @type {TiltNavKind | null} */
let _sessionNavKind = null;
let _tickerTimerId = 0;
let _tickerTiles = [];
let _tickerIndex = 0;
let _tickerAwaitingBaseline = false;
let _tickerBaselineHoriz = null;
let _tickerBaselineVert = null;
let _tickerLockReadyAt = 0;
/** Active navigation grid container id (default main performance grid). */
let _navContainerId = "grid-container";
/** Min tilt on one axis (degrees) to lock ticker; intentionally well above steer dead-zone. */
export const TICKER_LOCK_AXIS_DEG = 14;
/** Min combined tilt magnitude (degrees) to lock when neither axis alone is enough. */
export const TICKER_LOCK_COMBINED_DEG = 20;
export const TICKER_LOCK_GRACE_MS = 700;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clampSensitivity(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return 5;
  return Math.min(TILT_SENSITIVITY_MAX, Math.max(TILT_SENSITIVITY_MIN, v));
}

/** @param {number} sensitivity 1–15 (higher = faster at same tilt angle) */
export function getTiltTuning(sensitivityHoriz, sensitivityVert) {
  const h = clampSensitivity(sensitivityHoriz);
  const v = clampSensitivity(
    sensitivityVert != null ? sensitivityVert : sensitivityHoriz,
  );
  const span = Math.max(1, TILT_SENSITIVITY_MAX - TILT_SENSITIVITY_MIN);
  const th = (h - TILT_SENSITIVITY_MIN) / span;
  const tv = (v - TILT_SENSITIVITY_MIN) / span;
  return {
    deadZoneHoriz: lerp(4.5, 1.8, th),
    deadZoneVert: lerp(3.5, 1.2, tv),
    tiltRangeHoriz: lerp(28, 16, th),
    tiltRangeVert: lerp(14, 7, tv),
    maxSpeedHoriz: lerp(0.25, 5.0, th),
    maxSpeedVert: lerp(0.3, 5.5, tv),
  };
}

export function splitTiltAxes(beta, gamma) {
  const o =
    (typeof screen !== "undefined" &&
      screen.orientation &&
      screen.orientation.angle) ??
    (typeof window !== "undefined" ? window.orientation : 0) ??
    0;
  const a = ((Number(o) % 360) + 360) % 360;
  if (a === 90) return { horiz: beta, vert: -gamma };
  if (a === 270) return { horiz: -beta, vert: gamma };
  if (a === 180) return { horiz: -gamma, vert: -beta };
  return { horiz: gamma, vert: beta };
}

function clampTiltDelta(d) {
  if (d > MAX_TILT_DELTA) return MAX_TILT_DELTA;
  if (d < -MAX_TILT_DELTA) return -MAX_TILT_DELTA;
  return d;
}

function tiltToVelocity(delta, deadZone, tiltRange, maxSpeed) {
  const abs = Math.abs(delta);
  if (abs <= deadZone) return 0;
  const beyond = abs - deadZone;
  const norm = Math.min(1, beyond / Math.max(1, tiltRange));
  return Math.sign(delta) * norm * maxSpeed;
}

function dispatchTiltSessionChanged() {
  queueMicrotask(() => {
    try {
      window.dispatchEvent(new CustomEvent("switchblade-tilt-session-changed"));
    } catch {
      /* ignore */
    }
  });
}

function getNavContainerEl() {
  const id = _navContainerId || "grid-container";
  return document.getElementById(id);
}

function getNavigableTiles() {
  const container = getNavContainerEl();
  if (!container) return [];
  return Array.from(container.querySelectorAll(":scope > .box:not(.flipped)"));
}

/** Row-major order: top row left→right, then next row. */
export function sortTilesRowMajor(tiles) {
  const list = Array.from(tiles || []);
  if (list.length < 2) return list;
  return list.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const rowH = Math.max(8, Math.min(ra.height, rb.height) * 0.45);
    const rowA = Math.round(ra.top / rowH);
    const rowB = Math.round(rb.top / rowH);
    if (rowA !== rowB) return rowA - rowB;
    if (Math.abs(ra.top - rb.top) > 2) return ra.top - rb.top;
    return ra.left - rb.left;
  });
}

/** Ms between ticker steps; speed 1–15 (same scale as tilt sensitivity). */
export function getTickerIntervalMs(speed) {
  const s = clampSensitivity(speed);
  const span = Math.max(1, TILT_SENSITIVITY_MAX - TILT_SENSITIVITY_MIN);
  const t = (s - TILT_SENSITIVITY_MIN) / span;
  return Math.round(lerp(900, 110, t));
}

export function isTiltSessionActive() {
  return _sessionActive;
}

/** @deprecated use isTiltSessionActive */
export const isTipSessionActive = isTiltSessionActive;

export function getTiltNavRevision() {
  return TILT_NAV_REVISION;
}

export function getTiltLockedTileElement() {
  return _selectedTile && _selectedTile.isConnected ? _selectedTile : null;
}

export function canUseTiltNavigation(appState) {
  if (!appState) return false;
  const op = String(appState.operationalMode || "");
  if (op !== "tilt") return false;
  if (appState.isDawsGuestMode) return false;
  if (appState.isWatsonGuestMode) return false;
  if (appState.isMikeGuestMode) return false;
  if (appState.isMnemojicGuestMode) return false;
  if (appState.isMaxMode) return false;
  if (appState.isMemdeckMode) return false;
  if (op === "booktest" || op === "jngl") return false;
  if (appState.isPateoManualMode || appState.isPateoAutoMode) return false;
  if (op === "ultramem" || op === "wavelength" || op === "psychic") return false;
  if (appState.currentMode === "camera") {
    if (appState._cameraViewMode === "live") return false;
  }
  if (document.visibilityState === "hidden") return false;
  return true;
}

export const canUseTipNavigation = canUseTiltNavigation;

function getGridContainerRect() {
  const el = getNavContainerEl();
  return el ? el.getBoundingClientRect() : null;
}

function tileCenter(tile) {
  const r = tile.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function estimatePxPerTileStep() {
  const tiles = getNavigableTiles();
  if (!tiles.length) return 48;
  const r = tiles[0].getBoundingClientRect();
  return Math.max(28, (r.width + r.height) / 2);
}

function ensureTiltCursorElement() {
  if (_cursorEl && _cursorEl.isConnected) return _cursorEl;
  let el = document.getElementById(TILT_CURSOR_ID);
  if (!el) {
    el = document.createElement("div");
    el.id = TILT_CURSOR_ID;
    el.setAttribute("aria-hidden", "true");
    document.body.appendChild(el);
  }
  _cursorEl = el;
  return el;
}

function setTiltCursorVisible(visible) {
  const el = ensureTiltCursorElement();
  el.classList.toggle("is-active", !!visible);
  if (!visible) {
    el.style.transform = "translate(-9999px, -9999px)";
  }
}

function updateTiltCursorPosition(x, y) {
  _cursorX = x;
  _cursorY = y;
  const el = ensureTiltCursorElement();
  el.style.transform = `translate(${x - TILT_CURSOR_RADIUS}px, ${y - TILT_CURSOR_RADIUS}px)`;
}

function clampCursorToGrid(x, y) {
  const grid = getGridContainerRect();
  if (!grid) return { x, y };
  return {
    x: Math.min(grid.right - TILT_CURSOR_RADIUS, Math.max(grid.left + TILT_CURSOR_RADIUS, x)),
    y: Math.min(grid.bottom - TILT_CURSOR_RADIUS, Math.max(grid.top + TILT_CURSOR_RADIUS, y)),
  };
}

function getGridContainerCenter() {
  const grid = getGridContainerRect();
  if (!grid) return null;
  return { x: grid.left + grid.width / 2, y: grid.top + grid.height / 2 };
}

function findTileAtPointOrNearest(x, y) {
  const direct = findTileAtPoint(x, y);
  if (direct) return direct;
  const tiles = getNavigableTiles();
  if (!tiles.length) return null;
  let best = null;
  let bestDist = Infinity;
  for (const tile of tiles) {
    const c = tileCenter(tile);
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = tile;
    }
  }
  return best;
}

function findTileAtPoint(x, y) {
  for (const tile of getNavigableTiles()) {
    const r = tile.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
      return tile;
    }
  }
  return null;
}

function syncSelectionFromCursor() {
  const tile = findTileAtPoint(_cursorX, _cursorY);
  if (tile) applySelectionTile(tile);
}

function markSelectionMoved() {
  _lastSelectionMoveTs = performance.now();
}

function armIdleTrackingIfCursorLeftStartTile() {
  if (!_sessionActive || _idleTracking || !_startTile) return;
  const tileUnder = findTileAtPoint(_cursorX, _cursorY);
  if (tileUnder === _startTile) return;
  _idleTracking = true;
  markSelectionMoved();
}

function checkSelectionIdleTimeout(now) {
  if (!_sessionActive || !_idleTracking) return;
  if (now - _lastSelectionMoveTs >= STILLNESS_MS) {
    stopTiltSession("idle");
  }
}

function applySelectionTile(tile) {
  if (!tile || !tile.isConnected) {
    if (_sessionActive) stopTiltSession("grid-stale");
    return false;
  }
  const tiles = getNavigableTiles();
  const index = tiles.indexOf(tile);
  if (index < 0) return false;
  if (tile === _selectedTile && index === _selectedIndex) return false;
  _selectedTile = tile;
  _selectedIndex = index;
  if (typeof _onSelectionChange === "function") {
    _onSelectionChange(tile, index, tiles);
  }
  if (_idleTracking) markSelectionMoved();
  return true;
}

function findNeighbourTile(current, deltaRow, deltaCol) {
  if (!current) return null;
  const cur = current.getBoundingClientRect();
  const cx = cur.left + cur.width / 2;
  const cy = cur.top + cur.height / 2;
  const minPrimary = Math.max(4, Math.min(cur.width, cur.height) * 0.12);

  let best = null;
  let bestScore = Infinity;

  for (const tile of getNavigableTiles()) {
    if (tile === current) continue;
    const r = tile.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;
    const dx = tx - cx;
    const dy = ty - cy;

    if (deltaCol > 0 && dx < minPrimary) continue;
    if (deltaCol < 0 && dx > -minPrimary) continue;
    if (deltaRow > 0 && dy < minPrimary) continue;
    if (deltaRow < 0 && dy > -minPrimary) continue;

    const score =
      deltaCol !== 0 ? Math.abs(dy) * 1.4 + Math.abs(dx) : Math.abs(dx) * 1.4 + Math.abs(dy);

    if (score < bestScore) {
      bestScore = score;
      best = tile;
    }
  }

  return best;
}

export function moveTiltSelection(deltaRow, deltaCol) {
  if (!_sessionActive || !_selectedTile) return false;
  const next = findNeighbourTile(_selectedTile, deltaRow, deltaCol);
  if (!next) return false;
  const c = tileCenter(next);
  const clamped = clampCursorToGrid(c.x, c.y);
  updateTiltCursorPosition(clamped.x, clamped.y);
  return applySelectionTile(next);
}

export const moveTipSelection = moveTiltSelection;

function stopMoveLoop() {
  if (_moveRaf) {
    cancelAnimationFrame(_moveRaf);
    _moveRaf = 0;
  }
  _velHoriz = 0;
  _velVert = 0;
}

function stopTickerTimer() {
  if (_tickerTimerId) {
    clearInterval(_tickerTimerId);
    _tickerTimerId = 0;
  }
}

function advanceTickerStep() {
  if (!_sessionActive || _sessionNavKind !== TILT_NAV_KIND_TICKER) return;
  const tiles = _tickerTiles.filter((t) => t.isConnected);
  if (!tiles.length) {
    stopTiltSession("grid-empty");
    return;
  }
  if (_tickerIndex >= tiles.length) _tickerIndex = 0;
  const tile = tiles[_tickerIndex];
  if (!applySelectionTile(tile)) {
    stopTiltSession("grid-stale");
    return;
  }
  _tickerIndex = (_tickerIndex + 1) % tiles.length;
}

export function isBroadTickerTiltLock(dHoriz, dVert) {
  const ah = Math.abs(dHoriz);
  const av = Math.abs(dVert);
  if (ah >= TICKER_LOCK_AXIS_DEG || av >= TICKER_LOCK_AXIS_DEG) return true;
  return Math.hypot(ah, av) >= TICKER_LOCK_COMBINED_DEG;
}

function processTickerLockOrientation(beta, gamma) {
  if (!_sessionActive || _sessionNavKind !== TILT_NAV_KIND_TICKER) return;
  if (_appStateRef && !canUseTiltNavigation(_appStateRef)) return;
  if (beta == null || gamma == null || Number.isNaN(beta) || Number.isNaN(gamma)) {
    return;
  }

  const { horiz, vert } = splitTiltAxes(beta, gamma);

  if (_tickerAwaitingBaseline) {
    _tickerBaselineHoriz = horiz;
    _tickerBaselineVert = vert;
    _tickerAwaitingBaseline = false;
    return;
  }

  if (_tickerBaselineHoriz == null || _tickerBaselineVert == null) return;

  const now = Date.now();
  if (now < _tickerLockReadyAt) return;

  const dHoriz = horiz - _tickerBaselineHoriz;
  const dVert = vert - _tickerBaselineVert;
  if (!isBroadTickerTiltLock(dHoriz, dVert)) return;

  stopTiltSession("idle");
}

function startMoveLoop() {
  stopMoveLoop();
  _lastMoveTs = performance.now();

  const tick = (now) => {
    if (!_sessionActive) return;

    const grid = getNavContainerEl();
    if (!grid || !grid.querySelector(".box")) {
      stopTiltSession("grid-empty");
      return;
    }
    if (_selectedTile && !_selectedTile.isConnected) {
      stopTiltSession("grid-stale");
      return;
    }

    const dt = Math.min(0.05, Math.max(0, (now - _lastMoveTs) / 1000));
    _lastMoveTs = now;

    if (_appStateRef && !canUseTiltNavigation(_appStateRef)) {
      stopTiltSession("gating");
      return;
    }

    if (!_awaitingBaseline && (_velHoriz !== 0 || _velVert !== 0)) {
      const pxScale = estimatePxPerTileStep();
      const next = clampCursorToGrid(
        _cursorX + _velHoriz * dt * pxScale,
        _cursorY + _velVert * dt * pxScale,
      );
      updateTiltCursorPosition(next.x, next.y);
      syncSelectionFromCursor();
    }

    armIdleTrackingIfCursorLeftStartTile();
    checkSelectionIdleTimeout(now);

    _moveRaf = requestAnimationFrame(tick);
  };

  _moveRaf = requestAnimationFrame(tick);
}

function processOrientation(beta, gamma) {
  if (!_sessionActive || !_appStateRef) return;
  if (!canUseTiltNavigation(_appStateRef)) return;
  if (beta == null || gamma == null || Number.isNaN(beta) || Number.isNaN(gamma)) {
    return;
  }

  const { horiz, vert } = splitTiltAxes(beta, gamma);

  if (_awaitingBaseline) {
    _baselineHoriz = horiz;
    _baselineVert = vert;
    _awaitingBaseline = false;
    return;
  }

  if (_baselineHoriz == null || _baselineVert == null) return;

  const tuning = getTiltTuning(_sensitivityHoriz, _sensitivityVert);
  const dHoriz = clampTiltDelta(horiz - _baselineHoriz);
  const dVert = clampTiltDelta(vert - _baselineVert);
  _velHoriz = tiltToVelocity(
    dHoriz,
    tuning.deadZoneHoriz,
    tuning.tiltRangeHoriz,
    tuning.maxSpeedHoriz,
  );
  _velVert = tiltToVelocity(
    dVert,
    tuning.deadZoneVert,
    tuning.tiltRangeVert,
    tuning.maxSpeedVert,
  );
}

function onDeviceOrientation(event) {
  const beta = event.beta;
  const gamma = event.gamma;
  if (_sessionActive && _sessionNavKind === TILT_NAV_KIND_TICKER) {
    processTickerLockOrientation(beta, gamma);
    return;
  }
  processOrientation(beta, gamma);
}

export function ensureTiltOrientationListener() {
  if (_orientationBound) return;
  if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) return;
  window.addEventListener("deviceorientation", onDeviceOrientation, { passive: true });
  _orientationBound = true;
}

export const ensureTipOrientationListener = ensureTiltOrientationListener;

export function startTickerSession({
  appState,
  navContainerId = "grid-container",
  speed = 5,
  onSelectionChange,
  onSessionEnd,
}) {
  if (!canUseTiltNavigation(appState)) return false;

  stopTiltSession("restart");
  _navContainerId = navContainerId || "grid-container";

  const tiles = sortTilesRowMajor(getNavigableTiles());
  if (!tiles.length) return false;

  ensureTiltOrientationListener();

  _appStateRef = appState;
  _onSelectionChange = onSelectionChange;
  _onSessionEnd = onSessionEnd;
  _sessionNavKind = TILT_NAV_KIND_TICKER;
  _tickerTiles = tiles;
  _tickerIndex = 0;
  _selectedTile = null;
  _selectedIndex = -1;
  _sessionActive = true;
  _awaitingBaseline = false;
  _startTile = null;
  _idleTracking = false;
  _tickerAwaitingBaseline = true;
  _tickerBaselineHoriz = null;
  _tickerBaselineVert = null;
  _tickerLockReadyAt = Date.now() + TICKER_LOCK_GRACE_MS;

  setTiltCursorVisible(false);

  const intervalMs = getTickerIntervalMs(speed);
  advanceTickerStep();
  _tickerTimerId = setInterval(advanceTickerStep, intervalMs);

  appState.tiltSessionActive = true;
  appState.tiltSelectedIndex = _selectedIndex;

  dispatchTiltSessionChanged();
  return true;
}

export function startTiltSession({
  appState,
  startTileEl,
  navContainerId = "grid-container",
  startCursorAtGridCenter = false,
  sensitivity,
  sensitivityHoriz = 5,
  sensitivityVert,
  onSelectionChange,
  onSessionEnd,
}) {
  if (!canUseTiltNavigation(appState)) return false;

  stopTiltSession("restart");
  _sessionNavKind = TILT_NAV_KIND_TILT;
  _navContainerId = navContainerId || "grid-container";

  const tiles = getNavigableTiles();
  if (!tiles.length) return false;

  let resolvedStartTile = startTileEl;
  let cursorX;
  let cursorY;

  if (startCursorAtGridCenter) {
    const center = getGridContainerCenter();
    if (!center) return false;
    const clamped = clampCursorToGrid(center.x, center.y);
    cursorX = clamped.x;
    cursorY = clamped.y;
    resolvedStartTile = findTileAtPointOrNearest(cursorX, cursorY);
    if (!resolvedStartTile) return false;
  } else {
    const startIdx = tiles.indexOf(startTileEl);
    if (startIdx < 0) return false;
    resolvedStartTile = startTileEl;
    const startCenter = tileCenter(startTileEl);
    const clampedStart = clampCursorToGrid(startCenter.x, startCenter.y);
    cursorX = clampedStart.x;
    cursorY = clampedStart.y;
  }

  const startIdx = tiles.indexOf(resolvedStartTile);
  if (startIdx < 0) return false;

  ensureTiltOrientationListener();

  const unified =
    sensitivity != null
      ? clampSensitivity(sensitivity)
      : clampSensitivity(sensitivityHoriz);

  _appStateRef = appState;
  _onSelectionChange = onSelectionChange;
  _onSessionEnd = onSessionEnd;
  _sensitivityHoriz = unified;
  _sensitivityVert = clampSensitivity(
    sensitivityVert != null ? sensitivityVert : unified,
  );
  _selectedTile = resolvedStartTile;
  _selectedIndex = startIdx;
  _sessionActive = true;
  _awaitingBaseline = true;
  _baselineHoriz = null;
  _baselineVert = null;
  _startTile = resolvedStartTile;
  _idleTracking = false;
  _lastSelectionMoveTs = 0;

  updateTiltCursorPosition(cursorX, cursorY);
  setTiltCursorVisible(true);

  if (typeof _onSelectionChange === "function") {
    _onSelectionChange(resolvedStartTile, startIdx, tiles);
  }

  appState.tiltSessionActive = true;
  appState.tiltSelectedIndex = startIdx;

  startMoveLoop();
  dispatchTiltSessionChanged();
  return true;
}

export const startTipSession = startTiltSession;

export function startTiltNavigationSession(opts) {
  const kind = String(opts?.navKind || TILT_NAV_KIND_TILT);
  const navContainerId = opts?.navContainerId || "grid-container";
  if (kind === TILT_NAV_KIND_TICKER) {
    return startTickerSession({
      appState: opts.appState,
      navContainerId,
      speed: opts.sensitivity ?? opts.speed ?? 5,
      onSelectionChange: opts.onSelectionChange,
      onSessionEnd: opts.onSessionEnd,
    });
  }
  return startTiltSession({ ...opts, navContainerId });
}

export function stopTiltSession(reason) {
  if (!_sessionActive && !_awaitingBaseline) return;
  const lockedTile = reason === "idle" ? getTiltLockedTileElement() : null;

  stopTickerTimer();
  _sessionNavKind = null;
  _tickerTiles = [];
  _tickerIndex = 0;
  _tickerAwaitingBaseline = false;
  _tickerBaselineHoriz = null;
  _tickerBaselineVert = null;
  _tickerLockReadyAt = 0;

  _sessionActive = false;
  _awaitingBaseline = false;
  _baselineHoriz = null;
  _baselineVert = null;
  _startTile = null;
  _idleTracking = false;
  stopMoveLoop();
  setTiltCursorVisible(false);

  if (_appStateRef) {
    _appStateRef.tiltSessionActive = false;
    if (reason !== "idle") {
      _appStateRef.tiltSelectedIndex = -1;
    }
  }

  const endCb = _onSessionEnd;
  _onSelectionChange = null;
  _onSessionEnd = null;
  _appStateRef = null;
  _selectedTile = null;
  _selectedIndex = -1;
  _navContainerId = "grid-container";

  dispatchTiltSessionChanged();
  if (typeof endCb === "function" && reason) {
    try {
      endCb(reason, lockedTile);
    } catch {
      /* ignore */
    }
  }
}

export const stopTipSession = stopTiltSession;

export function setTiltSensitivityLive(sensitivityHoriz, sensitivityVert) {
  const u = clampSensitivity(sensitivityHoriz);
  _sensitivityHoriz = u;
  _sensitivityVert = clampSensitivity(
    sensitivityVert != null ? sensitivityVert : u,
  );
  if (_sessionActive && _sessionNavKind === TILT_NAV_KIND_TICKER) {
    stopTickerTimer();
    const intervalMs = getTickerIntervalMs(u);
    _tickerTimerId = setInterval(advanceTickerStep, intervalMs);
  }
}

export function setTipSensitivityLive(sensitivity) {
  setTiltSensitivityLive(sensitivity, sensitivity);
}

/**
 * Kick off iOS motion permission during the user gesture (call synchronously on tap).
 * @returns {Promise<boolean>}
 */
export function beginTiltOrientationPermissionFromGesture() {
  if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) {
    return Promise.resolve(true);
  }
  const DOE = DeviceOrientationEvent;
  if (typeof DOE.requestPermission === "function") {
    try {
      return DOE.requestPermission()
        .then((result) => result === "granted")
        .catch(() => false);
    } catch {
      return Promise.resolve(false);
    }
  }
  return Promise.resolve(true);
}

export async function requestTiltOrientationPermissionFromGesture(_gestureEl) {
  return beginTiltOrientationPermissionFromGesture();
}

/**
 * iOS: request orientation + motion during user gesture (Voxel tilt lock uses both).
 * MDN order: motion then orientation in parallel — orientation grant is required.
 * @returns {Promise<boolean>} true when orientation access granted (required for lock).
 */
export function beginVoxelOrientationPermissionFromGesture() {
  if (typeof window === "undefined") {
    return Promise.resolve(true);
  }

  const needMotion =
    "DeviceMotionEvent" in window &&
    typeof DeviceMotionEvent.requestPermission === "function";
  const needOrient =
    "DeviceOrientationEvent" in window &&
    typeof DeviceOrientationEvent.requestPermission === "function";

  if (!needMotion && !needOrient) {
    return Promise.resolve(true);
  }

  /** @type {Promise<boolean>[]} */
  const requests = [];

  if (needMotion) {
    try {
      requests.push(
        DeviceMotionEvent.requestPermission()
          .then((result) => result === "granted")
          .catch(() => false),
      );
    } catch {
      requests.push(Promise.resolve(false));
    }
  }

  if (needOrient) {
    try {
      requests.push(
        DeviceOrientationEvent.requestPermission()
          .then((result) => result === "granted")
          .catch(() => false),
      );
    } catch {
      requests.push(Promise.resolve(false));
    }
  }

  return Promise.all(requests).then((results) => {
    if (!needOrient) return results.every(Boolean);
    const orientIdx = needMotion ? 1 : 0;
    return results[orientIdx] === true;
  });
}

export async function requestVoxelOrientationPermissionFromGesture(_gestureEl) {
  return beginVoxelOrientationPermissionFromGesture();
}

export const requestTipOrientationPermissionFromGesture =
  requestTiltOrientationPermissionFromGesture;

if (typeof window !== "undefined") {
  window.__SB_TILT_NAV_REVISION = TILT_NAV_REVISION;
}
