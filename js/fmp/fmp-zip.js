/**
 * @file fmp-zip.js
 * @purpose Extract WebP files from a standard ZIP (STORE / DEFLATE).
 */

function u16(view, offset) {
  return view.getUint16(offset, true);
}

function u32(view, offset) {
  return view.getUint32(offset, true);
}

function findEocd(u8) {
  const min = Math.max(0, u8.length - 65557);
  for (let i = u8.length - 22; i >= min; i--) {
    if (
      u8[i] === 0x50 &&
      u8[i + 1] === 0x4b &&
      u8[i + 2] === 0x05 &&
      u8[i + 3] === 0x06
    ) {
      return i;
    }
  }
  return -1;
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === "function") {
    const stream = new Blob([bytes]).stream().pipeThrough(
      new DecompressionStream("deflate-raw"),
    );
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }
  throw new Error("Este dispositivo não consegue extrair arquivos ZIP");
}

function decodeName(bytes, utf8) {
  if (utf8 && typeof TextDecoder === "function") {
    return new TextDecoder("utf-8").decode(bytes);
  }
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

/**
 * @param {ArrayBuffer} buffer
 * @returns {Promise<{ name: string, bytes: Uint8Array }[]>}
 */
export async function unzipEntries(buffer) {
  const u8 = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const eocd = findEocd(u8);
  if (eocd < 0) throw new Error("Arquivo ZIP inválido");
  const count = u16(view, eocd + 10);
  let offset = u32(view, eocd + 16);
  const out = [];
  for (let n = 0; n < count; n++) {
    if (u32(view, offset) !== 0x02014b50) break;
    const flags = u16(view, offset + 8);
    const method = u16(view, offset + 10);
    const compSize = u32(view, offset + 20);
    const nameLen = u16(view, offset + 28);
    const extraLen = u16(view, offset + 30);
    const commentLen = u16(view, offset + 32);
    const localOff = u32(view, offset + 42);
    const nameBytes = u8.subarray(offset + 46, offset + 46 + nameLen);
    const name = decodeName(nameBytes, !!(flags & 0x800));
    const localNameLen = u16(view, localOff + 26);
    const localExtraLen = u16(view, localOff + 28);
    const dataStart = localOff + 30 + localNameLen + localExtraLen;
    const packed = u8.subarray(dataStart, dataStart + compSize);
    let bytes;
    if (method === 0) bytes = packed.slice();
    else if (method === 8) bytes = await inflateRaw(packed);
    else {
      offset += 46 + nameLen + extraLen + commentLen;
      continue;
    }
    out.push({ name, bytes });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}
