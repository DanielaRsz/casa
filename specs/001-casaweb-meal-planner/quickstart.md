# Quickstart y validación: CasaWeb v1.0

Esta guía sirve para poner a correr la app y comprobar que la feature funciona de punta a punta.
El detalle técnico está en [data-model.md](./data-model.md) y en [contracts/](./contracts/).

## 1. Prerrequisitos (todos gratuitos)

- Node.js 22 LTS o superior y npm.
- Una cuenta de Supabase (capa gratuita) y otra de Vercel Hobby.
- Una API key de Google AI Studio (capa gratuita).
- Para las pruebas RLS: Docker Desktop y la CLI de Supabase (`npx supabase`).

## 2. Configurar Supabase

1. Crea un proyecto y ve a **Authentication → Sign In / Providers**. Desactiva **«Allow new
   users to sign up»** y deja activo solo **Email**.
2. En el **SQL Editor**, ejecuta [contracts/schema.sql](./contracts/schema.sql) completo. En la
   implementación vivirá en `supabase/migrations/`.
3. Ve a **Authentication → Users → Add user**, pon tu correo y una contraseña, y marca **Auto
   Confirm User**.
4. En el SQL Editor, ejecuta:
   ```sql
   update public.accounts set role = 'superadmin', must_change_password = false
   where email = 'TU_CORREO';
   ```

## 3. Variables de entorno (`.env.local`, nunca en git)

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...   # o la anon key heredada
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...                   # SOLO servidor
GEMINI_API_KEY=...                                        # SOLO servidor
GEMINI_MODEL=gemini-2.5-flash                             # verifica el Flash gratuito vigente (research R2)
```

Comprobación: `grep -r "NEXT_PUBLIC_.*\(SECRET\|SERVICE\|GEMINI\)" src` no debe devolver nada.

## 4. Ejecutar y verificar la calidad

```bash
npm install
npm run dev          # http://localhost:3000
npm run typecheck    # tsc --noEmit
npm run lint         # incluye max-lines 150 en .tsx y no-explicit-any
npm test             # Vitest: unidades + esquemas Zod
npm run test:rls     # Supabase local (supabase start) + pruebas de aislamiento
```

Las pruebas RLS crean y borran usuarios, así que **nunca** deben apuntar al proyecto real. Crea
`.env.test.local` con las mismas tres variables de Supabase (URL, publishable key y service role
key) de una de estas opciones:
- **Supabase local**: `npx supabase start` (requiere Docker Desktop) y copia las llaves que
  imprime.
- **Sin Docker**: un segundo proyecto gratuito de Supabase solo para pruebas, con
  [contracts/schema.sql](./contracts/schema.sql) aplicado.

Para probar en un iPhone, abre `http://<IP-de-tu-PC>:3000` en Safari, dentro de la misma red
Wi-Fi.

Para verificar en WebKit desde la computadora (obligatorio en cada checkpoint, constitución II):

```bash
npx playwright install webkit   # una sola vez
npm run webkit:se                # WebKit con emulación de iPhone SE (375 px)
npm run webkit:max               # WebKit con emulación de iPhone de 430 px
```

## 5. Escenarios de validación

| # | Escenario | Pasos | Resultado esperado |
|---|---|---|---|
| V1 | Acceso administrado (US1, SC-008) | Como superadministrador, en la cabecera toca «Panel» → Crear, y captura un correo y una contraseña temporal. Cierra sesión, entra con esa cuenta y completa el perfil, midiendo el tiempo | Te obliga a cambiar la contraseña antes de ver el menú. Primer acceso + perfil en menos de 3 min |
| V2 | Desactivar (US1, CL10) | Desactiva la cuenta y, en la otra sesión, toca cualquier pestaña | Vuelve a `/login` con el mensaje «Tu cuenta está desactivada…» |
| V3 | CA1, foto de productos | Capturar → Productos → foto con leche, huevos y tomates | La lista muestra los 3, puedes editar uno, y al confirmar aparecen en Alacena |
| V4 | Varias fotos (SC-005) | Captura 3 fotos con un producto repetido; después registra 10 productos con fotos, midiendo el tiempo hasta confirmar | Una sola lista, con el repetido sumado. Los 10 productos quedan guardados en menos de 2 min |
| V5 | Ticket | Capturar → Ticket → recorta la zona de productos | Productos con precio. Después, en Compras, esos productos aparecen con precio «ticket» |
| V6 | CL1, foto sin alimentos | Foto de una pared | «No detectamos productos claros…», con las opciones de reintentar o agregar a mano |
| V7 | Perfil (US3) | Intenta generar un menú sin presupuesto | Te pide completar el presupuesto y las personas |
| V8 | CA3, RN2 y SC-007 | Presupuesto de $1,500 y personas = 2 → Generar | 45 platillos y un total de compras ≤ $1,500 en menos de 90 s, con mensajes de progreso visibles |
| V9 | RN1 | La alacena tiene pollo y arroz → Generar | El pollo y el arroz aparecen al menos una vez cada uno en el menú (no hace falta que todos los platillos los usen). Si alguno no se pudo usar, se muestra el aviso de productos no aprovechados |
| V10 | RN3 | Restricción «sin mariscos» → Generar | Ningún platillo contiene camarón ni pescado |
| V11 | CL4 y FR-033 | Presupuesto de $100 con alacena vacía → Generar | No se crea el menú, se muestra «faltan aprox. $X» y la cuota diaria de menús no baja |
| V12 | Ajustes (US5) | Reemplaza un platillo, sustituye un ingrediente y corrige el precio de una línea de Compras | La lista y el total se recalculan, siempre ≤ presupuesto en lo que genera la app. El precio corregido se recuerda en la siguiente lista |
| V13 | Cocinado y compra | Marca «Ya lo cociné» y marca un producto como comprado | La alacena baja (sin negativos) y el producto comprado se suma a la alacena |
| V14 | CA4 | Toca «Guardar receta» y recarga la página | La receta sigue en Recetas |
| V15 | CA2 | En iPhone SE o mini (375 px), en un iPhone de 430 px y en el escritorio, recorre las 4 pestañas (Alacena, Menú, Recetas, Perfil) | La barra inferior es usable, sin scroll horizontal de página, y en escritorio se ve centrada en un marco `max-w-md` |
| V16 | PWA | Safari → Compartir → Agregar a inicio | Se abre en pantalla completa, con icono y respetando el notch y el *home indicator* |
| V17 | Solo lectura del superadministrador | Panel → abrir un usuario → abrir un platillo sin pasos. Después abre directamente `/menu/<id de ese platillo>` | Se ven cuenta, perfil, alacena, precios, menús, compras y recetas sin botones de edición. El platillo muestra «Pasos aún no generados por el usuario» y no se consume cuota, tampoco en `/menu/[dishId]`, que se ve sin acciones. Un intento de escritura directa falla por RLS |
| V18 | Privacidad (A6) | Tras confirmar una captura, revisa Supabase Storage y las tablas | No existen fotos guardadas en ningún lugar |
| V19 | Exceso por corrección (FR-031) | En Compras, sube un precio hasta superar el presupuesto | El precio se guarda y aparece «Tu lista supera el presupuesto por $X» con «Reemplazar platillos» |
| V20 | Presupuesto ajustado (CL3, FR-032) | Genera un menú cuya lista quede entre el 90 % y el 100 % del presupuesto | En Menú y en Compras aparece «Tu presupuesto es ajustado» junto al total |
| V21 | Ticket con renglones dudosos (CL5) | Capturar → Ticket con un renglón borroso o cortado | El renglón aparece con la insignia «Revisar» y puede corregirse antes de guardar |

## 6. Operación

- **Proyecto de Supabase pausado** (unos 7 días sin uso): en el panel de Supabase, ve al
  proyecto y pulsa **Restore**. Tarda alrededor de 2 minutos.
- **Cambio de modelo de IA**: actualiza `GEMINI_MODEL` en Vercel y vuelve a desplegar. No hace
  falta cambiar código.
