# Switchblade — self-hosted copy

This is the Switchblade web-app build **4.2.447**, copied from the supplied site bundle and its same-origin static resources. The key-entry/license gate and feature-entitlement restrictions have been removed for this self-hosted copy; the original UI, scripts, styles, data, icons, and offline worker are retained.

## GitHub Pages

1. In the repository, open **Settings → Pages** and publish from the `main` branch, `/ (root)`.
2. Open the published HTTPS URL once while online. Service workers do not work from `file://` and generally require HTTPS.
3. Open **Settings → Utilities → Offline Ready Status** and let the app finish caching its core files and feature packs before testing Airplane mode.

Airplane mode cannot perform a first-time download: visit once online so the browser can install and cache the app. Later launches can use the local service-worker cache without checking or entering a license key.
