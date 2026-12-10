import { z } from "zod";
import { addDays, mexicoCityToday } from "@/core/dates";
import { UNITS } from "@/core/units";

export const MEALS = ["desayuno", "comida", "cena"] as const;
export type Meal = (typeof MEALS)[number];
export const MEAL_LABEL: Record<Meal, string> = { desayuno: "Desayuno", comida: "Comida", cena: "Cena" };

export const MENU_DAYS = 15;
export const MENU_DISHES = MENU_DAYS * MEALS.length;

export const UnitSchema = z.enum(UNITS);
export const MealSchema = z.enum(MEALS);

/** Orden absoluto de un platillo en la quincena (día × comida). */
export const slotOf = (day: number, meal: Meal) => day * MEALS.length + MEALS.indexOf(meal);

// Los esquemas que se envían a Gemini como `responseJsonSchema` no llevan transformaciones.

export const DishIngredientSchema = z.object({
  name: z.string().min(1).max(80),
  normalized_name: z.string().min(1).max(80),
  quantity: z.number().positive(),
  unit: UnitSchema,
  from_pantry: z.boolean(),
  /** Precio estimado por unidad base (kg, l, pieza o paquete) en centavos; se pide siempre. */
  est_unit_price_cents: z.number().int().positive().nullable(),
});
export type DishIngredient = z.infer<typeof DishIngredientSchema>;

/** Nutrición de UNA porción (por persona): kcal y gramos de macronutrientes y fibra. */
export const NutritionSchema = z.object({
  kcal: z.number().min(0).max(5000),
  protein_g: z.number().min(0).max(500),
  carbs_g: z.number().min(0).max(1000),
  fat_g: z.number().min(0).max(500),
  fiber_g: z.number().min(0).max(200),
});
export type Nutrition = z.infer<typeof NutritionSchema>;
export const NUTRIENTS = ["kcal", "protein_g", "carbs_g", "fat_g", "fiber_g"] as const satisfies readonly (keyof Nutrition)[];

const LeftoverFromSchema = z.object({ day_index: z.number().int(), meal: MealSchema });

export const GeneratedDishSchema = z.object({
  day_index: z.number().int().min(0).max(MENU_DAYS - 1),
  meal: MealSchema,
  name: z.string().min(1).max(120),
  ingredients: z.array(DishIngredientSchema).max(25),
  is_leftover: z.boolean(),
  leftover_from: LeftoverFromSchema.nullable(),
  nutrition: NutritionSchema,
});
export type GeneratedDish = z.infer<typeof GeneratedDishSchema>;

export const GeneratedMenuSchema = z
  .object({ dishes: z.array(GeneratedDishSchema).length(MENU_DISHES) })
  .superRefine(({ dishes }, ctx) => {
    const slots = new Set<number>();
    dishes.forEach((dish, index) => {
      const slot = slotOf(dish.day_index, dish.meal);
      if (slots.has(slot)) {
        ctx.addIssue({
          code: "custom",
          path: ["dishes", index],
          message: `Día ${dish.day_index} ${dish.meal} está repetido; cada día debe tener desayuno, comida y cena.`,
        });
      }
      slots.add(slot);
      if (dish.leftover_from && slotOf(dish.leftover_from.day_index, dish.leftover_from.meal) >= slot) {
        ctx.addIssue({
          code: "custom",
          path: ["dishes", index, "leftover_from"],
          message: "Un sobrante debe venir de un platillo anterior.",
        });
      }
      if (dish.is_leftover !== (dish.leftover_from !== null)) {
        ctx.addIssue({
          code: "custom",
          path: ["dishes", index, "leftover_from"],
          message: "Un sobrante debe indicar leftover_from, y solo los sobrantes lo indican.",
        });
      }
    });
  });
export type GeneratedMenu = z.infer<typeof GeneratedMenuSchema>;

export const RecipeStepsSchema = z.object({
  steps: z.array(z.string().min(1).max(400)).min(1).max(20),
});

/** Pasos y recomendaciones que devuelve la IA. */
export const RecipeAiSchema = z.object({
  steps: z.array(z.string().min(1).max(400)).min(1).max(20),
  tips: z.array(z.string().min(1).max(300)).max(8),
});

/** Fecha de inicio entre hoy y hoy + 30 días (CDMX). */
export const GenerateMenuInputSchema = z
  .object({ startDate: z.iso.date({ error: "Elige una fecha válida." }) })
  .refine(({ startDate }) => {
    const today = mexicoCityToday();
    return startDate >= today && startDate <= addDays(today, 30);
  }, { path: ["startDate"], error: "La fecha de inicio debe estar entre hoy y los próximos 30 días." });

export const DishIdSchema = z.object({ dishId: z.uuid({ error: "Platillo no válido." }) });

/** Reemplazar un platillo; si ya está cocinado, se exige `confirm`. */
export const ReplaceDishInputSchema = DishIdSchema.extend({ confirm: z.boolean().default(false) });

/** Sustituir un ingrediente del platillo por otro (FR-020). */
export const SubstituteInputSchema = DishIdSchema.extend({
  /** `normalized_name` del ingrediente que se sustituye. */
  ingredient: z.string().min(1, { error: "Elige el ingrediente que quieres cambiar." }),
  replacement: z.object({
    name: z.string().trim().min(1, { error: "Escribe el ingrediente nuevo." }).max(80, { error: "Máximo 80 caracteres." }),
    quantity: z.coerce.number({ error: "Escribe una cantidad." }).positive({ error: "La cantidad debe ser mayor que 0." }).max(10_000),
    unit: UnitSchema,
  }),
  confirm: z.boolean().default(false),
});
export type SubstituteInput = z.input<typeof SubstituteInputSchema>;

/** Platillo de reemplazo que devuelve la IA. */
export const ReplacementDishSchema = z.object({
  name: z.string().min(1).max(120),
  ingredients: z.array(DishIngredientSchema).min(1).max(25),
  nutrition: NutritionSchema,
});

/** Precio estimado de un ingrediente, en centavos por unidad base. */
export const PriceEstimateSchema = z.object({ unit_price_cents: z.number().int().positive() });

/** Nutrición por porción que estima la IA tras sustituir un ingrediente. */
export const NutritionEstimateSchema = z.object({ nutrition: NutritionSchema });
