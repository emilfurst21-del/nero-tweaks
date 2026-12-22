// Drives a built app over the DevTools protocol.
//   node tests/smoke.js <path to exe> <edition> [--time]
// --time only measures startup. On Windows the full run changes real settings and puts them back.
const { spawn, execFileSync } = require('child_process');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');

const [exe, edition, flag] = process.argv.slice(2);
const PORT = 9300 + Math.floor(Math.random() * 500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = process.platform === 'win32' ? 90000 : 15000) => {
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
      else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'assert') problems.push('assert: ' + d.params.args.map((a) => a.value).join(' '));
      else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') problems.push(d.params.entry.text + ' ' + (d.params.entry.url || ''));
    };
    const send = (method, params = {}) => new Promise((ok) => { wait.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
    const js = async (expression) => {
      const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || expression);
      return result.result.value;
    };
    const text = (i) => js(`document.getElementById('${i}')?.textContent ?? ''`);
    const idle = () => until('the app to be idle', () => js(`!/^(Reading|Applying|Restoring|Scanning|Checking|Testing|Changing|Putting|Starting|Ending|Cleaning|Clearing|Looking|Measuring|Moving|Removing|Running|Closing|Weekly|Searching|Boosting|Launching|Measuring)/.test(document.getElementById('ft').textContent)`));
    await send('Runtime.enable'); await send('Log.enable');

    const win = process.platform === 'win32';
    let readyMs = null;
    if (win) {
      await until('the PC to be read', async () => (await text('wb')) === 'Connected' && !/^Reading/.test(await text('ft')));
      readyMs = Date.now() - t0;
    }
    console.log(`TIMING ${JSON.stringify({ edition, windowMs, readyMs })}`);
    if (flag === '--time') return;

    await js(`localStorage.setItem('nero_lang','en')`); if (await js(`document.documentElement.lang`) !== 'en') { await js(`location.reload()`); await sleep(1500); }
    // every page opens, and the locks match the edition
    await sleep(500);
    const pages = ['dashboard', 'fortnite', 'aim', 'a-train', 'a-find', 'a-mouse', 'play', 'boost', 'macros', 'tweaks', 't-rec', 't-perf', 't-input', 't-gpu', 't-cpu', 't-privacy', 't-debloat', 't-adv', 'network', 'devices', 'd-sens', 'd-pad', 'check', 'cleanup', 'c-mem', 'c-store', 'c-start', 'c-proc', 'restore', 'settings'];
    let locked = 0;
    for (const p of pages) {
      await js(`location.hash='${p}'`); await sleep(150); if (win) await idle();
      assert(await js(`[...document.querySelectorAll('main>section')].some(s=>!s.hidden&&s.offsetHeight>40)`), `${p} is empty`);
      assert(p === 'dashboard' || await js(`document.getElementById('v-dashboard').hidden`), `${p} opens the dashboard instead`);
      if (await js(`!!document.querySelector('main>section.locked:not([hidden])')`)) locked++;
    }
    assert.equal(locked, { normal: 13, pro: 3, ultimate: 0 }[edition], 'locked pages');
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

    // background, setup file and update notice
    await js(`(()=>{const c=document.getElementById('bgcol');c.value='#102030';c.oninput({target:c})})()`);
    assert.equal(await js(`getComputedStyle(document.body).backgroundColor`), 'rgb(16, 32, 48)', 'background color');
    const load = (o) => js(`document.getElementById('setfile').onchange({target:{value:'',files:[new File([${JSON.stringify(JSON.stringify(o))}],'s.json')]}})`);
    await load({ app: 'other' }); assert.match(await text('msg'), /not a Nero tweaks setup file/);
    const had = await js(`JSON.stringify(JSON.parse(localStorage.tweaks2).on)`);
    await load({ app: 'nero-tweaks', v: 1, tweaks: ['dvr', 'natt', 'nope', '__proto__'], look: { color: 'red;x', dim: 900, stars: { on: true, amt: 2 } } });
    const got = await js(`JSON.parse(localStorage.tweaks2).on`);
    assert(got.includes('dvr') && !got.includes('nope') && !got.includes('__proto__'), 'setup file selects tweaks');
    if (!win) assert.equal(got.includes('natt'), edition !== 'normal', 'a setup file does not unlock tweaks');
    assert.equal(await js(`document.getElementById('bgcol').value+document.getElementById('bgdim').value`), '#10203095', 'bad colors are ignored and numbers stay in range');
    await load({ app: 'nero-tweaks', v: 1, tweaks: JSON.parse(had) }); await js(`document.getElementById('bgreset').click()`);

    // Swedish: every page is translated, search finds Swedish words, and English comes back
    await js(`localStorage.setItem('nero_lang','sv');location.reload()`); await sleep(1500); await until('the page in Swedish', () => js(`document.documentElement.lang==='sv'&&document.readyState==='complete'`)); if (win) await until('the PC to be read', async () => /^(Connected|Ansluten)$/.test(await text('wb')) && !/^(Reading|Läser)/.test(await text('ft')));
    const left = new Set();
    for (const p of pages) { await js(`location.hash='${p}'`); await sleep(120); for (const t of await js(`(()=>{const w=document.createTreeWalker(document.querySelector('main'),4),o=[];while(w.nextNode()){const n=w.currentNode,t=n.data.replace(/\\s+/g,' ').trim();if(t&&!n.parentElement.closest('pre,script'))o.push(t)}return o})()`)) if (/\b(the|your|with|this|and|not|when|from|is|are|will|applied|nothing|found)\b/i.test(t) && !/[åäö]/i.test(t)) left.add(t); }
    assert.equal([...left].join('\n'), '', 'texts without a Swedish version:\n' + [...left].join('\n'));
    await js(`(()=>{const s=document.getElementById('sq');s.value='musacceleration';s.dispatchEvent(new Event('input'))})()`); assert.match(await text('sres'), /Ingen musacceleration/, 'search in Swedish');
    await js(`localStorage.setItem('nero_lang','en');location.reload()`); await sleep(1500); await until('the page in English', () => js(`document.documentElement.lang==='en'&&document.readyState==='complete'`)); if (win) await until('the PC to be read', async () => (await text('wb')) === 'Connected' && !/^Reading/.test(await text('ft')));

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
    if (win) { // memory, storage and PC check read real values
      await js(`location.hash='c-mem'`); await sleep(300); await idle();
      assert.match(await text('ram2'), /\d/, 'cached memory is read'); assert.match(await text('ram4'), /\d/, 'total memory is read');
      await js(`location.hash='c-store'`); await sleep(300); await idle();
      assert.match(await text('dsk'), /C:.*free of/s, 'drives are listed');
      await js(`location.hash='check'`); await sleep(300); await idle();
      assert(await js(`document.querySelectorAll('#chkl .frow').length`) >= 3, 'PC check lists results: ' + await text('chkl'));
      console.log('CHECK', await text('chkl'));
    }
    if (win && process.env.CI) { // these close apps and delete files, so only on a throwaway machine
      const local = process.env.LOCALAPPDATA, click = async (i) => { await js(`document.getElementById('${i}').click()`); await sleep(300); await idle(); };

      // Fortnite: apply the first profile, then go back
      const ini = path.join(local, 'FortniteGame/Saved/Config/WindowsClient/GameUserSettings.ini');
      const own = '[ScalabilityGroups]\r\nsg.ShadowQuality=3\r\nsg.ViewDistanceQuality=3\r\n\r\n[/Script/FortniteGame.FortGameUserSettings]\r\nFrameRateLimit=144.000000\r\nbUseVSync=True\r\n';
      fs.mkdirSync(path.dirname(ini), { recursive: true }); fs.writeFileSync(ini, own);
      await js(`location.hash='fortnite'`); await sleep(300); await click('fread'); await click('fapply');
      const now = fs.readFileSync(ini, 'utf8');
      assert.match(now, /sg\.ShadowQuality=0\r\n/); assert.match(now, /bUseVSync=False/); assert.match(now, /FrameRateLimit=0\.000000/);
      await click('frev'); assert.equal(fs.readFileSync(ini, 'utf8'), own, 'Fortnite revert');

      // Game Boost: closes a stand-in for Spotify and opens it again
      const fake = path.join(profile, 'Spotify.exe'), count = () => Number(execFileSync('powershell.exe', ['-NoProfile', '-Command', '@(Get-Process Spotify -EA 0).Count'], { encoding: 'utf8' }));
      fs.copyFileSync(process.execPath, fake);
      spawn(fake, ['-e', 'setInterval(()=>{},1e3)'], { stdio: 'ignore', detached: true }).unref();
      await js(`location.hash='boost'`);
      await until('Spotify in the boost list', () => js(`!!document.querySelector('#blist [data-b=Spotify]')`), 20000);
      for (const l of await js(`[...document.querySelectorAll('#blist input')].map(i=>i.dataset.b)`)) await js(`(()=>{const i=[...document.querySelectorAll('#blist input')].find(x=>x.dataset.b===${JSON.stringify(l)});if(i&&i.checked!==${l === 'Spotify'})i.click()})()`);
      await click('bgo'); assert.equal(count(), 0, 'boost closes the app');
      assert.equal(await text('bstate'), 'Active');
      await click('bgo'); assert.equal(await text('bstate'), 'Idle');

      // Clean up: removes a crash dump, but not what a linked folder points to
      const dumps = path.join(local, 'CrashDumps'), keep = path.join(profile, 'keep');
      fs.mkdirSync(dumps, { recursive: true }); fs.mkdirSync(keep); fs.writeFileSync(path.join(keep, 'mine.txt'), 'x'); fs.writeFileSync(path.join(dumps, 'old.dmp'), 'x'.repeat(5000));
      fs.symlinkSync(keep, path.join(dumps, 'link'), 'junction');
      await js(`location.hash='cleanup'`); await sleep(300); await click('cscan');
      for (const k of await js(`[...document.querySelectorAll('#clist input')].map(i=>i.dataset.cl)`)) await js(`(()=>{const i=document.querySelector('#clist [data-cl=${k}]');if(i.checked!==${k === 'dumps'})i.click()})()`);
      await click('cgo'); await click('cgo');
      assert(!fs.existsSync(path.join(dumps, 'old.dmp')), 'crash dump is deleted');
      assert(fs.existsSync(path.join(keep, 'mine.txt')), 'files behind a linked folder are left alone');

      // Aim trainer: a real click locks the mouse, shots are counted, leaving stops the round
      await js(`location.hash='a-train'`); await sleep(400); await send('Page.bringToFront');
      const at = await js(`(()=>{const b=document.getElementById('atgo');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
      const press = async () => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 }); };
      await press(); await sleep(1500);
      if (await js(`document.pointerLockElement?.id==='atc'`)) { await press(); await sleep(300); assert.match(await text('atl'), /^\d+ s · 0 hits · 0%$/, 'trainer runs'); await js(`location.hash='aim'`); await sleep(500); assert(await js(`!document.pointerLockElement`), 'leaving the page frees the mouse'); console.log('TRAINER ok'); }
      else console.log('TRAINER mouse lock not available here:', await text('msg'));

      // Macros: a trigger pressed by another program plays, F10 stops, and everything is off until switched on
      if (edition === 'ultimate') {
        const vk = (c) => execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -Name K -Namespace W -MemberDefinition '[DllImport("user32.dll")]public static extern void keybd_event(byte v,byte s,uint f,System.IntPtr e);[DllImport("user32.dll")]public static extern uint MapVirtualKey(uint c,uint t);';$s=[W.K]::MapVirtualKey(${c},0);[W.K]::keybd_event(${c},$s,0,[IntPtr]::Zero);Start-Sleep -Milliseconds 400;[W.K]::keybd_event(${c},$s,2,[IntPtr]::Zero)`]);
        await js(`location.hash='macros'`); await sleep(300);
        await load({ app: 'nero-tweaks', macros: [{ id: 'mtest1', name: 'T', on: true, trig: 'F8', mode: 'hold', gap: 30, steps: [{ t: 'press', c: 'KeyK', a: 'tap', h: 10 }, { t: 'evil', x: 1 }] }, { id: 'bad id!', trig: 'F9', steps: [] }] });
        assert.deepEqual(await js(`JSON.parse(localStorage.nero_macros).list.map(m=>[m.on,m.trig,m.steps.length])`), [[false, 'F8', 1], [false, '', 0]], 'shared macros arrive switched off and checked');
        await js(`location.hash='macros'`); await sleep(300); await js(`window.K=0;window.addEventListener('keydown',e=>{if(e.code==='KeyK')K++});desktop.macros.on(l=>(window.ML??=[]).push(l))`);
        await js(`document.querySelector('#mlist [data-m=on]').click();document.getElementById('mon').click()`);
        await until('macros to be on', async () => (await text('mst')) === 'On', 15000).catch(async () => assert.fail('macros: ' + await text('mst') + ' / ' + await text('msg')));
        vk(0x77); await sleep(500); const ml = await js(`window.ML||[]`); console.log('MACRO', ml.join('; '), '| keys seen by the page:', await js('K'));
        assert(ml.includes('run mtest1') && ml.includes('end mtest1'), 'the trigger plays the macro and letting go ends it');
        vk(0x78); await sleep(300); assert.equal(await text('mst'), 'Paused', 'F9 pauses'); vk(0x78); await sleep(300); assert.equal(await text('mst'), 'On', 'F9 goes on');
        vk(0x79); await sleep(300); assert.equal(await text('mst'), 'Off', 'F10 stops');
        assert(await js(`document.getElementById('mpres').hidden`), 'Fortnite presets need the warning first');
      }

      // Game profiles: a stand-in Unreal game in a stand-in Steam library, optimized and then restored
      const steam = path.join(profile, 'steam'), gdir = path.join(steam, 'steamapps/common/NeroGame'), gexe = path.join(gdir, 'NeroProj/Binaries/Win64/NeroProj-Win64-Shipping.exe'), gini = path.join(local, 'NeroProj/Saved/Config/Windows/GameUserSettings.ini');
      const gtext = '[ScalabilityGroups]\r\nsg.ResolutionQuality=100\r\nsg.ShadowQuality=3\r\nsg.TextureQuality=3\r\n[/Script/Engine.GameUserSettings]\r\nbUseVSync=True\r\nName=\u00e5\r\n';
      for (const f of [gexe, gini]) fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(gexe, 'x'); fs.writeFileSync(path.join(gdir, 'UnityCrashHandler.exe'), 'xx'); fs.writeFileSync(gini, gtext, 'latin1');
      fs.writeFileSync(path.join(steam, 'steamapps/appmanifest_999.acf'), '"AppState"\n{\n"appid" "999"\n"name" "Nero Game"\n"installdir" "NeroGame"\n}');
      execFileSync('reg.exe', ['add', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath', '/d', steam, '/f']);
      if (edition !== 'normal') {
        await js(`location.hash='fortnite'`); await sleep(300); await click('gscan'); await js(`location.hash='play'`); await sleep(500); await idle();
        assert.match(await text('gbody'), /NeroProj-Win64-Shipping\.exe/, 'game program file: ' + await text('gbody') + ' / ' + await text('gpick') + ' / ' + await text('msg'));
        const G = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences', I = 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options\\NeroProj-Win64-Shipping.exe\\PerfOptions', L = 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers';
        const raw = (k) => { try { return execFileSync('reg.exe', ['query', k], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/).filter((l) => l.includes('NeroProj-Win64-Shipping.exe')).join(); } catch { return ''; } }, gp = async (k) => { await js(`document.querySelector('#gbody [data-gp=${k}]').click()`); await sleep(300); await idle(); };
        await click('gall'); assert.match(raw(G), /GpuPreference=2/, 'graphics card: ' + await text('msg')); assert.equal(reg(I, 'CpuPriorityClass'), '0x3', 'priority');
        await gp('fso'); assert.match(raw(L), /DISABLEDXMAXIMIZEDWINDOWEDMODE/, 'fullscreen fix');
        await gp('max'); const g2 = fs.readFileSync(gini, 'latin1'); assert.match(g2, /ShadowQuality=0\r\n/); assert.match(g2, /ResolutionQuality=100/); assert.match(g2, /bUseVSync=False/);
        await js(`location.hash='restore'`); await sleep(200); await click('rest');
        assert.equal(fs.readFileSync(gini, 'latin1'), gtext, 'game file restored'); assert.equal(raw(G) + raw(L), '', 'game settings restored'); assert.equal(reg(I, 'CpuPriorityClass'), null, 'priority restored');

        // FPS: a browser animation drawn through DirectX on the processor stands in for a game
        const edge = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(fs.existsSync);
        const anim = path.join(profile, 'a.html'); fs.writeFileSync(anim, '<canvas id=c width=600 height=400></canvas><script>const g=c.getContext("webgl");let t=0;(function f(){t+=.05;g.clearColor(Math.abs(Math.sin(t)),0,0,1);g.clear(16384);requestAnimationFrame(f)})()</script>');
        const br = spawn(edge, ['--use-angle=d3d11-warp', '--ignore-gpu-blocklist', '--no-first-run', '--user-data-dir=' + path.join(profile, 'edge'), '--app=file:///' + anim.replace(/\\/g, '/')], { stdio: 'ignore' });
        await js(`location.hash='play'`); await sleep(500); await idle();
        await js(`document.getElementById('fpsw').value='5';document.getElementById('fpss').value='15'`); await click('fpsb');
        console.log('FPS', await text('msg'), '|', await text('fpsl')); try { execFileSync('taskkill', ['/pid', String(br.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
        assert.match(await text('msg') + await text('fpsl'), /FPS|No game frames were seen/, 'FPS count runs');
      }

      // RAM cache, largest files and old downloads
      await js(`location.hash='c-mem'`); await sleep(300); await idle(); await click('ramgo');
      assert.match(await text('msg'), /^Cleared /, 'RAM cache: ' + await text('msg'));
      const down = path.join(os.homedir(), 'Downloads'), past = new Date(Date.now() - 2e10); fs.mkdirSync(down, { recursive: true });
      const big = path.join(down, 'nero-big.bin'); fs.writeFileSync(big, Buffer.alloc(6e7));
      await js(`location.hash='c-store'`); await sleep(300); await idle(); await click('biggo');
      assert.match(await text('bigl'), /nero-big\.bin/, 'largest files');
      execFileSync('powershell.exe', ['-NoProfile', '-Command', `$f=Get-Item '${big}';$f.CreationTime=$f.LastWriteTime=[datetime]'${past.toISOString().slice(0, 10)}'`]);
      await click('dlgo'); await js(`[...document.querySelectorAll('#dll input')].find(i=>i.dataset.dl==='nero-big.bin').click()`); await click('dldel');
      assert(!fs.existsSync(big), 'the ticked download is moved to the Recycle Bin');
    }
    assert.deepEqual(problems, [], 'errors in the page');
    console.log(`PASS ${edition}`);
  } finally {
    ws?.close();
    if (process.platform === 'win32') { try { execFileSync('taskkill', ['/pid', String(app.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {} } else app.kill();
  }
})().then(() => process.exit(0), (e) => { console.error('FAIL', e.message); process.exit(1); });
