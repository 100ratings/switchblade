/**
 * @file fmp.js
 * @purpose Theme shell for FMP (4×4 per-cell photos). Session swaps album pages.
 * @depends None.
 * @sideEffects None until FMP session applies a page.
 */

const STEMS = [
  "balloon",
  "boat",
  "boy",
  "cat",
  "corridor",
  "dog",
  "doghat",
  "donuts",
  "horse",
  "kitchen",
  "laundrette",
  "leaf",
  "market",
  "noodles",
  "rice",
  "tacos",
];

export const fmpTheme = {
  perCellBlobs: true,
  gridCols: 4,
  gridRows: 4,
  items: STEMS.slice(),
  _objectUrls: STEMS.map((stem) => `assets/fmp/${stem}-source.webp`),
  peekQuintaSource: "item_caption",
};
