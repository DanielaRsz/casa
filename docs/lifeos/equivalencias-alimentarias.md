# Equivalencias alimentarias de las restricciones privadas

Fuente de verdad: [restrictions.ts](../../src/modules/menu/lib/restrictions.ts) (`GROUPS`,
`INNOCENT_CONTEXTS` y las reglas de leche y lactosa). Pruebas: `tests/unit/restriction-equivalences.test.ts`,
`tests/unit/dairy-lactose-restrictions.test.ts`, `tests/unit/recipe-request-guard.test.ts` y
`tests/unit/ai-single-word-allergy-routes.test.ts`.

## Cómo se interpreta una restricción

1. Se normaliza: minúsculas, sin acentos, sin signos («Alergia: cacahuate» → `alergia cacahuate`)
   y plurales simples en singular.
2. Si hay varias en un mismo registro, se separan por `,` `;` `/` `+` `y` `e` `o` `ni`.
3. Se quitan las palabras iniciales que no son el alimento: «alergia», «alérgico», «intolerancia»,
   «soy», «tiene», «sin», «libre de», «evitar», «no puede comer», «nada de», «dieta», artículos y preposiciones.
4. El resultado es el alimento registrado. Si es un alias de un grupo, o lo contiene como alimento
   (p. ej. «derivados de la leche»), se bloquea el grupo completo; si no, se bloquea ese alimento.

Así, «cacahuate», «alergia al cacahuate», «Alergia: cacahuate», «sin cacahuate» y «alergia al maní»
producen el mismo bloqueo.

Los rechazos («no le gusta») no se expanden: «maní» como rechazo bloquea solo «maní».

## Grupos

| Registrado como | Se bloquea |
|---|---|
| cacahuate, cacahuete, maní | cacahuate, cacahuete, maní (también «crema de cacahuate», etc.). **No** nueces ni almendras |
| leche, leche de vaca, proteína de la leche, APLV, caseína (**alergia a la leche**) | todos los lácteos, **también los deslactosados**, y las proteínas de la leche (caseína, caseinato, proteína de suero, ghee). Ver «Leche y lactosa» |
| lácteos, productos/derivados lácteos (**sin lácteos**) | lo mismo que la alergia a la leche (regla aparte) |
| lactosa (**intolerancia a la lactosa**) | la lactosa y los lácteos con lactosa o de composición desconocida. **No** los declarados sin lactosa |
| gluten, celíaco/a, celiaquía | todo lo de trigo + cebada, centeno, cerveza |
| trigo, harina de trigo | trigo, harina de trigo, pan, bolillo, telera, pasta, espagueti, fideo, tortilla de harina, galleta, cuscús, gluten, seitán. **No** cebada ni centeno |
| mariscos, pescado, crustáceo, molusco | mariscos y pescados (lista sin cambios) |
| cerdo, puerco | cerdo y embutidos de cerdo |
| carne | carnes rojas, aves y cerdo |
| vegetariano/a | carnes, mariscos y pescados |
| vegano/a | lo vegetariano + lácteos (también deslactosados), huevo, mayonesa, miel |
| huevo | huevo, mayonesa, yema, merengue |
| soya, soja | soya, soja, tofu, edamame |
| frutos secos, oleaginosas | nuez, almendra, avellana, pistache, macadamia, anacardo, piñón. **No** cacahuate |
| ajonjolí, sésamo | ajonjolí, sésamo, tahini |
| cualquier otro alimento | ese alimento, tal cual |

Cambio respecto a la versión anterior: «sin trigo» bloqueaba también cebada y centeno (lo mismo que
el gluten). Ahora solo bloquea productos de trigo, porque una alergia al trigo no incluye otros
cereales. «Sin gluten» sigue bloqueando los tres.

## Leche y lactosa: tres reglas

Antes las tres se trataban igual. Ahora:

| Regla | Cómo se registra | Lácteo con lactosa o sin composición conocida («Leche», «Queso», «Crema») | Lácteo declarado sin lactosa («Leche deslactosada») | Proteína de la leche («Caseinato») |
|---|---|---|---|---|
| Alergia a la leche | «alergia a la leche», «leche», «APLV», «proteína de la leche», «alergia a la lactosa»* | bloquea | **bloquea** | bloquea |
| Sin lácteos | «sin lácteos», «lácteos», «vegano» | bloquea | **bloquea** | bloquea |
| Intolerancia a la lactosa | «intolerancia a la lactosa», «lactosa», «sin lactosa», «libre de lactosa» | bloquea (conservador) | **permite** | permite |

\* «Alergia a la lactosa» se trata como alergia a la leche: quien escribe «alergia» puede reaccionar
a la proteína, no solo a la lactosa. «Leche» suelta también se trata como alergia (lo más estricto).

**Declarado sin lactosa** significa que el mismo texto lo dice, a lo más 3 palabras después del
lácteo y sin otro alimento en medio: «deslactosado/a», «sin lactosa», «libre de lactosa», «0 %
lactosa», «cero lactosa». Así, «Queso panela deslactosado» y «Yogur griego sin lactosa» se
permiten, pero en «Leche y queso deslactosado» la leche se bloquea. «Baja en lactosa» no basta.

Validación conservadora: si no se sabe si un lácteo tiene lactosa («queso», «crema»,
«mantequilla»), se bloquea también para la intolerancia.

Cómo se combinan: la alergia y la dieta sin lácteos bloquean, además, los propios calificativos
(«deslactosado», «sin lactosa»…). Por eso, si en un hogar alguien es intolerante y otra persona es
alérgica, los deslactosados se bloquean para todos.

En los pasos y recomendaciones de una receta (persona intolerante, ingrediente validado «Leche
deslactosada»), cada mención se evalúa por separado; un ingrediente seguro no autoriza otras
variantes:

| Mención en el paso | Resultado |
|---|---|
| «leche deslactosada», «leche sin lactosa» | se permite (declara la variante) |
| «la leche» sin variante («Calienta la leche.», «la leche tibia», «la leche a fuego bajo») | se permite solo si se vincula sin ambigüedad: un único ingrediente del platillo se llama «leche» y es deslactosado |
| «leche entera», «leche condensada», «leche evaporada», «leche semidescremada» | se bloquea |
| variante no reconocida o ambigua («leche de vaca», «leche light», «leche sin hervir», «baja en lactosa») | se bloquea (conservador) |
| «la leche» con dos ingredientes que se llaman leche («Leche deslactosada» y «Leche de coco») | se bloquea (ambigua) |
| otro lácteo («queso», «crema») | se bloquea, salvo que su propio ingrediente sea deslactosado y se cumpla lo mismo |

«Sin variante» quiere decir que después del lácteo termina la frase (punto, coma…) o sigue una
palabra neutral: conector, preposición («a», «en», «con»…; **no** «de» ni «sin») o adjetivo de
temperatura o preparación («tibia», «caliente», «rallado», «derretido»…). Cualquier otra palabra
se trata como posible variante. Con alergia a la leche o dieta sin lácteos no hay vínculo: todos
estos casos se bloquean.

Privacidad: «sin lactosa» como instrucción («hazlo sin lactosa») sigue detectándose; solo se
exime cuando acompaña a un lácteo, como en «leche sin lactosa».

## Validación previa de platillos antes de pedir la receta

Antes de pedir a la IA la receta de un platillo de ejemplo o de uno aceptado por el usuario
(`ensureRecipeSteps`, `saveExploreRecipeCore`, `generateScreenedRecipe`), el servidor compara el
nombre y cada ingrediente con las restricciones médicas privadas de todo el hogar (alergias,
restricciones y padecimientos de cada integrante), con `checkRecipeRequest`. Si algo choca:

- no se consume cuota y no sale ninguna solicitud a Gemini;
- no se guardan pasos ni recetas (tampoco se devuelve ni se copia al recetario una receta ya
  guardada de un platillo que dejó de ser compatible);
- se devuelve `IA_RESTRICCION` con un mensaje neutral («No podemos preparar la receta de este
  platillo para tu hogar…»), que no dice qué ingrediente choca, con qué ni de quién es.

Que el usuario haya aceptado el platillo ya no vuelve permitido ningún ingrediente. Un rechazo por
gusto («no le gusta la cebolla») no impide la receta de un platillo que el usuario eligió. Las
recetas sugeridas que el cliente reenvía para guardar se validan de nuevo (`screenRecipeToSave`).

## Contextos inocentes (falsos positivos)

Una palabra bloqueada no cuenta solo en estos contextos exactos; cualquier otra aparición en el
mismo texto se sigue bloqueando, y los demás alimentos se revisan aparte («pasta de cacahuate» se
bloquea por cacahuate).

| Palabra | Contextos que no son el alimento |
|---|---|
| pasta | «formar / obtener / lograr / quede / convertir en … una pasta», «una pasta homogénea / tersa / espesa / lisa / uniforme / untable», «pasta de ajo / tomate / jitomate / chile / cacahuate / ajonjolí» |
| crema | «crema de cacahuate / maní / coco / almendra», «punto / textura / consistencia de crema» |
| mantequilla | «mantequilla de cacahuate / maní / almendra» |
| leche | «leche de coco / almendra / soya / avena / arroz», «leche vegetal» |
| molida | «pimienta / canela / linaza / chía / avena / almendra / nuez molida» |

Se omiten las frases ambiguas: «haz una pasta» o «sirve con una pasta corta» siguen bloqueadas.

## Guardia hacia el proveedor

Los alimentos bloqueados por alergias, restricciones y padecimientos (con sus equivalencias) pasan a
la guardia de privacidad (`SensitiveContext.foods`). Cualquier solicitud —inicial, reintento por
formato o reparación— que los use como instrucción («sin …», «evita …», «no uses …», «nada de …»,
«libre de …») no se envía y devuelve `PRIVACIDAD_IA`, sin incluir el término.
