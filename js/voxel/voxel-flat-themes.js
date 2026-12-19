/**
 * @file voxel-flat-themes.js
 * @purpose Standard Switchblade themes supported in Voxel (entitlement still required).
 */

/**
 * Visual + image + text + user-list themes from the main selector (not paid packs / special modes).
 * Keep aligned with `MODULE_SELECTOR_CATS_BASE` in app-main.js (VISUAL, IMAGES, TEXT, USER sans photos/camera).
 */
export const STANDARD_VOXEL_THEME_IDS = [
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
  "movies",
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
];

/** @deprecated Alias for sync script / docs — same as standard list. */
export const FLAT_VOXEL_THEMES = new Set(STANDARD_VOXEL_THEME_IDS);

const STANDARD_VOXEL_THEME_SET = new Set(STANDARD_VOXEL_THEME_IDS);

/**
 * @param {string} themeId
 * @returns {boolean}
 */
export function isVoxelTheme(themeId) {
  return STANDARD_VOXEL_THEME_SET.has(String(themeId || "").trim());
}

/**
 * @param {string} themeId
 * @returns {boolean}
 */
export function isVoxelIncompatibleTheme(themeId) {
  return !isVoxelTheme(themeId);
}

/**
 * First entitled standard Voxel theme in swipe order.
 * @param {string[]} modesOrder
 * @param {(id: string) => boolean} isEntitled
 */
export function findFirstEntitledVoxelTheme(modesOrder, isEntitled) {
  for (const id of modesOrder || []) {
    const t = String(id || "").trim();
    if (isVoxelTheme(t) && isEntitled(t)) return t;
  }
  for (const t of STANDARD_VOXEL_THEME_IDS) {
    if (isEntitled(t)) return t;
  }
  return null;
}
