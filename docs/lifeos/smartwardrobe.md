# SmartWardrobe — Nivel 1 (MVP): inventario personal de prendas

- **Estado:** construido **solo en local** (2026-12-10), sin publicar. Decisión D8 en
  [plan.md](plan.md): se aceptan todas las opciones «Recomendado» de
  [propuesta-smartwardrobe.md §5](propuesta-smartwardrobe.md), salvo que se construye ya (sin
  esperar a T168).
- **Migración:** `supabase/migrations/20261218000100_smartwardrobe.sql` (tabla, RLS, bucket y
  políticas de Storage, función de huérfanas). Aplicada en local con `npx supabase migration up`.
- **Reglas:** D2 (datos por integrante), D3 (ningún rol administrativo ve datos personales),
  D4 sin cambios (**ninguna foto ni dato del guardarropa va a una IA**), D7 (el dependiente sin
  tutor se borra con sus datos).

## 1. Qué hace

| Pantalla | Qué permite |
|---|---|
| Perfil → «Ropa» | Entrada al módulo (no hay pestaña nueva en la barra inferior). |
| `/ropa` | Selector «Yo» + tutelados; contador «N de 300 prendas activas»; cuadrícula con miniatura, nombre, categoría y colores; filtros por categoría, color, temporada y ocasión (GET, funciona sin JavaScript); vista de archivadas. |
| `/ropa/nueva?sujeto=<id>` | Alta: foto opcional (cámara o galería) con aviso «prenda sola, sin personas», recorte opcional, color dominante sugerido en el navegador, nombre, categoría, hasta 3 colores, temporadas, ocasiones, talla, marca y notas. |
| `/ropa/[itemId]` | Editar (incluye cambiar o quitar la foto), archivar/restaurar y eliminar (con la foto). |

Un adulto ve solo su guardarropa y el de los dependientes que tutela; nunca el de otro adulto
del hogar.

## 2. Decisiones concretas

| Tema | Decisión |
|---|---|
| Tablas | Una sola: `wardrobe_items`. Los niveles 2–3 añadirán las suyas. |
| Catálogos (cerrados, en la base y en `src/modules/wardrobe/catalog.ts`) | Categoría: `superior, inferior, vestido, abrigo, calzado, accesorio, ropa_interior, deporte`. Colores (18): `negro, blanco, gris, beige, cafe, azul_marino, azul, celeste, verde, amarillo, naranja, rojo, vino, rosa, morado, dorado, plateado, multicolor`. Temporadas: `calor, frio, lluvia, todo`. Ocasiones: `casual, trabajo, escuela, formal, deporte, casa`. Una prueba unitaria comprueba que la app y los `check` de la migración coinciden. |
| Límites de la ficha | Nombre 1–60, talla ≤ 20, marca ≤ 40, notas ≤ 200 (recortados; vacío → `null`); ≤ 3 colores. |
| Filtro de temporada | Pedir «calor» también muestra las prendas de «todo el año». |
| Escritura | RLS directa (no RPC) con `can_access_subject(subject_id)` en select/insert/update/delete. |
| Sujeto inmutable | Un trigger impide cambiar `subject_id` (la foto vive en la carpeta del sujeto). |
| Tope | 300 prendas **activas** (sin `archived_at`) por sujeto, en la base (`LIMITE_PRENDAS`), con `pg_advisory_xact_lock` por sujeto para que dos altas simultáneas no lo rebasen. Restaurar una archivada también cuenta. |
| Foto | Opcional. JPEG comprimido en el navegador a 1024 px y ≤ 900 KB (sin EXIF: se recodifica con canvas). Se sube desde la Server Action con la sesión del usuario (cabe en el límite de 1 MB de las Server Actions; no se cambió `next.config.ts`). El servidor revisa tipo, tamaño y la firma JPEG (`FF D8 FF`). |
| Ruta | `<subject_id>/<item_id>.jpg`; la base solo acepta esa ruta en `photo_path` (check). |
| Alta con foto | Primero se crea la prenda, luego se sube la foto y se enlaza. Si la foto falla, se deshace el alta y se limpian huérfanas: no quedan prendas a medias. |
| Mostrar fotos | URL firmadas de **1 hora**, pedidas en un solo `createSignedUrls` por lista. Sin miniatura aparte (ver pendientes). |
| Color dominante | En el cliente, sin IA: imagen reducida a 48×48, 60 % central, cubetas de color y el color de catálogo más cercano (distancia «redmean»). Se ofrece como sugerencia; la persona decide. |
| Reutilización | `compressImage` (nuevo parámetro opcional `{ maxSide, maxBytes }`, mismos valores por defecto) y `TicketCropper` + `cropImage` (nuevos textos opcionales `title`, `hint`, `alt`; el ticket no cambia). `PhotoPicker` **no** se reutiliza tal cual: está atado a los tipos de captura (refri/alacena/ticket) y a 5 fotos; `PhotoField` repite su patrón de cámara/galería para una sola foto. |
| Superadmin | El panel (`src/modules/admin`) no lista ni cuenta nada del guardarropa (prueba unitaria). Su acción de borrar cuenta solo llama a la limpieza de fotos huérfanas. |
| Clave de servicio | Único uso en el módulo: `src/modules/wardrobe/cleanup.ts`, que pide rutas huérfanas y las borra. No lee prendas, no firma ni descarga fotos (prueba unitaria). |

## 3. Base de datos

```text
wardrobe_items
  id uuid pk default gen_random_uuid()
  subject_id uuid not null → personal_subjects(id) on delete cascade
  name text (1–60, recortado)          category text (catálogo)
  colors text[] (catálogo, ≤ 3)        seasons text[] (catálogo)      occasions text[] (catálogo)
  size text null (≤ 20)  brand text null (≤ 40)  notes text null (≤ 200)
  photo_path text null  check = subject_id || '/' || id || '.jpg'
  archived_at timestamptz null, created_at, updated_at (trigger set_updated_at)
  índice (subject_id, archived_at, created_at desc)
  trigger wardrobe_items_guard: sujeto inmutable + tope de 300 activas
```

### Políticas

| Objeto | Operación | Regla |
|---|---|---|
| `wardrobe_items` | select / insert / update / delete | `can_access_subject(subject_id)` (propio o tutor). `anon` sin permisos. |
| `storage.buckets` | — | `wardrobe`, **privado**, 1 MB máx., solo `image/jpeg`. |
| `storage.objects` (bucket `wardrobe`) | select / delete | `can_access_subject(wardrobe_photo_subject(name))` |
| `storage.objects` (bucket `wardrobe`) | insert / update | lo anterior **y** existe una prenda con el id de la ruta y el mismo sujeto. Rutas con otra forma (otra extensión, nombre libre, sujeto distinto al de la prenda) se rechazan. |

`wardrobe_photo_subject(name)` equivale a `(storage.foldername(name))[1]::uuid`, pero devuelve
`NULL` (y por tanto niega) si la ruta no es exactamente `<uuid>/<uuid>.jpg`, en vez de fallar
con un error de conversión.

### Fotos huérfanas

`wardrobe_orphan_photos(p_limit)` (security definer, **solo `service_role`**) devuelve las rutas
del bucket que ninguna prenda usa y que además: tienen una ruta inválida, su sujeto ya no existe,
su prenda ya no existe, o llevan más de 1 hora sin prenda que las use (subida interrumpida).
Postgres no permite borrar objetos de Storage con SQL (`storage.protect_delete`), así que el
borrado lo hace `purgeOrphanWardrobePhotos()` con la API de Storage. Se llama:

| Evento | Dónde |
|---|---|
| Borrar una prenda (si falló el borrado directo de su foto) o quitarle la foto | `src/modules/wardrobe/actions.ts` |
| Guardar integrantes (quitar a un dependiente borra su sujeto y, en cascada, sus prendas) | `updateProfile` en `src/modules/profile/actions.ts` |
| Quitar a un miembro del hogar o salir de un hogar (el dependiente sin tutor se elimina, D7) | `removeMember`, `leaveHousehold` en `src/modules/household/sharing-actions.ts` |
| Eliminar una cuenta | `deleteUser` en `src/modules/admin/actions.ts` |

La limpieza nunca hace fallar la acción principal; lo que no se borre se recoge en la siguiente.

**No automatizado (pendiente):** borrados hechos fuera de la app (Studio, SQL directo, `auth`
desde el panel de Supabase) dejan fotos huérfanas hasta la siguiente llamada a la limpieza. No hay
tarea periódica (cron): en producción conviene una Edge Function o un Vercel Cron diario que llame
a la misma función. Las subidas interrumpidas se limpian solo cuando alguna de las acciones de
arriba corre después de 1 hora.

## 4. Pruebas

- **Unitarias** — `tests/unit/wardrobe.test.ts` (16): esquema de la ficha (normalización,
  catálogos, límites), ids, filtros, foto (opcional, JPEG, ≤ 900 KB, firma), catálogos y tope
  iguales a la migración, bucket privado, color más cercano y color dominante, el panel de admin
  no toca el guardarropa, la clave de servicio solo se usa en admin/auth/limpieza y el módulo no
  importa nada de IA.
- **RLS** — `tests/rls/wardrobe.test.ts` (13), con Supabase local:
  propio y tutelado (leer, editar, archivar); otro adulto del hogar (no ve ni toca lo propio ni
  al tutelado ajeno); owner sin tutela (no ve ni toca al dependiente de otro adulto, que sí lo ve
  su tutor); superadministrador, otra cuenta y anon (nada); la base rechaza catálogos ajenos,
  cambiar de sujeto y rutas de foto distintas; tope de 300 activas (la 301 falla, restaurar
  falla, archivar libera, otro sujeto no se afecta). Storage: bucket privado; subir, reemplazar y
  firmar la propia y la del tutelado; rechazo de rutas que no son de una prenda existente del
  mismo sujeto; otro adulto, superadmin, otra cuenta y anon no firman, descargan, suben, listan
  ni borran; solo `service_role` lista huérfanas; borrar la prenda deja la foto como huérfana y se
  borra; quitar al dependiente borra sus prendas en cascada y sus fotos aparecen como huérfanas.

## 5. Pendientes

- **Nivel 1 (mejoras):** miniatura de ~256 px aparte (hoy las listas usan la foto de 1024 px
  firmada; la transformación de imágenes de Supabase es de pago); tarea periódica de limpieza de
  huérfanas; pestaña «Perfil» activa también en `/ropa` (no se tocó `BottomNav`).
- **Nivel 2:** «me lo puse hoy» (`wardrobe_wear_log`), prendas sin uso (90/180 días), estado de
  lavandería (`laundry_state`), outfits guardados (`wardrobe_outfits`, `wardrobe_outfit_items`).
  Mismas reglas: `subject_id` → `personal_subjects` con cascada y RLS con `can_access_subject`.
- **Nivel 3:** sugerencias por reglas locales (temporada + ocasión + limpias + menos usadas)
  antes que IA; IA solo de texto (catálogos cerrados, ids opacos, sin `name` ni `notes`, nuevo
  `AiKind` `outfit` de 10/día) si las reglas no bastan; clima con Open-Meteo y la ciudad del
  hogar; lista de compras de ropa personal (`wardrobe_wishlist`); detección desde foto bloqueada
  por D4.
- **Despliegue:** la migración no se ha aplicado en remoto. Al publicar, revisar que el proyecto
  remoto tenga Storage habilitado y que el bucket quede privado.
