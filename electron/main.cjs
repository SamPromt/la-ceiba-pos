const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const { spawn } = require('node:child_process');

let serverProcess = null;

function startLocalServer() {
  const isDev = !app.isPackaged;
  if (isDev) return; // In dev mode, concurrently starts the server

  const dataDir = path.join(app.getPath('userData'), 'data');
  serverProcess = spawn(process.execPath, [path.join(__dirname, '../server/index.ts')], {
    env: { ...process.env, CEIBA_DATA_DIR: dataDir, PORT: '3001' },
    stdio: 'inherit',
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'La Ceiba POS — Tienda Inteligente Offline',
    backgroundColor: '#ecfdf5',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const url = app.isPackaged ? 'http://localhost:3001' : 'http://localhost:5173';
  win.loadURL(url);
}

app.whenReady().then(() => {
  startLocalServer();
  setTimeout(createWindow, app.isPackaged ? 1200 : 100);
});

app.on('window-all-closed', () => {
  if (serverProcess) serverProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});
