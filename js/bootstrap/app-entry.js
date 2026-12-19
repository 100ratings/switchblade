/**
 * @file app-entry.js
 * @purpose Single ES module entry for Switchblade (no bundler). App main loads only after auth unlock.
 * @depends ../pwa/register-sw.js, ../pwa/faux-lockscreen.js, ../auth/auth-gate.js (auth triggers ../bootstrap/app-main-loader.js)
 * @sideEffects Registers SW, faux lockscreen hooks, auth gate.
 */

// Resolve version directly from this module URL so bootstrap cannot mix a fresh
// index with stale constants.js under SW fallback timing.
// Never prefer literal "dev" when HTML/boot already pinned a real version.
function __usableAppVersion(v) {
  const s = String(v || "").trim();
  return s && s !== "dev" ? s : "";
}
const __entryUrl = new URL(import.meta.url);
const __rawV =
  __usableAppVersion(__entryUrl.searchParams.get("v")) ||
  (typeof window !== "undefined" && __usableAppVersion(window.__SB_BOOT_V)) ||
  (typeof window !== "undefined" && __usableAppVersion(window.__SB_APP_VERSION)) ||
  (typeof window !== "undefined" &&
    __usableAppVersion(window.__SB_BOOTSTRAP_VERSION)) ||
  "dev";
if (typeof window !== "undefined") {
  window.__SB_APP_VERSION = String(__rawV);
  window.__SB_BOOTSTRAP_VERSION = String(__rawV);
  if (!__usableAppVersion(window.__SB_BOOT_V)) {
    window.__SB_BOOT_V = String(__rawV);
  }
  window.__SB_BUILD_ID = String(__rawV) + "+entry";
  window.__SB_RELEASE_CHANNEL = "production";
  window.__SB_TRACE_ENTRY = "entry-" + String(__rawV);
  try {
    sessionStorage.removeItem("sb_offline_sw_claim_reload");
  } catch {
    /* ignore */
  }
}
const __v = encodeURIComponent(String(__rawV));
await Promise.all([
  import(`../pwa/force-fullscreen.js?v=${__v}`),
  import(`../pwa/register-sw.js?v=${__v}`),
  import(`../pwa/faux-lockscreen.js?v=${__v}`),
  import(`../auth/auth-gate.js?v=${__v}`),
]);
void import(`../pwa/pack-downloader.js?v=${__v}`).catch(console.warn);
