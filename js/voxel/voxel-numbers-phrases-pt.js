/**
 * @file voxel-numbers-phrases-pt.js
 * @purpose Generated number phrases for Voxel (pt).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "zero",
  1: "um",
  2: "dois",
  3: "tres",
  4: "quatro",
  5: "cinco",
  6: "seis",
  7: "sete",
  8: "oito",
  9: "nove",
  10: "dez",
  11: "onze",
  12: "doze",
  13: "treze",
  14: "catorze",
  15: "quinze",
  16: "dezesseis",
  17: "dezessete",
  18: "dezoito",
  19: "dezenove",
  20: "vinte",
  21: "um e vinte",
  22: "dois e vinte",
  23: "tres e vinte",
  24: "quatro e vinte",
  25: "cinco e vinte",
  26: "seis e vinte",
  27: "sete e vinte",
  28: "oito e vinte",
  29: "nove e vinte",
  30: "trinta",
  31: "um e trinta",
  32: "dois e trinta",
  33: "tres e trinta",
  34: "quatro e trinta",
  35: "cinco e trinta",
  36: "seis e trinta",
  37: "sete e trinta",
  38: "oito e trinta",
  39: "nove e trinta",
  40: "quarenta",
  41: "um e quarenta",
  42: "dois e quarenta",
  43: "tres e quarenta",
  44: "quatro e quarenta",
  45: "cinco e quarenta",
  46: "seis e quarenta",
  47: "sete e quarenta",
  48: "oito e quarenta",
  49: "nove e quarenta",
  50: "cinquenta",
  51: "um e cinquenta",
  52: "dois e cinquenta",
  53: "tres e cinquenta",
  54: "quatro e cinquenta",
  55: "cinco e cinquenta",
  56: "seis e cinquenta",
  57: "sete e cinquenta",
  58: "oito e cinquenta",
  59: "nove e cinquenta",
  60: "sessenta",
  61: "um e sessenta",
  62: "dois e sessenta",
  63: "tres e sessenta",
  64: "quatro e sessenta",
  65: "cinco e sessenta",
  66: "seis e sessenta",
  67: "sete e sessenta",
  68: "oito e sessenta",
  69: "nove e sessenta",
  70: "setenta",
  71: "um e setenta",
  72: "dois e setenta",
  73: "tres e setenta",
  74: "quatro e setenta",
  75: "cinco e setenta",
  76: "seis e setenta",
  77: "sete e setenta",
  78: "oito e setenta",
  79: "nove e setenta",
  80: "oitenta",
  81: "um e oitenta",
  82: "dois e oitenta",
  83: "tres e oitenta",
  84: "quatro e oitenta",
  85: "cinco e oitenta",
  86: "seis e oitenta",
  87: "sete e oitenta",
  88: "oito e oitenta",
  89: "nove e oitenta",
  90: "noventa",
  91: "um e noventa",
  92: "dois e noventa",
  93: "tres e noventa",
  94: "quatro e noventa",
  95: "cinco e noventa",
  96: "seis e noventa",
  97: "sete e noventa",
  98: "oito e noventa",
  99: "nove e noventa",
  100: "cem",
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
