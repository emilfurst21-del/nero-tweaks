const { app, BrowserWindow, ipcMain, shell, screen, globalShortcut } = require('electron');
const cp = require('child_process'), fs = require('fs/promises'), os = require('os'), path = require('path');
const { edition } = require('./package.json');

const inHome = p => p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : path.isAbsolute(p) ? p : path.join(os.homedir(), p);
const openLink = url => { if (url.startsWith('https://')) shell.openExternal(url); };
const procs = new Map;
let win;

function create() {
  win = new BrowserWindow({
    width: 1280, height: 840, minWidth: 380, minHeight: 560,
    backgroundColor: '#000000', icon: path.join(__dirname, 'app', 'logo.png'), title: 'Nero tweaks', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
      additionalArguments: ['--nero-edition=' + (!app.isPackaged && process.env.NERO_EDITION || edition)],
    },
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { openLink(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { e.preventDefault(); openLink(url); });
  win.on('closed', () => { win = null; for (const p of procs.values()) p.kill(); procs.clear(); overlayHide(); });
}

// a second copy would write the same backup file, so bring the first one forward instead
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    create();
    globalShortcut.register('Control+Shift+X', () => { overlay ? overlayHide() : overlaySvg && overlayShow(overlaySvg); });
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => globalShortcut.unregisterAll());
}

// ---------- Windows tools ----------
const send = (...a) => { if (win && !win.isDestroyed()) win.webContents.send('proc', ...a); };
// the page picks the id, so it is already listening when the first event arrives
ipcMain.handle('spawn', (e, id, cmd, args) => {
  let p;
  try { p = cp.spawn(cmd, args || [], { windowsHide: true }); } catch (err) { send(id, 'error', err.message); return; }
  procs.set(id, p);
  p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8');
  p.stdout.on('data', d => send(id, 'stdout', d));
  p.stderr.on('data', d => send(id, 'stderr', d));
  p.on('exit', (code, signal) => send(id, 'exit', code, signal));
  p.on('close', (code, signal) => { send(id, 'close', code, signal); procs.delete(id); });
  p.on('error', err => { send(id, 'error', err.message); procs.delete(id); });
});
ipcMain.handle('kill', (e, id) => {
  const p = procs.get(id);
  if (!p) return;
  if (process.platform === 'win32') cp.spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }); else p.kill();
});
ipcMain.handle('fs', async (e, op, p, a, b) => {
  const f = inHome(p);
  try {
    switch (op) {
      case 'readFile': return { v: await fs.readFile(f, a || 'utf8') };
      case 'writeFile': await fs.writeFile(f, a, b || 'utf8'); return {};
      case 'mkdir': await fs.mkdir(f, { recursive: !!a?.recursive }); return {};
      case 'readdir': return { v: (await fs.readdir(f)).map(name => ({ name })) };
    }
  } catch (err) { return { e: err.message.startsWith(err.code) ? err.message : `${err.code}: ${err.message}` }; }
});
ipcMain.handle('show', (e, p) => shell.showItemInFolder(inHome(p)));
ipcMain.handle('os', () => ({ release: os.release(), hostname: os.hostname(), homedir: os.homedir() }));

// ---------- crosshair overlay ----------
let overlay = null, overlaySvg = '';
const overlayHtml = s => 'data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden;display:grid;place-items:center;height:100vh"><svg viewBox="-60 -60 120 120" width="120" height="120">' + s + '</svg></body></html>');
const overlayState = () => { if (win && !win.isDestroyed()) win.webContents.send('xh', !!overlay); };
function overlayShow(s) {
  overlaySvg = s;
  if (!overlay) {
    overlay = new BrowserWindow({ ...screen.getPrimaryDisplay().bounds, frame: false, transparent: true, resizable: false, movable: false, focusable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true, webPreferences: { sandbox: true } });
    overlay.setAlwaysOnTop(true, 'screen-saver');
    overlay.setIgnoreMouseEvents(true);
    overlay.on('closed', () => { overlay = null; overlayState(); });
  }
  overlay.loadURL(overlayHtml(s));
  overlay.showInactive();
  overlayState();
}
function overlayHide() { if (overlay) overlay.close(); }
ipcMain.handle('xh', (e, op, s) => {
  if (op === 'show' || (op === 'update' && overlay)) overlayShow(String(s || ''));
  else if (op === 'hide') overlayHide();
});
