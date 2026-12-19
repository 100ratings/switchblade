/**
 * @file fmp-catalog.js
 * @purpose FMP source stems, tile URLs, and album titles.
 */

export const FMP_STEMS = [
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

export const FMP_TELL_SUFFIX = " \u00b7";
export const FMP_SOURCE_TITLE = "Photos";
export const FMP_ALBUM_TITLE = "Media";
export const FMP_ASSET_ROOT = "assets/fmp";

/** @type {null | { stems: string[], sourceUrl: (stem: string) => string, tileUrl: (stem: string, index1: number) => string, name?: string }} */
let _runtime = null;

export function applyFmpRuntimeCatalog(runtime) {
  _runtime =
    runtime && Array.isArray(runtime.stems) && runtime.stems.length
      ? runtime
      : null;
}

export function getFmpRuntimeCatalog() {
  return _runtime;
}

function activeStems() {
  return _runtime?.stems || FMP_STEMS;
}

export function fmpActiveStems() {
  return activeStems().slice();
}

export function fmpPadTile(index1) {
  return String(index1).padStart(2, "0");
}

export function fmpSourceUrl(stem) {
  if (_runtime && typeof _runtime.sourceUrl === "function") {
    return _runtime.sourceUrl(stem);
  }
  return `${FMP_ASSET_ROOT}/${stem}-source.webp`;
}

export function fmpTileUrl(stem, index1) {
  if (_runtime && typeof _runtime.tileUrl === "function") {
    return _runtime.tileUrl(stem, index1);
  }
  return `${FMP_ASSET_ROOT}/${stem}-${fmpPadTile(index1)}.webp`;
}

export function fmpSourceItems() {
  return activeStems().slice();
}

export function fmpSourceUrls() {
  return activeStems().map((stem) => fmpSourceUrl(stem));
}

export function fmpAlbumItems(stem) {
  return Array.from({ length: 16 }, (_, i) => `${stem}-${fmpPadTile(i + 1)}`);
}

export function fmpAlbumUrls(stem) {
  return Array.from({ length: 16 }, (_, i) => fmpTileUrl(stem, i + 1));
}

function fmpAllTilePool() {
  const pool = [];
  for (const stem of activeStems()) {
    for (let i = 1; i <= 16; i++) {
      pool.push({
        item: `${stem}-${fmpPadTile(i)}`,
        url: fmpTileUrl(stem, i),
      });
    }
  }
  return pool;
}

/** 16 unique tiles drawn from every mosaic set. */
export function fmpRandomAlbum(count = 16) {
  const pick = shuffleCopy(fmpAllTilePool()).slice(0, count);
  return {
    items: pick.map((p) => p.item),
    urls: pick.map((p) => p.url),
  };
}

export function fmpPackAssetUrls() {
  const out = [];
  for (const stem of FMP_STEMS) {
    out.push(`./${FMP_ASSET_ROOT}/${stem}-source.webp`);
    for (let i = 1; i <= 16; i++) out.push(`./${FMP_ASSET_ROOT}/${stem}-${fmpPadTile(i)}.webp`);
  }
  return out;
}

/**
 * @param {string[]} arr
 * @returns {string[]}
 */
export function shuffleCopy(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}
