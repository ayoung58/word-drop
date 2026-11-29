/**
 * Generates PNG icon files for the Word Drop PWA without any extra dependencies.
 * Uses Node's built-in zlib for PNG compression and CRC32 for chunk integrity.
 *
 * Run once: node scripts/gen-icons.mjs
 * Output: public/icons/icon-192.png, icon-512.png, apple-touch-icon.png
 */
import { deflateSync } from 'zlib';
import { writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { join, dirname } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Night Grid palette — matches src/ui/theme.ts exactly.
const BG     = [0x0E, 0x13, 0x20, 0xFF]; // #0E1320 canvas background
const TILE   = [0x1D, 0x25, 0x35, 0xFF]; // #1D2535 letter tile face
const BORDER = [0x2C, 0x36, 0x4B, 0xFF]; // #2C364B tile border
const ACCENT = [0x2E, 0xE6, 0xD6, 0xFF]; // #2EE6D6 falling-piece / selected

// 5-column × 7-row pixel W glyph (1 = accent, 0 = tile background).
// The pointed middle of each arm gives it a game-logo feel rather than a plain block W.
const W_GLYPH = [
  [1, 0, 0, 0, 1],
  [1, 0, 0, 0, 1],
  [1, 0, 1, 0, 1],
  [1, 0, 1, 0, 1],
  [1, 1, 1, 1, 1],
  [0, 1, 0, 1, 0],
  [0, 1, 0, 1, 0],
];

// ─── geometry helpers ──────────────────────────────────────────────────────

/**
 * Returns true if pixel (px, py) is inside a rounded rectangle
 * whose bounding box is (tx, ty, tw, th) with corner radius r.
 *
 * A pixel in a corner zone is clipped by the arc; outside the arc it is
 * outside the rounded rect. Edge-zone pixels (not in any corner) are always
 * inside.
 */
function inRoundedRect(px, py, tx, ty, tw, th, r) {
  if (px < tx || px >= tx + tw || py < ty || py >= ty + th) return false;

  const inL = px < tx + r;
  const inR = px >= tx + tw - r;
  const inT = py < ty + r;
  const inB = py >= ty + th - r;

  // Not in any corner zone — the pixel is definitely inside.
  if (!((inL || inR) && (inT || inB))) return true;

  // Find the arc centre for this corner.
  const cx = inL ? tx + r       : tx + tw - r;
  const cy = inT ? ty + r       : ty + th - r;
  const dx = px - cx, dy = py - cy;
  return dx * dx + dy * dy <= r * r;
}

// ─── icon renderer ─────────────────────────────────────────────────────────

function createIcon(size) {
  // RGBA pixel buffer, initialised to background colour.
  const buf = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    buf[i * 4]     = BG[0];
    buf[i * 4 + 1] = BG[1];
    buf[i * 4 + 2] = BG[2];
    buf[i * 4 + 3] = BG[3];
  }

  function setPixel(x, y, c) {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = c[3];
  }

  function fillRoundedRect(x, y, w, h, r, color) {
    const cr = Math.min(r, Math.floor(w / 2), Math.floor(h / 2));
    for (let py = y; py < y + h; py++) {
      for (let px = x; px < x + w; px++) {
        if (inRoundedRect(px, py, x, y, w, h, cr)) setPixel(px, py, color);
      }
    }
  }

  // Tile geometry: 82 % of the icon size, centred.
  const pad = Math.round(size * 0.09);
  const tw  = size - pad * 2;
  const r   = Math.round(size * 0.09);
  // Border is drawn as an outer rounded rect followed by a slightly inset inner rect.
  const bw  = Math.max(2, Math.round(size * 0.018));

  fillRoundedRect(pad,      pad,      tw,          tw,          r,                BORDER);
  fillRoundedRect(pad + bw, pad + bw, tw - bw * 2, tw - bw * 2, Math.max(2, r - bw), TILE);

  // W glyph, centred on the tile.
  const cols  = W_GLYPH[0].length;
  const rows  = W_GLYPH.length;
  const scale = Math.floor(tw * 0.52 / cols);
  const gw    = cols * scale;
  const gh    = rows * scale;
  const gx    = Math.floor(size / 2 - gw / 2);
  const gy    = Math.floor(size / 2 - gh / 2);

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (!W_GLYPH[row][col]) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          setPixel(gx + col * scale + dx, gy + row * scale + dy, ACCENT);
        }
      }
    }
  }

  return encodePng(buf, size, size);
}

// ─── PNG encoder ───────────────────────────────────────────────────────────

function encodePng(pixels, w, h) {
  // Build filter-0 (None) scanlines: one filter byte per row followed by RGBA data.
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0; // filter: None
    for (let x = 0; x < w; x++) {
      const src = (y * w + x) * 4;
      const dst = y * (1 + w * 4) + 1 + x * 4;
      raw[dst]     = pixels[src];
      raw[dst + 1] = pixels[src + 1];
      raw[dst + 2] = pixels[src + 2];
      raw[dst + 3] = pixels[src + 3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function chunk(type, data) {
    const t = Buffer.from(type, 'ascii');
    const d = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(d.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, d])), 0);
    return Buffer.concat([len, t, d, crc]);
  }

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ─── CRC-32 (required by PNG) ───────────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (const b of buf) c = (c >>> 8) ^ CRC_TABLE[(c ^ b) & 0xFF];
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// ─── write icons ───────────────────────────────────────────────────────────

const out = join(__dirname, '..', 'public', 'icons');
mkdirSync(out, { recursive: true });

for (const [size, name] of [
  [192, 'icon-192.png'],
  [512, 'icon-512.png'],
  [180, 'apple-touch-icon.png'],
]) {
  const png = createIcon(size);
  writeFileSync(join(out, name), png);
  console.log(`✓  ${name}  (${png.length.toLocaleString()} bytes)`);
}
console.log('Icons generated.');
