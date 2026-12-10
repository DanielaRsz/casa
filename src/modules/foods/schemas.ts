import { z } from "zod";
import { NutritionSchema, UnitSchema } from "@/modules/menu/schemas";

export const FOOD_CATEGORIES = [
  "verdura", "fruta", "proteina", "lacteo", "cereal", "leguminosa", "grasa", "bebida", "dulce", "procesado", "condimento",
] as const;
export const FOOD_TAGS = [
  "azucar", "refinado", "embutido", "frito", "picante", "visceras", "marisco", "sodio", "fodmap", "hierro",
  "fibra", "proteina", "grasa-buena", "grasa-saturada", "lacteo", "cafeina", "alcohol", "acido",
] as const;

export const FoodLookupInputSchema = z.object({
  name: z.string().trim().min(2, { error: "Escribe al menos 2 letras." }).max(80, { error: "Máximo 80 caracteres." }),
});

/** Ficha de un alimento que estima la IA cuando no está en el catálogo. */
export const AiFoodSchema = z.object({
  name: z.string().min(1).max(80),
  category: z.enum(FOOD_CATEGORIES),
  emoji: z.string().min(1).max(8),
  per100: NutritionSchema,
  unit: UnitSchema,
  piece_g: z.number().positive().max(10_000).nullable(),
  tags: z.array(z.enum(FOOD_TAGS)).max(8),
  tip: z.string().max(240),
});
export type AiFood = z.infer<typeof AiFoodSchema>;
