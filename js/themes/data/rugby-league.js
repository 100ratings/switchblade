/**
 * @file rugby-league.js
 * @purpose Theme data: UK Super League rugby teams (grid content definition).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends assets/images/rugby-league.webp, ./sport-team-colors.js
 * @sideEffects None.
 *
 * Logo sprite: 4×3 sheet, 12 clubs row-by-row (left-to-right, top-to-bottom).
 */
import { RUGBY_LEAGUE_TEAM_COLORS } from "./sport-team-colors.js";

export const RUGBY_LEAGUE_TILE_REVISION = "rugby-league-v3";

export const rugbyLeagueTheme = {
  src: "assets/images/rugby-league.webp",
  cols: 4,
  rows: 3,
  gridCols: 3,
  gridRows: 6,
  logoScale: 0.8,
  teamColors: RUGBY_LEAGUE_TEAM_COLORS,
  items: [
    "Castleford Tigers",
    "Catalans Dragons",
    "Huddersfield Giants",
    "Hull FC",
    "Hull Kingston Rovers",
    "Leeds Rhinos",
    "Leigh Leopards",
    "Salford Red Devils",
    "St Helens",
    "Wakefield Trinity",
    "Warrington Wolves",
    "Wigan Warriors",
  ],
  peekQuintaSource: "item_caption",
};
