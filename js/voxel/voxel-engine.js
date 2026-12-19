/**
 * @file voxel-engine.js
 * @purpose Lazy-load self-hosted Vosk (WASM worker) and locale speech model from cache.
 */

import {
  getVoxelSpeechLocale,
  getVoxelSpeechLocaleConfig,
  normalizeVoxelSpeechLocale,
} from "./voxel-locale.js";

const VOSK_SCRIPT_URL = "./vendor/vosk-browser/dist/vosk.js";
export const VOXEL_TARGET_SAMPLE_RATE = 16000;

/** @deprecated Use getVoxelSpeechLocaleConfig().modelUrl */
export const VOXEL_MODEL_URL = "./assets/vosk/vosk-model-small-en-gb-0.15.tar.gz";

/** @type {Promise<any> | null} */
let _voskApiPromise = null;
/** @type {any} */
let _model = null;
/** @type {Promise<any> | null} */
let _modelPromise = null;
/** @type {string | null} */
let _loadedModelLocale = null;

/**
 * @returns {Promise<typeof import("vosk-browser")>}
 */
export function loadVoskApi() {
  if (typeof window !== "undefined" && window.Vosk) {
    return Promise.resolve(window.Vosk);
  }
  if (_voskApiPromise) return _voskApiPromise;
  _voskApiPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector("script[data-sb-vosk]");
    if (existing && window.Vosk) {
      resolve(window.Vosk);
      return;
    }
    const s = document.createElement("script");
    s.src = VOSK_SCRIPT_URL;
    s.async = true;
    s.dataset.sbVosk = "1";
    s.onload = () => {
      if (window.Vosk) resolve(window.Vosk);
      else reject(new Error("Vosk não encontrado após o carregamento"));
    };
    s.onerror = () => reject(new Error("Falha ao carregar o Vosk"));
    document.head.appendChild(s);
  });
  return _voskApiPromise;
}

/**
 * @param {string} [localeId]
 */
export function getVoxelModelUrl(localeId) {
  return getVoxelSpeechLocaleConfig(localeId).modelUrl;
}

/**
 * @param {string} [localeId]
 */
export function getActiveVoxelModelLocale() {
  return _loadedModelLocale || getVoxelSpeechLocale();
}

/**
 * Switch speech model when locale changes.
 * @param {string} [localeId]
 */
export async function ensureVoxelModelLocale(localeId) {
  const loc = normalizeVoxelSpeechLocale(localeId || getVoxelSpeechLocale());
  if (_model && _loadedModelLocale === loc) return _model;
  disposeVoxelModel();
  return getVoxelModel(loc);
}

/**
 * @param {string} [localeId]
 * @returns {Promise<any>}
 */
export async function getVoxelModel(localeId) {
  const loc = normalizeVoxelSpeechLocale(localeId || getVoxelSpeechLocale());
  if (_model && _loadedModelLocale === loc) return _model;
  if (_modelPromise && _loadedModelLocale === loc) return _modelPromise;

  disposeVoxelModel();
  _loadedModelLocale = loc;
  const modelUrl = getVoxelModelUrl(loc);

  _modelPromise = (async () => {
    const Vosk = await loadVoskApi();
    const abs = new URL(modelUrl, window.location.href).href;
    _model = await Vosk.createModel(abs);
    return _model;
  })();

  return _modelPromise;
}

/**
 * @param {number} sampleRate
 */
export async function waitForVoxelModelReady(model, timeoutMs = 120000) {
  if (model?.ready) return model;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Tempo esgotado ao carregar o modelo")), timeoutMs);
    model.on("load", (message) => {
      if (message?.result) {
        clearTimeout(timer);
        resolve(model);
      }
    });
  });
}

/**
 * @param {number} [sampleRate]
 * @param {string | null} [grammarJson] Vosk grammar: JSON array string of allowed phrases
 * @param {string} [localeId]
 */
export async function createVoxelRecognizer(sampleRate = 16000, grammarJson = null, localeId) {
  const model = await getVoxelModel(localeId);
  await waitForVoxelModelReady(model);
  if (!model.ready) {
    throw new Error("Modelo do Vosk indisponível");
  }
  const Rec = model.KaldiRecognizer;
  let grammar =
    grammarJson && String(grammarJson).trim() ? String(grammarJson).trim() : undefined;
  if (grammar) {
    grammar = ensureVoskGrammarHasUnk(grammar);
    const parsed = JSON.parse(grammar);
    if (!Array.isArray(parsed) || parsed.length < 2) {
      throw new Error("A gramática deve ser uma lista JSON com [unk] e pelo menos uma frase");
    }
  }
  const recognizer = grammar ? new Rec(sampleRate, grammar) : new Rec(sampleRate);
  await waitForRecognizerWorkerReady(recognizer, grammar);
  return recognizer;
}

/**
 * @param {string} grammarJson
 */
function ensureVoskGrammarHasUnk(grammarJson) {
  const list = JSON.parse(grammarJson);
  if (!Array.isArray(list)) return grammarJson;
  const rest = list.filter((p) => String(p) !== "[unk]");
  return JSON.stringify(["[unk]", ...rest]);
}

/** Worker handles create asynchronously; wait scales with grammar size (large lists need longer on mobile). */
export function getRecognizerWarmupMs(grammarJson) {
  if (!grammarJson) return 700;
  try {
    const n = JSON.parse(String(grammarJson)).length;
    return Math.min(4500, 800 + n * 12);
  } catch {
    return 1200;
  }
}

function waitForRecognizerWorkerReady(recognizer, grammarJson) {
  const ms = getRecognizerWarmupMs(grammarJson);
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Feed PCM via AudioBuffer (avoids acceptWaveformFloat TypedArray.map issues on some WebViews).
 * @param {any} recognizer
 * @param {Float32Array} samples - mono float -1..1 at sampleRate
 * @param {number} [sampleRate]
 */
export function feedRecognizerAudio(recognizer, samples, sampleRate = VOXEL_TARGET_SAMPLE_RATE) {
  if (!recognizer || !samples?.length) return;
  const pcm =
    samples instanceof Float32Array ? samples : new Float32Array(samples);
  recognizer.acceptWaveformFloat(pcm, sampleRate);
}

/** Warm model while entering Voxel so first tile tap is not delayed. */
export async function preloadVoxelModel(localeId) {
  try {
    const model = await getVoxelModel(localeId);
    await waitForVoxelModelReady(model);
    return model;
  } catch (err) {
    console.warn("[Voxel] model preload", err);
    return null;
  }
}

export function disposeVoxelModel() {
  if (_model) {
    try {
      _model.terminate();
    } catch {
      /* ignore */
    }
  }
  _model = null;
  _modelPromise = null;
  _loadedModelLocale = null;
}
