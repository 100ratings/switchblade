/**
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * MEMDECK.js
 *
 * Core logic and stack data for Memdeck (MD) modes: named stacks plus USER (custom, persisted).
 * Each stack is 52 cards; position 1 = top of stack (1-based in API).
 *
 * @depends ./js/persistence/storage.js, ./js/persistence/keys.js
 */

import * as Storage from "./js/persistence/storage.js";
import { STORAGE_KEYS } from "./js/persistence/keys.js";

const MEMDECK = (function () {
  const STACKS = {
    mnemonica: [
      "4\u2663", "2\u2665", "7\u2666", "3\u2663", "4\u2665", "6\u2666", "A\u2660", "5\u2665", "9\u2660", "2\u2660",
      "Q\u2665", "3\u2666", "Q\u2663", "8\u2665", "6\u2660", "5\u2660", "9\u2665", "K\u2663", "2\u2666", "J\u2665",
      "3\u2660", "8\u2660", "6\u2665", "10\u2663", "5\u2666", "K\u2666", "2\u2663", "3\u2665", "8\u2666", "5\u2663",
      "K\u2660", "J\u2666", "8\u2663", "10\u2660", "K\u2665", "J\u2663", "7\u2660", "10\u2665", "A\u2666", "4\u2660",
      "7\u2665", "4\u2666", "A\u2663", "9\u2663", "J\u2660", "Q\u2666", "7\u2663", "Q\u2660", "10\u2666", "6\u2663",
      "A\u2665", "9\u2666",
    ],
    identity: [
      "7\u2666", "2\u2663", "4\u2660", "4\u2665", "K\u2663", "6\u2660", "9\u2665", "8\u2666", "Q\u2663", "A\u2666",
      "6\u2666", "3\u2663", "5\u2660", "5\u2665", "K\u2665", "7\u2660", "10\u2665", "9\u2666", "J\u2663", "A\u2660",
      "5\u2666", "4\u2663", "Q\u2660", "6\u2665", "K\u2660", "8\u2660", "Q\u2665", "10\u2666", "10\u2663", "A\u2665",
      "4\u2666", "5\u2663", "3\u2660", "7\u2665", "K\u2666", "9\u2660", "3\u2665", "J\u2666", "9\u2663", "A\u2663",
      "3\u2666", "6\u2663", "2\u2660", "8\u2665", "J\u2665", "10\u2660", "2\u2665", "Q\u2666", "8\u2663", "J\u2660",
      "2\u2666", "7\u2663",
    ],
    aronson: [
      "J\u2660", "K\u2663", "5\u2663", "2\u2665", "9\u2660", "A\u2660", "3\u2665", "6\u2663", "8\u2666", "A\u2663",
      "10\u2660", "5\u2665", "2\u2666", "K\u2666", "7\u2666", "8\u2663", "3\u2660", "A\u2666", "7\u2660", "5\u2660",
      "Q\u2666", "A\u2665", "8\u2660", "3\u2666", "7\u2665", "Q\u2665", "5\u2666", "7\u2663", "4\u2665", "K\u2665",
      "4\u2666", "10\u2666", "J\u2663", "J\u2665", "10\u2663", "J\u2666", "4\u2660", "10\u2665", "6\u2665", "3\u2663",
      "2\u2660", "9\u2665", "K\u2660", "6\u2660", "4\u2663", "8\u2665", "9\u2663", "Q\u2660", "6\u2666", "Q\u2663",
      "2\u2663", "9\u2666",
    ],
    si_stebbins: [
      "3\u2663", "6\u2665", "9\u2660", "Q\u2666", "2\u2663", "5\u2665", "8\u2660", "J\u2666", "A\u2663", "4\u2665",
      "7\u2660", "10\u2666", "K\u2663", "3\u2665", "6\u2660", "9\u2666", "Q\u2663", "2\u2665", "5\u2660", "8\u2666",
      "J\u2663", "A\u2665", "4\u2660", "7\u2666", "10\u2663", "K\u2665", "3\u2660", "6\u2666", "9\u2663", "Q\u2665",
      "2\u2660", "5\u2666", "8\u2663", "J\u2665", "A\u2660", "4\u2666", "7\u2663", "10\u2665", "K\u2660", "3\u2666",
      "6\u2663", "9\u2665", "Q\u2660", "2\u2666", "5\u2663", "8\u2665", "J\u2660", "A\u2666", "4\u2663", "7\u2665",
      "10\u2660", "K\u2666",
    ],
    redford: [
      "Q\u2665", "2\u2660", "5\u2666", "8\u2663", "J\u2665", "K\u2660", "10\u2665", "7\u2663", "4\u2666", "A\u2660",
      "8\u2665", "5\u2663", "2\u2666", "Q\u2660", "9\u2665", "6\u2663", "3\u2666", "10\u2660", "7\u2665", "4\u2663",
      "A\u2666", "J\u2660", "9\u2660", "6\u2665", "3\u2663", "K\u2666", "Q\u2666", "10\u2666", "7\u2660", "4\u2665",
      "A\u2663", "J\u2666", "8\u2660", "5\u2665", "2\u2663", "2\u2665", "Q\u2663", "9\u2666", "6\u2660", "3\u2665",
      "K\u2663", "4\u2660", "A\u2665", "J\u2663", "8\u2666", "5\u2660", "3\u2660", "K\u2665", "10\u2663", "7\u2666",
      "6\u2666", "9\u2663",
    ],
    breakthrough: [
      "A\u2660", "3\u2660", "7\u2666", "5\u2665", "Q\u2663", "A\u2663", "5\u2660", "J\u2665", "J\u2660", "Q\u2666",
      "2\u2666", "8\u2663", "6\u2660", "K\u2665", "2\u2665", "6\u2666", "3\u2666", "10\u2660", "8\u2666", "7\u2663",
      "4\u2660", "9\u2666", "9\u2663", "8\u2665", "5\u2666", "A\u2666", "6\u2665", "A\u2665", "4\u2666", "Q\u2660",
      "Q\u2665", "K\u2663", "3\u2663", "9\u2665", "7\u2660", "2\u2660", "5\u2663", "K\u2666", "4\u2665", "10\u2663",
      "10\u2666", "J\u2660", "10\u2665", "9\u2660", "6\u2663", "2\u2663", "7\u2665", "3\u2665", "8\u2660", "4\u2663",
      "J\u2666", "K\u2666",
    ],
    "8kings": [
      "8\u2663", "K\u2665", "3\u2660", "10\u2666", "2\u2663", "7\u2665", "9\u2660", "5\u2666", "Q\u2663", "4\u2665",
      "A\u2660", "6\u2666", "J\u2663", "8\u2665", "K\u2660", "3\u2666", "10\u2663", "2\u2665", "7\u2660", "9\u2666",
      "5\u2663", "Q\u2665", "4\u2660", "A\u2666", "6\u2663", "J\u2665", "8\u2660", "K\u2666", "3\u2663", "10\u2665",
      "2\u2660", "7\u2666", "9\u2663", "5\u2665", "Q\u2660", "4\u2666", "A\u2663", "6\u2665", "J\u2660", "8\u2666",
      "K\u2663", "3\u2665", "10\u2660", "2\u2666", "7\u2663", "9\u2665", "5\u2660", "Q\u2666", "4\u2663", "A\u2665",
      "6\u2660", "J\u2666",
    ],
  };

  const FULL_DECK_SET = new Set(STACKS.mnemonica);

  function getStackKey(modeName) {
    if (!modeName) return null;
    if (modeName.startsWith("memdeck_")) {
      return modeName.replace("memdeck_", "");
    }
    return null;
  }

  function standardizeCardInner(card) {
    if (!card) return null;
    if (
      card.includes("\u2665") ||
      card.includes("\u2666") ||
      card.includes("\u2660") ||
      card.includes("\u2663")
    ) {
      return card;
    }
    const suitMap = { H: "\u2665", D: "\u2666", S: "\u2660", C: "\u2663" };
    const lastChar = card.slice(-1).toUpperCase();
    if (suitMap[lastChar]) {
      return card.slice(0, -1).toUpperCase() + suitMap[lastChar];
    }
    return card;
  }

  /**
   * @param {unknown} arr
   * @returns {arr is string[]}
   */
  function validateUserStackArray(arr) {
    if (!Array.isArray(arr) || arr.length !== 52) return false;
    const seen = new Set();
    for (let i = 0; i < arr.length; i++) {
      const sc = standardizeCardInner(String(arr[i]));
      if (!sc || !FULL_DECK_SET.has(sc) || seen.has(sc)) return false;
      seen.add(sc);
    }
    return seen.size === 52;
  }

  function loadPersistedUserStackOrDefault() {
    const raw = Storage.getItem(STORAGE_KEYS.MEMDECK_USER_STACK);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (validateUserStackArray(parsed)) {
          return parsed.map((c) => standardizeCardInner(c));
        }
      } catch {
        /* ignore */
      }
    }
    return STACKS.mnemonica.slice();
  }

  /**
   * @param {string} modeName
   * @returns {string[]|null}
   */
  function getStackArray(modeName) {
    const stackKey = getStackKey(modeName);
    if (!stackKey) return null;
    if (stackKey === "user") {
      return loadPersistedUserStackOrDefault();
    }
    const st = STACKS[stackKey];
    return st || null;
  }

  return {
    isMemdeckMode: function (modeName) {
      return !!getStackKey(modeName);
    },

    getCardAtPosition: function (modeName, position) {
      const stack = getStackArray(modeName);
      if (!stack || position < 1 || position > stack.length) return null;
      return stack[position - 1];
    },

    standardizeCard: function (card) {
      return standardizeCardInner(card);
    },

    getPositionOfCard: function (modeName, card) {
      const stack = getStackArray(modeName);
      if (!stack || !card) return null;
      const standardizedCard = standardizeCardInner(card);
      const index = stack.indexOf(standardizedCard);
      return index !== -1 ? index + 1 : null;
    },

    getCardAtPositionWithOffset: function (modeName, position, offset) {
      const stack = getStackArray(modeName);
      if (!stack || position < 1 || position > stack.length) return null;
      let adjustedIndex = ((position - 1) + offset) % stack.length;
      if (adjustedIndex < 0) adjustedIndex += stack.length;
      return stack[adjustedIndex];
    },

    getPositionOfCardWithOffset: function (modeName, card, offset) {
      const stack = getStackArray(modeName);
      if (!stack || !card) return null;
      const standardizedCard = standardizeCardInner(card);
      const actualIndex = stack.indexOf(standardizedCard);
      if (actualIndex === -1) return null;
      let offsetPosition = actualIndex - offset;
      if (offsetPosition < 0) offsetPosition += stack.length;
      return offsetPosition + 1;
    },

    getOffsetStack: function (modeName, offset) {
      const stack = getStackArray(modeName);
      if (!stack || !stack.length) return [];
      const validOffset = ((offset % stack.length) + stack.length) % stack.length;
      return [...stack.slice(validOffset), ...stack.slice(0, validOffset)];
    },

    getRelevantModules: function () {
      return ["cards", "numbers"];
    },

    getStackOptions: function () {
      return [
        { val: "memdeck_mnemonica", label: "Mnemonica", emoji: "\u{1F3BB}" },
        { val: "memdeck_identity", label: "Identity", emoji: "\u{1F52E}" },
        { val: "memdeck_aronson", label: "Aronson", emoji: "\u{1F9E0}" },
        { val: "memdeck_si_stebbins", label: "SiStebbins", emoji: "3\uFE0F\u20E3" },
        { val: "memdeck_redford", label: "Redford", emoji: "\u{1F3A9}" },
        { val: "memdeck_breakthrough", label: "Breakthrough", emoji: "\u{1F9EE}" },
        { val: "memdeck_8kings", label: "8Kings", emoji: "\u{1F451}" },
        { val: "memdeck_user", label: "Personalizado", emoji: "\u{1F4DD}" },
      ];
    },

    /**
     * Current effective USER stack (persisted valid deck or Mnemonica copy).
     * @returns {string[]}
     */
    getUserStack: function () {
      return loadPersistedUserStackOrDefault().slice();
    },

    /**
     * @param {string[]} cards length 52, each a valid playing card
     * @returns {boolean}
     */
    setUserStack: function (cards) {
      if (!validateUserStackArray(cards)) return false;
      const norm = cards.map((c) => standardizeCardInner(c));
      Storage.setItem(STORAGE_KEYS.MEMDECK_USER_STACK, JSON.stringify(norm));
      return true;
    },
  };
})();

if (typeof window !== "undefined") {
  window.MEMDECK = MEMDECK;
}

export default MEMDECK;
export { MEMDECK };
