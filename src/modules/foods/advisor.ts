import { normalizeName } from "@/core/normalize";
import { CONDITION_RULES, type HealthCondition } from "@/modules/health/conditions";
import { expandRestrictions, violatesRestrictions } from "@/modules/menu/lib/restrictions";
import { householdOnly } from "@/modules/household/members";
import type { Food, FoodTag } from "./catalog";

export type AdviceLevel = "evitar" | "moderar" | "recomendado" | "neutral";

export type AdviceReason = { level: Exclude<AdviceLevel, "neutral">; text: string };

export type FoodAdvice = {
  level: AdviceLevel;
  reasons: AdviceReason[];
  /** Alternativas más saludables si hay que evitarlo o moderarlo. */
  swaps: string[];
};

export type AdvisorMember = {
  name: string;
  conditions: HealthCondition[];
  likes?: string[];
  dislikes?: string[];
  restrictions?: string[];
};

/** Lo que el asesor necesita saber del hogar (serializable para pasarlo al navegador). */
export type AdvisorContext = {
  members: AdvisorMember[];
  /** Padecimientos del hogar cuando no hay integrantes registrados. */
  conditions: HealthCondition[];
  restrictions: string[];
  disliked: string[];
};

/** Etiquetas del catálogo que cada padecimiento evita, modera o procura. */
const TAG_RULES: Record<HealthCondition, Partial<Record<FoodTag, Exclude<AdviceLevel, "neutral">>>> = {
  diabetes: { azucar: "evitar", refinado: "moderar", alcohol: "moderar", fibra: "recomendado", proteina: "recomendado" },
  "resistencia-insulina": { azucar: "evitar", refinado: "moderar", fibra: "recomendado", proteina: "recomendado" },
  hipotiroidismo: { embutido: "moderar", frito: "moderar", proteina: "recomendado" },
  "colon-irritable": { fodmap: "evitar", picante: "moderar", frito: "moderar", cafeina: "moderar", alcohol: "moderar" },
  hipertension: { embutido: "evitar", sodio: "moderar", alcohol: "moderar", fibra: "recomendado" },
  "colesterol-alto": { embutido: "evitar", "grasa-saturada": "moderar", frito: "moderar", azucar: "moderar", fibra: "recomendado", "grasa-buena": "recomendado" },
  "gastritis-reflujo": { picante: "evitar", cafeina: "evitar", alcohol: "evitar", acido: "moderar", frito: "moderar", "grasa-saturada": "moderar" },
  "acido-urico": { visceras: "evitar", alcohol: "evitar", marisco: "moderar", azucar: "moderar" },
  anemia: { hierro: "recomendado", cafeina: "moderar" },
};

const SWAPS: Partial<Record<FoodTag, string[]>> = {
  azucar: ["Agua de jamaica sin azúcar", "Fruta entera", "Canela o vainilla para endulzar"],
  refinado: ["Tortilla de maíz", "Avena", "Arroz integral"],
  embutido: ["Pechuga de pollo", "Huevo", "Queso panela"],
  frito: ["Tostadas horneadas", "Verduras al comal", "Palomitas naturales"],
  picante: ["Pimiento morrón", "Cilantro", "Comino u orégano"],
  sodio: ["Hierbas de olor", "Limón", "Especias sin sal"],
  visceras: ["Huevo", "Pollo en porción moderada", "Queso panela"],
  "grasa-saturada": ["Aguacate", "Aceite de oliva", "Queso panela"],
  cafeina: ["Té de manzanilla", "Agua de jamaica sin azúcar"],
  alcohol: ["Agua mineral con limón"],
  fodmap: ["Cebollín (parte verde)", "Zanahoria", "Calabacita"],
};

const RANK: Record<AdviceLevel, number> = { evitar: 3, moderar: 2, recomendado: 1, neutral: 0 };

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
}

/** ¿Algún término de la lista aparece en el alimento (o el alimento dentro del término)? */
function matchTerms(names: string[], terms: string[]): "fuerte" | "debil" | null {
  const normalizedTerms = terms.map(normalizeName);
  if (names.some((name) => violatesRestrictions(name, normalizedTerms))) return "fuerte";
  if (names.some((name) => normalizedTerms.some((term) => violatesRestrictions(term, [name])))) return "debil";
  return null;
}

/**
 * Evalúa un alimento para el hogar: si alguien no debe comerlo por sus padecimientos, si está en
 * sus restricciones o si le conviene. Usa las listas de cada padecimiento y las etiquetas del
 * catálogo. Es orientativo: no sustituye la indicación de un médico o nutriólogo.
 */
export function adviseFood(rawName: string, food: Food | null, context: AdvisorContext): FoodAdvice {
  const names = [normalizeName(rawName), ...(food ? [food.key, ...food.aliases] : [])].filter(Boolean);
  const reasons: AdviceReason[] = [];
  const swapTags = new Set<FoodTag>();

  const blocked = expandRestrictions(context.restrictions, context.disliked);
  if (blocked.length > 0 && names.some((name) => violatesRestrictions(name, blocked))) {
    reasons.push({ level: "evitar", text: "Está en las restricciones o en «No nos gusta» de todo el hogar." });
  }
  reasons.push(...memberTasteReasons(names, context.members));

  const people =
    context.members.length > 0
      ? context.members
      : context.conditions.length > 0
        ? [{ name: "", conditions: context.conditions }]
        : [];
  const conditions = [...new Set(people.flatMap((person) => person.conditions))];

  for (const condition of conditions) {
    const rule = CONDITION_RULES[condition];
    const who = joinNames(people.filter((person) => person.conditions.includes(condition) && person.name).map((person) => person.name));
    const forWho = who ? ` para ${who}` : "";

    let level: AdviceLevel = "neutral";
    const avoid = matchTerms(names, rule.avoid);
    const limit = matchTerms(names, rule.limit);
    const prefer = matchTerms(names, rule.prefer);
    if (avoid === "fuerte") level = "evitar";
    else if (avoid === "debil" || limit) level = "moderar";
    else if (prefer === "fuerte") level = "recomendado";

    for (const tag of food?.tags ?? []) {
      const byTag = TAG_RULES[condition][tag];
      if (byTag && RANK[byTag] > RANK[level]) {
        level = byTag;
      }
      if (byTag && byTag !== "recomendado") {
        swapTags.add(tag);
      }
    }
    if (level === "evitar") {
      reasons.push({ level, text: `Evitar${forWho}: ${rule.label.toLowerCase()}.` });
    } else if (level === "moderar") {
      reasons.push({ level, text: `Con moderación${forWho} por ${rule.label.toLowerCase()}.` });
    } else if (level === "recomendado") {
      reasons.push({ level, text: `Recomendado${forWho}: ayuda con ${rule.label.toLowerCase()}.` });
    }
  }

  const level = reasons.reduce<AdviceLevel>((worst, reason) => (RANK[reason.level] > RANK[worst] ? reason.level : worst), "neutral");
  const swaps =
    level === "evitar" || level === "moderar"
      ? [...new Set([...swapTags].flatMap((tag) => SWAPS[tag] ?? []))].filter((swap) => normalizeName(swap) !== names[0]).slice(0, 4)
      : [];
  return {
    level,
    reasons: reasons.sort((a, b) => RANK[b.level] - RANK[a.level]),
    swaps,
  };
}

/** Avisos por los gustos, rechazos y alergias de cada integrante. */
function memberTasteReasons(names: string[], members: AdvisorMember[]): AdviceReason[] {
  const hits = (terms: string[]) => terms.length > 0 && names.some((name) => violatesRestrictions(name, terms));
  const who = (pick: (member: AdvisorMember) => boolean) => joinNames(members.filter(pick).map((member) => member.name));
  const allergic = who((member) => hits(expandRestrictions(member.restrictions ?? [], [])));
  const dislikes = who((member) => hits(expandRestrictions([], member.dislikes ?? [])));
  const likes = who((member) => hits((member.likes ?? []).map(normalizeName)));
  return [
    ...(allergic ? [{ level: "evitar" as const, text: `Alergia o restricción de ${allergic}.` }] : []),
    ...(dislikes ? [{ level: "moderar" as const, text: `No le gusta a ${dislikes}.` }] : []),
    ...(likes ? [{ level: "recomendado" as const, text: `¡Le encanta a ${likes}!` }] : []),
  ];
}

/** Resumen rápido de macros por 100 g en una línea. */
export function macroLine(food: Pick<Food, "per100">): string {
  const { kcal, protein_g, carbs_g, fat_g } = food.per100;
  return `${kcal} kcal · P ${protein_g} · C ${carbs_g} · G ${fat_g}`;
}

/** Contexto del asesor a partir del perfil. */
export function advisorContextFrom(profile: {
  members: { name: string; conditions: HealthCondition[]; likes: string[]; dislikes: string[]; restrictions: string[] }[];
  healthConditions: HealthCondition[];
  restrictions: string[];
  dislikedIngredients: string[];
}): AdvisorContext {
  return {
    members: profile.members.map(({ name, conditions, likes, dislikes, restrictions }) => ({ name, conditions, likes, dislikes, restrictions })),
    conditions: profile.healthConditions,
    // Lo de cada integrante se avisa con su nombre; aquí queda solo lo de todo el hogar.
    restrictions: householdOnly(profile.restrictions, profile.members, "restrictions"),
    disliked: householdOnly(profile.dislikedIngredients, profile.members, "dislikes"),
  };
}
