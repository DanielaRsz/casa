<!--
Sync Impact Report
- Version change: 1.0.0 → 1.0.1 (PATCH: aclaración de redacción)
- Principios modificados:
  - II. iPhone-First con Vista Web: el rango de anchos pasa de «390 a 430 px» a «375 a 430 px»
    (incluye iPhone SE y mini), con 390 a 430 px como diseño de referencia. El principio no
    cambia de alcance: sigue siendo iPhone-first y sin diseño de escritorio aparte.
  - II: se precisa cómo se cumple la verificación en WebKit (Playwright WebKit durante el
    desarrollo y Safari iOS real en la verificación final).
- Secciones añadidas: ninguna
- Secciones eliminadas: ninguna
- Plantillas dependientes:
  - .specify/templates/plan-template.md ✅ sin cambios necesarios
  - .specify/templates/spec-template.md ✅ sin cambios necesarios
  - .specify/templates/tasks-template.md ✅ sin cambios necesarios
  - specs/001-casaweb-meal-planner/plan.md ✅ Constitution Check actualizado a 1.0.1
- TODOs diferidos: ninguno
- Historial: 1.0.0 (2026-12-04) ratificación inicial con los principios I a IV.
-->

# CasaWeb Constitution

## Core Principles

### I. Costo $0 (NO NEGOCIABLE)

- El proyecto MUST operar con costo monetario cero: solo capas gratuitas y software libre.
- Stack aprobado: Next.js (App Router), TypeScript, Tailwind CSS, Supabase (Auth + PostgreSQL,
  capa gratuita), Google Gemini API (capa gratuita, SDK oficial `@google/genai`), Zod y
  Vercel Hobby para el despliegue.
- Vercel Hobby obliga a que CasaWeb sea un proyecto personal y no comercial. Si eso cambia,
  MUST enmendarse esta constitución antes de seguir.
- Toda dependencia nueva MUST ser gratuita, de código abierto y con mantenimiento activo
  (al menos una versión publicada en los últimos 12 meses).
- Ningún servicio puede generar cargos automáticos. Si se agota una cuota gratuita, la
  función MUST degradarse con un mensaje claro y nunca pasar a un plan de pago.

**Razón**: el proyecto debe poder existir indefinidamente sin presupuesto.

### II. iPhone-First con Vista Web

- La interfaz MUST diseñarse primero para iPhone, con anchos de 375 a 430 px (iPhone SE y mini
  incluidos). El diseño de referencia es de 390 a 430 px.
- La navegación principal MUST ser una barra inferior táctil.
- Las áreas táctiles MUST medir al menos 44×44 pt.
- La interfaz MUST respetar `env(safe-area-inset-*)` y usar `viewport-fit=cover`.
- Los inputs MUST usar un tamaño de fuente de al menos 16 px para evitar el zoom de Safari.
- La app MUST poder instalarse como PWA, con:
  - `manifest` (`display: standalone`);
  - `apple-touch-icon`;
  - metadatos `apple-mobile-web-app-*`.
- Una función se da por terminada solo cuando se ha verificado en Safari iOS o en WebKit.
  Durante el desarrollo basta Playwright WebKit con emulación de iPhone; la verificación final
  se hace en Safari iOS real.
- En navegadores de escritorio, la app MUST mostrarse centrada dentro de un marco móvil
  (`max-w-md`). No existe un diseño de escritorio aparte.

**Razón**: el uso real es en iPhone, y el marco móvil permite desarrollar desde el escritorio
sin mantener dos diseños.

### III. Seguridad y Privacidad (NO NEGOCIABLE)

- Todas las rutas MUST requerir sesión de Supabase Auth, salvo las de autenticación (login,
  registro, recuperación).
- Toda tabla del esquema `public` MUST tener Row Level Security activado, con políticas
  basadas en `auth.uid()`. No se permite ninguna tabla sin RLS.
- Las llaves (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) MUST existir solo en el servidor:
  - nunca con el prefijo `NEXT_PUBLIC_`;
  - nunca en el repositorio;
  - los módulos que las usan importan `server-only`.
- Toda llamada a Gemini MUST ocurrir en el servidor (Server Actions o Route Handlers).
- La entrada y la salida de esas llamadas MUST validarse con esquemas Zod.
- La capa gratuita de Gemini permite a Google usar los datos enviados, así que MUST NOT
  enviarse datos personales identificables (nombres, correos, direcciones, documentos).
  Las imágenes MUST enviarse sin metadatos EXIF.

**Razón**: los datos del hogar son privados y la capa gratuita de IA no garantiza
confidencialidad.

### IV. Calidad de Código

- TypeScript MUST compilar con `strict: true`.
- Están prohibidos `any` y `@ts-ignore`, y `@ts-expect-error` solo se permite con un comentario
  que lo justifique.
- Cada componente o archivo `.tsx` MUST tener como máximo 150 líneas y una sola
  responsabilidad.
- Los componentes MUST ser Server Components por defecto. `"use client"` se usa solo cuando
  hace falta interactividad.
- Toda operación asíncrona MUST manejar de forma explícita los estados de carga, error y vacío
  (`loading.tsx`, `error.tsx` o un equivalente local).
- Todo texto visible para el usuario, incluidos los errores, MUST estar en español y ser
  claro y accionable. Nunca se muestran trazas técnicas.

**Razón**: un código pequeño y bien tipado es fácil de mantener, y los estados claros evitan
pantallas rotas en el móvil.

## Stack y Restricciones Técnicas

- Framework: Next.js (App Router) con TypeScript y Tailwind CSS.
- Datos y autenticación: Supabase. Se usa `@supabase/ssr` para las sesiones en el servidor, y
  los cambios de esquema se hacen con migraciones SQL versionadas en el repositorio.
- IA: Google Gemini mediante `@google/genai`, invocado solo desde el servidor.
- Validación: Zod en todas las fronteras (formularios, Server Actions, Route Handlers y
  respuestas de la IA).
- Pruebas: Vitest.
- Despliegue: Vercel Hobby.
- Los proyectos gratuitos de Supabase se pausan tras unos 7 días sin actividad. Se acepta
  como limitación conocida, y reactivarlos es un paso manual documentado.

## Flujo de Desarrollo y Puertas de Calidad

- Un cambio solo se integra si `typecheck`, `lint` y `test` terminan sin errores.
- Las pruebas mínimas obligatorias son:
  - pruebas en Vitest para la lógica de negocio y para cada esquema Zod;
  - por cada tabla nueva, una prueba que demuestre que RLS impide a un usuario leer o
    modificar los datos de otro.
- Las pruebas E2E son opcionales.
- Cada plan (`/speckit-plan`) MUST incluir un Constitution Check. Cualquier excepción se
  documenta en Complexity Tracking con su justificación, o el plan se rechaza.

## Governance

- Esta constitución prevalece sobre cualquier otra práctica o preferencia del proyecto.
- Toda enmienda MUST documentarse en este archivo, con un Sync Impact Report y un cambio de
  versión semántico:
  - MAJOR: se elimina o se redefine un principio;
  - MINOR: se añade un principio o sección;
  - PATCH: aclaraciones de redacción.
- Las revisiones de specs, planes y código MUST verificar que se cumplen los cuatro
  principios. Un incumplimiento de los principios I o III bloquea la integración sin
  excepción.

**Version**: 1.0.1 | **Ratified**: 2026-12-04 | **Last Amended**: 2026-12-04
