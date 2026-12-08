/* Генератор иконок OrbitTab (icon-48/96/128.png) без внешних
   зависимостей: рисует RGBA-канвас (суперсэмплинг 4x для сглаживания)
   и кодирует обычный PNG через zlib. Запуск: node tools/make-icon.js
   Дизайн: тёмный скруглённый квадрат, орбита (эллипс), планета
   с градиентом и спутник на орбите. */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

/* ---------- PNG ---------- */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePNG(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // RGBA
  // фильтр 0 на каждую строку
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ---------- Рисование ---------- */
const SS = 4;                 // суперсэмплинг
const RING_A = 0.37, RING_B = 0.155, RING_ROT = -0.55, RING_HW = 0.016;
const PLANET_C = [0.5, 0.485], PLANET_R = 0.195;
const SAT_T = 0.15;           // параметр спутника на эллипсе

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);

/* цвет фона: вертикальный градиент #0F172A → #1E293B */
function bgColor(v) {
  const t = clamp01((v - 0.05) / 0.95);
  return [lerp(0x0f, 0x1e, t), lerp(0x17, 0x29, t), lerp(0x2a, 0x3b, t)];
}

/* точка на орбите по угловому параметру (эллипс + поворот) */
function ringPoint(t) {
  const x = RING_A * Math.cos(t), y = RING_B * Math.sin(t);
  const c = Math.cos(RING_ROT), s = Math.sin(RING_ROT);
  return [0.5 + c * x - s * y, 0.5 + s * x + c * y];
}

/* расстояние до эллипса — поиском по параметрическим точкам */
function ringDist(u, v) {
  const dx = u - 0.5, dy = v - 0.5;
  const c = Math.cos(RING_ROT), s = Math.sin(RING_ROT);
  const xr = c * dx + s * dy, yr = -s * dx + c * dy;
  const f = Math.sqrt((xr / RING_A) ** 2 + (yr / RING_B) ** 2);
  if (Math.abs(f - 1) > 0.6) return 9; // грубый отсев
  let best = 9;
  for (let i = 0; i < 128; i++) {
    const p = ringPoint((i / 128) * Math.PI * 2);
    const d = (p[0] - u) ** 2 + (p[1] - v) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

function render(size) {
  const W = size * SS;
  const buf = Buffer.alloc(W * W * 4);
  const sat = ringPoint(SAT_T * Math.PI * 2);

  for (let py = 0; py < W; py++) {
    for (let px = 0; px < W; px++) {
      const u = (px + 0.5) / W, v = (py + 0.5) / W;
      const i = (py * W + px) * 4;

      /* скруглённый квадрат — маска прозрачности */
      const mx = Math.min(u, 1 - u), my = Math.min(v, 1 - v);
      const R = 0.215;
      let inside;
      if (mx < R && my < R) inside = (mx - R) ** 2 + (my - R) ** 2 <= R * R;
      else inside = true;
      if (!inside) continue;

      let [r, g, b] = bgColor(v);

      /* орбита (за планетой) */
      const dr = ringDist(u, v);
      if (dr <= RING_HW) {
        const k = clamp01((RING_HW - dr) / (RING_HW * 0.45)); // мягкий край
        r = lerp(r, 0x38, k); g = lerp(g, 0xbd, k); b = lerp(b, 0xf8, k);
      }

      /* планета с радиальным градиентом от блика */
      const dp = Math.hypot(u - PLANET_C[0], v - PLANET_C[1]);
      if (dp <= PLANET_R) {
        const dl = Math.hypot(u - 0.42, v - 0.38);
        const sh = Math.pow(clamp01(1 - dl / 0.5), 1.4);
        r = lerp(0x1d, 0x7d, sh); g = lerp(0x4e, 0xd3, sh); b = lerp(0xd8, 0xfc, sh);
        /* тонкая тень у нижнего края */
        const edge = clamp01((PLANET_R - dp) / 0.03);
        r *= lerp(0.75, 1, edge); g *= lerp(0.75, 1, edge); b *= lerp(0.75, 1, edge);
      }

      /* спутник на орбите */
      const ds = Math.hypot(u - sat[0], v - sat[1]);
      if (ds <= 0.038) {
        const k = clamp01((0.038 - ds) / 0.012);
        r = lerp(r, 0xf8, k); g = lerp(g, 0xfa, k); b = lerp(b, 0xfc, k);
      }

      buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = 255;
    }
  }

  /* даунсэмплинг SS×SS → size */
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const i = (((y * SS + sy) * W) + x * SS + sx) * 4;
          r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; a += buf[i + 3];
        }
      }
      const n = SS * SS, o = (y * size + x) * 4;
      out[o] = Math.round(r / n); out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n); out[o + 3] = Math.round(a / n);
    }
  }
  return out;
}

const root = path.join(__dirname, "..");
for (const size of [48, 96, 128]) {
  const file = path.join(root, "icon-" + size + ".png");
  fs.writeFileSync(file, encodePNG(size, render(size)));
  console.log("✓", path.basename(file));
}
