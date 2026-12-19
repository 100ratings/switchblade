/**
 * @file voxel-session.js
 * @purpose Voxel operational mode session: listen, loose match, orientation lock.
 */

/** Re-exported from voxel-orientation.js at runtime via deps (see onVoxelTileTap). */

/** @typedef {"idle" | "armedListening" | "locked"} VoxelPhase */

let _appState = null;
/** @type {VoxelPhase} */
let _phase = "idle";
/** @type {HTMLElement | null} */
let _armedTile = null;
let _armedIndex = -1;
/** @type {ReturnType<import("./voxel-lexicon.js").buildLexicon> | null} */
let _lexicon = null;
/** @type {any} */
let _recognizer = null;
let _lastMatchScore = 0;
let _debounceTimer = 0;
let _partialEventCount = 0;
let _resultEventCount = 0;
let _audioChunkCount = 0;
let _feedErrorCount = 0;
let _lastFeedError = "";
let _grammarActive = false;
let _grammarPhraseCount = 0;
let _relaxedRecognition = false;
let _listenFeedActive = false;
let _armingSession = false;
/** @type {Float32Array[]} */
let _preRecognizerPcm = [];
/** @type {Float32Array[]} */
let _pcmPending = [];
let _pcmPendingSamples = 0;
/** ~50 ms at 16 kHz before sending a blob to Vosk */
const VOXEL_MIN_FEED_SAMPLES = 800;
/** Flush any trailing mic audio so partials keep flowing */
const VOXEL_PCM_FLUSH_MS = 80;
let _pcmFlushTimer = 0;

/** @type {string} */
let _depsPinVer = "";
/** @type {Awaited<ReturnType<typeof loadVoxelDeps>> | null} */
let _cachedDeps = null;

function getVoxelAppVersionForImport() {
  const v =
    (typeof window !== "undefined" && window.__SB_APP_VERSION) ||
    (typeof window !== "undefined" && window.__SB_BOOTSTRAP_VERSION) ||
    "dev";
  return encodeURIComponent(String(v));
}

/**
 * Version-pinned deps loader. Do NOT static-import voxel-deps.js (stable URL + cached old export surface).
 * @returns {Promise<Awaited<ReturnType<import("./voxel-deps.js").loadVoxelDeps>>>}
 */
async function loadVoxelDeps() {
  const ver = getVoxelAppVersionForImport();
  if (_depsPinVer && _depsPinVer !== ver) {
    try {
      const prev = await import(`./voxel-deps.js?v=${_depsPinVer}`);
      prev.clearVoxelDepsCache?.();
    } catch {
      /* ignore */
    }
  }
  _depsPinVer = ver;
  const mod = await import(`./voxel-deps.js?v=${ver}`);
  return mod.loadVoxelDeps();
}

/**
 * @param {Awaited<ReturnType<typeof loadVoxelDeps>>} deps
 */
function resolveGrammarApi(deps) {
  const g = deps?.grammar;
  if (g && typeof g.shouldUseVoskGrammar === "function") return g;

  const lex = deps?.lexicon;
  if (!lex || typeof lex.shouldUseVoskGrammar !== "function") return null;

  return {
    shouldUseVoskGrammar: (themeId, entryCount) =>
      lex.shouldUseVoskGrammar(themeId, entryCount),
    buildThemeVoskGrammar: (lexicon, themeId, numbersPhrases) =>
      lex.buildVoskGrammarFromLexicon(
        lexicon,
        themeId,
        numbersPhrases ?? deps.numbersPhrases,
      ),
    getNumbersVoskGrammarJson: () => {
      if (typeof g?.getNumbersVoskGrammarJson === "function") {
        return g.getNumbersVoskGrammarJson();
      }
      if (g?.NUMBERS_VOSK_GRAMMAR_JSON) return g.NUMBERS_VOSK_GRAMMAR_JSON;
      return lex.buildVoskGrammarFromLexicon(
        { entries: [] },
        "numbers",
        deps.numbersPhrases,
      );
    },
    collectGrammarPhrasesForTheme: (themeId, lexicon, numbersPhrases) => {
      if (typeof g?.collectGrammarPhrasesForTheme === "function") {
        return g.collectGrammarPhrasesForTheme(themeId, lexicon, numbersPhrases);
      }
      if (String(themeId) === "numbers" && typeof g?.buildNumbersGrammarPhrases === "function") {
        return g.buildNumbersGrammarPhrases();
      }
      const out = [];
      for (const entry of lexicon?.entries || []) {
        const p = String(entry.phrase || "").trim().toLowerCase();
        if (p) out.push(p);
      }
      return out;
    },
  };
}

/** @type {((tileEl: HTMLElement, item: string, index: number) => void) | null} */
let _onTileUpdate = null;
/** @type {((phase: VoxelPhase) => void) | null} */
let _onPhaseChange = null;
/** @type {boolean | null} */
let _orientationLockReport = null;
let _armTileHighlight = null;
let _clearArmedTileHighlight = null;
/** @type {((patch: object) => void) | null} */
let _onDiagnostics = null;
/** @type {((info: { progress: number, label?: string, error?: boolean }) => void) | null} */
let _onProgress = null;
/** @type {((ms: number | number[]) => void) | null} */
let _vibrate = null;
/** @type {((el: HTMLElement) => Promise<boolean>) | null} */
let _requestOrientationPermission = null;
/** @type {((reason: "denied" | "no-sensor") => void) | null} */
let _onOrientationLockWarning = null;
/** @type {((tileEl: HTMLElement) => void) | null} */
let _lockTileHighlight = null;
/** @type {(() => void) | null} */
let _clearTileLocks = null;
let _orientSensorWatchdog = 0;

export function configureVoxelSession(hooks) {
  _onTileUpdate = hooks.onTileUpdate || null;
  _onPhaseChange = hooks.onPhaseChange || null;
  _onDiagnostics = hooks.onDiagnostics || null;
  _onProgress = hooks.onProgress || null;
  _vibrate = hooks.vibrate || null;
  _requestOrientationPermission = hooks.requestOrientationPermission || null;
  _onOrientationLockWarning = hooks.onOrientationLockWarning || null;
  _lockTileHighlight = hooks.lockTileHighlight || null;
  _clearTileLocks = hooks.clearTileLocks || null;
  _armTileHighlight = hooks.armTileHighlight || null;
  _clearArmedTileHighlight = hooks.clearArmedTileHighlight || null;
}

function setPhase(phase) {
  _phase = phase;
  if (_appState) _appState.voxelPhase = phase;
  if (phase === "idle") clearProgress();
  if (typeof _onPhaseChange === "function") _onPhaseChange(phase);
  diag({ phase });
}

function diag(patch) {
  if (typeof _onDiagnostics === "function") {
    _onDiagnostics({
      phase: _phase,
      armedIndex: _armedIndex,
      lexiconSize: _lexicon?.entries?.length ?? 0,
      partialEvents: _partialEventCount,
      resultEvents: _resultEventCount,
      audioChunks: _audioChunkCount,
      orientationLock: _orientationLockReport,
      lastMatchScore: _lastMatchScore,
      ...patch,
    });
  }
}

function reportProgress(progress, label = "", opts = {}) {
  const pct = Math.max(0, Math.min(100, Number(progress) || 0));
  if (typeof _onProgress === "function") {
    _onProgress({ progress: pct, label: String(label || ""), error: !!opts.error });
  }
  if (opts.error) console.warn("[Voxel]", label || "error");
}

function clearProgress() {
  reportProgress(0, "");
}

function vibe(ms) {
  if (typeof _vibrate === "function") _vibrate(ms);
}

function resetPcmFeedQueue() {
  _pcmPending = [];
  _pcmPendingSamples = 0;
}

function stopPcmFlushTimer() {
  if (_pcmFlushTimer) {
    clearInterval(_pcmFlushTimer);
    _pcmFlushTimer = 0;
  }
}

/**
 * @param {any} recognizer
 * @param {typeof import("./voxel-engine.js")} engine
 */
function startPcmFlushTimer(recognizer, engine) {
  stopPcmFlushTimer();
  _pcmFlushTimer = setInterval(() => {
    if (_phase === "armedListening" && _recognizer && _pcmPendingSamples > 0) {
      flushPcmToRecognizer(recognizer, engine);
    }
  }, VOXEL_PCM_FLUSH_MS);
}

/**
 * @param {any} recognizer
 * @param {typeof import("./voxel-engine.js")} engine
 */
function flushPcmToRecognizer(recognizer, engine) {
  if (!recognizer || _pcmPendingSamples < 1) return;
  const merged = new Float32Array(_pcmPendingSamples);
  let off = 0;
  for (const chunk of _pcmPending) {
    merged.set(chunk, off);
    off += chunk.length;
  }
  const pending = _pcmPending;
  const pendingSamples = _pcmPendingSamples;
  resetPcmFeedQueue();
  try {
    engine.feedRecognizerAudio(recognizer, merged, engine.VOXEL_TARGET_SAMPLE_RATE);
  } catch (err) {
    _feedErrorCount += 1;
    _lastFeedError = String(err?.message || err);
    console.warn("[Voxel] feedRecognizerAudio", err);
    _pcmPending = pending;
    _pcmPendingSamples = pendingSamples;
  }
}

/**
 * @param {Float32Array} buffer
 * @param {any} recognizer
 * @param {typeof import("./voxel-engine.js")} engine
 */
function queuePcmForRecognizer(buffer, recognizer, engine) {
  if (!buffer?.length) return;
  _pcmPending.push(buffer);
  _pcmPendingSamples += buffer.length;
  if (_pcmPendingSamples >= VOXEL_MIN_FEED_SAMPLES) {
    flushPcmToRecognizer(recognizer, engine);
  }
}

function stopVoxelMicrophoneNow() {
  stopPcmFlushTimer();
  _listenFeedActive = false;
  _armingSession = false;
  _preRecognizerPcm = [];
  if (_debounceTimer) {
    clearTimeout(_debounceTimer);
    _debounceTimer = 0;
  }
  const d = _cachedDeps;
  if (d?.audio?.releaseVoxelMicrophoneImmediate) {
    d.audio.releaseVoxelMicrophoneImmediate();
  } else if (d?.audio?.stopVoxelAudioCapture) {
    void d.audio.stopVoxelAudioCapture();
  }
  diag({
    micActive:
      typeof d?.audio?.isVoxelAudioActive === "function"
        ? d.audio.isVoxelAudioActive()
        : false,
  });
}

/**
 * @param {{ keepLockedHighlight?: boolean, stopOrientationLock?: boolean }} [opts]
 */
async function teardownVoxelRecognizer(opts = {}) {
  const { keepLockedHighlight = false, stopOrientationLock = true } = opts;
  clearOrientSensorWatchdog();
  const d = _cachedDeps ?? (await loadVoxelDeps());
  if (stopOrientationLock) {
    d.orientation.stopVoxelOrientationLock();
  }
  if (_recognizer && _pcmPendingSamples > 0) {
    flushPcmToRecognizer(_recognizer, d.engine);
  }
  resetPcmFeedQueue();
  if (!d.audio.isVoxelAudioActive?.()) {
    await d.audio.stopVoxelAudioCapture();
  }
  if (_recognizer) {
    try {
      _recognizer.remove();
    } catch {
      /* ignore */
    }
    _recognizer = null;
  }
  if (keepLockedHighlight) return;
  if (typeof _clearArmedTileHighlight === "function") {
    _clearArmedTileHighlight(_armedTile);
  } else if (_armedTile) {
    _armedTile.classList.remove("voxel-armed", "selected", "selected-color");
  }
}

async function cancelListening() {
  stopVoxelMicrophoneNow();
  await teardownVoxelRecognizer();
}

function getTileIndex(tileEl) {
  const boxes = Array.from(document.querySelectorAll("#grid-container > .box"));
  return boxes.indexOf(tileEl);
}

/**
 * @param {string} text
 * @param {boolean} isPartial
 */
function handleTranscript(text, isPartial) {
  const raw = String(text || "").trim();
  if (!raw) return;
  if (isPartial) _partialEventCount += 1;
  else _resultEventCount += 1;
  diag({ lastTranscript: raw, partial: isPartial });
  if ((!_listenFeedActive && !_armingSession) || !_lexicon || !_armedTile) return;

  const run = async () => {
    const d = await loadVoxelDeps();
    const mode = String(_appState?.currentMode || "");
    const baseOpts = d.lexicon.getVoxelMatchOptions(mode);
    const matchOpts = _relaxedRecognition
      ? { ...baseOpts, threshold: Math.min(baseOpts.threshold ?? 0.48, 0.38), minMargin: 0 }
      : { ...baseOpts, minMargin: 0 };
    /** @type {{ item: string, phrase: string, score: number }[]} */
    const candidates = [];

    if (_grammarActive) {
      const g = d.match.matchGrammarTranscript(raw, _lexicon);
      if (g) candidates.push(g);
    }
    if (mode === "numbers") {
      const n = d.numbersPhrases.matchNumbersTranscript(raw, _lexicon, {
        isPartial,
        ...matchOpts,
      });
      if (n) candidates.push(n);
    }
    const fuzzy = d.match.matchLastHeard(raw, _lexicon, {
      prevScore: 0,
      ...matchOpts,
    });
    if (fuzzy) candidates.push(fuzzy);

    const match =
      candidates.length > 0
        ? candidates.reduce((a, b) => (b.score > a.score ? b : a))
        : null;
    if (!match) {
      diag({ lastMatch: "(sem correspondência no vocabulário)", lastItem: "" });
      return;
    }
    _lastMatchScore = match.score;
    if (typeof _onTileUpdate === "function") {
      _onTileUpdate(_armedTile, match.item, _armedIndex);
    }
    diag({ lastMatch: match.phrase, lastItem: match.item, lastMatchScore: match.score });
  };

  if (isPartial) {
    void run();
  } else {
    if (_debounceTimer) clearTimeout(_debounceTimer);
    void run();
  }
}

/**
 * @param {any} msg
 * @param {"partial" | "final"} kind
 */
function extractVoskTranscript(msg, kind) {
  if (!msg) return "";
  const r = msg.result;
  if (kind === "partial") {
    if (typeof r?.partial === "string") return r.partial;
    if (typeof msg.partial === "string") return msg.partial;
    return "";
  }
  if (typeof r?.text === "string" && r.text.trim()) return r.text;
  if (typeof msg.text === "string" && msg.text.trim()) return msg.text;
  const words = r?.result;
  if (Array.isArray(words) && words.length) {
    return words
      .map((w) => (w && typeof w.word === "string" ? w.word : ""))
      .filter(Boolean)
      .join(" ");
  }
  return "";
}

function wireRecognizer(recognizer) {
  recognizer.on("partialresult", (msg) => {
    handleTranscript(extractVoskTranscript(msg, "partial"), true);
  });
  recognizer.on("result", (msg) => {
    handleTranscript(extractVoskTranscript(msg, "final"), false);
  });
}

function clearOrientSensorWatchdog() {
  if (_orientSensorWatchdog) {
    clearTimeout(_orientSensorWatchdog);
    _orientSensorWatchdog = 0;
  }
}

function warnOrientationLock(reason) {
  if (typeof _onOrientationLockWarning === "function") {
    try {
      _onOrientationLockWarning(reason);
    } catch {
      /* ignore */
    }
  }
}

function armOrientSensorWatchdog(d) {
  clearOrientSensorWatchdog();
  _orientSensorWatchdog = setTimeout(() => {
    _orientSensorWatchdog = 0;
    if (_phase !== "armedListening") return;
    const orientDiag =
      typeof d.orientation.getVoxelOrientationDiagnostics === "function"
        ? d.orientation.getVoxelOrientationDiagnostics()
        : {};
    if ((orientDiag.orientEvents ?? 0) === 0 && (orientDiag.motionEvents ?? 0) === 0) {
      diag({ orientationLock: "no-sensor" });
      warnOrientationLock("no-sensor");
      vibe([30, 40, 30]);
    }
  }, 2000);
}

async function lockFromOrientation() {
  if (_phase !== "armedListening") {
    diag({ orientationLockSkip: _phase });
    return;
  }
  stopVoxelMicrophoneNow();
  clearOrientSensorWatchdog();
  const tile = _armedTile;
  setPhase("locked");
  if (tile && typeof _lockTileHighlight === "function") {
    _lockTileHighlight(tile);
  }
  try {
    await teardownVoxelRecognizer({ keepLockedHighlight: true, stopOrientationLock: false });
  } catch (err) {
    console.warn("[Voxel] orientation lock cleanup", err);
  }
  vibe(30);
}

export function enterVoxelMode(appState) {
  _appState = appState;
  if (appState) {
    appState.voxelPhase = "idle";
    appState.voxelArmedIndex = -1;
    appState.voxelTileOverrides = {};
  }
  setPhase("idle");
  void loadVoxelDeps().then(async (d) => {
    reportProgress(6, "preparando reconhecimento");
    void d.engine.preloadVoxelModel().finally(() => clearProgress());
    const online = typeof navigator !== "undefined" ? navigator.onLine : true;
    void d.pack.ensureVoxelSpeechPackReady(online);
  });
}

export async function leaveVoxelMode(_reason) {
  await cancelListening();
  if (typeof _clearTileLocks === "function") _clearTileLocks();
  _armedTile = null;
  _armedIndex = -1;
  _lexicon = null;
  _lastMatchScore = 0;
  _partialEventCount = 0;
  _resultEventCount = 0;
  _audioChunkCount = 0;
  setPhase("idle");
  if (_appState) {
    _appState.voxelArmedIndex = -1;
  }
}

/** Stop mic/listening on shuffle; stay in Voxel mode (idle until next tile tap). */
export async function resetVoxelOnShuffle() {
  const d = await loadVoxelDeps();
  if (_phase === "idle" && !_armedTile && !d.audio.isVoxelAudioActive()) return;
  if (typeof _clearTileLocks === "function") _clearTileLocks();
  if (typeof _clearArmedTileHighlight === "function") {
    _clearArmedTileHighlight(_armedTile);
  } else if (_armedTile) {
    _armedTile.classList.remove("voxel-armed", "selected", "selected-color");
  }
  _armedTile = null;
  _armedIndex = -1;
  if (_appState) _appState.voxelArmedIndex = -1;
  setPhase("idle");
  await cancelListening();
}

/** @deprecated Use resetVoxelOnShuffle */
export function clearVoxelSessionOnShuffle() {
  void resetVoxelOnShuffle();
}

export function isVoxelListening() {
  return _phase === "armedListening";
}

export function getVoxelPhase() {
  return _phase;
}

/**
 * @param {object} appState
 * @param {object} themeData
 */
export async function refreshVoxelLexicon(appState, themeData) {
  const d = await loadVoxelDeps();
  const mode = String(appState?.currentMode || "");
  if (!themeData) {
    _lexicon = null;
    return;
  }
  _lexicon = d.lexicon.buildLexicon(mode, themeData, d.numbersPhrases, d.speechLocale);
}

/**
 * @param {HTMLElement} tileEl
 * @param {object} appState
 * @param {object} themeData
 * @param {{ orientPerm?: Promise<boolean> }} [opts]
 */
export async function onVoxelTileTap(tileEl, appState, themeData, opts = {}) {
  const d = await loadVoxelDeps();
  _cachedDeps = d;

  if (!appState || appState.operationalMode !== "voxel") return;

  const mode = String(appState.currentMode || "");

  const idx = getTileIndex(tileEl);
  if (idx < 0) return;

  if (_phase === "armedListening" && _armedTile === tileEl) {
    await cancelListening();
    setPhase("idle");
    _armedTile = null;
    _armedIndex = -1;
    appState.voxelArmedIndex = -1;
    vibe(40);
    return;
  }

  if (_phase === "locked" && _armedTile === tileEl) {
    if (typeof _clearTileLocks === "function") _clearTileLocks();
    setPhase("idle");
    _armedTile = null;
    _armedIndex = -1;
    appState.voxelArmedIndex = -1;
    vibe(40);
    return;
  }

  await cancelListening();
  if (typeof _clearTileLocks === "function") _clearTileLocks();

  reportProgress(5, "preparing");

  const orientationLockOn = d.orientation.VOXEL_ORIENTATION_LOCK_ENABLED !== false;
  let orientationPermGranted = !orientationLockOn;
  let orientationPermStatus = orientationLockOn ? "pending" : "n/a";
  if (orientationLockOn) {
    let permPromise = opts.orientPerm;
    if (!permPromise && typeof _requestOrientationPermission === "function") {
      permPromise = _requestOrientationPermission(tileEl);
    }
    if (permPromise) {
      orientationPermGranted = await permPromise;
      orientationPermStatus = orientationPermGranted ? "granted" : "denied";
      if (!orientationPermGranted) {
        reportProgress(15, "orientação negada, trava desativada", { error: true });
        warnOrientationLock("denied");
      }
    } else {
      orientationPermGranted = true;
      orientationPermStatus = "n/a";
    }
  }
  _orientationLockReport = orientationLockOn && orientationPermGranted;
  diag({ orientationPerm: orientationPermStatus, orientationLock: _orientationLockReport });
  if (orientationLockOn && orientationPermGranted) {
    if (typeof d.orientation.rebindVoxelOrientationListenersAfterPermission === "function") {
      d.orientation.rebindVoxelOrientationListenersAfterPermission();
    } else if (typeof d.orientation.ensureVoxelOrientationListeners === "function") {
      d.orientation.ensureVoxelOrientationListeners();
    } else {
      d.orientation.ensureVoxelOrientationListener();
    }
  }

  const online = typeof navigator !== "undefined" ? navigator.onLine : true;
  reportProgress(12, "pacote de voz");
  const pack = await d.pack.ensureVoxelSpeechPackReady(online, d.speechLocale);
  if (!pack.ready) {
    reportProgress(0, "pacote de voz offline", { error: true });
    vibe(100);
    return;
  }

  reportProgress(18, "lista de palavras");
  await refreshVoxelLexicon(appState, themeData);
  if (!_lexicon?.entries?.length) {
    reportProgress(0, "tema sem palavras", { error: true });
    vibe(100);
    return;
  }

  _armedTile = tileEl;
  _armedIndex = idx;
  appState.voxelArmedIndex = idx;
  _lastMatchScore = 0;
  _partialEventCount = 0;
  _resultEventCount = 0;
  _audioChunkCount = 0;
  _feedErrorCount = 0;
  _lastFeedError = "";
  _grammarActive = false;
  _grammarPhraseCount = 0;
  resetPcmFeedQueue();

  try {
    const grammarApi = resolveGrammarApi(d);
    if (!grammarApi) {
      throw new Error(
        "Módulo de gramática ausente, envie a pasta js/voxel/ completa",
      );
    }
    const relaxedRecognition =
      typeof d.locale?.getVoxelRelaxedRecognition === "function"
        ? d.locale.getVoxelRelaxedRecognition()
        : false;
    _relaxedRecognition = relaxedRecognition;
    const useGrammar =
      !relaxedRecognition &&
      grammarApi.shouldUseVoskGrammar(mode, _lexicon.entries.length);
    let grammar = null;
    if (useGrammar) {
      grammar = grammarApi.buildThemeVoskGrammar(_lexicon, mode, d.numbersPhrases);
    }
    _grammarActive = Boolean(grammar);
    _grammarPhraseCount = grammar
      ? (() => {
          try {
            return JSON.parse(grammar).length;
          } catch {
            return 0;
          }
        })()
      : 0;
    if (useGrammar && !grammar) {
      diag({
        grammarFallback: "open-recognition",
        lexiconSize: _lexicon?.entries?.length ?? 0,
      });
    }

    _armingSession = true;
    _preRecognizerPcm = [];
    const micPromise = d.audio.startVoxelAudioCapture(
      (buffer, sampleRate) => {
        _audioChunkCount += 1;
        if (_recognizer && _listenFeedActive) {
          queuePcmForRecognizer(buffer, _recognizer, d.engine);
        } else if (_armingSession && buffer?.length) {
          _preRecognizerPcm.push(buffer.slice(0));
        }
        if (_audioChunkCount <= 3 || _audioChunkCount % 8 === 0) {
          const orientDiag =
            typeof d.orientation.getVoxelOrientationDiagnostics === "function"
              ? d.orientation.getVoxelOrientationDiagnostics()
              : {};
          diag({
            audioChunks: _audioChunkCount,
            feedRate: sampleRate,
            pendingSamples: _pcmPendingSamples,
            preRecognizerBuffers: _preRecognizerPcm.length,
            feedErrors: _feedErrorCount,
            lastFeedError: _lastFeedError || "",
            partialEvents: _partialEventCount,
            resultEvents: _resultEventCount,
            grammarActive: _grammarActive,
            grammarPhraseCount: _grammarPhraseCount,
            ...orientDiag,
          });
        }
      },
      ({ contextSampleRate }) => {
        diag({
          micContextRate: contextSampleRate,
          feedRate: d.engine.VOXEL_TARGET_SAMPLE_RATE,
          lexiconSize: _lexicon?.entries?.length ?? 0,
        });
      },
      { noiseSuppression: !relaxedRecognition },
    );

    reportProgress(30, "modelo de voz");
    await d.engine.preloadVoxelModel(d.speechLocale);
    reportProgress(72, "recognizer");

    _recognizer = await d.engine.createVoxelRecognizer(
      d.engine.VOXEL_TARGET_SAMPLE_RATE,
      grammar,
    );
    wireRecognizer(_recognizer);
    startPcmFlushTimer(_recognizer, d.engine);
    _listenFeedActive = true;
    _armingSession = false;
    for (const buf of _preRecognizerPcm) {
      queuePcmForRecognizer(buf, _recognizer, d.engine);
    }
    _preRecognizerPcm = [];

    if (typeof _armTileHighlight === "function") {
      _armTileHighlight(tileEl);
    } else {
      tileEl.classList.add("voxel-armed");
    }

    setPhase("armedListening");

    diag({
      grammarActive: _grammarActive,
      grammarPhraseCount: _grammarPhraseCount,
      relaxedRecognition,
    });

    if (orientationLockOn && orientationPermGranted) {
      const rotationLockSensitivity =
        typeof d.locale?.getVoxelRotationLockSensitivity === "function"
          ? d.locale.getVoxelRotationLockSensitivity()
          : 10;
      d.orientation.startVoxelOrientationLock(lockFromOrientation, rotationLockSensitivity);
      if (typeof d.orientation.markVoxelOrientationLockListeningReady === "function") {
        d.orientation.markVoxelOrientationLockListeningReady();
      }
      const orientDiagEarly =
        typeof d.orientation.getVoxelOrientationDiagnostics === "function"
          ? d.orientation.getVoxelOrientationDiagnostics()
          : {};
      diag({ orientationPerm: orientationPermStatus, ...orientDiagEarly });
    }

    reportProgress(90, "microphone");
    await micPromise;
    reportProgress(100, "listening");
    if (orientationLockOn && orientationPermGranted) {
      armOrientSensorWatchdog(d);
      const orientDiagReady =
        typeof d.orientation.getVoxelOrientationDiagnostics === "function"
          ? d.orientation.getVoxelOrientationDiagnostics()
          : {};
      diag({ ...orientDiagReady });
    }
    vibe(40);
  } catch (err) {
    console.warn("[Voxel]", err);
    await cancelListening();
    _armedTile = null;
    _armedIndex = -1;
    appState.voxelArmedIndex = -1;
    if (typeof _clearArmedTileHighlight === "function") {
      _clearArmedTileHighlight(tileEl);
    } else {
      tileEl.classList.remove("voxel-armed", "selected", "selected-color");
    }
    setPhase("idle");
    reportProgress(0, "falha no reconhecimento", { error: true });
    vibe(100);
  }
}

export async function precacheVoxelSpeechWhenEntitled() {
  if (!(typeof navigator !== "undefined" && navigator.onLine)) return;
  const { isOperationalModeEntitled } = await import("../licensing/entitlement-access.js");
  if (!isOperationalModeEntitled("voxel")) return;
  const d = await loadVoxelDeps();
  await d.pack.requestVoxelSpeechPrecache();
}

/** Dev word-list panel — deps loaded via session (?v=), not a static import from app-main. */
export async function loadVoxelRuntimeDeps() {
  const d = await loadVoxelDeps();
  return Object.assign(d, {
    resolveGrammarApi: () => resolveGrammarApi(d),
  });
}
