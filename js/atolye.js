// Serbest atölye: bileşenleri tuvale ekle, bağla, trafiği ayarla; darboğaz, SPOF, gecikme ve maliyeti canlı gör.
import * as St from './state.js';
import { el, esc, toast, giveXP } from './ui.js';
import * as FX from './fx.js';
import { icon, KIND } from './widgets/diagram.js';
import { TYPES, LINKS, canLink, DEFAULT_PARAMS, cleanParams, simulate, chaos, CHALLENGES, checkChallenge, TEMPLATES, fmtN } from './atolye-sim.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 1000, H = 640, NW = 118, NH = 72;
const DAU = [1e3, 2e3, 5e3, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 2e6, 3e6, 5e6, 1e7, 2e7, 5e7];
const PALETTE = ['dns', 'mono', 'lb', 'web', 'cache', 'db', 'replica', 'cdn', 'storage', 'kv', 'queue', 'worker', 'monitor'];
const MODES = [['move', 'Taşı / incele'], ['link', 'Bağla'], ['kill', 'Arıza çıkar'], ['del', 'Sil']];
const HINTS = {
  move: 'Bileşenleri sürükle. Bir bileşene dokunursan ayrıntıları yan panelde görünür.',
  link: 'Önce kaynağa, sonra hedefe dokun (ör. Load balancer → Web). Var olan bir bağlantıya dokunursan silinir.',
  kill: 'Bir bileşene dokunarak çökert ya da onar. Metriklerin nasıl değiştiğini izle.',
  del: 'Silmek istediğin bileşene veya bağlantıya dokun.',
};
const clone = o => JSON.parse(JSON.stringify(o));
const S = (tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
const uColor = u => u >= 1 ? '#ff5d73' : u >= 0.7 ? '#ffd166' : '#5ee6a8';
// sondaki sıfırları at ("100.0" → "100", "10.00" → "10"); eski .replace('.0','') "10.06"yı "1006" yapıyordu
const pct = x => '%' + (x * 100).toFixed(x >= 0.9995 || x < 0.1 ? 1 : 2).replace(/\.0+$/, '');
// yuvarlak köşeli dikdörtgen yolu (halkalar için; odak stili rect:first-of-type'ı gövdeye bıraksın diye path)
const rr = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const easeOut = k => 1 - Math.pow(1 - k, 3);
// araç çubuğu simgeleri (16px, çizgi)
const MI = {
  move: '<path d="M8 1.5v13M1.5 8h13M8 1.5 5.8 3.7M8 1.5l2.2 2.2M8 14.5l-2.2-2.2M8 14.5l2.2-2.2M1.5 8l2.2-2.2M1.5 8l2.2 2.2M14.5 8l-2.2-2.2M14.5 8l-2.2 2.2"/>',
  link: '<circle cx="4" cy="12" r="2.6"/><circle cx="12" cy="4" r="2.6"/><path d="M6 10l4-4"/>',
  kill: '<path d="M9.2 1.5 3.5 9h4l-1 5.5L12.5 7h-4z"/>',
  del: '<path d="M2.5 4.2h11M6 4.2V2.5h4v1.7M4 4.2l.7 9.3h6.6l.7-9.3M6.6 6.8v4.2M9.4 6.8v4.2"/>',
};
const micon = k => `<svg class="atl-mi" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${MI[k]}</svg>`;

function sanitize(m) {
  if (!m || !Array.isArray(m.nodes)) return null;
  const nodes = m.nodes.filter(n => n && typeof n.id === 'string' && n.id && TYPES[n.type]).slice(0, 60).map(n => ({ id: n.id.slice(0, 40), type: n.type, x: Math.max(70, Math.min(W - 70, +n.x || 500)), y: Math.max(50, Math.min(H - 50, +n.y || 320)) }));
  const ids = new Set(); const uniq = nodes.filter(n => !ids.has(n.id) && ids.add(n.id));
  const users = uniq.filter(n => n.type === 'user');
  let out = uniq.filter(n => n.type !== 'user' || n === users[0]);
  if (!users.length) out = [{ id: 'u', type: 'user', x: 80, y: 320 }, ...out];
  const T = {}; out.forEach(n => T[n.id] = n.type);
  const seen = new Set();
  const edges = (Array.isArray(m.edges) ? m.edges : []).filter(e => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string').map(e => [e[0].slice(0, 40), e[1].slice(0, 40)])
    .filter(e => T[e[0]] && T[e[1]] && canLink(T[e[0]], T[e[1]]) && !seen.has(e[0] + '>' + e[1]) && seen.add(e[0] + '>' + e[1]));
  return { nodes: out, edges };
}

export function renderAtolye(root) {
  const saved = St.getAtolye() || {};
  let model = sanitize(saved.model) || clone(TEMPLATES.klasik);
  let params = cleanParams(saved.params);
  let chId = CHALLENGES.some(c => c.id === saved.ch) ? saved.ch : null;
  let dead = new Set((saved.dead || []).filter(id => model.nodes.some(n => n.id === id)));
  let mode = 'move', sel = null, linkFrom = null, R = null, Rh = null, CHS = null, raf = 0, saveT = 0, calcT = 0;
  const hist = [];
  let seq = model.nodes.length + 1;
  let alive = true;

  // ---------- hareket belleği ----------
  // Tuval her değişimde yeniden çizilir; kısa animasyonlar başlangıç zamanlarıyla saklanır ve yeniden çizimde
  // negatif gecikmeyle kaldıkları yerden sürer. Böylece sürükleme/yeniden hesap animasyonları kesmez.
  const now = () => performance.now();
  const RM = () => FX.reduced();
  const AN = new Map(); // anahtar -> {k, t0, delay, dur}
  function anim(key, k, dur, delay = 0) { if (!RM()) AN.set(key, { k, t0: now(), delay, dur }); }
  function applyAnim(key, elm) {
    const a = AN.get(key); if (!a) return null;
    const e = now() - a.t0;
    if (e > a.delay + a.dur) { AN.delete(key); return null; }
    elm.classList.add('atl-a-' + a.k); elm.style.animationDuration = a.dur + 'ms'; elm.style.animationDelay = (a.delay - e) + 'ms';
    return a;
  }
  const animEnd = key => { const a = AN.get(key); return a ? a.t0 + a.delay + a.dur : 0; };
  // sonsuz döngülerin evresini korur (yeniden çizimde sıçramasın)
  const phase = (elm, period) => { elm.style.animationDelay = -(now() % period) + 'ms'; return elm; };
  // sayısal ara değerler (kullanım çubuğu, HUD)
  const TW = new Map(); // anahtar -> {from,to,t0,dur,cur}
  const TWA = new Map(); // anahtar -> uygula(v)
  function tween(key, to, dur = 650, from) {
    let t = TW.get(key);
    if (RM()) { TW.set(key, { from: to, to, t0: 0, dur, cur: to }); return to; }
    if (!t) { t = { from: from ?? to, to, t0: now(), dur, cur: from ?? to }; TW.set(key, t); if (from != null && from !== to) kick(); return t.cur; }
    if (Math.abs(t.to - to) > 1e-9) { t.from = t.cur; t.to = to; t.t0 = now(); t.dur = dur; kick(); }
    return t.cur;
  }
  function stepTweens(tn) {
    let act = false;
    for (const [k, t] of TW) {
      if (t.cur === t.to) continue;
      const p = Math.min(1, (tn - t.t0) / t.dur);
      t.cur = p >= 1 ? t.to : t.from + (t.to - t.from) * easeOut(Math.max(0, p));
      TWA.get(k)?.(t.cur, t.cur === t.to);
      if (t.cur !== t.to) act = true;
    }
    return act;
  }
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (alive) fn(); }, ms); timers.add(id); return id; };
  let known = null, knownE = null, bulkUntil = 0, prevDead = new Set(dead);
  let lastPt = null, hoverId = null;

  const ch = () => CHALLENGES.find(c => c.id === chId) || null;
  const P = () => (ch() ? { ...DEFAULT_PARAMS, ...ch().p } : params); // görevde serbest kaydırıcılar (istek/kullanıcı, cache isabeti) etkisiz
  const byId = id => model.nodes.find(n => n.id === id);

  // ---------- iskelet ----------
  root.innerHTML = '';
  const head = el('div', { class: 'lvl-head' },
    el('div', { class: 'crumbs' }, el('a', { href: '#harita', text: '← Harita' }), el('span', { text: 'Serbest atölye' })),
    el('h1', { text: 'Mimari atölyesi' }),
    el('p', { class: 'tag', text: 'Bileşenleri tuvale ekle, bağla, trafiği büyüt. Darboğazları, tek arıza noktalarını, gecikmeyi ve maliyeti canlı izle; sonra görevleri dene.' }));
  head.append(el('div', { style: { height: '14px' } }));
  const body = el('div', { class: 'lvl-body' });
  root.append(head, body);
  const grid = el('div', { class: 'atl' }); body.append(grid);
  const left = el('div'), side = el('div', { class: 'atl-side' });
  grid.append(left, side);

  // araç çubuğu
  const tools = el('div', { class: 'atl-tools', role: 'toolbar', 'aria-label': 'Atölye araçları' });
  const modeBtns = MODES.map(([k, n]) => el('button', { id: 'atl-mode-' + k, class: 'atl-mode', 'aria-pressed': String(k === mode), html: micon(k) + `<span>${esc(n)}</span>`, onclick: () => setMode(k) }));
  const undoBtn = el('button', { id: 'atl-undo', class: 'ghost', text: '↶ Geri al', onclick: undo });
  const tplSel = el('select', { id: 'atl-tpl', 'aria-label': 'Şablon yükle' }, el('option', { value: '', text: 'Şablon yükle…' }), ...Object.entries(TEMPLATES).map(([k, t]) => el('option', { value: k, text: t.n })));
  tplSel.onchange = () => { const t = TEMPLATES[tplSel.value]; tplSel.value = ''; if (!t) return; push(); model = clone({ nodes: t.nodes, edges: t.edges }); dead.clear(); sel = null; linkFrom = null; freshAll(); changed(); toast('Şablon yüklendi. Vazgeçersen “Geri al”.'); };
  const copyBtn = el('button', { id: 'atl-copy', class: 'ghost', text: 'Tasarımı kopyala', onclick: copyModel });
  const impBtn = el('button', { id: 'atl-import', class: 'ghost', text: 'İçe aktar', onclick: importModel });
  tools.append(...modeBtns, undoBtn, tplSel, copyBtn, impBtn);
  const pal = el('div', { class: 'atl-pal', 'aria-label': 'Bileşen paleti' });
  PALETTE.forEach(t => {
    const T = TYPES[t]; const [c] = KIND[T.kind] || KIND.generic;
    const b = el('button', { id: 'atl-add-' + t, title: T.d, onclick: () => addNode(t, b) });
    b.style.setProperty('--kc', c);
    b.innerHTML = `<svg viewBox="-22 -22 44 44" aria-hidden="true"><g class="atl-pi">${icon(T.kind, c)}</g></svg><b>${esc(T.n)}</b><small>${T.cap === Infinity ? '—' : fmtN(T.cap) + (t === 'worker' ? ' iş/sn' : ' QPS')} · $${T.cost}</small>`;
    pal.append(b);
  });
  const palWrap = el('div', { class: 'atl-palw' }, pal);
  const boardBox = el('div', { class: 'atl-board' });
  const svg = S('svg', { viewBox: `0 0 ${W} ${H}`, role: 'application', 'aria-label': 'Mimari tuvali' });
  svg.innerHTML = `<defs><marker id="atl-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#4f9a9c"/></marker>`
    + `<pattern id="atl-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#0c3036" stroke-width="1"/><circle r="1.6" fill="#1a4c52"/><circle cx="40" r="1.6" fill="#1a4c52"/><circle cy="40" r="1.6" fill="#1a4c52"/><circle cx="40" cy="40" r="1.6" fill="#1a4c52"/></pattern>`
    + `<radialGradient id="atl-gt"><stop offset="0" stop-color="#3cc6b4" stop-opacity=".13"/><stop offset="1" stop-color="#3cc6b4" stop-opacity="0"/></radialGradient>`
    + `<radialGradient id="atl-gc"><stop offset="0" stop-color="#ff6b4a" stop-opacity=".08"/><stop offset="1" stop-color="#ff6b4a" stop-opacity="0"/></radialGradient>`
    + `<radialGradient id="atl-gs"><stop offset="0" stop-color="#f4ead5" stop-opacity=".07"/><stop offset="1" stop-color="#f4ead5" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="atl-nf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#145057"/><stop offset="1" stop-color="#0b343a"/></linearGradient>`
    + `<linearGradient id="atl-nf-hot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5c2230"/><stop offset="1" stop-color="#3a141e"/></linearGradient>`
    + `<linearGradient id="atl-nf-dead" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e2d30"/><stop offset="1" stop-color="#151f22"/></linearGradient></defs>`
    + `<g class="atl-bg" aria-hidden="true"><ellipse class="atl-glow a" cx="260" cy="210" rx="420" ry="320" fill="url(#atl-gt)"/><ellipse class="atl-glow b" cx="790" cy="470" rx="380" ry="300" fill="url(#atl-gc)"/></g>`
    + `<rect class="atl-gridr" width="${W}" height="${H}" fill="url(#atl-grid)"/><circle class="atl-spot" r="170" fill="url(#atl-gs)" opacity="0"/>`;
  const gEdges = S('g', { class: 'atl-edges' }), gPk = S('g', { class: 'atl-pk' }), gTmp = S('g', { class: 'atl-tmp', display: 'none' }), gNodes = S('g'), gFx = S('g', { class: 'atl-fxg', 'aria-hidden': 'true' });
  const band = S('line', { class: 'atl-band' }), bandDot = S('circle', { class: 'atl-band-dot', r: 6 });
  gTmp.append(band, bandDot);
  const spot = svg.querySelector('.atl-spot');
  svg.querySelector('.atl-gridr').addEventListener('click', () => { if (linkFrom) { linkFrom = null; drawNodes(); } else if (sel) { sel = null; drawNodes(); drawInsp(); } });
  svg.append(gEdges, gPk, gTmp, gNodes, gFx);
  boardBox.append(svg);
  const hint = el('p', { class: 'muted', id: 'atl-hint', style: { margin: '8px 2px' } });
  const selBar = el('div', { class: 'atl-sel', id: 'atl-sel', hidden: true });
  const hud = el('div', { class: 'simhud', id: 'atl-hud' });
  left.append(tools, palWrap, boardBox, hint, selBar, hud);

  // yan panel kartları
  const cChal = el('article', { class: 'card', id: 'atl-chal' });
  const cTraffic = el('article', { class: 'card', id: 'atl-traffic' });
  const cInsp = el('article', { class: 'card', id: 'atl-insp' });
  const cChaos = el('article', { class: 'card', id: 'atl-chaos' });
  const cWarn = el('article', { class: 'card', id: 'atl-warn' });
  side.append(cChal, cInsp, cTraffic, cChaos, cWarn);

  // ---------- trafik kaydırıcıları ----------
  const SL = [
    ['dau', 'Günlük aktif kullanıcı', 0, DAU.length - 1, 1, v => fmtN(DAU[v]), v => DAU[v], x => nearest(DAU, x)],
    ['rpd', 'Kullanıcı başına günlük istek', 5, 100, 5, v => v, v => v, x => x],
    ['read', 'Okuma oranı', 50, 99, 1, v => '%' + v, v => v / 100, x => Math.round(x * 100)],
    ['statics', 'Sayfa başına statik dosya', 0, 10, 1, v => v, v => v, x => x],
    ['jobs', 'Yazma başına arka plan işi', 0, 8, 1, v => v / 4, v => v / 4, x => Math.round(x * 4)],
    ['hit', 'Cache isabet oranı', 50, 95, 5, v => '%' + v, v => v / 100, x => Math.round(x * 100)],
  ];
  function nearest(arr, x) { let b = 0; arr.forEach((v, i) => { if (Math.abs(Math.log(v) - Math.log(x)) < Math.abs(Math.log(arr[b]) - Math.log(x))) b = i; }); return b; }
  function drawTraffic() {
    const p = P(); const locked = !!ch();
    cTraffic.innerHTML = '';
    cTraffic.append(el('h2', { text: 'Trafik' }), el('p', { class: 'muted', text: locked ? 'Görev trafiği sabit. Serbest oynamak için görevden çık.' : 'Tepe trafik = günlük istek ÷ 86.400 × 2 (tepe çarpanı).' }));
    const box = el('div', { class: 'sliders', style: { gridTemplateColumns: 'minmax(0,1fr)' } });
    SL.forEach(([k, n, mn, mx, st, show, val, inv]) => {
      const v = inv(p[k]);
      const out = el('b', { text: show(v) });
      const inp = el('input', { type: 'range', id: 'atl-' + k, min: mn, max: mx, step: st, value: v, disabled: locked });
      inp.oninput = () => { params[k] = val(+inp.value); out.textContent = show(+inp.value); scheduleCalc(); save(); };
      box.append(el('label', {}, el('span', {}, n + ' ', out), inp));
    });
    cTraffic.append(box);
  }

  // ---------- düğüm işlemleri ----------
  function push() { hist.push(JSON.stringify({ model, dead: [...dead] })); if (hist.length > 40) hist.shift(); }
  function undo() { const s = hist.pop(); if (!s) { toast('Geri alınacak bir şey yok.'); return; } const o = JSON.parse(s); model = o.model; dead = new Set(o.dead); sel = null; linkFrom = null; changed(); }
  function freeSpot() {
    for (let r = 0; r < 12; r++) for (let a = 0; a < 12; a++) {
      const x = Math.round(560 + Math.cos(a / 12 * Math.PI * 2) * r * 70), y = Math.round(320 + Math.sin(a / 12 * Math.PI * 2) * r * 55);
      if (x < 70 || x > W - 70 || y < 50 || y > H - 50) continue;
      if (model.nodes.every(n => Math.abs(n.x - x) > NW + 8 || Math.abs(n.y - y) > NH + 8)) return [x, y];
    }
    return [500 + Math.random() * 40, 320 + Math.random() * 40];
  }
  function addNode(t, srcBtn) {
    if (model.nodes.length >= 60) { toast('Tuval dolu (en fazla 60 bileşen).'); return; }
    push(); let id; do id = t + ++seq; while (byId(id));
    const [x, y] = freeSpot(); model.nodes.push({ id, type: t, x, y }); sel = id;
    // paletten tuvale uçan simge; düğüm simge vardığında yaylanarak belirir
    const fly = srcBtn && !RM() && boardVisible() ? 300 : 0;
    known?.add(id); anim('n:' + id, 'pop', 620, fly);
    TW.set('u:' + id, { from: 0, to: 0, t0: now(), dur: 650, cur: 0 });
    changed(); toast(`${TYPES[t].n} eklendi. “Bağla” modunda bağlantılarını kur.`);
    if (srcBtn) { FX.pop(srcBtn, 1.08); if (fly) flyIcon(srcBtn, x, y, fly); }
    later(() => burstNode(id, { n: 14, power: 4.5, colors: [(KIND[TYPES[t].kind] || KIND.generic)[0], '#f4ead5', '#ffd166'] }), fly + 120);
  }
  function delNode(id) { const n = byId(id); if (!n || n.type === 'user') { toast('Kullanıcılar silinemez.'); nudge(id); return; } push(); model.nodes = model.nodes.filter(x => x.id !== id); model.edges = model.edges.filter(e => e[0] !== id && e[1] !== id); dead.delete(id); if (sel === id) sel = null; changed(); }
  function delEdge(i) { push(); model.edges.splice(i, 1); changed(); }
  const hasEdge = (a, b) => model.edges.some(x => x[0] === a && x[1] === b);
  const linkDir = (A, B) => canLink(A.type, B.type) ? [A.id, B.id] : canLink(B.type, A.type) ? [B.id, A.id] : null;
  const validTgt = (A, B) => { if (!A || !B || A === B) return false; const e = linkDir(A, B); return !!e && !hasEdge(e[0], e[1]); };
  function link(a, b) {
    if (a === b) return;
    const A = byId(a), B = byId(b); if (!A || !B) return;
    let e = linkDir(A, B);
    if (!e) { const ok = (LINKS[A.type] || []).map(t => TYPES[t].n); nudge(b); toast(`${TYPES[A.type].n} → ${TYPES[B.type].n} bağlantısının modelde karşılığı yok. ${TYPES[A.type].n} şunlara bağlanır: ${ok.join(', ') || 'yalnızca izleme'}.`); return; }
    if (hasEdge(e[0], e[1])) { nudge(b); toast('Bu bağlantı zaten var.'); return; }
    push(); model.edges.push(e); changed();
    const T = byId(e[1]); const d = Math.max(0, animEnd('e:' + e[0] + '>' + e[1]) - now());
    later(() => { if (!T || !byId(T.id)) return; const [, , x2, y2] = clip(byId(e[0]) || T, T); burstSvg(x2, y2, { n: 10, power: 3.2, colors: ['#3cc6b4', '#5ee6a8', '#f4ead5'] }); }, d);
  }
  function toggleDead(id) { const n = byId(id); if (!n || n.type === 'user') return; push(); dead.has(id) ? dead.delete(id) : dead.add(id); changed(); toast(dead.has(id) ? `${TYPES[n.type].n} çöktü!` : `${TYPES[n.type].n} onarıldı.`); }
  function setMode(k) {
    const was = mode; mode = k; linkFrom = null; modeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i][0] === k)));
    hint.textContent = HINTS[k].replace('yan panelde', matchMedia('(max-width:1060px)').matches ? 'aşağıdaki “Bileşen” kartında' : 'sağdaki “Bileşen” kartında') + (matchMedia('(max-width:640px)').matches ? (k === 'move' ? ' Tuvali kaydırmak için başka bir moda geç.' : ' Tuvali parmağınla kaydırabilirsin.') : '');
    svg.classList.toggle('dragmode', k === 'move');
    MODES.forEach(([m]) => svg.classList.toggle('m-' + m, m === k));
    if (was !== k && !RM()) { hint.classList.remove('atl-swap'); void hint.offsetWidth; hint.classList.add('atl-swap'); }
    drawNodes();
  }
  // bir düğümü "olmaz" diye salla
  function nudge(id) { anim('n:' + id, 'no', 420); const nb = gEls[id]?.firstElementChild; if (nb) { nb.setAttribute('class', 'atl-nb'); void nb.getBoundingClientRect(); applyAnim('n:' + id, nb); } }

  // ---------- efekt yardımcıları ----------
  let boardVis = true;
  const boardVisible = () => boardVis && !document.hidden;
  function toScreen(x, y) { const m = svg.getScreenCTM(); return m ? [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f] : null; }
  function burstSvg(x, y, o) { if (RM() || !boardVisible()) return; const p = toScreen(x, y); if (!p) return; const r = boardBox.getBoundingClientRect(); if (p[0] < r.left - 10 || p[0] > r.right + 10) return; FX.burst(p[0], p[1], o); }
  function burstNode(id, o) { const n = byId(id); if (n) burstSvg(n.x, n.y, o); }
  function flyIcon(btn, x, y, dur) {
    const s = btn.querySelector('svg'); const p = toScreen(x, y); if (!s || !p) return;
    const r = s.getBoundingClientRect(); const m = svg.getScreenCTM(); const scale = Math.max(.6, Math.min(1.6, (m ? m.a : 1) * 28 / Math.max(1, r.width)));
    const f = s.cloneNode(true); f.classList.add('atl-fly'); f.style.left = r.left + 'px'; f.style.top = r.top + 'px'; f.style.width = r.width + 'px'; f.style.height = r.height + 'px';
    document.body.append(f);
    const dx = p[0] - (r.left + r.width / 2), dy = p[1] - 13 * (m ? m.d : 1) - (r.top + r.height / 2);
    const a = f.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx * .5}px,${dy * .5 - 50}px) scale(${(1 + scale) / 2 + .25})`, opacity: 1, offset: .5 }, { transform: `translate(${dx}px,${dy}px) scale(${scale})`, opacity: .2 }], { duration: dur + 60, easing: 'cubic-bezier(.45,.05,.4,1)' });
    flyers.add(f); a.onfinish = () => { f.remove(); flyers.delete(f); };
  }
  const flyers = new Set();
  // geçici SVG efekti (duman, halka): bitince kendini siler
  function fxEl(tag, attrs, frames, opts) {
    const e = S(tag, attrs); gFx.append(e);
    const a = e.animate(frames, { fill: 'both', ...opts }); a.onfinish = () => e.remove();
    return e;
  }
  function smoke(n) {
    const g = S('g', { transform: `translate(${n.x},${n.y})` }); gFx.append(g);
    for (let i = 0; i < 6; i++) {
      const an = -Math.PI / 2 + (Math.random() - .5) * 2.4, d = 26 + Math.random() * 30;
      const c = S('circle', { r: 11 + Math.random() * 8, fill: i % 2 ? '#7d8c8f' : '#4a5a5e' }); g.append(c);
      c.animate([{ transform: `translate(0px,0px) scale(.3)`, opacity: .7 }, { transform: `translate(${Math.cos(an) * d}px,${Math.sin(an) * d - 18}px) scale(${1.6 + Math.random()})`, opacity: 0 }], { duration: 900 + i * 90, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
    }
    later(() => g.remove(), 1500);
  }
  function ring(n, color, to = 1.35, dur = 700) {
    const g = S('g', { transform: `translate(${n.x},${n.y})` }); gFx.append(g);
    const p = S('path', { d: rr(-NW / 2 - 2, -NH / 2 - 2, NW + 4, NH + 4, 17), fill: 'none', stroke: color, 'stroke-width': 3 }); g.append(p);
    p.animate([{ transform: 'scale(1)', opacity: .95 }, { transform: `scale(${to})`, opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' }).onfinish = () => g.remove();
  }
  // kaybolan düğüm/bağlantı için hayalet (silme animasyonu)
  function ghost(elm, frames, dur) {
    if (!elm || RM()) return;
    for (const x of [elm, ...elm.querySelectorAll('*')]) ['data-id', 'data-edge', 'role', 'tabindex', 'aria-label', 'id'].forEach(a => x.removeAttribute?.(a));
    elm.setAttribute('aria-hidden', 'true'); elm.style.pointerEvents = 'none';
    gFx.append(elm);
    const tgt = elm.querySelector('.atl-nb') || elm;
    tgt.getAnimations?.().forEach(a => a.cancel());
    const a = tgt.animate(frames, { duration: dur, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'both' }); a.onfinish = () => elm.remove();
  }

  // ---------- çizim ----------
  let gEls = {}, eEls = {};
  const eKey = e => e[0] + '>' + e[1];
  function freshAll() { known = new Set(); knownE = new Set(); }
  function drawEdges() {
    // yeni bağlantılar: kaynaktan hedefe kendini çizer; toplu girişte düğümlerden sonra sırayla
    const keys = new Set(model.edges.map(eKey));
    if (knownE) {
      let i = 0; const base = Math.max(0, bulkUntil - now()); const bulk = base > 0;
      for (const e of model.edges) { const k = eKey(e); if (!knownE.has(k)) { anim('e:' + k, 'draw', 520, bulk ? base + Math.min(i++ * 40, 700) : 0); scheduleRedraw('e:' + k); } }
      for (const k in eEls) if (!keys.has(k)) ghost(eEls[k], [{ opacity: 1 }, { opacity: 0 }], 280);
    } else if (!RM()) { // ilk açılış: düğümler belirdikten sonra boru hatları çizilir
      model.edges.forEach((e, i) => { const k = eKey(e); anim('e:' + k, 'draw', 520, Math.max(0, bulkUntil - now()) + 120 + Math.min(i * 40, 700)); scheduleRedraw('e:' + k); });
    }
    knownE = keys;
    gEdges.innerHTML = ''; eEls = {};
    model.edges.forEach((e, i) => {
      const a = byId(e[0]), b = byId(e[1]); if (!a || !b) return;
      const [x1, y1, x2, y2] = clip(a, b);
      const k = eKey(e); const on = R && R.load[b.id] > 0 && !dead.has(a.id) && !dead.has(b.id);
      const off = dead.has(a.id) || dead.has(b.id); const hot = on && (R.util[b.id] || 0) >= 1;
      const grp = S('g', { class: 'atl-e' + (on ? ' on' : '') + (hot ? ' hot' : '') + (off ? ' off' : '') });
      const drawingE = AN.has('e:' + k) && now() < animEnd('e:' + k);
      if (on && !drawingE) grp.append(S('line', { x1, y1, x2, y2, class: 'atl-eg', stroke: hot ? '#ff5d73' : '#3cc6b4', 'stroke-width': 9, 'stroke-linecap': 'round', opacity: hot ? .14 : .1 }));
      const ln = S('line', { x1, y1, x2, y2, class: 'atl-el', stroke: on ? (hot ? '#b9586a' : '#4f9a9c') : '#1f4d53', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-dasharray': off ? '6 6' : '' });
      const drawing = AN.has('e:' + k) && applyAnim('e:' + k, ln);
      if (drawing) { ln.setAttribute('pathLength', 100); ln.removeAttribute('stroke-dasharray'); } else ln.setAttribute('marker-end', 'url(#atl-ah)');
      grp.append(ln); gEdges.append(grp); eEls[k] = grp;
      const hit = S('line', { x1, y1, x2, y2, stroke: 'transparent', 'stroke-width': 18, 'data-edge': i, style: 'cursor:pointer' });
      hit.addEventListener('click', () => { if (mode === 'link' || mode === 'del') delEdge(i); });
      gEdges.append(hit);
    });
  }
  // kısa animasyon bitince kenarlara ok ucu ve paket akışı eklensin
  let redrawT = 0, redrawAt = 0;
  function scheduleRedraw(key) {
    const end = animEnd(key); if (!end || end <= redrawAt) return;
    clearTimeout(redrawT); timers.delete(redrawT); redrawAt = end;
    redrawT = later(() => { redrawAt = 0; drawEdges(); buildPackets(); }, end - now() + 20);
  }
  function clip(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const tx = dx ? (NW / 2 + 4) / Math.abs(dx) : 1e9, ty = dy ? (NH / 2 + 4) / Math.abs(dy) : 1e9; const t = Math.min(tx, ty, 0.49);
    return [a.x + dx * t, a.y + dy * t, b.x - dx * t, b.y - dy * t];
  }
  function drawNodes() {
    const t = now();
    // giriş/çıkış/arıza farkları
    const ids = new Set(model.nodes.map(n => n.id));
    if (!known) { // ilk açılış: düğümler sırayla yaylanarak belirir
      known = new Set();
      if (!RM()) { model.nodes.forEach((n, i) => anim('n:' + n.id, 'pop', 620, Math.min(i * 55, 650))); bulkUntil = t + Math.min(model.nodes.length * 55, 650) + 380; }
      model.nodes.forEach(n => TW.set('u:' + n.id, { from: 0, to: 0, t0: t, dur: 650, cur: 0 }));
    } else {
      const fresh = model.nodes.filter(n => !known.has(n.id));
      const bulk = fresh.length > 1;
      fresh.forEach((n, i) => { if (animEnd('n:' + n.id) <= t) anim('n:' + n.id, 'pop', 620, bulk ? Math.min(i * 45, 600) : 0); TW.set('u:' + n.id, { from: 0, to: 0, t0: t, dur: 650, cur: 0 }); });
      if (bulk && !RM()) bulkUntil = t + Math.min(fresh.length * 45, 600) + 380;
      {
        const gone = Object.keys(gEls).filter(id => !ids.has(id));
        if (gone.length <= 12) gone.forEach(id => ghost(gEls[id], [{ transform: 'scale(1) rotate(0deg)', opacity: 1 }, { transform: 'scale(.15) rotate(-8deg)', opacity: 0 }], 340));
        gone.forEach(id => { TW.delete('u:' + id); TWA.delete('u:' + id); });
      }
      // arıza / onarım
      for (const n of model.nodes) {
        if (!known.has(n.id)) continue;
        const was = prevDead.has(n.id), is = dead.has(n.id);
        if (is && !was) { anim('n:' + n.id, 'hit', 560); if (!RM() && boardVisible()) { smoke(n); ring(n, '#ff5d73', 1.3, 600); burstNode(n.id, { n: 22, power: 6, colors: ['#ff5d73', '#ff6b4a', '#ffd166', '#7d8c8f'] }); } }
        else if (was && !is) { anim('n:' + n.id, 'revive', 640); if (!RM() && boardVisible()) { ring(n, '#5ee6a8', 1.4, 760); burstNode(n.id, { n: 14, power: 4, colors: ['#5ee6a8', '#3cc6b4', '#f4ead5'] }); } }
      }
    }
    known = ids; prevDead = new Set(dead);

    gNodes.innerHTML = ''; gEls = {};
    const spof = new Set(CHS ? CHS.spof.map(s => s.id) : []);
    const src = linkFrom && byId(linkFrom);
    for (const n of model.nodes) {
      const T = TYPES[n.type]; const [c] = KIND[T.kind] || KIND.generic; const isDead = dead.has(n.id);
      const u = R ? R.util[n.id] || 0 : 0; const hot = !isDead && u >= 1;
      const isSel = sel === n.id, isSrc = linkFrom === n.id;
      let cls = 'atl-node' + (isDead ? ' dead' : '') + (hot ? ' hot' : '') + (isSel ? ' sel' : '');
      if (src && !isSrc) cls += validTgt(src, n) ? ' tgt' : ' dim';
      const g = S('g', { transform: `translate(${n.x},${n.y})`, 'data-id': n.id, tabindex: 0, role: 'button', 'aria-label': `${T.n}${isDead ? ', çökmüş' : ''}`, style: 'cursor:pointer', class: cls });
      const nb = S('g', { class: 'atl-nb' }), nh = S('g', { class: 'atl-nh' }), ni = S('g', { class: 'atl-ni' });
      g.append(nb); applyAnim('n:' + n.id, nb);
      nb.append(S('path', { class: 'atl-shadow', d: rr(-NW / 2 + 3, -NH / 2 + 7, NW - 6, NH, 15), fill: '#000', opacity: .3 }), nh); nh.append(ni);
      if (hot) nh.insertBefore(phase(S('path', { class: 'atl-hotring', d: rr(-NW / 2 - 4, -NH / 2 - 4, NW + 8, NH + 8, 18), fill: 'none', stroke: '#ff5d73', 'stroke-width': 6 }), 1400), ni);
      if (spof.has(n.id)) nh.insertBefore(phase(S('path', { class: 'atl-spof', d: rr(-NW / 2 - 7, -NH / 2 - 7, NW + 14, NH + 14, 20), fill: 'none', stroke: '#ff5d73', 'stroke-width': 2, 'stroke-dasharray': '5 5' }), 1600), ni);
      if (src && !isSrc && validTgt(src, n)) nh.insertBefore(phase(S('path', { class: 'atl-tgtring', d: rr(-NW / 2 - 5, -NH / 2 - 5, NW + 10, NH + 10, 19), fill: 'none', stroke: '#3cc6b4', 'stroke-width': 5 }), 1200), ni);
      if (isSel) {
        nh.insertBefore(S('path', { class: 'atl-selglow', d: rr(-NW / 2 - 6, -NH / 2 - 6, NW + 12, NH + 12, 20), fill: 'none', stroke: '#ffd166', 'stroke-width': 9, opacity: .16 }), ni);
        nh.insertBefore(phase(S('path', { class: 'atl-selring', d: rr(-NW / 2 - 6, -NH / 2 - 6, NW + 12, NH + 12, 20), fill: 'none', stroke: '#ffd166', 'stroke-width': 2, 'stroke-dasharray': '10 6' }), 1100), ni);
      }
      const stroke = isSel ? '#ffd166' : isSrc ? '#ff6b4a' : isDead ? '#55666a' : hot ? '#ff5d73' : c;
      const body = S('rect', { class: 'atl-body', x: -NW / 2, y: -NH / 2, width: NW, height: NH, rx: 15, fill: isDead ? 'url(#atl-nf-dead)' : hot ? 'url(#atl-nf-hot)' : 'url(#atl-nf)', stroke, 'stroke-width': isSel || isSrc ? 3.5 : 2, 'stroke-dasharray': isSrc ? '6 4' : isDead ? '5 4' : '' });
      if (isSrc) phase(body, 900).classList.add('atl-srcbody');
      ni.append(body, S('path', { d: `M${-NW / 2 + 14} ${-NH / 2 + 2.5}h${NW - 28}`, stroke: '#ffffff', 'stroke-opacity': isDead ? .04 : .1, 'stroke-width': 1.5, 'stroke-linecap': 'round' }));
      // çatlak simge ve adın altında kalsın: ad okunur kalır
      if (isDead) ni.append(S('path', { class: 'atl-crack', d: 'M-6 -36 0 -24 -9 -13 2 -3 -5 8 3 20 -2 36M-9 -13 -24 -8M2 -3 16 -9M3 20 14 27', fill: 'none', stroke: '#ff5d73', 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: .55 }));
      const ic = S('g', { transform: 'translate(0,-13) scale(.78)', opacity: isDead ? .3 : 1 }); ic.innerHTML = icon(T.kind, c); ni.append(ic);
      const tx = S('text', { y: 15, fill: isDead ? '#7d8c8f' : '#f4ead5', 'font-size': 14, 'font-weight': 600, 'text-anchor': 'middle', 'font-family': 'Rubik, sans-serif' }); tx.textContent = T.n; ni.append(tx);
      if (T.cap !== Infinity && !isDead) {
        const bw = NW - 24;
        ni.append(S('rect', { x: -NW / 2 + 12, y: NH / 2 - 16, width: bw, height: 6, rx: 3, fill: '#ffffff1a' }));
        const v0 = tween('u:' + n.id, u, 700);
        const bar = S('rect', { x: -NW / 2 + 12, y: NH / 2 - 16, width: bw * Math.min(1, v0), height: 6, rx: 3, fill: uColor(v0) });
        const pt = S('text', { x: NW / 2 - 8, y: -NH / 2 + 15, fill: uColor(v0), 'font-size': 12, 'font-weight': 700, 'text-anchor': 'end', 'font-family': 'Rubik, sans-serif' }); pt.textContent = Math.round(v0 * 100) + '%';
        ni.append(bar, pt);
        TWA.set('u:' + n.id, v => { const col = uColor(v); bar.setAttribute('width', bw * Math.min(1, Math.max(0, v))); bar.setAttribute('fill', col); pt.setAttribute('fill', col); pt.textContent = Math.round(v * 100) + '%'; });
      } else TWA.delete('u:' + n.id);
      if (isDead) {
        // "arızalı" etiketi (çatlak yukarıda, gövdenin hemen üstünde)
        ni.append(S('rect', { x: NW / 2 - 50, y: -NH / 2 + 5, width: 44, height: 16, rx: 8, fill: '#ff5d7326' }));
        const dt = S('text', { x: NW / 2 - 28, y: -NH / 2 + 17, fill: '#ff8a9a', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle', 'font-family': 'Rubik, sans-serif', 'letter-spacing': '.04em' }); dt.textContent = 'ARIZA'; ni.append(dt);
      }
      if (spof.has(n.id)) { const b = S('text', { x: -NW / 2 + 6, y: -NH / 2 - 10, fill: '#ff5d73', 'font-size': 12, 'font-weight': 700, 'font-family': 'Rubik, sans-serif' }); b.textContent = 'SPOF'; nh.insertBefore(b, ni); }
      g.addEventListener('pointerdown', e => startDrag(e, n));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(n.id); } if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delNode(n.id); } });
      gNodes.append(g); gEls[n.id] = g;
    }
    drawBand();
  }
  // bağlama modunda kaynaktan imlece uzanan lastik çizgi
  function drawBand() {
    const A = linkFrom && byId(linkFrom);
    if (!A || !lastPt) { gTmp.setAttribute('display', 'none'); return; }
    const B = hoverId && hoverId !== linkFrom && byId(hoverId);
    const ok = !!B && validTgt(A, B);
    let x2 = lastPt.x, y2 = lastPt.y;
    if (ok) [, , x2, y2] = clip(A, B);
    const [x1, y1] = clip(A, { x: x2, y: y2 });
    if (!ok && Math.hypot(x2 - A.x, y2 - A.y) < 40) { gTmp.setAttribute('display', 'none'); return; }
    gTmp.removeAttribute('display'); gTmp.classList.toggle('ok', ok); gTmp.classList.toggle('bad', !!B && !ok && B !== A);
    band.setAttribute('x1', x1); band.setAttribute('y1', y1); band.setAttribute('x2', x2); band.setAttribute('y2', y2);
    bandDot.setAttribute('cx', x2); bandDot.setAttribute('cy', y2);
  }
  function svgPt(e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
  let drag = null;
  function startDrag(e, n) {
    e.preventDefault();
    const p = svgPt(e); drag = { n, dx: n.x - p.x, dy: n.y - p.y, moved: false, sx: e.clientX, sy: e.clientY, before: JSON.stringify({ model, dead: [...dead] }) };
    svg.setPointerCapture?.(e.pointerId);
    if (mode === 'move') gEls[n.id]?.classList.add('press');
  }
  const finePtr = matchMedia('(hover: hover) and (pointer: fine)');
  svg.addEventListener('pointermove', e => {
    if (drag && mode === 'move') {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
      if (!drag.moved) gEls[drag.n.id]?.classList.add('drag');
      drag.moved = true; const p = svgPt(e);
      drag.n.x = Math.round(Math.max(70, Math.min(W - 70, p.x + drag.dx))); drag.n.y = Math.round(Math.max(50, Math.min(H - 50, p.y + drag.dy)));
      gEls[drag.n.id]?.setAttribute('transform', `translate(${drag.n.x},${drag.n.y})`);
      drawEdges(); buildPackets();
      return;
    }
    if (drag) return;
    const p = svgPt(e); lastPt = p;
    if (finePtr.matches && !RM()) { spot.setAttribute('transform', `translate(${p.x},${p.y})`); spot.setAttribute('opacity', 1); }
    if (mode === 'link' && linkFrom) { hoverId = e.target.closest?.('[data-id]')?.dataset.id || null; drawBand(); }
  });
  svg.addEventListener('pointerleave', () => { spot.setAttribute('opacity', 0); if (!drag) { lastPt = null; hoverId = null; drawBand(); } });
  svg.addEventListener('pointerup', () => {
    if (!drag) return; const d = drag; drag = null;
    if (d.moved) { hist.push(d.before); save(); drawNodes(); return; }
    gEls[d.n.id]?.classList.remove('press');
    tap(d.n.id);
  });
  svg.addEventListener('pointercancel', () => { if (drag) { gEls[drag.n.id]?.classList.remove('press', 'drag'); } drag = null; });
  function tap(id) {
    if (mode === 'move') { sel = id; drawNodes(); drawInsp(); } // sayfayı kaydırma: tuval görünür kalsın, özet tuvalin altında
    else if (mode === 'link') { if (!linkFrom) { linkFrom = id; hoverId = id; drawNodes(); } else { const a = linkFrom; linkFrom = null; link(a, id); drawNodes(); } }
    else if (mode === 'kill') toggleDead(id);
    else if (mode === 'del') delNode(id);
  }

  // ---------- veri paketleri (kuyruklu) ----------
  let packets = [];
  function buildPackets() {
    gPk.innerHTML = ''; packets = [];
    if (!R || RM()) return;
    let budget = 100; const tn = now();
    for (const [a, b] of model.edges) {
      const A = byId(a), B = byId(b); if (!A || !B || dead.has(a) || dead.has(b)) continue;
      if (animEnd('e:' + a + '>' + b) > tn) continue; // boru hattı hâlâ çiziliyor
      const l = R.load[b] || 0; if (l <= 0 && A.type !== 'user') continue;
      if (TYPES[B.type].kind === 'monitor') continue;
      const k = Math.max(1, Math.min(4, Math.round(Math.log10(1 + l))));
      const col = uColor(R.util[b] || 0);
      for (let i = 0; i < k && budget > 0; i++, budget--) {
        const tl = S('line', { stroke: col, 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: .32 });
        const c = S('circle', { r: 4.5, fill: col });
        gPk.append(tl, c);
        packets.push({ c, tl, A, B, o: i / k, sp: 0.35 + Math.min(0.5, l / 4000) });
      }
    }
    kick();
  }
  function movePackets(tn) {
    const t = tn / 1000;
    for (const p of packets) {
      const [x1, y1, x2, y2] = clip(p.A, p.B); const k = (t * p.sp + p.o) % 1; const k0 = Math.max(0, k - .09);
      const x = x1 + (x2 - x1) * k, y = y1 + (y2 - y1) * k;
      const op = k < .08 ? k / .08 : k > .92 ? (1 - k) / .08 : 1;
      p.c.setAttribute('cx', x); p.c.setAttribute('cy', y); p.c.setAttribute('opacity', op);
      p.tl.setAttribute('x1', x1 + (x2 - x1) * k0); p.tl.setAttribute('y1', y1 + (y2 - y1) * k0); p.tl.setAttribute('x2', x); p.tl.setAttribute('y2', y); p.tl.setAttribute('opacity', .32 * op);
    }
  }
  // tek döngü: paketler (tuval görünürken) + sayısal ara değerler; iş yoksa durur
  function frame(tn) {
    raf = 0; if (!alive) return;
    const tw = stepTweens(tn);
    const pk = packets.length > 0 && boardVisible();
    if (pk) movePackets(tn);
    if (tw || pk) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf && alive) raf = requestAnimationFrame(frame); }
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { boardVis = es[es.length - 1].isIntersecting; if (boardVis) kick(); }) : null;
  io?.observe(boardBox);
  const onVis = () => { if (!document.hidden) kick(); };
  document.addEventListener('visibilitychange', onVis);

  // ---------- hesap ve panel ----------
  function scheduleCalc() { clearTimeout(calcT); calcT = setTimeout(calc, 60); }
  function changed() { save(); calc(); }
  function save() { clearTimeout(saveT); saveT = setTimeout(() => St.saveAtolye({ model, params, ch: chId, dead: [...dead] }), 300); }
  function calc() {
    const p = P();
    R = simulate(model, p, dead);
    Rh = dead.size ? simulate(model, p) : R;
    CHS = model.nodes.length <= 60 ? chaos(model, p, Rh) : null;
    drawNodes(); drawEdges(); buildPackets(); drawHud(); drawChal(); drawInsp(); drawChaos(); drawWarn();
  }
  // görünür alandaysa öğenin ortasından küçük patlama
  function burstEl(elm, o) {
    if (!elm || RM() || document.hidden) return;
    const r = elm.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
    FX.burst(r.left + r.width / 2, r.top + r.height / 2, o);
  }
  // listeyi sırayla belirt (yeniden çizimde kaldığı yerden sürer)
  function staggerIn(key, elms, step = 45, dur = 480) {
    const a = AN.get(key); if (!a) return;
    const e = now() - a.t0;
    if (e > elms.length * step + dur + 50) { AN.delete(key); return; }
    elms.forEach((x, i) => { const d = Math.min(i * step, 600) - e; if (d + dur <= 0) return; x.classList.add('atl-a-in'); x.style.animationDuration = dur + 'ms'; x.style.animationDelay = d + 'ms'; });
  }

  // HUD: kalıcı kutular; değerler yumuşakça sayar, iyileşme yeşil, kötüleşme kırmızı parlar
  const HS = [
    { l: 'Tepe trafik', get: r => r.Q, fmt: v => fmtN(v) + ' QPS', better: 0, cls: () => '' },
    { l: 'Başarı oranı', id: 'atl-succ', get: r => r.total, fmt: pct, better: 1, cls: r => r.total >= .99 ? 'good' : 'bad' },
    { l: 'İstek gecikmesi', get: r => r.succ > 0 ? r.dynLat : null, fmt: v => Math.round(v) + ' ms', better: -1, cls: r => r.succ > 0 && r.dynLat <= 150 ? '' : 'bad' },
    { l: 'Sayfa yükleme', get: r => r.page > 0 ? r.page : null, fmt: v => Math.round(v) + ' ms', better: -1, cls: () => '' },
    { l: 'Aylık maliyet', get: r => r.cost, fmt: (v, fin) => '$' + (fin ? v : Math.round(v)).toLocaleString('tr-TR'), better: -1, cls: () => '' },
    { l: 'Statik dosya', get: r => r.S > 0 ? r.S : null, fmt: v => fmtN(v) + '/sn', better: 0, cls: () => '' },
  ];
  const hudEls = HS.map((h, i) => {
    const b = el('b'), fl = el('i', { class: 'atl-fl', 'aria-hidden': 'true' }), ar = el('i', { class: 'atl-ar', 'aria-hidden': 'true' });
    const box = el('div', { class: 'stat', id: h.id }, fl, el('small', { text: h.l }), b, ar);
    hud.append(box);
    TWA.set('h:' + i, (v, done) => { if (done) b.classList.remove('tw'); else { b.dataset.v = h.fmt(v); b.classList.add('tw'); } });
    return { box, b, fl, ar, v: null, cls: null };
  });
  let hudInit = false;
  function restart(elm, cls) { elm.classList.remove(...[...elm.classList].filter(c => c !== elm.dataset.base && /^(f-|a-)/.test(c))); void elm.offsetWidth; elm.classList.add(...cls); }
  function drawHud() {
    const first = !hudInit; hudInit = true;
    HS.forEach((h, i) => {
      const e = hudEls[i]; const v = h.get(R); const txt = v == null ? '—' : h.fmt(v, true); const cls = h.cls(R);
      const old = e.v; e.v = v;
      e.box.className = 'stat' + (cls ? ' ' + cls : '');
      if (e.cls !== null && e.cls !== cls && h.id && !first) { if (cls === 'bad') FX.shake(e.box); else FX.pop(e.box, 1.1); }
      e.cls = cls;
      if (v == null) { TW.delete('h:' + i); e.b.classList.remove('tw'); }
      if (e.b.textContent === txt && !first) return;
      e.b.textContent = txt;
      if (RM() || v == null) return;
      if (first) { tween('h:' + i, v, 900, 0); return; }
      if (old == null) { TW.delete('h:' + i); tween('h:' + i, v, 600, 0); return; }
      tween('h:' + i, v, 650);
      const dir = Math.sign(v - old); if (!dir) return;
      const tone = h.better ? (dir * h.better > 0 ? 'f-good' : 'f-bad') : 'f-neu';
      restart(e.fl, [tone]); restart(e.ar, [tone, dir > 0 ? 'a-up' : 'a-down']);
    });
  }

  const doneSet = () => new Set(CHALLENGES.filter(c => St.get().claimed?.['atolye:' + c.id]).map(c => c.id));
  let chalView = null, chalPrev = null;
  const STAR = '<svg class="atl-star" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="#ffd166" stroke="#5a3b00" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  function drawChal() {
    cChal.innerHTML = '';
    const c = ch(); const done = doneSet();
    const view = c ? c.id : 'list';
    if (view !== chalView) { chalView = view; anim('chal', 'in', 1); anim('prog', 'grow', 900, 150); }
    if (!c) {
      chalPrev = null;
      const prog = el('div', { class: 'atl-prog', role: 'presentation' }, el('i'));
      prog.firstChild.style.transform = `scaleX(${done.size / CHALLENGES.length})`;
      applyAnim('prog', prog.firstChild);
      cChal.append(el('h2', { text: 'Görevler' }), el('p', { class: 'muted', text: `${done.size}/${CHALLENGES.length} tamamlandı. Bir görev seç; trafik ona göre ayarlanır.` }), prog);
      const list = el('div', { class: 'chl' });
      CHALLENGES.forEach((x, i) => list.append(el('button', { id: 'atl-ch-' + x.id, class: done.has(x.id) ? 'done' : '', onclick: () => startCh(x.id) }, el('span', {}, el('b', { text: `${i + 1}. ${x.t}` }), el('small', { class: 'muted', text: ` · ${fmtN(x.p.dau)} kullanıcı` })), el('span', { class: done.has(x.id) ? 'ok' : 'muted go', text: done.has(x.id) ? '✓' : 'Başlat' }))));
      cChal.append(list); staggerIn('chal', [...list.children], 45); return;
    }
    const k = checkChallenge(c, Rh, CHS);
    const prev = chalPrev && chalPrev.id === c.id ? chalPrev : null;
    cChal.append(el('h2', { text: c.t }), el('p', { text: c.d }));
    const ul = el('ul', { class: 'chk' });
    const lis = k.rows.map((r, i) => {
      const li = el('li', { class: r.ok ? 'ok' : 'no' }, el('span', { text: r.t }), el('b', { text: (r.ok ? '✓ ' : '✗ ') + r.v }));
      if (prev && prev.rows[i] !== undefined && prev.rows[i] !== r.ok) { anim('row:' + c.id + i, r.ok ? 'okpop' : 'nopop', r.ok ? 520 : 420); if (r.ok) later(() => burstEl(ul.children[i], { n: 10, power: 3.4, colors: ['#5ee6a8', '#3cc6b4', '#f4ead5'] }), 60); }
      applyAnim('row:' + c.id + i, li);
      ul.append(li); return li;
    });
    cChal.append(ul); staggerIn('chal', lis, 60);
    if (dead.size) cChal.append(el('p', { class: 'muted', text: 'Not: görev kontrolü sağlıklı sistem üzerinden yapılır; çökerttiğin bileşenler sayılmaz.' }));
    const det = el('details', {}, el('summary', { text: 'İpucu' }), el('p', { text: c.hint }), el('a', { href: `#seviye-${c.lvl}`, class: 'chip', text: `Seviye ${c.lvl}’i hatırla` }));
    cChal.append(det);
    let cheer = false;
    if (k.ok) {
      const firstWin = !done.has(c.id);
      cheer = firstWin || (prev && !prev.ok);
      const ban = el('div', { class: 'winbanner atl-win' + (firstWin ? ' first' : '') });
      ban.innerHTML = STAR + `<span>${esc(firstWin ? 'Görev tamamlandı!' : 'Görev tamam! Tasarımın tüm koşulları sağlıyor.')}</span>`;
      if (cheer) anim('win', 'win', 700);
      applyAnim('win', ban);
      cChal.append(ban);
      if (firstWin) { giveXP('atolye:' + c.id, 75, 'Atölye görevi'); toast(`★ Atölye görevi: ${c.t}`); }
      if (cheer && !RM()) {
        if (firstWin) { FX.confetti({ n: 22 }); later(() => burstEl(cChal.querySelector('.atl-star'), { n: 40, stars: true, power: 7, colors: ['#ffd166', '#ffe7a3', '#ff6b4a', '#5ee6a8'] }), 260); }
        else later(() => burstEl(cChal.querySelector('.atl-star'), { n: 18, stars: true, power: 5, colors: ['#ffd166', '#5ee6a8'] }), 200);
      }
    }
    chalPrev = { id: c.id, ok: k.ok, rows: k.rows.map(r => r.ok) };
    const i = CHALLENGES.indexOf(c);
    const nx = i < CHALLENGES.length - 1 ? el('button', { class: k.ok ? 'primary' : 'ghost', id: 'atl-next', text: 'Sonraki görev ›', onclick: () => startCh(CHALLENGES[i + 1].id) }) : null;
    if (nx && cheer) anim('next', 'nudge', 1800, 500);
    if (nx && k.ok) applyAnim('next', nx);
    cChal.append(el('div', { class: 'navrow' }, el('button', { class: 'ghost', id: 'atl-exit', text: 'Görevden çık', onclick: () => { chId = null; drawTraffic(); changed(); } }), nx));
  }
  function startCh(id) { chId = id; drawTraffic(); changed(); cChal.scrollIntoView?.({ block: 'nearest' }); }
  let selShown = null;
  function drawSelBar(n) {
    selBar.innerHTML = ''; selBar.hidden = !n;
    // selBar kalıcı bir öğe: negatif gecikme hilesi burada işlemez (bitmiş animasyon yeniden başlamaz), sınıfı tazeleyerek baştan oynat
    if ((n?.id || null) !== selShown) {
      selShown = n?.id || null;
      if (n) { anim('insp', 'swap', 420); if (!RM()) { selBar.classList.remove('atl-a-slide'); void selBar.offsetWidth; selBar.style.animationDuration = '380ms'; selBar.style.animationDelay = '0ms'; selBar.classList.add('atl-a-slide'); } }
    }
    if (!n) return;
    const T = TYPES[n.type]; const u = R.util[n.id] || 0; const [c] = KIND[T.kind] || KIND.generic;
    const info = dead.has(n.id) ? 'çökmüş' : T.cap === Infinity ? 'kapasite sınırı yok' : `${fmtN(R.load[n.id] || 0)} / ${fmtN(T.cap)} ${n.type === 'worker' ? 'iş/sn' : 'QPS'} · %${Math.round(u * 100)}`;
    const ic = el('span', { class: 'atl-sel-ic', 'aria-hidden': 'true', html: `<svg viewBox="-22 -22 44 44">${icon(T.kind, c)}</svg>` });
    selBar.append(ic, el('span', {}, el('b', { text: T.n }), ' · ' + info));
    if (n.type !== 'user') selBar.append(el('button', { class: 'ghost', text: dead.has(n.id) ? 'Onar' : 'Çökert', onclick: () => toggleDead(n.id) }), el('button', { class: 'danger', text: 'Sil', onclick: () => delNode(n.id) }));
    selBar.append(el('button', { class: 'ghost', text: 'Ayrıntı', onclick: () => cInsp.scrollIntoView?.({ block: 'nearest', behavior: RM() ? 'auto' : 'smooth' }) }));
  }
  function drawInsp() {
    cInsp.innerHTML = '';
    const n = sel && byId(sel);
    drawSelBar(n);
    if (!n) { cInsp.append(el('h2', { text: 'Bileşen' }), el('p', { class: 'muted', text: 'Taşı modunda bir bileşene dokun; yükünü, kapasitesini ve bağlanabileceği yerleri burada gör.' })); return; }
    const T = TYPES[n.type]; const u = R.util[n.id] || 0; const [c] = KIND[T.kind] || KIND.generic;
    const h2 = el('h2', { class: 'atl-insp-h' }, el('span', { class: 'atl-sel-ic', 'aria-hidden': 'true', html: `<svg viewBox="-22 -22 44 44">${icon(T.kind, c)}</svg>` }), T.n);
    cInsp.append(h2, el('p', { class: 'muted', text: T.d }));
    const rows = el('div', { class: 'nums' });
    const row = (a, b, extra) => rows.append(el('div', { class: 'numrow' }, el('span', { text: a }), el('b', { text: b }), extra || null));
    if (T.cap !== Infinity) {
      row('Yük / kapasite', `${fmtN(R.load[n.id] || 0)} / ${fmtN(T.cap)} ${n.type === 'worker' ? 'iş/sn' : 'QPS'}`);
      const m = el('i', { class: 'atl-meter', 'aria-hidden': 'true' }, el('i')); m.firstChild.style.transform = `scaleX(${Math.min(1, u)})`; m.firstChild.style.background = uColor(u);
      row('Kullanım', Math.round(u * 100) + '%', m);
    }
    if (T.lat) row('Gecikme', Math.round(R.lat[n.id] || T.lat) + ' ms');
    row('Maliyet', '$' + T.cost + '/ay'); row('Durum', dead.has(n.id) ? 'Çökmüş' : 'Çalışıyor');
    cInsp.append(rows);
    const to = (LINKS[n.type] || []).filter(t => t !== 'monitor').map(t => TYPES[t].n);
    if (to.length) cInsp.append(el('p', { class: 'muted', style: { marginTop: '8px' }, text: 'Bağlanabildiği yerler: ' + to.join(', ') + '.' }));
    if (n.type !== 'user') cInsp.append(el('div', { class: 'navrow' }, el('button', { class: 'ghost', text: dead.has(n.id) ? 'Onar' : 'Çökert', onclick: () => toggleDead(n.id) }), el('button', { class: 'danger', text: 'Sil', onclick: () => delNode(n.id) })));
    if (AN.has('insp')) { const a = AN.get('insp'); [...cInsp.children].forEach((x, i) => { const e = now() - a.t0, d = i * 40 - e; if (d + a.dur > 0) { x.classList.add('atl-a-in'); x.style.animationDuration = a.dur + 'ms'; x.style.animationDelay = d + 'ms'; } }); if (now() - a.t0 > a.dur + 400) AN.delete('insp'); }
  }
  let spofN = null;
  function drawChaos() {
    cChaos.innerHTML = '';
    cChaos.append(el('h2', { text: 'Kaos testi' }), el('p', { class: 'muted', text: 'Her bileşen tek tek düşürülür ve sistemin başarı oranı ölçülür. Tuvalde kırmızı kesikli çerçeve tek arıza noktasıdır (SPOF).' }));
    if (!CHS || !CHS.res.length) { cChaos.append(el('p', { text: 'Test edilecek bileşen yok.' })); spofN = null; return; }
    const sp = new Set(CHS.spof);
    const top = [...CHS.spof.sort((a, b) => a.total - b.total), ...CHS.res.filter(r => !sp.has(r)).sort((a, b) => a.total - b.total)].slice(0, Math.max(5, CHS.spof.length));
    const rows = el('div', { class: 'nums' });
    top.forEach(r => { const bad = sp.has(r) || r.total < .95; rows.append(el('div', { class: 'numrow atl-cr' + (bad ? ' bad' : ' good') }, el('span', { text: `${TYPES[r.type].n} düşerse` }), el('b', { text: pct(r.total) + (r.jobs ? ' · işler kaybolur' : ''), style: { color: bad ? '#ff5d73' : '#5ee6a8' } }))); });
    if (spofN !== null && spofN !== CHS.spof.length) { anim('spof', CHS.spof.length < spofN ? 'okpop' : 'nopop', 520); if (CHS.spof.length === 0) later(() => burstEl(cChaos.querySelector('.atl-spofsum'), { n: 16, power: 4.5, colors: ['#5ee6a8', '#3cc6b4', '#ffd166'] }), 60); }
    spofN = CHS.spof.length;
    const sum = el('p', { class: 'atl-spofsum ' + (CHS.spof.length ? 'bad' : 'good'), html: CHS.spof.length ? `<b style="color:#ff5d73">${CHS.spof.length} tek arıza noktası</b> var.` : '<b style="color:#5ee6a8">Tek arıza noktası yok.</b> DNS ve CDN yönetilen hizmet sayılır.' });
    applyAnim('spof', sum);
    cChaos.append(sum, rows);
  }
  let warnSeen = null;
  function drawWarn() {
    cWarn.innerHTML = '';
    cWarn.append(el('h2', { text: 'Mimarın notları' }));
    const seen = new Set(R.warn.map(w => w.t));
    if (warnSeen) R.warn.forEach(w => { if (!warnSeen.has(w.t)) anim('w:' + w.t, 'slide', 460); });
    warnSeen = seen;
    if (!R.warn.length) { cWarn.append(el('p', { class: 'muted', text: 'Şu an göze batan bir sorun yok. Trafiği artır ya da bir bileşeni çökert.' })); return; }
    const ul = el('ul', { class: 'warns' });
    R.warn.forEach(w => { const li = el('li', { class: w.bad ? 'bad' : '' }, w.t + ' ', el('a', { href: `#seviye-${w.lvl}`, class: 'chip', text: `Seviye ${w.lvl}` })); applyAnim('w:' + w.t, li); ul.append(li); });
    cWarn.append(ul);
  }

  // ---------- kopyala / içe aktar ----------
  function copyModel() {
    const txt = JSON.stringify({ model, params });
    const fallback = () => openIO(txt, false);
    try { navigator.clipboard.writeText(txt).then(() => toast('Tasarım panoya kopyalandı.'), fallback); } catch (e) { fallback(); }
  }
  function importModel() { openIO('', true); }
  function openIO(txt, isImport) {
    const d = el('dialog', { class: 'dlg' });
    const ta = el('textarea', { id: 'atl-io', rows: 8, style: { width: '100%', font: '13px var(--mono)', background: 'var(--deep)', color: 'var(--ink)', border: '1.5px solid var(--line)', borderRadius: '10px', padding: '8px' } });
    ta.value = txt;
    d.append(el('h2', { text: isImport ? 'Tasarımı içe aktar' : 'Tasarımı kopyala' }), el('p', { class: 'muted', text: isImport ? 'Daha önce kopyaladığın tasarım metnini yapıştır.' : 'Pano erişimi yok; metni seçip kendin kopyala.' }), ta,
      el('div', { class: 'btns' }, el('button', { class: 'ghost', text: 'Kapat', onclick: () => { d.close(); d.remove(); } }),
        isImport ? el('button', { class: 'primary', text: 'Yükle', onclick: () => {
          try { const o = JSON.parse(ta.value); if (!o || typeof o !== 'object') throw 0; const m = sanitize(o.model || o); if (!m) throw 0; push(); model = m; if (o.params) params = cleanParams(o.params); dead.clear(); sel = null; linkFrom = null; freshAll(); drawTraffic(); changed(); d.close(); d.remove(); toast('Tasarım yüklendi.'); }
          catch (e) { toast('Metin okunamadı. Atölyeden kopyalanmış bir tasarım yapıştır.'); }
        } }) : null));
    d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); if (!isImport) ta.select();
  }

  // klavye
  const onKey = e => {
    if (!root.isConnected || root.hidden) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); undo(); }
    if (e.key === 'Escape' && linkFrom) { linkFrom = null; drawNodes(); }
  };
  addEventListener('keydown', onKey);

  setMode('move'); drawTraffic(); calc();
  return () => {
    alive = false; cancelAnimationFrame(raf); raf = 0; clearTimeout(calcT); removeEventListener('keydown', onKey); clearTimeout(saveT);
    io?.disconnect(); document.removeEventListener('visibilitychange', onVis);
    timers.forEach(clearTimeout); timers.clear(); flyers.forEach(f => f.remove()); flyers.clear();
    St.saveAtolye({ model, params, ch: chId, dead: [...dead] });
  };
}
