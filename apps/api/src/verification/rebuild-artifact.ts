import { inflateRawSync } from "node:zlib";

/**
 * Read `result.json` out of the artifact zip. GitHub's uploader writes entries
 * with a data descriptor (sizes are 0 in the local header), so the compressed
 * size has to come from the central directory.
 */
export function readResultJson(zip: Buffer): string | null {
  const eocd = findEndOfCentralDirectory(zip);
  if (eocd < 0 || eocd + 22 > zip.length) return extractFromLocalHeaders(zip);

  const entries = zip.readUInt16LE(eocd + 10);
  let cd = zip.readUInt32LE(eocd + 16);
  for (let n = 0; n < entries && cd + 46 <= zip.length; n++) {
    if (zip.readUInt32LE(cd) !== 0x02014b50) break;
    const method = zip.readUInt16LE(cd + 10);
    const compressedSize = zip.readUInt32LE(cd + 20);
    const nameLen = zip.readUInt16LE(cd + 28);
    const extraLen = zip.readUInt16LE(cd + 30);
    const commentLen = zip.readUInt16LE(cd + 32);
    const localOffset = zip.readUInt32LE(cd + 42);
    const name = zip.subarray(cd + 46, cd + 46 + nameLen).toString("utf8");
    if (name === "result.json" && zip.readUInt32LE(localOffset) === 0x04034b50) {
      const localNameLen = zip.readUInt16LE(localOffset + 26);
      const localExtraLen = zip.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLen + localExtraLen;
      const data = zip.subarray(start, start + compressedSize);
      return inflateEntry(data, method);
    }
    cd += 46 + nameLen + extraLen + commentLen;
  }
  return extractFromLocalHeaders(zip);
}

function findEndOfCentralDirectory(zip: Buffer): number {
  const oldest = Math.max(0, zip.length - 22 - 0xffff);
  for (let i = zip.length - 22; i >= oldest; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) return i;
  }
  return -1;
}

function extractFromLocalHeaders(zip: Buffer): string | null {
  for (let i = 0; i < zip.length - 4; i++) {
    if (zip[i] !== 0x50 || zip[i + 1] !== 0x4b || zip[i + 2] !== 0x03 || zip[i + 3] !== 0x04) continue;
    const method = zip.readUInt16LE(i + 8);
    const compressedSize = zip.readUInt32LE(i + 18);
    const nameLen = zip.readUInt16LE(i + 26);
    const extraLen = zip.readUInt16LE(i + 28);
    const name = zip.subarray(i + 30, i + 30 + nameLen).toString("utf8");
    if (name !== "result.json") continue;
    const start = i + 30 + nameLen + extraLen;
    const end = compressedSize > 0 ? start + compressedSize : zip.length;
    return inflateEntry(zip.subarray(start, end), method);
  }
  return null;
}

function inflateEntry(data: Buffer, method: number): string | null {
  try {
    if (method === 0) return data.toString("utf8");
    if (method === 8) return inflateRawSync(data).toString("utf8");
    return null;
  } catch {
    return null;
  }
}
