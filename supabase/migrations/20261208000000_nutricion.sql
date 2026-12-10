-- Nutrición por porción (por persona) de cada platillo: kcal, proteína, carbohidratos, grasa y
-- fibra. Es opcional (null) para los menús creados antes de esta migración.
alter table public.menu_dishes add column if not exists nutrition jsonb;

alter table public.menu_dishes drop constraint if exists menu_dishes_nutrition_object;
alter table public.menu_dishes add constraint menu_dishes_nutrition_object
  check (nutrition is null or jsonb_typeof(nutrition) = 'object');

-- create_menu ahora también guarda la nutrición de cada platillo.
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
    (menu_id, user_id, day_index, meal, name, ingredients, estimated_cost_cents, is_leftover, nutrition)
  select v_id, v_uid,
         (d ->> 'day_index')::smallint,
         (d ->> 'meal')::public.meal_type,
         d ->> 'name',
         d -> 'ingredients',
         (d ->> 'estimated_cost_cents')::integer,
         coalesce((d ->> 'is_leftover')::boolean, false),
         case when jsonb_typeof(d -> 'nutrition') = 'object' then d -> 'nutrition' end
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
