/**
 * @file nfl.js
 * @purpose Theme data: NFL teams (grid content definition).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends assets/images/nfl.webp, ./sport-team-colors.js
 * @sideEffects None.
 *
 * Logo sprite: 8×4 sheet, 32 teams row-by-row (left-to-right, top-to-bottom).
 */
import { NFL_TEAM_COLORS } from "./sport-team-colors.js";

export const NFL_TILE_REVISION = "nfl-v3";

export const nflTheme = {
  src: "assets/images/nfl.webp",
  cols: 8,
  rows: 4,
  gridCols: 3,
  gridRows: 6,
  logoScale: 0.8,
  teamColors: NFL_TEAM_COLORS,
  items: [
    "Arizona Cardinals",
    "Atlanta Falcons",
    "Baltimore Ravens",
    "Buffalo Bills",
    "Carolina Panthers",
    "Chicago Bears",
    "Cincinnati Bengals",
    "Cleveland Browns",
    "Dallas Cowboys",
    "Denver Broncos",
    "Detroit Lions",
    "Green Bay Packers",
    "Houston Texans",
    "Indianapolis Colts",
    "Jacksonville Jaguars",
    "Kansas City Chiefs",
    "Las Vegas Raiders",
    "Los Angeles Chargers",
    "Los Angeles Rams",
    "Miami Dolphins",
    "Minnesota Vikings",
    "New England Patriots",
    "New Orleans Saints",
    "New York Giants",
    "New York Jets",
    "Philadelphia Eagles",
    "Pittsburgh Steelers",
    "San Francisco 49ers",
    "Seattle Seahawks",
    "Tampa Bay Buccaneers",
    "Tennessee Titans",
    "Washington Commanders",
  ],
  peekQuintaSource: "item_caption",
};
