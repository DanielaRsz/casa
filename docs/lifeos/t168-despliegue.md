# T168 — Despliegue remoto: procedimiento preparado

- **Preparado:** 2026-12-09; **actualizado y ensayado de nuevo el 2026-12-10** con las diez
  migraciones pendientes (Fases 0 a 5).
- **Estado (2026-12-10): base de datos ✅ ejecutada** por el responsable del proyecto: caso A;
  respaldo, `repair` de las 3 aplicadas, `db push --include-all` de las 10 sin errores y
  `verify.sql` con todas las filas en `ok` y los conteos iguales al preflight (1 cuenta, 34
  alacena, 33 precios, 3 menús, 135 platillos, 30 compras, 1 receta, 4 uso de IA; 1 dependiente
  migrado con su tutor). Resultados y respaldo fuera del repositorio, en
  `%USERPROFILE%\respaldos-casa\t168\`. **Falta el despliegue de la app (§7).**
- **Alcance:** aplicar en el Supabase remoto las diez migraciones pendientes y desplegar la
  aplicación en Vercel Hobby (T168 de `specs/001-casaweb-meal-planner/tasks.md`). No cambia
  el alcance funcional de ninguna fase.
- **Scripts** (en `scripts/t168/`):

| Script | Qué hace | ¿Modifica la base? |
|---|---|---|
| `preflight.sql` | Estado real del remoto: historial de la CLI, efectos de cada migración, función de alta, conteos y compatibilidad de los datos con las restricciones nuevas | No (transacción de solo lectura con `ROLLBACK`) |
| `verify.sql` | Verificaciones posteriores (§6), una fila por comprobación con su valor esperado y `ok` | No (solo lectura con `ROLLBACK`) |
| `rollback_identidad.sql` | Reversión de emergencia de las tres migraciones de identidad (§5.3). Solo sirve si el `push` se detuvo antes de `20261213`: con las Fases 3 a 5 aplicadas se niega y la recuperación es el respaldo (§5.4) | **Sí**. Solo con autorización |

> El texto original de T168 dice `npx supabase db push` y `supabase/config.toml`. Ya no basta
> así: el remoto no tiene un historial de la CLI coherente (§3), y la configuración local está
> en `supabase/config.jsonc`, que **no** se sube al remoto (§7).

## 1. Ensayos realizados (2026-12-09, base desechable)

Se hicieron en un proyecto Supabase aparte (`project_id` `casa-t168`, puertos 563xx, en una
carpeta temporal), con la misma CLI (3.5.0) y la misma imagen de Postgres (17.12) que el
entorno local. El entorno local (`supabase_*_casa`) no se tocó: sigue con sus 8 versiones y sus
datos.

| # | Ensayo | Resultado |
|---|---|---|
| 1 | Las 8 migraciones desde cero (`supabase start`) | ✅ Se aplican en orden y sin errores. `verify.sql`: todo en `ok` salvo dependientes huérfanos que dejan las pruebas (ver riesgo R6). `npm run test:rls`: 9 archivos, 64 pruebas ✅ |
| 2 | Simulación del remoto: solo 20261204, 20261209 y 20261210 aplicadas, **sin tabla de historial**, con datos (3 cuentas, una superadmin, perfiles con integrantes y padecimientos, alacena, precios, 3 menús de 45 platillos, compras, recetas, uso de IA) | `preflight.sql` reconoce el estado correctamente |
| 3 | Respaldo con `supabase db dump` (roles, esquema y datos) | ✅ Incluye `auth.users`, `auth.identities` y las 9 tablas |
| 4 | `db push --dry-run` sin reparar el historial | Intentaría aplicar **las 8**, incluida la base (fallaría en `create type`). Por eso hay que reparar primero |
| 5 | `migration repair --status applied` de las 3 aplicadas y `db push --dry-run` | ❌ `DbPushMissingRemoteError`: *Found local migration files to be inserted before the last migration on remote database* (20261208 < 20261210) |
| 6 | `db push --include-all` | ✅ Aplica exactamente las 5 pendientes, en el orden de §2. `verify.sql`: 34/34 en `ok`; los conteos de las 9 tablas son iguales a los del preflight. `npm run test:rls` sobre esa base: 64/64 ✅ |
| 7 | Migración que falla a la mitad | ✅ Cada **archivo** es atómico: no queda nada de él ni en el historial |
| 8 | Un archivo bueno seguido de uno que falla, en el mismo `push` | ⚠️ El bueno **queda aplicado y registrado**. La atomicidad es por archivo, no por `push` |
| 9 | `rollback_identidad.sql` con dependientes presentes | ✅ Se niega y no cambia nada |
| 10 | `rollback_identidad.sql` | ✅ Tras corregir un error que encontró el ensayo (orden de `drop policy`): elimina la identidad, conserva los datos, el alta de usuarios sigue funcionando y el historial queda en 5 versiones. Un `db push` posterior (ya sin `--include-all`) la vuelve a crear para todas las cuentas: 34/34 en `ok` |
| 11 | Restaurar el respaldo en una base Supabase vacía | ✅ Los datos quedan idénticos (preflight igual), **pero se pierde el trigger `on_auth_user_created`** (vive en el esquema `auth`, que `db dump` no exporta). Con el paso de §5.4 queda idéntico |
| 12 | `npm run check` y `npm run build` | ✅ typecheck, lint, 367 pruebas unitarias; compila |

### 1.1 Nuevo ensayo con las diez migraciones (2026-12-10)

Misma base desechable (`casa-t168`, puertos 563xx), recreada desde cero; el entorno local no se
tocó. Simulación del remoto: solo 20261204, 20261209 y 20261210, **sin tabla de historial**, con 3
cuentas (una superadmin), un perfil con 4 integrantes en el JSONB (uno sin nombre y otro con
valores fuera de rango), un perfil anterior a los integrantes (solo padecimientos), alacena,
precios, un menú activo de 45 platillos con sobras y cocinados, uno histórico, compras, recetas
(una ligada a un platillo) y uso de IA.

| # | Ensayo | Resultado |
|---|---|---|
| 13 | `preflight.sql` (ampliado) | ✅ Caso A de §3; reconoce como pendientes las Fases 3 a 5 y anticipa 2 perfiles por migrar y 2 dependientes |
| 14 | Respaldo (§5.1), `repair` de las 3 aplicadas y `db push --include-all --dry-run` | ✅ Lista exactamente las 10 de §2, en orden |
| 15 | `db push --include-all` | ✅ Aplica las 10 sin errores |
| 16 | `verify.sql` (ampliado, sección 10) | ✅ Todas las filas con `ok` en `t`; las 9 tablas con los mismos conteos que el preflight; 2 dependientes (= preflight), con su tutor; el integrante sin nombre se descarta y los valores fuera de rango se normalizan; el perfil sin integrantes pasa a «Persona 1» con sus padecimientos; ningún dato doméstico sin `household_id` |
| 17 | `npm run test:rls` sobre esa base | ✅ 13 archivos, 108 pruebas |
| 18 | `rollback_identidad.sql` con las Fases 3 a 5 aplicadas | ✅ Se niega con un mensaje explícito (guardia nueva) y no cambia nada |

## 2. Orden definitivo de las migraciones pendientes

| Orden | Versión | Contenido | ¿Idempotente? |
|---|---|---|---|
| 1 | `20261208000000_nutricion` | `menu_dishes.nutrition` y `create_menu` que la guarda | Sí (`if not exists`, `create or replace`) |
| 2 | `20261211000000_recetario` | `saved_recipes`: `nutrition`, `tips`, `meal`, `origin` | Sí |
| 3 | `20261212000000_identidad_hogares` | 5 tablas, alta e identidad de las cuentas existentes, RLS | **No** (`create type`/`create table`) |
| 4 | `20261212000100_identidad_revision` | Tutela solo de dependientes; provisionamiento reparador | Sí |
| 5 | `20261212000200_identidad_integridad` | Tutela actualizable; toda membresía tiene su persona | No (`create trigger`) |
| 6 | `20261213000000_datos_personales` | Fase 3: `body_profiles`, `person_dietary_shares`; **migra los integrantes y padecimientos del JSONB** a sujetos y vacía esas columnas | No (`create table`) |
| 7 | `20261214000000_hogar_compartido` | Fase 4: `household_id` en las 7 tablas domésticas (relleno con el hogar del autor), RLS y RPC por hogar | No |
| 8 | `20261215000000_comparticion` | Fase 5: siempre un owner, transferencia, invitaciones, membresías y hogar activo | No |
| 9 | `20261215000100_tutela_compartida` | Fase 5: nombre del hogar, tutela al salir, cotutela | No |
| 10 | `20261216000000_dependiente_sin_tutor` | Decisión del 2026-12-10: un dependiente sin ningún tutor se elimina con sus datos | Sí (`create or replace`) |

- Es el orden cronológico y el que usa `db push --include-all`. No hay dependencias cruzadas:
  1 y 2 no tocan nada de las ya aplicadas (20261209 y 20261210 no cambian `create_menu` ni
  `saved_recipes`), 3 a 5 solo dependen de `accounts` y `auth.users` de la base, y 6 a 10 dependen
  de las anteriores en ese orden.
- **Se necesita `--include-all` una sola vez**, porque 20261208 es anterior a 20261210, que ya
  está aplicada. Después, el historial remoto y el local coinciden (13 versiones) y no vuelve a
  hacer falta.
- **No se renombran migraciones**: el entorno local ya las registró con estas versiones.

## 3. Historial remoto y cómo reconciliarlo

**Lo que se sabe (sin consultar el remoto):**
- Las migraciones se aplicaron a mano en el SQL Editor (README y Fase 0 §4.1). El SQL Editor no
  escribe en `supabase_migrations.schema_migrations`.
- Este equipo nunca enlazó el proyecto (no existe `supabase/.temp/project-ref`), así que la CLI
  nunca hizo `db push` al remoto desde aquí.
- El 2026-12-09 se verificó (solo lectura) que faltan `nutricion` y `recetario`; por los
  efectos, están aplicadas 20261204, 20261209 y 20261210.

**Lo que no se sabe:** si existe la tabla de historial y qué contiene. Lo más probable es que
**no exista**. Solo se confirma con el paso 1 de §4, que lee el remoto y por eso forma parte de
la ejecución autorizada.

**Procedimiento según lo que muestre el preflight:**

| Caso | Historial | Efectos (preflight) | Qué hacer |
|---|---|---|---|
| **A (esperado)** | No existe o está vacío | 20261204, 09 y 10 presentes; 08, 11 e identidad ausentes | `migration repair --status applied 20261204000000 20261209000000 20261210000000` y luego `db push --include-all` |
| **B** | Ya tiene exactamente 20261204, 09 y 10 | Igual que A | Sin `repair`; directo a `db push --include-all` |
| **C** | Ya incluye 20261208 o 20261211 | — | Detenerse y revisar: contradice la verificación del 2026-12-09 |
| **D** | Cualquiera | `nutricion` o `recetario` aplicadas **en parte** (alguna columna sí, otra no) | Se pueden aplicar de nuevo, porque son idempotentes, siempre que las filas de compatibilidad (sección 10 del preflight) den 0. Si no dan 0, detenerse |
| **E** | Cualquiera | Hay algún objeto de identidad, o `handle_new_auth_user = versión base` es `false` | Detenerse: alguien cambió el esquema a mano |

`repair` solo escribe en la tabla de historial (la crea si no existe); no ejecuta migraciones.
Marcar como aplicada una versión que no lo está haría que nunca se aplicara: por eso solo se
reparan las tres que el preflight demuestra por sus efectos.

## 4. Procedimiento de ejecución (cuando se autorice)

**Preparación (sin tocar el remoto):**
- Ventana sin uso de la app (son segundos de bloqueos breves, pero `ALTER TABLE` bloquea la tabla).
- Cadena de conexión del **session pooler** (Project Settings → Database → Connect →
  *Session pooler*, puerto 5432, usuario `postgres.<ref>`). La conexión directa es solo IPv6 en
  la capa gratuita. Se guarda solo en la sesión de la terminal, nunca en un archivo:
  `export SUPABASE_DB_URL='postgresql://postgres.<ref>:<contraseña>@<host-del-pooler>:5432/postgres'`
- Para `psql` se puede usar el contenedor local, que ya lo trae:
  `PSQL="docker exec -i supabase_db_casa psql $SUPABASE_DB_URL -X -v ON_ERROR_STOP=1 -P pager=off"`.
  También se pueden pegar los `.sql` en el SQL Editor.
- Carpeta de respaldo **fuera del repositorio** (contiene contraseñas cifradas de Auth y datos de
  salud): por ejemplo `~/respaldos-casa/AAAAMMDD/`.

**Pasos** (`N="npx supabase"`; todas las órdenes de la CLI llevan `--remote="$SUPABASE_DB_URL"`,
porque en la CLI 3.5 **el destino por omisión es la base local**):

1. **Diagnóstico (solo lectura):** desde una terminal propia,
   `powershell -ExecutionPolicy Bypass -File scripts\t168\preflight-remoto.ps1 -PoolerHost <host-del-pooler>`.
   Comprueba host, puerto y usuario; `psql -W` pide la contraseña en la terminal (no se
   guarda); ejecuta `preflight-sesion.sql`, que deja la sesión en solo lectura, lee el historial
   y el preflight en transacciones `READ ONLY` con `ROLLBACK`; el resultado queda en
   `%USERPROFILE%\respaldos-casa\t168\`. Decidir el caso de §3. Si es C, D con incompatibilidades, o E: **detenerse**.
2. **Respaldo** (§5.1). Comprobar que los tres archivos existen y que `data.sql` tiene `COPY`
   de `auth.users` y de las 9 tablas.
3. `$N migration list --remote="$SUPABASE_DB_URL"`: debe coincidir con el preflight.
4. **Solo en el caso A:** `$N migration repair --remote="$SUPABASE_DB_URL" --status applied 20261204000000 20261209000000 20261210000000`
5. `$N db push --remote="$SUPABASE_DB_URL" --include-all --dry-run`: debe listar **exactamente**
   las diez de §2, en ese orden. Si lista otra cosa, detenerse.
6. `$N db push --remote="$SUPABASE_DB_URL" --include-all --yes`
7. **Verificación:** `$PSQL < scripts/t168/verify.sql > respaldo/verify.txt`. Todas las filas
   con `ok` deben ser `t`, los conteos de la sección 09 deben ser iguales a los del preflight y
   los dependientes de la sección 10, iguales a «dependientes que creará la Fase 3».
8. Despliegue de la aplicación (§7) y pruebas de humo.

## 5. Respaldo y recuperación

### 5.1 Respaldo (paso 2)

```bash
$N db dump --remote="$SUPABASE_DB_URL" --role-only -f respaldo/roles.sql
$N db dump --remote="$SUPABASE_DB_URL" -f respaldo/schema.sql
$N db dump --remote="$SUPABASE_DB_URL" --data-only --use-copy \
  -x "storage.buckets_vectors" -x "storage.vectors_*" -x "storage.vector_indexes" \
  -f respaldo/data.sql
```

- Las exclusiones `-x` son necesarias: sin ellas la restauración falla con
  `permission denied for table buckets_vectors` (comprobado en el ensayo).
- La salida de `preflight.sql` se guarda junto al respaldo: sirve para comparar después.
- No hay que confiar en los respaldos automáticos del plan gratuito: este respaldo lógico es el
  que vale. Si el panel (Database → Backups) ofrece uno, es un respaldo adicional.

### 5.2 Si una migración falla durante el `push`

- Ese archivo se revierte completo y no queda en el historial; **los anteriores quedan
  aplicados** (ensayos 7 y 8). No hay estado a medias dentro de un archivo.
- **No desplegar la app nueva** hasta que estén las diez y `verify.sql` salga bien: el código
  actual usa las RPC y columnas de las Fases 3 a 5 (§7).
- Qué hacer: no repetir a ciegas. Guardar el error, ejecutar `preflight.sql` y `verify.sql` para
  ver dónde quedó y corregir la causa. Volver a ejecutar `db push` retoma desde el archivo que
  falló (si ya no quedan versiones anteriores a la última aplicada, sin `--include-all`).
- Nunca usar `repair` para marcar como aplicada una migración que falló.

### 5.3 Si la identidad causa problemas después de aplicarse

> Solo aplica si el `push` se detuvo **antes** de `20261213`. Con las Fases 3 a 5 aplicadas, el
> script se niega (ensayo 18) y la recuperación es el respaldo (§5.4).

Por ejemplo, si falla el alta o la eliminación de usuarios desde el panel:

```bash
$PSQL < scripts/t168/rollback_identidad.sql
```

- Deja la base como estaba después de `recetario`: restaura `handle_new_auth_user()` original,
  elimina las 5 tablas, sus funciones y tipos, y quita las tres versiones del historial. Todo en
  una transacción.
- **No pierde información**: hoy todo lo que hay en esas tablas se deriva de `accounts`. Si ya
  hubiera dependientes, tutelas o hogares compartidos, el script se niega.
- Para aplicarla de nuevo, basta con `db push` (sin `--include-all`).
- `nutricion` y `recetario` **no se revierten**: solo agregan columnas que admiten nulos o tienen
  un valor por omisión, y la app ya escribe en ellas. Quitar `menu_dishes.nutrition` sin
  restaurar también el `create_menu` anterior rompería la creación de menús. Si fallan, se
  corrige hacia adelante.

### 5.4 Pérdida o corrupción de datos (último recurso)

Restaurar el respaldo en un **proyecto Supabase nuevo**, sin tocar el original, que se conserva
para revisarlo:

```bash
# Con el respaldo copiado a un contenedor que tenga psql (o con psql local):
psql "$NUEVO_DB_URL" -X --single-transaction -v ON_ERROR_STOP=1 \
  -f roles.sql -f schema.sql -c "SET session_replication_role = replica" -f data.sql
# db dump no exporta los objetos del esquema auth: hay que recrear el trigger de alta.
psql "$NUEVO_DB_URL" -c "create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_auth_user();"
```

- Después: `preflight.sql` en el proyecto nuevo debe dar lo mismo que el preflight guardado; en
  Auth, desactivar «Allow new users to sign up»; cambiar las variables de entorno de la app a ese
  proyecto. Las sesiones abiertas se pierden (otro JWT secret); las contraseñas se conservan.
- Restaurar **sobre** el proyecto original exige borrar antes su esquema `public`: es
  destructivo y solo se haría con una decisión explícita.

## 6. Verificaciones posteriores (`verify.sql`)

| Sección | Comprobación | Esperado |
|---|---|---|
| Historial | Versiones registradas | Las 13, de 20261204000000 a 20261216000000 |
| Esquema | Columnas y checks nuevos, `create_menu` con nutrición, 5 tablas, alta que provisiona, versión de revisión e integridad de las funciones, 5 triggers, trigger diferido | Todo presente |
| Personas | Personas `account` = membresías | Igual |
| **Integridad membresía ↔ persona** | Membresías sin persona; personas sin membresía; personas `account` con sujeto directo; personas `dependent` con sujeto que no es `dependent` | 0 en todas |
| Tutelas | Tutor sin cuenta; representado que no es dependiente | 0 |
| RLS | 5 tablas con RLS; 7 políticas (con las de tutela de la Fase 3), solo `SELECT`; `anon` sin privilegios; `authenticated` solo `SELECT`; nadie más que `service_role` ejecuta `provision_account_identity` | Sí |
| Datos | Conteos de `auth.users` y las 9 tablas | Iguales al preflight; `saved_recipes.origin = 'menu'` en todas las existentes |
| Fases 3 a 5 (sección 10) | 4 tablas nuevas con RLS y sin privilegios de `anon`; `anon` no ejecuta las RPC; trigger del último owner diferido; regla del dependiente sin tutor; ningún dato doméstico sin `household_id`; ningún hogar con cuentas sin owner; ningún dependiente sin tutor; el JSONB de integrantes vacío | Sí / 0; dependientes = preflight |
| Informativas (sin `ok`) | Cuentas sin sujeto; sujetos `account` frente a cuentas; hogares sin membresías; dependientes; dependientes sin persona (M8); hogares; hogares con varias cuentas; hogares sin `owner`; cuentas sin membresía; membresías `owner` y `member`; personas `dependent`; tutelas | Solo se registran |

Solo se exige lo que la base hace cumplir (FK, checks y triggers). No se exigen:
- **Supuestos del provisionamiento**, que la base no garantiza: que toda cuenta tenga su sujeto
  `account` (un sujeto faltante lo repara `provision_account_identity`, fase-2-identidad.md §7.2)
  y que no haya hogares sin membresías (el trigger de FR-002 solo actúa al borrar una membresía).
  Justo después de migrar deberían dar 0 y «N de N», porque la migración provisiona todas las
  cuentas; si no, revisar antes de seguir.
- **Decisiones aplazadas**: un hogar por cuenta, que toda membresía sea `owner`, que todo hogar
  tenga `owner` (§6.3, antes de la Fase 5), que toda cuenta tenga membresía (§6.2), que tutor y
  representado compartan hogar después de crear la tutela (§6.5) y que todo sujeto dependiente
  tenga persona (M8, §6.7, Fase 3).

## 7. Despliegue de la aplicación

**Dependencias respecto de las migraciones:**
- **El orden es obligatorio: migraciones → verificación → app.** Desde las Fases 3 a 5 el código
  usa `list_household_members`, `my_households`, `current_household_id()`, `household_id` y las
  RPC de compartición: contra un remoto sin las diez migraciones, el perfil, el menú y la pantalla
  Hogar fallan. (Lo que se dijo el 2026-12-09, «funciona con o sin las migraciones», ya no vale.)
- Con la identidad aplicada, **crear usuario** y **eliminar usuario** del panel de
  superadministrador pasan por los triggers nuevos (alta → sujeto, hogar, membresía y persona;
  baja → cascada y eliminación del hogar vacío). Están cubiertos por las pruebas RLS, pero son
  la prueba de humo obligatoria después del despliegue.

**Pasos de T168 del lado de la app:**
1. **Repositorio:** desde el 2026-12-10 tiene un commit inicial local, pero sigue sin remoto. La integración de Vercel con Git necesita un
   repositorio en GitHub (decisión pendiente, ver el informe). La alternativa es desplegar con
   la CLI de Vercel desde este equipo.
2. **Variables de entorno en Vercel (Production):** `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (sensible),
   `GEMINI_API_KEY` (sensible), `GEMINI_MODEL`. Las secretas sin `NEXT_PUBLIC_`.
3. **Auth en el panel de Supabase** (URL Configuration): *Site URL* = la URL de Vercel y
   agregarla a *Redirect URLs*. Comprobar que «Allow new users to sign up» siga desactivado.
   **No usar `supabase config push`**: subiría la configuración local (`site_url` =
   `localhost`, etc.) y podría sobrescribir la del remoto. La app no envía correos con enlaces
   (las cuentas las crea el superadministrador con contraseña), así que el impacto es bajo.
4. **Superadministrador:** el remoto ya tiene cuentas; si el preflight muestra al menos un
   `superadmin`, no hay que crear otro.
5. **Pruebas de humo** (con una cuenta de prueba, que se borra al final): iniciar sesión; ver el
   menú; generar un menú (los platillos guardan `nutrition`); guardar una receta; crear un
   usuario desde el panel y comprobar con `verify.sql` que tiene su identidad; eliminarlo y
   comprobar que se borró su hogar. Después sigue T169 (iPhone real).

## 8. Riesgos y notas

- **R1 — Historial no verificado:** el caso de §3 se decide con el preflight; los casos C, D con
  incompatibilidades y E detienen el despliegue.
- **R2 — Atomicidad por archivo:** un fallo deja aplicadas las migraciones anteriores (§5.2). Es
  aceptable porque todos los estados intermedios son compatibles con la app.
- **R3 — El respaldo contiene datos sensibles:** contraseñas cifradas de Auth y datos de salud.
  Debe quedar fuera del repositorio y de carpetas sincronizadas sin cifrar, y borrarse cuando ya
  no haga falta.
- **R4 — La restauración pierde el trigger de `auth.users`** si no se sigue §5.4.
- **R5 — Versiones con fecha futura (C8 de la Fase 2):** `supabase migration new` genera la
  fecha de hoy, anterior a la última versión del repositorio (hoy **20261216000000**). Hasta que
  el calendario pase esa fecha, la siguiente migración debe nombrarse a mano con una versión
  posterior; si no, volvería a requerir `--include-all` y se ordenaría antes que las demás.
- **R6 — Resuelto (Fase 3 y 2026-12-10):** los dependientes sin persona y sin tutor se eliminan
  desde la Fase 3, y desde `20261216000000` también los que se quedan sin tutor. En el entorno
  local quedan 0.

## 9. Segunda actualización del remoto y publicación (2026-12-16)

Autorizada por el responsable el 2026-12-16. Lleva al remoto las 3 migraciones nuevas y publica
la app por primera vez.

**Base de datos.** El historial remoto ya está sincronizado (13 versiones), así que no hace falta
`repair` ni `--include-all`. Todo está en `scripts/t168/actualizar-remoto.ps1`, que se ejecuta desde
una terminal propia (la contraseña la escribe el responsable):
1. Respaldo completo en `%USERPROFILE%\respaldos-casa\actualizacion-<fecha>\`, comprobando que
   `data.sql` incluye `auth.users`.
2. `db push --dry-run`: se detiene si no lista exactamente `20261217000000`, `20261218000000` y
   `20261218000100`.
3. Confirmación escrita (`APLICAR`) y `db push`.
4. Verificación de solo lectura: historial, columnas nuevas, `body_measurements` con un primer
   registro por cada perfil con peso, `wardrobe_items`, bucket `wardrobe` privado y RLS activa.
   Las consultas se probaron contra la base local (todas en `t`).

**App (después de la verificación).**
1. Repositorio privado en GitHub (desde la web; `gh` no está instalado), `git remote add origin`
   y `git push -u origin main`.
2. Vercel → *Add New Project* → importar el repositorio. Variables de *Production*:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, con los valores del remoto
   (los de `.env.local`, no los de `.env.development.local`).
3. Supabase → Authentication → URL Configuration: *Site URL* = la URL de Vercel; *Redirect URLs*:
   agregar `https://<url-de-vercel>/auth/confirmar`. **Sigue sin usarse `supabase config push`.**
4. Registro público (D9): en Authentication → Sign In / Providers activar «Allow new users to sign
   up» solo cuando se quiera abrir; recomendado con «Confirm email» y SMTP propio.
5. Pruebas de humo de §7 y, además: ajustar calorías y guardar; registrar un peso en `/cuerpo`;
   dar de alta una prenda con foto en `/ropa` (sube al bucket privado y se ve con URL firmada).
