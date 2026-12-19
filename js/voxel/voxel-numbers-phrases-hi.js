/**
 * @file voxel-numbers-phrases-hi.js
 * @purpose Generated number phrases for Voxel (hi).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "shunya",
  1: "ek",
  2: "do",
  3: "teen",
  4: "char",
  5: "paanch",
  6: "chhe",
  7: "saat",
  8: "aath",
  9: "nau",
  10: "das",
  11: "gyarah",
  12: "baarah",
  13: "terah",
  14: "chaudah",
  15: "pandrah",
  16: "solah",
  17: "satrah",
  18: "atharah",
  19: "unnees",
  20: "bees",
  21: "ikkees",
  22: "baees",
  23: "teis",
  24: "chaubis",
  25: "pachchis",
  26: "chhabbis",
  27: "satais",
  28: "athaais",
  29: "unntees",
  30: "tees",
  31: "iktees",
  32: "battees",
  33: "taintees",
  34: "chauntis",
  35: "paintis",
  36: "chhattis",
  37: "saintis",
  38: "adhtis",
  39: "untalis",
  40: "chaalees",
  41: "iktalis",
  42: "bayalis",
  43: "taitalis",
  44: "chavalis",
  45: "paintalis",
  46: "chhiyalis",
  47: "saintalis",
  48: "adhtalis",
  49: "unachaas",
  50: "pachaas",
  51: "ikyaavan",
  52: "bavan",
  53: "tirpan",
  54: "chauvan",
  55: "pachpan",
  56: "chhapan",
  57: "sattavan",
  58: "athavan",
  59: "unnsath",
  60: "saath",
  61: "iksath",
  62: "basath",
  63: "tirsath",
  64: "chausath",
  65: "painsath",
  66: "chhiasath",
  67: "sarsath",
  68: "arsath",
  69: "unhattar",
  70: "sattar",
  71: "ikhattar",
  72: "bahattar",
  73: "tihattar",
  74: "chauhattar",
  75: "pachhattar",
  76: "chhihattar",
  77: "sathattar",
  78: "athattar",
  79: "unasi",
  80: "assi",
  81: "ikyaasi",
  82: "bayasi",
  83: "tirasi",
  84: "chaurasi",
  85: "pachasi",
  86: "chhiyasi",
  87: "sathasi",
  88: "athasi",
  89: "nawasi",
  90: "nabbe",
  91: "ikyanbe",
  92: "banbe",
  93: "tirbe",
  94: "chaurbe",
  95: "pachanbe",
  96: "chhiyanbe",
  97: "satanbe",
  98: "athanbe",
  99: "ninyanbe",
  100: "ek sau",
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
