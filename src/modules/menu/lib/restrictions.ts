import { normalizeName } from "@/core/normalize";
import type { HealthCondition } from "@/modules/health/conditions";
import { conditionAvoidTerms } from "@/modules/health/guidance";

/**
 * Restricciones alimentarias privadas (RN3; LIFE OS, Fase 0).
 *
 * La IA ya no recibe las alergias ni las restricciones, así que el servidor debe entenderlas por
 * sí mismo, escritas como el usuario quiera: «cacahuate», «alergia al cacahuate», «Alergia:
 * cacahuate», «intolerancia a la lactosa», «sin lácteos»… Todo se reduce al ALIMENTO registrado y,
 * si ese alimento pertenece a un grupo de equivalencias, se bloquea el grupo completo.
 *
 * Las equivalencias están documentadas en docs/lifeos/equivalencias-alimentarias.md. Son
 * deliberadamente acotadas: solo se bloquea lo que es el alimento registrado, otro nombre del
 * mismo alimento o un producto hecho con él.
 */

// ── Listas de alimentos ─────────────────────────────────────────────────────────────────────

const MARISCOS = [
  "marisco", "camaron", "pescado", "atun", "pulpo", "calamar", "ostion", "mejillon", "jaiba", "langosta",
  "almeja", "salmon", "sardina", "mojarra", "tilapia", "bacalao", "surimi", "cangrejo", "callo de hacha",
];
/**
 * Lácteos que pueden existir en versión deslactosada. Para la intolerancia a la lactosa se
 * bloquean salvo que el mismo texto diga explícitamente que no tienen lactosa (ver
 * `LACTOSE_FREE_QUALIFIERS`); si la composición no se conoce («queso», «crema»), se bloquean.
 */
const LACTEOS = [
  "lacteo", "leche", "queso", "crema", "mantequilla", "yogur", "yogurt", "requeson", "jocoque", "nata", "panela",
  "leche condensada", "leche evaporada", "suero de leche", "lactosuero",
];
/** Proteínas y grasas de la leche que no llevan lactosa, pero sí son leche. */
const PROTEINA_DE_LECHE = ["caseina", "caseinato", "proteina de leche", "proteina de la leche", "proteina de suero", "ghee"];
/**
 * Calificativos que declaran un lácteo sin lactosa. Para la alergia a la leche y la dieta sin
 * lácteos se bloquean también como términos: así un «queso deslactosado» o una «leche sin
 * lactosa» nunca pasan para ellas, aunque en la misma casa alguien más sea intolerante.
 */
const LACTOSE_FREE_QUALIFIERS = ["deslactosado", "deslactosada", "sin lactosa", "libre de lactosa", "0 lactosa", "cero lactosa"];

/** Alergia a la leche: toda la leche, sus derivados (también deslactosados) y sus proteínas. */
const ALERGIA_LECHE = [...LACTEOS, ...PROTEINA_DE_LECHE, "lactosa", ...LACTOSE_FREE_QUALIFIERS];
/** Sin lácteos: ningún producto lácteo, tenga o no lactosa (mismo bloqueo que la alergia, regla aparte). */
const SIN_LACTEOS = [...LACTEOS, ...PROTEINA_DE_LECHE, "lactosa", ...LACTOSE_FREE_QUALIFIERS];
/** Intolerancia a la lactosa: la lactosa y los lácteos con lactosa o de composición desconocida. */
const INTOLERANCIA_LACTOSA = [...LACTEOS, "lactosa"];
/** Productos de trigo. */
const TRIGO = [
  "trigo", "harina de trigo", "pan", "bolillo", "telera", "pasta", "espagueti", "fideo", "tortilla de harina",
  "galleta", "cuscus", "sopa de pasta", "gluten", "seitan",
];
/** Gluten = trigo + los otros cereales que lo contienen. */
const GLUTEN = [...TRIGO, "cebada", "centeno", "cerveza"];
const CERDO = ["cerdo", "puerco", "chorizo", "jamon", "tocino", "chicharron", "manteca de cerdo", "longaniza", "carnitas"];
const CARNES = ["carne", "res", "pollo", "pavo", "bistec", "molida", "salchicha", "cecina", "arrachera", ...CERDO];
const CACAHUATE = ["cacahuate", "cacahuete", "mani", "manies"];
const HUEVO = ["huevo", "mayonesa", "yema", "merengue"];
const SOYA = ["soya", "soja", "tofu", "edamame"];
const FRUTOS_SECOS = ["nuez", "almendra", "avellana", "pistache", "pistacho", "macadamia", "anacardo", "maranon", "pinon"];
const AJONJOLI = ["ajonjoli", "sesamo", "tahini"];

/**
 * Grupos de equivalencias. `aliases`: cómo puede escribirse la restricción (ya sin «alergia a»,
 * «sin», etc.). `foods`: lo que se bloquea. Un alias que no aparece aquí bloquea solo ese alimento.
 */
const GROUPS: readonly { aliases: readonly string[]; foods: readonly string[] }[] = [
  { aliases: ["cacahuate", "cacahuete", "mani", "manies"], foods: CACAHUATE },
  // Leche y lactosa: tres reglas distintas (docs/lifeos/equivalencias-alimentarias.md).
  { aliases: ["leche", "leche de vaca", "proteina de leche", "proteina de la leche", "aplv", "caseina"], foods: ALERGIA_LECHE },
  { aliases: ["lacteo", "producto lacteo", "derivado lacteo", "derivado de la leche"], foods: SIN_LACTEOS },
  { aliases: ["lactosa"], foods: INTOLERANCIA_LACTOSA },
  { aliases: ["gluten", "celiaco", "celiaca", "celiaquia"], foods: GLUTEN },
  { aliases: ["trigo", "harina de trigo"], foods: TRIGO },
  { aliases: ["marisco", "pescado", "pez", "crustaceo", "molusco", "mariscos y pescado"], foods: MARISCOS },
  { aliases: ["cerdo", "puerco"], foods: CERDO },
  { aliases: ["carne", "carne roja"], foods: CARNES },
  { aliases: ["vegetariano", "vegetariana"], foods: [...CARNES, ...MARISCOS] },
  { aliases: ["vegano", "vegana"], foods: [...CARNES, ...MARISCOS, ...SIN_LACTEOS, ...HUEVO, "miel"] },
  { aliases: ["huevo", "clara de huevo"], foods: HUEVO },
  { aliases: ["soya", "soja"], foods: SOYA },
  { aliases: ["fruto seco", "oleaginosa", "nueces y almendra"], foods: FRUTOS_SECOS },
  { aliases: ["ajonjoli", "sesamo"], foods: AJONJOLI },
];

/**
 * Contextos en que una palabra bloqueada NO es el alimento: expresiones de cocina («formar una
 * pasta») o alimentos distintos que comparten la palabra («leche de coco»). Las frases ambiguas
 * se omiten a propósito («haz una pasta» puede ser preparar pasta de trigo). Solo exceptúan ESA
 * aparición; cualquier otra aparición del mismo término en el texto se sigue bloqueando, y los
 * demás términos (p. ej. «cacahuate» en «crema de cacahuate») se revisan aparte.
 */
const PASTE_VERBS = [
  "formar", "forma", "forme", "formen", "obtener", "obten", "obtenga", "obtengas", "lograr",
  "logre", "quede", "queden", "quedar", "convertir en", "convierte en", "moler hasta", "muele hasta", "hasta tener",
];
const INNOCENT_CONTEXTS: Readonly<Record<string, readonly string[]>> = {
  pasta: [
    ...PASTE_VERBS.flatMap((verb) => [`${verb} una pasta`, `${verb} en una pasta`]),
    ...["homogenea", "tersa", "espesa", "lisa", "uniforme", "untable"].map((adjective) => `una pasta ${adjective}`),
    "pasta de ajo", "pasta de tomate", "pasta de jitomate", "pasta de chile", "pasta de cacahuate", "pasta de ajonjoli",
  ],
  crema: [
    "crema de cacahuate", "crema de mani", "crema de coco", "crema de almendra",
    "punto de crema", "textura de crema", "consistencia de crema",
  ],
  mantequilla: ["mantequilla de cacahuate", "mantequilla de mani", "mantequilla de almendra"],
  leche: ["leche de coco", "leche de almendra", "leche de soya", "leche de avena", "leche de arroz", "leche vegetal"],
  molida: ["pimienta molida", "canela molida", "linaza molida", "chia molida", "avena molida", "almendra molida", "nuez molida"],
};

// ── Normalización ───────────────────────────────────────────────────────────────────────────

/** Palabras normalizadas de un texto: sin signos, acentos, mayúsculas ni plurales simples. */
export function foodTokens(text: string): string[] {
  return normalizeName(text.replace(/[^\p{L}\p{N}]+/gu, " ")).split(" ").filter(Boolean);
}

const key = (text: string) => foodTokens(text).join(" ");

const GROUP_INDEX = GROUPS.map((group) => ({
  aliases: group.aliases.map(key),
  foods: [...new Set(group.foods.map(key))],
}));
const CONTEXT_INDEX = new Map(
  Object.entries(INNOCENT_CONTEXTS).map(([term, phrases]) => [key(term), phrases.map(foodTokens)] as const),
);

// ── Lácteos sin lactosa ─────────────────────────────────────────────────────────────────────

const DAIRY_KEYS = new Set(LACTEOS.map(key));
const DAIRY_WORDS = [...DAIRY_KEYS].map((term) => term.split(" "));
const QUALIFIER_WORDS = LACTOSE_FREE_QUALIFIERS.map(foodTokens);
const LACTOSE_KEY = key("lactosa");
/** Hasta cuántas palabras después del lácteo puede ir el calificativo («queso panela deslactosado»). */
const QUALIFIER_WINDOW = 3;
/** Palabras que separan un alimento del siguiente: lo que va después ya no califica al lácteo. */
const ITEM_BREAKS = new Set(["y", "e", "o", "ni", "con", "mas", "u"]);

/** ¿Hay un calificativo «sin lactosa» que empieza en `at`? Devuelve su longitud o 0. */
function qualifierAt(words: readonly string[], at: number): number {
  const found = QUALIFIER_WORDS.find((qualifier) => matchesAt(words, qualifier, at));
  return found ? found.length : 0;
}

/**
 * ¿El lácteo que termina en `end` (exclusivo) está declarado sin lactosa? El calificativo debe ir
 * en las `QUALIFIER_WINDOW` palabras siguientes, sin que otro alimento se interponga:
 * «leche deslactosada», «yogur griego sin lactosa» sí; «leche y queso deslactosado» no para la leche.
 */
function lactoseFreeAfter(words: readonly string[], end: number): boolean {
  for (let at = end; at <= end + QUALIFIER_WINDOW && at < words.length; at += 1) {
    if (qualifierAt(words, at) > 0) {
      return true;
    }
    if (ITEM_BREAKS.has(words[at] ?? "")) {
      return false;
    }
  }
  return false;
}

/**
 * Exención de la intolerancia a la lactosa: un lácteo declarado sin lactosa, o la palabra
 * «lactosa» dentro de ese calificativo («leche sin lactosa»). Una «lactosa» suelta, o un «sin
 * lactosa» que no acompaña a un lácteo («hazlo sin lactosa»), no se exime. La alergia y la dieta
 * sin lácteos no dependen de esto: bloquean también los calificativos.
 */
function isLactoseFreeDairy(words: readonly string[], termWords: readonly string[], start: number): boolean {
  const term = termWords.join(" ");
  if (DAIRY_KEYS.has(term)) {
    return lactoseFreeAfter(words, start + termWords.length);
  }
  if (term !== LACTOSE_KEY) {
    return false;
  }
  // «lactosa» como parte de «sin / libre de / 0 / cero lactosa» que sigue a un lácteo.
  return QUALIFIER_WORDS.some((qualifier) => {
    const qualifierStart = start - (qualifier.length - 1);
    if (qualifier.at(-1) !== LACTOSE_KEY || !matchesAt(words, qualifier, qualifierStart)) {
      return false;
    }
    return DAIRY_WORDS.some((dairy) => {
      for (let dairyStart = qualifierStart - dairy.length; dairyStart >= qualifierStart - dairy.length - QUALIFIER_WINDOW; dairyStart -= 1) {
        if (matchesAt(words, dairy, dairyStart) && lactoseFreeAfter(words, dairyStart + dairy.length)) {
          return true;
        }
      }
      return false;
    });
  });
}

/**
 * Lácteos que `text` menciona declarados sin lactosa («Leche deslactosada» → `leche`). Junto con
 * `matchedTermsWithLinks`, permite que un paso diga «la leche» SOLO cuando esa mención se vincula
 * sin ambigüedad con el ingrediente deslactosado validado.
 */
export function lactoseFreeDairyTerms(text: string): string[] {
  const words = foodTokens(text);
  return [...DAIRY_KEYS].filter((term) => {
    const termWords = term.split(" ");
    for (let start = 0; start + termWords.length <= words.length; start += 1) {
      if (matchesAt(words, termWords, start) && lactoseFreeAfter(words, start + termWords.length)) {
        return true;
      }
    }
    return false;
  });
}

/** ¿`text` contiene `term` como palabras completas (sin excepciones de contexto)? */
export function mentionsWords(text: string, term: string): boolean {
  const words = foodTokens(text);
  const termWords = term.split(" ").filter(Boolean);
  for (let start = 0; termWords.length > 0 && start + termWords.length <= words.length; start += 1) {
    if (matchesAt(words, termWords, start)) {
      return true;
    }
  }
  return false;
}

/**
 * Palabras que pueden seguir a un lácteo SIN cambiar su variante: conectores, preposiciones que no
 * introducen otro tipo de leche y adjetivos de temperatura o preparación. Cualquier otra palabra
 * («entera», «condensada», «de vaca», «light», «semidescremada»…) puede ser otra variante: no se
 * vincula al ingrediente validado (conservador). «de» y «sin» quedan fuera a propósito.
 */
const NEUTRAL_FOLLOWERS = new Set(
  [
    "y", "e", "o", "ni", "con", "a", "al", "en", "hasta", "por", "para", "sobre", "que", "junto", "poco", "mientras",
    "durante", "tibia", "tibio", "caliente", "fria", "frio", "hirviendo", "restante", "reservada", "reservado",
    "rallado", "rallada", "derretido", "derretida", "desmoronado", "desmoronada", "batido", "batida",
  ].map((word) => key(word)),
);

/** ¿La mención que termina en `end` no especifica otra variante (fin de la frase o palabra neutral)? */
function isUnqualifiedMention(words: readonly string[], end: number): boolean {
  return end >= words.length || NEUTRAL_FOLLOWERS.has(words[end] ?? "");
}

/**
 * Como `matchedTerms`, pero un término de `linked` (lácteo vinculado sin ambigüedad a un
 * ingrediente deslactosado validado) no cuenta cuando se menciona sin especificar variante
 * («Calienta la leche.»). Sí cuenta si se especifica otra («leche entera», «leche de vaca») o si
 * la palabra siguiente no permite saberlo. Se revisa por frase: la puntuación cierra la mención.
 */
export function matchedTermsWithLinks(text: string, blocked: readonly string[], linked: ReadonlySet<string>): string[] {
  const plain = blocked.filter((term) => !linked.has(term));
  const found = new Set(matchedTerms(text, plain));
  const segments = text.split(/[.,;:!?¡¿()\n]+/u).map(foodTokens);
  for (const term of blocked.filter((candidate) => linked.has(candidate))) {
    const length = term.split(" ").length;
    const unsafe = segments.some((words) =>
      findTerm(words, term).some((start) => !isUnqualifiedMention(words, start + length)),
    );
    if (unsafe) {
      found.add(term);
    }
  }
  return blocked.filter((term) => found.has(term));
}

/**
 * Palabras con las que se suele escribir una alergia o restricción y que NO son el alimento:
 * se quitan del inicio («alergia al», «soy alérgico a la», «intolerancia a la», «no puede comer»,
 * «sin», «nada de», «dieta»…).
 */
const LEADING_MARKERS = new Set([
  "alergia", "alergico", "alergica", "intolerancia", "intolerante", "sensibilidad", "sensible", "restriccion",
  "soy", "es", "tengo", "tiene", "dieta", "sin", "evitar", "evita", "cero", "nada", "no", "puede", "puedo", "come",
  "como", "comer", "consume", "consumir", "nunca", "a", "al", "la", "el", "lo", "los", "las", "de", "del", "con",
  "libre",
]);

/** Palabras que marcan una alergia: «alergia a la lactosa» se trata como alergia a la leche (conservador). */
const ALLERGY_MARKERS = new Set(["alergia", "alergico", "alergica"]);

/** Separadores de varias restricciones escritas juntas: «cacahuate y nuez», «leche, huevo». */
const LIST_SPLIT = /[,;/+]|\s(?:y|e|o|ni)\s/u;

/**
 * Alimentos (normalizados) que registra UNA restricción tal como la escribió el usuario. Puede ser
 * una palabra suelta («cacahuate») o una frase («alergia: cacahuate»); en ambos casos el resultado
 * es el alimento y, si tiene equivalencias, todo su grupo.
 */
export function restrictionFoods(raw: string): string[] {
  const foods = new Set<string>();
  const whole = key(raw);
  // Primero la frase completa: «mariscos y pescado», «nueces y almendras».
  const items = [whole, ...raw.split(LIST_SPLIT).map(key)];
  for (const item of items) {
    const words = item.split(" ").filter(Boolean);
    let allergy = false;
    while (words.length > 0 && LEADING_MARKERS.has(words[0] ?? "")) {
      allergy ||= ALLERGY_MARKERS.has(words[0] ?? "");
      words.shift();
    }
    const core = words.join(" ");
    if (core === "") {
      continue;
    }
    // Quien escribe «alergia» a la lactosa puede tener alergia a la proteína de la leche: no se
    // le aplica la exención de los deslactosados.
    if (allergy && core === LACTOSE_KEY) {
      ALERGIA_LECHE.map(key).forEach((food) => foods.add(food));
      continue;
    }
    const groups = GROUP_INDEX.filter(
      (group) => group.aliases.includes(core) || group.aliases.some((alias) => containsGroupAlias(words, alias)),
    );
    if (groups.length === 0 || !groups.some((group) => group.aliases.includes(core))) {
      foods.add(core);
    }
    groups.forEach((group) => group.foods.forEach((food) => foods.add(food)));
  }
  return [...foods];
}

/** ¿`words` menciona el alias como alimento (no dentro de un contexto inocente como «leche de coco»)? */
function containsGroupAlias(words: readonly string[], alias: string): boolean {
  return findTerm(words, alias).length > 0;
}

/**
 * Términos prohibidos (normalizados) a partir de las restricciones y los rechazos del perfil
 * (RN3). Cada restricción se interpreta con `restrictionFoods`; un rechazo («no le gusta») se
 * bloquea tal cual, sin equivalencias (no es una alergia). Los padecimientos suman los alimentos
 * que prohíben.
 */
export function expandRestrictions(
  restrictions: readonly string[],
  disliked: readonly string[],
  conditions: readonly HealthCondition[] = [],
): string[] {
  const blocked = new Set<string>();
  for (const term of conditionAvoidTerms(conditions)) {
    blocked.add(key(term));
  }
  for (const raw of restrictions) {
    restrictionFoods(raw).forEach((food) => blocked.add(food));
  }
  for (const raw of disliked) {
    const food = key(raw);
    if (food !== "") {
      blocked.add(food);
    }
  }
  blocked.delete("");
  return [...blocked];
}

// ── Coincidencias ───────────────────────────────────────────────────────────────────────────

/** ¿`phrase` aparece en `words` a partir de `start`? */
function matchesAt(words: readonly string[], phrase: readonly string[], start: number): boolean {
  return start >= 0 && start + phrase.length <= words.length && phrase.every((word, offset) => words[start + offset] === word);
}

/** ¿La aparición de `term` en `start` forma parte de un contexto inocente («formar una pasta»)? */
function isInnocent(words: readonly string[], termWords: readonly string[], start: number): boolean {
  if (isLactoseFreeDairy(words, termWords, start)) {
    return true;
  }
  const contexts = CONTEXT_INDEX.get(termWords.join(" "));
  if (!contexts) {
    return false;
  }
  return contexts.some((context) => {
    for (let offset = 0; offset + termWords.length <= context.length; offset += 1) {
      if (matchesAt(context, termWords, offset) && matchesAt(words, context, start - offset)) {
        return true;
      }
    }
    return false;
  });
}

/** Posiciones en que `term` aparece en `words` como alimento (palabras completas, fuera de contextos inocentes). */
export function findTerm(words: readonly string[], term: string): number[] {
  const termWords = term.split(" ").filter(Boolean);
  const positions: number[] = [];
  if (termWords.length === 0) {
    return positions;
  }
  for (let start = 0; start + termWords.length <= words.length; start += 1) {
    if (matchesAt(words, termWords, start) && !isInnocent(words, termWords, start)) {
      positions.push(start);
    }
  }
  return positions;
}

/** Términos prohibidos que aparecen en un texto (ingrediente, nombre, paso o recomendación). */
export function matchedTerms(text: string, blocked: readonly string[]): string[] {
  const words = foodTokens(text);
  return blocked.filter((term) => findTerm(words, term).length > 0);
}

/** ¿El texto contiene algún término prohibido como alimento (palabra o frase completa)? */
export function violatesRestrictions(text: string, blocked: readonly string[]): boolean {
  return matchedTerms(text, blocked).length > 0;
}
