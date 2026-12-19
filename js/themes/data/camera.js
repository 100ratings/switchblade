/**
 * @file camera.js * @purpose One camera photo split into a 4×6 grid of JPEG tiles (IndexedDB).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends None.
 * @sideEffects None until runtime persistence fills `items` / `_objectUrls`.
 */

const PL = "(No photo)";

export const cameraTheme = {
  perCellBlobs: true,
  gridCols: 4,
  gridRows: 6,
  items: Array.from({ length: 24 }, () => PL),
  _objectUrls: Array(24).fill(null),
  peekQuintaSource: "item_caption",
};

/**
 * @param {any} slot `appState.DATA.camera`
 */
export function ensureCameraGridShape(slot) {
  if (!slot || !slot.perCellBlobs) return;
  if (!Array.isArray(slot.items) || slot.items.length !== 24) {
    slot.items = Array.from({ length: 24 }, () => PL);
  }
  if (!Array.isArray(slot._objectUrls) || slot._objectUrls.length !== 24) {
    slot._objectUrls = Array(24).fill(null);
  }
}
