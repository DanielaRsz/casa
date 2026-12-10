# LIFE OS — Fase 4: seguridad multiusuario y `household_id` explícito

- **Fecha:** 2026-12-09
- **Plan general:** [plan.md](plan.md) · **Fases anteriores:** [Fase 2](fase-2-identidad.md), [Fase 3](fase-3-datos-personales.md)
- **Migración:** [`20261214000000_hogar_compartido.sql`](../../supabase/migrations/20261214000000_hogar_compartido.sql)
- **Estado:** terminada en local. Aplicada solo en Supabase local.

## 1. Decisiones

| Tema | Decisión |
|---|---|
| Datos domésticos al eliminar una cuenta o salir de un hogar (C7) | **Son del hogar** (responsable del proyecto, 2026-12-09): se conservan mientras el hogar exista y se borran con él, al irse la última cuenta (FR-002 se cumple igual en hogares de una cuenta). `user_id` queda como **autor**: lo pone la base, no se puede cambiar y queda NULL si la cuenta se elimina |
| Quién lee y escribe los datos domésticos | Cualquier cuenta del hogar, `owner` o `member` (D1). Ningún rol da acceso a datos personales (D3, sin cambios) |
| `preference_profiles` | **Uno por hogar** (PK `household_id`); se crea con el hogar. El superadministrador **ya no lo lee** (gustos y restricciones del hogar) |
| Superadministrador y el resto de los datos domésticos | Conserva la **lectura** de alacena, precios, menús, platillos, compras y recetario (FR-026). Nunca escribe |
| `ai_usage` | Sigue **por cuenta**: es la cuota de uso de cada cuenta, no un dato del hogar |
| Hogar con el que trabaja una cuenta | El suyo como `owner` o, si no, el primero al que se unió (`current_household_id()`). Desde la Fase 5, el que elija en `/hogar` |

## 2. Esquema

- `household_id` (NOT NULL, FK a `households`, cascade; por omisión `current_household_id()`) en
  `preference_profiles`, `pantry_items`, `ingredient_prices`, `menus`, `menu_dishes`,
  `shopping_items` y `saved_recipes`. Los datos existentes se asignaron al hogar de su cuenta.
- `user_id` → autor: nullable, FK a `auth.users` con `on delete set null`; trigger `set_author`
  (al insertar, la cuenta con sesión; al editar, no cambia salvo a NULL). `preference_profiles`
  ya no tiene `user_id`.
- Unicidad por hogar: alacena (`household_id, normalized_name, unit`), precios (PK
  `household_id, normalized_name, base_unit`), **un menú activo por hogar** y una receta por
  platillo y hogar.
- Integridad entre hogares: platillos y compras pertenecen al hogar de su menú (FK compuesta); una
  receta solo puede venir de un platillo de su hogar.
- `households_create_profile`: cada hogar nuevo crea su perfil; el alta ya no lo crea por cuenta.

## 3. RLS y RPC

- Política `<tabla>: hogar` (todas las operaciones) con `is_household_member(household_id)`, y
  `<tabla>: superadmin lee` en todas salvo `preference_profiles`.
- Datos personales (Fase 3): sin cambios. Solo el propio sujeto y sus tutores; el `owner` sin
  tutela no los ve.
- RPC por hogar: `create_menu`, `add_pantry_items` (en el hogar actual), `add_pantry_items_to`
  (nuevo; exige pertenecer al hogar: `HOGAR_AJENO`), `replace_pending_shopping`,
  `mark_dish_cooked` y `mark_shopping_item_purchased` (agrega a la alacena del hogar del producto).

## 4. Aplicación

- `src/modules/household/scope.ts`: hogar de la cuenta (una consulta por petición) y alcance de
  las lecturas. Para el superadministrador, que no puede ver membresías ajenas (Fase 2), el panel
  muestra las filas que esa cuenta **creó**.
- Consultas y acciones de alacena, precios, menú, compras, recetario y perfil filtran por hogar.
  "Es mío" (acciones, recetas, ajustes) pasa a ser "es de mi hogar".
- El panel del superadministrador ya no lee el perfil del hogar; lo indica como privado.

## 5. Pruebas (2026-12-09, Supabase local)

| Comando | Resultado |
|---|---|
| `npm run check` | ✅ typecheck, lint y 371 pruebas unitarias |
| `npm run test:rls` | ✅ 11 archivos, 81 pruebas (+7 en `household-shared.test.ts`; `preference-profiles.test.ts` reescrita) |
| `npm run build` | ✅ |
| Navegador (servidor dev local) | ✅ guardar el perfil del hogar, agregar a la alacena por RPC y verla en `/alacena` |

`household-shared.test.ts`: autor y hogar asignados por la base (sin suplantación); otra cuenta
del hogar lee y edita alacena, menú, compras y precios, y usa las RPC; una cuenta de fuera no lee
ni escribe, ni con las RPC; el superadministrador lee lo doméstico, pero no el perfil, y no
escribe; un menú activo por hogar; la base impide mezclar hogares; eliminar la cuenta autora
conserva los datos (autor NULL) y al irse la última cuenta se borran.

**Defecto corregido durante la fase:** el trigger de autor impedía el `SET NULL` al eliminar la
cuenta y dejaba un autor inexistente; ahora el autor puede quedar NULL.

**No verificado en navegador:** el panel del superadministrador. El servidor dev local falló al
abrir rutas dinámicas (error de Windows `0xC0000142` al iniciar un proceso), y `next start` no
conserva la sesión por HTTP. Su acceso está cubierto por las pruebas RLS y la compilación.

## 6. Pendientes

1. **Fase 5 (compartición):** hecha en local el 2026-12-09 ([fase-5-comparticion.md](fase-5-comparticion.md)).
2. **Panel del superadministrador en hogares compartidos:** muestra lo que la cuenta creó, no
   todo el hogar.
3. **Remoto (T168):** a las migraciones pendientes se suma esta.
