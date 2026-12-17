# 🌳 La Ceiba POS — Sistema Punto de Venta 100% Offline

Sistema POS modular, ligero y **100% offline** diseñado para tiendas de barrio en Colombia, con interfaz *glassmorphism* orgánica en tonos verde esmeralda, base de datos local **SQLite**, asistente de voz e IA local **Carla**, libreta digital de **Fiados**, alertas inteligentes de reposición y sincronización en tiempo real **PC ↔ Celular** por Wi-Fi local.

---

## 📁 Estructura del Monolito Modular

```text
06_Seiva/
├── server/
│   └── index.ts                      # Servidor HTTP + WebSocket local (Wi-Fi) + API REST + QR + APK
├── electron/
│   └── main.cjs                      # Empaquetado nativo para Windows (.exe)
├── capacitor.config.ts               # Configuración para compilar Android (.apk)
├── public/
│   ├── ceiba-icon.svg                # Logo SVG oficial de La Ceiba
│   ├── manifest.webmanifest          # Soporte PWA instalable en celular
│   └── downloads/                    # Coloca aquí la-ceiba-pos.apk para descarga directa por QR
└── src/
    ├── core/
    │   ├── database/
    │   │   ├── connection.ts         # Conexión SQLite nativa (node:sqlite) + motor de alertas
    │   │   ├── migrations/001_initial.sql
    │   │   └── seed.ts               # Métodos de pago colombianos + catálogo inicial
    │   ├── api/
    │   │   ├── apiClient.ts          # Cliente HTTP (compatible PC y APK móvil)
    │   │   └── useSync.ts            # Sincronización en tiempo real por WebSocket
    │   └── types/index.ts
    ├── components/
    │   ├── CeibaLogo.tsx
    │   ├── Layout.tsx
    │   ├── BarcodeScannerModal.tsx   # Escáner de cámara móvil (html5-qrcode)
    │   └── QuickNewProductModal.tsx  # Modal rápido "¿Qué precio quieres colocarle?"
    └── modules/
        ├── pos/PosView.tsx           # Punto de venta, vueltas y pagos colombianos
        ├── inventory/InventoryView.tsx # Inventario + alertas inteligentes + Lista WhatsApp
        ├── ai-carla/
        │   ├── carlaNlp.ts           # Motor NLP local offline + coincidencia difusa
        │   └── CarlaAssistant.tsx    # Botón flotante + voz (Web Speech API) y texto
        ├── expenses/ExpensesView.tsx # Control de gastos por método de pago
        ├── fiados/FiadosView.tsx     # Modo Tienda de Barrio (Libreta + recordatorio WhatsApp)
        ├── reports/ReportsView.tsx   # Cierre de caja diario + respaldo SQLite
        └── sync-mobile/SyncMobileView.tsx # Vinculación QR + descarga APK
```

---

## 🚀 1. Ejecutar en Desarrollo (Windows)

Requisitos: **Node.js 22.5+ / 24+** (usa `node:sqlite` nativo, sin compilar C++).

```powershell
# Instalar dependencias
npm.cmd install

# Iniciar servidor local SQLite (puerto 3001) + interfaz React (puerto 5173)
npm.cmd run dev
```

Abre en tu navegador: **http://localhost:5173**

Para modo producción (un solo puerto `3001` sirviendo todo):
```powershell
npm.cmd run build
npm.cmd start
```

---

## 🖥️ 2. Empaquetar como Ejecutable de Windows (`.exe`)

1. Instala las dependencias de Electron para empaquetado:
   ```powershell
   npm.cmd install -D electron electron-builder wait-on
   ```
2. Genera el instalador `.exe` en `dist/`:
   ```powershell
   npm.cmd run electron:build
   ```
El instalador quedará en la carpeta `release/` o `dist/` listo para instalar en cualquier PC Windows (incluso hardware básico). La base de datos SQLite se guarda automáticamente en `%APPDATA%/La Ceiba POS/data/la-ceiba.sqlite`.

---

## 🌐 3. Acceso Remoto en Tiempo Real (Fuera del Negocio — Para Mamá)

Aunque **La Ceiba POS** funciona 100% offline dentro del negocio, puedes activar el **Acceso Remoto Seguro** en 1 clic para que tu mamá vea y gestione la tienda en tiempo real desde su celular **aunque esté lejos de la tienda (con datos móviles o Wi-Fi de casa)**:

1. En el PC de la tienda, entra a la pestaña **Conectar Celular**.
2. Configura tu **PIN de Seguridad Remota** (por defecto `2026`, puedes cambiarlo a 4–6 dígitos).
3. Toca **"Activar Acceso Remoto"** (inicia un túnel HTTPS cifrado de Cloudflare sin abrir puertos ni pagar servidores).
4. Toca **"Enviar acceso a Mamá por WhatsApp"** (o escanea el **QR Remoto**).
5. Cuando tu mamá abra el enlace en su celular:
   - Se conecta automáticamente sin escribir IPs ni claves.
   - Puede tocar **"Instalar App en este Celular"** para que le quede el icono en su pantalla (igual que un APK, con cámara escáner y pantalla completa).
   - Recibe notificaciones **en vivo** cada vez que se registra una venta o un gasto en el negocio.

---

## 📱 4. Compilar la App Móvil Android (`.apk`) Automáticamente

Si además deseas instalar el archivo `.apk` nativo de Android (requiere JDK 17+ y Android SDK):

```powershell
.\scripts\build-apk.ps1
```

El script compila la app, genera el `.apk` con Capacitor y lo copia automáticamente en `public/downloads/la-ceiba-pos.apk`. Desde ese momento, el botón **"Descargar La-Ceiba-POS.apk"** en **Conectar Celular** lo entrega directamente al celular sin usar Play Store.

---

## 🤖 Comandos de Voz / Texto para Carla (100% Offline)

- *"Carla, anota dos gaseosas Coca-Cola a la venta"*
- *"Carla, vende un pan y un jugo por Nequi"*
- *"Carla, registra un gasto de 15.000 en bolsas"*
- *"Carla, ¿qué productos están por agotarse?"*
- *"Carla, ¿cuánto hemos vendido hoy en Nequi?"*
