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
const file = async (...a) => { const r = await ipcRenderer.invoke('fs', ...a); if (r.e) throw new Error(r.e); return r.v; };

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  childProcess: { spawn },
  os: { info: () => ipcRenderer.invoke('os') },
  fs: {
    readFile: (p, enc) => file('readFile', p, enc),
    writeFile: (p, data, enc) => file('writeFile', p, data, enc),
    mkdir: (p, o) => file('mkdir', p, o),
    readdir: p => file('readdir', p),
  },
  shell: { showItemInFolder: p => ipcRenderer.invoke('show', p) },
});

let overlayOn = false;
ipcRenderer.on('xh', (e, v) => { overlayOn = v; });
contextBridge.exposeInMainWorld('NERO_OVERLAY', {
  show: s => ipcRenderer.invoke('xh', 'show', s),
  hide: () => ipcRenderer.invoke('xh', 'hide'),
  update: s => ipcRenderer.invoke('xh', 'update', s),
  isOn: () => overlayOn,
});
contextBridge.exposeInMainWorld('NERO_EDITION', process.argv.find(a => a.startsWith('--nero-edition='))?.slice(15) || 'normal');
