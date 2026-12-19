/**
 * @file register-sw.js
 * @purpose Service worker registration, update UI, and checkForUpdate() for settings.
 * @depends None (reads sw.js at runtime).
 * @sideEffects window.load listeners, navigator.serviceWorker, window.checkForUpdate.
 */

let newWorker = null;
let isCheckingForUpdate = false;
let updateCheckTimeout = null;
let installWatchdogId = null;
/** Monotonic id so a timed-out check cannot be confused with a later one. */
let checkForUpdateGeneration = 0;
let updateCheckFailSafeTimer = null;

function ensureSwDiag() {
  if (typeof window === "undefined") return {};
  if (!window.__SB_SW_DIAG || typeof window.__SB_SW_DIAG !== "object") {
    window.__SB_SW_DIAG = {};
  }
  return window.__SB_SW_DIAG;
}

function setSwDiag(patch) {
  if (typeof window === "undefined") return;
  const d = ensureSwDiag();
  Object.assign(d, patch || {});
}

/** Same URL the browser uses for registration — avoids wrong ./ resolution on some mobile clients. */
function getServiceWorkerScriptUrl() {
  try {
    return new URL("./sw.js", document.baseURI || window.location.href).href;
  } catch {
    return new URL("./sw.js", window.location.href).href;
  }
}

function isUsableAppVersion(v) {
  const s = String(v || "").trim();
  return !!s && s !== "dev";
}

function getRuntimeAppVersion() {
  if (typeof window !== "undefined") {
    if (isUsableAppVersion(window.__SB_BOOT_V)) {
      return String(window.__SB_BOOT_V);
    }
    if (isUsableAppVersion(window.__SB_APP_VERSION)) {
      return String(window.__SB_APP_VERSION);
    }
    if (isUsableAppVersion(window.__SB_BOOTSTRAP_VERSION)) {
      return String(window.__SB_BOOTSTRAP_VERSION);
    }
  }
  try {
    const cssLink = document.querySelector(
      'link[rel="stylesheet"][href*="styles.css"]',
    );
    if (cssLink) {
      const href = cssLink.getAttribute("href") || "";
      const qIndex = href.indexOf("?");
      if (qIndex >= 0) {
        const v = new URLSearchParams(href.slice(qIndex + 1)).get("v");
        if (isUsableAppVersion(v)) return String(v);
      }
    }
  } catch {
    /* ignore */
  }
  return "dev";
}

function getVersionedSwUrl() {
  return (
    getServiceWorkerScriptUrl() +
    "?v=" +
    encodeURIComponent(getRuntimeAppVersion() || "dev")
  );
}

async function probeSwScriptFetch() {
  const swUrl = getServiceWorkerScriptUrl();
  try {
    const response = await fetch(swUrl + "?_diag=" + Date.now(), {
      cache: "no-store",
      credentials: "same-origin",
      redirect: "follow",
    });
    const ct = response.headers.get("content-type") || "(none)";
    const summary =
      "status " +
      response.status +
      ", redirecionado " +
      (response.redirected ? "yes" : "no") +
      ", tipo de conteúdo " +
      ct +
      ", final " +
      response.url;
    setSwDiag({
      scriptFetchSummary: summary,
      scriptFetchStatus: response.status,
      scriptFetchContentType: ct,
      scriptFetchFinalUrl: response.url,
      scriptFetchRedirected: !!response.redirected,
    });
  } catch (e) {
    setSwDiag({
      scriptFetchSummary:
        "falha no download " + (e && e.message ? String(e.message) : String(e)),
    });
  }
}

function clearUpdateCheckFailSafe() {
  if (updateCheckFailSafeTimer != null) {
    clearTimeout(updateCheckFailSafeTimer);
    updateCheckFailSafeTimer = null;
  }
}

/** True only immediately before posting SKIP_WAITING — used to show reload nudge on controllerchange. */
let pendingReloadNudgeAfterSkipWaiting = false;

function setUpdateDownloadHintVisible(visible) {
  const el = document.getElementById("sb-update-download-hint");
  if (el) el.hidden = !visible;
}

function showSwReloadNudge(message) {
  const wrap = document.getElementById("sb-sw-nudge");
  const msg = document.getElementById("sb-sw-nudge-msg");
  const reloadBtn = document.getElementById("sb-sw-nudge-reload");
  const dismissBtn = document.getElementById("sb-sw-nudge-dismiss");
  if (!wrap || !msg || !reloadBtn) return;
  msg.textContent = message;
  wrap.hidden = false;
  reloadBtn.onclick = () => window.location.reload();
  if (dismissBtn) {
    dismissBtn.onclick = () => {
      wrap.hidden = true;
    };
  }
}

function postSkipWaiting(worker) {
  pendingReloadNudgeAfterSkipWaiting = true;
  worker.postMessage("SKIP_WAITING");
}

function resetUpdateButtonAfterDelay() {
  let updateBtn = document.getElementById("update-app-btn");
  if (!updateBtn) return;
  updateBtn.innerText = "VERIFICAR ATUALIZAÇÕES";
  updateBtn.style.background = "#e67e22";
  updateBtn.onclick = checkForUpdate;
  isCheckingForUpdate = false;
  setUpdateDownloadHintVisible(false);
}

function finishCheckForUpdate(btn, ok) {
  clearUpdateCheckFailSafe();
  setUpdateDownloadHintVisible(false);
  if (updateCheckTimeout) clearTimeout(updateCheckTimeout);
  if (!btn) return;
  if (ok) {
    btn.innerText = "ATUALIZADO";
    btn.style.background = "#27ae60";
  } else {
    btn.innerText = "FALHA NA VERIFICAÇÃO, RECARREGUE";
    btn.style.background = "#e74c3c";
    btn.onclick = () => window.location.reload();
    isCheckingForUpdate = false;
    return;
  }
  updateCheckTimeout = setTimeout(() => {
    btn.innerText = "VERIFICAR ATUALIZAÇÕES";
    btn.style.background = "#e67e22";
    btn.onclick = checkForUpdate;
    isCheckingForUpdate = false;
  }, 2000);
}

/** Worker could not report VERSION (message API flaky on some iOS builds) — offer hard reload. */
function finishCheckForUpdateWorkerSilent(btn) {
  clearUpdateCheckFailSafe();
  setUpdateDownloadHintVisible(false);
  if (updateCheckTimeout) clearTimeout(updateCheckTimeout);
  if (!btn) return;
  btn.innerText = "TOQUE PARA RECARREGAR";
  btn.style.background = "#f39c12";
  btn.onclick = () => window.location.reload();
  isCheckingForUpdate = false;
  updateCheckTimeout = setTimeout(() => {
    btn.innerText = "VERIFICAR ATUALIZAÇÕES";
    btn.style.background = "#e67e22";
    btn.onclick = checkForUpdate;
  }, 6000);
}

/** Ask a worker for version info; always resolves (null on timeout/error). */
function getInfoFromActiveWorker(activeWorker, ms) {
  return new Promise((resolve) => {
    if (!activeWorker) {
      resolve(null);
      return;
    }
    const t = setTimeout(() => resolve(null), ms);
    const messageChannel = new MessageChannel();
    messageChannel.port1.onmessage = (event) => {
      clearTimeout(t);
      const version =
        event.data && event.data.version ? String(event.data.version) : "";
      const buildId =
        event.data && event.data.buildId ? String(event.data.buildId) : "";
      if (!version) {
        resolve(null);
        return;
      }
      resolve({ version, buildId });
    };
    try {
      activeWorker.postMessage({ type: "GET_VERSION" }, [messageChannel.port2]);
    } catch {
      clearTimeout(t);
      resolve(null);
    }
  });
}

/**
 * Version running now (may differ from reg.active on iOS — try controller too).
 * @param {ServiceWorkerRegistration} reg
 */
async function getCurrentSwVersion(reg) {
  const seen = new Set();
  const candidates = [];
  if (reg && reg.active) {
    candidates.push(reg.active);
    seen.add(reg.active);
  }
  if (navigator.serviceWorker.controller && !seen.has(navigator.serviceWorker.controller)) {
    candidates.push(navigator.serviceWorker.controller);
  }
  if (candidates.length === 0) return null;
  const ms = 7500;
  const infos = await Promise.all(
    candidates.map((w) => getInfoFromActiveWorker(w, ms)),
  );
  for (const info of infos) {
    if (info && info.version) return info.version;
  }
  return null;
}

async function getCurrentSwBuildId(reg) {
  const seen = new Set();
  const candidates = [];
  if (reg && reg.active) {
    candidates.push(reg.active);
    seen.add(reg.active);
  }
  if (
    navigator.serviceWorker.controller &&
    !seen.has(navigator.serviceWorker.controller)
  ) {
    candidates.push(navigator.serviceWorker.controller);
  }
  if (candidates.length === 0) return null;
  const ms = 7500;
  const infos = await Promise.all(
    candidates.map((w) => getInfoFromActiveWorker(w, ms)),
  );
  for (const info of infos) {
    if (info && info.buildId) return info.buildId;
  }
  return null;
}

function withTimeout(promise, ms, fallback) {
  return Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

/** registration with active worker; longer wait on slow phones. */
async function getControlledRegistration() {
  const raced = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((resolve) => setTimeout(() => resolve(null), 20000)),
  ]);
  if (raced && raced.active) return raced;
  const all = await withTimeout(navigator.serviceWorker.getRegistrations(), 10000, []);
  for (const r of all) {
    if (r.active) return r;
  }
  if (all[0]) return all[0];
  await new Promise((r) => setTimeout(r, 400));
  const raced2 = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((resolve) => setTimeout(() => resolve(null), 8000)),
  ]);
  return raced2 || null;
}

function raceWithTimeout(promise, ms, fallback) {
  return Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

/** Single attempt: fetch sw.js body from network; null on failure or slow read. */
async function fetchSwSourceOnce() {
  const url = getServiceWorkerScriptUrl() + "?t=" + Date.now();
  const ac = new AbortController();
  const kill = setTimeout(() => ac.abort(), 24000);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      credentials: "same-origin",
      signal: ac.signal,
    });
    if (!response.ok) {
      console.warn("[Switchblade] fetch sw.js HTTP", response.status, url);
      return null;
    }
    const text = await withTimeout(response.text(), 16000, null);
    return text;
  } catch (e) {
    console.warn("[Switchblade] fetch sw.js failed:", e && e.message ? e.message : e);
    return null;
  } finally {
    clearTimeout(kill);
  }
}

/** Retries help flaky mobile / captive-portal / brief radio drops. */
async function fetchSwSourceFromNetwork() {
  let text = await fetchSwSourceOnce();
  if (text != null) return text;
  await new Promise((r) => setTimeout(r, 400));
  return fetchSwSourceOnce();
}

function bindUpdateAppButton() {
  const btn = document.getElementById("update-app-btn");
  if (!btn || btn.dataset.updateCheckBound === "1") return;
  btn.dataset.updateCheckBound = "1";
  btn.style.display = "block";
  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    checkForUpdate();
  });
}

async function clearAllServiceWorkersAndCaches() {
  if ("serviceWorker" in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      (Array.isArray(regs) ? regs : []).map((r) =>
        r.unregister().catch(() => false),
      ),
    );
  }
  if (typeof caches !== "undefined" && caches.keys) {
    const names = await caches.keys();
    await Promise.all(names.map((n) => caches.delete(n).catch(() => false)));
  }
}

/** iOS/Safari can hang on getRegistrations(); never block repair longer than this. */
function clearAllServiceWorkersAndCachesWithTimeout(timeoutMs = 4500) {
  return Promise.race([
    clearAllServiceWorkersAndCaches().catch(() => false),
    new Promise((resolve) => setTimeout(() => resolve(false), timeoutMs)),
  ]);
}

async function repairInstallation(options = {}) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    const authRepairBtn = document.getElementById("auth-boot-repair-btn");
    const err = document.getElementById("auth-access-error");
    const offlineMsg =
      "O reparo apaga e reinstala os arquivos offline, conecte-se à internet e tente novamente";
    if (err) {
      err.hidden = false;
      err.textContent = offlineMsg;
    }
    if (authRepairBtn) {
      authRepairBtn.disabled = false;
      authRepairBtn.textContent = "Reparar atualização";
    }
    return;
  }
  const reason =
    options && typeof options.reason === "string" ? options.reason : "manual";
  const btn = document.getElementById("repair-install-btn");
  const authRepairBtn = document.getElementById("auth-boot-repair-btn");
  const repairingLabel = "REPARANDO…";
  try {
    if (btn) {
      btn.disabled = true;
      btn.textContent = repairingLabel;
    }
    if (authRepairBtn) {
      authRepairBtn.disabled = true;
      authRepairBtn.textContent = repairingLabel;
    }
    await clearAllServiceWorkersAndCachesWithTimeout(4500);
  } catch (e) {
    console.warn("[Switchblade] repair flow encountered errors:", e);
  }
  try {
    sessionStorage.removeItem("sb-sw-autoreload-done");
    sessionStorage.setItem("sb-install-repair-reason", reason);
    sessionStorage.setItem("sb_repair_boot", "1");
  } catch {
    /* ignore */
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("_hard_refresh", String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

function bindRepairInstallButton() {
  const btn = document.getElementById("repair-install-btn");
  if (!btn || btn.dataset.repairBound === "1") return;
  btn.dataset.repairBound = "1";
  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    repairInstallation({ reason: "settings-manual" });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bindUpdateAppButton);
  document.addEventListener("DOMContentLoaded", bindRepairInstallButton);
} else {
  bindUpdateAppButton();
  bindRepairInstallButton();
}

window.repairSwitchbladeInstall = repairInstallation;

// Critical: pin registration to the app version so mobile Safari/Chrome can't "sometimes"
// serve an older HTTP-cached sw.js (which then serves older HTML/CSS/JS from its cache).
if ("serviceWorker" in navigator) {
  const registerServiceWorkerNow = () => {
    setSwDiag({
      attempted: true,
      registerError: "",
      hasController: !!navigator.serviceWorker.controller,
      registrationState: "registering",
    });
    void probeSwScriptFetch();
    const swUrl = getVersionedSwUrl();
    navigator.serviceWorker
      .register(swUrl, { updateViaCache: "none" })
      .then((reg) => {
        console.log("[Switchblade] SW registered:", swUrl);
        setSwDiag({
          scope: reg && reg.scope ? String(reg.scope) : "",
          registrationState: reg.waiting
            ? "waiting"
            : reg.installing
              ? "installing"
              : reg.active
                ? "active"
                : "registered",
          hasController: !!navigator.serviceWorker.controller,
        });
        getCurrentSwVersion(reg).then((v) => {
          if (v) window.__SB_SW_VERSION = v;
        });
        getCurrentSwBuildId(reg).then((b) => {
          if (b) window.__SB_SW_BUILD_ID = b;
        });

        reg.addEventListener("updatefound", () => {
          newWorker = reg.installing;
          setSwDiag({
            registrationState: "updatefound" + (newWorker && newWorker.state ? ":" + newWorker.state : ""),
          });
          let updateBtn = document.getElementById("update-app-btn");
          if (updateBtn) {
            if (isCheckingForUpdate) {
              updateBtn.innerText = "ATUALIZANDO...";
              updateBtn.style.background = "#3498db";
            } else {
              updateBtn.innerText = "BAIXANDO...";
              updateBtn.style.background = "#3498db";
            }
            setUpdateDownloadHintVisible(true);
            updateBtn.style.display = "block";
          }

          if (installWatchdogId) clearTimeout(installWatchdogId);
          installWatchdogId = setTimeout(() => {
            installWatchdogId = null;
            let b = document.getElementById("update-app-btn");
            if (b && b.innerText === "BAIXANDO...") {
              b.innerText = "TRAVOU? RECARREGUE O APP";
              b.style.background = "#e74c3c";
              b.onclick = () => window.location.reload();
            }
          }, 120000);

          newWorker.addEventListener("statechange", () => {
            setSwDiag({
              registrationState: "updatefound:" + newWorker.state,
            });
            if (installWatchdogId) {
              clearTimeout(installWatchdogId);
              installWatchdogId = null;
            }
            if (newWorker.state === "installed") {
              if (navigator.serviceWorker.controller) {
                if (updateBtn) {
                  updateBtn.innerText = "TOQUE PARA REINICIAR";
                  updateBtn.style.background = "#27ae60";
                  updateBtn.onclick = () => {
                    postSkipWaiting(newWorker);
                  };
                }
              } else {
                if (updateBtn) {
                  updateBtn.innerText = "ATUALIZAÇÃO PRONTA";
                  updateBtn.style.background = "#27ae60";
                  updateBtn.onclick = () => {
                    window.location.reload();
                  };
                }
              }
            } else if (newWorker.state === "redundant") {
              setUpdateDownloadHintVisible(false);
              let btn = document.getElementById("update-app-btn");
              if (btn) {
                if (isCheckingForUpdate) {
                  btn.innerText = "ATUALIZADO";
                  btn.style.background = "#27ae60";
                  setTimeout(resetUpdateButtonAfterDelay, 2000);
                } else {
                  btn.innerText = "VERIFICAR ATUALIZAÇÕES";
                  btn.style.background = "#e67e22";
                  btn.onclick = checkForUpdate;
                }
              }
            }
          });
        });
      })
      .catch((err) => {
        const msg = err && err.message ? String(err.message) : String(err);
        setSwDiag({
          registerError: msg,
          registrationState: "register-failed",
          hasController: !!navigator.serviceWorker.controller,
        });
        console.warn("[Switchblade] SW register failed:", err);
      });

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      setSwDiag({
        hasController: !!navigator.serviceWorker.controller,
        registrationState: navigator.serviceWorker.controller
          ? "controllerchange:controlled"
          : "controllerchange:none",
      });
      getCurrentSwVersion(
        navigator.serviceWorker.controller
          ? { active: navigator.serviceWorker.controller }
          : null,
      ).then((v) => {
        if (v) window.__SB_SW_VERSION = v;
      });
      getCurrentSwBuildId(
        navigator.serviceWorker.controller
          ? { active: navigator.serviceWorker.controller }
          : null,
      ).then((b) => {
        if (b) window.__SB_SW_BUILD_ID = b;
      });
      if (pendingReloadNudgeAfterSkipWaiting) {
        pendingReloadNudgeAfterSkipWaiting = false;
        // Auto-reload immediately. The user explicitly tapped "TAP TO RESTART"
        // (which is what set pendingReloadNudgeAfterSkipWaiting), so they're
        // already opted in. Showing a second "Reload now" banner just adds a
        // step that's easy to miss and leaves the page on stale cached HTML.
        // Guard against pathological reload loops with a single-shot session flag.
        try {
          if (sessionStorage.getItem("sb-sw-autoreload-done") !== "1") {
            sessionStorage.setItem("sb-sw-autoreload-done", "1");
            window.location.reload();
            return;
          }
        } catch {
          /* ignore storage failures and fall through to manual nudge */
        }
        showSwReloadNudge(
          "A nova versão já está ativa, recarregue agora ou quando terminar",
        );
      }
    });
  };
  // IMPORTANT: in some installed-app/browser contexts this module can execute after
  // the load event has already fired. Waiting only on "load" would skip registration
  // entirely, leaving service worker diagnostics blank and offline readiness false.
  if (document.readyState === "complete") {
    registerServiceWorkerNow();
  } else {
    window.addEventListener("load", registerServiceWorkerNow, { once: true });
  }
} else {
  setSwDiag({
    attempted: false,
    registerError: "Este navegador não aceita service workers",
    hasController: false,
    registrationState: "unsupported",
  });
}

/**
 * Wait for the registration to produce a worker in the "installed" state, or null
 * if the timeout fires first / the worker becomes redundant. Used after reg.update()
 * to know when the new SW is actually ready to be activated.
 */
function waitForInstalledWorker(reg, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const settle = (w) => {
      if (done) return;
      done = true;
      resolve(w);
    };
    const timer = setTimeout(() => settle(null), timeoutMs);

    const watch = (worker) => {
      if (!worker) return;
      if (worker.state === "installed") {
        clearTimeout(timer);
        settle(worker);
        return;
      }
      if (worker.state === "redundant") {
        clearTimeout(timer);
        settle(null);
        return;
      }
      worker.addEventListener("statechange", () => {
        if (done) return;
        if (worker.state === "installed") {
          clearTimeout(timer);
          settle(worker);
        } else if (worker.state === "redundant") {
          clearTimeout(timer);
          settle(null);
        }
      });
    };

    if (reg.waiting && reg.waiting.state === "installed") {
      clearTimeout(timer);
      settle(reg.waiting);
      return;
    }
    if (reg.installing) watch(reg.installing);
    reg.addEventListener("updatefound", () => {
      if (done) return;
      watch(reg.installing);
    });
  });
}

/**
 * One-tap update: connect to server, compare versions, download new SW if any,
 * activate it, reload the page. Single button, single tap, single outcome.
 *
 * Status messages on the button reflect the current step so the user always knows
 * what's happening. The button never "looks busy" without doing something useful.
 */
let remoteRelease = null;
let releaseReloading = false;
function compareRelease(a,b) {
  const x=a.split(".").map(Number), y=b.split(".").map(Number);
  for(let i=0;i<3;i++) if(x[i]!==y[i]) return x[i]-y[i];
  return 0;
}
function applyRelease() {
  if(releaseReloading || !remoteRelease) return;
  releaseReloading=true;
  const url=new URL("./index.html",location.href);
  url.searchParams.set("v",remoteRelease);
  url.searchParams.set("t",String(Date.now()));
  location.replace(url.href);
}
async function checkForUpdate(autoApply=false) {
  if(isCheckingForUpdate || releaseReloading) return;
  isCheckingForUpdate=true;
  const btn=document.getElementById("update-app-btn");
  const status=(label,color)=>{if(btn){btn.textContent=label;btn.style.background=color;}};
  status("VERIFICANDO…","#3498db");
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),5000);
  try {
    const response=await fetch("./version.json?check="+Date.now(),{cache:"no-store",signal:controller.signal});
    if(!response.ok) throw Error("HTTP "+response.status);
    const data=await response.json();
    const current=getRuntimeAppVersion();
    if(!/^\d+\.\d+\.\d+$/.test(data.version)||!/^\d+\.\d+\.\d+$/.test(current)) throw Error("Versão inválida");
    remoteRelease=compareRelease(data.version,current)>0?data.version:null;
    if(remoteRelease){
      status("ATUALIZAÇÃO DISPONÍVEL (v"+remoteRelease+")","#27ae60");
      if(autoApply===true && new URL(location.href).searchParams.get("v")!==remoteRelease) applyRelease();
    }else status("ATUALIZADO (v"+current+")","#27ae60");
  }catch{
    remoteRelease=null;
    status("FALHA, TOQUE PARA TENTAR DE NOVO","#e74c3c");
  }finally{clearTimeout(timer);isCheckingForUpdate=false;}
}
window.checkForUpdate=checkForUpdate;
function bindReleaseControls(){
 const btn=document.getElementById("update-app-btn");
 if(!btn)return;
 const fresh=btn.cloneNode(true);
 btn.replaceWith(fresh);
 fresh.addEventListener("click",()=>remoteRelease?applyRelease():checkForUpdate(false));
 void checkForUpdate(true);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bindReleaseControls,{once:true});
else bindReleaseControls();
