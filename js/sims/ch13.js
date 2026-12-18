// Seviye 13 görevi: Kâhin Ağacı Laboratuvarı — 100 ms kuralı.
// 4 aşama: (1) trie kur + top-5 listelerini doldur, (2) 48.000 QPS testinde p99 ≤ 100 ms,
// (3) beer 10→30 güncellemesini atalara yay + yasaklı öneriyi filtrele, (4) 4 shard'a böl, oran ≤ 1,3.
import { el, fitCanvas, C } from '../ui.js';

const K = 5;
// ---------- Trie ----------
function mkNode(pre) { return { pre, kids: new Map(), freq: null, topk: [] }; }
function topK(list, k = K) { return [...list].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, k); }
class Trie {
  constructor() { this.root = mkNode(''); }
  insert(q, f) { let n = this.root; const path = [n], created = []; for (const ch of q) { if (!n.kids.has(ch)) { const m = mkNode(n.pre + ch); n.kids.set(ch, m); created.push(m); } n = n.kids.get(ch); path.push(n); } n.freq = f; return { path, created }; }
  walk(p) { let n = this.root; for (const ch of p) { n = n.kids.get(ch); if (!n) return null; } return n; }
  build(n = this.root) { const all = []; if (n.freq != null) all.push([n.pre, n.freq]); for (const c of n.kids.values()) all.push(...this.build(c)); n.topk = topK(all); return n.topk; }
  // temel algoritma: alt ağaçtaki tüm geçerli sorgular
  collect(n, out = []) { if (n.freq != null) out.push([n.pre, n.freq]); for (const c of n.kids.values()) this.collect(c, out); return out; }
  nodes() { const out = []; const rec = (n, d) => { out.push([n, d]); [...n.kids.keys()].sort().forEach(k => rec(n.kids.get(k), d + 1)); }; rec(this.root, 0); return out; }
}
function layoutTrie(trie, x0, x1, y0, y1) {
  const pos = new Map(); let leaf = 0; const leaves = [];
  const count = n => { if (!n.kids.size) return 1; let s = 0; for (const c of n.kids.values()) s += count(c); return s; };
  const total = Math.max(1, count(trie.root)); let maxD = 0; trie.nodes().forEach(([, d]) => maxD = Math.max(maxD, d));
  const rec = (n, d) => {
    let x;
    if (!n.kids.size) { x = x0 + (x1 - x0) * (total === 1 ? .5 : (leaf++ + .5) / total); leaves.push(n); }
    else { const xs = [...n.kids.keys()].sort().map(k => rec(n.kids.get(k), d + 1)); x = (xs[0] + xs[xs.length - 1]) / 2; }
    pos.set(n, { x, y: y0 + (y1 - y0) * (maxD ? d / Math.max(4, maxD) : 0), d }); return x;
  };
  rec(trie.root, 0); return pos;
}

const Q1 = [['tree', 10], ['try', 29], ['true', 35], ['toy', 14], ['wish', 25], ['win', 50]];
const Q2 = [['be', 15], ['bee', 20], ['beer', 10], ['best', 35], ['bet', 29], ['buy', 14]];
const TARGETS = ['tr', 't', 'w', 'be', 'b'];

// ---------- Aşama 2 gecikme modeli (spec parametreleri) ----------
const NET = 20, T_CACHE = 1, T_DB = 15, AJAX_PEN = 80, DB_CAP = 18000, BOT_P = 0.025, BC_HIT = 0.3;
const cOf = len => len <= 1 ? 4000 : len === 2 ? 600 : len === 3 ? 80 : 10;
const naive = c => 0.05 * c + 0.01 * c * Math.log2(c);
const SUGG = { d: ['dinner', 'diet', 'dinosaur', 'dinner ideas', 'disco'], di: ['dinner', 'diet', 'dinosaur', 'dinner ideas', 'disco'], din: ['dinner', 'dinosaur', 'dinner ideas', 'dinghy', 'dingo'],
  dinn: ['dinner', 'dinner ideas', 'dinner party', 'dinner rolls', 'dinner menu'], dinne: ['dinner', 'dinner ideas', 'dinner party', 'dinner rolls', 'dinner menu'], dinner: ['dinner', 'dinner ideas', 'dinner party', 'dinner rolls', 'dinner menu'] };

// ---------- Aşama 4 hacim verisi (oyun verisi, bölümden değil) ----------
const VOL = { a: 8, b: 6, c: 15, d: 5, e: 3, f: 4, g: 3, h: 4, i: 3, j: 1, k: 1.5, l: 3, m: 6, n: 2.5, o: 2.5, p: 7, q: .5, r: 4, s: 24, t: 7, u: 1.5, v: 1.5, w: 4, x: .3, y: .5, z: .4 };
const SUBF = { a: [.3, .25, .25, .2], c: [.35, .2, .3, .15], s: [.3, .2, .3, .2] };
const SUBR = ['a–g', 'h–n', 'o–u', 'v–z'], SUBS = ['a', 'h', 'o', 'v'];
const SHC = [C.coral, C.teal, C.violet, C.gold];

export default function mount(host, api) {
  const stars = [false, false, false, false];
  const tabs = el('div', { class: 'simctl', role: 'tablist' });
  const hud = el('div', { class: 'simhud' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Aşama görselleştirmesi' });
  const panels = [0, 1, 2, 3].map(() => el('div', { hidden: true }));
  let panel = panels[0];
  const log = el('div', { class: 'log', 'aria-live': 'polite' });
  host.append(tabs, hud, cv, ...panels, el('div', { class: 'simctl' }, el('button', { class: 'ghost', text: '↺ Bu aşamayı baştan al', onclick: () => setPhase(phase, true) })), log);
  let msgs = [];
  const say = m => { msgs.push(m); msgs = msgs.slice(-40); log.textContent = msgs.slice(-9).join('\n'); log.scrollTop = 1e9; };
  const stat = (l, v, cls = '') => el('div', { class: 'stat ' + cls }, el('small', { text: l }), el('b', { text: v }));
  const fmt = n => Math.round(n).toLocaleString('tr-TR');

  let ctx, W = 600, H = 300, aspect = .55; const ASP = [.55, .6, .5, .55];
  const resize = () => { ({ ctx, w: W, h: H } = fitCanvas(cv, aspect * ((cv.clientWidth || 600) < 600 ? 1.6 : 1), 460)); };
  const ro = new ResizeObserver(() => resize()); ro.observe(cv);

  function star(i, msg) {
    if (!stars[i]) { stars[i] = true; api.toast(`★ Aşama ${i + 1} tamam!`); say(`★ ${msg}`); drawTabs(); }
    if (stars.every(Boolean)) api.win('Dört yıldız! Kâhin ağacın hızlı, temiz ve dengeli: autocomplete sistemi hazır.');
  }
  const NAMES = ['1 · Ağaç kur', '2 · Hız sınavı', '3 · Güncelle & filtrele', '4 · Ölçekle'];
  function drawTabs() { tabs.innerHTML = ''; NAMES.forEach((n, i) => tabs.append(el('button', { role: 'tab', class: i === phase ? 'primary' : 'ghost', 'aria-selected': String(i === phase), text: (stars[i] ? '★ ' : '☆ ') + n, onclick: () => setPhase(i) }))); }

  // ===================== AŞAMA 1 =====================
  let P1;
  function p1Init() {
    P1 = { trie: new Trie(), left: [...Q1, ...Q2], anim: null, ti: -1, picked: [], mistakes: 0, nodesCreated: 0, done: false };
    panel.innerHTML = '';
    const info = el('p', { class: 'muted', text: 'Önce sorgu kartlarına tıklayarak hepsini trie’ye ekle. Her karakter bir düğüm; ortak prefix’ler paylaşılır. Tam sorgular altın renkli ve frekanslı görünür.' });
    const pool = el('div', { class: 'pool', id: 'c13p1-pool' });
    const tk = el('div', { id: 'c13p1-tk' });
    panel.append(info, pool, tk);
    P1.pool = pool; P1.tk = tk; p1Pool();
    say('Aşama 1: Boş trie. Kök boş dizgiyi temsil eder.');
  }
  function p1Pool() {
    P1.pool.innerHTML = '';
    P1.left.forEach(([q, f]) => P1.pool.append(el('button', { class: 'token', text: `${q} · ${f}`, onclick: () => p1Insert(q, f) })));
  }
  function p1Insert(q, f) {
    const { path, created } = P1.trie.insert(q, f);
    P1.nodesCreated += created.length;
    P1.left = P1.left.filter(x => x[0] !== q); p1Pool();
    const shared = path.length - 1 - created.length;
    say(`"${q}" eklendi: ${shared} düğüm paylaşıldı, ${created.length} yeni düğüm (toplam ${P1.nodesCreated}).`);
    P1.anim = { path, t: 0 };
    if (!P1.left.length) {
      P1.trie.build(); P1.ti = 0; P1.picked = [];
      say('Tüm sorgular eklendi. Şimdi her prefix düğümüne top 5 listesini (frekansa göre azalan) yerleştir.');
      p1Task();
    }
  }
  function p1Task() {
    const tk = P1.tk; tk.innerHTML = '';
    if (P1.ti >= TARGETS.length) {
      P1.done = true;
      tk.append(el('div', { class: 'verdict', text: `Tüm listeler doğru! Yanlış tıklama: ${P1.mistakes}. Her düğüm artık kendi top 5 listesini taşıyor; sorgu anında O(1).` }));
      star(0, `Ağaç kuruldu, ${P1.mistakes} hata.`); return;
    }
    const pre = TARGETS[P1.ti], node = P1.trie.walk(pre), cands = P1.trie.collect(node).sort((a, b) => a[0] < b[0] ? -1 : 1);
    const need = Math.min(K, cands.length);
    tk.append(el('h3', { text: `Düğüm "${pre}" için top ${K} listesi (${P1.ti + 1}/${TARGETS.length})`, style: { marginTop: '12px' } }),
      el('p', { class: 'muted', text: `Alt ağaçta ${cands.length} geçerli sorgu var. En popülerden başlayarak tıkla (k = ${K}, liste en fazla ${need} öğe).` }));
    const slots = el('div', { class: 'pool' }); for (let i = 0; i < need; i++) slots.append(el('span', { class: 'chip', text: P1.picked[i] ? `${i + 1}. ${P1.picked[i][0]} ${P1.picked[i][1]}` : `${i + 1}. —` }));
    const pool = el('div', { class: 'pool', style: { marginTop: '8px' } });
    const want = topK(cands);
    cands.forEach(([q, f]) => {
      const used = P1.picked.some(p => p[0] === q);
      pool.append(el('button', { class: 'token' + (used ? ' right' : ''), disabled: used, text: `${q} · ${f}`, onclick: e => {
        const w = want[P1.picked.length];
        if (w && w[0] === q) { P1.picked.push(w); if (P1.picked.length === need) { say(`"${pre}" → [${want.map(x => x.join(' ')).join(', ')}]`); P1.ti++; P1.picked = []; } p1Task(); }
        else { P1.mistakes++; e.currentTarget.classList.add('wrong'); say(`✘ "${q}" şu sıra için doğru değil (−20 puan). ${P1.picked.length + 1}. sıradaki en yüksek frekansı bul.`); drawHud(); }
      } }));
    });
    tk.append(slots, pool);
    drawHud();
  }
  function p1Draw(dt) {
    const pos = layoutTrie(P1.trie, 30, W - 30, 26, H - 34);
    let hl = new Set();
    if (P1.anim) { P1.anim.t += dt * (api.reduced() ? 99 : 5); const k = Math.min(P1.anim.path.length, Math.floor(P1.anim.t) + 1); P1.anim.path.slice(0, k).forEach(n => hl.add(n)); if (P1.anim.t > P1.anim.path.length + 1) P1.anim = null; }
    const target = P1.ti >= 0 && P1.ti < TARGETS.length ? P1.trie.walk(TARGETS[P1.ti]) : null;
    const doneSet = new Set(TARGETS.slice(0, Math.max(0, P1.ti)).map(p => P1.trie.walk(p)));
    drawTrie(P1.trie, pos, { hl, target, doneSet });
  }

  // ortak trie çizimi
  function drawTrie(trie, pos, o = {}) {
    const fs = Math.max(8.5, Math.min(14, W / 55)), pad = W < 500 ? 5 : 10;
    ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 2;
    for (const [n, p] of pos) for (const c of n.kids.values()) { const q = pos.get(c); ctx.strokeStyle = o.hl && o.hl.has(c) && o.hl.has(n) ? C.coral : '#2b6d73'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
    o.hits = [];
    for (const [n, p] of pos) {
      const label = n.pre === '' ? 'kök' : n.pre, tw = ctx.measureText(label).width + pad, w = Math.max(fs * 2, tw), h = fs * 1.9;
      const full = n.freq != null;
      const hot = o.hl && o.hl.has(n), tgt = o.target === n, dn = o.doneSet && o.doneSet.has(n);
      const st = o.state ? o.state(n) : null;
      ctx.fillStyle = hot ? '#5a2a1a' : tgt ? '#4a3d10' : st === 'stale' ? '#4a1620' : st === 'ok' ? '#134a33' : '#0d3b41';
      ctx.strokeStyle = tgt ? C.gold : hot ? C.coral : st === 'stale' ? C.bad : st === 'ok' || dn ? C.good : full ? C.gold : C.teal;
      ctx.lineWidth = full ? 3 : 1.5;
      ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - h / 2, w, h, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.sand; ctx.fillText(label, p.x, p.y + .5);
      if (full) { ctx.fillStyle = C.gold; ctx.font = `${fs - 1}px Rubik, sans-serif`; ctx.fillText(String(o.freqOf ? o.freqOf(n) : n.freq), p.x, p.y + h / 2 + fs * .7); ctx.font = `600 ${fs}px Rubik, sans-serif`; }
      o.hits.push({ n, x: p.x, y: p.y, w, h });
    }
    return o.hits;
  }

  // ===================== AŞAMA 2 =====================
  let P2;
  function p2Init() {
    P2 = { on: { topk: false, plimit: false, tcache: false, bcache: false, ajax: false }, qps: 24000, roll: [], test: null, dbQ: 0, crash: 0, balls: [], acc: 0, typeT: 0, typeI: 0, last: { p99: 0, p50: 0, ontime: 1 }, hist: new Array(8).fill(0), dbRate: 0 };
    panel.innerHTML = '';
    const sw = (k, label, desc) => el('label', {}, el('span', {}, el('input', { type: 'checkbox', id: 'c13p2-' + k, onchange: e => { P2.on[k] = e.target.checked; say(`${e.target.checked ? '✓' : '✗'} ${label}`); } }), ' ' + label), el('small', { class: 'muted', text: desc }));
    const qv = el('b', { text: fmt(P2.qps) }); P2.qv = qv; P2.panel = panel;
    const q = el('input', { type: 'range', min: 0, max: 60000, step: 1000, value: P2.qps, id: 'c13p2-qps', oninput: e => { P2.qps = +e.target.value; qv.textContent = fmt(P2.qps); } });
    const box = el('div', { class: 'verdict', id: 'c13p2-box', style: { fontFamily: 'var(--mono)', transition: 'background .2s' } });
    const sugg = el('div', { class: 'pool', id: 'c13p2-sugg', style: { marginTop: '6px', minHeight: '40px' } });
    P2.box = box; P2.sugg = sugg;
    panel.append(
      el('div', { class: 'sliders' }, sw('topk', 'Düğümde top-k önbelleği', 'Alt ağaç dolaşma ve sıralama yok'), sw('plimit', 'Prefix sınırı (50)', 'Prefix bulma O(1)'), sw('tcache', 'Trie Cache', 'Trie bellekte; miss → Trie DB'),
        sw('bcache', 'Tarayıcı önbelleği (max-age=3600)', 'Tekrarlanan prefix sunucuya gitmez'), sw('ajax', 'AJAX', 'Sayfa yenilenmeden istek')),
      el('div', { class: 'sliders' }, el('label', {}, el('span', {}, 'Trafik (QPS) ', qv), q)),
      el('div', { class: 'simctl' }, el('button', { class: 'primary', id: 'c13p2-test', text: '▶ 60 sn tepe yük testi (48.000 QPS)', onclick: p2Start }),
        el('button', { class: 'ghost', text: 'Cache sunucusunu çökert', onclick: () => { P2.crash = 10; say('⚠ Bir Trie Cache sunucusu çöktü: miss oranı %50’ye fırladı; geri doldurma başlıyor.'); } })),
      el('p', { class: 'muted', text: 'Canlı arama kutusu (bir kullanıcı yazıyor):' }), box, sugg);
    say('Aşama 2: Bütün optimizasyonlar kapalı. Gecikme histogramını izle, sonra anahtarları aç ve tepe yük testini başlat.');
  }
  function p2Start() {
    if (P2.test) return;
    P2.qps = 48000; const panel = P2.panel; const q = panel.querySelector('#c13p2-qps'); q.value = 48000; q.disabled = true; P2.qv.textContent = fmt(48000); P2.dbQ = 0;
    panel.querySelectorAll('input[type=checkbox]').forEach(x => x.disabled = true);
    panel.querySelector('#c13p2-test').disabled = true;
    P2.test = { t: 0, lat: [], crashed: false }; P2.roll = [];
    say('Test başladı: 60 sn boyunca 48.000 QPS (3× hızlı oynatılıyor). Ayarlar kilitlendi.');
  }
  function p2End() {
    const a = P2.test.lat.sort((x, y) => x - y); const p99 = a[Math.floor(a.length * .99)] || 0;
    const late = a.filter(x => x > 100).length / a.length;
    P2.test = null; const panel = P2.panel;
    panel.querySelector('#c13p2-qps').disabled = false; panel.querySelectorAll('input[type=checkbox]').forEach(x => x.disabled = false); panel.querySelector('#c13p2-test').disabled = false;
    say(`Test bitti: p99 = ${p99.toFixed(1)} ms, geç yanıt oranı %${(late * 100).toFixed(2)} (puan: zamanında +1, geç −2).`);
    if (p99 <= 100) star(1, `p99 ${p99.toFixed(1)} ms ≤ 100 ms: kâhin hiç kekelemedi!`);
    else {
      const o = P2.on, tips = [];
      if (!o.ajax) tips.push('AJAX kapalı: her istek +80 ms sayfa yenileme');
      if (!o.topk) tips.push('kısa prefix’lerde alt ağaç dolaşma + sıralama yüzlerce ms');
      if (!o.plimit) tips.push('botların binlerce karakterlik sorguları prefix bulmayı uzatıyor');
      if (!o.tcache) tips.push('Trie Cache yok: tüm istekler Trie DB’ye, DB kapasitesi aşılıyor');
      else if (!o.bcache) tips.push('cache çöktüğünde miss’ler DB kapasitesini aşıyor; tarayıcı önbelleği yükü azaltır');
      say('✘ p99 > 100 ms. İpucu: ' + (tips.join('; ') || 'yeniden dene') + '.');
      api.toast('p99 100 ms’nin üstünde. Log’daki ipuçlarına bak.');
    }
  }
  function p2Tick() { // 0,1 sn simülasyon
    const o = P2.on, qps = P2.qps;
    if (P2.test) { P2.test.t += .1; if (!P2.test.crashed && P2.test.t >= 30) { P2.test.crashed = true; P2.crash = 10; say('⚠ 30. saniye: bir Trie Cache sunucusu çöktü! Miss oranı %50, 10 sn içinde geri doldurma ile %5’e iniyor.'); } }
    if (P2.crash > 0) P2.crash = Math.max(0, P2.crash - .1);
    const miss = !o.tcache ? 1 : P2.crash > 0 ? .05 + .45 * (P2.crash / 10) : .05;
    const dbRate = qps * (o.bcache ? 1 - BC_HIT : 1) * miss; P2.dbRate = dbRate;
    P2.dbQ = Math.min(DB_CAP * 2, Math.max(0, P2.dbQ + (dbRate - DB_CAP) * .1)); // istemci zaman aşımı: kuyruk en fazla ~2 sn
    const wait = P2.dbQ / DB_CAP * 1000;
    const S = 50; const lat = [];
    for (let i = 0; i < S; i++) {
      let t;
      if (o.bcache && Math.random() < BC_HIT) t = 1;
      else {
        const bot = Math.random() < BOT_P; const len = bot ? 2000 + Math.floor(Math.random() * 4000) : 1 + Math.floor(Math.random() * 20);
        t = NET + (o.ajax ? 0 : AJAX_PEN) + (Math.random() < miss ? T_DB + T_CACHE + wait : T_CACHE) + (o.topk ? 0 : naive(cOf(len))) + 0.05 * (o.plimit ? Math.min(len, 50) : len);
      }
      lat.push(t);
    }
    P2.roll.push(lat); if (P2.roll.length > 20) P2.roll.shift();
    if (P2.test) P2.test.lat.push(...lat);
    if (P2.test && P2.test.t >= 60) p2End();
    // görsel toplar: ekranda QPS/1000 top/sn
    if (!api.reduced()) { let n = qps / 10000; while (n > 0) { if (Math.random() < n) { const t = lat[Math.floor(Math.random() * lat.length)]; P2.balls.push({ t: 0, kind: t === 1 ? 'bc' : t > NET + T_DB ? 'db' : 'hit', lat: t }); } n -= 1; } }
  }
  function p2Stats() {
    const a = P2.roll.flat().sort((x, y) => x - y); if (!a.length) return;
    P2.last = { p99: a[Math.floor(a.length * .99)], p50: a[Math.floor(a.length * .5)], ontime: a.filter(x => x <= 100).length / a.length };
    const b = [25, 50, 75, 100, 150, 200, 400, Infinity]; P2.hist = b.map(() => 0); a.forEach(x => { P2.hist[b.findIndex(v => x <= v)]++; }); P2.histN = a.length;
  }
  function p2Typing(dt) {
    P2.typeT += dt; if (P2.typeT < .55) return; P2.typeT = 0;
    const word = 'dinner'; P2.typeI = (P2.typeI + 1) % (word.length + 2); const k = Math.min(word.length, P2.typeI);
    if (!k) { P2.box.textContent = 'Ara: ▌'; P2.sugg.innerHTML = ''; return; }
    const pre = word.slice(0, k); P2.box.textContent = `Ara: ${pre}▌   (search?q=${pre})`;
    const stutter = P2.last.p99 > 100;
    if (!P2.on.ajax) { P2.box.style.background = '#a9c4bf55'; setTimeout(() => { if (P2 && P2.box) P2.box.style.background = ''; }, 160); }
    const show = () => { if (!P2 || !P2.sugg.isConnected) return; P2.sugg.innerHTML = ''; (SUGG[pre] || []).forEach(s => P2.sugg.append(el('span', { class: 'chip', text: s }))); };
    if (stutter) { P2.sugg.style.opacity = .35; setTimeout(() => { show(); if (P2 && P2.sugg) P2.sugg.style.opacity = 1; }, 380); } else { P2.sugg.style.opacity = 1; show(); }
  }
  function p2Draw(dt) {
    const o = P2.on, top = H * .08, laneY = H * .3;
    const nar = W < 520;
    const cols = [['Tarayıcı', C.sand], ['LB', C.teal], ['API', C.blue], ['Filtre', C.coral], [nar ? 'Cache' : 'Trie Cache', C.coral], [nar ? 'DB' : 'Trie DB', C.gold]];
    const xs = cols.map((_, i) => W * (.08 + i * .168));
    const fs = Math.max(10, Math.min(13, W / 60)); ctx.font = `600 ${nar ? fs - 1 : fs}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xs[0], laneY); ctx.lineTo(xs[5], laneY); ctx.stroke();
    cols.forEach(([n, c], i) => {
      const off = (i === 4 && !o.tcache) || (i === 4 && P2.crash > 0);
      const w = Math.min(W * .158, 96), h = fs * 2.6;
      ctx.fillStyle = off ? '#4a1620' : '#0d3b41'; ctx.strokeStyle = off ? C.bad : c; ctx.beginPath(); ctx.roundRect(xs[i] - w / 2, laneY - h / 2, w, h, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.sand; ctx.fillText(n, xs[i], laneY);
    });
    if (o.bcache) { ctx.fillStyle = C.good; ctx.font = `${fs - 1}px Rubik, sans-serif`; ctx.fillText('önbellek', xs[0], laneY + fs * 2.1); }
    if (!o.tcache) { ctx.fillStyle = C.bad; ctx.font = `${fs - 1}px Rubik, sans-serif`; ctx.fillText('kapalı', xs[4], laneY + fs * 2.1); }
    // DB yükü
    const load = Math.min(2, P2.dbRate / DB_CAP);
    ctx.fillStyle = '#ffffff14'; ctx.fillRect(xs[5] - 40, top - 6, 80, 8); ctx.fillStyle = load > 1 ? C.bad : C.good; ctx.fillRect(xs[5] - 40, top - 6, 80 * Math.min(1, load / 1), 8);
    ctx.fillStyle = C.muted; ctx.font = `${fs - 2}px Rubik, sans-serif`; ctx.fillText(`DB yükü %${Math.round(load * 100)}`, xs[5], top + 10);
    // toplar
    P2.balls.forEach(b => b.t += dt * 1.6);
    P2.balls = P2.balls.filter(b => b.t < 1);
    P2.balls.forEach(b => {
      const endI = b.kind === 'bc' ? 0 : b.kind === 'db' ? 5 : 4; const t = b.t;
      let x; if (endI === 0) x = xs[0] + Math.sin(t * Math.PI) * W * .05; else { const k = t < .5 ? t * 2 : 2 - t * 2; x = xs[0] + (xs[endI] - xs[0]) * k; }
      ctx.fillStyle = b.lat > 100 ? C.bad : C.good; ctx.beginPath(); ctx.arc(x, laneY - fs * 2.2 + (b.lat % 7) * 1.5, 3.5, 0, 7); ctx.fill();
    });
    // histogram
    const hx = W * .08, hy = H * .5, hw = W * .84, hh = H * .36, n = P2.histN || 1, LB = ['≤25', '≤50', '≤75', '≤100', '≤150', '≤200', '≤400', '400+'];
    const bw = hw / 8;
    ctx.fillStyle = C.muted; ctx.textAlign = 'left'; ctx.font = `${fs - 1}px Rubik, sans-serif`; ctx.fillText('Gecikme dağılımı (son 2 sn, ms)', hx, hy - 26);
    P2.hist.forEach((v, i) => { const h = hh * v / n; ctx.fillStyle = i < 4 ? C.good : C.bad; ctx.fillRect(hx + i * bw + 3, hy + hh - h, bw - 6, h); ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.fillText(LB[i], hx + i * bw + bw / 2, hy + hh + 12); });
    ctx.strokeStyle = C.gold; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(hx + 4 * bw, hy); ctx.lineTo(hx + 4 * bw, hy + hh); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = C.gold; ctx.fillText('100 ms', hx + 4 * bw, hy - 9);
    if (P2.test) { const p = P2.test.t / 60; ctx.fillStyle = '#ffffff14'; ctx.fillRect(hx, H - 8, hw, 5); ctx.fillStyle = C.coral; ctx.fillRect(hx, H - 8, hw * p, 5); }
  }

  // ===================== AŞAMA 3 =====================
  let P3;
  const BAN = 'be▇▇▇▇▇';
  function p3Init() {
    const t = new Trie(); [['be', 15], ['bee', 20], ['beer', 10], ['best', 35]].forEach(([q, f]) => t.insert(q, f)); t.build();
    P3 = { trie: t, step: 'pick', updated: new Set(), stale: new Set(), mistakes: 0, banned: false, filter: false, delProg: 0, deleting: false, countdown: 0, traffic: false, reqT: 0, violated: false, rebuilt: false, choice: null };
    panel.innerHTML = '';
    P3.lists = el('div', { class: 'nums', style: { marginTop: '8px' } });
    P3.act = el('div');
    const nb = el('div', { class: 'pool', 'aria-label': 'Düğümler' }); ['kök', 'b', 'be', 'bee', 'bes', 'beer', 'best'].forEach(k => nb.append(el('button', { class: 'token', id: 'c13p3-n-' + (k === 'kök' ? 'root' : k), text: k, onclick: () => { const n = P3.trie.walk(k === 'kök' ? '' : k); if (n) p3Click(n); } })));
    panel.append(el('p', { class: 'muted', text: 'Önce "beer" düğümüne dokun (ağaçta ya da aşağıdaki düğmelerde) ve frekansını 30 yap. Sonra top listesi bayatlayan ataları aşağıdan yukarıya doğru tek tek güncelle.' }), nb, P3.lists, P3.act);
    p3Lists(); say('Aşama 3: Trie (Şekil 13-13 düzeni): be 15, bee 20, beer 10, best 35.');
  }
  function p3Lists() {
    P3.lists.innerHTML = '';
    for (const [n] of P3.trie.nodes()) {
      if (n.pre === '') continue;
      const st = P3.stale.has(n.pre) ? 'bayat' : P3.updated.has(n.pre) ? 'güncel' : '';
      const shown = n.topk.filter(x => !(P3.filter && x[0] === BAN));
      P3.lists.append(el('div', { class: 'numrow', style: { gap: '10px' } }, el('span', { text: `"${n.pre}"${st ? ' · ' + st : ''}`, style: { flex: '0 0 auto', whiteSpace: 'nowrap' } }), el('b', { text: '[' + shown.map(x => `${x[0]} ${x[1]}`).join(', ') + ']', style: { textAlign: 'right', minWidth: 0, color: st === 'bayat' ? 'var(--bad)' : st === 'güncel' ? 'var(--good)' : '' } })));
    }
  }
  function p3Click(n) {
    if (P3.step === 'pick') {
      if (n.pre !== 'beer') { say('Önce güncellenecek sorgu düğümünü seç: "beer".'); return; }
      n.freq = 30; P3.step = 'prop'; P3.updated.add('beer');
      // beer'i içeren tüm ata listeleri artık bayat
      ['bee', 'be', 'b'].forEach(p => P3.stale.add(p));
      const nb = P3.trie.walk('beer'); nb.topk = topK([['beer', 30]]);
      say('beer: 10 → 30. "beer" listesini taşıyan atalar artık bayat! Aşağıdan yukarı güncelle.'); p3Lists(); return;
    }
    if (P3.step !== 'prop') return;
    const order = ['bee', 'be', 'b'];
    const next = order.find(p => P3.stale.has(p));
    if (n.pre === 'beer') { say('beer zaten 30. Şimdi atalarını güncelle.'); return; }
    if (!['bee', 'be', 'b', ''].includes(n.pre)) { P3.mistakes++; say(`✘ "${n.pre || 'kök'}" beer’in atası değil; listesi değişmez (−20).`); drawHud(); return; }
    if (n.pre === '' ) { say('Kök de bir atadır; ama önce alt atalar. Sıradaki: "' + (next || 'b') + '".'); if (next) return; }
    if (n.pre !== next && next) { say(`Atalar aşağıdan yukarı güncellenir: önce "${next}".`); return; }
    if (!next) return;
    n.topk = topK(P3.trie.collect(n)); P3.stale.delete(n.pre); P3.updated.add(n.pre);
    say(`✓ "${n.pre}" → [${n.topk.map(x => x.join(' ')).join(', ')}]`);
    if (!P3.stale.size) { P3.trie.root.topk = topK(P3.trie.collect(P3.trie.root)); say('Kök de aynı şekilde güncellendi. Güncelleme tamam: bu yüzden tek düğüm güncellemesi yavaştır; büyük trie’de haftalık inşa tercih edilir.'); P3.step = 'filter'; p3FilterStart(); }
    p3Lists();
  }
  function p3FilterStart() {
    // yeni bir sorgu loglardan geldi ve en popüler oldu (yasaklı)
    const be = P3.trie.walk('be'), m = mkNode(BAN); m.freq = 40; be.kids.set('▇', m); P3.trie.build();
    P3.countdown = 8; P3.choice = null; P3.violated = false; P3.filter = false; P3.delProg = 0; P3.deleting = false; P3.rebuilt = false; P3.traffic = false;
    say(`⚠ Moderasyon: "${BAN}" (şiddet içerikli) önerisi "be" listelerinin tepesinde! 8 sn sonra kullanıcılar "be" yazmaya başlayacak.`);
    p3Act(); p3Lists();
  }
  function p3Act() {
    const a = P3.act; a.innerHTML = '';
    if (P3.step !== 'filter') return;
    a.append(el('h3', { text: 'Yasaklı öneri: ne yaparsın?', style: { marginTop: '12px' } }));
    const opts = [
      ['filter', 'Kuralı Trie Cache önündeki filtre katmanına ekle'],
      ['rebuild', 'Trie’yi şimdi baştan kur'],
      ['dbdel', 'Sadece DB’den sil ve bekle'],
    ];
    const row = el('div', { class: 'pool' });
    opts.forEach(([k, t]) => row.append(el('button', { class: 'token' + (P3.choice === k ? ' sel' : ''), disabled: !!P3.choice && P3.choice !== 'retry', text: t, onclick: () => p3Choose(k) })));
    a.append(row);
    const prog = el('div', { class: 'stat', style: { marginTop: '8px' } }, el('small', { text: 'Asenkron DB silme' }), el('b', { text: `%${Math.round(P3.delProg * 100)}` }));
    a.append(prog);
    if (P3.filter && P3.delProg >= 1 && !P3.rebuilt) a.append(el('div', { class: 'simctl' }, el('button', { class: 'primary', text: 'Haftalık inşayı çalıştır', onclick: () => {
      P3.trie = (() => { const t = new Trie(); [['be', 15], ['bee', 20], ['beer', 30], ['best', 35]].forEach(([q, f]) => t.insert(q, f)); t.build(); return t; })();
      P3.rebuilt = true; P3.traffic = false; say('Haftalık inşa: temiz veriyle yeni trie kuruldu; yasaklı sorgu artık trie’de hiç yok.'); p3Lists(); p3Act();
      if (!P3.violated) star(2, 'Güncelleme atalara yayıldı, yasaklı öneri kullanıcıya hiç gösterilmeden kaldırıldı.');
    } })));
    if (P3.violated) a.append(el('div', { class: 'simctl' }, el('button', { class: 'ghost', text: 'Yasaklı öneri sızdı (−100). Filtre kısmını yeniden dene', onclick: () => { P3.trie = (() => { const t = new Trie(); [['be', 15], ['bee', 20], ['beer', 30], ['best', 35]].forEach(([q, f]) => t.insert(q, f)); return t; })(); p3FilterStart(); } })));
    if (P3.rebuilt) a.append(el('div', { class: 'verdict', text: P3.violated ? 'İnşa temiz ama öneri bir kez sızdı. Yıldız için yeniden dene.' : 'Mükemmel: filtre anında süzdü, silme asenkron yapıldı, sonraki inşa temiz.' }));
  }
  function p3Choose(k) {
    P3.choice = k;
    if (k === 'filter') { P3.filter = true; P3.deleting = true; say('✓ Kural filtre katmanında: "be" yanıtlarından yasaklı öneri anında süzülüyor. Arka planda DB’den fiziksel silme başladı.'); }
    else if (k === 'rebuild') { say('✘ Trie inşası saatler sürer; bu sırada kullanıcılar yasaklı öneriyi görmeye devam eder.'); P3.deleting = false; }
    else { P3.deleting = true; say('✘ DB’den silme asenkron ve Trie Cache hâlâ eski snapshot’ı tutuyor: öneri gösterilmeye devam eder.'); }
    p3Act(); p3Lists();
  }
  function p3Tick(dt) {
    if (P3.step !== 'filter' || P3.rebuilt) return;
    if (P3.countdown > 0) { P3.countdown -= dt; if (P3.countdown <= 0) { P3.traffic = true; say('Trafik başladı: kullanıcılar "be" yazıyor.'); } }
    if (P3.deleting && P3.delProg < 1) { P3.delProg = Math.min(1, P3.delProg + dt / 4); if (P3.delProg >= 1) { say('DB’den fiziksel silme tamamlandı. Sonraki haftalık inşa temiz veri kullanacak.'); } p3Act(); }
    if (P3.traffic) {
      P3.reqT += dt; if (P3.reqT > 1.1) {
        P3.reqT = 0; const lst = P3.trie.walk('be').topk.filter(x => !(P3.filter && x[0] === BAN)).map(x => x[0]);
        const bad = lst.includes(BAN);
        say(`kullanıcı#${100 + Math.floor(Math.random() * 900)} "be" → [${lst.join(', ')}]${bad ? '  ✘ YASAKLI ÖNERİ GÖSTERİLDİ (−100)' : ''}`);
        if (bad && !P3.violated) { P3.violated = true; p3Act(); }
      }
    }
  }
  function p3Draw() {
    const pos = layoutTrie(P3.trie, 40, W - 40, 26, H - 34);
    P3.hits = drawTrie(P3.trie, pos, {
      state: n => P3.stale.has(n.pre) ? 'stale' : P3.updated.has(n.pre) ? 'ok' : n.pre === BAN ? 'stale' : null,
      target: P3.step === 'pick' ? P3.trie.walk('beer') : null,
    });
    if (P3.step === 'filter' && P3.countdown > 0 && !P3.filter) { ctx.fillStyle = C.gold; ctx.textAlign = 'left'; ctx.font = `600 ${Math.max(12, W / 50)}px Rubik, sans-serif`; ctx.fillText(`Trafik ${Math.ceil(P3.countdown)} sn sonra`, 12, 18); }
    if (P3.filter && !P3.rebuilt) { ctx.fillStyle = C.good; ctx.textAlign = 'left'; ctx.font = `600 ${Math.max(12, W / 50)}px Rubik, sans-serif`; ctx.fillText('Filtre katmanı aktif', 12, 18); }
  }
  cv.addEventListener('pointerdown', e => {
    if (phase !== 2 || !P3 || !P3.hits) return;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const h = P3.hits.find(o => Math.abs(o.x - x) < Math.max(o.w / 2, 18) && Math.abs(o.y - y) < Math.max(o.h / 2, 16));
    if (h) p3Click(h.n);
  });

  // ===================== AŞAMA 4 =====================
  let P4;
  function units(split) {
    const u = [];
    Object.keys(VOL).forEach(l => { if (l === split) { const f = SUBF[l] || [.28, .24, .28, .2]; SUBR.forEach((r, i) => u.push({ key: l + SUBS[i], label: l + r.replace('–', '–' + l), from: l + SUBS[i], to: l + r.split('–')[1], v: VOL[l] * f[i], letter: l })); } else u.push({ key: l, label: l, from: l, to: l, v: VOL[l], letter: l }); });
    return u;
  }
  function p4Init() {
    P4 = { split: '', smm: false, b: ['h', 'n', 'u'], balls: [], acc: 0 };
    panel.innerHTML = '';
    const sel = el('select', { id: 'c13p4-split', onchange: e => { P4.split = e.target.value; p4Sliders(); say(P4.split ? `"${P4.split}" harfi ikinci seviyede 4 aralığa bölündü: ${SUBR.map(r => P4.split + r.replace('–', '–' + P4.split)).join(', ')}.` : 'İkinci seviye bölme kaldırıldı.'); } },
      el('option', { value: '', text: 'Hiçbiri' }), ...Object.keys(VOL).map(l => el('option', { value: l, text: `"${l}" harfi` })));
    P4.sl = el('div', { class: 'sliders' });
    panel.append(el('p', { class: 'muted', text: 'Üç sınırı kaydırarak 26 harfi 4 shard’a böl. Kule yüksekliği = o aralıktaki geçmiş sorgu hacmi. Gerekirse ağır bir harfi ikinci seviyeye (ör. sa–sg, sh–sn…) böl.' }),
      P4.sl, el('div', { class: 'sliders' }, el('label', {}, 'İkinci seviyeye böl', sel),
        el('label', {}, el('span', {}, el('input', { type: 'checkbox', id: 'c13p4-smm', onchange: e => { P4.smm = e.target.checked; say(P4.smm ? '✓ Shard map manager: web sunucuları önce lookup DB’ye "hangi shard?" diye soruyor.' : 'Shard map manager kapalı.'); p4Check(); } }), ' Shard map manager'), el('small', { class: 'muted', text: 'prefix → shard lookup veritabanı' }))),
      P4.out = el('div', { class: 'verdict', id: 'c13p4-out' }));
    p4Sliders(); say('Aşama 4: Trie tek sunucuya sığmıyor. Başlangıç: harf sayısına göre eşit bölme.');
  }
  function p4Sliders() {
    const U = units(P4.split); P4.U = U;
    // sınırları anahtara göre yeniden eşle
    P4.idx = P4.b.map(k => { let i = U.findIndex(u => u.key === k); if (i < 0) i = U.findIndex(u => u.letter === k[0]); return Math.max(1, i); });
    P4.sl.innerHTML = '';
    P4.idx.forEach((v, j) => {
      const lb = el('b', { text: U[v].label });
      P4.sl.append(el('label', {}, el('span', {}, `Shard ${j + 2} başlangıcı: `, lb), el('input', { type: 'range', min: 1, max: U.length - 1, value: v, 'aria-label': `Shard ${j + 2} başlangıcı`, oninput: e => { P4.idx[j] = +e.target.value; P4.b[j] = U[P4.idx[j]].key; lb.textContent = U[P4.idx[j]].label; p4Check(); } })));
    });
    P4.b = P4.idx.map(i => U[i].key);
    p4Check();
  }
  function p4Loads() {
    const cuts = [...new Set(P4.idx)].sort((a, b) => a - b); const bd = [0, ...cuts, P4.U.length];
    const sh = []; for (let i = 0; i < bd.length - 1; i++) sh.push({ a: bd[i], b: bd[i + 1], load: P4.U.slice(bd[i], bd[i + 1]).reduce((s, u) => s + u.v, 0) });
    return sh;
  }
  function p4Check() {
    const sh = p4Loads(); const out = P4.out; if (!out) return;
    const ratio = sh.length < 4 ? Infinity : Math.max(...sh.map(s => s.load)) / Math.min(...sh.map(s => s.load));
    P4.ratio = ratio; drawHud();
    const rng = sh.map(s => P4.U[s.a].from === P4.U[s.b - 1].to ? P4.U[s.a].from : `${P4.U[s.a].from}–${P4.U[s.b - 1].to}`).join(' | ');
    if (sh.length < 4) { out.textContent = 'İki sınır aynı yerde: 4 shard gerekli.'; return; }
    if (ratio <= 1.3 && P4.smm) { out.textContent = `Dengeli! ${rng} · oran ${ratio.toFixed(2).replace('.', ',')} ≤ 1,3`; star(3, `Shard’lar dengeli (oran ${ratio.toFixed(2)}), shard map manager aktif.`); }
    else if (ratio <= 1.3) out.textContent = `Oran ${ratio.toFixed(2).replace('.', ',')} tuttu ama bu düzensiz aralıkları web sunucuları nereden bilecek? Shard map manager’ı aç.`;
    else out.textContent = `${rng} · en yüklü / en az yüklü = ${ratio.toFixed(2).replace('.', ',')} (hedef ≤ 1,3). ${P4.split ? '' : 'Sadece ilk harfle bu hedef zor: en ağır harfi ikinci seviyeye bölmeyi dene.'}`;
  }
  function p4Draw(dt) {
    const U = P4.U, sh = p4Loads(); const fs = Math.max(9, Math.min(13, W / 65));
    const stripY = H * .08, stripH = H * .28, x0 = W * .03, x1 = W * .97, uw = (x1 - x0) / U.length; const vmax = Math.max(...U.map(u => u.v));
    sh.forEach((s, si) => { for (let i = s.a; i < s.b; i++) { const u = U[i], h = stripH * u.v / vmax; ctx.fillStyle = SHC[si % 4]; ctx.globalAlpha = .85; ctx.fillRect(x0 + i * uw + 1, stripY + stripH - h, uw - 2, h); ctx.globalAlpha = 1;
      ctx.fillStyle = C.sand; ctx.font = `${u.key.length > 1 ? Math.max(7.5, fs - 3) : fs}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(u.key.length > 1 ? u.key : u.key, x0 + i * uw + uw / 2, stripY + stripH + fs); } });
    sh.slice(1).forEach(s => { ctx.strokeStyle = C.sand; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0 + s.a * uw, stripY - 4); ctx.lineTo(x0 + s.a * uw, stripY + stripH + 4); ctx.stroke(); });
    // kuleler
    const ty = H * .55, th = H * .36, tw = W * .13, total = U.reduce((s, u) => s + u.v, 0), ideal = total / 4, maxL = Math.max(ideal * 1.8, ...sh.map(s => s.load));
    const webX = W * .1, smmX = W * .3; const txs = sh.map((_, i) => W * (.47 + i * .15));
    ctx.font = `600 ${fs}px Rubik, sans-serif`;
    const box = (x, y, label, c) => { const w = Math.min(W * .16, 100), h = fs * 2.4; ctx.fillStyle = '#0d3b41'; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 8); ctx.fill(); ctx.stroke(); ctx.fillStyle = C.sand; ctx.textAlign = 'center'; ctx.fillText(label, x, y); };
    const midY = ty + th * .5;
    sh.forEach((s, i) => {
      const h = th * s.load / maxL, ok = P4.ratio <= 1.3;
      ctx.fillStyle = ok ? C.good : SHC[i % 4]; ctx.globalAlpha = .8; ctx.fillRect(txs[i] - tw / 2, ty + th - h, tw, h); ctx.globalAlpha = 1;
      ctx.fillStyle = C.sand; ctx.textAlign = 'center'; ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.fillText(`Shard ${i + 1}`, txs[i], ty + th + fs); ctx.font = `${fs - 1}px Rubik, sans-serif`; ctx.fillText(fmt(s.load * 10) + 'K', txs[i], ty + th - h - 8);
    });
    ctx.strokeStyle = C.gold; ctx.setLineDash([4, 4]); const iy = ty + th - th * ideal / maxL; ctx.beginPath(); ctx.moveTo(txs[0] - tw / 2 - 6, iy); ctx.lineTo(txs[txs.length - 1] + tw / 2 + 6, iy); ctx.stroke(); ctx.setLineDash([]);
    box(webX, midY, 'Web', C.blue); if (P4.smm) box(smmX, ty + th * .15, 'Shard map', C.violet);
    // istek topları
    if (!api.reduced()) { P4.acc += dt; if (P4.acc > .12) { P4.acc = 0; let r = Math.random() * total, ui = 0; while (ui < U.length - 1 && r > U[ui].v) { r -= U[ui].v; ui++; } const si = sh.findIndex(s => ui >= s.a && ui < s.b); P4.balls.push({ t: 0, si }); } }
    P4.balls.forEach(b => b.t += dt * .9); P4.balls = P4.balls.filter(b => b.t < 1);
    P4.balls.forEach(b => {
      const tx = txs[b.si] ?? txs[0], tyy = ty + th * .7; let x, y;
      if (P4.smm) { if (b.t < .5) { const k = b.t * 2; x = webX + (smmX - webX) * k; y = midY + (ty + th * .15 - midY) * k; } else { const k = (b.t - .5) * 2; x = smmX + (tx - smmX) * k; y = ty + th * .15 + (tyy - ty - th * .15) * k; } }
      else { x = webX + (tx - webX) * b.t; y = midY + (tyy - midY) * b.t; }
      ctx.fillStyle = SHC[b.si % 4]; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill();
    });
  }

  // ===================== HUD + döngü =====================
  function drawHud() {
    hud.innerHTML = '';
    hud.append(stat('Yıldız', stars.filter(Boolean).length + ' / 4', stars.every(Boolean) ? 'good' : ''));
    if (phase === 0 && P1) hud.append(stat('Kalan kart', String(P1.left.length)), stat('Düğüm', String(P1.nodesCreated)), stat('Yanlış sıra', String(P1.mistakes), P1.mistakes ? 'bad' : 'good'), stat('Liste', `${Math.max(0, Math.min(P1.ti, TARGETS.length))} / ${TARGETS.length}`));
    if (phase === 1 && P2) { const L = P2.last; hud.append(stat('QPS', fmt(P2.qps)), stat('p50', L.p50.toFixed(1) + ' ms'), stat('p99', L.p99.toFixed(1) + ' ms', L.p99 <= 100 ? 'good' : 'bad'), stat('Zamanında', '%' + (L.ontime * 100).toFixed(1), L.ontime >= .99 ? 'good' : 'bad'), stat('Test', P2.test ? Math.floor(P2.test.t) + ' / 60 sn' : '—')); }
    if (phase === 2 && P3) hud.append(stat('Bayat ata', String(P3.stale.size), P3.stale.size ? 'bad' : 'good'), stat('Yanlış dokunuş', String(P3.mistakes), P3.mistakes ? 'bad' : ''), stat('Filtre', P3.filter ? 'aktif' : 'yok', P3.filter ? 'good' : ''), stat('Sızıntı', P3.violated ? '−100' : '0', P3.violated ? 'bad' : 'good'));
    if (phase === 3 && P4) hud.append(stat('Max / min', isFinite(P4.ratio) ? P4.ratio.toFixed(2).replace('.', ',') : '∞', P4.ratio <= 1.3 ? 'good' : 'bad'), stat('Shard map', P4.smm ? 'açık' : 'kapalı', P4.smm ? 'good' : ''), stat('2. seviye', P4.split ? `"${P4.split}"` : '—'));
  }
  let phase = 0;
  function setPhase(i, force) {
    phase = i; panel = panels[i]; panels.forEach((p, j) => p.hidden = j !== i);
    aspect = ASP[i]; resize();
    if (force || !phaseInit[i]) { phaseInit[i] = true; [p1Init, p2Init, p3Init, p4Init][i](); }
    drawTabs(); drawHud();
  }
  const phaseInit = [];
  let last = performance.now(), raf = 0, hudAcc = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    try {
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      if (phase === 0) p1Draw(dt);
      else if (phase === 1) {
        P2.acc += dt * (P2.test ? 3 : 1); while (P2.acc >= .1) { P2.acc -= .1; p2Tick(); }
        p2Typing(dt); hudAcc += dt; if (hudAcc > .3) { hudAcc = 0; p2Stats(); drawHud(); }
        p2Draw(dt);
      } else if (phase === 2) { p3Tick(dt); p3Draw(); hudAcc += dt; if (hudAcc > .4) { hudAcc = 0; drawHud(); } }
      else p4Draw(dt);
    } catch (e) { console.error(e); cancelAnimationFrame(raf); }
  }
  resize(); setPhase(0, true);
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); P2 = null; };
}
