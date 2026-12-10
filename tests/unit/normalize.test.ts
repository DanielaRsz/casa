import { describe, expect, it } from "vitest";
import { normalizeName } from "@/core/normalize";

// T019 — normalizeName: clave estable para comparar productos entre fotos, alacena y precios.
describe("normalizeName", () => {
  it("pasa a minúsculas y quita acentos", () => {
    expect(normalizeName("Limón")).toBe("limon");
    expect(normalizeName("MAÍZ")).toBe("maiz");
    expect(normalizeName("Champiñón")).toBe("champinon");
  });

  it("recorta y colapsa los espacios", () => {
    expect(normalizeName("  pechuga   de  pollo ")).toBe("pechuga de pollo");
  });

  it("convierte plurales simples a singular", () => {
    expect(normalizeName("Huevos")).toBe("huevo");
    expect(normalizeName("Tomates")).toBe("tomate");
    expect(normalizeName("Frijoles")).toBe("frijol");
    expect(normalizeName("arroz")).toBe("arroz");
    expect(normalizeName("Limones")).toBe("limon");
  });

  it("maneja otros plurales comunes de la cocina mexicana", () => {
    expect(normalizeName("Chiles poblanos")).toBe("chile poblano");
    expect(normalizeName("Nopales")).toBe("nopal");
    expect(normalizeName("Nueces")).toBe("nuez");
    expect(normalizeName("Camarones")).toBe("camaron");
    expect(normalizeName("Pechugas de pollo")).toBe("pechuga de pollo");
  });

  it("no altera palabras cortas ni las que no son plurales", () => {
    expect(normalizeName("sal")).toBe("sal");
    expect(normalizeName("carne de res")).toBe("carne de res");
    expect(normalizeName("leche")).toBe("leche");
  });

  it("es idempotente", () => {
    const once = normalizeName("Chiles Jalapeños");
    expect(normalizeName(once)).toBe(once);
  });
});
