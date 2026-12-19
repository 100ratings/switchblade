/**
 * @file fish.js * @purpose Theme data: fish (two 5×5 sprite sheets, names + optional zoom annotations).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends ./fish-details.js
 * @sideEffects None.
 */
import { fishItemAnnotations } from "./fish-details.js";

export const fishTheme = {
  sources: [
    { src: "assets/images/fish1.webp", cols: 5, rows: 5 },
    { src: "assets/images/fish2.webp", cols: 5, rows: 5 },
  ],
  gridCols: 4,
  gridRows: 6,
  /** Maps item label → full detail line for the sprite zoom overlay (see app-main openSpriteZoomOverlay). */
  itemAnnotations: fishItemAnnotations,
  items: [
    "Largemouth Bass",
    "Rainbow Trout",
    "Channel Catfish",
    "Northern Pike",
    "Arapaima",
    "Black Crappie",
    "Walleye",
    "Smallmouth Bass",
    "Yellow Perch",
    "Muskellunge (Muskie)",
    "White Crappie",
    "Bullhead Catfish",
    "Lake Trout",
    "Sauger",
    "Rock Bass",
    "Brook Trout",
    "Sockeye Salmon",
    "Arctic Grayling",
    "White Sturgeon",
    "Paddlefish",
    "Chain Pickerel",
    "Flathead Catfish",
    "Pumpkinseed Sunfish",
    "Chinook Salmon",
    "Common Carp",
    "Moorish Idol",
    "Yellow Tang",
    "Potato Grouper",
    "Royal Gramma",
    "Blue Tang",
    "Mandarinfish",
    "Powder Blue Tang",
    "Banggai Cardinalfish",
    "Flame Angelfish",
    "Coral Grouper",
    "Red Lionfish",
    "Achilles Tang",
    "Scrawled Filefish",
    "Copperband Butterflyfish",
    "Orbicular Cardinalfish",
    "Emperor Angelfish",
    "Humpback Anglerfish",
    "Crosshatch Triggerfish",
    "Picasso Triggerfish",
    "Fangtooth Fish",
    "Moray Eel",
    "Gulper Eel",
    "Two-Band Anemonefish",
    "Ocellaris Clownfish",
    "Six-Line Wrasse",
  ],
  peekQuintaSource: "item_caption",
};
