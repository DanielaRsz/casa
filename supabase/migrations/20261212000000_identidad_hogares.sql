-- =============================================================================
-- LIFE OS — Fase 2: identidad y estructura multiusuario
-- Diseño y decisiones: docs/lifeos/fase-2-identidad.md
--
-- Modelo (ADR-0001 rev. 2, tal como lo registró el responsable el 2026-12-09):
--   auth.users → accounts → personal_subjects(kind='account')
--   households 1─N household_users (owner | member) ── cuentas en el hogar
--   households 1─N people: presencia de una persona en un hogar
--     · people(kind='account')   → su cuenta (user_id), UNIQUE(household_id, user_id)
--     · people(kind='dependent') → su propio personal_subjects(kind='dependent'), 1:1
--   subject_guardians: tutela entre sujetos personales (tutor con cuenta → sujeto)
--
-- Fuera de esta fase: datos personales (Fase 3), household_id en las tablas domésticas y
-- políticas multiusuario (Fase 4), compartir hogares (Fase 5). Las tablas existentes no cambian.
--
-- RLS (constitución III): RLS activo, solo lectura de lo propio para `authenticated`, sin
-- escritura directa y sin acceso para `anon`. El superadministrador y el `owner` del hogar NO
-- obtienen lectura de sujetos ni personas ajenas (D3).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tipos
-- ---------------------------------------------------------------------------
create type public.identity_kind  as enum ('account', 'dependent');
create type public.household_role as enum ('owner', 'member');

-- ---------------------------------------------------------------------------
-- 2. Tablas
-- ---------------------------------------------------------------------------
create table public.households (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

-- Identidad propietaria de los datos personales, independiente de cualquier hogar.
-- Los datos personales de la Fase 3 referenciarán solo personal_subjects.id.
create table public.personal_subjects (
  id         uuid primary key default gen_random_uuid(),
  kind       public.identity_kind not null,
  account_id uuid unique references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint personal_subjects_account_kind check ((kind = 'account') = (account_id is not null))
);

-- Cuentas que pertenecen a un hogar y su rol en él.
create table public.household_users (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id      uuid not null references public.accounts (id) on delete cascade,
  role         public.household_role not null,
  created_at   timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_users_user_idx on public.household_users (user_id);

-- Presencia de una persona dentro de un hogar.
create table public.people (
  id                  uuid primary key default gen_random_uuid(),
  household_id        uuid not null references public.households (id) on delete cascade,
  kind                public.identity_kind not null,
  user_id             uuid,
  personal_subject_id uuid unique references public.personal_subjects (id) on delete cascade,
  created_at          timestamptz not null default now(),
  unique (household_id, user_id),
  -- Una persona con cuenta solo existe en un hogar al que su cuenta pertenece.
  foreign key (household_id, user_id)
    references public.household_users (household_id, user_id) on delete cascade,
  -- Las cuentas resuelven su sujeto mediante accounts; los dependientes, con su sujeto 1:1.
  constraint people_kind_links check (
    (kind = 'account'   and user_id is not null and personal_subject_id is null) or
    (kind = 'dependent' and user_id is null     and personal_subject_id is not null)
  )
);
create index people_user_idx on public.people (user_id);

-- Tutela: un sujeto con cuenta es tutor de otro sujeto personal.
create table public.subject_guardians (
  subject_id          uuid not null references public.personal_subjects (id) on delete cascade,
  guardian_subject_id uuid not null references public.personal_subjects (id) on delete cascade,
  created_at          timestamptz not null default now(),
  primary key (subject_id, guardian_subject_id),
  constraint subject_guardians_not_self check (subject_id <> guardian_subject_id)
);
create index subject_guardians_guardian_idx on public.subject_guardians (guardian_subject_id);

-- ---------------------------------------------------------------------------
-- 3. Invariantes entre tablas
-- ---------------------------------------------------------------------------

-- people(kind='dependent') solo apunta a un sujeto de tipo 'dependent'.
create or replace function public.people_check_subject_kind()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.personal_subject_id is not null and not exists (
    select 1 from public.personal_subjects
    where id = new.personal_subject_id and kind = 'dependent'
  ) then
    raise exception 'PERSONA_SUJETO_INVALIDO';
  end if;
  return new;
end $$;
create trigger people_check_subject_kind before insert or update on public.people
  for each row execute function public.people_check_subject_kind();

-- El tutor es un sujeto con cuenta, y al crear la relación tutor y representado coinciden en
-- al menos un hogar. Solo se registra la relación: los permisos que otorgue son de la Fase 4.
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
    select 1
    from public.household_users hu
    join public.people p on p.household_id = hu.household_id
    left join public.personal_subjects s on s.id = new.subject_id
    where hu.user_id = v_guardian_account
      and (p.personal_subject_id = new.subject_id or p.user_id = s.account_id)
  ) then
    raise exception 'TUTELA_FUERA_DEL_HOGAR';
  end if;
  return new;
end $$;
revoke execute on function public.subject_guardians_check() from public, anon, authenticated;
create trigger subject_guardians_check before insert or update on public.subject_guardians
  for each row execute function public.subject_guardians_check();

-- FR-002: si un hogar se queda sin cuentas, se elimina (hoy, cada hogar tiene una sola cuenta).
create or replace function public.households_drop_if_empty()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.households h
  where h.id = old.household_id
    and not exists (select 1 from public.household_users hu where hu.household_id = h.id);
  return null;
end $$;
revoke execute on function public.households_drop_if_empty() from public, anon, authenticated;
create trigger household_users_drop_empty_household after delete on public.household_users
  for each row execute function public.households_drop_if_empty();

-- ---------------------------------------------------------------------------
-- 4. Identidad de cada cuenta: sujeto personal, hogar propio (owner) y su persona en él
-- ---------------------------------------------------------------------------
create or replace function public.provision_account_identity(p_account_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_household uuid;
begin
  insert into public.personal_subjects (kind, account_id)
  values ('account', p_account_id)
  on conflict (account_id) do nothing;

  if not exists (select 1 from public.household_users where user_id = p_account_id) then
    insert into public.households default values returning id into v_household;
    insert into public.household_users (household_id, user_id, role)
    values (v_household, p_account_id, 'owner');
    insert into public.people (household_id, kind, user_id)
    values (v_household, 'account', p_account_id);
  end if;
end $$;
revoke execute on function public.provision_account_identity(uuid) from public, anon, authenticated;

-- El alta de usuario sigue creando accounts y preference_profiles, y ahora también su identidad.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.accounts (id, email) values (new.id, new.email);
  insert into public.preference_profiles (user_id) values (new.id);
  perform public.provision_account_identity(new.id);
  return new;
end $$;

-- Cuentas que ya existían (idempotente).
do $$
declare
  v_id uuid;
begin
  for v_id in select id from public.accounts loop
    perform public.provision_account_identity(v_id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Row Level Security: solo lectura de lo propio; escritura solo desde el servidor
-- ---------------------------------------------------------------------------
alter table public.households        enable row level security;
alter table public.household_users   enable row level security;
alter table public.people            enable row level security;
alter table public.personal_subjects enable row level security;
alter table public.subject_guardians enable row level security;

revoke all on table
  public.households, public.household_users, public.people,
  public.personal_subjects, public.subject_guardians
from anon, authenticated;
grant select on table
  public.households, public.household_users, public.people,
  public.personal_subjects, public.subject_guardians
to authenticated;

create policy "household_users: leer propias" on public.household_users
  for select to authenticated using (user_id = (select auth.uid()));

create policy "households: leer los propios" on public.households
  for select to authenticated using (
    exists (select 1 from public.household_users hu
            where hu.household_id = households.id and hu.user_id = (select auth.uid())));

create policy "people: leer la propia" on public.people
  for select to authenticated using (user_id = (select auth.uid()));

create policy "personal_subjects: leer el propio" on public.personal_subjects
  for select to authenticated using (account_id = (select auth.uid()));

-- El tutor y el representado (si tiene cuenta) ven la relación; nadie más.
create policy "subject_guardians: leer las propias" on public.subject_guardians
  for select to authenticated using (
    exists (select 1 from public.personal_subjects s
            where s.account_id = (select auth.uid())
              and s.id in (subject_id, guardian_subject_id)));
