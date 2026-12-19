/**

 * @file voxel-pack.js
 * @purpose Offline voxel-speech pack: cache checks and SW precache requests.

 */



import { STORAGE_KEYS } from "../persistence/keys.js";

import {

  VOXEL_SPEECH_LOCALES,

  getVoxelSpeechLocale,

  getVoxelSpeechLocaleConfig,

  normalizeVoxelSpeechLocale,

} from "./voxel-locale.js";



export const VOXEL_SPEECH_PACK_ID = "voxel";

/** Must exceed SW_PACK_FETCH_TIMEOUT_MS so client does not give up before SW finishes. */
export const VOXEL_SPEECH_PACK_PRECACHE_TIMEOUT_MS = 180000;



/** Shared runtime + wordlists (no locale-specific Vosk model). */

export const VOXEL_SPEECH_SHARED_URLS = [

    './vendor/vosk-browser/dist/vosk.js',
  './js/voxel/generated-voxel-locales.js',
  './js/voxel/generated-voxel-wordlists.js',
  './js/voxel/voxel-audio.js',
  './js/voxel/voxel-deps.js',
  './js/voxel/voxel-engine.js',
  './js/voxel/voxel-flat-themes.js',
  './js/voxel/voxel-grammar.js',
  './js/voxel/voxel-lazy.js',
  './js/voxel/voxel-lexicon.js',
  './js/voxel/voxel-locale.js',
  './js/voxel/voxel-match.js',
  './js/voxel/voxel-numbers-phrases-ar.js',
  './js/voxel/voxel-numbers-phrases-cn.js',
  './js/voxel/voxel-numbers-phrases-cs.js',
  './js/voxel/voxel-numbers-phrases-de.js',
  './js/voxel/voxel-numbers-phrases-es.js',
  './js/voxel/voxel-numbers-phrases-fr.js',
  './js/voxel/voxel-numbers-phrases-hi.js',
  './js/voxel/voxel-numbers-phrases-it.js',
  './js/voxel/voxel-numbers-phrases-ja.js',
  './js/voxel/voxel-numbers-phrases-nl.js',
  './js/voxel/voxel-numbers-phrases-pt.js',
  './js/voxel/voxel-numbers-phrases-sv.js',
  './js/voxel/voxel-numbers-phrases.js',
  './js/voxel/voxel-orientation.js',
  './js/voxel/voxel-pack.js',
  './js/voxel/voxel-prefs.js',
  './js/voxel/voxel-session.js',
  './js/voxel/voxel-theme-phrases.js',
  './js/voxel/voxel-version.js',
  './js/voxel/voxel-wordlist-source.js',
  './js/voxel/voxel-wordlist.js',

];



/** @deprecated Use VOXEL_SPEECH_SHARED_URLS + locale model pack. */

export const VOXEL_SPEECH_PACK_URLS = [

  ...VOXEL_SPEECH_SHARED_URLS,

  "./assets/vosk/vosk-model-small-en-us-0.15.tar.gz",

];



/**

 * @param {string} localeId

 */

export function getVoxelModelPackId(localeId) {

  return getVoxelSpeechLocaleConfig(localeId).modelPackId;

}



/**

 * @param {string} localeId

 */

export function getVoxelModelPackUrls(localeId) {

  return [getVoxelSpeechLocaleConfig(localeId).modelUrl];

}



function safeJsonParse(raw) {

  try {

    return JSON.parse(raw);

  } catch {

    return null;

  }

}



function getPackCacheState() {

  let raw = null;

  try {

    raw = localStorage.getItem(STORAGE_KEYS.PACK_CACHE_STATE);

  } catch {

    raw = null;

  }

  const parsed = raw ? safeJsonParse(raw) : null;

  return parsed && typeof parsed === "object" ? parsed : {};

}



function setPackCached(packId, version) {

  const state = getPackCacheState();

  state[String(packId)] = { version: String(version || ""), ts: Date.now() };

  try {

    localStorage.setItem(STORAGE_KEYS.PACK_CACHE_STATE, JSON.stringify(state));

  } catch {

    /* ignore */

  }

}



async function getSwVersion() {

  const v = typeof window !== "undefined" ? window.__SB_SW_VERSION : null;

  return v ? String(v) : null;

}



function absoluteUrl(relative) {

  return new URL(relative, window.location.href).href;

}



/**

 * @param {string} url

 */

async function probeAssetReachable(url) {

  try {

    const abs = absoluteUrl(url);

    const probeUrl =

      abs + (abs.includes("?") ? "&" : "?") + "_probe=" + Date.now();

    let res = await fetch(probeUrl, { method: "HEAD", cache: "no-store" });

    if (res.status === 405 || res.status === 501) {

      res = await fetch(probeUrl, { method: "GET", cache: "no-store" });

    }

    return { ok: res.ok, status: res.status };

  } catch {

    return { ok: false, status: 0 };

  }

}



/**

 * @param {string} localeId

 */

function modelMissingOnServerMessage(localeId) {

  const cfg = getVoxelSpeechLocaleConfig(localeId);

  const file = String(cfg.modelUrl || "").replace(/^\.\//, "");

  return (

    `The ${cfg.label} speech model is not on the server (missing ${file}). ` +

    "Upload that file from assets/vosk/ (~45 MB for Deutsch), then try again."

  );

}



/**

 * @param {string} localeId

 * @param {boolean} probeReachable

 */

function modelDownloadFailedMessage(localeId, probeReachable) {

  const cfg = getVoxelSpeechLocaleConfig(localeId);

  const size = cfg.sizeHint ? ` (~${cfg.sizeHint})` : "";

  if (probeReachable) {

    return (

      `Could not finish downloading the ${cfg.label} speech model${size}. ` +

      "Stay on Wi-Fi, keep this screen open, and tap download again — large models can take a few minutes."

    );

  }

  return (

    `Could not download the ${cfg.label} speech model${size}. ` +

    "Check your connection and try again from Functions → Voxel settings."

  );

}



/**

 * @param {string} url

 */

export async function isUrlCached(url) {

  if (!("caches" in window)) return false;

  try {

    const abs = absoluteUrl(url);

    const cachesList = await caches.keys();

    for (const name of cachesList) {

      const cache = await caches.open(name);

      // ignoreVary: server sends "Vary: User-Agent" on model tarballs; iOS/WebKit

      // honors Vary strictly, so a plain match() misses SW-stored responses.

      // ignoreSearch: SW also stores a ?v=<version> copy of the same asset.

      let hit = await cache.match(abs, { ignoreVary: true });

      if (!hit) {

        hit = await cache.match(abs, { ignoreSearch: true, ignoreVary: true });

      }

      if (hit && hit.ok) return true;

    }

  } catch {

    return false;

  }

  return false;

}



/**

 * @param {string} [localeId]

 */

export async function isVoxelSpeechModelCached(localeId) {

  const cfg = getVoxelSpeechLocaleConfig(localeId);

  return isUrlCached(cfg.modelUrl);

}



/**

 * @param {string} [localeId]

 */

export async function isVoxelSpeechSharedReady() {

  const voskOk = await isUrlCached("./vendor/vosk-browser/dist/vosk.js");

  const wordlistsOk = await isUrlCached("./js/voxel/generated-voxel-wordlists.js");

  return voskOk && wordlistsOk;

}



/**

 * True when shared runtime + locale model appear in cache.

 * @param {string} [localeId]

 */

export async function isVoxelSpeechPackReady(localeId) {

  const sharedOk = await isVoxelSpeechSharedReady();

  const modelOk = await isVoxelSpeechModelCached(localeId);

  return sharedOk && modelOk;

}



export function isVoxelSpeechPackMarkedCached(localeId) {

  const loc = normalizeVoxelSpeechLocale(localeId || getVoxelSpeechLocale());

  const rec = getPackCacheState()[getVoxelModelPackId(loc)];

  const swVersion = String(window.__SB_SW_VERSION || "");

  return !!(rec && rec.version && swVersion && rec.version === swVersion);

}



async function getController() {

  if (!("serviceWorker" in navigator)) return null;

  await Promise.race([

    navigator.serviceWorker.ready,

    new Promise((r) => setTimeout(r, 8000)),

  ]);

  return navigator.serviceWorker.controller || null;

}



/**

 * @param {string} packId

 * @returns {Promise<boolean>}

 */

export async function requestSpeechPackPrecache(packId) {

  const controller = await getController();

  if (!controller) return false;

  const id = String(packId || "");

  return new Promise((resolve) => {

    let settled = false;

    const settle = (ok) => {

      if (settled) return;

      settled = true;

      navigator.serviceWorker.removeEventListener("message", onMessage);

      clearTimeout(timer);

      resolve(!!ok);

    };

    const onMessage = (event) => {

      const data = event && event.data ? event.data : null;

      if (!data || data.type !== "PACK_DONE") return;

      if (String(data.packId || "") !== id) return;

      settle(!!data.ok);

    };

    const timer = setTimeout(() => settle(false), VOXEL_SPEECH_PACK_PRECACHE_TIMEOUT_MS);

    navigator.serviceWorker.addEventListener("message", onMessage);

    try {

      controller.postMessage({ type: "PRECACHE_PACK", packId: id });

    } catch {

      settle(false);

    }

  });

}



/** @deprecated Use requestSpeechPackPrecache */

export async function requestVoxelSpeechPrecache() {

  return requestSpeechPackPrecache(VOXEL_SPEECH_PACK_ID);

}



/**

 * @param {boolean} online

 * @param {string} [localeId]

 */

export async function ensureVoxelSpeechPackReady(online, localeId) {

  const loc = normalizeVoxelSpeechLocale(localeId || getVoxelSpeechLocale());

  if (await isVoxelSpeechPackReady(loc)) {

    return { ready: true, reason: "cached", locale: loc };

  }

  if (!online) {

    return {

      ready: false,

      reason: "offline",

      locale: loc,

      message:

        "Speech pack not on this device. Connect once with internet to download, then Voxel works offline.",

    };

  }



  const sharedOk = await isVoxelSpeechSharedReady();

  if (!sharedOk) {

    const okShared = await requestSpeechPackPrecache(VOXEL_SPEECH_PACK_ID);

    if (!okShared) {

      return {

        ready: false,

        reason: "download-failed",

        locale: loc,

        message:

          "Could not download Voxel runtime. Check connection and try again from Functions → Voxel settings.",

      };

    }

  }



  const modelPackId = getVoxelModelPackId(loc);

  const modelCfg = getVoxelSpeechLocaleConfig(loc);

  const modelOk = await isVoxelSpeechModelCached(loc);

  if (!modelOk) {

    const probe = await probeAssetReachable(modelCfg.modelUrl);

    if (!probe.ok && probe.status === 404) {

      return {

        ready: false,

        reason: "missing-on-server",

        locale: loc,

        message: modelMissingOnServerMessage(loc),

      };

    }

    const okModel = await requestSpeechPackPrecache(modelPackId);

    if (!okModel) {

      const afterProbe = probe.ok

        ? null

        : await probeAssetReachable(modelCfg.modelUrl);

      const missing =

        afterProbe && !afterProbe.ok && afterProbe.status === 404;

      return {

        ready: false,

        reason: missing ? "missing-on-server" : "download-failed",

        locale: loc,

        message: missing

          ? modelMissingOnServerMessage(loc)

          : modelDownloadFailedMessage(loc, !!(probe.ok || (afterProbe && afterProbe.ok))),

      };

    }

  }



  if (await isVoxelSpeechPackReady(loc)) {

    const v = (await getSwVersion()) || "unknown";

    setPackCached(modelPackId, v);

    setPackCached(VOXEL_SPEECH_PACK_ID, v);

    return { ready: true, reason: "downloaded", locale: loc };

  }



  return {

    ready: false,

    reason: "download-failed",

    locale: loc,

    message:

      "Could not finish downloading the speech pack. Stay on Wi-Fi, keep this screen open, and try again from Functions → Voxel settings.",

  };

}



/**

 * @param {string} localeId

 * @param {boolean} online

 */

export async function ensureVoxelLocaleModelReady(localeId, online = true) {

  return ensureVoxelSpeechPackReady(online, localeId);

}


