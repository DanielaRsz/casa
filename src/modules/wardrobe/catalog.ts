/**
 * Catálogos cerrados de SmartWardrobe (D8). Deben coincidir con los `check` de
 * `wardrobe_items` en supabase/migrations/20261218000100_smartwardrobe.sql.
 */

export const CATEGORIES = [
  "superior",
  "inferior",
  "vestido",
  "abrigo",
  "calzado",
  "accesorio",
  "ropa_interior",
  "deporte",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  superior: "Parte de arriba",
  inferior: "Parte de abajo",
  vestido: "Vestido o conjunto",
  abrigo: "Abrigo o chamarra",
  calzado: "Calzado",
  accesorio: "Accesorio",
  ropa_interior: "Ropa interior",
  deporte: "Deporte",
};

export const COLORS = [
  "negro",
  "blanco",
  "gris",
  "beige",
  "cafe",
  "azul_marino",
  "azul",
  "celeste",
  "verde",
  "amarillo",
  "naranja",
  "rojo",
  "vino",
  "rosa",
  "morado",
  "dorado",
  "plateado",
  "multicolor",
] as const;
export type WardrobeColor = (typeof COLORS)[number];

/** Etiqueta y color de muestra (hex) de cada color del catálogo. */
export const COLOR_INFO: Record<WardrobeColor, { label: string; hex: string }> = {
  negro: { label: "Negro", hex: "#1f1f1f" },
  blanco: { label: "Blanco", hex: "#f7f7f5" },
  gris: { label: "Gris", hex: "#8c8c8c" },
  beige: { label: "Beige", hex: "#d8c7a3" },
  cafe: { label: "Café", hex: "#6f4a2f" },
  azul_marino: { label: "Azul marino", hex: "#1c2a4f" },
  azul: { label: "Azul", hex: "#2f5fb3" },
  celeste: { label: "Celeste", hex: "#8ec5e8" },
  verde: { label: "Verde", hex: "#3d8b4a" },
  amarillo: { label: "Amarillo", hex: "#f2cc3a" },
  naranja: { label: "Naranja", hex: "#ef7d2d" },
  rojo: { label: "Rojo", hex: "#c8302c" },
  vino: { label: "Vino", hex: "#6e1f2e" },
  rosa: { label: "Rosa", hex: "#ef9ab5" },
  morado: { label: "Morado", hex: "#73479c" },
  dorado: { label: "Dorado", hex: "#c9a43a" },
  plateado: { label: "Plateado", hex: "#c0c4c8" },
  multicolor: { label: "Multicolor", hex: "conic-gradient(#c8302c, #f2cc3a, #3d8b4a, #2f5fb3, #73479c, #c8302c)" },
};

export const SEASONS = ["calor", "frio", "lluvia", "todo"] as const;
export type Season = (typeof SEASONS)[number];
export const SEASON_LABEL: Record<Season, string> = {
  calor: "Calor",
  frio: "Frío",
  lluvia: "Lluvia",
  todo: "Todo el año",
};

export const OCCASIONS = ["casual", "trabajo", "escuela", "formal", "deporte", "casa"] as const;
export type Occasion = (typeof OCCASIONS)[number];
export const OCCASION_LABEL: Record<Occasion, string> = {
  casual: "Casual",
  trabajo: "Trabajo",
  escuela: "Escuela",
  formal: "Formal",
  deporte: "Deporte",
  casa: "Casa",
};

/** Límites de la ficha (iguales a la base). */
export const MAX_COLORS = 3;
export const NAME_MAX = 60;
export const SIZE_MAX = 20;
export const BRAND_MAX = 40;
export const NOTES_MAX = 200;
/** Prendas activas (sin archivar) por sujeto; la base lo valida con LIMITE_PRENDAS. */
export const MAX_ACTIVE_ITEMS = 300;

/** Bucket privado de Storage y duración de las URL firmadas (1 hora). */
export const WARDROBE_BUCKET = "wardrobe";
export const SIGNED_URL_SECONDS = 60 * 60;
/** Foto de la prenda: lado mayor y peso máximos (bajo el límite de 1 MB de las Server Actions). */
export const PHOTO_MAX_SIDE_PX = 1024;
export const PHOTO_MAX_BYTES = 900 * 1024;

/** Ruta de la foto en el bucket: '<subject_id>/<item_id>.jpg' (la base solo acepta esta). */
export function photoPath(subjectId: string, itemId: string): string {
  return `${subjectId}/${itemId}.jpg`;
}

/**
 * Color del catálogo más cercano a un RGB (distancia «redmean», buena aproximación perceptual).
 * Excluye `multicolor`, que no es un color de muestra.
 */
export function nearestColor(r: number, g: number, b: number): WardrobeColor {
  let best: WardrobeColor = "gris";
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const color of COLORS) {
    if (color === "multicolor") continue;
    const [cr, cg, cb] = hexToRgb(COLOR_INFO[color].hex);
    const rMean = (r + cr) / 2;
    const dr = r - cr;
    const dg = g - cg;
    const db = b - cb;
    const distance = (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = color;
    }
  }
  return best;
}

export function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
