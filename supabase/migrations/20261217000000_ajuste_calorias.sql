-- =============================================================================
-- LIFE OS — Body Architect: ajuste manual de calorías (2026-12-10)
-- Diseño: docs/lifeos/ajuste-calorias.md
--
-- body_profiles.kcal_adjust: kcal al día que se suman (superávit) o restan (déficit) al gasto
-- diario estimado. NULL = automático según el objetivo (comportamiento anterior).
-- Se guarda y se lee con las mismas RPC que el resto del integrante (save/list_household_members).
-- =============================================================================

alter table public.body_profiles add column kcal_adjust smallint
  check (kcal_adjust is null or (kcal_adjust between -1500 and 1500));

-- Integrante normalizado: se agrega `kcalAdjust` (entero entre -1500 y 1500, o NULL).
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
    'kcalAdjust',   round(public.member_number(p_member -> 'kcalAdjust', -1500, 1500)),
    'conditions',   to_jsonb(public.member_tags(p_member -> 'conditions', 12)),
    'likes',        to_jsonb(public.member_tags(p_member -> 'likes', 20)),
    'dislikes',     to_jsonb(public.member_tags(p_member -> 'dislikes', 30)),
    'restrictions', to_jsonb(public.member_tags(p_member -> 'restrictions', 20)));
end $$;
revoke execute on function public.member_normalize(jsonb) from public, anon, authenticated;

-- Guardado: igual que en 20261215000100_tutela_compartida.sql, más kcal_adjust.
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

    insert into public.body_profiles (subject_id, sex, age, height_cm, weight_kg, build, activity, goal, kcal_adjust)
    values (v_target, v_item ->> 'sex', (v_item ->> 'age')::numeric, (v_item ->> 'heightCm')::numeric,
            (v_item ->> 'weightKg')::numeric, v_item ->> 'build', v_item ->> 'activity', v_item ->> 'goal',
            (v_item ->> 'kcalAdjust')::smallint)
    on conflict (subject_id) do update set
      sex = excluded.sex, age = excluded.age, height_cm = excluded.height_cm, weight_kg = excluded.weight_kg,
      build = excluded.build, activity = excluded.activity, goal = excluded.goal,
      kcal_adjust = excluded.kcal_adjust;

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

-- Lectura: se agrega `kcalAdjust` (sin cambios de acceso: security invoker + RLS).
create or replace function public.list_household_members(p_household_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(member order by pos, created), '[]'::jsonb)
  from (
    select p.position as pos, p.created_at as created,
           jsonb_strip_nulls(jsonb_build_object(
             'id', s.id, 'self', s.kind = 'account', 'name', s.display_name,
             'sex', b.sex, 'age', b.age, 'heightCm', b.height_cm, 'weightKg', b.weight_kg,
             'build', b.build, 'activity', b.activity, 'goal', b.goal, 'kcalAdjust', b.kcal_adjust,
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
