import { itemPt } from "../pt-br.js";
/**
 * @file faux-lockscreen.js
 * @purpose Quintaculator-style fake lockscreen when the app is unlocked.
 * @depends ../peek/peek-quinta-source.js (Quinta dots + Lightroom “preset” line from last peek)
 *
 * Ways to show (after unlock):
 * - Triple-tap the share arrow icon (bottom bar, left of shuffle) within ~1s
 * - Desktop: Ctrl+Shift+L (not while typing in an input)
 * - Desktop: Ctrl+wheel (trackpad pinch)
 * - Volume down (only if the browser receives the key — not on most phones)
 * - Draw a closed △ or ▽ on the main screen (single stroke, return near the start)
 *
 * window.showSwitchbladeLockscreen() — same as above (for console / bookmarklet).
 */

import {
  getPeekHistoryQuintaHudState,
  getPeekQuintaSourceString,
} from "../peek/peek-quinta-source.js";
import { getEmojiOfficialName } from "../peek/emoji-official-names.js";

function isAppAuthorized() {
  const main = document.getElementById("main-app-content");
  return main?.classList.contains("authorized") ?? false;
}

function updateLSClock() {
  const lsTime = document.getElementById("ls-time");
  const lsDate = document.getElementById("ls-date");
  const now = new Date();

  const paddedHH = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  if (lsTime) lsTime.textContent = `${paddedHH}:${mm}`;

  const days = [
    "domingo",
    "segunda-feira",
    "terça-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "sábado",
  ];
  const months = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];
  const dayName = days[now.getDay()];
  const monthName = months[now.getMonth()];
  const dateNum = now.getDate();
  if (lsDate) lsDate.textContent = `${dayName}, ${dateNum} de ${monthName}`;

  syncLockscreenQuintaDots();
  syncLockscreenPeekCover();
}

/** Plain label for last peek (not Quinta source string — human-ish catalog title). */
function lockscreenPeekRawLabel(entry) {
  if (entry == null) return "";
  if (typeof entry === "string") {
    const s = entry.trim();
    if (!s) return "";

    // Cards: render as plain text with suit letters (H/D/S/C), no symbols.
    // Example: "7♥" -> "7H"
    const suitLetter = s
      .replace(/\u2665/g, "H") // ♥
      .replace(/\u2666/g, "D") // ♦
      .replace(/\u2660/g, "S") // ♠
      .replace(/\u2663/g, "C"); // ♣
    if (suitLetter !== s) return suitLetter;

    // Emojis: prefer official name so the lockscreen peek is text-only.
    const nm = getEmojiOfficialName(s);
    if (typeof nm === "string" && nm.trim()) return nm.trim();

    return s;
  }
  if (typeof entry === "object") {
    if (entry.btKind === "page" && entry.btWord != null)
      return String(entry.btWord).trim();
    if (entry.btKind === "word" && entry.n != null)
      return String(entry.n).trim();
    if (
      (entry.mode === "jngl" || entry.mode === "scrubble") &&
      entry.n != null
    )
      return String(entry.n).trim();
    if (entry.usKeyword) return String(entry.usKeyword).trim();
    if (entry.n != null) {
      const normalizedN = lockscreenPeekRawLabel(entry.n);
      if (normalizedN) return normalizedN;
      return String(entry.n).trim();
    }
    if (entry.text != null) return lockscreenPeekRawLabel(entry.text);
  }
  return "";
}

function formatCatalogCoverLabel(raw) {
  const s = String(raw || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  const max = 14;
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  if (sp > 3) return `${cut.slice(0, sp)}\u2026`;
  return `${cut.trimEnd()}\u2026`;
}

function syncLockscreenPeekCover() {
  const el = document.getElementById("ls-peek-cover-word");
  if (!el) return;
  const ctx =
    typeof window.__sbLockscreenQuintaContext === "function"
      ? window.__sbLockscreenQuintaContext()
      : {};
  const entry = ctx.peekHistory?.[0] ?? null;
  const raw = lockscreenPeekRawLabel(entry);
  const theme = entry?.mode || ctx.currentMode;
  const label = formatCatalogCoverLabel(theme === "cards" || theme === "numbers" ? raw : itemPt(theme, raw));
  if (!label) {
    el.textContent = "Pôr do sol";
    el.classList.add("ls-peek-cover-word--placeholder");
    return;
  }
  el.textContent = label;
  el.classList.remove("ls-peek-cover-word--placeholder");
}

function syncLockscreenQuintaDots() {
  const row = document.querySelector("#faux-lockscreen .ls-hud-dot-row");
  if (!row) return;
  const dots = row.querySelectorAll(".hud-dot");
  row.classList.remove("ls-hud-dot-row--empty");

  const ctx =
    typeof window.__sbLockscreenQuintaContext === "function"
      ? window.__sbLockscreenQuintaContext()
      : {};
  const entry = ctx.peekHistory?.[0] ?? null;
  const currentMode = ctx.currentMode ?? "";

  let state = { type: "none" };
  if (entry != null) {
    const src = getPeekQuintaSourceString(entry, { currentMode });
    if (src !== null) state = getPeekHistoryQuintaHudState(src);
  }

  dots.forEach((d) => {
    d.classList.remove("active");
  });
  row.removeAttribute("aria-label");

  if (state.type === "none") return;
  if (state.type === "empty") {
    row.classList.add("ls-hud-dot-row--empty");
    return;
  }
  if (state.type === "active" && dots[state.index]) {
    dots[state.index].classList.add("active");
    const metricLabel =
      state.metric === "number"
        ? "número " + state.length
        : "tamanho " + state.length;
    row.setAttribute(
      "aria-label",
      "Quinta " + (state.index + 1) + " de 4, " + metricLabel,
    );
  }
}

let lsClockInterval = null;
let lsAutoDimTimer = null;
const LOCKSCREEN_EXIT_ANIM_MS = 820;

function isVolumeDownKey(e) {
  return (
    e.code === "AudioVolumeDown" ||
    e.code === "MediaVolumeDown" ||
    e.key === "AudioVolumeDown" ||
    e.key === "VolumeDown"
  );
}

export function showLockscreen() {
  const fauxLockscreen = document.getElementById("faux-lockscreen");
  if (!fauxLockscreen || fauxLockscreen.classList.contains("active")) return;

  updateLSClock();
  fauxLockscreen.classList.remove("exiting", "auto-dim");
  fauxLockscreen.classList.add("active");
  fauxLockscreen.setAttribute("aria-hidden", "false");
  if (lsClockInterval) clearInterval(lsClockInterval);
  lsClockInterval = setInterval(updateLSClock, 1000);

  if (lsAutoDimTimer) clearTimeout(lsAutoDimTimer);
  lsAutoDimTimer = setTimeout(() => {
    const el = document.getElementById("faux-lockscreen");
    if (!el) return;
    if (!el.classList.contains("active")) return;
    if (el.classList.contains("exiting")) return;
    el.classList.add("auto-dim");
  }, 5000);
}

export function hideLockscreen() {
  const fauxLockscreen = document.getElementById("faux-lockscreen");
  if (!fauxLockscreen || !fauxLockscreen.classList.contains("active")) return;
  if (fauxLockscreen.classList.contains("exiting")) return;

  fauxLockscreen.classList.add("exiting");
  if (lsAutoDimTimer) {
    clearTimeout(lsAutoDimTimer);
    lsAutoDimTimer = null;
  }
  setTimeout(() => {
    fauxLockscreen.classList.remove("active", "exiting", "auto-dim");
    fauxLockscreen.setAttribute("aria-hidden", "true");
    if (lsClockInterval) {
      clearInterval(lsClockInterval);
      lsClockInterval = null;
    }
  }, LOCKSCREEN_EXIT_ANIM_MS);
}

function toggleFromVolume() {
  const fauxLockscreen = document.getElementById("faux-lockscreen");
  if (!fauxLockscreen || !isAppAuthorized()) return;
  if (fauxLockscreen.classList.contains("exiting")) return;

  if (fauxLockscreen.classList.contains("active")) {
    hideLockscreen();
  } else {
    showLockscreen();
  }
}

function showLockscreenIfUnlocked() {
  if (!isAppAuthorized()) {
    console.warn(
      "[Switchblade] Unlock the app first — faux lock screen only works after sign-in.",
    );
    return;
  }
  showLockscreen();
}

let auxGestureCooldownUntil = 0;

function tryAuxGestureLock() {
  const now = Date.now();
  if (now < auxGestureCooldownUntil) return;
  if (!isAppAuthorized()) return;
  if (document.getElementById("faux-lockscreen")?.classList.contains("active")) return;

  auxGestureCooldownUntil = now + 1200;
  showLockscreen();
  try {
    navigator.vibrate?.(35);
  } catch (_) {}
}

/** Triple-tap the bottom-bar share SVG (no shuffle / grid conflict). */
const SHARE_TAP_WINDOW_MS = 1000;
const SHARE_TAPS_NEEDED = 3;
let shareTapTimes = [];

function initShareGlyphTripleTap() {
  const svg = document.getElementById("switchblade-share-glyph");
  if (!svg) return;

  svg.addEventListener(
    "touchend",
    (e) => {
      if (!isAppAuthorized()) return;
      if (document.getElementById("faux-lockscreen")?.classList.contains("active")) return;

      const now = Date.now();
      shareTapTimes.push(now);
      shareTapTimes = shareTapTimes.filter((t) => now - t <= SHARE_TAP_WINDOW_MS);

      if (shareTapTimes.length >= SHARE_TAPS_NEEDED) {
        shareTapTimes = [];
        e.preventDefault();
        tryAuxGestureLock();
      }
    },
    { passive: false },
  );

  svg.addEventListener(
    "click",
    (e) => {
      if (e.detail === 3 && isAppAuthorized()) {
        e.preventDefault();
        e.stopPropagation();
        tryAuxGestureLock();
      }
    },
    true,
  );
}

function initCtrlShiftL() {
  window.addEventListener(
    "keydown",
    (e) => {
      if (!e.ctrlKey || !e.shiftKey) return;
      if (e.key !== "l" && e.key !== "L") return;
      if (e.target && e.target.closest && e.target.closest("input, textarea, select")) return;
      e.preventDefault();
      showLockscreenIfUnlocked();
    },
    true,
  );
}

function initWheelPinch() {
  window.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey) return;
      if (!isAppAuthorized()) return;
      if (document.getElementById("faux-lockscreen")?.classList.contains("active")) return;

      const t = e.target;
      if (t && t.closest && t.closest("input, textarea, select, button, a[href]")) return;
      if (t && t.closest && !t.closest("#main-app-content")) return;

      e.preventDefault();
      tryAuxGestureLock();
    },
    { capture: true, passive: false },
  );
}

function initVolumeKey() {
  window.addEventListener(
    "keydown",
    (e) => {
      if (!isAppAuthorized()) return;
      if (!isVolumeDownKey(e)) return;
      e.preventDefault();
      toggleFromVolume();
    },
    true,
  );
}

/** One-shot: grid touchend should ignore swipe after a recognized △ stroke (touch + pointer). */
let skipNextGridTouchEnd = false;
function armSkipNextGridTouchEnd() {
  skipNextGridTouchEnd = true;
  setTimeout(() => {
    skipNextGridTouchEnd = false;
  }, 200);
}
function shouldSkipNextGridTouchEnd() {
  if (!skipNextGridTouchEnd) return false;
  skipNextGridTouchEnd = false;
  return true;
}

function lsPoint(x, y) {
  return { X: x, Y: y };
}
function lsDist(a, b) {
  const dx = b.X - a.X;
  const dy = b.Y - a.Y;
  return Math.hypot(dx, dy);
}
function lsPathLen(pts) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += lsDist(pts[i - 1], pts[i]);
  return d;
}
function lsCentroid(pts) {
  let x = 0;
  let y = 0;
  for (let i = 0; i < pts.length; i++) {
    x += pts[i].X;
    y += pts[i].Y;
  }
  return lsPoint(x / pts.length, y / pts.length);
}
function lsBBox(pts) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    minX = Math.min(minX, pts[i].X);
    maxX = Math.max(maxX, pts[i].X);
    minY = Math.min(minY, pts[i].Y);
    maxY = Math.max(maxY, pts[i].Y);
  }
  return { width: maxX - minX, height: maxY - minY };
}
function lsResample(points, n) {
  if (points.length < 2) return points;
  const pts = [...points];
  const I = lsPathLen(pts) / (n - 1);
  let D = 0;
  const newpoints = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const d = lsDist(pts[i - 1], pts[i]);
    if (D + d >= I) {
      const qx =
        pts[i - 1].X + ((I - D) / d) * (pts[i].X - pts[i - 1].X);
      const qy =
        pts[i - 1].Y + ((I - D) / d) * (pts[i].Y - pts[i - 1].Y);
      const q = lsPoint(qx, qy);
      newpoints.push(q);
      pts.splice(i, 0, q);
      D = 0;
    } else D += d;
  }
  if (newpoints.length === n - 1) newpoints.push(pts[pts.length - 1]);
  return newpoints;
}
function lsIndicativeAngle(points) {
  const c = lsCentroid(points);
  return Math.atan2(points[0].Y - c.Y, points[0].X - c.X);
}
function lsRotateBy(points, radians) {
  const c = lsCentroid(points);
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return points.map((p) =>
    lsPoint(
      (p.X - c.X) * cos - (p.Y - c.Y) * sin + c.X,
      (p.X - c.X) * sin + (p.Y - c.Y) * cos + c.Y,
    ),
  );
}
function lsScaleTo(points, size) {
  const bb = lsBBox(points);
  const w = Math.max(bb.width, 1e-6);
  const h = Math.max(bb.height, 1e-6);
  return points.map((p) => lsPoint((p.X * size) / w, (p.Y * size) / h));
}
function lsTranslateTo(points, pt) {
  const c = lsCentroid(points);
  return points.map((p) => lsPoint(p.X + pt.X - c.X, p.Y + pt.Y - c.Y));
}
function lsPathDist(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += lsDist(a[i], b[i]);
  return d / a.length;
}
const LS_PHI = 0.5 * (-1.0 + Math.sqrt(5.0));
function lsDistAtAngle(points, template, radians) {
  return lsPathDist(lsRotateBy(points, radians), template.points);
}
function lsDistBestAngle(points, template) {
  let a = -0.785;
  let b = 0.785;
  const threshold = 0.035;
  let x1 = LS_PHI * a + (1.0 - LS_PHI) * b;
  let f1 = lsDistAtAngle(points, template, x1);
  let x2 = (1.0 - LS_PHI) * a + LS_PHI * b;
  let f2 = lsDistAtAngle(points, template, x2);
  while (Math.abs(b - a) > threshold) {
    if (f1 < f2) {
      b = x2;
      x2 = x1;
      f2 = f1;
      x1 = LS_PHI * a + (1.0 - LS_PHI) * b;
      f1 = lsDistAtAngle(points, template, x1);
    } else {
      a = x1;
      x1 = x2;
      f1 = f2;
      x2 = (1.0 - LS_PHI) * a + LS_PHI * b;
      f2 = lsDistAtAngle(points, template, x2);
    }
  }
  return Math.min(f1, f2);
}

/** ○ closed-loop circle gesture (heuristic match). */
const CIRCLE_MIN_SAMPLES = 14;
const CIRCLE_MIN_PATH_LEN = 90;
const CIRCLE_CLOSE_FRACTION = 0.42; // max start/end distance as fraction of bbox diagonal (allow slightly-open circles)
const CIRCLE_ASPECT_MIN = 0.55;
const CIRCLE_ASPECT_MAX = 1.8;
const CIRCLE_RADIAL_CV_MAX = 0.45; // coefficient of variation of radius distances

function isCircleDrawGesture(rawPoints) {
  if (rawPoints.length < CIRCLE_MIN_SAMPLES) return false;
  const pathLen = lsPathLen(rawPoints);
  if (pathLen < CIRCLE_MIN_PATH_LEN) return false;

  // Bounding box + closure
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of rawPoints) {
    if (p.X < minX) minX = p.X;
    if (p.Y < minY) minY = p.Y;
    if (p.X > maxX) maxX = p.X;
    if (p.Y > maxY) maxY = p.Y;
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const diag = Math.hypot(w, h) || 1;
  const close = lsDist(rawPoints[0], rawPoints[rawPoints.length - 1]);
  if (close / diag > CIRCLE_CLOSE_FRACTION) return false;

  // Roughly round aspect ratio
  const aspect = w / h;
  if (aspect < CIRCLE_ASPECT_MIN || aspect > CIRCLE_ASPECT_MAX) return false;

  // Radial variance around centroid should be low-ish for a circle.
  let cx = 0,
    cy = 0;
  for (const p of rawPoints) {
    cx += p.X;
    cy += p.Y;
  }
  cx /= rawPoints.length;
  cy /= rawPoints.length;
  let rSum = 0;
  let rs = new Array(rawPoints.length);
  for (let i = 0; i < rawPoints.length; i++) {
    const dx = rawPoints[i].X - cx;
    const dy = rawPoints[i].Y - cy;
    const r = Math.hypot(dx, dy);
    rs[i] = r;
    rSum += r;
  }
  const rMean = rSum / rawPoints.length || 0;
  if (rMean < 6) return false;
  let varSum = 0;
  for (const r of rs) {
    const d = r - rMean;
    varSum += d * d;
  }
  const rStd = Math.sqrt(varSum / rawPoints.length) || 0;
  const cv = rStd / rMean;
  if (cv > CIRCLE_RADIAL_CV_MAX) return false;

  return true;
}

function triEligiblePointerTarget(el) {
  if (!el?.closest) return false;
  if (!el.closest("#main-app-content")) return false;
  if (
    el.closest(
      "input, textarea, select, button, a[href], .magnify-lens",
    )
  )
    return false;
  if (el.closest("#faux-lockscreen")) return false;
  return true;
}

let triStroke = null;

function initCircleDrawLock() {
  const minSeg = 2;

  window.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!isAppAuthorized()) return;
      if (document.getElementById("faux-lockscreen")?.classList.contains("active"))
        return;
      if (!triEligiblePointerTarget(e.target)) return;
      triStroke = { id: e.pointerId, pts: [lsPoint(e.clientX, e.clientY)] };
    },
    true,
  );

  window.addEventListener(
    "pointermove",
    (e) => {
      if (!triStroke || triStroke.id !== e.pointerId) return;
      const last = triStroke.pts[triStroke.pts.length - 1];
      const q = lsPoint(e.clientX, e.clientY);
      if (!last || lsDist(last, q) >= minSeg) triStroke.pts.push(q);
    },
    true,
  );

  const endStroke = (e) => {
    if (!triStroke || triStroke.id !== e.pointerId) return;
    const pts = triStroke.pts;
    triStroke = null;
    if (pts.length < CIRCLE_MIN_SAMPLES) return;
    if (!isAppAuthorized()) return;
    if (document.getElementById("faux-lockscreen")?.classList.contains("active"))
      return;
    /* Theme / module changes use horizontal (or long straight) swipes on the grid — do not
       treat those as the closed ○ lock gesture (same stroke can spuriously match under noisy paths). */
    const pathLen = lsPathLen(pts);
    if (pathLen >= 80) {
      const span = lsDist(pts[0], pts[pts.length - 1]);
      // Only reject very straight strokes as “swipes”.
      // Circles are often slightly open, which can look like a diagonal swipe by span/pathLen alone.
      if (span / pathLen > 0.8) return;
    }
    if (!isCircleDrawGesture(pts)) return;
    e.preventDefault();
    e.stopPropagation();
    armSkipNextGridTouchEnd();
    tryAuxGestureLock();
  };

  window.addEventListener("pointerup", endStroke, true);
  window.addEventListener("pointercancel", endStroke, true);
}

function initFauxLockscreen() {
  const fauxLockscreen = document.getElementById("faux-lockscreen");
  if (!fauxLockscreen) {
    console.warn("[Switchblade] #faux-lockscreen missing from DOM");
    return;
  }

  if (typeof window !== "undefined") {
    window.showSwitchbladeLockscreen = showLockscreenIfUnlocked;
    window.__sbSkipNextGridTouchEnd = shouldSkipNextGridTouchEnd;
  }

  initShareGlyphTripleTap();
  initCtrlShiftL();
  initWheelPinch();
  initVolumeKey();
  initCircleDrawLock();

  // Dismiss gestures:
  // - primary: vertical swipe (up or down), tracked by peak movement (not just end point)
  // - secondary: short tap ONLY on the clock area
  const UNLOCK_SWIPE_MIN_PX = 30;
  const UNLOCK_SWIPE_MAX_X_DRIFT = 140;
  const UNLOCK_TAP_MAX_DIST_PX = 18;
  const UNLOCK_TAP_MAX_MS = 380;
  let unlockStart = null;

  const consumeWhileActive = (e) => {
    if (!fauxLockscreen.classList.contains("active")) return;
    try {
      e.preventDefault?.();
    } catch (_) {}
    try {
      e.stopPropagation?.();
    } catch (_) {}
    armSkipNextGridTouchEnd();
  };

  const updateUnlockTrack = (track, x, y) => {
    if (!track) return;
    track.lastX = x;
    track.lastY = y;
    const dx = x - track.x;
    const dy = y - track.y;
    track.maxAbsDx = Math.max(track.maxAbsDx, Math.abs(dx));
    track.maxAbsDy = Math.max(track.maxAbsDy, Math.abs(dy));
  };

  const isUnlockSwipe = (track) => {
    if (!track) return false;
    const peakX = Number(track.maxAbsDx || 0);
    const peakY = Number(track.maxAbsDy || 0);
    if (peakY < UNLOCK_SWIPE_MIN_PX) return false; // must move vertically far enough
    if (peakX > UNLOCK_SWIPE_MAX_X_DRIFT) return false; // reject broad sideways drags
    if (peakY < peakX * 1.05) return false; // require mostly vertical motion
    return true;
  };

  const isUnlockTap = (track, end) => {
    if (!track || !end) return false;
    if (!track.inClockArea) return false;
    const dx = end.x - track.x;
    const dy = end.y - track.y;
    const dist = Math.hypot(dx, dy);
    const dt = Math.max(0, Number(end.t || 0) - Number(track.t || 0));
    return dist <= UNLOCK_TAP_MAX_DIST_PX && dt <= UNLOCK_TAP_MAX_MS;
  };

  const shouldHideByGesture = (track, end) =>
    isUnlockSwipe(track) || isUnlockTap(track, end);

  if ("PointerEvent" in window) {
    fauxLockscreen.addEventListener(
      "pointerdown",
      (e) => {
        if (!fauxLockscreen.classList.contains("active")) return;
        if (!e.isPrimary) return;
        try {
          if (typeof fauxLockscreen.setPointerCapture === "function") {
            fauxLockscreen.setPointerCapture(e.pointerId);
          }
        } catch {
          /* ignore pointer capture failures */
        }
        unlockStart = {
          x: e.clientX,
          y: e.clientY,
          t: Date.now(),
          inClockArea: !!(e.target && e.target.closest && e.target.closest(".ls-clock-area")),
          lastX: e.clientX,
          lastY: e.clientY,
          maxAbsDx: 0,
          maxAbsDy: 0,
        };
        consumeWhileActive(e);
      },
      true,
    );
    window.addEventListener(
      "pointermove",
      (e) => {
        if (!fauxLockscreen.classList.contains("active")) return;
        if (!unlockStart || !e.isPrimary) return;
        updateUnlockTrack(unlockStart, e.clientX, e.clientY);
      },
      true,
    );
    window.addEventListener(
      "pointerup",
      (e) => {
        if (!fauxLockscreen.classList.contains("active")) return;
        if (!e.isPrimary) return;
        const end = { x: e.clientX, y: e.clientY, t: Date.now() };
        updateUnlockTrack(unlockStart, e.clientX, e.clientY);
        const shouldHide = shouldHideByGesture(unlockStart, end);
        unlockStart = null;
        consumeWhileActive(e);
        if (shouldHide) hideLockscreen();
      },
      true,
    );
    fauxLockscreen.addEventListener(
      "pointercancel",
      () => {
        unlockStart = null;
      },
      true,
    );
  } else {
    fauxLockscreen.addEventListener(
      "touchstart",
      (e) => {
        if (!fauxLockscreen.classList.contains("active")) return;
        const t = e.changedTouches && e.changedTouches[0];
        unlockStart = t
          ? {
              x: t.clientX,
              y: t.clientY,
              t: Date.now(),
              inClockArea: !!(e.target && e.target.closest && e.target.closest(".ls-clock-area")),
              lastX: t.clientX,
              lastY: t.clientY,
              maxAbsDx: 0,
              maxAbsDy: 0,
            }
          : null;
        consumeWhileActive(e);
      },
      { capture: true, passive: false },
    );
    window.addEventListener(
      "touchmove",
      (e) => {
        if (!fauxLockscreen.classList.contains("active")) return;
        if (!unlockStart) return;
        const t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        updateUnlockTrack(unlockStart, t.clientX, t.clientY);
      },
      { capture: true, passive: false },
    );
    window.addEventListener(
      "touchend",
      (e) => {
        if (!fauxLockscreen.classList.contains("active")) return;
        const t = e.changedTouches && e.changedTouches[0];
        const end = t ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
        if (t) updateUnlockTrack(unlockStart, t.clientX, t.clientY);
        const shouldHide = shouldHideByGesture(unlockStart, end);
        unlockStart = null;
        consumeWhileActive(e);
        if (shouldHide) hideLockscreen();
      },
      { capture: true, passive: false },
    );
    fauxLockscreen.addEventListener(
      "touchcancel",
      () => {
        unlockStart = null;
      },
      { capture: true, passive: false },
    );
  }

  // Desktop trackpads commonly emit wheel deltas (not pointer drags) for swipe-like gestures.
  // Treat a meaningful vertical wheel gesture as unlock while lockscreen is active.
  fauxLockscreen.addEventListener(
    "wheel",
    (e) => {
      if (!fauxLockscreen.classList.contains("active")) return;
      const dy = Math.abs(Number(e.deltaY || 0));
      if (dy < 8) {
        consumeWhileActive(e);
        return;
      }
      consumeWhileActive(e);
      hideLockscreen();
    },
    { capture: true, passive: false },
  );

  fauxLockscreen.addEventListener("click", consumeWhileActive, true);

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && fauxLockscreen.classList.contains("active")) {
      hideLockscreen();
    }
  });
}

initFauxLockscreen();
