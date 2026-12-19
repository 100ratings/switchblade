/**
 * @file entitlement-access.js
 * @purpose All Switchblade features are available in this self-hosted build.
 */
export function isSwitchbladeFeatureGated() { return false; }
export function isSwitchbladeJwtTier() { return false; }
export function hasSwitchbladeEntitlement(_id) { return true; }
export function isThemeEntitled(_themeId) { return true; }
export function isTiltModeEntitled() { return true; }
export function isVoxelModeEntitled() { return true; }
export function isFmpModeEntitled() { return true; }
export function isOperationalModeEntitled(_modeVal) { return true; }
export function isGuestModeEntitled(_kind) { return true; }
