const { app, BrowserWindow, ipcMain, shell } = require('electron');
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
  win.on('closed', () => { win = null; for (const p of procs.values()) p.kill(); procs.clear(); });
}

// a second copy would write the same backup file, so bring the first one forward instead
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(create);
  app.on('window-all-closed', () => app.quit());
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
    }
  } catch (err) { return { e: err.message.startsWith(err.code) ? err.message : `${err.code}: ${err.message}` }; }
});
ipcMain.handle('show', (e, p) => shell.showItemInFolder(inHome(p)));
ipcMain.handle('os', () => ({ release: os.release(), hostname: os.hostname(), homedir: os.homedir() }));
