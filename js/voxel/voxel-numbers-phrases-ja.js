/**
 * @file voxel-numbers-phrases-ja.js
 * @purpose Generated number phrases for Voxel (ja).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "zero",
  1: "ichi",
  2: "ni",
  3: "san",
  4: "yon",
  5: "go",
  6: "roku",
  7: "nana",
  8: "hachi",
  9: "kyu",
  10: "ju",
  11: "ju ichi",
  12: "ju ni",
  13: "ju san",
  14: "ju yon",
  15: "ju go",
  16: "ju roku",
  17: "ju nana",
  18: "ju hachi",
  19: "ju kyu",
  20: "niju",
  21: "niju ichi",
  22: "niju ni",
  23: "niju san",
  24: "niju yon",
  25: "niju go",
  26: "niju roku",
  27: "niju nana",
  28: "niju hachi",
  29: "niju kyu",
  30: "sanju",
  31: "sanju ichi",
  32: "sanju ni",
  33: "sanju san",
  34: "sanju yon",
  35: "sanju go",
  36: "sanju roku",
  37: "sanju nana",
  38: "sanju hachi",
  39: "sanju kyu",
  40: "yonju",
  41: "yonju ichi",
  42: "yonju ni",
  43: "yonju san",
  44: "yonju yon",
  45: "yonju go",
  46: "yonju roku",
  47: "yonju nana",
  48: "yonju hachi",
  49: "yonju kyu",
  50: "goju",
  51: "goju ichi",
  52: "goju ni",
  53: "goju san",
  54: "goju yon",
  55: "goju go",
  56: "goju roku",
  57: "goju nana",
  58: "goju hachi",
  59: "goju kyu",
  60: "rokuju",
  61: "rokuju ichi",
  62: "rokuju ni",
  63: "rokuju san",
  64: "rokuju yon",
  65: "rokuju go",
  66: "rokuju roku",
  67: "rokuju nana",
  68: "rokuju hachi",
  69: "rokuju kyu",
  70: "nanaju",
  71: "nanaju ichi",
  72: "nanaju ni",
  73: "nanaju san",
  74: "nanaju yon",
  75: "nanaju go",
  76: "nanaju roku",
  77: "nanaju nana",
  78: "nanaju hachi",
  79: "nanaju kyu",
  80: "hachiju",
  81: "hachiju ichi",
  82: "hachiju ni",
  83: "hachiju san",
  84: "hachiju yon",
  85: "hachiju go",
  86: "hachiju roku",
  87: "hachiju nana",
  88: "hachiju hachi",
  89: "hachiju kyu",
  90: "kyuju",
  91: "kyuju ichi",
  92: "kyuju ni",
  93: "kyuju san",
  94: "kyuju yon",
  95: "kyuju go",
  96: "kyuju roku",
  97: "kyuju nana",
  98: "kyuju hachi",
  99: "kyuju kyu",
  100: "hyaku",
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
