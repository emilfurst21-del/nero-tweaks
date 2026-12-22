// Game profiles and FPS measuring.
(window.NX ||= []).push(N => {
  const { $, esc, ps, psAdmin, q, json, work, say, log } = N;
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const off = () => !N.live || N.busy ? 'disabled' : '', key = g => g.s + ':' + g.id, base = p => String(p).split('\\').pop();
  const GPU = 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences', LAY = 'HKCU:\\Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers', IFEO = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options\\', FSO = 'DISABLEDXMAXIMIZEDWINDOWEDMODE';

  // ---------- profiles ----------
  let prof = get('nero_games', {}), sel = '', info = {}; const tried = new Set;
  const game = () => N.games.find(g => key(g) === sel), P = g => prof[key(g)] || {};
  const fort = g => /^fortnite$/i.test(g.id) || g.ns === 'fn';
  const keep = (g, o) => { prof[key(g)] = { ...P(g), ...o }; set('nero_games', prof); };
  const READ = (id, exe) => String.raw`$x=${q(exe)};$n=Split-Path $x -Leaf;$g=(Get-ItemProperty '${GPU}' -EA 0).$x;$l=(Get-ItemProperty '${LAY}' -EA 0).$x;$p=(Get-ItemProperty ('${IFEO}'+$n+'\PerfOptions') -EA 0).CpuPriorityClass
$c=@();$u=[regex]::Match($x,'\\([^\\]+)\\Binaries\\Win\w+\\').Groups[1].Value;if($u){foreach($d in 'WindowsNoEditor','Windows','WindowsClient'){$c+=Get-Item "$env:LOCALAPPDATA\$u\Saved\Config\$d\GameUserSettings.ini" -EA 0}}
if(${q(id)} -eq '730'){$c+=Get-Item "$((Get-ItemProperty 'HKCU:\Software\Valve\Steam' -EA 0).SteamPath)\userdata\*\730\local\cfg\cs2_video.txt" -EA 0}
if(${q(id)} -eq '1172470'){$c+=Get-Item "$env:USERPROFILE\Saved Games\Respawn\Apex\local\videoconfig.txt" -EA 0}
$f=$c|Sort-Object LastWriteTime -Descending|Select-Object -First 1;ConvertTo-Json -Compress -InputObject @([pscustomobject]@{gpu=[string]$g;lay=[string]$l;pr=$(if($null -eq $p){-1}else{[int]$p});cfg=[string]$f.FullName})`;
  const read = async g => {
    const list = g.p ? await N.dt.disk.exes(g.p, g.n) : [], exe = [P(g).exe, list[0], g.exe].find(x => x && (list.includes(x) || x === g.exe)) || '';
    const r = exe ? json(await ps(READ(g.id, exe)))?.[0] : null, b = await N.load();
    info[key(g)] = { exe, list: list.slice(0, 12), gpu: r?.gpu || '', lay: r?.lay || '', pr: r?.pr ?? -1, cfg: r?.cfg || '', saved: !!(r?.cfg && b.cfg?.[r.cfg] != null) };
    return info[key(g)];
  };
  // every change keeps the original value in the backup file first, so Restore puts it back
  const remember = async (part, name, val) => { const b = await N.load(); b[part] ??= {}; if (!Object.hasOwn(b[part], name)) { b[part][name] = val; await N.store(b); } return b[part][name]; };
  const setGpu = async (i, on) => { const was = await remember('gpu', i.exe, i.gpu), v = on ? 'GpuPreference=2;' : /GpuPreference=2/.test(was) ? '' : was; const r = await ps(`$k='${GPU}';if(!(Test-Path $k)){New-Item $k -Force|Out-Null};` + (v ? `Set-ItemProperty $k -Name ${q(i.exe)} -Value ${q(v)}` : `Remove-ItemProperty $k -Name ${q(i.exe)} -EA 0`)); if (r.code) throw new Error('Windows refused the change.'); };
  const setLay = async (i, on) => {
    await remember('lay', i.exe, i.lay); const l = i.lay.split(' ').filter(x => x && x !== '~' && x !== FSO); if (on) l.push(FSO);
    const r = await ps(`$k='${LAY}';if(!(Test-Path $k)){New-Item $k -Force|Out-Null};` + (l.length ? `Set-ItemProperty $k -Name ${q(i.exe)} -Value ${q('~ ' + l.join(' '))}` : `Remove-ItemProperty $k -Name ${q(i.exe)} -EA 0`)); if (r.code) throw new Error('Windows refused the change.');
  };
  const prio = (n, v) => `$k='${IFEO}'+${q(n)}+'\\PerfOptions';` + (v < 0 ? `Remove-ItemProperty $k -Name CpuPriorityClass -EA 0` : `if(!(Test-Path $k)){New-Item $k -Force|Out-Null};Set-ItemProperty $k -Name CpuPriorityClass -Type DWord -Value ${v}`);
  const setPrio = async (l, on) => {
    const s = []; for (const i of l) { const n = base(i.exe), was = await remember('ifeo', n, i.pr); s.push(prio(n, on ? 3 : was === 3 ? -1 : was)); }
    const r = await psAdmin(s.join(';')); if (r.code) throw new Error('Admin permission was not given, so the priority was not changed.');
  };
  // graphics presets: only changes lines that are already in the game's own settings file
  const UE = { ViewDistanceQuality: 2, AntiAliasingQuality: 2, TextureQuality: 2 }, KV = {
    mat_vsync: [0, 0], mat_vsync_mode: [0, 0], videocfg_shadow_quality: [0, 1], videocfg_dynamic_shadows: [0, 1], videocfg_texture_detail: [0, 1], videocfg_particle_detail: [0, 0], videocfg_ao_detail: [0, 0], shaderquality: [0, 0],
    csm_enabled: [0, 1], shadow_enable: [0, 1], ssao_enabled: [0, 0], volumetric_lighting: [0, 0], cl_ragdoll_maxcount: [0, 4], cl_gib_allow: [0, 0] };
  const tune = (t, max) => { let n = 0; t = t.replace(/^(sg\.(?!ResolutionQuality)(\w+)=)\d+/gm, (m, a, k) => { n++; return a + (max ? 0 : UE[k] ?? 1); }).replace(/^(bUseVSync=)\w+/gm, (m, a) => { n++; return a + 'False'; }).replace(/^(\s*"setting\.(\w+)"\s+")[^"]*(")/gm, (m, a, k, z) => KV[k] ? (n++, a + KV[k][max ? 0 : 1] + z) : m); return { t, n }; };
  const busyGame = g => [...N.procs.values()].some(x => x.p && g.p && x.p.toLowerCase().startsWith(g.p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase() + '\\'));
  const preset = (g, max) => work('Changing game settings', async () => {
    const i = info[key(g)]; if (busyGame(g)) throw new Error(`Close ${g.n} first. It saves its own settings when it closes.`);
    const old = await N.dt.fs.readFile(i.cfg, 'latin1'), r = tune(old, max); if (!r.n) throw new Error('No known graphics settings were found in this game\'s file. Nothing was changed.');
    await remember('cfg', i.cfg, old); await N.dt.fs.writeFile(i.cfg, r.t, 'latin1'); i.saved = true; const m = `${g.n}: ${max ? 'Max FPS' : 'Balanced'} graphics are set.`; log(m); say(m);
  });
  const undoCfg = g => work('Restoring game settings', async () => { const i = info[key(g)], b = await N.load(); if (busyGame(g)) throw new Error(`Close ${g.n} first.`); await N.dt.fs.writeFile(i.cfg, b.cfg[i.cfg], 'latin1'); delete b.cfg[i.cfg]; await N.store(b); i.saved = false; log(`${g.n}: your own graphics settings are back.`); say('Your own graphics settings are back.'); });

  const drawProf = () => {
    const l = N.games, s = $('gpick'); if (!l.some(g => key(g) === sel)) sel = l[0] ? key(l[0]) : '';
    const h = l.map(g => `<option value="${esc(key(g))}" ${key(g) === sel ? 'selected' : ''}>${esc(g.n)}</option>`).join(''); if (s.dataset.h !== h) { s.innerHTML = h; s.dataset.h = h; } s.value = sel; s.disabled = !l.length;
    $('gall').disabled = !N.live || !!N.busy || !l.length;
    const g = game(), i = g && info[sel];
    if (!g) return $('gbody').innerHTML = `<p>${N.live ? 'No Epic or Steam games found yet.' : 'Install the app to see your games.'}</p>`;
    if (!i) return $('gbody').innerHTML = `<div class="row"><button data-gp="read" ${off()}>Read this game's settings</button></div>`;
    const sw = (k, on, t, d, dis) => `<div class="prow"><span><b>${t}</b><small>${d}</small></span><button role="switch" class="sw" data-gp="${k}" aria-checked="${!!on}" aria-label="${t}" ${dis ? 'disabled' : off()}><i></i></button></div>`;
    $('gbody').innerHTML = (i.exe ? `<div class="prow"><span><b>Program file</b><small style="overflow-wrap:anywhere">${esc(i.exe)}</small></span>${i.list.length > 1 ? `<select id="gexe" aria-label="Program file" ${off()} style="max-width:240px">${i.list.map(x => `<option value="${esc(x)}" ${x === i.exe ? 'selected' : ''}>${esc(base(x))}</option>`).join('')}</select>` : ''}</div>` : '<p>The game\'s program file was not found, so only Game Boost can be set.</p>')
      + sw('boost', P(g).boost, 'Game Boost while you play', 'Starts Boost when the game opens and ends it when the game closes. Nero tweaks must be open.')
      + sw('gpu', /GpuPreference=2/.test(i.gpu), 'Use the strong graphics card', 'Helps on laptops and PCs with two graphics cards.', !i.exe)
      + sw('prio', i.pr === 3, 'High priority', 'Windows gives the game more processor time than other programs. Needs admin.', !i.exe)
      + sw('fso', i.lay.includes(FSO), 'Fullscreen fix', 'Skips the Windows layer in fullscreen. Try it if an older game stutters. Newer games often run better without it.', !i.exe)
      + (fort(g) ? '<p>Fortnite has its own page for graphics settings. <a href="#fortnite">Open it</a></p>' : i.cfg ? `<div class="prow"><span><b>Graphics</b><small>Changes the game's own settings file. Some games keep a copy online and ignore this.</small></span><div class="row"><button data-gp="max" ${off()}>Max FPS</button><button data-gp="bal" ${off()}>Balanced</button><button data-gp="undo" ${i.saved ? off() : 'disabled'}>Undo</button></div></div>` : '<p>This game has no settings file Nero tweaks can read. Lower shadows, effects and view distance in the game.</p>');
  };
  const reread = () => { if (N.live && !N.busy && game() && !info[sel]) work('Reading the game', () => read(game())); };
  $('gpick').onchange = e => { sel = e.target.value; N.draw(); reread(); };
  $('gbody').onchange = e => { if (e.target.id === 'gexe') { const g = game(); keep(g, { exe: e.target.value }); work('Reading the game', () => read(g)); } };
  $('gbody').onclick = e => {
    const d = e.target.closest('[data-gp]')?.dataset.gp, g = game(); if (!d || !g) return; const i = info[key(g)];
    if (d === 'read') reread(); else if (d === 'boost') { keep(g, { boost: !P(g).boost }); N.draw(); } else if (d === 'max' || d === 'bal') preset(g, d === 'max'); else if (d === 'undo') undoCfg(g);
    else work('Changing the game', async () => { const on = d === 'gpu' ? !/GpuPreference=2/.test(i.gpu) : d === 'prio' ? i.pr !== 3 : !i.lay.includes(FSO); await (d === 'gpu' ? setGpu(i, on) : d === 'prio' ? setPrio([i], on) : setLay(i, on)); await read(g); log(`${g.n}: ${{ gpu: 'strong graphics card', prio: 'high priority', fso: 'fullscreen fix' }[d]} is ${on ? 'on' : 'off'}.`); });
  };
  $('gall').onclick = () => work('Changing all games', async () => {
    const l = []; for (const g of N.games) { const i = await read(g); keep(g, { boost: true }); if (i.exe) { l.push(i); if (!/GpuPreference=2/.test(i.gpu)) await setGpu(i, true); } }
    const p = l.filter(i => i.pr !== 3); if (p.length) await setPrio(p, true); info = {}; if (game()) await read(game());
    const m = `Optimized ${N.games.length} ${N.games.length === 1 ? 'game' : 'games'}: strong graphics card, high priority and Game Boost.`; log(m); say(m);
  });
  // Boost follows the game: on when it opens, off when it closes
  let auto = '';
  const follow = () => {
    if (N.busy) return; const g = N.games.find(x => P(x).boost && busyGame(x));
    if (g && !N.boost && auto !== key(g)) { auto = key(g); work('Starting boost', N.boostRun); } else if (!g && auto) { auto = ''; if (N.boost) work('Ending boost', N.boostRun); }
  };

  // ---------- FPS ----------
  // Windows' own graphics trace counts finished frames, like PresentMon does. Nothing is put inside the game.
  // shortcut: counts DirectX frames only, add the DxgKrnl events if Vulkan or OpenGL games are needed
  const FPSPS = (sec, wait, out) => String.raw`Add-Type -ReferencedAssemblies System.Core -TypeDefinition @'
using System;using System.Collections.Generic;using System.Diagnostics.Eventing.Reader;
public static class NeroFps{public static Dictionary<string,List<double>> Read(string f){var o=new Dictionary<string,List<double>>();
using(var r=new EventLogReader(f,PathType.FilePath)){EventRecord e;while((e=r.ReadEvent())!=null)using(e){if(e.ProviderName==null||e.TimeCreated==null)continue;bool g=e.ProviderName.EndsWith("DXGI"),n=e.ProviderName.EndsWith("D3D9");if(!(g&&(e.Id==42||e.Id==55))&&!(n&&e.Id==1))continue;
string c="";try{if(e.Properties.Count>1){c=Convert.ToString(e.Properties[0].Value);if(g&&(Convert.ToUInt32(e.Properties[1].Value)&1)==1)continue;}}catch{}
string k=e.ProcessId+"|"+c;List<double> l;if(!o.TryGetValue(k,out l))o[k]=l=new List<double>();l.Add(e.TimeCreated.Value.Ticks/10000.0);}}return o;}}
'@
$f="$env:TEMP\nero-fps.etl";logman stop nero-fps -ets 2>$null|Out-Null;Remove-Item $f -EA 0;Start-Sleep ${wait}
logman create trace nero-fps -p '{CA11C036-0102-4A2D-A6AD-F03CFED5D3C9}' 0xffffffffffffffff 5 -o $f -bs 256 -nb 16 128 -ets|Out-Null;if($LASTEXITCODE){exit 7}
logman update trace nero-fps -p '{783ACA0A-790E-4D7F-8451-AA850511C6B9}' 0xffffffffffffffff 5 -ets|Out-Null
Start-Sleep ${sec};$names=@{};Get-Process|%{$names[[string]$_.Id]=$_.ProcessName};logman stop nero-fps -ets|Out-Null
$o=@();foreach($k in ($d=[NeroFps]::Read($f)).Keys){$l=$d[$k];if($l.Count -lt 30){continue};$l.Sort();$t=New-Object double[] ($l.Count-1);for($i=1;$i -lt $l.Count;$i++){$t[$i-1]=$l[$i]-$l[$i-1]};[array]::Sort($t);$c=[math]::Max(1,[int]($t.Count/100));$w=0;for($i=$t.Count-$c;$i -lt $t.Count;$i++){$w+=$t[$i]}
$o+=[pscustomobject]@{n=[string]$names[($k -split '\|')[0]];f=$l.Count;avg=[math]::Round(1000*$t.Count/($l[$l.Count-1]-$l[0]),1);low=[math]::Round(1000*$c/$w,1)}}
Remove-Item $f -EA 0;ConvertTo-Json -Compress -InputObject @($o)|Set-Content -LiteralPath ${q(out)} -Encoding ASCII`;
  const SKIP = /^(dwm|explorer|nero tweaks.*|electron|shellexperiencehost|searchhost|startmenuexperiencehost|textinputhost|applicationframehost|)$/i;
  let runs = get('nero_fps', []);
  const measure = kind => work('Measuring FPS. Switch to your game now', async () => {
    const sec = +$('fpss').value, file = '~/GamingTweaks/fps.json'; await N.dt.fs.mkdir('~/GamingTweaks', { recursive: true }); await N.dt.fs.writeFile(file, '');
    const r = await psAdmin(FPSPS(sec, $('fpsw').value, N.home + '\\GamingTweaks\\fps.json'));
    if (r.code) throw new Error(r.code === 1223 ? 'Admin permission was not given. Windows needs it to count frames.' : 'Windows could not start counting frames.');
    const l = (json({ out: await N.dt.fs.readFile(file, 'utf8') }) || []).filter(x => !SKIP.test(x.n)), names = N.games.flatMap(g => [P(g).exe, info[key(g)]?.exe, g.exe]).filter(Boolean).map(x => base(x).replace(/\.exe$/i, '').toLowerCase());
    const best = l.sort((a, b) => names.includes(b.n.toLowerCase()) - names.includes(a.n.toLowerCase()) || b.f - a.f)[0];
    if (!best) throw new Error('No game frames were seen. Keep the game in front while it counts. Vulkan and OpenGL games can not be measured.');
    runs.unshift({ t: Date.now(), k: kind, n: best.n, avg: best.avg, low: best.low, s: sec }); runs = runs.slice(0, 30); set('nero_fps', runs);
    if (/^FortniteClient/i.test(best.n)) { const i = $(kind === 'before' ? 'fb' : 'fa'); i.value = Math.round(best.avg); i.dispatchEvent(new Event('input', { bubbles: true })); }
    const m = `${N.friend(best.n)}: ${best.avg} FPS on average, ${best.low} in the slowest 1%.`; log(m); say(m);
  });
  $('fpsb').onclick = () => measure('before'); $('fpsa').onclick = () => measure('after'); $('fpsx').onclick = () => { runs = []; set('nero_fps', runs); N.draw(); };
  const drawFps = () => {
    $('fpsb').disabled = $('fpsa').disabled = !N.live || !!N.busy; $('fpsx').hidden = !runs.length;
    const a = runs.find(r => r.k === 'after'), b = a && runs.find(r => r.k === 'before' && r.n === a.n && r.t < a.t), d = (x, y) => (x >= y ? '+' : '') + ((x / y - 1) * 100).toFixed(1) + '%';
    $('fpsr').innerHTML = b ? `<div class="pst"><div><b>${b.avg} → ${a.avg}</b><span>Average FPS, ${d(a.avg, b.avg)}</span></div><div><b>${b.low} → ${a.low}</b><span>Slowest 1%, ${d(a.low, b.low)}</span></div></div><p style="font-size:14px">${Math.abs(a.avg / b.avg - 1) < .03 ? 'Less than 3% apart is normal variation, not a real change.' : 'Measure the same place in the game both times, or the numbers can not be compared.'}</p>` : `<p>${runs.length ? 'Measure once before and once after a change to compare.' : 'Nothing measured yet.'}</p>`;
    $('fpsl').innerHTML = runs.slice(0, 8).map(r => `<div class="it" style="cursor:default;grid-template-columns:minmax(0,1fr) auto"><span><strong>${esc(N.friend(r.n))}</strong><small>${r.k === 'before' ? 'Before' : 'After'} · ${new Date(r.t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${r.s} seconds</small></span><b>${r.avg} FPS · ${r.low} low</b></div>`).join('');
  };

  return {
    draw() { drawProf(); drawFps(); }, show(v) { if (v === 'play') reread(); }, tick() { follow(); if (!$('v-gprof').hidden && !tried.has(sel)) { tried.add(sel); reread(); } },
    setup: () => ({ games: Object.fromEntries(Object.entries(prof).map(([k, v]) => [k, { boost: !!v.boost }])) }),
    setupLoad(o) { if (o.games && typeof o.games === 'object') { for (const [k, v] of Object.entries(o.games)) if (/^(epic|steam):[\w.-]{1,80}$/.test(k)) prof[k] = { ...prof[k], boost: v?.boost === true }; set('nero_games', prof); } },
    async restore() {
      const b = await N.load(); let f = 0;
      for (const [x, v] of Object.entries(b.lay || {})) { const r = await ps(v ? `Set-ItemProperty '${LAY}' -Name ${q(x)} -Value ${q(v)}` : `Remove-ItemProperty '${LAY}' -Name ${q(x)} -EA 0`); if (r.code) f++; else delete b.lay[x]; }
      for (const [p, t] of Object.entries(b.cfg || {})) try { await N.dt.fs.writeFile(p, t, 'latin1'); delete b.cfg[p]; } catch { f++; }
      const l = Object.entries(b.ifeo || {}); if (l.length) { const r = await psAdmin(l.map(([n, v]) => prio(n, v)).join(';')); if (r.code) f += l.length; else b.ifeo = {}; }
      await N.store(b); info = {}; return f;
    },
  };
});
