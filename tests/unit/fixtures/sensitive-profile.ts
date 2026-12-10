import { HouseholdMemberSchema, type HouseholdMember } from "@/modules/household/members";
import { householdConditions } from "@/modules/household/members";
import type { Profile } from "@/modules/profile/schemas";

/**
 * Perfil con TODOS los tipos de dato privado que nunca deben llegar a la IA (Fase 0): nombres,
 * sexo, edad, altura, peso, complexión, objetivo, padecimientos, alergias y restricciones.
 * Los números son poco comunes a propósito, para detectarlos sin falsos positivos.
 */
export const SENSITIVE_MEMBERS: HouseholdMember[] = [
  HouseholdMemberSchema.parse({
    id: "m1",
    name: "Valentina Ruiz",
    sex: "mujer",
    age: 47,
    heightCm: 171,
    weightKg: 83.7,
    build: "robusta",
    activity: "ligera",
    goal: "bajar-grasa",
    conditions: ["diabetes", "hipertension"],
    likes: ["Enchiladas verdes"],
    dislikes: ["Brócoli"],
    restrictions: ["alergia al cacahuate"],
  }),
  HouseholdMemberSchema.parse({
    id: "m2",
    name: "Joaquín",
    sex: "hombre",
    age: 12,
    heightCm: 148,
    weightKg: 41.2,
    build: "delgada",
    activity: "intensa",
    goal: "mantener",
    conditions: ["anemia"],
    restrictions: ["sin gluten"],
  }),
];

/** Perfil tal como lo devuelve `getProfile` (los gustos y restricciones ya incluyen los de cada integrante). */
export const SENSITIVE_PROFILE: Profile = {
  favoriteDishes: ["Pozole", "Enchiladas verdes", "Tostadas de camarón"],
  dislikedIngredients: ["Hígado", "Brócoli"],
  restrictions: ["sin mariscos", "alergia al cacahuate", "sin gluten"],
  budgetCents: 150_000,
  householdSize: 2,
  healthConditions: householdConditions(SENSITIVE_MEMBERS),
  members: SENSITIVE_MEMBERS,
};

/**
 * Lo que NUNCA puede aparecer en un prompt de ese hogar (sin distinguir mayúsculas ni acentos).
 * Incluye los términos que delatan un padecimiento o una alergia aunque no se nombre a nadie.
 */
export const FORBIDDEN_PROMPT_TERMS: RegExp[] = [
  // Nombres
  /valentina/, /ruiz/, /joaquin/,
  // Padecimientos y vocabulario médico
  /diabet/, /hipertens/, /anemia/, /padecimiento/, /\bsalud\b/, /diagnost/, /prefiere:/, /limita:/,
  /carbohidratos por platillo/,
  // Alergias y restricciones (y su forma de lista)
  /alergi/, /cacahuate/, /gluten/, /marisco/, /camaron/, /restricci/, /intoleran/, /prohibid/, /nunca uses/,
  // Restricciones médicas derivadas (alimentos que evitan la diabetes o la hipertensión)
  /refresco/, /mermelada/, /piloncillo/, /salchicha/, /consome/, /salsa de soya/,
  // Datos corporales y metas personales
  /\b47\b/, /\b171\b/, /83[.,]7/, /\b148\b/, /41[.,]2/, /\bmujer\b/, /\bhombre\b/, /\banos\b/, /kcal\s*\/\s*dia/,
  /\bimc\b/, /complexion/, /robusta/, /delgada/, /bajar grasa|bajar-grasa/, /objetivo/,
];

/** Texto sin acentos y en minúsculas, para comparar con `FORBIDDEN_PROMPT_TERMS`. */
export const plainText = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Términos prohibidos encontrados en un texto enviado a la IA. */
export function forbiddenTermsIn(text: string): string[] {
  const plain = plainText(text);
  return FORBIDDEN_PROMPT_TERMS.filter((pattern) => pattern.test(plain)).map(String);
}
