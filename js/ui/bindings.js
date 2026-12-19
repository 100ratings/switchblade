/**
 * @file bindings.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Stable namespace for UI entry points (LLM-friendly); HTML onclick may still call globals.
 * @depends js/app-main.js must have run (dynamic import after unlock) so window.* handlers exist.
 * @sideEffects Sets window.SwitchbladeUI.
 */

/**
 * Binds documented aliases. openThemeSelector mirrors openModuleSelector (product vocabulary: theme).
 */
export function bindSwitchbladeUINamespace() {
  const w = window;
  // NOTE (footgun): This file only aliases handlers that are attached by `js/app-main.js`
  // (e.g. `window.installPWA`, `window.openSubModal`, etc). If you call
  // `bindSwitchbladeUINamespace()` before app-main has run, or if you start wiring HTML
  // to `SwitchbladeUI.*` earlier in boot, clicks can throw "is not a function".
  // Keep the bind call after app-main initialization, or add guards here.
  w.SwitchbladeUI = {
    dismissPWABanner: (...a) => w.dismissPWABanner(...a),
    installPWA: (...a) => w.installPWA(...a),
    openModuleSelector: (...a) => w.openModuleSelector(...a),
    openThemeSelector: (...a) => w.openModuleSelector(...a),
    openModeSelector: (...a) => w.openModeSelector(...a),
    openUserMemdeckEditor: (...a) => w.openUserMemdeckEditor(...a),
    closeUserMemdeckEditor: (...a) => w.closeUserMemdeckEditor(...a),
    saveUserMemdeckEditor: (...a) => w.saveUserMemdeckEditor(...a),
    openUserPhotosEditor: (...a) => w.openUserPhotosEditor(...a),
    closeUserPhotosEditor: (...a) => w.closeUserPhotosEditor(...a),
    saveUserPhotosEditor: (...a) => w.saveUserPhotosEditor(...a),
    openCameraCapture: (...a) => w.openCameraCapture(...a),
    closeCameraCapture: (...a) => w.closeCameraCapture(...a),
    cameraCaptureShutter: (...a) => w.cameraCaptureShutter(...a),
    cameraCaptureFlip: (...a) => w.cameraCaptureFlip(...a),
    cameraShutterInGrid: (...a) => w.cameraShutterInGrid(...a),
    cameraFlipInGrid: (...a) => w.cameraFlipInGrid(...a),
    cameraResetPuzzle: (...a) => w.cameraResetPuzzle(...a),
    cameraNewPhotoInGrid: (...a) => w.cameraNewPhotoInGrid(...a),
    performShuffle: (...a) => w.performShuffle(...a),
    openBooktestEditor: (...a) => w.openBooktestEditor(...a),
    closeBooktestEditor: (...a) => w.closeBooktestEditor(...a),
    saveBooktestEditor: (...a) => w.saveBooktestEditor(...a),
    openSubModal: (...a) => w.openSubModal(...a),
    closeSubModal: (...a) => w.closeSubModal(...a),
    saveSettings: (...a) => w.saveSettings(...a),
    factoryReset: (...a) => w.factoryReset(...a),
    checkForUpdate: (...a) => w.checkForUpdate(...a),
    repairSwitchbladeInstall: (...a) => w.repairSwitchbladeInstall(...a),
    openCreditsModal: (...a) => w.openCreditsModal(...a),
    closeCreditsModal: (...a) => w.closeCreditsModal(...a),
    closeAddonPurchaseModal: (...a) => w.closeAddonPurchaseModal(...a),
    applySettingsUnlockCode: (...a) => w.applySettingsUnlockCode(...a),
    openReorderModal: (...a) => w.openReorderModal(...a),
    closeReorderModal: (...a) => w.closeReorderModal(...a),
    openCustomModal: (...a) => w.openCustomModal(...a),
    saveCustomList: (...a) => w.saveCustomList(...a),
    closeCustomModal: (...a) => w.closeCustomModal(...a),
    openForceItemModal: (...a) => w.openForceItemModal(...a),
    closeForceItemModal: (...a) => w.closeForceItemModal(...a),
    applySelectedTheme: (...a) => w.applySelectedTheme(...a),
    addForceItemSlot: (...a) => w.addForceItemSlot(...a),
    saveForceItems: (...a) => w.saveForceItems(...a),
    exportConfig: (...a) => w.exportConfig(...a),
    triggerImport: (...a) => w.triggerImport(...a),
    resetPeekHistory: (...a) => w.resetPeekHistory(...a),
    closePeekHistoryModal: (...a) => w.closePeekHistoryModal(...a),
    openBtnConfigModal: (...a) => w.openBtnConfigModal(...a),
    closeBtnConfigModal: (...a) => w.closeBtnConfigModal(...a),
    saveBtnConfig: (...a) => w.saveBtnConfig(...a),
    setBtnStyle: (...a) => w.setBtnStyle(...a),
    setTextSize: (...a) => w.setTextSize(...a),
    setIconSize: (...a) => w.setIconSize(...a),
    setGridModifier: (...a) => w.setGridModifier(...a),
    handleModeChange: (...a) => w.handleModeChange(...a),
    selectOpMode: (...a) => w.selectOpMode(...a),
    closeUrbanShamanZoom: (...a) => w.closeUrbanShamanZoom(...a),
    openSpriteZoomOverlay: (...a) => w.openSpriteZoomOverlay(...a),
  };
}
