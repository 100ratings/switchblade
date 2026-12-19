/**
 * @file mode-controller.js * @purpose Extension point for operational modes (Quinta, PATEO, memdeck, MAX, …).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends None at runtime (receives appState from caller).
 * @sideEffects None unless hooks are extended.
 *
 * Today this is a thin shell: app logic still lives in app-main.js. New behaviour
 * should be added as methods here and called from the corresponding hooks in app-main.
 */

/**
 * @typedef {object} AppStateRef
 * @description Same shape as legacy appState (incrementally extracted).
 */

export function createModeRuntime() {
  return {
    /**
     * Invoked after user picks an operational mode from settings.
     * @param {AppStateRef} appState
     */
    onOperationalModeApplied(appState) {
      void appState;
      // Example future: if (appState.operationalMode === "quinta") { ... }
    },

    /**
     * Invoked after grid shuffle pipeline completes (hook for future extraction).
     * @param {AppStateRef} appState
     */
    afterShuffle(appState) {
      void appState;
    },
  };
}
