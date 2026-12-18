// Seviye 9 görevi: Örümcek Filosu. 300 tick boyunca nazik, hızlı ve tuzaksız bir crawler işlet.
// Motor (Engine) DOM'dan bağımsızdır; mount() onu çizer ve kontrol eder.
import { el, fitCanvas, C } from '../ui.js';

export const TOTAL = 300, GOAL_PAGES = 1500, MAX_VIOL = 3, DUP_MAX = 0.02, GOLD_MIN = 0.8, GOLD_T = 100, TRAP_MAX = 50;
const DNS_BUDGET = 400;       // senkron DNS: bir sunucu bir tick'te en fazla bu kadar ms DNS beklemesi tolere eder
const POLITE_GAP = 2;         // host'lar iki istek arasında en az 2 tick bekleyen crawler'ı "nazik" sayar
const ROBOTS_TTL = 100, DNS_CRON = 60, CHECKPOINT = 20, CRASH_T = 150, CRASH_LEN = 50, FRESH_T = 210;
const BQ_CAP = 3;           // back queue uzunluk sınırı (front'taki öncelik sırası korunsun)
const WEIGHTS = [[0, 0, 1], [1, 1, 1], [3, 2, 1], [6, 3, 1], [12, 4, 1]]; // 0: tek kuyruk (öncelik yok)
const MULT = [3, 2, 1];
const TRAP = 22;
const CLS = ['altın', 'gümüş', 'bronz'];

// 40 host: ilk 6'sı tohum adayı.
export const HOSTS = [
  { n: 'haber-merkezi', seed: 'Ulusal haber portalı', tag: 'locality · çok dış link (hub)', pages: 320, cross: .5 },
  { n: 'spor-dunyasi', seed: 'Spor portalı', tag: 'topic: spor', pages: 240 },
  { n: 'kampus', seed: 'Üniversite sitesi', tag: 'topic: eğitim · robots: /ozel/', pages: 200, robots: '/ozel/' },
  { n: 'carsi', seed: 'Alışveriş sitesi', tag: 'topic: alışveriş · robots: /sepet/', pages: 380, robots: '/sepet/' },
  { n: 'gunluk-ada', seed: 'Kişisel blog', tag: 'neredeyse hiç dış link yok', pages: 20, cross: .03 },
  { n: 'eski-arsiv', seed: 'Eski arşiv', tag: 'yıllardır güncellenmemiş', pages: 120, dead: true },
  { n: 'kum' }, { n: 'dalga' }, { n: 'ruzgar' }, { n: 'tas' }, { n: 'mercan' }, { n: 'liman' }, { n: 'fener' }, { n: 'yelken' },
  { n: 'marti' }, { n: 'lodos' }, { n: 'poyraz' }, { n: 'kayalik' }, { n: 'koy' }, { n: 'gemi' }, { n: 'capa' }, { n: 'iskele' },
  { n: 'sonsuz-labirent', trap: true, pages: 1 }, { n: 'kayip-sunucu', dead: true }, { n: 'kaplumbaga', slow: true }, { n: 'yavas-tren', slow: true },
  { n: 'sisli-vadi', slow: true }, { n: 'banka', robots: '/hesap/' }, { n: 'ayna', mirror: 0 }, { n: 'pazar-yeri' }, { n: 'tarif-defteri' }, { n: 'gezgin' },
  { n: 'kitaplik' }, { n: 'muzik-kutusu' }, { n: 'hava-durumu' }, { n: 'oyun-alani' }, { n: 'saglik-rehberi' }, { n: 'film-arsivi' }, { n: 'bilim-kosesi' }, { n: 'yerel-gazete' },
];

// Deterministik hash -> [0,1)
function H(a, b = 0, c = 0, d = 0) {
  let x = Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663) ^ Math.imul(c + 13, 83492791) ^ Math.imul(d + 3, 2654435761);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const DEFAULTS = () => ({
  seeds: [], mode: 'bfs', servers: 1, threads: 8, delay: 2, timeout: 3, maxLen: 120, weights: 2,
  dnsCache: false, robots: false, contentSeen: false, urlSeen: true, parser: false, ring: false, checkpoint: false, recrawl: false, png: false, monitor: false,
});

export class Engine {
  constructor(cfg, seed = 9) {
    this.cfg = cfg; this.rand = rng(seed); this.t = 0; this.ev = [];
    this.hosts = HOSTS.map((h, i) => ({
      i, n: h.n, pages: h.pages || Math.round(30 + H(i, 99) * 330), cross: h.cross ?? .2, dead: !!h.dead, slow: !!h.slow, trap: !!h.trap,
      robots: h.robots || null, mirror: h.mirror ?? null, lastFetch: -99, viol: 0, stress: 0, found: 0, fetched: 0, black: false, robotsAt: null, flash: 0,
    }));
    this.s = { pages: 0, score: 0, dupStored: 0, dupDropped: 0, broken: 0, junk: 0, trap: 0, links: 0, filtered: 0, lenCut: 0, seenSkip: 0, timeouts: 0,
      illegal: 0, disallowSkip: 0, dnsMs: 0, blocked: 0, fetches: 0, lost: 0, fresh: 0, stale: 0, png: 0, infringe: 0, goldDone: 0, goldPend: 0, goldAt100: null, stall: 0, pause: 0 };
    this.urlSeen = new Set(); this.contentSeen = new Set(); this.trueContent = new Set(); this.dns = new Set(); this.goldFetched = [];
    this.G = []; this.Ghead = 0; // BFS/DFS tek kuyruk/yığın
    this.servers = []; for (let k = 0; k < cfg.servers; k++) this.servers.push({ id: k, up: true, F: [[], [], []], map: new Map(), workers: [], dnsUsed: 0 });
    this.buildWorkers();
    this.lastCk = 0; this.crashed = null; this.lines = []; this.bubbles = [];
    for (const si of cfg.seeds) { const u = this.page(si, 0); this.markSeen(u); this.enqueue(u); this.hosts[si].found++; }
    this.say(`Tohum URL'ler Frontier'a eklendi: ${cfg.seeds.map(i => this.hosts[i].n + '.ornek').join(', ')}`);
  }
  say(m) { this.ev.push(`[t${String(this.t).padStart(3, '0')}] ${m}`); }
  buildWorkers() {
    for (const s of this.servers) {
      while (s.workers.length < this.cfg.threads) s.workers.push({ s: s.id, q: [], host: null, busy: 0, url: null, to: false, st: 'idle' });
      while (s.workers.length > this.cfg.threads) { const w = s.workers.pop(); this.returnWorker(s, w); }
    }
  }
  returnWorker(s, w) { if (w.url) { this.enqueue(w.url); w.url = null; } w.q.forEach(u => this.enqueue(u)); w.q = []; if (w.host != null) s.map.delete(w.host); w.host = null; }
  allWorkers() { return this.servers.flatMap(s => s.workers); }

  // ---- sayfa modeli ----
  page(h, i, d = -1, p = 0) {
    const H0 = this.hosts[h];
    if (H0.trap) { const dd = Math.max(0, d); return { h, i: -1, d: dd, p, cls: 1, len: 30 + 8 * dd, key: `${h}/t${dd}.${p}` }; }
    const cls = i < 3 ? 0 : (r => r < .07 ? 0 : r < .37 ? 1 : 2)(H(h, i, 5));
    const len = 26 + Math.floor(H(h, i, 6) * 85);
    return { h, i, cls, len, key: h + '/' + i };
  }
  url(u) {
    const H0 = this.hosts[u.h];
    if (H0.trap) { let s = ''; for (let k = 0; k < u.d; k++) s += (u.p >> k & 1) ? '/bar' : '/foo'; return `${H0.n}.ornek${s || '/'}`; }
    return `${H0.n}.ornek${this.disallowed(u) ? H0.robots : '/'}${u.i ? 's' + u.i : ''}`;
  }
  disallowed(u) { const H0 = this.hosts[u.h]; return !!H0.robots && u.i > 0 && H(u.h, u.i, 8) < .25; }
  broken(u) { return u.i > 0 && H(u.h, u.i, 9) < .05; }
  content(u) {
    const H0 = this.hosts[u.h];
    if (H0.mirror != null) return `${H0.mirror}:${u.i % this.hosts[H0.mirror].pages}`; // ayna site: başka host'un içeriği
    if (u.i >= 5 && H(u.h, u.i, 10) < .29) return `${u.h}:${u.i % 5}`;                // aynı içeriğin farklı URL'leri
    return `${u.h}:${u.i}`;
  }
  links(u) {
    const H0 = this.hosts[u.h], out = [];
    if (H0.trap) { out.push(this.page(u.h, -1, u.d + 1, u.p), this.page(u.h, -1, u.d + 1, u.p | (1 << u.d))); const o = Math.floor(H(u.h, u.d, u.p, 1) * 40); if (o !== u.h) out.push(this.page(o, Math.floor(H(o, u.d, 2) ** 3 * this.hosts[o].pages))); return out; }
    const n = 3 + Math.floor(H(u.h, u.i, 11) * 13);
    for (let j = 0; j < n; j++) {
      const r = H(u.h, u.i, j, 12);
      if (r < .1) { out.push({ bad: true, ext: H(u.h, u.i, j, 13) < .4 ? '.png' : '.pdf' }); continue; } // görsel/PDF/hatalı link: filtre eler
      if (H(u.h, u.i, j, 14) < H0.cross) { let o = H(u.h, u.i, j, 18) < .05 ? TRAP : Math.floor(H(u.h, u.i, j, 15) * 40); if (o === u.h) o = (o + 1) % 40; const T = this.hosts[o]; out.push(T.trap ? this.page(o, -1, 0, 0) : this.page(o, Math.floor(H(u.h, u.i, j, 16) ** 3 * T.pages))); }
      else out.push(this.page(u.h, Math.floor(H(u.h, u.i, j, 17) ** 1.5 * H0.pages)));
    }
    return out;
  }

  // ---- frontier ----
  serverOf(h) {
    const up = this.servers.filter(s => s.up); if (!up.length) return this.servers[0];
    if (this.cfg.ring) { // consistent hashing: her sunucu için 3 sanal düğüm
      const p = H(h, 77); let best = null, bd = 9;
      for (const s of up) for (let v = 0; v < 3; v++) { const q = H(s.id, v, 55); const dd = (q - p + 1) % 1; if (dd < bd) { bd = dd; best = s; } }
      return best;
    }
    return up[Math.floor(H(h, 77) * 1e6) % up.length]; // hash(host) % N
  }
  enqueue(u) {
    if (u.cls === 0) this.s.goldPend++;
    if (this.cfg.mode === 'smart') this.serverOf(u.h).F[this.cfg.weights === 0 ? 2 : u.cls].push(u);
    else this.G.push(u);
  }
  pending() {
    let n = this.G.length - this.Ghead;
    for (const s of this.servers) { n += s.F[0].length + s.F[1].length + s.F[2].length; for (const w of s.workers) n += w.q.length; }
    return n;
  }
  frontLens() { const f = [0, 0, 0]; for (const s of this.servers) for (let k = 0; k < 3; k++) f[k] += s.F[k].length; return f; }
  drain() { // tüm bekleyen URL'leri topla (mod değişimi / yeniden dağıtım)
    const all = this.G.slice(this.Ghead); this.G = []; this.Ghead = 0;
    for (const s of this.servers) { for (const w of s.workers) { all.push(...w.q); w.q = []; w.host = null; } s.map.clear(); for (const F of s.F) { all.push(...F); F.length = 0; } }
    for (const u of all) if (u.cls === 0) this.s.goldPend--;
    return all;
  }
  setMode(m) { if (m === this.cfg.mode) return; const all = this.drain(); this.cfg.mode = m; all.forEach(u => this.enqueue(u)); }
  nextGlobal() {
    if (this.cfg.mode === 'dfs') return this.G.length > this.Ghead ? this.G.pop() : null;
    if (this.Ghead >= this.G.length) return null;
    return this.G[this.Ghead++];
  }
  frontSelect(s) { // yüksek önceliğe eğilimli rastgele seçim
    const w = WEIGHTS[this.cfg.weights]; let tot = 0; for (let k = 0; k < 3; k++) if (s.F[k].length) tot += w[k];
    if (!tot) return null; let r = this.rand() * tot;
    for (let k = 0; k < 3; k++) if (s.F[k].length) { r -= w[k]; if (r <= 0) return s.F[k].shift(); }
    return s.F[2].shift() || s.F[1].shift() || s.F[0].shift();
  }
  routerPass(s) { // back queue router + mapping table: kısa (sınırlı) back queue'ları front queue'lardan besler
    for (const w of s.workers) if (!w.q.length && !w.busy && w.host != null) { s.map.delete(w.host); w.host = null; }
    const def = [[], [], []]; let free = s.workers.filter(w => w.host == null).length, room = s.workers.reduce((a, w) => a + (w.host != null ? Math.max(0, BQ_CAP - w.q.length) : 0), 0);
    for (let g = 0; g < 250 && (free > 0 || room > 0); g++) {
      const u = this.frontSelect(s); if (!u) break;
      if (this.hosts[u.h].black) { this.drop(u); continue; }
      const own = s.map.get(u.h);
      if (own != null && s.workers[own]) { const q = s.workers[own].q; if (q.length < BQ_CAP) { q.push(u); room--; } else def[u.cls].push(u); continue; }
      const w = s.workers.find(w => w.host == null);
      if (w) { s.map.set(u.h, s.workers.indexOf(w)); w.host = u.h; w.q.push(u); free--; room += BQ_CAP - 1; }
      else def[u.cls].push(u);
    }
    for (let k = 0; k < 3; k++) if (def[k].length) s.F[k] = def[k].concat(s.F[k]);
  }
  drop(u) { if (u.cls === 0) this.s.goldPend--; }
  markSeen(u) { this.urlSeen.add(u.key); }

  // ---- bir tick ----
  tick() {
    const c = this.cfg, S = this.s; this.t++;
    if (this.t % DNS_CRON === 0 && c.dnsCache) this.say('cron job: DNS cache yenilendi (alan adı → IP eşlemeleri tazelendi).');
    if (c.checkpoint && this.t % CHECKPOINT === 0) this.lastCk = this.t;
    this.events();
    this.servers.forEach(s => { s.dnsUsed = 0; });
    if (this.Ghead > 4000) { this.G = this.G.slice(this.Ghead); this.Ghead = 0; }
    if (S.pause > 0) { S.pause--; this.allWorkers().forEach(w => w.st = 'blocked'); this.finishTick(); return; }
    for (const s of this.servers) {
      if (!s.up) { s.workers.forEach(w => w.st = 'down'); continue; }
      if (this.cfg.mode === 'smart') this.routerPass(s);
      for (const w of s.workers) this.work(s, w);
    }
    this.finishTick();
  }
  finishTick() {
    const S = this.s;
    for (const h of this.hosts) { h.stress = Math.max(0, h.stress * .8); if (h.flash > 0) h.flash--; }
    if (this.t === GOLD_T) { S.goldAt100 = S.goldDone + S.goldPend > 0 ? S.goldDone / (S.goldDone + S.goldPend) : 1; this.say(`Tick 100 öncelik ölçümü: altın sayfaların %${Math.round(S.goldAt100 * 100)}'i indirildi.`); }
  }
  work(s, w) {
    const c = this.cfg, S = this.s;
    if (w.busy > 0) { w.busy--; if (w.busy > 0) { w.st = w.to ? 'timeout' : 'fetch'; return; } this.complete(w); }
    for (let guard = 0; guard < 6; guard++) {
      let u;
      if (c.mode === 'smart') {
        if (!w.q.length) { w.st = 'idle'; return; }
        u = w.q[0];
        const h = this.hosts[u.h];
        if (h.black) { w.q.shift(); this.drop(u); continue; }
        if (this.t < h.lastFetch + c.delay) { w.st = 'wait'; return; } // nezaket gecikmesi
      } else {
        u = this.nextGlobal(); if (!u) { w.st = 'idle'; return; }
        if (this.hosts[u.h].black) { this.drop(u); continue; }
      }
      const h = this.hosts[u.h];
      const putBack = () => { if (c.mode === 'smart') return; if (c.mode === 'dfs') this.G.push(u); else this.G[--this.Ghead] = u; };
      // robots.txt: host başına bir kez indirilir, cache'lenir, periyodik yenilenir
      if (c.robots && (h.robotsAt == null || this.t - h.robotsAt > ROBOTS_TTL)) {
        if (!this.dnsOk(s, h)) { w.st = 'blocked'; putBack(); return; }
        this.request(h, w); h.robotsAt = this.t; w.st = 'robots'; w.busy = 1; w.url = null; w.to = false; putBack(); return;
      }
      if (c.mode === 'smart') w.q.shift();
      if (c.robots && this.disallowed(u)) { S.disallowSkip++; this.drop(u); continue; }
      if (!this.dnsOk(s, h)) { w.st = 'blocked'; if (c.mode === 'smart') w.q.unshift(u); else putBack(); return; }
      this.request(h, w);
      w.url = u; w.st = 'fetch';
      if (h.dead) { w.busy = c.timeout; w.to = true; w.st = 'timeout'; }
      else if (h.slow) { w.busy = Math.min(4, c.timeout); w.to = c.timeout < 4; w.st = w.to ? 'timeout' : 'fetch'; }
      else { w.busy = 1; w.to = false; }
      return;
    }
  }
  dnsOk(s, h) {
    if (this.cfg.dnsCache && this.dns.has(h.i)) return true;
    const ms = 10 + Math.floor(this.rand() * 191);
    if (s.dnsUsed + ms > DNS_BUDGET) { this.s.blocked++; return false; }
    s.dnsUsed += ms; this.s.dnsMs += ms; if (this.cfg.dnsCache) this.dns.add(h.i); return true;
  }
  request(h, w) {
    const gap = this.t - h.lastFetch;
    if (gap < POLITE_GAP) { h.viol++; h.flash = 6; this.bubbles.push({ h: h.i, txt: 'impolite!', t: this.t }); if (h.viol === MAX_VIOL + 1) this.say(`${h.n}.ornek isteklerle boğuldu: nezaket ihlali ${h.viol}. Bu site seni DoS saldırganı sanıyor!`); }
    h.lastFetch = this.t; h.stress = Math.min(10, h.stress + 1.5); h.fetched++; this.s.fetches++;
    this.lines.push({ w, h: h.i, t: this.t });
  }
  complete(w) {
    const u = w.url; w.url = null; if (!u) return;
    if (w.to) { this.s.timeouts++; this.drop(u); if (this.s.timeouts === 1) this.say('Short timeout: cevap vermeyen host beklenmedi, worker başka sayfaya geçti.'); return; }
    this.process(u);
  }
  process(u) {
    const c = this.cfg, S = this.s, h = this.hosts[u.h];
    if (u.cls === 0) { S.goldPend--; if (!u.fresh) { S.goldDone++; this.goldFetched.push(u); } }
    if (u.fresh) { S.fresh++; S.score += 3; return; }
    if (h.trap) { S.trap++; if (S.trap === 25) this.say('sonsuz-labirent.ornek alışılmadık sayıda sayfa üretiyor: /foo/bar/foo/bar... Örümcek tuzağı! Max URL uzunluğu ya da kara liste.'); }
    else {
      if (this.disallowed(u)) { S.illegal++; h.viol++; h.flash = 6; this.bubbles.push({ h: h.i, txt: 'Disallow!', t: this.t }); return; }
      if (this.broken(u)) {
        if (c.parser) { S.broken++; return; }
        S.junk++; S.pause = 2; this.say(`Bozuk HTML doğrulanmadan geçti → Link Extractor exception fırlattı, pipeline 2 tick durdu. (${this.url(u)})`); return;
      }
      const cid = this.content(u);
      const dup = this.trueContent.has(cid);
      if (c.contentSeen) { if (this.contentSeen.has(cid)) { S.dupDropped++; return; } this.contentSeen.add(cid); }
      this.trueContent.add(cid);
      if (dup) S.dupStored++; else { S.pages++; S.score += MULT[u.cls]; }
      if (c.monitor && H(u.h, u.i, 31) < .02) { S.infringe++; S.score += 2; }
    }
    // link çıkar → filtre → URL Seen? → frontier
    for (const l of this.links(u)) {
      S.links++;
      if (l.bad) { S.filtered++; if (c.png && l.ext === '.png') { S.png++; S.score += .5; } continue; }
      const T = this.hosts[l.h];
      if (T.black) { S.filtered++; continue; }
      if (l.len > c.maxLen) { S.lenCut++; continue; }
      if (c.urlSeen) { if (this.urlSeen.has(l.key)) { S.seenSkip++; continue; } this.urlSeen.add(l.key); }
      T.found++; this.enqueue(l);
    }
  }
  events() {
    const c = this.cfg;
    if (this.t === CRASH_T) this.crash();
    if (this.crashed && this.t === CRASH_T + CRASH_LEN) this.recover();
    if (this.t === FRESH_T) {
      const pick = this.goldFetched.filter(u => !this.hosts[u.h].dead).slice(0, 30);
      if (c.recrawl) { pick.forEach(u => this.enqueue({ ...u, fresh: true })); this.say(`Freshness dalgası: ${pick.length} önemli sayfa güncellendi. Recrawl açık → öncelikli olarak yeniden taranacaklar.`); }
      else { this.s.stale = pick.length; this.say(`Freshness dalgası: ${pick.length} önemli sayfa güncellendi ama recrawl kapalı → veri setin bayatladı.`); }
    }
  }
  crash() {
    const c = this.cfg, S = this.s;
    const victim = this.servers[this.servers.length > 1 ? 1 : 0];
    // çöken sunucudaki bekleyen URL'ler
    const mine = []; for (const w of victim.workers) { if (w.url) mine.push(w.url); mine.push(...w.q); w.q = []; w.url = null; w.busy = 0; w.host = null; }
    victim.map.clear(); for (const F of victim.F) { mine.push(...F); F.length = 0; }
    if (c.mode !== 'smart') { // tek global kuyruk: çöken sunucunun elindeki işler
      if (this.servers.length === 1 && !c.checkpoint) { const all = this.drain(); const lost = all.length >> 1; all.slice(lost).forEach(u => this.enqueue(u)); mine.push(...all.slice(0, lost)); }
    }
    let keep = [], lost = [];
    if (c.checkpoint) { mine.forEach(u => ((u.t0 ?? 0) > this.lastCk && H(u.h, u.i, 41) < .5 ? lost : keep).push(u)); }
    else lost = mine;
    lost.forEach(u => this.drop(u)); S.lost += lost.length;
    if (this.servers.length === 1) {
      S.pause = 15; keep.forEach(u => { this.drop(u); this.enqueue(u); });
      this.say(`Downloader çöktü! Tek sunucu = tek arıza noktası: tarama 15 tick durdu. ${c.checkpoint ? 'Crawl state kaydından devam edildi' : 'Kayıt yoktu, bekleyen URL\'lerin yarısı kayboldu'} (kayıp: ${lost.length}).`);
      return;
    }
    victim.up = false; this.crashed = victim;
    keep.forEach(u => { this.drop(u); this.enqueue(u); });
    if (c.mode === 'smart' && !c.ring) { // hash % N: N değişince neredeyse tüm host'lar yer değiştirir
      const all = this.drain(); all.forEach(u => this.enqueue(u)); S.pause = 6;
      this.say(`Downloader S${victim.id + 1} çöktü! hash(host) % N kullanıyordun: N değişti, host'ların çoğu başka sunucuya taşındı → tüm back queue'lar yeniden kuruldu, filo 6 tick durdu.`);
    } else this.say(`Downloader S${victim.id + 1} çöktü! ${c.ring ? 'Consistent hashing: yalnızca onun host\'ları saat yönündeki komşuya geçti.' : 'Kuyruk diğer sunucularda devam ediyor.'}`);
    this.say(c.checkpoint ? `Crawl state kaydı sayesinde kuyruğu geri yüklendi (son kayıttan sonra eklenen ${lost.length} URL kayboldu).` : `Crawl state kaydedilmemişti: ${lost.length} bekleyen URL sonsuza dek kayboldu (URL Seen? onları "görüldü" sanıyor).`);
  }
  recover() {
    const v = this.crashed; v.up = true; this.crashed = null;
    if (this.cfg.mode === 'smart') { const all = this.drain(); all.forEach(u => this.enqueue(u)); if (!this.cfg.ring) this.s.pause = Math.max(this.s.pause, 6); }
    this.say(`S${v.id + 1} geri döndü. ${this.cfg.ring ? 'Consistent hashing: sadece kendi aralığındaki host\'lar ona döndü.' : this.cfg.mode === 'smart' ? 'hash % N yine değişti → bir yeniden dağıtım fırtınası daha (6 tick).' : ''}`);
  }
  // ---- değerlendirme ----
  totalViol() { return this.hosts.reduce((a, h) => a + h.viol, 0); }
  score() { const s = this.s; return Math.round(s.score - this.totalViol() * 20 - s.dupStored * 5 - s.trap * 2); }
  maxViol() { return Math.max(0, ...this.hosts.map(h => h.viol)); }
  dupRatio() { const s = this.s; return s.pages + s.dupStored ? s.dupStored / (s.pages + s.dupStored) : 0; }
  goldNow() { const s = this.s; return s.goldAt100 ?? (s.goldDone + s.goldPend ? s.goldDone / (s.goldDone + s.goldPend) : 1); }
  conds() {
    return [this.maxViol() <= MAX_VIOL, this.dupRatio() < DUP_MAX, this.s.goldAt100 == null ? null : this.s.goldAt100 >= GOLD_MIN, this.s.trap <= TRAP_MAX];
  }
}
// enqueue zamanını işaretle (checkpoint kaybı için)
const _enq = Engine.prototype.enqueue;
Engine.prototype.enqueue = function (u) { if (u.t0 == null) u.t0 = this.t; return _enq.call(this, u); };

// =====================================================================
export default function mount(host, api) {
  const hud = el('div', { class: 'simhud' });
  const condBox = el('div', { class: 'simhud' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Crawler pipeline ve web dünyası. Bir host karesine dokunarak onu kara listeye alabilirsin.' });
  const ctl = el('div', { class: 'simctl' });
  const seedBox = el('div');
  const modeBox = el('div', { class: 'simctl' });
  const set = el('div', { class: 'sliders' });
  const tg = el('div', { class: 'sliders' });
  const result = el('div', { 'aria-live': 'polite' });
  const log = el('div', { class: 'log' });
  host.append(hud, condBox, cv, el('p', { class: 'muted', style: { fontSize: '14px', margin: '6px 0 0' }, text: 'İpucu: bir host karesine dokun → kara listeye al (özel URL filtresi). Mor ∞ işaretli host tuzak olabilir.' }), ctl, result, seedBox, modeBox, set, tg, log);

  let cfg = DEFAULTS(), E = null, running = false, speed = 4, acc = 0, ended = false, logLen = 0;
  const lines = [];
  const say = m => { lines.push(m); if (lines.length > 80) lines.shift(); log.textContent = lines.slice(-10).join('\n'); log.scrollTop = 1e9; };

  // ---- tohum seçimi ----
  function drawSeeds() {
    seedBox.innerHTML = '';
    seedBox.append(el('h3', { text: '1) Üç tohum URL seç', style: { marginTop: '14px' } }));
    const g = el('div', { class: 'grid' });
    HOSTS.slice(0, 6).forEach((h, i) => {
      const on = cfg.seeds.includes(i);
      g.append(el('button', { class: 'lvl', style: { minHeight: '84px', borderColor: on ? C.gold : '' }, 'aria-pressed': String(on), disabled: !!E,
        onclick: () => { if (on) cfg.seeds = cfg.seeds.filter(x => x !== i); else if (cfg.seeds.length < 3) cfg.seeds.push(i); else api.toast('En fazla 3 tohum. Önce birini kaldır.'); drawSeeds(); syncStart(); } },
        el('b', { text: (on ? '✓ ' : '') + h.n + '.ornek' }), el('small', { text: h.seed }), el('span', { class: 'n', text: h.tag })));
    });
    seedBox.append(g);
  }
  // ---- mod ----
  function drawMode() {
    modeBox.innerHTML = '';
    modeBox.append(el('b', { text: '2) Gezinme: ' }));
    [['dfs', 'DFS (yığın)'], ['bfs', 'BFS (düz FIFO)'], ['smart', 'Akıllı Frontier']].forEach(([m, n]) => modeBox.append(el('button', { class: cfg.mode === m ? 'primary' : '', 'aria-pressed': String(cfg.mode === m), text: n, style: { minHeight: '44px' },
      onclick: () => { if (E) { E.setMode(m); say(`Mod değişti: ${n}. Bekleyen URL'ler yeni yapıya aktarıldı.`); } cfg.mode = m; drawMode(); syncSet(); } })));
  }
  // ---- ayarlar ----
  const sliders = [
    ['servers', 'Downloader sunucusu', 1, 4, 1, v => v, true],
    ['threads', 'Thread / sunucu', 1, 16, 1, v => v],
    ['delay', 'Politeness delay (tick)', 0, 4, 1, v => v, false, () => cfg.mode !== 'smart'],
    ['timeout', 'Short timeout (tick)', 1, 10, 1, v => v],
    ['maxLen', 'Max URL uzunluğu', 40, 200, 10, v => v + ' kr'],
    ['weights', 'Front queue’lar (f1:f2:f3 ağırlık)', 0, 4, 1, v => v === 0 ? 'tek kuyruk' : WEIGHTS[v].join(':'), false, () => cfg.mode !== 'smart'],
  ].map(([k, name, mn, mx, st, fmt, lock, dis]) => {
    const b = el('b'); const inp = el('input', { type: 'range', min: mn, max: mx, step: st, 'aria-label': name,
      oninput: () => { cfg[k] = +inp.value; if (E && k === 'threads') E.buildWorkers(); syncSet(); } });
    const lab = el('label', {}, el('span', {}, name + ' ', b), inp);
    lab._sync = () => { inp.value = cfg[k]; b.textContent = fmt(cfg[k]); inp.disabled = !!((lock && E) || (dis && dis())); lab.style.opacity = inp.disabled ? .55 : 1; };
    set.append(lab); return lab;
  });
  const toggles = [
    ['dnsCache', 'DNS cache (cron ile yenilenir)'], ['robots', 'robots.txt’e uy (+cache)'], ['contentSeen', 'Content Seen? (hash/checksum)'],
    ['urlSeen', 'URL Seen? (bloom filter)'], ['parser', 'Content Parser doğrulaması'], ['ring', 'Consistent hashing (downloader’lar)'],
    ['checkpoint', 'Crawl state’i 20 tick’te bir kaydet'], ['recrawl', 'Önemli sayfaları recrawl et (freshness)'], ['png', 'Modül tak: PNG Downloader'], ['monitor', 'Modül tak: Web Monitor'],
  ].map(([k, name]) => {
    const inp = el('input', { type: 'checkbox', onchange: () => { cfg[k] = inp.checked; if (E && k === 'ring' && cfg.mode === 'smart') E.drain().forEach(u => E.enqueue(u)); say(`${name}: ${inp.checked ? 'açık' : 'kapalı'}`); syncSet(); } });
    const lab = el('label', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, inp, el('span', { text: name }));
    lab._sync = () => { inp.checked = !!cfg[k]; };
    tg.append(lab); return lab;
  });
  set.before(el('h3', { text: '3) Filoyu ayarla', style: { marginTop: '14px' } }));
  function syncSet() { sliders.forEach(s => s._sync()); toggles.forEach(t => t._sync()); drawHud(); }

  const startBtn = el('button', { class: 'primary', onclick: () => toggleRun() });
  const speedBtn = el('button', { text: 'Hız ×2', onclick: () => { speed = speed === 2 ? 4 : speed === 4 ? 8 : 2; speedBtn.textContent = 'Hız ×' + speed / 2; } });
  ctl.append(startBtn, speedBtn, el('button', { class: 'ghost', text: '↺ Baştan', onclick: () => reset() }));
  function syncStart() { startBtn.textContent = !E ? '▶ Taramayı başlat' : ended ? '▶ Yeni tarama' : running ? '❚❚ Duraklat' : '▶ Devam'; startBtn.disabled = !E && cfg.seeds.length !== 3; }
  function toggleRun() {
    if (ended) { reset(); return; }
    if (!E) { if (cfg.seeds.length !== 3) { api.toast('Önce 3 tohum URL seç.'); return; } E = new Engine(cfg, 9 + runs++); logLen = 0; drawSeeds(); syncSet(); }
    running = !running; syncStart();
  }
  let runs = 0;
  function reset() { E = null; running = false; ended = false; result.innerHTML = ''; lines.length = 0; log.textContent = ''; say('Yeni tarama: tohumları ve ayarları kontrol et, sonra başlat.'); drawSeeds(); drawMode(); syncSet(); syncStart(); }

  const stat = (l, v, cls = '') => el('div', { class: 'stat ' + cls }, el('small', { text: l }), el('b', { text: v }));
  function drawHud() {
    hud.innerHTML = ''; condBox.innerHTML = '';
    const s = E ? E.s : null;
    const pages = s ? s.pages : 0, mv = E ? E.maxViol() : 0, dr = E ? E.dupRatio() : 0, gold = E ? E.goldNow() : 0, trap = s ? s.trap : 0;
    hud.append(stat('Tick', `${E ? E.t : 0}/${TOTAL}`), stat('Benzersiz sayfa', String(pages), pages >= GOAL_PAGES ? 'good' : ''),
      stat('Bekleyen URL', String(E ? E.pending() : 0)), stat('Skor', String(E ? E.score() : 0)));
    const C4 = E ? E.conds() : [null, null, null, null];
    const cc = (ok, txt) => el('div', { class: 'stat ' + (ok === true ? 'good' : ok === false ? 'bad' : '') }, el('small', { text: txt }), el('b', { text: ok === true ? '✓' : ok === false ? '✗' : '…' }));
    condBox.append(
      el('div', { class: 'stat ' + (pages >= GOAL_PAGES ? 'good' : '') }, el('small', { text: `Sayfa ≥ ${GOAL_PAGES}` }), el('b', { text: pages >= GOAL_PAGES ? '✓' : `${Math.round(pages / GOAL_PAGES * 100)}%` })),
      cc(E ? C4[0] : null, `Max nezaket ihlali ${mv}/${MAX_VIOL}`), cc(E ? C4[1] : null, `Kopya oranı %${(dr * 100).toFixed(1)}`),
      cc(E ? C4[2] : null, `Altın @t100 %${Math.round(gold * 100)}`), cc(E ? C4[3] : null, `Tuzak sayfası ${trap}/${TRAP_MAX}`));
  }
  function finish() {
    if (E.ev.length > logLen) { E.ev.slice(logLen).forEach(say); logLen = E.ev.length; }
    ended = true; running = false; syncStart();
    const c = E.conds(), ok = c.filter(x => x === true).length, pages = E.s.pages >= GOAL_PAGES;
    const stars = !pages ? 0 : ok === 4 ? 3 : ok === 3 ? 2 : ok === 2 ? 1 : 0;
    const names = ['nezaket (host başına ≤3 ihlal)', 'kopya oranı < %2', 'altın sayfalar ilk 100 tick’te ≥%80', 'tuzakta ≤50 sayfa'];
    const miss = c.map((x, i) => x ? null : names[i]).filter(Boolean);
    result.innerHTML = '';
    result.append(el('div', { class: stars >= 2 ? 'winbanner' : 'goal' },
      el('b', { text: `Tarama bitti: ${E.s.pages} benzersiz sayfa · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` }), el('br'),
      el('span', { text: (!pages ? `Hedef ${GOAL_PAGES} sayfaya ulaşamadın: daha fazla sunucu/thread, DNS cache, Content Parser doğrulaması ve kısa timeout throughput'u artırır. ` : '') + (miss.length ? `Kaçan koşullar: ${miss.join(', ')}.${c[0] === false && cfg.mode !== 'smart' ? ' Düz BFS/DFS host ayrımı yapmaz: Akıllı Frontier’ın back queue’ları nezaketi sağlar.' : ''}${c[1] === false && !cfg.contentSeen ? ' Content Seen? kapalıydı.' : ''}${c[3] === false ? ' Tuzak host’u kara listeye al ya da max URL uzunluğunu düşür.' : ''}` : (pages ? 'Kusursuz: nazik, öncelikli, kopyasız ve tuzaksız!' : '')) })));
    say(`SONUÇ: ${E.s.pages} sayfa, ${ok}/4 koşul, ${stars} yıldız. Skor ${E.score()}. Kopya atıldı: ${E.s.dupDropped}, bozuk elendi: ${E.s.broken}, timeout: ${E.s.timeouts}, kaybolan URL: ${E.s.lost}, taze: ${E.s.fresh}, PNG: ${E.s.png}, Web Monitor telif uyarısı: ${E.s.infringe}.`);
    if (stars >= 2) api.win(`Örümcek filosu ${E.s.pages} sayfa topladı, ${ok}/4 koşul: ${stars} yıldız!`);
  }

  // ---- çizim ----
  let ctx, W, Hh, narrow = false, tiles = [];
  const resize = () => { const w = cv.clientWidth || host.clientWidth || 600; narrow = w < 560; ({ ctx, w: W, h: Hh } = fitCanvas(cv, narrow ? 1.45 : .5, narrow ? 620 : 520)); };
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();
  cv.addEventListener('click', e => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const t = tiles.find(t => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h); if (!t) return;
    const target = E ? E.hosts[t.i] : null; const nm = HOSTS[t.i].n;
    if (!E) { api.toast('Kara liste tarama sırasında uygulanır. Önce başlat.'); return; }
    target.black = !target.black; say(`${nm}.ornek ${target.black ? 'kara listeye alındı: URL Filter bu host\'u artık eler.' : 'kara listeden çıkarıldı.'}`);
  });
  const font = (px, w = 600) => `${w} ${px}px Rubik, sans-serif`;
  function box(x, y, w, h, stroke, fill = '#0d3b41', r = 8) { ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke(); }
  function draw() {
    ctx.clearRect(0, 0, W, Hh);
    const c = cfg, s = E ? E.s : null;
    // pipeline
    const P = [['Frontier', E ? E.pending() : 0, true], ['İndirici', s ? s.fetches : 0, true], ['Parser', s ? s.broken : 0, c.parser], ['İçerik?', s ? s.dupDropped : 0, c.contentSeen],
      ['Link', s ? s.links : 0, true], ['Filtre', s ? s.filtered + s.lenCut : 0, true], ['URL?', s ? s.seenSkip : 0, c.urlSeen]];
    const gap = narrow ? 4 : 10, bw = (W - 12 - gap * 6) / 7, bh = narrow ? 40 : 48, y0 = 6;
    P.forEach(([n, v, on], i) => {
      const x = 6 + i * (bw + gap);
      box(x, y0, bw, bh, on ? C.teal : C.bad, on ? '#0d3b41' : '#2a1519');
      ctx.fillStyle = on ? C.sand : C.bad; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(narrow ? 10 : 13); ctx.fillText(n, x + bw / 2, y0 + bh * .32);
      ctx.font = font(narrow ? 10 : 13, 400); ctx.fillStyle = on ? C.gold : C.bad; ctx.fillText(on ? fmtN(v) : 'KAPALI', x + bw / 2, y0 + bh * .72);
      if (i < 6) { ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(x + bw, y0 + bh / 2); ctx.lineTo(x + bw + gap, y0 + bh / 2); ctx.stroke(); }
    });
    // dönüş oku
    const yr = y0 + bh + 6; ctx.strokeStyle = C.coral; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(6 + 6.5 * (bw + gap) - gap / 2, y0 + bh); ctx.lineTo(6 + 6.5 * (bw + gap) - gap / 2, yr); ctx.lineTo(6 + bw / 2, yr); ctx.lineTo(6 + bw / 2, y0 + bh); ctx.stroke(); ctx.setLineDash([]);
    // frontier detay satırı
    let y = yr + 8; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.font = font(narrow ? 10 : 12, 400);
    if (c.mode === 'smart') {
      const f = E ? E.frontLens() : [0, 0, 0], mx = Math.max(20, ...f); const cols = [C.gold, '#c9d6d3', '#cd8a5a'];
      const segW = (W - 12) / (narrow ? 3 : 4);
      f.forEach((n, k) => { const x = 6 + k * segW; ctx.fillStyle = C.muted; ctx.fillText(`f${k + 1} ${CLS[k]} ${n}`, x, y); ctx.fillStyle = cols[k]; ctx.fillRect(x, y + 14, Math.max(2, (segW - 14) * n / mx), 5); });
      if (!narrow) { const tot = E ? E.pending() : 0; ctx.fillStyle = C.muted; ctx.fillText(`bellek buffer ${Math.min(200, tot)}/200 · disk ${Math.max(0, tot - 200)}`, 6 + 3 * segW, y); }
    } else { ctx.fillStyle = C.muted; ctx.fillText(c.mode === 'dfs' ? 'Tek yığın (LIFO): en yeni link önce → derine dalar' : 'Tek FIFO kuyruk: öncelik yok, host ayrımı yok', 6, y); }
    y += 26;
    // worker'lar
    const ws = E ? E.allWorkers() : Array.from({ length: c.servers * c.threads }, (_, k) => ({ s: Math.floor(k / c.threads), st: 'idle' }));
    const sz = narrow ? 8 : 11, per = Math.max(1, Math.floor((W - 40) / (sz + 3)));
    ctx.fillStyle = C.muted; ctx.font = font(narrow ? 10 : 12); ctx.fillText(`Worker’lar: ${c.servers} sunucu × ${c.threads} thread = ${ws.length}   (mavi indiriyor · koyu nezaket beklemesi · gri DNS blokajı · turuncu timeout)`.slice(0, narrow ? 34 : 200), 6, y); y += 16;
    const wpos = new Map();
    const stCol = { idle: '#24464a', fetch: C.blue, wait: '#3d6f74', blocked: '#777', timeout: C.coral, robots: C.violet, down: C.bad };
    ws.forEach((w, k) => { const x = 6 + (k % per) * (sz + 3) + (narrow ? 0 : w.s * 6), yy = y + Math.floor(k / per) * (sz + 3); wpos.set(w, [x + sz / 2, yy + sz / 2]); ctx.fillStyle = stCol[w.st] || '#24464a'; ctx.fillRect(x, yy, sz, sz); });
    y += (Math.ceil(Math.max(1, ws.length) / per)) * (sz + 3) + 6;
    // host ızgarası
    const cols = narrow ? 5 : 8, rows = Math.ceil(40 / cols), tw = (W - 12) / cols, th = Math.max(30, (Hh - y - 4) / rows);
    tiles = []; cv._tiles = tiles;
    // tile konumları önce hesaplanır, çizgiler arkada kalır
    const hs = E ? E.hosts : HOSTS.map((h, i) => ({ i, n: h.n, viol: 0, stress: 0, fetched: 0, found: 0, dead: !!h.dead, trap: !!h.trap, slow: !!h.slow, robots: h.robots, black: false, flash: 0 }));
    hs.forEach((h, i) => tiles.push({ i, x: 6 + (i % cols) * tw, y: y + Math.floor(i / cols) * th, w: tw - 4, h: th - 4 }));
    // fetch çizgileri (tile'ların arkasında)
    if (E && !api.reduced()) {
      E.lines = E.lines.filter(l => E.t - l.t < 1);
      ctx.lineWidth = 1;
      for (const l of E.lines.slice(-80)) { const a = wpos.get(l.w), t = tiles[l.h]; if (!a || !t) continue; ctx.strokeStyle = E.hosts[l.h].flash ? C.bad + 'aa' : C.blue + '40'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(t.x + t.w / 2, t.y + t.h / 2); ctx.stroke(); }
    }
    hs.forEach((h, i) => {
      const { x, y: yy, w, h: hh } = tiles[i];
      const hot = h.flash > 0 || h.viol > MAX_VIOL;
      const isSeed = cfg.seeds.includes(i);
      box(x, yy, w, hh, h.black ? '#555' : hot ? C.bad : h.trap && h.found > 40 ? C.violet : isSeed ? C.gold : C.line, h.black ? '#1b1f20' : hot ? '#4a1620' : '#0b2f34', 6);
      ctx.fillStyle = h.black ? '#777' : C.sand; ctx.font = font(narrow ? 9 : 11); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      const name = h.n.length > (narrow ? 9 : 13) ? h.n.slice(0, narrow ? 8 : 12) + '…' : h.n; ctx.fillText(name, x + 4, yy + 3);
      ctx.font = font(narrow ? 9 : 10, 400); ctx.fillStyle = C.muted;
      const tags = [h.dead ? '✕ ölü' : '', h.trap ? '∞' : '', h.slow ? 'yavaş' : '', h.robots ? 'R' : ''].filter(Boolean).join(' ');
      if (hh > 34) ctx.fillText(`${h.fetched}↓ ${tags}`, x + 4, yy + (narrow ? 14 : 16));
      // stres çubuğu
      ctx.fillStyle = '#ffffff14'; ctx.fillRect(x + 4, yy + hh - 7, w - 8, 4);
      ctx.fillStyle = h.stress > 4 ? C.bad : h.stress > 2 ? C.gold : C.good; ctx.fillRect(x + 4, yy + hh - 7, (w - 8) * Math.min(1, h.stress / 6), 4);
      if (E && h.lastFetch === E.t) { ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(x + w - 6, yy + hh - 14, 3, 0, 7); ctx.fill(); }
      // ihlal noktaları
      for (let k = 0; k < Math.min(4, h.viol); k++) { ctx.fillStyle = C.bad; ctx.beginPath(); ctx.arc(x + w - 6 - k * 7, yy + 7, 2.6, 0, 7); ctx.fill(); }
      if (h.black) { ctx.strokeStyle = '#888'; ctx.beginPath(); ctx.moveTo(x + 3, yy + hh - 3); ctx.lineTo(x + w - 3, yy + 3); ctx.stroke(); }
      if (h.trap && h.found > 40 && !h.black) { ctx.fillStyle = C.violet; ctx.font = font(narrow ? 9 : 11); ctx.textAlign = 'right'; ctx.fillText(`${h.found} keşif!`, x + w - 4, yy + hh - 20); }
    });
    if (E) {
      E.bubbles = E.bubbles.filter(b => E.t - b.t < 4);
      const seen = new Set();
      for (const b of E.bubbles) { if (seen.has(b.h)) continue; seen.add(b.h); const t = tiles[b.h]; if (!t) continue; ctx.font = font(narrow ? 9 : 11, 700); ctx.textAlign = 'center'; ctx.fillStyle = C.bad; ctx.fillText(b.txt, t.x + t.w / 2, t.y + t.h / 2 - 4); }
    }
  }
  const fmtN = n => n >= 1e4 ? (n / 1e3).toFixed(0) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(Math.round(n));

  let raf = 0, last = performance.now(), hudAcc = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.2, (now - last) / 1000); last = now;
    if (E && running && !ended) {
      acc += dt * speed;
      let n = 0;
      while (acc >= 1 && n++ < 8) { acc -= 1; try { E.tick(); } catch (e) { console.error(e); running = false; } if (E.t >= TOTAL) { finish(); break; } }
      if (E.ev.length > logLen) { E.ev.slice(logLen).forEach(say); logLen = E.ev.length; }
    }
    hudAcc += dt; if (hudAcc > .25) { hudAcc = 0; drawHud(); }
    try { draw(); } catch (e) { console.error(e); cancelAnimationFrame(raf); }
  }
  reset();
  say('Görev: 3 tohum seç, gezinme modunu ve bileşenleri ayarla, sonra taramayı başlat. 300 tick sürer.');
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
