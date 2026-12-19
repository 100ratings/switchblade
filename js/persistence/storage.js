/**
 * @file storage.js * @purpose Wraps localStorage with theme-key migration (fp_current_module ↔ fp_current_theme).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends ./keys.js
 * @sideEffects Reads/writes localStorage.
 */

import { STORAGE_KEYS } from "./keys.js";

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemove(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {string} key
 * @returns {string|null}
 */
export function getItem(key) {
  if (
    key === STORAGE_KEYS.CURRENT_THEME ||
    key === STORAGE_KEYS.CURRENT_THEME_LEGACY
  ) {
    return (
      safeGet(STORAGE_KEYS.CURRENT_THEME) ??
      safeGet(STORAGE_KEYS.CURRENT_THEME_LEGACY)
    );
  }
  if (key === STORAGE_KEYS.THEME_FORCES || key === STORAGE_KEYS.MODULE_FORCES) {
    return (
      safeGet(STORAGE_KEYS.THEME_FORCES) ??
      safeGet(STORAGE_KEYS.MODULE_FORCES)
    );
  }
  return safeGet(key);
}

/**
 * @param {string} key
 * @param {string} value
 */
export function setItem(key, value) {
  if (
    key === STORAGE_KEYS.CURRENT_THEME ||
    key === STORAGE_KEYS.CURRENT_THEME_LEGACY
  ) {
    safeSet(STORAGE_KEYS.CURRENT_THEME, value);
    safeSet(STORAGE_KEYS.CURRENT_THEME_LEGACY, value);
    return;
  }
  if (key === STORAGE_KEYS.THEME_FORCES || key === STORAGE_KEYS.MODULE_FORCES) {
    safeSet(STORAGE_KEYS.THEME_FORCES, value);
    safeSet(STORAGE_KEYS.MODULE_FORCES, value);
    return;
  }
  safeSet(key, value);
}

/**
 * @param {string} key
 */
export function removeItem(key) {
  safeRemove(key);
}

/** Full reset (factory reset flows). */
export function clearAllFp() {
  let length = 0;
  try {
    length = localStorage.length;
  } catch {
    return;
  }
  const keys = [];
  for (let i = 0; i < length; i++) {
    let k = null;
    try {
      k = localStorage.key(i);
    } catch {
      k = null;
    }
    if (k && k.startsWith("fp_")) keys.push(k);
  }
  keys.forEach((k) => safeRemove(k));
}

export { STORAGE_KEYS };
