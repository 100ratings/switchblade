/**
 * @file booktest-books.js * @purpose Load/save Booktest library (fp_booktest_books) and sync grid DATA + lookup maps.
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 */

import { STORAGE_KEYS } from "./keys.js";
import * as Storage from "./storage.js";

const MAX_BOOKS = 6;

export function defaultBooktestState() {
  return {
    version: 1,
    activeBookId: "b0",
    books: [
      {
        id: "b0",
        name: "Livro 1",
        entries: [
          { page: "12", word: "garden", autoForce: false },
          { page: "47", word: "silver", autoForce: false },
        ],
      },
    ],
  };
}

export function parseBooktestState(raw) {
  if (!raw) return defaultBooktestState();
  try {
    const o = JSON.parse(raw);
    if (!o || o.version !== 1 || !Array.isArray(o.books))
      return defaultBooktestState();
    let books = o.books
      .slice(0, MAX_BOOKS)
      .map((b, i) => ({
        id: String(b.id || `b${i}`),
        name: String(b.name || `Livro ${i + 1}`).slice(0, 80),
        entries: Array.isArray(b.entries)
          ? b.entries
              .map((e) => ({
                page: String(e.page ?? "").trim(),
                word: String(e.word ?? "").trim(),
                autoForce: !!(
                  e.autoForce ||
                  (e.forcePage && e.forceWord)
                ),
              }))
              .filter((e) => e.page && e.word)
          : [],
      }));
    if (books.length === 0) books = defaultBooktestState().books;
    let activeBookId = o.activeBookId;
    if (!books.some((b) => b.id === activeBookId)) activeBookId = books[0].id;
    return { version: 1, activeBookId, books };
  } catch {
    return defaultBooktestState();
  }
}

export function serializeBooktestState(state) {
  return JSON.stringify(state);
}

/**
 * Parse a text file for the booktest editor: one page–word pair per line, first comma separates
 * page from the rest; only the first whitespace-delimited word after the comma is used (e.g.
 * "100, echo chamber" → word "echo"). Lines starting with # are ignored.
 * @param {string} text
 * @returns {{ entries: Array<{ page: string, word: string, autoForce: boolean }>, skippedInvalid: number, skippedDup: number }}
 */
export function parseBooktestImportFileText(text) {
  const entries = [];
  const seen = {};
  let skippedInvalid = 0;
  let skippedDup = 0;
  const raw = String(text).replace(/^\uFEFF/, "");
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const ci = t.indexOf(",");
    if (ci < 0) {
      skippedInvalid++;
      continue;
    }
    const page = t.slice(0, ci).trim();
    const afterComma = t.slice(ci + 1).trim();
    const word = afterComma.split(/\s+/).filter(Boolean)[0] || "";
    if (!page || !word) {
      skippedInvalid++;
      continue;
    }
    if (seen[page]) {
      skippedDup++;
      continue;
    }
    seen[page] = true;
    entries.push({ page, word, autoForce: false });
  }
  return { entries, skippedInvalid, skippedDup };
}

/**
 * Mutates appState.DATA booktest_* and lookup maps used at runtime.
 * @param {object} appState
 * @param {ReturnType<typeof parseBooktestState>} bookState
 */
export function applyBooktestBooksToAppState(appState, bookState) {
  const book =
    bookState.books.find((b) => b.id === bookState.activeBookId) ||
    bookState.books[0];
  const entries = book.entries;
  const pageCols = 4;
  const pageRows = 6;
  const wordCols = 3;
  const wordRows = 6;
  const pageItems = entries.map((e) => e.page);
  const wordItems = entries.map((e) => e.word);
  const pageToWord = {};
  const wordToPage = {};
  entries.forEach((e) => {
    pageToWord[e.page] = e.word;
    if (wordToPage[e.word] === undefined) wordToPage[e.word] = e.page;
  });
  let forcePage = null;
  let forceWord = null;
  for (let fi = 0; fi < entries.length; fi++) {
    const e = entries[fi];
    if (e.autoForce) {
      forcePage = e.page;
      forceWord = e.word;
      break;
    }
  }
  appState._booktestForcePage = forcePage;
  appState._booktestForceWord = forceWord;
  if (!appState.DATA.booktest_pages)
    appState.DATA.booktest_pages = {
      items: [],
      gridCols: pageCols,
      gridRows: pageRows,
    };
  if (!appState.DATA.booktest_words)
    appState.DATA.booktest_words = {
      items: [],
      gridCols: wordCols,
      gridRows: wordRows,
    };
  appState.DATA.booktest_pages.items = pageItems.length ? pageItems : ["—"];
  appState.DATA.booktest_words.items = wordItems.length ? wordItems : ["—"];
  appState.DATA.booktest_pages.gridCols = appState.DATA.booktest_pages.cols =
    pageCols;
  appState.DATA.booktest_pages.gridRows = appState.DATA.booktest_pages.rows =
    pageRows;
  appState.DATA.booktest_words.gridCols = appState.DATA.booktest_words.cols =
    wordCols;
  appState.DATA.booktest_words.gridRows = appState.DATA.booktest_words.rows =
    wordRows;
  appState._booktestPageToWord = pageToWord;
  appState._booktestWordToPage = wordToPage;
  const p0 = appState.DATA.booktest_pages.items[0] || "—";
  const w0 = appState.DATA.booktest_words.items[0] || "—";
  if (appState.MODULE_STATES.booktest_pages) {
    appState.MODULE_STATES.booktest_pages.defaultForce = p0;
    appState.MODULE_STATES.booktest_pages.forceSeqIndex = -1;
    appState.MODULE_STATES.booktest_pages.forceSeqSig = null;
    appState.MODULE_STATES.booktest_pages.forceValue = p0;
  }
  if (appState.MODULE_STATES.booktest_words) {
    appState.MODULE_STATES.booktest_words.defaultForce = w0;
    appState.MODULE_STATES.booktest_words.forceSeqIndex = -1;
    appState.MODULE_STATES.booktest_words.forceSeqSig = null;
    appState.MODULE_STATES.booktest_words.forceValue = w0;
  }
}

export function loadBooktestStateFromStorage() {
  return parseBooktestState(Storage.getItem(STORAGE_KEYS.BOOKTEST_BOOKS));
}

export function saveBooktestStateToStorage(state) {
  Storage.setItem(
    STORAGE_KEYS.BOOKTEST_BOOKS,
    serializeBooktestState(state),
  );
}

export { MAX_BOOKS };
