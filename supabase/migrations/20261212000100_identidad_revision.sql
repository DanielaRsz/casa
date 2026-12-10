-- =============================================================================
-- LIFE OS — Fase 2, revisión (2026-12-09). Diseño: docs/lifeos/fase-2-identidad.md §6
--
-- 1. Tutela: el representado debe ser un sujeto `dependent` (caso de uso de la fase: una
--    cuenta tutela a un dependiente sin cuenta). Se sigue validando el hogar común al crearla.
-- 2. provision_account_identity(): además de crear la identidad que falta, repara una
--    identidad incompleta (membresía sin persona) sin crear hogares ni duplicados, y se
--    serializa por cuenta.
--
-- No cambia el modelo, ni las nueve tablas anteriores, ni sus políticas. No borra datos.
-- =============================================================================

-- La restricción nueva no se impone en silencio sobre datos que ya la violen: se detiene.
do $$
begin
  if exists (
    select 1 from public.subject_guardians g
    join public.personal_subjects s on s.id = g.subject_id
    where s.kind <> 'dependent'
  ) then
    raise exception 'Hay tutelas cuyo representado no es dependiente; revísalas antes de migrar.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Tutela: tutor con cuenta → dependiente sin cuenta, en un hogar común al crearla
-- ---------------------------------------------------------------------------
create or replace function public.subject_guardians_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_guardian_account uuid;
begin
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

  -- Solo se valida al crear o modificar la relación; si después cambia la membresía, la
  -- tutela persiste (política definitiva: antes de la Fase 5).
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

-- ---------------------------------------------------------------------------
-- 2. Provisionamiento idempotente y reparador
-- ---------------------------------------------------------------------------
create or replace function public.provision_account_identity(p_account_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_household uuid;
begin
  -- Serializa por cuenta: dos ejecuciones simultáneas no crean dos hogares.
  perform 1 from public.accounts where id = p_account_id for update;
  if not found then
    raise exception 'CUENTA_NO_ENCONTRADA';
  end if;

  -- Sujeto personal de la cuenta (uno por cuenta).
  insert into public.personal_subjects (kind, account_id)
  values ('account', p_account_id)
  on conflict (account_id) do nothing;

  if not exists (select 1 from public.household_users where user_id = p_account_id) then
    -- Sin ninguna membresía: hogar propio como owner.
    insert into public.households default values returning id into v_household;
    insert into public.household_users (household_id, user_id, role)
    values (v_household, p_account_id, 'owner');
  end if;

  -- Reparación: toda membresía tiene su persona `account` en ese hogar. No crea hogares
  -- ni membresías; UNIQUE(household_id, user_id) impide duplicados.
  insert into public.people (household_id, kind, user_id)
  select hu.household_id, 'account', hu.user_id
  from public.household_users hu
  where hu.user_id = p_account_id
  on conflict (household_id, user_id) do nothing;
end $$;
revoke execute on function public.provision_account_identity(uuid) from public, anon, authenticated;
grant  execute on function public.provision_account_identity(uuid) to service_role;

-- Repara cualquier identidad incompleta que ya exista (idempotente).
do $$
declare
  v_id uuid;
begin
  for v_id in select id from public.accounts loop
    perform public.provision_account_identity(v_id);
  end loop;
end $$;
