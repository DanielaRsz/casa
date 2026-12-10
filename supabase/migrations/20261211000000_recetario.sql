-- Recetario ampliado: recetas manuales, de los menús de ejemplo y sugeridas por la IA, con su
-- nutrición por porción, recomendaciones y la comida del día a la que pertenecen.
alter table public.saved_recipes add column if not exists nutrition jsonb;
alter table public.saved_recipes add column if not exists tips jsonb;
alter table public.saved_recipes add column if not exists meal public.meal_type;
alter table public.saved_recipes add column if not exists origin text not null default 'menu';

alter table public.saved_recipes drop constraint if exists saved_recipes_nutrition_object;
alter table public.saved_recipes add constraint saved_recipes_nutrition_object
  check (nutrition is null or jsonb_typeof(nutrition) = 'object');

alter table public.saved_recipes drop constraint if exists saved_recipes_tips_array;
alter table public.saved_recipes add constraint saved_recipes_tips_array
  check (tips is null or jsonb_typeof(tips) = 'array');

alter table public.saved_recipes drop constraint if exists saved_recipes_origin_valid;
alter table public.saved_recipes add constraint saved_recipes_origin_valid
  check (origin in ('menu', 'manual', 'ejemplo', 'ia'));
