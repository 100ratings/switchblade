/**
 * @file voxel-version.js
 * @purpose App version query for version-pinned Voxel submodule imports (no sibling imports).
 */

/** Bump when any Voxel island module behavior changes (dev diagnostics / stale deploy signal). */
export const VOXEL_STACK_REVISION = "voxel-stack-v62";

export function getVoxelAppVersionQuery() {
  const v =
    (typeof window !== "undefined" && window.__SB_APP_VERSION) ||
    (typeof window !== "undefined" && window.__SB_BOOTSTRAP_VERSION) ||
    "dev";
  return encodeURIComponent(String(v));
}
