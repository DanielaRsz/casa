import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  COLOR_INFO,
  COLORS,
  MAX_ACTIVE_ITEMS,
  nearestColor,
  OCCASIONS,
  photoPath,
  PHOTO_MAX_BYTES,
  SEASONS,
} from "@/modules/wardrobe/catalog";
import { dominantFromPixels } from "@/modules/wardrobe/lib/dominant-color";
import {
  ArchiveWardrobeItemSchema,
  CreateWardrobeItemSchema,
  isJpeg,
  UpdateWardrobeItemSchema,
  validatePhoto,
  WardrobeFieldsSchema,
  WardrobeFiltersSchema,
} from "@/modules/wardrobe/schemas";

// SmartWardrobe, Nivel 1 (D8): ficha con catálogos cerrados, límites y reglas de privacidad.

const SUBJECT = "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ITEM = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const MIGRATION = readFileSync(join("supabase", "migrations", "20261218000100_smartwardrobe.sql"), "utf8");

const base = { name: "Playera blanca", category: "superior" };

describe("WardrobeFieldsSchema", () => {
  it("acepta lo mínimo y normaliza vacíos a null y listas sin duplicados", () => {
    const parsed = WardrobeFieldsSchema.parse({
      ...base, name: "  Playera blanca  ", colors: ["blanco", "blanco", "gris"], size: "  ", brand: "", notes: null,
    });
    expect(parsed).toEqual({
      name: "Playera blanca", category: "superior", colors: ["blanco", "gris"], seasons: [], occasions: [],
      size: null, brand: null, notes: null,
    });
  });

  it("exige nombre y categoría del catálogo", () => {
    expect(WardrobeFieldsSchema.safeParse({ ...base, name: "   " }).success).toBe(false);
    expect(WardrobeFieldsSchema.safeParse({ name: "X" }).success).toBe(false);
    expect(WardrobeFieldsSchema.safeParse({ ...base, category: "pijama" }).success).toBe(false);
    expect(WardrobeFieldsSchema.safeParse({ ...base, name: "x".repeat(61) }).success).toBe(false);
  });

  it("solo acepta valores de los catálogos cerrados y hasta 3 colores", () => {
    expect(WardrobeFieldsSchema.safeParse({ ...base, colors: ["fucsia"] }).success).toBe(false);
    expect(WardrobeFieldsSchema.safeParse({ ...base, colors: ["negro", "blanco", "gris", "rojo"] }).success).toBe(false);
    expect(WardrobeFieldsSchema.safeParse({ ...base, seasons: ["primavera"] }).success).toBe(false);
    expect(WardrobeFieldsSchema.safeParse({ ...base, occasions: ["fiesta"] }).success).toBe(false);
    expect(WardrobeFieldsSchema.safeParse({ ...base, seasons: [...SEASONS], occasions: [...OCCASIONS] }).success).toBe(true);
  });

  it("limita talla, marca y notas", () => {
    expect(WardrobeFieldsSchema.safeParse({ ...base, size: "x".repeat(21) }).success).toBe(false);
    expect(WardrobeFieldsSchema.safeParse({ ...base, brand: "x".repeat(41) }).success).toBe(false);
    expect(WardrobeFieldsSchema.safeParse({ ...base, notes: "x".repeat(201) }).success).toBe(false);
  });

  it("alta, edición y archivo exigen ids válidos", () => {
    expect(CreateWardrobeItemSchema.safeParse({ ...base, subjectId: SUBJECT }).success).toBe(true);
    expect(CreateWardrobeItemSchema.safeParse({ ...base, subjectId: "yo" }).success).toBe(false);
    expect(UpdateWardrobeItemSchema.parse({ ...base, id: ITEM }).removePhoto).toBe(false);
    expect(ArchiveWardrobeItemSchema.safeParse({ id: ITEM }).success).toBe(false);
  });
});

describe("catálogos y límites iguales a la base", () => {
  const sqlList = (pattern: RegExp) => [...(MIGRATION.match(pattern)?.[1] ?? "").matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);

  it("categorías, colores, temporadas y ocasiones coinciden con los check de wardrobe_items", () => {
    expect(sqlList(/category in \(([^)]*)\)/)).toEqual([...CATEGORIES]);
    expect(sqlList(/colors <@ array\[([^\]]*)\]/)).toEqual([...COLORS]);
    expect(sqlList(/seasons <@ array\[([^\]]*)\]/)).toEqual([...SEASONS]);
    expect(sqlList(/occasions <@ array\[([^\]]*)\]/)).toEqual([...OCCASIONS]);
  });

  it("el tope de prendas activas es 300 en la app y en la base", () => {
    expect(MAX_ACTIVE_ITEMS).toBe(300);
    expect(MIGRATION).toMatch(/archived_at is null and i\.id <> new\.id\) >= 300/);
  });

  it("la foto vive en '<subject_id>/<item_id>.jpg' de un bucket privado y cabe en una Server Action", () => {
    expect(photoPath(SUBJECT, ITEM)).toBe(`${SUBJECT}/${ITEM}.jpg`);
    expect(MIGRATION).toMatch(/values \('wardrobe', 'wardrobe', false,/);
    expect(PHOTO_MAX_BYTES).toBeLessThan(1024 * 1024);
  });
});

describe("foto", () => {
  it("es opcional, solo JPEG y de hasta 900 KB", () => {
    expect(validatePhoto(null)).toEqual({ ok: true, photo: null });
    expect(validatePhoto("")).toEqual({ ok: true, photo: null });
    expect(validatePhoto(new Blob(["x"], { type: "image/png" })).ok).toBe(false);
    expect(validatePhoto(new Blob([new Uint8Array(PHOTO_MAX_BYTES + 1)], { type: "image/jpeg" })).ok).toBe(false);
    expect(validatePhoto(new Blob([new Uint8Array(10)], { type: "image/jpeg" })).ok).toBe(true);
  });

  it("reconoce la firma JPEG", () => {
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(isJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
  });
});

describe("color dominante sin IA", () => {
  it("lleva un RGB al color más cercano del catálogo", () => {
    expect(nearestColor(0, 0, 0)).toBe("negro");
    expect(nearestColor(255, 255, 255)).toBe("blanco");
    expect(nearestColor(200, 40, 40)).toBe("rojo");
    expect(nearestColor(30, 40, 80)).toBe("azul_marino");
    expect(nearestColor(...hex(COLOR_INFO.verde.hex))).toBe("verde");
  });

  it("toma el grupo de píxeles más grande e ignora los transparentes", () => {
    const pixels = [
      ...Array.from({ length: 30 }, () => [40, 90, 180, 255]),
      ...Array.from({ length: 10 }, () => [250, 250, 250, 255]),
      ...Array.from({ length: 50 }, () => [0, 0, 0, 0]),
    ].flat();
    expect(dominantFromPixels(pixels)).toBe("azul");
    expect(dominantFromPixels([])).toBeNull();
  });
});

describe("filtros de /ropa", () => {
  it("ignora valores desconocidos y lee «archivadas»", () => {
    expect(WardrobeFiltersSchema.parse({ sujeto: "x", categoria: "pijama", color: "rojo", archivadas: "1" })).toEqual({
      sujeto: undefined, categoria: undefined, color: "rojo", temporada: undefined, ocasion: undefined, archivadas: true,
    });
    expect(WardrobeFiltersSchema.parse({}).archivadas).toBe(false);
  });
});

function filesUnder(path: string): string[] {
  return statSync(path).isDirectory() ? readdirSync(path).flatMap((entry) => filesUnder(join(path, entry))) : [path];
}
const slash = (file: string) => file.replaceAll("\\", "/");

describe("privacidad del guardarropa (D3, D4)", () => {
  it("el panel de superadmin no lista ni cuenta prendas", () => {
    const offenders = filesUnder(join("src", "modules", "admin"))
      .filter((file) => /wardrobe_items|from\(["']wardrobe|getWardrobe|countActiveItems/.test(readFileSync(file, "utf8")));
    expect(offenders.map(slash)).toEqual([]);
  });

  it("la clave de servicio solo se usa en admin, auth y la limpieza de fotos huérfanas", () => {
    const users = filesUnder("src")
      .filter((file) => /\.(ts|tsx)$/.test(file) && readFileSync(file, "utf8").includes("createSupabaseAdminClient("))
      .map(slash)
      .sort();
    expect(users).toEqual([
      "src/core/supabase/admin.ts",
      "src/modules/admin/actions.ts",
      "src/modules/auth/actions.ts",
      "src/modules/wardrobe/cleanup.ts",
    ]);
    const cleanup = readFileSync(join("src", "modules", "wardrobe", "cleanup.ts"), "utf8");
    expect(cleanup).not.toMatch(/\.from\(["']wardrobe_items/);
    expect(cleanup).not.toMatch(/createSignedUrl|download\(|\.list\(/);
  });

  it("ningún archivo del módulo llama a la IA (D4)", () => {
    const offenders = filesUnder(join("src", "modules", "wardrobe"))
      .filter((file) => /@\/core\/ai|gemini|genai/i.test(readFileSync(file, "utf8")));
    expect(offenders.map(slash)).toEqual([]);
  });
});

function hex(value: string): [number, number, number] {
  const n = Number.parseInt(value.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
