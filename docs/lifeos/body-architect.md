# LIFE OS — Body Architect, nivel 1 (MVP)

- **Fecha:** 2026-12-10 · **Estado:** construido y aplicado **solo en local** (Docker). Nada remoto (D5).
- **Decisión:** D8 ([plan.md](plan.md), «Fase 5 en adelante»): se aceptan todas las opciones
  «Recomendado» de [propuesta-body-architect.md §4](propuesta-body-architect.md).
- **Migración:** [`20261218000000_body_architect.sql`](../../supabase/migrations/20261218000000_body_architect.sql)
  (aditiva: una tabla nueva, columnas nuevas y funciones; no cambia ni borra datos existentes).

## 1. Qué hace

Ruta **`/cuerpo`** (enlace «Historial de peso y meta» en cada `MemberCard` de `/perfil`, ya guardado;
`/cuerpo?sujeto=<uuid>` abre a un integrante concreto):

- **Selector de integrante:** la propia cuenta y los dependientes que tutela en el hogar activo
  (lo que devuelve `list_household_members`). La cuenta aparece siempre, como «Tú», aunque haya
  desmarcado «Soy yo», para no perder el acceso a su historial.
- **Registrar peso** con fecha (hoy por omisión, nunca futura) y nota opcional (≤ 140). Un registro
  por día: registrar otra vez esa fecha lo reemplaza.
- **Tarjeta de progreso:** inicial → actual → meta, % del camino, kg que faltan, media móvil de 7
  días y su cambio en 7 y 30 días; días que faltan a la fecha límite si la persona eligió una.
- **Gráfica** en SVG propio (sin librerías): registros (puntos), media de 7 días (línea), meta
  (línea punteada); eje x en tiempo real; al pasar el dedo/ratón muestra fecha, peso y media. La
  tabla «Historial» es su vista accesible (con botón para borrar cada registro).
- **Meta de peso** (solo adultos): kg + fecha límite opcional; aviso si deja el IMC en bajo peso.
- **Menores de 18:** registran peso y ven la tendencia, pero sin meta ni fechas; aviso pediátrico.
- Sin IA, sin fotos, solo kg.

## 2. Decisiones concretas

| Tema | Decisión |
|---|---|
| Fuente de verdad del peso (P2 a) | El **último registro por fecha** del historial. Cada RPC que escribe el historial llama a `body_sync_weight`, que copia ese peso a `body_profiles.weight_kg` (si la ficha existe). Borrar el último registro devuelve el peso vigente al anterior; si se borran todos, `weight_kg` queda como estaba. |
| Perfil vs. historial | Lo más simple y seguro: el campo Peso del Perfil se conserva. Si al guardar el Perfil el peso **difiere** del vigente, `apply_household_members` lo registra en el historial **con la fecha de hoy** (reemplaza el registro de hoy si había). Como no se aceptan fechas futuras, hoy es siempre el último registro y ambas fuentes coinciden. Mismo peso → no se registra nada. |
| Perfil abierto con un peso viejo | Resuelto el 2026-12-16: el formulario de Perfil envía qué integrantes no tuvieron cambios en el peso (`keepWeightIds`) y `updateProfile` usa para ellos el peso vigente de la base, así que guardar un `/perfil` abierto desde antes no registra un peso viejo como el de hoy. Solo se registra un peso nuevo si se editó el campo Peso. |
| Meta (P3 a) | Columnas en `body_profiles`: `goal_weight_kg`, `goal_start_weight_kg`, `goal_start_on`, `goal_target_on` (opcional, elegida por la persona; **no** es una estimación). CHECK: o todas nulas o meta+inicio completos, y `goal_target_on > goal_start_on`. |
| Punto de partida | Al fijar la meta por primera vez: el peso vigente y hoy. Cambiar la meta o la fecha **conserva** el punto de partida; para reiniciarlo se quita la meta y se fija de nuevo. |
| Progreso | Se mide con la **media móvil de 7 días** (no con el último dato), limitado a 0–100 %; sirve para bajar y para subir. |
| Menores (P7 a) | `set_body_goal` exige edad ≥ 18 registrada (`META_SOLO_ADULTOS`); si al guardar el Perfil la edad pasa a < 18, `apply_household_members` borra su meta. |
| «Soy yo» desmarcado (P6) | Igual que antes, se borra la ficha (`body_profiles`, incluida la meta) y los datos de alimentación de la cuenta; **el historial se conserva**. Se puede seguir registrando peso (sin ficha no hay meta: `FICHA_NO_ENCONTRADA`). |
| Quitar dependiente (P6) | Sin otro tutor se borra su sujeto y, en cascada, su historial. `MemberCard` avisa debajo de «Quitar a…»: «Al guardar, se borran sus datos y su historial de peso, salvo que otra cuenta también lo tutele.» (y el texto equivalente para la propia persona). |
| Datos existentes | La migración copia el `weight_kg` vigente de cada ficha como primer registro del historial (fecha = última edición de la ficha, `created_by` nulo). |
| Ruta (P4 a) | `/cuerpo` con selector; vuelve a `/perfil`. No se agregó pestaña a la barra inferior (sigue en 4 + botón). |

## 3. Esquema

**`body_measurements`**: `id`, `subject_id` → `personal_subjects` (*on delete cascade*),
`measured_on date` (≥ 2000-01-01), `weight_kg numeric(4,1)` (10–300), `note` (1–140 o nulo),
`created_by` → `accounts` (*on delete set null*; muestra qué tutor registró), `created_at`,
`updated_at`; único `(subject_id, measured_on)`.

**RLS:** solo `select` para `authenticated` con `can_access_subject(subject_id)`; `anon` sin
privilegios; sin `insert/update/delete` directos. El superadministrador no lee (no tiene sujeto
accesible) y el panel admin no consulta ninguna tabla `body_*`.

**Funciones** (todas `security definer`, `search_path = ''`):

| Función | Quién | Qué |
|---|---|---|
| `log_body_weight(subject, fecha, kg, nota)` → uuid | `authenticated` | Valida acceso (`SUJETO_AJENO`), fecha (`FECHA_INVALIDA`: futura según la Ciudad de México o < 2000), peso (`PESO_INVALIDO`), nota (`NOTA_INVALIDA`); *upsert* por día; sincroniza el peso. |
| `delete_body_measurement(id)` | `authenticated` | `REGISTRO_NO_ENCONTRADO` si no existe o no hay acceso; borra y sincroniza. |
| `set_body_goal(subject, kg \| null, fecha_límite)` | `authenticated` | `null` quita la meta. Exige ficha (`FICHA_NO_ENCONTRADA`), adulto (`META_SOLO_ADULTOS`), peso vigente (`SIN_PESO`) y fecha límite futura. |
| `body_today()`, `body_sync_weight(subject)` | internas | «Hoy» de la Ciudad de México; copiar el último registro a la ficha. |
| `apply_household_members` | interna | Redefinida **a partir de** `20261217000000_ajuste_calorias.sql`; solo se agregan el registro del peso nuevo y el borrado de la meta en menores. |

## 4. Código

- `src/modules/body/progress.ts` — cálculos puros: media móvil, cambio de tendencia, progreso,
  `canHaveGoal`, aviso de IMC, geometría de la gráfica.
- `src/modules/body/schemas.ts` — zod (`logWeightSchema(today)`, `bodyGoalSchema(today)`,
  `DeleteMeasurementSchema`) y mensajes de los errores de las RPC.
- `src/modules/body/queries.ts` — `getBodySubjects`, `getBodyData` (RLS).
- `src/modules/body/actions.ts` — `logWeight`, `deleteMeasurement`, `setBodyGoal` (revalidan
  `/cuerpo`, `/perfil` y `/`, porque el peso cambia metas y porciones).
- `src/modules/body/components/` — `BodyArchitect`, `LogWeightForm`, `GoalForm`, `ProgressCard`,
  `WeightChart`, `MeasurementHistory`, `ui.ts`.
- `src/app/(app)/cuerpo/page.tsx` — página.
- `src/modules/household/components/MemberCard.tsx` — enlace a `/cuerpo` y aviso al quitar.

## 5. Pruebas

- `tests/unit/body-architect.test.ts` (14): media móvil, cambio 7/30 días, progreso (bajar,
  subir, límites, sin meta), edad mínima, aviso de IMC, geometría de la gráfica y validación zod.
- `tests/rls/body-architect.test.ts` (11): el Perfil registra el peso nuevo hoy (y no duplica);
  el último registro es el vigente (registrar en el pasado no lo cambia; borrar el último vuelve
  al anterior); validaciones; meta solo adultos, punto de partida conservado y reiniciado; meta
  borrada al pasar a menor; otra cuenta, miembro del hogar, superadmin y anon no leen ni escriben;
  el owner no toca a un dependiente que no tutela; sin escritura directa; desmarcar «Soy yo»
  conserva el historial; quitar a un dependiente lo borra en cascada.

## 6. Pendiente (niveles 2 y 3)

- **Nivel 2:** medidas corporales como columnas fijas en `body_measurements` (cintura, cadera,
  pecho, brazo, muslo, % grasa; P5 a); estimación de fecha de meta (regresión con ≥ 3 registros en
  ≥ 14 días, o teórica por kcal/7700) con rango y sin consejo médico — nunca en menores; aviso
  «Tus metas cambiaron» tras registrar; cintura/altura; exportar CSV del propio sujeto o tutelado;
  `birth_date` opcional en lugar de `age` (P8).
- **Nivel 3:** `body_workouts` (registro simple de sesiones, P10 a); actividad sugerida;
  «proteína faltante» en `DayNutrition`. IA solo con un proveedor que no entrene con los datos (P9;
  hoy ninguna). Fotos: fuera de alcance (P11).
- **Remoto:** aplicar la migración solo con autorización (D5). Es aditiva, pero el paso 6 inserta
  un registro inicial por cada ficha con peso.
- Paginación del historial (hoy se leen los últimos 730 registros).
