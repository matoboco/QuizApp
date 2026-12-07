/**
 * Minimal ZIP reader/writer for quiz archives.
 *
 * The reader works on a Blob and only loads the central directory plus the
 * entries that are actually requested, so a large archive never has to fit
 * in memory at once. The writer stores files uncompressed, which is fine for
 * images that are already compressed. ZIP64 (archives over 4 GB) and
 * encryption are not supported.
 */

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_EOCD = 0x06054b50;
const EOCD_MIN_SIZE = 22;
const MAX_COMMENT_SIZE = 0xffff;
const UINT32_MAX = 0xffffffff;

export interface ZipEntry {
  /** Path inside the archive, always with forward slashes. */
  name: string;
  isDirectory: boolean;
  size: number;
  /** Reads (and if needed decompresses) the entry's content. */
  blob(): Promise<Blob>;
}

export interface ZipInputFile {
  name: string;
  data: Blob;
}

async function readView(blob: Blob, start: number, length: number): Promise<DataView> {
  return new DataView(await blob.slice(start, start + length).arrayBuffer());
}

export async function readZipEntries(file: Blob): Promise<ZipEntry[]> {
  if (file.size < EOCD_MIN_SIZE) {
    throw new Error('Not a valid ZIP archive');
  }

  // The end-of-central-directory record sits at the very end, possibly
  // followed by a comment, so search backwards for its signature.
  const tailSize = Math.min(file.size, EOCD_MIN_SIZE + MAX_COMMENT_SIZE);
  const tailStart = file.size - tailSize;
  const tail = await readView(file, tailStart, tailSize);
  let eocd = -1;
  for (let i = tailSize - EOCD_MIN_SIZE; i >= 0; i--) {
    if (tail.getUint32(i, true) === SIG_EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) {
    throw new Error('Not a valid ZIP archive');
  }

  const entryCount = tail.getUint16(eocd + 10, true);
  const dirSize = tail.getUint32(eocd + 12, true);
  const dirOffset = tail.getUint32(eocd + 16, true);
  if (entryCount === 0xffff || dirSize === UINT32_MAX || dirOffset === UINT32_MAX) {
    throw new Error('Archive is too large (ZIP64 is not supported)');
  }
  if (dirOffset + dirSize > file.size) {
    throw new Error('ZIP archive is corrupted');
  }

  const dir = await readView(file, dirOffset, dirSize);
  const decoder = new TextDecoder('utf-8');
  const entries: ZipEntry[] = [];
  let pos = 0;

  for (let i = 0; i < entryCount; i++) {
    if (pos + 46 > dirSize || dir.getUint32(pos, true) !== SIG_CENTRAL) {
      throw new Error('ZIP archive is corrupted');
    }
    const flags = dir.getUint16(pos + 8, true);
    const method = dir.getUint16(pos + 10, true);
    const compressedSize = dir.getUint32(pos + 20, true);
    const size = dir.getUint32(pos + 24, true);
    const nameLength = dir.getUint16(pos + 28, true);
    const extraLength = dir.getUint16(pos + 30, true);
    const commentLength = dir.getUint16(pos + 32, true);
    const headerOffset = dir.getUint32(pos + 42, true);
    const name = decoder
      .decode(new Uint8Array(dir.buffer, dir.byteOffset + pos + 46, nameLength))
      .replace(/\\/g, '/');
    pos += 46 + nameLength + extraLength + commentLength;

    entries.push({
      name,
      isDirectory: name.endsWith('/'),
      size,
      async blob() {
        if (flags & 0x1) {
          throw new Error(`"${name}" is encrypted, which is not supported`);
        }
        if (compressedSize === UINT32_MAX || size === UINT32_MAX || headerOffset === UINT32_MAX) {
          throw new Error(`"${name}" is too large (ZIP64 is not supported)`);
        }
        // The local header repeats name/extra with possibly different lengths.
        const local = await readView(file, headerOffset, 30);
        if (local.byteLength < 30 || local.getUint32(0, true) !== SIG_LOCAL) {
          throw new Error('ZIP archive is corrupted');
        }
        const dataStart = headerOffset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
        const data = file.slice(dataStart, dataStart + compressedSize);

        if (method === 0) return data;
        if (method === 8) {
          const stream = data.stream().pipeThrough(new DecompressionStream('deflate-raw'));
          return new Response(stream).blob();
        }
        throw new Error(`"${name}" uses an unsupported compression method`);
      },
    });
  }

  return entries;
}

let crcTable: Uint32Array | null = null;

function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crcTable[n] = c >>> 0;
    }
  }
  let crc = UINT32_MAX;
  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ UINT32_MAX) >>> 0;
}

export async function createZip(files: ZipInputFile[]): Promise<Blob> {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  const parts: BlobPart[] = [];
  const centralParts: BlobPart[] = [];
  let dirSize = 0;
  let offset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const size = file.data.size;
    const crc = crc32(new Uint8Array(await file.data.arrayBuffer()));

    // Shared by the local header (from offset 4) and central header (from offset 6):
    // version needed, flags (UTF-8 names), method (stored), time, date, crc, sizes, name length.
    const common = new DataView(new ArrayBuffer(24));
    common.setUint16(0, 20, true);
    common.setUint16(2, 0x0800, true);
    common.setUint16(4, 0, true);
    common.setUint16(6, dosTime, true);
    common.setUint16(8, dosDate, true);
    common.setUint32(10, crc, true);
    common.setUint32(14, size, true);
    common.setUint32(18, size, true);
    common.setUint16(22, name.length, true);
    const commonBytes = new Uint8Array(common.buffer);

    const local = new Uint8Array(30 + name.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, SIG_LOCAL, true);
    local.set(commonBytes, 4);
    local.set(name, 30);

    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, SIG_CENTRAL, true);
    centralView.setUint16(4, 20, true);
    central.set(commonBytes, 6);
    centralView.setUint32(42, offset, true);
    central.set(name, 46);

    parts.push(local, file.data);
    centralParts.push(central);
    dirSize += central.length;
    offset += local.length + size;
  }

  if (files.length >= 0xffff || offset + dirSize >= UINT32_MAX) {
    throw new Error('Archive would be too large (over 4 GB)');
  }

  const eocd = new DataView(new ArrayBuffer(EOCD_MIN_SIZE));
  eocd.setUint32(0, SIG_EOCD, true);
  eocd.setUint16(8, files.length, true);
  eocd.setUint16(10, files.length, true);
  eocd.setUint32(12, dirSize, true);
  eocd.setUint32(16, offset, true);

  return new Blob([...parts, ...centralParts, eocd.buffer], { type: 'application/zip' });
}
