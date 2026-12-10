import type { HealthCondition } from "@/modules/health/conditions";
import { expandRestrictions, violatesRestrictions } from "@/modules/menu/lib/restrictions";
import { buildSensitiveContext, findPrivacyLeaks, type SensitiveContext } from "@/core/ai/privacy";

/**
 * Frontera entre el perfil privado y lo que puede ver la IA (LIFE OS, Fase 0).
 *
 * - Se quedan SIEMPRE en el servidor: nombres, padecimientos, alergias y restricciones, datos
 *   corporales y metas de cada integrante. Con ellos se valida cada respuesta de la IA.
 * - Pueden ir a la IA: los gustos del hogar (platillos favoritos y lo que no le gusta), sin
 *   atribuirlos a nadie y quitando cualquiera que coincida con una restricción privada o que
 *   contenga un nombre.
 */
export type PrivateProfile = {
  restrictions: readonly string[];
  dislikedIngredients: readonly string[];
  favoriteDishes: readonly string[];
  healthConditions?: readonly HealthCondition[];
  members?: readonly { name: string }[];
};

/**
 * Lo que ningún prompt puede contener: nombres, frases de restricciones y los alimentos que
 * bloquean (con sus equivalencias) usados como instrucción («sin cacahuate», «evita el maní»).
 */
export function aiPrivacyContext(profile: PrivateProfile): SensitiveContext {
  return buildSensitiveContext(
    (profile.members ?? []).map((member) => member.name),
    profile.restrictions,
    medicalBlocked(profile),
  );
}

/** Todo lo que la respuesta de la IA NO puede incluir (restricciones, padecimientos y rechazos). */
export function privateBlocked(profile: PrivateProfile): string[] {
  return expandRestrictions([...profile.restrictions], [...profile.dislikedIngredients], profile.healthConditions ?? []);
}

/** Solo lo que viene de alergias, restricciones y padecimientos: nunca se revela a la IA. */
export function medicalBlocked(profile: PrivateProfile): string[] {
  return expandRestrictions([...profile.restrictions], [], profile.healthConditions ?? []);
}

/** Gustos que sí pueden enviarse a la IA. */
export function aiSafeTastes(profile: PrivateProfile): { favorites: string[]; dislikes: string[] } {
  const medical = medicalBlocked(profile);
  const privacy = aiPrivacyContext(profile);
  const safe = (item: string) => !violatesRestrictions(item, medical) && findPrivacyLeaks(item, privacy).length === 0;
  return { favorites: profile.favoriteDishes.filter(safe), dislikes: profile.dislikedIngredients.filter(safe) };
}
