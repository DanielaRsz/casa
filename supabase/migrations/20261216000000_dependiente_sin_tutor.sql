-- =============================================================================
-- LIFE OS — Fase 5: un dependiente sin ningún tutor se elimina con sus datos
-- Decisión del responsable del proyecto (2026-12-10), docs/lifeos/fase-5-comparticion.md §1
--
--   Antes (Fase 3, M8): un dependiente se eliminaba solo si no le quedaba persona en ningún hogar
--   NI tutor. Al eliminar la cuenta de su único tutor en un hogar compartido, el dependiente se
--   quedaba en el hogar sin que nadie pudiera verlo, con sus datos personales (salud) guardados.
--   Ahora: un dependiente al que no le queda ningún tutor se elimina con sus datos (persona,
--   body_profiles, person_dietary_shares, invitaciones de cotutela), igual que al quitarlo de la
--   lista propia cuando era el único tutor.
-- =============================================================================

create or replace function public.personal_subjects_drop_orphan()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_subject uuid := (to_jsonb(old) ->> case when tg_table_name = 'people' then 'personal_subject_id' else 'subject_id' end)::uuid;
begin
  if v_subject is not null then
    -- Sin tutor ya no hay quien pueda ver ni editar al dependiente: se elimina (en cascada, su
    -- persona y sus datos personales). Los triggers son diferidos: se evalúa al final de la
    -- transacción, cuando ya terminaron todas las cascadas.
    delete from public.personal_subjects s
    where s.id = v_subject and s.kind = 'dependent'
      and not exists (select 1 from public.subject_guardians g where g.subject_id = s.id);
  end if;
  return null;
end $$;
revoke execute on function public.personal_subjects_drop_orphan() from public, anon, authenticated;

-- Dependientes que ya se quedaron sin tutor (p. ej., por eliminar la cuenta de su único tutor).
delete from public.personal_subjects s
where s.kind = 'dependent'
  and not exists (select 1 from public.subject_guardians g where g.subject_id = s.id);
