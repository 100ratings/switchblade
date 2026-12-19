/**
 * @file dev-mode.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @build 4.2.236
 * @purpose Developer unlock (one-time code) and toggleable dev session for pre-release QA.
 * @depends ./persistence/keys.js, ./persistence/storage.js
 * @sideEffects localStorage; window hooks; switchblade-dev-mode-changed event.
 *
 * Unlock and on/off state persist on this device until you revoke access.
 */

import { STORAGE_KEYS } from "./persistence/keys.js";
import * as Storage from "./persistence/storage.js";

/** SHA-256 hex (lowercase) of plain developer code — never store plain text here. */
const DEV_UNLOCK_HASHES = new Set([
  // switchblade-dev-psc-2026
  "3d971ad87f03937cbf119985a484122e0c9689eb75a76387b2ed08a0978816b8",
  // devps1908 (ultimate unlock — same code as full app unlock)
  "d57ac22e38926b860ec9fec50dad6e50ce0303241a6e967d8c99540b5680c6d1",
]);

let _unlocked = false;
let _active = false;

function readFlag(key) {
  const raw = Storage.getItem(key);
  if (raw == null || raw === "") return false;
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

function writeFlag(key, on) {
  Storage.setItem(key, on ? "1" : "0");
}

function dispatchDevModeChanged() {
  queueMicrotask(() => {
    try {
      window.dispatchEvent(new CustomEvent("switchblade-dev-mode-changed"));
    } catch {
      /* ignore */
    }
  });
}

/** Re-read persisted flags (reload, bfcache, backup restore, other tabs). */
export function syncDevModeFromStorage() {
  const wasUnlocked = _unlocked;
  const wasActive = _active;

  _unlocked = readFlag(STORAGE_KEYS.DEV_MODE_UNLOCKED);
  const activeRaw = Storage.getItem(STORAGE_KEYS.DEV_MODE_ACTIVE);

  if (_unlocked && (activeRaw == null || activeRaw === "")) {
    _active = true;
    writeFlag(STORAGE_KEYS.DEV_MODE_ACTIVE, true);
  } else {
    _active = _unlocked && readFlag(STORAGE_KEYS.DEV_MODE_ACTIVE);
  }

  if (!_unlocked) {
    _active = false;
  }

  exposeWindowHooks();

  if (wasUnlocked !== _unlocked || wasActive !== _active) {
    dispatchDevModeChanged();
  }
}

/** @returns {{ unlocked: string|null, active: string|null }} */
export function getDevModeStorageSnapshot() {
  return {
    unlocked: Storage.getItem(STORAGE_KEYS.DEV_MODE_UNLOCKED),
    active: Storage.getItem(STORAGE_KEYS.DEV_MODE_ACTIVE),
  };
}

/**
 * @param {{ unlocked?: string|null, active?: string|null }} snapshot
 */
export function restoreDevModeStorageSnapshot(snapshot) {
  if (!snapshot) return;
  if (snapshot.unlocked != null && snapshot.unlocked !== "") {
    Storage.setItem(STORAGE_KEYS.DEV_MODE_UNLOCKED, snapshot.unlocked);
  }
  if (snapshot.active != null && snapshot.active !== "") {
    Storage.setItem(STORAGE_KEYS.DEV_MODE_ACTIVE, snapshot.active);
  }
  syncDevModeFromStorage();
}

async function sha256Hex(message) {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Device has entered a valid developer code at least once. */
export function isDevModeUnlocked() {
  return _unlocked;
}

/** Pre-release features are visible and testable. Requires unlock first. */
export function isDevModeActive() {
  return _unlocked && _active;
}

export function setDevModeActive(on) {
  if (!_unlocked) return false;
  _active = !!on;
  writeFlag(STORAGE_KEYS.DEV_MODE_ACTIVE, _active);
  exposeWindowHooks();
  dispatchDevModeChanged();
  return true;
}

/**
 * @param {string} plainCode
 * @returns {Promise<boolean>}
 */
function persistDevModeUnlocked() {
  _unlocked = true;
  _active = true;
  writeFlag(STORAGE_KEYS.DEV_MODE_UNLOCKED, true);
  writeFlag(STORAGE_KEYS.DEV_MODE_ACTIVE, true);
  exposeWindowHooks();
  dispatchDevModeChanged();
}

/** Called when the ultimate app unlock key is applied (no plain code in memory). */
export function grantDevModeUnlock() {
  persistDevModeUnlocked();
}

export async function unlockDevModeWithCode(plainCode) {
  const trimmed = String(plainCode || "").trim();
  if (!trimmed) return false;
  const hex = await sha256Hex(trimmed);
  if (!DEV_UNLOCK_HASHES.has(hex)) return false;
  persistDevModeUnlocked();
  return true;
}

export function revokeDevModeAccess() {
  _unlocked = false;
  _active = false;
  Storage.removeItem(STORAGE_KEYS.DEV_MODE_UNLOCKED);
  Storage.removeItem(STORAGE_KEYS.DEV_MODE_ACTIVE);
  exposeWindowHooks();
  dispatchDevModeChanged();
}

function exposeWindowHooks() {
  if (typeof window === "undefined") return;
  window.isSwitchbladeDevModeUnlocked = isDevModeUnlocked;
  window.isSwitchbladeDevModeActive = isDevModeActive;
  window.syncSwitchbladeDevModeFromStorage = syncDevModeFromStorage;
}

if (typeof window !== "undefined") {
  syncDevModeFromStorage();
  window.addEventListener("pageshow", () => syncDevModeFromStorage());
  window.addEventListener("storage", (e) => {
    if (
      e.key === STORAGE_KEYS.DEV_MODE_UNLOCKED ||
      e.key === STORAGE_KEYS.DEV_MODE_ACTIVE
    ) {
      syncDevModeFromStorage();
    }
  });
} else {
  syncDevModeFromStorage();
}

exposeWindowHooks();
