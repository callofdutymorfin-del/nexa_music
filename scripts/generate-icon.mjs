import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUTPUT_DIR = path.resolve(process.cwd(), 'build');
const PNG_OUT = path.join(OUTPUT_DIR, 'icon.png');
const ICO_OUT = path.join(OUTPUT_DIR, 'icon.ico');

// Precompute CRC32 table for valid PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? clamp01((wx * vx + wy * vy) / lenSq) : 0;
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return Math.hypot(px - cx, py - cy);
}

function blendPixel(buf, idx, r, g, b, a) {
  const alpha = clamp01(a);
  if (alpha <= 0) return;
  const dstA = buf[idx + 3] / 255;
  const outA = alpha + dstA * (1 - alpha);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * alpha + buf[idx] * dstA * (1 - alpha)) / outA);
  buf[idx + 1] = Math.round(
    (g * alpha + buf[idx + 1] * dstA * (1 - alpha)) / outA
  );
  buf[idx + 2] = Math.round(
    (b * alpha + buf[idx + 2] * dstA * (1 - alpha)) / outA
  );
  buf[idx + 3] = Math.round(outA * 255);
}

function sampleNexaGradient(nx, ny) {
  // #30e88d (48, 232, 141) -> #26d9b8 (38, 217, 184) -> #38bdf8 (56, 189, 248)
  const t = clamp01(((nx - 0.24) + (ny - 0.24)) / 1.05);
  if (t <= 0.55) {
    const k = t / 0.55;
    return [
      48 + (38 - 48) * k,
      232 + (217 - 232) * k,
      141 + (184 - 141) * k,
    ];
  }
  const k = (t - 0.55) / 0.45;
  return [
    38 + (56 - 38) * k,
    217 + (189 - 217) * k,
    184 + (248 - 184) * k,
  ];
}

/**
 * Renders the unified 256x256 NEXA MUSIC brand icon matching src/components/NexaLogo.tsx:
 * - Obsidian dark-glass squircle tile with frosted specular rim highlight
 * - Subtle emerald-to-cyan radial ambient glow inside the tile
 * - Sharp modern geometric "N" fused with acoustic sound-wave bars (#30e88d -> #38bdf8)
 */
function renderMasterIcon(size = 256) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;

  // Squircle SDF (matches viewBox 0..64 rect x=2.5 w=59 rx=15.5)
  const half = size * (59 / 128);
  const cornerR = size * (15.5 / 64);

  // Geometric "N" segments (normalized to 64x64 viewBox)
  const s = size / 64;
  const nSegments = [
    [17.5 * s, 45.5 * s, 17.5 * s, 18.5 * s],
    [17.5 * s, 18.5 * s, 37.5 * s, 45.5 * s],
    [37.5 * s, 45.5 * s, 37.5 * s, 18.5 * s],
  ];
  // Acoustic sound-wave bars fused on the right
  const bar1 = [45.0 * s, 24.0 * s, 45.0 * s, 40.0 * s];
  const bar2 = [51.5 * s, 28.5 * s, 51.5 * s, 35.5 * s];

  const nHalfWidth = 2.4 * s; // stroke-width 4.8
  const bar1HalfWidth = 1.9 * s; // stroke-width 3.8
  const bar2HalfWidth = 1.8 * s; // stroke-width 3.6
  const aa = Math.max(1.0, size * 0.0045);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = Math.abs(x - cx) - (half - cornerR);
      const dy = Math.abs(y - cy) - (half - cornerR);
      const outsideDist =
        Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) +
        Math.min(Math.max(dx, dy), 0) -
        cornerR;

      const tileAlpha = 1 - smoothstep(-aa, aa, outsideDist);
      if (tileAlpha <= 0) continue;

      const nx = x / size;
      const ny = y / size;

      // Obsidian dark-glass gradient (#131c2e -> #090e19 -> #04070d)
      const diag = clamp01((nx + ny) * 0.5);
      let r = 19 - diag * 15;
      let g = 28 - diag * 21;
      let b = 46 - diag * 33;

      // Subtle emerald-to-cyan radial inner glow
      const glowEmerald = Math.exp(-((nx - 0.30) ** 2 + (ny - 0.28) ** 2) / 0.19);
      r += 16 * glowEmerald;
      g += 72 * glowEmerald;
      b += 46 * glowEmerald;

      const glowCyan = Math.exp(-((nx - 0.72) ** 2 + (ny - 0.62) ** 2) / 0.22);
      r += 14 * glowCyan;
      g += 46 * glowCyan;
      b += 74 * glowCyan;

      // Top-left dark glass specular sheen
      const sheen = clamp01(1 - (nx * 0.7 + ny * 1.05));
      r += 18 * sheen * sheen;
      g += 24 * sheen * sheen;
      b += 34 * sheen * sheen;

      blendPixel(
        rgba,
        idx,
        Math.min(255, r),
        Math.min(255, g),
        Math.min(255, b),
        tileAlpha
      );

      // Subtle frosted outer rim highlight (~1.5px in 64px space)
      const rimThickness = 1.5 * s;
      const borderBand =
        smoothstep(-rimThickness - aa, -rimThickness + aa, outsideDist) *
        (1 - smoothstep(-aa, aa, outsideDist));
      if (borderBand > 0.01) {
        const topFactor = clamp01(1 - ny * 1.15);
        const rimR = 255 * topFactor + 56 * (1 - topFactor);
        const rimG = 255 * topFactor + 210 * (1 - topFactor);
        const rimB = 255 * topFactor + 225 * (1 - topFactor);
        const rimAlpha = (0.14 + 0.16 * topFactor) * borderBand * tileAlpha;
        blendPixel(rgba, idx, rimR, rimG, rimB, rimAlpha);
      }

      // Compute distances to geometric "N" and sound-wave bars
      let distN = 9999;
      for (const [ax, ay, bx, by] of nSegments) {
        const d = distToSegment(x, y, ax, ay, bx, by);
        if (d < distN) distN = d;
      }
      const distBar1 = distToSegment(x, y, bar1[0], bar1[1], bar1[2], bar1[3]);
      const distBar2 = distToSegment(x, y, bar2[0], bar2[1], bar2[2], bar2[3]);

      const [gr, gg, gb] = sampleNexaGradient(nx, ny);

      // Soft luminous glow aura around the N and wave bars
      const minMarkDist = Math.min(distN, distBar1, distBar2);
      if (minMarkDist < 11 * s) {
        const aura = Math.exp(-(minMarkDist * minMarkDist) / (34 * s * s));
        blendPixel(rgba, idx, gr, gg, gb, aura * 0.28 * tileAlpha);
      }

      // Crisp geometric "N" stroke
      const nAlpha = 1 - smoothstep(nHalfWidth - aa, nHalfWidth + aa, distN);
      if (nAlpha > 0.01) {
        blendPixel(rgba, idx, gr, gg, gb, nAlpha * tileAlpha);
      }

      // Crisp sound-wave bar 1
      const b1Alpha =
        1 - smoothstep(bar1HalfWidth - aa, bar1HalfWidth + aa, distBar1);
      if (b1Alpha > 0.01) {
        blendPixel(rgba, idx, gr, gg, gb, b1Alpha * tileAlpha);
      }

      // Crisp sound-wave bar 2
      const b2Alpha =
        1 - smoothstep(bar2HalfWidth - aa, bar2HalfWidth + aa, distBar2);
      if (b2Alpha > 0.01) {
        blendPixel(rgba, idx, gr, gg, gb, b2Alpha * 0.92 * tileAlpha);
      }
    }
  }

  return rgba;
}

function downsampleRgba(src, srcSize, dstSize) {
  if (srcSize === dstSize) return src;
  const dst = Buffer.alloc(dstSize * dstSize * 4);
  const scale = srcSize / dstSize;

  for (let y = 0; y < dstSize; y++) {
    for (let x = 0; x < dstSize; x++) {
      const x0 = Math.floor(x * scale);
      const y0 = Math.floor(y * scale);
      const x1 = Math.min(srcSize, Math.ceil((x + 1) * scale));
      const y1 = Math.min(srcSize, Math.ceil((y + 1) * scale));

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;

      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const idx = (sy * srcSize + sx) * 4;
          const alpha = src[idx + 3];
          r += src[idx] * alpha;
          g += src[idx + 1] * alpha;
          b += src[idx + 2] * alpha;
          a += alpha;
          count++;
        }
      }

      const outIdx = (y * dstSize + x) * 4;
      const avgA = count > 0 ? a / count : 0;
      if (a > 0) {
        dst[outIdx] = Math.round(r / a);
        dst[outIdx + 1] = Math.round(g / a);
        dst[outIdx + 2] = Math.round(b / a);
        dst[outIdx + 3] = Math.round(avgA);
      }
    }
  }
  return dst;
}

function buildMultiSizeIco(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, png } of pngEntries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // palette colors
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngEntries.map((e) => e.png)]);
}

function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const master = renderMasterIcon(256);
  // Multi-size Windows ICO containing 16, 32, 48, 64, 128, and 256 px PNG frames
  const sizes = [256, 128, 64, 48, 32, 16];
  const entries = sizes.map((size) => {
    const pixels = downsampleRgba(master, 256, size);
    return { size, png: encodePngRgba(size, size, pixels) };
  });

  fs.writeFileSync(PNG_OUT, entries[0].png);
  fs.writeFileSync(ICO_OUT, buildMultiSizeIco(entries));
  console.log(`Generated ${PNG_OUT} and multi-size ${ICO_OUT} (${sizes.join(', ')}px)`);
}

main();
