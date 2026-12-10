# LIFE OS — Fase 5: compartición de hogares

- **Fecha:** 2026-12-09
- **Plan general:** [plan.md](plan.md) · **Fases anteriores:** [Fase 2](fase-2-identidad.md), [Fase 3](fase-3-datos-personales.md), [Fase 4](fase-4-hogar-compartido.md)
- **Migraciones:**
  - [`20261215000000_comparticion.sql`](../../supabase/migrations/20261215000000_comparticion.sql): último owner, transferencia, invitaciones, membresías y hogar activo.
  - [`20261215000100_tutela_compartida.sql`](../../supabase/migrations/20261215000100_tutela_compartida.sql): nombre del hogar, tutela al salir y varios tutores.
  - [`20261216000000_dependiente_sin_tutor.sql`](../../supabase/migrations/20261216000000_dependiente_sin_tutor.sql): un dependiente sin ningún tutor se elimina (decisión del 2026-12-10).
- **Estado:** compartición implementada en local (invitaciones, membresías, propiedad, hogar
  activo, cotutela). Aplicada solo en Supabase local. API, IA, eventos y módulos siguen pendientes
  (Fase 5+ del plan).

## 1. Decisiones (responsable del proyecto, 2026-12-09)

| Tema | Decisión |
|---|---|
| Último owner (Fase 2 §6.3) | **Transferencia obligatoria de propiedad.** Un owner no puede salir de un hogar ni eliminar su cuenta mientras sea su último owner: antes transfiere la propiedad a otra cuenta del hogar. La transferencia es explícita, la autoriza el owner actual, cambia los roles en una transacción, conserva todos los datos domésticos y **no da acceso a datos personales** (D3). Siempre hay al menos un owner en un hogar activo |
| Tutor que sale del hogar (Fase 2 §6.5) | **Se bloquea.** Una cuenta no sale (ni la quitan) de un hogar mientras tutele a dependientes de ese hogar. Antes los quita de su lista o comparte su tutela y luego los quita |
| Varios tutores (Fase 3 §5.3) | **Sí, por invitación.** Un tutor invita a otra cuenta del mismo hogar y esta acepta. Todos los tutores leen y editan los datos personales del dependiente |
| Quitar a un dependiente con varios tutores | **Solo deja la tutela propia.** El dependiente y sus datos siguen con los demás tutores; se elimina cuando ya no le queda ninguno |
| Eliminar la cuenta del único tutor (decisión del 2026-12-10) | **El dependiente se elimina con sus datos** si no le queda ningún tutor, igual que al quitarlo de la lista propia. Con otros tutores, sigue con ellos. Lo hace la base (`personal_subjects_drop_orphan`), y el diálogo «Eliminar» del superadministrador lo advierte |
| Menú en hogares compartidos (decisión del 2026-12-10) | **Solo un aviso.** El menú sigue considerando los integrantes de quien lo genera (su persona y sus tutelados); las restricciones de las demás cuentas no se filtran (D2, D3). En un hogar con más de una cuenta, `/menu/generar` y la portada muestran un aviso (`SharedMenuNotice`) |
| Nombre del hogar (Fase 2, M7) | **`households.name`** (1–40, opcional). Lo edita solo el owner; lo ven las cuentas del hogar y quien tiene una invitación a él |

### 1.1 Interpretaciones aplicadas (sin decisión expresa)

| # | Punto | Interpretación |
|---|---|---|
| I1 | "Mientras sea el último owner" en un hogar de **una sola cuenta** | No hay a quién transferir: esa cuenta no puede *salir* de su hogar (lo dejaría vacío). Eliminar la cuenta sí puede: el hogar se elimina con ella, como decidió la Fase 4. La regla aplica cuando hay otras cuentas (§6.3.1 de la Fase 2) |
| I2 | Invitaciones | Por **correo**, solo las crea el owner y dan el rol `member`. Pueden dirigirse a un correo sin cuenta (las altas las hace el superadministrador): invitar no revela si el correo existe. Solo la cuenta con ese correo acepta o rechaza; el owner las cancela. No caducan ni se envían por correo (no hay servicio de correo): el invitado las ve en la app. Aceptar, rechazar o cancelar elimina la invitación |
| I3 | Al aceptar | La cuenta conserva sus otros hogares; el aceptado pasa a ser su **hogar activo** |
| I4 | Quitar cuentas | El owner quita `member`s, no a otros owners. Para irse él mismo, sale |
| I5 | Cuenta que se queda sin hogares (sale o la quitan de su único hogar) | Recibe un hogar propio como owner, como en el alta (`provision_account_identity`) |
| I6 | Lista de cuentas del hogar | Cada cuenta del hogar ve el **correo y el rol** de las demás. El nombre de cada persona es un dato personal del sujeto (Fase 3) y sigue sin verse |
| I7 | Hogar activo | Se guarda por cuenta en la base (`accounts.active_household_id`), porque `current_household_id()` lo usan los valores por omisión y las RPC de la Fase 4 |
| I8 | Invitación de cotutela | La invitada ve el **nombre** del dependiente antes de aceptar (lo comparte el tutor al invitar); sus datos personales, solo al aceptar |
| C1 | Spec, *Out of Scope*: "compartir una cuenta o alacena entre varios usuarios" | Queda enmendado por esta fase: un hogar se comparte entre cuentas por invitación. La spec histórica (`specs/001-…`) no se reescribe |

## 2. Base de datos

### 2.1 Siempre al menos un owner

- *Constraint trigger* diferido `household_users_keep_owner` (al borrar una membresía o cambiar su
  rol): si el hogar existe y tiene cuentas, alguna debe ser owner (`ULTIMO_OWNER`). Al ser diferido,
  la transferencia cambia los dos roles en cualquier orden y eliminar el hogar completo funciona.
- Por eso **eliminar la cuenta** del último owner de un hogar con otras cuentas falla en la base. El
  panel del superadministrador lo comprueba antes y lo explica.
- La migración se detiene si ya hubiera hogares con cuentas y sin owner (en local no había).

### 2.2 RPC (todas *security definer*, solo `authenticated`; sin escritura directa)

| RPC | Quién | Qué hace / errores |
|---|---|---|
| `transfer_household_ownership(hogar, cuenta)` | Owner | La cuenta elegida → owner; quien llama → member. `NO_ES_OWNER`, `MIEMBRO_NO_ENCONTRADO` |
| `leave_household(hogar)` | Cualquier cuenta del hogar | `ULTIMO_OWNER`, `TUTOR_CON_DEPENDIENTES`, `HOGAR_AJENO`. Si se queda sin hogares, recibe uno propio |
| `remove_household_member(hogar, cuenta)` | Owner | Solo `member`s. `NO_ES_OWNER`, `MIEMBRO_NO_ENCONTRADO`, `TUTOR_CON_DEPENDIENTES` |
| `list_household_accounts(hogar)` | Cuentas del hogar | Correo, rol, fecha y si es la propia. `HOGAR_AJENO` |
| `invite_to_household(hogar, correo)` | Owner | Correo normalizado; repetir devuelve la misma. `CORREO_INVALIDO`, `YA_ES_MIEMBRO`, `NO_ES_OWNER` |
| `cancel_household_invitation(id)` | Owner | `INVITACION_NO_ENCONTRADA` |
| `my_household_invitations()` | Invitado | Con el nombre del hogar, el correo de quien invita y los de sus owners |
| `accept_household_invitation(id)` / `decline_…(id)` | Invitado | Aceptar crea la membresía `member` (la base crea su persona) y cambia el hogar activo |
| `my_households()` / `set_active_household(hogar)` | La propia cuenta | Hogares con nombre, rol, si es el activo, número de cuentas y owners. `HOGAR_AJENO` |
| `rename_household(hogar, nombre)` | Owner | Vacío quita el nombre. `NOMBRE_INVALIDO` |
| `invite_co_guardian(sujeto, cuenta)` | Tutor | Otra cuenta del hogar del dependiente. `NO_ES_TUTOR`, `MIEMBRO_NO_ENCONTRADO`, `YA_ES_TUTOR` |
| `accept_co_guardian(id)` / `discard_co_guardian_invitation(id)` | Invitada (aceptar o rechazar) / cualquier tutor (cancelar) | Aceptar crea la tutela; `subject_guardians_check` revalida el hogar común |
| `my_co_guardian_invitations()` / `list_my_dependents(hogar)` | Invitada / tutor | Invitaciones de cotutela; dependientes que tutela, con sus tutores y las invitaciones pendientes |

- `current_household_id()`: el hogar elegido o, si no hay, el criterio de la Fase 4. La FK
  compuesta `accounts(active_household_id, id) → household_users` lo vuelve NULL al salir.
- `apply_household_members` (Fase 3): un dependiente que se quita de la lista propia solo pierde la
  tutela de esa cuenta si tiene más tutores; si no, se elimina con sus datos.
- Tablas nuevas con RLS y solo lectura: `household_invitations` (la ven el owner del hogar y el
  invitado) y `guardian_invitations` (la invitada y los tutores del dependiente).

## 3. Aplicación

- **Pantalla `/hogar`** (enlace en Perfil; aviso en la portada si hay invitaciones pendientes):
  invitaciones recibidas (hogar y cotutela), selector del hogar activo, cuentas del hogar con sus
  roles, nombre del hogar, transferir la propiedad y quitar miembros (owner), salir (oculto para el
  último owner, con la explicación), invitar y cancelar invitaciones (owner) y tutela compartida.
- `src/modules/household/`: `sharing.ts` (esquemas, etiquetas, traducción de errores),
  `sharing-queries.ts`, `sharing-actions.ts` (Server Actions que llaman a las RPC) y componentes
  `HouseholdSharing`, `HouseholdAccounts`, `HouseholdInvitations`, `HouseholdName`, `CoGuardians`,
  `HouseholdLink`.
- `scope.ts`: el hogar de la cuenta es el que devuelve `current_household_id()` (el activo): una
  sola fuente de verdad con la base.
- Panel del superadministrador: "Eliminar" explica que antes hay que transferir la propiedad; el
  texto de confirmación ya no dice que se borran los datos del hogar si otras cuentas lo comparten.

## 4. Pruebas (2026-12-09, Supabase local)

| Comando | Resultado |
|---|---|
| `npm run check` | ✅ typecheck, lint y 375 pruebas unitarias (+4 en `household-sharing.test.ts`) |
| `npm run test:rls` | ✅ 13 archivos, 107 pruebas (+19 en `household-sharing.test.ts`, +7 en `co-guardians.test.ts`) |
| `npm run build` | ✅ (`/hogar` dinámica) |
| Navegador (WebKit, servidor dev local) | ✅ nombre del hogar, invitar (correo en mayúsculas), aviso en la portada, aceptar (pasa a hogar activo), el último owner no ve «Salir», transferir, el nuevo owner edita el nombre, cambiar de hogar activo |

- Pruebas actualizadas: `identity-lifecycle` (el único owner ya no se puede eliminar, quitar ni
  degradar), `household-shared` y `personal-data` (transfieren la propiedad antes de eliminar a la
  owner) y la limpieza de usuarios de prueba (quita primero las membresías `member`).
- **Prueba de control:** sin el trigger del último owner fallan 6 pruebas; se restauró.

## 5. Pendientes

1. **Remoto (T168):** se suman estas dos migraciones a las pendientes.
2. ~~Eliminar la cuenta del único tutor~~: resuelto el 2026-12-10 (§1): el dependiente sin tutor
   se elimina con sus datos. Pruebas: `co-guardians.test.ts` (con otra tutora sigue; sin tutores se
   elimina) y `personal-data.test.ts`.
3. **Menú e IA en hogares compartidos:** decidido el 2026-12-10 mantener el comportamiento con un
   aviso (§1). Filtrar con las restricciones de todo el hogar sigue disponible como decisión
   futura de "IA" en la Fase 5+.
4. **Panel del superadministrador en hogares compartidos** (Fase 4 §6.2): sin cambios.
5. Las invitaciones no caducan ni avisan por correo (I2).
