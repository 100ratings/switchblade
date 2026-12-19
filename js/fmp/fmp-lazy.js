/**
 * @file fmp-lazy.js
 * @purpose Version-pinned dynamic import of fmp-session (never load at unlock).
 */

import { getFmpAppVersionQuery } from "./fmp-version.js";

let _sessionMod = null;
let _sessionForVersion = "";

/**
 * @returns {Promise<typeof import("./fmp-session.js")>}
 */
export async function loadFmpSession() {
  const ver = getFmpAppVersionQuery();
  if (_sessionMod && _sessionForVersion && _sessionForVersion !== ver) {
    clearFmpSessionCache();
  }
  if (_sessionMod) return _sessionMod;
  _sessionForVersion = ver;
  _sessionMod = await import(`./fmp-session.js?v=${ver}`);
  return _sessionMod;
}

export async function openFmpSetEditor() {
  const ver = getFmpAppVersionQuery();
  const session = await loadFmpSession();
  try {
    window.reloadFmpCustomCatalog = session.reloadFmpCustomCatalog;
  } catch {
    /* ignore */
  }
  const deps = await import(`./fmp-deps.js?v=${ver}`);
  const loaded = await deps.loadFmpDeps();
  return loaded.importer.openFmpSetEditor();
}

export function clearFmpSessionCache() {
  _sessionMod = null;
  _sessionForVersion = "";
  const ver = getFmpAppVersionQuery();
  void import(`./fmp-deps.js?v=${ver}`)
    .then((m) => m.clearFmpDepsCache?.())
    .catch(() => {});
}
