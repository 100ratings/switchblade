/**
 * @file football-nations.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Theme data: World Cup nations (grid content definition).
 * @depends assets/images/flags.webp
 * @sideEffects None.
 *
 * Flag sprite layout: 48 nations on one 8×6 sheet (flags only — tile chrome is CSS).
 * Items are read row-by-row, left-to-right.
 */
export const FOOTBALL_NATIONS_TILE_REVISION = "football-flags-composite-v11";

export const footballNationsTheme = {
  src: "assets/images/flags.webp",
  cols: 8,
  rows: 6,
  gridCols: 3,
  gridRows: 6,
  flagFill: true,
  items: [
    "Algeria",
    "Argentina",
    "Australia",
    "Austria",
    "Belgium",
    "Bosnia and Herzegovina",
    "Brazil",
    "Canada",
    "Cape Verde",
    "Colombia",
    "Croatia",
    "Curacao",
    "Czechia",
    "DR Congo",
    "Ecuador",
    "Egypt",
    "England",
    "France",
    "Germany",
    "Ghana",
    "Haiti",
    "Iran",
    "Iraq",
    "Ivory Coast",
    "Japan",
    "Jordan",
    "Mexico",
    "Morocco",
    "Netherlands",
    "New Zealand",
    "Norway",
    "Panama",
    "Paraguay",
    "Portugal",
    "Qatar",
    "Saudi Arabia",
    "Scotland",
    "Senegal",
    "South Africa",
    "South Korea",
    "Spain",
    "Sweden",
    "Switzerland",
    "Tunisia",
    "Turkey",
    "United States",
    "Uruguay",
    "Uzbekistan",
  ],
  peekQuintaSource: "item_caption",
};
