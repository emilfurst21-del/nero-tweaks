const { contextBridge, ipcRenderer } = require('electron');

const running = new Map;
let lastId = 0;
ipcRenderer.on('proc', (e, id, event, ...a) => {
  const h = running.get(id);
  if (!h) return;
  (h[event] || []).forEach(f => f(...a));
  if (event === 'close' || event === 'error') running.delete(id);
});
const spawn = (cmd, args) => {
  const id = ++lastId, h = {}, on = (event, f) => { (h[event] ||= []).push(f); };
  running.set(id, h);
  ipcRenderer.invoke('spawn', id, cmd, args);
  return { stdout: { on: (e, f) => on('stdout', f) }, stderr: { on: (e, f) => on('stderr', f) }, on, kill: () => ipcRenderer.invoke('kill', id) };
};
const ask = async (...a) => { const r = await ipcRenderer.invoke(...a); if (r.e) throw new Error(r.e); return r.v; };
const file = (...a) => ask('fs', ...a);

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  childProcess: { spawn },
  os: { info: () => ipcRenderer.invoke('os') },
  fs: {
    readFile: (p, enc) => file('readFile', p, enc),
    writeFile: (p, data, enc) => file('writeFile', p, data, enc),
    mkdir: (p, o) => file('mkdir', p, o),
  },
  latest: () => ask('latest'),
  macros: { send: lines => ask('macros', lines), on: f => ipcRenderer.on('macro', (e, line) => f(line)) },
  disk: { exes: (p, n) => ask('exes', p, n), walk: p => ask('walk', p), oldDownloads: days => ask('oldDownloads', days), trashDownloads: names => ask('trashDownloads', names) },
  shell: { showItemInFolder: p => ipcRenderer.invoke('show', p) },
});

contextBridge.exposeInMainWorld('NERO_EDITION', process.argv.find(a => a.startsWith('--nero-edition='))?.slice(15) || 'normal');
