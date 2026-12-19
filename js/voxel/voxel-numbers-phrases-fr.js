/**
 * @file voxel-numbers-phrases-fr.js
 * @purpose Generated number phrases for Voxel (fr).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "zero",
  1: "un",
  2: "deux",
  3: "trois",
  4: "quatre",
  5: "cinq",
  6: "six",
  7: "sept",
  8: "huit",
  9: "neuf",
  10: "dix",
  11: "onze",
  12: "douze",
  13: "treize",
  14: "quatorze",
  15: "quinze",
  16: "seize",
  17: "dix-sept",
  18: "dix-huit",
  19: "dix-neuf",
  20: "vingt",
  21: "vingt et un",
  22: "vingt-deux",
  23: "vingt-trois",
  24: "vingt-quatre",
  25: "vingt-cinq",
  26: "vingt-six",
  27: "vingt-sept",
  28: "vingt-huit",
  29: "vingt-neuf",
  30: "trente",
  31: "trente et un",
  32: "trente-deux",
  33: "trente-trois",
  34: "trente-quatre",
  35: "trente-cinq",
  36: "trente-six",
  37: "trente-sept",
  38: "trente-huit",
  39: "trente-neuf",
  40: "quarante",
  41: "quarante et un",
  42: "quarante-deux",
  43: "quarante-trois",
  44: "quarante-quatre",
  45: "quarante-cinq",
  46: "quarante-six",
  47: "quarante-sept",
  48: "quarante-huit",
  49: "quarante-neuf",
  50: "cinquante",
  51: "cinquante et un",
  52: "cinquante-deux",
  53: "cinquante-trois",
  54: "cinquante-quatre",
  55: "cinquante-cinq",
  56: "cinquante-six",
  57: "cinquante-sept",
  58: "cinquante-huit",
  59: "cinquante-neuf",
  60: "soixante",
  61: "soixante et un",
  62: "soixante-deux",
  63: "soixante-trois",
  64: "soixante-quatre",
  65: "soixante-cinq",
  66: "soixante-six",
  67: "soixante-sept",
  68: "soixante-huit",
  69: "soixante-neuf",
  70: "soixante",
  71: "soixante-onze",
  72: "soixante-douze",
  73: "soixante-treize",
  74: "soixante-quatorze",
  75: "soixante-quinze",
  76: "soixante-seize",
  77: "soixante-dix-sept",
  78: "soixante-dix-huit",
  79: "soixante-dix-neuf",
  80: "quatre-vingt",
  81: "quatre-vingt-un",
  82: "quatre-vingt-deux",
  83: "quatre-vingt-trois",
  84: "quatre-vingt-quatre",
  85: "quatre-vingt-cinq",
  86: "quatre-vingt-six",
  87: "quatre-vingt-sept",
  88: "quatre-vingt-huit",
  89: "quatre-vingt-neuf",
  90: "quatre-vingt",
  91: "quatre-vingt-onze",
  92: "quatre-vingt-douze",
  93: "quatre-vingt-treize",
  94: "quatre-vingt-quatorze",
  95: "quatre-vingt-quinze",
  96: "quatre-vingt-seize",
  97: "quatre-vingt-dix-sept",
  98: "quatre-vingt-dix-huit",
  99: "quatre-vingt-dix-neuf",
  100: "cent",
};

export function spokenPhraseForNumber(n) {
  if (!Number.isFinite(n) || n < 0 || n > 100) return String(n);
  return NUMBER_WORDS[n] || String(n);
}

export function numberPhraseSpec(n) {
  const item = String(n);
  const primary = spokenPhraseForNumber(n);
  const aliases = [item];
  const p = primary.toLowerCase();
  if (p.includes(" ")) {
    aliases.push(p.replace(/\s+/g, ""));
    aliases.push(p.replace(/\s+/g, "-"));
  }
  return { item, primary, aliases: [...new Set(aliases.map((a) => String(a).toLowerCase()))] };
}

export const NUMBERS_VOSK_GRAMMAR_MAX = 100;

export function getNumbersVoskGrammarPhrases(max = NUMBERS_VOSK_GRAMMAR_MAX) {
  const cap = Math.min(100, Math.max(0, max));
  const set = new Set(["[unk]"]);
  for (let n = 0; n <= cap; n++) {
    const phrase = spokenPhraseForNumber(n).toLowerCase();
    if (phrase) set.add(phrase);
    const { aliases } = numberPhraseSpec(n);
    for (const a of aliases) set.add(String(a).toLowerCase());
  }
  return [...set];
}

const WORD_TO_VALUE = (() => {
  const m = {};
  for (let n = 0; n <= 100; n++) {
    const w = spokenPhraseForNumber(n).toLowerCase();
    if (w) m[w] = n;
    if (w.includes(" ")) {
      m[w.replace(/\s+/g, "")] = n;
      m[w.replace(/\s+/g, "-")] = n;
    }
  }
  return m;
})();

export function normalizeNumberTranscript(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function numberTranscriptTokens(transcript) {
  const norm = normalizeNumberTranscript(transcript);
  if (!norm) return [];
  return norm.split(" ").filter(Boolean);
}

export function isHoldNumberPartial(word) {
  return false;
}

export function parseSpokenNumberFromTranscript(transcript, opts = {}) {
  const tokens = numberTranscriptTokens(transcript);
  if (!tokens.length) return null;
  const last = tokens[tokens.length - 1];
  if (/^\d{1,3}$/.test(last)) {
    const value = parseInt(last, 10);
    if (value >= 0 && value <= 100) return { value, phrase: last, complete: true };
  }
  for (let len = Math.min(6, tokens.length); len >= 1; len--) {
    const phrase = tokens.slice(-len).join(" ");
    const glued = phrase.replace(/\s+/g, "");
    const value = WORD_TO_VALUE[phrase] ?? WORD_TO_VALUE[glued];
    if (value != null) {
      return { value, phrase, complete: opts.isPartial !== true };
    }
  }
  const single = WORD_TO_VALUE[last];
  if (single != null) {
    return { value: single, phrase: last, complete: opts.isPartial !== true };
  }
  return null;
}

export function buildNumbersLexiconEntries(gridItems) {
  const entries = [];
  const phraseToItem = new Map();
  const nums = new Set();
  for (let n = 0; n <= 100; n++) nums.add(n);
  for (const raw of gridItems || []) {
    const n = parseInt(String(raw), 10);
    if (Number.isFinite(n) && n >= 0 && n <= 100) nums.add(n);
  }
  for (const n of [...nums].sort((a, b) => a - b)) {
    const { item, primary, aliases } = numberPhraseSpec(n);
    const forms = [primary, ...aliases].map((a) => String(a).trim().toLowerCase()).filter(Boolean);
    const entryAliases = [];
    for (const p of forms) {
      if (phraseToItem.has(p)) continue;
      phraseToItem.set(p, item);
      if (p !== primary.toLowerCase()) entryAliases.push(p);
    }
    entries.push({ item, phrase: primary.toLowerCase(), aliases: [...new Set(entryAliases)] });
  }
  return { entries, phraseToItem };
}

function lookupNumberPhraseInTranscript(transcript, phraseToItem) {
  const norm = normalizeNumberTranscript(transcript);
  if (!norm || !phraseToItem) return null;
  const get = typeof phraseToItem.get === "function" ? (k) => phraseToItem.get(k) : (k) => phraseToItem[k];
  const words = norm.split(" ").filter(Boolean);
  for (let len = Math.min(6, words.length); len >= 1; len--) {
    const phrase = words.slice(-len).join(" ");
    const glued = phrase.replace(/\s+/g, "");
    const item = get(phrase) ?? get(glued);
    if (item != null && item !== "") return { item: String(item), phrase };
  }
  return null;
}

export function matchNumbersTranscript(transcript, lexicon, opts = {}) {
  const direct = lookupNumberPhraseInTranscript(transcript, lexicon?.phraseToItem);
  if (direct) return { item: direct.item, phrase: direct.phrase, score: 0.99 };
  const parsed = parseSpokenNumberFromTranscript(transcript, { isPartial: opts.isPartial === true });
  if (!parsed) return null;
  if (opts.isPartial && !parsed.complete) return null;
  return { item: String(parsed.value), phrase: parsed.phrase, score: 0.96 };
}

export function buildNumbersVoskGrammar(_lexicon) {
  const list = getNumbersVoskGrammarPhrases();
  const set = new Set(["[unk]"]);
  for (const p of list) {
    const w = String(p).trim().toLowerCase();
    if (w) set.add(w);
  }
  return JSON.stringify([...set]);
}
