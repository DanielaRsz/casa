import { z } from "zod";
import { HealthConditionSchema, type HealthCondition } from "@/modules/health/conditions";
import { householdConditions, HouseholdMembersSchema, type HouseholdMember } from "@/modules/household/members";
import { parseMXNToCents } from "@/core/money";

/** Tope del presupuesto quincenal: $100,000 MXN (CHECK de `preference_profiles`). */
export const MAX_BUDGET_CENTS = 10_000_000;

/** Lista de textos: recorta, quita vacíos y duplicados (sin distinguir mayúsculas). */
const tagList = (max: number, label: string) =>
  z
    .array(z.string().trim().max(80, { error: `Cada elemento de ${label} debe tener como máximo 80 caracteres.` }))
    .transform((items) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        const key = item.toLocaleLowerCase("es-MX");
        if (item === "" || seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });
    })
    .pipe(z.array(z.string()).max(max, { error: `Puedes agregar como máximo ${max} elementos en ${label}.` }));

const budget = z
  .union([z.string(), z.number()], { error: "Escribe tu presupuesto quincenal." })
  .transform((value, ctx) => {
    const cents = parseMXNToCents(value);
    if (cents === null) {
      ctx.addIssue({ code: "custom", message: "Escribe un presupuesto válido mayor que $0, por ejemplo 1500." });
      return z.NEVER;
    }
    if (cents > MAX_BUDGET_CENTS) {
      ctx.addIssue({ code: "custom", message: "El presupuesto no puede pasar de $100,000." });
      return z.NEVER;
    }
    return cents;
  });

const householdSize = z.coerce
  .number({ error: "Elige cuántas personas comen en casa." })
  .int({ error: "Elige cuántas personas comen en casa." })
  .min(1, { error: "Debe haber al menos 1 persona." })
  .max(8, { error: "Como máximo 8 personas." });

export const ProfileSchema = z
  .object({
    favoriteDishes: tagList(30, "platillos favoritos"),
    dislikedIngredients: tagList(50, "ingredientes que no te gustan"),
    restrictions: tagList(30, "alergias y restricciones"),
    budgetCents: budget,
    householdSize,
    healthConditions: z
      .array(HealthConditionSchema, { error: "Elige padecimientos de la lista." })
      .max(12)
      .default([])
      .transform((items) => [...new Set(items)]),
    /** Integrantes del hogar; si hay, definen el número de personas y los padecimientos. */
    members: HouseholdMembersSchema.default([]),
  })
  .transform((data) =>
    data.members.length > 0
      ? { ...data, householdSize: data.members.length, healthConditions: householdConditions(data.members) }
      : data,
  );
export type ProfileInput = z.input<typeof ProfileSchema>;
export type ProfileData = z.output<typeof ProfileSchema>;

/**
 * Perfil tal como se lee de la base de datos. favoriteDishes, dislikedIngredients y restrictions
 * ya incluyen lo de cada integrante (el menú es uno solo para todo el hogar).
 */
export type Profile = {
  favoriteDishes: string[];
  dislikedIngredients: string[];
  restrictions: string[];
  budgetCents: number | null;
  householdSize: number | null;
  healthConditions: HealthCondition[];
  members: HouseholdMember[];
};

/** El perfil está completo cuando tiene presupuesto y número de personas (US3, AC1). */
export function isProfileComplete(
  profile: Pick<Profile, "budgetCents" | "householdSize"> | null,
): profile is Profile & { budgetCents: number; householdSize: number } {
  return profile !== null && profile.budgetCents !== null && profile.householdSize !== null;
}
