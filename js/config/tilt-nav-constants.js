/**
 * @file tilt-nav-constants.js * @purpose TILT nav kind + sensitivity constants (imported by app-main so unlock is not blocked by stale tilt-nav.js).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 */

/** @typedef {"tilt" | "ticker"} TiltNavKind */
export const TILT_NAV_KIND_TILT = "tilt";
export const TILT_NAV_KIND_TICKER = "ticker";

export const TILT_SENSITIVITY_MIN = 1;
export const TILT_SENSITIVITY_MAX = 15;
