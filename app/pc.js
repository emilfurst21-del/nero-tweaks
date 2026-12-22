// Memory, storage and PC check pages. Each page file adds itself to NX and gets the app's helpers as N.
(window.NX ||= []).push(N => {
  const { $, esc, mb, ps, psAdmin, q, json, work, say, log } = N;
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const off = () => !N.live || N.busy ? 'disabled' : '';
  const obj = r => { const i = r.out.indexOf('{'), j = r.out.lastIndexOf('}'); try { return JSON.parse(r.out.slice(i, j + 1)); } catch { return null; } };
  const row = (name, note, right) => `<div class="it" style="cursor:default;grid-template-columns:minmax(0,1fr) auto"><span><strong>${esc(name)}</strong><small style="overflow-wrap:anywhere">${esc(note)}</small></span>${right}</div>`;
  const notify = (title, body) => { say(body); if (!document.hasFocus()) try { new Notification(title, { body }); } catch {} };

  // ---------- memory ----------
  const PURGE = String.raw`Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class NeroMem{
[StructLayout(LayoutKind.Sequential,Pack=1)]struct TP{public int n;public long luid;public int attr;}
[DllImport("advapi32.dll")]static extern bool OpenProcessToken(IntPtr h,int a,out IntPtr t);
[DllImport("advapi32.dll",CharSet=CharSet.Unicode)]static extern bool LookupPrivilegeValue(string s,string n,out long l);
[DllImport("advapi32.dll")]static extern bool AdjustTokenPrivileges(IntPtr t,bool d,ref TP p,int l,IntPtr a,IntPtr b);
[DllImport("ntdll.dll")]static extern int NtSetSystemInformation(int c,ref int i,int l);
[DllImport("kernel32.dll")]static extern IntPtr GetCurrentProcess();
public static int Purge(){IntPtr t;if(!OpenProcessToken(GetCurrentProcess(),0x28,out t))return 1;TP p=new TP();p.n=1;p.attr=2;if(!LookupPrivilegeValue(null,"SeProfileSingleProcessPrivilege",out p.luid))return 2;AdjustTokenPrivileges(t,false,ref p,0,IntPtr.Zero,IntPtr.Zero);int c=4;return NtSetSystemInformation(80,ref c,4);}}
'@
`;
  const MEMPS = `$m=Get-CimInstance Win32_PerfRawData_PerfOS_Memory;$t=(Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory;ConvertTo-Json -Compress @{t=[int64]$t;c=[int64]$m.StandbyCacheCoreBytes+[int64]$m.StandbyCacheNormalPriorityBytes+[int64]$m.StandbyCacheReserveBytes;f=[int64]$m.FreeAndZeroPageListBytes;a=[int64]$m.AvailableBytes}`;
  const FLAG = '~/GamingTweaks/ram-auto.txt';
  let mem = null, auto = false, sure = '';
  const readMem = async () => { mem = obj(await ps(MEMPS)); };
  const purge = () => work('Clearing the RAM cache', async () => {
    await readMem(); const before = mem?.c || 0;
    const r = await psAdmin(PURGE + 'if([NeroMem]::Purge() -ne 0){exit 9}');
    if (r.code === 1223) throw new Error('Admin permission was not given, so the cache was not cleared.');
    if (r.code) throw new Error('Windows refused to clear the cache.');
    await readMem(); const m = `Cleared ${mb(Math.max(0, before - (mem?.c || 0)))} of cached memory.`; log(m); say(m);
  });
  // one admin prompt starts a small helper that ends together with the app
  const setAuto = on => work('Changing automatic clearing', async () => {
    await N.dt.fs.mkdir('~/GamingTweaks', { recursive: true }); await N.dt.fs.writeFile(FLAG, on ? '1' : '0');
    if (on) {
      const { pid } = await N.dt.os.info(), file = q(N.home + '\\GamingTweaks\\ram-auto.txt');
      const loop = PURGE + `$n=(Get-Process -Id ${pid}).ProcessName;while((Get-Process -Id ${pid} -EA 0).ProcessName -eq $n -and (Get-Content ${file} -EA 0) -eq '1'){$m=Get-CimInstance Win32_PerfRawData_PerfOS_Memory;if($m.FreeAndZeroPageListBytes -lt 1GB -and ([int64]$m.StandbyCacheNormalPriorityBytes+[int64]$m.StandbyCacheReserveBytes) -gt 1GB){[void][NeroMem]::Purge()};Start-Sleep 20}`;
      const r = await ps(`try{Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','${N.enc(loop)}'}catch{exit 1223}`);
      if (r.code) { await N.dt.fs.writeFile(FLAG, '0'); throw new Error('Admin permission was not given, so automatic clearing stays off.'); }
    }
    auto = on; log(`Automatic RAM clearing is ${on ? 'on' : 'off'}.`);
  });
  // memory that keeps growing: one sample a minute per program
  const grow = new Map; let lastSample = 0; const warned = new Set;
  const leaks = () => [...grow].filter(([, a]) => a.length >= 8 && a.at(-1) - a[0] > 3e8 && a.at(-1) > a[0] * 1.4 && a.filter((v, i) => i && v > a[i - 1]).length >= (a.length - 1) * .75).map(([n, a]) => ({ n, from: a[0], to: a.at(-1), min: a.length - 1 }));
  const sample = () => {
    if (Date.now() - lastSample < 60000) return; lastSample = Date.now();
    for (const n of grow.keys()) if (!N.procs.has(n)) grow.delete(n);
    for (const g of N.procs.values()) { const a = grow.get(g.n) || []; a.push(g.m); if (a.length > 30) a.shift(); grow.set(g.n, a); }
    for (const l of leaks()) if (!warned.has(l.n)) { warned.add(l.n); const m = `${l.n} keeps using more memory: ${mb(l.from)} to ${mb(l.to)}.`; log(m); notify('Memory keeps growing', m); }
  };
  const drawMem = () => {
    const s = N.stats, tot = mem?.t || (s?.tot || 0) * 1024;
    $('ram1').textContent = s?.tot ? mb((s.tot - s.free) * 1024) : '–'; $('ram2').textContent = mem ? mb(mem.c) : '–'; $('ram3').textContent = mem ? mb(mem.f) : '–'; $('ram4').textContent = tot ? mb(tot) : '–';
    $('ramgo').disabled = $('ramscan').disabled = !N.live || !!N.busy; $('ramauto').disabled = !N.live || !!N.busy; $('ramauto').setAttribute('aria-checked', auto);
    const l = leaks();
    $('ramleak').innerHTML = l.length ? l.map(x => row(x.n, `Grew from ${mb(x.from)} to ${mb(x.to)} in ${x.min} minutes. Restarting the program frees it.`, '<span class="tag t-org">Growing</span>')).join('') : `<p>${N.live ? 'No program keeps growing right now. This needs about eight minutes of watching.' : 'Install the app to watch your programs.'}</p>`;
    const top = [...N.procs.values()].filter(g => !/^(memory compression|system|idle|registry|secure system)$/i.test(g.n)).sort((a, b) => b.m - a.m).slice(0, 12);
    $('ramtop').innerHTML = top.map(g => row(N.friend(g.n), `${g.ids.length} ${g.ids.length === 1 ? 'process' : 'processes'}`, `<span class="row" style="flex-wrap:nowrap"><b>${mb(g.m)}</b>${N.prot(g) ? '<span class="tag t-mut">Protected</span>' : `<button data-rend="${esc(g.n)}" class="${sure === g.n ? 'warn' : ''}" ${off()}>${sure === g.n ? 'Confirm close' : 'Close'}</button>`}</span>`)).join('');
  };
  $('ramgo').onclick = purge; $('ramscan').onclick = () => work('Reading your memory', readMem); $('ramauto').onclick = () => setAuto(!auto);
  $('ramtop').onclick = e => {
    const n = e.target.dataset?.rend; if (!n) return; if (sure !== n) { sure = n; return drawMem(); }
    sure = ''; const g = N.procs.get(n); if (!g) return;
    work('Closing ' + n, async () => { await ps(`$p=Get-Process -Id ${g.ids.join(',')} -EA 0;$p|%{[void]$_.CloseMainWindow()};Start-Sleep 2;$p|?{!$_.HasExited -and !$_.MainWindowHandle}|Stop-Process -Force -EA 0`); log(`Closed ${n}.`); say(`Asked ${n} to close. It may ask you to save first.`); });
  };

  // ---------- storage ----------
  const DISKPS = `$o=@();Get-Volume -EA 0|?{$_.DriveLetter -and $_.DriveType -eq 'Fixed'}|Sort-Object DriveLetter|%{$h='';$m='';$n='';try{$p=Get-Partition -DriveLetter $_.DriveLetter -EA Stop|Get-Disk -EA Stop|Get-PhysicalDisk -EA Stop|Select-Object -First 1;$h=[string]$p.HealthStatus;$m=[string]$p.MediaType;$n=[string]$p.FriendlyName}catch{};$o+=[pscustomobject]@{l=[string]$_.DriveLetter;v=[string]$_.FileSystemLabel;t=[int64]$_.Size;f=[int64]$_.SizeRemaining;h=$h;m=$m;n=$n}};ConvertTo-Json -Compress -InputObject @($o)`;
  let disks = [], big = null, bigRoot = '', gsize = null, dl = null, dsel = new Set, old = null;
  const readDisks = async () => { disks = json(await ps(DISKPS)) || []; const r = await ps(`$p="$env:SystemDrive\\Windows.old";if(Test-Path $p){'yes'}else{'no'}`); old = /yes/.test(r.out); };
  const drawStore = () => {
    $('dsk').innerHTML = disks.length ? disks.map(d => { const p = d.t ? d.f / d.t * 100 : 0, bad = d.h && d.h !== 'Healthy'; return row(`${d.l}: ${d.v}`, [d.n, `${mb(d.f)} free of ${mb(d.t)}`].filter(Boolean).join(' · '), `<span class="row" style="flex-wrap:nowrap"><span class="tag ${bad ? 'warn' : 't-ok'}">${bad ? 'Drive problem' : d.h ? 'Healthy' : 'Health unknown'}</span>${p < 10 ? '<span class="tag t-org">Almost full</span>' : ''}${/ssd/i.test(d.m) ? `<button data-trim="${d.l}" ${off()}>Run TRIM</button>` : ''}</span>`); }).join('') : `<p>${N.live ? 'Reading…' : 'Install the app to see your drives.'}</p>`;
    const roots = [['~', 'Your user folder'], ...disks.map(d => [d.l + ':\\', `Drive ${d.l}:`])];
    if ($('bigr').options.length !== roots.length) $('bigr').innerHTML = roots.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
    $('biggo').disabled = $('gszgo').disabled = $('dlgo').disabled = !N.live || !!N.busy;
    const line = (x, n) => row(n, x.p, `<span class="row" style="flex-wrap:nowrap"><b>${mb(x.s)}</b><button data-show="${esc(x.p)}">Show</button></span>`), base = p => p.split(/[\\/]/).filter(Boolean).pop();
    $('bigl').innerHTML = !big ? '' : `<h4><b>Largest folders</b></h4>${big.dirs.map(x => line(x, base(x.p))).join('')}<h4><b>Largest files</b></h4>${big.files.map(x => line(x, base(x.p))).join('') || '<p>Nothing over 50 MB.</p>'}${big.skipped ? `<p>${big.skipped} folders could not be opened and are not counted.</p>` : ''}`;
    $('gszl').innerHTML = !gsize ? '' : gsize.length ? gsize.map(x => line(x, x.n)).join('') : '<p>No games with a known folder found.</p>';
    $('dll').innerHTML = !dl ? '' : dl.length ? dl.map(x => `<label class="it"><input type="checkbox" data-dl="${esc(x.n)}" ${dsel.has(x.n) ? 'checked' : ''}><span></span><span><strong style="overflow-wrap:anywhere">${esc(x.n)}</strong><small>Last changed ${new Date(x.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</small></span><span class="nums"><b>${mb(x.s)}</b></span></label>`).join('') : '<p>No files older than three months in Downloads.</p>';
    const sum = (dl || []).filter(x => dsel.has(x.n)).reduce((a, x) => a + x.s, 0);
    $('dldel').hidden = !dl?.length; $('dldel').disabled = !!N.busy || !dsel.size; $('dldel').textContent = dsel.size ? `Move ${dsel.size} to the Recycle Bin (${mb(sum)})` : 'Move to the Recycle Bin';
    $('oldn').textContent = !N.live ? 'Install the app to check.' : old == null ? 'Reading…' : old ? 'Windows.old was found. It is your previous Windows version and often takes 10 to 30 GB.' : 'No old Windows version found. Leftover update files can still be removed.';
    $('oldgo').disabled = !N.live || !!N.busy || old == null; $('oldgo').textContent = sure === 'old' ? 'Confirm: remove for good' : 'Remove old Windows files'; $('oldgo').classList.toggle('warn', sure === 'old');
  };
  $('biggo').onclick = () => work('Looking for large files', async () => { bigRoot = $('bigr').value; big = await N.dt.disk.walk(bigRoot); });
  $('gszgo').onclick = () => work('Measuring your games', async () => { const l = N.games.filter(g => g.p); gsize = []; for (const g of l) gsize.push({ n: g.n, p: g.p, s: (await N.dt.disk.walk(g.p)).total }); gsize.sort((a, b) => b.s - a.s); });
  $('dlgo').onclick = () => work('Reading Downloads', async () => { dl = await N.dt.disk.oldDownloads(90); dsel.clear(); });
  $('dll').onchange = e => { const n = e.target.dataset.dl; if (n) { e.target.checked ? dsel.add(n) : dsel.delete(n); drawStore(); } };
  $('dldel').onclick = () => work('Moving files to the Recycle Bin', async () => { const n = await N.dt.disk.trashDownloads([...dsel]); dl = await N.dt.disk.oldDownloads(90); dsel.clear(); const m = `Moved ${n} ${n === 1 ? 'file' : 'files'} to the Recycle Bin.`; log(m); say(m); });
  $('oldgo').onclick = () => {
    if (sure !== 'old') { sure = 'old'; return drawStore(); } sure = '';
    // Windows' own Disk Cleanup does the work, limited to these three groups
    work('Removing old Windows files. This can take several minutes', async () => {
      const k = `$k='HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VolumeCaches\\';$l='Previous Installations','Temporary Setup Files','Update Cleanup';`;
      const r = await psAdmin(k + `foreach($n in $l){if(Test-Path ($k+$n)){Set-ItemProperty ($k+$n) StateFlags0077 2 -Type DWord}};Start-Process cleanmgr.exe '/sagerun:77' -Wait;foreach($n in $l){Remove-ItemProperty ($k+$n) StateFlags0077 -EA 0}`);
      if (r.code === 1223) throw new Error('Admin permission was not given, so nothing was removed.');
      await readDisks(); const m = old ? 'Windows kept some of the old files. Restart and try again.' : 'Old Windows files are removed.'; log(m); say(m);
    });
  };
  document.addEventListener('click', e => {
    const d = e.target.closest('button')?.dataset; if (!d) return;
    if (d.show) N.dt?.shell.showItemInFolder(d.show);
    else if (d.trim) work('Running TRIM', async () => { const r = await psAdmin(`Optimize-Volume -DriveLetter ${d.trim} -ReTrim -EA Stop`); if (r.code) throw new Error(r.code === 1223 ? 'Admin permission was not given.' : 'This drive does not support TRIM.'); const m = `TRIM is done on ${d.trim}:.`; log(m); say(m); });
    else if (d.ms) N.proc('explorer.exe', ['ms-settings:' + d.ms]).catch(x => say(x.message));
  });

  // ---------- weekly clean-up ----------
  let week = get('nero_week', { on: false, t: 0 });
  $('weekon').onclick = () => { week = { on: !week.on, t: week.t }; set('nero_week', week); N.draw(); };
  const weekly = async () => { if (!week.on || Date.now() - week.t < 6048e5) return; await work('Weekly clean-up', async () => { await N.cleanRun(x => x.def && !x.adm && x.k !== 'bin' && !x.lock); week.t = Date.now(); set('nero_week', week); }); };

  // ---------- PC check ----------
  const CHECKPS = String.raw`Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class NeroHz{
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]public struct DM{[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string n;public short sv,dv,sz,de;public int f,x,y,o,fo;public short c,d,yr,tt,co;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string fn;public short lp;public int bpp,w,h,fl,hz,i1,i2,i3,i4,i5,i6,i7,i8;}
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern bool EnumDisplaySettingsW(string d,int m,ref DM o);
public static int[] Get(string d){DM m=new DM();m.sz=(short)Marshal.SizeOf(typeof(DM));if(!EnumDisplaySettingsW(d,-1,ref m))return new int[]{0,0,0,0};int w=m.w,h=m.h,hz=m.hz,mx=hz;for(int i=0;EnumDisplaySettingsW(d,i,ref m);i++)if(m.w==w&&m.h==h&&m.hz>mx)mx=m.hz;return new int[]{w,h,hz,mx};}}
'@
Add-Type -AssemblyName System.Windows.Forms
$s=@([Windows.Forms.Screen]::AllScreens|%{$r=[NeroHz]::Get($_.DeviceName);[pscustomobject]@{w=$r[0];h=$r[1];hz=$r[2];max=$r[3]}})
$m=@(Get-CimInstance Win32_PhysicalMemory -EA 0|%{[pscustomobject]@{r=[int]$_.Speed;c=[int]$_.ConfiguredClockSpeed;t=[int]$_.SMBIOSMemoryType}})
$b=$null;if(Get-Command nvidia-smi -EA 0){$x=(& nvidia-smi -q -d MEMORY 2>$null) -join ' ';$v=[regex]::Match($x,'FB Memory Usage\s+Total\s+:\s+(\d+)').Groups[1].Value;$a=[regex]::Match($x,'BAR1 Memory Usage\s+Total\s+:\s+(\d+)').Groups[1].Value;if($v -and $a){$b=[pscustomobject]@{v=[int]$v;a=[int]$a}}}
ConvertTo-Json -Compress -Depth 4 -InputObject @{s=$s;m=$m;b=$b}`;
  let chk = null, hot = { g: 0, c: 0, l: 0 }, heat = '';
  const readCheck = async () => { chk = obj(await ps(CHECKPS)) || { s: [], m: [], b: null }; };
  // three minutes of quiet between warnings, and only after 20 seconds of real heat
  let lastHeat = 0;
  const heatTick = () => {
    const s = N.stats; if (!s) return; hot.g = s.gt >= 86 ? hot.g + 1 : 0; hot.c = s.ct >= 95 ? hot.c + 1 : 0; hot.l = s.lim > 0 && s.lim < 80 && s.cpu > 40 ? hot.l + 1 : 0;
    heat = hot.g >= 10 ? `The graphics card is at ${s.gt}°. It slows down to protect itself.` : hot.c >= 10 ? `The processor is at ${s.ct}°. It slows down to protect itself.` : hot.l >= 10 ? `The processor is held back to ${s.lim}% by heat or a power limit.` : '';
    if (heat && Date.now() - lastHeat > 18e4) { lastHeat = Date.now(); log(heat); notify('Your PC is running hot', heat); }
  };
  const checks = () => {
    const F = [];
    if (chk) {
      chk.s.forEach((s, i) => { if (s.hz > 1) F.push(s.max > s.hz + 1 ? ['w', `Screen ${i + 1} runs at ${s.hz} Hz but can do ${s.max} Hz`, 'display-advanced', 'Change it'] : ['o', `Screen ${i + 1} runs at its highest rate, ${s.hz} Hz`]); });
      const m = chk.m.filter(x => x.c), r = Math.max(...m.map(x => x.r)), c = Math.min(...m.map(x => x.c)), base = { 26: 2666, 34: 4800 }[m[0]?.t];
      if (!m.length) F.push(['o', 'Windows does not report the memory speed on this PC']);
      else if (r > c + 50) F.push(['w', `Memory runs at ${c} MT/s but is made for ${r}. Turn on XMP or EXPO in the BIOS`]);
      else if (base && c <= base) F.push(['w', `Memory runs at the standard ${c} MT/s. If the box says more, turn on XMP or EXPO in the BIOS`]);
      else F.push(['o', `Memory runs at ${c} MT/s`]);
      if (chk.b) F.push(chk.b.a >= chk.b.v * .5 ? ['o', 'Resizable BAR is on'] : ['w', 'Resizable BAR is off. Turn it on in the BIOS, often next to Above 4G Decoding']);
      else F.push(['o', 'Resizable BAR can only be read on NVIDIA cards. On AMD, look for Smart Access Memory in AMD Software']);
    }
    const g = N.hw?.gpu?.[0], ag = g?.d ? Math.floor((Date.now() - new Date(g.d)) / 864e5) : null;
    if (ag != null) F.push(ag > 180 ? ['w', `Graphics driver is ${Math.floor(ag / 30)} months old. Update it from NVIDIA, AMD or Intel`] : ['o', `Graphics driver is ${ag} days old`]);
    for (const d of disks) { if (d.h && d.h !== 'Healthy') F.push(['w', `Drive ${d.l}: reports a problem. Back up your files now`]); else if (d.t && d.f / d.t < .1) F.push(['w', `Drive ${d.l}: is almost full`]); }
    if (disks.length && disks.every(d => !d.h || d.h === 'Healthy')) F.push(['o', 'No drive reports a problem']);
    const s = N.stats; if (s) F.push(heat ? ['w', heat] : s.gt != null || s.ct != null ? ['o', `Temperatures are fine${s.gt != null ? `, graphics card ${s.gt}°` : ''}${s.ct != null ? `, processor ${s.ct}°` : ''}`] : ['o', 'This PC does not share its temperatures with Windows']);
    return F;
  };
  const drawCheck = () => {
    const F = N.live ? checks() : [], w = F.filter(x => x[0] === 'w').length;
    $('chkh').textContent = !N.live ? 'Install the app to check your PC' : !chk ? 'Checking your PC' : w ? `Found ${w} ${w === 1 ? 'thing' : 'things'} worth fixing` : 'Everything looks good'; $('chkgo').disabled = !N.live || !!N.busy;
    $('chkl').innerHTML = F.sort((a, b) => (b[0] === 'w') - (a[0] === 'w')).map(([k, t, ms, l]) => `<div class="frow ${k}"><i>${k === 'w' ? '!' : '✓'}</i><span>${esc(t)}</span>${ms ? `<button data-ms="${ms}" style="margin-left:auto">${l}</button>` : ''}</div>`).join('');
  };
  $('chkgo').onclick = () => work('Checking your PC', () => Promise.all([readCheck(), readDisks(), N.readInfo()]));

  return {
    draw() { drawMem(); drawStore(); drawCheck(); $('weekon').setAttribute('aria-checked', week.on); $('weekn').textContent = week.t ? `Last run ${new Date(week.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.` : 'Not run yet.'; },
    show(v) { sure = ''; if (!N.live || N.busy) return; if (v === 'c-mem' && !mem) work('Reading your memory', readMem); else if (v === 'c-store' && !disks.length) work('Reading your drives', readDisks); else if (v === 'check' && !chk) $('chkgo').onclick(); },
    tick() { sample(); heatTick(); },
    ready: weekly,
    find: () => N.live && chk ? checks().filter(x => x[0] === 'w').map(([k, t]) => [k, t, 'check', 'PC check']) : [],
  };
});
