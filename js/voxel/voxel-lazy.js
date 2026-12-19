/**
 * @file voxel-lazy.js * @purpose Version-pinned dynamic import of voxel-session (never load at unlock).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 */

import { getVoxelAppVersionQuery } from "./voxel-version.js";

let _sessionMod = null;
let _sessionForVersion = "";

/**
 * @returns {Promise<typeof import("./voxel-session.js")>}
 */
export async function loadVoxelSession() {
  const ver = getVoxelAppVersionQuery();
  if (_sessionMod && _sessionForVersion && _sessionForVersion !== ver) {
    clearVoxelSessionCache();
  }
  if (_sessionMod) return _sessionMod;
  _sessionForVersion = ver;
  _sessionMod = await import(`./voxel-session.js?v=${ver}`);
  return _sessionMod;
}

export function clearVoxelSessionCache() {
  _sessionMod = null;
  _sessionForVersion = "";
  const ver = getVoxelAppVersionQuery();
  void import(`./voxel-deps.js?v=${ver}`)
    .then((m) => m.clearVoxelDepsCache?.())
    .catch(() => {});
}

