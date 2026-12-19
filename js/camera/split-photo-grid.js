/**
 * @file split-photo-grid.js
 * @purpose Crop captured frame to grid aspect, slice into equal JPEG cells.
  * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends ../persistence/user-photos.js (makeUniqueUserPhotoTitles)
 */

import { makeUniqueUserPhotoTitles } from "../persistence/user-photos.js";

export const CAMERA_SPLIT_REVISION = "camera-split-v2";

const JPEG_Q = 0.85;
const MAX_EDGE = 1800;
const TO_BLOB_TIMEOUT_MS = 4000;
const IOS_YIELD_EVERY = 2;

const IS_IOS =
  typeof navigator !== "undefined" &&
  /iPad|iPhone|iPod/.test(navigator.userAgent);

function dataUrlToArrayBuffer(dataUrl) {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error("URL de dados inválida");
  const b64 = dataUrl.slice(comma + 1);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function yieldFrame() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

/**
 * Safari/iOS can return null from toBlob or never invoke the callback under memory pressure.
 * @param {HTMLCanvasElement} canvas
 * @param {number} quality
 * @returns {Promise<ArrayBuffer>}
 */
function canvasToJpegArrayBuffer(canvas, quality = JPEG_Q) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (ab) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ab);
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err instanceof Error ? err : new Error(String(err || "falha ao codificar o bloco")));
    };
    const fallbackFromDataUrl = () => {
      finish(dataUrlToArrayBuffer(canvas.toDataURL("image/jpeg", quality)));
    };
    const timer = setTimeout(() => {
      try {
        fallbackFromDataUrl();
      } catch (e) {
        fail(e);
      }
    }, TO_BLOB_TIMEOUT_MS);

    if (typeof canvas.toBlob !== "function") {
      clearTimeout(timer);
      try {
        fallbackFromDataUrl();
      } catch (e) {
        fail(e);
      }
      return;
    }

    canvas.toBlob(
      (blob) => {
        if (blob) {
          blob.arrayBuffer().then(finish).catch(fail);
          return;
        }
        try {
          fallbackFromDataUrl();
        } catch (e) {
          fail(e);
        }
      },
      "image/jpeg",
      quality,
    );
  });
}

/**
 * @param {HTMLCanvasElement} source — full video frame
 * @param {number} cols
 * @param {number} rows
 * @returns {Promise<Array<{ id: string, title: string, imageBlob: ArrayBuffer, mime: string }>>}
 */
export async function buildCameraEntriesFromCanvas(source, cols, rows) {
  const w = source.width;
  const h = source.height;
  if (w < 2 || h < 2) throw new Error("tamanho da tela inválido");
  const ar = cols / rows;
  const srcAr = w / h;
  let sx, sy, sw, sh;
  if (srcAr > ar) {
    sh = h;
    sw = h * ar;
    sx = (w - sw) / 2;
    sy = 0;
  } else {
    sw = w;
    sh = w / ar;
    sx = 0;
    sy = (h - sh) / 2;
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(sw, sh));
  const outW = Math.max(1, Math.round(sw * scale));
  const outH = Math.max(1, Math.round(sh * scale));
  const work = document.createElement("canvas");
  work.width = outW;
  work.height = outH;
  const wctx = work.getContext("2d");
  if (!wctx) throw new Error("contexto 2D indisponível");
  wctx.drawImage(source, sx, sy, sw, sh, 0, 0, outW, outH);
  const cw = outW / cols;
  const ch = outH / rows;
  const cell = document.createElement("canvas");
  const cctx = cell.getContext("2d");
  if (!cctx) throw new Error("contexto do bloco indisponível");
  const rawTitles = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      rawTitles.push(`Bloco ${r * cols + c + 1}`);
    }
  }
  const uniqueTitles = makeUniqueUserPhotoTitles(rawTitles);
  const entries = [];
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = Math.floor(c * cw);
      const py = Math.floor(r * ch);
      const tileW = Math.max(1, Math.min(Math.ceil(cw), outW - px));
      const tileH = Math.max(1, Math.min(Math.ceil(ch), outH - py));
      cell.width = tileW;
      cell.height = tileH;
      cctx.drawImage(work, px, py, tileW, tileH, 0, 0, tileW, tileH);
      const ab = await canvasToJpegArrayBuffer(cell, JPEG_Q);
      if (!ab) throw new Error("falha ao codificar o bloco");
      const ts = Date.now();
      entries.push({
        id: `cam_${ts}_${i}`,
        title: uniqueTitles[i],
        imageBlob: ab,
        mime: "image/jpeg",
      });
      i += 1;
      if (IS_IOS && i % IOS_YIELD_EVERY === 0) {
        await yieldFrame();
      }
    }
  }
  return entries;
}
