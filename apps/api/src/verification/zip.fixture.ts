import { deflateRawSync } from "node:zlib";

/** Zip files built by hand for tests, one entry each. */

/** Uncompressed, sizes in the local header, no central directory. */
export function buildStoredZip(name: string, content: string): Buffer {
  const data = Buffer.from(content, "utf8");
  const nameBuf = Buffer.from(name, "utf8");
  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 6);
  local.writeUInt16LE(0, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(local, 30);
  return Buffer.concat([local, data]);
}

/** Same zip shape GitHub's uploader produces: deflate + data descriptor, sizes 0 in the local header. */
export function buildStreamedZip(name: string, content: string): Buffer {
  const raw = Buffer.from(content, "utf8");
  const data = deflateRawSync(raw);
  const nameBuf = Buffer.from(name, "utf8");
  const header = Buffer.alloc(30 + nameBuf.length);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0x0808, 6); // bit 3 = data descriptor
  header.writeUInt16LE(8, 8); // deflate
  header.writeUInt32LE(0, 18);
  header.writeUInt32LE(0, 22);
  header.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(header, 30);
  const descriptor = Buffer.alloc(16);
  descriptor.writeUInt32LE(0x08074b50, 0);
  descriptor.writeUInt32LE(data.length, 4);
  descriptor.writeUInt32LE(raw.length, 8);
  const cd = Buffer.alloc(46 + nameBuf.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(0x0808, 8);
  cd.writeUInt16LE(8, 10);
  cd.writeUInt32LE(data.length, 20);
  cd.writeUInt32LE(raw.length, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt32LE(0, 42);
  nameBuf.copy(cd, 46);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(header.length + data.length + descriptor.length, 16);
  return Buffer.concat([header, data, descriptor, cd, eocd]);
}
