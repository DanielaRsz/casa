import { z } from "zod";
import { HealthConditionSchema, parseConditions, type HealthCondition } from "@/modules/health/conditions";

export const SEXES = ["mujer", "hombre"] as const;
export const BUILDS = ["delgada", "media", "robusta"] as const;
export const ACTIVITIES = ["sedentaria", "ligera", "moderada", "intensa", "muy-intensa"] as const;
export const GOALS = ["bajar-grasa", "mantener", "subir-musculo"] as const;

export type Sex = (typeof SEXES)[number];
export type Build = (typeof BUILDS)[number];
export type Activity = (typeof ACTIVITIES)[number];
export type Goal = (typeof GOALS)[number];

export const SEX_LABEL: Record<Sex, string> = { mujer: "Mujer", hombre: "Hombre" };

export const BUILD_INFO: Record<Build, { label: string; hint: string }> = {
  delgada: { label: "Delgada", hint: "Huesos finos, le cuesta subir de peso." },
  media: { label: "Media", hint: "Complexión promedio, gana y pierde con facilidad." },
  robusta: { label: "Robusta", hint: "Huesos anchos, tiende a acumular grasa." },
};

export const ACTIVITY_INFO: Record<Activity, { label: string; hint: string; factor: number }> = {
  sedentaria: { label: "Sedentaria", hint: "Oficina, casi sin ejercicio.", factor: 1.2 },
  ligera: { label: "Ligera", hint: "Camina o entrena 1 a 3 días por semana.", factor: 1.375 },
  moderada: { label: "Moderada", hint: "Ejercicio 3 a 5 días por semana.", factor: 1.55 },
  intensa: { label: "Intensa", hint: "Entrena fuerte 6 a 7 días por semana.", factor: 1.725 },
  "muy-intensa": { label: "Muy intensa", hint: "Trabajo físico pesado o doble sesión.", factor: 1.9 },
};

export const GOAL_INFO: Record<Goal, { label: string; hint: string; emoji: string }> = {
  "bajar-grasa": { label: "Bajar grasa", hint: "Déficit moderado y proteína alta.", emoji: "🔥" },
  mantener: { label: "Mantener", hint: "Comer lo que gasta y sentirse bien.", emoji: "⚖️" },
  "subir-musculo": { label: "Subir músculo", hint: "Superávit ligero y proteína alta.", emoji: "💪" },
};

const optionalNumber = (min: number, max: number, label: string) =>
  z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((value, ctx) => {
      if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) {
        return null;
      }
      const number = typeof value === "number" ? value : Number(value.replace(",", "."));
      if (!Number.isFinite(number) || number < min || number > max) {
        ctx.addIssue({ code: "custom", message: `${label}: escribe un valor entre ${min} y ${max}.` });
        return z.NEVER;
      }
      return Math.round(number * 10) / 10;
    });

/** Lista de textos sin vacíos ni duplicados (sin distinguir mayúsculas). */
const memberTags = (max: number, label: string) =>
  z
    .array(z.string().trim().max(80, { error: `Cada elemento de ${label} debe tener como máximo 80 caracteres.` }))
    .default([])
    .transform((items) => uniqueTags(items))
    .pipe(z.array(z.string()).max(max, { error: `Máximo ${max} elementos en ${label}.` }));

export function uniqueTags(items: readonly string[]): string[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.trim().toLocaleLowerCase("es-MX");
    if (key === "" || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Un integrante del hogar. Los datos corporales son opcionales: sin ellos no hay metas. */
export const HouseholdMemberSchema = z.object({
  id: z.string().trim().min(1).max(40),
  /** Es la persona de la cuenta con sesión («Soy yo»): sus datos son los de su propio sujeto. */
  self: z.boolean().default(false),
  name: z.string().trim().min(1, { error: "Escribe el nombre de cada integrante." }).max(40, { error: "Nombre de máximo 40 caracteres." }),
  sex: z.enum(SEXES).default("mujer"),
  age: optionalNumber(2, 110, "Edad"),
  heightCm: optionalNumber(60, 230, "Altura (cm)"),
  weightKg: optionalNumber(10, 300, "Peso (kg)"),
  build: z.enum(BUILDS).default("media"),
  activity: z.enum(ACTIVITIES).default("ligera"),
  goal: z.enum(GOALS).default("mantener"),
  conditions: z
    .array(HealthConditionSchema)
    .max(12)
    .default([])
    .transform((items) => [...new Set(items)]),
  /** Lo que le gusta (platillos o ingredientes), lo que no y sus alergias o restricciones. */
  likes: memberTags(20, "le gusta"),
  dislikes: memberTags(30, "no le gusta"),
  restrictions: memberTags(20, "alergias y restricciones"),
});
export type HouseholdMember = z.output<typeof HouseholdMemberSchema>;
export type HouseholdMemberInput = z.input<typeof HouseholdMemberSchema>;

export const HouseholdMembersSchema = z
  .array(HouseholdMemberSchema)
  .max(8, { error: "Como máximo 8 integrantes." })
  .refine((members) => members.filter((member) => member.self).length <= 1, {
    error: "Solo un integrante puede ser «Soy yo».",
  });

/** Lee los integrantes guardados, descartando los que no sean válidos. */
export function parseMembers(value: unknown): HouseholdMember[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    // Un padecimiento que ya no está en el catálogo se ignora, sin descartar al integrante.
    const known =
      item !== null && typeof item === "object" && Array.isArray((item as { conditions?: unknown }).conditions)
        ? { ...item, conditions: parseConditions((item as { conditions: string[] }).conditions) }
        : item;
    const parsed = HouseholdMemberSchema.safeParse(known);
    return parsed.success ? [parsed.data] : [];
  });
}

export function newMemberId(): string {
  return `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** La persona de la cuenta con sesión, si está entre los integrantes. */
export function selfMember<T extends Pick<HouseholdMember, "self">>(members: readonly T[]): T | undefined {
  return members.find((member) => member.self);
}

export function blankMember(index: number, conditions: HealthCondition[] = [], self = false): HouseholdMember {
  return {
    id: newMemberId(),
    self,
    name: `Persona ${index + 1}`,
    sex: "mujer",
    age: null,
    heightCm: null,
    weightKg: null,
    build: "media",
    activity: "ligera",
    goal: "mantener",
    conditions,
    likes: [],
    dislikes: [],
    restrictions: [],
  };
}

/** Unión de los padecimientos de todos los integrantes. */
export function householdConditions(members: readonly HouseholdMember[]): HealthCondition[] {
  return [...new Set(members.flatMap((member) => member.conditions))];
}

// ---------------------------------------------------------------------------------------------
// Metas de calorías y macros
// ---------------------------------------------------------------------------------------------

export type MacroTargets = {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  water_ml: number;
  /** Gasto basal (Mifflin-St Jeor) y gasto total diario. */
  bmr: number;
  tdee: number;
  bmi: number;
  bmiLabel: string;
  /** Recomendaciones personalizadas. */
  tips: string[];
};

function bmiLabel(bmi: number, age: number): string {
  if (age < 18) return "Consulta las tablas pediátricas";
  if (bmi < 18.5) return "Bajo peso";
  if (bmi < 25) return "Peso saludable";
  if (bmi < 30) return "Sobrepeso";
  return "Obesidad";
}

const round5 = (value: number) => Math.round(value / 5) * 5;

/**
 * Metas diarias aproximadas de un integrante. Usa Mifflin-St Jeor para el gasto basal, el factor
 * de actividad y el objetivo (−20 % para bajar grasa, +10 % para subir músculo). La complexión
 * ajusta el reparto de carbohidratos y grasa, y los padecimientos (diabetes, resistencia a la
 * insulina) limitan los carbohidratos. Devuelve null si faltan edad, altura o peso.
 */
export function computeTargets(member: HouseholdMember): MacroTargets | null {
  const { age, heightCm, weightKg } = member;
  if (age === null || heightCm === null || weightKg === null) {
    return null;
  }
  const adult = age >= 18;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (member.sex === "hombre" ? 5 : -161);
  const tdee = bmr * ACTIVITY_INFO[member.activity].factor;
  const bmi = weightKg / (heightCm / 100) ** 2;

  let kcal = tdee;
  if (adult && member.goal === "bajar-grasa") kcal = tdee * 0.8;
  if (adult && member.goal === "subir-musculo") kcal = tdee * 1.1;
  const floor = adult ? (member.sex === "hombre" ? 1500 : 1200) : 1000;
  kcal = Math.max(kcal, floor, adult ? bmr : 0);

  // Proteína por kg; en personas con obesidad se usa un peso de referencia (IMC 25).
  const refWeight = adult && bmi > 30 ? 25 * (heightCm / 100) ** 2 : weightKg;
  const proteinPerKg = !adult ? 1.1 : member.goal === "mantener" ? 1.4 : member.goal === "bajar-grasa" ? 1.8 : 1.9;
  let protein = refWeight * proteinPerKg;

  const fatShare = member.build === "delgada" ? 0.27 : member.build === "robusta" ? 0.32 : 0.3;
  let fat = (kcal * fatShare) / 9;
  let carbs = (kcal - protein * 4 - fat * 9) / 4;

  const lowCarb = member.conditions.includes("diabetes") || member.conditions.includes("resistencia-insulina");
  const maxCarbShare = lowCarb ? 0.4 : member.build === "robusta" ? 0.45 : 0.6;
  const maxCarbs = (kcal * maxCarbShare) / 4;
  if (carbs > maxCarbs) {
    const extra = (carbs - maxCarbs) * 4;
    carbs = maxCarbs;
    // Lo que sobra va mitad a proteína (sin pasar de 2.2 g/kg) y mitad a grasa.
    const proteinRoom = Math.max(0, refWeight * 2.2 - protein) * 4;
    const toProtein = Math.min(extra / 2, proteinRoom);
    protein += toProtein / 4;
    fat += (extra - toProtein) / 9;
  }

  const fiberMin = member.conditions.length > 0 ? 25 : adult ? 25 : 15;
  const fiber = Math.max(fiberMin, Math.min(40, (kcal / 1000) * 14));

  const tips: string[] = [];
  if (!adult) {
    tips.push("En menores de edad no se aplican déficits: prioriza variedad, fruta, verdura y proteína.");
  } else if (member.goal === "bajar-grasa") {
    tips.push(`Un déficit moderado (~${Math.round(tdee - kcal)} kcal al día) permite bajar de 0.3 a 0.7 kg por semana sin perder músculo.`);
    tips.push("Llena medio plato con verduras y reparte la proteína en las 3 comidas.");
  } else if (member.goal === "subir-musculo") {
    tips.push("Combina el superávit con entrenamiento de fuerza 3 a 5 veces por semana.");
    tips.push("Agrega una colación con proteína (yogur, huevo, cacahuate) si te cuesta llegar a la meta.");
  } else {
    tips.push("Mantén horarios regulares y ajusta porciones si notas cambios de peso.");
  }
  if (member.build === "robusta") tips.push("Por tu complexión, prioriza carbohidratos integrales y leguminosas sobre harinas.");
  if (member.build === "delgada" && member.goal === "subir-musculo") tips.push("Las complexiones delgadas suelen necesitar más carbohidrato: arroz, avena y tortilla te ayudan.");
  if (lowCarb) tips.push("Por tu padecimiento, los carbohidratos se mantienen por debajo del 40 % de las calorías.");
  if (member.activity === "intensa" || member.activity === "muy-intensa") tips.push("Con tanta actividad, hidrátate antes, durante y después de entrenar.");

  return {
    kcal: round5(kcal),
    protein_g: Math.round(protein),
    carbs_g: Math.round(carbs),
    fat_g: Math.round(fat),
    fiber_g: Math.round(fiber),
    water_ml: Math.round((weightKg * 35) / 50) * 50,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    bmi: Math.round(bmi * 10) / 10,
    bmiLabel: bmiLabel(bmi, age),
    tips,
  };
}

/**
 * Porción sugerida para un integrante respecto a la porción estándar del menú: su meta de
 * calorías entre las calorías del día. Redondeada a ¼ y entre ½ y 2 porciones.
 */
export function portionFactor(targetKcal: number, dayKcal: number): number {
  if (dayKcal <= 0) {
    return 1;
  }
  const raw = targetKcal / dayKcal;
  return Math.min(2, Math.max(0.5, Math.round(raw * 4) / 4));
}

export function formatPortion(factor: number): string {
  const whole = Math.floor(factor);
  const fraction = factor - whole;
  const symbol = fraction === 0.25 ? "¼" : fraction === 0.5 ? "½" : fraction === 0.75 ? "¾" : "";
  if (whole === 0) return `${symbol} porción`;
  return `${whole}${symbol} ${whole === 1 && symbol === "" ? "porción" : "porciones"}`;
}

/** Meta diaria promedio por persona del hogar (solo integrantes con datos completos). */
export function averageTargets(members: readonly HouseholdMember[]): MacroTargets | null {
  const targets = members.map(computeTargets).filter((target): target is MacroTargets => target !== null);
  if (targets.length === 0) {
    return null;
  }
  const avg = (key: "kcal" | "protein_g" | "carbs_g" | "fat_g" | "fiber_g") =>
    Math.round(targets.reduce((sum, target) => sum + target[key], 0) / targets.length);
  const [first] = targets;
  return { ...first!, kcal: avg("kcal"), protein_g: avg("protein_g"), carbs_g: avg("carbs_g"), fat_g: avg("fat_g"), fiber_g: avg("fiber_g"), tips: [] };
}

/** Colores de avatar por posición. */
export const AVATAR_GRADIENTS = [
  "from-orange-400 to-rose-500",
  "from-violet-500 to-indigo-500",
  "from-emerald-400 to-teal-500",
  "from-sky-400 to-blue-600",
  "from-pink-400 to-fuchsia-600",
  "from-amber-400 to-orange-600",
  "from-lime-400 to-green-600",
  "from-cyan-400 to-sky-600",
];

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

type TasteKey = "likes" | "dislikes" | "restrictions";

/** Une lo del hogar con lo de cada integrante (lo usa el menú: un platillo es para todos). */
export function mergeTastes(household: readonly string[], members: readonly Pick<HouseholdMember, TasteKey>[], key: TasteKey): string[] {
  return uniqueTags([...household, ...members.flatMap((member) => member[key])]);
}

/** Lo que es de todo el hogar: la lista combinada sin lo que ya tiene algún integrante. */
export function householdOnly(merged: readonly string[], members: readonly Pick<HouseholdMember, TasteKey>[], key: TasteKey): string[] {
  const own = new Set(members.flatMap((member) => member[key]).map((item) => item.trim().toLocaleLowerCase("es-MX")));
  return merged.filter((item) => !own.has(item.trim().toLocaleLowerCase("es-MX")));
}

/** Parte de la meta diaria que corresponde a cada comida (sin comida: un tercio). */
export const MEAL_SHARE = { desayuno: 0.3, comida: 0.4, cena: 0.3 } as const;
export const DEFAULT_SHARE = 1 / 3;

/** Meta diaria de referencia cuando nadie tiene datos completos (adulto promedio). */
export const REFERENCE_TARGETS = { kcal: 2000, protein_g: 75, carbs_g: 250, fat_g: 65, fiber_g: 28 } as const;

export type MemberPortion = { member: HouseholdMember; index: number; factor: number; kcal: number; targets: MacroTargets };

/** Porción de un platillo para cada integrante con metas: su parte del día entre las kcal del platillo. */
export function memberPortions(members: readonly HouseholdMember[], dishKcal: number, share: number): MemberPortion[] {
  return members.flatMap((member, index) => {
    const targets = computeTargets(member);
    if (!targets) return [];
    const kcal = Math.round(targets.kcal * share);
    const factor = Math.min(2, Math.max(0.5, Math.round((kcal / Math.max(dishKcal, 1)) * 4) / 4));
    return [{ member, index, factor, kcal, targets }];
  });
}
