// Background, setup file and update notice.
(window.NX ||= []).push(N => {
  const { $, esc, say, log } = N;
  const get = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } }, set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

  // ---------- background ----------
  let bg = get('nero_bg', { color: '#000000', dim: 55 });
  const img = () => { try { return localStorage.getItem('nero_bgimg') || ''; } catch { return ''; } };
  const paint = () => {
    const i = img(), d = bg.dim / 100;
    document.body.style.setProperty('background', bg.color, 'important');
    $('bgpic').style.backgroundImage = i ? `linear-gradient(rgba(0,0,0,${d}),rgba(0,0,0,${d})),url(${i})` : '';
    $('bgcol').value = bg.color; $('bgdim').value = bg.dim; $('bgdimv').textContent = bg.dim + '%'; $('bgdim').disabled = $('bgdel').disabled = !i;
  };
  $('bgcol').oninput = e => { bg.color = e.target.value; set('nero_bg', bg); paint(); };
  $('bgdim').oninput = e => { bg.dim = +e.target.value; set('nero_bg', bg); paint(); };
  $('bgadd').onclick = () => $('bgfile').click();
  $('bgdel').onclick = () => { localStorage.removeItem('nero_bgimg'); paint(); };
  $('bgreset').onclick = () => { localStorage.removeItem('nero_bgimg'); bg = { color: '#000000', dim: 55 }; set('nero_bg', bg); paint(); };
  $('bgfile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const b = await createImageBitmap(f), k = Math.min(1, 1920 / Math.max(b.width, b.height)), c = document.createElement('canvas');
      c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      try { localStorage.setItem('nero_bgimg', c.toDataURL('image/jpeg', .82)); } catch { return say('That image is too big. Try a smaller one.'); }
      paint(); say('Background changed.');
    } catch { say('That file could not be opened as an image.'); }
  };
  paint();

  // ---------- setup file ----------
  $('setsave').onclick = () => {
    const o = { app: 'nero-tweaks', v: 1, tweaks: [...N.on], look: { ...bg, stars: { ...N.ST } }, sens: { ...N.sv } };
    for (const x of N.X) Object.assign(o, x.setup?.());
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' })); a.download = 'nero-setup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  };
  $('setload').onclick = () => $('setfile').click();
  $('setfile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let o; try { o = JSON.parse(await f.text()); } catch {} if (o?.app !== 'nero-tweaks') return say('That is not a Nero tweaks setup file.');
    // a shared file only selects things: nothing in Windows changes until you press Apply
    const l = o.look || {}, num = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d;
    if (/^#[0-9a-f]{6}$/i.test(l.color)) bg.color = l.color; bg.dim = num(l.dim, 0, 95, bg.dim); set('nero_bg', bg); paint();
    if (l.stars) { N.ST.on = !!l.stars.on; N.ST.amt = Math.round(num(l.stars.amt, 1, 3, 2)); N.saveST(); N.skInit(); N.skKick(); }
    if (o.sens && N.SG.some(g => g[0] === o.sens.g)) { Object.assign(N.sv, { g: o.sens.g, s: num(o.sens.s, .001, 1000, N.sv.s), d: num(o.sens.d, 50, 64000, N.sv.d), y: Math.round(num(o.sens.y, 0, 2, 1)) }); N.sload(); N.drawSens(); }
    const want = Array.isArray(o.tweaks) ? o.tweaks.filter(i => typeof i === 'string' && Object.hasOwn(N.by, i) && N.allowed(N.by[i])) : null;
    if (want) N.on = new Set([...want, ...[...N.act].filter(i => N.by[i] && !N.allowed(N.by[i]))]);
    for (const x of N.X) x.setupLoad?.(o);
    log('Loaded a setup file.'); say(want ? 'Setup loaded. Look through the tweaks and press Apply.' : 'Setup loaded.'); if (want) location.hash = 'tweaks'; N.draw();
  };

  // ---------- update notice ----------
  let up = get('nero_update', { on: true }), found = null;
  const newer = (a, b) => { const x = String(a).replace(/^v/, '').split('.').map(Number), y = String(b).replace(/^v/, '').split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  console.assert(newer('v1.10.0', '1.9.9') && !newer('1.0.0', '1.0.0') && !newer('v1.0.9', '1.1.0'));
  const look = async loud => {
    if (!N.dt?.latest) return;
    try { const r = await N.dt.latest(); found = newer(r.tag, r.now) ? r : null; $('upver').textContent = `You have version ${r.now}.`; if (loud) say(found ? `Version ${r.tag.replace(/^v/, '')} is out.` : 'You have the newest version.'); }
    catch { if (loud) say('Could not reach GitHub. Try again later.'); }
    N.draw();
  };
  $('upon').onclick = () => { up.on = !up.on; set('nero_update', up); N.draw(); }; $('upnow').onclick = () => look(true); $('uphide').onclick = () => { up.skip = found?.tag; set('nero_update', up); N.draw(); };
  if (up.on) setTimeout(look, 4000);

  return { draw() {
    $('upon').setAttribute('aria-checked', up.on); $('upnow').disabled = !N.dt?.latest;
    $('upbar').hidden = !found || !up.on || up.skip === found.tag; if (found) $('upt').innerHTML = `Version ${esc(found.tag.replace(/^v/, ''))} of Nero tweaks is out.`;
  } };
});
