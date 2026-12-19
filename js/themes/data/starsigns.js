/**
 * @file starsigns.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Theme data: starsigns (grid content definition).
 * @depends None.
 * @sideEffects None.
 */
const STARSIGN_ENTRIES = [
  { appState: "\u2648", n: "Aries", dates: "March 21 \u2013 April 19" },
  { appState: "\u2649", n: "Taurus", dates: "April 20 \u2013 May 20" },
  { appState: "\u264A", n: "Gemini", dates: "May 21 \u2013 June 20" },
  { appState: "\u264B", n: "Cancer", dates: "June 21 \u2013 July 22" },
  { appState: "\u264C", n: "Leo", dates: "July 23 \u2013 August 22" },
  { appState: "\u264D", n: "Virgo", dates: "August 23 \u2013 September 22" },
  { appState: "\u264E", n: "Libra", dates: "September 23 \u2013 October 22" },
  { appState: "\u264F", n: "Scorpio", dates: "October 23 \u2013 November 22" },
  { appState: "\u2650", n: "Sagittarius", dates: "November 23 \u2013 December 21" },
  { appState: "\u2651", n: "Capricorn", dates: "December 22 \u2013 January 19" },
  { appState: "\u2652", n: "Aquarius", dates: "January 20 \u2013 February 19" },
  { appState: "\u2653", n: "Pisces", dates: "February 20 \u2013 March 20" },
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
