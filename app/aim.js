// Aim trainer, sensitivity finder and mouse DPI check. The mouse is read raw, so Windows speed and acceleration do not count.
(window.NX ||= []).push(N => {
  const { $, Q, say, log, sgf, scm, sfor, sfmt, sv } = N;
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const lock = async el => { try { await el.requestPointerLock({ unadjustedMovement: true }); } catch { await el.requestPointerLock(); } };
  const MODES = { grid: ['Grid', 'Three targets at once. Hit them as fast as you can.'], flick: ['Flick', 'One small target at a time. Trains fast and exact turns.'], track: ['Tracking', 'Hold the crosshair on a moving target.'] };
  const FOV = 90, RAD = Math.PI / 180, cv = $('atc'), cx = cv.getContext('2d');
  let mode = 'grid', len = 30, hist = get('nero_aim', []), run = null, raf = 0;

  // ---------- trainer ----------
  // where a direction lands on the screen, seen from the camera
  const see = (cam, t, w, h) => { const y = (t.y - cam.y) * RAD, p = t.p * RAD, c = cam.p * RAD, a = Math.cos(p) * Math.cos(y), z = a * Math.cos(c) + Math.sin(p) * Math.sin(c); if (z <= .05) return null; const f = w / 2 / Math.tan(FOV / 2 * RAD); return { x: w / 2 + f * Math.cos(p) * Math.sin(y) / z, y: h / 2 - f * (Math.sin(p) * Math.cos(c) - a * Math.sin(c)) / z, r: f * Math.tan(t.r * RAD) / z }; };
  const apart = (a, b) => Math.acos(Math.min(1, Math.sin(a.p * RAD) * Math.sin(b.p * RAD) + Math.cos(a.p * RAD) * Math.cos(b.p * RAD) * Math.cos((a.y - b.y) * RAD))) / RAD;
  console.assert(Math.abs(see({ y: 0, p: 0 }, { y: 45, p: 0, r: 1 }, 800, 600).x - 800) < .01 && Math.abs(apart({ y: 0, p: 0 }, { y: 10, p: 0 }) - 10) < .01, 'aim math');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const target = r => { const w = r.mode === 'grid' ? [14, 9, 1.7] : [26, 12, 1.2]; let t; do t = { y: rnd(-w[0], w[0]), p: rnd(-w[1], w[1]), r: w[2], t: performance.now() }; while (r.t.some(o => apart(o, t) < 4.5) || apart(r.cam, t) < 3); return t; };
  const make = (m, sec, cm, done) => { const r = { mode: m, sec, deg: 360 / (cm / 2.54 * sv.d), cam: { y: 0, p: 0 }, t: [], hit: 0, miss: 0, times: [], on: 0, all: 0, done, t0: 0 }; if (m === 'track') r.t = [{ y: 0, p: 0, r: 2.2, vy: 18, vp: 4 }]; else for (let i = 0; i < (m === 'grid' ? 3 : 1); i++) r.t.push(target(r)); return r; };
  const paint = r => {
    const d = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); } cx.setTransform(d, 0, 0, d, 0, 0);
    cx.fillStyle = '#101010'; cx.fillRect(0, 0, w, h); cx.strokeStyle = '#222'; cx.beginPath();
    if (r) for (let y = -90; y <= 90; y += 10) { const a = see(r.cam, { y, p: -40, r: 1 }, w, h), b = see(r.cam, { y, p: 40, r: 1 }, w, h); if (a && b) { cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); } } cx.stroke();
    for (const t of r?.t || []) { const s = see(r.cam, t, w, h); if (!s) continue; cx.fillStyle = r.mode === 'track' && apart(r.cam, t) <= t.r ? '#3ddc97' : '#f7f7f7'; cx.beginPath(); cx.arc(s.x, s.y, s.r, 0, 7); cx.fill(); }
    cx.strokeStyle = '#ff5468'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(w / 2 - 7, h / 2); cx.lineTo(w / 2 + 7, h / 2); cx.moveTo(w / 2, h / 2 - 7); cx.lineTo(w / 2, h / 2 + 7); cx.stroke(); cx.lineWidth = 1;
  };
  const result = r => r.mode === 'track' ? { m: r.mode, score: Math.round(r.on / Math.max(1, r.all) * 1000) / 10 } : { m: r.mode, score: Math.round(r.hit / r.sec * 60), acc: Math.round(r.hit / Math.max(1, r.hit + r.miss) * 100), ms: r.times.length ? Math.round(r.times.reduce((a, b) => a + b) / r.times.length) : 0 };
  const loop = now => {
    const r = run; if (!r) return; const dt = Math.min(.05, (now - (r.last || now)) / 1000); r.last = now; const left = r.sec - (now - r.t0) / 1000;
    if (r.mode === 'track') { const t = r.t[0]; if (Math.random() < dt * .9) t.vy = rnd(12, 34) * (Math.random() < .5 ? -1 : 1); if (Math.random() < dt * .9) t.vp = rnd(-9, 9); t.y += t.vy * dt; t.p += t.vp * dt; if (Math.abs(t.y) > 32) t.vy = -Math.sign(t.y) * Math.abs(t.vy); if (Math.abs(t.p) > 12) t.vp = -Math.sign(t.p) * Math.abs(t.vp); r.all += dt; if (apart(r.cam, t) <= t.r) r.on += dt; }
    paint(r); const s = result(r); $('atl').textContent = `${Math.max(0, left).toFixed(0)} s · ` + (r.mode === 'track' ? `${s.score}% on target` : `${r.hit} hits · ${s.acc}%`);
    if (left <= 0) { run = null; if (r.keep) r.done(s); else { document.exitPointerLock(); r.done(s); } return; } raf = requestAnimationFrame(loop);
  };
  const go = r => { cancelAnimationFrame(raf); run = r; r.t0 = r.last = performance.now(); raf = requestAnimationFrame(loop); };
  document.addEventListener('mousemove', e => { if (run && document.pointerLockElement === cv) { const c = run.cam; c.y += e.movementX * run.deg; c.p = Math.max(-60, Math.min(60, c.p - e.movementY * run.deg)); } });
  cv.addEventListener('mousedown', e => { const r = run; if (!r || r.mode === 'track' || e.button || document.pointerLockElement !== cv) return; const i = r.t.findIndex(t => apart(r.cam, t) <= t.r); if (i < 0) return void r.miss++; r.hit++; r.times.push(performance.now() - r.t[i].t); r.t[i] = target(r); });
  const cmNow = () => +sv.s > 0 && +sv.d > 0 ? scm(sgf(sv.g), +sv.s, +sv.d) : 0;
  const begin = async f => { if (!cmNow()) return say('Type in your sensitivity and DPI first.'), location.hash = 'd-sens'; try { await lock(cv); f(); } catch { say('The mouse could not be locked. Click the button again.'); } };
  $('atgo').onclick = () => begin(() => go(make(mode, len, cmNow(), s => { hist.unshift({ ...s, t: Date.now(), sec: len }); hist = hist.slice(0, 100); set('nero_aim', hist); draw(); say(s.m === 'track' ? `${s.score}% on target.` : `${s.score} hits a minute, ${s.acc}% accuracy.`); })));
  $('atm').onclick = e => { const m = e.target.closest('[data-am]')?.dataset.am; if (m) { mode = m; draw(); } }; $('ats').onchange = e => { len = +e.target.value; };

  // ---------- sensitivity finder ----------
  const MUL = [.7, .85, 1, 1.18, 1.4]; let find = null;
  // the best round and its neighbours, weighted by score, so one lucky round does not decide alone
  const best = l => { const s = [...l].sort((a, b) => a.k - b.k), i = s.reduce((b, x, j) => x.v > s[b].v ? j : b, 0), n = s.slice(Math.max(0, i - 1), i + 2), w = n.map(x => Math.max(.01, x.v) ** 4), t = w.reduce((a, b) => a + b); return Math.exp(n.reduce((a, x, j) => a + Math.log(x.k) * w[j], 0) / t); };
  console.assert(Math.abs(best([{ k: .7, v: 1 }, { k: 1, v: 50 }, { k: 1.4, v: 1 }]) - 1) < .01, 'finder math');
  const step = () => {
    const f = find, k = f.todo[f.out.length]; if (k == null) { document.exitPointerLock(); f.cm = f.base * best(f.out); f.done = true; log('Finished the sensitivity finder.'); draw(); location.hash = 'a-find'; return; }
    say(`Round ${f.out.length + 1} of ${MUL.length}`); const r = make('flick', 20, f.base * k, s => { f.out.push({ k, v: s.score * s.acc / 100, s }); if (document.pointerLockElement === cv) step(); else { find = null; draw(); } }); r.keep = true; go(r);
  };
  $('sfgo').onclick = () => { location.hash = 'a-train'; begin(() => { find = { base: cmNow(), out: [], todo: [...MUL].sort(() => Math.random() - .5) }; step(); }); };
  $('sfuse').onclick = () => { const g = sgf(sv.g); sv.s = sfor(g, find.cm, +sv.d); N.sload(); N.drawSens(); say(`Saved. Now set ${sfmt(g, sv.s)} in ${g[1]}.`); draw(); };
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === cv) return; if (run) { run = null; cancelAnimationFrame(raf); if (find && !find.done) find = null; say('Stopped.'); paint(null); $('atl').textContent = ''; draw(); } });

  // ---------- DPI ----------
  const box = $('dpib'); let cnt = null; const dpi = (n, cm) => Math.round(Math.abs(n) / (cm / 2.54)); console.assert(dpi(3150, 10) === 800, 'dpi math');
  box.onpointerdown = async e => { if (e.button || cnt != null) return; try { await lock(box); cnt = 0; $('dpir').textContent = 'Keep holding and move to the mark'; } catch { say('The mouse could not be locked. Click again.'); } };
  document.addEventListener('mousemove', e => { if (cnt != null && document.pointerLockElement === box) { cnt += e.movementX; $('dpin').textContent = dpi(cnt, +$('dpicm').value) || '–'; } });
  const stop = () => { if (cnt == null) return; const v = dpi(cnt, +$('dpicm').value); cnt = null; if (document.pointerLockElement === box) document.exitPointerLock(); if (v < 50) return void ($('dpir').textContent = 'That was too short. Try again.'); $('dpin').textContent = v; $('dpir').textContent = Math.abs(v / sv.d - 1) < .08 ? `Matches the ${sv.d} DPI you typed in.` : `You typed in ${sv.d} DPI. Measure once more, then check your mouse software.`; };
  addEventListener('pointerup', stop); document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== box) stop(); });

  const draw = () => {
    for (const b of Q('[data-am]')) b.setAttribute('aria-pressed', b.dataset.am === mode); $('atd').textContent = MODES[mode][1]; const g = sgf(sv.g), cm = cmNow();
    $('atsens').textContent = cm ? `Turns like ${g[1]} at ${sfmt(g, +sv.s)} and ${sv.d} DPI.` : 'Type in your sensitivity first.';
    const l = hist.filter(x => x.m === mode), top = Math.max(1, ...l.map(x => x.score)), u = mode === 'track' ? '%' : ' hits/min';
    $('ath').innerHTML = l.length ? l.slice(0, 8).map(x => `<div style="--w:${x.score / top * 100}%"><span>${new Date(x.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span><i></i><b>${x.score}${u}</b></div>`).join('') : '<p>No rounds yet.</p>'; $('atb').textContent = l.length ? `Best: ${top}${u}` + (l[0].acc != null ? ` · last round ${l[0].acc}% accuracy, ${l[0].ms} ms per target` : '') : '';
    const f = find?.done ? find : null; $('sfr').hidden = !f;
    if (f) { const v = sfor(g, f.cm, +sv.d); $('sfv').textContent = sfmt(g, v); $('sfu').textContent = `in ${g[1]} at ${sv.d} DPI, ${f.cm.toFixed(1)} cm for a full turn`; const t = Math.max(...f.out.map(x => x.v), 1); $('sfl').innerHTML = [...f.out].sort((a, b) => a.k - b.k).map(x => `<div style="--w:${x.v / t * 100}%"><span>${sfmt(g, sfor(g, f.base * x.k, +sv.d))}</span><i></i><b>${x.s.score} · ${x.s.acc}%</b></div>`).join(''); }
  };
  paint(null);
  return { draw, show(v) { if (v !== 'a-train' && run) document.exitPointerLock(); if (v === 'a-train' && !run) requestAnimationFrame(() => paint(null)); draw(); } };
});
