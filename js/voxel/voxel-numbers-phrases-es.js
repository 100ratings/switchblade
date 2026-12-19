/**
 * @file voxel-numbers-phrases-es.js
 * @purpose Generated number phrases for Voxel (es).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "cero",
  1: "uno",
  2: "dos",
  3: "tres",
  4: "cuatro",
  5: "cinco",
  6: "seis",
  7: "siete",
  8: "ocho",
  9: "nueve",
  10: "diez",
  11: "once",
  12: "doce",
  13: "trece",
  14: "catorce",
  15: "quince",
  16: "dieciseis",
  17: "diecisiete",
  18: "dieciocho",
  19: "diecinueve",
  20: "veinte",
  21: "uno y veinte",
  22: "dos y veinte",
  23: "tres y veinte",
  24: "cuatro y veinte",
  25: "cinco y veinte",
  26: "seis y veinte",
  27: "siete y veinte",
  28: "ocho y veinte",
  29: "nueve y veinte",
  30: "treinta",
  31: "uno y treinta",
  32: "dos y treinta",
  33: "tres y treinta",
  34: "cuatro y treinta",
  35: "cinco y treinta",
  36: "seis y treinta",
  37: "siete y treinta",
  38: "ocho y treinta",
  39: "nueve y treinta",
  40: "cuarenta",
  41: "uno y cuarenta",
  42: "dos y cuarenta",
  43: "tres y cuarenta",
  44: "cuatro y cuarenta",
  45: "cinco y cuarenta",
  46: "seis y cuarenta",
  47: "siete y cuarenta",
  48: "ocho y cuarenta",
  49: "nueve y cuarenta",
  50: "cincuenta",
  51: "uno y cincuenta",
  52: "dos y cincuenta",
  53: "tres y cincuenta",
  54: "cuatro y cincuenta",
  55: "cinco y cincuenta",
  56: "seis y cincuenta",
  57: "siete y cincuenta",
  58: "ocho y cincuenta",
  59: "nueve y cincuenta",
  60: "sesenta",
  61: "uno y sesenta",
  62: "dos y sesenta",
  63: "tres y sesenta",
  64: "cuatro y sesenta",
  65: "cinco y sesenta",
  66: "seis y sesenta",
  67: "siete y sesenta",
  68: "ocho y sesenta",
  69: "nueve y sesenta",
  70: "setenta",
  71: "uno y setenta",
  72: "dos y setenta",
  73: "tres y setenta",
  74: "cuatro y setenta",
  75: "cinco y setenta",
  76: "seis y setenta",
  77: "siete y setenta",
  78: "ocho y setenta",
  79: "nueve y setenta",
  80: "ochenta",
  81: "uno y ochenta",
  82: "dos y ochenta",
  83: "tres y ochenta",
  84: "cuatro y ochenta",
  85: "cinco y ochenta",
  86: "seis y ochenta",
  87: "siete y ochenta",
  88: "ocho y ochenta",
  89: "nueve y ochenta",
  90: "noventa",
  91: "uno y noventa",
  92: "dos y noventa",
  93: "tres y noventa",
  94: "cuatro y noventa",
  95: "cinco y noventa",
  96: "seis y noventa",
  97: "siete y noventa",
  98: "ocho y noventa",
  99: "nueve y noventa",
  100: "cien",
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
