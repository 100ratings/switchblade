/**
 * @file force-fullscreen.js
 * @purpose Manual fullscreen via the JS Fullscreen API plus a minimal preference layer
 *          that re-enters fullscreen automatically on subsequent visits IF the user has
 *          previously tapped the "Enter fullscreen" button. Independent of the manifest
 *          display mode (which Chrome on Android can silently downgrade to standalone).
 *
 * Why this exists
 * ---------------
 * Even with `"display": "fullscreen"` in the manifest, Chrome on Android frequently runs
 * installed PWAs as `standalone` — which leaves the OS status bar AND the gesture nav
 * bar visible, with a 1px window-edge separator between them and the page. CSS cannot
 * reach that separator. The Fullscreen API CAN, because it's a runtime request that goes
 * through immersive sticky mode and bypasses the manifest entirely.
 *
 * UX choice
 * ---------
 * Earlier versions auto-armed on the first user gesture. That had a nasty failure mode:
 * if Chrome itself exited fullscreen for any reason (focus change, modal, visibility blip),
 * the page would be stuck out of fullscreen with no way back in. This version exposes a
 * dedicated FULLSCREEN button in Settings → Visual Style; tapping it persists "enabled" and re-arms on
 * future opens. Tapping it again exits and persists "disabled". No second-guessing.
 *
 * Public API (window.*)
 * ---------------------
 *   sbEnterFullscreen()    - request fullscreen and remember "enabled" preference
 *   sbExitFullscreen()     - exit fullscreen and remember "disabled" preference
 *   sbToggleFullscreen()   - flip; called by the in-app button
 *   sbIsFullscreen()       - boolean current state
 *   sbDiagnostics()        - console.table of display-mode, viewport, insets, pref
 *
 * iOS caveat
 * ----------
 * iOS Safari does NOT expose requestFullscreen on the document element in installed
 * PWAs. The button will gracefully no-op there. The only iOS lever for hiding the
 * status bar is the apple-mobile-web-app-status-bar-style meta tag.
 */

const PREF_KEY = "sb-fullscreen-pref-v1";
const PREF_ENABLED = "enabled";
const PREF_DISABLED = "disabled";

function isFullscreen() {
  return !!(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement
  );
}

function requestFs(el) {
  const target = el || document.documentElement;
  const fn =
    target.requestFullscreen ||
    target.webkitRequestFullscreen ||
    target.webkitEnterFullscreen ||
    target.mozRequestFullScreen ||
    target.msRequestFullscreen;
  if (!fn) {
    console.warn(
      "[Switchblade] Fullscreen API unavailable on this browser (likely iOS Safari in PWA mode).",
    );
    return Promise.reject(new Error("Tela cheia indisponível"));
  }
  try {
    return Promise.resolve(fn.call(target, { navigationUI: "hide" })).catch(
      (e) => {
        console.warn(
          "[Switchblade] requestFullscreen rejected:",
          e && e.message ? e.message : e,
        );
        throw e;
      },
    );
  } catch (e) {
    return Promise.reject(e);
  }
}

function exitFs() {
  if (!isFullscreen()) return Promise.resolve();
  const fn =
    document.exitFullscreen ||
    document.webkitExitFullscreen ||
    document.mozCancelFullScreen ||
    document.msExitFullscreen;
  if (!fn) return Promise.resolve();
  try {
    return Promise.resolve(fn.call(document)).catch(() => undefined);
  } catch {
    return Promise.resolve();
  }
}

function readPref() {
  try {
    return localStorage.getItem(PREF_KEY);
  } catch {
    return null;
  }
}

function writePref(v) {
  try {
    localStorage.setItem(PREF_KEY, v);
  } catch {
    /* ignore */
  }
}

let armedThisVisibility = false;

/**
 * If the user has previously enabled fullscreen, re-enter on the next user gesture.
 * Listener removes itself the first time it fires. We do NOT permanently disable on
 * fullscreenchange exit anymore — that was the bug that left users stranded out of
 * fullscreen with no way back in. The dedicated button is the source of truth.
 */
function armFirstGestureIfEnabled() {
  if (armedThisVisibility) return;
  if (readPref() !== PREF_ENABLED) return;
  if (isFullscreen()) return;
  armedThisVisibility = true;
  const events = ["touchend", "pointerup", "click"];
  const handler = () => {
    events.forEach((ev) => document.removeEventListener(ev, handler, true));
    if (isFullscreen()) return;
    if (readPref() !== PREF_ENABLED) return;
    requestFs().catch(() => {
      /* button still works as fallback */
    });
  };
  events.forEach((ev) =>
    document.addEventListener(ev, handler, { capture: true, passive: true }),
  );
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    armedThisVisibility = false;
    armFirstGestureIfEnabled();
    updateButtonLabel();
  }
});

document.addEventListener("fullscreenchange", () => {
  updateButtonLabel();
});
document.addEventListener("webkitfullscreenchange", () => {
  updateButtonLabel();
});

function updateButtonLabel() {
  const btn = document.getElementById("settings-fullscreen-btn");
  if (!btn) return;
  btn.innerText = isFullscreen() ? "SAIR DA TELA CHEIA" : "ATIVAR TELA CHEIA";
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", updateButtonLabel);
} else {
  updateButtonLabel();
}

armFirstGestureIfEnabled();

window.sbEnterFullscreen = function sbEnterFullscreen() {
  writePref(PREF_ENABLED);
  return requestFs().finally(() => {
    updateButtonLabel();
  });
};

window.sbExitFullscreen = function sbExitFullscreen() {
  writePref(PREF_DISABLED);
  return exitFs().finally(updateButtonLabel);
};

window.sbToggleFullscreen = function sbToggleFullscreen() {
  return isFullscreen() ? window.sbExitFullscreen() : window.sbEnterFullscreen();
};

window.sbIsFullscreen = isFullscreen;

function describeElementPath(el) {
  const parts = [];
  let n = el;
  while (n && n.tagName && parts.length < 6) {
    let s = n.tagName.toLowerCase();
    if (n.id) s += "#" + n.id;
    if (n.className && typeof n.className === "string") {
      const classes = n.className
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 3)
        .join(".");
      if (classes) s += "." + classes;
    }
    parts.unshift(s);
    n = n.parentElement;
  }
  return parts.join(" > ");
}

/**
 * Walk the top 12 rows of pixels at three x-positions and report which DOM
 * element is at each sample point along with its computed background colour
 * and top border. This is what tells us exactly which element is drawing the
 * mystery white line — no more guessing.
 */
function sampleTopEdge() {
  const samples = [];
  const w = window.innerWidth;
  const xs = [
    Math.max(2, Math.floor(w * 0.05)),
    Math.floor(w / 2),
    Math.min(w - 2, Math.floor(w * 0.95)),
  ];
  for (let y = 0; y < 12; y++) {
    for (const x of xs) {
      let el = null;
      try {
        el = document.elementFromPoint(x, y);
      } catch {
        /* skip */
      }
      if (!el) {
        samples.push({ y, x, found: "—" });
        continue;
      }
      const cs = getComputedStyle(el);
      samples.push({
        y,
        x,
        path: describeElementPath(el),
        bg: cs.backgroundColor,
        bdr: `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`,
        boxShadow: cs.boxShadow === "none" ? "" : cs.boxShadow,
      });
    }
  }
  return samples;
}

/** Standalone helper — always returns an array (never undefined). */
window.sbTopEdge = function sbTopEdge(maxY) {
  const lim = typeof maxY === "number" && maxY > 0 ? maxY : 12;
  const all = sampleTopEdge();
  return all.filter((row) => row.y < lim);
};

window.sbDiagnostics = function sbDiagnostics() {
  const cs = getComputedStyle(document.documentElement);
  const trim = (v) => (v && typeof v === "string" ? v.trim() : v);
  const summary = {
    "ua": navigator.userAgent,
    "display-mode (matchMedia)":
      [
        ["fullscreen", window.matchMedia("(display-mode: fullscreen)").matches],
        ["standalone", window.matchMedia("(display-mode: standalone)").matches],
        ["minimal-ui", window.matchMedia("(display-mode: minimal-ui)").matches],
        ["browser", window.matchMedia("(display-mode: browser)").matches],
      ]
        .filter(([, v]) => v)
        .map(([k]) => k)
        .join(", ") || "unknown",
    "navigator.standalone (iOS)": window.navigator.standalone === true,
    "fullscreenElement": isFullscreen(),
    "window.innerWidth x innerHeight": `${window.innerWidth}x${window.innerHeight}`,
    "screen.width x height": `${screen.width}x${screen.height}`,
    "screen.availWidth x availHeight": `${screen.availWidth}x${screen.availHeight}`,
    "visualViewport": window.visualViewport
      ? `${Math.round(window.visualViewport.width)}x${Math.round(window.visualViewport.height)} @${window.visualViewport.scale}`
      : "n/a",
    "safe-area-inset-top": trim(cs.getPropertyValue("--sai-top")) || "unset",
    "safe-area-inset-bottom": trim(cs.getPropertyValue("--sai-bottom")) || "unset",
    "body bg": getComputedStyle(document.body).backgroundColor,
    "html bg": getComputedStyle(document.documentElement).backgroundColor,
    "devicePixelRatio": window.devicePixelRatio,
    "fullscreen pref": readPref() || "unset",
    "body class": document.body.className || "(none)",
  };
  let topEdge = [];
  try {
    topEdge = sampleTopEdge();
  } catch (e) {
    console.warn("[Switchblade] sampleTopEdge failed:", e && e.message ? e.message : e);
    topEdge = [];
  }
  try {
    console.log("=== Switchblade diagnostics ===");
    console.table(summary);
    console.log("=== Top-edge pixel samples (find the white line) ===");
    console.table(topEdge);
  } catch {
    console.log(summary);
    console.log(topEdge);
  }
  const out = { summary, topEdge };
  // Some DevTools builds collapse nested returns; mirror as a top-level global too.
  window.__SB_LAST_TOP_EDGE = topEdge;
  return out;
};

console.log(
  "[Switchblade] force-fullscreen ready. Tap the FULLSCREEN button in Settings, or call sbEnterFullscreen() / sbDiagnostics().",
);
