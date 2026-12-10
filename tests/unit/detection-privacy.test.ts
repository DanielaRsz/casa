import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DetectedItemSchema, DetectionResponseSchema } from "@/modules/capture/schemas";

// T162 — privacidad de la detección (A6, FR-011).
const base = {
  name: "Arroz",
  normalized_name: "arroz",
  quantity: 1,
  unit: "kg",
  expires_on: null,
  unit_price_cents: 3200,
  uncertain: false,
};

const PERSONAL_FIELDS = ["card_number", "last4", "rfc", "customer_name", "address", "payment_method", "authorization"];

function filesUnder(path: string): string[] {
  return statSync(path).isDirectory() ? readdirSync(path).flatMap((entry) => filesUnder(join(path, entry))) : [path];
}

describe("privacidad de la detección", () => {
  it.each(PERSONAL_FIELDS)("DetectedItemSchema rechaza el campo %s", (field) => {
    expect(DetectedItemSchema.safeParse({ ...base, [field]: "dato" }).success).toBe(false);
  });

  it("la respuesta completa tampoco admite campos fuera de items", () => {
    expect(DetectionResponseSchema.safeParse({ items: [base], total: 12345, rfc: "XAXX010101000" }).success).toBe(false);
  });

  it("ni la ruta de detección ni la captura guardan, registran ni almacenan fotos", () => {
    const sources = [join("src", "app", "api", "ai", "detectar", "route.ts"), ...filesUnder(join("src", "modules", "capture"))];
    for (const file of sources) {
      const code = readFileSync(file, "utf8");
      expect(code, file).not.toMatch(/supabase\.storage|\.storage\.from\(|fs\.write|writeFile|console\.(log|info|debug|warn|error)/);
    }
  });
});
