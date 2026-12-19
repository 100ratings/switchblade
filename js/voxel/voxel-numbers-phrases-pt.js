/**
 * @file voxel-numbers-phrases-pt.js
 * @purpose Generated number phrases for Voxel (pt).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "zero",
  1: "um",
  2: "dois",
  3: "três",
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
  14: "quatorze",
  15: "quinze",
  16: "dezesseis",
  17: "dezessete",
  18: "dezoito",
  19: "dezenove",
  20: "vinte",
  21: "vinte e um",
  22: "vinte e dois",
  23: "vinte e três",
  24: "vinte e quatro",
  25: "vinte e cinco",
  26: "vinte e seis",
  27: "vinte e sete",
  28: "vinte e oito",
  29: "vinte e nove",
  30: "trinta",
  31: "trinta e um",
  32: "trinta e dois",
  33: "trinta e três",
  34: "trinta e quatro",
  35: "trinta e cinco",
  36: "trinta e seis",
  37: "trinta e sete",
  38: "trinta e oito",
  39: "trinta e nove",
  40: "quarenta",
  41: "quarenta e um",
  42: "quarenta e dois",
  43: "quarenta e três",
  44: "quarenta e quatro",
  45: "quarenta e cinco",
  46: "quarenta e seis",
  47: "quarenta e sete",
  48: "quarenta e oito",
  49: "quarenta e nove",
  50: "cinquenta",
  51: "cinquenta e um",
  52: "cinquenta e dois",
  53: "cinquenta e três",
  54: "cinquenta e quatro",
  55: "cinquenta e cinco",
  56: "cinquenta e seis",
  57: "cinquenta e sete",
  58: "cinquenta e oito",
  59: "cinquenta e nove",
  60: "sessenta",
  61: "sessenta e um",
  62: "sessenta e dois",
  63: "sessenta e três",
  64: "sessenta e quatro",
  65: "sessenta e cinco",
  66: "sessenta e seis",
  67: "sessenta e sete",
  68: "sessenta e oito",
  69: "sessenta e nove",
  70: "setenta",
  71: "setenta e um",
  72: "setenta e dois",
  73: "setenta e três",
  74: "setenta e quatro",
  75: "setenta e cinco",
  76: "setenta e seis",
  77: "setenta e sete",
  78: "setenta e oito",
  79: "setenta e nove",
  80: "oitenta",
  81: "oitenta e um",
  82: "oitenta e dois",
  83: "oitenta e três",
  84: "oitenta e quatro",
  85: "oitenta e cinco",
  86: "oitenta e seis",
  87: "oitenta e sete",
  88: "oitenta e oito",
  89: "oitenta e nove",
  90: "noventa",
  91: "noventa e um",
  92: "noventa e dois",
  93: "noventa e três",
  94: "noventa e quatro",
  95: "noventa e cinco",
  96: "noventa e seis",
  97: "noventa e sete",
  98: "noventa e oito",
  99: "noventa e nove",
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
  if (n === 14) aliases.push("catorze");
  aliases.push(primary.normalize("NFD").replace(/\p{M}/gu, ""));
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
