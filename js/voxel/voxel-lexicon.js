/**
 * @file voxel-lexicon.js
 * @purpose Build speakable phrase → tile item maps for flat Voxel themes.
 */

import { getEmojiOfficialName } from "../peek/emoji-official-names.js";
import {
  addCaptionItemsToLexicon,
  addCardsToLexicon,
  addColorsToLexicon,
  captionPhraseSpec,
} from "./voxel-theme-phrases.js";

import {
  buildThemeVoskGrammar,
  shouldUseVoskGrammar as shouldUseVoskGrammarForTheme,
} from "./voxel-grammar.js";
import {
  buildLexiconFromCompiled,
  getCompiledWordlist,
} from "./voxel-wordlist-source.js";

export { buildThemeVoskGrammar as buildVoskGrammarFromLexicon, shouldUseVoskGrammarForTheme as shouldUseVoskGrammar };

/** Multi-word Vosk match (sync with STANDARD_VOXEL_THEME_IDS in voxel-flat-themes.js). */
const PREFER_FULL_PHRASE_THEMES = new Set([
  "emojis",
  "cards",
  "chess",
  "flags",
  "numbers",
  "starsigns",
  "runes",
  "colors",
  "esp",
  "animals",
  "casino",
  "fastfood",
  "fruitandveg",
  "games",
  "gestures",
  "instruments",
  "landmarks",
  "lgbt_history",
  "origami",
  "pirates",
  "shapes",
  "tools",
  "cars",
  "names",
  "cities",
  "celebs",
  "user1",
  "user2",
  "user3",
  "fish",
]);

const FALLBACK_ONES = [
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

const FALLBACK_TENS = [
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

/** @param {number} n */
function fallbackSpokenPhraseForNumber(n) {
  if (!Number.isFinite(n) || n < 0 || n > 100) return String(n);
  if (n === 100) return "one hundred";
  if (n < 20) return FALLBACK_ONES[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const tensWord = FALLBACK_TENS[tens];
  if (!tensWord) return String(n);
  if (ones === 0) return tensWord;
  return `${tensWord} ${FALLBACK_ONES[ones]}`;
}

/**
 * Built-in 0–99 lexicon when a stale cached voxel-numbers-phrases.js lacks buildNumbersLexiconEntries.
 * @param {string[]} gridItems
 */
function buildNumbersLexiconEntriesFallback(gridItems) {
  /** @type {import("./voxel-match.js").VoxelLexiconEntry[]} */
  const entries = [];
  const phraseToItem = new Map();
  const nums = new Set();
  for (let n = 0; n <= 100; n++) nums.add(n);
  for (const raw of gridItems || []) {
    const n = parseInt(String(raw), 10);
    if (Number.isFinite(n) && n >= 0 && n <= 100) nums.add(n);
  }
  for (const n of [...nums].sort((a, b) => a - b)) {
    const item = String(n);
    const p = fallbackSpokenPhraseForNumber(n).toLowerCase();
    if (phraseToItem.has(p)) continue;
    phraseToItem.set(p, item);
    if (p.includes(" ")) {
      phraseToItem.set(p.replace(/\s+/g, ""), item);
    }
    entries.push({ item, phrase: p, aliases: [item] });
  }
  return { entries, phraseToItem };
}

export function getVoxelMatchOptions(themeId) {
  const id = String(themeId);
  if (id === "numbers") {
    return { preferLastToken: false, threshold: 0.55 };
  }
  if (PREFER_FULL_PHRASE_THEMES.has(id)) {
    return { preferLastToken: false, threshold: 0.48 };
  }
  return { preferLastToken: true, threshold: 0.48 };
}


/**
 * @param {string} officialName
 * @returns {string[]}
 */
function emojiAliasesFromOfficialName(officialName) {
  const raw = String(officialName || "").toLowerCase().trim();
  if (!raw) return [];
  const aliases = [raw];
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    const last = words[words.length - 1];
    if (last.length >= 2 && !["face", "hand", "mark", "sign"].includes(last)) {
      aliases.push(last);
    }
    if (words.length === 2) aliases.push(words.join(" "));
  }
  return [...new Set(aliases)];
}

/**
 * Prefer a short speakable phrase for live recognition (not full CLDR caption).
 * @param {string[]} aliases
 */
function pickShortSpeakablePhrase(aliases) {
  const oneWord = aliases.find((a) => a.split(/\s+/).length === 1);
  if (oneWord) return oneWord;
  const twoWord = aliases.find((a) => a.split(/\s+/).length === 2);
  if (twoWord) return twoWord;
  return aliases[0] || "";
}

/**
 * @param {string} themeId
 * @param {object} themeData
 * @param {typeof import("./voxel-numbers-phrases.js")} [numbersPhrases] version-pinned module from voxel-deps
 */
export function buildLexicon(themeId, themeData, numbersPhrases, locale) {
  const id = String(themeId);
  const compiled = getCompiledWordlist(id, locale);
  if (compiled) {
    return buildLexiconFromCompiled(compiled);
  }
  /** @type {import("./voxel-match.js").VoxelLexiconEntry[]} */
  const entries = [];
  const phraseToItem = new Map();

  const addEntry = (item, phrase, aliases = []) => {
    const p = String(phrase || "").trim().toLowerCase();
    if (!p || !item) return;
    if (phraseToItem.has(p)) return;
    phraseToItem.set(p, item);
    entries.push({
      item: String(item),
      phrase: p,
      aliases: aliases.map((a) => String(a).trim().toLowerCase()).filter(Boolean),
    });
  };

  if (!themeData) {
    return { entries, phraseToItem };
  }

  const items = Array.isArray(themeData.items) ? themeData.items : [];

  if (id === "emojis") {
    const seenPhrase = new Set();
    for (const glyph of items) {
      const g = String(glyph);
      const official = getEmojiOfficialName(g) || "";
      const aliases = emojiAliasesFromOfficialName(official);
      const primary = pickShortSpeakablePhrase(aliases) || g;
      const extra = aliases.filter((a) => a !== primary);
      if (!seenPhrase.has(primary)) {
        addEntry(g, primary, extra);
        seenPhrase.add(primary);
      }
    }
    return { entries, phraseToItem };
  }

  if (id === "numbers") {
    if (typeof numbersPhrases?.buildNumbersLexiconEntries === "function") {
      return numbersPhrases.buildNumbersLexiconEntries(items);
    }
    return buildNumbersLexiconEntriesFallback(items);
  }

  if (id === "cards") {
    addCardsToLexicon(themeData, addEntry);
    return { entries, phraseToItem };
  }

  if (id === "colors") {
    addColorsToLexicon(themeData, addEntry);
    return { entries, phraseToItem };
  }

  if (
    id === "flags" ||
    id === "starsigns" ||
    id === "runes" ||
    id === "chess" ||
    id === "esp" ||
    id === "lgbt_history" ||
    id === "gestures" ||
    id === "fish"
  ) {
    addCaptionItemsToLexicon(items, addEntry);
    return { entries, phraseToItem };
  }

  for (const raw of items) {
    const spec = captionPhraseSpec(raw);
    if (spec) {
      const p = spec.primary;
      if (!phraseToItem.has(p)) {
        phraseToItem.set(p, spec.item);
        entries.push({
          item: spec.item,
          phrase: p,
          aliases: (spec.aliases || []).map((a) => String(a).trim().toLowerCase()).filter(Boolean),
        });
      }
      continue;
    }
    const item = String(raw ?? "").trim();
    if (!item || item === "[object Object]") continue;
    addEntry(item, item.toLowerCase(), []);
  }

  return { entries, phraseToItem };
}
