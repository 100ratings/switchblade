/**
 * @file voxel-theme-phrases.js * @purpose Speakable phrase lists for Voxel caption/card/color themes (from theme data).
 */

const SUIT_WORD = {
  "\u2665": "hearts",
  "\u2666": "diamonds",
  "\u2660": "spades",
  "\u2663": "clubs",
};

const RANK_WORD = {
  A: "ace",
  "2": "two",
  "3": "three",
  "4": "four",
  "5": "five",
  "6": "six",
  "7": "seven",
  "8": "eight",
  "9": "nine",
  "10": "ten",
  J: "jack",
  Q: "queen",
  K: "king",
};

/** Hex keys from colors theme → spoken color name. */
const COLOR_SPEAK_BY_HEX = {
  "#ffffff": "white",
  "#e74c3c": "red",
  "#3498db": "blue",
  "#f1c40f": "yellow",
  "#2ecc71": "green",
  "#e67e22": "orange",
  "#9b59b6": "purple",
  "#795548": "brown",
  "#e91e63": "pink",
};

/**
 * @param {string} rank
 * @param {string} suitUnicode
 * @returns {string}
 */
export function formatCardDisplay(rank, suitUnicode) {
  return String(rank).toUpperCase() + String(suitUnicode);
}

/**
 * @param {string} display e.g. A♥, 10♠
 * @returns {{ rankWord: string, suitWord: string } | null}
 */
function parseCardDisplay(display) {
  const s = String(display || "").trim();
  if (!s) return null;
  const suitCh = s.slice(-1);
  const suitWord = SUIT_WORD[suitCh];
  if (!suitWord) return null;
  const rankPart = s.slice(0, -1).trim().toUpperCase();
  const rankWord = RANK_WORD[rankPart];
  if (!rankWord) return null;
  return { rankWord, suitWord };
}

/**
 * @param {string} display
 * @returns {{ item: string, primary: string, aliases: string[] } | null}
 */
export function cardPhraseSpec(display) {
  const item = String(display || "").trim();
  const parsed = parseCardDisplay(item);
  if (!parsed) return null;
  const { rankWord, suitWord } = parsed;
  const primary = `${rankWord} of ${suitWord}`;
  const compact = `${rankWord}of${suitWord}`;
  const aliases = [compact];
  if (rankWord === "ten") {
    aliases.push(`ten ${suitWord}`);
  }
  return { item, primary, aliases: [...new Set(aliases)] };
}

/**
 * @param {{ n?: string } | string} raw
 * @returns {{ item: string, primary: string, aliases: string[] } | null}
 */
export function captionPhraseSpec(raw) {
  const n =
    typeof raw === "object" && raw != null && raw.n != null
      ? String(raw.n).trim()
      : String(raw ?? "").trim();
  if (!n) return null;
  const primary = n.toLowerCase();
  const aliases = [];
  if (primary.includes(" ")) {
    aliases.push(primary.replace(/\s+/g, ""));
  }
  return { item: n, primary, aliases: [...new Set(aliases)] };
}

/**
 * @param {string} hex
 * @returns {{ item: string, primary: string, aliases: string[] } | null}
 */
export function colorPhraseSpec(hex) {
  const item = String(hex || "").trim();
  const key = item.toLowerCase();
  const name = COLOR_SPEAK_BY_HEX[key];
  if (!name) return null;
  return { item, primary: name, aliases: [key] };
}

/**
 * @param {{ entries: object[], phraseToItem: Map<string, string> }} acc
 * @param {{ item: string, primary: string, aliases?: string[] }} spec
 * @param {(item: string, phrase: string, aliases?: string[]) => void} addEntry
 */
function applySpec(addEntry, spec) {
  if (!spec?.item || !spec.primary) return;
  addEntry(spec.item, spec.primary, spec.aliases || []);
}

/**
 * @param {object[]} items
 * @param {(item: string, phrase: string, aliases?: string[]) => void} addEntry
 */
export function addCaptionItemsToLexicon(items, addEntry) {
  for (const raw of items) {
    const spec = captionPhraseSpec(raw);
    if (spec) applySpec(addEntry, spec);
  }
}

/**
 * @param {object} themeData
 * @param {(item: string, phrase: string, aliases?: string[]) => void} addEntry
 */
export function addCardsToLexicon(themeData, addEntry) {
  const suits = Array.isArray(themeData?.suits) ? themeData.suits : [];
  const values = Array.isArray(themeData?.values) ? themeData.values : [];
  for (const rank of values) {
    for (const suit of suits) {
      const display = formatCardDisplay(rank, suit);
      const spec = cardPhraseSpec(display);
      if (spec) applySpec(addEntry, spec);
    }
  }
}

/**
 * @param {object} themeData
 * @param {(item: string, phrase: string, aliases?: string[]) => void} addEntry
 */
export function addColorsToLexicon(themeData, addEntry) {
  const items = Array.isArray(themeData?.items) ? themeData.items : [];
  for (const hex of items) {
    const spec = colorPhraseSpec(hex);
    if (spec) applySpec(addEntry, spec);
  }
}
