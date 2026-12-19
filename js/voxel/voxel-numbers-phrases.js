/**
 * @file voxel-numbers-phrases.js * @purpose Canonical English phrases for Voxel numbers theme (e.g. "eighty two" → 82).
 */

const ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];

const TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

/**
 * @param {number} n
 * @returns {string}
 */
export function spokenPhraseForNumber(n) {
  if (!Number.isFinite(n) || n < 0 || n > 100) return String(n);
  if (n === 100) return "one hundred";
  if (n < 20) return ONES[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const tensWord = TENS[tens];
  if (!tensWord) return String(n);
  if (ones === 0) return tensWord;
  return `${tensWord} ${ONES[ones]}`;
}

/**
 * Phrase spec for one grid value (primary spoken label + match aliases).
 * @param {number} n
 * @returns {{ item: string, primary: string, aliases: string[] }}
 */
export function numberPhraseSpec(n) {
  const item = String(n);
  const primary = spokenPhraseForNumber(n);
  const aliases = [];
  if (primary.includes(" ")) {
    aliases.push(primary.replace(/\s+/g, "-"));
    aliases.push(primary.replace(/\s+/g, ""));
  }
  if (n >= 21 && n <= 99 && primary.includes(" ")) {
    const glued = primary.replace(/\s+/g, "");
    if (glued.length >= 4) aliases.push(glued);
  }
  aliases.push(item);
  return { item, primary, aliases: [...new Set(aliases)] };
}

/** How many number labels get a dedicated Vosk grammar line (one phrase each). */
export const NUMBERS_VOSK_GRAMMAR_MAX = 100;

/**
 * Small fixed word list for Vosk — one primary spoken label per number (your one→1 … one hundred→100 idea).
 * @returns {string[]}
 */
export function getNumbersVoskGrammarPhrases(max = NUMBERS_VOSK_GRAMMAR_MAX) {
  const cap = Math.min(100, Math.max(1, max));
  /** @type {string[]} */
  const list = ["[unk]", "zero"];
  for (let n = 1; n <= cap; n++) {
    list.push(spokenPhraseForNumber(n).toLowerCase());
  }
  return list;
}

/** Teen words Vosk often substitutes for tens when a ones digit follows (fifteen eight → fifty eight). */
const TEEN_TO_TENS = {
  thirteen: "thirty",
  fourteen: "forty",
  fifteen: "fifty",
  sixteen: "sixty",
  seventeen: "seventy",
  eighteen: "eighty",
  nineteen: "ninety",
};

const WORD_TO_VALUE = (() => {
  /** @type {Record<string, number>} */
  const m = {};
  for (let i = 0; i < ONES.length; i++) m[ONES[i]] = i;
  for (let t = 2; t < TENS.length; t++) {
    if (TENS[t]) m[TENS[t]] = t * 10;
  }
  return m;
})();

const TENS_WORDS = new Set(
  TENS.filter(Boolean).map((w) => w.toLowerCase()),
);

const ONES_UNIT_WORDS = new Set(
  ONES.slice(1, 10).map((w) => w.toLowerCase()),
);

const FILLER = new Set([
  "the",
  "a",
  "an",
  "um",
  "uh",
  "er",
  "like",
  "yeah",
  "yes",
  "no",
  "and",
  "or",
  "to",
  "of",
  "i",
  "you",
  "it",
  "is",
  "that",
  "this",
  "then",
]);

/**
 * @param {string} text
 */
export function normalizeNumberTranscript(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * @param {string} transcript
 */
export function numberTranscriptTokens(transcript) {
  const norm = normalizeNumberTranscript(transcript);
  if (!norm) return [];
  return norm.split(" ").filter((w) => w && !FILLER.has(w));
}

/**
 * @param {string} w1
 * @param {string} w2
 * @returns {{ value: number, phrase: string } | null}
 */
function parseTensOnesPair(w1, w2) {
  if (!TENS_WORDS.has(w1) || !ONES_UNIT_WORDS.has(w2)) return null;
  const tens = WORD_TO_VALUE[w1];
  const ones = WORD_TO_VALUE[w2];
  if (tens == null || ones == null || ones >= 10) return null;
  const value = tens + ones;
  if (value > 100) return null;
  return { value, phrase: `${w1} ${w2}` };
}

/**
 * @param {string} w1
 * @param {string} w2
 * @returns {{ value: number, phrase: string } | null}
 */
function parseMisheardTeenPlusOnes(w1, w2) {
  const tensWord = TEEN_TO_TENS[w1];
  if (!tensWord || !ONES_UNIT_WORDS.has(w2)) return null;
  const parsed = parseTensOnesPair(tensWord, w2);
  if (!parsed) return null;
  return { value: parsed.value, phrase: parsed.phrase };
}

/**
 * On streaming partials, hold until a compound may finish (fifty → fifty eight).
 * @param {string} word
 */
export function isHoldNumberPartial(word) {
  if (!word) return true;
  if (TENS_WORDS.has(word)) return true;
  if (TEEN_TO_TENS[word]) return true;
  return false;
}

/**
 * Parse the trailing spoken number from a Vosk transcript (0–99).
 * @param {string} transcript
 * @param {{ isPartial?: boolean }} [opts]
 * @returns {{ value: number, phrase: string, complete: boolean } | null}
 */
export function parseSpokenNumberFromTranscript(transcript, opts = {}) {
  const isPartial = opts.isPartial === true;
  const tokens = numberTranscriptTokens(transcript);
  if (!tokens.length) return null;

  const last = tokens[tokens.length - 1];
  if (/^\d{1,2}$/.test(last)) {
    const value = parseInt(last, 10);
    if (value >= 0 && value <= 100) {
      return { value, phrase: last, complete: true };
    }
  }

  if (tokens.length >= 2) {
    const w1 = tokens[tokens.length - 2];
    const w2 = tokens[tokens.length - 1];
    if (w1 === "one" && w2 === "hundred") {
      return { value: 100, phrase: "one hundred", complete: true };
    }
    const tensOnes = parseTensOnesPair(w1, w2);
    if (tensOnes) {
      return { value: tensOnes.value, phrase: tensOnes.phrase, complete: true };
    }
    const misheard = parseMisheardTeenPlusOnes(w1, w2);
    if (misheard) {
      return { value: misheard.value, phrase: misheard.phrase, complete: true };
    }
  }

  const single = WORD_TO_VALUE[last];
  if (single == null || single > 100) return null;
  return {
    value: single,
    phrase: last,
    complete: isPartial ? !isHoldNumberPartial(last) : true,
  };
}

/** Prebuilt 0–99 map: spoken phrase → tile item string. */
export const NUMBER_PHRASE_LIST = (() => {
  /** @type {{ phrase: string, item: string }[]} */
  const list = [];
  for (let n = 0; n <= 100; n++) {
    const { item, primary, aliases } = numberPhraseSpec(n);
    list.push({ phrase: primary.toUpperCase(), item });
    for (const a of aliases) {
      if (a !== primary) list.push({ phrase: a.toUpperCase(), item });
    }
  }
  return list;
})();

/**
 * @param {string[]} gridItems — theme items e.g. ["1","22","82"]
 */
export function buildNumbersLexiconEntries(gridItems) {
  /** @type {import("./voxel-match.js").VoxelLexiconEntry[]} */
  const entries = [];
  const phraseToItem = new Map();
  /** Full 0–100 so voice can set any label even when the grid is 1–24. */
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
    const p = primary.toLowerCase();
    entries.push({
      item,
      phrase: p,
      aliases: [...new Set(entryAliases)],
    });
  }

  return { entries, phraseToItem };
}

/**
 * @param {string} transcript
 * @param {Map<string, string> | { get?: (k: string) => string }} phraseToItem
 */
function lookupNumberPhraseInTranscript(transcript, phraseToItem) {
  const norm = normalizeNumberTranscript(transcript);
  if (!norm || !phraseToItem) return null;
  const get =
    typeof phraseToItem.get === "function"
      ? (k) => phraseToItem.get(k)
      : (k) => phraseToItem[k];
  const words = norm.split(" ").filter(Boolean);
  for (let len = Math.min(3, words.length); len >= 1; len--) {
    const phrase = words.slice(-len).join(" ");
    const item = get(phrase);
    if (item != null && item !== "") {
      return { item: String(item), phrase };
    }
  }
  return null;
}

/**
 * Numbers theme: parse trailing English compounds (fifty eight → 58), not last-token fuzzy.
 * Lives here (not voxel-match.js) so voxel-match never static-imports this module without ?v=.
 * @param {string} transcript
 * @param {{ entries?: { item: string }[] }} lexicon
 * @param {{ isPartial?: boolean }} [opts]
 */
export function matchNumbersTranscript(transcript, lexicon, opts = {}) {
  const map = lexicon?.phraseToItem;
  const direct = lookupNumberPhraseInTranscript(transcript, map);
  if (direct) {
    return { item: direct.item, phrase: direct.phrase, score: 0.99 };
  }

  const parsed = parseSpokenNumberFromTranscript(transcript, {
    isPartial: opts.isPartial === true,
  });
  if (!parsed) return null;
  if (opts.isPartial && !parsed.complete) return null;

  const item = String(parsed.value);
  const n = parseInt(item, 10);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;

  return { item, phrase: parsed.phrase, score: 0.96 };
}

/**
 * Vosk constrained vocabulary: ~101 lines (zero + one…one hundred), not hundreds of aliases.
 */
export function buildNumbersVoskGrammar(_lexicon) {
  const list = getNumbersVoskGrammarPhrases();
  if (!list.length) return null;
  const set = new Set(["[unk]"]);
  for (const p of list) {
    const w = String(p).trim().toLowerCase();
    if (w) set.add(w);
  }
  return JSON.stringify([...set]);
}
