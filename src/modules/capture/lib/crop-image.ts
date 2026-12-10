import { canvasToJpeg, ImageError } from "./compress-image";

/** Rectángulo de recorte en fracciones (0 a 1) del ancho y alto de la imagen. */
export type CropRect = { x: number; y: number; width: number; height: number };

/**
 * Recorta la zona elegida del ticket y devuelve un JPEG nuevo (FR-029). Solo esa zona se envía a
 * la IA: deja fuera datos de tarjeta, RFC o nombres.
 */
export async function cropImage(blob: Blob, rect: CropRect): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const sx = Math.round(rect.x * bitmap.width);
  const sy = Math.round(rect.y * bitmap.height);
  const sw = Math.max(1, Math.round(rect.width * bitmap.width));
  const sh = Math.max(1, Math.round(rect.height * bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new ImageError("Tu navegador no pudo recortar la foto.");
  }
  context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
  bitmap.close();
  return canvasToJpeg(canvas, 0.85);
}
