# Data Model: CasaWeb v1.0

**Fecha**: 2026-12-04 · **SQL ejecutable**: [contracts/schema.sql](./contracts/schema.sql) ·
**Spec**: [spec.md](./spec.md)

Convenciones:
- El dinero se guarda en **centavos MXN** (`integer`), nunca en flotantes.
- Fechas en `date` y marcas de tiempo en `timestamptz`.
- El "día de hoy" es el de la zona `America/Mexico_City`.
- Cada tabla de usuario tiene `user_id` con `on delete cascade` hacia `auth.users`, para que
  eliminar una cuenta borre todos sus datos (FR-002).

## Diagrama de relaciones

```text
auth.users 1─1 accounts
auth.users 1─1 preference_profiles
auth.users 1─N pantry_items
auth.users 1─N ingredient_prices
auth.users 1─N menus 1─N menu_dishes (1─N sobrantes vía leftover_from_id)
                menus 1─N shopping_items
auth.users 1─N saved_recipes  (source_dish_id → menu_dishes, SET NULL)
auth.users 1─N ai_usage
```

## Entidades

### accounts (Usuario)

| Campo | Tipo | Reglas |
|---|---|---|
| id | uuid PK → auth.users | |
| email | text, único | |
| role | `user` \| `superadmin` | Valor por defecto: `user` |
| active | boolean | `false` = desactivado (además del *ban* en Auth) |
| must_change_password | boolean | `true` al crear la cuenta y al restablecer la contraseña |
| created_at | timestamptz | |

- **Ciclo de vida**: la cuenta pasa por estos estados.

  ```text
  creada (activa, must_change=true) → primer acceso → cambió contraseña (must_change=false)
       ↘ desactivada ⇄ reactivada        ↘ restablecida (must_change=true)
       ↘ eliminada (cascada total)
  ```
- La fila se crea con un *trigger* al dar de alta el usuario en Auth, que también crea su
  `preference_profiles` vacío.
- Solo el service role, desde el servidor, puede modificar la tabla.
- El superadministrador no puede desactivarse ni eliminarse a sí mismo (regla en el servidor).

### preference_profiles (Perfil de preferencias)

| Campo | Tipo | Reglas (Zod + CHECK) |
|---|---|---|
| user_id | uuid PK | |
| favorite_dishes | text[] | ≤ 30 elementos, cada uno de 1 a 80 caracteres |
| disliked_ingredients | text[] | ≤ 50 elementos |
| restrictions | text[] | ≤ 30 elementos (alergias o restricciones, p. ej. "sin mariscos") |
| budget_cents | int, nullable | > 0 y ≤ $100,000 MXN. Obligatorio para generar un menú |
| household_size | smallint, nullable | Entre 1 y 8. Obligatorio para generar un menú |

- El perfil está **completo** cuando `budget_cents` y `household_size` no son nulos (US3, AC1).

### pantry_items (Producto de alacena)

| Campo | Tipo | Reglas |
|---|---|---|
| name | text | 1 a 80 caracteres, tal como se muestra |
| normalized_name | text | `normalizeName(name)`: minúsculas, sin acentos, en singular |
| quantity | numeric(10,2) | > 0. Si llega a 0, la fila se elimina |
| unit | enum `pieza\|g\|kg\|ml\|l\|paquete` | |
| expires_on | date, nullable | Sugerida por la IA y editable (FR-009) |
| source | `foto\|ticket\|manual\|compra` | |

- Unicidad: `(user_id, normalized_name, unit)`. Al agregar un producto que ya existe se suman
  las cantidades y se conserva la caducidad más próxima (RPC `add_pantry_items`).
- **Caducado**: `expires_on < hoy`. No se usa en el menú y se muestra destacado (CL7).
- **Por caducar**: `expires_on ≤ hoy + 3 días`. El menú lo usa en sus primeros días.

### ingredient_prices (Precio recordado)

| Campo | Tipo | Reglas |
|---|---|---|
| normalized_name + base_unit | PK compuesta con user_id | `base_unit ∈ {kg, l, pieza, paquete}` |
| price_cents | int > 0 | Precio por **1 unidad base** |
| source | `estimado\|ticket\|manual` | |

- Precedencia: se usa el precio más reciente, venga de un ticket o de una corrección manual. La
  estimación de la IA solo se guarda si todavía no hay un precio de ticket ni manual (FR-013).

### Captura (solo en el cliente, sin tabla)

- La captura vive únicamente en el estado de React del flujo `/alacena/capturar` y se descarta
  al confirmar o cancelar (A6).
- Contiene:
  - `kind`: `productos` o `ticket`;
  - `photos`: hasta 5 `Blob` ya comprimidos y sin EXIF;
  - `items`: la lista de revisión, `DetectedItem[]`, combinada con `mergeDetections()`.
- **Estados**:

  ```text
  vacía → fotos seleccionadas → (ticket: recorte) → detectando → revisión → confirmada | descartada
                                                       ↘ error (reintentar / agregar a mano)
  ```

### menus (Menú quincenal)

| Campo | Tipo | Reglas |
|---|---|---|
| start_date | date | Por defecto hoy. Elegible entre hoy y hoy + 30 días |
| status | `activo\|historico` | Un solo `activo` por usuario (índice único parcial) |
| budget_cents, household_size | Instantánea | Copia del perfil al momento de generar |

- **Estados**: `activo` → `historico` cuando se genera o regenera un menú nuevo (RPC
  `create_menu`, atómica). Un menú `historico` es de solo lectura (FR-023).
- **Total de la lista** (derivado, no se guarda) = Σ `shopping_items.price_cents` del menú.
- **Aviso de presupuesto** = total > `budget_cents`. Solo puede pasar por correcciones manuales
  de precio (R10).
- **Presupuesto ajustado** (derivado, FR-032) = `budget_cents × 0.9 ≤ total ≤ budget_cents`.

### menu_dishes (Platillo del menú)

| Campo | Tipo | Reglas |
|---|---|---|
| day_index | 0 a 14 | Día 0 = `start_date` |
| meal | `desayuno\|comida\|cena` | Único por `(menu_id, day_index, meal)`: 45 platillos por menú |
| name | text | 1 a 120 caracteres |
| ingredients | jsonb `DishIngredient[]` | `{name, normalized_name, quantity, unit, from_pantry}`. Cantidades para **todo el hogar** |
| estimated_cost_cents | int ≥ 0 | Costo de los ingredientes que no vienen de la alacena |
| recipe_steps | jsonb `string[]` \| null | Null hasta que se abre la receta, luego se conserva (FR-017) |
| is_leftover / leftover_from_id | | Un sobrante tiene `ingredients = []`; su platillo de origen lleva la porción doble y se muestra con la insignia «Porción doble» (derivado: algún platillo lo referencia en `leftover_from_id`, FR-016) |
| cooked_at | timestamptz \| null | La RPC `mark_dish_cooked` descuenta de la alacena (idempotente) |

- **Estados**: `pendiente` → `cocinado` (no se revierte, A5).
- Si se reemplaza o se sustituye algo en un platillo cocinado, se pide confirmación y no se
  devuelve nada a la alacena.

### shopping_items (Línea de la lista de compras)

| Campo | Tipo | Reglas |
|---|---|---|
| name, normalized_name, quantity, unit | | Cantidad faltante = necesidad de los platillos no cocinados − alacena |
| price_cents | int ≥ 0 | Costo **de la línea** = cantidad en unidad base × precio unitario (redondeo hacia arriba) |
| price_source | `estimado\|ticket\|manual` | Las líneas `estimado` se marcan visualmente (CL6) |
| purchased_at | timestamptz \| null | La RPC `mark_shopping_item_purchased` agrega el producto a la alacena |

- Hay como máximo una línea **pendiente** por producto. Las líneas compradas se conservan cuando
  se recalcula la lista (RPC `replace_pending_shopping`).

### saved_recipes (Receta guardada)

| Campo | Tipo | Reglas |
|---|---|---|
| source_dish_id | uuid \| null | `SET NULL` si se borra el platillo. La receta es una copia independiente (FR-024) |
| name, ingredients, steps, servings | | Si el platillo aún no tenía pasos, se generan antes de guardar |

- Guardar el mismo platillo dos veces no duplica la receta (índice único parcial).

### ai_usage (Cuota interna)

- `(user_id, day, kind)` → `count`. Solo se escribe con `consume_ai_quota(kind)`, cuyos
  límites diarios son: detección 30, menú 5, receta 60, ajuste 40 (R4, FR-033). El menú solo
  se descuenta cuando se crea (R4).

## Validaciones en el servidor (además de CHECK)

| Regla | Dónde | Cómo |
|---|---|---|
| RN1 Prioridad de inventario | `validateMenu()` | Precedencia RN3 > RN2 > RN1. Cada producto utilizable de la alacena (no caducado y no bloqueado por RN3) aparece al menos una vez con `from_pantry`. Si tras las reparaciones no se logra, el menú se guarda con `unusedPantry` |
| RN2 Tope de presupuesto | `buildShoppingList()` + `validateMenu()` | El total recalculado en el servidor es ≤ `budget_cents` al generar, reemplazar o sustituir |
| RN3 Restricciones | `validateMenu()` + `restrictions.ts` | Ningún ingrediente normalizado coincide con las restricciones, los rechazos o sus sinónimos |
| RN4 Aislamiento | RLS | Políticas de [schema.sql](./contracts/schema.sql) §11 |
| Caducidad | `validateMenu()` | Cada producto que caduca en 3 días o menos se usa antes de su fecha |
| 45 platillos | Zod + RPC | `dishes.length === 45`, con combinaciones día × comida únicas |
