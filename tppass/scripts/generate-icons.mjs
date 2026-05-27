import { createWriteStream } from 'fs';
import { deflateSync } from 'zlib';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = join(__dirname, '..', 'public', 'icons');

function createPNG(size) {
  const channels = 4;
  const rawData = [];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = size / 2;
      const cy = size / 2;
      const r = size * 0.38;
      const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);

      if (dist <= r) {
        rawData.push(26, 115, 232, 255);
      } else {
        rawData.push(26, 115, 232, 0);
      }
    }
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(size, 0);
  ihdrData.writeUInt32BE(size, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 6;
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;
  const ihdr = createChunk('IHDR', ihdrData);

  const filterBytePerRow = 1;
  const bytesPerRow = size * channels;
  const rawWithFilter = Buffer.alloc(size * (filterBytePerRow + bytesPerRow));
  for (let y = 0; y < size; y++) {
    rawWithFilter[y * (1 + bytesPerRow)] = 0;
    for (let x = 0; x < size; x++) {
      const srcIdx = (y * size + x) * channels;
      const dstIdx = y * (1 + bytesPerRow) + 1 + x * channels;
      for (let c = 0; c < channels; c++) {
        rawWithFilter[dstIdx + c] = rawData[srcIdx + c];
      }
    }
  }
  const compressed = deflateSync(rawWithFilter);
  const idat = createChunk('IDAT', compressed);

  const iend = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdr, idat, iend]);
}

function createChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeBuffer, data]);
  const crc = crc32(crcData);
  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc, 0);
  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

[16, 48, 128].forEach((size) => {
  const png = createPNG(size);
  const path = join(iconsDir, `icon${size}.png`);
  const ws = createWriteStream(path);
  ws.write(png);
  ws.end();
  console.log(`Created ${path}`);
});
