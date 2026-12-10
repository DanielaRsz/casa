import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { buildSensitiveContext, findPrivacyLeaks } from "@/core/ai/privacy";
import { expandRestrictions, violatesRestrictions } from "@/modules/menu/lib/restrictions";
import { aiPrivacyContext, aiSafeTastes, medicalBlocked } from "@/modules/profile/ai-context";
import { SENSITIVE_PROFILE } from "./fixtures/sensitive-profile";

// LIFE OS, Fase 0 — guardia de privacidad de los prompts y de las imágenes.

const provider = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock("@/core/ai/client", () => ({ getGenAI: () => ({ models: { generateContent: provider.generateContent } }) }));
vi.mock("@/core/env", () => ({ serverEnv: () => ({ GEMINI_MODEL: "modelo-de-prueba", GEMINI_API_KEY: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }) }));

const { callStructured } = await import("@/core/ai/call-structured");
const Schema = z.object({ ok: z.boolean() });
const privacy = aiPrivacyContext(SENSITIVE_PROFILE);

beforeEach(() => {
  provider.generateContent.mockReset();
  provider.generateContent.mockResolvedValue({ text: JSON.stringify({ ok: true }) });
});

describe("findPrivacyLeaks", () => {
  it.each([
    ["nombre", "Receta para Valentina Ruiz"],
    ["nombre", "Porción de JOAQUÍN: 1"],
    ["correo", "escribe a valentina.r@example.com"],
    ["salud", "Adapta el menú a la diabetes"],
    ["salud", "Hipertensión: limita la sal"],
    ["salud", "Tiene ácido úrico alto"],
    ["salud", "Recuerda su alergia"],
    ["salud", "padecimientos del hogar"],
    ["restriccion", "Recuerda: alergia al cacahuate."],
    ["restriccion", "Todo sin gluten, por favor"],
    ["corporal", "mujer de 47 años"],
    ["corporal", "mide 171 cm"],
    ["corporal", "meta de 1800 kcal/día"],
    ["corporal", "complexión robusta"],
  ])("detecta %s en «%s»", (category, text) => {
    expect(findPrivacyLeaks(text, privacy).map((leak) => leak.category)).toContain(category);
  });

  it("no marca prompts de comida normales", () => {
    const normal = "Escribe la receta de «Arroz rojo» para 2 persona(s). Ingredientes: - Arroz: 1 kg - Jitomate: 500 g. " +
      "Cocina mexicana casera y económica; cerca de 600 kcal por porción. ¿Precio en centavos de peso mexicano por 1 kg?";
    expect(findPrivacyLeaks(normal, privacy)).toEqual([]);
  });

  it("los nombres genéricos que crea la app («Persona 1») no cuentan como nombre", () => {
    expect(buildSensitiveContext(["Persona 1", "Ana"], []).names).toEqual(["ana"]);
  });
});

describe("restricciones privadas en el servidor", () => {
  it("«alergia al cacahuate», «intolerancia a la lactosa» y «alergia a los mariscos» bloquean el alimento", () => {
    const blocked = expandRestrictions(["alergia al cacahuate", "intolerancia a la lactosa", "alergia a los mariscos"], []);
    expect(violatesRestrictions("Crema de cacahuate", blocked)).toBe(true);
    expect(violatesRestrictions("Leche entera", blocked)).toBe(true);
    expect(violatesRestrictions("Atún en agua", blocked)).toBe(true);
    expect(violatesRestrictions("Arroz", blocked)).toBe(false);
  });

  it("los gustos que se comparten con la IA excluyen lo que delata una restricción", () => {
    const tastes = aiSafeTastes(SENSITIVE_PROFILE);
    expect(tastes.favorites).toEqual(["Pozole", "Enchiladas verdes"]);
    expect(tastes.dislikes).toEqual(["Hígado", "Brócoli"]);
    expect(medicalBlocked(SENSITIVE_PROFILE)).toContain("cacahuate");
  });
});

describe("callStructured: la guardia falla cerrado", () => {
  it("un prompt con datos privados NO se envía al proveedor", async () => {
    const result = await callStructured({ schema: Schema, prompt: "Menú para Valentina Ruiz, con diabetes", privacy });
    expect(result).toMatchObject({ ok: false, error: { code: "PRIVACIDAD_IA" } });
    expect(provider.generateContent).not.toHaveBeenCalled();
  });

  it("la guardia general aplica aunque la ruta no pase contexto del hogar", async () => {
    const result = await callStructured({ schema: Schema, prompt: "Ficha del alimento «pan para diabéticos»" });
    expect(result).toMatchObject({ ok: false, error: { code: "PRIVACIDAD_IA" } });
    expect(provider.generateContent).not.toHaveBeenCalled();
  });

  it("una imagen sin propósito declarado (p. ej. una foto corporal o de ropa) NO se envía", async () => {
    const result = await callStructured({ schema: Schema, prompt: "Describe la foto", images: [{ mimeType: "image/jpeg", base64: "AAAA" }] });
    expect(result).toMatchObject({ ok: false, error: { code: "PRIVACIDAD_IA" } });
    expect(provider.generateContent).not.toHaveBeenCalled();
  });

  it("un prompt limpio, y una foto de alimentos declarada, sí se envían", async () => {
    const result = await callStructured({
      schema: Schema,
      prompt: "Identifica los alimentos de la foto",
      images: [{ mimeType: "image/jpeg", base64: "AAAA" }],
      imagePurpose: "alimentos",
      privacy,
    });
    expect(result).toEqual({ ok: true, data: { ok: true } });
    expect(provider.generateContent).toHaveBeenCalledTimes(1);
  });
});

function filesUnder(path: string): string[] {
  return statSync(path).isDirectory() ? readdirSync(path).flatMap((entry) => filesUnder(join(path, entry))) : [path];
}

describe("auditoría del código: un solo camino hacia Gemini", () => {
  const sources = filesUnder("src").filter((file) => /\.(ts|tsx)$/.test(file));

  it("solo call-structured.ts y client.ts usan el SDK de Gemini (todo pasa por la guardia)", () => {
    const users = sources.filter((file) => /getGenAI\(|new GoogleGenAI|generateContent\(/.test(readFileSync(file, "utf8")));
    expect(users.map((file) => file.replaceAll("\\", "/")).sort()).toEqual(["src/core/ai/call-structured.ts", "src/core/ai/client.ts"]);
  });

  it("solo la ruta de detección de alimentos envía imágenes", () => {
    const senders = sources.filter((file) => /images:\s*\[/.test(readFileSync(file, "utf8")));
    expect(senders.map((file) => file.replaceAll("\\", "/"))).toEqual(["src/app/api/ai/detectar/route.ts"]);
  });

  it("ningún archivo vuelve a usar los constructores de prompt que filtraban datos", () => {
    for (const file of sources) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/memberPromptLine|membersPromptSection|healthPromptSection/);
    }
  });
});
