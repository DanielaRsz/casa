-- =============================================================================
-- LIFE OS — Fase 2, integridad (2026-12-09). Diseño: docs/lifeos/fase-2-identidad.md §7
--
-- 1. Tutela: el hogar común (y el tipo de los sujetos) se valida al crear la relación o al
--    cambiar alguno de sus sujetos. Una actualización que no cambia los sujetos ya no se
--    rechaza aunque, después de crearla, el tutor o el dependiente hayan cambiado de hogar
--    (la tutela persiste: §6.5).
-- 2. household_users ↔ people: toda membresía tiene su persona `account` en ese hogar.
--    · Al crear una membresía se crea su persona (idempotente: ON CONFLICT DO NOTHING).
--    · No se puede borrar ni desvincular la persona mientras exista la membresía; salir del
--      hogar (borrar la membresía) la sigue eliminando en cascada.
--
-- No cambia RLS, ni las nueve tablas anteriores, ni el modelo. No borra datos.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tutela: validar solo al crear o al cambiar los sujetos
-- ---------------------------------------------------------------------------
create or replace function public.subject_guardians_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_guardian_account uuid;
begin
  -- Los sujetos no cambian: la relación ya se validó al crearla y persiste aunque después
  -- cambie la membresía (política definitiva: antes de la Fase 5).
  if tg_op = 'UPDATE'
     and new.subject_id = old.subject_id
     and new.guardian_subject_id = old.guardian_subject_id then
    return new;
  end if;

  select account_id into v_guardian_account
  from public.personal_subjects
  where id = new.guardian_subject_id and kind = 'account';

  if v_guardian_account is null then
    raise exception 'TUTOR_SIN_CUENTA';
  end if;

  if not exists (
    select 1 from public.personal_subjects
    where id = new.subject_id and kind = 'dependent'
  ) then
    raise exception 'TUTELADO_NO_DEPENDIENTE';
  end if;

  if not exists (
    select 1
    from public.household_users hu
    join public.people p on p.household_id = hu.household_id
    where hu.user_id = v_guardian_account
      and p.personal_subject_id = new.subject_id
  ) then
    raise exception 'TUTELA_FUERA_DEL_HOGAR';
  end if;
  return new;
end $$;
revoke execute on function public.subject_guardians_check() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Toda membresía tiene su persona `account`
-- ---------------------------------------------------------------------------

-- Reparación previa de datos existentes (solo inserta; idempotente).
insert into public.people (household_id, kind, user_id)
select hu.household_id, 'account', hu.user_id
from public.household_users hu
on conflict (household_id, user_id) do nothing;

-- 2.1 Crear la membresía crea su persona.
create or replace function public.household_users_ensure_person()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.people (household_id, kind, user_id)
  values (new.household_id, 'account', new.user_id)
  on conflict (household_id, user_id) do nothing;
  return null;
end $$;
revoke execute on function public.household_users_ensure_person() from public, anon, authenticated;
create trigger household_users_ensure_person after insert on public.household_users
  for each row execute function public.household_users_ensure_person();

-- 2.2 La persona no se borra ni se desvincula mientras su membresía exista. Se comprueba al
-- final de la transacción, para que salir del hogar (cascada desde household_users), eliminar
-- la cuenta o eliminar el hogar sigan funcionando.
create or replace function public.people_keep_membership_person()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.kind = 'account'
     and exists (
       select 1 from public.household_users hu
       where hu.household_id = old.household_id and hu.user_id = old.user_id)
     and not exists (
       select 1 from public.people p
       where p.household_id = old.household_id and p.user_id = old.user_id
         and p.kind = 'account')
  then
    raise exception 'MEMBRESIA_SIN_PERSONA';
  end if;
  return null;
end $$;
revoke execute on function public.people_keep_membership_person() from public, anon, authenticated;
create constraint trigger people_keep_membership_person
  after delete or update on public.people
  deferrable initially deferred
  for each row execute function public.people_keep_membership_person();

-- Verificación final: no queda ninguna membresía incompleta.
do $$
begin
  if exists (
    select 1 from public.household_users hu
    where not exists (
      select 1 from public.people p
      where p.household_id = hu.household_id and p.user_id = hu.user_id and p.kind = 'account')
  ) then
    raise exception 'Quedan membresías sin persona después de la reparación.';
  end if;
end $$;
