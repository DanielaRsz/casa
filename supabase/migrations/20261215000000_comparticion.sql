-- =============================================================================
-- LIFE OS — Fase 5: compartición de hogares
-- Diseño y decisiones: docs/lifeos/fase-5-comparticion.md
--
--   1. Siempre hay al menos un owner (decisión del 2026-12-09): un hogar con cuentas nunca se queda
--      sin owner. El último owner no puede salir ni ser eliminado mientras queden otras cuentas;
--      antes debe transferir la propiedad. Un hogar con una sola cuenta se elimina con ella
--      (Fase 4), pero esa cuenta no puede «salir» de él.
--   2. Transferencia de propiedad: explícita, solo la hace el owner actual, en una transacción.
--      No toca datos domésticos ni da acceso a datos personales (D3).
--   3. Invitaciones por correo: el owner invita; la cuenta con ese correo acepta o rechaza.
--   4. Membresías: lista del hogar, salir, quitar a un member.
--   5. Hogar activo: la cuenta elige con qué hogar trabaja (accounts.active_household_id).
--
-- Sin escritura directa para authenticated: todo cambio pasa por RPC security definer.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Siempre al menos un owner
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from public.household_users hu
    group by hu.household_id
    having count(*) filter (where hu.role = 'owner') = 0
  ) then
    raise exception 'Hay hogares con cuentas y sin owner: hay que asignarles uno antes de migrar.';
  end if;
end $$;

-- Diferido: se comprueba al final de la transacción, así una transferencia puede cambiar los dos
-- roles en cualquier orden, y eliminar el hogar completo (cascada) sigue funcionando.
create or replace function public.household_users_keep_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.households where id = old.household_id)
     and exists (select 1 from public.household_users where household_id = old.household_id)
     and not exists (select 1 from public.household_users
                     where household_id = old.household_id and role = 'owner') then
    raise exception 'ULTIMO_OWNER';
  end if;
  return null;
end $$;
revoke execute on function public.household_users_keep_owner() from public, anon, authenticated;
create constraint trigger household_users_keep_owner
  after delete or update of role on public.household_users
  deferrable initially deferred
  for each row execute function public.household_users_keep_owner();

-- ---------------------------------------------------------------------------
-- 2. Ayudas
-- ---------------------------------------------------------------------------
create or replace function public.is_household_owner(p_household_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_users
                 where household_id = p_household_id and user_id = (select auth.uid()) and role = 'owner');
$$;

-- Correo de la cuenta con sesión, normalizado (las invitaciones se dirigen a un correo).
create or replace function public.current_account_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(btrim(email)) from public.accounts where id = (select auth.uid());
$$;
revoke execute on function public.is_household_owner(uuid), public.current_account_email() from public, anon;
grant execute on function public.is_household_owner(uuid), public.current_account_email() to authenticated;

-- Si la cuenta se quedó sin ningún hogar, le da uno propio como owner (mismo criterio que el alta).
create or replace function public.ensure_account_household(p_account_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.household_users where user_id = p_account_id) then
    perform public.provision_account_identity(p_account_id);
  end if;
end $$;
revoke execute on function public.ensure_account_household(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Hogar activo
-- ---------------------------------------------------------------------------
-- La FK compuesta garantiza que el hogar activo es uno al que la cuenta pertenece; al salir de él
-- queda NULL y se vuelve al criterio por omisión.
alter table public.accounts add column active_household_id uuid;
alter table public.accounts add constraint accounts_active_household_fkey
  foreign key (active_household_id, id) references public.household_users (household_id, user_id)
  on delete set null (active_household_id);

-- El elegido o, si no hay, el suyo como owner o el primero al que se unió (criterio de la Fase 4).
create or replace function public.current_household_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select a.active_household_id from public.accounts a where a.id = (select auth.uid())),
    (select household_id from public.household_users
     where user_id = (select auth.uid())
     order by (role = 'owner') desc, created_at, household_id
     limit 1));
$$;

create or replace function public.set_active_household(p_household_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_household_member(p_household_id) then
    raise exception 'HOGAR_AJENO';
  end if;
  update public.accounts set active_household_id = p_household_id where id = (select auth.uid());
end $$;

-- Hogares de la cuenta con sesión. Los hogares no tienen nombre (Fase 2, M7): se identifican por
-- los correos de sus owners.
create or replace function public.my_households()
returns table (household_id uuid, role public.household_role, is_active boolean,
               account_count integer, owner_emails text[], joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select hu.household_id, hu.role, hu.household_id = public.current_household_id(),
         (select count(*)::int from public.household_users o where o.household_id = hu.household_id),
         array(select a.email from public.household_users o join public.accounts a on a.id = o.user_id
               where o.household_id = hu.household_id and o.role = 'owner' order by o.created_at, a.email),
         hu.created_at
  from public.household_users hu
  where hu.user_id = (select auth.uid())
  order by hu.created_at, hu.household_id;
$$;

-- ---------------------------------------------------------------------------
-- 4. Membresías
-- ---------------------------------------------------------------------------
-- Cuentas del hogar (correo y rol). Solo para quien pertenece a él. No incluye datos personales:
-- el nombre de cada persona es del sujeto (Fase 3) y sigue sin verse.
create or replace function public.list_household_accounts(p_household_id uuid)
returns table (user_id uuid, email text, role public.household_role, joined_at timestamptz, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_household_member(p_household_id) then
    raise exception 'HOGAR_AJENO';
  end if;
  return query
    select hu.user_id, a.email, hu.role, hu.created_at, hu.user_id = (select auth.uid())
    from public.household_users hu join public.accounts a on a.id = hu.user_id
    where hu.household_id = p_household_id
    order by (hu.role = 'owner') desc, hu.created_at, a.email;
end $$;

-- Transferencia de propiedad: el owner que llama pasa a member y la cuenta elegida, a owner.
create or replace function public.transfer_household_ownership(p_household_id uuid, p_new_owner uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
begin
  -- Serializa los cambios de membresía del hogar.
  perform 1 from public.household_users where household_id = p_household_id for update;
  if not exists (select 1 from public.household_users
                 where household_id = p_household_id and user_id = v_me and role = 'owner') then
    raise exception 'NO_ES_OWNER';
  end if;
  if p_new_owner is null or p_new_owner = v_me or not exists (
    select 1 from public.household_users where household_id = p_household_id and user_id = p_new_owner
  ) then
    raise exception 'MIEMBRO_NO_ENCONTRADO';
  end if;
  update public.household_users set role = 'owner' where household_id = p_household_id and user_id = p_new_owner;
  update public.household_users set role = 'member' where household_id = p_household_id and user_id = v_me;
end $$;

-- Salir de un hogar. El último owner no puede (debe transferir antes); tampoco la única cuenta
-- del hogar, que es su owner. Si la cuenta se queda sin hogares, recibe uno propio.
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
  delete from public.household_users where household_id = p_household_id and user_id = v_me;
  perform public.ensure_account_household(v_me);
end $$;

-- El owner quita a un member (para irse él mismo, leave_household). Los owners no se quitan.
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
  delete from public.household_users where household_id = p_household_id and user_id = p_user_id;
  perform public.ensure_account_household(p_user_id);
end $$;

-- ---------------------------------------------------------------------------
-- 5. Invitaciones
-- ---------------------------------------------------------------------------
-- Solo invitaciones pendientes: aceptar, rechazar o cancelar las elimina. Se dirigen a un correo
-- (puede no tener cuenta todavía: las altas las hace el superadministrador) y solo la cuenta con
-- ese correo las acepta. Invitar no revela si el correo tiene cuenta.
create table public.household_invitations (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  email        text not null,
  invited_by   uuid references public.accounts (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (household_id, email),
  constraint household_invitations_email check (
    email = lower(btrim(email)) and length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);
create index household_invitations_email_idx on public.household_invitations (email);

alter table public.household_invitations enable row level security;
revoke all on table public.household_invitations from anon, authenticated;
grant select on table public.household_invitations to authenticated;

create policy "household_invitations: owner del hogar lee" on public.household_invitations
  for select to authenticated using ((select public.is_household_owner(household_id)));
create policy "household_invitations: invitado lee" on public.household_invitations
  for select to authenticated using (email = (select public.current_account_email()));

create or replace function public.invite_to_household(p_household_id uuid, p_email text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id    uuid;
begin
  if not public.is_household_owner(p_household_id) then
    raise exception 'NO_ES_OWNER';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(v_email) > 254 then
    raise exception 'CORREO_INVALIDO';
  end if;
  if exists (select 1 from public.household_users hu join public.accounts a on a.id = hu.user_id
             where hu.household_id = p_household_id and lower(btrim(a.email)) = v_email) then
    raise exception 'YA_ES_MIEMBRO';
  end if;
  insert into public.household_invitations (household_id, email, invited_by)
  values (p_household_id, v_email, (select auth.uid()))
  on conflict (household_id, email) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.household_invitations where household_id = p_household_id and email = v_email;
  end if;
  return v_id;
end $$;

create or replace function public.cancel_household_invitation(p_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.household_invitations i
  where i.id = p_invitation_id and public.is_household_owner(i.household_id);
  if not found then
    raise exception 'INVITACION_NO_ENCONTRADA';
  end if;
end $$;

-- Invitaciones dirigidas a la cuenta con sesión, con el correo de quien invitó.
create or replace function public.my_household_invitations()
returns table (id uuid, household_id uuid, invited_by_email text, owner_emails text[], created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.household_id, a.email,
         array(select oa.email from public.household_users o join public.accounts oa on oa.id = o.user_id
               where o.household_id = i.household_id and o.role = 'owner' order by o.created_at, oa.email),
         i.created_at
  from public.household_invitations i
  left join public.accounts a on a.id = i.invited_by
  where i.email = public.current_account_email()
  order by i.created_at;
$$;

-- Aceptar: la cuenta entra como member (la base crea su persona) y ese hogar pasa a ser el activo.
create or replace function public.accept_household_invitation(p_invitation_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me        uuid := (select auth.uid());
  v_household uuid;
begin
  select household_id into v_household from public.household_invitations
  where id = p_invitation_id and email = public.current_account_email()
  for update;
  if v_household is null then
    raise exception 'INVITACION_NO_ENCONTRADA';
  end if;
  insert into public.household_users (household_id, user_id, role)
  values (v_household, v_me, 'member')
  on conflict (household_id, user_id) do nothing;
  delete from public.household_invitations where id = p_invitation_id;
  update public.accounts set active_household_id = v_household where id = v_me;
  return v_household;
end $$;

create or replace function public.decline_household_invitation(p_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.household_invitations
  where id = p_invitation_id and email = public.current_account_email();
  if not found then
    raise exception 'INVITACION_NO_ENCONTRADA';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Permisos de las RPC
-- ---------------------------------------------------------------------------
revoke execute on function
  public.set_active_household(uuid), public.my_households(), public.list_household_accounts(uuid),
  public.transfer_household_ownership(uuid, uuid), public.leave_household(uuid),
  public.remove_household_member(uuid, uuid), public.invite_to_household(uuid, text),
  public.cancel_household_invitation(uuid), public.my_household_invitations(),
  public.accept_household_invitation(uuid), public.decline_household_invitation(uuid)
from public, anon;
grant execute on function
  public.set_active_household(uuid), public.my_households(), public.list_household_accounts(uuid),
  public.transfer_household_ownership(uuid, uuid), public.leave_household(uuid),
  public.remove_household_member(uuid, uuid), public.invite_to_household(uuid, text),
  public.cancel_household_invitation(uuid), public.my_household_invitations(),
  public.accept_household_invitation(uuid), public.decline_household_invitation(uuid)
to authenticated;
