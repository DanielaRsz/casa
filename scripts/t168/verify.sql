-- =============================================================================
-- T168 · Verificación posterior (SOLO LECTURA). Procedimiento: docs/lifeos/t168-despliegue.md
--
-- Comprueba, después de aplicar las diez migraciones pendientes: el historial, el esquema,
-- RLS y permisos, las invariantes de identidad que la base hace cumplir en la Fase 2 y, en la
-- sección 10, las de las Fases 3 a 5 (datos personales, household_id, owner, tutela):
--   · membresía ↔ persona `account` (FK compuesta + constraint trigger diferido, §7.2);
--   · persona `account` sin sujeto directo (check people_kind_links);
--   · persona `dependent` con sujeto `dependent` (trigger people_check_subject_kind);
--   · tutor con cuenta y representado `dependent` (trigger subject_guardians_check, §6.1).
-- Cada fila trae el valor esperado y `ok`; todas las que tienen `ok` deben salir true.
--
-- Filas con esperado = 'informativo' (ok nulo): describen el estado, no son restricciones.
-- Supuestos del provisionamiento que la base no garantiza: sujeto `account` por cuenta (un
-- sujeto faltante lo repara provision_account_identity, §7.2) y hogares sin membresías (el
-- trigger solo actúa al borrar una membresía). Justo después de migrar deberían dar 0 / igual,
-- porque la migración provisiona todas las cuentas; si no, revisar antes de seguir.
-- Decisiones de las Fases 3 a 5 que la base hace cumplir y se exigen aquí: owner en todo hogar
-- con cuentas (Fase 5), tutor en todo dependiente (2026-12-10) y household_id en los datos
-- domésticos (Fase 4). Los conteos de las 9 tablas domésticas y de la Fase 3 se comparan a mano
-- con preflight.sql (deben ser iguales: estas migraciones no borran datos domésticos).
--
-- Uso: psql "$REMOTE_DB_URL" -X -v ON_ERROR_STOP=1 -f scripts/t168/verify.sql
-- Corre en una transacción de solo lectura que termina en ROLLBACK.
-- =============================================================================
begin;
set transaction read only;

with r(seccion, comprobacion, esperado, valor) as (values
  -- ------------------------------------------------------------ historial y esquema
  ('01 historial', 'versiones registradas',
     '20261204000000,20261208000000,20261209000000,20261210000000,20261211000000,20261212000000,20261212000100,20261212000200,20261213000000,20261214000000,20261215000000,20261215000100,20261216000000',
     (select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations)),
  ('02 esquema', 'columnas de nutricion/padecimientos/integrantes/recetario (8)', '8',
     (select count(*)::text from information_schema.columns where table_schema = 'public'
        and (table_name, column_name) in (('menu_dishes','nutrition'), ('menu_dishes','recipe_tips'),
          ('preference_profiles','health_conditions'), ('preference_profiles','household_members'),
          ('saved_recipes','nutrition'), ('saved_recipes','tips'), ('saved_recipes','meal'),
          ('saved_recipes','origin')))),
  ('02 esquema', 'checks nuevos (6)', '6',
     (select count(*)::text from pg_constraint where connamespace = 'public'::regnamespace and conname in
        ('menu_dishes_nutrition_object','preference_profiles_household_members_array',
         'menu_dishes_recipe_tips_array','saved_recipes_nutrition_object','saved_recipes_tips_array',
         'saved_recipes_origin_valid'))),
  ('02 esquema', 'create_menu guarda nutrition', 'true',
     (select (prosrc like '%nutrition%')::text from pg_proc where oid = 'public.create_menu(jsonb)'::regprocedure)),
  ('02 esquema', 'tablas de identidad (5)', '5',
     (select count(*)::text from information_schema.tables where table_schema = 'public'
        and table_name in ('households','household_users','people','personal_subjects','subject_guardians'))),
  ('02 esquema', 'handle_new_auth_user llama a provision_account_identity', 'true',
     (select (prosrc like '%provision_account_identity%')::text from pg_proc
        where oid = 'public.handle_new_auth_user()'::regprocedure)),
  ('02 esquema', 'provision_account_identity bloquea la cuenta (revisión)', 'true',
     (select (prosrc like '%for update%')::text from pg_proc
        where oid = 'public.provision_account_identity(uuid)'::regprocedure)),
  ('02 esquema', 'subject_guardians_check omite UPDATE sin cambio de sujetos (integridad)', 'true',
     (select (prosrc like '%tg_op = ''UPDATE''%')::text from pg_proc
        where oid = 'public.subject_guardians_check()'::regprocedure)),
  ('02 esquema', 'triggers de identidad (5)', '5',
     (select count(*)::text from pg_trigger where not tgisinternal and tgname in
        ('people_check_subject_kind','subject_guardians_check','household_users_drop_empty_household',
         'household_users_ensure_person','people_keep_membership_person'))),
  ('02 esquema', 'people_keep_membership_person es diferido', 'true',
     (select (tgdeferrable and tginitdeferred)::text from pg_trigger
        where tgname = 'people_keep_membership_person')),

  -- ------------------------------------------------------------ sujetos personales
  ('03 sujetos', 'accounts sin sujeto personal (provisionamiento)', 'informativo',
     (select count(*)::text from public.accounts a
        where not exists (select 1 from public.personal_subjects s where s.account_id = a.id))),
  ('03 sujetos', 'sujetos account (comparar con accounts)', 'informativo',
     (select count(*)::text from public.personal_subjects where kind = 'account')
       || ' de ' || (select count(*)::text from public.accounts)),
  ('03 sujetos', 'sujetos dependent', 'informativo',
     (select count(*)::text from public.personal_subjects where kind = 'dependent')),
  ('03 sujetos', 'sujetos dependent sin persona (M8: se conservan mientras tengan tutor)', 'informativo',
     (select count(*)::text from public.personal_subjects s where s.kind = 'dependent'
        and not exists (select 1 from public.people p where p.personal_subject_id = s.id))),

  -- ------------------------------------------------------------ hogares
  ('04 hogares', 'hogares sin membresías (FR-002, solo al borrar membresías)', 'informativo',
     (select count(*)::text from public.households h
        where not exists (select 1 from public.household_users hu where hu.household_id = h.id))),
  ('04 hogares', 'hogares', 'informativo', (select count(*)::text from public.households)),
  ('04 hogares', 'hogares con más de una cuenta', 'informativo',
     (select count(*)::text from (select household_id from public.household_users
        group by household_id having count(*) > 1) x)),
  ('04 hogares', 'hogares con cuentas y sin owner (Fase 5)', '0',
     (select count(*)::text from public.households h
        where exists (select 1 from public.household_users hu where hu.household_id = h.id)
          and not exists (select 1 from public.household_users hu
                          where hu.household_id = h.id and hu.role = 'owner'))),

  -- ------------------------------------------------------------ membresías
  ('05 membresias', 'accounts sin membresía', 'informativo',
     (select count(*)::text from public.accounts a
        where not exists (select 1 from public.household_users hu where hu.user_id = a.id))),
  ('05 membresias', 'membresías owner', 'informativo',
     (select count(*)::text from public.household_users where role = 'owner')),
  ('05 membresias', 'membresías member', 'informativo',
     (select count(*)::text from public.household_users where role = 'member')),

  -- ------------------------------------------------------------ personas e integridad
  ('06 personas', 'personas account = membresías', (select count(*)::text from public.household_users),
     (select count(*)::text from public.people where kind = 'account')),
  ('06 personas', 'personas dependent', 'informativo',
     (select count(*)::text from public.people where kind = 'dependent')),
  ('06 integridad', 'membresías sin persona account', '0',
     (select count(*)::text from public.household_users hu
        where not exists (select 1 from public.people p where p.household_id = hu.household_id
                            and p.user_id = hu.user_id and p.kind = 'account'))),
  ('06 integridad', 'personas account sin membresía', '0',
     (select count(*)::text from public.people p where p.kind = 'account'
        and not exists (select 1 from public.household_users hu
                        where hu.household_id = p.household_id and hu.user_id = p.user_id))),
  ('06 integridad', 'personas account con sujeto directo (debe ser nulo)', '0',
     (select count(*)::text from public.people where kind = 'account' and personal_subject_id is not null)),
  ('06 integridad', 'personas dependent con sujeto no dependent', '0',
     (select count(*)::text from public.people p join public.personal_subjects s on s.id = p.personal_subject_id
        where p.kind = 'dependent' and s.kind <> 'dependent')),

  -- ------------------------------------------------------------ tutelas
  ('07 tutelas', 'tutelas', 'informativo', (select count(*)::text from public.subject_guardians)),
  ('07 tutelas', 'tutor sin cuenta', '0',
     (select count(*)::text from public.subject_guardians g join public.personal_subjects s
        on s.id = g.guardian_subject_id where s.kind <> 'account')),
  ('07 tutelas', 'representado no dependent', '0',
     (select count(*)::text from public.subject_guardians g join public.personal_subjects s
        on s.id = g.subject_id where s.kind <> 'dependent')),

  -- ------------------------------------------------------------ RLS y permisos
  ('08 rls', 'tablas de identidad con RLS (5)', '5',
     (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relrowsecurity
        and relname in ('households','household_users','people','personal_subjects','subject_guardians'))),
  ('08 rls', 'políticas de identidad (7 con las de tutela de la Fase 3, solo SELECT)', '7|SELECT',
     (select count(*)::text || '|' || string_agg(distinct cmd, ',') from pg_policies where schemaname = 'public'
        and tablename in ('households','household_users','people','personal_subjects','subject_guardians'))),
  ('08 rls', 'privilegios de anon en tablas de identidad', '0',
     (select count(*)::text from information_schema.role_table_grants where table_schema = 'public'
        and grantee = 'anon'
        and table_name in ('households','household_users','people','personal_subjects','subject_guardians'))),
  ('08 rls', 'privilegios de authenticated en tablas de identidad', 'SELECT',
     (select string_agg(distinct privilege_type, ',') from information_schema.role_table_grants
        where table_schema = 'public' and grantee = 'authenticated'
          and table_name in ('households','household_users','people','personal_subjects','subject_guardians'))),
  ('08 rls', 'anon/authenticated pueden ejecutar provision_account_identity', 'false|false',
     has_function_privilege('anon', 'public.provision_account_identity(uuid)', 'execute')::text || '|' ||
     has_function_privilege('authenticated', 'public.provision_account_identity(uuid)', 'execute')::text),

  -- ------------------------------------------------------------ Fases 3 a 5 (y 20261216)
  ('10 fases 3-5', 'tablas nuevas con RLS (4)', '4',
     (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relrowsecurity
        and relname in ('body_profiles','person_dietary_shares','household_invitations','guardian_invitations'))),
  ('10 fases 3-5', 'privilegios de anon en las tablas nuevas', '0',
     (select count(*)::text from information_schema.role_table_grants where table_schema = 'public'
        and grantee = 'anon'
        and table_name in ('body_profiles','person_dietary_shares','household_invitations','guardian_invitations'))),
  ('10 fases 3-5', 'anon puede ejecutar RPC de compartición o de integrantes', 'false',
     (has_function_privilege('anon', 'public.transfer_household_ownership(uuid,uuid)', 'execute')
      or has_function_privilege('anon', 'public.invite_to_household(uuid,text)', 'execute')
      or has_function_privilege('anon', 'public.save_household_members(uuid,jsonb)', 'execute'))::text),
  ('10 fases 3-5', 'trigger household_users_keep_owner diferido', 'true',
     (select (tgdeferrable and tginitdeferred)::text from pg_trigger where tgname = 'household_users_keep_owner')),
  ('10 fases 3-5', 'regla del 2026-12-10: dependiente sin tutor se elimina', 'true',
     (select (prosrc not like '%from public.people p where p.personal_subject_id%')::text from pg_proc
        where oid = 'public.personal_subjects_drop_orphan()'::regprocedure)),
  ('10 fases 3-5', 'datos domésticos sin household_id (7 tablas)', '0',
     (select ((select count(*) from public.preference_profiles where household_id is null)
            + (select count(*) from public.pantry_items where household_id is null)
            + (select count(*) from public.ingredient_prices where household_id is null)
            + (select count(*) from public.menus where household_id is null)
            + (select count(*) from public.menu_dishes where household_id is null)
            + (select count(*) from public.shopping_items where household_id is null)
            + (select count(*) from public.saved_recipes where household_id is null))::text)),
  ('10 fases 3-5', 'dependientes sin tutor', '0',
     (select count(*)::text from public.personal_subjects s where s.kind = 'dependent'
        and not exists (select 1 from public.subject_guardians g where g.subject_id = s.id))),
  ('10 fases 3-5', 'perfiles con integrantes o padecimientos en el JSONB (ya migrados)', '0',
     (select count(*)::text from public.preference_profiles
        where jsonb_array_length(household_members) > 0 or cardinality(health_conditions) > 0)),
  ('10 fases 3-5', 'dependientes (= «dependientes que creará la Fase 3» del preflight)', '= preflight',
     (select count(*)::text from public.personal_subjects where kind = 'dependent')),
  ('10 fases 3-5', 'cuentas con datos personales (≤ «perfiles con integrantes» del preflight)', 'informativo',
     (select count(*)::text from public.personal_subjects s where s.kind = 'account'
        and (exists (select 1 from public.body_profiles b where b.subject_id = s.id)
          or exists (select 1 from public.person_dietary_shares d where d.subject_id = s.id)))),
  ('10 fases 3-5', 'hogar activo elegido (accounts.active_household_id)', 'informativo',
     (select count(*)::text from public.accounts where active_household_id is not null)),

  -- ------------------------------------------------------------ datos domésticos (comparar con preflight)
  ('09 datos', 'auth.users', '= preflight', (select count(*)::text from auth.users)),
  ('09 datos', 'accounts', '= preflight', (select count(*)::text from public.accounts)),
  ('09 datos', 'preference_profiles', '= preflight', (select count(*)::text from public.preference_profiles)),
  ('09 datos', 'pantry_items', '= preflight', (select count(*)::text from public.pantry_items)),
  ('09 datos', 'ingredient_prices', '= preflight', (select count(*)::text from public.ingredient_prices)),
  ('09 datos', 'menus', '= preflight', (select count(*)::text from public.menus)),
  ('09 datos', 'menu_dishes', '= preflight', (select count(*)::text from public.menu_dishes)),
  ('09 datos', 'shopping_items', '= preflight', (select count(*)::text from public.shopping_items)),
  ('09 datos', 'saved_recipes', '= preflight', (select count(*)::text from public.saved_recipes)),
  ('09 datos', 'saved_recipes con origin = menu (valor por omisión)', '= saved_recipes',
     (select count(*)::text from public.saved_recipes where origin = 'menu')),
  ('09 datos', 'ai_usage', '= preflight', (select count(*)::text from public.ai_usage))
)
select seccion, comprobacion, esperado, valor,
       case when esperado like '=%' or esperado = 'informativo' then null
            else esperado = valor end as ok
from r
order by seccion;

rollback;
