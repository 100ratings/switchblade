/**
 * @file mlb.js
 * @purpose Theme data: MLB teams (grid content definition).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends assets/images/mlb.webp, ./sport-team-colors.js
 * @sideEffects None.
 *
 * Logo sprite: 6×5 sheet, 30 teams row-by-row (left-to-right, top-to-bottom).
 */
import { MLB_TEAM_COLORS } from "./sport-team-colors.js";

export const MLB_TILE_REVISION = "mlb-v2";

export const mlbTheme = {
  src: "assets/images/mlb.webp",
  cols: 6,
  rows: 5,
  gridCols: 3,
  gridRows: 6,
  logoScale: 0.8,
  teamColors: MLB_TEAM_COLORS,
  items: [
    "Arizona Diamondbacks",
    "Atlanta Braves",
    "Baltimore Orioles",
    "Boston Red Sox",
    "Chicago Cubs",
    "Chicago White Sox",
    "Cincinnati Reds",
    "Cleveland Guardians",
    "Colorado Rockies",
    "Detroit Tigers",
    "Houston Astros",
    "Kansas City Royals",
    "Los Angeles Angels",
    "Los Angeles Dodgers",
    "Miami Marlins",
    "Milwaukee Brewers",
    "Minnesota Twins",
    "New York Mets",
    "New York Yankees",
    "Oakland Athletics",
    "Philadelphia Phillies",
    "Pittsburgh Pirates",
    "San Diego Padres",
    "San Francisco Giants",
    "Seattle Mariners",
    "St. Louis Cardinals",
    "Tampa Bay Rays",
    "Texas Rangers",
    "Toronto Blue Jays",
    "Washington Nationals",
  ],
  peekQuintaSource: "item_caption",
};
