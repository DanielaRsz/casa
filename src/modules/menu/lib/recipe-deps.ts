import "server-only";
import { ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { callStructured } from "@/core/ai/call-structured";
import { consumeQuota } from "@/core/ai/quota";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { aiPrivacyContext, medicalBlocked, privateBlocked } from "@/modules/profile/ai-context";
import { getProfile } from "@/modules/profile/queries";
import type { Profile } from "@/modules/profile/schemas";
import { RecipeAiSchema, UnitSchema } from "../schemas";
import type { RecipeDeps } from "./ensure-recipe-steps";

const DishRowSchema = z.object({
  id: z.string(),
  household_id: z.string(),
  name: z.string(),
  ingredients: z.array(z.object({ name: z.string(), quantity: z.coerce.number(), unit: UnitSchema })),
  recipe_steps: z.array(z.string()).nullable(),
  recipe_tips: z.array(z.string()).nullable().optional(),
  menus: z.object({ household_size: z.number() }),
});

const BASE_COLUMNS = "id, household_id, name, ingredients, recipe_steps, menus(household_size)";

/** Implementación real de las dependencias de `ensureRecipeSteps` (Supabase + Gemini). */
export function recipeDeps(supabase: SupabaseServerClient, userId: string): RecipeDeps {
  // Una sola lectura del perfil por petición (validación y guardia de privacidad).
  let cached: Promise<Profile> | null = null;
  const profile = () => (cached ??= getProfile(supabase, userId));
  return {
    async loadDish(dishId) {
      const read = (columns: string) => supabase.from("menu_dishes").select(columns).eq("id", dishId).maybeSingle();
      let { data, error } = await read(`${BASE_COLUMNS}, recipe_tips`);
      // Sin la migración de integrantes y recetas, la columna no existe (42703).
      if (error?.code === "42703") {
        ({ data, error } = await read(BASE_COLUMNS));
      }
      const parsed = DishRowSchema.safeParse(data);
      if (error || !parsed.success) {
        return null;
      }
      const { menus, ...dish } = parsed.data;
      return { ...dish, household_size: menus.household_size };
    },
    async loadBlocked() {
      return privateBlocked(await profile());
    },
    async loadMedical() {
      return medicalBlocked(await profile());
    },
    consumeQuota: () => consumeQuota(supabase, "receta"),
    generate: async (prompt) =>
      callStructured({ schema: RecipeAiSchema, prompt, privacy: aiPrivacyContext(await profile()), thinkingLevel: ThinkingLevel.MINIMAL }),
    async saveSteps(dishId, steps, tips) {
      // ensureRecipeSteps ya comprobó que el platillo es del hogar; RLS solo deja escribir a sus cuentas.
      const update = (values: object) => supabase.from("menu_dishes").update(values).eq("id", dishId);
      let { error } = await update(tips ? { recipe_steps: steps, recipe_tips: tips } : { recipe_steps: steps });
      if (error?.code === "42703" || error?.code === "PGRST204") {
        ({ error } = await update({ recipe_steps: steps }));
      }
      return !error;
    },
  };
}
