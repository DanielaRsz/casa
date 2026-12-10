# =============================================================================
# T168 · Preflight remoto de SOLO LECTURA contra el proyecto ceskkktxflquezlbabul.
# Procedimiento: docs/lifeos/t168-despliegue.md §4, paso 1.
#
# Uso, desde una terminal propia (no desde Claude), con Docker Desktop y la pila local en marcha:
#   powershell -ExecutionPolicy Bypass -File scripts\t168\preflight-remoto.ps1 -PoolerHost aws-N-<region>.pooler.supabase.com
#
# - Usa el psql del contenedor local supabase_db_casa (Windows no trae psql).
# - La contraseña la pide psql (-W) en la terminal, sin eco. No pasa por PowerShell, ni por
#   argumentos, variables de entorno, archivos o la salida; no se usa PGPASSWORD ni .pgpass.
# - Ejecuta, en este orden: scripts/t168/preflight-sesion.sql, que incluye
#   scripts/t168/preflight.sql. Ambos son solo lectura (ver sus encabezados).
# - Lo único que escribe es en local: /tmp/t168 del contenedor (se borra al final) y el
#   archivo de resultados, fuera del repositorio, en %USERPROFILE%\respaldos-casa\t168\.
# =============================================================================
param([Parameter(Mandatory = $true)][string]$PoolerHost)

$Ref     = 'ceskkktxflquezlbabul'
$User    = "postgres.$Ref"
$Ctr     = 'supabase_db_casa'
$Here    = Split-Path -Parent $MyInvocation.MyCommand.Path
$OutDir  = Join-Path $env:USERPROFILE 'respaldos-casa\t168'
$OutFile = Join-Path $OutDir ("preflight-remoto-{0}.txt" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))

function Stop-Preflight([string]$Message) { Write-Host "DETENIDO: $Message"; exit 1 }

function Invoke-Docker {
  # Ejecuta docker con los argumentos dados y se detiene si falla.
  & docker @args
  if ($LASTEXITCODE -ne 0) { Stop-Preflight "falló: docker $($args -join ' ')" }
}

# 1. Comprobaciones antes de conectar: Session Pooler (5432), usuario del proyecto, archivos.
if ($PoolerHost -notmatch '^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$') {
  Stop-Preflight "'$PoolerHost' no es un host de Session Pooler de Supabase (aws-N-<region>.pooler.supabase.com)."
}
foreach ($f in 'preflight-sesion.sql', 'preflight.sql') {
  if (-not (Test-Path (Join-Path $Here $f))) { Stop-Preflight "no existe scripts\t168\$f" }
}
& docker inspect -f '{{.State.Running}}' $Ctr | Out-Null
if ($LASTEXITCODE -ne 0) { Stop-Preflight "el contenedor $Ctr no existe; arranca la pila local (npx supabase start)." }

Write-Host "Proyecto  : $Ref"
Write-Host "Host      : $PoolerHost"
Write-Host "Puerto    : 5432 (Session Pooler), sslmode=require"
Write-Host "Usuario   : $User"
Write-Host "Resultado : $OutFile"
if ((Read-Host '¿Corresponden al proyecto ceskkktxflquezlbabul? (s/n)') -ne 's') { Stop-Preflight 'cancelado.' }

# 2. Copiar los SQL al /tmp del contenedor local.
Invoke-Docker exec $Ctr rm -rf /tmp/t168
Invoke-Docker exec $Ctr mkdir -p /tmp/t168
Invoke-Docker cp (Join-Path $Here 'preflight-sesion.sql') "${Ctr}:/tmp/t168/preflight-sesion.sql"
Invoke-Docker cp (Join-Path $Here 'preflight.sql') "${Ctr}:/tmp/t168/preflight.sql"

# 3. Conexión: sin contraseña en la cadena; -W la pide en la terminal; SSL obligatorio.
$Conn = "host=$PoolerHost port=5432 dbname=postgres user=$User sslmode=require application_name=t168-preflight"
& docker exec -it $Ctr psql $Conn -W -X -v ON_ERROR_STOP=1 -v "esperado_host=$PoolerHost" -f /tmp/t168/preflight-sesion.sql
$PsqlCode = $LASTEXITCODE

# 4. Traer el resultado fuera del repositorio y limpiar el contenedor.
New-Item -ItemType Directory -Force $OutDir | Out-Null
& docker cp "${Ctr}:/tmp/t168/preflight-remoto.txt" $OutFile | Out-Null
$Copied = ($LASTEXITCODE -eq 0)
& docker exec $Ctr rm -rf /tmp/t168 | Out-Null

if (-not $Copied) { Stop-Preflight "psql terminó con código $PsqlCode y no produjo resultado." }

# 5. Solo es válido si psql salió con 0, no hubo ABORTADO y está la marca final. Si no, el
#    archivo se renombra a *-INCOMPLETO.txt para que no se confunda con un preflight válido.
$Aborted  = Select-String -Path $OutFile -Pattern 'ABORTADO' -SimpleMatch -Quiet
$Complete = Select-String -Path $OutFile -Pattern '=== PREFLIGHT COMPLETO ===' -SimpleMatch -Quiet
if ($PsqlCode -ne 0 -or $Aborted -or -not $Complete) {
  $Bad = $OutFile -replace '\.txt$', '-INCOMPLETO.txt'
  Move-Item -LiteralPath $OutFile -Destination $Bad
  Stop-Preflight "preflight NO válido (psql=$PsqlCode, abortado=$Aborted, completo=$Complete). Ver $Bad"
}
Write-Host "Preflight terminado. Resultado: $OutFile"
