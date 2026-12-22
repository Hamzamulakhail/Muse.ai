import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outDir = path.resolve(__dirname, '..', 'build');

fs.mkdirSync(outDir, { recursive: true });

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function roundedRectSignedDistance(px, py, x, y, w, h, r) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const hx = w / 2 - r;
  const hy = h / 2 - r;
  const dx = Math.abs(px - cx) - hx;
  const dy = Math.abs(py - cy) - hy;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - r;
}

function blendPixel(buf, idx, r, g, b, alpha) {
  const inv = 1 - alpha;
  buf[idx] = Math.round(r * alpha + buf[idx] * inv);
  buf[idx + 1] = Math.round(g * alpha + buf[idx + 1] * inv);
  buf[idx + 2] = Math.round(b * alpha + buf[idx + 2] * inv);
  buf[idx + 3] = Math.round((alpha + (buf[idx + 3] / 255) * inv) * 255);
}

function renderIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const scale = size / 32;
  const aa = 0.75 / scale;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter type None

    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / scale;
      const py = (y + 0.5) / scale;
      const idx = rowStart + 1 + x * 4;

      // Outer rounded square (#0EA5E9 with subtle vertical depth gradient to #0284C7)
      const bgDist = roundedRectSignedDistance(px, py, 1, 1, 30, 30, 7.5);
      const bgAlpha = Math.max(0, Math.min(1, 0.5 - bgDist / aa));
      if (bgAlpha > 0) {
        const grad = py / 32;
        const r = Math.round(14 + (2 - 14) * grad);
        const g = Math.round(165 + (132 - 165) * grad);
        const b = Math.round(233 + (199 - 233) * grad);
        blendPixel(raw, idx, r, g, b, bgAlpha);
      }

      // Subtle sidebar panel motif on the left inside the mark
      const panelDist = roundedRectSignedDistance(px, py, 5.5, 6.5, 6.2, 19, 2.2);
      const panelAlpha = Math.max(0, Math.min(1, 0.5 - panelDist / aa)) * 0.24;
      if (panelAlpha > 0) {
        blendPixel(raw, idx, 15, 20, 25, panelAlpha);
      }

      // Crisp white "M" stroke representing Muse Accounts
      const d1 = distanceToSegment(px, py, 8.6, 22.2, 8.6, 9.8);
      const d2 = distanceToSegment(px, py, 8.6, 9.8, 16, 16.4);
      const d3 = distanceToSegment(px, py, 16, 16.4, 23.4, 9.8);
      const d4 = distanceToSegment(px, py, 23.4, 9.8, 23.4, 22.2);
      const strokeDist = Math.min(d1, d2, d3, d4) - 1.45;
      const strokeAlpha = Math.max(0, Math.min(1, 0.5 - strokeDist / aa));
      if (strokeAlpha > 0) {
        blendPixel(raw, idx, 255, 255, 255, strokeAlpha);
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function buildIcoFromPngs(entries) {
  // ICONDIR header (6 bytes) + ICONDIRENTRY (16 bytes each) + PNG payloads
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = icon
  header.writeUInt16LE(entries.length, 4);

  let offset = 6 + entries.length * 16;
  const dirEntries = [];
  const payloads = [];

  for (const { size, buffer } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // palette count
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    payloads.push(buffer);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...payloads]);
}

const png512 = renderIconPng(512);
const png256 = renderIconPng(256);
const png64 = renderIconPng(64);
const png32 = renderIconPng(32);

const ico = buildIcoFromPngs([
  { size: 32, buffer: png32 },
  { size: 64, buffer: png64 },
  { size: 256, buffer: png256 },
]);

fs.writeFileSync(path.join(outDir, 'icon.png'), png512);
fs.writeFileSync(path.join(outDir, 'icon.ico'), ico);
console.log('Generated build/icon.png (512x512) and build/icon.ico (32/64/256)');
