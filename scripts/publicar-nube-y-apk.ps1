# Script automático para:
# 1. Subir La Ceiba POS a tu GitHub
# 2. Compilar el .APK gratis en la nube (GitHub Actions)
# 3. Abrir el despliegue en 1 clic GRATIS en Render.com (sin tener el PC prendido)

$ErrorActionPreference = "Continue"
$gh = "C:\Program Files\GitHub CLI\gh.exe"
if (-not (Test-Path $gh)) { $gh = "gh" }

Write-Host "`n🌳 La Ceiba POS — Publicación Automática (APK + Servidor Gratis)`n" -ForegroundColor Green

# 1. Verificar sesión en GitHub (sin abortar si aún no ha iniciado sesión)
$authOut = & $gh auth status 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Host "[1/3] Iniciando sesión en GitHub..." -ForegroundColor Cyan
  Write-Host "      -> Presiona Enter cuando te muestre el código de 8 dígitos para abrir el navegador y autorizar." -ForegroundColor Yellow
  & $gh auth login --web --git-protocol https --hostname github.com
  if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ No se completó el inicio de sesión en GitHub." -ForegroundColor Red
    exit 1
  }
}

$ghUser = (& $gh api user --jq ".login").Trim()
if (-not $ghUser) {
  Write-Host "❌ No se pudo obtener tu usuario de GitHub." -ForegroundColor Red
  exit 1
}

$repoName = "la-ceiba-pos"
$repoFull = "$ghUser/$repoName"
$repoUrl = "https://github.com/$repoFull"

# 2. Crear repositorio y subir código (dispara automáticamente la compilación del APK)
Write-Host "`n[2/3] Subiendo proyecto a $repoUrl ..." -ForegroundColor Cyan
$hasOrigin = git remote 2>$null | Where-Object { $_ -eq "origin" }
if (-not $hasOrigin) {
  & $gh repo create $repoName --public --source=. --remote=origin --push
  if ($LASTEXITCODE -ne 0) {
    # Si el repo ya existía en GitHub, lo conectamos y subimos
    git remote add origin "$repoUrl.git" 2>$null
    git push -u origin main
  }
} else {
  git push -u origin main
}

if ($LASTEXITCODE -ne 0) {
  Write-Host "❌ Error subiendo a GitHub. Revisa tu conexión e intenta de nuevo." -ForegroundColor Red
  exit 1
}

# 3. Abrir compilación del APK en GitHub Actions y despliegue 1-clic en Render.com
$actionsUrl = "$repoUrl/actions"
$renderUrl = "https://render.com/deploy?repo=$repoUrl"

Write-Host "`n✅ ¡Proyecto subido con éxito a $repoUrl!" -ForegroundColor Green
Write-Host "`n📱 Compilación del APK (espera ~3 min y descarga 'La-Ceiba-POS-APK'):" -ForegroundColor Yellow
Write-Host "   $actionsUrl"
Write-Host "`n🌐 Servidor Gratis 24/7 en Render.com (solo toca 'Apply' / 'Deploy'):" -ForegroundColor Yellow
Write-Host "   $renderUrl`n"

Start-Process $actionsUrl
Start-Process $renderUrl
