import { describe, expect, it } from "vitest";
import { GeneratedMenuSchema } from "@/modules/menu/schemas";
import { toGeminiJsonSchema } from "@/core/ai/gemini-schema";

// El esquema que se envía a Gemini no lleva límites que la API rechaza por «demasiados estados».
describe("toGeminiJsonSchema", () => {
  const json = JSON.stringify(toGeminiJsonSchema(GeneratedMenuSchema));

  it("quita límites de arreglos, longitudes y rangos numéricos", () => {
    for (const keyword of ["minItems", "maxItems", "minLength", "maxLength", "minimum", "maximum", "exclusiveMinimum", "$schema"]) {
      expect(json).not.toContain(`"${keyword}"`);
    }
  });

  it("conserva tipos, enums, campos obligatorios y la forma de los objetos", () => {
    expect(json).toContain('"enum":["desayuno","comida","cena"]');
    expect(json).toContain('"required":["dishes"]');
    expect(json).toContain('"additionalProperties":false');
    expect(json).toContain('"anyOf"');
  });
});
