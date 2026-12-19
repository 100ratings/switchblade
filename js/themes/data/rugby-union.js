/**
 * @file rugby-union.js
 * @purpose Theme data: Gallagher Premiership rugby union clubs (grid content definition).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends assets/images/rugby-union.webp, ./sport-team-colors.js
 * @sideEffects None.
 *
 * Logo sprite: 5×2 sheet, 10 clubs row-by-row (left-to-right, top-to-bottom).
 */
import { RUGBY_UNION_TEAM_COLORS } from "./sport-team-colors.js";

export const RUGBY_UNION_TILE_REVISION = "rugby-union-v1";

export const rugbyUnionTheme = {
  src: "assets/images/rugby-union.webp",
  cols: 5,
  rows: 2,
  gridCols: 3,
  gridRows: 6,
  logoScale: 0.8,
  teamColors: RUGBY_UNION_TEAM_COLORS,
  items: [
    "Bath Rugby",
    "Bristol Rugby",
    "Exeter Chiefs",
    "Gloucester Rugby",
    "Harlequins",
    "Leicester Tigers",
    "Newcastle Falcons",
    "Northampton Saints",
    "Sale Sharks",
    "Saracens",
  ],
  peekQuintaSource: "item_caption",
};
