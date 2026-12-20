import { itemPt, hasCustomList } from "../pt-br.js";
import { spokenPhraseForNumber } from "./voxel-numbers-phrases-pt.js";

// Keep each original tile ID, localizing only its spoken forms.
const ptLists = new Map();
function brazilianList(id, source) {
  const custom = hasCustomList(id);
  if (custom) {
    try {
      const list = JSON.parse(localStorage.getItem(`fp_${id}_list`));
      if (Array.isArray(list) && list.length) source = {entries: list.filter(item => typeof item === "string" && item.trim()).map(item => ({item,phrase:item.toLowerCase()}))};
    } catch { /* use the bundled vocabulary */ }
  } else if (ptLists.has(id)) return ptLists.get(id);
  const entries = source.entries.map(({item, phrase: original}) => {
    let label = itemPt(id, item);
    if (id === "numbers") label = spokenPhraseForNumber(Number(item));
    if (id === "colors") label = original;
    const phrase = label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() || original;
    const variants = new Set([phrase]);
    if (id === "cards") {
      variants.add(phrase.replace(" de ", " "));
      if (phrase.startsWith("dama ")) variants.add(phrase.replace("dama", "rainha"));
    }
    if (id === "numbers" && item === "14") variants.add("catorze");
    if (id === "animals" && item === "Lion") variants.add("leão africano");
    for (const form of [...variants]) variants.add(form.normalize("NFD").replace(/\p{M}/gu, ""));
    const grammar = [...variants];
    return {item, phrase, aliases: grammar.slice(1), grammar};
  });
  const result = {themeId:id, entries};
  if (!custom) ptLists.set(id, result);
  return result;
}
/**
 * @file voxel-wordlist-source.js * @purpose Compiled JSON wordlists (config/voxel-wordlists → generated-voxel-wordlists.js).
 */

import * as generated from "./generated-voxel-wordlists.js";
import {
  getVoxelSpeechLocale,
  getWordlistLocaleForSpeechLocale,
  normalizeVoxelSpeechLocale,
} from "./voxel-locale.js";

/** @type {Record<string, Record<string, object>>} */
const VOXEL_COMPILED_WORDLISTS_BY_LOCALE = generated.VOXEL_COMPILED_WORDLISTS_BY_LOCALE || {};

const VOXEL_LOCALE_THEME_INDEX = generated.VOXEL_LOCALE_THEME_INDEX || {};

/** @deprecated Use VOXEL_COMPILED_WORDLISTS_BY_LOCALE.en-gb */
export const VOXEL_COMPILED_WORDLISTS =
  generated.VOXEL_COMPILED_WORDLISTS || VOXEL_COMPILED_WORDLISTS_BY_LOCALE["en-gb"];

export { VOXEL_LOCALE_THEME_INDEX };

/**
 * @param {string} [locale] speech or wordlist locale id
 */
function resolveWordlistLocale(locale) {
  const raw = locale || getVoxelSpeechLocale();
  const speech = normalizeVoxelSpeechLocale(raw);
  if (VOXEL_COMPILED_WORDLISTS_BY_LOCALE[speech]) return speech;
  return getWordlistLocaleForSpeechLocale(speech);
}

/**
 * @param {string} [locale]
 */
function wordlistBucketForLocale(locale) {
  const loc = resolveWordlistLocale(locale);
  const byLocale = VOXEL_COMPILED_WORDLISTS_BY_LOCALE;
  if (byLocale?.[loc]) return byLocale[loc];
  return byLocale?.["en-gb"] || null;
}

/**
 * @param {string} themeId
 * @param {string} [locale]
 * @returns {import("./voxel-wordlist-source.js").VoxelCompiledTheme | null}
 */
export function getCompiledWordlist(themeId, locale) {
  const id = String(themeId || "").trim();
  if (!id) return null;
  const wlLoc = resolveWordlistLocale(locale);
  const bucket = wordlistBucketForLocale(wlLoc);
  const compiled = bucket?.[id];
  if (compiled?.entries?.length) {
    // Extend the bundled emoji vocabulary without reordering existing tiles.
    const source = id === "emojis" && !compiled.entries.some((e) => e.item === "🐞")
      ? { ...compiled, entries: [...compiled.entries, {
          item: "🐞",
          phrase: "lady beetle",
          aliases: ["ladybug", "ladybird"],
          grammar: ["lady beetle", "ladybug", "ladybird"],
        }] }
      : compiled;
    return wlLoc === "pt" ? brazilianList(id, source) : source;
  }
  if (wlLoc !== "en-gb") {
    const fallback = wordlistBucketForLocale("en-gb")?.[id];
    if (fallback?.entries?.length) return fallback;
  }
  return null;
}

/**
 * @param {string} [locale]
 */
export function listCompiledThemesForLocale(locale) {
  const wlLoc = resolveWordlistLocale(locale);
  if (VOXEL_LOCALE_THEME_INDEX?.[wlLoc]) {
    return [...VOXEL_LOCALE_THEME_INDEX[wlLoc]];
  }
  const bucket = wordlistBucketForLocale(wlLoc);
  return bucket ? Object.keys(bucket).sort() : [];
}

/**
 * @param {import("./voxel-wordlist-source.js").VoxelCompiledTheme} compiled
 */
export function buildLexiconFromCompiled(compiled) {
  /** @type {import("./voxel-match.js").VoxelLexiconEntry[]} */
  const entries = [];
  const phraseToItem = new Map();

  const linkPhrase = (phrase, item) => {
    const p = String(phrase || "").trim().toLowerCase();
    if (!p || !item) return;
    if (!phraseToItem.has(p)) phraseToItem.set(p, item);
  };

  for (const raw of compiled.entries || []) {
    const item = String(raw?.item ?? "").trim();
    const phrase = String(raw?.phrase ?? "").trim().toLowerCase();
    if (!item || !phrase) continue;
    const aliases = (raw.aliases || [])
      .map((a) => String(a).trim().toLowerCase())
      .filter(Boolean);
    linkPhrase(phrase, item);
    for (const a of aliases) linkPhrase(a, item);
    entries.push({ item, phrase, aliases });
  }

  return { entries, phraseToItem };
}

/**
 * @param {string} themeId
 * @param {import("./voxel-wordlist-source.js").VoxelCompiledTheme} compiled
 */
export function collectGrammarPhrasesFromCompiled(themeId, compiled, _lexicon) {
  if (String(themeId) === "numbers" && !compiled.entries.some((e) => e.grammar?.length)) {
    return null;
  }
  /** @type {Set<string>} */
  const set = new Set();
  for (const entry of compiled.entries || []) {
    const forms =
      entry.grammar?.length > 0
        ? entry.grammar
        : [entry.phrase, ...(entry.aliases || [])];
    for (const raw of forms) {
      const p = String(raw || "").trim().toLowerCase();
      if (p) set.add(p);
    }
  }
  for (const raw of compiled.grammarExtra || []) {
    const p = String(raw || "").trim().toLowerCase();
    if (p) set.add(p);
  }
  return [...set];
}
