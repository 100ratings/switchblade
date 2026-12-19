/**
 * @file fmp-chrome.js
 * @purpose FMP Photos-app chrome: header title, bottom bar, zoom overlay, selection marks.
 */

const TITLE_SEL = ".urban_shaman-header .urban_shaman-title";
const LEFT_SEL = ".urban_shaman-header .urban_shaman-blue-btn:first-child";
const RIGHT_SEL = ".urban_shaman-header .urban_shaman-blue-btn:last-child";

let _wired = false;
/** @type {null | Record<string, () => void>} */
let _handlers = null;
/** @type {Promise<object> | null} */
let _gapPromise = null;

function fmpGapVer() {
  return encodeURIComponent(
    (typeof window !== "undefined" && window.__SB_APP_VERSION) ||
      (typeof window !== "undefined" && window.__SB_BOOTSTRAP_VERSION) ||
      "dev"
  );
}

function loadFmpGapPanel() {
  if (!_gapPromise) {
    _gapPromise = import(`./fmp-gap-panel.js?v=${fmpGapVer()}`);
  }
  return _gapPromise;
}

function syncFmpGapSelection(selected) {
  const count = selected ? selected.filter(Boolean).length : 0;
  void loadFmpGapPanel().then((gap) => {
    gap.bindFmpGapPanel();
    gap.setFmpGapSelectionCount(16, count);
  });
}

export function bindFmpChrome(handlers) {
  _handlers = handlers;
  if (_wired) return;
  _wired = true;
  const left = document.querySelector(LEFT_SEL);
  const right = document.querySelector(RIGHT_SEL);
  const selectAll = document.getElementById("fmp-select-all");
  const rotate = document.getElementById("fmp-rotate");
  const share = document.getElementById("fmp-share");
  const prev = document.getElementById("fmp-nav-prev");
  const next = document.getElementById("fmp-nav-next");
  const overlay = document.getElementById("fmp-zoom-overlay");
  left?.addEventListener("click", (ev) => {
    if (!document.body.classList.contains("fmp-active")) return;
    ev.preventDefault();
    ev.stopPropagation();
    _handlers?.onCollections?.();
  });
  right?.addEventListener("click", (ev) => {
    if (!document.body.classList.contains("fmp-active")) return;
    ev.preventDefault();
    ev.stopPropagation();
    _handlers?.onSelect?.();
  });
  selectAll?.addEventListener("click", (ev) => {
    ev.preventDefault();
    _handlers?.onSelectAll?.();
  });
  rotate?.addEventListener("click", (ev) => {
    ev.preventDefault();
    _handlers?.onRotate?.();
  });
  share?.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
  });
  prev?.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    _handlers?.onPrev?.();
  });
  next?.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    _handlers?.onNext?.();
  });
  overlay?.addEventListener("click", (ev) => {
    if (ev.target && ev.target.id === "fmp-zoom-close") {
      _handlers?.onZoomClose?.();
      return;
    }
    _handlers?.onZoomClose?.();
  });
}

export function setFmpChromeVisible(on) {
  const bar = document.getElementById("fmp-bottom-bar");
  if (bar) {
    bar.hidden = !on;
  }
  const shuffle = document.getElementById("randomise-btn");
  if (shuffle) {
    if (on) shuffle.style.display = "none";
    else if (!document.body.classList.contains("camera-mode-active")) {
      shuffle.style.display = "";
    }
  }
  void loadFmpGapPanel().then((gap) => {
    gap.bindFmpGapPanel();
    gap.setFmpGapPanelVisible(!!on);
  });
}

export function setFmpAlbumTitle(title) {
  const el = document.querySelector(TITLE_SEL);
  if (el) el.textContent = title || "Photos";
}

export function setFmpBottomActionsVisible(on) {
  const bar = document.getElementById("fmp-bottom-bar");
  if (!bar) return;
  bar.classList.toggle("fmp-bottom-bar--actions", !!on);
}

export function setFmpNavEnabled(_prevOn, _nextOn) {
  const prev = document.getElementById("fmp-nav-prev");
  const next = document.getElementById("fmp-nav-next");
  if (prev) prev.disabled = false;
  if (next) next.disabled = false;
}

export function openFmpZoom(src) {
  const overlay = document.getElementById("fmp-zoom-overlay");
  const img = document.getElementById("fmp-zoom-img");
  if (!overlay || !img) return;
  img.src = src || "";
  overlay.hidden = false;
  overlay.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => overlay.classList.add("show"));
}

export function closeFmpZoom() {
  const overlay = document.getElementById("fmp-zoom-overlay");
  const img = document.getElementById("fmp-zoom-img");
  if (overlay) {
    overlay.classList.remove("show");
    overlay.hidden = true;
    overlay.setAttribute("aria-hidden", "true");
  }
  if (img) img.src = "";
  try {
    if (typeof window.closeUrbanShamanZoom === "function") window.closeUrbanShamanZoom();
  } catch {
    /* ignore */
  }
}

export function isFmpZoomOpen() {
  const overlay = document.getElementById("fmp-zoom-overlay");
  const urban = document.getElementById("urban_shaman-overlay");
  return !!(
    (overlay && !overlay.hidden) ||
    (urban && urban.classList.contains("show"))
  );
}

/**
 * @param {boolean[]} selected
 * @param {boolean[]} rotatedFlags
 * @param {{ staggerMs?: number, staggerStep?: number[], staggerOrder?: number[] }} [opts]
 */
export function syncFmpTileChrome(selected, rotatedFlags, opts) {
  const boxes = document.querySelectorAll("#grid-container > .box");
  const staggerMs = opts && opts.staggerMs > 0 ? opts.staggerMs : 0;
  const stepArr = opts && Array.isArray(opts.staggerStep) ? opts.staggerStep : null;
  const order = opts && Array.isArray(opts.staggerOrder) ? opts.staggerOrder : null;
  const delayIndex = new Map();
  if (stepArr) {
    stepArr.forEach((step, tileIndex) => {
      if (step >= 0) delayIndex.set(tileIndex, step);
    });
  } else if (order) {
    order.forEach((tileIndex, seq) => delayIndex.set(tileIndex, seq));
  }
  boxes.forEach((box, i) => {
    const on = !!(selected && selected[i]);
    const rotated = !!(rotatedFlags && rotatedFlags[i]);
    box.classList.remove("selected", "selected-color");
    box.classList.toggle("fmp-picked", on);
    const img = box.querySelector("img.sprite-img");
    if (img && staggerMs && delayIndex.has(i)) {
      img.style.transitionDelay = `${delayIndex.get(i) * staggerMs}ms`;
    }
    box.classList.toggle("fmp-rotated", rotated);
    let badge = box.querySelector(".fmp-check");
    if (on) {
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "fmp-check";
        badge.setAttribute("aria-hidden", "true");
        box.appendChild(badge);
      }
    } else if (badge) {
      badge.remove();
    }
  });
  syncFmpGapSelection(selected);
}
