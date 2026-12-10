# LIFE OS — Fase 0: privacidad de la IA y línea base técnica

- **Fecha:** 2026-12-09
- **Alcance:** protección de privacidad en todas las llamadas actuales a Gemini y documentación del
  estado técnico del proyecto antes de la Fase 1.
- **Decisiones que aplica:** ADR-0001, revisión 2 (A10: no enviar información médica,
  fotografías corporales ni de ropa a la capa gratuita de Gemini), y el principio III de la
  constitución (no enviar datos personales identificables).
- **Restricciones de la fase:** no se ejecutaron migraciones, no se cambió el esquema, las
  políticas RLS, el modelo de identidad ni la configuración, y no se tocaron datos de producción.

---

## 1. Auditoría de las llamadas a Gemini

### 1.1 Único punto de salida

Toda llamada al proveedor pasa por `callStructured` ([src/core/ai/call-structured.ts](../../src/core/ai/call-structured.ts)),
que usa el cliente de [src/core/ai/client.ts](../../src/core/ai/client.ts). Una prueba automatizada
verifica que ningún otro archivo use el SDK (`ai-privacy-guard.test.ts`).

### 1.2 Inventario: qué llegaba al proveedor antes y qué llega ahora

| Llamada (archivo) | Cuota | Antes de la Fase 0 | Después de la Fase 0 |
|---|---|---|---|
| Menú de 15 días ([menu/route.ts](../../src/app/api/ai/menu/route.ts), [generate-menu.ts](../../src/modules/menu/lib/generate-menu.ts), [prompts/menu.ts](../../src/core/ai/prompts/menu.ts)) | menu | Número de personas, presupuesto, favoritos, rechazos, **alergias y restricciones**, **"prohibidos por salud"**, **sección SALUD con padecimientos, lo que se limita, lo que se prefiere y metas**, **por cada integrante: nombre, sexo, edad, altura, peso, complexión, actividad, objetivo, kcal y macros, padecimientos, gustos y alergias**, alacena y precios. La reparación **nombraba el ingrediente prohibido** | Número de personas, presupuesto, favoritos y rechazos filtrados (`aiSafeTastes`), alacena y precios **sin productos bloqueados**. La reparación dice "este platillo no se puede servir" sin decir por qué; si el nombre del platillo delata la restricción, lo nombra por día y comida |
| Reemplazar platillo ([reemplazar/route.ts](../../src/app/api/ai/reemplazar/route.ts), [prompts/ajuste.ts](../../src/core/ai/prompts/ajuste.ts)) | ajuste | Platillo actual, otros platillos, alacena, **"Nunca uses: <lista de restricciones>"**, **sección SALUD**, presupuesto disponible. La retroalimentación decía **"«X» está prohibido"** | Platillo actual, otros platillos (sin nombres que delaten algo), alacena filtrada, rechazos que pueden compartirse, presupuesto disponible. Retroalimentación genérica |
| Pasos de receta de un platillo ([receta/route.ts](../../src/app/api/ai/receta/route.ts), [ensure-recipe-steps.ts](../../src/modules/menu/lib/ensure-recipe-steps.ts), [recipe-deps.ts](../../src/modules/menu/lib/recipe-deps.ts), [prompts/receta.ts](../../src/core/ai/prompts/receta.ts)) | receta | Platillo, ingredientes, **"Nunca uses"**, **SALUD** e **INTEGRANTES** (con nombres y cuerpo), y una petición de **recomendaciones "por nombre" según padecimiento** | Platillo, número de personas e ingredientes. Recomendaciones generales |
| Guardar una receta de ejemplo ([library-actions.ts](../../src/modules/recipes/library-actions.ts) `saveExploreRecipe`) | receta | Igual que la fila anterior | Igual que la fila anterior |
| Sugerir 3 recetas ([sugerir-recetas/route.ts](../../src/app/api/ai/sugerir-recetas/route.ts), [prompts/sugerencias.ts](../../src/core/ai/prompts/sugerencias.ts)) | receta | **INTEGRANTES completos**, **SALUD**, **"Nunca uses"**, **metas por porción calculadas con el cuerpo de los integrantes**, alacena, recetas guardadas, y recomendaciones **"por nombre"** | Meta de referencia de un adulto promedio, rechazos que pueden compartirse, alacena filtrada y recetas guardadas (sin nombres que delaten algo) |
| Precio y nutrición al sustituir un ingrediente ([sustituir/route.ts](../../src/app/api/ai/sustituir/route.ts)) | ajuste | Nombre del ingrediente nuevo, platillo e ingredientes. No llevaba datos del perfil | Igual, ahora pasando por la guardia de privacidad |
| Ficha de un alimento ([alimento/route.ts](../../src/app/api/ai/alimento/route.ts)) | ajuste | El nombre que escribe el usuario. Sin perfil | Igual, con la guardia general (salud, correos y datos corporales) |
| Detección por foto o ticket ([detectar/route.ts](../../src/app/api/ai/detectar/route.ts), [prompts/deteccion.ts](../../src/core/ai/prompts/deteccion.ts)) | deteccion | Foto de alimentos o recorte de ticket (comprimido y sin EXIF en el navegador). Prompt fijo | Igual. Ahora la foto debe declarar `imagePurpose` (`alimentos` o `ticket`); cualquier otra imagen se rechaza |

Constructores eliminados porque enviaban datos privados:
- `memberPromptLine` y `membersPromptSection`, de `features/household/members.ts`;
- `healthPromptSection`, de `features/health/guidance.ts`.

Una prueba impide que se vuelvan a usar.

## 2. Corrección implementada

### 2.1 Tres barreras

1. **Lista blanca en cada constructor de prompts.** Los tipos de entrada de `menuPrompt`,
   `recipePrompt`, `suggestRecipesPrompt` y `replaceDishPrompt` ya no tienen campos de
   integrantes, salud, alergias ni restricciones. No se pueden pasar ni por error.
2. **Frontera del perfil** ([src/modules/profile/ai-context.ts](../../src/modules/profile/ai-context.ts)):
   - `privateBlocked`: todo lo que la respuesta no puede contener. Solo se usa en el servidor.
   - `medicalBlocked`: lo que viene de alergias, restricciones y padecimientos. Nunca se nombra ante la IA.
   - `aiSafeTastes`: favoritos y rechazos que sí pueden enviarse. Se quitan los que coinciden con una restricción privada o contienen un nombre.
   - `aiPrivacyContext`: nombres y frases de restricción para la guardia.
3. **Guardia que falla cerrado** ([src/core/ai/privacy.ts](../../src/core/ai/privacy.ts), dentro de
   `callStructured`). Antes de **cada** envío, incluidos los reintentos, revisa el texto completo.
   Si encuentra algo, no envía nada y devuelve el código nuevo `PRIVACIDAD_IA` (422). Busca:
   - nombres de integrantes;
   - correos;
   - vocabulario médico y nombres de padecimientos;
   - frases de restricción del usuario;
   - patrones corporales: edad, altura, IMC, complexión, kcal/día y sexo.

   Además, las imágenes sin `imagePurpose` se rechazan.

### 2.2 La seguridad alimentaria se queda en el servidor

| Respuesta de la IA | Validación del servidor (con las restricciones privadas) | Si no pasa |
|---|---|---|
| Menú | Cada ingrediente **y ahora también el nombre del platillo** (RN3, [validate-menu.ts](../../src/modules/menu/lib/validate-menu.ts)) | Hasta 2 reparaciones genéricas. Si persiste: `IA_RESTRICCION` y no se crea el menú |
| Reemplazo | Ingredientes y nombre | Retroalimentación genérica, hasta 3 intentos (antes 2). Si persiste: no se aplica nada |
| Receta (pasos y recomendaciones) | Texto de cada paso y cada recomendación ([text-safety.ts](../../src/modules/menu/lib/text-safety.ts), [safe-recipe.ts](../../src/modules/menu/lib/safe-recipe.ts)) | Pasos: otra versión con un mensaje genérico; si persiste, `IA_RESTRICCION` y no se guarda. Recomendaciones: se descartan una por una |
| Sugerencias | Nombre, ingredientes y pasos; recomendaciones una por una ([screen-suggestions.ts](../../src/modules/recipes/lib/screen-suggestions.ts)) | La receta se descarta. Si no queda ninguna: `IA_RESTRICCION` |

La IA no puede anular estas validaciones: se aplican después de validar el esquema con Zod y
antes de guardar o responder.

**Error de seguridad alimentaria que ya existía, corregido** ([restrictions.ts](../../src/modules/menu/lib/restrictions.ts)):
una restricción escrita como "alergia al cacahuate", "intolerancia a la lactosa" o "no puede comer
pescado" solo bloqueaba la frase completa, no el alimento. Antes lo compensaba la IA, porque
recibía la frase; ahora el servidor la convierte en "sin X". También se agregó "sin lactosa"
como sinónimo de lácteos.

### 2.3 Cambios visibles para el usuario

- Las recomendaciones de las recetas ya no son personalizadas "por nombre" ni por padecimiento.
  Las metas, porciones y avisos de salud siguen calculándose en la app con los datos privados
  (`computeTargets`, `memberPortions`, `dishHealthWarnings`), así que esa información se sigue
  mostrando.
- Las sugerencias de recetas usan una meta de referencia de adulto promedio en lugar del promedio
  del hogar.
- Es posible que aparezca `IA_RESTRICCION` con más frecuencia en hogares con muchas
  restricciones: la IA ya no las conoce y el servidor rechaza más propuestas. Se compensó con un
  intento más en el reemplazo.
- La lista de "cocina económica" del prompt del menú ya no sugiere "pasta" (es un término de la
  lista sin gluten).

## 3. Pruebas

| Archivo | Qué comprueba |
|---|---|
| `tests/unit/ai-privacy-guard.test.ts` (nuevo, 25 casos) | La guardia detecta nombres, correos, salud, restricciones y datos corporales; no marca prompts de comida normales. `callStructured` no llama al proveedor si hay fuga o si hay una imagen sin propósito. Las frases de alergia bloquean el alimento. Auditoría del código: un solo camino hacia el SDK, solo la detección envía imágenes y los constructores eliminados no se vuelven a usar |
| `tests/unit/ai-privacy-routes.test.ts` (nuevo, 11 casos) | Ejecuta de punta a punta las rutas de menú, sugerencias, reemplazo, receta y sustitución, más la acción de receta de ejemplo, con un hogar lleno de datos privados. Captura el texto exacto que saldría al proveedor y verifica que no lleva nombres, padecimientos, alergias, restricciones, restricciones derivadas, datos corporales ni metas calculadas. Simula respuestas prohibidas y verifica que se rechazan sin revelar el motivo y sin guardar nada. Incluye una prueba de control: el texto que generaba el código anterior habría sido detectado |
| `tests/unit/generate-menu.test.ts` (actualizado) | La reparación ya no nombra "Camarón" ni "mariscos" |
| `tests/unit/health.test.ts` (actualizado) | El prompt del menú ya no menciona padecimientos (antes exigía lo contrario) |
| `tests/unit/result.test.ts` (actualizado) | 16 códigos de error |

**Resultado** (2026-12-09):

| Comando | Resultado |
|---|---|
| `npm run typecheck` | ✅ sin errores |
| `npm run lint` | ✅ sin errores ni advertencias |
| `npm test` | ✅ 31 archivos, 238 pruebas. Antes de la fase eran 29 archivos y 201 pruebas |
| `npm run build` | ✅ compila; 7 rutas `/api/ai/*` |
| `npm run test:rls` | ⚠️ **No se pudo ejecutar**: no existe `.env.test.local` (falta `NEXT_PUBLIC_SUPABASE_URL`). No se levantó un Supabase local, porque `supabase start` aplica las migraciones y esta fase lo prohíbe. Los 6 archivos (25 casos) quedan pendientes. Esta fase no cambió nada de base de datos ni de RLS |

---

## 4. Línea base técnica

### 4.1 Migraciones (en el repositorio)

| Archivo | Contenido |
|---|---|
| `20261204000000_casaweb_schema.sql` | Esquema base: tipos, 9 tablas, funciones, RPC, RLS |
| `20261208000000_nutricion.sql` | `menu_dishes.nutrition`; `create_menu` guarda la nutrición |
| `20261209000000_padecimientos.sql` | `preference_profiles.health_conditions` |
| `20261210000000_integrantes_y_recetas.sql` | `preference_profiles.household_members` (JSONB, hasta 8) y `menu_dishes.recipe_tips` |
| `20261211000000_recetario.sql` | `saved_recipes`: `nutrition`, `tips`, `meal`, `origin` |

**Hallazgos (sin corregir: corregirlos requiere renombrar migraciones o comparar con la base real):**
- **Tres migraciones tienen fecha futura** (20261209, 20261210, 20261211; hoy es 2026-12-09).
  Una migración nueva creada con `supabase migration new` podría quedar ordenada antes que ellas.
- **El README solo menciona las 3 primeras.**
- El despliegue se hace a mano desde el SQL Editor. **No se pudo verificar qué migraciones están
  aplicadas en producción** (esta fase no accede a producción). El código tolera las columnas
  faltantes (errores `42703` y `PGRST204`), lo que sugiere que hubo despliegues parciales.

### 4.2 Tablas (esquema `public`)

| Tabla | Dueño | Notas |
|---|---|---|
| `accounts` | 1:1 con `auth.users` | rol `user` o `superadmin`, `active`, `must_change_password` |
| `preference_profiles` | `user_id` (PK) | Gustos, restricciones, presupuesto, `household_size`, `health_conditions`, **`household_members` (JSONB con datos corporales y de salud)** |
| `pantry_items` | `user_id` | Único (`user_id`, `normalized_name`, `unit`) |
| `ingredient_prices` | `user_id` | PK (`user_id`, `normalized_name`, `base_unit`) |
| `menus` | `user_id` | Un menú activo por usuario (índice parcial) |
| `menu_dishes` | `user_id`, `menu_id` | 45 por menú, `nutrition`, `recipe_steps`, `recipe_tips` |
| `shopping_items` | `user_id`, `menu_id` | Una línea pendiente por producto |
| `saved_recipes` | `user_id` | `origin`: menu, manual, ejemplo o ia |
| `ai_usage` | `user_id` | Cuota diaria por tipo |

### 4.3 Políticas RLS (todas en la migración base)

- RLS activado en las 9 tablas. `anon` no tiene ningún privilegio (`revoke all`).
- `accounts`: lectura propia y lectura del superadmin. **Ninguna escritura** para `authenticated`.
- `ai_usage`: lectura propia; solo se escribe con `consume_ai_quota`.
- `preference_profiles`, `pantry_items`, `ingredient_prices`, `menus`, `menu_dishes`,
  `shopping_items`, `saved_recipes`: el dueño puede todo (`user_id = auth.uid()`, en `USING` y
  `WITH CHECK`) y **el superadmin puede leer todo**. Esto incluye `household_members`, es decir,
  datos corporales y de salud. Lo cambiará la Fase 3 del ADR-0001.

### 4.4 Funciones `SECURITY DEFINER`

| Función | Uso | Observación |
|---|---|---|
| `handle_new_auth_user()` | Trigger al crear un usuario en Auth: crea `accounts` y `preference_profiles` | `search_path = ''` |
| `is_superadmin()` | Lo usan las políticas | Devuelve un booleano. Ejecutable solo por `authenticated` |
| `consume_ai_quota(ai_kind)` | Descuenta la cuota diaria | Toma el actor de `auth.uid()`. Límites fijos en SQL, **repetidos en `quota.ts`** |

El resto de las funciones de negocio son `security invoker`: `add_pantry_items`, `create_menu`
(con su redefinición en la migración de nutrición), `replace_pending_shopping`,
`mark_dish_cooked` y `mark_shopping_item_purchased`. `set_updated_at` y `convert_qty` son
utilidades.

### 4.5 Uso de la service role

`createSupabaseAdminClient` ([src/core/supabase/admin.ts](../../src/core/supabase/admin.ts)) se usa solo en:
- [src/modules/admin/actions.ts](../../src/modules/admin/actions.ts): crear usuario, bloquear o
  desbloquear (Auth y `accounts.active`), restablecer contraseña y eliminar usuario.
- [src/modules/auth/actions.ts](../../src/modules/auth/actions.ts): limpiar
  `must_change_password` después del cambio de contraseña.

No se usa para leer datos de usuarios. El panel de administración lee esos datos **con el cliente
del superadmin y RLS** (`features/admin/queries.ts` y los componentes `ReadOnly*`).

### 4.6 Estructura actual de Body y Wardrobe

- **Body Architect (todavía no es un módulo):** la base existe, repartida así:
  - Datos: JSONB `preference_profiles.household_members` (sexo, edad, altura, peso, complexión,
    actividad, objetivo, padecimientos, gustos y alergias por integrante) y
    `preference_profiles.health_conditions` (la unión de los padecimientos).
  - Lógica: `features/household/members.ts` (`computeTargets` con Mifflin-St Jeor, porciones,
    promedios), `features/health/` (catálogo de padecimientos, metas, avisos) y
    `features/foods/advisor.ts`.
  - Interfaz: `MembersEditor`, `MemberCard`, `TargetsPanel`, `HealthConditionsPicker`,
    `DayNutrition`.
  - No hay historial de mediciones: el peso se sobrescribe.
- **SmartWardrobe: no existe nada.** No hay tablas, código, Storage ni rutas.

### 4.7 Dependencias entre personas, hogar y módulos

- El "hogar" hoy **es el usuario**: todas las tablas usan `user_id`. No hay tablas de hogar ni de
  personas; los integrantes son elementos del JSONB, con un id generado en el cliente (`m…`).
- `getProfile` une los gustos y restricciones de cada integrante con los del hogar, y calcula
  `householdSize` y `healthConditions` a partir de los integrantes. Menú, recetas, sugerencias y
  ajustes dependen de ese perfil combinado.
- Acoplamientos en SQL (transaccionales): `mark_shopping_item_purchased` agrega a la alacena y
  `mark_dish_cooked` descuenta de la alacena.
- El menú lee el perfil, la alacena y los precios; el recetario puede apuntar a `menu_dishes`.
- Después de esta fase, toda la IA lee el perfil privado **solo a través de**
  `features/profile/ai-context.ts`.

### 4.8 Pruebas existentes

- **Unitarias:** 31 archivos y 238 casos (29 y 201 antes de esta fase): esquemas Zod, reglas de
  negocio, menú, compras, nutrición, salud, recetas, errores de IA, privacidad de la detección y,
  ahora, privacidad de la IA.
- **RLS:** 6 archivos y 25 casos (`accounts`, ciclo de vida de cuentas, menús, alacena y precios,
  perfiles, recetas y uso de IA). Requieren un Supabase de pruebas en `.env.test.local`. No se
  ejecutaron en esta fase (ver la sección 3).

---

## 5. Riesgos que quedan

1. ~~**Pruebas RLS sin ejecutar.**~~ Corregido (2026-12-09): Supabase local con Docker Desktop
   (`npx supabase start`, que aplicó las 5 migraciones) y `.env.test.local`. `npm run test:rls`:
   6 archivos y 24 casos en verde. Texto original: Hay que configurar un Supabase de pruebas
   antes de la Fase 2.
2. ~~**La guardia no busca alimentos sueltos.**~~ Corregido: la guardia detecta cualquier alimento
   restringido (incluidas palabras sueltas y equivalencias) usado como instrucción, y las rutas
   quitan esos alimentos de las listas que envían. Ver
   [equivalencias-alimentarias.md](equivalencias-alimentarias.md). Texto original: Si alguien escribe su alergia como un solo alimento
   (por ejemplo, "cacahuate"), ese término podría aparecer en un prompt como ingrediente
   (alacena, receta de ejemplo). Eso no revela una lista de restricciones, y las pruebas de rutas
   comprueban que los prompts no construyen esas listas; aun así, no es una garantía sintáctica.
3. **Los rechazos ("no le gusta") sí se envían.** Si alguien anotó una condición médica como
   rechazo, se filtran solo los que coinciden con una restricción privada.
4. **Inferencia débil.** Que la IA reciba "este platillo no se puede servir" sin motivo, de forma
   repetida, podría dar pistas. Se mitigó: no se nombran ni el ingrediente ni los platillos cuyo
   nombre delata la restricción.
5. ~~**Falsos positivos de la validación de texto.**~~ Corregido con contextos inocentes acotados
   («formar una pasta», «leche de coco»…); la pasta como alimento sigue bloqueada. Texto original: Un paso como "hasta formar una pasta" se
   rechaza en un hogar sin gluten. Eso provoca otra versión o `IA_RESTRICCION`; no compromete la
   seguridad, pero puede bajar el éxito de las recetas.
6. **Fotos de alimentos.** Una foto del refri podría mostrar a una persona. El servidor no puede
   detectarlo; se depende del recorte en el navegador y de la indicación al usuario.
7. **Los datos de salud siguen siendo visibles para el superadmin** por RLS (sección 4.3). No se
   cambió porque la fase prohíbe tocar RLS; se resuelve en la Fase 3.
8. **Migraciones con fecha futura y estado de producción sin verificar** (sección 4.1).
9. **El repositorio sigue sin commits.** No se creó ninguno porque no se pidió.
10. **No se modificó la constitución.** La enmienda MINOR (principio V) sigue pendiente de
    redactar y aprobar.
