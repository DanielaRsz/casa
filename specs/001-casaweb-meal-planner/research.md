# Research: CasaWeb v1.0

**Fecha**: 2026-12-04 · **Plan**: [plan.md](./plan.md) · **Spec**: [spec.md](./spec.md)

Cada sección registra la decisión, su razón y las alternativas descartadas. Ninguna queda abierta
como NEEDS CLARIFICATION; los puntos que dependen de datos externos cambiantes se marcan como
**Verificar al implementar**.

---

## R1. Versión de Next.js y protección de rutas

- **Decision**: Next.js 16 (App Router) con React 19, usando `src/proxy.ts`, que en Next.js 16
  sustituye a `middleware.ts`, para refrescar la sesión de Supabase y redirigir a `/login`.
  La autorización real se repite en la capa de datos: cada Server Action, cada Route Handler y
  el layout `(app)` llaman a `requireUser()` o `requireSuperadmin()`.
- **Rationale**: `proxy.ts` corre en el runtime de Node.js, que es compatible con `@supabase/ssr`.
  El proxy por sí solo **no** protege las Server Actions, de modo que se necesita el guard en
  servidor (defensa en profundidad), además de RLS.
- **Alternatives**: `middleware.ts` está obsoleto en Next.js 16. Proteger solo con el proxy es
  inseguro.
- **Nota de implementación (Next.js 16.5.0, 2026-12-04)**: `create-next-app` activa por defecto
  `cacheComponents` y `partialPrefetching`. CasaWeb los **desactiva**: todas las pantallas leen
  la sesión y dependen de RLS, así que se renderizan dinámicamente en cada petición. Con Cache
  Components, leer `cookies()` en el layout `(app)` fuera de `<Suspense>` sería un error de
  compilación, y la caché por componentes no aporta nada a datos privados por usuario.
  Revisarlo en la siguiente versión mayor de Next.js, que según su documentación los activará
  siempre.

## R2. Modelo de IA y cuota gratuita

- **Decision**: usar el SDK `@google/genai` con el modelo definido en la variable de entorno
  `GEMINI_MODEL` (valor por defecto: `gemini-2.5-flash`, según lo pedido), sin modelos fijos en
  el código. ✅ **Aprobado por el usuario** (2026-12-04).
  - **Verificar al implementar**: fuentes de terceros indican que `gemini-2.5-flash` se retira a
    finales de 2026 y podría redirigirse a otro modelo. Antes de programar, revisa la página
    oficial de *deprecations* y `aistudio.google.com/rate-limit`, y elige el Flash vigente de la
    capa gratuita (por ejemplo, un `gemini-*-flash` más reciente).
- **Rationale**: los modelos Flash siguen en la capa gratuita (los Pro ya no lo están desde
  abril de 2026) y tienen visión. Con la variable de entorno, cambiar de modelo es una
  configuración y no un cambio de código.
- **Alternatives**: fijar el modelo en el código es frágil ante retiros. Groq u OpenRouter se
  descartaron en la constitución.

## R3. Respuestas estructuradas y validación

- **Decision**: llamar a Gemini con `responseMimeType: "application/json"` y
  `responseJsonSchema` generado con `z.toJSONSchema()` (Zod 4) a partir de los mismos esquemas
  Zod. La respuesta se valida siempre con `schema.safeParse()`. Si falla, se hace **un**
  reintento con el error de validación como retroalimentación y, si vuelve a fallar, se devuelve
  `IA_RESPUESTA_INVALIDA`.
- **Rationale**: hay una sola fuente de verdad para el esquema (constitución III), y el reintento
  está acotado para no gastar cuota.
- **Alternatives**: extraer JSON del texto libre resulta frágil. Usar *function calling* es más
  complejo sin aportar nada aquí.

## R4. Manejo de límites de la capa gratuita

- **Decision**: usar dos capas.
  1. **Errores del proveedor**: un `ApiError` con estado 429 se traduce a `CUOTA_AGOTADA` (mensaje
     en español, «Se alcanzó el límite gratuito de IA. Intenta más tarde.»). Los estados 500, 503
     y 504 se reintentan una vez con espera de 2 s y, si persisten, se devuelve
     `IA_NO_DISPONIBLE`. Ningún error expone trazas técnicas.
  2. **Cuota interna por usuario y día** (zona `America/Mexico_City`), con la función SQL atómica
     `consume_ai_quota(kind)` y límites fijos en el servidor:

     | Tipo de llamada | Límite diario |
     |-----------------|---------------|
     | Detección | 30 |
     | Menú | 5 |
     | Receta | 60 |
     | Ajuste | 40 |

     Si se excede, la respuesta es `LIMITE_DIARIO`. Los límites están en la spec (FR-033).
  3. **Cuándo se descuenta** (decisión del 2026-12-04, tras `/speckit-analyze`):
     - Detección, receta y ajuste descuentan al hacer la llamada a Gemini.
     - El **menú** solo descuenta si se crea: primero se consulta la cuota sin consumirla
       (`hasQuota`, que lee `ai_usage`, permitido por RLS), luego se genera y, solo si el menú
       es válido, se llama a `consume_ai_quota('menu')` justo antes de `create_menu`. Si en ese
       momento devuelve -1 (carrera entre pestañas), se responde `LIMITE_DIARIO` sin guardar.
       `PRESUPUESTO_INSUFICIENTE`, los errores de IA y el plazo agotado no descuentan.
- **Para ahorrar cuota**: `thinkingBudget: 0` en la detección y en las recetas; los pasos de
  la receta se generan solo al abrirla (FR-017); como máximo 2 llamadas de reparación por menú.
- **Rationale**: la cuota de Google es compartida por todos los usuarios de la misma API key, y
  la cuota interna evita que un solo usuario la agote (CL9).
- **Alternatives**: limitar por IP no sirve porque hay autenticación obligatoria. Usar Redis o
  Upstash añade otro servicio.

## R5. Fotos: compresión, EXIF, privacidad y descarte (A6)

- **Decision**:
  - En el cliente, cada foto se re-codifica con `createImageBitmap` y un `canvas` a JPEG de
    1600 px como máximo y calidad 0.8, lo que da menos de 1 MB. Re-codificar en el canvas
    **elimina los metadatos EXIF** (constitución III) y convierte HEIC a JPEG.
  - Se admiten hasta 5 fotos por captura, y se envía una petición por foto a
    `POST /api/ai/detectar` (multipart), para no pasar el límite de 4.5 MB por petición de
    Vercel.
  - El servidor lee la foto en memoria (`arrayBuffer` a base64 *inline*), llama a Gemini y
    responde. **No escribe la foto en disco, en Storage, en la base de datos ni en logs**.
  - En el cliente, la captura vive solo en estado de React. Al confirmar o descartar se liberan
    los `ObjectURL` y el estado (A6).
- **Rationale**: no consume almacenamiento, respeta los límites de la plataforma y cumple la
  privacidad.
- **Alternatives**: subir las fotos a Supabase Storage contradice A6 y gasta cuota. Enviar todas
  las fotos en una sola petición puede exceder 4.5 MB.

## R6. Tickets y datos personales (choque con la constitución III)

- **Decision**: antes de enviar la foto de un ticket, un paso de **recorte obligatorio** en el
  cliente (componente `TicketCropper`) deja solo la zona de productos y precios, sin el pie con
  datos de tarjeta, RFC o nombre. Además:
  - el prompt ordena ignorar todo lo que no sea un producto;
  - el esquema Zod de salida solo admite campos de producto, así que ningún dato personal puede
    llegar a la base de datos (FR-011).
- **Rationale**: la capa gratuita de Gemini puede usar lo que se le envía, y la constitución
  prohíbe enviarle datos personales identificables.
- **Alternatives**: hacer OCR en el dispositivo con Tesseract.js y redactar los datos es lento en
  iPhone y poco preciso con tickets. Confiar solo en el prompt no basta, porque la imagen ya
  habría salido del dispositivo.
- ✅ **Aprobado por el usuario** (2026-12-04).

## R7. Autenticación administrada

- **Decision**:
  - Inicio de sesión con correo y contraseña en Supabase Auth, con *signups* desactivados en el
    panel.
  - El superadministrador crea usuarios con `auth.admin.createUser({ email, password,
    email_confirm: true })`, usando un cliente admin con `SUPABASE_SERVICE_ROLE_KEY`. Ese cliente
    vive en un módulo `server-only`.
  - Un *trigger* `on auth.users insert` crea la fila de `public.accounts` con
    `must_change_password = true`.
  - Desactivar a un usuario equivale a `ban_duration: "876000h"` más `accounts.active = false`;
    reactivarlo, a `ban_duration: "none"`.
  - El restablecimiento usa `updateUserById(id, { password })` y vuelve a poner
    `must_change_password = true`.
  - Al eliminar, `deleteUser(id)` borra en cascada todos los datos (FK `on delete cascade`).
  - El superadministrador no puede desactivarse ni eliminarse a sí mismo.
- **Primer acceso**: el layout `(app)` consulta `accounts.must_change_password` y redirige a
  `/cambiar-contrasena`. Tras `auth.updateUser({ password })`, el servidor limpia el indicador
  con el cliente admin.
- **CL10**: el proxy usa `auth.getUser()` (validado contra Auth), y `requireUser()` comprueba
  `accounts.active`. Un usuario baneado pierde el acceso en su siguiente acción.
- **Claves**: en los proyectos nuevos de Supabase son *publishable* y *secret*.
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` acepta la publishable o la anon heredada;
  `SUPABASE_SERVICE_ROLE_KEY` acepta la secret o la service_role heredada.
- **Alternatives**: *magic link* se descartó en la spec. Guardar el rol solo en `app_metadata`
  obligaría a refrescar el JWT para ver cambios de rol; la tabla `accounts` es la fuente de
  verdad para RLS.

## R8. RLS y excepción de solo lectura del superadministrador

- **Decision**: cada tabla de datos tiene dos políticas:
  1. `for all to authenticated using (user_id = (select auth.uid())) with check (...)`, el dueño
     con acceso total;
  2. `for select to authenticated using ((select public.is_superadmin()))`, el superadministrador
     solo lee.

  `is_superadmin()` es `security definer` con `search_path = ''`. Las escrituras siempre se
  filtran por dueño, así que el superadministrador solo escribe en sus propios datos (A1).
  Además:
  - en `accounts`, `ai_usage` y las funciones de admin no hay políticas de escritura para
    `authenticated`, porque solo escribe el service role o las funciones `security definer`;
  - las RPC de negocio son `security invoker`, de modo que respetan RLS, y además filtran por
    `auth.uid()` para que el superadministrador no actúe sobre datos ajenos.
- **Rationale**: es el mínimo privilegio, y `(select auth.uid())` se evalúa una sola vez por
  consulta (rendimiento recomendado por Supabase).
- **Alternatives**: una vista admin con service role saltaría RLS, en contra de la constitución.

## R9. Generación del menú y reglas RN1 a RN3

- **Decision**: un pipeline en el servidor (`POST /api/ai/menu`, `maxDuration = 120`):
  1. Reunir el contexto: alacena sin productos caducados (ordenada por caducidad), perfil,
     precios recordados, `start_date` y número de personas.
  2. Una llamada a Gemini con el esquema `GeneratedMenuSchema`. Devuelve 45 platillos con
     ingredientes (`from_pantry`), sobrantes (`leftover_from`) y el precio estimado por unidad
     base de cada ingrediente que no está en la alacena.
  3. **Verificación determinista en el servidor**, sin confiar en lo que calcula la IA:
     - **RN3**: el nombre normalizado de cada ingrediente se compara contra las restricciones y
       los rechazos, expandidos con un diccionario estático de sinónimos
       (`features/menu/lib/restrictions.ts`; por ejemplo, mariscos → camarón, pescado, atún,
       pulpo…).
     - **RN1** (precedencia RN3 > RN2 > RN1): cada producto utilizable de la alacena (no
       caducado y no bloqueado por RN3) aparece al menos una vez como ingrediente con
       `from_pantry`. No se exige que todos los platillos usen la alacena.
     - **Caducidad (FR-015)**: los productos que caducan en 3 días o menos aparecen en un
       platillo de los primeros días antes de su fecha.
     - **RN2**: `buildShoppingList()` calcula lo que falta (lo necesario para los platillos
       menos la alacena, con conversión de unidades) y le pone precio (el recordado, o si no la
       estimación de la IA). El total se calcula en centavos y se compara con el presupuesto.
  4. Si algo falla, hay hasta 2 llamadas de reparación, con retroalimentación concreta (por
     ejemplo, «excede $X: sustituye ingredientes caros por alternativas económicas…»). Así se
     cumple CL3, la sustitución automática.
  5. Si el presupuesto sigue sin alcanzar, la respuesta es `PRESUPUESTO_INSUFICIENTE` con
     `faltante_cents` (CL4). Si persiste una violación de RN3, se falla de forma cerrada con
     `IA_RESTRICCION` y no se guarda nada. Si solo quedan violaciones de RN1 o de caducidad,
     el menú se guarda y la respuesta incluye `unusedPantry` (productos no aprovechados) para
     avisar al usuario.
  5b. **Plazo total de 80 s** (SC-007): `generateMenu` calcula un `deadline` al empezar, pasa un
     `AbortSignal` a cada llamada y no inicia reparaciones ni reintentos si quedan menos de
     20 s. Si vence el plazo sin un menú válido, devuelve la violación pendiente más grave
     (`PRESUPUESTO_INSUFICIENTE` o `IA_RESTRICCION`), o `IA_NO_DISPONIBLE` si la primera
     llamada no terminó. Así el usuario recibe respuesta antes de 90 s.
  6. Si todo es válido, la RPC `create_menu(jsonb)` hace la operación de forma atómica: pasa el
     menú activo anterior a `historico` e inserta el menú, los platillos y la lista de compras.
- **Rationale**: la IA propone y el servidor verifica, porque las reglas de negocio no pueden
  depender de un modelo probabilístico.
- **Alternatives**: confiar en los totales de la IA viola RN2. Generar día por día cuesta 15
  veces más llamadas de cuota.

## R10. Lista de compras dinámica y correcciones de precio

- **Decision**:
  - La lista se recalcula (solo las líneas no compradas) tras reemplazar un platillo, sustituir
    un ingrediente o regenerar el menú. Lo faltante se calcula a partir de los platillos no
    cocinados y la alacena **actual**.
  - Las líneas compradas se conservan.
  - Total del menú = líneas compradas + líneas pendientes.
  - Si el usuario corrige un precio hacia arriba y el total supera el presupuesto, la corrección
    **sí se guarda** (es un dato real) y se muestra el aviso «Tu lista supera el presupuesto por
    $X», junto con la opción de reemplazar platillos.
  - RN2 se hace cumplir en toda acción que **genera** contenido (generar, reemplazar, sustituir).
- **Rationale**: no tiene sentido bloquear un precio real. RN2 controla lo que la app propone.
- ✅ **Aprobado por el usuario** (2026-12-04).

## R11. Unidades y normalización

- **Decision**:
  - Enum `unit` = `pieza | g | kg | ml | l | paquete`.
  - Las conversiones solo son posibles entre g y kg, y entre ml y l. Si las unidades no son
    compatibles, no se descuenta de la alacena ni se compensa en la lista, y se trata como
    faltante.
  - Los precios se guardan por unidad base: `kg`, `l`, `pieza` o `paquete`.
  - Nombre normalizado = minúsculas, sin acentos, espacios colapsados y en singular. La IA
    devuelve `normalized_name` y el servidor lo vuelve a normalizar con `normalizeName()`.
  - La deduplicación de capturas (FR-008) agrupa por `(normalized_name, unidad compatible)` y
    suma las cantidades.
- **Rationale**: es simple, se puede probar y cubre los casos de una cocina doméstica.

## R12. PWA y diseño iPhone-first

- **Decision**:
  - `src/app/manifest.ts` con `display: "standalone"`, `start_url: "/"`, `lang: "es-MX"`,
    `theme_color` e iconos de 192 y 512 px, más una variante `maskable`.
  - `apple-touch-icon` de 180 px en `public/icons/`.
  - En el `metadata` del layout, `appleWebApp: { capable: true, statusBarStyle:
    "black-translucent", title: "CasaWeb" }`.
  - `export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover",
    themeColor }`.
  - Safe areas con `env(safe-area-inset-*)` en la cabecera y la barra inferior. Contenedor
    `MobileFrame` (`mx-auto max-w-md min-h-dvh`), con fondo neutro y sombra en escritorio.
  - `BottomNav` con `fixed bottom-0 inset-x-0 mx-auto max-w-md` y áreas táctiles de al menos
    44×44 pt. Tiene 4 pestañas fijas, en este orden: **Alacena · Menú · Recetas · Perfil**
    (FR-027, clarificación del 2026-12-04).
    - **Compras** es una sección de Menú: control segmentado «Platillos | Compras» en `/` y
      `/compras`, con la pestaña Menú activa.
    - **＋ Capturar** es el botón primario de Alacena.
  - La `Header` solo contiene «Panel» (`/admin/usuarios`, visible solo para el
    superadministrador) y «Cerrar sesión».
  - Anchos soportados: de 375 a 430 px (iPhone SE y mini incluidos). Por debajo de 390 px se
    usa tipografía y espaciado compactos y etiquetas cortas en la barra.
  - Inputs de al menos 16 px (`text-base`).
- **Sin service worker** en la v1: iOS no lo exige para «Agregar a inicio» y el modo sin
  conexión está fuera de alcance (A8). Así hay una dependencia menos.
- **Alternatives**: Serwist o next-pwa añaden complejidad sin beneficio en la v1.

## R13. Pruebas

- **Decision**:
  - **Vitest** para unidades puras (`normalizeName`, `convertQty`, `buildShoppingList`,
    `validateMenu`, `mergeDetections`, el mapeo de errores de la IA) y para cada esquema Zod.
  - **Pruebas RLS** (`tests/rls/`) contra Supabase local con la CLI `supabase start` (Docker
    Desktop, gratuito para uso personal). Por cada tabla, el usuario A no puede leer, actualizar
    ni borrar datos de B; el superadministrador lee pero no escribe datos ajenos; nadie escribe
    en `accounts` ni en `ai_usage`.
  - **Plan B sin Docker**: un segundo proyecto gratuito de Supabase (la capa gratuita permite 2)
    exclusivo para pruebas.
  - No hay E2E obligatorias (constitución).
  - **Verificación en WebKit** (constitución II, 1.0.1): en cada checkpoint de historia se abre
    la app en Playwright WebKit con emulación de iPhone SE (375 px) y de iPhone de 430 px
    (`playwright wk --device=…`), sin escribir pruebas E2E. La verificación final se hace en
    Safari iOS real (T169).
- **Puertas de calidad**: `npm run typecheck` (`tsc --noEmit`), `npm run lint` (ESLint con
  `eslint-config-next` y `typescript-eslint`) y `npm test`.
- **Reglas de ESLint** que aplican la constitución: `max-lines: 150` en `*.tsx`,
  `@typescript-eslint/no-explicit-any: error` y `@typescript-eslint/ban-ts-comment` (con
  `ts-expect-error` permitido solo con descripción).

## R14. Despliegue y límites de Vercel Hobby

- **Decision**: Vercel Hobby, con variables de entorno en el panel y nunca en el repositorio.
  - Route Handlers de IA con `export const maxDuration` (120 s para el menú y 60 s para los
    demás). **Verificar al implementar**: el máximo vigente de Hobby con Fluid Compute.
  - Payload menor que 4.5 MB por petición (ver R5).
- **Riesgo conocido**: el proyecto gratuito de Supabase se pausa tras unos 7 días sin actividad
  (constitución). La reactivación manual se documenta en [quickstart.md](./quickstart.md).

## R15. Dependencias (todas gratuitas, de código abierto y mantenidas)

| Paquete | Uso |
|---|---|
| `next`, `react`, `react-dom` | Framework |
| `@supabase/supabase-js`, `@supabase/ssr` | Auth y datos (cookies con `getAll`/`setAll`) |
| `@google/genai` | IA (SDK oficial vigente) |
| `zod` (v4) | Validación y JSON Schema para la IA |
| `server-only` | Impide importar secretos en el cliente |
| `tailwindcss` v4, `@tailwindcss/postcss` | Estilos |
| `lucide-react` | Iconos |
| dev: `typescript`, `vitest`, `eslint`, `eslint-config-next`, `typescript-eslint`, `supabase` (CLI) | Calidad y pruebas |
| dev: `playwright` (Apache-2.0, solo el navegador WebKit) | Verificación manual en WebKit con emulación de iPhone (constitución II) |

No se añade ninguna librería de estado global, ORM ni UI kit de pago: Server Components con
Server Actions y `useActionState` bastan.
