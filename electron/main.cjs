const { app, BrowserWindow, ipcMain, dialog, protocol, net, Menu, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const DIST = path.join(__dirname, '..', 'dist');
// WASM (silnik STEP) wymaga 'wasm-unsafe-eval'; żadnego innego eval.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' data: blob:",
].join('; ');

// Własny protokół app:// – workery i WASM działają tu tak jak na serwerze HTTP.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function createWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  const small = area.width < 1560 || area.height < 960;
  const win = new BrowserWindow({
    width: Math.min(1500, area.width),
    height: Math.min(920, area.height),
    minWidth: 1000,
    minHeight: 640,
    backgroundColor: '#15181d',
    title: 'CraftForge',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  if (small) win.maximize();
  Menu.setApplicationMenu(null);
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });
  let dirty = false;
  ipcMain.removeAllListeners('set-dirty');
  ipcMain.on('set-dirty', (_e, v) => (dirty = !!v));
  win.on('close', (e) => {
    if (!dirty) return;
    const r = dialog.showMessageBoxSync(win, {
      type: 'warning',
      buttons: ['Anuluj', 'Zamknij bez zapisywania'],
      defaultId: 0,
      cancelId: 0,
      message: 'Projekt ma niezapisane zmiany.',
      detail: 'Zapisz go (Ctrl+S) albo zamknij bez zapisywania.',
    });
    if (r === 0) e.preventDefault();
  });
  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadURL('app://local/index.html');
}

const MODEL_FILTERS = [
  { name: 'Modele 3D', extensions: ['stl', 'obj', 'glb', 'gltf', 'step', 'stp', 'iges', 'igs'] },
  { name: 'Wszystkie pliki', extensions: ['*'] },
];
const PROJECT_FILTERS = [{ name: 'Projekt CraftForge', extensions: ['cforge'] }];

ipcMain.handle('open-models', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: MODEL_FILTERS });
  if (r.canceled) return [];
  return Promise.all(
    r.filePaths.map(async (p) => ({ name: path.basename(p), path: p, data: new Uint8Array(await fs.readFile(p)) })),
  );
});

ipcMain.handle('open-project', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: PROJECT_FILTERS });
  if (r.canceled) return null;
  const p = r.filePaths[0];
  return { name: path.basename(p), path: p, text: await fs.readFile(p, 'utf8') };
});

// Zapis: jeśli podano ścieżkę – nadpisuje, w przeciwnym razie pyta (Zapisz jako).
ipcMain.handle('save-file', async (e, { path: target, defaultName, filterName, extensions, data }) => {
  let p = target;
  if (!p) {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showSaveDialog(win, {
      defaultPath: defaultName,
      filters: [{ name: filterName, extensions }],
    });
    if (r.canceled || !r.filePath) return null;
    p = r.filePath;
  }
  await fs.writeFile(p, typeof data === 'string' ? data : Buffer.from(data));
  return { path: p, name: path.basename(p) };
});

app.whenReady().then(() => {
  protocol.handle('app', async (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname);
    const file = path.normalize(path.join(DIST, rel));
    if (!file.startsWith(DIST)) return new Response('Forbidden', { status: 403 });
    const res = await net.fetch(pathToFileURL(file).toString());
    if (!file.endsWith('.html')) return res;
    const headers = new Headers(res.headers);
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Content-Security-Policy', CSP);
    return new Response(res.body, { status: res.status, headers });
  });
  createWindow();
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
