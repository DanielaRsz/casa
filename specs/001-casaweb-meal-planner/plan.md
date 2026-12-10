# Implementation Plan: CasaWeb v1.0 — Alacena inteligente y menú quincenal

**Branch**: `001-casaweb-meal-planner` | **Date**: 2026-12-04 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-casaweb-meal-planner/spec.md`

## Summary

CasaWeb es una PWA iPhone-first en la que cada usuario, con una cuenta creada por el
superadministrador, registra su alacena con fotos de productos o tickets y genera un menú de 15
días con su lista de compras, sin rebasar su presupuesto en MXN.

**Enfoque técnico**:
- Next.js 16 (App Router), donde los Server Components leen con RLS, las Server Actions hacen el
  CRUD y los Route Handlers `/api/ai/*` concentran toda llamada a Gemini.
- Supabase: Auth con correo y contraseña, sin registro público, y PostgreSQL con RLS por
  `auth.uid()` más una política de solo lectura para el superadministrador.
- La IA **propone** y el servidor **verifica** de forma determinista RN1, RN2 y RN3 antes de
  guardar.
- Las fotos se comprimen y se les quita el EXIF en el cliente. Se procesan en memoria y nunca se
  almacenan (A6).

**Decisiones confirmadas por el usuario (2026-12-04)**:
1. El modelo es configurable con `GEMINI_MODEL` y se usa el Flash gratuito vigente en AI Studio
   (R2).
2. El recorte del ticket es obligatorio antes de enviarlo a Gemini (R6).
3. Un precio corregido hacia arriba se guarda aunque el total supere el presupuesto; se muestra el
   aviso de exceso con la opción de reemplazar platillos. RN2 aplica a todo lo que genera la app
   (R10).

**Clarificaciones integradas (2026-12-04, `/speckit-clarify`)**:
- RN2 tiene una excepción explícita para las correcciones manuales de precio (FR-031).
- El recorte del ticket es un requisito formal (FR-029).
- FR-026 se amplió (precios, listas de compras y cuentas), y el superadministrador nunca genera
  pasos de recetas ajenas (FR-030).
- La barra inferior tiene 4 pestañas: Alacena, Menú, Recetas y Perfil. Compras queda dentro de
  Menú y Capturar dentro de Alacena. La cabecera solo tiene el panel de superadministrador y
  Cerrar sesión (FR-027).
- «Por caducar» = 3 días o menos.
- Menú en menos de 90 s en el peor caso, con progreso (SC-007).
- Anchos soportados: de 375 a 430 px.

**Ajustes tras `/speckit-analyze` (2026-12-04, aprobados por el usuario)**:
- Constitución 1.0.1 (PATCH): anchos de 375 a 430 px y verificación en WebKit precisada.
- RN1 con precedencia RN3 > RN2 > RN1: cada producto utilizable de la alacena se usa al menos
  una vez; no se exige que los 45 platillos la usen. Si no puede cumplirse, el menú se guarda
  con el aviso de productos no usados (R9).
- `generateMenu` tiene un plazo total de 80 s que corta reparaciones y reintentos, para cumplir
  SC-007 (R9).
- La protección `assertDishOwner` vive dentro de `ensureRecipeSteps`, que usan tanto
  `/api/ai/receta` como `saveRecipe` (FR-030). `/menu/[dishId]` es de solo lectura cuando el
  platillo no es del usuario.
- Aviso de presupuesto ajustado con total ≥ 90 % (FR-032), insignia «Porción doble» (FR-016),
  campo `uncertain` en la detección (CL5) y límites diarios de IA en la spec (FR-033); el menú
  solo descuenta cuota si se crea.
- Cada checkpoint de historia se verifica en Playwright WebKit (emulación de iPhone) y el pulido
  final en Safari iOS real.

## Technical Context

**Language/Version**: TypeScript 5.x (`strict: true`), Node.js 22 LTS

**Primary Dependencies**:
- Next.js 16 (App Router) y React 19;
- Tailwind CSS 4;
- `@supabase/ssr` y `@supabase/supabase-js`;
- `@google/genai`, con el modelo definido en `GEMINI_MODEL` (valor por defecto
  `gemini-2.5-flash`, a verificar; ver R2);
- Zod 4;
- `server-only`;
- `lucide-react`.

**Storage**: Supabase PostgreSQL (capa gratuita). Sin almacenamiento de archivos: las fotos no se
guardan.

**Testing**: Vitest (unidades y esquemas Zod) y pruebas RLS contra Supabase local (CLI y Docker).
Verificación visual en WebKit con `playwright` (solo el navegador WebKit, emulando iPhone SE e
iPhone de 430 px) en cada checkpoint; no se escriben pruebas E2E (opcionales por constitución).

**Target Platform**: Safari iOS 17 o superior (PWA standalone) y navegadores de escritorio
recientes (vista en marco móvil), con despliegue en Vercel Hobby.

**Project Type**: aplicación web full-stack (un solo proyecto Next.js).

**Performance Goals**:
- detección de una foto en menos de 15 s;
- menú de 45 platillos en menos de 90 s en el peor caso, con reparaciones y progreso visible
  (SC-007). `generateMenu` impone un plazo total de 80 s: no inicia reparaciones ni reintentos
  si el tiempo restante no alcanza, y aborta la llamada en curso al vencer el plazo;
- receta en menos de 10 s;
- navegación entre pestañas en menos de 1 s.

**Constraints**:
- costo $0;
- payload por petición menor que 4.5 MB (Vercel);
- cuota gratuita de Gemini compartida, por lo que se aplica una cuota interna por usuario;
- pantallas de 375 a 430 px (diseño de referencia de 390 a 430 px; iPhone SE y mini sin
  desbordes) y áreas táctiles de al menos 44 pt;
- textos en español (es-MX);
- se requiere conexión a internet (A8).

**Scale/Scope**: un solo hogar o grupo pequeño (de 1 a 10 usuarios), unas 13 pantallas, 9
tablas, 5 Route Handlers de IA y unas 16 Server Actions.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Requisito | Cómo lo cumple el diseño | Estado |
|---|---|---|---|
| **I. Costo $0** | Solo capas gratuitas o software libre mantenido; sin cargos automáticos | Vercel Hobby (uso personal), Supabase Free y Gemini Free sin facturación activada. Todas las dependencias son libres y mantenidas (R15). Cuota agotada → `CUOTA_AGOTADA`, sin plan de pago (R4) | ✅ |
| **I. Costo $0** | Vercel Hobby es solo para uso no comercial | El proyecto es personal y no comercial, según la constitución | ✅ |
| **II. iPhone-First** | 375 a 430 px (constitución 1.0.1), barra inferior, ≥ 44 pt, safe areas, `viewport-fit=cover`, inputs ≥ 16 px | `MobileFrame`, `BottomNav` de 4 pestañas e insets `env(safe-area-*)` (R12) | ✅ |
| **II. PWA** | Manifest standalone, `apple-touch-icon`, metadatos `apple-mobile-web-app` | `app/manifest.ts` y `metadata.appleWebApp` (R12) | ✅ |
| **II. Vista web** | Escritorio centrado en `max-w-md`, sin diseño de escritorio aparte | `MobileFrame` en el layout raíz | ✅ |
| **II. Verificación** | Probar en Safari iOS o WebKit antes de dar una función por terminada | Cada checkpoint de historia (US1 a US6) se verifica en Playwright WebKit con emulación de iPhone (`npm run webkit:se` y `npm run webkit:max`); el pulido final ejecuta [quickstart.md](./quickstart.md) en Safari iOS real (V15, V16 y T169) | ✅ |
| **III. Auth obligatoria** | Todas las rutas con sesión salvo las de autenticación | `proxy.ts` más `requireUser()` en el layout, las acciones y las rutas (R1) | ✅ |
| **III. RLS** | RLS en todas las tablas, por `auth.uid()` | 9 de 9 tablas con RLS (schema §11). La excepción de solo lectura del superadministrador también es una política RLS (R8) | ✅ |
| **III. Llaves** | Solo en el servidor, nunca `NEXT_PUBLIC_`, `server-only` | `lib/supabase/admin.ts` y `lib/ai/client.ts` importan `server-only` | ✅ |
| **III. Gemini en el servidor + Zod** | Entrada y salida validadas | Route Handlers `/api/ai/*` y la Server Action `saveRecipe`, siempre a través de `src/lib/ai` con `safeParse` (R3). Toda generación sobre un platillo pasa por `ensureRecipeSteps`, que exige `assertDishOwner`, así que el superadministrador no puede disparar generación ajena (FR-030) | ✅ |
| **III. Sin datos personales a Gemini; sin EXIF** | | Re-codificación en canvas (sin EXIF), recorte obligatorio del ticket y esquema de salida solo con productos (R5, R6) | ✅ |
| **IV. Tipado** | `strict`, sin `any`, sin `@ts-ignore` | `tsconfig` estricto y reglas de ESLint (R13) | ✅ |
| **IV. Tamaño** | `.tsx` ≤ 150 líneas, una sola responsabilidad | ESLint `max-lines` y features modulares | ✅ |
| **IV. Server Components** | `"use client"` solo cuando hace falta | Lectura en RSC. Solo los formularios, la captura y la barra de navegación son cliente | ✅ |
| **IV. Estados** | Carga, error y vacío en español | `loading.tsx` y `error.tsx` por segmento, y códigos de error con mensaje (contratos) | ✅ |
| **Puertas de calidad** | `typecheck` + `lint` + `test`; Vitest en lógica y Zod; prueba RLS por tabla | `tests/unit` y `tests/rls` (R13) | ✅ |

**Resultado**: PASA. No hay violaciones que justificar.

**Re-check post-diseño (Phase 1)**: PASA.
- [schema.sql](./contracts/schema.sql) activa RLS en las 9 tablas.
- Las RPC de negocio son `security invoker`, y las dos `security definer` (`is_superadmin` y
  `consume_ai_quota`) solo operan sobre `auth.uid()` y tienen `search_path` vacío.
- Ninguna interfaz de [app-interfaces.md](./contracts/app-interfaces.md) usa el service role
  para leer datos de usuario.

## Project Structure

### Documentation (this feature)

```text
specs/001-casaweb-meal-planner/
├── plan.md               # Este archivo
├── research.md           # Phase 0: decisiones R1 a R15
├── data-model.md         # Phase 1: entidades, estados y validaciones
├── quickstart.md         # Phase 1: puesta en marcha y escenarios V1 a V21
├── contracts/
│   ├── schema.sql        # SQL listo para Supabase (tablas, RPC y RLS)
│   └── app-interfaces.md # Server Actions, Route Handlers, esquemas Zod y pantallas
├── checklists/           # requirements.md, business-rules.md, mobile-ux.md, security.md
│                         # (y validacion.md, que crea T169)
└── tasks.md              # Phase 2 (/speckit-tasks; no se crea aquí)
```

### Source Code (repository root)

```text
src/
├── proxy.ts                         # refresca la sesión y redirige a /login (Next 16)
├── app/
│   ├── layout.tsx                   # <html lang="es-MX">, viewport, metadatos PWA, MobileFrame
│   ├── manifest.ts                  # manifest PWA
│   ├── globals.css                  # Tailwind 4 + utilidades de safe-area
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   └── cambiar-contrasena/page.tsx
│   ├── (app)/
│   │   ├── layout.tsx               # requireUser(), redirección por must_change_password, BottomNav
│   │   ├── loading.tsx  error.tsx
│   │   ├── page.tsx                 # Menú activo (inicio)
│   │   ├── menu/
│   │   │   ├── generar/page.tsx
│   │   │   ├── [dishId]/page.tsx
│   │   │   └── historial/page.tsx  historial/[menuId]/page.tsx
│   │   ├── compras/page.tsx
│   │   ├── alacena/page.tsx  alacena/capturar/page.tsx
│   │   ├── recetas/page.tsx  recetas/[recipeId]/page.tsx
│   │   ├── perfil/page.tsx
│   │   └── admin/usuarios/page.tsx  admin/usuarios/[userId]/page.tsx   # requireSuperadmin()
│   └── api/ai/
│       ├── detectar/route.ts
│       ├── menu/route.ts
│       ├── receta/route.ts
│       ├── reemplazar/route.ts
│       └── sustituir/route.ts
├── features/                        # un módulo por dominio; cada uno con la misma forma
│   ├── auth/      {actions.ts, guards.ts, schemas.ts, components/}
│   ├── admin/     {actions.ts, queries.ts, schemas.ts, components/}
│   ├── profile/   {actions.ts, queries.ts, schemas.ts, components/}
│   ├── pantry/    {actions.ts, queries.ts, schemas.ts, components/}
│   ├── capture/   {schemas.ts, components/ (PhotoPicker, TicketCropper, ReviewList…),
│   │               lib/compress-image.ts, lib/merge-detections.ts}
│   ├── menu/      {actions.ts, queries.ts, schemas.ts, components/ (MenuTabs, DaySelector…),
│   │               lib/validate-menu.ts, lib/restrictions.ts, lib/generate-menu.ts,
│   │               lib/assert-dish-owner.ts, lib/ensure-recipe-steps.ts}
│   ├── shopping/  {actions.ts, queries.ts, components/, lib/build-shopping-list.ts,
│   │               lib/recalc-pending.ts, lib/budget-status.ts}
│   └── recipes/   {actions.ts, queries.ts, components/}
├── lib/
│   ├── supabase/  {server.ts, browser.ts, admin.ts (server-only), proxy-session.ts}
│   ├── ai/        {client.ts (server-only), call-structured.ts, errors.ts, quota.ts,
│   │               prompts/ (deteccion, menu, receta, ajuste)}
│   ├── units.ts  normalize.ts  money.ts  result.ts (ActionResult + ErrorCode)
│   └── env.ts                       # variables de entorno validadas con Zod (server-only)
└── components/ui/                   # MobileFrame, BottomNav, Header, Button, Field, Spinner,
                                     # ErrorState, EmptyState, ConfirmDialog, MoneyText
public/icons/                        # icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png
supabase/
├── config.toml
└── migrations/0001_casaweb_schema.sql   # = contracts/schema.sql
tests/
├── unit/                            # normalize, units, build-shopping-list, validate-menu,
│                                    # generate-menu (plazo), budget-status, assert-dish-owner,
│                                    # ensure-recipe-steps, merge-detections, ai-errors, schemas
└── rls/                             # aislamiento A↔B por tabla y solo lectura del superadministrador
```

**Structure Decision**: un solo proyecto Next.js con **módulos por dominio** en `src/features/*`
(acciones, consultas, esquemas, componentes y lógica pura juntos). `src/app` solo contiene
rutas delgadas que componen features. `src/lib` contiene la infraestructura compartida
(Supabase, IA, utilidades) y `src/components/ui`, los primitivos visuales. La lógica de negocio
crítica (RN1 a RN3 y la lista de compras) son funciones puras en `features/*/lib`, para poder
probarlas con Vitest sin red.

## Complexity Tracking

Sin violaciones de la constitución; esta sección queda vacía a propósito.
