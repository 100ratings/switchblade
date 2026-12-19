/**
 * @file voxel-numbers-phrases-cn.js
 * @purpose Generated number phrases for Voxel (cn).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "ling",
  1: "yi",
  2: "er",
  3: "san",
  4: "si",
  5: "wu",
  6: "liu",
  7: "qi",
  8: "ba",
  9: "jiu",
  10: "shi",
  11: "shiyi",
  12: "shier",
  13: "shisan",
  14: "shisi",
  15: "shiwu",
  16: "shiliu",
  17: "shiqi",
  18: "shiba",
  19: "shijiu",
  20: "ershi",
  21: "ershiyi",
  22: "ershier",
  23: "ershis",
  24: "ershisi",
  25: "ershiwu",
  26: "ershiliu",
  27: "ershiqi",
  28: "ershiba",
  29: "ershijiu",
  30: "sanshi",
  31: "sanshiyi",
  32: "sanshier",
  33: "sanshis",
  34: "sanshisi",
  35: "sanshiwu",
  36: "sanshiliu",
  37: "sanshiqi",
  38: "sanshiba",
  39: "sanshijiu",
  40: "sishi",
  41: "sishiyi",
  42: "sishier",
  43: "sishis",
  44: "sishisi",
  45: "sishiwu",
  46: "sishiliu",
  47: "sishiqi",
  48: "sishiba",
  49: "sishijiu",
  50: "wushi",
  51: "wushiyi",
  52: "wushier",
  53: "wushis",
  54: "wushisi",
  55: "wushiwu",
  56: "wushiliu",
  57: "wushiqi",
  58: "wushiba",
  59: "wushijiu",
  60: "liushi",
  61: "liushiyi",
  62: "liushier",
  63: "liushis",
  64: "liushisi",
  65: "liushiwu",
  66: "liushiliu",
  67: "liushiqi",
  68: "liushiba",
  69: "liushijiu",
  70: "qishi",
  71: "qishiyi",
  72: "qishier",
  73: "qishis",
  74: "qishisi",
  75: "qishiwu",
  76: "qishiliu",
  77: "qishiqi",
  78: "qishiba",
  79: "qishijiu",
  80: "bashi",
  81: "bashiyi",
  82: "bashier",
  83: "bashis",
  84: "bashisi",
  85: "bashiwu",
  86: "bashiliu",
  87: "bashiqi",
  88: "bashiba",
  89: "bashijiu",
  90: "jiushi",
  91: "jiushiyi",
  92: "jiushier",
  93: "jiushis",
  94: "jiushisi",
  95: "jiushiwu",
  96: "jiushiliu",
  97: "jiushiqi",
  98: "jiushiba",
  99: "jiushijiu",
  100: "yi bai",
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
