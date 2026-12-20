/**
 * @file constants.js
  * @sync deploy-marker 2026-06-08-everything0626-key-v1
 * @purpose Shared labels and in-file glossary for LLM/human maintainers (no runtime import required yet).
 * @depends None.
 * @sideEffects None.
 *
 * Glossary
 * --------
 * Theme — What appears on the grid (playing cards, emojis, sprite boards, etc.). Legacy code and
 *   storage keys may still say "module"; `SwitchbladeUI.openThemeSelector` aliases `openModuleSelector`.
 * Operational mode — How the app behaves (full, peek-only, Quinta, memdeck stack modes, MAX, …).
 * ES module — A JavaScript file loaded with `import` / `export` (not a "theme").
 *
 * Version: patch bumps (e.g. 4.2.05, 4.2.06, …) — keep in sync with sw.js VERSION + CACHE_NAME, manifest, index.html settings line, styles.css?v=, app-entry.js?v=.
 *
 * Default theme order: `MODULE_SELECTOR_CATS_BASE` in `js/app-main.js` (Select Theme = swipe default).
 */
export const APP_VERSION_LABEL = "4.2.454";
export const APP_BUILD_ID = "4.2.454+everything0926-v1";
export const APP_RELEASE_CHANNEL = "production";

try {
  if (typeof window !== "undefined") {
    window.__SB_TRACE_CONSTANTS = "constants-" + APP_VERSION_LABEL;
    window.__SB_TRACE_CONSTANTS_BUILD = APP_BUILD_ID;
  }
} catch {
  /* ignore trace init failures */
}
