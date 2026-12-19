/**
 * @file sport-composite-themes.js
 * @purpose Shared ids for hex-logo sport sprite themes (World Cup, Premier, NBA, …).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends None.
 * @sideEffects None.
 */

/** Entitlement id granted by SB-SPORTS unlock key (not in app-core or all-access). */
export const SPORTS_ENTITLEMENT_ID = "sports";

/** @type {ReadonlySet<string>} */
export const SPORT_COMPOSITE_THEME_IDS = new Set([
  "football_nations",
  "premier",
  "nba",
  "nfl",
  "nhl",
  "mlb",
  "rugby_league",
  "rugby_union",
]);

/** @param {string} mode */
export function isSportCompositeTheme(mode) {
  return SPORT_COMPOSITE_THEME_IDS.has(String(mode));
}

/** @param {string} themeId */
export function isSportCompositeThemeId(themeId) {
  return isSportCompositeTheme(themeId);
}

/** @param {string} hex */
function parseHexColor(hex) {
  const raw = String(hex || "")
    .trim()
    .replace(/^#/, "");
  if (raw.length === 3) {
    return {
      r: parseInt(raw[0] + raw[0], 16),
      g: parseInt(raw[1] + raw[1], 16),
      b: parseInt(raw[2] + raw[2], 16),
    };
  }
  if (raw.length !== 6) return { r: 255, g: 255, b: 255 };
  return {
    r: parseInt(raw.slice(0, 2), 16),
    g: parseInt(raw.slice(2, 4), 16),
    b: parseInt(raw.slice(4, 6), 16),
  };
}

/** Mix a hex brand color toward white for soft hex fills. */
export function fadeHexColor(hex, mixWhite = 0.72) {
  const { r, g, b } = parseHexColor(hex);
  const w = Math.max(0, Math.min(1, mixWhite));
  const mix = (c) => Math.round(c * (1 - w) + 255 * w);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

/** Faded team gradient for the inner hex behind the logo. */
export function teamHexCoverGradient(primary, secondary, coverFade = 0.74) {
  const sec = secondary || primary;
  const mix = coverFade == null ? 0.74 : coverFade;
  return `linear-gradient(145deg, ${fadeHexColor(primary, mix)} 0%, ${fadeHexColor(sec, Math.min(mix + 0.08, 0.96))} 52%, ${fadeHexColor(primary, Math.min(mix + 0.12, 0.98))} 100%)`;
}

/** Slightly richer team gradient for the hex border ring. */
export function teamHexBorderGradient(primary, secondary, borderFade = 0.38) {
  const sec = secondary || primary;
  const mix = borderFade == null ? 0.38 : borderFade;
  return `linear-gradient(165deg, ${fadeHexColor(primary, mix)} 0%, ${fadeHexColor(sec, Math.min(mix + 0.08, 0.96))} 50%, ${fadeHexColor(primary, Math.min(mix + 0.02, 0.98))} 100%)`;
}

/**
 * @param {string} teamName
 * @param {{ teamColors?: Record<string, [string, string?, number?, number?] | { primary: string, secondary?: string, coverFade?: number, borderFade?: number }> }} data
 * @returns {{ primary: string, secondary: string, coverFade?: number, borderFade?: number } | null}
 */
export function teamColorsForSportTile(teamName, data) {
  const map = data && data.teamColors;
  if (!map) return null;
  const entry = map[String(teamName || "").trim()];
  if (!entry) return null;
  if (Array.isArray(entry)) {
    const [primary, secondary, coverFade, borderFade] = entry;
    if (!primary) return null;
    return {
      primary,
      secondary: secondary || primary,
      coverFade: coverFade != null ? coverFade : undefined,
      borderFade: borderFade != null ? borderFade : undefined,
    };
  }
  if (entry && typeof entry === "object" && entry.primary) {
    return {
      primary: entry.primary,
      secondary: entry.secondary || entry.primary,
      coverFade: entry.coverFade,
      borderFade: entry.borderFade,
    };
  }
  return null;
}

/** @type {string[]} Select Theme → SPORTS category order. */
export const SPORT_COMPOSITE_THEME_ORDER = [
  "football_nations",
  "premier",
  "rugby_league",
  "rugby_union",
  "nfl",
  "nba",
  "nhl",
  "mlb",
];
