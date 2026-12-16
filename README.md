# HomeOps AI

Alacena inteligente y menú quincenal para un hogar en México. Registra lo que tienes en casa con
una foto de tus productos o de tu ticket, y genera un menú de 15 días (desayuno, comida y cena)
con su lista de compras, dentro de tu presupuesto en MXN y respetando tus alergias y gustos.

Pensada para el iPhone (se instala como app desde Safari); en la computadora se ve en una
columna centrada. Todo funciona con capas gratuitas: Supabase Free, Gemini Free y Vercel Hobby.

## Funciones principales

- **Menú de 15 días con IA** que respeta restricciones, presupuesto y alacena.
- **Padecimientos de salud** en el perfil (diabetes, resistencia a la insulina, hipotiroidismo,
  colitis, hipertensión, colesterol, gastritis, ácido úrico y anemia): el menú deja fuera lo que
  no conviene, procura lo recomendado, avisa si un platillo o un día sale de la meta y muestra
  recomendaciones. Son pautas generales; no sustituyen al médico o nutriólogo.
- **Menús de ejemplo** (económico, vegetariano, alto en proteína y digestión ligera) en *Nuevo menú → menú de
  ejemplo*: se ajustan a tu número de personas y a tu alacena, y no gastan cuota de IA.
- **Nutrición**: cada platillo muestra calorías, proteína, carbohidratos, grasa y fibra por
  persona, y cada día muestra su total. Son valores aproximados.

## Requisitos

- Node.js 22 o superior y npm.
- Un proyecto gratuito de [Supabase](https://supabase.com).
- Una API key gratuita de [Google AI Studio](https://aistudio.google.com/apikey).
- Opcional, para las pruebas RLS: Docker Desktop (Supabase local) o un segundo proyecto de
  Supabase solo para pruebas.

## Puesta en marcha

La guía completa está en
[specs/001-casaweb-meal-planner/quickstart.md](specs/001-casaweb-meal-planner/quickstart.md).
En resumen:

1. **Supabase**:
   - En *Authentication → Sign In / Providers*, desactiva «Allow new users to sign up».
   - En el *SQL Editor*, ejecuta
     [supabase/migrations/20261204000000_casaweb_schema.sql](supabase/migrations/20261204000000_casaweb_schema.sql).
   - Ejecuta también
     [supabase/migrations/20261208000000_nutricion.sql](supabase/migrations/20261208000000_nutricion.sql)
     (calorías, macros y fibra de cada platillo) y
     [supabase/migrations/20261209000000_padecimientos.sql](supabase/migrations/20261209000000_padecimientos.sql)
     (padecimientos de salud del perfil),
     [20261210000000_integrantes_y_recetas.sql](supabase/migrations/20261210000000_integrantes_y_recetas.sql),
     [20261211000000_recetario.sql](supabase/migrations/20261211000000_recetario.sql),
     [20261212000000_identidad_hogares.sql](supabase/migrations/20261212000000_identidad_hogares.sql),
     [20261212000100_identidad_revision.sql](supabase/migrations/20261212000100_identidad_revision.sql) y
     [20261212000200_identidad_integridad.sql](supabase/migrations/20261212000200_identidad_integridad.sql)
     (LIFE OS Fase 2: hogares, personas, sujetos personales y tutela), en ese orden.
   - Para un proyecto que ya tiene datos no se usa el SQL Editor: sigue
     [docs/lifeos/t168-despliegue.md](docs/lifeos/t168-despliegue.md) (respaldo, historial de
     migraciones y verificación).
   - Crea tu usuario en *Authentication → Users → Add user* (con *Auto Confirm User*), o activa el
     registro público (*Authentication → Sign In / Providers → Allow new users to sign up*) y
     regístrate en `/registro` (decisión D9 de [docs/lifeos/plan.md](docs/lifeos/plan.md)).
   - Hazte superadministrador:
     ```sql
     update public.accounts set role = 'superadmin', must_change_password = false
     where email = 'TU_CORREO';
     ```
2. **Variables de entorno**: copia `.env.example` como `.env.local` y llena los valores.
3. **Arranca**: `npm install` y luego `npm run dev`. Abre http://localhost:3000.

Para probar en el iPhone, abre `http://<IP-de-tu-PC>:3000` en Safari, en la misma red Wi-Fi.

## Variables de entorno

| Variable | Dónde se usa | Origen |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Navegador y servidor | Supabase → Project Settings → Data API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Navegador y servidor | Supabase → Project Settings → API Keys |
| `SUPABASE_SERVICE_ROLE_KEY` | **Solo servidor** | Supabase → API Keys → Secret key |
| `GEMINI_API_KEY` | **Solo servidor** | Google AI Studio |
| `GEMINI_MODEL` | **Solo servidor** | Modelo Flash gratuito vigente (por defecto `gemini-3.5-flash-lite`) |

Las llaves secretas nunca llevan el prefijo `NEXT_PUBLIC_`. Para auditarlo, este comando debe
salir vacío:

```bash
grep -rE "NEXT_PUBLIC_.*(SECRET|SERVICE|GEMINI)" src
```

### Cambiar el modelo de Gemini

Edita `GEMINI_MODEL` en `.env.local` (o en Vercel) y reinicia; no hace falta tocar código. Para
ver los modelos disponibles para tu llave, consulta Google AI Studio. Los modelos Gemini 3.x no
aceptan `thinkingBudget: 0`; el código usa `thinkingLevel`.

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` y `npm start` | Compilación y servidor de producción |
| `npm run typecheck` | TypeScript estricto |
| `npm run lint` | ESLint (sin `any` y con `.tsx` de 150 líneas como máximo) |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run test:rls` | Pruebas de aislamiento RLS; requieren `.env.test.local` apuntando a un Supabase de pruebas, **nunca** al real |
| `npm run check` | typecheck + lint + test |
| `npm run webkit:se` y `npm run webkit:max` | Abre la app en WebKit emulando un iPhone de 375 y 430 px |

## Privacidad

- Las fotos se comprimen y se limpian de metadatos en el navegador, se envían una por una a la
  IA y **no se guardan** en ningún lugar.
- Los tickets se recortan antes de enviarlos, para dejar fuera datos de tarjeta, RFC o nombres.
- Cada usuario solo ve sus datos (Row Level Security). El superadministrador puede consultarlos
  en solo lectura, pero no modificarlos.

## Mantenimiento

- **Proyecto de Supabase pausado**: la capa gratuita pausa los proyectos tras unos 7 días sin
  uso. En el panel de Supabase, abre el proyecto y elige *Restore project*; los datos se
  conservan.
- **Vercel Hobby** es solo para uso personal y no comercial.
- **Límites de IA**: por usuario y por día hay 30 detecciones, 5 menús, 60 recetas y 40 ajustes.
  Si se agota la cuota gratuita de Gemini, la app lo avisa y no genera cargos.
