// Macro editor, safety keys, double-click filter and Fortnite presets. The playing itself happens in helper/input.cs.
(window.NX ||= []).push(N => {
  const { $, esc, say, log } = N;
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  // ---------- keys: page name to keyboard scan code ----------
  const SC = {}; const seq = (from, names) => names.split(' ').forEach((n, i) => { if (n !== '-') SC[n] = from + i; });
  seq(0x01, 'Escape Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Enter ControlLeft KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Backquote ShiftLeft Backslash KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight NumpadMultiply AltLeft Space CapsLock F1 F2 F3 F4 F5 F6 F7 F8 F9 F10');
  seq(0x47, 'Numpad7 Numpad8 Numpad9 NumpadSubtract Numpad4 Numpad5 Numpad6 NumpadAdd Numpad1 Numpad2 Numpad3 Numpad0 NumpadDecimal - - IntlBackslash F11 F12'); seq(0x64, 'F13 F14 F15 F16 F17 F18 F19 F20 F21 F22 F23'); SC.F24 = 0x76;
  Object.assign(SC, { NumpadEnter: 0xE01C, ControlRight: 0xE01D, NumpadDivide: 0xE035, AltRight: 0xE038, Home: 0xE047, ArrowUp: 0xE048, PageUp: 0xE049, ArrowLeft: 0xE04B, ArrowRight: 0xE04D, End: 0xE04F, ArrowDown: 0xE050, PageDown: 0xE051, Insert: 0xE052, Delete: 0xE053 });
  console.assert(SC.Space === 0x39 && SC.F10 === 0x44 && SC.Numpad7 === 0x47 && SC.F12 === 0x58 && SC.KeyM === 0x32, 'scan codes');
  const MB = { Mouse0: [1, 'Left click'], Mouse1: [3, 'Middle click'], Mouse2: [2, 'Right click'], Mouse3: [4, 'Side button back'], Mouse4: [5, 'Side button forward'] };
  const PAD = { A: 12, B: 13, X: 14, Y: 15, LB: 8, RB: 9, LT: 16, RT: 17, Back: 5, Start: 4, 'Left stick': 6, 'Right stick': 7, 'D-pad up': 0, 'D-pad down': 1, 'D-pad left': 2, 'D-pad right': 3 }, PADB = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'Left stick', 'Right stick', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];
  const isKey = c => Object.hasOwn(SC, c) && c !== 'F9' && c !== 'F10', isBtn = c => Object.hasOwn(MB, c), isPad = c => c.startsWith('Pad:') && Object.hasOwn(PAD, c.slice(4));
  const nice = c => !c ? 'Not set' : isBtn(c) ? MB[c][1] : c.startsWith('Pad:') ? 'Controller ' + c.slice(4) : c.replace(/^Key|^Digit/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace('Control', 'Ctrl');

  // ---------- macros ----------
  const MODES = { once: 'Once per press', hold: 'Repeat while held', toggle: 'Press to start, press again to stop', keep: 'Hold down until I let go' };
  const num = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.round(+v))) : d, uid = () => 'm' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  const cleanStep = s => s?.t === 'press' && typeof s.c === 'string' && (isKey(s.c) || isBtn(s.c)) ? { t: 'press', c: s.c, a: ['tap', 'down', 'up'].includes(s.a) ? s.a : 'tap', h: num(s.h, 1, 60000, 20) } : s?.t === 'move' ? { t: 'move', x: num(s.x, -5000, 5000, 0), y: num(s.y, -5000, 5000, 0) } : s?.t === 'scroll' ? { t: 'scroll', n: num(s.n, -50, 50, 1) } : s?.t === 'wait' ? { t: 'wait', ms: num(s.ms, 1, 60000, 50) } : null;
  const list = l => (Array.isArray(l) ? l : []).slice(0, 200).map(cleanStep).filter(Boolean);
  // everything that comes from storage or a shared file goes through here
  const clean = m => ({ id: /^m[a-z0-9]{4,24}$/.test(m?.id) ? m.id : uid(), name: String(m?.name || 'Macro').slice(0, 60), on: m?.on === true, trig: typeof m?.trig === 'string' && (isKey(m.trig) || isBtn(m.trig) || isPad(m.trig)) ? m.trig : '', mode: Object.hasOwn(MODES, m?.mode) ? m.mode : 'once', gap: num(m?.gap, 5, 60000, 50), block: m?.block !== false, steps: list(m?.steps), rel: list(m?.rel), fn: m?.fn === true });
  let S = { on: false, guard: true, ok: false, fon: false, fms: 40, fbtn: [0], ...get('nero_macros', {}) }; S.list = (S.list || []).slice(0, 100).map(clean); S.binds ||= {};
  let state = 'off', runId = '', blocked = 0, inFn = false, ed = null, cap = null, sent = '';
  const save = () => put('nero_macros', S);

  const code = c => isBtn(c) ? ['B', 'b', MB[c][0]] : ['K', 'k', SC[c]];
  const pack = l => l.flatMap(s => { if (s.t === 'wait') return ['d:' + s.ms]; if (s.t === 'move') return [`m:${s.x}:${s.y}`]; if (s.t === 'scroll') return ['s:' + s.n]; const [d, u, c] = code(s.c); return s.a === 'down' ? [`${d}:${c}`] : s.a === 'up' ? [`${u}:${c}`] : [`${d}:${c}`, 'd:' + s.h, `${u}:${c}`]; }).join(',') || '-';
  const line = m => { const t = !m.trig ? 'x 0' : isPad(m.trig) ? 'p ' + PAD[m.trig.slice(4)] : isBtn(m.trig) ? 'm ' + MB[m.trig][0] : 'k ' + SC[m.trig]; return `macro ${m.id} ${m.mode} ${t} ${m.gap} ${m.block ? 1 : 0} ${pack(m.steps)} ${pack(m.rel)}`; };
  console.assert(line(clean({ id: 'mtest1', trig: 'F8', steps: [{ t: 'press', c: 'KeyK', a: 'tap', h: 20 }, { t: 'wait', ms: 5 }] })) === 'macro mtest1 once k 66 50 1 K:37,d:20,k:37,d:5 -', 'macro lines');
  const mine = () => N.RANK[N.ED] >= 2, ready = () => S.list.filter(m => m.on && m.trig && m.steps.length);
  // the helper only runs while macros or the click filter are switched on
  const sync = async () => {
    if (!N.dt?.macros || !mine()) return;
    const l = S.on && !(S.guard && inFn) ? ready() : [], f = S.fon ? `filter ${S.fms} ${S.fbtn.reduce((a, b) => a | 1 << MB['Mouse' + b][0], 0)}` : 'filter 0 0', all = ['begin', ...l.map(line), 'commit', 'on ' + (l.length ? 1 : 0), f], t = all.join('\n');
    if (t === sent || !sent && !l.length && !S.fon) return; sent = t;
    try { await N.dt.macros.send(all); } catch (e) { sent = ''; S.on = S.fon = false; save(); say(e.message); draw(); }
  };
  window.desktop?.macros?.on(t => {
    const [k, v] = t.split(' ');
    if (k === 'state') { state = v; if (v === 'paused') say('Macros are paused. Press F9 to go on.'); if (v === 'on' && S.on) say('Macros are on.'); if (v === 'stopped') { S.on = false; save(); log('F10 stopped all macros.'); say('All macros are stopped.'); sync(); } }
    else if (k === 'run') runId = v; else if (k === 'end') { if (runId === v) runId = ''; } else if (k === 'blocked') blocked++; else if (k === 'gone') { state = 'off'; sent = ''; if (S.on || S.fon) { S.on = S.fon = false; save(); say('The macro helper stopped. Your antivirus may have blocked it.'); } }
    draw();
  });

  // ---------- press a key to choose it ----------
  const listen = (f, pad) => { cap = { f, pad, t: Date.now() }; draw(); };
  const got = c => { const f = cap.f; cap = null; if (c) f(c); draw(); };
  addEventListener('keydown', e => { if (!cap) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'F9' || e.code === 'F10') return say('F9 and F10 are kept as safety keys.'); if (isKey(e.code)) got(e.code); else say('That key can not be used.'); }, true);
  addEventListener('mousedown', e => { if (!cap || Date.now() - cap.t < 250) return; e.preventDefault(); e.stopImmediatePropagation(); const c = 'Mouse' + e.button; if (cap.pad && c === 'Mouse0') { got(''); return say('The left mouse button can not be a trigger.'); } got(c); }, true);
  setInterval(() => { if (!cap?.pad) return; for (const p of navigator.getGamepads?.() || []) { const i = p?.buttons.findIndex(b => b.pressed); if (i >= 0 && PADB[i]) return got('Pad:' + PADB[i]); } }, 60);

  // ---------- editor ----------
  const NEWS = { press: { t: 'press', c: 'KeyE', a: 'tap', h: 20 }, click: { t: 'press', c: 'Mouse0', a: 'tap', h: 20 }, move: { t: 'move', x: 100, y: 0 }, scroll: { t: 'scroll', n: 1 }, wait: { t: 'wait', ms: 50 } };
  const box = (i, k, v, l, u) => `<label>${l}<input type="number" data-f="${i}:${k}" value="${v}">${u || ''}</label>`;
  const stepRow = (s, i, n) => `<div class="mstep"><b>${i + 1}</b>` + (s.t === 'press' ? `<button data-cap="${i}">${cap?.i === i ? 'Press a key or button' : esc(nice(s.c))}</button><select data-f="${i}:a" aria-label="How">${[['tap', 'Press and let go'], ['down', 'Hold down'], ['up', 'Let go']].map(([v, t]) => `<option value="${v}" ${s.a === v ? 'selected' : ''}>${t}</option>`).join('')}</select>${s.a === 'tap' ? box(i, 'h', s.h, 'for', 'ms') : ''}` : s.t === 'move' ? `<span>Move mouse</span>${box(i, 'x', s.x, 'right')}${box(i, 'y', s.y, 'down')}` : s.t === 'scroll' ? `<span>Scroll</span>${box(i, 'n', s.n, 'up', 'steps')}` : `<span>Wait</span>${box(i, 'ms', s.ms, '', 'ms')}`)
    + `<span class="mbtn"><button data-up="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button><button data-dn="${i}" aria-label="Move down" ${i < n - 1 ? '' : 'disabled'}>↓</button><button data-rm="${i}" aria-label="Remove step">×</button></span></div>`;
  const all = () => ed ? [...ed.steps, ...ed.rel] : [];
  const drawEd = () => {
    $('medit').hidden = !ed; if (!ed) return; if (document.activeElement !== $('mname')) $('mname').value = ed.name;
    $('mtrig').textContent = cap?.trig ? 'Press a key, mouse or controller button' : nice(ed.trig); $('mmode').innerHTML = Object.entries(MODES).map(([v, t]) => `<option value="${v}" ${ed.mode === v ? 'selected' : ''}>${t}</option>`).join('');
    $('mgapl').hidden = !/hold|toggle/.test(ed.mode); if (document.activeElement !== $('mgap')) $('mgap').value = ed.gap; $('mblock').setAttribute('aria-checked', !ed.block);
    if (!$('msteps').contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') $('msteps').innerHTML = ed.steps.map((s, i) => stepRow(s, i, ed.steps.length)).join('') + (ed.rel.length ? '<p>When you let go:</p>' + ed.rel.map((s, i) => stepRow(s, i + ed.steps.length, 0)).join('') : '') || '<p>Add the first step below.</p>';
    $('mtest').disabled = !N.dt?.macros || !all().length;
  };
  const edit = m => { ed = structuredClone(m); draw(); $('medit').scrollIntoView({ block: 'nearest' }); };
  const at = i => i < ed.steps.length ? [ed.steps, i] : [ed.rel, i - ed.steps.length];
  $('mname').oninput = e => { ed.name = e.target.value; }; $('mmode').onchange = e => { ed.mode = e.target.value; draw(); }; $('mgap').oninput = e => { ed.gap = num(e.target.value, 5, 60000, 50); };
  $('mblock').onclick = () => { ed.block = !ed.block; draw(); }; $('mtrig').onclick = () => { listen(c => { ed.trig = c; }, true); cap.trig = true; draw(); };
  $('madd').onclick = e => { const t = e.target.dataset?.add; if (t) { ed.steps.push({ ...NEWS[t] }); draw(); } };
  $('msteps').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; const i = +(d.cap ?? d.up ?? d.dn ?? d.rm), [l, j] = at(i); if (d.cap) { listen(c => { l[j].c = c; }); cap.i = i; } else if (d.rm) l.splice(j, 1); else { const k = d.up ? j - 1 : j + 1; if (l[k]) [l[j], l[k]] = [l[k], l[j]]; } draw(); };
  $('msteps').oninput = e => { const f = e.target.dataset?.f; if (!f) return; const [i, k] = f.split(':'), [l, j] = at(+i); l[j][k] = k === 'a' ? e.target.value : +e.target.value; }; $('msteps').onchange = e => { const f = e.target.dataset?.f; if (!f) return; const [l, j] = at(+f.split(':')[0]); l[j] = cleanStep(l[j]); e.target.blur(); draw(); };
  $('msave').onclick = () => { const m = clean(ed), i = S.list.findIndex(x => x.id === m.id); m.on = !!(m.trig && m.steps.length) && (i < 0 || S.list[i].on); i < 0 ? S.list.push(m) : S.list[i] = m; ed = null; save(); sync(); draw(); say(m.trig ? 'Macro saved.' : 'Macro saved. Give it a trigger to use it.'); };
  $('mcancel').onclick = () => { ed = null; draw(); }; $('mnew').onclick = () => edit(clean({ name: 'New macro' }));
  $('mtest').onclick = async () => {
    const m = clean({ ...ed, id: 'mtestrun' }); say('Plays in 3 seconds. Click where you want to try it.');
    try { await N.dt.macros.send(['begin', line(m), 'commit']); } catch (e) { return say(e.message); }
    setTimeout(async () => { await N.dt.macros.send(['test mtestrun']); setTimeout(() => { sent = ' '; sync(); }, 200 + [...m.steps, ...m.rel].reduce((a, s) => a + (s.ms || s.h || 0), 0)); }, 3000);
  };
  let sure = '';
  $('mlist').onclick = e => { const d = e.target.closest('button')?.dataset, m = d && S.list.find(x => x.id === d.id); if (!m) return; if (d.m === 'on') { if (!m.trig || !m.steps.length) return say('Give the macro a trigger and at least one step first.'); m.on = !m.on; } else if (d.m === 'edit') return edit(m); else if (sure !== m.id) { sure = m.id; return draw(); } else { S.list = S.list.filter(x => x !== m); sure = ''; } save(); sync(); draw(); };
  $('mon').onclick = () => { S.on = !S.on; save(); sync(); draw(); if (S.on && !ready().length) say('Switch on at least one macro with a trigger.'); };
  $('mguard').onclick = () => { if (S.guard && !S.ok) { $('mfn').scrollIntoView({ block: 'center' }); return say('Read the warning at the Fortnite presets first.'); } S.guard = !S.guard; save(); sync(); draw(); };

  // ---------- double-click filter ----------
  $('fon').onclick = () => { S.fon = !S.fon; blocked = 0; save(); sync(); draw(); }; $('fms').oninput = e => { S.fms = num(e.target.value, 10, 120, 40); $('fmsv').textContent = S.fms + ' ms'; }; $('fms').onchange = () => { save(); sync(); };
  $('fbtn').onclick = e => { const b = e.target.dataset?.fb; if (b == null) return; S.fbtn = S.fbtn.includes(+b) ? S.fbtn.filter(x => x !== +b) : [...S.fbtn, +b]; save(); sync(); draw(); };

  // ---------- Fortnite presets: made as normal macros you can change ----------
  const BD = { edit: ['Edit', 'KeyF'], select: ['Select tile or place', 'Mouse0'], reset: ['Reset edit', 'Mouse2'], use: ['Use or pick up', 'KeyE'], pickaxe: ['Pickaxe', 'Digit1'], weapon: ['Weapon', 'Digit2'], wall: ['Wall', 'KeyZ'], floor: ['Floor', 'KeyX'], stairs: ['Stairs', 'KeyC'], cone: ['Cone', 'KeyV'], jump: ['Jump', 'Space'], crouch: ['Crouch', 'ControlLeft'] };
  const bind = k => S.binds[k] && (isKey(S.binds[k]) || isBtn(S.binds[k])) ? S.binds[k] : BD[k][1], tap = k => ({ t: 'press', c: bind(k), a: 'tap', h: 20 }), w = ms => ({ t: 'wait', ms }), seqs = (...k) => k.flatMap((x, i) => i ? [w(25), tap(x)] : [tap(x)]);
  const PRE = [['Double edit', 'Two edits in one press.', () => ({ steps: seqs('edit', 'select', 'edit', 'edit', 'select', 'edit') })], ['Reset edit', 'Opens the edit, resets it and confirms.', () => ({ steps: seqs('edit', 'reset', 'edit') })], ['Normal edit', 'Opens the edit, picks one tile and confirms.', () => ({ steps: seqs('edit', 'select', 'edit') })],
    ['Drag edit', 'Opens the edit and holds select until you let go.', () => ({ mode: 'keep', steps: [tap('edit'), w(25), { t: 'press', c: bind('select'), a: 'down' }], rel: [{ t: 'press', c: bind('select'), a: 'up' }, w(25), tap('edit')] })], ['Fast loot', 'Repeats pick up while held.', () => ({ mode: 'hold', gap: 40, steps: seqs('use') })], ['Build pullout', 'Takes out a wall and places it.', () => ({ steps: seqs('wall', 'select') })],
    ['Pickaxe pullout', 'Switches to the pickaxe.', () => ({ steps: seqs('pickaxe') })], ['Elevator 90s', 'Jump, floor and stairs while held.', () => ({ mode: 'hold', gap: 250, steps: seqs('jump', 'floor', 'select', 'stairs', 'select') })], ['Instant build', 'Places right after you press a build key. Makes one macro for each build key.', () => ['wall', 'floor', 'stairs', 'cone'].map(k => ({ name: 'Instant build: ' + BD[k][0].toLowerCase(), trig: bind(k), block: false, mode: 'hold', gap: 40, steps: [w(20), tap('select')] }))],
    ['Wall retake', 'Keeps placing a wall while held.', () => ({ mode: 'hold', gap: 30, steps: seqs('wall', 'select') })], ['Prefire', 'Switches to your weapon and shoots.', () => ({ steps: [tap('weapon'), w(60), tap('select')] })], ['Pain mantle', 'Jump, crouch and jump again.', () => ({ steps: [tap('jump'), w(40), tap('crouch'), w(30), tap('jump')] })]];
  $('mok').onclick = () => { if (!$('mread').checked) return say('Tick the box first.'); S.ok = true; S.guard = false; save(); sync(); log('Fortnite presets were turned on after the ban warning.'); draw(); };
  $('mpre').onclick = e => { const i = e.target.dataset?.pre; if (i == null) return; const [name, , f] = PRE[i]; for (const m of [f()].flat()) S.list.push(clean({ name, fn: true, ...m, on: false })); save(); draw(); say('Added. Set a trigger, then switch it on.'); $('mlist').scrollIntoView({ block: 'nearest' }); };
  $('mbind').onclick = e => { const k = e.target.closest('button')?.dataset.bind; if (k) { listen(c => { S.binds[k] = c; save(); }); cap.bind = k; draw(); } };

  const draw = () => {
    const run = S.on && state === 'on'; $('mon').setAttribute('aria-checked', S.on); $('mguard').setAttribute('aria-checked', S.guard); $('mon').disabled = $('fon').disabled = !N.dt?.macros;
    $('mst').textContent = !N.dt?.macros ? 'Preview' : !S.on ? 'Off' : S.guard && inFn ? 'Off while Fortnite runs' : state === 'paused' ? 'Paused' : run ? 'On' : 'Waiting'; $('mst').className = 'tag ' + (run ? 't-ok' : S.on ? 't-org' : 't-mut');
    $('mlist').innerHTML = S.list.length ? S.list.map(m => `<div class="it" style="cursor:default;grid-template-columns:minmax(0,1fr) auto"><span><strong>${esc(m.name)}</strong>${m.fn ? '<span class="tag t-org">Fortnite, ban risk</span>' : ''}${runId === m.id ? '<span class="tag t-ok">Playing</span>' : ''}<small>${esc(nice(m.trig))} · ${MODES[m.mode]} · ${m.steps.length + m.rel.length} steps</small></span><span class="row" style="flex-wrap:nowrap"><button data-m="edit" data-id="${m.id}">Edit</button><button data-m="del" data-id="${m.id}" class="${sure === m.id ? 'warn' : ''}">${sure === m.id ? 'Confirm' : 'Delete'}</button><button role="switch" class="sw" data-m="on" data-id="${m.id}" aria-checked="${m.on}" aria-label="${esc(m.name)}"><i></i></button></span></div>`).join('') : '<p>No macros yet.</p>';
    drawEd(); $('fon').setAttribute('aria-checked', S.fon); $('fms').value = S.fms; $('fmsv').textContent = S.fms + ' ms'; for (const b of $('fbtn').children) b.setAttribute('aria-pressed', S.fbtn.includes(+b.dataset.fb)); $('fcnt').textContent = S.fon ? `Blocked ${blocked} accidental ${blocked === 1 ? 'click' : 'clicks'}.` : '';
    $('mwarn').hidden = S.ok; $('mpres').hidden = !S.ok; if (!S.ok) return;
    $('mbind').innerHTML = Object.entries(BD).map(([k, [n]]) => `<button data-bind="${k}"><span>${n}</span><b>${cap?.bind === k ? 'Press a key' : esc(nice(bind(k)))}</b></button>`).join('');
    $('mpre').innerHTML = PRE.map(([n, d], i) => `<div class="prow"><span><b>${n}</b><small>${d}</small></span><button data-pre="${i}">Add</button></div>`).join('');
  };
  return { draw, show() { sure = ''; cap = null; }, ready: sync, tick() { const f = [...N.procs.keys()].some(n => /^FortniteClient/i.test(n)); if (f !== inFn) { inFn = f; sync(); if (f && S.on && S.guard) say('Macros are off while Fortnite runs.'); } },
    setup: () => ({ macros: S.list }), setupLoad(o) { if (!mine() || !Array.isArray(o.macros)) return; const l = o.macros.slice(0, 100).map(m => ({ ...clean(m), on: false })).filter(m => !S.list.some(x => x.id === m.id)); S.list.push(...l); save(); } };
});
