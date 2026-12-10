-- Padecimientos de salud del perfil (diabetes, hipotiroidismo, SII, etc.). Cada uno agrega
-- alimentos prohibidos, metas de nutrición y recomendaciones al generar el menú.
alter table public.preference_profiles
  add column if not exists health_conditions text[] not null default '{}';

alter table public.preference_profiles drop constraint if exists preference_profiles_health_conditions_max;
alter table public.preference_profiles add constraint preference_profiles_health_conditions_max
  check (cardinality(health_conditions) <= 12);
