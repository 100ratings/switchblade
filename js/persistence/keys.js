/**
 * @file keys.js
  * @sync deploy-marker 2026-06-08-everything0626-key-v1
 * @purpose Single source of truth for Switchblade localStorage keys (fp_* and auth).
 * @depends None.
 * @sideEffects None.
 *
 * Product vocabulary: "theme" = grid content pack. Legacy keys still use *_module;
 * storage.js dual-reads/writes during migration.
 */

export const STORAGE_KEYS = {
  MODES_ORDER: "fp_modes_order",
  HIDDEN_THEMES: "fp_hidden_themes",
  USER_NAMES: "fp_user_names",
  SHUFFLE_COUNT: "fp_shuffle_count",
  BTN_CONFIG: "fp_btn_config",
  OPERATIONAL_MODE: "fp_operational_mode",
  ANIMATION_ENABLED: "fp_animation_enabled",
  STEALTH_FORCE: "fp_stealth_force",
  PEEK_SYSTEM: "fp_peek_system",
  /** Peek zone lifetime: `unlimited` or `"1"`–`"5"` shuffle count. */
  PEEK_SHUFFLE_LIMIT: "fp_peek_shuffle_limit",
  MODULE_FORCES: "fp_module_forces",
  THEME_FORCES: "fp_theme_forces",
  CURRENT_MODE: "fp_current_mode",
  CURRENT_THEME: "fp_current_theme",
  CURRENT_THEME_LEGACY: "fp_current_module",
  TEXT_SIZE: "fp_text_size",
  ICON_SIZE: "fp_icon_size",
  GRID_MODIFIER: "fp_grid_modifier",
  DAWS_GUEST_MODE: "fp_daws_guest_mode",
  WATSON_GUEST_MODE: "fp_watson_guest_mode",
  MIKE_GUEST_MODE: "fp_mike_guest_mode",
  MNEMOJIC_GUEST_MODE: "fp_mnemojic_guest_mode",
  MAX_MODE: "fp_max_mode",
  MNEMONICA_PLUS_OFFSET: "fp_mnemonica_plus_offset",
  /** Quinta logic: how many items in the IRL set (5/4/3/2). */
  QUINTA_SET_SIZE: "fp_quinta_set_size",
  PWA_DISMISSED: "pwa-dismissed",
  AUTH_STATE: "pwa_auth_state",
  /** @deprecated Unused with client-side unlock; cleared on logout. */
  LICENSE_JWT: "fp_license_jwt",
  /** JSON array of entitlement strings (magic unlock / hashed keys). */
  LICENSE_ENTITLEMENTS: "fp_license_entitlements",
  /** "1" when this device has unlocked (fast cold-start mirror; set with entitlements). */
  UNLOCK_DEVICE_MIRROR: "fp_unlock_device_v1",
  /** "1" when a valid developer code was applied on this device. */
  DEV_MODE_UNLOCKED: "fp_dev_mode_unlocked",
  /** "1" when pre-release dev-gated features are visible (requires DEV_MODE_UNLOCKED). */
  DEV_MODE_ACTIVE: "fp_dev_mode_active",
  /** JSON array of 52 card strings (Unicode suits); USER memdeck custom stack */
  MEMDECK_USER_STACK: "fp_memdeck_user_stack",
  /** JSON: Booktest books (up to 6), page↔word pairs per book */
  BOOKTEST_BOOKS: "fp_booktest_books",
  PS_MODE: "fp_ps_mode",
  /** JSON: { [packId: string]: { version: string, ts: number } } for SW on-demand pack precache. */
  PACK_CACHE_STATE: "fp_pack_cache_state",
  FIRST_OPEN_SWIPE_HINT_SEEN: "fp_first_open_swipe_hint_seen",
  /** TILT navigation armed in TILT mode (default off until user enables). */
  TILT_ENABLED: "fp_tilt_enabled",
  /** TILT cursor speed 1–15 (both axes). */
  TILT_SENSITIVITY: "fp_tilt_sensitivity",
  /** TILT navigation: `tilt` (steer) or `ticker` (auto row-major scan). */
  TILT_NAV_KIND: "fp_tilt_nav_kind",
  /** @deprecated migrated to TILT_SENSITIVITY */
  TILT_SENSITIVITY_HORIZ: "fp_tilt_sensitivity_horiz",
  /** @deprecated migrated to TILT_SENSITIVITY */
  TILT_SENSITIVITY_VERT: "fp_tilt_sensitivity_vert",
  /** @deprecated migrated to TILT_ENABLED */
  TIP_ENABLED: "fp_tip_enabled",
  /** @deprecated migrated to TILT_SENSITIVITY_* */
  TIP_SENSITIVITY: "fp_tip_sensitivity",
  /** Voxel offline speech locale id (en-gb default; legacy en → en-gb). */
  VOXEL_SPEECH_LOCALE: "fp_voxel_speech_locale",
  /** Voxel: skip Vosk grammar constraint (better for strong accents). */
  VOXEL_RELAXED_RECOGNITION: "fp_voxel_relaxed_recognition",
  /** Voxel rotation lock sensitivity 1–15 (lower = harder to trigger). */
  VOXEL_ROTATION_LOCK_SENSITIVITY: "fp_voxel_rotation_lock_sensitivity",
  /** Voxel memdeck stack mode: "1" when enabled (Cards theme only). */
  VOXEL_STACK_MODE_ENABLED: "fp_voxel_stack_mode_enabled",
  /** Voxel memdeck stack mode: operational mode id e.g. memdeck_si_stebbins */
  VOXEL_STACK_MODE_MEMDECK: "fp_voxel_stack_mode_memdeck",
};

/** @param {string} themeId e.g. "cards" */
export function customListKey(themeId) {
  return `fp_${themeId}_list`;
}
