/**
 * @file voxel-numbers-phrases-sv.js
 * @purpose Generated number phrases for Voxel (sv).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "noll",
  1: "ett",
  2: "tva",
  3: "tre",
  4: "fyra",
  5: "fem",
  6: "sex",
  7: "sju",
  8: "atta",
  9: "nio",
  10: "tio",
  11: "elva",
  12: "tolv",
  13: "tretton",
  14: "fjorton",
  15: "femton",
  16: "sexton",
  17: "sjutton",
  18: "arton",
  19: "nitton",
  20: "tjugo",
  21: "etttjugo",
  22: "tvatjugo",
  23: "tretjugo",
  24: "fyratjugo",
  25: "femtjugo",
  26: "sextjugo",
  27: "sjutjugo",
  28: "attatjugo",
  29: "niotjugo",
  30: "trettio",
  31: "etttrettio",
  32: "tvatrettio",
  33: "tretrettio",
  34: "fyratrettio",
  35: "femtrettio",
  36: "sextrettio",
  37: "sjutrettio",
  38: "attatrettio",
  39: "niotrettio",
  40: "fyrtio",
  41: "ettfyrtio",
  42: "tvafyrtio",
  43: "trefyrtio",
  44: "fyrafyrtio",
  45: "femfyrtio",
  46: "sexfyrtio",
  47: "sjufyrtio",
  48: "attafyrtio",
  49: "niofyrtio",
  50: "femtio",
  51: "ettfemtio",
  52: "tvafemtio",
  53: "trefemtio",
  54: "fyrafemtio",
  55: "femfemtio",
  56: "sexfemtio",
  57: "sjufemtio",
  58: "attafemtio",
  59: "niofemtio",
  60: "sextio",
  61: "ettsextio",
  62: "tvasextio",
  63: "tresextio",
  64: "fyrasextio",
  65: "femsextio",
  66: "sexsextio",
  67: "sjusextio",
  68: "attasextio",
  69: "niosextio",
  70: "sjuttio",
  71: "ettsjuttio",
  72: "tvasjuttio",
  73: "tresjuttio",
  74: "fyrasjuttio",
  75: "femsjuttio",
  76: "sexsjuttio",
  77: "sjusjuttio",
  78: "attasjuttio",
  79: "niosjuttio",
  80: "attio",
  81: "ettattio",
  82: "tvaattio",
  83: "treattio",
  84: "fyraattio",
  85: "femattio",
  86: "sexattio",
  87: "sjuattio",
  88: "attaattio",
  89: "nioattio",
  90: "nittio",
  91: "ettnittio",
  92: "tvanittio",
  93: "trenittio",
  94: "fyranittio",
  95: "femnittio",
  96: "sexnittio",
  97: "sjunittio",
  98: "attanittio",
  99: "nionittio",
  100: "hundra",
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
