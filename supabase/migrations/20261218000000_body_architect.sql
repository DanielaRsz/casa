-- =============================================================================
-- LIFE OS — Body Architect, nivel 1 (MVP): historial de peso y meta de peso (2026-12-10)
-- Diseño y decisiones: docs/lifeos/body-architect.md · propuesta: propuesta-body-architect.md (D8)
--
-- · body_measurements: un registro de peso por sujeto y fecha (subject_id → personal_subjects,
--   cascada). El último registro (por fecha) es el peso vigente: cada escritura sincroniza
--   body_profiles.weight_kg.
-- · body_profiles gana la meta de peso vigente (goal_weight_kg, goal_start_weight_kg,
--   goal_start_on, goal_target_on). Solo adultos (edad ≥ 18).
-- · Acceso igual que body_profiles: lectura por RLS con can_access_subject (propio sujeto y
--   tutores); escritura solo por RPC security definer. Ni el owner sin tutela ni el
--   superadministrador leen ni escriben.
-- · Guardar el Perfil con un peso distinto al vigente registra ese peso con la fecha de hoy.
-- · Desmarcar «Soy yo» borra body_profiles (y la meta) pero NO el historial; quitar a un
--   dependiente sin otro tutor borra su sujeto y, en cascada, su historial.
-- Migración aditiva: no cambia ni borra datos existentes de body_profiles.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Historial de peso
-- ---------------------------------------------------------------------------
create table public.body_measurements (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.personal_subjects (id) on delete cascade,
  measured_on date not null check (measured_on >= date '2000-01-01'),
  weight_kg   numeric(4, 1) not null check (weight_kg between 10 and 300),
  note        text check (note is null or char_length(note) between 1 and 140),
  created_by  uuid references public.accounts (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint body_measurements_one_per_day unique (subject_id, measured_on)
);
create trigger body_measurements_updated_at before update on public.body_measurements
  for each row execute function public.set_updated_at();
create index body_measurements_created_by_idx on public.body_measurements (created_by);

alter table public.body_measurements enable row level security;
revoke all on table public.body_measurements from anon, authenticated;
grant select on table public.body_measurements to authenticated;
create policy "body_measurements: leer propio o tutelado" on public.body_measurements
  for select to authenticated using (public.can_access_subject(subject_id));

-- ---------------------------------------------------------------------------
-- 2. Meta de peso vigente (una por sujeto)
-- ---------------------------------------------------------------------------
alter table public.body_profiles
  add column goal_weight_kg       numeric(4, 1) check (goal_weight_kg between 10 and 300),
  add column goal_start_weight_kg numeric(4, 1) check (goal_start_weight_kg between 10 and 300),
  add column goal_start_on        date,
  add column goal_target_on       date;
alter table public.body_profiles add constraint body_profiles_goal_complete check (
  (goal_weight_kg is null and goal_start_weight_kg is null and goal_start_on is null and goal_target_on is null)
  or (goal_weight_kg is not null and goal_start_weight_kg is not null and goal_start_on is not null
      and (goal_target_on is null or goal_target_on > goal_start_on)));

-- ---------------------------------------------------------------------------
-- 3. Funciones internas
-- ---------------------------------------------------------------------------
-- «Hoy» de la app (Ciudad de México), igual que mexicoCityToday() en src/core/dates.ts.
create or replace function public.body_today()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Mexico_City')::date;
$$;

-- El peso vigente es el del último registro: se copia a body_profiles.weight_kg (si hay ficha).
create or replace function public.body_sync_weight(p_subject_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_weight numeric;
begin
  select m.weight_kg into v_weight
  from public.body_measurements m
  where m.subject_id = p_subject_id
  order by m.measured_on desc
  limit 1;
  if v_weight is not null then
    update public.body_profiles set weight_kg = v_weight
    where subject_id = p_subject_id and weight_kg is distinct from v_weight;
  end if;
end $$;
revoke execute on function public.body_today(), public.body_sync_weight(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. RPC de la aplicación
-- ---------------------------------------------------------------------------
-- Registra (o corrige) el peso de un día. Un registro por día: si ya había, se reemplaza.
create or replace function public.log_body_weight(p_subject_id uuid, p_measured_on date, p_weight_kg numeric, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := (select auth.uid());
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_id   uuid;
begin
  if v_uid is null then
    raise exception 'NO_AUTENTICADO';
  end if;
  if p_subject_id is null or not public.can_access_subject(p_subject_id) then
    raise exception 'SUJETO_AJENO';
  end if;
  if p_measured_on is null or p_measured_on > public.body_today() or p_measured_on < date '2000-01-01' then
    raise exception 'FECHA_INVALIDA';
  end if;
  if p_weight_kg is null or p_weight_kg < 10 or p_weight_kg > 300 then
    raise exception 'PESO_INVALIDO';
  end if;
  if v_note is not null and char_length(v_note) > 140 then
    raise exception 'NOTA_INVALIDA';
  end if;

  insert into public.body_measurements (subject_id, measured_on, weight_kg, note, created_by)
  values (p_subject_id, p_measured_on, round(p_weight_kg, 1), v_note, v_uid)
  on conflict (subject_id, measured_on) do update set
    weight_kg = excluded.weight_kg, note = excluded.note, created_by = excluded.created_by
  returning id into v_id;

  perform public.body_sync_weight(p_subject_id);
  return v_id;
end $$;
revoke execute on function public.log_body_weight(uuid, date, numeric, text) from public, anon;
grant execute on function public.log_body_weight(uuid, date, numeric, text) to authenticated;

-- Borra un registro. El peso vigente pasa al registro anterior (si queda alguno).
create or replace function public.delete_body_measurement(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_subject uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'NO_AUTENTICADO';
  end if;
  select subject_id into v_subject from public.body_measurements where id = p_id;
  if v_subject is null or not public.can_access_subject(v_subject) then
    raise exception 'REGISTRO_NO_ENCONTRADO';
  end if;
  delete from public.body_measurements where id = p_id;
  perform public.body_sync_weight(v_subject);
end $$;
revoke execute on function public.delete_body_measurement(uuid) from public, anon;
grant execute on function public.delete_body_measurement(uuid) to authenticated;

-- Fija o quita (p_goal_weight_kg NULL) la meta de peso. Solo adultos con peso vigente.
-- Si ya había meta, se conserva su punto de partida; para reiniciarlo, se quita y se vuelve a fijar.
create or replace function public.set_body_goal(p_subject_id uuid, p_goal_weight_kg numeric, p_target_on date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.body_profiles;
begin
  if (select auth.uid()) is null then
    raise exception 'NO_AUTENTICADO';
  end if;
  if p_subject_id is null or not public.can_access_subject(p_subject_id) then
    raise exception 'SUJETO_AJENO';
  end if;
  select * into v_profile from public.body_profiles where subject_id = p_subject_id;
  if not found then
    raise exception 'FICHA_NO_ENCONTRADA';
  end if;

  if p_goal_weight_kg is null then
    update public.body_profiles set goal_weight_kg = null, goal_start_weight_kg = null,
      goal_start_on = null, goal_target_on = null
    where subject_id = p_subject_id;
    return;
  end if;

  if v_profile.age is null or v_profile.age < 18 then
    raise exception 'META_SOLO_ADULTOS';
  end if;
  if v_profile.weight_kg is null then
    raise exception 'SIN_PESO';
  end if;
  if p_goal_weight_kg < 10 or p_goal_weight_kg > 300 then
    raise exception 'PESO_INVALIDO';
  end if;
  if p_target_on is not null and p_target_on <= public.body_today() then
    raise exception 'FECHA_INVALIDA';
  end if;

  update public.body_profiles set
    goal_weight_kg       = round(p_goal_weight_kg, 1),
    goal_start_weight_kg = coalesce(v_profile.goal_start_weight_kg, v_profile.weight_kg),
    goal_start_on        = coalesce(v_profile.goal_start_on, public.body_today()),
    goal_target_on       = p_target_on
  where subject_id = p_subject_id;
end $$;
revoke execute on function public.set_body_goal(uuid, numeric, date) from public, anon;
grant execute on function public.set_body_goal(uuid, numeric, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Guardado de integrantes (parte de 20261217000000_ajuste_calorias.sql)
-- ---------------------------------------------------------------------------
-- Cambios: (a) si el peso del formulario difiere del vigente, se registra en el historial con la
-- fecha de hoy (así el último registro sigue siendo el peso vigente); (b) si el integrante pasa a
-- ser menor de 18, se quita su meta de peso. Lo demás queda igual.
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
  v_prev_w  numeric;
  v_new_w   numeric;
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

    v_prev_w := null;
    select weight_kg into v_prev_w from public.body_profiles where subject_id = v_target;
    v_new_w := (v_item ->> 'weightKg')::numeric;

    insert into public.body_profiles (subject_id, sex, age, height_cm, weight_kg, build, activity, goal, kcal_adjust)
    values (v_target, v_item ->> 'sex', (v_item ->> 'age')::numeric, (v_item ->> 'heightCm')::numeric,
            v_new_w, v_item ->> 'build', v_item ->> 'activity', v_item ->> 'goal',
            (v_item ->> 'kcalAdjust')::smallint)
    on conflict (subject_id) do update set
      sex = excluded.sex, age = excluded.age, height_cm = excluded.height_cm, weight_kg = excluded.weight_kg,
      build = excluded.build, activity = excluded.activity, goal = excluded.goal,
      kcal_adjust = excluded.kcal_adjust;

    -- Body Architect: un menor de edad no tiene meta de peso.
    if (v_item ->> 'age')::numeric < 18 then
      update public.body_profiles set goal_weight_kg = null, goal_start_weight_kg = null,
        goal_start_on = null, goal_target_on = null
      where subject_id = v_target and goal_weight_kg is not null;
    end if;

    -- Body Architect: un peso nuevo en el formulario queda en el historial con la fecha de hoy.
    if v_new_w is not null and v_new_w is distinct from v_prev_w then
      insert into public.body_measurements (subject_id, measured_on, weight_kg, created_by)
      values (v_target, public.body_today(), v_new_w, p_account_id)
      on conflict (subject_id, measured_on) do update set
        weight_kg = excluded.weight_kg, created_by = excluded.created_by;
    end if;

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

  -- La cuenta dejó de aparecer en la lista: se borran sus datos personales de alimentación y cuerpo
  -- (incluida la meta de peso). Su historial de peso (body_measurements) se conserva.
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
  -- Sin otros tutores, se elimina el dependiente (cascada a sus datos y a su historial de peso).
  delete from public.personal_subjects s
  where s.id = any (v_gone)
    and exists (select 1 from public.subject_guardians g
                where g.subject_id = s.id and g.guardian_subject_id = v_subject);
end $$;
revoke execute on function public.apply_household_members(uuid, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Datos existentes: el peso vigente de cada ficha es el primer registro del historial
-- ---------------------------------------------------------------------------
insert into public.body_measurements (subject_id, measured_on, weight_kg)
select b.subject_id, least((b.updated_at at time zone 'America/Mexico_City')::date, public.body_today()), b.weight_kg
from public.body_profiles b
where b.weight_kg is not null
on conflict (subject_id, measured_on) do nothing;
