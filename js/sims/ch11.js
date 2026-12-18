// Seviye 11 görevi: Fanout Motoru. 120 sn'lik turda push / pull / hibrit fanout'u ayarla;
// gecikme, kuyruk, boşa yazma ve mute hedeflerini birlikte tuttur.
// Motor (Engine) DOM'dan bağımsızdır; mount() onu çizer ve kontrol eder.
import { el, fitCanvas, C } from '../ui.js';

export const ROUND = 1200;            // tick (100 ms) → 120 sn
const N_USERS = 200, N_CELEB = 3, CELEB_FOLLOWERS = 5000;
const P_ACTIVE = 0.8, P_VIRT_INACTIVE = 0.5; // normal kullanıcıların %20'si, ünlü takipçilerinin %50'si pasif
const P_POST = 0.005, P_READ = 0.02, WORKER_CAP = 50, Q_MAX = 5000, P95_MAX = 200, WASTE_MAX = 0.30;
const LAT_ID = 5, LAT_HYD = 0.2, PAGE = 20, LAT_PULL = 15, LAT_DB = 40, LAT_HOT = 200, HOT_RATIO = 2;
const CELEB_WAVES = [200, 500, 800, 1100], CELEB_GAP = 0, SPAM_AT = 600, SPAM_LEN = 30, RL_MAX = 5, RL_WIN = 100;
const N_CACHE = 4;

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }

// Consistent hashing halkası: 4 cache düğümü × sanal düğümler
const RING = (() => { const pts = []; for (let n = 0; n < N_CACHE; n++) for (let v = 0; v < 40; v++) pts.push([fnv(`cache-${n}#${v}`), n]); return pts.sort((a, b) => a[0] - b[0]); })();
function ringNode(key) { const h = fnv(key); for (const [p, n] of RING) if (p >= h) return n; return RING[0][1]; }

export const DEFAULTS = () => ({ strategy: 'push', threshold: 1000, workers: 4, limit: 200, mute: false, ch: false });

export class Engine {
  constructor(cfg, seed = 11) {
    this.cfg = cfg; const r = this.r = rng(seed);
    this.t = 0; this.ev = []; this.pid = 1;
    // kullanıcılar ve graf
    this.users = Array.from({ length: N_USERS }, (_, i) => ({ i, active: r() < P_ACTIVE, friends: new Set(), muted: new Set(), celebs: [], feed: [], posts: [], x: 0, y: 0, flash: 0, slow: false, rl: [] }));
    // her kullanıcıya 20–150 arası hedef arkadaş sayısı; uçları karıştırıp eşleştir (simetrik arkadaşlık)
    const stubs = []; for (const u of this.users) { const d = 20 + Math.floor(r() * 131); for (let k = 0; k < d; k++) stubs.push(u.i); }
    for (let i = stubs.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [stubs[i], stubs[j]] = [stubs[j], stubs[i]]; }
    for (let i = 0; i + 1 < stubs.length; i += 2) { const a = stubs[i], b = stubs[i + 1]; if (a !== b) { this.users[a].friends.add(b); this.users[b].friends.add(a); } }
    for (const u of this.users) {
      const fr = [...u.friends]; const m = 1 + Math.floor(r() * 3);
      for (let k = 0; k < m && fr.length; k++) u.muted.add(fr[Math.floor(r() * fr.length)]);
      const a = r() * Math.PI * 2, d = Math.sqrt(r()); u.x = .5 + Math.cos(a) * d * .47; u.y = .5 + Math.sin(a) * d * .45;
    }
    this.celebs = Array.from({ length: N_CELEB }, (_, c) => {
      const graphF = this.users.filter(() => r() < .5).map(u => u.i);
      graphF.forEach(i => this.users[i].celebs.push(c));
      const virt = CELEB_FOLLOWERS - graphF.length;
      return { c, id: 1000 + c * 4, name: ['Ünlü Şef', 'Popçu Lale', 'Gezgin Can'][c], graphF, virt, virtInactive: Math.round(virt * P_VIRT_INACTIVE), posts: [], x: [.3, .7, .5][c], y: [.38, .38, .7][c], flash: 0 };
    });
    this.queue = []; this.qlen = 0;
    this.lat = []; this.recent = []; this.load = new Array(N_CACHE).fill(0); this.loadHist = []; this.hot = -1;
    this.viol = new Set();
    this.s = { posts: 0, writes: 0, wasted: 0, reads: 0, maxQ: 0, overT: 0, spamRej: 0, score: 0, pullSrc: 0, misses: 0, hotHits: 0, celebPull: 0, celebPush: 0 };
    this.particles = []; this.hooks = []; this.p95hist = [];
    this.say('Tur hazır. Ayarlarını seç ve Başlat’a bas.');
  }
  say(m) { this.ev.push(`[${(this.t / 10).toFixed(1).padStart(5)} sn] ${m}`); }
  followers(a) { return typeof a === 'number' ? this.users[a].friends.size : CELEB_FOLLOWERS; }
  modeFor(nFollowers) { const s = this.cfg.strategy; return s === 'push' ? 'push' : s === 'pull' ? 'pull' : (nFollowers > this.cfg.threshold ? 'pull' : 'push'); }
  feedNode(u) { return this.cfg.ch ? ringNode('feed:' + u) : u % N_CACHE; }
  contentNode(a) { if (typeof a === 'number') return this.cfg.ch ? ringNode('post:u' + a) : a % N_CACHE; const id = this.celebs[a.c].id; return this.cfg.ch ? ringNode('post:celeb' + id) : id % N_CACHE; }

  publish(author, celeb) {
    const p = { pid: this.pid++, a: celeb ? 'c' + celeb.c : author.i, t: this.t, celeb: celeb ? celeb.c : -1 };
    this.s.posts++;
    // Post service: post DB + post cache
    (celeb ? celeb.posts : author.posts).unshift(p); (celeb ? celeb.posts : author.posts).length = Math.min(20, (celeb ? celeb.posts : author.posts).length);
    const nF = celeb ? CELEB_FOLLOWERS : author.friends.size;
    if (this.modeFor(nF) === 'pull') { if (celeb) { this.s.celebPull++; this.say(`${celeb.name} paylaştı → PULL: akışlara yazılmadı, takipçiler okurken çekecek.`); celeb.flash = 1; } return; }
    // Fanout: 1) graph DB'den arkadaş ID'leri  2) user cache + mute filtresi  3) kuyruk
    let real = celeb ? celeb.graphF.slice() : [...author.friends];
    if (this.cfg.mute && !celeb) real = real.filter(f => !this.users[f].muted.has(author.i));
    const job = { p, real, ri: 0, vAct: celeb ? celeb.virt - celeb.virtInactive : 0, vIn: celeb ? celeb.virtInactive : 0 };
    const n = real.length + job.vAct + job.vIn;
    this.queue.push(job); this.qlen += n;
    if (celeb) { this.s.celebPush++; celeb.flash = 1; this.say(`${celeb.name} paylaştı → PUSH: kuyruğa ${n.toLocaleString('tr-TR')} görev eklendi.`); }
    // görsel parçacıklar
    const from = celeb || author; const k = celeb ? 50 : 6;
    for (let q = 0; q < k; q++) {
      let tx, ty;
      if (celeb && q % 3) { const a = this.r() * 6.283; tx = .5 + Math.cos(a) * .52; ty = .5 + Math.sin(a) * .52; }
      else { const ids = celeb ? celeb.graphF : real; if (!ids.length) continue; const f = this.users[ids[Math.floor(this.r() * ids.length)]]; tx = f.x; ty = f.y; }
      this.particles.push({ x0: from.x, y0: from.y, x1: tx, y1: ty, t: -q * .01, c: celeb ? C.gold : C.coral });
    }
  }
  write(uid, p) {
    const u = this.users[uid]; u.feed.unshift(p); if (u.feed.length > this.cfg.limit) u.feed.length = this.cfg.limit;
    this.s.writes++; if (!u.active) this.s.wasted++;
  }
  readFeed(u) {
    const c = this.cfg, S = this.s; S.reads++;
    if (u.feed.length > c.limit) u.feed.length = c.limit;
    // pull edilecek kaynaklar
    let sources = [];
    if (c.strategy === 'pull') sources = [...u.friends];
    else if (c.strategy === 'hybrid') sources = [...u.friends].filter(f => this.users[f].friends.size > c.threshold);
    if (c.mute) sources = sources.filter(f => !u.muted.has(f));
    const celebSrc = c.strategy === 'push' ? [] : u.celebs.filter(cc => this.modeFor(CELEB_FOLLOWERS) === 'pull');
    let items = u.feed.slice(0, PAGE);
    for (const f of sources) items = items.concat(this.users[f].posts.slice(0, 5));
    for (const cc of celebSrc) items = items.concat(this.celebs[cc].posts.slice(0, 5));
    items.sort((a, b) => b.t - a.t); items = items.slice(0, PAGE);     // ters kronolojik birleştirme
    const nPull = sources.length + celebSrc.length; S.pullSrc += nPull;
    // kaydırma derinliği → limit ötesi cache miss
    const r = this.r(); const depth = r < .9 ? 1 + Math.floor(this.r() * 50) : r < .99 ? 50 + Math.floor(this.r() * 450) : 500 + Math.floor(this.r() * 1500);
    const misses = depth > c.limit ? Math.min(4, 1 + Math.floor((depth - c.limit) / 100)) : 0; S.misses += misses;
    // cache düğümü yükü: akış düğümü + içerik düğümleri
    const touched = new Set([this.feedNode(u.i)]);
    for (const p of items) touched.add(p.celeb >= 0 ? this.contentNode({ c: p.celeb }) : this.contentNode(p.a));
    touched.forEach(n => this.load[n]++);
    let lat = LAT_ID + LAT_HYD * PAGE + LAT_PULL * nPull + LAT_DB * misses;
    if (this.hot >= 0 && touched.has(this.hot)) { lat += LAT_HOT; S.hotHits++; }
    // mute ihlali
    if (!c.mute) for (const p of items) if (typeof p.a === 'number' && u.muted.has(p.a)) { const k = u.i + ':' + p.pid; if (!this.viol.has(k)) { this.viol.add(k); S.score -= 20; if (this.viol.size <= 3 || this.viol.size % 25 === 0) this.say(`Şikayet! Kullanıcı #${u.i}, sessize aldığı #${p.a}’nın gönderisini akışında gördü (${this.viol.size}).`); } }
    this.lat.push(lat); this.recent.push(lat); if (this.recent.length > 200) this.recent.shift();
    S.score += 1 + (lat < P95_MAX ? .5 : 0);
    u.flash = 1; u.slow = lat >= P95_MAX;
    if (nPull) { const srcs = sources.slice(0, 4).map(f => this.users[f]).concat(celebSrc.map(cc => this.celebs[cc])); srcs.slice(0, 5).forEach(s => this.hooks.push({ a: u, b: s, t: 1 })); }
  }
  p95(arr) { if (!arr.length) return 0; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * .95))]; }
  tick() {
    if (this.t >= ROUND) return;
    const c = this.cfg, S = this.s, r = this.r; this.t++;
    // 1) gönderiler (web sunucusu: auth + rate limit)
    for (const u of this.users) if (u.active && r() < P_POST) this.publish(u, null);
    if (this.t === SPAM_AT - 30) this.say('Uyarı: bir spam botu birazdan gönderi yağdıracak.');
    if (this.t >= SPAM_AT && this.t < SPAM_AT + SPAM_LEN) {
      const bot = this.users[N_USERS - 1];
      for (let k = 0; k < 3; k++) { bot.rl = bot.rl.filter(x => x > this.t - RL_WIN); if (bot.rl.length < RL_MAX) { bot.rl.push(this.t); this.publish(bot, null); } else S.spamRej++; }
      if (this.t === SPAM_AT + SPAM_LEN - 1) this.say(`Web sunucusu: spam botunun ${S.spamRej} gönderisi rate limit’e takılıp reddedildi; akışlara hiç ulaşmadı.`);
    }
    for (const w of CELEB_WAVES) {
      if (this.t === w - 30) this.say('Uyarı: 3 sn sonra ödül gecesi! Üç ünlü aynı anda paylaşacak.');
      for (let k = 0; k < N_CELEB; k++) if (this.t === w + k * CELEB_GAP) this.publish(null, this.celebs[k]);
    }
    // kuyruk kontrolü (yeni işler eklendikten sonra)
    S.maxQ = Math.max(S.maxQ, this.qlen);
    if (this.qlen > Q_MAX) { S.overT++; S.score -= 1; if (!this.overFlag) { this.overFlag = true; this.say(`HOTKEY! Fanout kuyruğu ${this.qlen.toLocaleString('tr-TR')} göreve fırladı (sınır ${Q_MAX}).`); } } else this.overFlag = false;
    // 2) fanout worker'ları
    let cap = c.workers * WORKER_CAP;
    while (cap > 0 && this.queue.length) {
      const j = this.queue[0];
      while (cap > 0 && j.ri < j.real.length) { this.write(j.real[j.ri++], j.p); cap--; this.qlen--; }
      if (cap > 0 && j.vAct) { const k = Math.min(cap, j.vAct); j.vAct -= k; cap -= k; this.qlen -= k; S.writes += k; }
      if (cap > 0 && j.vIn) { const k = Math.min(cap, j.vIn); j.vIn -= k; cap -= k; this.qlen -= k; S.writes += k; S.wasted += k; }
      if (j.ri >= j.real.length && !j.vAct && !j.vIn) this.queue.shift();
    }
    // 3) okumalar
    for (const u of this.users) if (u.active && r() < P_READ) this.readFeed(u);
    // ünlü takipçilerinin (grafta olmayan) okuma trafiği ünlü içeriğinin düğümüne biner
    for (const cel of this.celebs) if (cel.posts.length) { const n = this.contentNode({ c: cel.c }); this.load[n] += Math.round((cel.virt - cel.virtInactive) * P_READ); }
    // 4) sıcak düğüm tespiti (1 sn'lik pencere)
    this.loadHist.push(this.load.slice()); this.load.fill(0); if (this.loadHist.length > 10) this.loadHist.shift();
    const sum = new Array(N_CACHE).fill(0); this.loadHist.forEach(l => l.forEach((v, i) => sum[i] += v));
    const avg = sum.reduce((a, b) => a + b, 0) / N_CACHE; const mx = Math.max(...sum); const hi = sum.indexOf(mx);
    this.loadNow = sum; const wasHot = this.hot;
    this.hot = avg > 0 && mx / avg > HOT_RATIO ? hi : -1;
    if (this.hot >= 0 && wasHot < 0) this.say(`Cache düğümü ${this.hot + 1} yükün %${Math.round(mx / avg * 100)}’ünü taşıyor: popüler içerik tek düğüme yığıldı!`);
    if (this.t % 10 === 0) { this.p95hist.push(this.p95(this.recent)); if (this.p95hist.length > 60) this.p95hist.shift(); }
    if (this.t === ROUND) this.say('Tur bitti.');
  }
  results() {
    const S = this.s, p95 = this.p95(this.lat), waste = S.writes ? S.wasted / S.writes : 0;
    const c1 = p95 < P95_MAX, c2 = S.maxQ <= Q_MAX, c3 = waste <= WASTE_MAX, c4 = this.viol.size === 0;
    const stars = c1 && c2 ? 1 + (c3 ? 1 : 0) + (c4 ? 1 : 0) : 0;
    return { p95, waste, c1, c2, c3, c4, stars, viol: this.viol.size };
  }
  hints() {
    const R = this.results(), c = this.cfg, S = this.s, h = [];
    if (!R.c2) h.push(c.strategy === 'push' || c.threshold >= CELEB_FOLLOWERS ? 'Kuyruk taştı: ünlüler 5000 görevi bir anda kuyruğa döküyor (hotkey). Ünlüleri pull’a al: Hibrit + eşik 5000’in altında.' : 'Kuyruk taştı: worker’lar normal trafiği bile eritemiyor. Worker sayısını artır.');
    if (!R.c1) {
      if (c.strategy === 'pull') h.push('Gecikme yüksek: Hepsi Pull’da her okuma onlarca arkadaşı tek tek çekiyor (kaynak başına 15 ms).');
      else if (c.strategy === 'hybrid' && c.threshold < 150) h.push('Gecikme yüksek: eşik çok düşük, sıradan kullanıcılar da pull’a geçti.');
      if (!c.ch && S.hotHits > S.reads * .1) h.push('Gecikme yüksek: ünlü içerikleri tek cache düğümüne yığılıyor. Consistent hashing’i aç.');
      if (c.limit < 100) h.push('Gecikme yüksek: akış cache limiti çok küçük; kaydıranlar sürekli veritabanına iniyor.');
    }
    if (!R.c3) h.push(`Boşa yazma %${Math.round(R.waste * 100)}: ünlülerin pasif takipçilerine boşuna akış hesaplanıyor. Ünlüleri pull’a al.`);
    if (!R.c4) h.push('Mute ihlali var: fanout’un 2. adımında user cache ayarlarıyla filtrele (Mute filtresi).');
    return h;
  }
}

export default function mount(host, api) {
  const cfg = DEFAULTS();
  const seed = () => 1 + Math.floor(Math.random() * 1e6);
  let E = new Engine(cfg, seed()), running = false, speed = 1, ended = false;
  const hud = el('div', { class: 'simhud' });
  const conds = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '4px 0 8px' } });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Sosyal graf, fanout kuyruğu ve cache düğümleri' });
  const stratRow = el('div', { class: 'simctl', role: 'group', 'aria-label': 'Fanout stratejisi' });
  const sl = el('div', { class: 'sliders' });
  const ctl = el('div', { class: 'simctl' });
  const out = el('div', { class: 'goal', 'aria-live': 'polite', hidden: true });
  const log = el('div', { class: 'log' });
  host.append(hud, conds, cv, el('h3', { text: 'Fanout stratejisi', style: { marginTop: '12px', fontSize: '17px' } }), stratRow, sl, ctl, out, log);

  const STRATS = [['push', 'Hepsi Push'], ['pull', 'Hepsi Pull'], ['hybrid', 'Hibrit']];
  const sBtns = STRATS.map(([k, n]) => el('button', { text: n, 'aria-pressed': String(cfg.strategy === k), onclick: () => { cfg.strategy = k; sBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(STRATS[i][0] === k))); paintStrat(); E.say(`Strateji: ${n}.`); } }));
  const paintStrat = () => sBtns.forEach((b, i) => { const on = STRATS[i][0] === cfg.strategy; b.style.background = on ? C.coral : ''; b.style.color = on ? '#2b0b03' : ''; b.style.fontWeight = on ? '700' : ''; thr.disabled = cfg.strategy !== 'hybrid'; thrLab.style.opacity = cfg.strategy === 'hybrid' ? 1 : .5; });
  stratRow.append(...sBtns);
  const range = (label, key, min, max, step, fmt = v => v) => {
    const b = el('b', { text: fmt(cfg[key]) });
    const inp = el('input', { type: 'range', min, max, step, value: cfg[key], oninput: () => { cfg[key] = +inp.value; b.textContent = fmt(cfg[key]); } });
    const lab = el('label', {}, el('span', {}, label + ' ', b), inp); sl.append(lab); return [inp, lab];
  };
  const [thr, thrLab] = range('Ünlü eşiği (üstü pull):', 'threshold', 20, 6000, 20, v => v + ' takipçi');
  range('Fanout worker:', 'workers', 1, 10, 1, v => `${v} (${v * WORKER_CAP} yazma/tick)`);
  range('Akış cache limiti:', 'limit', 20, 1000, 10, v => v + ' ID');
  const tog = (label, key, help) => { const inp = el('input', { type: 'checkbox', checked: cfg[key], onchange: () => { cfg[key] = inp.checked; E.say(`${label}: ${inp.checked ? 'açık' : 'kapalı'}.`); } }); sl.append(el('label', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, inp, el('span', {}, el('b', { text: label, style: { color: C.sand } }), el('small', { class: 'muted', text: ' ' + help })))); };
  tog('Mute filtresi', 'mute', '(fanout 2. adım: user cache ayarları)');
  tog('Consistent hashing', 'ch', '(cache anahtarlarını halkaya dağıt)');
  paintStrat();

  const playBtn = el('button', { class: 'primary', text: '▶ Başlat', onclick: () => { if (ended) newRound(); running = !running; playBtn.textContent = running ? '❚❚ Duraklat' : '▶ Devam'; } });
  const spBtn = el('button', { class: 'ghost', text: 'Hız: 1×', onclick: () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; spBtn.textContent = `Hız: ${speed}×`; } });
  const newRound = () => { E = new Engine(cfg, seed()); ended = false; running = false; playBtn.textContent = '▶ Başlat'; out.hidden = true; drawHud(); drawLog(); };
  ctl.append(playBtn, spBtn, el('button', { class: 'ghost', text: '↺ Yeni tur', onclick: newRound }), el('span', { class: 'muted', text: 'Ayarları tur sırasında da değiştirebilirsin; ölçümler tur boyunca birikir.' }));

  const stat = (l, v, cls = '') => el('div', { class: 'stat ' + cls }, el('small', { text: l }), el('b', { text: v }));
  const chip = (ok, txt, live) => el('span', { class: 'chip', text: (ok ? '✓ ' : live ? '… ' : '✗ ') + txt, style: { borderColor: ok ? C.good : live ? C.line : C.bad, color: ok ? C.good : live ? C.muted : C.bad } });
  function drawHud() {
    const S = E.s, R = E.results(), p95 = E.p95(E.recent);
    hud.innerHTML = '';
    hud.append(stat('Süre', `${(E.t / 10).toFixed(0)} / 120 sn`), stat('Okuma p95 (son)', Math.round(p95) + ' ms', p95 < P95_MAX ? 'good' : 'bad'),
      stat('Kuyruk (maks)', `${E.qlen.toLocaleString('tr-TR')} (${S.maxQ.toLocaleString('tr-TR')})`, S.maxQ > Q_MAX ? 'bad' : 'good'),
      stat('Boşa yazma', S.writes ? Math.round(R.waste * 100) + '%' : '—', R.c3 ? 'good' : 'bad'), stat('Mute ihlali', String(R.viol), R.viol ? 'bad' : 'good'), stat('Skor', String(Math.round(S.score))));
    const live = !ended;
    conds.innerHTML = '';
    conds.append(chip(R.c1 && E.lat.length > 0, `p95 < 200 ms (şu an ${Math.round(R.p95)})`, live && R.c1), chip(R.c2, 'kuyruk ≤ 5000', live && R.c2), chip(R.c3, 'boşa yazma ≤ %30', live && R.c3), chip(R.c4, 'mute ihlali 0', live && R.c4));
  }
  function drawLog() { log.textContent = E.ev.slice(-9).join('\n'); log.scrollTop = 1e9; }
  function finish() {
    ended = true; running = false; playBtn.textContent = '▶ Yeni tur';
    const R = E.results(), h = E.hints();
    out.hidden = false;
    out.innerHTML = '';
    out.append(el('b', { text: `Tur sonucu: ${'★'.repeat(R.stars)}${'☆'.repeat(3 - R.stars)} (${R.stars} yıldız)` }), el('br'),
      el('span', { text: `p95 ${Math.round(R.p95)} ms · maks kuyruk ${E.s.maxQ.toLocaleString('tr-TR')} · boşa yazma %${Math.round(R.waste * 100)} · mute ihlali ${R.viol}` }));
    if (h.length) { const ul = el('ul', { class: 'kp' }); h.forEach(x => ul.append(el('li', { text: x }))); out.append(ul); }
    E.say(`Sonuç: ${R.stars} yıldız.`); drawLog(); drawHud();
    if (R.stars === 3) api.win('Dört hedef birden: hızlı okuma, taşmayan kuyruk, az boşa yazma, sıfır mute ihlali. Hibrit fanout ustası oldun!');
    else api.toast(R.stars ? `${R.stars} yıldız. 3 yıldız için tüm hedefleri tuttur.` : 'İlk iki hedef (p95 ve kuyruk) tutmadı. İpuçlarına bak.');
  }

  // ---- çizim ----
  let ctx, W, H, narrow = false;
  const resize = () => { narrow = (cv.clientWidth || 600) < 620; ({ ctx, w: W, h: H } = fitCanvas(cv, narrow ? 1.6 : .56, narrow ? 660 : 520)); };
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();
  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    const G = narrow ? { x: 8, y: 8, w: W - 16, h: H * .55 - 12 } : { x: 8, y: 8, w: W * .56 - 16, h: H - 16 };
    const P = narrow ? { x: 10, y: H * .55, w: W - 20, h: H * .45 - 8 } : { x: W * .56 + 6, y: 10, w: W * .44 - 16, h: H - 20 };
    const X = v => G.x + v * G.w, Y = v => G.y + v * G.h;
    const fs = Math.max(11, Math.min(13, W / 80));
    ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.textBaseline = 'middle';
    // graf arka planı
    ctx.fillStyle = '#062a2f'; ctx.beginPath(); ctx.roundRect(G.x, G.y, G.w, G.h, 12); ctx.fill();
    ctx.fillStyle = C.muted; ctx.textAlign = 'left'; ctx.fillText('Sosyal graf · 200 kullanıcı + 3 ünlü', G.x + 10, G.y + 14);
    // pull kancaları
    E.hooks = E.hooks.filter(h => (h.t -= dt * 2.5) > 0);
    ctx.lineWidth = 1;
    for (const h of E.hooks) { ctx.strokeStyle = `rgba(94,230,168,${h.t * .7})`; ctx.beginPath(); ctx.moveTo(X(h.a.x), Y(h.a.y)); ctx.lineTo(X(h.b.x), Y(h.b.y)); ctx.stroke(); }
    // kullanıcılar
    for (const u of E.users) {
      u.flash = Math.max(0, u.flash - dt * 2);
      ctx.fillStyle = !u.active ? '#4a5e5c' : u.flash > 0 ? (u.slow ? C.bad : C.good) : C.teal;
      ctx.beginPath(); ctx.arc(X(u.x), Y(u.y), u.flash > 0 ? 4.5 : 3, 0, 7); ctx.fill();
    }
    for (const c of E.celebs) {
      c.flash = Math.max(0, c.flash - dt * .8);
      const x = X(c.x), y = Y(c.y), rr = Math.max(12, Math.min(18, W / 60)) + c.flash * 10;
      ctx.fillStyle = C.gold; ctx.globalAlpha = .25 + c.flash * .4; ctx.beginPath(); ctx.arc(x, y, rr + 6, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(x, y, rr * .7, 0, 7); ctx.fill();
      ctx.fillStyle = C.sand; ctx.textAlign = 'center'; ctx.fillText(c.name, x, y + rr + 10);
    }
    // parçacıklar
    if (!api.reduced()) {
      E.particles = E.particles.filter(p => (p.t += dt * 1.6) < 1);
      for (const p of E.particles) { if (p.t < 0) continue; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(X(p.x0 + (p.x1 - p.x0) * p.t), Y(p.y0 + (p.y1 - p.y0) * p.t), 2.6, 0, 7); ctx.fill(); }
    } else E.particles.length = 0;
    // boru hattı paneli
    let y = P.y;
    ctx.textAlign = 'left'; ctx.fillStyle = C.muted; ctx.fillText('Fanout kuyruğu (message queue)', P.x, y + 8); y += 20;
    const qmax = 10000, qw = P.w, qh = Math.max(16, Math.min(24, P.h * .09));
    ctx.fillStyle = '#00000055'; ctx.beginPath(); ctx.roundRect(P.x, y, qw, qh, 6); ctx.fill();
    const fill = Math.min(1, E.qlen / qmax); ctx.fillStyle = E.qlen > Q_MAX ? C.bad : E.qlen > Q_MAX * .6 ? C.gold : C.teal;
    ctx.beginPath(); ctx.roundRect(P.x, y, Math.max(2, qw * fill), qh, 6); ctx.fill();
    ctx.strokeStyle = C.bad; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(P.x + qw * .5, y - 3); ctx.lineTo(P.x + qw * .5, y + qh + 3); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = C.sand; ctx.fillText(`${E.qlen.toLocaleString('tr-TR')} görev`, P.x + 6, y + qh / 2); ctx.textAlign = 'right'; ctx.fillStyle = C.bad; ctx.fillText('5000', P.x + qw * .5 - 4, y + qh + 10); ctx.textAlign = 'left';
    if (E.qlen > Q_MAX && Math.sin(performance.now() / 120) > 0) { ctx.fillStyle = C.bad; ctx.font = `800 ${fs + 4}px Rubik, sans-serif`; ctx.fillText('HOTKEY!', P.x + qw * .55, y + qh / 2); ctx.font = `600 ${fs}px Rubik, sans-serif`; }
    y += qh + 22;
    // worker'lar
    ctx.fillStyle = C.muted; ctx.fillText(`Worker’lar: ${cfg.workers} × ${WORKER_CAP} yazma/tick`, P.x, y); y += 14;
    for (let i = 0; i < cfg.workers; i++) { ctx.fillStyle = E.queue.length ? C.good : '#2b6d73'; ctx.beginPath(); ctx.arc(P.x + 8 + i * 18, y + 4, 6, 0, 7); ctx.fill(); }
    y += 22;
    // cache düğümleri
    ctx.fillStyle = C.muted; ctx.fillText(`Cache düğümleri (${cfg.ch ? 'consistent hashing' : 'id % 4'})`, P.x, y); y += 12;
    const L = E.loadNow || [0, 0, 0, 0], tot = L.reduce((a, b) => a + b, 0) || 1;
    const bw = (P.w - 3 * 8) / 4, bh = Math.max(34, Math.min(56, P.h * .17));
    L.forEach((v, i) => {
      const share = v / tot, x = P.x + i * (bw + 8);
      const heat = Math.min(1, share * 4 / HOT_RATIO / 1.2);
      ctx.fillStyle = E.hot === i ? '#5a1a24' : '#0d3b41'; ctx.strokeStyle = E.hot === i ? C.bad : C.coral; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = `rgba(255,107,74,${.15 + heat * .6})`; ctx.fillRect(x + 3, y + bh - 3 - (bh - 6) * Math.min(1, share * 2), bw - 6, (bh - 6) * Math.min(1, share * 2));
      ctx.fillStyle = C.sand; ctx.textAlign = 'center'; ctx.fillText(`C${i + 1}`, x + bw / 2, y + 12); ctx.fillText(`%${Math.round(share * 100)}`, x + bw / 2, y + bh - 12);
    });
    ctx.textAlign = 'left'; y += bh + 18;
    // p95 grafiği
    const gh = P.y + P.h - y - 4;
    if (gh > 30) {
      ctx.fillStyle = C.muted; ctx.fillText('Okuma p95 (son 6 sn’ler)', P.x, y); y += 10;
      const h2 = gh - 12, top = 400;
      ctx.fillStyle = '#00000040'; ctx.fillRect(P.x, y, P.w, h2);
      const ly = y + h2 - h2 * P95_MAX / top; ctx.strokeStyle = C.bad; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(P.x, ly); ctx.lineTo(P.x + P.w, ly); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.bad; ctx.textAlign = 'right'; ctx.fillText('200 ms', P.x + P.w - 4, ly - 8); ctx.textAlign = 'left';
      const hs = E.p95hist; if (hs.length > 1) { ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.beginPath(); hs.forEach((v, i) => { const xx = P.x + i / 59 * P.w, yy = y + h2 - h2 * Math.min(1, v / top); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }); ctx.stroke(); }
    }
  }
  let last = performance.now(), raf = 0, acc = 0, hudAcc = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (running && !ended) {
      acc += dt * 10 * speed;
      let n = 0; while (acc >= 1 && n < 40) { acc--; n++; try { E.tick(); } catch (e) { console.error(e); running = false; } if (E.t >= ROUND) { finish(); break; } }
    }
    hudAcc += dt; if (hudAcc > .25) { hudAcc = 0; drawHud(); drawLog(); }
    try { draw(dt); } catch (e) { console.error(e); cancelAnimationFrame(raf); }
  }
  drawHud(); drawLog();
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
