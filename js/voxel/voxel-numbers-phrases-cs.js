/**
 * @file voxel-numbers-phrases-cs.js
 * @purpose Generated number phrases for Voxel (cs).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "nula",
  1: "jedna",
  2: "dva",
  3: "tri",
  4: "ctyri",
  5: "pet",
  6: "sest",
  7: "sedm",
  8: "osm",
  9: "devet",
  10: "deset",
  11: "jedenact",
  12: "dvanact",
  13: "trinact",
  14: "ctrnact",
  15: "patnact",
  16: "sestnact",
  17: "sedmnact",
  18: "osmnact",
  19: "devatenact",
  20: "dvacet",
  21: "dvacetajedna",
  22: "dvacetadva",
  23: "dvacettri",
  24: "dvacetctyri",
  25: "dvacetpet",
  26: "dvacetsest",
  27: "dvacetsedm",
  28: "dvacetosm",
  29: "dvacetdevet",
  30: "tricet",
  31: "tricetajedna",
  32: "tricetadva",
  33: "tricettri",
  34: "tricetctyri",
  35: "tricetpet",
  36: "tricetsest",
  37: "tricetsedm",
  38: "tricetosm",
  39: "tricetdevet",
  40: "ctyricet",
  41: "ctyricetajedna",
  42: "ctyricetadva",
  43: "ctyricettri",
  44: "ctyricetctyri",
  45: "ctyricetpet",
  46: "ctyricetsest",
  47: "ctyricetsedm",
  48: "ctyricetosm",
  49: "ctyricetdevet",
  50: "padesat",
  51: "padesatajedna",
  52: "padesatadva",
  53: "padesattri",
  54: "padesatctyri",
  55: "padesatpet",
  56: "padesatsest",
  57: "padesatsedm",
  58: "padesatosm",
  59: "padesatdevet",
  60: "sedesat",
  61: "sedesatajedna",
  62: "sedesatadva",
  63: "sedesattri",
  64: "sedesatctyri",
  65: "sedesatpet",
  66: "sedesatsest",
  67: "sedesatsedm",
  68: "sedesatosm",
  69: "sedesatdevet",
  70: "sedmdesat",
  71: "sedmdesatajedna",
  72: "sedmdesatadva",
  73: "sedmdesattri",
  74: "sedmdesatctyri",
  75: "sedmdesatpet",
  76: "sedmdesatsest",
  77: "sedmdesatsedm",
  78: "sedmdesatosm",
  79: "sedmdesatdevet",
  80: "osmdesat",
  81: "osmdesatajedna",
  82: "osmdesatadva",
  83: "osmdesattri",
  84: "osmdesatctyri",
  85: "osmdesatpet",
  86: "osmdesatsest",
  87: "osmdesatsedm",
  88: "osmdesatosm",
  89: "osmdesatdevet",
  90: "devadesat",
  91: "devadesatajedna",
  92: "devadesatadva",
  93: "devadesattri",
  94: "devadesatctyri",
  95: "devadesatpet",
  96: "devadesatsest",
  97: "devadesatsedm",
  98: "devadesatosm",
  99: "devadesatdevet",
  100: "sto",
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
