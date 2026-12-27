import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

let crcTable;
function getCrcTable() {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      crcTable[n] = c >>> 0;
    }
  }
  return crcTable;
}

function crc32(buffer) {
  const table = getCrcTable();
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = table[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function paethPredictor(left, up, upLeft) {
  const p = left + up - upLeft;
  const pa = Math.abs(p - left);
  const pb = Math.abs(p - up);
  const pc = Math.abs(p - upLeft);
  if (pa <= pb && pa <= pc) return left;
  if (pb <= pc) return up;
  return upLeft;
}

function clampByte(value) {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
}

export function decodePng(buffer) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError('decodePng cần Buffer');
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Không phải file PNG hợp lệ');
  }

  let pos = 8;
  let chunkIndex = 0;
  let width = 0;
  let height = 0;
  let colorType = 0;
  let sawIhdr = false;
  let sawIend = false;
  const idatChunks = [];

  while (pos < buffer.length) {
    if (pos + 8 > buffer.length) throw new Error('PNG thiếu header chunk');
    const length = buffer.readUInt32BE(pos);
    const typeStart = pos + 4;
    const dataStart = pos + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) throw new Error('PNG chunk vượt quá dữ liệu');

    const type = buffer.toString('ascii', typeStart, typeStart + 4);
    const expectedCrc = buffer.readUInt32BE(dataEnd);
    if (crc32(buffer.subarray(typeStart, dataEnd)) !== expectedCrc) {
      throw new Error(`PNG sai CRC ở chunk ${type}`);
    }
    if (chunkIndex === 0 && type !== 'IHDR') throw new Error('PNG phải bắt đầu bằng IHDR');

    if (type === 'IHDR') {
      if (sawIhdr || length !== 13) throw new Error('PNG có IHDR không hợp lệ');
      sawIhdr = true;
      width = buffer.readUInt32BE(dataStart);
      height = buffer.readUInt32BE(dataStart + 4);
      const bitDepth = buffer[dataStart + 8];
      colorType = buffer[dataStart + 9];
      const compression = buffer[dataStart + 10];
      const filterMethod = buffer[dataStart + 11];
      const interlace = buffer[dataStart + 12];

      if (width === 0 || height === 0) throw new Error('PNG có kích thước không hợp lệ');
      if (bitDepth !== 8) throw new Error('Chỉ hỗ trợ PNG 8-bit');
      if (colorType !== 2 && colorType !== 6) throw new Error('Chỉ hỗ trợ PNG RGB/RGBA');
      if (compression !== 0 || filterMethod !== 0 || interlace !== 0) {
        throw new Error('PNG nén/lọc/xen kẽ không được hỗ trợ');
      }
    } else if (type === 'IDAT') {
      idatChunks.push(buffer.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      sawIend = true;
      pos = dataEnd + 4;
      break;
    }

    pos = dataEnd + 4;
    chunkIndex += 1;
  }

  if (!sawIhdr) throw new Error('PNG thiếu IHDR');
  if (idatChunks.length === 0) throw new Error('PNG thiếu IDAT');
  if (!sawIend) throw new Error('PNG thiếu IEND');

  const bytesPerPixel = colorType === 6 ? 4 : 3;
  const rowBytes = width * bytesPerPixel;
  const expectedSize = height * (rowBytes + 1);
  const inflated = inflateSync(Buffer.concat(idatChunks));
  if (inflated.length !== expectedSize) throw new Error('Kích thước dữ liệu PNG không hợp lệ');

  const raw = Buffer.alloc(rowBytes * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (rowBytes + 1);
    const filter = inflated[rowStart];
    if (filter > 4) throw new Error(`Bộ lọc PNG không hợp lệ: ${filter}`);
    const currentBase = y * rowBytes;
    const previousBase = currentBase - rowBytes;

    for (let x = 0; x < rowBytes; x += 1) {
      const value = inflated[rowStart + 1 + x];
      const left = x >= bytesPerPixel ? raw[currentBase + x - bytesPerPixel] : 0;
      const up = y > 0 ? raw[previousBase + x] : 0;
      const upLeft = y > 0 && x >= bytesPerPixel ? raw[previousBase + x - bytesPerPixel] : 0;
      let restored;

      switch (filter) {
        case 0:
          restored = value;
          break;
        case 1:
          restored = (value + left) & 0xff;
          break;
        case 2:
          restored = (value + up) & 0xff;
          break;
        case 3:
          restored = (value + ((left + up) >> 1)) & 0xff;
          break;
        case 4:
          restored = (value + paethPredictor(left, up, upLeft)) & 0xff;
          break;
        default:
          throw new Error(`Bộ lọc PNG không hợp lệ: ${filter}`);
      }
      raw[currentBase + x] = restored;
    }
  }

  const pixelCount = width * height;
  const rgba = new Uint8ClampedArray(pixelCount * 4);
  if (colorType === 6) {
    rgba.set(raw);
  } else {
    for (let i = 0; i < pixelCount; i += 1) {
      const source = i * 3;
      const target = i * 4;
      rgba[target] = raw[source];
      rgba[target + 1] = raw[source + 1];
      rgba[target + 2] = raw[source + 2];
      rgba[target + 3] = 255;
    }
  }

  return { width, height, data: rgba };
}

export function resizeBilinear(img, width, height) {
  if (!img || !img.data) throw new TypeError('resizeBilinear cần ảnh hợp lệ');
  const sourceWidth = img.width;
  const sourceHeight = img.height;
  if (!Number.isInteger(sourceWidth) || !Number.isInteger(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
    throw new RangeError('Kích thước ảnh nguồn không hợp lệ');
  }
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError('Kích thước ảnh đích không hợp lệ');
  }

  const source = img.data;
  if (source.length !== sourceWidth * sourceHeight * 4) throw new Error('Dữ liệu ảnh nguồn không hợp lệ');

  const sourceX = new Int32Array(width);
  const sourceXNext = new Int32Array(width);
  const fractionX = new Float64Array(width);
  for (let x = 0; x < width; x += 1) {
    const sx = width > 1 ? (x * (sourceWidth - 1)) / (width - 1) : 0;
    const x0 = Math.min(Math.floor(sx), sourceWidth - 1);
    sourceX[x] = x0;
    sourceXNext[x] = Math.min(x0 + 1, sourceWidth - 1);
    fractionX[x] = sx - x0;
  }

  const output = new Uint8ClampedArray(width * height * 4);
  const sourceStride = sourceWidth * 4;

  for (let y = 0; y < height; y += 1) {
    const sy = height > 1 ? (y * (sourceHeight - 1)) / (height - 1) : 0;
    const y0 = Math.min(Math.floor(sy), sourceHeight - 1);
    const y1 = Math.min(y0 + 1, sourceHeight - 1);
    const ty = sy - y0;
    const ty0 = 1 - ty;
    const row0 = y0 * sourceStride;
    const row1 = y1 * sourceStride;

    for (let x = 0; x < width; x += 1) {
      const x0 = sourceX[x];
      const x1 = sourceXNext[x];
      const tx = fractionX[x];
      const tx0 = 1 - tx;
      const w00 = tx0 * ty0;
      const w01 = tx * ty0;
      const w10 = tx0 * ty;
      const w11 = tx * ty;

      const i00 = row0 + x0 * 4;
      const i01 = row0 + x1 * 4;
      const i10 = row1 + x0 * 4;
      const i11 = row1 + x1 * 4;

      // Nhân alpha trước khi nội suy để tránh viền tối ở vùng trong suốt.
      const alpha = source[i00 + 3] * w00 + source[i01 + 3] * w01
        + source[i10 + 3] * w10 + source[i11 + 3] * w11;
      const outAlpha = clampByte(alpha);
      if (outAlpha === 0) continue;

      const red = source[i00] * source[i00 + 3] * w00
        + source[i01] * source[i01 + 3] * w01
        + source[i10] * source[i10 + 3] * w10
        + source[i11] * source[i11 + 3] * w11;
      const green = source[i00 + 1] * source[i00 + 3] * w00
        + source[i01 + 1] * source[i01 + 3] * w01
        + source[i10 + 1] * source[i10 + 3] * w10
        + source[i11 + 1] * source[i11 + 3] * w11;
      const blue = source[i00 + 2] * source[i00 + 3] * w00
        + source[i01 + 2] * source[i01 + 3] * w01
        + source[i10 + 2] * source[i10 + 3] * w10
        + source[i11 + 2] * source[i11 + 3] * w11;

      const target = (y * width + x) * 4;
      output[target] = clampByte(red / alpha);
      output[target + 1] = clampByte(green / alpha);
      output[target + 2] = clampByte(blue / alpha);
      output[target + 3] = outAlpha;
    }
  }

  return { width, height, data: output };
}

function buildChunk(type, data) {
  if (type.length !== 4) throw new Error('Loại chunk PNG phải dài 4 ký tự');
  const typeBuffer = Buffer.from(type, 'ascii');
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  typeBuffer.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + data.length)), 8 + data.length);
  return chunk;
}

export function encodePng(img) {
  if (!img || !img.data) throw new TypeError('encodePng cần ảnh hợp lệ');
  const { width, height } = img;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError('Kích thước ảnh không hợp lệ');
  }
  const data = img.data;
  if (data.length !== width * height * 4) throw new Error('Dữ liệu ảnh không hợp lệ');

  const rowBytes = width * 4;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const target = y * (rowBytes + 1);
    const source = y * rowBytes;
    raw[target] = 0;
    for (let x = 0; x < rowBytes; x += 1) {
      raw[target + 1 + x] = data[source + x];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    PNG_SIGNATURE,
    buildChunk('IHDR', ihdr),
    buildChunk('IDAT', deflateSync(raw)),
    buildChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function buildIco(pngBuffer) {
  if (!Buffer.isBuffer(pngBuffer)) throw new TypeError('buildIco cần Buffer PNG');
  const ico = Buffer.alloc(22 + pngBuffer.length);
  ico.writeUInt16LE(0, 0);
  ico.writeUInt16LE(1, 2);
  ico.writeUInt16LE(1, 4);

  ico[6] = 0;
  ico[7] = 0;
  ico[8] = 0;
  ico[9] = 0;
  ico.writeUInt16LE(1, 10);
  ico.writeUInt16LE(32, 12);
  ico.writeUInt32LE(pngBuffer.length, 14);
  ico.writeUInt32LE(22, 18);
  pngBuffer.copy(ico, 22);
  return ico;
}

function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(scriptDir, '..');
  const logo = readFileSync(path.join(rootDir, 'assets', 'icon', 'app-icon.png'));
  const decoded = decodePng(logo);
  const resized = resizeBilinear(decoded, 256, 256);
  const png = encodePng(resized);
  const buildDir = path.join(rootDir, 'build');

  mkdirSync(buildDir, { recursive: true });
  writeFileSync(path.join(buildDir, 'icon.png'), png);
  writeFileSync(path.join(buildDir, 'icon.ico'), buildIco(png));
  console.log('icon: build/icon.ico');
}

const isDirectRun = Boolean(process.argv[1])
  && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  main();
}
