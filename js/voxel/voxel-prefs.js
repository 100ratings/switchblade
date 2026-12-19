/**
 * @file voxel-prefs.js
 * @purpose Voxel user preferences (stack mode for cards theme).
 */

import { STORAGE_KEYS } from "../persistence/keys.js";

const DEFAULT_MEMDECK_STACK = "memdeck_mnemonica";

const VALID_STACK_MODES = new Set([
  "memdeck_mnemonica",
  "memdeck_identity",
  "memdeck_aronson",
  "memdeck_si_stebbins",
  "memdeck_redford",
  "memdeck_breakthrough",
  "memdeck_8kings",
  "memdeck_user",
]);

/**
 * @param {string} [raw]
 * @returns {string}
 */
export function normalizeVoxelMemdeckStack(raw) {
  const id = String(raw || DEFAULT_MEMDECK_STACK).trim();
  return VALID_STACK_MODES.has(id) ? id : DEFAULT_MEMDECK_STACK;
}

/**
 * @returns {boolean}
 */
export function getVoxelStackModeEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEYS.VOXEL_STACK_MODE) === "1";
  } catch {
    return false;
  }
}

/**
 * @param {boolean} enabled
 * @returns {boolean}
 */
export function setVoxelStackModeEnabled(enabled) {
  try {
    localStorage.setItem(STORAGE_KEYS.VOXEL_STACK_MODE, enabled ? "1" : "0");
    return true;
  } catch {
    return false;
  }
}

/**
 * @returns {string}
 */
export function getVoxelMemdeckStack() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.VOXEL_MEMDECK_STACK);
    return normalizeVoxelMemdeckStack(raw);
  } catch {
    return DEFAULT_MEMDECK_STACK;
  }
}

/**
 * @param {string} stackMode
 * @returns {boolean}
 */
export function setVoxelMemdeckStack(stackMode) {
  const next = normalizeVoxelMemdeckStack(stackMode);
  try {
    localStorage.setItem(STORAGE_KEYS.VOXEL_MEMDECK_STACK, next);
    return true;
  } catch {
    return false;
  }
}
