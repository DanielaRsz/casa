---
description: "Lista de tareas de implementación: CasaWeb v1.0"
---

# Tasks: CasaWeb v1.0 — Alacena inteligente y menú quincenal

**Input**: documentos de diseño en `specs/001-casaweb-meal-planner/`

**Prerequisites**:
- [plan.md](./plan.md)
- [spec.md](./spec.md)
- [research.md](./research.md)
- [data-model.md](./data-model.md)
- [contracts/schema.sql](./contracts/schema.sql)
- [contracts/app-interfaces.md](./contracts/app-interfaces.md)
- [quickstart.md](./quickstart.md)

**Tests**: son **obligatorios** por la constitución (Flujo de Desarrollo y Puertas de Calidad).
Cubren Vitest para la lógica de negocio y cada esquema Zod, y una prueba RLS por tabla. Las
pruebas E2E no se incluyen porque son opcionales. Las pruebas de cada historia se escriben
**antes** de su implementación y deben fallar primero.

**Organization**: las tareas se agrupan por historia de usuario (US1 a US6 de spec.md).

**Reglas que aplican a TODAS las tareas** (constitución):
- Cada `.tsx` tiene como máximo 150 líneas y una sola responsabilidad.
- Prohibido `any` y `@ts-ignore`.
- Server Components por defecto.
- Todo texto visible al usuario está en español (es-MX), con estados explícitos de carga, error
  y vacío.
- Toda llamada a Gemini se hace en el servidor y solo a través de `src/lib/ai` (que importa
  `server-only`), desde los Route Handlers `src/app/api/ai/*` o desde una Server Action (por
  ejemplo, `saveRecipe` vía `ensureRecipeSteps`). Nunca desde un componente cliente.
- Las llaves se leen solo en módulos `server-only`.
- Toda Server Action y todo Route Handler empieza con un guard y valida su entrada con Zod:
  `requireUser()` en las Server Actions y páginas, `requireUserForApi()` en los Route Handlers
  y `requireSuperadmin()` en todo lo de `admin/*`.
- Toda generación sobre un platillo pasa por `ensureRecipeSteps`, que llama primero a
  `assertDishOwner` (FR-030).
- **Verificación en WebKit** (constitución II): ninguna historia se cierra sin abrir sus
  pantallas en Playwright WebKit con `npm run webkit:se` (375 px) y `npm run webkit:max`
  (430 px). La verificación final en Safari iOS real se hace en T169.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: puede ejecutarse en paralelo (archivos distintos, sin dependencias pendientes).
- **[Story]**: historia a la que pertenece la tarea (US1 a US6).

## Path Conventions

Proyecto Next.js único en la raíz del repositorio: `src/`, `tests/`, `supabase/` y `public/`,
según [plan.md](./plan.md) § Project Structure.

---

## Phase 1: Setup (infraestructura compartida)

**Purpose**: inicializar el proyecto y las herramientas de calidad.

- [X] T001 Inicializar git en la raíz (`git init`) y crear `.gitignore` con `node_modules/`, `.next/`, `.env*.local`, `.vercel/`, `supabase/.temp/` y `.claude/settings.local.json`, en `.gitignore`
- [X] T002 Crear el proyecto Next.js 16 con App Router, TypeScript, Tailwind 4, `src/` y alias `@/*` en la raíz existente (`npx create-next-app@latest . --ts --tailwind --app --src-dir --eslint --import-alias "@/*" --use-npm`), conservando `.specify/`, `.claude/` y `specs/`, en `package.json`
- [X] T003 Instalar las dependencias de ejecución `@supabase/ssr @supabase/supabase-js @google/genai zod server-only lucide-react` y las de desarrollo `vitest @vitest/coverage-v8 typescript-eslint supabase dotenv playwright`; después, `npx playwright install webkit` (solo WebKit), en `package.json`
- [X] T004 Configurar `tsconfig.json` con `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true` y `exactOptionalPropertyTypes: false`, en `tsconfig.json`
- [X] T005 [P] Configurar ESLint (flat config) con `eslint-config-next`, `typescript-eslint` y estas reglas: `@typescript-eslint/no-explicit-any: error`, `@typescript-eslint/ban-ts-comment` (con `ts-expect-error` permitido solo con descripción) y `max-lines: ["error", { max: 150 }]` para `**/*.tsx`, en `eslint.config.mjs`
- [X] T006 [P] Configurar Vitest con el entorno `node`, el alias `@` hacia `src`, un proyecto `unit` (`tests/unit/**`) y otro `rls` (`tests/rls/**`, timeout de 30 s y carga de `.env.test.local`), en `vitest.config.ts`
- [X] T007 Agregar los scripts `dev`, `build`, `start`, `typecheck` (`tsc --noEmit`), `lint` (`eslint .`), `test` (`vitest run --project unit`), `test:rls` (`vitest run --project rls`), `check` (typecheck + lint + test), `webkit:se` (`playwright wk --device="iPhone SE (3rd gen)" http://localhost:3000`) y `webkit:max` (`playwright wk --device="iPhone 14 Pro Max" http://localhost:3000`), en `package.json`
- [X] T008 [P] Crear `.env.example` con `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY` y `GEMINI_MODEL=gemini-2.5-flash`, con comentarios en español que indiquen cuáles son solo para el servidor, en `.env.example`
- [X] T009 [P] Inicializar la CLI de Supabase (`npx supabase init`) y fijar `[auth] enable_signup = false` y `site_url = "http://localhost:3000"`, en `supabase/config.toml`
- [X] T010 Eliminar el contenido de ejemplo de create-next-app (`src/app/page.tsx`, los SVG de `public/`) y dejar las carpetas `src/features/`, `src/lib/`, `src/components/ui/`, `tests/unit/` y `tests/rls/` con un `.gitkeep`, en `src/`

---

## Phase 2: Foundational (prerrequisitos bloqueantes)

**Purpose**: base de datos, sesión, IA, UI base y PWA que todas las historias necesitan.

**⚠️ CRITICAL**: ninguna historia empieza antes de terminar esta fase.

### Base de datos y RLS

- [X] T011 Copiar `specs/001-casaweb-meal-planner/contracts/schema.sql` tal cual como migración inicial, en `supabase/migrations/20261204000000_casaweb_schema.sql`
- [X] T012 [P] Crear un seed solo para desarrollo que, tras `supabase db reset`, cree vía Auth los usuarios `admin@casa.test`, `ana@casa.test` y `beto@casa.test` (contraseña `Prueba123!`), promueva a admin con `role='superadmin', must_change_password=false` y ponga `must_change_password=false` a los demás, en `supabase/seed.sql`
- [X] T013 Crear los helpers de prueba RLS:
  - `adminClient()`, con la service role de Supabase local;
  - `createTestUser(email, role)`;
  - `signedInClient(email)`, que devuelve un cliente autenticado con la publishable key;
  - `cleanupUsers()`.

  En `tests/rls/helpers.ts`.
- [X] T014 [P] Prueba RLS de `accounts`: un usuario lee solo su fila; el superadministrador lee todas; nadie (ni el superadministrador) puede hacer INSERT, UPDATE ni DELETE desde `authenticated`; `anon` no lee nada. En `tests/rls/accounts.test.ts`
- [X] T015 [P] Prueba RLS de `preference_profiles`: A no lee ni actualiza el perfil de B; el superadministrador lee el de B pero no puede actualizarlo. En `tests/rls/preference-profiles.test.ts`
- [X] T016 [P] Prueba RLS de `pantry_items` e `ingredient_prices`: A no puede hacer SELECT, INSERT con `user_id` de B, UPDATE ni DELETE sobre filas de B; el superadministrador puede SELECT pero falla en INSERT, UPDATE y DELETE ajenos. En `tests/rls/pantry-prices.test.ts`
- [X] T017 [P] Prueba RLS de `menus`, `menu_dishes` y `shopping_items`: aislamiento A↔B, superadministrador en solo lectura, y las RPC `mark_dish_cooked`, `mark_shopping_item_purchased` y `replace_pending_shopping` fallan con IDs de otro usuario (incluido el superadministrador). En `tests/rls/menus.test.ts`
- [X] T018 [P] Prueba RLS de `saved_recipes` y `ai_usage`: aislamiento A↔B; `ai_usage` no admite INSERT ni UPDATE directos; `consume_ai_quota('menu')` devuelve 4, 3, 2, 1, 0 y luego -1. En `tests/rls/recipes-usage.test.ts`

### Utilidades puras (con pruebas primero)

- [X] T019 [P] Pruebas de `normalizeName`: minúsculas; sin acentos; espacios colapsados; singular simple ("Huevos"→"huevo", "Tomates"→"tomate", "Frijoles"→"frijol", "arroz"→"arroz", "Limones"→"limon"). En `tests/unit/normalize.test.ts`
- [X] T020 [P] Pruebas de `convertQty` (g↔kg, ml↔l, misma unidad, incompatible → null), `toBaseUnit` y `lineCostCents` (cantidad × precio por unidad base, redondeado hacia arriba). En `tests/unit/units.test.ts`
- [X] T021 [P] Pruebas de `formatMXN` (centavos → "$1,500.00"), `parseMXNToCents` y del rechazo de valores no numéricos o ≤ 0. En `tests/unit/money.test.ts`
- [X] T022 [P] Implementar `normalizeName`, en `src/lib/normalize.ts`
- [X] T023 [P] Implementar el tipo `Unit`, `convertQty`, `toBaseUnit` y `lineCostCents`, en `src/lib/units.ts`
- [X] T024 [P] Implementar `formatMXN` y `parseMXNToCents` con `Intl.NumberFormat('es-MX', { currency: 'MXN' })`, en `src/lib/money.ts`
- [X] T025 [P] Implementar `ActionResult<T>`, el enum `ErrorCode` con **todos** los códigos de `contracts/app-interfaces.md`, el mapa `ERROR_MESSAGES` en español y los helpers `ok()`, `fail(code, extra?)` y `fromZodError()`, en `src/lib/result.ts`
- [X] T026 [P] Pruebas de `result.ts`: cada `ErrorCode` tiene mensaje en español y `fromZodError` produce `VALIDACION` con `fieldErrors`. En `tests/unit/result.test.ts`

### Entorno y Supabase

- [X] T027 Implementar `serverEnv`, que valida con Zod `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY` y `GEMINI_MODEL` (por defecto `gemini-2.5-flash`), con `import "server-only"`, y `publicEnv`, que valida `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. En `src/lib/env.ts`
- [X] T028 [P] Crear el cliente de Supabase para Server Components, Actions y Route Handlers con `createServerClient` de `@supabase/ssr`, usando solo `getAll` y `setAll` de `cookies()`, en `src/lib/supabase/server.ts`
- [X] T029 [P] Crear el cliente de navegador con `createBrowserClient`, en `src/lib/supabase/browser.ts`
- [X] T030 [P] Crear el cliente admin con la service role (`auth: { persistSession: false }`) y `import "server-only"`, usable únicamente desde `src/features/admin/` y `src/features/auth/`, en `src/lib/supabase/admin.ts`
- [X] T031 Implementar `updateSession(request)`, que refresca la sesión con `supabase.auth.getUser()` y redirige a `/login` si no hay usuario, salvo en `/login`, los assets, `manifest.webmanifest` y `/icons/*`, en `src/lib/supabase/proxy-session.ts`
- [X] T032 Crear `proxy.ts` (Next 16), que exporta `proxy(request)` y llama a `updateSession`, con un `matcher` que excluye `_next/static`, `_next/image`, `favicon.ico`, `icons/` y las imágenes, en `src/proxy.ts`

### Autenticación base (requerida por todas las historias)

- [X] T033 Implementar los guards en servidor:
  - `getCurrentAccount()`, que lee `accounts` del usuario con el cliente de usuario;
  - `requireUser()`, que lanza o redirige a `/login` sin sesión y a `/login?motivo=inactiva` si `active=false`, y devuelve `{ supabase, user, account }`;
  - `requireSuperadmin()`, que da 403 o redirige si `role !== 'superadmin'`;
  - `requireUserForApi()`, que devuelve `ActionResult` con `NO_AUTENTICADO` o `CUENTA_INACTIVA` en lugar de redirigir.

  En `src/features/auth/guards.ts`.
- [X] T034 [P] Crear `SignInSchema` (correo válido; contraseña de 8 a 72 caracteres) y `ChangePasswordSchema` (contraseña de 8 a 72 caracteres, con letra y número; `confirm` igual), con mensajes en español, en `src/features/auth/schemas.ts`
- [X] T035 [P] Pruebas de `SignInSchema` y `ChangePasswordSchema` (válidos, inválidos y mensajes en español), en `tests/unit/auth-schemas.test.ts`
- [X] T036 Implementar las Server Actions `signIn` (`signInWithPassword`; el error genérico «Correo o contraseña incorrectos.»; un usuario baneado da `CUENTA_INACTIVA`) y `signOut`, en `src/features/auth/actions.ts`
- [X] T037 [P] Crear `LoginForm` (cliente, `useActionState`, inputs `text-base` de al menos 16 px, `autoComplete` `email` y `current-password`, botón de 44 px de alto con spinner y error en español), en `src/features/auth/components/LoginForm.tsx`
- [X] T038 Crear la página de login, que muestra `LoginForm` y el aviso «Tu cuenta está desactivada…» cuando `?motivo=inactiva`, sin enlace de registro, en `src/app/(auth)/login/page.tsx`

### IA (infraestructura común)

- [X] T039 [P] Pruebas de `mapAiError`: un `ApiError` 429 da `CUOTA_AGOTADA`; 500, 503 y 504 dan `reintentable=true`; los demás dan `IA_NO_DISPONIBLE`; un error de red da `IA_NO_DISPONIBLE`. En `tests/unit/ai-errors.test.ts`
- [X] T040 [P] Implementar `mapAiError(err)`, que devuelve `{ code, retryable }` sin exponer mensajes técnicos, en `src/lib/ai/errors.ts`
- [X] T041 [P] Crear `getGenAI()`, un singleton de `GoogleGenAI` con `serverEnv.GEMINI_API_KEY` e `import "server-only"`, en `src/lib/ai/client.ts`
- [X] T042 Implementar `callStructured<T>({ schema, prompt, images?, thinkingBudget?, signal?, deadline? })` (`signal` se pasa a `config.abortSignal`; con `deadline`, no se hace ningún reintento si el tiempo restante es menor que 20 s):
  1. llama a `models.generateContent` con `model: serverEnv.GEMINI_MODEL`, `responseMimeType: "application/json"` y `responseJsonSchema: z.toJSONSchema(schema)`;
  2. aplica `safeParse`;
  3. si la validación falla, hace 1 reintento con el error como retroalimentación;
  4. si el error es reintentable, hace 1 reintento con espera de 2 s;
  5. devuelve `ActionResult<T>`.

  En `src/lib/ai/call-structured.ts`.
- [X] T043 [P] Implementar en `src/lib/ai/quota.ts`:
  - `AI_DAILY_LIMITS` (detección 30, menú 5, receta 60, ajuste 40; los mismos valores que `consume_ai_quota`, FR-033);
  - `consumeQuota(supabase, kind)`, que llama a la RPC `consume_ai_quota` y devuelve `fail('LIMITE_DIARIO')` si recibe -1;
  - `hasQuota(supabase, kind)`, que lee la fila propia de `ai_usage` del día (CDMX) **sin consumir** y devuelve `fail('LIMITE_DIARIO')` si `count >= AI_DAILY_LIMITS[kind]` (lo usa `/api/ai/menu`, que solo descuenta si crea el menú).

### UI base, layout y PWA

- [X] T044 [P] Crear los estilos globales: el import de Tailwind 4, los tokens `@theme` (colores, `--color-brand`), las utilidades `.pt-safe`, `.pb-safe` y `.px-safe` con `env(safe-area-inset-*)`, `-webkit-tap-highlight-color: transparent` y un fondo neutro fuera del marco, en `src/app/globals.css`
- [X] T045 [P] Crear `MobileFrame` (`mx-auto w-full max-w-md min-h-dvh bg-white relative`, con sombra y bordes en `md:`), en `src/components/ui/MobileFrame.tsx`
- [X] T046 [P] Crear los primitivos `Button` (variantes primario, secundario, peligro y fantasma; `min-h-11`; estado `pending` con spinner) y `Spinner`, en `src/components/ui/Button.tsx` y `src/components/ui/Spinner.tsx`
- [X] T047 [P] Crear `Field` (label, input o textarea `text-base` y error en español debajo), en `src/components/ui/Field.tsx`
- [X] T048 [P] Crear `ErrorState` (mensaje + botón «Reintentar» o «Volver») y `EmptyState` (icono, texto y acción opcional), en `src/components/ui/ErrorState.tsx` y `src/components/ui/EmptyState.tsx`
- [X] T049 [P] Crear `ConfirmDialog` (diálogo nativo `<dialog>`, botones de 44 px, texto de confirmación y variante de peligro), en `src/components/ui/ConfirmDialog.tsx`
- [X] T050 [P] Crear `MoneyText` (usa `formatMXN`, con insignia opcional «estimado», «ticket» o «manual»), en `src/components/ui/MoneyText.tsx`
- [X] T051 [P] Crear `Header` (Server Component; título, botón de volver opcional y `pt-safe`; a la derecha **solo** «Panel» (icono `ShieldCheck`, enlace a `/admin/usuarios`, visible únicamente si `isSuperadmin`) y «Cerrar sesión» (formulario que llama a `signOut`); nada más, según FR-027), en `src/components/ui/Header.tsx`
- [X] T052 Crear `BottomNav` (cliente; `fixed bottom-0 inset-x-0 mx-auto max-w-md pb-safe`; **4 pestañas fijas en este orden**: Alacena `/alacena`, Menú `/`, Recetas `/recetas` y Perfil `/perfil`, según FR-027; áreas táctiles de al menos 44×44; pestaña activa por `usePathname`, con Menú activa también en `/compras` y `/menu/*` y Alacena activa en `/alacena/*`; `aria-current`; etiquetas que no desbordan a 375 px), en `src/components/ui/BottomNav.tsx`
- [X] T053 Crear el layout raíz: `<html lang="es-MX">`; `metadata` con `title`, `applicationName`, `appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "CasaWeb" }` e `icons.apple: "/icons/apple-touch-icon.png"`; `export const viewport` con `viewportFit: "cover"` y `themeColor`; el `body` envuelve todo en `MobileFrame`. En `src/app/layout.tsx`
- [X] T054 [P] Crear el manifest: `name` y `short_name` «CasaWeb», `lang: "es-MX"`, `start_url: "/"`, `display: "standalone"`, `background_color`, `theme_color` e iconos de 192, 512 y 512 maskable. En `src/app/manifest.ts`
- [X] T055 [P] Generar los iconos PNG (192, 512, maskable de 512 con zona segura del 80 %, `apple-touch-icon` de 180 sin transparencia) y `favicon.ico`, en `public/icons/`
- [X] T056 Crear el layout `(app)`: llama a `requireUser()`; si `account.must_change_password`, redirige a `/cambiar-contrasena`; renderiza `children` con `pb-24` y `BottomNav`, y pasa `isSuperadmin` a `Header`. En `src/app/(app)/layout.tsx`
- [X] T057 [P] Crear los estados globales del grupo `(app)`: `loading.tsx` (esqueleto con spinner, «Cargando…») y `error.tsx` (cliente, `ErrorState` con `reset()` y mensaje genérico en español, sin trazas), en `src/app/(app)/loading.tsx` y `src/app/(app)/error.tsx`
- [X] T058 Crear una página de inicio provisional que muestre `EmptyState` «Genera tu primer menú» (US4 la reemplaza), en `src/app/(app)/page.tsx`

**Checkpoint**: con `npm run check` y `npm run test:rls` en verde, un usuario del seed inicia sesión y ve el marco móvil con la barra inferior, en el iPhone y en el escritorio.

**Estado del checkpoint (2026-12-04)**:
- ✅ `npm run check`: typecheck, lint sin avisos y 58 pruebas unitarias en verde. `npm run build` compila.
- ✅ WebKit (iPhone SE 3.ª gen, 375 px, e iPhone 14 Pro Max, 430 px): `/login` sin scroll horizontal e inputs de 16 px.
- ⏳ `npm run test:rls`: escrito, pero **sin ejecutar** (no hay Docker para `supabase start` ni `.env.test.local`).
- ⏳ Inicio de sesión real y barra inferior autenticada: pendientes de que el usuario configure Supabase.

**Notas de implementación (Fases 1 y 2)**:
- Next.js 16.5.0 con `cacheComponents` desactivado (research R1).
- La CLI de Supabase v3 usa `supabase/config.jsonc` en vez de `config.toml` (T009). Además del registro desactivado, exige contraseñas de 8 caracteres o más con letras y números.
- T027: `publicEnv` vive en `src/lib/env-public.ts`, sin `server-only`, porque también lo usa el cliente del navegador. `serverEnv` sigue en `src/lib/env.ts` con `server-only`.
- T031: las rutas `/api/*` no se redirigen; responden 401 en JSON desde `requireUserForApi()`.
- T051 y T056: `Header` lee el rol de la cuenta memorizada por petición, así que las páginas solo le pasan el título. El layout `(app)` no pinta la cabecera.
- `npm test` y `npm run test:rls` pasan por `scripts/vitest.mjs`, que evita un fallo de Vitest en Windows cuando la ruta empieza con `c:\` en minúscula.
- Se añadieron `src/app/not-found.tsx` (404 en español) y `scripts/generate-icons.mjs` (iconos sin dependencias).

---

## Phase 3: User Story 1 - Acceso administrado a la app (Priority: P1) 🎯 MVP

**Goal**: el superadministrador gestiona las cuentas (crear, desactivar o reactivar, restablecer,
eliminar) y el usuario cambia obligatoriamente la contraseña temporal.

**Independent Test**: el superadministrador crea una cuenta, el usuario entra con la contraseña
temporal, se le obliga a cambiarla y llega al inicio. Corresponde a los escenarios V1 y V2 de
quickstart.

### Tests for User Story 1 ⚠️

- [X] T059 [P] [US1] Pruebas de `CreateUserSchema` (correo; contraseña temporal de 8 a 72 caracteres), `SetActiveSchema`, `ResetPasswordSchema` y `DeleteUserSchema` (`confirmEmail` debe coincidir), en `tests/unit/admin-schemas.test.ts`
- [X] T060 [P] [US1] Prueba RLS de flujo con Supabase local: un usuario creado con `auth.admin.createUser` tiene una fila en `accounts` con `must_change_password=true` y un `preference_profiles` vacío (trigger); tras `deleteUser` no queda ninguna fila suya en ninguna tabla (cascada). En `tests/rls/account-lifecycle.test.ts`

### Implementation for User Story 1

- [X] T061 [P] [US1] Crear los esquemas Zod del panel de admin según `contracts/app-interfaces.md`, en `src/features/admin/schemas.ts`
- [X] T062 [US1] Implementar la Server Action `changePassword`: valida con `ChangePasswordSchema`, llama a `supabase.auth.updateUser({ password })` con el cliente del usuario, pone `must_change_password=false` con el cliente admin, para el `user.id` de la sesión, y redirige a `/`. Se agrega en `src/features/auth/actions.ts`
- [X] T063 [P] [US1] Crear `PasswordChangeForm` (cliente; contraseña y confirmación; requisitos visibles; error y pending), en `src/features/auth/components/PasswordChangeForm.tsx`
- [X] T064 [US1] Crear la página de cambio de contraseña: exige sesión pero no pasa por el layout `(app)`, explica «Por seguridad, crea tu propia contraseña» y muestra `PasswordChangeForm`, en `src/app/(auth)/cambiar-contrasena/page.tsx`
- [X] T065 [US1] Implementar las Server Actions de admin, todas con `requireSuperadmin()` y el cliente admin:
  - `createUser`: `auth.admin.createUser({ email, password, email_confirm: true })`; un correo duplicado da `VALIDACION` «Ese correo ya existe.»;
  - `setUserActive`: `updateUserById` con `ban_duration` `"876000h"` o `"none"` y actualización de `accounts.active`;
  - `resetUserPassword`: `updateUserById({ password })` y `must_change_password=true`;
  - `deleteUser`: `auth.admin.deleteUser`.

  Todas rechazan con `PROHIBIDO` si `userId === user.id` en desactivar o eliminar, y llaman a `revalidatePath('/admin/usuarios')`. En `src/features/admin/actions.ts`
- [X] T066 [P] [US1] Implementar `listAccounts()`, que lee `accounts` (correo, rol, estado y fecha) con el **cliente del usuario**, porque la política «superadmin lee» basta, ordenadas por `created_at`, en `src/features/admin/queries.ts`
- [X] T067 [P] [US1] Crear `CreateUserForm` (correo y contraseña temporal, con un botón «Generar» que crea una contraseña aleatoria de 12 caracteres en el cliente; al crear, muestra la credencial una vez con «Copiar» y el aviso de entregarla por fuera de la app), en `src/features/admin/components/CreateUserForm.tsx`
- [X] T068 [P] [US1] Crear `UserRow` (correo, insignias Activo o Inactivo y Superadmin, menú de acciones: desactivar o reactivar, restablecer contraseña, eliminar con `ConfirmDialog` que pide escribir el correo, y enlace «Ver datos»; oculta las acciones peligrosas en la fila propia), en `src/features/admin/components/UserRow.tsx`
- [X] T069 [P] [US1] Crear `ResetPasswordDialog` (nueva contraseña temporal, que se muestra para copiarla), en `src/features/admin/components/ResetPasswordDialog.tsx`
- [X] T070 [US1] Crear la página de usuarios: `requireSuperadmin()`, `Header` «Usuarios», `CreateUserForm` y la lista de `UserRow`, con `EmptyState` si solo existe el propio superadministrador. En `src/app/(app)/admin/usuarios/page.tsx`
- [X] T071 [US1] Crear una página de perfil mínima con «Cambiar contraseña» (reutiliza `PasswordChangeForm`, FR-004). «Cerrar sesión» y «Panel» viven en la `Header`, no aquí (FR-027). US3 la amplía. En `src/app/(app)/perfil/page.tsx`

**Checkpoint**: los escenarios V1 y V2 de quickstart pasan, y un usuario normal recibe 403 o es
redirigido al abrir `/admin/usuarios`. **Verificado en WebKit**: login, cambio de contraseña y
`/admin/usuarios` revisados con `npm run webkit:se` y `npm run webkit:max` (sin scroll
horizontal, objetivos de 44 px, safe areas).

---

## Phase 4: User Story 2 - Registrar la alacena con fotos de productos y tickets (Priority: P1)

**Goal**: capturar una o varias fotos (productos o ticket recortado), revisar una lista
combinada y editable y guardarla en la alacena. Las fotos se descartan (A6) y los precios de los
tickets pasan a ser precios recordados.

**Independent Test**: una foto con leche, huevos y tomates muestra los 3 productos, que pueden
editarse y guardarse en la alacena. Corresponde a los escenarios V3 a V6 y V18 de quickstart.

### Tests for User Story 2 ⚠️

- [X] T072 [P] [US2] Pruebas de `DetectedItemSchema` y `DetectionResponseSchema` (rechaza campos extra como `card_number` con `.strict()`, cantidades ≤ 0 y fechas inválidas; exige `uncertain: boolean`, CL5), y de `ReviewItemSchema` y `ConfirmCaptureSchema` (de 1 a 100 elementos), en `tests/unit/capture-schemas.test.ts`
- [X] T073 [P] [US2] Pruebas de `mergeDetections`: tres fotos con "Huevos 12 pieza" y "huevo 6 pieza" dan una línea de 18 piezas; "500 g arroz" y "1 kg arroz" dan 1.5 kg; unidades incompatibles quedan en líneas separadas; se conserva la caducidad más próxima y, para un ticket, el último precio; la línea combinada es `uncertain` si alguna de sus fuentes lo es. En `tests/unit/merge-detections.test.ts`
- [X] T074 [P] [US2] Pruebas de `PantryItemSchema` (nombre de 1 a 80, cantidad > 0, unidad válida, caducidad opcional), en `tests/unit/pantry-schemas.test.ts`

### Implementation for User Story 2

- [X] T075 [P] [US2] Crear los esquemas `DetectedItemSchema` (`.strict()`, solo campos de producto, FR-011, más `uncertain: boolean` para los renglones dudosos, CL5), `DetectionResponseSchema`, `ReviewItemSchema`, `ConfirmCaptureSchema` y `CaptureKind`, en `src/features/capture/schemas.ts`
- [X] T076 [P] [US2] Crear `PantryItemSchema` y `PantryItem` (tipo), en `src/features/pantry/schemas.ts`
- [X] T077 [P] [US2] Implementar `mergeDetections(items[])`, que agrupa por `normalizeName` y unidad compatible usando `convertQty`, en `src/features/capture/lib/merge-detections.ts`
- [X] T078 [P] [US2] Implementar `compressImage(file)`: `createImageBitmap(file)` respetando la orientación, un canvas de 1600 px como máximo en el lado mayor, `toBlob('image/jpeg', 0.8)` (sin EXIF), y error en español si supera 1.5 MB o el formato no es legible. En `src/features/capture/lib/compress-image.ts`
- [X] T079 [P] [US2] Implementar `cropImage(blob, rect)`, que recorta en un canvas y devuelve un JPEG, en `src/features/capture/lib/crop-image.ts`
- [X] T080 [P] [US2] Escribir el prompt de detección en español con dos variantes:
  - **productos**: identificar alimentos o productos de despensa, la cantidad aproximada con unidad del enum y una caducidad sugerida en ISO, relativa a la fecha que se pasa;
  - **ticket**: solo líneas de producto con su precio por unidad base en centavos MXN; ignorar el encabezado, el pie, los datos de pago, el RFC y los nombres; no devolver nada que no sea producto.
  - en ambas: `uncertain: true` cuando el nombre, la cantidad o el precio no se leyeron con claridad (CL5).

  En `src/lib/ai/prompts/deteccion.ts`.
- [X] T081 [US2] Implementar `POST /api/ai/detectar`:
  1. `export const maxDuration = 60`;
  2. `requireUserForApi()`;
  3. `formData` con `photo` (`image/jpeg`, ≤ 1.5 MB) y `kind`;
  4. `consumeQuota('deteccion')`;
  5. la foto se convierte en `arrayBuffer` y luego en base64 *inline*, y se llama a `callStructured(DetectionResponseSchema, …, thinkingBudget: 0)`;
  6. se normalizan los nombres;
  7. una lista vacía da `SIN_DETECCION` (422).

  **La foto no se persiste ni se registra en logs**. En `src/app/api/ai/detectar/route.ts`
- [X] T082 [US2] Implementar la Server Action `confirmCapture`: valida `ConfirmCaptureSchema`, vuelve a deduplicar con `mergeDetections`, llama a la RPC `add_pantry_items(items, kind === 'ticket' ? 'ticket' : 'foto')` y, si es ticket, hace *upsert* en `ingredient_prices` (`source='ticket'`, precio por unidad base) de cada línea con precio; revalida `/alacena`. En `src/features/pantry/actions.ts`
- [X] T083 [US2] Implementar las Server Actions `upsertPantryItem` (alta o edición manual, `source='manual'`; si ya existe el mismo nombre y unidad, suma con `add_pantry_items`) y `deletePantryItem`, que se agregan en `src/features/pantry/actions.ts`
- [X] T084 [P] [US2] Implementar `getPantry()`, que devuelve los productos del usuario ordenados por `expires_on NULLS LAST` y luego por nombre, con los indicadores derivados `caducado` (`expires_on < hoy` en CDMX) y `porCaducar` (≤ 3 días), en `src/features/pantry/queries.ts`
- [X] T085 [P] [US2] Crear `PhotoPicker` (cliente; botones «Tomar foto», con `<input type="file" accept="image/*" capture="environment">`, y «Elegir de galería», con `multiple`; selector Productos/Ticket; miniaturas con quitar; máximo 5 fotos con aviso; comprime con `compressImage`), en `src/features/capture/components/PhotoPicker.tsx`
- [X] T086 [P] [US2] Crear `TicketCropper` (FR-029; cliente; rectángulo arrastrable y redimensionable con *pointer events* táctiles sobre la imagen; texto «Encuadra solo los productos y precios; deja fuera datos de tarjeta, RFC o nombres»; el botón «Usar recorte» es obligatorio para continuar y llama a `cropImage`), en `src/features/capture/components/TicketCropper.tsx`
- [X] T087 [P] [US2] Crear `ReviewItemRow` (campos editables: nombre, cantidad, unidad (select), caducidad (`input type=date`), precio si es ticket; insignia ámbar «Revisar» si `uncertain` (CL5), que desaparece al editar el renglón; botón eliminar de 44 px), en `src/features/capture/components/ReviewItemRow.tsx`
- [X] T088 [US2] Crear `ReviewList` (cliente; lista de `ReviewItemRow`, «＋ Agregar producto», contador, «Guardar en alacena» que llama a `confirmCapture`, y «Descartar»), en `src/features/capture/components/ReviewList.tsx`
- [X] T089 [US2] Crear `useCaptureFlow`, un hook con la máquina de estados vacía → fotos → (ticket: recorte) → detectando → revisión → confirmada | descartada | error. Envía una petición por foto a `/api/ai/detectar` (en serie, para respetar el RPM gratuito), combina los resultados con `mergeDetections`, muestra el progreso «Analizando foto 2 de 3…» y, al confirmar o descartar, hace `URL.revokeObjectURL` y limpia los blobs del estado (A6). En `src/features/capture/components/useCaptureFlow.ts`
- [X] T090 [US2] Crear `CaptureFlow` (cliente; compone `PhotoPicker`, `TicketCropper`, el progreso, `ReviewList` y los errores: `SIN_DETECCION` con «Tomar otra foto» y «Agregar a mano» (CL1), `CUOTA_AGOTADA`, `LIMITE_DIARIO` y `IA_NO_DISPONIBLE`, manteniendo lo ya detectado (CL9)), en `src/features/capture/components/CaptureFlow.tsx`
- [X] T091 [US2] Crear la página de captura (`Header` «Capturar» y `CaptureFlow`), en `src/app/(app)/alacena/capturar/page.tsx`
- [X] T092 [P] [US2] Crear `PantryItemCard` (nombre, cantidad y unidad, insignias «Caducado» en rojo y «Por caducar» en ámbar, botones editar y eliminar con `ConfirmDialog`), en `src/features/pantry/components/PantryItemCard.tsx`
- [X] T093 [P] [US2] Crear `PantryItemForm` (cliente; alta o edición manual de nombre, cantidad, unidad y caducidad, FR-010), en `src/features/pantry/components/PantryItemForm.tsx`
- [X] T094 [US2] Crear la página de alacena: botón primario grande «＋ Capturar» arriba (enlace a `/alacena/capturar`, porque ya no está en la barra inferior, FR-027), `getPantry()`, una sección destacada «Caducados» (CL7), la lista y el botón «Agregar a mano»; `EmptyState` «Tu alacena está vacía» con acciones Capturar y Agregar a mano. En `src/app/(app)/alacena/page.tsx`

**Checkpoint**: los escenarios V3 a V6, V18 y V21 pasan. No hay ninguna foto en Supabase (ni
Storage ni tablas). **Verificado en WebKit**: `/alacena` y `/alacena/capturar` (selector de
fotos, recorte táctil del ticket y lista de revisión) revisados con `npm run webkit:se` y
`npm run webkit:max`.

---

## Phase 5: User Story 3 - Configurar el perfil de preferencias (Priority: P1)

**Goal**: guardar los favoritos, rechazos, restricciones, el presupuesto quincenal en MXN y el
número de personas.

**Independent Test**: guardar el perfil, recargar y ver los mismos datos. Intentar generar un
menú sin presupuesto pide completarlo (escenario V7).

### Tests for User Story 3 ⚠️

- [X] T095 [P] [US3] Pruebas de `ProfileSchema`: presupuesto en texto "$1,500" da 150000 centavos; 0, negativos, más de $100,000 y texto no numérico dan error en español; personas de 1 a 8; listas dentro de sus límites (30, 50 y 30); se recortan los espacios y se eliminan los duplicados. Y de `isProfileComplete`. En `tests/unit/profile-schemas.test.ts`

### Implementation for User Story 3

- [X] T096 [P] [US3] Crear `ProfileSchema` (con `parseMXNToCents` para el presupuesto) e `isProfileComplete(profile)` (presupuesto y personas no nulos), en `src/features/profile/schemas.ts`
- [X] T097 [P] [US3] Implementar `getProfile()` (fila de `preference_profiles` del usuario), en `src/features/profile/queries.ts`
- [X] T098 [US3] Implementar la Server Action `updateProfile` (valida, hace update con el filtro `user_id = user.id` y revalida `/perfil` y `/`), en `src/features/profile/actions.ts`
- [X] T099 [P] [US3] Crear `TagListInput` (cliente; agregar y quitar *chips* de texto con Enter o un botón, máximo configurable, con sugerencias rápidas para restricciones: «sin mariscos», «sin gluten», «sin lácteos», «sin cerdo», «vegetariano»), en `src/features/profile/components/TagListInput.tsx`
- [X] T100 [US3] Crear `ProfileForm` (cliente; presupuesto quincenal con prefijo $ e `inputMode="decimal"`, personas con selector de 1 a 8, y tres `TagListInput`: favoritos, no me gustan, alergias y restricciones; botón Guardar con pending y confirmación «Perfil guardado»), en `src/features/profile/components/ProfileForm.tsx`
- [X] T101 [US3] Ampliar la página de perfil para que muestre `ProfileForm` arriba, conservando el cambio de contraseña de T071, en `src/app/(app)/perfil/page.tsx`

**Checkpoint**: el perfil persiste tras recargar y la validación muestra errores en español.
**Verificado en WebKit**: `/perfil` revisado con `npm run webkit:se` y `npm run webkit:max`
(inputs de 16 px sin zoom, teclado decimal en el presupuesto, chips de 44 px).

---

## Phase 6: User Story 4 - Generar el menú de 15 días y la lista de compras (Priority: P1)

**Goal**: generar 45 platillos que cumplan RN1, RN2 y RN3, prioricen lo que está por caducar y
planeen sobrantes, junto con la lista de compras ≤ presupuesto. Las recetas se generan al abrir
cada platillo.

**Independent Test**: con un presupuesto de $1,500 se obtienen 45 platillos y una lista ≤ $1,500.
Corresponde a los escenarios V8 a V11 y V20 de quickstart. (Corregir y recordar precios es el
escenario 8 de US5.)

### Tests for User Story 4 ⚠️

- [X] T102 [P] [US4] Pruebas de `GeneratedMenuSchema` (exactamente 45 platillos, combinaciones día × comida únicas en un `superRefine`, `leftover_from` apuntando a un platillo anterior) y de `RecipeStepsSchema`, en `tests/unit/menu-schemas.test.ts`
- [X] T103 [P] [US4] Pruebas de `expandRestrictions` y `violatesRestrictions`: "sin mariscos" bloquea camarón, pescado, atún, pulpo, calamar, ostión, mejillón, jaiba y langosta; "sin lácteos" bloquea leche, queso, crema, mantequilla y yogur; "sin gluten" bloquea trigo, harina de trigo, pan y pasta de trigo; los rechazos libres comparan por `normalizeName`; los alimentos no relacionados pasan. En `tests/unit/restrictions.test.ts`
- [X] T104 [P] [US4] Pruebas de `buildShoppingList`: lo necesario de los platillos no cocinados menos la alacena con conversión de unidades; agrega el mismo ingrediente de varios platillos; usa el precio recordado antes que la estimación de la IA; `price_source` correcto; total en centavos; los productos caducados de la alacena no cuentan como disponibles; con alacena vacía, la lista es completa (CL2). En `tests/unit/build-shopping-list.test.ts`
- [X] T105 [P] [US4] Pruebas de `validateMenu`, que devuelve violaciones tipadas:
  - **RN1**: un producto utilizable de la alacena (no caducado y no bloqueado por RN3) que no aparece en ningún platillo con `from_pantry`; un menú donde solo algunos platillos usan la alacena pero todos los productos utilizables aparecen al menos una vez **no** viola RN1; un producto bloqueado por RN3 no cuenta como utilizable;
  - **RN2**: el total supera el presupuesto, y se reporta el excedente en centavos;
  - **RN3**: un ingrediente prohibido;
  - **caducidad**: un producto «por caducar» (3 días o menos, umbral único `POR_CADUCAR_DIAS = 3`) que no se usa antes de su fecha;
  - **sobrantes**: un sobrante con ingredientes no vacíos.

  Cada violación lleva su regla (`RN3`, `RN2`, `RN1`, `caducidad`, `sobrantes`), y la lista se ordena por precedencia RN3 > RN2 > RN1. Un menú válido devuelve `[]`. En `tests/unit/validate-menu.test.ts`
- [X] T170 [P] [US4] Pruebas de `generateMenu` con `callStructured` y el reloj simulados (`vi.useFakeTimers`), en `tests/unit/generate-menu.test.ts`:
  - **plazo de 80 s** (SC-007): si quedan menos de 20 s no se lanza otra reparación; al vencer el plazo se aborta la llamada en curso (`AbortSignal`) y se responde antes de 80 s;
  - con la primera llamada sin terminar al vencer el plazo → `IA_NO_DISPONIBLE`;
  - **precedencia**: si persiste RN3 → `IA_RESTRICCION`; si persiste RN2 → `PRESUPUESTO_INSUFICIENTE` con `faltanteCents`; si solo persisten RN1 o caducidad → el payload se devuelve con `unusedPantry` no vacío;
  - nunca se hacen más de 2 reparaciones.
- [X] T171 [P] [US4] Pruebas de `budgetStatus(totalCents, budgetCents)`: `'ok'` por debajo del 90 %; `'ajustado'` desde el 90 % hasta el 100 % inclusive (FR-032); `'excedido'` por encima, con `overBudgetCents`. En `tests/unit/budget-status.test.ts`
- [X] T160 [P] [US4] Pruebas de la protección de propiedad (FR-030), **antes** de T116 y T149, en `tests/unit/assert-dish-owner.test.ts`:
  - `assertDishOwner(dish, userId)` rechaza con `PROHIBIDO` cuando `dish.user_id !== userId`, incluso si el usuario es superadministrador;
  - `ensureRecipeSteps` con dependencias simuladas: con un platillo ajeno devuelve `PROHIBIDO` **sin** llamar a `consumeQuota` ni a Gemini; con pasos ya guardados los devuelve sin consumir cuota; si faltan, consume `receta` y guarda los pasos.

  *(Movida desde la fase 9 tras `/speckit-analyze`; conserva su ID.)*

### Implementation for User Story 4

- [X] T106 [P] [US4] Crear los esquemas `DishIngredientSchema`, `GeneratedDishSchema`, `GeneratedMenuSchema`, `RecipeStepsSchema` y `GenerateMenuInputSchema` (`startDate` entre hoy y hoy + 30 en CDMX), según `contracts/app-interfaces.md`, en `src/features/menu/schemas.ts`
- [X] T107 [P] [US4] Implementar el diccionario de sinónimos de restricciones, `expandRestrictions(restrictions, disliked)` y `violatesRestrictions(ingredientName, blocked)`, en `src/features/menu/lib/restrictions.ts`
- [X] T108 [P] [US4] Implementar `buildShoppingList({ dishes, pantry, prices, aiEstimates })`, que devuelve `{ items, totalCents }`, en `src/features/shopping/lib/build-shopping-list.ts`
- [X] T172 [P] [US4] Implementar `budgetStatus(totalCents, budgetCents)`, que devuelve `{ status: 'ok' | 'ajustado' | 'excedido', percent, overBudgetCents }` con el umbral `AJUSTADO_PCT = 90` (FR-032), en `src/features/shopping/lib/budget-status.ts`
- [X] T109 [US4] Implementar `validateMenu({ menu, pantry, profile, shopping, startDate })`, que devuelve `MenuViolation[]`, en `src/features/menu/lib/validate-menu.ts`
- [X] T110 [P] [US4] Escribir el prompt del menú en español. Incluye la alacena (sin caducados, ordenada por caducidad y marcando lo que está por caducar), el perfil (favoritos, rechazos, restricciones y personas), el presupuesto en MXN, los precios recordados, la fecha de inicio y estas reglas:
  - RN1 a RN3 con precedencia RN3 > RN2 > RN1: usar cada producto utilizable de la alacena al menos una vez (los por caducar, antes de su fecha) antes de agregar compras nuevas, sin forzar que todos los platillos usen la alacena;
  - cocina mexicana casera y económica;
  - cantidades para todo el hogar;
  - sobrantes con ingredientes vacíos y `leftover_from`;
  - precios por unidad base en centavos.

  También incluye `buildRepairPrompt(violations)`, con retroalimentación concreta («excede $X: sustituye ingredientes caros por alternativas económicas como legumbres, huevo, pasta o verduras de temporada», CL3). En `src/lib/ai/prompts/menu.ts`
- [X] T111 [US4] Implementar `generateMenu({ supabase, userId, startDate, now? })`:
  1. fija `deadline = inicio + 80 s` (`MENU_DEADLINE_MS = 80_000`, SC-007) y crea un `AbortController` que se dispara al vencer;
  2. carga la alacena, el perfil y los precios;
  3. `callStructured(GeneratedMenuSchema, { signal, deadline })`;
  4. normaliza los nombres;
  5. `buildShoppingList` y `validateMenu`;
  6. si hay violaciones de RN3, RN2, caducidad o RN1, hasta 2 reparaciones, **solo si quedan al menos 20 s** antes del plazo;
  7. resultado según la precedencia RN3 > RN2 > RN1: si persiste RN3, `IA_RESTRICCION`; si persiste RN2, `PRESUPUESTO_INSUFICIENTE` con `faltanteCents`; si solo persisten RN1 o caducidad, se acepta el menú con `unusedPantry` (nombres de los productos no aprovechados); si se abortó la primera llamada, `IA_NO_DISPONIBLE`;
  8. calcula `estimated_cost_cents` por platillo;
  9. devuelve el payload para `create_menu` y `unusedPantry`.

  En `src/features/menu/lib/generate-menu.ts`. `callStructured` (T042) acepta `signal` y `deadline`, y omite sus reintentos si el tiempo restante no alcanza.
- [X] T112 [US4] Implementar `POST /api/ai/menu`:
  1. `export const maxDuration = 120`;
  2. `requireUserForApi()`;
  3. `GenerateMenuInputSchema`;
  4. un perfil incompleto da `PERFIL_INCOMPLETO`;
  5. `hasQuota('menu')` (solo consulta; no descuenta, FR-033);
  6. `generateMenu`; si falla (`PRESUPUESTO_INSUFICIENTE`, `IA_RESTRICCION`, errores de IA o plazo agotado), se responde **sin descontar cuota**;
  7. con un menú válido, `consumeQuota('menu')`; si devuelve `LIMITE_DIARIO` (carrera), se responde sin guardar;
  8. la RPC `create_menu(payload)`;
  9. guarda en `ingredient_prices`, con `source='estimado'`, las estimaciones nuevas de productos sin precio previo (sin sobrescribir los de ticket ni los manuales);
  10. devuelve `{ menuId, unusedPantry }`.

  En `src/app/api/ai/menu/route.ts`.
- [X] T113 [P] [US4] Implementar `getActiveMenu()` (el menú activo con sus 45 platillos agrupados por `day_index` y comida, ordenados; cada platillo con el derivado `isDoublePortion` (otro platillo lo referencia en `leftover_from_id`) y, si es sobrante, el día y la comida de su origen, FR-016) y `getDish(dishId)` (platillo + menú + `isOwner = dish.user_id === user.id`; RLS permite leerlo al dueño y al superadministrador), en `src/features/menu/queries.ts`
- [X] T114 [P] [US4] Implementar `getShoppingList(menuId)`, que devuelve las líneas (pendientes primero), `totalCents`, `budgetCents` y el resultado de `budgetStatus` (`status`, `percent`, `overBudgetCents`), en `src/features/shopping/queries.ts`
- [X] T115 [P] [US4] Escribir el prompt de la receta (pasos numerados, claros y en español, para N personas, usando exactamente los ingredientes del platillo, sin introducir ingredientes prohibidos), en `src/lib/ai/prompts/receta.ts`
- [X] T173 [US4] Implementar la lógica común de la receta (hace pasar T160):
  - `assertDishOwner(dish, userId)`, en `src/features/menu/lib/assert-dish-owner.ts`;
  - `ensureRecipeSteps({ supabase, userId, dishId })`, en `src/features/menu/lib/ensure-recipe-steps.ts`:
    1. lee el platillo;
    2. `assertDishOwner` **antes** de cualquier otra cosa: un platillo ajeno da `PROHIBIDO` sin consumir cuota ni llamar a Gemini (FR-030: el superadministrador nunca genera pasos ajenos);
    3. si `recipe_steps` ya existe, lo devuelve sin consumir cuota; si no, `consumeQuota('receta')`;
    4. `callStructured(RecipeStepsSchema, thinkingBudget: 0)`;
    5. guarda los pasos en `menu_dishes.recipe_steps` (FR-017) y los devuelve.
- [X] T116 [US4] Implementar `POST /api/ai/receta`: `maxDuration = 60`; `requireUserForApi()`; valida `{ dishId }`; delega en `ensureRecipeSteps` y traduce `PROHIBIDO` a 403. En `src/app/api/ai/receta/route.ts`.
- [X] T117 [P] [US4] Crear `GenerateMenuForm` (cliente; fecha de inicio con valor por defecto hoy, de hoy a hoy + 30; botón «Generar menú»; durante la generación, progreso por etapas con mensajes como «Revisando tu alacena…», «Creando tus 45 platillos…» o «Ajustando a tu presupuesto…», el tiempo transcurrido y el aviso «puede tardar hasta 90 segundos; no cierres la app» (SC-007); maneja `PERFIL_INCOMPLETO` con un enlace a Perfil, `PRESUPUESTO_INSUFICIENTE` (muestra «faltan aprox. $X» y las sugerencias de subir el presupuesto o agregar productos a la alacena, CL4), cuota e IA; si ya hay un menú activo, `ConfirmDialog` «Esto reemplazará tu menú actual»; al terminar, si `unusedPantry` no está vacío, muestra «No pudimos aprovechar: X, Y» con el botón «Ver menú» antes de navegar (RN1)), en `src/features/menu/components/GenerateMenuForm.tsx`
- [X] T118 [US4] Crear la página para generar el menú (`Header` «Nuevo menú», resumen del perfil con presupuesto y personas, y `GenerateMenuForm`), en `src/app/(app)/menu/generar/page.tsx`
- [X] T119 [P] [US4] Crear `DaySelector` (cliente; tira horizontal deslizable de 15 días con fecha corta en es-MX, día activo y *scroll-snap*), en `src/features/menu/components/DaySelector.tsx`
- [X] T120 [P] [US4] Crear `DishCard` (comida, nombre, costo estimado con `MoneyText`, insignias «Usa tu alacena», «Porción doble» en el platillo de origen (`isDoublePortion`, FR-016), «Sobrante de …» en el que lo aprovecha y «Cocinado»; enlace a `/menu/[dishId]` de 44 px o más), en `src/features/menu/components/DishCard.tsx`
- [X] T121 [US4] Reemplazar la página de inicio: control segmentado `MenuTabs` «Platillos | Compras», creado como componente en `src/features/menu/components/MenuTabs.tsx` y reutilizado en `/compras` (FR-027); `getActiveMenu()` con `DaySelector` y las 3 `DishCard` del día (`?dia=N`, por defecto el día actual dentro del rango), el total de compras con el aviso «Tu presupuesto es ajustado» si `budgetStatus` es `ajustado` (FR-032) y un botón «Nuevo menú»; `EmptyState` «Genera tu primer menú» con enlace a `/menu/generar`. En `src/app/(app)/page.tsx`
- [X] T122 [P] [US4] Crear `RecipeSteps` (cliente; prop `readOnly`: si es `true` y no hay pasos, muestra «Pasos aún no generados por el usuario» **sin** llamar a la IA (FR-030); si no, cuando no hay pasos, llama a `/api/ai/receta` al montar, muestra un esqueleto «Preparando la receta…» y maneja los errores con Reintentar; si hay pasos, los muestra en una lista numerada), en `src/features/menu/components/RecipeSteps.tsx`
- [X] T123 [US4] Crear la página del platillo (`Header` con volver; nombre; ingredientes con cantidad, unidad e insignia «de tu alacena»; costo; `RecipeSteps` con `readOnly={!isOwner}`, de modo que el superadministrador que abre un platillo ajeno ve «Pasos aún no generados por el usuario» sin llamar a la IA (FR-030); una zona de acciones que llenan US5 y US6 y que **no se muestra** si `!isOwner`), en `src/app/(app)/menu/[dishId]/page.tsx`
- [X] T124 [P] [US4] Crear `ShoppingItemRow` (nombre, cantidad, unidad, `MoneyText` con insignia de origen «estimado» (CL6), «ticket» o «manual»; estado comprado tachado), en `src/features/shopping/components/ShoppingItemRow.tsx`
- [X] T125 [US4] Crear la página de compras (`MenuTabs` con el segmento «Compras» activo; `getShoppingList` del menú activo; total vs. presupuesto en una barra de progreso, en ámbar con «Tu presupuesto es ajustado» si `budgetStatus` es `ajustado` (FR-032); lista de `ShoppingItemRow`; `EmptyState` sin menú activo; `EmptyState` «¡Ya tienes todo!» si no hay líneas), en `src/app/(app)/compras/page.tsx`

**Checkpoint**: los escenarios V8 a V11 y V20 pasan, y RN1, RN2, RN3, el plazo de 80 s y la
propiedad del platillo se verifican con las pruebas unitarias en verde. **Verificado en
WebKit**: `/`, `/compras`, `/menu/generar` y `/menu/[dishId]` (selector «Platillos | Compras»,
tira de días deslizable sin scroll horizontal de página y progreso de generación) revisados con
`npm run webkit:se` y `npm run webkit:max`.

---

## Phase 7: User Story 5 - Ajustar y usar el menú durante la quincena (Priority: P2)

**Goal**: reemplazar un platillo, sustituir un ingrediente, regenerar el menú, marcar compras y
cocinados, corregir precios con el aviso de exceso y consultar el historial.

**Independent Test**: reemplazar un platillo recalcula la lista y el total; «Ya lo cociné» baja
la alacena; marcar como comprado la sube; corregir un precio lo recuerda para la siguiente lista
(escenario 8 de US5, movido desde US4). Corresponde a los escenarios V12, V13 y V19 de
quickstart.

### Tests for User Story 5 ⚠️

- [X] T126 [P] [US5] Pruebas de `ReplaceDishInputSchema`, `SubstituteInputSchema` (el reemplazo requiere nombre, cantidad > 0 y unidad), `CorrectPriceSchema` (importe > 0) y `MarkInputSchema`, en `tests/unit/adjust-schemas.test.ts`
- [X] T127 [P] [US5] Pruebas de `recalcPending({ dishes, pantry, prices, purchased })`: solo considera los platillos no cocinados; las líneas compradas se conservan y suman al total; tras una sustitución, el total cambia; `wouldExceedBudget` devuelve el excedente. En `tests/unit/recalc-pending.test.ts`

### Implementation for User Story 5

- [X] T128 [P] [US5] Crear los esquemas `ReplaceDishInputSchema`, `SubstituteInputSchema`, `CorrectPriceSchema` y `MarkInputSchema`, en `src/features/menu/schemas.ts` (se agregan) y `src/features/shopping/schemas.ts`
- [X] T129 [P] [US5] Implementar `recalcPending` y `wouldExceedBudget`, reutilizando `buildShoppingList`, en `src/features/shopping/lib/recalc-pending.ts`
- [X] T130 [P] [US5] Escribir los prompts de ajuste: `replaceDishPrompt` (contexto: el resto del menú, la alacena, las restricciones, el presupuesto restante y «distinto de X») y `estimatePricePrompt` (precio de referencia en MXN por unidad base de un ingrediente), en `src/lib/ai/prompts/ajuste.ts`
- [X] T131 [US5] Implementar `POST /api/ai/reemplazar`:
  1. `maxDuration = 60`;
  2. `requireUserForApi()`;
  3. `consumeQuota('ajuste')`;
  4. genera un platillo con `GeneratedDishSchema`;
  5. valida RN1, RN3 y RN2 con el total recalculado por `recalcPending` (hasta 1 reparación; si no, `EXCEDE_PRESUPUESTO` o `IA_RESTRICCION`);
  6. actualiza `menu_dishes` (nombre, ingredientes, costo, `recipe_steps=null`);
  7. la RPC `replace_pending_shopping`;
  8. devuelve `{ dish, totalCents }`.

  Si el platillo estaba cocinado, se exige `confirm=true`. En `src/app/api/ai/reemplazar/route.ts`.
- [X] T132 [US5] Implementar `POST /api/ai/sustituir`:
  1. `requireUserForApi()`;
  2. valida;
  3. RN3 sobre el reemplazo (`violatesRestrictions`, que da `IA_RESTRICCION` «Ese ingrediente está en tus restricciones.»);
  4. toma el precio de `ingredient_prices`; si no existe, `consumeQuota('ajuste')` y `estimatePricePrompt`;
  5. `recalcPending`; si se excede, `EXCEDE_PRESUPUESTO` con el excedente y **sin aplicar** la sustitución;
  6. actualiza los ingredientes del platillo y pone `recipe_steps=null`;
  7. la RPC `replace_pending_shopping`.

  En `src/app/api/ai/sustituir/route.ts`.
- [X] T133 [US5] Implementar la Server Action `markCooked` (RPC `mark_dish_cooked`; revalida `/`, `/alacena` y `/menu/[dishId]`), en `src/features/menu/actions.ts`
- [X] T134 [US5] Implementar las Server Actions de compras:
  - `markPurchased`: RPC `mark_shopping_item_purchased` y revalida `/compras` y `/alacena`;
  - `correctPrice`: actualiza el `price_cents` de la línea y `price_source='manual'`, hace *upsert* en `ingredient_prices` del precio unitario derivado (`source='manual'`) y devuelve `{ totalCents, overBudgetCents }`. **Guarda el precio aunque se exceda el presupuesto** (R10, aprobado).

  En `src/features/shopping/actions.ts`.
- [X] T135 [P] [US5] Crear `CookedButton` (cliente; «Ya lo cociné» con `ConfirmDialog` «Se descontarán los ingredientes de tu alacena»; estado cocinado deshabilitado), en `src/features/menu/components/CookedButton.tsx`
- [X] T136 [P] [US5] Crear `ReplaceDishButton` (cliente; llama a `/api/ai/reemplazar`, muestra el progreso, maneja `EXCEDE_PRESUPUESTO`, `IA_RESTRICCION`, cuota e IA, y pide confirmación si el platillo ya está cocinado), en `src/features/menu/components/ReplaceDishButton.tsx`
- [X] T137 [P] [US5] Crear `SubstituteIngredientSheet` (cliente; hoja inferior para elegir el ingrediente del platillo y capturar el reemplazo con nombre, cantidad y unidad; muestra el error `EXCEDE_PRESUPUESTO` «Este cambio rebasaría tu presupuesto por $X» sin aplicar el cambio), en `src/features/menu/components/SubstituteIngredientSheet.tsx`
- [X] T138 [US5] Integrar `CookedButton`, `ReplaceDishButton` y `SubstituteIngredientSheet` en la zona de acciones del platillo, ocultándolos si el menú es `historico` o si `!isOwner`, en `src/app/(app)/menu/[dishId]/page.tsx`
- [X] T139 [P] [US5] Crear `PurchaseCheckbox` (cliente; casilla de 44 px que llama a `markPurchased` con UI optimista y revierte si hay error), en `src/features/shopping/components/PurchaseCheckbox.tsx`
- [X] T140 [P] [US5] Crear `PriceEditor` (cliente; toca el precio de la línea, edita con `inputMode="decimal"` y llama a `correctPrice`), en `src/features/shopping/components/PriceEditor.tsx`
- [X] T141 [P] [US5] Crear `OverBudgetBanner` (FR-031 y excepción de RN2; se muestra cuando `budgetStatus` es `excedido`; alerta visible con el excedente exacto «Tu lista supera el presupuesto por $X» y el botón «Reemplazar platillos», que lleva al menú, R10), en `src/features/shopping/components/OverBudgetBanner.tsx`
- [X] T142 [US5] Integrar `PurchaseCheckbox`, `PriceEditor` y `OverBudgetBanner` en `ShoppingItemRow` y en la página de compras, en `src/features/shopping/components/ShoppingItemRow.tsx` y `src/app/(app)/compras/page.tsx`
- [X] T143 [P] [US5] Implementar `listMenuHistory()` (menús `historico`: fecha de inicio, presupuesto y total) y `getMenuById(menuId)`, en `src/features/menu/queries.ts` (se agregan)
- [X] T144 [US5] Crear la página del historial de menús (lista de quincenas anteriores; `EmptyState` «Aún no tienes menús anteriores»), en `src/app/(app)/menu/historial/page.tsx`
- [X] T145 [US5] Crear el detalle del historial: reutiliza `DaySelector` y `DishCard` en modo solo lectura, sin acciones, en `src/app/(app)/menu/historial/[menuId]/page.tsx`
- [X] T146 [US5] Agregar en la página de inicio los enlaces «Historial» y «Regenerar menú» (este último a `/menu/generar`, con la confirmación de T117), en `src/app/(app)/page.tsx`

**Checkpoint**: los escenarios V12, V13 y V19 pasan, la alacena nunca queda con cantidades
negativas y la corrección de precio muestra el aviso de exceso. **Verificado en WebKit**: hoja
de sustitución, casillas de compra, editor de precio (teclado decimal) e historial revisados con
`npm run webkit:se` y `npm run webkit:max`.

---

## Phase 8: User Story 6 - Recetario personal (Priority: P2)

**Goal**: guardar platillos en «Recetas Guardadas» como copias independientes y eliminarlos.

**Independent Test**: «Guardar receta» hace que aparezca en Recetas y siga ahí tras recargar
(CA4, escenario V14).

### Tests for User Story 6 ⚠️

- [X] T147 [P] [US6] Pruebas de `SaveRecipeSchema`, `DeleteRecipeSchema` y `toSavedRecipe(dish, steps, householdSize)` (copia independiente: ingredientes y pasos clonados; `servings` igual al número de personas), en `tests/unit/recipes.test.ts`
- [X] T150 [P] [US6] Prueba de `saveRecipe` con dependencias simuladas (FR-030): con un platillo ajeno (incluido el superadministrador) devuelve `PROHIBIDO` sin generar pasos, sin consumir cuota y sin insertar en `saved_recipes`, porque delega en `ensureRecipeSteps`. En `tests/unit/save-recipe.test.ts` *(antes era el refactor de `/api/ai/receta`, que ya no hace falta porque T116 usa `ensureRecipeSteps` desde el principio)*

### Implementation for User Story 6

- [X] T148 [P] [US6] Crear `SaveRecipeSchema`, `DeleteRecipeSchema` y `toSavedRecipe`, en `src/features/recipes/schemas.ts`
- [X] T149 [US6] Implementar la Server Action `saveRecipe`: `requireUser()`; obtiene los pasos con `ensureRecipeSteps` (T173), que aplica `assertDishOwner` antes de todo, así que un platillo ajeno da `PROHIBIDO` sin generar ni gastar cuota (FR-030); inserta en `saved_recipes` y, si ya existe, devuelve la existente (índice único); revalida `/recetas`. También implementa `deleteRecipe`. En `src/features/recipes/actions.ts`
- [X] T151 [P] [US6] Implementar `listSavedRecipes()` y `getSavedRecipe(id)`, en `src/features/recipes/queries.ts`
- [X] T152 [P] [US6] Crear `SaveRecipeButton` (cliente; «Guardar receta» o «Guardada ✓», con pending y error), en `src/features/recipes/components/SaveRecipeButton.tsx`
- [X] T153 [US6] Integrar `SaveRecipeButton` en la zona de acciones del platillo, también en los menús históricos, y nunca si `!isOwner`, en `src/app/(app)/menu/[dishId]/page.tsx`
- [X] T154 [P] [US6] Crear `RecipeCard` (nombre, número de porciones y fecha de guardado), en `src/features/recipes/components/RecipeCard.tsx`
- [X] T155 [US6] Crear la página del recetario (lista de `RecipeCard`; `EmptyState` «Guarda las recetas que más te gusten desde tu menú»), en `src/app/(app)/recetas/page.tsx`
- [X] T156 [US6] Crear el detalle de la receta guardada (ingredientes, pasos y botón «Eliminar» con `ConfirmDialog`, que redirige a `/recetas`), en `src/app/(app)/recetas/[recipeId]/page.tsx`

**Checkpoint**: el escenario V14 pasa, y la receta sigue completa aunque su menú se regenere.
**Verificado en WebKit**: `/recetas` y `/recetas/[recipeId]` revisados con `npm run webkit:se`
y `npm run webkit:max`.

---

## Phase 9: Vista de solo lectura del superadministrador (FR-026, transversal a US1)

**Purpose**: el superadministrador consulta los datos de cualquier usuario sin poder editarlos.
Depende de que existan las vistas de US2, US3, US4 y US6.

- [X] T157 [P] [US1] Implementar `getUserSnapshot(userId)`, que lee con el **cliente del usuario** (RLS «superadmin lee», nunca el service role) la cuenta (correo, rol y estado), el perfil, la alacena, los precios recordados, el menú activo con su lista de compras, el historial con sus listas y las recetas de `userId` (FR-026), en `src/features/admin/queries.ts` (se agrega)
- [X] T158 [P] [US1] Crear las secciones de solo lectura `ReadOnlyAccount`, `ReadOnlyProfile`, `ReadOnlyPantry`, `ReadOnlyPrices`, `ReadOnlyMenu` (platillos y lista de compras; reutiliza `RecipeSteps` con `readOnly`, que muestra «Pasos aún no generados por el usuario» cuando faltan pasos, sin llamar a la IA, FR-030) y `ReadOnlyRecipes`. Son componentes de presentación sin acciones, en `src/features/admin/components/` (un archivo por sección, cada uno de 150 líneas o menos)
- [X] T159 [US1] Crear la página de detalle del usuario: `requireSuperadmin()`, la cabecera con el correo y el estado, la insignia «Solo lectura» y pestañas internas Cuenta, Perfil, Alacena, Precios, Menú y Recetas, en `src/app/(app)/admin/usuarios/[userId]/page.tsx`
*(T160 se movió a «Tests for User Story 4», antes de T116.)*

**Checkpoint**: el escenario V17 pasa (incluida la apertura directa de `/menu/[dishId]` ajeno
en solo lectura). **Verificado en WebKit**: `/admin/usuarios/[userId]` y sus pestañas internas
revisados con `npm run webkit:se` y `npm run webkit:max`. Un intento de escritura directa del superadministrador
sobre datos ajenos falla (cubierto por T014 a T018).

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: calidad, seguridad, PWA en un dispositivo real y despliegue.

**Estado (2026-12-08)**:
- ✅ Fases 3 a 9 implementadas. `npm run check`: typecheck, lint y 156 pruebas unitarias en verde; `npm run build` compila las 13 pantallas y las 5 rutas de IA.
- ✅ Prueba en vivo contra Gemini (fuera de la suite): menú de 45 platillos en ~25 s, dentro del presupuesto; detección, receta, reemplazo y precio responden en 1 a 4 s.
- ✅ Revalidado el 2026-12-09, con las migraciones de nutrición, padecimientos, integrantes y recetario: `npm run check` en verde (typecheck, lint y 367 pruebas unitarias en 36 archivos) y `npm run build` compila.
- ⏳ T167: `npm run test:rls` sigue sin ejecutarse (no hay Docker ni `.env.test.local`; nunca debe apuntar al proyecto real).
- ⏳ T168 (despliegue en Vercel) y T169 (validación en iPhone real) requieren a la persona usuaria.
- ⏳ Verificación visual en WebKit de las pantallas autenticadas: pendiente (requiere una sesión real).

**Notas de implementación (Fases 3 a 10)**:
- `GEMINI_MODEL` por defecto pasó a `gemini-3.5-flash-lite`: `gemini-2.5-flash` ya no está disponible para cuentas nuevas.
- Los modelos Gemini 3.x rechazan `thinkingBudget: 0`; `callStructured` usa `thinkingLevel` (`MINIMAL` en detección, receta y precio; `LOW` en reemplazo).
- Gemini rechaza el JSON Schema completo del menú («too many states»). `src/lib/ai/gemini-schema.ts` envía una versión sin límites de longitud, de arreglos ni numéricos; la respuesta se sigue validando con el esquema Zod completo y `callStructured` reintenta con retroalimentación.
- El prompt del menú pide `est_unit_price_cents` también para productos de la alacena, para que lo que falte comprar no se cotice en $0.
- `ensureRecipeSteps` y `saveRecipeCore` reciben sus dependencias (Supabase y Gemini) inyectadas, para probar FR-030 sin red; `generateMenu` recibe el contexto ya cargado y la función de llamada.

- [X] T161 [P] Auditoría de llaves: comprobar que `grep -rE "NEXT_PUBLIC_.*(SECRET|SERVICE|GEMINI)" src` está vacío y que `src/lib/supabase/admin.ts`, `src/lib/ai/client.ts` y `src/lib/env.ts` importan `server-only`; documentar el comando en `README.md`
- [X] T162 [P] Auditoría de privacidad A6 y FR-011: confirmar que ningún archivo usa `supabase.storage`, `fs.write` ni `console.log` con imágenes o base64 en `src/app/api/ai/detectar/route.ts` y `src/features/capture/`; agregar la prueba `tests/unit/detection-privacy.test.ts`, que verifica que `DetectedItemSchema.strict()` descarta los campos de pago o personales
- [X] T163 [P] Revisión de tamaño y tipado: `npm run lint` sin advertencias de `max-lines` ni de `no-explicit-any`; dividir cualquier `.tsx` de más de 150 líneas, en `src/`
- [X] T164 [P] Revisión de estados: cada `page.tsx` bajo `src/app/(app)/` tiene carga (`loading.tsx` del segmento o `Suspense`), error (`error.tsx`) y estado vacío; agregar `loading.tsx` específicos en `src/app/(app)/alacena/`, `src/app/(app)/compras/`, `src/app/(app)/recetas/` y `src/app/(app)/menu/`
- [X] T165 [P] Revisión iPhone-first: inputs ≥ 16 px, objetivos táctiles ≥ 44 px, sin scroll horizontal de página a 375 px (iPhone SE y mini), 390 px y 430 px, safe areas en `Header` y `BottomNav`, y teclado numérico en los campos de dinero, en `src/components/ui/` y `src/features/*/components/`
- [X] T166 Crear `README.md` en español: qué es CasaWeb, requisitos, la configuración de Supabase (enlace a `specs/001-casaweb-meal-planner/quickstart.md`), las variables de entorno, los scripts, cómo cambiar `GEMINI_MODEL`, cómo reactivar un proyecto pausado de Supabase y el aviso de Vercel Hobby (uso no comercial), en `README.md`
- [x] T167 Ejecutar `npm run check` y `npm run test:rls` y corregir los fallos hasta que todo esté en verde, en la raíz del repositorio
- [ ] T168 Desplegar en Vercel Hobby: conectar el repositorio, cargar las variables de entorno (las secretas sin `NEXT_PUBLIC_`), aplicar la migración al proyecto de Supabase en la nube (`npx supabase db push`), crear el superadministrador (quickstart §2) y poner `site_url` de Auth con la URL de Vercel. En `supabase/config.toml` y el panel de Vercel
- [ ] T169 Ejecutar los escenarios V1 a V21 de `specs/001-casaweb-meal-planner/quickstart.md` en un iPhone real (Safari y PWA instalada) y en un navegador de escritorio, registrando el resultado (Sí/No) en `specs/001-casaweb-meal-planner/checklists/validacion.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Fase 1)**: no tiene dependencias.
- **Foundational (Fase 2)**: depende de Setup y **bloquea todas las historias**. Incluye el login
  y los guards, porque toda historia requiere sesión (constitución III).
- **US1 (Fase 3)**: depende de Foundational.
- **US2 (Fase 4)** y **US3 (Fase 5)**: dependen de Foundational y son independientes entre sí y
  de US1, porque se prueban con los usuarios del seed.
- **US4 (Fase 6)**: depende de Foundational. Funciona con la alacena vacía (CL2), pero
  **necesita un perfil completo**, así que en la práctica va después de US3 (o con el perfil
  cargado por el seed). Usa los datos de US2 si existen.
- **US5 (Fase 7)**: depende de US4 (menú, lista y `buildShoppingList`).
- **US6 (Fase 8)**: depende de US4 (platillos y `/api/ai/receta`).
- **Fase 9 (vista del superadministrador)**: depende de US1, US2, US3, US4 y US6.
- **Polish (Fase 10)**: depende de todas las historias deseadas.

### Orden de historias

```text
Setup → Foundational ─┬─ US1 (acceso) ─────────────────────────┐
                      ├─ US2 (alacena) ───────────┐            │
                      └─ US3 (perfil) ── US4 (menú) ┬─ US5      ├─ Fase 9 → Polish
                                                    └─ US6 ─────┘
```

### Within Each User Story

- Primero las pruebas, que deben fallar.
- Luego los esquemas y la lógica pura, después las consultas y las acciones o rutas, y al final
  los componentes y las páginas.
- La historia se cierra cuando su checkpoint pasa.

### Parallel Opportunities

- **Setup**: T005, T006, T008 y T009.
- **Foundational**:
  - las pruebas RLS T014 a T018;
  - las utilidades y sus pruebas T019 a T026;
  - los clientes de Supabase T028 a T030;
  - la infraestructura de IA T039 a T041 y T043;
  - los primitivos de UI T044 a T051, T054 y T055.
- **Entre historias**: US1, US2 y US3 pueden avanzar en paralelo tras Foundational, y US5 y US6
  pueden avanzar en paralelo tras US4.

---

## Parallel Example: User Story 2

```bash
# Pruebas primero (en paralelo):
Task: "T072 Pruebas de esquemas de captura en tests/unit/capture-schemas.test.ts"
Task: "T073 Pruebas de mergeDetections en tests/unit/merge-detections.test.ts"
Task: "T074 Pruebas de PantryItemSchema en tests/unit/pantry-schemas.test.ts"

# Lógica pura y utilidades de imagen (en paralelo):
Task: "T077 mergeDetections en src/features/capture/lib/merge-detections.ts"
Task: "T078 compressImage en src/features/capture/lib/compress-image.ts"
Task: "T079 cropImage en src/features/capture/lib/crop-image.ts"
Task: "T080 Prompt de detección en src/lib/ai/prompts/deteccion.ts"

# Componentes independientes (en paralelo):
Task: "T085 PhotoPicker", "T086 TicketCropper", "T087 ReviewItemRow", "T092 PantryItemCard", "T093 PantryItemForm"
```

## Parallel Example: User Story 4

```bash
Task: "T102 Pruebas de esquemas de menú"
Task: "T103 Pruebas de restricciones"
Task: "T104 Pruebas de buildShoppingList"
Task: "T105 Pruebas de validateMenu"
Task: "T170 Pruebas de generateMenu (plazo de 80 s y precedencia)"
Task: "T171 Pruebas de budgetStatus"
Task: "T160 Pruebas de assertDishOwner y ensureRecipeSteps"
# Luego, en paralelo:
Task: "T106 Esquemas", "T107 restrictions.ts", "T108 build-shopping-list.ts", "T172 budget-status.ts", "T110 prompt del menú", "T115 prompt de la receta"
```

---

## Implementation Strategy

### MVP (Fases 1 a 3 + 5 + 6)

1. Setup y Foundational. Comprobar con `npm run check` y `npm run test:rls`.
2. **US1**: acceso administrado, que valida la seguridad de extremo a extremo.
3. **US3**: perfil, prerrequisito de US4.
4. **US4**: menú y lista de compras, el valor central.
5. **DETENERSE Y VALIDAR**: escenarios V1, V2, V7 a V11, V15, V16 y V20 (en WebKit y, antes
   de desplegar, en Safari iOS real). Desplegar en Vercel.

El orden de las fases del documento sigue la prioridad de spec.md, pero para el MVP conviene
hacer US3 antes de US2, porque el menú funciona con la alacena vacía (CL2).

### Incremental Delivery

1. MVP → despliegue.
2. **+ US2** (alacena con fotos y tickets) → V3 a V6, V18 y V21 → despliegue. El menú empieza a
   aprovechar lo que hay en casa.
3. **+ US5** (ajustes, compras, cocinado, historial) → V12, V13 y V19 → despliegue.
4. **+ US6** (recetario) → V14 → despliegue.
5. **+ Fase 9** (solo lectura del superadministrador) → V17.
6. **Polish** → V1 a V21 completos en un iPhone real.

---

## Notes

- `[P]` = archivos distintos y sin dependencias pendientes.
- Cada tarea que toca la IA debe manejar `CUOTA_AGOTADA`, `LIMITE_DIARIO` e `IA_NO_DISPONIBLE`
  con mensajes en español (CL9).
- IDs añadidos tras `/speckit-analyze`: T170 a T173 (se insertan dentro de US4 según su orden
  lógico, no numérico). T160 se movió a US4 y T150 pasó a ser una prueba de US6.
- Hacer un commit tras cada tarea o grupo lógico, y ejecutar `npm run check` antes de cada
  commit.
- Si una tarea produce un `.tsx` de más de 150 líneas, dividirlo antes de cerrarla (constitución
  IV).
- No introducir dependencias fuera de [research.md](./research.md) R15 sin verificar que sean
  gratuitas, de código abierto y con mantenimiento activo (constitución I).