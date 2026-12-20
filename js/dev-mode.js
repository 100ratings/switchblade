/**
 * @file dev-mode.js
 * @purpose Always-on access for the self-hosted full edition.
 * Legacy exports and storage flags remain compatible with existing backups.
 */
import { STORAGE_KEYS } from "./persistence/keys.js";
import * as Storage from "./persistence/storage.js";

export function syncDevModeFromStorage() {
  for (const key of [STORAGE_KEYS.DEV_MODE_UNLOCKED, STORAGE_KEYS.DEV_MODE_ACTIVE]) {
    if (Storage.getItem(key) !== "1") Storage.setItem(key, "1");
  }
}

export function getDevModeStorageSnapshot() {
  return { unlocked: "1", active: "1" };
}

export function restoreDevModeStorageSnapshot() {
  syncDevModeFromStorage();
}

export function isDevModeUnlocked() { return true; }
export function isDevModeActive() { return true; }
export function setDevModeActive() { return true; }
export function grantDevModeUnlock() { syncDevModeFromStorage(); }
export async function unlockDevModeWithCode() { return true; }
export function revokeDevModeAccess() { syncDevModeFromStorage(); }

if (typeof window !== "undefined") {
  window.isSwitchbladeDevModeUnlocked = isDevModeUnlocked;
  window.isSwitchbladeDevModeActive = isDevModeActive;
  window.syncSwitchbladeDevModeFromStorage = syncDevModeFromStorage;
  window.addEventListener("pageshow", syncDevModeFromStorage);
}
syncDevModeFromStorage();
