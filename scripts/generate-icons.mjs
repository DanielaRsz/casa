// Genera los iconos de la PWA sin dependencias externas (solo zlib de Node).
// Uso: node scripts/generate-icons.mjs
// Dibuja una casa blanca sobre el color de la marca, dentro del 60 % central del lienzo, así que
// también cumple la zona segura del 80 % de los iconos «maskable». Sin transparencia (iOS).
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const BRAND = [0xc2, 0x41, 0x0c];
const WHITE = [0xff, 0xff, 0xff];
const SAMPLES = 4; // supersampling para bordes suaves

/** ¿El punto (x, y) en [0, 1] pertenece al dibujo blanco? */
function isHouse(x, y) {
  const cx = 0.5;
  // Techo: triángulo con vértice en (0.5, 0.22) y base de 0.2 a 0.8 en y = 0.47.
  if (y >= 0.22 && y <= 0.47) {
    const halfWidth = ((y - 0.22) / 0.25) * 0.3;
    if (Math.abs(x - cx) <= halfWidth) return true;
  }
  // Cuerpo: rectángulo de 0.28 a 0.72, de y = 0.45 a 0.78, con una puerta recortada.
  if (x >= 0.28 && x <= 0.72 && y >= 0.45 && y <= 0.78) {
    const inDoor = x >= 0.445 && x <= 0.555 && y >= 0.6;
    return !inDoor;
  }
  return false;
}

function render(size, { rgba = false } = {}) {
  const channels = rgba ? 4 : 3;
  const rows = [];
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * channels); // byte de filtro 0 + RGB(A)
    for (let px = 0; px < size; px++) {
      let hits = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          if (isHouse((px + (sx + 0.5) / SAMPLES) / size, (py + (sy + 0.5) / SAMPLES) / size)) hits++;
        }
      }
      const t = hits / (SAMPLES * SAMPLES);
      for (let c = 0; c < 3; c++) {
        row[1 + px * channels + c] = Math.round(BRAND[c] * (1 - t) + WHITE[c] * t);
      }
      if (channels === 4) row[1 + px * channels + 3] = 0xff; // opaco
    }
    rows.push(row);
  }
  return encodePng(size, size, Buffer.concat(rows), channels);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(width, height, raw, channels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits por canal
  header[9] = channels === 4 ? 6 : 2; // RGBA (para el ICO) o RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** ICO con un PNG embebido (lo admiten todos los navegadores actuales). */
function encodeIco(png, size) {
  const header = Buffer.from([0, 0, 1, 0, 1, 0]);
  const entry = Buffer.alloc(16);
  entry[0] = size;
  entry[1] = size;
  entry.writeUInt16LE(1, 4); // planos
  entry.writeUInt16LE(32, 6); // bits por píxel
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(header.length + entry.length, 12);
  return Buffer.concat([header, entry, png]);
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", render(192));
writeFileSync("public/icons/icon-512.png", render(512));
writeFileSync("public/icons/maskable-512.png", render(512));
writeFileSync("public/icons/apple-touch-icon.png", render(180));
writeFileSync("src/app/favicon.ico", encodeIco(render(48, { rgba: true }), 48));
console.log("Iconos generados en public/icons/ y src/app/favicon.ico");
