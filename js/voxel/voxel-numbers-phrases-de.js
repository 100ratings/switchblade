/**
 * @file voxel-numbers-phrases-de.js
 * @purpose Generated number phrases for Voxel (de).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "null",
  1: "eins",
  2: "zwei",
  3: "drei",
  4: "vier",
  5: "fuenf",
  6: "sechs",
  7: "sieben",
  8: "acht",
  9: "neun",
  10: "zehn",
  11: "elf",
  12: "zwoelf",
  13: "dreizehn",
  14: "vierzehn",
  15: "fuenfzehn",
  16: "sechzehn",
  17: "siebzehn",
  18: "achtzehn",
  19: "neunzehn",
  20: "zwanzig",
  21: "einundzwanzig",
  22: "zweiundzwanzig",
  23: "dreiundzwanzig",
  24: "vierundzwanzig",
  25: "fuenfundzwanzig",
  26: "sechsundzwanzig",
  27: "siebenundzwanzig",
  28: "achtundzwanzig",
  29: "neunundzwanzig",
  30: "dreissig",
  31: "einunddreissig",
  32: "zweiunddreissig",
  33: "dreiunddreissig",
  34: "vierunddreissig",
  35: "fuenfunddreissig",
  36: "sechsunddreissig",
  37: "siebenunddreissig",
  38: "achtunddreissig",
  39: "neununddreissig",
  40: "vierzig",
  41: "einundvierzig",
  42: "zweiundvierzig",
  43: "dreiundvierzig",
  44: "vierundvierzig",
  45: "fuenfundvierzig",
  46: "sechsundvierzig",
  47: "siebenundvierzig",
  48: "achtundvierzig",
  49: "neunundvierzig",
  50: "fuenfzig",
  51: "einundfuenfzig",
  52: "zweiundfuenfzig",
  53: "dreiundfuenfzig",
  54: "vierundfuenfzig",
  55: "fuenfundfuenfzig",
  56: "sechsundfuenfzig",
  57: "siebenundfuenfzig",
  58: "achtundfuenfzig",
  59: "neunundfuenfzig",
  60: "sechzig",
  61: "einundsechzig",
  62: "zweiundsechzig",
  63: "dreiundsechzig",
  64: "vierundsechzig",
  65: "fuenfundsechzig",
  66: "sechsundsechzig",
  67: "siebenundsechzig",
  68: "achtundsechzig",
  69: "neunundsechzig",
  70: "siebzig",
  71: "einundsiebzig",
  72: "zweiundsiebzig",
  73: "dreiundsiebzig",
  74: "vierundsiebzig",
  75: "fuenfundsiebzig",
  76: "sechsundsiebzig",
  77: "siebenundsiebzig",
  78: "achtundsiebzig",
  79: "neunundsiebzig",
  80: "achtzig",
  81: "einundachtzig",
  82: "zweiundachtzig",
  83: "dreiundachtzig",
  84: "vierundachtzig",
  85: "fuenfundachtzig",
  86: "sechsundachtzig",
  87: "siebenundachtzig",
  88: "achtundachtzig",
  89: "neunundachtzig",
  90: "neunzig",
  91: "einundneunzig",
  92: "zweiundneunzig",
  93: "dreiundneunzig",
  94: "vierundneunzig",
  95: "fuenfundneunzig",
  96: "sechsundneunzig",
  97: "siebenundneunzig",
  98: "achtundneunzig",
  99: "neunundneunzig",
  100: "einhundert",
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
