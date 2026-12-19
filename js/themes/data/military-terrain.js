/**
 * @file military-terrain.js * @purpose Theme data: MIKE add-on terrain grid (single 5×5 sprite sheet).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends None.
 * @sideEffects None.
 */

export const militaryTerrainTheme = {
  sources: [{ src: "assets/images/militaryterrain.webp", cols: 5, rows: 5 }],
  gridCols: 4,
  gridRows: 6,
  items: [
    "Tundra",
    "Salt Flat",
    "Dense Jungle",
    "Urban Canyon (High-rise District)",
    "Mangrove Swamp",
    "Arid Desert",
    "Archipelago",
    "Subterranean Tunnel Network",
    "Alpine Tundra",
    "Industrial Wasteland",
    "Boreal Forest (Taiga)",
    "Agricultural Terrace",
    "Open Savannah",
    "Rocky Plateau",
    "Glacier",
    "Floating Shanty Town",
    "Karst Topography (Limestone Caves)",
    "Artificial Island",
    "Sunken City",
    "Highland Moor",
    "Scrubland",
    "Landfill/Mound",
    "Coastal Cliff",
    "Ruined Megastructure",
    "Canyonlands",
  ],
  peekQuintaSource: "item_caption",
};

