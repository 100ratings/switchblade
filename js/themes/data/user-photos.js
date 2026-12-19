/**
 * @file user-photos.js * @purpose Theme shell for user_photos (per-cell image blobs; data loaded from IndexedDB).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends None.
 * @sideEffects None until persistence merges runtime `items` and `_objectUrls`.
 */
export const userPhotosTheme = {
  perCellBlobs: true,
  gridCols: 4,
  gridRows: 6,
  items: ["(Add photos: Select theme → My photos → Edit)"],
  _objectUrls: [null],
  peekQuintaSource: "item_caption",
};
