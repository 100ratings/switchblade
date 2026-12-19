/**
 * @file voxel-audio.js
 * @purpose Microphone capture → resampled 16 kHz float chunks for Vosk.
 */

export const VOXEL_TARGET_SAMPLE_RATE = 16000;

/** @type {MediaStream | null} */
let _stream = null;
/** @type {AudioContext | null} */
let _audioCtx = null;
/** @type {MediaStreamAudioSourceNode | null} */
let _source = null;
/** @type {ScriptProcessorNode | null} */
let _processor = null;
/** @type {GainNode | null} */
let _silentGain = null;
/** @type {((buffer: Float32Array, sampleRate: number) => void) | null} */
let _onChunk = null;
let _keepaliveTimer = 0;

function stopAudioKeepalive() {
  if (_keepaliveTimer) {
    clearInterval(_keepaliveTimer);
    _keepaliveTimer = 0;
  }
}

/**
 * @param {AudioContext} ctx
 */
function startAudioKeepalive(ctx) {
  stopAudioKeepalive();
  _keepaliveTimer = setInterval(() => {
    if (!_audioCtx || _audioCtx !== ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  }, 1500);
}

/**
 * @param {Float32Array} input
 * @param {number} fromRate
 * @param {number} [toRate]
 */
export function resampleFloat32(input, fromRate, toRate = VOXEL_TARGET_SAMPLE_RATE) {
  if (!input?.length || !fromRate || fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const src = i * ratio;
    const i0 = Math.floor(src);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const t = src - i0;
    out[i] = input[i0] * (1 - t) + input[i1] * t;
  }
  return out;
}

/**
 * @param {(buffer: Float32Array, sampleRate: number) => void} onChunk
 * @param {(info: { contextSampleRate: number }) => void} [onReady]
 * @param {{ noiseSuppression?: boolean }} [opts]
 */
export async function startVoxelAudioCapture(onChunk, onReady, opts = {}) {
  await stopVoxelAudioCapture();
  _onChunk = onChunk;

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: opts.noiseSuppression !== false,
      autoGainControl: true,
      channelCount: 1,
    },
    video: false,
  });
  _stream = stream;

  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  _audioCtx = ctx;

  const source = ctx.createMediaStreamSource(stream);
  _source = source;
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  _processor = processor;
  const silentGain = ctx.createGain();
  silentGain.gain.value = 0;
  _silentGain = silentGain;

  processor.onaudioprocess = (e) => {
    if (!_onChunk) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const input = e.inputBuffer.getChannelData(0);
    const resampled = resampleFloat32(input, ctx.sampleRate, VOXEL_TARGET_SAMPLE_RATE);
    _onChunk(resampled, VOXEL_TARGET_SAMPLE_RATE);
  };

  source.connect(processor);
  processor.connect(silentGain);
  silentGain.connect(ctx.destination);

  if (ctx.state === "suspended") {
    await ctx.resume();
  }
  startAudioKeepalive(ctx);

  if (typeof onReady === "function") {
    onReady({ contextSampleRate: ctx.sampleRate });
  }
}

/**
 * Disconnect graph → suspend context → stop tracks (Android needs this order).
 */
function releaseVoxelMicrophoneSync() {
  if (!_stream && !_audioCtx && !_processor && !_source) return;

  stopAudioKeepalive();
  _onChunk = null;

  if (_processor) {
    _processor.onaudioprocess = null;
    try {
      _processor.disconnect();
    } catch {
      /* ignore */
    }
    _processor = null;
  }
  if (_silentGain) {
    try {
      _silentGain.disconnect();
    } catch {
      /* ignore */
    }
    _silentGain = null;
  }
  if (_source) {
    try {
      _source.disconnect();
    } catch {
      /* ignore */
    }
    _source = null;
  }

  const ctx = _audioCtx;
  if (ctx) {
    try {
      if (ctx.state === "running") {
        void ctx.suspend();
      }
    } catch {
      /* ignore */
    }
  }

  if (_stream) {
    for (const track of _stream.getTracks()) {
      try {
        track.enabled = false;
        track.stop();
      } catch {
        /* ignore */
      }
    }
    _stream = null;
  }

  _audioCtx = null;
  if (ctx) {
    void ctx.close().catch(() => {});
  }
}

/** Sync mic release for rotation lock — graph torn down before tracks stop. */
export function releaseVoxelMicrophoneImmediate() {
  releaseVoxelMicrophoneSync();
}

export async function stopVoxelAudioCapture() {
  releaseVoxelMicrophoneSync();
}

export function isVoxelAudioActive() {
  return !!(_stream || _audioCtx || _processor || _source);
}
