/**
 * @file auth-gate.js
 * @purpose Start the self-hosted app directly; no access key, license, or network validation.
 */

const ALL_ACCESS_ENTITLEMENTS = Object.freeze([
  "app-core", "primer", "core-elements", "core-elements-assets",
  "booktest", "weddings", "daws", "watson", "mike", "demian",
  "mnemojic", "jngl", "fish", "minecraft", "cars", "sports", "movies",
  "voxel", "fmp", "tilt", "memdeck_mnemonica", "memdeck_aronson",
  "memdeck_identity", "memdeck_si_stebbins", "memdeck_redford",
  "memdeck_breakthrough", "memdeck_8kings", "memdeck_user",
]);

const version = (() => {
  try {
    const fromUrl = new URL(import.meta.url).searchParams.get("v");
    if (fromUrl && fromUrl !== "dev") return String(fromUrl);
  } catch { /* ignore */ }
  return String(window.__SB_BOOT_V || window.__SB_APP_VERSION || "4.2.447");
})();

window.__SB_TRACE_AUTH_GATE = "self-hosted-unlocked";
window.getSwitchbladeLicenseEntitlements = () => ALL_ACCESS_ENTITLEMENTS.slice();
// `legacy` is the app's existing full-access tier; it also enables offline pack caching.
window.getSwitchbladeLicenseTier = () => "legacy";
window.logoutPWA = () => window.location.reload();

// Remove any old magic-link key from the address bar/history on this copy.
try {
  const clean = new URL(window.location.href);
  for (const key of ["access", "unlock", "code"]) clean.searchParams.delete(key);
  if (clean.href !== window.location.href) window.history.replaceState({}, document.title, clean.toString());
} catch { /* ignore */ }

async function startUnlockedApp() {
  const overlay = document.getElementById("auth-overlay");
  const loading = document.getElementById("auth-boot-loading");
  const error = document.getElementById("auth-access-error");
  const actions = document.getElementById("auth-boot-actions");
  try {
    const loader = await import(`../bootstrap/app-main-loader.js?v=${encodeURIComponent(version)}`);
    if (!loader || typeof loader.ensureAppMainLoaded !== "function") {
      throw new Error("Carregador do app indisponível");
    }
    await loader.ensureAppMainLoaded();
    const main = document.getElementById("main-app-content");
    if (main) main.classList.add("authorized");
    if (loading) loading.hidden = true;
    if (overlay) overlay.classList.add("hidden");
    window.dispatchEvent(new CustomEvent("switchblade-auth-refresh"));
  } catch (err) {
    if (overlay) {
      overlay.classList.remove("hidden");
      overlay.classList.remove("auth-overlay--booting");
    }
    if (loading) loading.hidden = true;
    if (error) {
      error.hidden = false;
      error.textContent = `Não foi possível abrir o Switchblade (${err && err.message ? err.message : String(err)}). Confira a conexão ou toque em Tentar novamente`;
    }
    if (actions) actions.hidden = false;
    console.error("[Switchblade] self-hosted app boot failed", err);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startUnlockedApp, { once: true });
} else {
  void startUnlockedApp();
}
