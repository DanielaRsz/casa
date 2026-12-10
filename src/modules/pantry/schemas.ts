import { z } from "zod";
import { UNITS, type Unit } from "@/core/units";

/** Alta o edición manual de un producto de la alacena (FR-010). */
export const PantryItemSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, { error: "Escribe el nombre." }).max(80, { error: "Máximo 80 caracteres." }),
  quantity: z.coerce
    .number({ error: "Escribe la cantidad." })
    .positive({ error: "La cantidad debe ser mayor que 0." })
    .max(10000, { error: "La cantidad es demasiado grande." }),
  unit: z.enum(UNITS, { error: "Elige una unidad." }),
  expires_on: z
    .union([z.iso.date({ error: "Fecha no válida." }), z.literal(""), z.null()])
    .optional()
    .transform((value) => (value ? value : null)),
});
export type PantryItemInput = z.input<typeof PantryItemSchema>;

export const DeletePantryItemSchema = z.object({ id: z.uuid({ error: "Producto no válido." }) });

export type PantryItem = {
  id: string;
  name: string;
  normalized_name: string;
  quantity: number;
  unit: Unit;
  expires_on: string | null;
  source: "foto" | "ticket" | "manual" | "compra";
  /** Derivados (CDMX): `expires_on < hoy` y `expires_on ≤ hoy + 3 días`. */
  caducado: boolean;
  porCaducar: boolean;
};
