// Drives a built app over the DevTools protocol.
//   node tests/smoke.js <path to exe> <edition> [--time]
// --time only measures startup. On Windows the full run changes real settings and puts them back.
const { spawn, execFileSync } = require('child_process');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');

const [exe, edition, flag] = process.argv.slice(2);
const PORT = 9300 + Math.floor(Math.random() * 500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 90000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) { const v = await f(); if (v) return v; }
  throw new Error('Timed out waiting for ' + what);
};

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'nero-test-'));
  const t0 = Date.now();
  const extra = exe.endsWith('.exe') && !/electron\.exe$/i.test(exe) ? [] : ['.'];
  const app = spawn(exe, [...extra, `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`], { stdio: 'ignore' });
  let ws, id = 0;
  try {
    const page = await until('the window', () => fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page' && /index\.html/.test(x.url)), () => null));
    const windowMs = Date.now() - t0;
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    const wait = new Map(), problems = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) { wait.get(d.id)(d); wait.delete(d.id); }
      else if (d.method === 'Runtime.exceptionThrown') problems.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
      else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') problems.push(d.params.entry.text + ' ' + (d.params.entry.url || ''));
    };
    const send = (method, params = {}) => new Promise((ok) => { wait.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
    const js = async (expression) => {
      const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || expression);
      return result.result.value;
    };
    const text = (i) => js(`document.getElementById('${i}').textContent`);
    const idle = () => until('the app to be idle', () => js(`!/^(Reading|Applying|Restoring|Scanning|Checking|Testing)/.test(document.getElementById('ft').textContent)`));
    await send('Runtime.enable'); await send('Log.enable');

    const win = process.platform === 'win32';
    let readyMs = null;
    if (win) {
      await until('the PC to be read', async () => (await text('wb')) === 'Connected' && !/^Reading/.test(await text('ft')));
      readyMs = Date.now() - t0;
    }
    console.log(`TIMING ${JSON.stringify({ edition, windowMs, readyMs })}`);
    if (flag === '--time') return;

    // every page opens, and the locks match the edition
    await sleep(500);
    const pages = ['dashboard', 'fortnite', 'aim', 'boost', 'tweaks', 't-rec', 't-perf', 't-input', 't-gpu', 't-cpu', 't-privacy', 't-debloat', 't-adv', 'network', 'devices', 'd-sens', 'd-pad', 'cleanup', 'c-start', 'c-proc', 'restore', 'settings'];
    let locked = 0;
    for (const p of pages) {
      await js(`location.hash='${p}'`); await sleep(150); if (win) await idle();
      assert(await js(`[...document.querySelectorAll('main>section')].some(s=>!s.hidden&&s.offsetHeight>40)`), `${p} is empty`);
      if (await js(`!!document.querySelector('main>section.locked:not([hidden])')`)) locked++;
    }
    assert.equal(locked, { normal: 11, pro: 2, ultimate: 0 }[edition], 'locked pages');
    assert.equal(await js(`document.title`), 'Nero tweaks ' + edition[0].toUpperCase() + edition.slice(1));

    // one logo everywhere
    assert.deepEqual(await js(`[...new Set([...document.querySelectorAll('#brand0 img,#edcard img,#v-account img')].map(i=>i.naturalWidth+' '+i.src.split('/').pop()))]`), ['256 logo.png']);

    // the stars switch is a plain switch
    await js(`location.hash='settings'`); await sleep(150);
    assert.equal(await js(`document.getElementById('pstars').children.length`), 1, 'stars switch');
    const before = await js(`document.getElementById('pstars').getAttribute('aria-checked')`);
    await js(`document.getElementById('pstars').click()`);
    assert.notEqual(await js(`document.getElementById('pstars').getAttribute('aria-checked')`), before);
    await js(`document.getElementById('pstars').click()`);

    if (win) {
      const reg = (k, v) => { try { return execFileSync('reg.exe', ['query', k, '/v', v], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).match(/REG_\w+\s+(\S+)/)[1]; } catch { return null; } };
      const EXT = ['HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced', 'TaskbarAnimations'];
      const NAT = ['HKLM\\SYSTEM\\CurrentControlSet\\Services\\PolicyAgent', 'AssumeUDPEncapsulationContextOnSendRule'];
      const BGA = ['HKCU\\System\\GameConfigStore', 'GameDVR_Enabled'];
      const was = [reg(...EXT), reg(...NAT), reg(...BGA)];
      const change = async (ids) => { await js(`location.hash='tweaks'`); await sleep(200); await idle(); for (const i of ids) await js(`(()=>{const b=document.getElementById('k-${i}');if(b.getAttribute('aria-checked')!=='true')b.click()})()`); await js(`document.getElementById('go').click()`); await sleep(300); await idle(); };
      await change({ normal: ['dvr'], pro: ['dvr', 'tbar', 'natt'], ultimate: ['dvr', 'tbar', 'natt'] }[edition]);
      assert.equal(reg(...BGA), '0x0', 'game recording is off after Apply');
      if (edition !== 'normal') {
        assert.equal(reg(...EXT), '0x0', 'taskbar animations are off after Apply');
        assert.equal(reg(...NAT), '0x2', 'the VPN tweak reached the right registry key');
      }
      await js(`location.hash='restore'`); await sleep(200);
      await js(`document.getElementById('rest').click()`); await sleep(300); await idle();
      assert.deepEqual([reg(...EXT), reg(...NAT), reg(...BGA)], was, 'Restore puts the original values back');

      await js(`location.hash='c-proc'`); await sleep(5000);
      assert(await js(`document.getElementById('ptb').rows.length`) > 5, 'processes are listed');
      assert(!(await js(`[...document.querySelectorAll('#ptb [data-end]')].some(b=>/^nero tweaks/i.test(b.dataset.end))`)), 'the app never offers to close itself');
      assert.match(await text('vc'), /%/, 'live CPU meter');
      if (edition !== 'normal') {
        await js(`location.hash='network'`); await sleep(200); await js(`document.getElementById('pgo').click()`); await sleep(4500);
        const n = Number(execFileSync('powershell.exe', ['-NoProfile', '-Command', '@(Get-Process ping -EA 0).Count'], { encoding: 'utf8' }));
        assert(n <= 2, `ping processes pile up: ${n}`);
        await js(`document.getElementById('pgo').click()`);
      }
    }
    assert.deepEqual(problems, [], 'errors in the page');
    console.log(`PASS ${edition}`);
  } finally {
    ws?.close();
    if (process.platform === 'win32') { try { execFileSync('taskkill', ['/pid', String(app.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {} } else app.kill();
  }
})().then(() => process.exit(0), (e) => { console.error('FAIL', e.message); process.exit(1); });
