-- =============================================================================
-- LIFE OS — Fase 5: tutela compartida y nombre del hogar
-- Diseño y decisiones: docs/lifeos/fase-5-comparticion.md §1 (responsable del proyecto, 2026-12-09)
--
--   1. Nombre del hogar: households.name (1–40), lo edita solo el owner; lo ven sus cuentas y quien
--      tiene una invitación a él.
--   2. El tutor no sale (ni lo quitan) de un hogar mientras tutele a dependientes de ese hogar:
--      antes los quita de su lista o comparte la tutela y luego los quita (TUTOR_CON_DEPENDIENTES).
--   3. Varios tutores: un tutor invita a otra cuenta del mismo hogar como cotutora y esta acepta.
--      Todos los tutores leen y editan los datos personales del dependiente.
--   4. Quitar a un dependiente de la lista propia solo deja la tutela de quien lo quita; el
--      dependiente y sus datos se eliminan solo cuando no le queda ningún tutor.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Nombre del hogar
-- ---------------------------------------------------------------------------
alter table public.households add column name text
  constraint households_name check (name is null or (name = btrim(name) and length(name) between 1 and 40));

create or replace function public.rename_household(p_household_id uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if not public.is_household_owner(p_household_id) then
    raise exception 'NO_ES_OWNER';
  end if;
  if length(v_name) > 40 then
    raise exception 'NOMBRE_INVALIDO';
  end if;
  update public.households set name = v_name where id = p_household_id;
end $$;

-- Cambia el tipo de resultado: se vuelven a crear con el nombre.
drop function public.my_households();
create function public.my_households()
returns table (household_id uuid, name text, role public.household_role, is_active boolean,
               account_count integer, owner_emails text[], joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select hu.household_id, h.name, hu.role, hu.household_id = public.current_household_id(),
         (select count(*)::int from public.household_users o where o.household_id = hu.household_id),
         array(select a.email from public.household_users o join public.accounts a on a.id = o.user_id
               where o.household_id = hu.household_id and o.role = 'owner' order by o.created_at, a.email),
         hu.created_at
  from public.household_users hu join public.households h on h.id = hu.household_id
  where hu.user_id = (select auth.uid())
  order by hu.created_at, hu.household_id;
$$;

drop function public.my_household_invitations();
create function public.my_household_invitations()
returns table (id uuid, household_id uuid, household_name text, invited_by_email text, owner_emails text[], created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.household_id, h.name, a.email,
         array(select oa.email from public.household_users o join public.accounts oa on oa.id = o.user_id
               where o.household_id = i.household_id and o.role = 'owner' order by o.created_at, oa.email),
         i.created_at
  from public.household_invitations i
  join public.households h on h.id = i.household_id
  left join public.accounts a on a.id = i.invited_by
  where i.email = public.current_account_email()
  order by i.created_at;
$$;

-- ---------------------------------------------------------------------------
-- 2. El tutor no sale del hogar mientras tutele a dependientes de él
-- ---------------------------------------------------------------------------
create or replace function public.tutors_in_household(p_account_id uuid, p_household_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.subject_guardians g
    join public.personal_subjects t on t.id = g.guardian_subject_id and t.account_id = p_account_id
    join public.people p on p.personal_subject_id = g.subject_id and p.household_id = p_household_id);
$$;
revoke execute on function public.tutors_in_household(uuid, uuid) from public, anon, authenticated;

create or replace function public.leave_household(p_household_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me   uuid := (select auth.uid());
  v_role public.household_role;
begin
  perform 1 from public.household_users where household_id = p_household_id for update;
  select role into v_role from public.household_users where household_id = p_household_id and user_id = v_me;
  if v_role is null then
    raise exception 'HOGAR_AJENO';
  end if;
  if v_role = 'owner' and not exists (
    select 1 from public.household_users
    where household_id = p_household_id and role = 'owner' and user_id <> v_me
  ) then
    raise exception 'ULTIMO_OWNER';
  end if;
  if public.tutors_in_household(v_me, p_household_id) then
    raise exception 'TUTOR_CON_DEPENDIENTES';
  end if;
  delete from public.guardian_invitations where household_id = p_household_id and v_me in (user_id, invited_by);
  delete from public.household_users where household_id = p_household_id and user_id = v_me;
  perform public.ensure_account_household(v_me);
end $$;

create or replace function public.remove_household_member(p_household_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.household_users where household_id = p_household_id for update;
  if not public.is_household_owner(p_household_id) then
    raise exception 'NO_ES_OWNER';
  end if;
  if not exists (select 1 from public.household_users
                 where household_id = p_household_id and user_id = p_user_id and role = 'member') then
    raise exception 'MIEMBRO_NO_ENCONTRADO';
  end if;
  if public.tutors_in_household(p_user_id, p_household_id) then
    raise exception 'TUTOR_CON_DEPENDIENTES';
  end if;
  delete from public.guardian_invitations where household_id = p_household_id and p_user_id in (user_id, invited_by);
  delete from public.household_users where household_id = p_household_id and user_id = p_user_id;
  perform public.ensure_account_household(p_user_id);
end $$;

-- ---------------------------------------------------------------------------
-- 3. Cotutela: invitación de un tutor a otra cuenta del mismo hogar
-- ---------------------------------------------------------------------------
create table public.guardian_invitations (
  id           uuid primary key default gen_random_uuid(),
  subject_id   uuid not null references public.personal_subjects (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  user_id      uuid not null references public.accounts (id) on delete cascade,
  invited_by   uuid references public.accounts (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (subject_id, user_id)
);
create index guardian_invitations_user_idx on public.guardian_invitations (user_id);

alter table public.guardian_invitations enable row level security;
revoke all on table public.guardian_invitations from anon, authenticated;
grant select on table public.guardian_invitations to authenticated;
create policy "guardian_invitations: invitado o tutores leen" on public.guardian_invitations
  for select to authenticated using (user_id = (select auth.uid()) or public.is_guardian_of(subject_id));

create or replace function public.invite_co_guardian(p_subject_id uuid, p_user_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me        uuid := (select auth.uid());
  v_household uuid;
  v_id        uuid;
begin
  if not public.is_guardian_of(p_subject_id) then
    raise exception 'NO_ES_TUTOR';
  end if;
  -- El hogar del dependiente en el que están las dos cuentas.
  select p.household_id into v_household
  from public.people p
  where p.personal_subject_id = p_subject_id
    and exists (select 1 from public.household_users where household_id = p.household_id and user_id = v_me)
    and exists (select 1 from public.household_users where household_id = p.household_id and user_id = p_user_id);
  if v_household is null or p_user_id = v_me then
    raise exception 'MIEMBRO_NO_ENCONTRADO';
  end if;
  if exists (select 1 from public.subject_guardians g join public.personal_subjects t on t.id = g.guardian_subject_id
             where g.subject_id = p_subject_id and t.account_id = p_user_id) then
    raise exception 'YA_ES_TUTOR';
  end if;
  insert into public.guardian_invitations (subject_id, household_id, user_id, invited_by)
  values (p_subject_id, v_household, p_user_id, v_me)
  on conflict (subject_id, user_id) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.guardian_invitations where subject_id = p_subject_id and user_id = p_user_id;
  end if;
  return v_id;
end $$;

-- La acepta la cuenta invitada: pasa a ser tutora (subject_guardians_check revalida el hogar común).
create or replace function public.accept_co_guardian(p_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.guardian_invitations;
begin
  select * into v_inv from public.guardian_invitations
  where id = p_invitation_id and user_id = (select auth.uid())
  for update;
  if not found then
    raise exception 'INVITACION_NO_ENCONTRADA';
  end if;
  insert into public.subject_guardians (subject_id, guardian_subject_id)
  select v_inv.subject_id, s.id from public.personal_subjects s where s.account_id = v_inv.user_id
  on conflict do nothing;
  delete from public.guardian_invitations where id = p_invitation_id;
end $$;

-- La rechaza la invitada o la cancela cualquier tutor del dependiente.
create or replace function public.discard_co_guardian_invitation(p_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.guardian_invitations i
  where i.id = p_invitation_id and (i.user_id = (select auth.uid()) or public.is_guardian_of(i.subject_id));
  if not found then
    raise exception 'INVITACION_NO_ENCONTRADA';
  end if;
end $$;

-- Invitaciones de cotutela recibidas: el nombre del dependiente lo comparte el tutor al invitar.
create or replace function public.my_co_guardian_invitations()
returns table (id uuid, subject_id uuid, dependent_name text, household_id uuid, household_name text,
               invited_by_email text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.subject_id, s.display_name, i.household_id, h.name, a.email, i.created_at
  from public.guardian_invitations i
  join public.personal_subjects s on s.id = i.subject_id
  join public.households h on h.id = i.household_id
  left join public.accounts a on a.id = i.invited_by
  where i.user_id = (select auth.uid())
  order by i.created_at;
$$;

-- Dependientes que la cuenta tutela en un hogar, con los correos de sus tutores y las
-- invitaciones de cotutela pendientes.
create or replace function public.list_my_dependents(p_household_id uuid)
returns table (subject_id uuid, name text, guardian_emails text[], pending jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_household_member(p_household_id) then
    raise exception 'HOGAR_AJENO';
  end if;
  return query
    select s.id, s.display_name,
           array(select a.email from public.subject_guardians g
                 join public.personal_subjects t on t.id = g.guardian_subject_id
                 join public.accounts a on a.id = t.account_id
                 where g.subject_id = s.id order by g.created_at, a.email),
           coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'email', a.email) order by i.created_at)
                     from public.guardian_invitations i join public.accounts a on a.id = i.user_id
                     where i.subject_id = s.id), '[]'::jsonb)
    from public.people p
    join public.personal_subjects s on s.id = p.personal_subject_id
    where p.household_id = p_household_id and p.kind = 'dependent' and public.is_guardian_of(s.id)
    order by p.position, p.created_at;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Quitar a un dependiente de la lista propia: solo deja la tutela si quedan otros tutores
-- ---------------------------------------------------------------------------
create or replace function public.apply_household_members(p_account_id uuid, p_household_id uuid, p_members jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_subject uuid;
  v_raw     jsonb;
  v_item    jsonb;
  v_pos     int := 0;
  v_target  uuid;
  v_keep    uuid[] := '{}';
  v_self    boolean := false;
  v_gone    uuid[];
begin
  select id into v_subject from public.personal_subjects where account_id = p_account_id;
  if v_subject is null then
    raise exception 'SUJETO_NO_ENCONTRADO';
  end if;
  if jsonb_typeof(p_members) is distinct from 'array' or jsonb_array_length(p_members) > 8 then
    raise exception 'INTEGRANTES_INVALIDOS';
  end if;

  for v_raw in
    select e.value from jsonb_array_elements(p_members) with ordinality as e(value, ord) order by e.ord
  loop
    v_item := public.member_normalize(v_raw);
    if v_item is null then
      raise exception 'INTEGRANTES_INVALIDOS';
    end if;

    if (v_item ->> 'self')::boolean then
      if v_self then
        raise exception 'INTEGRANTES_INVALIDOS';
      end if;
      v_self := true;
      v_target := v_subject;
      update public.people set position = v_pos
      where household_id = p_household_id and user_id = p_account_id;
    else
      v_target := null;
      select p.personal_subject_id into v_target
      from public.people p
      join public.subject_guardians g
        on g.subject_id = p.personal_subject_id and g.guardian_subject_id = v_subject
      where p.household_id = p_household_id and p.kind = 'dependent'
        and p.personal_subject_id::text = v_item ->> 'id';

      if v_target is null or v_target = any (v_keep) then
        insert into public.personal_subjects (kind) values ('dependent') returning id into v_target;
        insert into public.people (household_id, kind, personal_subject_id, position)
        values (p_household_id, 'dependent', v_target, v_pos);
        insert into public.subject_guardians (subject_id, guardian_subject_id) values (v_target, v_subject);
      else
        update public.people set position = v_pos where personal_subject_id = v_target;
      end if;
      v_keep := v_keep || v_target;
    end if;

    update public.personal_subjects set display_name = v_item ->> 'name' where id = v_target;

    insert into public.body_profiles (subject_id, sex, age, height_cm, weight_kg, build, activity, goal)
    values (v_target, v_item ->> 'sex', (v_item ->> 'age')::numeric, (v_item ->> 'heightCm')::numeric,
            (v_item ->> 'weightKg')::numeric, v_item ->> 'build', v_item ->> 'activity', v_item ->> 'goal')
    on conflict (subject_id) do update set
      sex = excluded.sex, age = excluded.age, height_cm = excluded.height_cm, weight_kg = excluded.weight_kg,
      build = excluded.build, activity = excluded.activity, goal = excluded.goal;

    insert into public.person_dietary_shares (subject_id, conditions, likes, dislikes, restrictions)
    values (v_target,
            array(select jsonb_array_elements_text(v_item -> 'conditions')),
            array(select jsonb_array_elements_text(v_item -> 'likes')),
            array(select jsonb_array_elements_text(v_item -> 'dislikes')),
            array(select jsonb_array_elements_text(v_item -> 'restrictions')))
    on conflict (subject_id) do update set
      conditions = excluded.conditions, likes = excluded.likes,
      dislikes = excluded.dislikes, restrictions = excluded.restrictions;

    v_pos := v_pos + 1;
  end loop;

  -- La cuenta dejó de aparecer en la lista: se borran sus datos personales de alimentación y cuerpo.
  if not v_self then
    delete from public.body_profiles where subject_id = v_subject;
    delete from public.person_dietary_shares where subject_id = v_subject;
    update public.personal_subjects set display_name = null where id = v_subject;
  end if;

  -- Dependientes que la cuenta tutela en este hogar y ya no están en su lista.
  select coalesce(array_agg(s.id), '{}') into v_gone
  from public.personal_subjects s
  where s.kind = 'dependent'
    and not (s.id = any (v_keep))
    and exists (select 1 from public.people p
                where p.personal_subject_id = s.id and p.household_id = p_household_id)
    and exists (select 1 from public.subject_guardians g
                where g.subject_id = s.id and g.guardian_subject_id = v_subject);

  -- Con otros tutores, solo se deja la tutela propia (y las invitaciones que esta cuenta envió).
  delete from public.guardian_invitations i
  where i.subject_id = any (v_gone) and i.invited_by = p_account_id;
  delete from public.subject_guardians g
  where g.subject_id = any (v_gone) and g.guardian_subject_id = v_subject
    and exists (select 1 from public.subject_guardians o
                where o.subject_id = g.subject_id and o.guardian_subject_id <> v_subject);
  -- Sin otros tutores, se elimina el dependiente (cascada a sus datos).
  delete from public.personal_subjects s
  where s.id = any (v_gone)
    and exists (select 1 from public.subject_guardians g
                where g.subject_id = s.id and g.guardian_subject_id = v_subject);
end $$;
revoke execute on function public.apply_household_members(uuid, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Permisos de las RPC
-- ---------------------------------------------------------------------------
revoke execute on function
  public.rename_household(uuid, text), public.my_households(), public.my_household_invitations(),
  public.invite_co_guardian(uuid, uuid), public.accept_co_guardian(uuid),
  public.discard_co_guardian_invitation(uuid), public.my_co_guardian_invitations(),
  public.list_my_dependents(uuid)
from public, anon;
grant execute on function
  public.rename_household(uuid, text), public.my_households(), public.my_household_invitations(),
  public.invite_co_guardian(uuid, uuid), public.accept_co_guardian(uuid),
  public.discard_co_guardian_invitation(uuid), public.my_co_guardian_invitations(),
  public.list_my_dependents(uuid)
to authenticated;
