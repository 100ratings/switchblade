/**
 * @file lgbt-history.js
 * @purpose Theme data: LGBT History (5×5 portrait spritesheet, zoom biographies).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends ./lgbt-history-details.js, assets/images/LGBThistory.webp
 * @sideEffects None.
 */
import { lgbtHistoryItemAnnotations } from "./lgbt-history-details.js";

export const lgbtHistoryTheme = {
  sources: [{ src: "assets/images/LGBThistory.webp", cols: 5, rows: 5 }],
  gridCols: 4,
  gridRows: 6,
  itemAnnotations: lgbtHistoryItemAnnotations,
  items: [
    "Karl Heinrich Ulrichs",
    "Magnus Hirschfeld",
    "Lili Elbe",
    "Christine Jorgensen",
    "Bayard Rustin",
    "Marsha P. Johnson",
    "Sylvia Rivera",
    "Stormé DeLarverie",
    "Brenda Howard",
    "Dick Leitsch",
    "Harvey Milk",
    "José Sarria",
    "Barney Frank",
    "Tammy Baldwin",
    "Gilbert Baker",
    "James Baldwin",
    "Audre Lorde",
    "Oscar Wilde",
    "Alan Turing",
    "Larry Kramer",
    "Michael Dillon",
    "Lou Sullivan",
    "Simon Nkoli",
    "Barbara Gittings",
    "Edie Windsor",
  ],
  peekQuintaSource: "item_caption",
};
