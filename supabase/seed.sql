-- =============================================================================
-- Seed SOLO PARA DESARROLLO LOCAL (`npx supabase db reset`). Nunca se ejecuta en la nube.
-- Crea 3 usuarios con la contraseña `Prueba123!`:
--   admin@casa.test  → superadministrador
--   ana@casa.test    → usuaria normal
--   beto@casa.test   → usuario normal
-- El trigger `on_auth_user_created` crea sus filas en `accounts` y `preference_profiles`, y su
-- identidad (LIFE OS Fase 2): sujeto personal, hogar propio como `owner` y su persona en él.
-- =============================================================================

do $$
declare
  v_email text;
  v_id    uuid;
begin
  foreach v_email in array array['admin@casa.test', 'ana@casa.test', 'beto@casa.test'] loop
    v_id := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
      extensions.crypt('Prueba123!', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(),
      '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v_id, v_id::text,
      jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
      'email', now(), now(), now()
    );
  end loop;
end $$;

-- Usuarios del seed: sin cambio obligatorio de contraseña, para poder entrar directo.
update public.accounts set must_change_password = false
 where email in ('admin@casa.test', 'ana@casa.test', 'beto@casa.test');

update public.accounts set role = 'superadmin'
 where email = 'admin@casa.test';
