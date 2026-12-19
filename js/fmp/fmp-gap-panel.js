/**
 * @file fmp-gap-panel.js
 * @purpose Scalable filler between FMP grid and bottom bar; tap to cycle preview layouts.
 */

const STORAGE_KEY = "fmp_gap_variant";
const LEGACY_VARIANT_COUNT = 6;

export const FMP_GAP_VARIANTS = [
  { id: "albums", label: "Álbuns" },
  { id: "edit", label: "Barra de edição" },
  { id: "storage", label: "Armazenamento" },
  { id: "count", label: "Total de itens" },
  { id: "search", label: "Buscar" },
];

let _wired = false;
let _variantIndex = 0;
let _totalItems = 16;
let _selectedCount = 0;

function panelEl() {
  return document.getElementById("fmp-gap-panel");
}

function countEl() {
  return document.getElementById("fmp-gap-count-text");
}

function normalizeStoredIndex(raw) {
  const n = parseInt(raw || "0", 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  if (n >= 0 && n < 4) return n;
  // Legacy 6-variant era: index 4 was faces (removed), 5 was search.
  if (n === 4 || n === 5) return 4;
  if (n >= LEGACY_VARIANT_COUNT) return 0;
  return Math.min(n, FMP_GAP_VARIANTS.length - 1);
}

function readStoredIndex() {
  try {
    return normalizeStoredIndex(localStorage.getItem(STORAGE_KEY));
  } catch {
    /* ignore */
  }
  return 0;
}

function storeIndex(index) {
  try {
    localStorage.setItem(STORAGE_KEY, String(index));
  } catch {
    /* ignore */
  }
}

function showVariant(index) {
  _variantIndex = ((index % FMP_GAP_VARIANTS.length) + FMP_GAP_VARIANTS.length) % FMP_GAP_VARIANTS.length;
  storeIndex(_variantIndex);
  const panel = panelEl();
  if (!panel) return;
  const activeId = FMP_GAP_VARIANTS[_variantIndex].id;
  panel.querySelectorAll(".fmp-gap-variant").forEach((el) => {
    const on = el.dataset.fmpGap === activeId;
    el.hidden = !on;
    el.classList.toggle("is-active", on);
  });
  refreshSelectionText();
}

function cycleVariant() {
  showVariant(_variantIndex + 1);
  try {
    if (navigator.vibrate) navigator.vibrate(12);
  } catch {
    /* ignore */
  }
}

function refreshSelectionText() {
  const el = countEl();
  if (!el) return;
  if (_selectedCount > 0) {
    el.textContent = `${_selectedCount} selecionado${_selectedCount === 1 ? "" : "s"}`;
  } else {
    el.textContent = `${_totalItems} ${_totalItems === 1 ? "item" : "itens"}`;
  }
}

export function bindFmpGapPanel() {
  if (_wired) return;
  _wired = true;
  _variantIndex = readStoredIndex();
  const panel = panelEl();
  if (!panel) return;
  panel.addEventListener("click", (ev) => {
    if (!document.body.classList.contains("fmp-active")) return;
    ev.preventDefault();
    ev.stopPropagation();
    cycleVariant();
  });
  showVariant(_variantIndex);
}

export function setFmpGapPanelVisible(on) {
  const panel = panelEl();
  if (!panel) return;
  if (on) {
    bindFmpGapPanel();
    panel.hidden = false;
    panel.setAttribute("aria-hidden", "false");
    showVariant(_variantIndex);
  } else {
    panel.hidden = true;
    panel.setAttribute("aria-hidden", "true");
  }
}

/**
 * @param {number} total
 * @param {number} selectedCount
 */
export function setFmpGapSelectionCount(total, selectedCount) {
  _totalItems = Number.isFinite(total) && total > 0 ? total : 16;
  _selectedCount = Number.isFinite(selectedCount) && selectedCount > 0 ? selectedCount : 0;
  refreshSelectionText();
}
