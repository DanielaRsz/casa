# LIFE OS — Fase 2: identidad y estructura multiusuario

- **Fecha:** 2026-12-09
- **Plan general:** [plan.md](plan.md)
- **Alcance:** `households`, `household_users`, `people`, `personal_subjects` y la tutela
  (`subject_guardians`).
- **Migraciones:**
  - [`20261212000000_identidad_hogares.sql`](../../supabase/migrations/20261212000000_identidad_hogares.sql): esquema, alta, RLS.
  - [`20261212000100_identidad_revision.sql`](../../supabase/migrations/20261212000100_identidad_revision.sql): correcciones de la revisión (§6).
  - [`20261212000200_identidad_integridad.sql`](../../supabase/migrations/20261212000200_identidad_integridad.sql): tutela actualizable e integridad membresía ↔ persona (§7).
- **Estado:** terminada en local el 2026-12-09 (revisión §6 e integridad §7). Aplicada solo en Supabase local.
- **Fuera de alcance:**
  - **Fase 3:** los datos personales `body_*`, `wardrobe_*` y `person_dietary_shares`, y la
    salida de los datos personales de `preference_profiles.household_members`.
  - **Fase 4:** `household_id` en las tablas domésticas, la reescritura de las políticas RLS
    existentes, las FKs entre tablas existentes, las RPC y las concesiones de permisos.
  - **Fase 5:** compartir un hogar entre varias cuentas (invitaciones, altas, interfaz).

## 1. Modelo aprobado

Es el modelo de la revisión 2 del ADR-0001. El ADR no está en el repositorio, así que se
transcribe aquí tal como lo registró el responsable del proyecto el 2026-12-09.

1. `personal_subjects` es la identidad propietaria de los datos personales. No depende de
   ningún hogar.
2. `people` es la presencia de una persona dentro de un hogar.
3. Usuarios con cuenta: `auth.users → accounts → personal_subjects(kind='account')`.
4. Su presencia en cada hogar es un `people(kind='account')` vinculado a su cuenta. Una misma
   cuenta puede estar en varios hogares, con `UNIQUE(household_id, user_id)`.
5. Los dependientes sin cuenta tienen un `people(kind='dependent')` y un
   `personal_subjects(kind='dependent')` propio, en relación 1:1.
6. Las relaciones de tutela (`subject_guardians`) y las concesiones de permisos pertenecen a
   `personal_subjects`, no a `people`.
7. Las tablas de datos personales de la Fase 3 referenciarán exclusivamente `subject_id`, nunca
   `household_id` ni `people.id`.
8. `people` no tiene un `personal_subject_id` en todos sus registros: los sujetos de las cuentas
   se resuelven mediante `accounts`.

Decisiones complementarias (2026-12-09):

| Tema | Decisión |
|---|---|
| Roles de `household_users` | `owner` y `member`. Ninguno da acceso a datos personales ajenos (D3). Cada cuenta actual es `owner` de su propio hogar |
| Integrantes del JSONB | En esta fase solo se crea la identidad de las **cuentas**. Los integrantes de `household_members` pasan a `people` y `personal_subjects` en la Fase 3, junto con sus datos personales, para no tener dos fuentes de verdad |
| Tutela | Una cuenta es tutora de un **dependiente sin cuenta** (sujeto `dependent`) **del mismo hogar**. Una cuenta no puede ser representada. En esta fase solo se registra la relación; los permisos que otorgue son de la Fase 4 |

## 2. Modelo anterior (punto de partida)

- **El hogar era el usuario.** Las 9 tablas de `public` cuelgan de `auth.users` por `user_id`
  (o `id` en `accounts`), con `on delete cascade` (FR-002: eliminar la cuenta borra todo).
  **Esto no cambia en esta fase.**
- **Alta:** el trigger `on_auth_user_created` → `handle_new_auth_user()` crea `accounts` y
  `preference_profiles`. Solo el superadministrador da de alta usuarios.
- **Integrantes:** `preference_profiles.household_members` (JSONB, hasta 8). Cada uno tiene un
  `id` generado en el cliente, un nombre y datos personales. La cuenta con sesión no está ligada
  a ningún integrante.
- **Roles:** solo el rol global `accounts.role` (`user` o `superadmin`).
- **Superadministrador:** por RLS lee todas las tablas de datos de usuario, incluidos los datos de
  salud de `household_members` (FR-026).

## 3. Contradicciones y discrepancias

Se registraron antes de modificar el esquema. Las especificaciones históricas de
`specs/001-casaweb-meal-planner/` no se reescriben.

### 3.1 Entre las especificaciones existentes y las decisiones aceptadas

| # | Especificación existente | Lo que la contradice | Tratamiento |
|---|---|---|---|
| C1 | spec, *Out of Scope*: "Compartir una misma cuenta o alacena entre varios usuarios en tiempo real" | D1 y el objetivo multiusuario | La Fase 2 crea la estructura (un hogar admite varias cuentas), pero no ofrece una forma de compartir. La Fase 5 deberá enmendar la spec |
| C2 | spec RN4 y data-model: "un usuario solo ve y edita sus propios datos"; cada tabla usa `user_id` | D1 | Las tablas domésticas conservan `user_id`. El cambio a `household_id` es de la Fase 4 |
| C3 | spec FR-025/FR-026 y migración base: el superadministrador lee todo, incluida la salud de `household_members` | D3, A10 y el riesgo 7 de la Fase 0 | No se tocan las políticas existentes (Fases 3 y 4). Las tablas nuevas **no** dan lectura al superadministrador ni al `owner` |
| C4 | Constitución III: toda tabla con RLS y políticas basadas en `auth.uid()`; una prueba RLS por tabla nueva | Fase 4 = "seguridad multiusuario mediante RLS" | La constitución no es negociable: las tablas nuevas nacen con RLS, sin acceso para `anon`, con lectura de lo propio y con sus pruebas RLS. La Fase 4 diseña las políticas multiusuario |
| C5 | data-model: `preference_profiles` es uno por usuario y guarda los integrantes con datos personales | D2 | Fase 3 |
| C6 | spec, Actores: "Miembros del hogar (indirectos) comen sin entrar a la app" | Personas que también son cuentas | Compatibles: `people(kind='dependent')` cubre a los que no tienen cuenta |
| C7 | FR-002: eliminar una cuenta borra todos sus datos | Hogares con varias cuentas | Si el hogar se queda sin cuentas, se elimina. Si quedan otras, sobrevive. Qué pasa con los datos domésticos al salir de un hogar compartido se decide en las Fases 4 y 5 |
| C8 | Fase 0 §4.1: tres migraciones tienen fecha futura | Orden de migraciones | La migración nueva usa `20261212000000`, posterior a todas |

### 3.2 Dentro del modelo aprobado (interpretaciones registradas)

| # | Punto | Interpretación aplicada |
|---|---|---|
| M1 | El plan habla de "guardians"; el modelo, de `subject_guardians` | Se usa `subject_guardians` |
| M2 | `auth.users → accounts → personal_subjects` no indica qué tabla tiene la llave | `personal_subjects.account_id` (único, FK a `accounts`), con el mismo sentido que `accounts.id → auth.users`. Así, eliminar la cuenta elimina su sujeto y, en la Fase 3, sus datos personales |
| M3 | `household_users` y `people(kind='account')` guardan ambas el par (hogar, cuenta) | Se conservan las dos, porque son conceptos distintos (membresía con rol y presencia como persona). Una FK compuesta `people(household_id, user_id) → household_users` impide que existan personas con cuenta fuera de un hogar al que la cuenta pertenece |
| M4 | "Los sujetos de cuentas se resuelven mediante `accounts`" | `people(kind='account')` exige `personal_subject_id` nulo, para que no haya dos caminos hacia el mismo sujeto |
| M5 | El modelo menciona "concesiones de permisos" | No están en el alcance de la Fase 2 (solo la tutela). No se creó ninguna tabla de concesiones |
| M6 | La tutela es entre sujetos (independientes del hogar), pero exige "el mismo hogar" | Se valida **al crear o modificar** la relación y **persiste** si después cambia la membresía (§6.5) |
| M7 | El modelo no define columnas descriptivas (nombre del hogar, nombre del dependiente) | No se agregó ninguna. Los dependientes se crean en la Fase 3, que definirá sus datos |
| M8 | Al eliminarse un hogar, sus `people(kind='dependent')` se eliminan, pero sus `personal_subjects` sobreviven (son independientes del hogar) | Queda pendiente para la Fase 3: qué ocurre con el sujeto de un dependiente sin hogar ni tutor. Hoy no hay dependientes |
| M9 | No está definido cuántos `owner` puede o debe tener un hogar | No se impone ningún límite. Hoy cada hogar tiene exactamente uno. Un hogar puede quedarse sin `owner` (§6.3) |
| M10 | Al principio la tutela admitía representados con cuenta | Corregido en la revisión: el representado debe ser `dependent` (§6.1) |

## 4. Implementación

### 4.1 Esquema

| Tabla | Columnas | Reglas |
|---|---|---|
| `households` | `id`, `created_at` | Se elimina cuando se queda sin cuentas (trigger `households_drop_if_empty`) |
| `personal_subjects` | `id`, `kind` (`account`\|`dependent`), `account_id` (único → `accounts`, cascade), `created_at` | `kind = 'account'` ⇔ `account_id` no nulo |
| `household_users` | PK (`household_id`, `user_id` → `accounts`), `role` (`owner`\|`member`), `created_at` | Cascade desde el hogar y desde la cuenta. Crear la membresía crea su persona `account` (§7.2) |
| `people` | `id`, `household_id`, `kind`, `user_id`, `personal_subject_id` (único), `created_at` | `UNIQUE(household_id, user_id)`. Cuenta: `user_id` sí, sujeto no. Dependiente: sujeto sí (de tipo `dependent`, trigger), `user_id` no. FK compuesta a `household_users`. La persona de una membresía existente no se puede borrar ni desvincular (`MEMBRESIA_SIN_PERSONA`, §7.2) |
| `subject_guardians` | PK (`subject_id`, `guardian_subject_id`), `created_at` | El tutor es un sujeto `account` (`TUTOR_SIN_CUENTA`); el representado es un sujeto `dependent` (`TUTELADO_NO_DEPENDIENTE`); comparten hogar al crear la relación o al cambiar sus sujetos (`TUTELA_FUERA_DEL_HOGAR`, §7.1); nadie es su propio tutor |

Tipos nuevos: `identity_kind` (`account`, `dependent`) y `household_role` (`owner`, `member`).

### 4.2 Alta y cuentas existentes

- `provision_account_identity(account_id)` (security definer; solo la ejecuta `service_role`,
  no `anon` ni `authenticated`) crea el sujeto `account`, un hogar propio, la membresía
  `owner` y la persona `account`. Desde la revisión también repara identidades incompletas
  (§6.4).
- `handle_new_auth_user()` la llama en cada alta, además de crear `accounts` y
  `preference_profiles` como antes.
- La migración la ejecuta para todas las cuentas existentes. En local: 3 cuentas → 3 sujetos,
  3 hogares, 3 `owner` y 3 personas.

### 4.3 RLS

- RLS activado en las 5 tablas. `anon` no tiene privilegios; `authenticated` solo tiene `SELECT`.
  Las escrituras solo ocurren desde el servidor (service role) o desde las funciones de alta.
- Lectura: cada cuenta ve sus membresías, sus hogares, su persona y su sujeto. En la tutela
  solo el tutor ve la relación. La política también contempla al representado con cuenta, pero
  desde la revisión ese caso no puede darse; la política no se cambió para no tocar RLS (§6.6).
- **El `owner` no ve el sujeto ni la persona de un dependiente de su hogar, ni las tutelas
  ajenas (D3).** Tampoco el superadministrador ve identidades ajenas (C3). La tutela no da
  acceso al sujeto representado en esta fase.

### 4.4 Sin cambios

- Las 9 tablas existentes, sus políticas y las RPC.
- El código de la aplicación: ninguna pantalla lee todavía estas tablas.
- La privacidad de la IA (A10): ninguna tabla nueva llega a los prompts.

## 5. Pruebas

| Archivo | Qué comprueba |
|---|---|
| `tests/rls/identity-isolation.test.ts` (19 casos) | Para cada tabla nueva: A no lee las filas de B, el superadministrador tampoco y `anon` no lee nada. B lee lo suyo. El `owner` no lee el sujeto ni la persona de su dependiente. Nadie puede crear hogares, membresías, personas, sujetos ni tutelas, ni cambiar su rol o borrar su membresía |
| `tests/rls/identity-model.test.ts` (8 casos) | El alta crea la identidad completa; toda cuenta existente la tiene; una cuenta en varios hogares, una vez por hogar; se rechazan personas y sujetos incoherentes; las reglas de la tutela (incluido `TUTELADO_NO_DEPENDIENTE`); el tutor ve la tutela y el `owner` no; eliminar una cuenta borra su identidad y su hogar si se queda vacío |
| `tests/rls/identity-lifecycle.test.ts` (13 casos, revisión e integridad) | Salir de un hogar conserva el sujeto y la cuenta; el hogar sin su único `owner` sobrevive y el `member` no gana privilegios; la tutela persiste si el tutor deja el hogar y se puede actualizar sin cambiar sus sujetos, pero cambiar el tutor o el representado se vuelve a validar; crear una membresía crea su persona; la persona no se puede borrar ni desvincular mientras exista la membresía; salir del hogar las elimina juntas; ninguna membresía de la base queda sin persona; `provision_account_identity` es idempotente (también con varias membresías), repara un sujeto faltante, rechaza cuentas inexistentes y no la puede ejecutar `authenticated` |
| `tests/rls/identity-helpers.ts` | Preparación de hogares, miembros (la persona la crea la base) y dependientes con la service role |

**Prueba de control:** al agregar temporalmente una política que dejaba leer cualquier
`personal_subjects`, 4 pruebas fallaron; se quitó la política.

**Prueba de control (§7):** con la función de tutela anterior, la prueba de actualización falla con
`TUTELA_FUERA_DEL_HOGAR`; sin los triggers de integridad (y con esa función), fallan 10 de las 13
pruebas de `identity-lifecycle.test.ts`, porque las membresías nuevas quedan sin persona. Se
restauraron ambos y el esquema local coincide con la migración.

**Resultado** (2026-12-09, Supabase local con Docker Desktop, después de la integridad §7):

| Comando | Resultado |
|---|---|
| `npm run check` | ✅ typecheck, lint y 367 pruebas unitarias |
| `npm run test:rls` | ✅ 9 archivos, 64 pruebas (24 anteriores + 40 de identidad) |

Las tres migraciones **no se aplicaron en el proyecto remoto** (D5, T168).

## 6. Revisión del 2026-12-09: decisiones definitivas

### 6.1 Tutela: solo dependientes

- **Antes:** `subject_guardians_check()` exigía un tutor con cuenta, pero aceptaba como
  representado a un sujeto `account`. **No era intencional**: el caso de uso de la fase es una
  cuenta que tutela a un dependiente sin cuenta.
- **Ahora:** el representado debe ser `dependent` (`TUTELADO_NO_DEPENDIENTE`). La migración de
  revisión se detiene, sin borrar nada, si encuentra tutelas que ya violen la regla. En local no
  había ninguna.

### 6.2 Ciclo de vida: eliminar una cuenta ≠ salir de un hogar

| Operación | Qué se elimina | Qué se conserva |
|---|---|---|
| **Eliminar la cuenta** (`auth.users`, FR-002; superadministrador → "Eliminar usuario") | `accounts` → **su `personal_subjects`** → en la Fase 3, **todos los datos personales** que cuelguen de ese `subject_id` (`body_*`, `wardrobe_*`, `person_dietary_shares`). También todas sus membresías y sus personas `account`, sus tutelas como tutor, sus datos domésticos actuales (las 9 tablas con `user_id`) y cada hogar que se quede sin cuentas, con sus personas | Los hogares donde quedan otras cuentas. Los sujetos de los dependientes (§6.7) |
| **Salir de un hogar** (borrar una fila de `household_users`) | La membresía y la persona `account` de esa cuenta **en ese hogar**. El hogar, si se queda sin cuentas | **El sujeto personal y todos sus datos personales**, la cuenta, sus demás membresías y sus tutelas (§6.5). Sus datos domésticos actuales, que en esta fase siguen siendo de la cuenta (`user_id`) |

Eliminar una cuenta es **irreversible** y, a partir de la Fase 3, destruye sus datos personales.
Salir de un hogar nunca toca datos personales: esa es la separación entre identidad y datos
personales (D2). Hoy ninguna pantalla permite salir de un hogar; solo el servidor puede hacerlo.

### 6.3 Hogar que pierde a su único `owner`

> **Resuelto en la Fase 5 (2026-12-09):** transferencia obligatoria de propiedad; siempre hay al
> menos un owner. Ver [fase-5-comparticion.md §1](fase-5-comparticion.md). El texto siguiente es
> el estado previo.

- **Comportamiento actual:** si se elimina la cuenta del único `owner` y quedan `member`s, el
  hogar **sobrevive sin `owner`**. Lo mismo pasaría si el servidor borrara esa membresía o
  bajara su rol. Los `member` no ganan privilegios: no pueden escribir en `household_users`.
- **Hoy no puede pasar desde la app:** cada hogar tiene una sola cuenta, y solo el servidor puede
  agregar `member`s. Hay una prueba que fija este comportamiento, para que cualquier cambio sea
  consciente.
- **Debe resolverse antes de habilitar la compartición (Fase 5); no se implementa ahora:**
  1. Un hogar con `member`s debe tener **siempre al menos un `owner`**. Restricción que se
     aplicará: rechazar la salida o el cambio de rol del último `owner` mientras queden
     `member`s.
  2. **Eliminar la cuenta del último `owner`** (FR-002) no puede bloquearse indefinidamente.
     Antes de la Fase 5 hay que decidir entre: exigir que transfiera la propiedad antes de
     eliminarla; promover a un `member` de forma automática; o disolver el hogar. Esta última
     afectaría a los datos domésticos compartidos de la Fase 4.
  3. Ninguna de estas salidas puede dar acceso a datos personales (D3).

### 6.4 Provisionamiento idempotente y reparador

- **Antes:** si una cuenta tenía membresía pero le faltaba su persona, `provision_account_identity`
  no la reparaba, porque solo creaba la persona junto con un hogar nuevo.
- **Ahora:**
  1. Bloquea la fila de `accounts` (`FOR UPDATE`): dos ejecuciones simultáneas para la misma
     cuenta no crean dos hogares.
  2. Crea el sujeto `account` si falta (`ON CONFLICT (account_id) DO NOTHING`).
  3. Crea un hogar propio **solo** si la cuenta no tiene ninguna membresía.
  4. Crea la persona `account` que falte en **cada** membresía (`ON CONFLICT (household_id,
     user_id) DO NOTHING`), sin crear hogares ni membresías.
  5. Rechaza cuentas inexistentes (`CUENTA_NO_ENCONTRADA`). Solo la ejecuta `service_role`.
- La migración de revisión la vuelve a ejecutar para todas las cuentas. En local no había nada
  que reparar.
- Desde §7, la base garantiza que toda membresía tiene su persona; el paso 4 queda como red de
  seguridad idempotente y en la práctica no inserta nada.

### 6.5 Tutela y cambios de hogar

> **Resuelto en la Fase 5 (2026-12-09):** el tutor no sale (ni lo quitan) del hogar mientras
> tutele a dependientes de él. Ver [fase-5-comparticion.md §1](fase-5-comparticion.md).

- Se mantiene la regla: el hogar común se valida **al crear o modificar** la tutela.
- Si después el tutor o el dependiente dejan de compartir hogar, **la relación persiste**. Hay
  una prueba que lo fija.
- La política definitiva (conservarla, suspenderla o eliminarla) se resolverá **antes de
  habilitar la compartición en la Fase 5**, junto con los permisos de la Fase 4.

### 6.6 RLS sin cambios

- No se amplió ningún acceso. El `owner` sigue sin leer los registros `people` ni el sujeto de
  sus dependientes, y la tutela no da acceso al sujeto representado.
- Se mantiene la separación: **identidad** (estas 5 tablas), **información doméstica** (las 9
  tablas existentes, sin cambios) y **datos personales** (Fase 3, colgarán solo de `subject_id`).

### 6.7 Riesgos que quedan

1. **Hogar sin `owner`** (§6.3): posible solo desde el servidor; hay que resolverlo antes de la
   Fase 5.
2. **Sujetos de dependientes sin hogar (M8):** si se elimina un hogar, sus dependientes pierden su
   persona, pero su sujeto y su tutela sobreviven. Hay que decidirlo en la Fase 3, antes de crear
   dependientes.
3. **Tutela que persiste tras un cambio de hogar** (§6.5): política pendiente para la Fase 5.
4. **Eliminar una cuenta será destructivo para los datos personales** desde la Fase 3 (§6.2). La
   interfaz del superadministrador deberá advertirlo cuando existan esos datos.
5. **Proyecto remoto:** le faltan las migraciones `nutricion`, `recetario` y las tres de esta
   fase. Aplicarlas requiere autorización (T168). Procedimiento preparado y ensayado:
   [t168-despliegue.md](t168-despliegue.md).

## 7. Integridad (2026-12-09)

Migración [`20261212000200_identidad_integridad.sql`](../../supabase/migrations/20261212000200_identidad_integridad.sql).
No cambia RLS, el modelo ni las tablas anteriores, y no borra datos.

### 7.1 Tutela actualizable tras un cambio de hogar

- **Defecto:** `subject_guardians_check()` se ejecutaba en todo `UPDATE` y revalidaba el hogar
  común. Una tutela que había persistido tras un cambio de membresía (§6.5) ya no se podía
  actualizar, ni siquiera sin tocar sus sujetos.
- **Ahora:** si un `UPDATE` no cambia `subject_id` ni `guardian_subject_id`, no se revalida. Al
  crear la relación o al cambiar cualquiera de sus sujetos se aplican las tres reglas
  (`TUTOR_SIN_CUENTA`, `TUTELADO_NO_DEPENDIENTE`, `TUTELA_FUERA_DEL_HOGAR`).

### 7.2 Toda membresía tiene su persona

- **Defecto:** la FK compuesta impedía personas `account` sin membresía, pero no al revés. Se
  podía crear una membresía sin persona, o borrar o desvincular la persona y dejar la membresía.
- **Ahora:**
  1. **Crear una membresía crea su persona** (`household_users_ensure_person`, `ON CONFLICT DO
     NOTHING`). Así basta una sola operación para agregar a alguien a un hogar, y el
     provisionamiento sigue siendo idempotente.
  2. **La persona no se puede borrar ni desvincular** (cambiarla a otro tipo, hogar o cuenta)
     mientras su membresía exista: `MEMBRESIA_SIN_PERSONA`. Es un *constraint trigger*
     diferido: se comprueba al final de la transacción. Por eso salir del hogar, eliminar la
     cuenta o eliminar el hogar, que borran la membresía y la persona en cascada, siguen
     funcionando.
  3. La migración repara antes las membresías sin persona que hubiera (solo inserta) y se
     detiene si alguna sigue incompleta. En local no había ninguna.
- No toca la relación `accounts` ↔ `personal_subjects`: un sujeto faltante lo sigue reparando
  `provision_account_identity`.
