/**
 * @file nba.js
 * @purpose Theme data: NBA teams (grid content definition).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends assets/images/nba.webp, ./sport-team-colors.js
 * @sideEffects None.
 *
 * Logo sprite: 6×5 sheet, 30 teams row-by-row (left-to-right, top-to-bottom).
 */
import { NBA_TEAM_COLORS } from "./sport-team-colors.js";

export const NBA_TILE_REVISION = "nba-v2";

export const nbaTheme = {
  src: "assets/images/nba.webp",
  cols: 6,
  rows: 5,
  gridCols: 3,
  gridRows: 6,
  logoScale: 0.8,
  teamColors: NBA_TEAM_COLORS,
  items: [
    "Atlanta Hawks",
    "Brooklyn Nets",
    "Boston Celtics",
    "Charlotte Hornets",
    "Chicago Bulls",
    "Cleveland Cavaliers",
    "Dallas Mavericks",
    "Denver Nuggets",
    "Detroit Pistons",
    "Golden State Warriors",
    "Houston Rockets",
    "Indiana Pacers",
    "LA Clippers",
    "Los Angeles Lakers",
    "Memphis Grizzlies",
    "Miami Heat",
    "Milwaukee Bucks",
    "Minnesota Timberwolves",
    "New Orleans Pelicans",
    "New York Knicks",
    "Oklahoma City Thunder",
    "Orlando Magic",
    "Philadelphia 76ers",
    "Phoenix Suns",
    "Portland Trail Blazers",
    "Sacramento Kings",
    "San Antonio Spurs",
    "Toronto Raptors",
    "Utah Jazz",
    "Washington Wizards",
  ],
  peekQuintaSource: "item_caption",
};
