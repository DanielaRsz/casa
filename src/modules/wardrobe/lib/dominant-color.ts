import { nearestColor, type WardrobeColor } from "../catalog";

const SAMPLE = 48;
const STEP = 32;

/**
 * Color dominante de la zona central de una foto, calculado en el navegador (sin IA, D4).
 * Reduce la imagen a 48×48, toma el 60 % central (la prenda suele estar al centro), agrupa los
 * píxeles en cubetas de color y devuelve el color del catálogo más cercano al grupo más grande.
 */
export async function dominantColor(blob: Blob): Promise<WardrobeColor | null> {
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE;
    canvas.height = SAMPLE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      bitmap.close();
      return null;
    }
    context.drawImage(bitmap, 0, 0, SAMPLE, SAMPLE);
    bitmap.close();
    const margin = Math.round(SAMPLE * 0.2);
    const { data } = context.getImageData(margin, margin, SAMPLE - 2 * margin, SAMPLE - 2 * margin);
    return dominantFromPixels(data);
  } catch {
    return null;
  }
}

/** Parte pura (probada en tests/unit): píxeles RGBA → color del catálogo. */
export function dominantFromPixels(data: ArrayLike<number>): WardrobeColor | null {
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const key = Math.floor(r / STEP) * 64 + Math.floor(g / STEP) * 8 + Math.floor(b / STEP);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }
  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) best = bucket;
  }
  if (!best) return null;
  return nearestColor(best.r / best.count, best.g / best.count, best.b / best.count);
}
