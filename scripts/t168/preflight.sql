-- =============================================================================
-- T168 · Diagnóstico previo (SOLO LECTURA). Procedimiento: docs/lifeos/t168-despliegue.md
--
-- Dice qué migraciones están aplicadas de hecho (por sus efectos en el esquema), cómo está el
-- historial de la CLI y si los datos actuales cumplen las restricciones que agregan las
-- migraciones pendientes. No crea, cambia ni borra nada: corre en una transacción de solo
-- lectura que termina en ROLLBACK.
--
-- Uso: psql "$REMOTE_DB_URL" -X -v ON_ERROR_STOP=1 -f scripts/t168/preflight.sql
--      (o pegarlo completo en el SQL Editor). Guarda la salida junto al respaldo.
--
-- Las consultas sobre columnas que quizá no existen van dentro de query_to_xml(), que solo se
-- evalúa si la columna existe; así el script no falla en ningún estado intermedio.
-- =============================================================================
begin;
set transaction read only;

with
cols as (
  select table_name || '.' || column_name as c
  from information_schema.columns where table_schema = 'public'
),
cons as (select conname from pg_constraint where connamespace = 'public'::regnamespace)
select * from (values
  -- ---------------------------------------------------------------- entorno
  ('00 servidor', 'version', current_setting('server_version')),
  ('00 servidor', 'base', current_database()),

  -- ---------------------------------------------------------------- historial de la CLI
  ('01 historial', 'existe supabase_migrations.schema_migrations',
     (to_regclass('supabase_migrations.schema_migrations') is not null)::text),
  ('01 historial', 'versiones registradas',
     case when to_regclass('supabase_migrations.schema_migrations') is not null then
       (xpath('/row/v/text()', query_to_xml(
          'select coalesce(string_agg(version, '','' order by version), ''(ninguna)'') as v
             from supabase_migrations.schema_migrations', false, true, '')))[1]::text
     else '(sin tabla)' end),

  -- ---------------------------------------------------------------- efectos de cada migración
  ('02 20261204 casaweb_schema', '9 tablas base',
     (select count(*)::text from information_schema.tables where table_schema = 'public'
        and table_name in ('accounts','preference_profiles','pantry_items','ingredient_prices',
          'menus','menu_dishes','shopping_items','saved_recipes','ai_usage'))),
  ('02 20261204 casaweb_schema', 'trigger on_auth_user_created',
     (select count(*)::text from pg_trigger where tgname = 'on_auth_user_created' and not tgisinternal)),

  ('03 20261208 nutricion', 'columna menu_dishes.nutrition',
     (select count(*)::text from cols where c = 'menu_dishes.nutrition')),
  ('03 20261208 nutricion', 'check menu_dishes_nutrition_object',
     (select count(*)::text from cons where conname = 'menu_dishes_nutrition_object')),
  ('03 20261208 nutricion', 'create_menu guarda nutrition',
     (select (prosrc like '%nutrition%')::text from pg_proc
        where oid = 'public.create_menu(jsonb)'::regprocedure)),

  ('04 20261209 padecimientos', 'columna preference_profiles.health_conditions',
     (select count(*)::text from cols where c = 'preference_profiles.health_conditions')),
  ('04 20261209 padecimientos', 'check preference_profiles_health_conditions_max',
     (select count(*)::text from cons where conname = 'preference_profiles_health_conditions_max')),

  ('05 20261210 integrantes_y_recetas', 'columna preference_profiles.household_members',
     (select count(*)::text from cols where c = 'preference_profiles.household_members')),
  ('05 20261210 integrantes_y_recetas', 'columna menu_dishes.recipe_tips',
     (select count(*)::text from cols where c = 'menu_dishes.recipe_tips')),
  ('05 20261210 integrantes_y_recetas', 'checks (2)',
     (select count(*)::text from cons where conname in
        ('preference_profiles_household_members_array', 'menu_dishes_recipe_tips_array'))),

  ('06 20261211 recetario', 'columnas saved_recipes nutrition/tips/meal/origin (4)',
     (select count(*)::text from cols where c in
        ('saved_recipes.nutrition','saved_recipes.tips','saved_recipes.meal','saved_recipes.origin'))),
  ('06 20261211 recetario', 'checks (3)',
     (select count(*)::text from cons where conname in
        ('saved_recipes_nutrition_object','saved_recipes_tips_array','saved_recipes_origin_valid'))),

  ('07 20261212* identidad', 'tipos identity_kind/household_role (0 = pendiente)',
     (select count(*)::text from pg_type where typnamespace = 'public'::regnamespace
        and typname in ('identity_kind','household_role'))),
  ('07 20261212* identidad', 'tablas de identidad (0 = pendiente)',
     (select count(*)::text from information_schema.tables where table_schema = 'public'
        and table_name in ('households','household_users','people','personal_subjects','subject_guardians'))),

  ('07 20261213-16 fases 3 a 5', 'tablas body_profiles/person_dietary_shares/household_invitations/guardian_invitations (0 = pendiente)',
     (select count(*)::text from information_schema.tables where table_schema = 'public'
        and table_name in ('body_profiles','person_dietary_shares','household_invitations','guardian_invitations'))),
  ('07 20261213-16 fases 3 a 5', 'columnas household_id, accounts.active_household_id, households.name (0 = pendiente)',
     (select count(*)::text from cols where c in
        ('preference_profiles.household_id','pantry_items.household_id','ingredient_prices.household_id',
         'menus.household_id','menu_dishes.household_id','shopping_items.household_id',
         'saved_recipes.household_id','accounts.active_household_id','households.name'))),

  -- ---------------------------------------------------------------- funciones que se reemplazan
  -- handle_new_auth_user() se reemplaza en 20261212000000. Debe coincidir con la versión base
  -- (accounts + preference_profiles). Si alguien la cambió a mano, revisar antes de migrar.
  ('08 funciones', 'handle_new_auth_user = versión base',
     (select (regexp_replace(prosrc, '\s+', ' ', 'g') =
        ' begin insert into public.accounts (id, email) values (new.id, new.email); insert into public.preference_profiles (user_id) values (new.id); return new; end ')::text
      from pg_proc where oid = 'public.handle_new_auth_user()'::regprocedure)),
  ('08 funciones', 'handle_new_auth_user (texto)',
     (select regexp_replace(prosrc, '\s+', ' ', 'g') from pg_proc
        where oid = 'public.handle_new_auth_user()'::regprocedure)),

  -- ---------------------------------------------------------------- datos (para comparar después)
  ('09 datos', 'auth.users', (select count(*)::text from auth.users)),
  ('09 datos', 'accounts', (select count(*)::text from public.accounts)),
  ('09 datos', 'accounts superadmin', (select count(*)::text from public.accounts where role = 'superadmin')),
  ('09 datos', 'auth.users sin accounts (debe ser 0)',
     (select count(*)::text from auth.users u where not exists (select 1 from public.accounts a where a.id = u.id))),
  ('09 datos', 'preference_profiles', (select count(*)::text from public.preference_profiles)),
  ('09 datos', 'pantry_items', (select count(*)::text from public.pantry_items)),
  ('09 datos', 'ingredient_prices', (select count(*)::text from public.ingredient_prices)),
  ('09 datos', 'menus', (select count(*)::text from public.menus)),
  ('09 datos', 'menu_dishes', (select count(*)::text from public.menu_dishes)),
  ('09 datos', 'shopping_items', (select count(*)::text from public.shopping_items)),
  ('09 datos', 'saved_recipes', (select count(*)::text from public.saved_recipes)),
  ('09 datos', 'ai_usage', (select count(*)::text from public.ai_usage)),
  -- Fase 3: los integrantes y padecimientos del JSONB pasan a sujetos personales. Se comparan con
  -- verify.sql (sección 10): cada perfil con datos da un sujeto `account` con datos y sus
  -- dependientes (los integrantes con nombre, hasta 8, menos el primero, que es la cuenta).
  ('09 datos', 'perfiles con integrantes o padecimientos (Fase 3 los migra)',
     case when exists (select 1 from cols where c = 'preference_profiles.household_members') then
       (xpath('/row/n/text()', query_to_xml(
          'select count(*) as n from public.preference_profiles
            where jsonb_array_length(household_members) > 0 or cardinality(health_conditions) > 0', false, true, '')))[1]::text
     else 'n/a (ya migrados o columna ausente)' end),
  ('09 datos', 'dependientes que creará la Fase 3 (integrantes con nombre, máx. 8, sin el primero)',
     case when exists (select 1 from cols where c = 'preference_profiles.household_members') then
       (xpath('/row/n/text()', query_to_xml(
          'select coalesce(sum(greatest(least(v.n, 8) - 1, 0)), 0) as n from public.preference_profiles p
             cross join lateral (select count(*) as n from jsonb_array_elements(p.household_members) e
               where jsonb_typeof(e) = ''object'' and btrim(coalesce(e ->> ''name'', '''')) <> ''''
                 and char_length(btrim(e ->> ''name'')) <= 40) v', false, true, '')))[1]::text
     else 'n/a' end),

  -- ---------------------------------------------------------------- restricciones nuevas vs datos
  -- Solo aplica si la columna ya existe (despliegue parcial). Deben ser 0.
  ('10 compatibilidad', 'menu_dishes.nutrition no objeto',
     case when exists (select 1 from cols where c = 'menu_dishes.nutrition') then
       (xpath('/row/n/text()', query_to_xml(
          'select count(*) as n from public.menu_dishes
            where nutrition is not null and jsonb_typeof(nutrition) <> ''object''', false, true, '')))[1]::text
     else 'n/a (columna pendiente)' end),
  ('10 compatibilidad', 'saved_recipes con nutrition/tips/origin inválidos',
     case when (select count(*) from cols where c in
                ('saved_recipes.nutrition','saved_recipes.tips','saved_recipes.origin')) = 3 then
       (xpath('/row/n/text()', query_to_xml(
          'select count(*) as n from public.saved_recipes
            where (nutrition is not null and jsonb_typeof(nutrition) <> ''object'')
               or (tips is not null and jsonb_typeof(tips) <> ''array'')
               or origin not in (''menu'',''manual'',''ejemplo'',''ia'')', false, true, '')))[1]::text
     else 'n/a (columnas pendientes)' end),
  ('10 compatibilidad', 'objetos que chocarían con la identidad (debe ser 0)',
     (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace
        and relname in ('households','household_users','people','personal_subjects','subject_guardians'))),
  ('10 compatibilidad', 'funciones de identidad ya existentes (debe ser 0)',
     (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('provision_account_identity','people_check_subject_kind','subject_guardians_check',
          'households_drop_if_empty','household_users_ensure_person','people_keep_membership_person'))),
  ('10 compatibilidad', 'objetos de las fases 3 a 5 ya existentes (debe ser 0)',
     (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('member_normalize','apply_household_members','list_household_members','current_household_id',
          'transfer_household_ownership','invite_to_household','invite_co_guardian','personal_subjects_drop_orphan')))
) as t(seccion, comprobacion, valor)
order by 1;

rollback;
