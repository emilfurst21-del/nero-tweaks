const { app, BrowserWindow, ipcMain, net, shell } = require('electron');
const cp = require('child_process'), fs = require('fs/promises'), os = require('os'), path = require('path');
const { edition } = require('./package.json');

const inHome = p => p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : path.isAbsolute(p) ? p : path.join(os.homedir(), p);
const openLink = url => { if (url.startsWith('https://')) shell.openExternal(url); };
const procs = new Map;
let win, helper;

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
  win.webContents.on('will-navigate', (e, url) => { if (url.split('#')[0] === win.webContents.getURL().split('#')[0]) return; e.preventDefault(); openLink(url); });
  win.on('closed', () => { helper?.kill(); win = null; for (const p of procs.values()) p.kill(); procs.clear(); });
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
ipcMain.handle('os', () => ({ release: os.release(), hostname: os.hostname(), homedir: os.homedir(), pid: process.pid }));

// ---------- macros ----------
ipcMain.handle('macros', async (e, lines) => {
  if (!helper) {
    const exe = path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, 'helper'), 'Nero tweaks input.exe');
    if (process.platform !== 'win32' || !await fs.stat(exe).catch(() => null)) return { e: 'The macro helper is missing. Install Nero tweaks again, or check if your antivirus removed it.' };
    const p = helper = cp.spawn(exe, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const tell = l => { if (win && !win.isDestroyed()) win.webContents.send('macro', l); }, gone = () => { if (helper === p) { helper = null; tell('gone'); } };
    require('readline').createInterface({ input: p.stdout }).on('line', tell);
    p.stdin.on('error', gone); p.on('error', gone); p.on('exit', gone);
  }
  helper.stdin.write(lines.map(l => String(l).replace(/[\r\n]/g, '')).join('\n') + '\n');
  return {};
});

// ---------- storage ----------
const answer = f => async (e, ...a) => { try { return { v: await f(...a) }; } catch (err) { return { e: err.message }; } };
// adds up a folder and keeps the largest files and folders; links are not followed
async function walk(root) {
  const top = path.resolve(inHome(root)), files = [], dirs = new Map, queue = [top];
  let total = 0, skipped = 0, active = 0;
  await new Promise(done => {
    const next = () => {
      if (!queue.length && !active) return done();
      while (queue.length && active < 16) {
        const dir = queue.pop(); active++;
        fs.readdir(dir, { withFileTypes: true }).then(async list => {
          for (const x of list) {
            const p = path.join(dir, x.name);
            if (x.isDirectory()) queue.push(p);
            else if (x.isFile()) {
              const s = await fs.stat(p).then(st => st.size, () => 0);
              total += s;
              if (s > 5e7) files.push({ p, s });
              const parts = path.relative(top, dir).split(path.sep).filter(Boolean).slice(0, 3);
              for (let i = 1, d = top; i <= parts.length; i++) { d = path.join(d, parts[i - 1]); dirs.set(d, (dirs.get(d) || 0) + s); }
            }
          }
        }, () => { skipped++; }).finally(() => { active--; next(); });
      }
    };
    next();
  });
  const big = l => l.sort((a, b) => b.s - a.s).slice(0, 25);
  return { total, skipped, files: big(files), dirs: big([...dirs].map(([p, s]) => ({ p, s }))).slice(0, 12) };
}
ipcMain.handle('walk', answer(walk));
// a game's own program file: skips installers and helpers, prefers Unreal's shipping build, then a matching name, then size
ipcMain.handle('exes', answer(async (root, name) => {
  const out = [], word = String(name).toLowerCase().replace(/[^a-z0-9]/g, ''), top = path.resolve(root);
  const look = async (dir, deep) => {
    for (const x of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const p = path.join(dir, x.name);
      if (x.isDirectory()) { if (deep < 6 && !/^(_?commonredist|redist|engine|directx|easyanticheat|battleye|\.egstore|content|data)$/i.test(x.name)) await look(p, deep + 1); }
      else if (/\.exe$/i.test(x.name) && !/unins|setup|redist|crash|report|launcher|helper|install|anticheat|battleye|beservice|beclient|protected|cef|webhelper|updat|prereq|dxweb|_be\.|_eac/i.test(x.name)) {
        const n = x.name.toLowerCase().replace(/\.exe$/, '').replace(/[^a-z0-9]/g, ''), size = await fs.stat(p).then(s => s.size, () => 0);
        out.push({ p, r: (/shipping/.test(n) ? 4 : 0) + (word && (n.startsWith(word) || word.startsWith(n)) ? 2 : 0) + Math.min(1, size / 2e8) });
      }
    }
  };
  await look(top, 0);
  return out.sort((a, b) => b.r - a.r).slice(0, 12).map(x => x.p);
}));
ipcMain.handle('latest', answer(async () => {
  const r = await net.fetch('https://api.github.com/repos/emilfurst21-del/nero-tweaks/releases/latest', { credentials: 'omit' });
  if (!r.ok) throw new Error('GitHub answered ' + r.status);
  return { tag: String((await r.json()).tag_name), now: app.getVersion() };
}));
const downloads = () => app.getPath('downloads');
ipcMain.handle('oldDownloads', answer(async days => {
  const out = [];
  for (const x of await fs.readdir(downloads(), { withFileTypes: true })) {
    if (!x.isFile() || x.name === 'desktop.ini') continue;
    const s = await fs.stat(path.join(downloads(), x.name)).catch(() => null), t = s && Math.max(s.mtimeMs, s.birthtimeMs);
    if (s && Date.now() - t > days * 864e5) out.push({ n: x.name, s: s.size, t });
  }
  return out.sort((a, b) => b.s - a.s);
}));
ipcMain.handle('trashDownloads', answer(async names => {
  let n = 0;
  for (const name of names) if (path.basename(name) === name) await shell.trashItem(path.join(downloads(), name)).then(() => n++, () => {});
  return n;
}));
