# Propuesta de diseño — SmartWardrobe (guardarropa inteligente)

- **Estado:** PROPUESTA para decisión del responsable del proyecto (2026-12-10). No hay código,
  migraciones ni esquema; las tablas y columnas de este documento son solo una propuesta.
- **Fase:** «5+ — API, IA, eventos y módulos» ([plan.md](plan.md)), que sigue sin alcance definido.
  Nada de esto se empieza sin registrar la decisión en `plan.md`.
- **Reglas que aplican:** D2 (datos personales por integrante), D3 (ningún rol administrativo ve
  datos personales), **D4 (no se envían fotos de ropa a la capa gratuita de Gemini)**, D7 (el
  dependiente sin tutor se borra con sus datos) y [fase-3 §5](fase-3-datos-personales.md): las
  tablas `wardrobe_*` cuelgan solo de `subject_id`, con las mismas reglas de acceso.

## 1. Restricción principal: D4

D4 y `ImagePurpose` en `src/core/ai/call-structured.ts` (solo `"alimentos" | "ticket"`) impiden
hoy que una foto de ropa llegue a Gemini. Por eso el MVP **no usa IA sobre fotos**: la foto se
guarda en almacenamiento privado y la ficha de la prenda se llena a mano, con ayudas locales en
el navegador (color dominante calculado en el cliente). Para detectar prendas desde una foto
haría falta, como mínimo, una API de pago sin uso de datos para entrenamiento y una decisión
nueva que modifique D4 (pregunta 2).

## 2. Patrones existentes que se reutilizan

| Patrón | Dónde está | Uso en SmartWardrobe |
|---|---|---|
| Sujetos personales y tutela | `personal_subjects`, `subject_guardians`, `can_access_subject()` e `is_guardian_of()` en `supabase/migrations/20261213000000_datos_personales.sql`; cotutela en `20261215000100_tutela_compartida.sql` | Cada tabla `wardrobe_*` con `subject_id` → `personal_subjects(id) on delete cascade`; RLS con `can_access_subject(subject_id)`. El owner sin tutela y el superadmin no ven nada (D3) |
| Borrado del dependiente huérfano | `personal_subjects_drop_orphan()` (misma migración) y `20261216000000_dependiente_sin_tutor.sql` | El `on delete cascade` borra las filas; **las fotos de Storage no se borran solas** (ver riesgos) |
| Captura de fotos | `src/modules/capture/components/PhotoPicker.tsx`, `lib/compress-image.ts`, `lib/crop-image.ts` | Cámara o galería, compresión a JPEG y recorte de la prenda en el cliente |
| Límites de IA | `src/core/ai/quota.ts` (`AiKind`, `AI_DAILY_LIMITS`) y `consume_ai_quota` / enum `ai_kind` en `20261204000000_casaweb_schema.sql` | Nuevo tipo `outfit` (p. ej. 10/día) solo si se aprueba la sugerencia con IA |
| Llamada estructurada y guardia de privacidad | `src/core/ai/call-structured.ts`, `src/core/ai/privacy.ts`, `src/core/ai/prompts/` | Prompt de outfits **solo con texto** (atributos de prendas, clima, ocasión), sin nombres ni datos corporales; la guardia lo revisa antes de enviarlo |
| Ruta de IA | `src/app/api/ai/detectar/route.ts` (auth → validación → cuota → `callStructured`) | Plantilla para `src/app/api/ai/outfit/route.ts` |
| Estructura de módulo | `src/modules/pantry/` (`actions.ts`, `queries.ts`, `schemas.ts`, `components/`) | `src/modules/wardrobe/` con la misma forma |
| Navegación | `src/core/ui/BottomNav.tsx` (Menú, Alacena, Recetas, Perfil) y `src/app/(app)/` | Ruta `src/app/(app)/ropa/`; entrada desde **Perfil** (no hay espacio para una 5.ª pestaña sin rediseñar) |
| Storage | **No existe**: ni buckets ni políticas en `supabase/migrations/` ([fase-0 §4.6](fase-0-linea-base.md)) | Habría que crear el primer bucket privado del proyecto |

## 3. Alcance por niveles

### Nivel 1 — MVP: inventario personal

| Funcionalidad | Valor | Pantallas | Datos nuevos (propuesta) |
|---|---|---|---|
| Selector de integrante | Ver el guardarropa propio o el de un tutelado | Cabecera en `/ropa` con «Yo» + tutelados | Ninguno (usa `personal_subjects` y `subject_guardians`) |
| Alta de prenda con foto | Saber qué hay sin abrir el clóset | `/ropa/nueva`: foto (opcional) → recorte → ficha | `wardrobe_items` (abajo) + objeto en Storage |
| Ficha: categoría, color, temporada, ocasión | Filtrar y, más adelante, combinar | Formulario con catálogos cerrados; color dominante sugerido en el cliente | Columnas de `wardrobe_items` |
| Lista y filtros | Encontrar rápido | `/ropa`: cuadrícula de miniaturas, filtros por categoría/color/temporada | — |
| Editar, archivar, eliminar | Mantener el inventario al día | `/ropa/[id]` | `archived_at` |

```text
wardrobe_items
  id uuid pk, subject_id uuid not null → personal_subjects(id) on delete cascade
  name text (≤ 60), category text (catálogo: superior, inferior, vestido, abrigo, calzado, accesorio, ropa_interior, deporte)
  colors text[] (catálogo cerrado, ≤ 3), seasons text[] (calor, frio, lluvia, todo), occasions text[] (casual, trabajo, escuela, formal, deporte, casa)
  size text null, brand text null, notes text (≤ 200) null
  photo_path text null  -- '<subject_id>/<item_id>.jpg' en el bucket privado 'wardrobe'
  archived_at timestamptz null, created_at, updated_at (trigger set_updated_at)
  RLS: select/insert/update/delete con can_access_subject(subject_id)
```

- **Privacidad:** bucket `wardrobe` **privado**, ruta con `subject_id` como primer segmento y
  políticas de `storage.objects` con `can_access_subject((storage.foldername(name))[1]::uuid)`;
  la app muestra las fotos con URL firmadas de corta duración. El superadmin y el owner sin
  tutela no ven nada. Sin IA: no sale ninguna foto ni dato a terceros.
- **Costo de IA:** cero.
- **Almacenamiento:** JPEG de ~1024 px (~150–250 KB) + miniatura de ~256 px (~20 KB). 100
  prendas por persona × 4 personas ≈ 100 MB; cabe en el 1 GB del plan gratuito de Supabase.

### Nivel 2 — Siguiente: uso y limpieza

| Funcionalidad | Valor | Pantallas | Datos nuevos |
|---|---|---|---|
| «Me lo puse hoy» | Saber qué se usa | Botón en la ficha y en la lista | `wardrobe_wear_log (id, subject_id, item_id → wardrobe_items on delete cascade, worn_on date)` |
| Prendas sin uso | Decidir qué donar o vender | `/ropa/sin-uso`: sin registro en 90/180 días | — (consulta) |
| Estado de lavandería | Saber qué está limpio | Interruptor limpio / en cesto | `wardrobe_items.laundry_state text` (limpio, sucio) |
| Outfits guardados manualmente | Reutilizar combinaciones | `/ropa/outfits` | `wardrobe_outfits (id, subject_id, name, occasion)` + `wardrobe_outfit_items (outfit_id, item_id)` |

- **Privacidad:** igual que el MVP; el historial de uso es dato personal (D2).
- **Costos:** cero IA; algunos KB por registro.

### Nivel 3 — Después: sugerencias e integración

| Funcionalidad | Valor | Notas |
|---|---|---|
| Sugerencia de outfit con IA según clima y ocasión | Decidir rápido qué ponerse | Solo **texto**: «superior, azul, calor, casual» por prenda limpia, con ids opacos; sin fotos, nombres, tallas ni datos corporales. Nuevo `AiKind` `outfit` (10/día); ~1–2 K tokens por llamada |
| Clima | Ajustar la sugerencia | No hay integración de clima. Propuesta: Open-Meteo (gratuito, sin clave) con la **ciudad** guardada en el hogar, nunca la ubicación exacta |
| Sugerencia sin IA | Alternativa gratuita | Reglas locales: temporada según temperatura + ocasión + prendas limpias + menos usadas |
| Lista de compras de ropa | Planear reposiciones | Lista **personal** (`wardrobe_wishlist`), separada de la lista de compras doméstica (D1 vs D2) |
| Crecimiento de menores | Avisar que una talla ya no queda | Requiere tallas y edad; se cruza con datos corporales → decisión aparte |
| Detección de prendas desde foto | Alta más rápida | Bloqueada por D4 (pregunta 2) |

## 4. Riesgos

1. **Fotos de menores.** Las fotos de ropa pueden mostrar al menor puesto o su entorno. Mitigar
   con: instrucción en la pantalla de «foto de la prenda sola, sin personas», recorte en el
   cliente, eliminación de metadatos EXIF (la recompresión por canvas ya los quita) y acceso
   solo para los tutores.
2. **Fotos huérfanas en Storage.** El `on delete cascade` de las filas no borra los objetos de
   Storage. Al eliminar una prenda, un dependiente (D7) o una cuenta hay que borrar la carpeta
   `<subject_id>/`; si no, quedan fotos personales sin dueño. Propuesta: borrado desde la acción
   del servidor y una limpieza periódica de huérfanos.
3. **Privacidad de imágenes con IA.** Enviar fotos a la capa gratuita viola D4; aun en una capa
   de pago, una foto puede revelar personas, casa o cuerpo. Por eso el MVP no envía imágenes.
4. **Fuga por texto.** Un nombre de prenda como «Playera de Sofía» filtraría un nombre. La
   sugerencia con IA no enviaría `name` ni `notes`, solo catálogos cerrados; la guardia de
   `privacy.ts` actúa como segunda barrera.
5. **Almacenamiento y costos.** Primer uso de Storage en el proyecto: hay que cuidar la cuota
   (1 GB gratis) y el egreso de imágenes (miniaturas en las listas, URL firmadas con caché).
6. **Superadmin y respaldo.** El panel de `src/modules/admin` no debe listar ni contar
   `wardrobe_*`; la clave de servicio salta la RLS, así que ningún código de servidor debe
   leer el guardarropa con ella.
7. **Alcance.** El módulo compite con T168/T169 y con el resto de la Fase 5+; conviene un MVP
   pequeño y medible.

## 5. Preguntas para decidir

1. **¿Se aprueba SmartWardrobe como primer módulo de la Fase 5+?** Recomendado: sí, solo el
   Nivel 1 (MVP), después de terminar T168 (despliegue en Vercel).
2. **¿Se mantiene D4 sin cambios (ninguna foto de ropa a la IA)?** Recomendado: **sí**; ficha
   manual con color sugerido en el cliente. Revisar solo si se contrata una API de pago sin uso
   de datos para entrenamiento.
3. **¿La foto es obligatoria u opcional?** Recomendado: opcional (se puede registrar sin foto).
4. **¿Se permiten fotos en el guardarropa de dependientes (menores)?** Recomendado: sí, solo
   de la prenda sola, con aviso en pantalla y visibles solo para sus tutores.
5. **¿Escrituras con RLS directa o con RPC `security definer` como `body_profiles`?**
   Recomendado: RLS directa con `can_access_subject` en las cuatro operaciones (más simple;
   las tablas no se mezclan con datos del hogar).
6. **¿Bucket privado de Supabase Storage con URL firmadas?** Recomendado: sí, `wardrobe`
   privado, ruta `<subject_id>/<item_id>.jpg`, URL firmadas de 1 hora.
7. **¿Catálogos cerrados (categoría, color, temporada, ocasión) o texto libre?** Recomendado:
   cerrados; filtran mejor y son seguros para enviar a la IA más adelante.
8. **¿Dónde vive en la navegación?** Recomendado: `/ropa`, con entrada desde Perfil; no añadir
   una 5.ª pestaña por ahora.
9. **¿Un tutor puede ver el guardarropa de otro adulto del hogar?** Recomendado: no; solo el
   propio y el de sus tutelados (igual que Body Architect, D3).
10. **¿Qué se hace con las fotos al borrar una prenda, un dependiente o una cuenta?**
    Recomendado: borrado inmediato desde el servidor + limpieza periódica de huérfanos.
11. **¿Sugerencia de outfits con IA (texto) o solo con reglas locales?** Recomendado: primero
    reglas locales (Nivel 3, costo cero); la IA de texto solo si las reglas no bastan, con
    `AiKind` `outfit` de 10/día.
12. **¿Integrar clima?** Recomendado: sí en el Nivel 3, con Open-Meteo y la ciudad del hogar,
    nunca la ubicación del dispositivo.
13. **¿La lista de compras de ropa es personal o se suma a la lista doméstica?** Recomendado:
    personal (`wardrobe_wishlist`), para no exponer datos personales al hogar (D1/D2).
14. **¿Límite de prendas por persona?** Recomendado: 300 prendas activas por sujeto, para
    acotar el almacenamiento.
