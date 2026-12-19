/**
 * @file fmp-version.js
 * @purpose App version query for version-pinned FMP submodule imports.
 */

/** Bump when any FMP island module behavior changes. */
export const FMP_STACK_REVISION = "fmp-stack-v13";

export function getFmpAppVersionQuery() {
  const v =
    (typeof window !== "undefined" && window.__SB_APP_VERSION) ||
    (typeof window !== "undefined" && window.__SB_BOOTSTRAP_VERSION) ||
    "dev";
  return encodeURIComponent(String(v));
}

try {
  if (typeof window !== "undefined") window.FMP_STACK_REVISION = FMP_STACK_REVISION;
} catch {
  /* ignore */
}
