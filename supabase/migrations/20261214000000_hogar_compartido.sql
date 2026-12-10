-- =============================================================================
-- LIFE OS — Fase 4: seguridad multiusuario y household_id explícito
-- Diseño y decisiones: docs/lifeos/fase-4-hogar-compartido.md
--
-- Los datos domésticos (D1) pasan a ser del HOGAR: preference_profiles (uno por hogar),
-- pantry_items, ingredient_prices, menus, menu_dishes, shopping_items y saved_recipes llevan
-- household_id (FK a households, cascade). Decisión del 2026-12-09: se conservan mientras el hogar
-- exista y se borran con él (al irse la última cuenta, FR-002). user_id queda como AUTOR: lo pone
-- la base, no cambia al editar y se vuelve NULL si la cuenta se elimina.
--
-- RLS: cualquier cuenta del hogar (owner o member) lee y escribe sus datos domésticos. El
-- superadministrador conserva la lectura de alacena, precios, menús, compras y recetario
-- (FR-026), pero ya NO lee preference_profiles (gustos y restricciones del hogar).
-- Los datos personales (Fase 3) no cambian: solo su sujeto y sus tutores (D2, D3).
-- ai_usage sigue siendo por cuenta: es la cuota de uso de cada cuenta, no un dato del hogar.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Pertenencia al hogar
-- ---------------------------------------------------------------------------
create or replace function public.is_household_member(p_household_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_users
                 where household_id = p_household_id and user_id = (select auth.uid()));
$$;

-- Hogar con el que trabaja la cuenta con sesión: el suyo como owner o, si no, el primero al que se
-- unió (mismo criterio que la app). Elegir otro hogar será parte de la compartición (Fase 5).
create or replace function public.current_household_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select household_id from public.household_users
  where user_id = (select auth.uid())
  order by (role = 'owner') desc, created_at, household_id
  limit 1;
$$;
revoke execute on function public.is_household_member(uuid), public.current_household_id() from public, anon;
grant execute on function public.is_household_member(uuid), public.current_household_id() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. household_id en las tablas domésticas (con los datos existentes)
-- ---------------------------------------------------------------------------
do $$
declare
  t         text;
  v_missing boolean;
begin
  foreach t in array array['preference_profiles', 'pantry_items', 'ingredient_prices', 'menus',
                           'menu_dishes', 'shopping_items', 'saved_recipes'] loop
    execute format('alter table public.%I add column household_id uuid references public.households (id) on delete cascade', t);
    execute format(
      'update public.%I d set household_id = (
         select hu.household_id from public.household_users hu
         where hu.user_id = d.user_id
         order by (hu.role = ''owner'') desc, hu.created_at, hu.household_id
         limit 1)', t);
    execute format('select exists (select 1 from public.%I where household_id is null)', t) into v_missing;
    if v_missing then
      raise exception 'Hay filas de % sin hogar: su cuenta no tiene identidad (revisar antes de migrar).', t;
    end if;
    execute format('alter table public.%I alter column household_id set not null', t);
    execute format('alter table public.%I alter column household_id set default public.current_household_id()', t);
    execute format('create index %I on public.%I (household_id)', t || '_household_idx', t);
  end loop;
end $$;

-- Las políticas anteriores (por user_id) se sustituyen en la sección 6.
do $$
declare
  t text;
begin
  foreach t in array array['preference_profiles', 'pantry_items', 'ingredient_prices', 'menus',
                           'menu_dishes', 'shopping_items', 'saved_recipes'] loop
    execute format('drop policy %I on public.%I', t || ': dueño', t);
    execute format('drop policy %I on public.%I', t || ': superadmin lee', t);
  end loop;
end $$;

-- Un perfil por hogar.
do $$
begin
  if exists (select 1 from public.preference_profiles group by household_id having count(*) > 1) then
    raise exception 'Hay hogares con más de un preference_profiles: no se pueden unificar automáticamente.';
  end if;
end $$;
alter table public.preference_profiles drop constraint preference_profiles_pkey;
alter table public.preference_profiles drop column user_id;
alter table public.preference_profiles add primary key (household_id);
insert into public.preference_profiles (household_id)
select h.id from public.households h
on conflict (household_id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. user_id = autor (nullable; la cuenta eliminada deja NULL)
-- ---------------------------------------------------------------------------
-- Los precios se identifican por hogar (antes, por usuario).
alter table public.ingredient_prices drop constraint ingredient_prices_pkey;
alter table public.ingredient_prices add primary key (household_id, normalized_name, base_unit);

create or replace function public.set_author()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := coalesce((select auth.uid()), new.user_id);
  elsif new.user_id is not null then
    -- Nadie cambia el autor por otra cuenta; sí puede quedar NULL (cascada al eliminar la cuenta).
    new.user_id := old.user_id;
  end if;
  return new;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['pantry_items', 'ingredient_prices', 'menus', 'menu_dishes',
                           'shopping_items', 'saved_recipes'] loop
    execute format('alter table public.%I drop constraint %I', t, t || '_user_id_fkey');
    execute format('alter table public.%I alter column user_id drop not null', t);
    execute format('alter table public.%I add constraint %I foreign key (user_id)
                      references auth.users (id) on delete set null', t, t || '_user_id_fkey');
    execute format('create trigger %I before insert or update on public.%I
                      for each row execute function public.set_author()', t || '_author', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Unicidad e integridad por hogar
-- ---------------------------------------------------------------------------
alter table public.pantry_items drop constraint pantry_items_user_id_normalized_name_unit_key;
alter table public.pantry_items add constraint pantry_items_household_name_unit_key
  unique (household_id, normalized_name, unit);
drop index public.pantry_items_user_expires_idx;
create index pantry_items_household_expires_idx on public.pantry_items (household_id, expires_on);


-- Un solo menú activo por hogar (FR-023).
drop index public.menus_one_active_per_user;
drop index public.menus_user_created_idx;
create unique index menus_one_active_per_household on public.menus (household_id) where status = 'activo';
create index menus_household_created_idx on public.menus (household_id, created_at desc);
alter table public.menus add constraint menus_id_household_key unique (id, household_id);

-- Platillos y compras pertenecen al mismo hogar que su menú.
alter table public.menu_dishes add constraint menu_dishes_menu_household_fkey
  foreign key (menu_id, household_id) references public.menus (id, household_id) on delete cascade;
alter table public.menu_dishes add constraint menu_dishes_id_household_key unique (id, household_id);
alter table public.shopping_items add constraint shopping_items_menu_household_fkey
  foreign key (menu_id, household_id) references public.menus (id, household_id) on delete cascade;

-- Una receta solo puede venir de un platillo de su propio hogar.
drop index public.saved_recipes_user_dish_idx;
create unique index saved_recipes_household_dish_idx on public.saved_recipes (household_id, source_dish_id)
  where source_dish_id is not null;
alter table public.saved_recipes add constraint saved_recipes_source_dish_household_fkey
  foreign key (source_dish_id, household_id) references public.menu_dishes (id, household_id)
  on delete set null (source_dish_id);

-- ---------------------------------------------------------------------------
-- 5. Alta: el perfil del hogar se crea con el hogar
-- ---------------------------------------------------------------------------
create or replace function public.households_create_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.preference_profiles (household_id) values (new.id) on conflict do nothing;
  return null;
end $$;
revoke execute on function public.households_create_profile() from public, anon, authenticated;
create trigger households_create_profile after insert on public.households
  for each row execute function public.households_create_profile();

create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.accounts (id, email) values (new.id, new.email);
  perform public.provision_account_identity(new.id);
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 6. RLS multiusuario
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['preference_profiles', 'pantry_items', 'ingredient_prices', 'menus',
                           'menu_dishes', 'shopping_items', 'saved_recipes'] loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using ((select public.is_household_member(household_id)))
         with check ((select public.is_household_member(household_id)))',
      t || ': hogar', t);
    -- FR-026, salvo los gustos y restricciones del hogar (preference_profiles).
    if t <> 'preference_profiles' then
      execute format(
        'create policy %I on public.%I for select to authenticated using ((select public.is_superadmin()))',
        t || ': superadmin lee', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 7. RPC de negocio por hogar (security invoker: RLS sigue aplicando)
-- ---------------------------------------------------------------------------
create or replace function public.add_pantry_items_to(p_household_id uuid, p_items jsonb, p_source public.item_source)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_household_member(p_household_id) then
    raise exception 'HOGAR_AJENO';
  end if;
  insert into public.pantry_items (household_id, name, normalized_name, quantity, unit, expires_on, source)
  select p_household_id,
         i ->> 'name',
         i ->> 'normalized_name',
         (i ->> 'quantity')::numeric,
         (i ->> 'unit')::public.unit,
         nullif(i ->> 'expires_on', '')::date,
         p_source
  from jsonb_array_elements(p_items) as i
  on conflict (household_id, normalized_name, unit) do update
    set quantity   = public.pantry_items.quantity + excluded.quantity,
        expires_on = least(public.pantry_items.expires_on, excluded.expires_on);
end $$;

create or replace function public.add_pantry_items(p_items jsonb, p_source public.item_source)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid := public.current_household_id();
begin
  if v_household is null then
    raise exception 'SIN_HOGAR';
  end if;
  perform public.add_pantry_items_to(v_household, p_items, p_source);
end $$;

create or replace function public.create_menu(p_menu jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid := public.current_household_id();
  v_id        uuid;
begin
  if v_household is null then
    raise exception 'SIN_HOGAR';
  end if;
  if jsonb_array_length(p_menu -> 'dishes') <> 45 then
    raise exception 'MENU_INCOMPLETO';
  end if;

  update public.menus set status = 'historico'
  where household_id = v_household and status = 'activo';

  insert into public.menus (household_id, start_date, budget_cents, household_size)
  values (v_household,
          (p_menu ->> 'start_date')::date,
          (p_menu ->> 'budget_cents')::integer,
          (p_menu ->> 'household_size')::smallint)
  returning id into v_id;

  insert into public.menu_dishes
    (menu_id, household_id, day_index, meal, name, ingredients, estimated_cost_cents, is_leftover, nutrition)
  select v_id, v_household,
         (d ->> 'day_index')::smallint,
         (d ->> 'meal')::public.meal_type,
         d ->> 'name',
         d -> 'ingredients',
         (d ->> 'estimated_cost_cents')::integer,
         coalesce((d ->> 'is_leftover')::boolean, false),
         case when jsonb_typeof(d -> 'nutrition') = 'object' then d -> 'nutrition' end
  from jsonb_array_elements(p_menu -> 'dishes') as d;

  update public.menu_dishes ld
     set leftover_from_id = src.id
    from jsonb_array_elements(p_menu -> 'dishes') as d,
         public.menu_dishes src
   where jsonb_typeof(d -> 'leftover_from') = 'object'
     and ld.menu_id   = v_id
     and ld.day_index = (d ->> 'day_index')::smallint
     and ld.meal      = (d ->> 'meal')::public.meal_type
     and src.menu_id  = v_id
     and src.day_index = (d -> 'leftover_from' ->> 'day_index')::smallint
     and src.meal      = (d -> 'leftover_from' ->> 'meal')::public.meal_type;

  insert into public.shopping_items
    (menu_id, household_id, name, normalized_name, quantity, unit, price_cents, price_source)
  select v_id, v_household,
         s ->> 'name',
         s ->> 'normalized_name',
         (s ->> 'quantity')::numeric,
         (s ->> 'unit')::public.unit,
         (s ->> 'price_cents')::integer,
         (s ->> 'price_source')::public.price_source
  from jsonb_array_elements(p_menu -> 'shopping') as s;

  return v_id;
end $$;

create or replace function public.replace_pending_shopping(p_menu_id uuid, p_items jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid;
begin
  select household_id into v_household from public.menus
  where id = p_menu_id and status = 'activo' and public.is_household_member(household_id);
  if v_household is null then
    raise exception 'MENU_NO_ENCONTRADO';
  end if;

  delete from public.shopping_items
  where menu_id = p_menu_id and purchased_at is null;

  insert into public.shopping_items
    (menu_id, household_id, name, normalized_name, quantity, unit, price_cents, price_source)
  select p_menu_id, v_household,
         s ->> 'name',
         s ->> 'normalized_name',
         (s ->> 'quantity')::numeric,
         (s ->> 'unit')::public.unit,
         (s ->> 'price_cents')::integer,
         (s ->> 'price_source')::public.price_source
  from jsonb_array_elements(p_items) as s;
end $$;

create or replace function public.mark_dish_cooked(p_dish_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_dish public.menu_dishes;
  v_ing  jsonb;
  v_item public.pantry_items;
  v_q    numeric;
begin
  select * into v_dish from public.menu_dishes
  where id = p_dish_id and public.is_household_member(household_id)
  for update;

  if not found then
    raise exception 'PLATILLO_NO_ENCONTRADO';
  end if;
  if v_dish.cooked_at is not null then
    return;
  end if;

  for v_ing in select * from jsonb_array_elements(v_dish.ingredients) loop
    for v_item in
      select * from public.pantry_items
      where household_id = v_dish.household_id and normalized_name = v_ing ->> 'normalized_name'
      for update
    loop
      v_q := public.convert_qty((v_ing ->> 'quantity')::numeric,
                                (v_ing ->> 'unit')::public.unit,
                                v_item.unit);
      if v_q is not null then
        if v_item.quantity - v_q <= 0 then
          delete from public.pantry_items where id = v_item.id;
        else
          update public.pantry_items set quantity = quantity - v_q where id = v_item.id;
        end if;
        exit;
      end if;
    end loop;
  end loop;

  update public.menu_dishes set cooked_at = now() where id = p_dish_id;
end $$;

create or replace function public.mark_shopping_item_purchased(p_item_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_item public.shopping_items;
begin
  select * into v_item from public.shopping_items
  where id = p_item_id and public.is_household_member(household_id)
  for update;

  if not found then
    raise exception 'PRODUCTO_NO_ENCONTRADO';
  end if;
  if v_item.purchased_at is not null then
    return;
  end if;

  update public.shopping_items set purchased_at = now() where id = p_item_id;

  perform public.add_pantry_items_to(
    v_item.household_id,
    jsonb_build_array(jsonb_build_object(
      'name', v_item.name,
      'normalized_name', v_item.normalized_name,
      'quantity', v_item.quantity,
      'unit', v_item.unit)),
    'compra');
end $$;

revoke execute on function public.add_pantry_items_to(uuid, jsonb, public.item_source) from public, anon;
grant execute on function public.add_pantry_items_to(uuid, jsonb, public.item_source) to authenticated;
