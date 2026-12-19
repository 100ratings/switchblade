/**
 * @file dev-gated-registry.js
 * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Pre-release themes/modes hidden from general users.
 * @depends ./dev-mode.js (isDevModeActive)
 *
 * Visible when developer mode is on, or when a matching entitlement id is stored
 * (closed-beta tester keys). When a feature ships: remove its id here and wire
 * normal entitlement in entitlement-access.js.
 */

import { isDevModeActive } from "./dev-mode.js";

/** @type {ReadonlySet<string>} */
export const DEV_GATED_THEMES = new Set();

/** @type {ReadonlySet<string>} */
export const DEV_GATED_OPERATIONAL_MODES = new Set();

export function isDevGatedTheme(themeId) {
  return DEV_GATED_THEMES.has(String(themeId));
}

export function isDevGatedOperationalMode(modeVal) {
  return DEV_GATED_OPERATIONAL_MODES.has(String(modeVal));
}

/** Matching entitlement id unhides a gated item for closed-beta testers. */
function hasMatchingEntitlement(id) {
  try {
    if (typeof window === "undefined") return false;
    if (typeof window.getSwitchbladeLicenseEntitlements !== "function") return false;
    const a = window.getSwitchbladeLicenseEntitlements();
    return Array.isArray(a) && a.map(String).includes(String(id));
  } catch {
    return false;
  }
}

function isDevGateBypassed(id) {
  return isDevModeActive() || hasMatchingEntitlement(id);
}

/**
 * Themes that should not appear in pickers, swipe order, or reorder lists.
 */
export function isThemeHiddenByDevGate(themeId) {
  return isDevGatedTheme(themeId) && !isDevGateBypassed(themeId);
}

export function isOperationalModeHiddenByDevGate(modeVal) {
  return isDevGatedOperationalMode(modeVal) && !isDevGateBypassed(modeVal);
}
