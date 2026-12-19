/**

 * @file voxel-orientation.js

 * @purpose Voxel rotation lock: stop listening and freeze tile when tilt exceeds threshold.

 */



/** When false, Voxel never arms deviceorientation lock (debug only). */

export const VOXEL_ORIENTATION_LOCK_ENABLED = true;



/** Rotation lock sensitivity slider range (1 = hardest to trigger, 15 = easiest). */

export const VOXEL_ROTATION_LOCK_SENS_MIN = 1;

export const VOXEL_ROTATION_LOCK_SENS_MAX = 15;

/** Default when unset — less sensitive than legacy fixed 14° axis threshold (~sens 12). */

export const DEFAULT_VOXEL_ROTATION_LOCK_SENSITIVITY = 10;

/** @typedef {number} VoxelRotationLockSensitivity */

/** Legacy fixed thresholds (sens ~12); kept for reference / tests. */

export const VOXEL_LOCK_AXIS_DEG = 14;

export const VOXEL_LOCK_COMBINED_DEG = 20;

/** Gravity-vector angle (degrees) that also triggers lock (yaw-safe on Android). */

export const VOXEL_LOCK_GRAVITY_DEG = 22;

let _lockAxisDeg = VOXEL_LOCK_AXIS_DEG;

let _lockCombinedDeg = VOXEL_LOCK_COMBINED_DEG;

let _lockGravityDeg = VOXEL_LOCK_GRAVITY_DEG;

let _lockSensitivity = DEFAULT_VOXEL_ROTATION_LOCK_SENSITIVITY;

/**
 * @param {number} sensitivity 1–15
 * @returns {{ axisDeg: number, combinedDeg: number, gravityDeg: number, sensitivity: number }}
 */
export function computeVoxelRotationLockThresholds(sensitivity) {
  const s = Math.max(
    VOXEL_ROTATION_LOCK_SENS_MIN,
    Math.min(VOXEL_ROTATION_LOCK_SENS_MAX, parseInt(String(sensitivity), 10) || DEFAULT_VOXEL_ROTATION_LOCK_SENSITIVITY),
  );
  const span = VOXEL_ROTATION_LOCK_SENS_MAX - VOXEL_ROTATION_LOCK_SENS_MIN;
  const t = span > 0 ? (s - VOXEL_ROTATION_LOCK_SENS_MIN) / span : 0;
  return {
    sensitivity: s,
    axisDeg: Math.round(38 + (6 - 38) * t),
    combinedDeg: Math.round(52 + (9 - 52) * t),
    gravityDeg: Math.round(48 + (10 - 48) * t),
  };
}

/** @param {number} sensitivity */
export function configureVoxelRotationLockSensitivity(sensitivity) {
  const thresholds = computeVoxelRotationLockThresholds(sensitivity);
  _lockSensitivity = thresholds.sensitivity;
  _lockAxisDeg = thresholds.axisDeg;
  _lockCombinedDeg = thresholds.combinedDeg;
  _lockGravityDeg = thresholds.gravityDeg;
}

configureVoxelRotationLockSensitivity(DEFAULT_VOXEL_ROTATION_LOCK_SENSITIVITY);



/** Ignore orientation right after listening starts so pickup motion does not instant-lock. */

const VOXEL_LOCK_GRACE_MS = 1800;

/** Minimum time after baseline before tilt can lock (Vosk needs ~1–2 s of audio on mobile). */

const VOXEL_LOCK_MIN_LISTEN_MS = 2200;



/** iOS may throttle orientation — retry baseline snap until readings arrive (never 0,0). */

const BASELINE_SNAP_RETRY_MS = 350;

/** Consecutive sensor frames above threshold before lock (filters hand tremor / compass spikes). */

const LOCK_TILT_STREAK_REQUIRED = 3;



/** @typedef {{ x: number, y: number, z: number }} GravityVec */



function getScreenAngle() {

  const o =

    (typeof screen !== "undefined" &&

      screen.orientation &&

      screen.orientation.angle) ??

    (typeof window !== "undefined" ? window.orientation : 0) ??

    0;

  return ((Number(o) % 360) + 360) % 360;

}



function splitTiltAxes(beta, gamma, screenAngle = getScreenAngle()) {

  const a = ((Number(screenAngle) % 360) + 360) % 360;

  if (a === 90) return { horiz: beta, vert: -gamma };

  if (a === 270) return { horiz: -beta, vert: gamma };

  if (a === 180) return { horiz: -gamma, vert: -beta };

  return { horiz: gamma, vert: beta };

}



/** @param {number | null} delta */

function normalizeAngleDelta(delta) {

  if (delta == null || Number.isNaN(delta)) return 0;

  let d = delta % 360;

  if (d > 180) d -= 360;

  if (d < -180) d += 360;

  return d;

}



/**

 * @param {number} dHoriz

 * @param {number} dVert

 */

export function isVoxelOrientationLockTilt(dHoriz, dVert) {

  const ah = Math.abs(dHoriz);

  const av = Math.abs(dVert);

  if (ah >= _lockAxisDeg || av >= _lockAxisDeg) return true;

  return Math.hypot(ah, av) >= _lockCombinedDeg;

}



/** @param {GravityVec} a @param {GravityVec} b */

function gravityAngleDeg(a, b) {

  const dot = a.x * b.x + a.y * b.y + a.z * b.z;

  const clamped = Math.max(-1, Math.min(1, dot));

  return (Math.acos(clamped) * 180) / Math.PI;

}



/** @param {DeviceMotionEvent} event @returns {GravityVec | null} */

function extractGravity(event) {

  const g = event.accelerationIncludingGravity;

  if (!g) return null;

  const x = g.x;

  const y = g.y;

  const z = g.z;

  if (

    x == null ||

    y == null ||

    z == null ||

    Number.isNaN(x) ||

    Number.isNaN(y) ||

    Number.isNaN(z)

  ) {

    return null;

  }

  const mag = Math.hypot(x, y, z);

  if (mag < 1) return null;

  return { x: x / mag, y: y / mag, z: z / mag };

}



let _orientBound = false;

let _orientAbsBound = false;

let _motionBound = false;

let _active = false;

let _awaitingListeningReady = false;

/** First orient/motion reading after listening starts becomes baseline (TILT Ticker model). */

let _awaitingBaselineCapture = false;

let _baselineStartedAt = 0;

let _baselineHoriz = null;

let _baselineVert = null;

let _baselineAlpha = null;

/** @type {GravityVec | null} */

let _baselineGravity = null;

let _baselineScreenAngle = 0;

let _baselineReady = false;

let _baselineReadyAt = 0;

let _lockReadyAt = 0;

/** @type {(() => void) | null} */

let _onLock = null;

let _orientEventCount = 0;

let _motionEventCount = 0;

let _lastBeta = null;

let _lastGamma = null;

let _lastAlpha = null;

let _lastDHoriz = null;

let _lastDVert = null;

let _lastDAlpha = null;

let _lastGravityDelta = null;

let _sensorSource = "none";

/** @type {GravityVec | null} */

let _lastGravity = null;

let _baselineFallbackTimer = 0;

let _lockTiltStreak = 0;



function clearBaselineFallbackTimer() {

  if (_baselineFallbackTimer) {

    clearTimeout(_baselineFallbackTimer);

    _baselineFallbackTimer = 0;

  }

}



function updateSensorSource() {

  const hasOrient = _orientEventCount > 0;

  const hasMotion = _motionEventCount > 0;

  if (hasOrient && hasMotion) _sensorSource = "both";

  else if (hasOrient) _sensorSource = "orientation";

  else if (hasMotion) _sensorSource = "motion";

  else _sensorSource = "none";

}



function captureBaselineFromReadings(horiz, vert, alpha, gravity) {

  _baselineHoriz = horiz;

  _baselineVert = vert;

  _baselineAlpha = alpha;

  _baselineScreenAngle = getScreenAngle();

  if (gravity) {

    _baselineGravity = gravity;

  }

  _awaitingBaselineCapture = false;

  _baselineReady = true;

  _baselineReadyAt = Date.now();

  clearBaselineFallbackTimer();

}



function captureGravityOnlyBaseline(gravity) {

  _baselineHoriz = _lastHorizFromOrient();

  _baselineVert = _lastVertFromOrient();

  _baselineAlpha = _lastAlpha;

  _baselineGravity = gravity;

  _baselineScreenAngle = getScreenAngle();

  _awaitingBaselineCapture = false;

  _baselineReady = true;

  _baselineReadyAt = Date.now();

  clearBaselineFallbackTimer();

}



function snapBaselineFromSensors() {

  if (!_active || !_awaitingBaselineCapture) return;

  if (

    _lastBeta != null &&

    _lastGamma != null &&

    !Number.isNaN(_lastBeta) &&

    !Number.isNaN(_lastGamma)

  ) {

    const { horiz, vert } = splitTiltAxes(_lastBeta, _lastGamma, getScreenAngle());

    captureBaselineFromReadings(horiz, vert, _lastAlpha, _lastGravity);

    return;

  }

  if (_lastGravity) {

    captureGravityOnlyBaseline(_lastGravity);

    return;

  }

  _baselineFallbackTimer = setTimeout(() => {

    _baselineFallbackTimer = 0;

    snapBaselineFromSensors();

  }, BASELINE_SNAP_RETRY_MS);

}



function scheduleBaselineSnap() {

  clearBaselineFallbackTimer();

  const delay = Math.max(0, _lockReadyAt - Date.now());

  _baselineFallbackTimer = setTimeout(() => {

    _baselineFallbackTimer = 0;

    snapBaselineFromSensors();

  }, delay);

}



function shouldLockFromTilt(dHoriz, dVert) {

  return isVoxelOrientationLockTilt(dHoriz, dVert);

}



/** @param {GravityVec | null} gravity */

function shouldLockFromGravity(gravity) {

  if (!gravity || !_baselineGravity) return false;

  const delta = gravityAngleDeg(_baselineGravity, gravity);

  _lastGravityDelta = delta;

  return delta >= _lockGravityDeg;

}



function evaluateLock(horiz, vert, alpha, gravity) {

  if (!_active || typeof _onLock !== "function") return;

  if (_awaitingListeningReady || !_baselineReady) return;

  if (_baselineHoriz == null || _baselineVert == null) return;

  if (Date.now() < _lockReadyAt) return;

  if (_baselineReadyAt && Date.now() < _baselineReadyAt + VOXEL_LOCK_MIN_LISTEN_MS) return;



  const dHoriz = horiz - _baselineHoriz;

  const dVert = vert - _baselineVert;

  const dAlpha =

    alpha != null && _baselineAlpha != null && !Number.isNaN(alpha)

      ? normalizeAngleDelta(alpha - _baselineAlpha)

      : 0;

  _lastDHoriz = dHoriz;

  _lastDVert = dVert;

  _lastDAlpha = dAlpha;

  if (gravity) _lastGravity = gravity;



  if (!shouldLockFromTilt(dHoriz, dVert) && !shouldLockFromGravity(gravity)) {

    _lockTiltStreak = 0;

    return;

  }

  _lockTiltStreak += 1;

  if (_lockTiltStreak < LOCK_TILT_STREAK_REQUIRED) return;



  const cb = _onLock;

  stopVoxelOrientationLock();

  try {

    const r = cb();

    if (r && typeof r.then === "function") {

      void r.catch((err) => console.warn("[Voxel] orientation lock", err));

    }

  } catch (err) {

    console.warn("[Voxel] orientation lock", err);

  }

}



function ingestOrientation(beta, gamma, alpha) {

  if (beta == null || gamma == null || Number.isNaN(beta) || Number.isNaN(gamma)) {

    return;

  }



  _orientEventCount += 1;

  updateSensorSource();

  _lastBeta = beta;

  _lastGamma = gamma;

  _lastAlpha = alpha;



  const { horiz, vert } = splitTiltAxes(beta, gamma, _baselineScreenAngle);



  if (_awaitingBaselineCapture) {

    return;

  }



  evaluateLock(horiz, vert, alpha, _lastGravity);

}



/** @param {DeviceOrientationEvent} event */

function onDeviceOrientation(event) {

  if (!_active) return;

  ingestOrientation(event.beta, event.gamma, event.alpha);

}



/** @param {DeviceOrientationEvent} event */

function onDeviceOrientationAbsolute(event) {

  if (!_active) return;

  ingestOrientation(event.beta, event.gamma, event.alpha);

}



/** @param {DeviceMotionEvent} event */

function onDeviceMotion(event) {

  if (!_active) return;

  const gravity = extractGravity(event);

  if (!gravity) return;



  _motionEventCount += 1;

  updateSensorSource();

  _lastGravity = gravity;



  if (_awaitingBaselineCapture) {

    if (!_baselineGravity) {

      _baselineGravity = gravity;

    }

    return;

  }



  if (_baselineHoriz == null || _baselineVert == null) return;

  evaluateLock(_lastHorizFromOrient(), _lastVertFromOrient(), _lastAlpha, gravity);

}



function _lastHorizFromOrient() {

  if (_lastBeta == null || _lastGamma == null) return _baselineHoriz ?? 0;

  return splitTiltAxes(_lastBeta, _lastGamma, _baselineScreenAngle).horiz;

}



function _lastVertFromOrient() {

  if (_lastBeta == null || _lastGamma == null) return _baselineVert ?? 0;

  return splitTiltAxes(_lastBeta, _lastGamma, _baselineScreenAngle).vert;

}



function detachVoxelOrientationListeners() {

  if (typeof window === "undefined") return;

  if (_orientBound) {

    window.removeEventListener("deviceorientation", onDeviceOrientation);

    _orientBound = false;

  }

  if (_orientAbsBound) {

    window.removeEventListener("deviceorientationabsolute", onDeviceOrientationAbsolute);

    _orientAbsBound = false;

  }

  if (_motionBound) {

    window.removeEventListener("devicemotion", onDeviceMotion);

    _motionBound = false;

  }

}



export function ensureVoxelOrientationListener() {

  if (_orientBound || typeof window === "undefined") return;

  if (!("DeviceOrientationEvent" in window)) return;

  window.addEventListener("deviceorientation", onDeviceOrientation, { passive: true });

  _orientBound = true;

}



function ensureVoxelOrientationAbsoluteListener() {

  if (_orientAbsBound || typeof window === "undefined") return;

  if (!("ondeviceorientationabsolute" in window)) return;

  window.addEventListener("deviceorientationabsolute", onDeviceOrientationAbsolute, {

    passive: true,

  });

  _orientAbsBound = true;

}



export function ensureVoxelMotionListener() {

  if (_motionBound || typeof window === "undefined") return;

  if (!("DeviceMotionEvent" in window)) return;

  window.addEventListener("devicemotion", onDeviceMotion, { passive: true });

  _motionBound = true;

}



/** Warm both orientation and motion sensor pipelines. */

export function ensureVoxelOrientationListeners() {

  ensureVoxelOrientationListener();

  ensureVoxelOrientationAbsoluteListener();

  ensureVoxelMotionListener();

}



/**

 * iOS: re-attach listeners after Motion & Orientation permission is granted.

 * Listeners registered before grant may not receive events on some builds.

 */

export function rebindVoxelOrientationListenersAfterPermission() {

  detachVoxelOrientationListeners();

  ensureVoxelOrientationListeners();

}



/** @returns {object} */

export function getVoxelOrientationDiagnostics() {

  return {

    orientEvents: _orientEventCount,

    motionEvents: _motionEventCount,

    lastBeta: _lastBeta,

    lastGamma: _lastGamma,

    lastAlpha: _lastAlpha,

    lastDHoriz: _lastDHoriz,

    lastDVert: _lastDVert,

    lastDAlpha: _lastDAlpha,

    gravityAngleDelta: _lastGravityDelta,

    baselineReady: _baselineReady,

    baselineAgeMs: _baselineReadyAt ? Date.now() - _baselineReadyAt : null,

    sensorSource: _sensorSource,

    awaitingBaseline: _awaitingBaselineCapture,

    lockSensitivity: _lockSensitivity,

    lockAxisDeg: _lockAxisDeg,

    lockCombinedDeg: _lockCombinedDeg,

    lockGravityDeg: _lockGravityDeg,

  };

}



/**

 * Arm lock detection; baseline capture begins at markVoxelOrientationLockListeningReady().

 * @param {() => void} onLock

 */

export function startVoxelOrientationLock(onLock, sensitivity) {

  if (!VOXEL_ORIENTATION_LOCK_ENABLED) return;

  if (sensitivity != null) configureVoxelRotationLockSensitivity(sensitivity);

  stopVoxelOrientationLock();

  _onLock = onLock;

  _active = true;

  _awaitingListeningReady = true;

  _awaitingBaselineCapture = false;

  _baselineStartedAt = 0;

  _baselineHoriz = null;

  _baselineVert = null;

  _baselineAlpha = null;

  _baselineGravity = null;

  _baselineScreenAngle = getScreenAngle();

  _baselineReady = false;

  _baselineReadyAt = 0;

  _lockReadyAt = 0;

  _orientEventCount = 0;

  _motionEventCount = 0;

  _lastBeta = null;

  _lastGamma = null;

  _lastAlpha = null;

  _lastDHoriz = null;

  _lastDVert = null;

  _lastDAlpha = null;

  _lastGravityDelta = null;

  _lastGravity = null;

  _sensorSource = "none";

  _lockTiltStreak = 0;

}



/**

 * Call when mic is live / listening UI shown — baseline snaps after grace period.

 */

export function markVoxelOrientationLockListeningReady() {

  if (!_active) return;

  _awaitingListeningReady = false;

  _awaitingBaselineCapture = true;

  _baselineStartedAt = Date.now();

  _baselineHoriz = null;

  _baselineVert = null;

  _baselineAlpha = null;

  _baselineGravity = null;

  _baselineReady = false;

  _baselineReadyAt = 0;

  _lockReadyAt = Date.now() + VOXEL_LOCK_GRACE_MS;

  _lockTiltStreak = 0;

  _lastDHoriz = null;

  _lastDVert = null;

  _lastDAlpha = null;

  _lastGravityDelta = null;

  scheduleBaselineSnap();

}



export function stopVoxelOrientationLock() {

  clearBaselineFallbackTimer();

  _active = false;

  _onLock = null;

  _awaitingListeningReady = false;

  _awaitingBaselineCapture = false;

  _baselineStartedAt = 0;

  _baselineHoriz = null;

  _baselineVert = null;

  _baselineAlpha = null;

  _baselineGravity = null;

  _baselineScreenAngle = 0;

  _baselineReady = false;

  _baselineReadyAt = 0;

  _lockReadyAt = 0;

  _lockTiltStreak = 0;

}


