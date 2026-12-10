import { z } from "zod";
import { UNITS } from "@/core/units";

export const CAPTURE_KINDS = ["refri", "productos", "ticket"] as const;
export const CaptureKindSchema = z.enum(CAPTURE_KINDS);
export type CaptureKind = z.infer<typeof CaptureKindSchema>;

/**
 * Producto detectado por la IA (salida). `.strict()`: SOLO campos de producto, nunca datos de
 * pago o personales (FR-011, R6). `uncertain` marca lo leído con poca claridad (CL5).
 */
export const DetectedItemSchema = z
  .object({
    name: z.string().min(1).max(80),
    normalized_name: z.string().min(1).max(80),
    quantity: z.number().positive().max(10000),
    unit: z.enum(UNITS),
    expires_on: z.iso.date().nullable(),
    unit_price_cents: z.number().int().positive().nullable(),
    uncertain: z.boolean(),
  })
  .strict();
export type DetectedItem = z.infer<typeof DetectedItemSchema>;

export const DetectionResponseSchema = z.object({ items: z.array(DetectedItemSchema).max(60) }).strict();

/** Renglón de la lista de revisión, ya editado por el usuario. */
export const ReviewItemSchema = z.object({
  name: z.string().trim().min(1, { error: "Escribe el nombre." }).max(80, { error: "Máximo 80 caracteres." }),
  quantity: z.coerce.number({ error: "Escribe la cantidad." }).positive({ error: "La cantidad debe ser mayor que 0." }).max(10000),
  unit: z.enum(UNITS, { error: "Elige una unidad." }),
  expires_on: z.iso.date({ error: "Fecha no válida." }).nullable().or(z.literal("").transform(() => null)),
  unit_price_cents: z.number().int().positive().nullable().default(null),
  /**
   * true: el producto ya está en la alacena y se ACTUALIZA a la cantidad detectada (escaneo del
   * refri = inventario actual). false: se suma a lo que ya hay (compra nueva).
   */
  replace: z.boolean().default(false),
});
export type ReviewItem = z.infer<typeof ReviewItemSchema>;

export const ConfirmCaptureSchema = z.object({
  kind: CaptureKindSchema,
  items: z
    .array(ReviewItemSchema)
    .min(1, { error: "Agrega al menos un producto." })
    .max(100, { error: "Como máximo 100 productos por captura." }),
});
export type ConfirmCaptureInput = z.input<typeof ConfirmCaptureSchema>;
