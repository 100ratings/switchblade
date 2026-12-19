/**
 * @file addon-purchase-urls.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Map locked themes / operational modes / guest packs to Phill Smith Creative product URLs.
 * @depends ./sport-composite-themes.js
 * @sideEffects None.
 */

import { isMoviePosterThemeId } from "./movie-poster-themes.js";
import { isSportCompositeThemeId } from "./sport-composite-themes.js";

/** Canonical product base (matches live store paths). */
export const ADDON_PURCHASE_PRODUCT_BASE =
  "https://phillsmithcreative.com/products/";

export const ADDON_PURCHASE_DEFAULT_URL =
  ADDON_PURCHASE_PRODUCT_BASE + "sb-everything";

function product(slug) {
  return ADDON_PURCHASE_PRODUCT_BASE + slug;
}

/** TILT + Voxel bundle (SKU SB-MODES-TILT-VOXEL). */
export const TILT_VOXEL_BUNDLE_PURCHASE_URL = product("sb-modes-tilt-voxel");

/** Primer starter bundle (SKU SB-PRIMER). */
export const PRIMER_PURCHASE_URL = product("switchblade-primer");

/** Operational mode `val` → product slug (suffix after /products/). */
const OPERATIONAL_MODE_SLUG = {
  memdeck_aronson: "sb-memdeck",
  memdeck_identity: "sb-memdeck",
  memdeck_si_stebbins: "sb-memdeck",
  memdeck_redford: "sb-memdeck",
  memdeck_breakthrough: "sb-memdeck",
  memdeck_8kings: "sb-memdeck",
  memdeck_user: "sb-memdeck",
  memdeck_mnemonica: "sb-memdeck",
  mnemonica_plus: "sb-memdeck",
  booktest: "sb-mode-booktest",
  jngl: "sb-mode-jngl",
  tilt: "sb-mode-tilt",
  voxel: "sb-mode-voxel",
  fmp: "switchblade-mode-fusion-mosaic-phenomenon",
  user_photos: "sb-mode-photos",
  camera: "sb-theme-camera",
};

/** Guest tile id (entitlement key) → product slug. */
const GUEST_KIND_SLUG = {
  daws: "sb-mode-noctarium",
  demian: "sb-mode-phonocypher",
  watson: "sb-mode-metromancy",
  mike: "sb-mode-sentinel",
  mnemojic: "switchblade-mnemojic",
};

/**
 * @param {string} modeVal
 * @returns {string} full https URL
 */
export function addonPurchaseUrlForOperationalMode(modeVal) {
  const slug = OPERATIONAL_MODE_SLUG[String(modeVal)];
  return slug ? product(slug) : ADDON_PURCHASE_DEFAULT_URL;
}

/**
 * @param {"daws" | "demian" | "watson" | "mike" | "mnemojic"} kind
 * @returns {string}
 */
export function addonPurchaseUrlForGuestKind(kind) {
  const slug = GUEST_KIND_SLUG[String(kind)];
  return slug ? product(slug) : ADDON_PURCHASE_DEFAULT_URL;
}

/**
 * Theme / module id when the tile is locked for purchase (not op-mode greyout).
 * @param {string} themeId
 * @returns {string}
 */
export function addonPurchaseUrlForTheme(themeId) {
  const t = String(themeId);
  if (t === "booktest_pages" || t === "booktest_words") {
    return product("sb-mode-booktest");
  }
  if (t.startsWith("wedding_")) return product("switchblade-weddings");
  if (t === "cars") return product("switchblade-cars");
  if (isSportCompositeThemeId(t)) return product("switchblade-sports");
  if (isMoviePosterThemeId(t)) return product("switchblade-set-movie-themes");
  if (t === "science") return product("sb-mode-phonocypher");
  if (t === "dead_or_alive") return product("sb-mode-noctarium");
  if (t === "urban_shaman") return product("sb-mode-metromancy");
  if (t === "tactical") return product("sb-mode-sentinel");
  if (t === "tactical_terrain") return product("sb-mode-sentinel");
  if (t === "jngl") return product("sb-mode-jngl");
  if (t === "fmp") return product("switchblade-mode-fusion-mosaic-phenomenon");
  if (t === "user_photos") return product("sb-mode-photos");
  if (t === "camera") return product("sb-theme-camera");
  return ADDON_PURCHASE_DEFAULT_URL;
}
