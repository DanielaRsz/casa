-- =============================================================================
-- LIFE OS — SmartWardrobe, Nivel 1 (MVP): inventario personal de prendas
-- Diseño y decisiones: docs/lifeos/smartwardrobe.md (D8 en docs/lifeos/plan.md)
--
--   · wardrobe_items: prendas de un sujeto personal (propio o tutelado), con catálogos cerrados
--     de categoría, colores, temporadas y ocasiones, y foto opcional.
--   · Acceso: RLS directa con can_access_subject() en select/insert/update/delete. El owner sin
--     tutela, otro adulto del hogar y el superadministrador no ven nada (D3).
--   · Límite: 300 prendas activas (sin archivar) por sujeto, validado aquí.
--   · Fotos: bucket PRIVADO `wardrobe`, ruta `<subject_id>/<item_id>.jpg`, mismas reglas de
--     acceso por el primer segmento de la ruta; la app usa URL firmadas de 1 hora.
--   · Fotos huérfanas: wardrobe_orphan_photos() (solo service_role) lista las que ya no tienen
--     prenda; la app las borra con la API de Storage (no se pueden borrar con SQL).
--   · Sin IA (D4): ninguna foto ni dato del guardarropa sale a terceros.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Prendas
-- ---------------------------------------------------------------------------
create table public.wardrobe_items (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.personal_subjects (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60 and name = btrim(name)),
  category    text not null check (category in (
                'superior', 'inferior', 'vestido', 'abrigo', 'calzado', 'accesorio', 'ropa_interior', 'deporte')),
  colors      text[] not null default '{}' check (
                cardinality(colors) <= 3
                and colors <@ array['negro', 'blanco', 'gris', 'beige', 'cafe', 'azul_marino', 'azul', 'celeste',
                                    'verde', 'amarillo', 'naranja', 'rojo', 'vino', 'rosa', 'morado', 'dorado',
                                    'plateado', 'multicolor']::text[]),
  seasons     text[] not null default '{}' check (
                cardinality(seasons) <= 4 and seasons <@ array['calor', 'frio', 'lluvia', 'todo']::text[]),
  occasions   text[] not null default '{}' check (
                cardinality(occasions) <= 6
                and occasions <@ array['casual', 'trabajo', 'escuela', 'formal', 'deporte', 'casa']::text[]),
  size        text check (size is null or (char_length(size) between 1 and 20 and size = btrim(size))),
  brand       text check (brand is null or (char_length(brand) between 1 and 40 and brand = btrim(brand))),
  notes       text check (notes is null or (char_length(notes) between 1 and 200 and notes = btrim(notes))),
  -- Única ruta válida de la foto: '<subject_id>/<id>.jpg' en el bucket privado `wardrobe`.
  photo_path  text check (photo_path is null or photo_path = subject_id::text || '/' || id::text || '.jpg'),
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index wardrobe_items_subject_idx on public.wardrobe_items (subject_id, archived_at, created_at desc);

create trigger wardrobe_items_updated_at before update on public.wardrobe_items
  for each row execute function public.set_updated_at();

-- Límite de 300 prendas activas por sujeto y sujeto inmutable (la foto cuelga de su carpeta).
create or replace function public.wardrobe_items_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.subject_id is distinct from old.subject_id then
    raise exception 'SUJETO_INMUTABLE' using errcode = 'P0001';
  end if;
  if new.archived_at is null and (tg_op = 'INSERT' or old.archived_at is not null) then
    -- Serializa las altas de un mismo sujeto para que dos inserciones simultáneas no pasen el tope.
    perform pg_advisory_xact_lock(hashtextextended('wardrobe_items:' || new.subject_id::text, 0));
    if (select count(*) from public.wardrobe_items i
        where i.subject_id = new.subject_id and i.archived_at is null and i.id <> new.id) >= 300 then
      raise exception 'LIMITE_PRENDAS' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.wardrobe_items_guard() from public, anon, authenticated;
create trigger wardrobe_items_guard before insert or update on public.wardrobe_items
  for each row execute function public.wardrobe_items_guard();

-- ---------------------------------------------------------------------------
-- 2. RLS directa: el propio sujeto y sus tutores, en las cuatro operaciones
-- ---------------------------------------------------------------------------
alter table public.wardrobe_items enable row level security;
revoke all on table public.wardrobe_items from anon, authenticated;
grant select, insert, update, delete on table public.wardrobe_items to authenticated;

create policy "wardrobe_items: leer propio o tutelado" on public.wardrobe_items
  for select to authenticated using (public.can_access_subject(subject_id));
create policy "wardrobe_items: crear propio o tutelado" on public.wardrobe_items
  for insert to authenticated with check (public.can_access_subject(subject_id));
create policy "wardrobe_items: editar propio o tutelado" on public.wardrobe_items
  for update to authenticated
  using (public.can_access_subject(subject_id)) with check (public.can_access_subject(subject_id));
create policy "wardrobe_items: borrar propio o tutelado" on public.wardrobe_items
  for delete to authenticated using (public.can_access_subject(subject_id));

-- ---------------------------------------------------------------------------
-- 3. Storage: bucket privado `wardrobe`
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe', 'wardrobe', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Sujeto dueño de una ruta '<subject_id>/<item_id>.jpg' (primer segmento), o NULL si la ruta no
-- tiene exactamente esa forma. Equivale a (storage.foldername(name))[1]::uuid sin fallar con rutas
-- mal formadas.
create or replace function public.wardrobe_photo_subject(p_name text)
returns uuid language sql immutable set search_path = '' as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    then split_part(p_name, '/', 1)::uuid
  end;
$$;

-- Prenda de la ruta (segundo segmento sin «.jpg»), o NULL si la ruta no es válida.
create or replace function public.wardrobe_photo_item(p_name text)
returns uuid language sql immutable set search_path = '' as $$
  select case when public.wardrobe_photo_subject(p_name) is not null
              then left(split_part(p_name, '/', 2), 36)::uuid end;
$$;
grant execute on function public.wardrobe_photo_subject(text), public.wardrobe_photo_item(text) to authenticated;

create policy "wardrobe: leer fotos propias o tuteladas" on storage.objects
  for select to authenticated
  using (bucket_id = 'wardrobe' and public.can_access_subject(public.wardrobe_photo_subject(name)));

-- Solo se sube la foto de una prenda que ya existe y es del mismo sujeto de la carpeta.
-- (`objects.name`: dentro del EXISTS, `name` a secas sería la columna de wardrobe_items.)
create policy "wardrobe: subir fotos propias o tuteladas" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'wardrobe'
    and public.can_access_subject(public.wardrobe_photo_subject(name))
    and exists (select 1 from public.wardrobe_items i
                where i.id = public.wardrobe_photo_item(objects.name)
                  and i.subject_id = public.wardrobe_photo_subject(objects.name)));

create policy "wardrobe: reemplazar fotos propias o tuteladas" on storage.objects
  for update to authenticated
  using (bucket_id = 'wardrobe' and public.can_access_subject(public.wardrobe_photo_subject(name)))
  with check (
    bucket_id = 'wardrobe'
    and public.can_access_subject(public.wardrobe_photo_subject(name))
    and exists (select 1 from public.wardrobe_items i
                where i.id = public.wardrobe_photo_item(objects.name)
                  and i.subject_id = public.wardrobe_photo_subject(objects.name)));

create policy "wardrobe: borrar fotos propias o tuteladas" on storage.objects
  for delete to authenticated
  using (bucket_id = 'wardrobe' and public.can_access_subject(public.wardrobe_photo_subject(name)));

-- ---------------------------------------------------------------------------
-- 4. Fotos huérfanas (riesgo 2 de la propuesta)
-- ---------------------------------------------------------------------------
-- Una foto es huérfana si ninguna prenda la referencia y además: su ruta no es válida, su sujeto
-- ya no existe (dependiente o cuenta eliminados: la cascada borró las prendas), su prenda ya no
-- existe, o lleva más de una hora sin prenda que la use (subida interrumpida). Solo devuelve
-- rutas; el borrado lo hace el servidor con la API de Storage. Solo la ejecuta service_role.
create or replace function public.wardrobe_orphan_photos(p_limit int default 500)
returns setof text language sql stable security definer set search_path = '' as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'wardrobe'
    and not exists (select 1 from public.wardrobe_items i where i.photo_path = o.name)
    and (public.wardrobe_photo_subject(o.name) is null
         or not exists (select 1 from public.personal_subjects s
                        where s.id = public.wardrobe_photo_subject(o.name))
         or not exists (select 1 from public.wardrobe_items i
                        where i.id = public.wardrobe_photo_item(o.name))
         or o.created_at < now() - interval '1 hour')
  order by o.created_at
  limit least(greatest(coalesce(p_limit, 500), 1), 1000);
$$;
revoke execute on function public.wardrobe_orphan_photos(int) from public, anon, authenticated;
grant execute on function public.wardrobe_orphan_photos(int) to service_role;
