// Seviye 5 görevi: Halka Ustası. Hash ring üzerinde sunucu ekle/çıkar, vnode sayısını ayarla; cache fırtınası koparmadan büyü.
import { el, fitCanvas, C } from '../ui.js';

// SHA-1 (ilk 32 bit). Kitap tam SHA-1 uzayını (0 … 2^160 − 1) kullanır; burada performans için ilk 32 bit = ölçekli halka.
export function sha1_32(str) {
  const b = new TextEncoder().encode(str); const ml = b.length * 8;
  const n = ((b.length + 9 + 63) >> 6) << 6; const m = new Uint8Array(n); m.set(b); m[b.length] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(n - 4, ml >>> 0); dv.setUint32(n - 8, Math.floor(ml / 2 ** 32));
  let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0; const w = new Uint32Array(80);
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 80; i++) { const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (x << 1) | (x >>> 31); }
    let a = h0, bb = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      const f = i < 20 ? (bb & c) | (~bb & d) : i < 40 ? bb ^ c ^ d : i < 60 ? (bb & c) | (bb & d) | (c & d) : bb ^ c ^ d;
      const k = i < 20 ? 0x5A827999 : i < 40 ? 0x6ED9EBA1 : i < 60 ? 0x8F1BBCDC : 0xCA62C1D6;
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0; e = d; d = c; c = (bb << 30) | (bb >>> 2); bb = a; a = t;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + bb) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  return h0 >>> 0;
}

const TWO32 = 4294967296;
const K = 10000;
const CELEB_W = 50;
const VSTOPS = [1, 3, 10, 25, 50, 75, 100, 125, 150, 200, 300];
const PAL = ['#5aa9ff', '#ff6b4a', '#5ee6a8', '#ffd166', '#b48cff', '#3cc6b4', '#ff9fb0', '#f4ead5', '#c9a66b'];
const EVENTS = [
  { name: 'Büyüme: s4 kümeye katılıyor', add: ['s4'], d: 'Trafik arttı, yeni cache sunucusu s4 ekleniyor.' },
  { name: 'Büyüme: s5 kümeye katılıyor', add: ['s5'], d: 'Bir sunucu daha: s5.' },
  { name: 'Arıza: s2 çöktü', remove: ['s2'], d: 's2’nin diski yandı; halkadan çıkarılıyor.' },
  { name: 'Ünlü key akını', celeb: true, d: 'Üç ünlü sanatçının profil key’i, normal bir key’in 50 katı istek alıyor.' },
  { name: 'Büyük ekleme: s6, s7, s8', add: ['s6', 's7', 's8'], d: 'Kampanya öncesi kapasite: üç sunucu birden ekleniyor.' },
];

const posCache = new Map();
export function hpos(name) { let p = posCache.get(name); if (p === undefined) { p = sha1_32(name); posCache.set(name, p); } return p; }
export function buildRing(servers, V) { const r = []; servers.forEach(s => { for (let v = 0; v < V; v++) r.push({ pos: hpos(s + '_' + v), s, v }); }); r.sort((a, b) => a.pos - b.pos); return r; }
export function lookup(ring, h) { let lo = 0, hi = ring.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ring[m].pos >= h) hi = m; else lo = m + 1; } return ring[lo % ring.length]; }

export default function mount(host, api) {
  const reduced = () => { try { return api.reduced(); } catch (e) { return false; } };
  const keyH = new Uint32Array(K); for (let i = 0; i < K; i++) keyH[i] = sha1_32('key' + i);
  const celH = [1, 2, 3].map(i => sha1_32('unlu:' + i));
  const SAMPLE = []; for (let i = 0; i < K; i += 17) SAMPLE.push(i); // çizilecek key örneği (~590)

  let st, hist, won = false, anim = [], probe = null;
  function fresh() { return { mode: 'mod', V: 1, servers: ['s0', 's1', 's2', 's3'], ev: 0, celeb: false, results: [], last: null, failed: false }; }

  // ---- hesap ----
  function owners(s) {
    const o = new Array(K);
    if (s.mode === 'mod') { const srt = s.servers; for (let i = 0; i < K; i++) o[i] = srt[keyH[i] % srt.length]; return { o, ring: null }; }
    const ring = buildRing(s.servers, s.V); for (let i = 0; i < K; i++) o[i] = lookup(ring, keyH[i]).s; return { o, ring };
  }
  function loads(s, o, ring) {
    const L = {}; s.servers.forEach(x => L[x] = 0); o.forEach(x => L[x]++);
    if (s.celeb) celH.forEach(h => { const ow = s.mode === 'mod' ? s.servers[h % s.servers.length] : lookup(ring, h).s; L[ow] += CELEB_W - 1; });
    const v = Object.values(L); const mean = v.reduce((a, b) => a + b, 0) / v.length; const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
    return { L, mean, ratio: sd / mean };
  }
  const vnodes = s => s.mode === 'mod' ? s.servers.length : s.servers.length * s.V;
  let cur; // { o, ring, ld }
  function recompute() { const { o, ring } = owners(st); cur = { o, ring, ld: loads(st, o, ring) }; }

  // ---- DOM ----
  const hudEl = el('div', { class: 'simhud' });
  const evBox = el('div', { class: 'goal', 'aria-live': 'polite' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Hash halkası: sunucular, sanal düğümler ve key’ler. Halkaya dokunarak bir key’in sahibini bul.' });
  const cfgBox = el('div');
  const ctl = el('div', { class: 'simctl' });
  const resBox = el('div', { 'aria-live': 'polite' });
  const log = el('div', { class: 'log' });
  host.append(hudEl, evBox, cv, cfgBox, ctl, resBox, log);
  const msgs = []; const say = m => { msgs.push(m); log.textContent = msgs.slice(-8).join('\n'); log.scrollTop = 1e9; };
  const stat = (l, v, c = '') => el('div', { class: 'stat ' + c }, el('small', { text: l }), el('b', { text: v }));
  let showArcs = true;

  function drawHud() {
    const r = cur.ld.ratio, vn = vnodes(st);
    hudEl.innerHTML = '';
    hudEl.append(stat('Olay', `${Math.min(st.ev, 5)} / 5`), stat('Sunucu', String(st.servers.length)), stat('Toplam vnode', st.mode === 'mod' ? '— (modulo)' : `${vn} / 1000`, vn > 1000 && st.mode !== 'mod' ? 'bad' : 'good'),
      stat('Std / ortalama', `%${(r * 100).toFixed(1)}`, r < .15 ? 'good' : 'bad'),
      stat('Son olayda taşınan', st.last ? `%${(st.last.moved / K * 100).toFixed(1)}` : '—', st.last ? (st.last.okA ? 'good' : 'bad') : ''));
  }
  function drawEvent() {
    evBox.innerHTML = '';
    if (st.ev >= EVENTS.length) { evBox.append(el('b', { text: 'Senaryo tamamlandı. ' }), won ? 'Beş olayın hepsinde üç koşul da sağlandı!' : 'Baştan başlayıp her olayda üç koşulu tuttur.'); return; }
    const e = EVENTS[st.ev];
    evBox.append(el('b', { text: `Sıradaki olay ${st.ev + 1}/5: ${e.name}. ` }), e.d, el('br'), el('span', { class: 'muted', text: 'Koşullar: taşınan ≤ 1.5 × ideal (k/n) · std/ortalama < %15 · toplam vnode ≤ 1000. Önce modu ve vnode sayısını ayarla, sonra olayı tetikle.' }));
  }
  function drawCfg() {
    cfgBox.innerHTML = '';
    const seg = el('div', { class: 'simctl', role: 'radiogroup', 'aria-label': 'Dağıtım yöntemi' });
    [['mod', 'Modulo: hash % N'], ['ch', 'Consistent hashing']].forEach(([v, n]) => seg.append(el('button', { class: st.mode === v ? 'primary' : 'ghost', role: 'radio', 'aria-checked': String(st.mode === v), text: n, onclick: () => { if (st.failed) return needUndo(); st.mode = v; st.last = null; recompute(); drawAll(); say(v === 'mod' ? 'Mod: serverIndex = hash(key) % N.' : 'Mod: hash ring, saat yönünde ilk vnode.'); } })));
    const idx = VSTOPS.indexOf(st.V);
    const vb = el('b', { text: String(st.V) });
    const sl = el('input', { type: 'range', min: 0, max: VSTOPS.length - 1, step: 1, value: idx, 'aria-label': 'Sunucu başına virtual node', disabled: st.mode === 'mod' ? true : null,
      oninput: e => { if (st.failed) { e.target.value = VSTOPS.indexOf(st.V); return needUndo(); } st.V = VSTOPS[+e.target.value]; vb.textContent = st.V; st.last = null; recompute(); drawHud(); } });
    const lab = el('label', {}, el('span', {}, 'Sunucu başına virtual node ', vb, st.mode === 'mod' ? el('span', { class: 'muted', text: ' (modulo modunda kullanılmaz)' }) : null), sl);
    const arcs = el('label', { class: 'muted', style: { display: 'flex', gap: '8px', alignItems: 'center' } }, el('input', { type: 'checkbox', checked: showArcs ? true : null, onchange: e => { showArcs = e.target.checked; } }), 'Etkilenen aralıkları göster');
    cfgBox.append(seg, el('div', { class: 'sliders' }, lab, arcs));
  }
  function needUndo() { api.toast('Önce başarısız olayı geri al, sonra ayarları değiştir.'); }
  function drawCtl() {
    ctl.innerHTML = '';
    if (st.failed) ctl.append(el('button', { class: 'primary', text: '↶ Olayı geri al ve ayarla', onclick: undo }));
    else if (st.ev < EVENTS.length) ctl.append(el('button', { class: 'primary', text: `▶ Olayı tetikle: ${EVENTS[st.ev].name}`, onclick: trigger }));
    ctl.append(el('button', { class: 'ghost', text: '↺ Baştan', onclick: () => { reset(); say('Küme sıfırlandı.'); } }));
  }
  function drawRes() {
    resBox.innerHTML = '';
    if (!st.results.length) return;
    const ul = el('ul', { class: 'kp' });
    st.results.forEach((r, i) => ul.append(el('li', {}, el('b', { text: `${'★'.repeat(r.n)}${'☆'.repeat(3 - r.n)} Olay ${i + 1} · ${EVENTS[i].name}: `, style: { color: r.n === 3 ? C.good : C.bad } }),
      `taşınan %${(r.moved / K * 100).toFixed(1)} (sınır %${(r.lim * 100).toFixed(1)})${r.okA ? '' : ' ✗'} · std/ort %${(r.ratio * 100).toFixed(1)}${r.okB ? '' : ' ✗'} · vnode ${r.vn}${r.okC ? '' : ' ✗ bütçe aşıldı'} · ${r.mode === 'mod' ? 'modulo' : 'ring, V=' + r.V}`)));
    resBox.append(el('div', { class: 'card', style: { background: 'var(--deep)', marginTop: '10px' } }, el('h3', { text: 'Olay karnesi' }), ul));
  }
  function drawAll() { drawHud(); drawEvent(); drawCfg(); drawCtl(); drawRes(); }

  // ---- olaylar ----
  function trigger() {
    if (st.ev >= EVENTS.length || st.failed) return;
    const e = EVENTS[st.ev];
    hist.push({ ...st, servers: st.servers.slice(), results: st.results.slice() });
    const before = cur.o, ringBefore = cur.ring, nBefore = st.servers.length;
    if (e.add) st.servers = st.servers.concat(e.add);
    if (e.remove) st.servers = st.servers.filter(s => !e.remove.includes(s));
    if (e.celeb) st.celeb = true;
    recompute();
    let moved = 0; const movedIdx = [];
    for (let i = 0; i < K; i++) if (before[i] !== cur.o[i]) { moved++; }
    SAMPLE.forEach(i => { if (before[i] !== cur.o[i]) movedIdx.push([i, before[i]]); });
    const n = st.servers.length;
    const ideal = e.add ? e.add.length / n : e.remove ? e.remove.length / n : 0;
    const lim = 1.5 * ideal, vn = vnodes(st);
    const okA = moved / K <= lim + 1e-9, okB = cur.ld.ratio < .15, okC = st.mode === 'mod' || vn <= 1000;
    const r = { moved, lim, ratio: cur.ld.ratio, vn, okA, okB, okC, n: [okA, okB, okC].filter(Boolean).length, mode: st.mode, V: st.V };
    st.last = r; st.results.push(r); st.ev++;
    // etkilenen aralıklar (q, p]
    st.arcs = [];
    if (st.mode === 'ch') {
      if (e.add) { const set = new Set(e.add); cur.ring.forEach((p, k) => { if (set.has(p.s)) { const q = cur.ring[(k - 1 + cur.ring.length) % cur.ring.length]; st.arcs.push([q.pos, p.pos, p.s]); } }); }
      if (e.remove) { const set = new Set(e.remove); ringBefore.forEach((p, k) => { if (set.has(p.s)) { const q = ringBefore[(k - 1 + ringBefore.length) % ringBefore.length]; st.arcs.push([q.pos, p.pos, p.s]); } }); }
    }
    anim = reduced() ? [] : movedIdx.slice(0, 400).map(([i, from]) => ({ i, from, t: 0 }));
    const storm = moved / K > lim + 1e-9 && (e.add || e.remove);
    say(`${e.name}: ${moved} / ${K} key taşındı (ideal ~%${(ideal * 100).toFixed(0)}).${storm ? ' CACHE MISS FIRTINASI!' : ''} Std/ort %${(cur.ld.ratio * 100).toFixed(1)}.`);
    if (e.remove && st.mode === 'ch' && r.okA) say(`Kaldırılan sunucunun (${e.remove[0]}) her vnode’u için, saat yönünün tersindeki önceki vnode ile o vnode arasındaki key’ler saat yönündeki bir sonraki vnode’a geçti.`);
    if (e.add && st.mode === 'ch' && r.okA) say(`Her yeni vnode, saat yönünün tersindeki önceki vnode’a kadar olan aralığı devraldı; diğer key’ler yerinde.`);
    if (r.n < 3) { st.failed = true; say(!okA ? 'Taşınma çok fazla: modulo’da N değişince neredeyse her key yer değiştirir.' : !okB ? 'Yük dengesiz: vnode sayısını artır.' : 'Vnode metadata bütçesi aşıldı: vnode sayısını azalt.'); }
    else if (st.ev >= EVENTS.length && !won) { won = true; say('★ Beş olayın hepsi üç yıldızla geçti!'); api.win('Halka Ustası! Beş olayda da az taşıma, dengeli yük ve bütçe içinde vnode ile kümeyi büyüttün.'); }
    drawAll();
  }
  function undo() { const h = hist.pop(); if (!h) return; st = h; st.failed = false; st.last = null; st.arcs = []; anim = []; recompute(); drawAll(); say('Olay geri alındı. Ayarlarını değiştirip yeniden tetikle.'); }
  function reset() { st = fresh(); hist = []; anim = []; probe = null; recompute(); drawAll(); }

  // ---- tuval ----
  let ctx, W, H;
  const resize = () => { const cw = cv.clientWidth || host.clientWidth || 600; ({ ctx, w: W, h: H } = fitCanvas(cv, cw < 620 ? 1.35 : .5, 620)); };
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();
  const colorOf = s => PAL[+s.slice(1) % PAL.length];
  function geo() {
    const narrow = W < 620;
    const R = narrow ? Math.min(W * .38, H * .27) : Math.min(H * .4, W * .22);
    const cx = narrow ? W / 2 : W * .3, cy = narrow ? R + 44 : H / 2 + 6;
    const bars = narrow ? { x: 16, y: cy + R + 46, w: W - 32, h: H - (cy + R + 46) - 14 } : { x: W * .58, y: 40, w: W * .39, h: H - 80 };
    return { narrow, R, cx, cy, bars };
  }
  const ang = p => p / TWO32 * Math.PI * 2 - Math.PI / 2;
  function txt(s, x, y, size = 12, color = C.sand, align = 'center', w = 600) { ctx.fillStyle = color; ctx.font = `${w} ${size}px Rubik, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); }
  let last = performance.now(), raf = 0, tt = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now; tt += dt;
    try { draw(dt); } catch (e) { console.error(e); cancelAnimationFrame(raf); }
  }
  function draw(dt) {
    if (!ctx || !cur) return;
    ctx.clearRect(0, 0, W, H);
    const G = geo(); const { R, cx, cy } = G;
    // halka
    ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    txt('0 = 2³²', cx - 10, cy - R - 20, 11, C.muted, 'right', 400); ctx.fillStyle = C.muted; ctx.fillRect(cx - 1, cy - R - 8, 2, 16);
    // etkilenen aralıklar
    if (showArcs && st.arcs && st.arcs.length) { ctx.strokeStyle = C.gold; ctx.lineWidth = 10; ctx.globalAlpha = .75; st.arcs.forEach(([a, b]) => { let a0 = ang(a), a1 = ang(b); if (a1 < a0) a1 += Math.PI * 2; ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke(); }); ctx.globalAlpha = 1; }
    // key'ler
    const movingSet = new Map(anim.map(a => [a.i, a]));
    SAMPLE.forEach(i => {
      const a = ang(keyH[i]); const m = movingSet.get(i);
      let rr = R - 16, col = colorOf(cur.o[i]);
      if (m) { const k = Math.min(1, m.t); rr = R - 16 - Math.sin(k * Math.PI) * 26; col = k < .5 ? colorOf(m.from) : col; }
      ctx.fillStyle = col; ctx.globalAlpha = m ? 1 : .8; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, m ? 3 : 2, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1; anim.forEach(a => a.t += dt * .8); anim = anim.filter(a => a.t < 1.2);
    // ünlü key'ler
    if (st.celeb) celH.forEach((h, k) => { const a = ang(h); const x = cx + Math.cos(a) * (R - 34), y = cy + Math.sin(a) * (R - 34); ctx.fillStyle = C.gold; ctx.beginPath(); for (let j = 0; j < 10; j++) { const rad = j % 2 ? 3 : 7, aa = j * Math.PI / 5 - Math.PI / 2; ctx.lineTo(x + Math.cos(aa) * rad, y + Math.sin(aa) * rad); } ctx.fill(); });
    // sunucular / vnode'lar
    if (st.mode === 'ch') {
      cur.ring.forEach(p => { const a = ang(p.pos); ctx.strokeStyle = colorOf(p.s); ctx.lineWidth = st.V > 100 ? 1.2 : 2.5; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6)); ctx.lineTo(cx + Math.cos(a) * (R + 10), cy + Math.sin(a) * (R + 10)); ctx.stroke(); });
      if (st.V <= 3) cur.ring.forEach(p => { const a = ang(p.pos); txt(st.V === 1 ? p.s : `${p.s}_${p.v}`, cx + Math.cos(a) * (R + 26), cy + Math.sin(a) * (R + 26), 11, colorOf(p.s)); });
    } else {
      txt(`hash(key) % ${st.servers.length}`, cx, cy - 10, 13, C.sand); txt('halkadaki konum önemsiz;', cx, cy + 8, 11, C.muted, 'center', 400); txt('sadece N önemli', cx, cy + 22, 11, C.muted, 'center', 400);
    }
    if (st.mode === 'ch') { txt('saat yönünde', cx, cy - 6, 12, C.muted, 'center', 400); txt('ilk vnode = sahip', cx, cy + 10, 12, C.muted, 'center', 400); }
    // sonda: lookup sondası
    if (probe) {
      probe.t = Math.min(1, probe.t + dt * 1.2);
      const a0 = ang(probe.h); let a1 = ang(probe.to); if (a1 < a0) a1 += Math.PI * 2;
      ctx.strokeStyle = C.coral; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, R + 16, a0, a0 + (a1 - a0) * (reduced() ? 1 : probe.t)); ctx.stroke();
      ctx.fillStyle = C.coral; ctx.beginPath(); ctx.arc(cx + Math.cos(a0) * (R + 16), cy + Math.sin(a0) * (R + 16), 5, 0, 7); ctx.fill();
    }
    // fırtına göstergesi (veritabanı)
    const storm = st.last && !st.last.okA;
    const dbx = G.narrow ? W - 40 : cx + R + 60, dby = G.narrow ? 24 : cy + R - 10;
    ctx.fillStyle = storm ? (Math.sin(tt * 10) > 0 ? '#5a1a24' : '#3a1018') : '#0d3b41'; ctx.strokeStyle = storm ? C.bad : C.gold; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(dbx, dby - 10, 18, 6, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillRect(dbx - 18, dby - 10, 36, 22); ctx.beginPath(); ctx.moveTo(dbx - 18, dby - 10); ctx.lineTo(dbx - 18, dby + 12); ctx.moveTo(dbx + 18, dby - 10); ctx.lineTo(dbx + 18, dby + 12); ctx.stroke(); ctx.beginPath(); ctx.ellipse(dbx, dby + 12, 18, 6, 0, 0, Math.PI); ctx.stroke();
    txt(storm ? 'DB: miss fırtınası!' : 'DB', dbx, dby + 28, 11, storm ? C.bad : C.muted, G.narrow ? 'right' : 'center');
    // yük çubukları
    const B = G.bars; const L = cur.ld.L; const names = st.servers; const max = Math.max(cur.ld.mean * 2.2, ...Object.values(L));
    txt(`Sunucu yükleri (key; ★ = ×${CELEB_W}) · kesikli çizgi = ortalama`, B.x, B.y - 14, G.narrow ? 11 : 12, C.muted, 'left', 400);
    const bw = B.w / names.length; const baseY = B.y + B.h - 16;
    names.forEach((s, k) => {
      const h = (L[s] / max) * (B.h - 30); const hot = L[s] > cur.ld.mean * 2;
      ctx.fillStyle = hot ? C.bad : colorOf(s); ctx.fillRect(B.x + k * bw + bw * .18, baseY - h, bw * .64, h);
      txt(s, B.x + k * bw + bw / 2, baseY + 9, 11, colorOf(s)); if (bw > 26) txt(String(L[s]), B.x + k * bw + bw / 2, baseY - h - 9, 10, hot ? C.bad : C.sand, 'center', 400);
    });
    const my = baseY - cur.ld.mean / max * (B.h - 30); ctx.setLineDash([5, 5]); ctx.strokeStyle = C.muted; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(B.x, my); ctx.lineTo(B.x + B.w, my); ctx.stroke(); ctx.setLineDash([]);
    
    if (st.mode === 'ch') { const vn = vnodes(st); const mw = Math.min(1, vn / 1000); ctx.fillStyle = '#031417'; ctx.fillRect(B.x, B.y + B.h + 2, B.w, 6); ctx.fillStyle = vn > 1000 ? C.bad : C.teal; ctx.fillRect(B.x, B.y + B.h + 2, B.w * mw, 6); }
  }
  cv.addEventListener('pointerdown', e => {
    const r = cv.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; const G = geo();
    const d = Math.hypot(x - G.cx, y - G.cy); if (Math.abs(d - G.R) > 40) return;
    let a = Math.atan2(y - G.cy, x - G.cx) + Math.PI / 2; if (a < 0) a += Math.PI * 2;
    const h = Math.floor(a / (Math.PI * 2) * TWO32) >>> 0;
    if (st.mode === 'mod') { const i = h % st.servers.length; probe = null; say(`Sonda key: hash = ${h} → ${h} % ${st.servers.length} = ${i} → ${st.servers[i]}. N değişirse sonuç da değişir.`); return; }
    const p = lookup(cur.ring, h); probe = { h, to: p.pos, t: 0 };
    say(`Sonda key: konum ${h} → saat yönünde ilk vnode ${p.s}_${p.v} (konum ${p.pos}) → key ${p.s} sunucusunda.`);
  });

  reset();
  say('Başlangıç: 4 cache sunucusu, modulo dağıtım. Halkaya dokunarak bir key’in sahibini bul; sonra olayları tetikle.');
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
