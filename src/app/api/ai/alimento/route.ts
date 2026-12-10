import { ThinkingLevel } from "@google/genai";
import { requireUserForApi } from "@/modules/auth/guards";
import { AiFoodSchema, FOOD_TAGS, FoodLookupInputSchema } from "@/modules/foods/schemas";
import { readJson, respond } from "@/core/api-response";
import { callStructured } from "@/core/ai/call-structured";
import { consumeQuota } from "@/core/ai/quota";
import { fromZodError } from "@/core/result";

export const maxDuration = 30;

/**
 * Ficha nutricional de un alimento que no está en el catálogo: macros por 100 g, categoría y
 * etiquetas para que el asesor del navegador avise según los padecimientos. Usa la cuota «ajuste».
 */
export async function POST(request: Request) {
  const auth = await requireUserForApi();
  if (!auth.ok) {
    return respond(auth);
  }
  const parsed = FoodLookupInputSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return respond(fromZodError(parsed.error));
  }
  const quota = await consumeQuota(auth.data.supabase, "ajuste");
  if (!quota.ok) {
    return respond(quota);
  }

  const result = await callStructured({
    schema: AiFoodSchema,
    thinkingLevel: ThinkingLevel.MINIMAL,
    prompt: `Eres nutriólogo en México. Da la ficha del alimento «${parsed.data.name}» como se compra en un supermercado mexicano.
- name: nombre correcto en español (con acentos).
- category: una de verdura, fruta, proteina, lacteo, cereal, leguminosa, grasa, bebida, dulce, procesado, condimento.
- emoji: un emoji que lo represente.
- per100: kcal, protein_g, carbs_g, fat_g y fiber_g por 100 g (o 100 ml), según tablas de composición de alimentos.
- unit: la unidad en que se suele comprar (pieza, g, kg, ml, l o paquete).
- piece_g: gramos de 1 pieza o 1 paquete típico, o null si no aplica.
- tags: las que apliquen de ${FOOD_TAGS.join(", ")}.
- tip: una recomendación breve para comerlo de forma saludable.
Si no es un alimento, da la ficha del alimento más parecido. Responde solo con el JSON pedido.`,
  });
  return respond(result);
}
