import { describe, expect, it } from "vitest";
import {
  ConfirmCaptureSchema,
  DetectedItemSchema,
  DetectionResponseSchema,
  ReviewItemSchema,
} from "@/modules/capture/schemas";

// T072 — esquemas de detección y de revisión.
const detected = {
  name: "Leche",
  normalized_name: "leche",
  quantity: 1,
  unit: "l",
  expires_on: "2026-12-20",
  unit_price_cents: null,
  uncertain: false,
};

describe("DetectedItemSchema", () => {
  it("acepta un producto válido", () => {
    expect(DetectedItemSchema.safeParse(detected).success).toBe(true);
    expect(DetectionResponseSchema.safeParse({ items: [detected] }).success).toBe(true);
  });

  it("rechaza campos extra (datos de pago o personales)", () => {
    expect(DetectedItemSchema.safeParse({ ...detected, card_number: "4111" }).success).toBe(false);
    expect(DetectedItemSchema.safeParse({ ...detected, rfc: "XAXX010101000" }).success).toBe(false);
  });

  it("rechaza cantidades ≤ 0 y fechas inválidas, y exige uncertain", () => {
    expect(DetectedItemSchema.safeParse({ ...detected, quantity: 0 }).success).toBe(false);
    expect(DetectedItemSchema.safeParse({ ...detected, expires_on: "20/12/2026" }).success).toBe(false);
    const { uncertain: _u, ...withoutUncertain } = detected;
    expect(DetectedItemSchema.safeParse(withoutUncertain).success).toBe(false);
  });
});

describe("ReviewItemSchema y ConfirmCaptureSchema", () => {
  const review = { name: "Leche", quantity: "2", unit: "l", expires_on: "" };

  it("convierte la cantidad y una fecha vacía en null", () => {
    expect(ReviewItemSchema.parse(review)).toMatchObject({ quantity: 2, expires_on: null, unit_price_cents: null });
  });

  it("exige de 1 a 100 elementos", () => {
    expect(ConfirmCaptureSchema.safeParse({ kind: "productos", items: [] }).success).toBe(false);
    expect(ConfirmCaptureSchema.safeParse({ kind: "productos", items: [review] }).success).toBe(true);
    const many = Array.from({ length: 101 }, () => review);
    expect(ConfirmCaptureSchema.safeParse({ kind: "ticket", items: many }).success).toBe(false);
  });

  it("rechaza un tipo de captura desconocido", () => {
    expect(ConfirmCaptureSchema.safeParse({ kind: "factura", items: [review] }).success).toBe(false);
  });
});
