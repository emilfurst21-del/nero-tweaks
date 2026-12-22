// Shows the app in Swedish by swapping texts as they are drawn, so no page needs to know about languages.
(window.NX ||= []).push(N => {
  const lang = (() => { try { return localStorage.getItem('nero_lang') || (/^sv/i.test(navigator.language) ? 'sv' : 'en'); } catch { return 'en'; } })(), box = N.$('plang');
  box.value = lang; box.onchange = () => { localStorage.setItem('nero_lang', box.value); location.reload(); };
  document.documentElement.lang = lang; if (lang !== 'sv') return {};
  const D = new Map, P = [], safe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const l of window.NERO_SV.split('\n')) { const i = l.indexOf(' | '); if (i < 0) continue; const a = l.slice(0, i).trim(), b = l.slice(i + 3).trim(); if (a.includes('§')) P.push([new RegExp('^' + a.split('§').map(safe).join('(.+?)') + '$'), b]); else D.set(a, b); }
  const memo = new Map, done = new Set;
  const one = s => {
    if (D.has(s)) return D.get(s);
    for (const [r, b] of P) { const m = r.exec(s); if (m) { let i = 0; return b.replace(/§(\d?)/g, (x, n) => { const v = m[n ? +n : ++i]; return D.get(v) ?? v; }); } }
    for (const j of [' · ', ' / ', ': ']) if (s.includes(j)) return s.split(j).map(one).join(j);
    return s;
  };
  const tr = s => { const t = s.replace(/\s+/g, ' ').trim(); if (!/[a-z]{2}/i.test(t) || done.has(t)) return s; let v = memo.get(t); if (v == null) { v = one(t); if (memo.size > 4000) memo.clear(); memo.set(t, v); } if (v === t) return s; if (done.size > 4000) done.clear(); if (!D.has(v)) done.add(v); return s.replace(/^(\s*)[^]*?(\s*)$/, (m, a, z) => a + v + z); };
  const SKIP = 'script,style,pre,input,textarea,[data-raw]', ATTR = ['aria-label', 'placeholder', 'title'];
  const text = n => { if (n.parentElement?.closest(SKIP)) return; const v = tr(n.data); if (v !== n.data) n.data = v; };
  const attrs = e => { for (const a of ATTR) { const o = e.getAttribute?.(a); if (o) { const v = tr(o); if (v !== o) e.setAttribute(a, v); } } };
  const walk = n => { if (n.nodeType === 3) return text(n); if (n.nodeType !== 1) return; attrs(n); for (const e of n.querySelectorAll('[aria-label],[placeholder],[title]')) attrs(e); const w = document.createTreeWalker(n, 4); while (w.nextNode()) text(w.currentNode); };
  const eye = new MutationObserver(l => { for (const m of l) m.type === 'childList' ? m.addedNodes.forEach(walk) : m.type === 'attributes' ? attrs(m.target) : text(m.target); eye.takeRecords(); });
  walk(document.body); eye.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  window.neroTr = one;
  return {};
});
