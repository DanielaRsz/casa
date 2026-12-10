# LIFE OS — Fase 3: separación de los datos personales

- **Fecha:** 2026-12-09
- **Plan general:** [plan.md](plan.md) · **Fase anterior:** [fase-2-identidad.md](fase-2-identidad.md)
- **Migración:** [`20261213000000_datos_personales.sql`](../../supabase/migrations/20261213000000_datos_personales.sql)
- **Estado:** terminada en local (Body Architect y alimentación). Aplicada solo en Supabase local.
  SmartWardrobe no tiene datos ni esquema: no había nada que separar (ver §5).

## 1. Decisiones (responsable del proyecto, 2026-12-09)

| Tema | Decisión |
|---|---|
| Acceso a los datos de un dependiente | Su **tutor**. La cuenta que crea a un integrante queda como tutora (`subject_guardians`). El rol `owner` sin tutela y el superadministrador no tienen acceso (D3) |
| La persona de la cuenta | **«Soy yo»**: el integrante marcado guarda sus datos en el sujeto `account`. Al migrar, el primer integrante del JSONB es la cuenta |
| `person_dietary_shares` | **Perfil alimentario** por sujeto: padecimientos, gustos, rechazos y alergias o restricciones. Los datos corporales van en `body_profiles` |
| Dependientes huérfanos (M8) | Un sujeto `dependent` sin persona en ningún hogar y sin tutor **se elimina con sus datos**. *Ampliado el 2026-12-10 (D7): basta con que no le quede ningún tutor* ([fase-5-comparticion.md §1](fase-5-comparticion.md)) |

Estas decisiones cambian lo que la Fase 2 dejó fijado "para esta fase": ahora **la tutela sí da
acceso** al sujeto, a la persona y a los datos personales del representado. Se actualizaron las
dos pruebas de la Fase 2 que lo afirmaban.

## 2. Esquema

| Tabla / columna | Contenido |
|---|---|
| `body_profiles` | PK `subject_id` → `personal_subjects` (cascade). `sex`, `age`, `height_cm`, `weight_kg`, `build`, `activity`, `goal` con los mismos valores y rangos que `HouseholdMemberSchema` |
| `person_dietary_shares` | PK `subject_id` → `personal_subjects` (cascade). `conditions` (≤12), `likes` (≤20), `dislikes` (≤30), `restrictions` (≤20) |
| `personal_subjects.display_name` | Nombre del integrante (1–40), dato personal del sujeto |
| `people.position` | Orden del integrante en el hogar (0–7) |

Ninguna tabla personal tiene `household_id` ni `people.id` (modelo §1.7 de la Fase 2).

## 3. Acceso y funciones

- **RLS** (las dos tablas nuevas): `authenticated` solo lee, si `can_access_subject(subject_id)`:
  el sujeto es su cuenta o lo tutela. Sin escritura directa; `anon`, sin privilegios.
- **Políticas añadidas en la Fase 2:** el tutor lee el `personal_subjects` y la `people` de sus
  dependientes (`is_guardian_of`, *security definer* para no recursar en RLS).
- **`save_household_members(p_household_id, p_members)`** (RPC, *security definer*, solo
  `authenticated`): exige pertenecer al hogar (`HOGAR_AJENO`). La lista sustituye a la anterior:
  actualiza por `subject_id` los dependientes que la cuenta tutela en el hogar, crea los nuevos
  (sujeto + persona + tutela), elimina los que faltan y guarda los datos de «Soy yo» en el sujeto
  de la cuenta; si no hay «Soy yo», borra los datos corporales y alimentarios de la cuenta.
  Rechaza listas de más de 8, dos «Soy yo» o nombres vacíos (`INTEGRANTES_INVALIDOS`). Un id
  ajeno nunca toca otro sujeto: se crea un dependiente nuevo.
- **`list_household_members(p_household_id)`** (*security invoker*): los integrantes que RLS deja
  ver a quien llama, en el formato de `HouseholdMember` (el `id` es el `subject_id`).
- **Huérfanos:** *constraint triggers* diferidos en `people` y `subject_guardians`. La migración
  eliminó los que ya había (en local, 31 sujetos de pruebas anteriores, sin datos).

## 4. Migración de datos y aplicación

- Cada perfil con integrantes pasa al modelo nuevo: el primero → la cuenta («Soy yo»), el resto →
  dependientes con la cuenta como tutora. Los valores se normalizan con las mismas reglas que la
  app (números fuera de rango → vacío, opciones desconocidas → valor por omisión, etiquetas sin
  duplicados y con tope). Los integrantes sin nombre se descartan, como ya hacía `parseMembers`.
- Perfiles anteriores a los integrantes con `health_conditions`: pasan a la cuenta como
  "Persona 1", igual que el formulario se los asignaba a la primera persona.
- Después, `preference_profiles.household_members` y `health_conditions` quedan vacías y con
  CHECK que impide volver a llenarlas (una sola fuente de verdad; las columnas no se borran).
  Los gustos, restricciones y `household_size` del hogar siguen ahí: son datos domésticos.
- **App:** `getProfile` une los datos domésticos con `list_household_members`; `updateProfile`
  guarda con la RPC y devuelve los ids definitivos. El formulario tiene la casilla «Soy yo» y la
  insignia «Tú»; la portada saluda a la persona «Soy yo». El superadministrador ya no ve
  integrantes ni padecimientos (riesgo 7 de la Fase 0, resuelto); su vista lo indica.

## 5. Fuera de alcance y pendientes

1. **SmartWardrobe (`wardrobe_*`)**: no existe ningún dato, tabla ni código. Sus tablas se crearán
   cuando se defina el módulo, colgando solo de `subject_id` y con las mismas reglas de acceso.
2. **Historial de mediciones** (peso a lo largo del tiempo): no existe hoy y no se definió.
3. **Varios tutores:** resuelto en la Fase 5 (2026-12-09): cotutela por invitación aceptada;
   quitar al dependiente de la lista propia solo deja la tutela propia
   ([fase-5-comparticion.md](fase-5-comparticion.md)).
4. **Datos domésticos y superadministrador** (Fase 4): gustos y restricciones del hogar siguen en
   `preference_profiles` con la política actual.
5. **Remoto (T168):** a la lista de migraciones pendientes se suma esta. El procedimiento de
   [t168-despliegue.md](t168-despliegue.md) se ensayó antes de esta fase y no la contempla.

## 6. Pruebas (2026-12-09, Supabase local)

| Comando | Resultado |
|---|---|
| `npm run check` | ✅ typecheck, lint y 371 pruebas unitarias (+4: «Soy yo», padecimientos desconocidos, `toProfile`) |
| `npm run test:rls` | ✅ 10 archivos, 74 pruebas (+10 en `tests/rls/personal-data.test.ts`) |
| `npm run build` | ✅ |
| Prueba de punta a punta (Playwright, servidor dev local) | ✅ guardar el perfil dos veces no duplica integrantes; «Soy yo» guarda en el sujeto de la cuenta y se conserva al recargar |

`personal-data.test.ts` comprueba: guardar y leer en orden; dependiente = sujeto + persona +
tutela; actualizar por id sin duplicar y borrar en cascada al quitar; un id ajeno no toca otro
sujeto; nadie más lee (otra cuenta, superadministrador, miembro del hogar, `anon`); el `owner` sin
tutela no lee; nadie escribe directamente; validaciones de la RPC; el JSONB ya no se puede
llenar; eliminar la cuenta y luego el hogar elimina al dependiente huérfano.
