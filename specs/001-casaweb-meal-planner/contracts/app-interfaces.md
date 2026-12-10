# Contratos de interfaz: CasaWeb v1.0

**Spec**: [../spec.md](../spec.md) · **Data model**: [../data-model.md](../data-model.md)

Todas las interfaces se ejecutan **en el servidor**, exigen sesión (`requireUser()`) y validan su
entrada con Zod.

- **Server Actions**: para CRUD y operaciones rápidas.
- **Route Handlers `/api/ai/*`**: para toda llamada a Gemini, porque permiten fijar
  `maxDuration` y recibir `multipart`.

## Resultado común

```ts
type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string /* español, accionable */ } };
```

Los Route Handlers devuelven el mismo objeto como JSON, con estos estados HTTP:

| Estado | Caso |
|---|---|
| 200 | Éxito |
| 400 | Validación |
| 401 | Sin sesión |
| 403 | Prohibido |
| 422 | Regla de negocio |
| 429 | Cuota o límite |
| 503 | IA no disponible |

### Códigos de error

| Código | Mensaje (es-MX) |
|---|---|
| `VALIDACION` | «Revisa los datos marcados.» (incluye `fieldErrors`) |
| `NO_AUTENTICADO` | «Tu sesión terminó. Inicia sesión de nuevo.» |
| `PROHIBIDO` | «No tienes permiso para esta acción.» |
| `CUENTA_INACTIVA` | «Tu cuenta está desactivada. Contacta al administrador.» |
| `PERFIL_INCOMPLETO` | «Completa tu presupuesto y número de personas para generar un menú.» |
| `SIN_DETECCION` | «No detectamos productos claros. Toma otra foto o agrégalos a mano.» |
| `PRESUPUESTO_INSUFICIENTE` | «Tu presupuesto no alcanza para 15 días; faltan aprox. $X.» (incluye `faltanteCents`) |
| `EXCEDE_PRESUPUESTO` | «Este cambio rebasaría tu presupuesto por $X.» |
| `IA_RESTRICCION` | «No logramos un menú que respete tus restricciones. Intenta de nuevo.» |
| `IA_RESPUESTA_INVALIDA` | «La IA devolvió una respuesta incompleta. Intenta de nuevo.» |
| `CUOTA_AGOTADA` | «Se alcanzó el límite gratuito de IA. Intenta más tarde.» |
| `LIMITE_DIARIO` | «Llegaste al límite diario de [tipo]. Vuelve mañana.» |
| `IA_NO_DISPONIBLE` | «El servicio de IA no responde. Intenta en unos minutos.» |
| `PRIVACIDAD_IA` | «Por privacidad no enviamos esta solicitud a la IA: incluía datos personales […]». Estado 422. La guardia de `callStructured` bloqueó el envío (LIFE OS, Fase 0) |
| `NO_ENCONTRADO` | «No encontramos ese elemento.» |
| `ERROR_INESPERADO` | «Algo salió mal. Intenta de nuevo.» |

## Server Actions

| Módulo (`src/features/…/actions.ts`) | Acción | Entrada (Zod) | Salida | FR |
|---|---|---|---|---|
| auth | `signIn` | `{ email, password }` | redirige | FR-001 |
| auth | `signOut` | — | redirige | — |
| auth | `changePassword` | `{ password (≥ 8), confirm }` | `void`, limpia `must_change_password` | FR-003, FR-004 |
| admin | `createUser` | `{ email, tempPassword (≥ 8) }` | `{ userId }` | FR-002 |
| admin | `setUserActive` | `{ userId, active }` | `void` (*ban* o *unban*; no se puede aplicar a uno mismo) | FR-002 |
| admin | `resetUserPassword` | `{ userId, tempPassword }` | `void`, vuelve a poner `must_change_password = true` | FR-002 |
| admin | `deleteUser` | `{ userId, confirmEmail }` | `void` (cascada; no se puede aplicar a uno mismo) | FR-002 |
| profile | `updateProfile` | `ProfileSchema` | `Profile` | FR-012 |
| pantry | `confirmCapture` | `{ kind, items: ReviewItem[] (1 a 100) }` | `{ added }`. Usa `add_pantry_items` y, si es ticket, hace *upsert* de precios con origen `ticket` | FR-008, FR-013 |
| pantry | `upsertPantryItem` | `PantryItemSchema` | `PantryItem` | FR-010 |
| pantry | `deletePantryItem` | `{ id }` | `void` | FR-010 |
| shopping | `markPurchased` | `{ itemId }` | `void` (RPC) | FR-021 |
| shopping | `correctPrice` | `{ itemId, lineTotalCents }` | `{ totalCents, overBudgetCents }`. Guarda el precio unitario con origen `manual` | FR-018, R10 |
| menu | `markCooked` | `{ dishId }` | `void` (RPC) | FR-022 |
| recipes | `saveRecipe` | `{ dishId }` | `SavedRecipe` (genera los pasos si faltan con `ensureRecipeSteps`; un platillo ajeno da `PROHIBIDO` sin generar ni consumir cuota) | FR-024, FR-030 |
| recipes | `deleteRecipe` | `{ id }` | `void` | FR-024 |

El acceso a `admin/*` exige `requireSuperadmin()`. Las consultas del panel en solo lectura
(`admin/queries.ts`) usan el cliente del usuario, con RLS y la política «superadmin lee», y
**nunca** el service role.

## Route Handlers de IA (`src/app/api/ai/*/route.ts`)

Todos siguen la misma secuencia:
1. `requireUser()`.
2. Validar la entrada con Zod.
3. `consume_ai_quota(kind)`. Excepciones: `/api/ai/receta` comprueba antes la propiedad del
   platillo (`assertDishOwner`, dentro de `ensureRecipeSteps`), y `/api/ai/menu` solo consulta
   la cuota (`hasQuota`) y la consume después de generar un menú válido (FR-033, R4).
4. Llamar a Gemini con `responseJsonSchema`.
5. `safeParse` de la respuesta.
6. Verificar las reglas de negocio.
7. Persistir si corresponde.

| Ruta | Kind | maxDuration | Entrada | Salida (`data`) | FR |
|---|---|---|---|---|---|
| `POST /api/ai/detectar` | deteccion | 60 | multipart: `photo` (JPEG ≤ 1.5 MB), `kind` (`productos\|ticket`) | `{ items: DetectedItem[] }` (lista vacía → `SIN_DETECCION`) | FR-006, FR-007, FR-009 |
| `POST /api/ai/menu` | menu | 120 (plazo interno de 80 s en `generateMenu`) | `{ startDate }` | `{ menuId, unusedPantry: string[] }` o `PRESUPUESTO_INSUFICIENTE` | FR-014 a FR-019, FR-033 |
| `POST /api/ai/receta` | receta | 60 | `{ dishId }` | `{ steps: string[] }` (se guarda en `recipe_steps`). Si `dish.user_id !== user.id`, la respuesta es 403 `PROHIBIDO` sin consumir cuota (FR-030) | FR-017, FR-030 |
| `POST /api/ai/reemplazar` | ajuste | 60 | `{ dishId }` | `{ dish, totalCents }` | FR-020 |
| `POST /api/ai/sustituir` | ajuste | 60 | `{ dishId, ingredient, replacement: { name, quantity, unit } }` | `{ dish, totalCents }` o `EXCEDE_PRESUPUESTO` | FR-020 |

## Esquemas Zod compartidos (fuente de verdad para la validación y para `responseJsonSchema`)

```ts
const Unit = z.enum(["pieza", "g", "kg", "ml", "l", "paquete"]);

// Detección (salida de la IA). Solo campos de producto: ningún dato personal (FR-011, R6)
const DetectedItem = z.object({
  name: z.string().min(1).max(80),
  normalized_name: z.string().min(1).max(80),
  quantity: z.number().positive().max(10000),
  unit: Unit,
  expires_on: z.iso.date().nullable(),                     // sugerencia
  unit_price_cents: z.number().int().positive().nullable(), // solo en tickets, por unidad base
  uncertain: z.boolean(),                                   // lectura poco clara → «Revisar» (CL5)
}).strict();
const DetectionResponse = z.object({ items: z.array(DetectedItem).max(60) });

// Menú (salida de la IA)
const DishIngredient = z.object({
  name: z.string().min(1).max(80),
  normalized_name: z.string().min(1).max(80),
  quantity: z.number().positive(),
  unit: Unit,
  from_pantry: z.boolean(),
  est_unit_price_cents: z.number().int().positive().nullable(), // null si from_pantry
});
const GeneratedDish = z.object({
  day_index: z.number().int().min(0).max(14),
  meal: z.enum(["desayuno", "comida", "cena"]),
  name: z.string().min(1).max(120),
  ingredients: z.array(DishIngredient).max(25),
  is_leftover: z.boolean(),
  leftover_from: z.object({
    day_index: z.number().int(),
    meal: z.enum(["desayuno", "comida", "cena"]),
  }).nullable(),
});
const GeneratedMenu = z.object({ dishes: z.array(GeneratedDish).length(45) });

// Receta (salida de la IA)
const RecipeSteps = z.object({ steps: z.array(z.string().min(1).max(400)).min(1).max(20) });
```

## Pantallas (contrato de UI, iPhone-first)

| Ruta | Pestaña | Contenido | Estados obligatorios |
|---|---|---|---|
| `/login` | — | Formulario de correo y contraseña. No hay registro | cargando, error |
| `/cambiar-contrasena` | — | Formulario obligatorio en el primer acceso | cargando, error |
| `/` (Menú) | Menú | Control segmentado «Platillos \| Compras», menú activo por día (selector de días deslizable) y acceso a generar | cargando, error, vacío («Genera tu primer menú») |
| `/menu/generar` | Menú | Fecha de inicio y botón «Generar» | progreso (hasta 90 s, con mensajes por etapa), error, presupuesto insuficiente |
| `/menu/[dishId]` | Menú | Receta, «Ya lo cociné», «Guardar receta», «Reemplazar», «Sustituir ingrediente». Si el platillo no es del usuario (superadministrador), solo lectura: sin acciones y `RecipeSteps` con `readOnly` | cargando receta, error |
| `/menu/historial` y `/[menuId]` | Menú | Menús anteriores en solo lectura | vacío |
| `/compras` | Menú (segmento Compras) | Lista con casillas, precios editables, total, aviso de presupuesto ajustado (FR-032) y alerta de exceso (FR-031) | vacío, error |
| `/alacena` | Alacena | Botón primario «＋ Capturar», productos ordenados por caducidad (caducados destacados) y alta manual | vacío |
| `/alacena/capturar` | Alacena | Fotos (cámara o galería, máx. 5), tipo (productos o ticket), recorte del ticket, revisión y confirmación | detectando, sin detección, error, cuota |
| `/recetas` y `/[recipeId]` | Recetas | Recetario personal | vacío |
| `/perfil` | Perfil | Preferencias, presupuesto, personas y cambiar contraseña | error de validación |
| `/admin/usuarios` | cabecera «Panel» | Lista, crear, desactivar o reactivar, restablecer y eliminar | — |
| `/admin/usuarios/[userId]` | cabecera «Panel» | Cuenta, perfil, alacena, precios recordados, menús, listas de compras y recetas en **solo lectura**. Un platillo sin pasos muestra «Pasos aún no generados por el usuario» (FR-030) | vacío |

**Cabecera (todas las pantallas autenticadas)**: título, botón de volver cuando aplica, «Panel»
(solo para el superadministrador) y «Cerrar sesión». No contiene nada más (FR-027).
