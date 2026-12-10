-- Integrantes del hogar: cada persona con sus datos (edad, altura, peso, complexión, actividad,
-- objetivo) y sus padecimientos. Con ellos se calculan las metas de calorías y macros y se
-- reparten las porciones del menú. household_size y health_conditions siguen guardándose
-- (número de integrantes y unión de sus padecimientos) para no romper lo existente.
alter table public.preference_profiles
  add column if not exists household_members jsonb not null default '[]';

alter table public.preference_profiles drop constraint if exists preference_profiles_household_members_array;
alter table public.preference_profiles add constraint preference_profiles_household_members_array
  check (jsonb_typeof(household_members) = 'array' and jsonb_array_length(household_members) <= 8);

-- Recomendaciones de la receta (consejos de cocina y de salud). NULL hasta que se generan.
alter table public.menu_dishes add column if not exists recipe_tips jsonb;

alter table public.menu_dishes drop constraint if exists menu_dishes_recipe_tips_array;
alter table public.menu_dishes add constraint menu_dishes_recipe_tips_array
  check (recipe_tips is null or jsonb_typeof(recipe_tips) = 'array');
