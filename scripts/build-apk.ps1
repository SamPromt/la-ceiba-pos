# Script automático para compilar el .APK de La Ceiba POS y dejarlo listo para descarga desde el PC
$ErrorActionPreference = "Stop"

Write-Host "🌳 La Ceiba POS — Compilador de App Android (.APK)" -ForegroundColor Green

# 1. Compilar interfaz web
Write-Host "`n[1/4] Compilando interfaz web (Vite)..." -ForegroundColor Cyan
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Error compilando la interfaz web." }

# 2. Verificar/instalar Capacitor
if (-not (Test-Path "node_modules/@capacitor/android")) {
  Write-Host "`n[2/4] Instalando Capacitor Android..." -ForegroundColor Cyan
  npm.cmd install @capacitor/core @capacitor/cli @capacitor/android
}

if (-not (Test-Path "android")) {
  Write-Host "`nCreando proyecto Android..." -ForegroundColor Cyan
  npx.cmd cap add android
}

# 3. Sincronizar archivos web hacia Android
Write-Host "`n[3/4] Sincronizando con Capacitor..." -ForegroundColor Cyan
npx.cmd cap sync android
if ($LASTEXITCODE -ne 0) { throw "Error en cap sync android." }

# 4. Compilar APK con Gradle
Write-Host "`n[4/4] Compilando APK con Gradle (requiere JDK 17+ y Android SDK)..." -ForegroundColor Cyan
Push-Location android
try {
  .\gradlew.bat assembleDebug
  if ($LASTEXITCODE -ne 0) { throw "Error compilando APK con Gradle." }
} finally {
  Pop-Location
}

$apkSource = "android\app\build\outputs\apk\debug\app-debug.apk"
$apkTargetDir = "public\downloads"
$apkTarget = "$apkTargetDir\la-ceiba-pos.apk"

if (-not (Test-Path $apkTargetDir)) {
  New-Item -ItemType Directory -Path $apkTargetDir -Force | Out-Null
}

Copy-Item -Path $apkSource -Destination $apkTarget -Force
Write-Host "`n✅ ¡Listo! APK copiado en: $apkTarget" -ForegroundColor Green
Write-Host "Ahora abre 'Conectar Celular' en La Ceiba POS para descargarlo directo al celular." -ForegroundColor Yellow
