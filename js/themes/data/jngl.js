/**
 * @file jngl.js * @purpose Theme data: JNGL — wooden letter tiles (spritesheet).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends Image at assets/images/scrabble.webp (5×5 grid, cells A–Y).
 */

const JNGL_ITEMS = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
  "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y",
];

/** Vowel-class letters; consonants are derived automatically. */
const JNGL_VOWEL_ITEMS = ["A", "E", "I", "O", "U", "Y", "W", "H"];

/** Classic vowels only — random fills target ~⅓ of tiles from this set (see app-main getRandomItem). */
const JNGL_AEIOU = ["A", "E", "I", "O", "U"];

const JNGL_CONSONANT_ITEMS = JNGL_ITEMS.filter(
  (c) => !JNGL_VOWEL_ITEMS.includes(c),
);

/** @param {string} letter Single tile label from {@link jnglTheme.items}. */
export function isJnglVowel(letter) {
  return JNGL_VOWEL_ITEMS.includes(letter);
}

export const jnglTheme = {
  src: "assets/images/scrabble.webp",
  cols: 5,
  rows: 5,
  gridCols: 4,
  gridRows: 6,
  items: [...JNGL_ITEMS],
  vowelItems: [...JNGL_VOWEL_ITEMS],
  consonantItems: [...JNGL_CONSONANT_ITEMS],
  coreVowels: [...JNGL_AEIOU],
  peekQuintaSource: "item_caption",
};
