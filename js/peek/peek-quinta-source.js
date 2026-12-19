import { itemPt } from "../pt-br.js";
/**
 * @file peek-quinta-source.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Resolve peek-history Quinta dot rows from theme strategy and entry shape.
 * @depends ../themes/theme-registry.js, ./emoji-official-names.js
 * @sideEffects None (reads theme registry).
 */
import { getEmojiOfficialName } from "./emoji-official-names.js";
import { getThemeRegistry } from "../themes/theme-registry.js";
import * as Storage from "../persistence/storage.js";

export const PEEK_QUINTA_DEFAULT_STRATEGY = "item_caption";
// Diagnostic token so the Credits -> Version & license panel can prove
// exactly which peek-quinta-source module build is currently executing.
export const PEEK_QUINTA_SOURCE_BUILD_TOKEN = "pq-2026-06-10-movies-v1";
try {
  if (typeof window !== "undefined") {
    window.__SB_PEEK_QUINTA_TOKEN = PEEK_QUINTA_SOURCE_BUILD_TOKEN;
  }
} catch {
  /* ignore diagnostics write failures */
}

function strategyForMode(modeId) {
  if (!modeId) return PEEK_QUINTA_DEFAULT_STRATEGY;
  const t = getThemeRegistry()[modeId];
  return t?.peekQuintaSource ?? PEEK_QUINTA_DEFAULT_STRATEGY;
}

/** Movies theme labels are "Title (YYYY)" — Quinta uses title only. */
export function movieTitleForPeekQuinta(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  const m = s.match(/^(.+?)\s+\((\d{4})\)$/);
  return m ? m[1].trim() : s;
}

/** Character count excluding whitespace and punctuation (Quinta effective length). */
export function peekQuintaEffectiveLength(s) {
  if (s == null) return 0;
  const chars = String(s).match(/[\p{L}\p{N}\p{M}]/gu);
  return chars ? chars.length : 0;
}

const SUIT_WORD = {
  "\u2665": "copas",
  "\u2666": "ouros",
  "\u2660": "espadas",
  "\u2663": "paus",
};

const SUIT_LETTER = {
  H: "copas",
  D: "ouros",
  S: "espadas",
  C: "paus",
};

const RANK_WORD = {
  A: "ás",
  "2": "dois",
  "3": "três",
  "4": "quatro",
  "5": "cinco",
  "6": "seis",
  "7": "sete",
  "8": "oito",
  "9": "nove",
  "10": "dez",
  J: "valete",
  Q: "dama",
  K: "rei",
};

/**
 * Spelled suit name + rank word, e.g. setedecopas, for Quinta length.
 * Accepts display forms from formatCardString (unicode suit or trailing H/D/S/C).
 */
export function playingCardToPeekQuintaSpellString(raw) {
  let s = String(raw ?? "").trim();
  if (!s) return null;
  let suitWord = null;
  let rankPart = "";
  const lastCh = s.slice(-1);
  if (SUIT_WORD[lastCh]) {
    suitWord = SUIT_WORD[lastCh];
    rankPart = s.slice(0, -1).trim();
  } else {
    const L = lastCh.toUpperCase();
    if (SUIT_LETTER[L]) {
      suitWord = SUIT_LETTER[L];
      rankPart = s.slice(0, -1).trim();
    }
  }
  if (!suitWord || !rankPart) return null;
  const rankKey = rankPart.toUpperCase();
  const rankWord = RANK_WORD[rankKey];
  if (!rankWord) return null;
  return `${rankWord}de${suitWord}`;
}

function mod(n, m) {
  return ((n % m) + m) % m;
}

function truncTowardZero(x) {
  return x < 0 ? Math.ceil(x) : Math.floor(x);
}

function getQuintaSetSizeFromStorage() {
  try {
    const raw = Storage.getItem(Storage.STORAGE_KEYS.QUINTA_SET_SIZE);
    const n = raw != null ? parseInt(raw, 10) : 5;
    return [2, 3, 4, 5].includes(n) ? n : 5;
  } catch {
    return 5;
  }
}

function parsePureNumericQuintaValue(sourceString) {
  const raw = String(sourceString ?? "").trim();
  if (!raw) return null;
  // Pure numeric token only (no card/suit/emoji/mixed text).
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw)) return null;
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return null;
  return truncTowardZero(n);
}

/** Same mapping rules as Quinta state selection; returns slot 0..3. */
export function getQuintaSlotForNumber(t) {
  const setSize = getQuintaSetSizeFromStorage();
  const val = truncTowardZero(
    typeof t === "number" ? t : parseFloat(String(t)),
  );
  if (!Number.isFinite(val)) return 3;

  // SET 3 / SET 2: parity only.
  if (setSize === 3 || setSize === 2) return val % 2 === 0 ? 0 : 1; // A/B

  const isMatch = (n, base) => {
    const r = mod(n, base);
    return r === 0 || r === 2 || n === 2;
  };

  if (setSize === 4) {
    if (val % 2 === 0) return isMatch(val, 6) ? 0 : 2; // A : C
    const v = val + 1;
    return isMatch(v, 6) ? 1 : 3; // B : D
  }

  // SET 5 (Quinta)
  if (val % 2 === 0) return isMatch(val, 8) ? 0 : 3; // A : D
  const v = val + 1;
  return isMatch(v, 8) ? 1 : 2; // B : C
}

/**
 * Four-dot Quinta HUD (same rules as {@link buildPeekHistoryQuintaDotsHtml}).
 * @param {string|null|undefined} sourceString from {@link getPeekQuintaSourceString}; use `null` when there is no quinta row for the entry.
 * @returns {{ type: "none" } | { type: "empty" } | { type: "active", index: 0 | 1 | 2 | 3, length: number, metric: "length" | "number" }}
 */
export function getPeekHistoryQuintaHudState(sourceString) {
  if (sourceString === null) return { type: "none" };
  const numericValue = parsePureNumericQuintaValue(sourceString);
  if (numericValue != null) {
    const slot = getQuintaSlotForNumber(numericValue);
    return { type: "active", index: slot, length: numericValue, metric: "number" };
  }
  const len = peekQuintaEffectiveLength(sourceString);
  if (!len) return { type: "empty" };
  const slot = getQuintaSlotForNumber(len);
  // Swap A/B positions: dot 1 = A, dot 2 = B.
  return { type: "active", index: slot, length: len, metric: "length" };
}

function defaultEscapeAttr(e) {
  if (e == null) return "";
  return String(e)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * One row of four Quinta dots from a semantic source string
 * (effective length = non-space, non-punctuation chars).
 * @param {string} sourceString
 * @param {(s: string) => string} [escapeAttr]
 */
export function buildPeekHistoryQuintaDotsHtml(sourceString, escapeAttr) {
  const esc = escapeAttr || defaultEscapeAttr;
  const state = getPeekHistoryQuintaHudState(sourceString);
  let parts = [];
  if (state.type === "empty") {
    for (let i = 0; i < 4; i++) {
      parts.push('<span class="peek-booktest-quinta-dot"></span>');
    }
    return (
      '<span class="peek-booktest-quinta peek-booktest-quinta--empty" aria-hidden="true">' +
      parts.join("") +
      "</span>"
    );
  }
  if (state.type !== "active") {
    return "";
  }
  const len = state.length;
  const dotIndex = state.index;
  const metricLabel =
    state.metric === "number"
      ? "número " + len
      : "tamanho " + len + " sem espaços nem pontuação";
  let aria =
    "Início do Quinta " +
    (dotIndex + 1) +
    " de 4 (" +
    metricLabel +
    ")";
  for (let i = 0; i < 4; i++) {
    parts.push(
      '<span class="peek-booktest-quinta-dot' +
        (i === dotIndex ? " peek-booktest-quinta-dot--on" : "") +
        '"></span>',
    );
  }
  return (
    '<span class="peek-booktest-quinta" role="img" aria-label="' +
    esc(aria) +
    '">' +
    parts.join("") +
    "</span>"
  );
}

/**
 * Raw string whose effective length drives Quinta; null = no quinta row (e.g. colors swatch).
 * @param {*} entry Peek history item
 * @param {{ currentMode?: string }} [context]
 * @returns {string|null}
 */
export function getPeekQuintaSourceString(entry, context = {}) {
  const { currentMode } = context;
  const reg = getThemeRegistry();

  if (entry == null) return null;

  if (typeof entry === "object" && entry.btKind === "page") {
    return entry.btWord != null ? String(entry.btWord) : "";
  }
  if (typeof entry === "object" && entry.btKind === "word") {
    return entry.n != null ? String(entry.n) : "";
  }

  if (typeof entry === "string") {
    const t = entry.trim();
    if (!t) return null;
    if (/^#[0-9A-Fa-f]{3}$/i.test(t) || /^#[0-9A-Fa-f]{6}$/i.test(t))
      return null;
    // Prefer direct official-name lookup first; this is robust to emoji variation-selector
    // normalization differences across browsers/devices.
    const directEmojiName = getEmojiOfficialName(t);
    if (directEmojiName) return directEmojiName;
    const strat = strategyForMode(currentMode);
    if (strat === "none") return null;
    if (strat === "spelled_card") {
      return playingCardToPeekQuintaSpellString(entry) ?? entry;
    }
    if (strat === "movie_title") {
      return movieTitleForPeekQuinta(entry);
    }
    return String(itemPt(currentMode,entry));
  }

  if (typeof entry !== "object") return null;

  if (entry.n != null && entry.svg) {
    const strat = strategyForMode("esp");
    if (strat === "none") return null;
    return String(itemPt(entry.mode || (entry.svg ? "esp" : currentMode),entry.n));
  }

  if (entry.n != null && entry.mode && reg[entry.mode]) {
    if (typeof entry.n === "string") {
      // Same robustness for object-shaped history entries.
      const directEmojiName = getEmojiOfficialName(entry.n);
      if (directEmojiName) return directEmojiName;
    }
    const strat = strategyForMode(entry.mode);
    if (strat === "none") return null;
    if (strat === "watson_keyword")
      return String(entry.usKeyword || entry.n || "");
    if (strat === "spelled_card") {
      return (
        playingCardToPeekQuintaSpellString(String(entry.n)) || String(entry.n)
      );
    }
    if (strat === "movie_title") {
      return movieTitleForPeekQuinta(entry.n);
    }
    return String(itemPt(entry.mode || (entry.svg ? "esp" : currentMode),entry.n));
  }

  if (entry.appState != null && entry.n != null) {
    return String(itemPt(entry.mode || (entry.svg ? "esp" : currentMode),entry.n));
  }

  if (entry.text != null) {
    return getPeekQuintaSourceString(entry.text, context);
  }

  return null;
}

