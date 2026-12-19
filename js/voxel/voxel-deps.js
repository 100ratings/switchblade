/**
 * @file voxel-deps.js
 * @purpose Load all Voxel runtime modules with ?v= so stable URLs cannot serve stale siblings.
 */

import { getVoxelAppVersionQuery } from "./voxel-version.js";
import {
  getVoxelSpeechLocale,
  getWordlistLocaleForSpeechLocale,
  normalizeVoxelSpeechLocale,
} from "./voxel-locale.js";

/** @type {Promise<object> | null} */
let _depsPromise = null;
/** @type {string | null} */
let _depsLocale = null;

function voxelUrl(path) {
  return `${path}?v=${getVoxelAppVersionQuery()}`;
}

/**
 * @param {Awaited<ReturnType<loadVoxelDeps>>} deps
 */
export function getVoxelGrammarApi(deps) {
  const g = deps?.grammar;
  if (g && typeof g.shouldUseVoskGrammar === "function") return g;

  const lex = deps?.lexicon;
  if (!lex || typeof lex.shouldUseVoskGrammar !== "function") return null;

  return {
    shouldUseVoskGrammar: (themeId, entryCount) =>
      lex.shouldUseVoskGrammar(themeId, entryCount),
    buildThemeVoskGrammar: (lexicon, themeId, numbersPhrases) =>
      lex.buildVoskGrammarFromLexicon(
        lexicon,
        themeId,
        numbersPhrases ?? deps.numbersPhrases,
      ),
    getNumbersVoskGrammarJson: () => {
      if (typeof deps.numbersPhrases?.buildNumbersVoskGrammar === "function") {
        return deps.numbersPhrases.buildNumbersVoskGrammar({ entries: [] });
      }
      if (typeof g?.getNumbersVoskGrammarJson === "function") {
        return g.getNumbersVoskGrammarJson();
      }
      if (g?.NUMBERS_VOSK_GRAMMAR_JSON) return g.NUMBERS_VOSK_GRAMMAR_JSON;
      return lex.buildVoskGrammarFromLexicon(
        { entries: [] },
        "numbers",
        deps.numbersPhrases,
      );
    },
    collectGrammarPhrasesForTheme: (themeId, lexicon, numbersPhrases) => {
      if (typeof g?.collectGrammarPhrasesForTheme === "function") {
        return g.collectGrammarPhrasesForTheme(themeId, lexicon, numbersPhrases);
      }
      if (String(themeId) === "numbers" && typeof g?.buildNumbersGrammarPhrases === "function") {
        return g.buildNumbersGrammarPhrases();
      }
      const out = [];
      for (const entry of lexicon?.entries || []) {
        const p = String(entry.phrase || "").trim().toLowerCase();
        if (p) out.push(p);
      }
      return out;
    },
  };
}

async function loadNumbersPhrasesModule(speechLocale, url) {
  const wlLoc = getWordlistLocaleForSpeechLocale(speechLocale);
  const candidates = [
    wlLoc !== "en-gb" ? url(`./voxel-numbers-phrases-${wlLoc}.js`) : null,
    url("./voxel-numbers-phrases.js"),
  ].filter(Boolean);
  for (const modUrl of candidates) {
    try {
      return await import(modUrl);
    } catch {
      /* try fallback */
    }
  }
  return import(url("./voxel-numbers-phrases.js"));
}

export async function loadVoxelDeps() {
  const speechLocale = normalizeVoxelSpeechLocale(getVoxelSpeechLocale());
  if (_depsPromise && _depsLocale === speechLocale) return _depsPromise;
  if (_depsPromise && _depsLocale !== speechLocale) {
    _depsPromise = null;
  }
  _depsLocale = speechLocale;
  _depsPromise = (async () => {
    const ver = getVoxelAppVersionQuery();
    const url = (p) => `${p}?v=${ver}`;
    const numbersPhrases = await loadNumbersPhrasesModule(speechLocale, url);
    const [grammar, wordlist, lexicon, match, flatThemes, pack, engine, audio, orientation, locale] =
      await Promise.all([
        import(url("./voxel-grammar.js")).catch(() => null),
        import(url("./voxel-wordlist.js")).catch(() => null),
        import(url("./voxel-lexicon.js")),
        import(url("./voxel-match.js")),
        import(url("./voxel-flat-themes.js")),
        import(url("./voxel-pack.js")),
        import(url("./voxel-engine.js")),
        import(url("./voxel-audio.js")),
        import(url("./voxel-orientation.js")),
        import(url("./voxel-locale.js")),
      ]);
    const bundle = {
      grammar,
      wordlist,
      numbersPhrases,
      lexicon,
      match,
      flatThemes,
      pack,
      engine,
      audio,
      orientation,
      locale,
      speechLocale,
    };
    if (!getVoxelGrammarApi(bundle)) {
      throw new Error(
        "Voxel grammar API unavailable — upload js/voxel/voxel-grammar.js, voxel-lexicon.js, voxel-deps.js together.",
      );
    }
    return bundle;
  })();
  return _depsPromise;
}

export function clearVoxelDepsCache() {
  _depsPromise = null;
  _depsLocale = null;
}
