import { z } from "zod";

export const HEALTH_CONDITIONS = [
  "diabetes",
  "resistencia-insulina",
  "hipotiroidismo",
  "colon-irritable",
  "hipertension",
  "colesterol-alto",
  "gastritis-reflujo",
  "acido-urico",
  "anemia",
] as const;
export type HealthCondition = (typeof HEALTH_CONDITIONS)[number];
export const HealthConditionSchema = z.enum(HEALTH_CONDITIONS);

/** Metas de nutrición por persona que se piden a la IA y se revisan en el menú. */
export type NutritionTargets = {
  maxCarbsPerDish?: number;
  maxFatPerDish?: number;
  minFiberPerDay?: number;
  minProteinPerDay?: number;
};

export type ConditionRule = {
  label: string;
  /** Qué cambia en el menú, en una línea. */
  summary: string;
  /** Nunca aparecen en el menú (se suman a las restricciones, RN3). */
  avoid: string[];
  /** Se usan poco o en porciones pequeñas. */
  limit: string[];
  /** Se procuran en el menú. */
  prefer: string[];
  /** Recomendaciones para la persona. */
  tips: string[];
  targets: NutritionTargets;
};

const AZUCARES = [
  "azucar", "refresco", "jugo de naranja", "jugo de fruta", "nectar", "pan dulce", "galleta", "mermelada",
  "leche condensada", "cajeta", "piloncillo", "jarabe", "chocolate", "cereal azucarado", "miel",
];

/**
 * Reglas generales de alimentación para cada padecimiento, basadas en guías de nutrición
 * comunes. No sustituyen la indicación de un médico o nutriólogo.
 */
export const CONDITION_RULES: Record<HealthCondition, ConditionRule> = {
  diabetes: {
    label: "Diabetes",
    summary: "Sin azúcares añadidos, carbohidratos repartidos y más fibra.",
    avoid: AZUCARES,
    limit: ["arroz blanco", "pan blanco", "tortilla de harina", "papa", "pasta", "plátano maduro", "elote"],
    prefer: ["verduras sin almidón", "frijol", "lenteja", "garbanzo", "avena", "nopal", "pollo", "pescado", "huevo", "aguacate", "nuez"],
    tips: [
      "Acompaña siempre los carbohidratos (tortilla, arroz, pan) con proteína y verduras.",
      "Prefiere fruta entera en vez de jugos y no más de 1 porción por comida.",
      "Come a horarios regulares y no te saltes comidas si tomas medicamento para la glucosa.",
    ],
    targets: { maxCarbsPerDish: 60, minFiberPerDay: 25 },
  },
  "resistencia-insulina": {
    label: "Resistencia a la insulina",
    summary: "Sin azúcares añadidos, proteína y fibra en cada comida.",
    avoid: AZUCARES,
    limit: ["arroz blanco", "pan blanco", "tortilla de harina", "papa", "pasta", "plátano maduro"],
    prefer: ["huevo", "pollo", "pescado", "frijol", "lenteja", "avena", "nopal", "verduras", "aguacate", "nuez"],
    tips: [
      "Desayuna con proteína (huevo, yogur natural, queso panela) en lugar de solo pan o fruta.",
      "Come primero las verduras y la proteína, y al final los carbohidratos.",
      "Caminar 10 a 15 minutos después de comer ayuda a controlar la glucosa.",
    ],
    targets: { maxCarbsPerDish: 60, minFiberPerDay: 25 },
  },
  hipotiroidismo: {
    label: "Hipotiroidismo",
    summary: "Sal yodada, proteína suficiente y crucíferas cocidas.",
    avoid: [],
    limit: ["soya", "tofu", "brócoli crudo", "coliflor cruda", "col cruda", "ultraprocesados"],
    prefer: ["pescado", "huevo", "lácteos", "pollo", "frutas", "verduras cocidas", "sal yodada"],
    tips: [
      "Toma tu levotiroxina en ayunas, 30 a 60 minutos antes del desayuno.",
      "Separa al menos 4 horas el medicamento del café, calcio, hierro y suplementos de fibra.",
      "Cocina el brócoli, la coliflor y la col en lugar de comerlos crudos en grandes cantidades.",
    ],
    targets: { minFiberPerDay: 25 },
  },
  "colon-irritable": {
    label: "Síndrome de intestino irritable (colitis)",
    summary: "Bajo en FODMAP: sin ajo ni cebolla, leguminosas en porción pequeña.",
    avoid: ["ajo", "cebolla", "coliflor", "manzana", "pera", "mango", "sandia", "champinon", "miel", "chicharo", "jarabe de maiz"],
    limit: ["frijol", "lenteja", "garbanzo", "leche entera", "pan de trigo", "brocoli", "cafe", "chile", "fritos"],
    prefer: ["arroz", "avena", "papa", "zanahoria", "calabacita", "espinaca", "pepino", "jitomate", "tortilla de maíz", "pollo", "pescado", "huevo", "leche deslactosada", "plátano"],
    tips: [
      "Da sabor sin ajo ni cebolla con cebollín (solo la parte verde), cilantro, comino u orégano.",
      "Come despacio, en horarios regulares y en porciones moderadas.",
      "Si un alimento te cae mal, agrégalo en «No me gusta» para que no vuelva a salir.",
    ],
    targets: {},
  },
  hipertension: {
    label: "Presión alta (hipertensión)",
    summary: "Poca sal y sin embutidos ni consomés en polvo.",
    avoid: ["jamon", "salchicha", "tocino", "chorizo", "longaniza", "cecina", "salami", "consome", "sopa instantanea", "papas fritas", "salsa de soya"],
    limit: ["sal", "queso cotija", "queso añejo", "enlatados", "pan", "atún"],
    prefer: ["verduras", "frutas", "plátano", "frijol", "lenteja", "avena", "pescado", "pollo", "yogur natural"],
    tips: [
      "Cocina con poca sal y sazona con limón, hierbas y especias.",
      "Enjuaga los enlatados (frijol, atún, elote) antes de usarlos.",
      "Revisa las etiquetas: elige productos con sello de «exceso de sodio» solo de vez en cuando.",
    ],
    targets: { minFiberPerDay: 25 },
  },
  "colesterol-alto": {
    label: "Colesterol o triglicéridos altos",
    summary: "Menos grasa saturada y fritura, más fibra soluble.",
    avoid: ["chicharron", "tocino", "manteca", "chorizo", "longaniza", "salchicha"],
    limit: ["carne de res", "queso amarillo", "crema", "mantequilla", "fritos", "pan dulce", "azucar"],
    prefer: ["avena", "frijol", "lenteja", "garbanzo", "pescado", "pollo sin piel", "aguacate", "nuez", "aceite de canola", "verduras"],
    tips: [
      "Prefiere guisos a la plancha, al vapor o al horno en lugar de fritos.",
      "La avena y las leguminosas ayudan a bajar el colesterol: inclúyelas varias veces por semana.",
      "Para triglicéridos, evita también refrescos, jugos y alcohol.",
    ],
    targets: { maxFatPerDish: 25, minFiberPerDay: 25 },
  },
  "gastritis-reflujo": {
    label: "Gastritis o reflujo",
    summary: "Sin picante, café ni refresco; comidas cocidas y no grasosas.",
    avoid: ["chile serrano", "chile jalapeno", "chile habanero", "chile de arbol", "chipotle", "salsa picante", "cafe", "refresco", "cerveza", "alcohol"],
    limit: ["jitomate", "naranja", "limon", "cebolla cruda", "ajo", "chocolate", "fritos", "crema", "menta"],
    prefer: ["avena", "arroz", "papa", "pollo", "pescado", "huevo", "verduras cocidas", "plátano", "papaya", "calabacita"],
    tips: [
      "Cena al menos 2 a 3 horas antes de acostarte.",
      "Come porciones moderadas, despacio y sin saltarte comidas.",
      "Prefiere guisos cocidos, al vapor o a la plancha en lugar de fritos o capeados.",
    ],
    targets: { maxFatPerDish: 25 },
  },
  "acido-urico": {
    label: "Ácido úrico alto (gota)",
    summary: "Sin vísceras, mariscos ni cerveza; carne en porciones moderadas.",
    avoid: ["higado", "rinon", "molleja", "viscera", "sardina", "anchoa", "camaron", "mejillon", "ostion", "cerveza", "refresco"],
    limit: ["carne de res", "atún", "pescado", "jugo de fruta"],
    prefer: ["lácteos bajos en grasa", "huevo", "verduras", "frutas", "avena", "arroz", "pollo en porción moderada"],
    tips: [
      "Toma suficiente agua a lo largo del día.",
      "Limita la carne y el pescado a una porción pequeña al día.",
      "Evita el alcohol, sobre todo la cerveza.",
    ],
    targets: {},
  },
  anemia: {
    label: "Anemia por falta de hierro",
    summary: "Más hierro y vitamina C en las comidas.",
    avoid: [],
    limit: ["café con las comidas", "té con las comidas"],
    prefer: ["carne de res", "pollo", "huevo", "frijol", "lenteja", "espinaca", "acelga", "limón", "naranja", "guayaba", "jitomate"],
    tips: [
      "Acompaña el frijol, la lenteja y las verduras verdes con vitamina C (limón, naranja, guayaba).",
      "Toma el café o el té lejos de las comidas: reducen la absorción del hierro.",
    ],
    targets: { minProteinPerDay: 60 },
  },
};

/** Padecimientos válidos, sin repetir (ignora valores desconocidos). */
export function parseConditions(values: readonly string[] | null | undefined): HealthCondition[] {
  return [...new Set((values ?? []).filter((value): value is HealthCondition => HealthConditionSchema.safeParse(value).success))];
}
