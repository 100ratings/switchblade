/**
 * @file voxel-numbers-phrases-ar.js
 * @purpose Generated number phrases for Voxel (ar).
 * Regenerate: node scripts/generate-voxel-numbers-phrases.mjs --all
 */

const NUMBER_WORDS = {
  0: "sifr",
  1: "wahid",
  2: "ithnan",
  3: "thalatha",
  4: "arbaa",
  5: "khamsa",
  6: "sitta",
  7: "sabaa",
  8: "thamaniya",
  9: "tisa",
  10: "ashara",
  11: "ihda ashar",
  12: "ithna ashar",
  13: "thalatha ashar",
  14: "arbaa ashar",
  15: "khamsa ashar",
  16: "sitta ashar",
  17: "sabaa ashar",
  18: "thamaniya ashar",
  19: "tisa ashar",
  20: "ishrun",
  21: "wahid wa ishrun",
  22: "ithnan wa ishrun",
  23: "thalatha wa ishrun",
  24: "arbaa wa ishrun",
  25: "khamsa wa ishrun",
  26: "sitta wa ishrun",
  27: "sabaa wa ishrun",
  28: "thamaniya wa ishrun",
  29: "tisa wa ishrun",
  30: "thalathun",
  31: "wahid wa thalathun",
  32: "ithnan wa thalathun",
  33: "thalatha wa thalathun",
  34: "arbaa wa thalathun",
  35: "khamsa wa thalathun",
  36: "sitta wa thalathun",
  37: "sabaa wa thalathun",
  38: "thamaniya wa thalathun",
  39: "tisa wa thalathun",
  40: "arbaun",
  41: "wahid wa arbaun",
  42: "ithnan wa arbaun",
  43: "thalatha wa arbaun",
  44: "arbaa wa arbaun",
  45: "khamsa wa arbaun",
  46: "sitta wa arbaun",
  47: "sabaa wa arbaun",
  48: "thamaniya wa arbaun",
  49: "tisa wa arbaun",
  50: "khamsun",
  51: "wahid wa khamsun",
  52: "ithnan wa khamsun",
  53: "thalatha wa khamsun",
  54: "arbaa wa khamsun",
  55: "khamsa wa khamsun",
  56: "sitta wa khamsun",
  57: "sabaa wa khamsun",
  58: "thamaniya wa khamsun",
  59: "tisa wa khamsun",
  60: "sittun",
  61: "wahid wa sittun",
  62: "ithnan wa sittun",
  63: "thalatha wa sittun",
  64: "arbaa wa sittun",
  65: "khamsa wa sittun",
  66: "sitta wa sittun",
  67: "sabaa wa sittun",
  68: "thamaniya wa sittun",
  69: "tisa wa sittun",
  70: "sabun",
  71: "wahid wa sabun",
  72: "ithnan wa sabun",
  73: "thalatha wa sabun",
  74: "arbaa wa sabun",
  75: "khamsa wa sabun",
  76: "sitta wa sabun",
  77: "sabaa wa sabun",
  78: "thamaniya wa sabun",
  79: "tisa wa sabun",
  80: "thamanun",
  81: "wahid wa thamanun",
  82: "ithnan wa thamanun",
  83: "thalatha wa thamanun",
  84: "arbaa wa thamanun",
  85: "khamsa wa thamanun",
  86: "sitta wa thamanun",
  87: "sabaa wa thamanun",
  88: "thamaniya wa thamanun",
  89: "tisa wa thamanun",
  90: "tisun",
  91: "wahid wa tisun",
  92: "ithnan wa tisun",
  93: "thalatha wa tisun",
  94: "arbaa wa tisun",
  95: "khamsa wa tisun",
  96: "sitta wa tisun",
  97: "sabaa wa tisun",
  98: "thamaniya wa tisun",
  99: "tisa wa tisun",
  100: "mia",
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
