/**
 * @file fmp-deps.js
 * @purpose Load FMP runtime siblings with ?v= so stable URLs cannot serve stale copies.
 */

import { getFmpAppVersionQuery } from "./fmp-version.js";

/** @type {Promise<object> | null} */
let _depsPromise = null;

function fmpUrl(path) {
  return `${path}?v=${getFmpAppVersionQuery()}`;
}

export async function loadFmpDeps() {
  if (_depsPromise) return _depsPromise;
  _depsPromise = (async () => {
    const [catalog, chrome, version, store, importer, gapPanel] = await Promise.all([
      import(fmpUrl("./fmp-catalog.js")),
      import(fmpUrl("./fmp-chrome.js")),
      import(fmpUrl("./fmp-version.js")),
      import(fmpUrl("./fmp-custom-store.js")),
      import(fmpUrl("./fmp-import.js")),
      import(fmpUrl("./fmp-gap-panel.js")),
    ]);
    return { catalog, chrome, version, store, importer, gapPanel };
  })();
  return _depsPromise;
}

export function clearFmpDepsCache() {
  _depsPromise = null;
}
