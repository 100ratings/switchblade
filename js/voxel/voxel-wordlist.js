import { itemPt, themePt } from "../pt-br.js";
/**
 * @file voxel-wordlist.js * @purpose Human-readable Voxel trigger lists: item (phrase, alias, …) per theme.
 */

/**
 * @param {string} item
 * @param {string} [themeId]
 */
export function formatVoxelItemLabel(item, themeId) {
  const raw = String(item ?? "");
  const id = String(themeId || "");
  if (id === "emojis" && raw.length <= 8) {
    const codes = [...raw].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`);
    return codes.length ? `${raw} ${codes.join(" ")}` : raw;
  }
  if (raw.includes("\n")) return raw.replace(/\s+/g, " ").trim();
  return ["numbers","cards","emojis"].includes(id) ? raw : itemPt(id,raw);
}

/**
 * @param {{ item: string, phrase: string, aliases?: string[] }} entry
 * @param {string} [themeId]
 */
export function formatVoxelEntryLine(entry, themeId) {
  const label = formatVoxelItemLabel(entry.item, themeId);
  const triggers = [];
  const seen = new Set();
  for (const raw of [entry.phrase, ...(entry.aliases || [])]) {
    const t = String(raw || "").trim().toLowerCase();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    triggers.push(t);
  }
  if (!triggers.length) return `${label} (—)`;
  return `${label} (${triggers.join(", ")})`;
}

/**
 * @param {string} themeId
 * @param {{ entries?: { item: string, phrase: string, aliases?: string[] }[] }} lexicon
 * @param {string[]} [grammarPhrases]
 * @returns {string}
 */
export function formatWordlistReport(themeId, lexicon, grammarPhrases = []) {
  const id = String(themeId);
  const entries = lexicon?.entries || [];
  const lines = [];
  lines.push(`=== ${themePt(id)} (Voxel) ===`);
  lines.push("");
  lines.push(
    "Diga uma das frases entre parênteses para selecionar o bloco à esquerda",
  );
  lines.push("");

  if (grammarPhrases?.length) {
    lines.push(`Gramática do Vosk (${grammarPhrases.length} linhas)`);
    for (const p of grammarPhrases) {
      lines.push(`  ${p}`);
    }
    lines.push("");
  }

  lines.push(`Comandos dos blocos (${entries.length} entradas)`);
  for (const entry of entries) {
    lines.push(formatVoxelEntryLine(entry, id));
  }

  return lines.join("\n");
}

/**
 * @param {Record<string, { entries?: unknown[] }>} byTheme
 * @returns {string}
 */
export function formatAllThemesWordlistIndex(byTheme) {
  const lines = [
    "Switchblade Voxel, listas por tema",
    "Bloco (frase, alternativa, …)",
    "",
  ];
  for (const [themeId, lexicon] of Object.entries(byTheme).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const n = lexicon?.entries?.length ?? 0;
    lines.push(`  ${themePt(themeId)}: ${n} entradas`);
  }
  lines.push("");
  lines.push("Abra um arquivo de tema abaixo ou consulte as listas do Voxel no modo de desenvolvedor");
  return lines.join("\n");
}
