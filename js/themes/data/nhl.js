/**
 * @file nhl.js
 * @purpose Theme data: NHL teams (grid content definition).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends assets/images/nhl.webp, ./sport-team-colors.js
 * @sideEffects None.
 *
 * Logo sprite: 8×4 sheet, 32 teams row-by-row (left-to-right, top-to-bottom).
 */
import { NHL_TEAM_COLORS } from "./sport-team-colors.js";

export const NHL_TILE_REVISION = "nhl-v2";

export const nhlTheme = {
  src: "assets/images/nhl.webp",
  cols: 8,
  rows: 4,
  gridCols: 3,
  gridRows: 6,
  logoScale: 0.8,
  teamColors: NHL_TEAM_COLORS,
  items: [
    "Anaheim Ducks",
    "Boston Bruins",
    "Buffalo Sabres",
    "Calgary Flames",
    "Carolina Hurricanes",
    "Chicago Blackhawks",
    "Colorado Avalanche",
    "Columbus Blue Jackets",
    "Dallas Stars",
    "Detroit Red Wings",
    "Edmonton Oilers",
    "Florida Panthers",
    "Los Angeles Kings",
    "Minnesota Wild",
    "Montreal Canadiens",
    "Nashville Predators",
    "New Jersey Devils",
    "New York Islanders",
    "New York Rangers",
    "Ottawa Senators",
    "Philadelphia Flyers",
    "Pittsburgh Penguins",
    "San Jose Sharks",
    "Seattle Kraken",
    "St. Louis Blues",
    "Tampa Bay Lightning",
    "Toronto Maple Leafs",
    "Utah Hockey Club",
    "Vancouver Canucks",
    "Vegas Golden Knights",
    "Washington Capitals",
    "Winnipeg Jets",
  ],
  peekQuintaSource: "item_caption",
};
