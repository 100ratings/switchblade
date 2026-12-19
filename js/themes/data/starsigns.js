/**
 * @file starsigns.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Theme data: starsigns (grid content definition).
 * @depends None.
 * @sideEffects None.
 */
const STARSIGN_ENTRIES = [
  { appState: "\u2648", n: "Aries", dates: "21 de março a 19 de abril" },
  { appState: "\u2649", n: "Taurus", dates: "20 de abril a 20 de maio" },
  { appState: "\u264A", n: "Gemini", dates: "21 de maio a 20 de junho" },
  { appState: "\u264B", n: "Cancer", dates: "21 de junho a 22 de julho" },
  { appState: "\u264C", n: "Leo", dates: "23 de julho a 22 de agosto" },
  { appState: "\u264D", n: "Virgo", dates: "23 de agosto a 22 de setembro" },
  { appState: "\u264E", n: "Libra", dates: "23 de setembro a 22 de outubro" },
  { appState: "\u264F", n: "Scorpio", dates: "23 de outubro a 22 de novembro" },
  { appState: "\u2650", n: "Sagittarius", dates: "23 de novembro a 21 de dezembro" },
  { appState: "\u2651", n: "Capricorn", dates: "22 de dezembro a 19 de janeiro" },
  { appState: "\u2652", n: "Aquarius", dates: "20 de janeiro a 19 de fevereiro" },
  { appState: "\u2653", n: "Pisces", dates: "20 de fevereiro a 20 de março" },
];

/** Name → date range; used by PATEO star-sign tiles when theme items lack `dates`. */
export const STARSIGN_ZODIAC_DATES = Object.fromEntries(
  STARSIGN_ENTRIES.map((e) => [e.n, e.dates]),
);

export const starsignsTheme = {
  gridCols: 4,
  gridRows: 6,
  items: STARSIGN_ENTRIES.map(({ appState, n, dates }) => ({ appState, n, dates })),
  peekQuintaSource: "item_caption",
};
