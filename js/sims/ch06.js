// Seviye 6 görevi: Quorum Kalesi. 8 node'lu halka, N/W/R, strict/sloppy quorum, gossip, hinted handoff,
// Merkle ile anti-entropy ve vector clock çakışma çözümü. 5 dalgayı hedeflere uyarak bitir.
import { el, fitCanvas, C } from '../ui.js';

const NN = 8, NKEYS = 200, CKEY = 42, TWO32 = 4294967296, SEG = TWO32 / NN;
const TICK = 100, TIMEOUT = 200, GOSSIP_MS = 500, OFFLINE_MS = 2000, FANOUT = 2, BUCKETS = 8;
const DC = [0, 1, 2, 0, 1, 2, 0, 1], DCN = ['DC-A', 'DC-B', 'DC-C'], DCC = ['#5aa9ff', '#ffd166', '#b48cff'];
const name = i => 's' + i;

function h32(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return h >>> 0; }
const hex4 = n => (n >>> 16).toString(16).padStart(4, '0');
const KPOS = Array.from({ length: NKEYS }, (_, k) => h32('key' + k));
const startIdx = k => Math.ceil(KPOS[k] / SEG) % NN; // saat yönünde ilk sunucu (s_i halkada i·2^32/8 konumunda)
const pref = (k, n) => Array.from({ length: n }, (_, j) => (startIdx(k) + j) % NN);

// vector clock karşılaştırma: 'eq' | 'lt' (a, b'nin atası) | 'gt' | 'cc' (kardeş)
function vcCmp(a, b) { let le = true, ge = true; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k] || 0, y = b[k] || 0; if (x < y) ge = false; if (x > y) le = false; } return le && ge ? 'eq' : le ? 'lt' : ge ? 'gt' : 'cc'; }
function mergeV(list, v) { // en büyük (maximal) sürümler kümesi
  if (list.some(x => { const c = vcCmp(v.vc, x.vc); return c === 'lt' || c === 'eq'; })) return list;
  return [...list.filter(x => vcCmp(x.vc, v.vc) !== 'lt'), v];
}
const covers = (list, v) => !!v && list.some(x => { const c = vcCmp(x.vc, v.vc); return c === 'gt' || c === 'eq'; });
const vcStr = vc => 'D(' + Object.keys(vc).sort((a, b) => a.slice(1) - b.slice(1)).map(k => `[${k},${vc[k]}]`).join(', ') + ')';

const WAVES = [
  { name: 'Dalga 1 · Normal trafik', dur: 12000, brief: 'Arıza yok, sadece trafik var. Ama bazı replikalar arada geç kalıyor (asenkron kopyalama). Bayat okuma görmemek için dengeli bir N/W/R seç.' },
  { name: 'Dalga 2 · Geçici arızalar', dur: 20000, ev: [[3000, 'kill', 2], [6000, 'kill', 3], [14000, 'revive', 2], [14000, 'revive', 3]], brief: 'Bir rafta sorun var: s2 ve ardından s3 bir süreliğine düşecek. Strict quorum işlemleri bloklayabilir; sloppy quorum ve hinted handoff ile ayakta kal.' },
  { name: 'Dalga 3 · Ağ bölünmesi', dur: 20000, ev: [[4000, 'partition'], [15000, 'heal']], brief: 'Ağ kablosu kopacak! İlk 4 saniyede “Partition çiz” ile halkayı ikiye bölen bir çizgi çizebilirsin (çizmezsen varsayılan kesim). Rozetindeki moda göre CP ya da AP davran.' },
  { name: 'Dalga 4 · Kalıcı kayıp', dur: 20000, ev: [[2000, 'destroy', 5], [4000, 'replace', 5]], brief: 's5’in diski tamamen yanacak ve yerine boş bir node gelecek. Veri kaybetme (N ≥ 2 olmalı) ve Merkle onarımıyla yeni node’u komşularıyla senkronla.' },
  { name: 'Dalga 5 · Çakışma', dur: 10000, ev: [[2000, 'conflict']], brief: 'İki oyuncu aynı envanter anahtarına (key42) aynı anda farklı değer yazacak. Vector clock’ları oku ve çakışmayı doğru uzlaştır.' },
];

export default function mount(host, api) {
  const reduced = () => { try { return api.reduced(); } catch (e) { return false; } };
  // ---------- DOM ----------
  const hud = el('div', { class: 'simhud' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Hash ring ve istek akışı' });
  const alertBox = el('div', { class: 'goal', 'aria-live': 'polite', style: { marginTop: '10px' } });
  const conflictBox = el('div', { class: 'ix', hidden: true });
  const sl = el('div', { class: 'sliders' });
  const mkS = (lbl, id, min, max, val) => { const b = el('b', { text: String(val) }); const i = el('input', { type: 'range', min, max, value: val, id, 'aria-label': lbl }); sl.append(el('label', {}, el('span', {}, lbl + ' ', b), i)); return { i, b }; };
  const sN = mkS('N (replika sayısı)', 'c6s-n', 1, 5, 3), sW = mkS('W (yazma ack)', 'c6s-w', 1, 3, 1), sR = mkS('R (okuma yanıtı)', 'c6s-r', 1, 3, 1), sRate = mkS('İstek / tick', 'c6s-rate', 5, 60, 20);
  const nwrNote = el('p', { class: 'muted', style: { margin: '0 0 6px' } });
  const ctl = el('div', { class: 'simctl' }); const ctl2 = el('div', { class: 'simctl' });
  const nodePanel = el('div', { class: 'verdict', hidden: true });
  const merklePanel = el('div', { hidden: true, style: { marginTop: '10px' } });
  const log = el('div', { class: 'log', style: { marginTop: '10px' } });
  host.append(hud, cv, alertBox, conflictBox, sl, nwrNote, ctl, ctl2, nodePanel, merklePanel, log);

  const bStart = el('button', { class: 'primary' });
  const bPause = el('button', { class: 'ghost', text: '❚❚ Duraklat' });
  const bQ = el('button', {});
  const bCut = el('button', { class: 'ghost', text: '✂ Partition çiz' });
  const mA = el('select', { 'aria-label': 'Merkle node A' }), mB = el('select', { 'aria-label': 'Merkle node B' });
  for (let i = 0; i < NN; i++) { mA.append(el('option', { value: i, text: name(i) })); mB.append(el('option', { value: i, text: name(i) })); }
  mA.value = 5; mB.value = 6;
  const bMerkle = el('button', { text: 'Merkle onarımı başlat' });
  const bReset = el('button', { class: 'ghost', text: '↺ Baştan' });
  ctl.append(bStart, bPause, bQ, bCut, bReset);
  ctl2.append(el('span', { class: 'muted', text: 'Anti-entropy:' }), mA, el('span', { text: '↔' }), mB, bMerkle);

  // ---------- durum ----------
  let st, sel = -1, cutMode = false, drag = null, won = false;
  function fresh() {
    const nodes = Array.from({ length: NN }, (_, i) => ({ i, alive: true, gen: 0, hb: 0, store: new Map(), hints: [], mem: Array.from({ length: NN }, () => ({ gen: 0, hb: 0, seen: 0 })), susp: new Set(), down: new Set(), fresh: false }));
    return { nodes, now: 0, acc: 0, tickN: 0, pending: [], acks: [], truth: new Map(), issued: new Map(), vid: 0,
      N: 3, W: 1, R: 1, sloppy: false, part: null, side: null, wave: -1, running: false, paused: false, wt: 0, evi: 0,
      tot: { req: 0, ok: 0, stale: 0, lost: 0, excl: 0, staleOk: 0 }, w: null, lats: [], repairs: 0, gap: 0, mode: null, cutArmed: false,
      conflict: null, resolved: false, waveDone: false, parts: [], pops: [], pulses: [], msgs: [], freeplay: false };
  }
  const say = m => { st.msgs.push(m); if (st.msgs.length > 60) st.msgs.shift(); log.textContent = st.msgs.slice(-9).join('\n'); log.scrollTop = 1e9; };

  // ---------- ağ yardımcıları ----------
  const reach = (a, b) => st.nodes[b].alive && st.nodes[a].alive && (!st.side || st.side[a] === st.side[b]);
  function latency(c, t) {
    if (c === t) return 1 + Math.random() * 2;
    const g = Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * Math.cos(6.283 * Math.random());
    let l = (DC[c] === DC[t] ? 5 : 25) + Math.exp(Math.log(5) + 0.6 * g);
    if (Math.random() < 0.03) l *= 4 + Math.random() * 8; // asenkron kopyalamada geç kalan replika
    return l;
  }
  function targetsFor(k, c) {
    const p = pref(k, st.N);
    if (!st.sloppy) return { t: p, hint: {} };
    const t = [], skipped = [], start = startIdx(k);
    for (let j = 0; j < NN && t.length < st.N; j++) { const x = (start + j) % NN; if (x !== c && st.nodes[c].down.has(x)) { if (p.includes(x)) skipped.push(x); continue; } t.push(x); }
    const hint = {}; t.filter(x => !p.includes(x)).forEach((x, i) => { if (skipped[i] != null) hint[x] = skipped[i]; });
    return { t, hint };
  }
  function stateAt(n, k, T) { let l = st.nodes[n].store.get(k) || []; for (const p of st.pending) if (p.node === n && p.key === k && p.at <= T && p.gen === st.nodes[n].gen) l = mergeV(l, p.v); return l; }
  function writeLocal(n, k, v) { const N0 = st.nodes[n]; N0.store.set(k, mergeV(N0.store.get(k) || [], v)); }
  function applyP(p) {
    const N0 = st.nodes[p.node]; writeLocal(p.node, p.key, p.v);
    if (p.hintFor >= 0) { if (reach(p.node, p.hintFor) && !N0.down.has(p.hintFor)) writeLocal(p.hintFor, p.key, p.v); else if (!N0.hints.some(h => h.target === p.hintFor && h.key === p.key)) N0.hints.push({ target: p.hintFor, key: p.key }); }
  }
  function flush(T) {
    if (st.pending.length) { const keep = []; for (const p of st.pending) { if (p.at > T) { keep.push(p); continue; } const N0 = st.nodes[p.node]; if (!N0.alive || N0.gen !== p.gen) continue; applyP(p); } st.pending = keep; }
    if (st.acks.length) { const keep = []; for (const a of st.acks) { if (a.at > T) { keep.push(a); continue; } const cur = st.truth.get(a.key); if (!cur || vcCmp(cur.vc, a.v.vc) === 'lt') st.truth.set(a.key, a.v); } st.acks = keep; }
  }
  function aliveCoord() { const a = st.nodes.filter(n => n.alive).map(n => n.i); return a[Math.floor(Math.random() * a.length)]; }

  // ---------- istekler ----------
  function put(k, val, c, opts = {}) {
    const { t, hint } = targetsFor(k, c);
    const vc = { ...(opts.base || st.issued.get(k) || {}) }; vc[name(c)] = (vc[name(c)] || 0) + 1;
    const v = { vc, val, id: ++st.vid }; if (!opts.noIssue) st.issued.set(k, vc);
    const acks = [];
    for (const x of t) { if (!reach(c, x)) continue; const l = latency(c, x); st.pending.push({ at: st.now + l, node: x, key: k, v, hintFor: hint[x] ?? -1, gen: st.nodes[x].gen }); if (l <= TIMEOUT) acks.push(l); }
    acks.sort((a, b) => a - b);
    const ok = acks.length >= st.W, lat = ok ? acks[st.W - 1] : TIMEOUT;
    if (ok) st.acks.push({ at: st.now + lat, key: k, v });
    return { ok, lat, t, v };
  }
  function get(k, c) {
    const { t } = targetsFor(k, c); const real = [], blank = [], P = pref(k, st.N);
    for (const x of t) {
      if (!reach(c, x)) continue; const l = latency(c, x); if (l > TIMEOUT) continue;
      const vs = stateAt(x, k, st.now + l);
      // yedek (hinted) node anahtarı hiç görmediyse “bilmiyorum” der: yalnızca başka yanıt yoksa sayılır
      (!vs.length && !P.includes(x) ? blank : real).push({ l, vs });
    }
    real.sort((a, b) => a.l - b.l); blank.sort((a, b) => a.l - b.l);
    const rs = real.length >= st.R ? real : [...real, ...blank.slice(0, st.R - real.length)];
    const lat = rs.length ? Math.max(...rs.slice(0, st.R).map(r => r.l)) : TIMEOUT;
    if (rs.length < st.R) return { ok: false, lat: TIMEOUT, t };
    let m = []; rs.slice(0, st.R).forEach(r => r.vs.forEach(v => { m = mergeV(m, v); }));
    const tr = st.truth.get(k);
    const stale = !!tr && !covers(m, tr);
    return { ok: true, lat, t, vals: m, stale };
  }
  function record(kind, r, c, sample) {
    const w = st.w; if (!w) return;
    const d3 = st.wave === 2 && !!st.part;
    if (d3 && st.mode === 'bank' && (st.sloppy || st.W + st.R <= st.N)) w.violation = true;
    w.req++;
    if (!r.ok) {
      if (d3 && st.mode === 'bank') { w.excl++; } else w.fail++;
    } else { w.ok++; st.lats.push(r.lat); if (st.lats.length > 1500) st.lats.splice(0, 500); }
    if (r.stale) { if (st.wave === 2 && st.mode === 'social') w.staleOk++; else w.stale++; }
    if (sample || r.stale || !r.ok) spawn(kind, r, c, sample);
  }
  function spawn(kind, r, c, full) {
    if (reduced()) { if (r.stale || !r.ok) st.pops.push({ cl: Math.floor(Math.random() * 3), text: r.ok ? 'STALE' : 'TIMEOUT', color: r.ok ? '#ffa94d' : C.bad, t: 0 }); return; }
    if (st.parts.length > 14 && full) return;
    st.parts.push({ cl: Math.floor(Math.random() * 3), c, t: r.t.filter(x => reach(c, x)), kind, res: !r.ok ? 'TIMEOUT' : r.stale ? 'STALE' : 'OK', p: 0 });
  }
  function traffic() {
    const n = +sRate.i.value;
    const evs = Array.from({ length: n }, () => st.now + Math.random() * TICK).sort((a, b) => a - b);
    let sampled = 0;
    for (const T of evs) {
      flush(T); const save = st.now; st.now = T;
      let k = Math.random() < 0.7 ? Math.floor(Math.random() * 20) : Math.floor(Math.random() * NKEYS); if (k === CKEY) k = 43;
      const c = aliveCoord(); if (c == null) { st.now = save; continue; }
      const isGet = Math.random() < 0.6;
      const r = isGet ? get(k, c) : put(k, 'v' + st.vid, c);
      const sample = sampled < 1 && Math.random() < 0.35; if (sample) sampled++;
      record(isGet ? 'get' : 'put', r, c, sample);
      st.now = save;
    }
  }

  // ---------- gossip + hinted handoff ----------
  function gossip() {
    st.nodes.forEach(N0 => { if (!N0.alive) return; N0.hb++; N0.mem[N0.i] = { gen: N0.gen, hb: N0.hb, seen: st.now }; });
    st.nodes.forEach(N0 => {
      if (!N0.alive) return;
      for (let f = 0; f < FANOUT; f++) {
        let j = Math.floor(Math.random() * (NN - 1)); if (j >= N0.i) j++;
        if (!reach(N0.i, j)) continue;
        const D = st.nodes[j];
        // push-pull: iki taraf da listesini daha büyük sayaçlarla günceller
        const mergeInto = (A, B) => A.mem.forEach((m, x) => { const d = B.mem[x]; if (m.gen > d.gen || (m.gen === d.gen && m.hb > d.hb)) B.mem[x] = { gen: m.gen, hb: m.hb, seen: st.now }; });
        mergeInto(N0, D); mergeInto(D, N0);
        if (!reduced() && st.pulses.length < 6 && Math.random() < .5) st.pulses.push({ a: N0.i, b: j, p: 0 });
      }
    });
  }
  function views() {
    st.nodes.forEach(N0 => { N0.susp = new Set(); if (!N0.alive) return; N0.mem.forEach((m, x) => { if (x !== N0.i && st.now - m.seen > OFFLINE_MS) N0.susp.add(x); }); });
    st.nodes.forEach(N0 => {
      const prev = N0.down; N0.down = new Set(); if (!N0.alive) return;
      // “down” ilanı: node kendisi şüpheleniyor ve erişebildiği node’lardan en az 2’si (kendisi dahil) aynı fikirde
      for (let x = 0; x < NN; x++) { if (x === N0.i || !N0.susp.has(x)) continue; let n = 0; st.nodes.forEach(D => { if (D.i !== x && (D.i === N0.i || reach(N0.i, D.i)) && D.susp.has(x)) n++; }); if (n >= 2) N0.down.add(x); }
      if (N0.i === 0) { N0.down.forEach(x => { if (!prev.has(x)) say(`gossip: ${name(x)} en az iki kaynakça “down” ilan edildi (s0’ın görüşü).`); }); prev.forEach(x => { if (!N0.down.has(x)) say(`gossip: ${name(x)} yeniden canlı görünüyor.`); }); }
    });
  }
  function handoff() {
    st.nodes.forEach(H => {
      if (!H.alive || !H.hints.length) return;
      const keep = []; let moved = 0; const per = {};
      H.hints.forEach(h => { if (reach(H.i, h.target) && !H.down.has(h.target)) { (H.store.get(h.key) || []).forEach(v => writeLocal(h.target, h.key, v)); moved++; per[h.target] = (per[h.target] || 0) + 1; } else keep.push(h); });
      H.hints = keep;
      if (moved) {
        Object.entries(per).forEach(([t, n]) => say(`hinted handoff: ${name(H.i)} → ${name(+t)}, ${n} anahtar devredildi.`));
        [...H.store.keys()].forEach(k => { if (!pref(k, st.N).includes(H.i) && !H.hints.some(h => h.key === k)) H.store.delete(k); });
      }
    });
  }

  // ---------- olaylar ----------
  function sideOf(px, py, L) { return ((L.bx - L.ax) * (py - L.ay) - (L.by - L.ay) * (px - L.ax)) > 0 ? 1 : 0; }
  const unitPos = i => { const a = i * Math.PI * 2 / NN; return [Math.sin(a), -Math.cos(a)]; };
  function applyCut(L) {
    const side = Array.from({ length: NN }, (_, i) => sideOf(...unitPos(i), L));
    const a = side.filter(x => x === 0).length;
    if (a < 2 || a > NN - 2) return false;
    st.part = L; st.side = side; return true;
  }
  const DEFAULT_CUT = (() => { const a = -Math.PI / 8; return { ax: Math.sin(a) * 1.4, ay: -Math.cos(a) * 1.4, bx: -Math.sin(a) * 1.4, by: Math.cos(a) * 1.4 }; })();
  function lostCheck(dead) {
    let lost = 0;
    st.truth.forEach((v, k) => {
      if (k === CKEY) return;
      const ok = st.nodes.some(N0 => N0.i !== dead && (covers(N0.store.get(k) || [], v) || st.pending.some(p => p.node === N0.i && p.key === k && p.gen === N0.gen && vcCmp(p.v.vc, v.vc) !== 'lt')));
      if (!ok) { lost++; st.truth.delete(k); st.issued.delete(k); }
    });
    return lost;
  }
  function revive(x) { const N0 = st.nodes[x]; N0.alive = true; N0.hb++; N0.mem.forEach(m => { m.seen = st.now; }); N0.mem[x] = { gen: N0.gen, hb: N0.hb, seen: st.now }; }
  function deliverInflight(x) { // çökme anında yoldaki yazmalar diske ulaşmış sayılır (geçici çöküşte disk korunur)
    st.pending = st.pending.filter(p => { if (p.node !== x || p.gen !== st.nodes[x].gen) return true; applyP(p); return false; });
  }
  function runEvent(e) {
    const [, type, x] = e; const N0 = st.nodes[x];
    if (type === 'kill') { deliverInflight(x); N0.alive = false; say(`⚠ ${name(x)} geçici olarak çöktü (veri diskinde duruyor).`); }
    if (type === 'revive') { revive(x); say(`✓ ${name(x)} geri geldi.`); }
    if (type === 'partition') { if (!st.part) { if (!(st.pendingCut && applyCut(st.pendingCut))) applyCut(DEFAULT_CUT); st.pendingCut = null; } st.cutArmed = false; cutMode = false; say('✂ Ağ bölündü: iki taraf birbirine ulaşamıyor.'); }
    if (type === 'heal') { st.part = null; st.side = null; flush(st.now + 1000); const n = syncAll(); say(`✓ Ağ onarıldı. Bölünme boyunca ayrışan replikalar senkronlandı (${n} kopya güncellendi).`); }
    if (type === 'destroy') {
      N0.alive = false; const lost = lostCheck(x);
      N0.store = new Map(); N0.hints = []; N0.gen++;
      if (st.w) st.w.lost += lost;
      say(`✖ ${name(x)} kalıcı olarak yok oldu.` + (lost ? ` ${lost} anahtarın son sürümü hiçbir replikada kalmadı: VERİ KAYBI!` : ' Kopyalar diğer replikalarda duruyor.'));
    }
    if (type === 'replace') { N0.hb = 0; N0.fresh = true; revive(x); say(`+ ${name(x)} yerine boş bir node geldi. Komşularıyla senkron değil!`); }
    if (type === 'conflict') startConflict();
    renderNodePanel();
  }

  // ---------- D5: çakışma ----------
  function startConflict() {
    st.nodes.forEach(N0 => { N0.store.delete(CKEY); N0.hints = N0.hints.filter(h => h.key !== CKEY); });
    st.pending = st.pending.filter(p => p.key !== CKEY); st.truth.delete(CKEY);
    const reps = pref(CKEY, st.N), first = reps[0];
    const base = { vc: { [name(first)]: 1 }, val: 'kılıç', id: ++st.vid };
    const cA = (first + 3) % NN, cB = (first + 6) % NN;
    const v1 = { vc: { ...base.vc, [name(cA)]: 1 }, val: 'kılıç, iksir', id: ++st.vid };
    const v2 = { vc: { ...base.vc, [name(cB)]: 1 }, val: 'kılıç, kalkan', id: ++st.vid };
    reps.forEach(n => { writeLocal(n, CKEY, base); writeLocal(n, CKEY, v1); writeLocal(n, CKEY, v2); });
    st.conflict = { base, v1, v2, first, cA, cB, step: 0, mistakes: 0, reps };
    if (!reduced()) { st.parts.push({ cl: 0, c: cA, t: reps, kind: 'put', res: 'OK', p: 0 }); st.parts.push({ cl: 2, c: cB, t: reps, kind: 'put', res: 'OK', p: 0 }); }
    say(`key42: ${name(cA)} “kılıç, iksir”, ${name(cB)} “kılıç, kalkan” yazdı; ikisi de aynı sürümden (${vcStr(base.vc)}) türedi.`);
    say(`get(key42) → İKİ sürüm döndü: ${vcStr(v1.vc)} ve ${vcStr(v2.vc)}`);
    drawConflict();
  }
  function drawConflict() {
    const cf = st.conflict; conflictBox.hidden = !cf || st.resolved; if (!cf || st.resolved) return;
    conflictBox.innerHTML = '';
    conflictBox.append(el('div', { class: 'ixhead', text: 'Çakışma çöz · key42 (oyuncu envanteri)' }));
    conflictBox.append(el('p', {}, el('b', { text: 'v1 ' }), `${vcStr(cf.v1.vc)} = {${cf.v1.val}}`, el('br'), el('b', { text: 'v2 ' }), `${vcStr(cf.v2.vc)} = {${cf.v2.val}}`, el('br'), el('span', { class: 'muted', text: `Ortak ata: ${vcStr(cf.base.vc)} = {${cf.base.val}}` })));
    const Q = [
      { q: '1/3 · Bu iki sürümün ilişkisi ne?', o: [['v1, v2’nin atası', 0], ['v2, v1’in atası', 0], ['Kardeşler: çakışma var', 1]], why: `v1’de ${name(cf.cA)} sayacı büyük, v2’de ${name(cf.cB)} sayacı büyük. Hiçbiri diğerini kapsamıyor.` },
      { q: '2/3 · İstemci olarak hangi değeri yazarsın?', o: [['v1: kılıç, iksir (son gelen kazansın)', 0], ['v2: kılıç, kalkan', 0], ['Birleştir: kılıç, iksir, kalkan', 1], ['Ortak ataya dön: kılıç', 0]], why: 'İki oyuncunun eklemesi de gerçek: envanter gibi verilerde uzlaştırma, iki dalı birleştirmektir. Birini seçmek veri kaybettirir.' },
      { q: `3/3 · Birleşik değeri ${name(cf.first)} işleyerek yazıyor. Yeni vector clock?`, o: [[vcStr({ [name(cf.first)]: 2 }), 0], [vcStr({ [name(cf.first)]: 2, [name(cf.cA)]: 1, [name(cf.cB)]: 1 }), 1], [vcStr({ [name(cf.first)]: 1, [name(cf.cA)]: 1, [name(cf.cB)]: 1 }), 0], [vcStr({ [name(cf.cA)]: 2, [name(cf.cB)]: 2 }), 0]], why: 'Yeni saat iki kardeşin de tüm sayaçlarını kapsamalı; yazmayı işleyen sunucunun sayacı da bir artar.' },
    ];
    const q = Q[cf.step];
    conflictBox.append(el('div', { class: 'q', text: q.q }));
    const opts = el('div', { class: 'opts' });
    q.o.forEach(([t, ok]) => opts.append(el('button', { class: 'opt', text: t, onclick: e => {
      if (!ok) { cf.mistakes++; e.currentTarget.classList.add('wrong'); e.currentTarget.disabled = true; api.toast(q.why); return; }
      say('✔ ' + q.why); cf.step++;
      if (cf.step >= Q.length) resolveConflict(); else drawConflict();
    } })));
    conflictBox.append(opts);
  }
  function resolveConflict() {
    const cf = st.conflict;
    const vc = { [name(cf.first)]: 2, [name(cf.cA)]: 1, [name(cf.cB)]: 1 };
    const v = { vc, val: 'kılıç, iksir, kalkan', id: ++st.vid };
    cf.reps.forEach(n => { if (st.nodes[n].alive) writeLocal(n, CKEY, v); });
    st.truth.set(CKEY, v); st.resolved = true; conflictBox.hidden = true;
    const after = (st.nodes[cf.reps[0]].store.get(CKEY) || []).length;
    say(`put(key42) ${vcStr(vc)} = {kılıç, iksir, kalkan}. get(key42) artık ${after} sürüm döndürüyor: çakışma çözüldü.`);
    drawAlert();
  }

  // ---------- Merkle ----------
  function leaf(n, k) { return k + ':' + (st.nodes[n].store.get(k) || []).map(v => vcStr(v.vc) + '=' + v.val).sort().join('|'); }
  function merkle(a, b) {
    const K = []; for (let k = 0; k < NKEYS; k++) { const p = pref(k, st.N); if (p.includes(a) && p.includes(b)) K.push(k); }
    if (!K.length) return null;
    const tree = n => { const lv = [Array.from({ length: BUCKETS }, (_, i) => h32(K.filter(k => Math.floor(k / (NKEYS / BUCKETS)) === i).map(k => leaf(n, k)).join(';')))]; while (lv[lv.length - 1].length > 1) { const p = lv[lv.length - 1], q = []; for (let i = 0; i < p.length; i += 2) q.push(h32(p[i] + '|' + p[i + 1])); lv.push(q); } return lv.reverse(); };
    const TA = tree(a), TB = tree(b), diff = [], visited = [];
    const walk = (d, i) => { visited.push([d, i, TA[d][i] !== TB[d][i]]); if (TA[d][i] === TB[d][i]) return; if (d === TA.length - 1) { diff.push(i); return; } walk(d + 1, 2 * i); walk(d + 1, 2 * i + 1); };
    walk(0, 0);
    let moved = 0;
    diff.forEach(bk => K.filter(k => Math.floor(k / (NKEYS / BUCKETS)) === bk).forEach(k => {
      if (leaf(a, k).slice(String(k).length) === leaf(b, k).slice(String(k).length)) return;
      const all = [...(st.nodes[a].store.get(k) || []), ...(st.nodes[b].store.get(k) || [])];
      all.forEach(v => { writeLocal(a, k, v); writeLocal(b, k, v); }); moved++;
    }));
    return { K, TA, TB, diff, moved, visited };
  }
  function runMerkle() {
    const a = +mA.value, b = +mB.value;
    if (a === b) { api.toast('İki farklı node seç.'); return; }
    if (!st.nodes[a].alive || !st.nodes[b].alive || !reach(a, b)) { api.toast('Onarım için iki node da çevrimiçi ve birbirine erişebilir olmalı.'); return; }
    const r = merkle(a, b);
    if (!r) { api.toast(`${name(a)} ve ${name(b)} ortak anahtar aralığı paylaşmıyor (N=${st.N} iken halkada en fazla ${st.N - 1} adım uzak olmalılar).`); return; }
    if (st.wave >= 0 && !won) st.repairs++;
    if (r.moved && st.nodes[a].fresh && gapOf(a) === 0) st.nodes[a].fresh = false;
    if (r.moved && st.nodes[b].fresh && gapOf(b) === 0) st.nodes[b].fresh = false;
    say(`Merkle ${name(a)} ↔ ${name(b)}: ${r.K.length} ortak anahtar, ${r.diff.length}/${BUCKETS} kova farklı, ${r.moved} anahtar aktarıldı.` + (r.diff.length ? '' : ' Kökler eşit: hiçbir şey taşınmadı.'));
    drawMerkle(a, b, r); updateGap(); drawAlert();
  }
  function drawMerkle(a, b, r) {
    merklePanel.hidden = false; merklePanel.innerHTML = '';
    const Wv = 1000, rows = r.TA.length, Hv = rows * 70 + 10; let s = '';
    const diffAt = (d, i) => r.TA[d][i] !== r.TB[d][i];
    const vis = new Set(r.visited.map(([d, i]) => d + ':' + i));
    for (let d = 0; d < rows; d++) { const n = r.TA[d].length; for (let i = 0; i < n; i++) {
      const x = (i + .5) * Wv / n, y = 35 + d * 70, w = Math.min(220, Wv / n - 8);
      if (d < rows - 1) [2 * i, 2 * i + 1].forEach(j => { const x2 = (j + .5) * Wv / r.TA[d + 1].length; s += `<line x1="${x}" y1="${y + 22}" x2="${x2}" y2="${y + 48}" stroke="#2b6d73" stroke-width="2"/>`; });
      const seen = vis.has(d + ':' + i), col = !seen ? '#2b6d73' : diffAt(d, i) ? '#ff5d73' : '#5ee6a8';
      s += `<rect x="${x - w / 2}" y="${y - 22}" width="${w}" height="44" rx="10" fill="#0d3b41" stroke="${col}" stroke-width="${seen ? 3 : 1.5}" opacity="${seen ? 1 : .5}"/>`;
      s += `<text x="${x}" y="${y + 6}" fill="${seen ? '#f4ead5' : '#a9c4bf'}" font-size="${n > 4 ? 15 : 18}" text-anchor="middle" font-family="JetBrains Mono, monospace">${hex4(r.TA[d][i])}${n > 4 ? '' : ' | '}${n > 4 ? '' : hex4(r.TB[d][i])}</text>`;
    } }
    merklePanel.append(el('h3', { text: `Merkle karşılaştırması: ${name(a)} | ${name(b)}` }), el('div', { class: 'diagram', html: `<svg viewBox="0 0 ${Wv} ${Hv}" role="img" aria-label="Merkle ağacı karşılaştırması">${s}</svg>` }),
      el('p', { class: 'muted', text: `Kökten başlandı; eşit dallara (yeşil) inilmedi, farklı dallar (kırmızı) takip edildi. Farklı kovalar: ${r.diff.length ? r.diff.map(i => `${i * 25}–${i * 25 + 24}`).join(', ') : 'yok'}. Aktarılan: ${r.moved} anahtar / ${r.K.length} ortak anahtar. Aktarım farkla orantılı, toplam veriyle değil.` }));
  }
  function gapOf(x) { let g = 0; st.truth.forEach((v, k) => { if (k !== CKEY && pref(k, st.N).includes(x) && !covers(st.nodes[x].store.get(k) || [], v)) g++; }); return g; }
  function updateGap() { st.gap = st.wave === 3 && st.nodes[5].fresh ? gapOf(5) : 0; }

  // ---------- dalga akışı ----------
  function waveStart(i) {
    st.wave = i; st.wt = 0; st.evi = 0; st.running = true; st.paused = false; st.waveDone = false;
    st.nodes.forEach(N0 => { if (!N0.alive) revive(N0.i); });
    flush(st.now + 1000); handoff(); syncAll();
    st.part = null; st.side = null; st.pendingCut = null; st.cutArmed = i === 2; cutMode = false;
    st.w = { req: 0, ok: 0, fail: 0, stale: 0, staleOk: 0, excl: 0, lost: 0, violation: false };
    if (i === 2) { st.mode = Math.random() < .5 ? 'bank' : 'social'; say(st.mode === 'bank' ? 'Rozet: BANKACILIK MODU → bölünmede bayat veri asla gösterilmemeli (CP: strict + W+R>N).' : 'Rozet: SOSYAL AKIŞ MODU → bölünmede de cevap vermeye devam et (AP: sloppy, düşük W/R).'); }
    if (i === 4) { st.conflict = null; st.resolved = false; }
    say(`▶ ${WAVES[i].name} başladı.`);
    syncCtl(); drawAlert();
  }
  function waveEnd() {
    const w = st.w, i = st.wave, succ = w.req - w.excl ? w.ok / (w.req - w.excl) : 1;
    const staleTot = st.tot.stale + w.stale; let ok = true; const why = [];
    if (i === 2 && st.mode === 'bank') { if (w.violation) { ok = false; why.push('bölünme sırasında sloppy quorum ya da W+R≤N kullandın (bankacılık CP ister)'); } if (w.stale) { ok = false; why.push(`${w.stale} bayat okuma oldu`); } }
    else if (succ < .95) { ok = false; why.push(`başarı oranı %${(succ * 100).toFixed(1)} (< %95)`); }
    if (!(i === 2 && st.mode === 'social') && !(i === 2 && st.mode === 'bank' && w.stale) && staleTot > 3) { ok = false; why.push(`toplam bayat okuma ${staleTot} (> 3)`); }
    if (w.lost) { ok = false; why.push(`${w.lost} anahtar kayboldu`); }
    if (i === 3) { updateGap(); if (st.gap > 0) { ok = false; why.push(`s5’te ${st.gap} anahtar eksik (Merkle onarımı yapılmadı)`); } }
    if (i === 4 && !st.resolved) { ok = false; why.push('çakışma çözülmedi'); }
    st.running = false; st.waveDone = true; st.lastOk = ok; st.lastWhy = why; st.lastSucc = succ;
    if (ok) {
      st.tot.req += w.req - w.excl; st.tot.ok += w.ok; st.tot.stale += w.stale; st.tot.lost += w.lost; st.tot.excl += w.excl; st.tot.staleOk += w.staleOk;
      say(`✔ ${WAVES[i].name} geçildi (başarı %${(succ * 100).toFixed(1)}).`);
      if (i === WAVES.length - 1) finish();
    } else say(`✘ ${WAVES[i].name} geçilemedi: ${why.join('; ')}.`);
    st.w = null; syncCtl(); drawAlert();
  }
  function finish() {
    const succ = st.tot.req ? st.tot.ok / st.tot.req : 1;
    const p50 = median();
    const stars = Math.max(1, [succ >= .98, p50 <= 40, st.repairs <= 2].filter(Boolean).length);
    won = true; st.stars = stars;
    if (succ >= .95 && st.tot.stale <= 3 && st.tot.lost === 0 && st.resolved) api.win(`Quorum Kalesi ayakta! Başarı %${(succ * 100).toFixed(1)}, bayat okuma ${st.tot.stale}, veri kaybı 0, ${st.repairs} onarım · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`);
    else say('Dalgalar bitti ama toplam hedefler tutmadı; baştan dene.');
  }
  function median() { if (!st.lats.length) return 0; const a = st.lats.slice(-1000).sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; }

  // ---------- kontroller ----------
  function syncSliders() {
    const n = +sN.i.value; [sW, sR].forEach(s => { s.i.max = n; if (+s.i.value > n) s.i.value = n; });
    const oldN = st.N; st.N = n; st.W = +sW.i.value; st.R = +sR.i.value;
    sN.b.textContent = n; sW.b.textContent = st.W; sR.b.textContent = st.R; sRate.b.textContent = sRate.i.value;
    if (oldN !== n) rebalance();
    const strong = st.W + st.R > st.N;
    nwrNote.textContent = (strong ? `W + R = ${st.W + st.R} > N = ${st.N}: strict quorum’da güçlü tutarlılık.` : `W + R = ${st.W + st.R} ≤ N = ${st.N}: bayat okuma mümkün!`) + (st.R === 1 && st.W === st.N ? ' Hızlı okuma ayarı.' : '') + (st.W === 1 && st.R === st.N ? ' Hızlı yazma ayarı.' : '') + ' N yalnızca dalgalar arasında değişir.';
    nwrNote.style.color = strong ? C.good : C.bad;
  }
  function syncAll() { // arka plan senkronu: her anahtarın canlı replikaları en yeni sürümlere getirilir
    let c = 0;
    for (let k = 0; k < NKEYS; k++) {
      let all = []; st.nodes.forEach(N0 => { if (N0.alive) (N0.store.get(k) || []).forEach(v => { all = mergeV(all, v); }); });
      if (!all.length) continue;
      pref(k, st.N).forEach(n => { if (!st.nodes[n].alive) return; const before = st.nodes[n].store.get(k) || []; if (all.every(v => covers(before, v))) return; all.forEach(v => writeLocal(n, k, v)); c++; });
    }
    return c;
  }
  function rebalance() { // N değişince veriyi yeni replika listelerine kopyala (arka plan senkronu)
    let c = 0; for (let k = 0; k < NKEYS; k++) { const all = []; st.nodes.forEach(N0 => (N0.store.get(k) || []).forEach(v => all.push(v))); if (!all.length) continue; pref(k, st.N).forEach(n => all.forEach(v => writeLocal(n, k, v))); c++; }
    if (c) say(`N = ${st.N}: ${c} anahtar yeni replika listelerine kopyalandı.`);
  }
  function syncCtl() {
    const inWave = st.running;
    sN.i.disabled = inWave;
    bQ.textContent = 'Quorum: ' + (st.sloppy ? 'Sloppy' : 'Strict'); bQ.className = st.sloppy ? 'primary' : '';
    bQ.setAttribute('aria-pressed', String(st.sloppy));
    bPause.disabled = !inWave && !st.freeplay; bPause.textContent = st.paused ? '▶ Devam' : '❚❚ Duraklat';
    bCut.disabled = !(st.cutArmed || st.freeplay); bCut.textContent = cutMode ? 'Çizgiyi çiz…' : st.freeplay && st.part ? '✓ Ağı onar' : '✂ Partition çiz';
    if (st.freeplay) { bStart.textContent = 'Serbest mod çalışıyor'; bStart.disabled = true; return; }
    bStart.disabled = inWave;
    if (inWave) bStart.textContent = WAVES[st.wave].name;
    else if (st.wave < 0) bStart.textContent = '▶ Dalga 1’i başlat';
    else if (st.waveDone && !st.lastOk) bStart.textContent = '↺ Dalgayı tekrar oyna';
    else if (st.wave >= WAVES.length - 1) { bStart.textContent = '▶ Serbest mod'; bStart.disabled = false; }
    else bStart.textContent = `▶ Dalga ${st.wave + 2}’yi başlat`;
  }
  bStart.onclick = () => {
    if (st.running) return;
    if (st.wave < 0) waveStart(0);
    else if (st.waveDone && !st.lastOk) waveStart(st.wave);
    else if (st.wave >= WAVES.length - 1) { st.freeplay = true; st.running = false; st.part = null; st.side = null; say('Serbest mod: node’ları öldür, ağı böl, ayarları kurcala. Sayaçlar artık hedefe sayılmıyor.'); syncCtl(); drawAlert(); }
    else waveStart(st.wave + 1);
  };
  bPause.onclick = () => { st.paused = !st.paused; syncCtl(); };
  bQ.onclick = () => { st.sloppy = !st.sloppy; say(st.sloppy ? 'Sloppy quorum: halkadaki ilk N sağlıklı (down ilan edilmemiş) node kullanılır; eksik replikanın işini sıradaki node ipucuyla (hint) devralır. Yedek node anahtarı hiç görmemişse yanıtı R’ye sayılmaz.' : 'Strict quorum: yalnızca asıl replika listesi; cevap vermeyen node beklenir.'); syncCtl(); };
  bCut.onclick = () => { if (st.freeplay && st.part) { st.part = null; st.side = null; syncAll(); say('✓ Ağ onarıldı, replikalar senkronlandı.'); syncCtl(); return; } cutMode = !cutMode; syncCtl(); if (cutMode) api.toast('Tuval üzerinde sürükleyerek halkayı ikiye bölen bir çizgi çiz.'); };
  bMerkle.onclick = runMerkle;
  bReset.onclick = () => { reset(); };
  [sN, sW, sR, sRate].forEach(s => s.i.addEventListener('input', () => { syncSliders(); drawAlert(); }));

  // node paneli
  function renderNodePanel() {
    if (sel < 0) { nodePanel.hidden = true; return; }
    const N0 = st.nodes[sel]; nodePanel.hidden = false; nodePanel.innerHTML = '';
    const status = !N0.alive ? 'çevrimdışı' : N0.fresh ? 'yeni (boş başladı)' : 'çevrimiçi';
    nodePanel.append(el('b', { text: `${name(sel)} · ${DCN[DC[sel]]} · ${status}` }), el('span', { class: 'muted', text: ` · ${[...N0.store.keys()].length} anahtar · ${N0.hints.length} hint` }));
    const btns = el('div', { class: 'simctl' },
      el('button', { text: 'Öldür (geçici)', disabled: !N0.alive, onclick: () => { deliverInflight(sel); N0.alive = false; say(`Sen ${name(sel)}’i geçici olarak kapattın.`); renderNodePanel(); } }),
      el('button', { class: 'danger', text: 'Kalıcı yok et', disabled: N0.fresh && !N0.store.size, onclick: () => { runEvent([0, 'destroy', sel]); runEvent([0, 'replace', sel]); } }),
      el('button', { text: 'Geri getir', disabled: N0.alive, onclick: () => { revive(sel); say(`${name(sel)} geri geldi.`); renderNodePanel(); } }),
      el('button', { class: 'ghost', text: 'Kapat', onclick: () => { sel = -1; renderNodePanel(); } }));
    nodePanel.append(btns);
    const tb = el('div', { class: 'scroll', style: { fontFamily: 'var(--mono)', fontSize: '13px' } });
    tb.append(el('div', { class: 'muted', text: `Üyelik listesi (${name(sel)}’in gözünden): üye · heartbeat · son artıştan beri` }));
    N0.mem.forEach((m, x) => { const age = (st.now - m.seen) / 1000; const d = N0.down.has(x) ? ' DOWN' : N0.susp.has(x) ? ' şüpheli' : ''; tb.append(el('div', { text: `${name(x)} · ${m.hb} · ${x === sel ? '—' : age.toFixed(1) + ' sn'}${d}`, style: { color: d ? C.bad : '' } })); });
    nodePanel.append(tb);
  }

  // ---------- uyarı kutusu ----------
  function drawAlert() {
    alertBox.innerHTML = '';
    const B = (t) => el('b', { text: t });
    if (st.freeplay) { alertBox.append(B('Serbest mod. '), 'Node’a tıkla, ağı böl, N/W/R ve quorum türüyle oyna; Merkle onarımını sağlıklı iki node arasında dene (kökler eşitse hiçbir şey taşınmaz).'); return; }
    if (st.wave < 0) { alertBox.append(B('Hazırlık. '), 'Halkada 8 sunucu (s0–s7) ve 3 veri merkezi var; her anahtar saat yönündeki ilk N sunucuya kopyalanır. Şu an W = R = 1: hızlı ama… Ayarını yap ve Dalga 1’i başlat. Bir node’a tıklayarak üyelik listesini görebilirsin.'); return; }
    const W0 = WAVES[st.wave];
    if (st.waveDone) {
      if (st.lastOk && st.wave === WAVES.length - 1) { alertBox.append(B(won ? `Tüm dalgalar tamam! ${'★'.repeat(st.stars || 1)}` : 'Dalgalar bitti.'), ' Yıldızlar: başarı ≥ %98, p50 ≤ 40 ms ve en fazla 2 Merkle onarımı.'); return; }
      alertBox.append(B(st.lastOk ? '✔ Dalga geçildi. ' : '✘ Dalga geçilemedi. '), st.lastOk ? 'Gerekirse N’yi şimdi değiştir; sonra sıradaki dalgayı başlat.' : 'Sebep: ' + st.lastWhy.join('; ') + '. Ayarlarını düzelt ve dalgayı tekrar oyna (veri durumu korunur, sayaçlar dalga başına döner).');
      return;
    }
    alertBox.append(B(W0.name + ' — '), W0.brief);
    const hint = [];
    if (st.W + st.R <= st.N && !(st.wave === 2 && st.mode === 'social')) hint.push('W + R ≤ N: bayat okuma riski!');
    if (st.wave === 1 && !st.sloppy && st.nodes.filter(n => !n.alive).length >= 2) hint.push('İki node düşük ve strict quorum: bazı anahtarların replika listesinde yeterli canlı node yok.');
    if (st.wave === 2) hint.push(st.mode === 'bank' ? 'Rozet: BANKACILIK (CP) → strict quorum + W+R>N; hata dönmek kabul, bayat veri kabul değil.' : 'Rozet: SOSYAL AKIŞ (AP) → sloppy quorum ve küçük W/R ile her isteğe cevap ver; bayatlık bu dalgada sayılmaz.');
    if (st.wave === 2 && st.cutArmed) hint.push('Kesim 4. saniyede: “✂ Partition çiz” ile çizgiyi sen belirle.');
    if (st.wave === 3 && st.nodes[5].fresh) hint.push(`Yeni s5’te ${st.gap} anahtar eksik. s5’i replika komşularıyla Merkle onarımına sok (ör. s5 ↔ s4, s5 ↔ s6).`);
    if (st.wave === 4 && st.conflict && !st.resolved) hint.push('Aşağıdaki çakışma panelini çöz.');
    if (st.wave === 3 && st.wt > W0.dur && st.gap > 0) hint.push('Süre doldu ama s5 eksik: onarımı bitirince dalga kapanır.');
    hint.forEach(h => alertBox.append(el('br'), el('span', { class: 'muted', text: h })));
  }
  function drawHud() {
    const w = st.w || { req: 0, ok: 0, excl: 0, stale: 0, lost: 0, staleOk: 0 };
    const req = st.tot.req + (w.req - w.excl), ok = st.tot.ok + w.ok, succ = req ? ok / req * 100 : 100;
    const stale = st.tot.stale + w.stale, lost = st.tot.lost + w.lost;
    const S = (l, v, c = '') => el('div', { class: 'stat ' + c }, el('small', { text: l }), el('b', { text: v }));
    hud.innerHTML = '';
    hud.append(S('Dalga', st.freeplay ? 'serbest' : st.wave < 0 ? '0/5' : `${st.wave + 1}/5` + (st.running ? ` · ${Math.max(0, Math.ceil((WAVES[st.wave].dur - st.wt) / 1000))} sn` : '')),
      S('Başarı', succ.toFixed(1) + '%', succ >= 95 ? 'good' : 'bad'), S('p50 gecikme', Math.round(median()) + ' ms'),
      S('Bayat okuma', `${stale} / 3`, stale > 3 ? 'bad' : stale ? '' : 'good'), S('Kayıp veri', String(lost), lost ? 'bad' : 'good'));
    if (st.wave === 3 && st.nodes[5].fresh) hud.append(S('s5 açığı', String(st.gap), st.gap ? 'bad' : 'good'));
    if (st.wave === 2 && st.mode) hud.append(S('Rozet', st.mode === 'bank' ? 'Bankacılık · CP' : 'Sosyal · AP'));
    if (st.w && st.w.excl) hud.append(S('Bilinçli ret (CP)', String(st.w.excl)));
  }

  // ---------- zaman döngüsü ----------
  function tick() {
    st.tickN++; st.now += TICK;
    if (st.running) {
      st.wt += TICK;
      const ev = WAVES[st.wave].ev || [];
      while (st.evi < ev.length && ev[st.evi][0] <= st.wt) runEvent(ev[st.evi++]);
    }
    if (st.tickN % (GOSSIP_MS / TICK) === 0) gossip();
    views(); handoff();
    if (st.running || st.freeplay) traffic(); else flush(st.now);
    if (st.running) {
      if (st.tickN % 5 === 0) updateGap();
      const W0 = WAVES[st.wave];
      const doneCond = st.wt >= W0.dur && (st.wave !== 3 || st.gap === 0 || st.wt >= W0.dur + 30000) && (st.wave !== 4 || st.resolved || st.wt >= W0.dur + 30000);
      if (doneCond) { flush(st.now + 1000); waveEnd(); }
    }
  }

  // ---------- çizim ----------
  let ctx, W, H;
  const resize = () => { const narrow = (cv.clientWidth || 600) < 600; ({ ctx, w: W, h: H } = fitCanvas(cv, narrow ? .82 : .5, 500)); };
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();
  const geo = () => { const nar = W < 500; const cx = W * (nar ? .6 : .57), cy = H * .5, R = Math.min(H * .38, W * (nar ? .285 : .31)); return { cx, cy, R, nr: Math.max(13, Math.min(24, R * .17)) }; };
  const npos = (i, g) => { const [x, y] = unitPos(i); return [g.cx + x * g.R, g.cy + y * g.R]; };
  const cpos = (c, g) => [Math.max(22, W * .07), H * (.28 + c * .22)];
  const toUnit = (x, y, g) => ({ x: (x - g.cx) / g.R, y: (y - g.cy) / g.R });

  function draw(dt) {
    const g = geo(); ctx.clearRect(0, 0, W, H);
    // halka ve anahtarlar
    ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffffff30';
    for (let k = 0; k < NKEYS; k++) { const a = KPOS[k] / TWO32 * Math.PI * 2; ctx.fillRect(g.cx + Math.sin(a) * (g.R - 7) - 1, g.cy - Math.cos(a) * (g.R - 7) - 1, 2, 2); }
    // seçili node'un sorumlu olduğu aralıklar
    if (sel >= 0) { ctx.strokeStyle = DCC[DC[sel]] + '88'; ctx.lineWidth = 8; for (let j = 0; j < st.N; j++) { const own = (sel - j + NN) % NN; const a1 = (own - 1) * Math.PI * 2 / NN - Math.PI / 2, a2 = own * Math.PI * 2 / NN - Math.PI / 2; ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R + 10 + j * 9, a1, a2); ctx.stroke(); } }
    // partition
    const L = drag || (st.part ? st.part : null);
    if (L) { const ax = g.cx + L.ax * g.R, ay = g.cy + L.ay * g.R, bx = g.cx + L.bx * g.R, by = g.cy + L.by * g.R; ctx.strokeStyle = C.bad; ctx.lineWidth = 4; ctx.setLineDash(drag ? [8, 6] : []); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]); }
    // istemciler
    ctx.font = `600 ${Math.max(10, Math.min(13, W / 60))}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let c = 0; c < 3; c++) { const [x, y] = cpos(c, g); ctx.strokeStyle = C.sand; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y - 6, 6, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y + 10, 11, Math.PI, 0); ctx.stroke(); }
    ctx.fillStyle = C.muted; ctx.fillText('İstemciler', cpos(0, g)[0] + 8, H * .1);
    // gossip nabızları
    st.pulses = st.pulses.filter(p => (p.p += dt * 1.6) < 1);
    st.pulses.forEach(p => { const [x1, y1] = npos(p.a, g), [x2, y2] = npos(p.b, g); const k = p.p; ctx.fillStyle = '#5ee6a8aa'; ctx.beginPath(); ctx.arc(x1 + (x2 - x1) * k, y1 + (y2 - y1) * k - Math.sin(k * Math.PI) * g.R * .25, 3, 0, 7); ctx.fill(); });
    // paketler
    const seg = .3;
    st.parts = st.parts.filter(p => (p.p += dt / seg) < 3.2);
    st.parts.forEach(p => {
      const [cx0, cy0] = cpos(p.cl, g), [kx, ky] = npos(p.c, g); const col = p.kind === 'put' ? C.coral : C.blue;
      const dot = (x, y, cc, r = 4.5) => { ctx.fillStyle = cc; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
      if (p.p < 1) dot(cx0 + (kx - cx0) * p.p, cy0 + (ky - cy0) * p.p, col);
      else if (p.p < 2) { const k = p.p - 1; p.t.forEach(t => { const [tx, ty] = npos(t, g); ctx.strokeStyle = col + '55'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(tx, ty); ctx.stroke(); dot(kx + (tx - kx) * k, ky + (ty - ky) * k, col, 3.5); }); }
      else if (p.p < 3) { const k = p.p - 2; dot(kx + (cx0 - kx) * k, ky + (cy0 - ky) * k, p.res === 'OK' ? C.good : p.res === 'STALE' ? '#ffa94d' : C.bad); }
      else if (!p.popped) { p.popped = true; st.pops.push({ cl: p.cl, text: p.res, color: p.res === 'OK' ? C.good : p.res === 'STALE' ? '#ffa94d' : C.bad, t: 0 }); }
    });
    // node'lar
    for (let i = 0; i < NN; i++) {
      const N0 = st.nodes[i], [x, y] = npos(i, g);
      const majorityDown = st.nodes.filter(D => D.down.has(i)).length >= 2;
      ctx.fillStyle = !N0.alive ? '#2a2f33' : N0.fresh ? '#3a2f12' : '#0d3b41';
      ctx.strokeStyle = i === sel ? C.sand : DCC[DC[i]]; ctx.lineWidth = i === sel ? 4 : 3;
      ctx.beginPath(); ctx.arc(x, y, g.nr, 0, 7); ctx.fill(); ctx.stroke();
      if (st.side) { ctx.fillStyle = st.side[i] ? '#ff5d7333' : '#5aa9ff33'; ctx.beginPath(); ctx.arc(x, y, g.nr + 6, 0, 7); ctx.fill(); }
      ctx.fillStyle = N0.alive ? C.sand : '#777'; ctx.font = `700 ${Math.round(g.nr * .62)}px Rubik, sans-serif`; ctx.fillText(name(i), x, y);
      if (!N0.alive) { ctx.strokeStyle = C.bad; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - g.nr * .6, y - g.nr * .6); ctx.lineTo(x + g.nr * .6, y + g.nr * .6); ctx.moveTo(x + g.nr * .6, y - g.nr * .6); ctx.lineTo(x - g.nr * .6, y + g.nr * .6); ctx.stroke(); }
      if (N0.hints.length) { ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(x + g.nr * .9, y - g.nr * .9, g.nr * .5, 0, 7); ctx.fill(); ctx.fillStyle = '#2b0b03'; ctx.font = `700 ${Math.round(g.nr * .45)}px Rubik`; ctx.fillText(N0.hints.length > 99 ? '99+' : String(N0.hints.length), x + g.nr * .9, y - g.nr * .9); }
      if (majorityDown) { ctx.fillStyle = N0.alive ? C.gold : C.bad; ctx.font = `700 ${Math.round(g.nr * .5)}px Rubik`; ctx.fillText(N0.alive ? 'kopuk' : 'DOWN', x, y + g.nr + 10); } // canlı ama bölünmenin öbür yanından “down” görünen node
    }
    // patlayan etiketler
    st.pops = st.pops.filter(p => (p.t += dt) < .9);
    for (let c = 0; c < 3; c++) { // istemci başına en yeni 2 etiket, üst üste binmeden
      const mine = st.pops.filter(p => p.cl === c); st.pops = st.pops.filter(p => p.cl !== c || mine.slice(-2).includes(p));
      mine.slice(-2).forEach((p, j, a) => { const [x, y] = cpos(c, g); ctx.globalAlpha = 1 - p.t / .9; ctx.fillStyle = p.color; ctx.font = `700 ${Math.max(9, Math.min(13, W / 55))}px Rubik`; ctx.textAlign = 'left'; ctx.fillText(p.text, x + 14, y - 20 - (a.length - 1 - j) * 15 - p.t * 10); ctx.globalAlpha = 1; });
    }
    ctx.textAlign = 'center';
    // lejant
    ctx.textAlign = 'left'; ctx.font = `${Math.max(10, Math.min(12, W / 70))}px Rubik`;
    DCN.forEach((d, j) => { ctx.fillStyle = DCC[j]; ctx.fillText('● ' + d, 8, H - 12 - j * 15); });
    ctx.textAlign = 'center';
  }

  // ---------- tuval etkileşimi ----------
  const ptr = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => {
    const [x, y] = ptr(e), g = geo();
    if (cutMode) { const u = toUnit(x, y, g); drag = { ax: u.x, ay: u.y, bx: u.x, by: u.y }; cv.setPointerCapture(e.pointerId); return; }
    let best = -1, bd = 1e9; for (let i = 0; i < NN; i++) { const [nx, ny] = npos(i, g); const d = Math.hypot(nx - x, ny - y); if (d < bd) { bd = d; best = i; } }
    if (bd <= g.nr + 10) { sel = best === sel ? -1 : best; renderNodePanel(); }
  });
  cv.addEventListener('pointermove', e => { if (!drag) return; const [x, y] = ptr(e); const u = toUnit(x, y, geo()); drag.bx = u.x; drag.by = u.y; });
  cv.addEventListener('pointerup', () => {
    if (!drag) return; const L = drag; drag = null;
    if (Math.hypot(L.bx - L.ax, L.by - L.ay) < .3) { api.toast('Çizgi çok kısa; halkanın bir yanından öbür yanına sürükle.'); return; }
    if (!applyCut(L)) { api.toast('Her iki tarafta en az 2 node kalmalı. Yeniden çiz.'); return; }
    cutMode = false;
    if (st.cutArmed) { st.part = null; st.side = null; st.pendingCut = L; say('Kesim çizgin hazır: 4. saniyede ağ tam buradan kopacak.'); }
    else say(`✂ Ağ bölündü: {${st.side.map((s, i) => s ? null : name(i)).filter(Boolean).join(', ')}} | {${st.side.map((s, i) => s ? name(i) : null).filter(Boolean).join(', ')}}`);
    syncCtl();
  });
  function reset() { st = fresh(); won = false; sel = -1; cutMode = false; drag = null; sN.i.value = 3; sW.i.value = 1; sR.i.value = 1; conflictBox.hidden = true; merklePanel.hidden = true; log.textContent = ''; syncSliders(); say('Halka hazır: 8 sunucu, 3 veri merkezi, 200 anahtar. Ayarlarını yap ve Dalga 1’i başlat.'); syncCtl(); drawAlert(); renderNodePanel(); drawHud(); }

  let raf = 0, last = performance.now(), hudAcc = 0, panelAcc = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    try {
      if ((st.running || st.freeplay) && !st.paused) { st.acc += dt * 1000; while (st.acc >= TICK) { st.acc -= TICK; tick(); } }
      else if (!st.running && !st.freeplay) { st.acc += dt * 1000; while (st.acc >= TICK) { st.acc -= TICK; st.tickN++; st.now += TICK; if (st.tickN % 5 === 0) gossip(); views(); handoff(); flush(st.now); } }
      hudAcc += dt; if (hudAcc > .25) { hudAcc = 0; drawHud(); if (st.running) drawAlert(); }
      panelAcc += dt; if (panelAcc > .5) { panelAcc = 0; if (sel >= 0) renderNodePanel(); }
      draw(dt);
    } catch (e) { console.error(e); cancelAnimationFrame(raf); say('Simülasyon hatası: ' + e.message); }
  }
  reset();
  /* test kancası (otomatik oynatma testleri için) */ host._c6 = { get st() { return st; }, waveStart, runMerkle, mA, mB, bQ, sW, sR, sN, syncSliders, conflictBox, bStart };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
