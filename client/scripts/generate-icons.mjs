import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderRookPng(size, maskable = false) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const bg = [0x17, 0x18, 0x19, 0xff];
  const raised = [0x22, 0x24, 0x26, 0xff];
  const cream = [0xef, 0xec, 0xe6, 0xff];
  const sage = [0x4c, 0x8c, 0x69, 0xff];

  const pad = maskable ? 0.18 : 0.0;
  const inner = 1 - pad * 2;

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x += 1) {
      const u = (x / size - pad) / inner;
      const v = (y / size - pad) / inner;
      let px = bg;

      // Subtle inner tile for non-maskable icons
      if (!maskable) {
        const nx = x / size;
        const ny = y / size;
        const r = 0.2;
        const dx = Math.max(0, Math.abs(nx - 0.5) - (0.5 - r));
        const dy = Math.max(0, Math.abs(ny - 0.5) - (0.5 - r));
        if (dx * dx + dy * dy > r * r) {
          px = [0, 0, 0, 0];
        } else if (nx > 0.03 && nx < 0.97 && ny > 0.03 && ny < 0.97) {
          px = raised;
        }
      }

      // Rook silhouette in normalized [0..1] space
      const inRook =
        // Crenellations (top teeth)
        (v >= 0.2 && v < 0.31 && ((u >= 0.27 && u <= 0.37) || (u >= 0.45 && u <= 0.55) || (u >= 0.63 && u <= 0.73))) ||
        // Crown band
        (v >= 0.3 && v < 0.4 && u >= 0.27 && u <= 0.73) ||
        // Neck taper
        (v >= 0.4 && v < 0.46 && u >= 0.34 && u <= 0.66) ||
        // Shaft
        (v >= 0.46 && v < 0.69 && u >= 0.36 && u <= 0.64) ||
        // Base step 1
        (v >= 0.69 && v < 0.75 && u >= 0.3 && u <= 0.7) ||
        // Base plinth
        (v >= 0.75 && v <= 0.82 && u >= 0.24 && u <= 0.76);

      const inArch = v >= 0.53 && v <= 0.69 && u >= 0.44 && u <= 0.56;

      if (inRook) px = cream;
      if (inArch) px = sage;

      const idx = rowStart + 1 + x * 4;
      raw[idx] = px[0];
      raw[idx + 1] = px[1];
      raw[idx + 2] = px[2];
      raw[idx + 3] = px[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.writeFileSync(path.join(outDir, 'icon-192.png'), renderRookPng(192, false));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), renderRookPng(512, false));
fs.writeFileSync(path.join(outDir, 'icon-maskable-512.png'), renderRookPng(512, true));
console.log('[generate-icons] Created icon-192.png, icon-512.png, icon-maskable-512.png');
