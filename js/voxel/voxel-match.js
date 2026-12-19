/**
 * @file voxel-match.js * @purpose Match Vosk transcript to lexicon (grammar exact map + fuzzy fallback).
 */

/**
 * @param {string} text
 */
const FILLER_WORDS = new Set([
  "the",
  "a",
  "an",
  "um",
  "uh",
  "er",
  "like",
  "yeah",
  "yes",
  "no",
  "and",
  "or",
  "to",
  "of",
  "i",
  "you",
  "it",
  "is",
  "that",
  "this",
]);

export function normalizeTranscript(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * @param {string} transcript
 */
export function transcriptTokensForMatch(transcript) {
  const norm = normalizeTranscript(transcript);
  if (!norm) return [];
  const words = norm.split(" ").filter((w) => w && !FILLER_WORDS.has(w));
  if (!words.length) return norm.split(" ").filter(Boolean);
  return words;
}

/**
 * @param {string} a
 * @param {string} b
 */
function levenshteinRatio(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  if (!m || !n) return 0;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  const dist = dp[m][n];
  return 1 - dist / Math.max(m, n);
}

/**
 * @param {string} transcript
 * @param {string} phrase
 */
function scorePhrase(transcript, phrase) {
  const p = normalizeTranscript(phrase);
  const t = normalizeTranscript(transcript);
  if (!p || !t) return 0;

  let best = 0;
  if (t === p) best = 1;
  if (t.includes(p)) best = Math.max(best, 0.92);
  if (p.includes(t) && t.length >= 2) best = Math.max(best, 0.75);

  const tokens = transcriptTokensForMatch(t);
  const tail = tokens.length ? tokens.slice(-3) : t.split(" ").filter(Boolean).slice(-3);
  for (const tok of tail) {
    if (tok === p) best = Math.max(best, 0.95);
    if (p.includes(tok) && tok.length >= 2) best = Math.max(best, 0.82);
    best = Math.max(best, levenshteinRatio(tok, p) * 0.9);
  }
  best = Math.max(best, levenshteinRatio(t, p) * 0.85);
  for (const tok of tail) {
    for (const word of p.split(" ").filter(Boolean)) {
      best = Math.max(best, levenshteinRatio(tok, word) * 0.88);
    }
  }
  return best;
}

/**
 * @typedef {{ phrase: string, item: string, aliases?: string[] }} VoxelLexiconEntry
 * @typedef {{ entries: VoxelLexiconEntry[], phraseToItem: Map<string, string> }} VoxelLexicon
 */

/**
 * @param {string} transcript
 * @param {VoxelLexicon} lexicon
 * @param {{ threshold?: number, minMargin?: number, prevScore?: number }} [opts]
 * @returns {{ item: string, phrase: string, score: number } | null}
 */
/**
 * When Vosk runs with a grammar word list, transcript should be an allowed phrase — map directly.
 * @param {string} transcript
 * @param {{ entries?: import("./voxel-match.js").VoxelLexiconEntry[], phraseToItem?: Map<string, string> }} lexicon
 * @returns {{ item: string, phrase: string, score: number } | null}
 */
export function matchGrammarTranscript(transcript, lexicon) {
  const map = lexicon?.phraseToItem;
  if (!map) return null;
  const get =
    typeof map.get === "function" ? (k) => map.get(k) : (k) => map[k];

  const norm = normalizeTranscript(transcript);
  if (!norm) return null;

  const direct = get(norm);
  if (direct != null && direct !== "") {
    return { item: String(direct), phrase: norm, score: 1 };
  }

  const tokens = transcriptTokensForMatch(transcript);
  for (let len = Math.min(4, tokens.length); len >= 1; len--) {
    const phrase = tokens.slice(-len).join(" ");
    const item = get(phrase);
    if (item != null && item !== "") {
      return { item: String(item), phrase, score: 0.99 };
    }
  }

  for (const entry of lexicon.entries || []) {
    const phrases = [entry.phrase, ...(entry.aliases || [])].filter(Boolean);
    for (const ph of phrases) {
      const p = normalizeTranscript(ph);
      if (!p) continue;
      if (norm === p || norm.endsWith(` ${p}`)) {
        return { item: String(entry.item), phrase: p, score: 0.97 };
      }
    }
  }

  const fuzzyProbe = tokens.length
    ? tokens.slice(-Math.min(4, tokens.length)).join(" ")
    : norm;
  if (fuzzyProbe.length >= 2) {
    let best = null;
    let bestScore = 0;
    for (const entry of lexicon.entries || []) {
      const phrases = [entry.phrase, ...(entry.aliases || [])].filter(Boolean);
      for (const ph of phrases) {
        const s = scorePhrase(fuzzyProbe, ph);
        if (s > bestScore) {
          bestScore = s;
          best = { item: String(entry.item), phrase: ph, score: s };
        }
      }
    }
    if (best && bestScore >= 0.68) {
      return { ...best, score: Math.min(bestScore, 0.94) };
    }
  }
  return null;
}

export function matchLastHeard(transcript, lexicon, opts = {}) {
  const threshold = opts.threshold ?? 0.48;
  const minMargin = opts.minMargin ?? 0;
  const prevScore = opts.prevScore ?? 0;
  const preferLastToken = opts.preferLastToken !== false;
  const entries = lexicon?.entries;
  if (!entries?.length) return null;

  if (preferLastToken) {
    const full = matchLastHeard(transcript, lexicon, {
      ...opts,
      preferLastToken: false,
    });
    if (full) return full;

    const tokens = transcriptTokensForMatch(transcript);
    if (tokens.length >= 2) {
      const lastTwo = tokens.slice(-2).join(" ");
      const quick2 = matchLastHeard(lastTwo, lexicon, {
        ...opts,
        preferLastToken: false,
        threshold,
      });
      if (quick2) return quick2;
    }
    if (tokens.length) {
      const lastWord = tokens[tokens.length - 1];
      const quick = matchLastHeard(lastWord, lexicon, {
        ...opts,
        preferLastToken: false,
        threshold: Math.max(threshold, 0.52),
      });
      if (quick) return quick;
    }
    return null;
  }

  let best = null;
  let bestScore = 0;

  for (const entry of entries) {
    const phrases = [entry.phrase, ...(entry.aliases || [])].filter(Boolean);
    for (const ph of phrases) {
      const s = scorePhrase(transcript, ph);
      if (s > bestScore) {
        bestScore = s;
        best = { item: entry.item, phrase: ph, score: s };
      }
    }
  }

  if (!best || bestScore < threshold) return null;
  if (prevScore > 0 && bestScore < prevScore + minMargin) return null;
  return best;
}
