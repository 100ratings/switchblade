/**
 * @file voxel-grammar.js
 * @purpose Build Vosk JSON grammar word lists per theme ([unk] + allowed phrases).
 */

import {
  collectGrammarPhrasesFromCompiled,
  getCompiledWordlist,
} from "./voxel-wordlist-source.js";

/** Required by Vosk for out-of-list audio; always first in the JSON array. */
export const VOSK_GRAMMAR_UNK = "[unk]";

const NUM_ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];

const NUM_TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

/** @param {number} n */
function spokenPhraseForGrammarNumber(n) {
  if (!Number.isFinite(n) || n < 0 || n > 100) return String(n);
  if (n === 100) return "one hundred";
  if (n < 20) return NUM_ONES[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const tensWord = NUM_TENS[tens];
  if (!tensWord) return String(n);
  if (ones === 0) return tensWord;
  return `${tensWord} ${NUM_ONES[ones]}`;
}

/**
 * Canonical numbers Vosk word list (0–100). Lives here so grammar never depends on a
 * stale cached voxel-numbers-phrases.js missing getNumbersVoskGrammarPhrases.
 * @returns {string[]}
 */
export function buildNumbersGrammarPhrases() {
  /** @type {string[]} */
  const list = [VOSK_GRAMMAR_UNK, "zero"];
  for (let n = 1; n <= 100; n++) {
    list.push(spokenPhraseForGrammarNumber(n).toLowerCase());
  }
  return list;
}

/** Pre-built at load — numbers grammar must never depend on lexicon or numbers-phrases. */
export const NUMBERS_VOSK_GRAMMAR_JSON = JSON.stringify(buildNumbersGrammarPhrases());

/**
 * @returns {string}
 */
export function getNumbersVoskGrammarJson() {
  return NUMBERS_VOSK_GRAMMAR_JSON;
}

/**
 * @param {string[]} phrases
 * @returns {string | null} JSON array string for KaldiRecognizer constructor
 */
export function formatVoskGrammar(phrases) {
  /** @type {Set<string>} */
  const set = new Set([VOSK_GRAMMAR_UNK]);
  for (const raw of phrases || []) {
    const p = String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
    if (!p || p === VOSK_GRAMMAR_UNK) continue;
    if (p.length > 80) continue;
    set.add(p);
  }
  const list = [...set];
  if (list.length < 2) return null;
  return JSON.stringify(list);
}

/**
 * @param {string} themeId
 * @param {{ entries?: { phrase?: string }[] }} lexicon
 * @param {typeof import("./voxel-numbers-phrases.js")} [numbersPhrases]
 * @returns {string[]}
 */
export function collectGrammarPhrasesForTheme(themeId, lexicon, _numbersPhrases) {
  const id = String(themeId);
  const compiled = getCompiledWordlist(id);
  if (compiled) {
    const fromCompiled = collectGrammarPhrasesFromCompiled(id, compiled, lexicon);
    if (fromCompiled) return fromCompiled;
    if (id === "numbers") return buildNumbersGrammarPhrases();
  }
  if (id === "numbers") {
    return buildNumbersGrammarPhrases();
  }
  const out = [];
  for (const entry of lexicon?.entries || []) {
    const p = String(entry.phrase || "")
      .trim()
      .toLowerCase();
    if (p) out.push(p);
  }
  return out;
}

/**
 * @param {string} themeId
 * @param {number} entryCount
 */
export function shouldUseVoskGrammar(_themeId, entryCount) {
  return entryCount > 0;
}

/**
 * @param {{ entries?: { phrase?: string }[] }} lexicon
 * @param {string} themeId
 * @param {typeof import("./voxel-numbers-phrases.js")} [numbersPhrases]
 * @returns {string | null}
 */
export function buildThemeVoskGrammar(lexicon, themeId, numbersPhrases) {
  const id = String(themeId);
  if (id === "numbers") {
    if (typeof numbersPhrases?.buildNumbersVoskGrammar === "function") {
      return numbersPhrases.buildNumbersVoskGrammar(lexicon);
    }
    const compiled = getCompiledWordlist(id);
    if (compiled) {
      const fromCompiled = collectGrammarPhrasesFromCompiled(id, compiled, lexicon);
      if (fromCompiled?.length) return formatVoskGrammar(fromCompiled);
    }
    if (typeof numbersPhrases?.getNumbersVoskGrammarPhrases === "function") {
      return formatVoskGrammar(numbersPhrases.getNumbersVoskGrammarPhrases());
    }
    return NUMBERS_VOSK_GRAMMAR_JSON;
  }
  const phrases = collectGrammarPhrasesForTheme(id, lexicon, numbersPhrases);
  return formatVoskGrammar(phrases);
}

/**
 * @param {string | null | undefined} grammarJson
 * @returns {{ ok: boolean, count: number, hasUnk: boolean }}
 */
export function inspectVoskGrammar(grammarJson) {
  if (!grammarJson || !String(grammarJson).trim()) {
    return { ok: false, count: 0, hasUnk: false };
  }
  try {
    const list = JSON.parse(String(grammarJson));
    if (!Array.isArray(list)) return { ok: false, count: 0, hasUnk: false };
    return {
      ok: true,
      count: list.length,
      hasUnk: list.includes(VOSK_GRAMMAR_UNK),
    };
  } catch {
    return { ok: false, count: 0, hasUnk: false };
  }
}
