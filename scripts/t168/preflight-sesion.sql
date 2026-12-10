-- =============================================================================
-- T168 · Sesión de diagnóstico remoto (SOLO LECTURA). La lanza scripts/t168/preflight-remoto.ps1.
--
-- Orden: 1) sesión en solo lectura y comprobación; 2) identidad de la conexión; 3) historial de
-- migraciones en una transacción READ ONLY con ROLLBACK; 4) preflight.sql, que abre su propia
-- transacción READ ONLY y termina en ROLLBACK. No contiene ninguna instrucción de escritura.
-- Toda la salida va a /tmp/t168/preflight-remoto.txt (lo recoge preflight-remoto.ps1).
-- Solo si todo termina sin error, la última línea es '=== PREFLIGHT COMPLETO ==='. Con un
-- error, ON_ERROR_STOP corta psql (código 3) y esa marca no aparece; con una comprobación
-- fallida aparece 'ABORTADO'. En ambos casos el PowerShell marca el archivo como INCOMPLETO.
-- =============================================================================
\set ON_ERROR_STOP 1
\set HISTFILE /dev/null
\pset pager off
\o /tmp/t168/preflight-remoto.txt

-- 1. Solo lectura desde el inicio de la sesión; si no queda activa, se aborta sin consultar nada.
set session characteristics as transaction read only;
select current_setting('default_transaction_read_only') = 'on' as solo_lectura \gset
\if :solo_lectura
\else
  \qecho 'ABORTADO: la sesión no quedó en solo lectura'
  \quit
\endif

-- 2. Identidad de la conexión.
--    Cliente: psql se autenticó como postgres.ceskkktxflquezlbabul en el host y puerto pedidos.
--    Servidor: la sesión es del rol postgres, es decir, el pooler resolvió el inquilino por la
--    referencia del usuario y aceptó la contraseña de ese proyecto (con otra referencia o
--    región, el pooler rechaza la conexión antes de ejecutar nada).
\qecho '=== conexion ==='
\qecho 'host:' :HOST ' puerto:' :PORT ' usuario cliente:' :USER
select :'USER' = 'postgres.ceskkktxflquezlbabul' and :'HOST' = :'esperado_host' and :'PORT' = '5432'
       and session_user = 'postgres'
       as conexion_es_del_proyecto \gset
\if :conexion_es_del_proyecto
\else
  \qecho 'ABORTADO: host, puerto o usuario no corresponden a ceskkktxflquezlbabul'
  \quit
\endif
select session_user, current_user, current_database(),
       current_setting('default_transaction_read_only') as default_transaction_read_only,
       current_setting('server_version') as server_version;

-- 3. Historial de migraciones: transacción de solo lectura que termina en ROLLBACK.
\qecho '=== historial ==='
begin;
set transaction read only;
select current_setting('transaction_read_only') as transaction_read_only;
select nspname as esquema from pg_namespace where nspname like 'supabase_migrations%';
select to_regclass('supabase_migrations.schema_migrations') is not null as hay_historial \gset
\if :hay_historial
  select version, name from supabase_migrations.schema_migrations order by version;
\else
  \qecho '(no existe supabase_migrations.schema_migrations)'
\endif
rollback;

-- 4. Preflight: su propia transacción de solo lectura que termina en ROLLBACK.
\qecho '=== preflight ==='
\i /tmp/t168/preflight.sql

\qecho '=== PREFLIGHT COMPLETO ==='
\o
\echo 'Listo.'
