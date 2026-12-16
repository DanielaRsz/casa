/** Lado mayor máximo de la foto enviada a la IA. */
export const MAX_SIDE_PX = 1600;
/** Tamaño máximo tras comprimir (el servidor exige lo mismo). */
export const MAX_BYTES = 1.5 * 1024 * 1024;

export class ImageError extends Error {}

/** Dibuja la imagen en un canvas y la exporta como JPEG; re-codificar elimina el EXIF (R5). */
export function canvasToJpeg(canvas: HTMLCanvasElement, quality = 0.8): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new ImageError("No pudimos procesar la foto. Intenta con otra."))),
      "image/jpeg",
      quality,
    );
  });
}

/**
 * Comprime una foto en el navegador: respeta la orientación, limita el lado mayor a 1600 px y
 * la vuelve a codificar como JPEG sin metadatos (ubicación, dispositivo). Falla en español si el
 * formato no se puede leer o si aún pesa más de 1.5 MB. SmartWardrobe pasa límites menores.
 */
export async function compressImage(
  file: Blob,
  { maxSide = MAX_SIDE_PX, maxBytes = MAX_BYTES }: { maxSide?: number; maxBytes?: number } = {},
): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImageError("No pudimos leer esa imagen. Usa una foto JPG, PNG o HEIC.");
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new ImageError("Tu navegador no pudo procesar la foto.");
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let blob = await canvasToJpeg(canvas, 0.8);
  if (blob.size > maxBytes) {
    blob = await canvasToJpeg(canvas, 0.6);
  }
  if (blob.size > maxBytes) {
    throw new ImageError("La foto es demasiado pesada. Acércate al producto o usa otra foto.");
  }
  return blob;
}
