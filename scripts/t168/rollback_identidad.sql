-- =============================================================================
-- T168 · Reversión de emergencia de la identidad (Fase 2). Procedimiento:
-- docs/lifeos/t168-despliegue.md §5.
--
-- ⚠️ MODIFICA LA BASE. Solo se usa con autorización explícita y si, después de aplicar
-- 20261212000000/000100/000200, el alta de usuarios o la app fallan y no hay una corrección
-- hacia adelante.
--
-- Deshace las tres migraciones de identidad en una sola transacción: restaura
-- handle_new_auth_user() a su versión base, elimina las 5 tablas, sus funciones y sus tipos, y
-- quita las tres versiones del historial de la CLI. Hoy todo lo que hay en esas tablas se
-- deriva de `accounts` (se regenera al volver a aplicar las migraciones), así que no se pierde
-- información. Si ya hay datos que NO se pueden regenerar (dependientes, tutelas, miembros o
-- hogares compartidos), el script se detiene sin cambiar nada.
--
-- No toca las 9 tablas domésticas ni las migraciones nutricion y recetario.
-- Uso: psql "$REMOTE_DB_URL" -X -v ON_ERROR_STOP=1 -f scripts/t168/rollback_identidad.sql
-- =============================================================================
begin;

do $$
begin
  if to_regclass('public.households') is null then
    raise exception 'La identidad no está aplicada; no hay nada que revertir.';
  end if;
  -- Las Fases 3 a 5 (20261213 en adelante) dependen de la identidad (datos personales,
  -- household_id, compartición). Con ellas aplicadas, la recuperación es el respaldo (§5.4).
  if exists (select 1 from supabase_migrations.schema_migrations where version > '20261212000200') then
    raise exception 'Hay migraciones posteriores a la identidad (Fases 3 a 5). Este script ya no aplica: '
                    'recuperar con el respaldo (t168-despliegue.md §5.4).';
  end if;
  if exists (select 1 from public.personal_subjects where kind = 'dependent')
     or exists (select 1 from public.subject_guardians)
     or exists (select 1 from public.household_users where role <> 'owner')
     or exists (select 1 from public.household_users group by household_id having count(*) > 1)
  then
    raise exception 'Hay identidades que no se derivan de accounts (dependientes, tutelas o '
                    'hogares compartidos). No se revierte: revisar a mano.';
  end if;
end $$;

-- 1. El alta vuelve a crear solo accounts y preference_profiles (versión de 20261204).
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.accounts (id, email) values (new.id, new.email);
  insert into public.preference_profiles (user_id) values (new.id);
  return new;
end $$;

-- 2. Tablas (sus triggers, políticas e índices se van con ellas), de la más dependiente a la base.
-- La política de households consulta household_users: se quita antes, sin CASCADE.
drop policy "households: leer los propios" on public.households;
drop table public.subject_guardians;
drop table public.people;
drop table public.household_users;
drop table public.personal_subjects;
drop table public.households;

-- 3. Funciones y tipos de la identidad.
drop function public.provision_account_identity(uuid);
drop function public.people_check_subject_kind();
drop function public.subject_guardians_check();
drop function public.households_drop_if_empty();
drop function public.household_users_ensure_person();
drop function public.people_keep_membership_person();
drop type public.identity_kind;
drop type public.household_role;

-- 4. Historial de la CLI (equivale a `migration repair --status reverted` de las tres versiones).
delete from supabase_migrations.schema_migrations
where version in ('20261212000000', '20261212000100', '20261212000200');

commit;
