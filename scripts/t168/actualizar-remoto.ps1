# =============================================================================
# Actualizacion del Supabase remoto (proyecto ceskkktxflquezlbabul) con las migraciones
# del 2026-12-10/11: ajuste de calorias, Body Architect y SmartWardrobe.
# Procedimiento y contexto: docs/lifeos/t168-despliegue.md §8.
#
# Uso, desde una terminal PROPIA (no desde Claude), con Docker Desktop y la pila local en marcha:
#   powershell -ExecutionPolicy Bypass -File scripts\t168\actualizar-remoto.ps1
#
# Pasos: 1) respaldo completo fuera del repositorio; 2) lista de lo que se aplicaria (dry-run) y
# comprobacion de que son EXACTAMENTE las 3 migraciones esperadas; 3) confirmacion; 4) push;
# 5) verificacion de solo lectura. Se detiene ante cualquier error o diferencia.
# La contrasena se pide sin eco y solo vive en la memoria de este proceso.
# =============================================================================
param([string]$PoolerHost = 'aws-1-us-west-2.pooler.supabase.com')

$ErrorActionPreference = 'Continue'  # se decide por el codigo de salida; la CLI escribe su progreso en stderr
$Ref      = 'ceskkktxflquezlbabul'
$User     = "postgres.$Ref"
$Ctr      = 'supabase_db_casa'
$Expected = @('20261217000000', '20261218000000', '20261218000100')
$Repo     = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$OutDir   = Join-Path $env:USERPROFILE ("respaldos-casa\actualizacion-{0}" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))

function Stop-Update([string]$Message) {
  Write-Host ""
  Write-Host "DETENIDO: $Message" -ForegroundColor Red
  Write-Host "No se aplico ningun cambio despues de este punto. Resultados en: $OutDir"
  $env:PGPASSWORD = $null
  exit 1
}
function Step([string]$Text) { Write-Host ""; Write-Host "== $Text" -ForegroundColor Cyan }

Set-Location $Repo
New-Item -ItemType Directory -Force $OutDir | Out-Null

# --- 0. Comprobaciones previas ------------------------------------------------
Step "Comprobaciones previas"
if ($PoolerHost -notmatch '^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$') { Stop-Update "'$PoolerHost' no es un host de Session Pooler." }
& docker inspect -f '{{.State.Running}}' $Ctr *> $null
if ($LASTEXITCODE -ne 0) { Stop-Update "la base local no esta encendida: abre Docker Desktop y ejecuta 'npx supabase start'." }
foreach ($v in $Expected) {
  if (-not (Get-ChildItem "supabase\migrations\${v}_*.sql" -ErrorAction SilentlyContinue)) { Stop-Update "falta la migracion $v en supabase\migrations." }
}
Write-Host "Proyecto : $Ref"
Write-Host "Host     : $PoolerHost (puerto 5432, SSL)"
Write-Host "Usuario  : $User"
Write-Host "Respaldo : $OutDir"
if ((Read-Host "¿Es tu proyecto real de Supabase? (s/n)") -ne 's') { Stop-Update 'cancelado por ti.' }

$Secure = Read-Host "Contrasena de la base de datos de Supabase (no se muestra)" -AsSecureString
$Plain  = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure))
if ([string]::IsNullOrEmpty($Plain)) { Stop-Update 'no escribiste la contrasena.' }
$Url = "postgresql://${User}:$([uri]::EscapeDataString($Plain))@${PoolerHost}:5432/postgres?sslmode=require"
$env:PGPASSWORD = $Plain
$Plain = $null
$Conn = "host=$PoolerHost port=5432 dbname=postgres user=$User sslmode=require application_name=actualizacion-casa"

function Invoke-Sql([string]$Sql) {
  $out = $Sql | & docker exec -i -e PGPASSWORD $Ctr psql $Conn -X -At -v ON_ERROR_STOP=1 2>&1
  if ($LASTEXITCODE -ne 0) { Stop-Update "fallo la consulta: $out" }
  return $out
}

# --- 1. Respaldo ---------------------------------------------------------------
Step "1/5 Respaldo completo (puede tardar 1 o 2 minutos)"
Invoke-Sql "select 'conexion ok';" | Write-Host
& npx supabase db dump --remote="$Url" --role-only -f (Join-Path $OutDir 'roles.sql')
if ($LASTEXITCODE -ne 0) { Stop-Update 'fallo el respaldo de roles.' }
& npx supabase db dump --remote="$Url" -f (Join-Path $OutDir 'schema.sql')
if ($LASTEXITCODE -ne 0) { Stop-Update 'fallo el respaldo del esquema.' }
& npx supabase db dump --remote="$Url" --data-only --use-copy -x "storage.buckets_vectors" -x "storage.vectors_*" -x "storage.vector_indexes" -f (Join-Path $OutDir 'data.sql')
if ($LASTEXITCODE -ne 0) { Stop-Update 'fallo el respaldo de los datos.' }
foreach ($f in 'roles.sql', 'schema.sql', 'data.sql') {
  $p = Join-Path $OutDir $f
  if (-not (Test-Path $p) -or (Get-Item $p).Length -eq 0) { Stop-Update "el respaldo $f esta vacio." }
}
if (-not (Select-String -Path (Join-Path $OutDir 'data.sql') -Pattern 'COPY "auth"\."users"' -Quiet)) { Stop-Update 'el respaldo de datos no incluye las cuentas (auth.users).' }
$Before = Invoke-Sql "select 'cuentas=' || (select count(*) from public.accounts) || ' perfiles_cuerpo=' || (select count(*) from public.body_profiles) || ' con_peso=' || (select count(*) from public.body_profiles where weight_kg is not null);"
$Before | Out-File (Join-Path $OutDir 'antes.txt') -Encoding utf8
Write-Host "Respaldo listo. Estado antes: $Before" -ForegroundColor Green

# --- 2. Que se aplicaria --------------------------------------------------------
Step "2/5 Migraciones que se aplicarian (sin aplicar nada todavia)"
$Dry = & npx supabase db push --remote="$Url" --dry-run 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { $Dry | Write-Host; Stop-Update 'fallo la simulacion (dry-run).' }
$Dry | Out-File (Join-Path $OutDir 'dry-run.txt') -Encoding utf8
$Dry | Write-Host
$Found = @([regex]::Matches($Dry, '\b(\d{14})_') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
if (($Found -join ',') -ne (($Expected | Sort-Object) -join ',')) {
  Stop-Update "se esperaban exactamente $($Expected -join ', ') y la simulacion lista: $($Found -join ', ')."
}
Write-Host "Correcto: se aplicarian exactamente las 3 migraciones esperadas." -ForegroundColor Green

# --- 3. Confirmacion ----------------------------------------------------------
Step "3/5 Confirmacion"
Write-Host "Se agregaran: ajuste de calorias, historial de peso y meta (Body Architect) y guardarropa con fotos privadas."
Write-Host "No se borra ningun dato. El peso actual de cada persona pasa a ser su primer registro del historial."
if ((Read-Host "¿Aplicar los cambios en tu base real ahora? Escribe APLICAR para continuar") -cne 'APLICAR') { Stop-Update 'cancelado por ti (no se aplico nada).' }

# --- 4. Aplicar -----------------------------------------------------------------
Step "4/5 Aplicando"
$env:SUPABASE_YES = '1'
& npx supabase db push --remote="$Url" --yes 2>&1 | Tee-Object -FilePath (Join-Path $OutDir 'push.txt')
$PushCode = $LASTEXITCODE
$env:SUPABASE_YES = $null
if ($PushCode -ne 0) { Stop-Update 'fallo el push. Las migraciones anteriores al error quedan aplicadas; avisale a Claude con push.txt.' }

# --- 5. Verificacion (solo lectura) ----------------------------------------------
Step "5/5 Verificacion"
$Checks = @"
begin read only;
select 'historial_ok', count(*) = 3 from supabase_migrations.schema_migrations where version in ('20261217000000','20261218000000','20261218000100');
select 'kcal_adjust_ok', exists (select 1 from information_schema.columns where table_schema='public' and table_name='body_profiles' and column_name='kcal_adjust');
select 'meta_peso_ok', exists (select 1 from information_schema.columns where table_schema='public' and table_name='body_profiles' and column_name='goal_weight_kg');
select 'historial_peso_ok', to_regclass('public.body_measurements') is not null;
select 'primer_registro_ok', (select count(distinct subject_id) from public.body_measurements) = (select count(*) from public.body_profiles where weight_kg is not null);
select 'guardarropa_ok', to_regclass('public.wardrobe_items') is not null;
select 'bucket_privado_ok', exists (select 1 from storage.buckets where id='wardrobe' and public = false);
select 'rls_ok', bool_and(relrowsecurity) from pg_class where oid in ('public.body_measurements'::regclass, 'public.wardrobe_items'::regclass);
select 'cuentas_iguales', (select count(*) from public.accounts)::text || ' cuentas';
rollback;
"@
$Result = Invoke-Sql $Checks
$Result | Out-File (Join-Path $OutDir 'verificacion.txt') -Encoding utf8
$Result | Write-Host
$env:PGPASSWORD = $null
if ($Result -match '\|f$') { Stop-Update 'alguna verificacion salio en falso (f). Avisale a Claude con verificacion.txt.' }

Write-Host ""
Write-Host "LISTO: tu base real ya tiene los cambios. Estado antes: $Before" -ForegroundColor Green
Write-Host "Respaldo y resultados en: $OutDir"
