/**
 * @file voxel-locale.js
 * @purpose Voxel speech locale registry (Vosk model + wordlist bucket).
 */

import { STORAGE_KEYS } from "../persistence/keys.js";
import {
  VOXEL_SPEECH_LOCALES,
  VOXEL_SPEECH_LOCALE_IDS,
  VOXEL_SPEECH_TO_WORDLIST_LOCALE,
  VOXEL_SPEECH_LOCALE_ALIASES,
  DEFAULT_VOXEL_SPEECH_LOCALE,
} from "./generated-voxel-locales.js";

export {
  VOXEL_SPEECH_LOCALES,
  VOXEL_SPEECH_LOCALE_IDS,
  VOXEL_SPEECH_TO_WORDLIST_LOCALE,
  DEFAULT_VOXEL_SPEECH_LOCALE,
};

/**
 * @param {string} [raw]
 * @returns {string}
 */
export function normalizeVoxelSpeechLocale(raw) {
  const id = String(raw || DEFAULT_VOXEL_SPEECH_LOCALE).trim().toLowerCase();
  const aliased = VOXEL_SPEECH_LOCALE_ALIASES[id] || id;
  if (aliased in VOXEL_SPEECH_LOCALES) return aliased;
  return DEFAULT_VOXEL_SPEECH_LOCALE;
}

/**
 * @param {string} [raw]
 */
export function getVoxelSpeechLocaleConfig(raw) {
  return VOXEL_SPEECH_LOCALES[normalizeVoxelSpeechLocale(raw)];
}

/**
 * Speech locale → compiled wordlist bucket (en-us → en-gb).
 * @param {string} [speechLocaleId]
 */
export function getWordlistLocaleForSpeechLocale(speechLocaleId) {
  const speech = normalizeVoxelSpeechLocale(speechLocaleId);
  return VOXEL_SPEECH_TO_WORDLIST_LOCALE[speech] || speech;
}

/**
 * @returns {string}
 */
export function getVoxelSpeechLocale() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.VOXEL_SPEECH_LOCALE);
    return normalizeVoxelSpeechLocale(raw);
  } catch {
    return DEFAULT_VOXEL_SPEECH_LOCALE;
  }
}

/**
 * @param {string} localeId
 * @returns {boolean}
 */
export function setVoxelSpeechLocale(localeId) {
  const next = normalizeVoxelSpeechLocale(localeId);
  try {
    localStorage.setItem(STORAGE_KEYS.VOXEL_SPEECH_LOCALE, next);
    return true;
  } catch {
    return false;
  }
}

/**
 * Open recognition (no Vosk grammar word list) — more tolerant of accents, slightly less precise.
 * @returns {boolean}
 */
export function getVoxelRelaxedRecognition() {
  try {
    return localStorage.getItem(STORAGE_KEYS.VOXEL_RELAXED_RECOGNITION) === "1";
  } catch {
    return false;
  }
}

/**
 * @param {boolean} enabled
 * @returns {boolean}
 */
export function setVoxelRelaxedRecognition(enabled) {
  try {
    localStorage.setItem(STORAGE_KEYS.VOXEL_RELAXED_RECOGNITION, enabled ? "1" : "0");
    return true;
  } catch {
    return false;
  }
}

/**
 * Rotation lock slider 1–15 (lower = need more tilt before lock).
 * @returns {number}
 */
export function getVoxelRotationLockSensitivity() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.VOXEL_ROTATION_LOCK_SENSITIVITY);
    if (raw == null) return 10;
    const n = parseInt(String(raw), 10);
    if (!Number.isFinite(n)) return 10;
    return Math.max(1, Math.min(15, n));
  } catch {
    return 4;
  }
}

/**
 * @param {number} value 1–15
 * @returns {boolean}
 */
export function setVoxelRotationLockSensitivity(value) {
  const n = Math.max(1, Math.min(15, parseInt(String(value), 10) || 10));
  try {
    localStorage.setItem(STORAGE_KEYS.VOXEL_ROTATION_LOCK_SENSITIVITY, String(n));
    return true;
  } catch {
    return false;
  }
}

/**
 * Memdeck stack mode: say a card, tile shows the previous card in the selected stack.
 * @returns {boolean}
 */
export function getVoxelStackModeEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEYS.VOXEL_STACK_MODE_ENABLED) === "1";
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
    localStorage.setItem(STORAGE_KEYS.VOXEL_STACK_MODE_ENABLED, enabled ? "1" : "0");
    return true;
  } catch {
    return false;
  }
}

/**
 * @returns {string|null}
 */
export function getVoxelStackModeMemdeck() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.VOXEL_STACK_MODE_MEMDECK);
    return raw ? String(raw).trim() : null;
  } catch {
    return null;
  }
}

/**
 * @param {string} memdeckId e.g. memdeck_si_stebbins
 * @returns {boolean}
 */
export function setVoxelStackModeMemdeck(memdeckId) {
  const id = String(memdeckId || "").trim();
  if (!id) return false;
  try {
    localStorage.setItem(STORAGE_KEYS.VOXEL_STACK_MODE_MEMDECK, id);
    return true;
  } catch {
    return false;
  }
}

/**
 * Themes with a dedicated compiled wordlist bucket for this locale (not EN fallback).
 * @param {string} [localeId]
 */
export async function listVoxelThemesWithLocaleWordlists(localeId) {
  const wlLoc = getWordlistLocaleForSpeechLocale(localeId);
  try {
    const ver =
      (typeof window !== "undefined" && window.__SB_APP_VERSION) ||
      (typeof window !== "undefined" && window.__SB_BOOTSTRAP_VERSION) ||
      "dev";
    const src = await import(`./voxel-wordlist-source.js?v=${encodeURIComponent(String(ver))}`);
    return src.listCompiledThemesForLocale(wlLoc);
  } catch {
    return [];
  }
}

/** @param {string} [localeId] */
export function listVoxelSpeechLocaleOptions() {
  return VOXEL_SPEECH_LOCALE_IDS.map((id) => VOXEL_SPEECH_LOCALES[id]).sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return String(a.nativeLabel).localeCompare(String(b.nativeLabel));
  });
}
