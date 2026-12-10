-- =============================================================================
-- CasaWeb v1.0 — Esquema de base de datos para Supabase (PostgreSQL 15+)
-- Contrato de diseño: en la implementación se copia a supabase/migrations/.
-- Se ejecuta completo en el SQL Editor de Supabase o con `supabase db push`.
-- Constitución III: RLS activo en TODAS las tablas; las escrituras quedan
-- restringidas al dueño (auth.uid()) y el superadministrador solo puede leer
-- datos ajenos.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tipos
-- ---------------------------------------------------------------------------
create type public.app_role     as enum ('user', 'superadmin');
create type public.unit         as enum ('pieza', 'g', 'kg', 'ml', 'l', 'paquete');
create type public.item_source  as enum ('foto', 'ticket', 'manual', 'compra');
create type public.price_source as enum ('estimado', 'ticket', 'manual');
create type public.menu_status  as enum ('activo', 'historico');
create type public.meal_type    as enum ('desayuno', 'comida', 'cena');
create type public.ai_kind      as enum ('deteccion', 'menu', 'receta', 'ajuste');

-- ---------------------------------------------------------------------------
-- 2. Utilidades
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Convierte una cantidad entre unidades compatibles (g<->kg, ml<->l, iguales).
-- Devuelve NULL si las unidades no son compatibles.
create or replace function public.convert_qty(q numeric, from_u public.unit, to_u public.unit)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when from_u = to_u                    then q
    when from_u = 'g'  and to_u = 'kg'    then q / 1000
    when from_u = 'kg' and to_u = 'g'     then q * 1000
    when from_u = 'ml' and to_u = 'l'     then q / 1000
    when from_u = 'l'  and to_u = 'ml'    then q * 1000
    else null
  end
$$;

-- ---------------------------------------------------------------------------
-- 3. Cuentas y roles
-- ---------------------------------------------------------------------------
create table public.accounts (
  id                   uuid primary key references auth.users (id) on delete cascade,
  email                text not null unique,
  role                 public.app_role not null default 'user',
  active               boolean not null default true,
  must_change_password boolean not null default true,
  created_at           timestamptz not null default now()
);

-- Crea la cuenta automáticamente al dar de alta un usuario en Auth.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.accounts (id, email) values (new.id, new.email);
  insert into public.preference_profiles (user_id) values (new.id);
  return new;
end $$;

-- ¿El usuario actual es superadministrador activo?
create or replace function public.is_superadmin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.accounts
    where id = (select auth.uid()) and role = 'superadmin' and active
  )
$$;
revoke execute on function public.is_superadmin() from public, anon;
grant  execute on function public.is_superadmin() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Perfil de preferencias (1 por usuario)
-- ---------------------------------------------------------------------------
create table public.preference_profiles (
  user_id              uuid primary key references auth.users (id) on delete cascade,
  favorite_dishes      text[] not null default '{}' check (cardinality(favorite_dishes) <= 30),
  disliked_ingredients text[] not null default '{}' check (cardinality(disliked_ingredients) <= 50),
  restrictions         text[] not null default '{}' check (cardinality(restrictions) <= 30),
  budget_cents         integer check (budget_cents > 0 and budget_cents <= 10000000),
  household_size       smallint check (household_size between 1 and 8),
  updated_at           timestamptz not null default now()
);
create trigger preference_profiles_updated_at before update on public.preference_profiles
  for each row execute function public.set_updated_at();

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- 5. Alacena
-- ---------------------------------------------------------------------------
create table public.pantry_items (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 80),
  normalized_name text not null check (char_length(normalized_name) between 1 and 80),
  quantity        numeric(10, 2) not null check (quantity > 0),
  unit            public.unit not null,
  expires_on      date,
  source          public.item_source not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, normalized_name, unit)
);
create index pantry_items_user_expires_idx on public.pantry_items (user_id, expires_on);
create trigger pantry_items_updated_at before update on public.pantry_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Precios recordados (por unidad base: kg, l, pieza, paquete)
-- ---------------------------------------------------------------------------
create table public.ingredient_prices (
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  normalized_name text not null check (char_length(normalized_name) between 1 and 80),
  base_unit       public.unit not null check (base_unit in ('kg', 'l', 'pieza', 'paquete')),
  price_cents     integer not null check (price_cents > 0),
  source          public.price_source not null,
  updated_at      timestamptz not null default now(),
  primary key (user_id, normalized_name, base_unit)
);
create trigger ingredient_prices_updated_at before update on public.ingredient_prices
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Menús, platillos y lista de compras
-- ---------------------------------------------------------------------------
create table public.menus (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  start_date     date not null,
  status         public.menu_status not null default 'activo',
  budget_cents   integer not null check (budget_cents > 0),
  household_size smallint not null check (household_size between 1 and 8),
  created_at     timestamptz not null default now()
);
-- Un solo menú activo por usuario (FR-023).
create unique index menus_one_active_per_user on public.menus (user_id) where status = 'activo';
create index menus_user_created_idx on public.menus (user_id, created_at desc);

create table public.menu_dishes (
  id                   uuid primary key default gen_random_uuid(),
  menu_id              uuid not null references public.menus (id) on delete cascade,
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day_index            smallint not null check (day_index between 0 and 14),
  meal                 public.meal_type not null,
  name                 text not null check (char_length(name) between 1 and 120),
  -- [{name, normalized_name, quantity, unit, from_pantry}]
  ingredients          jsonb not null check (jsonb_typeof(ingredients) = 'array'),
  estimated_cost_cents integer not null check (estimated_cost_cents >= 0),
  -- ["Paso 1…", "Paso 2…"]; NULL hasta que se abre la receta (FR-017)
  recipe_steps         jsonb check (recipe_steps is null or jsonb_typeof(recipe_steps) = 'array'),
  is_leftover          boolean not null default false,
  leftover_from_id     uuid references public.menu_dishes (id) on delete set null,
  cooked_at            timestamptz,
  unique (menu_id, day_index, meal)
);
create index menu_dishes_user_idx on public.menu_dishes (user_id);

create table public.shopping_items (
  id              uuid primary key default gen_random_uuid(),
  menu_id         uuid not null references public.menus (id) on delete cascade,
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 80),
  normalized_name text not null,
  quantity        numeric(10, 2) not null check (quantity > 0),
  unit            public.unit not null,
  price_cents     integer not null check (price_cents >= 0),   -- costo de la línea
  price_source    public.price_source not null,
  purchased_at    timestamptz
);
-- Una línea PENDIENTE por producto; puede coexistir con líneas ya compradas.
create unique index shopping_items_pending_uniq on public.shopping_items (menu_id, normalized_name, unit)
  where purchased_at is null;
create index shopping_items_user_idx on public.shopping_items (user_id);

-- ---------------------------------------------------------------------------
-- 8. Recetario
-- ---------------------------------------------------------------------------
create table public.saved_recipes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_dish_id uuid references public.menu_dishes (id) on delete set null,
  name           text not null check (char_length(name) between 1 and 120),
  ingredients    jsonb not null check (jsonb_typeof(ingredients) = 'array'),
  steps          jsonb not null check (jsonb_typeof(steps) = 'array'),
  servings       smallint not null check (servings between 1 and 8),
  created_at     timestamptz not null default now()
);
create unique index saved_recipes_user_dish_idx on public.saved_recipes (user_id, source_dish_id)
  where source_dish_id is not null;

-- ---------------------------------------------------------------------------
-- 9. Cuota interna de IA (por usuario, por día en hora de México)
-- ---------------------------------------------------------------------------
create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  kind    public.ai_kind not null,
  count   integer not null default 0 check (count >= 0),
  primary key (user_id, day, kind)
);

-- Incrementa el contador si no se ha llegado al límite. Devuelve el uso restante,
-- o -1 si ya se alcanzó. Los límites están fijos aquí y el cliente no puede alterarlos.
create or replace function public.consume_ai_quota(p_kind public.ai_kind)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := (select auth.uid());
  v_day   date := (now() at time zone 'America/Mexico_City')::date;
  v_limit integer := case p_kind
                       when 'deteccion' then 30
                       when 'menu'      then 5
                       when 'receta'    then 60
                       when 'ajuste'    then 40
                     end;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'NO_AUTENTICADO';
  end if;

  insert into public.ai_usage (user_id, day, kind, count)
  values (v_uid, v_day, p_kind, 1)
  on conflict (user_id, day, kind) do update
    set count = public.ai_usage.count + 1
    where public.ai_usage.count < v_limit
  returning count into v_count;

  if v_count is null then
    return -1;
  end if;
  return v_limit - v_count;
end $$;
revoke execute on function public.consume_ai_quota(public.ai_kind) from public, anon;
grant  execute on function public.consume_ai_quota(public.ai_kind) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. RPC de negocio (security invoker: respetan RLS y filtran por auth.uid())
-- ---------------------------------------------------------------------------

-- Agrega productos a la alacena sumando cantidades si ya existen (FR-008, FR-021).
-- p_items: [{name, normalized_name, quantity, unit, expires_on?}] sin duplicados.
create or replace function public.add_pantry_items(p_items jsonb, p_source public.item_source)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.pantry_items (user_id, name, normalized_name, quantity, unit, expires_on, source)
  select (select auth.uid()),
         i ->> 'name',
         i ->> 'normalized_name',
         (i ->> 'quantity')::numeric,
         (i ->> 'unit')::public.unit,
         nullif(i ->> 'expires_on', '')::date,
         p_source
  from jsonb_array_elements(p_items) as i
  on conflict (user_id, normalized_name, unit) do update
    set quantity   = public.pantry_items.quantity + excluded.quantity,
        -- least() ignora NULL: se conserva la caducidad más próxima conocida
        expires_on = least(public.pantry_items.expires_on, excluded.expires_on);
end $$;

-- Crea un menú de forma atómica: el activo anterior pasa a 'historico' (FR-023).
-- p_menu: {start_date, budget_cents, household_size,
--          dishes:[{day_index, meal, name, ingredients, estimated_cost_cents,
--                   is_leftover, leftover_from?:{day_index, meal}}] (45),
--          shopping:[{name, normalized_name, quantity, unit, price_cents, price_source}]}
create or replace function public.create_menu(p_menu jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_id  uuid;
begin
  if jsonb_array_length(p_menu -> 'dishes') <> 45 then
    raise exception 'MENU_INCOMPLETO';
  end if;

  update public.menus set status = 'historico'
  where user_id = v_uid and status = 'activo';

  insert into public.menus (user_id, start_date, budget_cents, household_size)
  values (v_uid,
          (p_menu ->> 'start_date')::date,
          (p_menu ->> 'budget_cents')::integer,
          (p_menu ->> 'household_size')::smallint)
  returning id into v_id;

  insert into public.menu_dishes
    (menu_id, user_id, day_index, meal, name, ingredients, estimated_cost_cents, is_leftover)
  select v_id, v_uid,
         (d ->> 'day_index')::smallint,
         (d ->> 'meal')::public.meal_type,
         d ->> 'name',
         d -> 'ingredients',
         (d ->> 'estimated_cost_cents')::integer,
         coalesce((d ->> 'is_leftover')::boolean, false)
  from jsonb_array_elements(p_menu -> 'dishes') as d;

  -- Enlaza cada sobrante con su platillo de origen.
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
    (menu_id, user_id, name, normalized_name, quantity, unit, price_cents, price_source)
  select v_id, v_uid,
         s ->> 'name',
         s ->> 'normalized_name',
         (s ->> 'quantity')::numeric,
         (s ->> 'unit')::public.unit,
         (s ->> 'price_cents')::integer,
         (s ->> 'price_source')::public.price_source
  from jsonb_array_elements(p_menu -> 'shopping') as s;

  return v_id;
end $$;

-- Reemplaza las líneas NO compradas de la lista del menú activo (R10).
create or replace function public.replace_pending_shopping(p_menu_id uuid, p_items jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not exists (select 1 from public.menus
                 where id = p_menu_id and user_id = v_uid and status = 'activo') then
    raise exception 'MENU_NO_ENCONTRADO';
  end if;

  delete from public.shopping_items
  where menu_id = p_menu_id and user_id = v_uid and purchased_at is null;

  insert into public.shopping_items
    (menu_id, user_id, name, normalized_name, quantity, unit, price_cents, price_source)
  select p_menu_id, v_uid,
         s ->> 'name',
         s ->> 'normalized_name',
         (s ->> 'quantity')::numeric,
         (s ->> 'unit')::public.unit,
         (s ->> 'price_cents')::integer,
         (s ->> 'price_source')::public.price_source
  from jsonb_array_elements(p_items) as s;
  -- Las líneas compradas se conservan; p_items solo trae lo que aún falta (R10).
end $$;

-- "Ya lo cociné": descuenta los ingredientes de la alacena sin bajar de cero (FR-022, CL8).
-- Los sobrantes (is_leftover) tienen ingredients = [] y no descuentan nada.
create or replace function public.mark_dish_cooked(p_dish_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_uid  uuid := (select auth.uid());
  v_dish public.menu_dishes;
  v_ing  jsonb;
  v_item public.pantry_items;
  v_q    numeric;
begin
  select * into v_dish from public.menu_dishes
  where id = p_dish_id and user_id = v_uid
  for update;

  if not found then
    raise exception 'PLATILLO_NO_ENCONTRADO';
  end if;
  if v_dish.cooked_at is not null then
    return;  -- idempotente
  end if;

  for v_ing in select * from jsonb_array_elements(v_dish.ingredients) loop
    for v_item in
      select * from public.pantry_items
      where user_id = v_uid and normalized_name = v_ing ->> 'normalized_name'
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
        exit;  -- un solo producto por ingrediente
      end if;
    end loop;
  end loop;

  update public.menu_dishes set cooked_at = now() where id = p_dish_id;
end $$;

-- Marca un producto como comprado y lo agrega a la alacena (FR-021).
create or replace function public.mark_shopping_item_purchased(p_item_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_uid  uuid := (select auth.uid());
  v_item public.shopping_items;
begin
  select * into v_item from public.shopping_items
  where id = p_item_id and user_id = v_uid
  for update;

  if not found then
    raise exception 'PRODUCTO_NO_ENCONTRADO';
  end if;
  if v_item.purchased_at is not null then
    return;  -- idempotente
  end if;

  update public.shopping_items set purchased_at = now() where id = p_item_id;

  perform public.add_pantry_items(
    jsonb_build_array(jsonb_build_object(
      'name', v_item.name,
      'normalized_name', v_item.normalized_name,
      'quantity', v_item.quantity,
      'unit', v_item.unit)),
    'compra');
end $$;

revoke execute on function
  public.add_pantry_items(jsonb, public.item_source),
  public.create_menu(jsonb),
  public.replace_pending_shopping(uuid, jsonb),
  public.mark_dish_cooked(uuid),
  public.mark_shopping_item_purchased(uuid)
from public, anon;
grant execute on function
  public.add_pantry_items(jsonb, public.item_source),
  public.create_menu(jsonb),
  public.replace_pending_shopping(uuid, jsonb),
  public.mark_dish_cooked(uuid),
  public.mark_shopping_item_purchased(uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- 11. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.accounts            enable row level security;
alter table public.preference_profiles enable row level security;
alter table public.pantry_items        enable row level security;
alter table public.ingredient_prices   enable row level security;
alter table public.menus               enable row level security;
alter table public.menu_dishes         enable row level security;
alter table public.shopping_items      enable row level security;
alter table public.saved_recipes       enable row level security;
alter table public.ai_usage            enable row level security;

-- accounts: lectura propia o del superadministrador; SIN escritura para authenticated
-- (solo service role desde el servidor o los triggers).
create policy "accounts: leer propia" on public.accounts
  for select to authenticated using (id = (select auth.uid()));
create policy "accounts: superadmin lee" on public.accounts
  for select to authenticated using ((select public.is_superadmin()));

-- ai_usage: solo lectura propia; se escribe únicamente vía consume_ai_quota().
create policy "ai_usage: leer propio" on public.ai_usage
  for select to authenticated using (user_id = (select auth.uid()));

-- Tablas de datos de usuario: dueño = todo; superadmin = solo lectura (FR-025, FR-026).
do $$
declare
  t text;
begin
  foreach t in array array[
    'preference_profiles', 'pantry_items', 'ingredient_prices',
    'menus', 'menu_dishes', 'shopping_items', 'saved_recipes'
  ] loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))',
      t || ': dueño', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
         using ((select public.is_superadmin()))',
      t || ': superadmin lee', t);
  end loop;
end $$;

-- El rol anon no tiene acceso a nada.
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------------
-- 12. Primer superadministrador (ejecutar UNA vez, tras crear el usuario en
--     Authentication → Users → "Add user" con "Auto Confirm User")
-- ---------------------------------------------------------------------------
-- update public.accounts
--    set role = 'superadmin', must_change_password = false
--  where email = 'TU_CORREO_AQUI';
