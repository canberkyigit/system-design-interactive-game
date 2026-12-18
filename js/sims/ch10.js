// Seviye 10 görevi: Bildirim Kontrol Kulesi. Bir "gün" (180 tick) boyunca kaybetmeden, spam'lemeden bildirim ulaştır.
// Motor (Engine) DOM'dan bağımsızdır; mount() onu çizer ve kontrol eder.
import { el, fitCanvas, C } from '../ui.js';

export const DAY = 180, DRAIN = 25, RED = 300, RED_MAX = 20, MUTE_MAX = 5, DUP_MAX = 0.01, DELIV_MIN = 0.95;
const USERS = 1000, HOT = 20;
const BASE = { push: 24, sms: 2.4, email: 12 };   // 10M : 1M : 5M oranı (istek/tick)
const SRV_CAP = 30, SRV_CAP_NOCACHE = 15, BACKLOG_MAX = 600;
const W_CAP = 5, W_CAP_NOTPL = 3;                  // worker başına olay/tick (şablonlu / şablonsuz)
const P_FAIL = .01, P_TIMEOUT = .005, P_CLIENT_DUP = .02, P_CLICK = .2, P_UNSUB = .01;
const PAT_MAX = 10, PAT_REGEN = 8, RL_WIN = 60;
export const QUEUES = ['ios', 'android', 'sms', 'email'];
export const QNAME = { ios: 'iOS PN', android: 'Android PN', sms: 'SMS', email: 'E-posta', shared: 'Ortak kuyruk' };
export const EVENTS = [
  { k: 'spam', at: 40, len: 12, name: 'Spam saldırısı', d: 'Doğrulanmamış bir istemci API’ye her tick 150 push isteği yağdırıyor.' },
  { k: 'cn', at: 70, len: 999, name: 'Yeni pazar: Çin', d: 'Android kullanıcılarının bir kısmı artık Çin’de. FCM orada çalışmıyor.' },
  { k: 'sms', at: 122, len: 15, name: 'SMS sağlayıcısı çöktü', d: 'SMS servisi 15 tick boyunca her isteği başarısız yanıtlıyor.' },
  { k: 'peak', at: 130, len: 20, name: 'Zirve dalgası ×4', d: 'Büyük kampanya: tüm kanallarda hacim 4 katına çıkıyor.' },
];

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const DEFAULTS = () => ({
  servers: 1, workers: { ios: 4, android: 4, sms: 4, email: 4 }, rateLimit: 5, maxRetry: 3,
  perChannel: false, autoscale: false, cache: false, auth: false, optin: false, ratelimit: false, dedupe: false, log: false, retry: false, template: false, jpush: false,
});

export class Engine {
  constructor(cfg, seed = 10) {
    this.cfg = cfg; this.r = rng(seed); this.t = 0; this.ev = []; this.nextId = 1;
    const r = this.r;
    this.users = Array.from({ length: USERS }, (_, i) => {
      const nd = 1 + Math.floor(r() * 3);
      const devices = Array.from({ length: nd }, (_, k) => ({ tok: `tk${i}-${k}`, os: r() < .5 ? 'ios' : 'android', cn: false }));
      const opt = { push: true, sms: true, email: true };
      if (r() < .1) opt[['push', 'sms', 'email'][Math.floor(r() * 3)]] = false; // %10'u bir kanalda opt-out
      return { i, devices, opt, pat: PAT_MAX, muted: false, sentLog: [], lastPat: 0 };
    });
    // Çin pazarı: Android cihazların ~%30'u
    this.users.forEach(u => u.devices.forEach(d => { if (d.os === 'android' && r() < .3) d.cnLater = true; }));
    this.servers = cfg.servers; this.backlog = []; this.cpu = 0;
    this.q = { ios: [], android: [], sms: [], email: [], shared: [] }; this.wait = []; this.alerts = [];
    this.seen = new Set(); this.seenOrder = []; this.delivered = new Set();
    this.s = { req: 0, should: 0, deliv: 0, lost: 0, dup: 0, dupBlocked: 0, optViol: 0, optBlocked: 0, capped: 0, spamBlocked: 0, spamSent: 0, muted: 0,
      retries: 0, errors: 0, pending: 0, sent: 0, click: 0, unsub: 0, alertsTotal: 0 };
    this.red = { ios: 0, android: 0, sms: 0, email: 0, shared: 0 };
    this.hist = []; this.flash = {}; this.sendsThisTick = {};
    this.say('Gün başladı. Servisler bildirim göndermeye başlıyor.');
  }
  say(m) { this.ev.push(`[t${String(this.t).padStart(3, '0')}] ${m}`); }
  active(k) { const e = EVENTS.find(x => x.k === k); return this.t >= e.at && this.t < e.at + e.len; }
  qOf(os) { return this.cfg.perChannel ? os : 'shared'; }
  qlen(k) { return this.q[k].length + this.wait.filter(e => this.qOf(e.ch) === k).length; }
  tick() {
    const c = this.cfg, S = this.s, r = this.r; this.t++;
    for (const e of EVENTS) { if (this.t === e.at - 8) this.say(`Uyarı: 8 tick sonra “${e.name}”. ${e.d}`); if (this.t === e.at) this.say(`OLAY: ${e.name}! ${e.d}`); if (this.t === e.at + e.len && e.len < 900) this.say(`${e.name} bitti.`); }
    if (this.t === 70) this.users.forEach(u => u.devices.forEach(d => { if (d.cnLater) d.cn = true; }));
    // 1) istek üretimi (gün bitince yeni istek yok)
    if (this.t <= DAY) {
      const mult = this.active('peak') ? 4 : 1;
      for (const ch of ['push', 'sms', 'email']) {
        const n = this.pois(BASE[ch] * mult);
        for (let k = 0; k < n; k++) {
          const user = r() < .25 ? Math.floor(r() * HOT) : HOT + Math.floor(r() * (USERS - HOT)); // %25'i "kampanya" ile aynı 20 kullanıcıya
          const req = { id: this.nextId++, user, ch, auth: true };
          this.backlog.push(req); S.req++;
          if (r() < P_CLIENT_DUP) this.backlog.push({ ...req }); // servis zaman aşımına uğrayıp aynı event'i tekrar yolladı
        }
      }
      if (this.active('spam')) for (let k = 0; k < 150; k++) this.backlog.push({ id: this.nextId++, user: Math.floor(r() * USERS), ch: 'push', auth: false, spam: true });
    }
    // 2) bildirim sunucuları
    let cap = this.servers * (c.cache ? SRV_CAP : SRV_CAP_NOCACHE), used = 0;
    while (this.backlog.length && used < cap) {
      const q = this.backlog.shift();
      if (c.auth && !q.auth) { S.spamBlocked++; used += .1; continue; }
      used += 1;
      this.serve(q);
    }
    this.cpu = Math.min(1.5, (used + this.backlog.length) / Math.max(1, cap));
    if (this.backlog.length > BACKLOG_MAX) { const drop = this.backlog.splice(BACKLOG_MAX); const real = drop.filter(x => !x.spam).length; S.lost += real; S.should += real; if (real) this.say(`Bildirim sunucuları boğuldu: ${real} istek zaman aşımına uğrayıp KAYBOLDU. Daha fazla sunucu ya da otomatik ölçekleme!`); }
    if (c.autoscale && this.t % 2 === 0) {
      if (this.cpu > .8 && this.servers < 10) { this.servers++; this.say(`Otomatik ölçekleme: CPU %${Math.round(this.cpu * 100)} → ${this.servers}. bildirim sunucusu eklendi.`); }
      else if (this.cpu < .3 && this.servers > c.servers) this.servers--;
    }
    if (!c.autoscale) this.servers = c.servers;
    // 3) yeniden deneme bekleme listesi
    this.wait = this.wait.filter(e => { if (e.nb <= this.t) { this.q[this.qOf(e.ch)].push(e); return false; } return true; });
    // 4) worker'lar
    const wcap = c.template ? W_CAP : W_CAP_NOTPL;
    const groups = c.perChannel ? QUEUES.map(k => [k, c.workers[k] * wcap]) : [['shared', QUEUES.reduce((a, k) => a + c.workers[k], 0) * wcap]];
    this.sendsThisTick = {};
    for (const [k, capq] of groups) {
      let u = 0; const Q = this.q[k];
      if (Q.length && Q[0].holUntil > this.t) { this.blocked = (this.blocked || 0) + 1; continue; } // başta bekleyen olay backoff süresini dolduruyor: tüm kuyruk durur
      while (Q.length && u < capq) {
        const e = Q.shift(); u += this.work(e); this.sendsThisTick[e.ch] = (this.sendsThisTick[e.ch] || 0) + 1;
        if (this.hol) { this.hol = false; break; } // ortak kuyruk: başarısız olay başta bekliyor, arkadakiler bloke
      }
    }
    // 5) sabır yenilenir, izleme
    if (this.t % PAT_REGEN === 0) this.users.forEach(u => { if (!u.muted) u.pat = Math.min(PAT_MAX, u.pat + 1); });
    const lens = {}; for (const k of [...QUEUES, 'shared']) { lens[k] = this.qlen(k); if (lens[k] > RED) this.red[k]++; }
    this.hist.push(lens); if (this.hist.length > 90) this.hist.shift();
    for (const k in this.flash) if (this.flash[k] > 0) this.flash[k]--;
  }
  pois(l) { let n = Math.floor(l); if (this.r() < l - n) n++; return n; }
  serve(q) {
    const c = this.cfg, S = this.s, u = this.users[q.user];
    // opt-in kontrolü: göndermeden ÖNCE
    if (!u.opt[q.ch] && c.optin) { S.optBlocked++; return; }
    if (c.ratelimit) {
      u.sentLog = u.sentLog.filter(t => this.t - t < RL_WIN);
      if (u.sentLog.length >= c.rateLimit) { S.capped++; return; }
      u.sentLog.push(this.t);
    }
    const msgs = q.ch === 'push' ? u.devices.map(d => ({ ...q, ch: d.os, tok: d.tok, cn: d.cn })) : [{ ...q, ch: q.ch, tok: q.ch + q.user }];
    for (const m of msgs) {
      m.att = 0; m.viol = !u.opt[q.ch]; m.chan = q.ch;
      S.pending++;
      this.q[this.qOf(m.ch)].push(m);
    }
  }
  work(e) {
    const c = this.cfg, S = this.s, r = this.r;
    const key = e.id + '|' + e.tok;
    this.countShould(e, key);
    if (c.dedupe && !e.tried) { // yalnızca ilk gelişte: aynı event ID daha önce görüldüyse at
      if (this.seen.has(key)) { S.dupBlocked++; return .2; }
      this.seen.add(key); this.seenOrder.push(key); if (this.seenOrder.length > 10000) this.seen.delete(this.seenOrder.shift());
    }
    e.tried = true;
    const down = (e.ch === 'sms' && this.active('sms')) || (e.ch === 'android' && e.cn && !c.jpush);
    let ok, delivered;
    if (down) { ok = false; delivered = false; }
    else { const x = r(); ok = x >= P_FAIL + P_TIMEOUT; delivered = x >= P_FAIL; } // timeout: teslim edildi ama hata döndü
    if (delivered) this.deliver(e, key);
    if (ok) { S.sent++; return 1; }
    S.errors++; this.flash[e.ch] = 4;
    if (c.retry && c.log && e.att < c.maxRetry) {
      S.retries++;
      if (!c.perChannel && down) { e.att++; e.holUntil = this.t + 2 ** e.att; this.q.shared.unshift(e); this.hol = true; /* başta takılıp kalır ve backoff süresince arkadakiler bekler */ if (!this.holSaid) { this.holSaid = true; this.say('Ortak kuyruk tıkandı: çöken sağlayıcının bildirimi kuyruğun başında yeniden deneniyor, arkasındaki TÜM kanallar bekliyor!'); } }
      else { e.att++; e.nb = this.t + 2 ** e.att; this.wait.push(e); }
    }
    else if (c.retry && c.log) { this.alerts.push(e); S.alertsTotal++; if (S.alertsTotal === 1 || S.alertsTotal % 50 === 0) this.say(`${S.alertsTotal} bildirim maksimum denemeyi aştı → geliştiricilere alarm gitti (log’da duruyorlar, kayıp değil).`); }
    else if (!delivered) { S.lost++; if (S.lost === 1) this.say(c.log ? 'Retry kapalı: başarısız bildirim yeniden denenmedi ve KAYBOLDU.' : 'Notification log yok: başarısız bildirimin kalıcı kaydı olmadığı için yeniden denenemedi ve KAYBOLDU.'); }
    return down ? 3 : 1; // çöken sağlayıcı zaman aşımına kadar worker'ı meşgul eder
  }
  countShould(e, key) { // "gönderilmesi gereken" = opt-in kullanıcıya giden meşru (spam olmayan) tekil bildirim
    if (e.spam || e.viol || e.cs) return; e.cs = true;
    if (!this.shouldSet) this.shouldSet = new Set();
    if (!this.shouldSet.has(key)) { this.shouldSet.add(key); this.s.should++; }
  }
  deliver(e, key) {
    const S = this.s, u = this.users[e.user];
    if (u.muted) return;
    const dup = this.delivered.has(key);
    if (dup) { S.dup++; if (S.dup === 1) this.say('Aynı bildirim aynı cihaza ikinci kez ulaştı: duplikasyon!'); } else { this.delivered.add(key); if (!e.spam && !e.viol) S.deliv++; }
    if (e.spam) S.spamSent++;
    if (e.viol) { S.optViol++; if (S.optViol === 1) this.say('Opt-out olmuş bir kullanıcıya bildirim gitti! Ayarlar göndermeden önce kontrol edilmeli.'); }
    if (dup || u.lastPat !== e.id) { u.lastPat = e.id; u.pat--; } // aynı bildirimin diğer cihazları sabrı tekrar düşürmez
    if (u.pat <= 0 && !u.muted) { u.muted = true; S.muted++; this.say(`Kullanıcı #${u.i} bildirim yağmurundan bıktı ve TÜM bildirimleri kapattı.`); }
    if (this.r() < P_CLICK) S.click++;
    if (this.r() < P_UNSUB) { S.unsub++; u.opt[e.chan] = false; }
  }
  replayAlerts() { const n = this.alerts.length; this.alerts.forEach(e => { e.att = 0; e.nb = this.t + 1; e.replay = true; this.wait.push(e); }); this.alerts = []; this.say(`Geliştirici müdahalesi: log’daki ${n} bildirim yeniden kuyruğa alındı.`); return n; }
  setPerChannel(on) { // kuyruk düzeni değişirse bekleyen olayları taşı
    const all = [...QUEUES, 'shared'].flatMap(k => this.q[k].splice(0));
    this.cfg.perChannel = on; all.forEach(e => this.q[this.qOf(e.ch)].push(e));
  }
  // ---- değerlendirme ----
  inFlight() { return QUEUES.reduce((a, k) => a + this.q[k].length, 0) + this.q.shared.length + this.wait.length + this.backlog.filter(x => !x.spam).length; }
  delivRate() { const s = this.s; return s.should ? s.deliv / s.should : 1; }
  dupRate() { const s = this.s; return s.deliv + s.dup ? s.dup / (s.deliv + s.dup) : 0; }
  maxRed() { return Math.max(...Object.values(this.red)); }
  conds() { return [this.s.lost === 0, this.delivRate() >= DELIV_MIN, this.dupRate() < DUP_MAX, this.s.optViol === 0, this.s.muted < MUTE_MAX, this.maxRed() <= RED_MAX]; }
  done() { return this.t >= DAY + DRAIN || (this.t >= DAY && this.inFlight() === 0); }
}

// =====================================================================
export default function mount(host, api) {
  const hud = el('div', { class: 'simhud' });
  const condBox = el('div', { class: 'simhud' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Bildirim sistemi: servisler, bildirim sunucuları, kuyruklar, worker’lar ve sağlayıcılar; altta kuyruk izleme grafiği' });
  const evBox = el('div', { class: 'goal', 'aria-live': 'polite', style: { marginTop: '10px' } });
  const ctl = el('div', { class: 'simctl' });
  const result = el('div', { 'aria-live': 'polite' });
  const set = el('div', { class: 'sliders' });
  const tg = el('div', { class: 'sliders' });
  const log = el('div', { class: 'log' });
  host.append(hud, condBox, cv, evBox, ctl, result, el('h3', { text: 'Mimari ve ayarlar', style: { marginTop: '14px' } }), el('p', { class: 'muted', style: { fontSize: '14px' }, text: 'Hepsini gün içinde de değiştirebilirsin. Olaylar zaman çizelgesinde önceden görünür.' }), set, tg, log);

  let cfg = DEFAULTS(), E = null, running = false, speed = 2, acc = 0, ended = false, logLen = 0;
  const lines = [];
  const say = m => { lines.push(m); if (lines.length > 80) lines.shift(); log.textContent = lines.slice(-10).join('\n'); log.scrollTop = 1e9; };

  const sliders = [
    ['servers', 'Bildirim sunucusu', 1, 10, () => cfg.servers, v => cfg.servers = v],
    ...QUEUES.map(k => [k, `Worker · ${QNAME[k]}`, 1, 20, () => cfg.workers[k], v => cfg.workers[k] = v]),
    ['rl', 'Rate limit (kullanıcı başına / 60 tick)', 1, 10, () => cfg.rateLimit, v => cfg.rateLimit = v, () => !cfg.ratelimit],
    ['mr', 'Maksimum retry', 1, 6, () => cfg.maxRetry, v => cfg.maxRetry = v, () => !cfg.retry],
  ].map(([k, name, mn, mx, get, put, dis]) => {
    const b = el('b'); const inp = el('input', { type: 'range', min: mn, max: mx, step: 1, 'aria-label': name, oninput: () => { put(+inp.value); sync(); } });
    const lab = el('label', {}, el('span', {}, name + ' ', b), inp);
    lab._sync = () => { inp.value = get(); b.textContent = k === 'servers' && E && cfg.autoscale ? `${get()} (şu an ${E.servers})` : get(); inp.disabled = !!(dis && dis()); lab.style.opacity = inp.disabled ? .55 : 1; };
    set.append(lab); return lab;
  });
  const toggles = [
    ['perChannel', 'Kanal başına ayrı kuyruk'], ['autoscale', 'Sunucularda otomatik yatay ölçekleme'], ['cache', 'Cache (user, device, şablon)'],
    ['auth', 'Authentication (appKey / appSecret)'], ['optin', 'Göndermeden önce opt-in kontrolü'], ['ratelimit', 'Rate limiting (frequency capping)'],
    ['dedupe', 'Dedupe (event ID)'], ['log', 'Notification log (kalıcılık)'], ['retry', 'Retry mekanizması'], ['template', 'Notification template'], ['jpush', 'Çin için Jpush / PushY tak'],
  ].map(([k, name]) => {
    const inp = el('input', { type: 'checkbox', onchange: () => { if (E && k === 'perChannel') E.setPerChannel(inp.checked); else cfg[k] = inp.checked; say(`${name}: ${inp.checked ? 'açık' : 'kapalı'}`); sync(); } });
    const lab = el('label', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, inp, el('span', { text: name }));
    lab._sync = () => { inp.checked = !!cfg[k]; };
    tg.append(lab); return lab;
  });
  function sync() { sliders.forEach(s => s._sync()); toggles.forEach(t => t._sync()); drawHud(); }

  const startBtn = el('button', { class: 'primary', onclick: () => toggleRun() });
  const speedBtn = el('button', { text: 'Hız ×1', onclick: () => { speed = speed === 2 ? 4 : speed === 4 ? 8 : 2; speedBtn.textContent = 'Hız ×' + speed / 2; } });
  const replayBtn = el('button', { text: 'Alarmları yeniden kuyruğa al', onclick: () => { if (E) { E.replayAlerts(); drawHud(); } } });
  ctl.append(startBtn, speedBtn, replayBtn, el('button', { class: 'ghost', text: '↺ Baştan', onclick: () => reset() }));
  function syncStart() { startBtn.textContent = !E ? '▶ Günü başlat' : ended ? '▶ Yeni gün' : running ? '❚❚ Duraklat' : '▶ Devam'; }
  let runs = 0;
  function toggleRun() { if (ended) { reset(); return; } if (!E) { E = new Engine(cfg, 10 + runs++); logLen = 0; } running = !running; syncStart(); }
  function reset() { E = null; running = false; ended = false; result.innerHTML = ''; lines.length = 0; say('Yeni gün: mimariyi kur, sonra başlat. Varsayılan kurulum, bölümün “ilk tasarımı” kadar naif!'); sync(); syncStart(); drawEv(); }

  const stat = (l, v, cls = '') => el('div', { class: 'stat ' + cls }, el('small', { text: l }), el('b', { text: v }));
  function drawHud() {
    hud.innerHTML = ''; condBox.innerHTML = '';
    const s = E ? E.s : null;
    hud.append(stat('Tick', `${E ? Math.min(E.t, DAY) : 0}/${DAY}${E && E.t > DAY ? ' +' + (E.t - DAY) : ''}`), stat('Teslim edilen', String(s ? s.deliv : 0)),
      stat('Kuyrukta', String(E ? E.inFlight() : 0)), stat('Alarm', String(E ? E.alerts.length : 0), E && E.alerts.length ? 'bad' : ''),
      stat('Analytics', s ? `${s.click} tık · ${s.unsub} çıkış` : '–'));
    const c6 = E ? E.conds() : Array(6).fill(null);
    const cc = (ok, txt) => el('div', { class: 'stat ' + (!E ? '' : ok ? 'good' : 'bad') }, el('small', { text: txt }), el('b', { text: !E ? '…' : ok ? '✓' : '✗' }));
    condBox.append(cc(c6[0], `Kayıp ${s ? s.lost : 0}`), cc(c6[1], `Teslim %${E ? (E.delivRate() * 100).toFixed(1) : '–'}`), cc(c6[2], `Duplikasyon %${E ? (E.dupRate() * 100).toFixed(2) : '–'}`),
      cc(c6[3], `Opt-out ihlali ${s ? s.optViol : 0}`), cc(c6[4], `Bildirimi kapatan ${s ? s.muted : 0}/${MUTE_MAX}`), cc(c6[5], `Max kırmızı süre ${E ? E.maxRed() : 0}/${RED_MAX}`));
    replayBtn.disabled = !E || !E.alerts.length;
    if (cfg.autoscale) sliders[0]._sync();
  }
  function drawEv() {
    const t = E ? E.t : 0;
    const cur = EVENTS.filter(e => t >= e.at && t < e.at + Math.min(e.len, 30));
    const next = EVENTS.find(e => e.at > t);
    evBox.innerHTML = '';
    if (cur.length) cur.forEach((c, i) => evBox.append(el('b', { text: `${i ? ' + ' : 'Şu an: '}${c.name}. ` }), el('span', { text: c.d })));
    else if (next) evBox.append(el('b', { text: `Sıradaki olay (t${next.at}): ${next.name}. ` }), el('span', { text: next.d }));
    else evBox.append(el('b', { text: t >= DAY ? 'Gün bitti: kuyruklar boşalıyor…' : 'Sakin saatler. Kuyrukları izle.' }));
  }
  function finish() {
    ended = true; running = false; syncStart();
    const c = E.conds(), ok = c.filter(Boolean).length;
    const stars = c.every(Boolean) ? 3 : c[0] && c[1] && ok >= 4 ? 2 : c[0] && c[1] && ok >= 3 ? 1 : 0;
    const names = ['kayıp = 0', 'teslim ≥ %95', 'duplikasyon < %1', 'opt-out ihlali = 0', 'bildirimi kapatan < 5', 'kırmızı kuyruk ≤ 20 tick'];
    const miss = c.map((x, i) => x ? null : names[i]).filter(Boolean);
    result.innerHTML = '';
    result.append(el('div', { class: stars >= 2 ? 'winbanner' : 'goal' }, el('b', { text: `Gün bitti: ${ok}/6 koşul · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` }), el('br'),
      el('span', { text: miss.length ? `Kaçan koşullar: ${miss.join(', ')}.` : 'Kusursuz gün: kayıpsız, kopyasız, saygılı ve izlenen bir bildirim sistemi!' })));
    const HINTS = ['Kayıp: notification log + retry aç; sunucu backlog’u taşıyorsa sunucu ekle ya da otomatik ölçeklemeyi aç.',
      'Teslim düşük: Çin için Jpush/PushY tak, kuyruk başına worker ekle, rate limit ile kullanıcıların bildirimleri kapatmasını önle.',
      'Duplikasyon: event ID ile dedupe aç.', 'Opt-out ihlali: göndermeden önce opt-in kontrolünü aç.',
      'Bildirimi kapatanlar: rate limiting (frequency capping) aç.', 'Kırmızı kuyruk: kanal başına ayrı kuyruk kullan, uzayan kanala worker ekle.'];
    const tips = c.map((x, i) => x ? null : HINTS[i]).filter(Boolean);
    if (tips.length) { result.append(el('ul', { style: { margin: '8px 0 0', paddingLeft: '20px' } }, ...tips.map(t => el('li', { text: t })))); }
    const s = E.s;
    say(`SONUÇ: teslim ${s.deliv}/${s.should}, kayıp ${s.lost}, duplikasyon ${s.dup} (dedupe ${s.dupBlocked} kopyayı yakaladı), spam engellendi ${s.spamBlocked}, opt-out filtresi ${s.optBlocked}, frekans sınırı ${s.capped}, retry ${s.retries}, alarm ${s.alertsTotal}.`);
    if (stars >= 2) api.win(`Bildirim gününü ${ok}/6 koşulla kapattın: ${stars} yıldız!`);
  }

  // ---- çizim ----
  let ctx, W, H, narrow = false;
  const resize = () => { const w = cv.clientWidth || host.clientWidth || 600; narrow = w < 560; ({ ctx, w: W, h: H } = fitCanvas(cv, narrow ? 1.25 : .56, narrow ? 560 : 540)); };
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();
  const font = (px, w = 600) => `${w} ${px}px Rubik, sans-serif`;
  const QC = { ios: C.blue, android: C.good, sms: C.gold, email: C.violet, shared: C.coral };
  function box(x, y, w, h, stroke, fill = '#0d3b41') { ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke(); }
  function label(t, x, y, px, col = C.sand, al = 'center', wgt = 600) { ctx.font = font(px, wgt); ctx.fillStyle = col; ctx.textAlign = al; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y); }
  let parts = [];
  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    const c = cfg, fs = narrow ? 9 : 12, top = 26;
    // zaman çizelgesi
    const tx0 = 8, tx1 = W - 8, tw = tx1 - tx0, t = E ? E.t : 0;
    ctx.fillStyle = '#ffffff10'; ctx.fillRect(tx0, 8, tw, 8);
    EVENTS.forEach(e => { const x = tx0 + tw * e.at / DAY, w = tw * Math.min(e.len, DAY - e.at) / DAY; ctx.fillStyle = e.k === 'cn' ? '#b48cff44' : '#ff5d7366'; ctx.fillRect(x, 8, Math.max(3, w), 8); });
    ctx.fillStyle = C.gold; ctx.fillRect(tx0 + tw * Math.min(t, DAY) / DAY - 1, 4, 3, 16);
    // sütunlar: Servisler | Sunucular | Kuyruklar | Worker | Sağlayıcı
    const chartH = narrow ? H * .26 : H * .3, gy0 = top + 4, gy1 = H - chartH - 14, gh = gy1 - gy0;
    const X = [.07, .26, .5, .7, .9].map(f => f * W), bw = Math.min(W * .16, 150);
    // servisler
    box(X[0] - bw * .45, gy0 + gh * .3, bw * .9, gh * .4, C.line); label('Service', X[0], gy0 + gh * .45, fs); label('1…N', X[0], gy0 + gh * .55, fs, C.muted, 'center', 400);
    if (E && E.active('spam')) label(c.auth ? 'spam engellendi' : 'SPAM!', X[0], gy0 + gh * .78, fs, c.auth ? C.good : C.bad, 'center', 700);
    // sunucular
    const ns = E ? E.servers : c.servers, sh = Math.min(26, (gh - 30) / Math.max(ns, 1) - 4);
    label(narrow ? 'Sunucu' : 'Bildirim sunucuları', X[1], gy0 + 6, fs, C.muted);
    for (let i = 0; i < ns; i++) {
      const y = gy0 + 18 + i * (sh + 4); const load = E ? Math.min(1, E.cpu) : 0;
      box(X[1] - bw / 2, y, bw, sh, load > .8 ? C.bad : C.blue);
      ctx.fillStyle = load > .8 ? C.bad + '66' : C.blue + '44'; ctx.fillRect(X[1] - bw / 2 + 2, y + 2, (bw - 4) * load, sh - 4);
    }
    const tags = [c.auth && 'auth', c.ratelimit && 'rate limit', c.optin && 'opt-in', c.cache && 'cache'].filter(Boolean).join(' · ');
    if (!narrow && tags) label(tags, X[1], Math.min(gy1 - 6, gy0 + 22 + ns * (sh + 4)), 10, C.muted, 'center', 400);
    if (E) label(`backlog ${E.backlog.length}`, X[1], gy1 - (narrow ? 6 : 20), fs - 1, E.backlog.length > 300 ? C.bad : C.muted, 'center', 400);
    // kuyruklar
    const qs = c.perChannel ? QUEUES : ['shared'];
    const qh = Math.min(48, (gh - 24) / qs.length - 6);
    const qpos = {};
    qs.forEach((k, i) => {
      const y = gy0 + 14 + i * (qh + 6) + (c.perChannel ? 0 : gh * .3), len = E ? E.qlen(k) : 0, red = len > RED;
      box(X[2] - bw / 2, y, bw, qh, red ? C.bad : QC[k], red ? '#3a1219' : '#0d3b41');
      ctx.fillStyle = (red ? C.bad : QC[k]) + '55'; ctx.fillRect(X[2] - bw / 2 + 2, y + 2, (bw - 4) * Math.min(1, len / (RED * 1.5)), qh - 4);
      ctx.strokeStyle = C.bad; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X[2] - bw / 2 + 2 + (bw - 4) / 1.5, y + 2); ctx.lineTo(X[2] - bw / 2 + 2 + (bw - 4) / 1.5, y + qh - 2); ctx.stroke(); ctx.setLineDash([]);
      label(QNAME[k], X[2], y + qh * .35, fs); label(String(len), X[2], y + qh * .72, fs, red ? C.bad : C.gold, 'center', 400);
      qpos[k] = y + qh / 2;
      // worker'lar
      const nW = c.perChannel ? c.workers[k] : QUEUES.reduce((a, q) => a + c.workers[q], 0);
      const dot = narrow ? 4 : 6, per = Math.max(1, Math.floor((bw * .8) / (dot + 2)));
      for (let w = 0; w < nW; w++) { ctx.fillStyle = QC[k]; ctx.fillRect(X[3] - bw * .4 + (w % per) * (dot + 2), y + 4 + Math.floor(w / per) * (dot + 2), dot, dot); }
    });
    label('Worker’lar', X[3], gy0 + 6, fs, C.muted);
    // sağlayıcılar
    const prov = [['ios', 'APNs'], ['android', c.jpush ? 'FCM + Jpush' : 'FCM'], ['sms', 'SMS servisi'], ['email', 'E-posta servisi']];
    const ph = Math.min(40, (gh - 24) / 4 - 6);
    prov.forEach(([k, n], i) => {
      const y = gy0 + 14 + i * (ph + 6); const down = E && ((k === 'sms' && E.active('sms')) || (k === 'android' && E.t >= 70 && !c.jpush));
      box(X[4] - bw * .45, y, bw * .9, ph, down ? C.bad : QC[k], down ? '#3a1219' : '#0d3b41');
      label(narrow && n.length > 9 ? n.split(' ')[0] : n, X[4], y + ph * .4, fs);
      if (down) label(k === 'sms' ? 'KESİNTİ' : 'Çin: ✗', X[4], y + ph * .78, fs - 1, C.bad, 'center', 700);
      else if (E && E.flash[k]) label('hata', X[4], y + ph * .78, fs - 1, C.coral, 'center', 400);
    });
    // akış parçacıkları
    if (E && running && !api.reduced()) {
      for (const k of QUEUES) { const n = Math.min(3, Math.ceil((E.sendsThisTick[k] || 0) / 8)); for (let i = 0; i < n; i++) if (Math.random() < dt * 6) parts.push({ k, p: 0, y0: qpos[c.perChannel ? k : 'shared'], y1: gy0 + 14 + QUEUES.indexOf(k) * (ph + 6) + ph / 2 }); }
      if (Math.random() < dt * 8) QUEUES.forEach(k => parts.push({ k, p: -1, y0: gy0 + gh * .5, y1: qpos[c.perChannel ? k : 'shared'] }));
    }
    parts = parts.filter(p => (p.p += dt * 1.4) < 1);
    parts.forEach(p => {
      const a = p.p < 0 ? (p.p + 1) : p.p; const xa = p.p < 0 ? X[0] + bw * .45 : X[2] + bw / 2, xb = p.p < 0 ? X[2] - bw / 2 : X[4] - bw * .45;
      ctx.fillStyle = QC[p.k]; ctx.beginPath(); ctx.arc(xa + (xb - xa) * a, p.y0 + (p.y1 - p.y0) * a, 3, 0, 7); ctx.fill();
    });
    // izleme grafiği
    const cy0 = H - chartH - 4, cy1 = H - 6, cx0 = 34, cx1 = W - 8;
    box(4, cy0, W - 8, chartH, C.line, '#06222a');
    label('Kuyrukta bekleyen bildirim (son 90 tick)', 12, cy0 + 12, fs, C.muted, 'left', 400);
    const hist = E ? E.hist : [], ymax = Math.max(RED * 1.4, ...hist.map(h => Math.max(...Object.values(h))));
    const yOf = v => cy1 - 6 - (cy1 - cy0 - 28) * v / ymax;
    ctx.strokeStyle = C.bad; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(cx0, yOf(RED)); ctx.lineTo(cx1, yOf(RED)); ctx.stroke(); ctx.setLineDash([]);
    label(String(RED), cx0 - 4, yOf(RED), 10, C.bad, 'right', 400);
    for (const k of [...QUEUES, 'shared']) {
      if (!hist.some(h => h[k] > 0)) continue;
      ctx.strokeStyle = QC[k]; ctx.lineWidth = 2; ctx.beginPath();
      hist.forEach((h, i) => { const x = cx0 + (cx1 - cx0) * i / 89; i ? ctx.lineTo(x, yOf(h[k])) : ctx.moveTo(x, yOf(h[k])); }); ctx.stroke();
    }
    ctx.lineWidth = 1;
  }

  let raf = 0, last = performance.now(), hudAcc = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.2, (now - last) / 1000); last = now;
    if (E && running && !ended) {
      acc += dt * speed; let n = 0;
      while (acc >= 1 && n++ < 8) { acc -= 1; try { E.tick(); } catch (e) { console.error(e); running = false; } if (E.done()) { finish(); break; } }
      if (E.ev.length > logLen) { E.ev.slice(logLen).forEach(say); logLen = E.ev.length; }
    }
    hudAcc += dt; if (hudAcc > .25) { hudAcc = 0; drawHud(); drawEv(); }
    try { draw(dt); } catch (e) { console.error(e); cancelAnimationFrame(raf); }
  }
  reset();
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
