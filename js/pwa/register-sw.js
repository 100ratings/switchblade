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
      ", redirected " +
      (response.redirected ? "yes" : "no") +
      ", content-type " +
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
        "fetch failed: " + (e && e.message ? String(e.message) : String(e)),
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
  updateBtn.innerText = "CHECK FOR UPDATE";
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
    btn.innerText = "UP TO DATE";
    btn.style.background = "#27ae60";
  } else {
    btn.innerText = "CHECK FAILED — RELOAD";
    btn.style.background = "#e74c3c";
    btn.onclick = () => window.location.reload();
    isCheckingForUpdate = false;
    return;
  }
  updateCheckTimeout = setTimeout(() => {
    btn.innerText = "CHECK FOR UPDATE";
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
  btn.innerText = "TAP TO RELOAD";
  btn.style.background = "#f39c12";
  btn.onclick = () => window.location.reload();
  isCheckingForUpdate = false;
  updateCheckTimeout = setTimeout(() => {
    btn.innerText = "CHECK FOR UPDATE";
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
      "Repair needs internet — it clears and reinstalls offline files. Connect online first, or tap Try again.";
    if (err) {
      err.hidden = false;
      err.textContent = offlineMsg;
    }
    if (authRepairBtn) {
      authRepairBtn.disabled = false;
      authRepairBtn.textContent = "Repair update";
    }
    return;
  }
  const reason =
    options && typeof options.reason === "string" ? options.reason : "manual";
  const btn = document.getElementById("repair-install-btn");
  const authRepairBtn = document.getElementById("auth-boot-repair-btn");
  const repairingLabel = "REPAIRING…";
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
              updateBtn.innerText = "UPDATING...";
              updateBtn.style.background = "#3498db";
            } else {
              updateBtn.innerText = "DOWNLOADING...";
              updateBtn.style.background = "#3498db";
            }
            setUpdateDownloadHintVisible(true);
            updateBtn.style.display = "block";
          }

          if (installWatchdogId) clearTimeout(installWatchdogId);
          installWatchdogId = setTimeout(() => {
            installWatchdogId = null;
            let b = document.getElementById("update-app-btn");
            if (b && b.innerText === "DOWNLOADING...") {
              b.innerText = "STUCK? RELOAD APP";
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
                  updateBtn.innerText = "TAP TO RESTART";
                  updateBtn.style.background = "#27ae60";
                  updateBtn.onclick = () => {
                    postSkipWaiting(newWorker);
                  };
                }
              } else {
                if (updateBtn) {
                  updateBtn.innerText = "UPDATE READY";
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
                  btn.innerText = "UP TO DATE";
                  btn.style.background = "#27ae60";
                  setTimeout(resetUpdateButtonAfterDelay, 2000);
                } else {
                  btn.innerText = "CHECK FOR UPDATE";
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
          "A new version is active. Reload when you are ready, or continue and reload later.",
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
    registerError: "Service workers not supported in this browser.",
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
async function checkForUpdate() {
  const btn = document.getElementById("update-app-btn");
  if (!btn) return;

  if (isCheckingForUpdate) return;
  isCheckingForUpdate = true;

  if (updateCheckTimeout) {
    clearTimeout(updateCheckTimeout);
    updateCheckTimeout = null;
  }
  clearUpdateCheckFailSafe();
  const myGen = ++checkForUpdateGeneration;

  const setBtn = (text, bg) => {
    if (myGen !== checkForUpdateGeneration) return;
    btn.innerText = text;
    btn.style.background = bg;
  };

  // Hard fail-safe: if anything below stalls for 90s, reset the button so the
  // user can try again instead of staring at a dead "DOWNLOADING…" forever.
  updateCheckFailSafeTimer = setTimeout(() => {
    updateCheckFailSafeTimer = null;
    if (myGen !== checkForUpdateGeneration) return;
    isCheckingForUpdate = false;
    setUpdateDownloadHintVisible(false);
    setBtn("UPDATE TIMED OUT — TAP TO RETRY", "#e74c3c");
    btn.onclick = checkForUpdate;
  }, 90000);

  try {
    // ─── STEP 1: confirm we're online and read the server's version ───────
    setBtn("CONNECTING TO SERVER…", "#3498db");

    if (!navigator.onLine) {
      isCheckingForUpdate = false;
      clearUpdateCheckFailSafe();
      setBtn("OFFLINE — CONNECT AND RETRY", "#e74c3c");
      btn.onclick = checkForUpdate;
      setTimeout(resetUpdateButtonAfterDelay, 4000);
      return;
    }

    let serverVersion = null;
    try {
      const r = await fetch("./manifest.json?t=" + Date.now(), {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (r.ok) {
        const j = await r.json();
        serverVersion = j && j.version ? String(j.version) : null;
      }
    } catch {
      /* network error — handled below */
    }

    if (myGen !== checkForUpdateGeneration) return;

    if (!serverVersion) {
      isCheckingForUpdate = false;
      clearUpdateCheckFailSafe();
      setBtn("SERVER UNREACHABLE — RETRY", "#e74c3c");
      btn.onclick = checkForUpdate;
      setTimeout(resetUpdateButtonAfterDelay, 4000);
      return;
    }

    const currentVersion = getRuntimeAppVersion();

    console.log(
      "[Switchblade] update check — server:",
      serverVersion,
      "phone:",
      currentVersion,
    );

    // ─── STEP 2: already up to date? ──────────────────────────────────────
    if (serverVersion === currentVersion) {
      isCheckingForUpdate = false;
      clearUpdateCheckFailSafe();
      setBtn(`UP TO DATE (v${currentVersion})`, "#27ae60");
      setTimeout(resetUpdateButtonAfterDelay, 2500);
      return;
    }

    // ─── STEP 3: download the new version ─────────────────────────────────
    setBtn(`DOWNLOADING v${serverVersion}…`, "#3498db");
    setUpdateDownloadHintVisible(true);

    if (!("serviceWorker" in navigator)) {
      // No SW path — just hard-reload to fetch fresh resources.
      setBtn("RESTARTING…", "#27ae60");
      setTimeout(() => window.location.reload(), 600);
      return;
    }

    let reg = null;
    try {
      reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, rej) =>
          setTimeout(() => rej(new Error("sw not ready")), 15000),
        ),
      ]);
    } catch {
      // No active registration — register fresh and reload.
      try {
        await navigator.serviceWorker.register(getVersionedSwUrl(), {
          updateViaCache: "none",
        });
      } catch (e) {
        console.warn("[Switchblade] register failed:", e);
      }
      if (myGen !== checkForUpdateGeneration) return;
      setBtn("RESTARTING…", "#27ae60");
      setTimeout(() => window.location.reload(), 800);
      return;
    }

    if (myGen !== checkForUpdateGeneration) return;

    // Trigger the browser's update check. This re-fetches sw.js with the
    // updateViaCache:"none" registration and installs a new SW if its bytes
    // differ from the running one.
    try {
      await Promise.race([
        reg.update(),
        new Promise((_, rej) =>
          setTimeout(() => rej(new Error("update timeout")), 60000),
        ),
      ]);
    } catch (e) {
      console.warn("[Switchblade] reg.update() problem:", e);
    }

    if (myGen !== checkForUpdateGeneration) return;

    // Wait for a worker to reach "installed" state. This can already be the
    // case if a background update happened earlier this session.
    const installed = reg.waiting || (await waitForInstalledWorker(reg, 60000));

    if (myGen !== checkForUpdateGeneration) return;

    // ─── STEP 4: activate + reload ────────────────────────────────────────
    setBtn("RESTARTING…", "#27ae60");
    setUpdateDownloadHintVisible(false);

    // Clear the auto-reload one-shot guard so the controllerchange listener
    // will reload us when the new SW takes control.
    try {
      sessionStorage.removeItem("sb-sw-autoreload-done");
      sessionStorage.setItem("sb_post_update_repopulate", "1");
    } catch {
      /* ignore */
    }

    // Force entitled packs (incl. core-elements / tilt-nav) to re-download after version bump.
    try {
      localStorage.removeItem("fp_pack_cache_state");
    } catch {
      /* ignore */
    }

    if (installed) {
      pendingReloadNudgeAfterSkipWaiting = true;
      try {
        installed.postMessage("SKIP_WAITING");
      } catch (e) {
        console.warn("[Switchblade] postMessage failed:", e);
      }
    }

    // Belt-and-braces: even if controllerchange never fires (some Android
    // builds skip it after register/unregister), force-reload after a short
    // window. Versioned files mean a clean reload picks up everything new.
    isCheckingForUpdate = false;
    clearUpdateCheckFailSafe();
    setTimeout(() => {
      if (myGen !== checkForUpdateGeneration) return;
      window.location.reload();
    }, 3500);
  } catch (err) {
    console.error("[Switchblade] checkForUpdate threw:", err);
    if (myGen !== checkForUpdateGeneration) return;
    isCheckingForUpdate = false;
    clearUpdateCheckFailSafe();
    setUpdateDownloadHintVisible(false);
    setBtn("UPDATE FAILED — TAP TO RETRY", "#e74c3c");
    btn.onclick = checkForUpdate;
  }
}

window.checkForUpdate = checkForUpdate;
