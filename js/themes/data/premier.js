/**
 * @file premier.js
 * @purpose Theme data: Premier League clubs (grid content definition).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends assets/images/premiereship.webp, ./sport-team-colors.js
 * @sideEffects None.
 *
 * Logo sprite: 5×4 sheet, 20 clubs row-by-row (left-to-right, top-to-bottom).
 */
import { PREMIER_TEAM_COLORS } from "./sport-team-colors.js";

export const PREMIER_TILE_REVISION = "premier-v5";

export const premierTheme = {
  src: "assets/images/premiereship.webp",
  cols: 5,
  rows: 4,
  gridCols: 3,
  gridRows: 6,
  logoScale: 0.8,
  teamColors: PREMIER_TEAM_COLORS,
  items: [
    "Arsenal",
    "Aston Villa",
    "Bournemouth",
    "Brentford",
    "Brighton & Hove Albion",
    "Burnley",
    "Chelsea",
    "Crystal Palace",
    "Everton",
    "Fulham",
    "Leeds United",
    "Liverpool",
    "Manchester City",
    "Manchester United",
    "Newcastle United",
    "Nottingham Forest",
    "Sunderland",
    "Tottenham Hotspur",
    "West Ham United",
    "Wolverhampton Wanderers",
  ],
  peekQuintaSource: "item_caption",
};
