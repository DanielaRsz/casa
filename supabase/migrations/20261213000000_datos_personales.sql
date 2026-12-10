-- =============================================================================
-- LIFE OS — Fase 3: separación de los datos personales
-- Diseño y decisiones: docs/lifeos/fase-3-datos-personales.md
--
-- Los integrantes de preference_profiles.household_members (JSONB) pasan al modelo de la Fase 2:
--   · el primer integrante es la propia cuenta («Soy yo»): sus datos cuelgan de su sujeto
--     personal `account`;
--   · los demás son dependientes: personal_subjects(kind='dependent') + people(kind='dependent'),
--     con la cuenta como tutora en subject_guardians.
-- Los datos personales viven en dos tablas que solo referencian subject_id:
--   · body_profiles          (Body Architect): sexo, edad, altura, peso, complexión, actividad, objetivo
--   · person_dietary_shares  (alimentación): padecimientos, gustos, rechazos, alergias y restricciones
--
-- Acceso (decisión del 2026-12-09): el propio sujeto (su cuenta) y sus tutores. Ni el `owner` del
-- hogar ni el superadministrador obtienen acceso (D3). Escritura solo con save_household_members.
-- Un sujeto dependiente que se queda sin persona en ningún hogar y sin tutor se elimina, con sus
-- datos personales (riesgo M8).
-- SmartWardrobe (wardrobe_*) no tiene datos ni esquema: no hay nada que separar.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Columnas nuevas del modelo de identidad
-- ---------------------------------------------------------------------------
-- Nombre con el que se muestra al integrante (dato personal del sujeto).
alter table public.personal_subjects add column display_name text;
alter table public.personal_subjects add constraint personal_subjects_display_name_len
  check (display_name is null or char_length(display_name) between 1 and 40);

-- Orden de las personas dentro del hogar (la lista de integrantes conserva su orden).
alter table public.people add column position smallint not null default 0;
alter table public.people add constraint people_position_range check (position between 0 and 7);

-- ---------------------------------------------------------------------------
-- 2. Tablas de datos personales (solo subject_id)
-- ---------------------------------------------------------------------------
create table public.body_profiles (
  subject_id uuid primary key references public.personal_subjects (id) on delete cascade,
  sex        text not null default 'mujer' check (sex in ('mujer', 'hombre')),
  age        numeric(4, 1) check (age between 2 and 110),
  height_cm  numeric(4, 1) check (height_cm between 60 and 230),
  weight_kg  numeric(4, 1) check (weight_kg between 10 and 300),
  build      text not null default 'media' check (build in ('delgada', 'media', 'robusta')),
  activity   text not null default 'ligera'
             check (activity in ('sedentaria', 'ligera', 'moderada', 'intensa', 'muy-intensa')),
  goal       text not null default 'mantener' check (goal in ('bajar-grasa', 'mantener', 'subir-musculo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger body_profiles_updated_at before update on public.body_profiles
  for each row execute function public.set_updated_at();

create table public.person_dietary_shares (
  subject_id   uuid primary key references public.personal_subjects (id) on delete cascade,
  conditions   text[] not null default '{}' check (cardinality(conditions) <= 12),
  likes        text[] not null default '{}' check (cardinality(likes) <= 20),
  dislikes     text[] not null default '{}' check (cardinality(dislikes) <= 30),
  restrictions text[] not null default '{}' check (cardinality(restrictions) <= 20),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger person_dietary_shares_updated_at before update on public.person_dietary_shares
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Acceso a un sujeto: el propio y sus tutores (security definer para no recursar en RLS)
-- ---------------------------------------------------------------------------
create or replace function public.is_guardian_of(p_subject_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.subject_guardians g
    join public.personal_subjects t on t.id = g.guardian_subject_id
    where g.subject_id = p_subject_id and t.account_id = (select auth.uid()));
$$;

create or replace function public.can_access_subject(p_subject_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
           select 1 from public.personal_subjects s
           where s.id = p_subject_id and s.account_id = (select auth.uid()))
      or public.is_guardian_of(p_subject_id);
$$;
revoke execute on function public.is_guardian_of(uuid), public.can_access_subject(uuid) from public, anon;
grant execute on function public.is_guardian_of(uuid), public.can_access_subject(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. RLS: lectura del propio sujeto y de sus tutores; sin escritura directa
-- ---------------------------------------------------------------------------
alter table public.body_profiles         enable row level security;
alter table public.person_dietary_shares enable row level security;
revoke all on table public.body_profiles, public.person_dietary_shares from anon, authenticated;
grant select on table public.body_profiles, public.person_dietary_shares to authenticated;

create policy "body_profiles: leer propio o tutelado" on public.body_profiles
  for select to authenticated using (public.can_access_subject(subject_id));
create policy "person_dietary_shares: leer propio o tutelado" on public.person_dietary_shares
  for select to authenticated using (public.can_access_subject(subject_id));

-- El tutor ve el sujeto y la persona de sus representados (el `owner` sin tutela, no).
create policy "personal_subjects: leer los tutelados" on public.personal_subjects
  for select to authenticated using (kind = 'dependent' and public.is_guardian_of(id));
create policy "people: leer dependientes tutelados" on public.people
  for select to authenticated using (kind = 'dependent' and public.is_guardian_of(personal_subject_id));

-- ---------------------------------------------------------------------------
-- 5. Normalización de un integrante (mismas reglas que HouseholdMemberSchema)
-- ---------------------------------------------------------------------------
create or replace function public.member_number(p_value jsonb, p_min numeric, p_max numeric)
returns numeric language plpgsql immutable set search_path = '' as $$
declare
  v_text text;
  v_num  numeric;
begin
  if p_value is null or jsonb_typeof(p_value) not in ('number', 'string') then
    return null;
  end if;
  v_text := replace(trim(p_value #>> '{}'), ',', '.');
  if v_text !~ '^-?[0-9]+(\.[0-9]+)?$' then
    return null;
  end if;
  v_num := v_text::numeric;
  if v_num < p_min or v_num > p_max then
    return null;
  end if;
  return round(v_num, 1);
end $$;

-- Textos recortados, sin vacíos ni duplicados (sin distinguir mayúsculas), en su orden y con tope.
create or replace function public.member_tags(p_value jsonb, p_max int)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(item order by ord), '{}')
  from (
    select item, ord
    from (
      select distinct on (lower(trim(e.value))) trim(e.value) as item, e.ord
      from jsonb_array_elements_text(
             case when jsonb_typeof(p_value) = 'array' then p_value else '[]'::jsonb end
           ) with ordinality as e(value, ord)
      where trim(e.value) <> '' and char_length(trim(e.value)) <= 80
      order by lower(trim(e.value)), e.ord
    ) unique_items
    order by ord
    limit p_max
  ) limited;
$$;

-- Integrante normalizado, o NULL si no tiene un nombre válido.
create or replace function public.member_normalize(p_member jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v_name text;
begin
  if jsonb_typeof(p_member) is distinct from 'object' then
    return null;
  end if;
  v_name := trim(coalesce(p_member ->> 'name', ''));
  if v_name = '' or char_length(v_name) > 40 then
    return null;
  end if;
  return jsonb_build_object(
    'id',           p_member ->> 'id',
    'self',         coalesce(p_member -> 'self' = 'true'::jsonb, false),
    'name',         v_name,
    'sex',          case when p_member ->> 'sex' in ('mujer', 'hombre') then p_member ->> 'sex' else 'mujer' end,
    'age',          public.member_number(p_member -> 'age', 2, 110),
    'heightCm',     public.member_number(p_member -> 'heightCm', 60, 230),
    'weightKg',     public.member_number(p_member -> 'weightKg', 10, 300),
    'build',        case when p_member ->> 'build' in ('delgada', 'media', 'robusta')
                         then p_member ->> 'build' else 'media' end,
    'activity',     case when p_member ->> 'activity' in ('sedentaria', 'ligera', 'moderada', 'intensa', 'muy-intensa')
                         then p_member ->> 'activity' else 'ligera' end,
    'goal',         case when p_member ->> 'goal' in ('bajar-grasa', 'mantener', 'subir-musculo')
                         then p_member ->> 'goal' else 'mantener' end,
    'conditions',   to_jsonb(public.member_tags(p_member -> 'conditions', 12)),
    'likes',        to_jsonb(public.member_tags(p_member -> 'likes', 20)),
    'dislikes',     to_jsonb(public.member_tags(p_member -> 'dislikes', 30)),
    'restrictions', to_jsonb(public.member_tags(p_member -> 'restrictions', 20)));
end $$;
revoke execute on function public.member_number(jsonb, numeric, numeric), public.member_tags(jsonb, int),
  public.member_normalize(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Guardar los integrantes de una cuenta en un hogar
-- ---------------------------------------------------------------------------
-- La lista sustituye a la anterior: actualiza los dependientes que la cuenta tutela en el hogar
-- (por su subject_id), crea los nuevos, elimina los que ya no aparecen y guarda los datos del
-- integrante marcado como `self` en el sujeto de la cuenta. Interna: no la ejecuta ningún cliente.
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

  -- Dependientes que la cuenta tutela en este hogar y ya no están en la lista (cascada a sus datos).
  delete from public.personal_subjects s
  where s.kind = 'dependent'
    and not (s.id = any (v_keep))
    and exists (select 1 from public.people p
                where p.personal_subject_id = s.id and p.household_id = p_household_id)
    and exists (select 1 from public.subject_guardians g
                where g.subject_id = s.id and g.guardian_subject_id = v_subject);
end $$;
revoke execute on function public.apply_household_members(uuid, uuid, jsonb) from public, anon, authenticated;

-- RPC de la aplicación: la cuenta con sesión guarda sus integrantes en un hogar al que pertenece.
create or replace function public.save_household_members(p_household_id uuid, p_members jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'NO_AUTENTICADO';
  end if;
  if not exists (select 1 from public.household_users
                 where household_id = p_household_id and user_id = v_uid) then
    raise exception 'HOGAR_AJENO';
  end if;
  perform public.apply_household_members(v_uid, p_household_id, p_members);
end $$;
revoke execute on function public.save_household_members(uuid, jsonb) from public, anon;
grant execute on function public.save_household_members(uuid, jsonb) to authenticated;

-- Lectura (security invoker: RLS decide qué integrantes ve quien la llama).
create or replace function public.list_household_members(p_household_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(member order by pos, created), '[]'::jsonb)
  from (
    select p.position as pos, p.created_at as created,
           jsonb_strip_nulls(jsonb_build_object(
             'id', s.id, 'self', s.kind = 'account', 'name', s.display_name,
             'sex', b.sex, 'age', b.age, 'heightCm', b.height_cm, 'weightKg', b.weight_kg,
             'build', b.build, 'activity', b.activity, 'goal', b.goal,
             'conditions', to_jsonb(d.conditions), 'likes', to_jsonb(d.likes),
             'dislikes', to_jsonb(d.dislikes), 'restrictions', to_jsonb(d.restrictions))) as member
    from public.people p
    join public.personal_subjects s
      on s.id = p.personal_subject_id
      or (p.kind = 'account' and s.account_id = p.user_id)
    left join public.body_profiles b on b.subject_id = s.id
    left join public.person_dietary_shares d on d.subject_id = s.id
    where p.household_id = p_household_id and s.display_name is not null
  ) members;
$$;
revoke execute on function public.list_household_members(uuid) from public, anon;
grant execute on function public.list_household_members(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Dependientes huérfanos (M8): sin persona en ningún hogar y sin tutor → se eliminan
-- ---------------------------------------------------------------------------
create or replace function public.personal_subjects_drop_orphan()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_subject uuid := (to_jsonb(old) ->> case when tg_table_name = 'people' then 'personal_subject_id' else 'subject_id' end)::uuid;
begin
  if v_subject is not null then
    delete from public.personal_subjects s
    where s.id = v_subject and s.kind = 'dependent'
      and not exists (select 1 from public.people p where p.personal_subject_id = s.id)
      and not exists (select 1 from public.subject_guardians g where g.subject_id = s.id);
  end if;
  return null;
end $$;
revoke execute on function public.personal_subjects_drop_orphan() from public, anon, authenticated;
-- Diferidos: se evalúan al final de la transacción, cuando ya terminaron todas las cascadas.
create constraint trigger people_drop_orphan_subject
  after delete on public.people deferrable initially deferred
  for each row execute function public.personal_subjects_drop_orphan();
create constraint trigger subject_guardians_drop_orphan_subject
  after delete on public.subject_guardians deferrable initially deferred
  for each row execute function public.personal_subjects_drop_orphan();

-- Huérfanos que ya existían (p. ej., dependientes de hogares eliminados antes de esta regla).
delete from public.personal_subjects s
where s.kind = 'dependent'
  and not exists (select 1 from public.people p where p.personal_subject_id = s.id)
  and not exists (select 1 from public.subject_guardians g where g.subject_id = s.id);

-- ---------------------------------------------------------------------------
-- 8. Migración de los datos del JSONB y salida de los datos personales de preference_profiles
-- ---------------------------------------------------------------------------
do $$
declare
  v_profile   record;
  v_household uuid;
  v_members   jsonb;
begin
  for v_profile in
    select user_id, household_members, health_conditions
    from public.preference_profiles
    where jsonb_array_length(household_members) > 0 or cardinality(health_conditions) > 0
  loop
    select hu.household_id into v_household
    from public.household_users hu
    where hu.user_id = v_profile.user_id
    order by (hu.role = 'owner') desc, hu.created_at
    limit 1;
    if v_household is null then
      raise exception 'La cuenta % no tiene hogar: no se pueden migrar sus integrantes.', v_profile.user_id;
    end if;

    -- Integrantes válidos (con nombre), los primeros 8; el primero es la propia cuenta.
    select coalesce(jsonb_agg(
             jsonb_set(m.member, '{self}', to_jsonb(m.ord = first_ord)) - 'id' order by m.ord), '[]'::jsonb)
    into v_members
    from (
      select public.member_normalize(e.value) as member, e.ord, min(e.ord) over () as first_ord
      from jsonb_array_elements(v_profile.household_members) with ordinality as e(value, ord)
      where public.member_normalize(e.value) is not null
      order by e.ord
      limit 8
    ) m;

    -- Perfiles anteriores a los integrantes: sus padecimientos del hogar pasan a la cuenta,
    -- igual que el formulario se los asignaba a la primera persona.
    if jsonb_array_length(v_members) = 0 then
      v_members := jsonb_build_array(public.member_normalize(jsonb_build_object(
        'self', true, 'name', 'Persona 1', 'conditions', to_jsonb(v_profile.health_conditions))));
    end if;

    perform public.apply_household_members(v_profile.user_id, v_household, v_members);
  end loop;
end $$;

-- Una sola fuente de verdad: las columnas anteriores quedan vacías y ya no se pueden llenar.
-- (household_size y los gustos y restricciones de todo el hogar se quedan: son datos domésticos.)
update public.preference_profiles
set household_members = '[]'::jsonb, health_conditions = '{}'
where jsonb_array_length(household_members) > 0 or cardinality(health_conditions) > 0;

alter table public.preference_profiles add constraint preference_profiles_household_members_moved
  check (household_members = '[]'::jsonb);
alter table public.preference_profiles add constraint preference_profiles_health_conditions_moved
  check (cardinality(health_conditions) = 0);
