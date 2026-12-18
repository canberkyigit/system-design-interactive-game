// Seviye 4 görevi: Kapı Bekçisi Arenası. Beş algoritma, dört trafik dalgası (+ bonus: Dağıtık Kaos).
// Oyuncu algoritmayı, parametreleri, kural anahtarını ve 429 sonrası davranışı seçer; dalga oynatılır, yıldızlar hesaplanır.
import { el, fitCanvas, C } from '../ui.js';

// ENGINE-START (saf mantık: DOM yok; test için ayrıştırılabilir)
const POLICY = 10;      // kural: kaynak başına 10 istek / 60 sn
const WIN = 60;         // pencere boyu (sn)
const T_END = 150;      // dalga süresi (oyun saniyesi)
const MEM_BUDGET = 200; // Redis bellek bütçesi (kayıt)
const LATER_I = 1;      // 'kuyruğa al' seçeneğinde arka plan işçisi saniyede 1 ertelenmiş isteği API'ye taşır

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function poissonTimes(r, rate, t0, t1) { const out = []; let t = t0; for (;;) { t += -Math.log(1 - r()) / rate; if (t >= t1) break; out.push(t); } return out; }
function legitUsers(n) { const a = []; for (let i = 1; i <= n; i++) a.push({ id: 'u' + i, ip: '10.0.0.' + i, bot: false, label: 'Kullanıcı ' + i }); return a; }

const WAVES = [
  { id: 1, name: 'Sabit Akış', spot: 'b1',
    brief: '8 meşru kullanıcı dakikada ~6 istek atıyor. Bir kazıyıcı bot ise saniyede 2 istekle (dakikada 120) sayfaları sömürüyor. Kural: kaynak başına dakikada 10 istek.',
    gen(seed) { const r = rng(seed), C0 = legitUsers(8), ev = [];
      C0.forEach(c => poissonTimes(r, 0.1, 0, T_END).forEach(t => ev.push({ t, c })));
      const b = { id: 'b1', ip: '66.6.6.6', bot: true, label: 'Kazıyıcı bot' }; C0.push(b);
      for (let t = 0.25; t < T_END; t += 0.5) ev.push({ t, c: b });
      return { clients: C0, events: ev }; } },
  { id: 2, name: 'Pencere Kenarı Saldırısı', spot: 'a1',
    brief: 'Kurnaz bir saldırgan dakika sınırlarını biliyor: her dakikanın son 25 saniyesinde ve bir sonrakinin ilk 25 saniyesinde saniyede 1 istek gönderiyor. Sabit pencere bunu fark edebilecek mi?',
    gen(seed) { const r = rng(seed), C0 = legitUsers(8), ev = [];
      C0.forEach(c => poissonTimes(r, 0.1, 0, T_END).forEach(t => ev.push({ t, c })));
      const a = { id: 'a1', ip: '45.45.45.45', bot: true, label: 'Kenar saldırganı' }; C0.push(a);
      [[35, 85], [95, 145]].forEach(([s, e]) => { for (let t = s + 0.5; t < e; t += 1) ev.push({ t, c: a }); });
      return { clients: C0, events: ev }; } },
  { id: 3, name: 'Flash Sale', spot: 'u1',
    brief: 'Gece yarısı indirimi! 60. saniyede 10 saniye boyunca her meşru kullanıcı ~8 sipariş isteği atıyor (normalin 10 katından fazla). Aynı anda bir karaborsa botu saniyede 2 istek gönderiyor.',
    gen(seed) { const r = rng(seed), C0 = legitUsers(8), ev = [];
      C0.forEach(c => { poissonTimes(r, 0.05, 0, T_END).forEach(t => ev.push({ t, c })); poissonTimes(r, 0.8, 60, 70).forEach(t => ev.push({ t, c })); });
      const b = { id: 'b1', ip: '88.8.8.8', bot: true, label: 'Karaborsa botu' }; C0.push(b);
      for (let t = 0.3; t < T_END; t += 0.5) ev.push({ t, c: b });
      return { clients: C0, events: ev }; } },
  { id: 4, name: 'Bot Seli', spot: 'f1',
    brief: 'Tek bir IP bloğundan 30 sahte hesap açılmış. Her hesap tek başına dakikada ~9 istek atıyor (limitin altında!), ama toplamda saniyede ~4.5 istek. Kuralın anahtarını iyi seç.',
    gen(seed) { const r = rng(seed), C0 = legitUsers(8), ev = [];
      C0.forEach(c => poissonTimes(r, 0.1, 0, T_END).forEach(t => ev.push({ t, c })));
      for (let i = 1; i <= 30; i++) { const f = { id: 'f' + i, ip: '77.7.7.7', bot: true, label: 'Sahte hesap ' + i }; C0.push(f); poissonTimes(r, 0.15, 0, T_END).forEach(t => ev.push({ t, c: f })); }
      return { clients: C0, events: ev }; } },
];

const DEFAULT_CFG = { alg: 'fixed', cap: 10, refill: 10, qsize: 5, outflow: 10, limit: 10, round: 'down', key: 'user', onLimit: 'drop' };

function keyOf(cfg, c) { return cfg.key === 'ip' ? c.ip : cfg.key === 'global' ? 'global' : c.id; }

// Bir dalgayı adım adım işleyen motor. advance(t) o ana kadarki kararları döndürür.
function createRun(wave, cfg, seed = 7) {
  const { clients, events } = wave.gen(seed + wave.id * 101);
  events.sort((a, b) => a.t - b.t);
  const st = new Map();        // anahtar -> algoritma durumu
  const passTimes = new Map(); // IP -> geçen isteklerin zamanları (kaynak bazlı kenar ölçümü)
  const m = { legit: 0, legitOk: 0, bot: 0, botBlocked: 0, r429: 0, deferred: 0, mem: 0, memPeak: 0 };
  let i = 0, now = 0;
  const later = []; let nextLater = Infinity; // limitlenip sonra işlenmek üzere kuyruğa alınan istekler (ortak FIFO)
  const leakI = WIN / Math.max(1, cfg.outflow);
  let nextLeak = leakI;
  const S = k => { if (!st.has(k)) st.set(k, init()); return st.get(k); };
  function init() {
    switch (cfg.alg) {
      case 'token': return { tokens: cfg.cap, last: 0 };
      case 'leak': return { q: [] };
      case 'fixed': return { w: 0, c: 0 };
      case 'log': return { log: [] };
      default: return { w: 0, cur: 0, prev: 0 };
    }
  }
  function memNow() {
    let n = 0; st.forEach(s => { n += cfg.alg === 'log' ? s.log.length : cfg.alg === 'leak' ? 1 + s.q.length : cfg.alg === 'counter' ? 2 : 1; }); return n;
  }
  function pass(c, t) { const a = passTimes.get(c.ip) || []; a.push(t); passTimes.set(c.ip, a); }
  function refillTok(s, t) { const I = WIN / Math.max(1, cfg.refill); const ticks = Math.floor(t / I) - Math.floor(s.last / I); if (ticks > 0) s.tokens = Math.min(cfg.cap, s.tokens + ticks); s.last = t; }
  function rollCounter(s, t) { const w = Math.floor(t / WIN); if (w !== s.w) { s.prev = w === s.w + 1 ? s.cur : 0; s.cur = 0; s.w = w; } }
  function estimate(s, t) { const pos = (t % WIN) / WIN; const raw = s.cur + s.prev * (1 - pos); return { raw, est: cfg.round === 'up' ? Math.ceil(raw - 1e-9) : Math.floor(raw + 1e-9), pos }; }
  // Tek isteğin kararı: 'pass' | 'enq' (sızdıran kovada sıraya girdi) | 'drop'
  function decide(c, t) {
    const s = S(keyOf(cfg, c));
    switch (cfg.alg) {
      case 'token': refillTok(s, t); if (s.tokens >= 1) { s.tokens -= 1; return 'pass'; } return 'drop';
      case 'leak': if (s.q.length < cfg.qsize) { s.q.push(c); return 'enq'; } return 'drop';
      case 'fixed': { const w = Math.floor(t / WIN); if (w !== s.w) { s.w = w; s.c = 0; } if (s.c < cfg.limit) { s.c++; return 'pass'; } return 'drop'; }
      case 'log': { while (s.log.length && s.log[0] < t - WIN) s.log.shift(); s.log.push(t); return s.log.length <= cfg.limit ? 'pass' : 'drop'; }
      default: { rollCounter(s, t); const { est } = estimate(s, t); if (est < cfg.limit) { s.cur++; return 'pass'; } return 'drop'; }
    }
  }
  function account(c, res) {
    if (c.bot) m.bot++; else m.legit++;
    if (res === 'pass' || res === 'enq') { if (!c.bot) m.legitOk++; return; }
    m.r429++;
    if (cfg.onLimit === 'queue') { // sonra işlenecek: meşru istek ancak işçi onu dalga bitmeden API'ye taşırsa başarılı sayılır; bot isteği engellenmiş sayılmaz
      m.deferred++; if (!later.length) nextLater = (Math.floor(now / LATER_I) + 1) * LATER_I; later.push(c);
    } else if (c.bot) m.botBlocked++;
  }
  function advance(to) {
    to = Math.min(to, T_END); const out = [];
    for (;;) {
      const tr = i < events.length ? events[i].t : Infinity;
      const tl = cfg.alg === 'leak' ? nextLeak : Infinity;
      const tq = later.length ? nextLater : Infinity;
      const tn = Math.min(tr, tl, tq);
      if (tn > to) break;
      if (tq <= tr && tq < tl) { // ertelenmiş isteklerden biri işlenir (geç de olsa API'ye ulaşır)
        now = tq; nextLater += LATER_I; const c = later.shift(); pass(c, now); if (!c.bot) m.legitOk++;
        out.push({ t: now, c, res: 'late', key: keyOf(cfg, c) });
      } else if (tl <= tr) { // sızıntı: her kuyruğun başındaki istek API'ye akar (sabit outflow)
        now = tl; nextLeak += leakI;
        st.forEach((s, k) => { if (s.q.length) { const c = s.q.shift(); pass(c, now); out.push({ t: now, c, res: 'leak', key: k }); } });
      } else {
        const e = events[i++]; now = e.t;
        const res = decide(e.c, now); if (res === 'pass') pass(e.c, now);
        account(e.c, res);
        out.push({ t: now, c: e.c, res: res === 'drop' ? (cfg.onLimit === 'queue' ? 'defer' : 'drop') : res, key: keyOf(cfg, e.c) });
      }
      m.mem = memNow(); m.memPeak = Math.max(m.memPeak, m.mem);
    }
    now = to; return out;
  }
  function edgeFor(ip) { const a = passTimes.get(ip) || []; let best = 0, from = 0, j = 0; for (let k = 0; k < a.length; k++) { while (a[k] - a[j] >= WIN) j++; if (k - j + 1 > best) { best = k - j + 1; from = a[j]; } } return { max: best, from }; }
  function results() {
    // kuyrukta bekleyenler: meşruysa işlenecek (başarılı), botsa engellenmemiş sayılır
    if (cfg.alg === 'leak') st.forEach(s => s.q.forEach(c => { if (!c.bot) {/* zaten legitOk sayıldı */} }));
    let edge = { max: 0, from: 0, ip: '' };
    passTimes.forEach((_, ip) => { const e = edgeFor(ip); if (e.max > edge.max) edge = { ...e, ip }; });
    const legitPct = m.legit ? m.legitOk / m.legit : 1, botPct = m.bot ? m.botBlocked / m.bot : 1, edgeRatio = edge.max / POLICY;
    const stars = [legitPct >= 0.9, botPct >= 0.8, edgeRatio <= 1.2];
    return { legitPct, botPct, edgeRatio, edge, stars, n: stars.filter(Boolean).length, pass: stars[0] && stars.filter(Boolean).length >= 2, memPeak: m.memPeak, r429: m.r429, deferred: m.deferred };
  }
  // İzlenen (spot) anahtarın canlı durumu ve HTTP header'ları
  function spotState(c) {
    if (!c) return null; const k = keyOf(cfg, c); const s = S(k), t = now; let rem = 0, retry = 0, view = {};
    switch (cfg.alg) {
      case 'token': { refillTok(s, t); const I = WIN / Math.max(1, cfg.refill); rem = Math.floor(s.tokens); retry = rem > 0 ? 0 : (Math.floor(t / I) + 1) * I - t; view = { tokens: s.tokens, cap: cfg.cap }; break; }
      case 'leak': rem = cfg.qsize - s.q.length; retry = rem > 0 ? 0 : nextLeak - t; view = { q: s.q.length, size: cfg.qsize }; break;
      case 'fixed': { const w = Math.floor(t / WIN); const c0 = w === s.w ? s.c : 0; rem = Math.max(0, cfg.limit - c0); retry = rem > 0 ? 0 : (w + 1) * WIN - t; view = { c: c0, limit: cfg.limit, pos: (t % WIN) / WIN }; break; }
      case 'log': { const live = s.log.filter(x => x >= t - WIN); rem = Math.max(0, cfg.limit - live.length); retry = rem > 0 ? 0 : live[live.length - cfg.limit] + WIN - t; view = { log: live, limit: cfg.limit }; break; }
      default: { rollCounter(s, t); const e = estimate(s, t); rem = Math.max(0, cfg.limit - e.est); if (rem <= 0) { retry = s.prev > 0 && s.cur < cfg.limit ? Math.max(0, (1 - (cfg.limit - s.cur) / s.prev) * WIN - (t % WIN)) : (Math.floor(t / WIN) + 1) * WIN - t; } view = { cur: s.cur, prev: s.prev, pos: e.pos, raw: e.raw, est: e.est, limit: cfg.limit }; }
    }
    return { key: k, rem, retry: Math.max(0, Math.ceil(retry)), view };
  }
  return { clients, events, advance, results, spotState, get now() { return now; }, get mem() { return m.mem; }, get waiting() { return later.length; }, metrics: m };
}

// Bonus: Dağıtık Kaos. 2 limiter sunucusu (75. sn'de 3.sü eklenir), sabit pencere sayacı (INCR + EXPIRE).
// mode: 'local' (her limiter kendi sayacı) | 'sticky' (istemci hep aynı limiter'a) | 'redis' (merkezi sayaç); atomic: Lua script ile oku-kontrol-yaz tek adım.
function runBonus(mode, atomic, seed = 11) {
  const r = rng(seed); const ev = [];
  for (let t = 0.2; t < T_END; t += 0.4) { ev.push({ t, c: 'a1' }); if (r() < 0.5) ev.push({ t: t + 0.02, c: 'a1' }); } // eşzamanlı çiftler
  for (let u = 1; u <= 6; u++) poissonTimes(r, 0.1, 0, T_END).forEach(t => ev.push({ t, c: 'u' + u }));
  ev.sort((a, b) => a.t - b.t);
  const local = [new Map(), new Map(), new Map()], central = new Map();
  const pending = []; // atomik olmayan modda okunmuş ama henüz yazılmamış değerler
  const load = [0, 0, 0]; let rr = 0; const sticky = new Map();
  const passA = []; let lost = 0;
  for (const e of ev) {
    const nL = e.t >= 75 ? 3 : 2; const w = Math.floor(e.t / WIN);
    let L;
    if (mode === 'sticky') { if (!sticky.has(e.c)) sticky.set(e.c, Object.keys(Object.fromEntries(sticky)).length % 2); L = sticky.get(e.c); }
    else { L = rr++ % nL; }
    load[L]++;
    const store = mode === 'redis' ? central : local[mode === 'local' ? L : 0];
    const k = e.c + ':' + w;
    // önce zamanı gelen bekleyen yazmaları uygula
    for (let j = pending.length - 1; j >= 0; j--) if (pending[j].at <= e.t) { pending[j].store.set(pending[j].k, pending[j].v); pending.splice(j, 1); }
    let ok;
    if (mode === 'redis' && !atomic) {
      const v = store.get(k) || 0; ok = v + 1 <= POLICY; // oku → kontrol et
      if (ok) { const p = pending.find(x => x.k === k && x.store === store); if (p) lost++; pending.push({ k, v: v + 1, at: e.t + 0.05, store }); } // 50 ms sonra yaz
    } else { const v = store.get(k) || 0; ok = v + 1 <= POLICY; if (ok) store.set(k, v + 1); }
    if (ok && e.c === 'a1') passA.push(e.t);
  }
  const perW = new Map(); passA.forEach(t => { const w = Math.floor(t / WIN); perW.set(w, (perW.get(w) || 0) + 1); });
  const best = Math.max(0, ...perW.values()); const ratio = best / POLICY;
  const stars = [best <= POLICY, mode !== 'sticky', lost === 0];
  return { ratio, best, load: load.slice(0, 3), lost, stars };
}
// ENGINE-END

const ALGS = [
  ['token', 'Token bucket'], ['leak', 'Leaking bucket'], ['fixed', 'Fixed window'], ['log', 'Sliding window log'], ['counter', 'Sliding window counter'],
];

export default function mount(host, api) {
  const reduced = () => { try { return api.reduced(); } catch (e) { return false; } };
  let cfg = { ...DEFAULT_CFG };
  let waveIdx = 0, run = null, playing = false, speed = 10, spotId = null;
  const best = WAVES.map(() => null); let won = false;
  let balls = [], flashes = [], marks = [];

  // ---- DOM ----
  const waveBar = el('div', { class: 'simctl', role: 'tablist', 'aria-label': 'Dalgalar' });
  const brief = el('div', { class: 'goal', 'aria-live': 'polite' });
  const hudEl = el('div', { class: 'simhud' });
  const hdrEl = el('div', { class: 'simhud', 'aria-label': 'Yanıt header’ları' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Rate limiter arenası: istemciler, limiter, API sunucuları ve zaman çizelgesi' });
  const cfgBox = el('div');
  const ctl = el('div', { class: 'simctl' });
  const result = el('div', { 'aria-live': 'polite' });
  const log = el('div', { class: 'log' });
  const bonusBox = el('div', { class: 'card', style: { marginTop: '16px', background: 'var(--deep)' } });
  host.append(waveBar, brief, hudEl, hdrEl, cv, cfgBox, ctl, result, log, bonusBox);

  const msgs = [];
  function say(m) { msgs.push(m); log.textContent = msgs.slice(-9).join('\n'); log.scrollTop = 1e9; }
  const stat = (lbl, v, cls = '') => el('div', { class: 'stat ' + cls }, el('small', { text: lbl }), el('b', { text: v }));
  const pct = x => Math.round(x * 100) + '%';

  function drawWaveBar() {
    waveBar.innerHTML = '';
    WAVES.forEach((w, i) => {
      const b = best[i];
      const starTxt = b ? ' ' + '★'.repeat(b.n) + '☆'.repeat(3 - b.n) : '';
      waveBar.append(el('button', { class: i === waveIdx ? 'primary' : 'ghost', role: 'tab', 'aria-selected': String(i === waveIdx), text: `${w.id}. ${w.name}${starTxt}${b && b.pass ? ' ✓' : ''}`, onclick: () => { waveIdx = i; prepare(); } }));
    });
  }
  function drawBrief() {
    const w = WAVES[waveIdx];
    brief.innerHTML = '';
    brief.append(el('b', { text: `Dalga ${w.id}: ${w.name}. ` }), w.brief, el('br'), el('span', { class: 'muted', text: 'Geçmek için: meşru ≥%90 (zorunlu) ve toplam en az 2 yıldız. Yıldızlar: meşru ≥%90 · bot engeli ≥%80 · hiçbir kaynak için kayan 60 sn’de geçen ≤ 12 (limitin 1.2 katı).' }));
  }

  // ---- ayarlar ----
  function slider(label, key, min, max, step, unit = '') {
    const v = el('b', { text: cfg[key] + unit });
    const inp = el('input', { type: 'range', min, max, step, value: cfg[key], 'aria-label': label, oninput: e => { cfg[key] = +e.target.value; v.textContent = cfg[key] + unit; if (playing || (run && run.now > 0)) prepare(true); } });
    return el('label', {}, el('span', {}, label + ' ', v), inp);
  }
  function seg(label, key, opts) {
    const wrap = el('div', { class: 'simctl', role: 'radiogroup', 'aria-label': label, style: { margin: '2px 0' } });
    opts.forEach(([val, name]) => wrap.append(el('button', { class: cfg[key] === val ? 'primary' : 'ghost', role: 'radio', 'aria-checked': String(cfg[key] === val), text: name, style: { minHeight: '38px', padding: '.3em .8em' }, onclick: () => { cfg[key] = val; drawCfg(); prepare(true); } })));
    return el('div', {}, el('small', { class: 'muted', text: label }), wrap);
  }
  function drawCfg() {
    cfgBox.innerHTML = '';
    cfgBox.append(seg('Algoritma', 'alg', ALGS));
    const s = el('div', { class: 'sliders' });
    if (cfg.alg === 'token') s.append(slider('Bucket size (kapasite)', 'cap', 1, 30, 1, ' jeton'), slider('Refill rate', 'refill', 1, 60, 1, ' jeton/dk'));
    if (cfg.alg === 'leak') s.append(slider('Kuyruk boyutu (bucket size)', 'qsize', 1, 30, 1), slider('Outflow rate', 'outflow', 1, 60, 1, ' istek/dk'));
    if (cfg.alg === 'fixed' || cfg.alg === 'log' || cfg.alg === 'counter') s.append(slider('Limit (60 sn pencerede)', 'limit', 1, 30, 1, ' istek'));
    cfgBox.append(s);
    if (cfg.alg === 'counter') cfgBox.append(seg('Tahmini yuvarlama', 'round', [['down', 'Aşağı'], ['up', 'Yukarı']]));
    cfgBox.append(seg('Kural anahtarı (kova kime ait?)', 'key', [['user', 'User ID'], ['ip', 'IP adresi'], ['global', 'Global (tek kova)']]));
    cfgBox.append(seg('Limit aşılınca', 'onLimit', [['drop', '429 + drop'], ['queue', '429 + kuyruğa al']]));
  }

  // ---- akış ----
  function prepare(keepMsg) {
    stop(); run = createRun(WAVES[waveIdx], { ...cfg }); spotId = WAVES[waveIdx].spot; balls = []; flashes = []; marks = [];
    drawWaveBar(); drawBrief(); drawHud(); result.innerHTML = '';
    if (!keepMsg) say(`Dalga ${WAVES[waveIdx].id} hazır. Ayarlarını yap ve “Dalgayı başlat”a bas.`);
  }
  function start() {
    if (playing) return;
    if (!run || run.now > 0) run = createRun(WAVES[waveIdx], { ...cfg });
    balls = []; marks = []; result.innerHTML = '';
    say(`▶ ${WAVES[waveIdx].name}: ${ALGS.find(a => a[0] === cfg.alg)[1]}, anahtar=${cfg.key}, ${cfg.onLimit === 'drop' ? 'drop' : 'kuyruk'}.`);
    if (reduced()) { ingest(run.advance(T_END)); finish(); return; }
    playing = true; drawCtl();
  }
  function stop() { playing = false; drawCtl(); }
  function skip() { if (!run) return; if (run.now >= T_END && !playing) return; ingest(run.advance(T_END), true); playing = false; finish(); }
  function ingest(list, silent) {
    for (const d of list) {
      marks.push({ t: d.t, res: d.res, bot: d.c.bot, ip: d.c.ip });
      if (!silent && !reduced() && balls.length < 260) balls.push({ c: d.c, res: d.res, t: 0 });
    }
  }
  function finish() {
    const R = run.results(); const i = waveIdx;
    if (!best[i] || R.n > best[i].n || (R.pass && !best[i].pass)) best[i] = R;
    drawCtl(); drawWaveBar(); drawHud();
    const lines = [
      [R.stars[0], `Meşru istekler: %${Math.round(R.legitPct * 100)} başarılı`, R.stars[0] ? 'Kullanıcılar mutlu.' : (cfg.onLimit === 'queue' && R.deferred ? `Ertelenen ${R.deferred} isteğin işlenmesi saniyede 1 ile sınırlı; kuyruk (çoğu bot isteğiyle) tıkandı ve meşru istekler dalga bitene kadar cevap alamadı.` : 'Çok fazla meşru istek 429 aldı: kural çok katı ya da algoritma burst’e izin vermiyor.')],
      [R.stars[1], `Bot istekleri: %${Math.round(R.botPct * 100)} durduruldu`, R.stars[1] ? 'Bot trafiği süzüldü.' : (cfg.onLimit === 'queue' ? 'Kuyruğa alınan bot istekleri engellenmiş sayılmaz: sonra yine API’ye ulaşırlar ve kuyruğu meşru isteklerin önünde tıkarlar.' : cfg.key === 'user' && i === 3 ? 'Her sahte hesap tek başına limitin altında; kovayı başka bir şeye göre anahtarla.' : 'Bot hâlâ çok fazla istek geçiriyor.')],
      [R.stars[2], `En yoğun 60 sn: ${R.edge.max} istek geçti (limitin ${R.edgeRatio.toFixed(1)} katı)`, R.stars[2] ? 'Hiçbir kayan pencerede limit belirgin şekilde aşılmadı.' : `Kaynak ${R.edge.ip}, ${Math.round(R.edge.from)}. saniyeden itibaren 60 sn’de ${R.edge.max} istek geçirdi.`],
    ];
    result.innerHTML = '';
    const box = el('div', { class: R.pass ? 'winbanner' : 'goal' });
    box.append(el('b', { text: R.pass ? `Dalga geçildi! ${'★'.repeat(R.n)}${'☆'.repeat(3 - R.n)}` : `Dalga geçilemedi (${R.n}/3 yıldız${R.stars[0] ? '' : ', meşru şartı sağlanmadı'}).` }));
    const ul = el('ul', { class: 'kp' }); lines.forEach(([ok, a, b]) => ul.append(el('li', {}, el('b', { text: (ok ? '★ ' : '☆ ') + a + ': ', style: { color: ok ? C.good : C.bad } }), b))); box.append(ul);
    if (R.memPeak > MEM_BUDGET) box.append(el('p', { class: 'muted', text: `Redis bellek uyarısı: en yüksek ${R.memPeak} kayıt (bütçe ${MEM_BUDGET}). Sliding window log reddedilen isteklerin timestamp’ini de sakladığı için belleği şişirir.` }));
    result.append(box);
    say(`■ Sonuç: meşru %${Math.round(R.legitPct * 100)}, bot engeli %${Math.round(R.botPct * 100)}, kenar ${R.edgeRatio.toFixed(1)}x → ${R.n} yıldız${R.pass ? ' (geçti)' : ''}.`);
    if (!won && best.every(b => b && b.pass)) { won = true; say('★ Dört dalganın hepsi geçildi! Kapı bekçisi sensin.'); api.win('Dört dalgayı da geçtin: doğru algoritma, doğru parametre, doğru anahtar. Kapı bekçisi sensin!'); }
  }
  function drawCtl() {
    ctl.innerHTML = '';
    ctl.append(
      el('button', { class: 'primary', text: playing ? '❚❚ Duraklat' : (run && run.now > 0 && run.now < T_END ? '▶ Devam' : '▶ Dalgayı başlat'), onclick: () => { if (playing) stop(); else if (run && run.now > 0 && run.now < T_END) { playing = true; drawCtl(); } else start(); } }),
      el('button', { class: 'ghost', text: '⏩ Sonucu hemen hesapla', onclick: () => { if (!run || run.now >= T_END || run.now === 0) { run = createRun(WAVES[waveIdx], { ...cfg }); marks = []; balls = []; } skip(); } }),
      el('button', { class: 'ghost', text: '↺ Dalgayı sıfırla', onclick: () => prepare(true) }),
      el('label', { class: 'muted', style: { display: 'flex', gap: '6px', alignItems: 'center' } }, 'Hız', el('select', { 'aria-label': 'Oynatma hızı', onchange: e => { speed = +e.target.value; } }, ...[5, 10, 20].map(v => el('option', { value: v, text: v + '×', selected: v === speed ? true : null })))));
  }
  function drawHud() {
    if (!run) return; const m = run.metrics;
    const legitPct = m.legit ? m.legitOk / m.legit : 1, botPct = m.bot ? m.botBlocked / m.bot : 1;
    hudEl.innerHTML = '';
    hudEl.append(stat('Oyun zamanı', `${Math.floor(run.now)} / ${T_END} sn`), stat('Meşru başarı', pct(legitPct), legitPct >= .9 ? 'good' : 'bad'), stat('Bot engeli', pct(botPct), botPct >= .8 ? 'good' : 'bad'), stat('429 yanıtı', String(m.r429)), stat('Redis bellek', `${m.mem} kayıt`, m.mem > MEM_BUDGET ? 'bad' : ''));
    const spot = run.clients.find(c => c.id === spotId); const s = run.spotState(spot);
    hdrEl.innerHTML = '';
    if (s) hdrEl.append(stat('İzlenen anahtar', String(s.key).slice(0, 14)), stat('X-Ratelimit-Limit', cfg.alg === 'token' ? cfg.cap + ' (kova)' : cfg.alg === 'leak' ? cfg.qsize + ' (kuyruk)' : String(cfg.limit)), stat('X-Ratelimit-Remaining', String(s.rem), s.rem > 0 ? 'good' : 'bad'), stat('X-Ratelimit-Retry-After', s.rem > 0 ? '—' : s.retry + ' sn'));
  }

  // ---- bonus: Dağıtık Kaos ----
  let bMode = 'local', bAtomic = false;
  function drawBonus() {
    bonusBox.innerHTML = '';
    bonusBox.append(el('h3', { text: 'Bonus: Dağıtık Kaos' }), el('p', { class: 'muted', text: 'Trafik büyüdü: artık 2 rate limiter sunucusu var (75. saniyede bir üçüncüsü eklenir). Web katmanı stateless olduğu için bir saldırganın istekleri sırayla farklı limiter’lara düşüyor; bazı istekleri neredeyse aynı anda (20 ms arayla) geliyor. Sayaç nerede tutulsun?' }));
    const segB = (opts, cur, set) => { const w = el('div', { class: 'simctl' }); opts.forEach(([v, n]) => w.append(el('button', { class: cur === v ? 'primary' : 'ghost', text: n, 'aria-pressed': String(cur === v), style: { minHeight: '38px' }, onclick: () => { set(v); drawBonus(); } }))); return w; };
    bonusBox.append(segB([['local', 'Her limiter kendi sayacı'], ['sticky', 'Sticky session'], ['redis', 'Merkezi Redis']], bMode, v => bMode = v));
    bonusBox.append(segB([[false, 'Oku-kontrol-yaz (ayrı adımlar)'], [true, 'Lua script (atomik)']], bAtomic, v => bAtomic = v));
    const out = el('div', { 'aria-live': 'polite' });
    bonusBox.append(el('button', { class: 'primary', text: 'Bonus dalgayı çalıştır', onclick: () => {
      const R = runBonus(bMode, bAtomic); out.innerHTML = '';
      const tips = [];
      if (bMode === 'local') tips.push('Her limiter yalnızca kendine düşen istekleri sayıyor: saldırgan limiti limiter sayısı kadar katlıyor.');
      if (bMode === 'sticky') tips.push('Sticky session sayaçları doğru tutar ama yeni eklenen limiter hiç yük almıyor: ölçeklenmez ve esnek değil.');
      if (bMode === 'redis' && !bAtomic) tips.push(`Merkezi sayaç doğru yer, ama oku ve yaz arasında başka istek araya giriyor: ${R.lost} güncelleme kayboldu (race condition).`);
      if (bMode === 'redis' && bAtomic) tips.push('Tüm limiter’lar aynı Redis sayacını, Lua script ile tek atomik adımda artırıyor. Kilit kadar yavaş değil, race condition yok.');
      const n = R.stars.filter(Boolean).length;
      out.append(el('div', { class: n === 3 ? 'winbanner' : 'goal' }, el('b', { text: `${'★'.repeat(n)}${'☆'.repeat(3 - n)} · saldırgan bir dakikalık pencerede en fazla ${R.best} istek geçirdi (limit ${POLICY})` }), el('br'),
        `Yıldızlar: doğruluk ${R.stars[0] ? '★' : '☆'} · ölçeklenebilirlik ${R.stars[1] ? '★' : '☆'} · kayıp güncelleme yok ${R.stars[2] ? '★' : '☆'}. Limiter yükleri: ${R.load.map((x, i) => `L${i + 1}=${x}`).join(', ')}. `, tips.join(' ')));
      say(`Bonus (${bMode}${bAtomic ? ', atomik' : ''}): pencere başına en fazla ${R.best} istek, ${n} yıldız.`);
    } }), out);
    bonusBox.append(el('p', { class: 'muted', style: { marginTop: '8px' }, text: 'Bonus dalga isteğe bağlıdır; görev yıldızı dört ana dalgayla kazanılır.' }));
  }

  // ---- tuval ----
  let ctx, W, H;
  const resize = () => { const cw = cv.clientWidth || host.clientWidth || 600; ({ ctx, w: W, h: H } = fitCanvas(cv, cw < 560 ? 1 : .56, 560)); };
  const ro = new ResizeObserver(() => resize()); ro.observe(cv); resize();

  function layout() {
    const narrow = W < 560;
    const tl = { x: 14, y: 10, w: W - 28, h: narrow ? 46 : 54 };
    const top = tl.y + tl.h + 16, bot = H - 10;
    const clients = run ? run.clients : [];
    const visible = clients.filter(c => !c.bot).concat(clients.filter(c => c.bot).slice(0, 6));
    const colX = narrow ? 26 : W * 0.07;
    const pos = {};
    const n = visible.length; const step = (bot - top - 10) / Math.max(1, n);
    visible.forEach((c, k) => pos[c.id] = { x: colX, y: top + 8 + step * (k + .5) });
    const lim = { x: W * (narrow ? .55 : .42), y: top + (bot - top) * (narrow ? .33 : .4), r: Math.min(narrow ? 58 : 84, (bot - top) * .3) };
    const apiB = { x: W * (narrow ? .83 : .86), y: top + (bot - top) * (narrow ? .7 : .32) };
    const redis = { x: narrow ? W * .42 : lim.x, y: bot - (narrow ? 22 : 30) };
    const q = { x: apiB.x, y: narrow ? apiB.y - 64 : bot - 30 };
    return { tl, pos, lim, apiB, redis, q, narrow, visible };
  }
  function hex(x, y, r) { ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } ctx.closePath(); }
  function txt(s, x, y, size = 12, color = C.sand, align = 'center', weight = 600) { ctx.fillStyle = color; ctx.font = `${weight} ${size}px Rubik, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); }
  function box(x, y, w, h, stroke, fill = '#0d3b41') { ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 10); ctx.fill(); ctx.stroke(); }

  function drawTimeline(L) {
    const { tl } = L; const x0 = tl.x, w = tl.w, sx = t => x0 + t / T_END * w;
    ctx.fillStyle = '#062a2f'; ctx.fillRect(x0, tl.y, w, tl.h);
    ctx.strokeStyle = '#2b6d73'; ctx.lineWidth = 1;
    for (let m = 0; m <= T_END; m += WIN) { ctx.beginPath(); ctx.moveTo(sx(m), tl.y); ctx.lineTo(sx(m), tl.y + tl.h); ctx.stroke(); txt(`${Math.floor(m / 60)}:00`, sx(m) + 3, tl.y + 8, 10, C.muted, 'left', 400); }
    const mid = tl.y + tl.h / 2 + 4;
    for (const mk of marks) {
      const x = sx(mk.t); const ok = mk.res === 'pass' || mk.res === 'leak' || mk.res === 'late';
      if (mk.res === 'enq') continue;
      ctx.fillStyle = ok ? (mk.bot ? C.gold : C.good) : mk.res === 'defer' ? C.violet : (mk.bot ? C.bad : '#ff9fb0');
      ctx.fillRect(x - 1, ok ? mid - 14 : mid + 3, 2, 11);
    }
    // kayan 60 sn merceği
    if (lens != null) {
      const a = sx(lens), b = sx(Math.min(T_END, lens + WIN));
      ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.strokeRect(a, tl.y + 1, b - a, tl.h - 2);
      const ip = (run.clients.find(c => c.id === spotId) || {}).ip;
      const n = marks.filter(m => m.ip === ip && (m.res === 'pass' || m.res === 'leak' || m.res === 'late') && m.t >= lens && m.t < lens + WIN).length;
      txt(`mercek: izlenen kaynaktan ${n} geçiş`, Math.min(a + 4, x0 + w - 190), tl.y + tl.h - 8, 11, C.gold, 'left');
    }
    if (run) { ctx.strokeStyle = C.coral; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx(run.now), tl.y); ctx.lineTo(sx(run.now), tl.y + tl.h); ctx.stroke(); }
    if (!L.narrow) txt('geçti ▲  ▼ 429', x0 + w - 4, tl.y + 8, 10, C.muted, 'right', 400);
  }
  function drawSpotViz(L, s) {
    const { lim } = L; const v = s.view; const r = lim.r;
    const cx = lim.x, cy = lim.y + 8;
    if (cfg.alg === 'token') {
      const bw = r * 1.1, bh = r * .8; ctx.strokeStyle = C.coral2; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - bw / 2, cy - bh / 2); ctx.lineTo(cx - bw / 2 + 6, cy + bh / 2); ctx.lineTo(cx + bw / 2 - 6, cy + bh / 2); ctx.lineTo(cx + bw / 2, cy - bh / 2); ctx.stroke();
      const n = Math.floor(v.tokens), per = Math.min(10, v.cap), rad = Math.max(3, Math.min(7, bw / per / 2.4));
      for (let k = 0; k < n; k++) { const col = k % per, row = Math.floor(k / per); ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(cx - bw / 2 + 10 + col * rad * 2.2, cy + bh / 2 - 8 - row * rad * 2.2, rad, 0, 7); ctx.fill(); }
      txt(`${n}/${v.cap} jeton`, cx, cy - bh / 2 - 10, 12, C.gold);
    } else if (cfg.alg === 'leak') {
      const cw = Math.min(16, r * 1.4 / v.size); for (let k = 0; k < v.size; k++) { ctx.strokeStyle = C.teal; ctx.strokeRect(cx - v.size * cw / 2 + k * cw, cy - 10, cw - 2, 20); if (k < v.q) { ctx.fillStyle = C.coral; ctx.fillRect(cx - v.size * cw / 2 + k * cw + 2, cy - 8, cw - 6, 16); } }
      txt(`FIFO ${v.q}/${v.size}`, cx, cy - 24, 12, C.teal); txt('▼ sabit hız', cx, cy + 22, 11, C.muted, 'center', 400);
    } else if (cfg.alg === 'fixed') {
      const bw = r * 1.3; ctx.strokeStyle = C.blue; ctx.strokeRect(cx - bw / 2, cy - 8, bw, 16); ctx.fillStyle = v.c >= v.limit ? C.bad : C.blue; ctx.fillRect(cx - bw / 2, cy - 8, bw * Math.min(1, v.c / v.limit), 16);
      txt(`sayaç ${v.c}/${v.limit}`, cx, cy - 22, 12, C.blue); ctx.fillStyle = C.muted; ctx.fillRect(cx - bw / 2, cy + 14, bw * v.pos, 3); txt('pencere ilerlemesi', cx, cy + 26, 10, C.muted, 'center', 400);
    } else if (cfg.alg === 'log') {
      const shown = v.log.slice(-6); txt(`log: ${v.log.length} timestamp`, cx, cy - r * .45, 12, v.log.length > v.limit ? C.bad : C.violet);
      shown.forEach((t, k) => txt(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, cx - r * .35 + (k % 2) * r * .7, cy - r * .2 + Math.floor(k / 2) * 15, 11, k + v.log.length - shown.length < v.limit ? C.sand : C.bad, 'center', 400));
    } else {
      txt(`${v.cur} + ${v.prev}×${(1 - v.pos).toFixed(2)}`, cx, cy - 14, 12, C.teal);
      txt(`= ${v.raw.toFixed(1)} → ${v.est} ${v.est < v.limit ? '<' : '≥'} ${v.limit}`, cx, cy + 4, 12, v.est < v.limit ? C.good : C.bad);
    }
  }
  let lens = null;
  let last = performance.now(), raf = 0, acc = 0, tt = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now; tt += dt;
    try {
      if (playing && run) { const list = run.advance(run.now + dt * speed); ingest(list); if (run.now >= T_END) { playing = false; finish(); } }
      acc += dt; if (acc > .25) { acc = 0; drawHud(); }
      draw(dt);
    } catch (e) { console.error(e); playing = false; }
  }
  function draw(dt) {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    if (!run) return;
    const L = layout(); const { lim, apiB, redis, q } = L;
    drawTimeline(L);
    // bağlantılar
    ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 1.5;
    L.visible.forEach(c => { const p = L.pos[c.id]; ctx.beginPath(); ctx.moveTo(p.x + 8, p.y); ctx.lineTo(lim.x - lim.r, lim.y); ctx.stroke(); });
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lim.x + lim.r, lim.y); ctx.lineTo(apiB.x - 40, apiB.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lim.x, lim.y + lim.r); ctx.lineTo(redis.x, redis.y - 16); ctx.stroke();
    if (cfg.onLimit === 'queue') { ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(lim.x + lim.r * .8, lim.y + lim.r * .5); ctx.lineTo(q.x - 30, q.y); ctx.stroke(); ctx.setLineDash([]); }
    // istemciler
    L.visible.forEach(c => { const p = L.pos[c.id]; const sel = c.id === spotId; ctx.fillStyle = c.bot ? C.bad : C.blue; ctx.beginPath(); ctx.arc(p.x, p.y, sel ? 8 : 6, 0, 7); ctx.fill(); if (sel) { ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.stroke(); } });
    const nb = run.clients.filter(c => c.bot).length; if (nb > 6) txt(`+${nb - 6} sahte hesap`, L.pos[L.visible[L.visible.length - 1].id].x + (L.narrow ? 0 : 10), H - 8, 10, C.bad, L.narrow ? 'left' : 'left', 400);
    // limiter altıgeni
    const memBad = run.mem > MEM_BUDGET;
    hex(lim.x, lim.y, lim.r); ctx.fillStyle = '#0d3b41'; ctx.fill(); ctx.strokeStyle = C.coral; ctx.lineWidth = 2.5; ctx.stroke();
    txt('Rate limiter', lim.x, lim.y - lim.r * .62, L.narrow ? 11 : 13, C.coral2);
    const spot = run.clients.find(c => c.id === spotId);
    if (spot) drawSpotViz(L, run.spotState(spot));
    // API ve Redis
    const recent = marks.filter(m => (m.res === 'pass' || m.res === 'leak' || m.res === 'late') && m.t > run.now - 2).length / 2; const cpu = Math.min(1, recent / 6);
    box(apiB.x, apiB.y, L.narrow ? 70 : 96, 54, C.blue); txt('API', apiB.x, apiB.y - 10, 13); ctx.fillStyle = '#031417'; ctx.fillRect(apiB.x - 30, apiB.y + 8, 60, 7); ctx.fillStyle = cpu > .8 ? C.bad : C.good; ctx.fillRect(apiB.x - 30, apiB.y + 8, 60 * cpu, 7);
    const shake = memBad && !reduced() ? Math.sin(tt * 40) * 2 : 0;
    box(redis.x + shake, redis.y, L.narrow ? 110 : 130, 36, memBad ? C.bad : C.gold); txt(`Redis · ${run.mem} kayıt`, redis.x + shake, redis.y, 11, memBad ? C.bad : C.gold);
    if (cfg.onLimit === 'queue') { box(q.x, q.y, L.narrow ? 76 : 150, 36, C.violet); txt(L.narrow ? `Kuyruk ${run.waiting}` : `Kuyruk: ${run.waiting} bekliyor`, q.x, q.y, 11, C.violet); }
    // toplar
    const spd = 2.6;
    balls = balls.filter(b => b.t < 2);
    for (const b of balls) {
      b.t += dt * spd; const p0 = L.pos[b.c.id] || L.pos[L.visible[L.visible.length - 1].id]; if (!p0) continue;
      let x, y, col = b.c.bot ? C.bad : C.blue;
      if (b.res === 'late') { const k = Math.min(1, b.t); x = q.x + (apiB.x - q.x) * k; y = q.y + (apiB.y - q.y) * k; col = b.c.bot ? C.gold : C.violet; }
      else if (b.res === 'leak') { const k = Math.min(1, b.t); x = lim.x + (apiB.x - lim.x) * k; y = lim.y + (apiB.y - lim.y) * k; col = C.good; }
      else if (b.t < 1) { x = p0.x + (lim.x - p0.x) * b.t; y = p0.y + (lim.y - p0.y) * b.t; }
      else { const k = b.t - 1;
        if (b.res === 'pass') { x = lim.x + (apiB.x - lim.x) * k; y = lim.y + (apiB.y - lim.y) * k; col = C.good; }
        else if (b.res === 'enq') { x = lim.x; y = lim.y; col = C.teal; }
        else if (b.res === 'defer') { x = lim.x + (q.x - lim.x) * k; y = lim.y + (q.y - lim.y) * k; col = C.violet; }
        else { x = lim.x + (p0.x - lim.x) * k * .6; y = lim.y + (p0.y - lim.y) * k * .6; col = C.bad; if (k < .6) txt('429', x, y - 9, 10, C.bad); }
      }
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill();
    }
  }
  // tuval etkileşimi: istemciye dokununca izle; zaman çizelgesinde sürükleyince 60 sn merceği
  let dragging = false;
  function pt(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  cv.addEventListener('pointerdown', e => {
    if (!run) return; const p = pt(e); const L = layout();
    if (p.y <= L.tl.y + L.tl.h + 4) { dragging = true; setLens(p.x, L); return; }
    let bestD = 22, hit = null; L.visible.forEach(c => { const q = L.pos[c.id]; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bestD) { bestD = d; hit = c; } });
    if (hit) { spotId = hit.id; say(`İzlenen: ${hit.label} (${hit.ip}).`); drawHud(); }
  });
  cv.addEventListener('pointermove', e => { if (dragging) setLens(pt(e).x, layout()); });
  window.addEventListener('pointerup', onUp);
  function onUp() { dragging = false; }
  function setLens(x, L) { const t = (x - L.tl.x) / L.tl.w * T_END - WIN / 2; lens = Math.max(0, Math.min(T_END - WIN, t)); }

  drawCfg(); prepare(); drawCtl(); drawBonus();
  say('İpucu: istemci noktasına dokunarak o anahtarın kovasını izle; zaman çizelgesinde sürükleyerek 60 sn’lik merceği gezdir.');
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('pointerup', onUp); };
}
