// Seviye 12 görevi: Fısıltı Kontrol Odası. 3 aşama:
//  1) Protokol Arenası — polling / long polling / WebSocket yarışı
//  2) Mesaj Şehri — service discovery, message_id, inbox, heartbeat, sunucu çökmesi (180 sn vardiya)
//  3) Kalabalık Grup — durum yayma (pub/sub) mı, lazy fetch mi?
// Motorlar (Arena, City) DOM'dan bağımsızdır; mount() onları çizer ve kontrol eder.
import { el, fitCanvas, C } from '../ui.js';

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const HOP_MS = 20;

// ============ AŞAMA 1: Protokol Arenası ============
export const LANES = ['poll', 'lp', 'ws'];
export const LANE_NAME = { poll: 'Polling', lp: 'Long polling', ws: 'WebSocket' };
export class Arena {
  constructor(cfg, seed = 12) {
    this.cfg = cfg; this.r = rng(seed); this.t = 0; this.ev = []; this.vis = [];
    this.nextMsg = this.expo(); this.msgs = 0; this.rrMsg = 0; this.rrReq = 0; this.discUntil = -1;
    this.L = {};
    for (const k of LANES) this.L[k] = { inbox: [[], [], []], lat: [], req: 0, empty: 0, lost: 0, nextPoll: 0, open: null, wsUp: true, deliveredNow: 0 };
    this.L.ws.req = 1; // tek handshake
  }
  expo() { return -Math.log(1 - this.r()) * 4000; }
  say(m) { this.ev.push(`[${(this.t / 1000).toFixed(1).padStart(5)} sn] ${m}`); if (this.ev.length > 60) this.ev.shift(); }
  connected() { return this.t >= this.discUntil; }
  disconnect(ms = 6000) {
    this.discUntil = this.t + ms;
    this.L.ws.wsUp = false;
    this.say('İstemci koptu. Polling sunucusu yalnızca isteklerin kesildiğini görür; long polling sunucusu açık isteği tutmaya devam eder, istemcinin gittiğini bilmez. WebSocket sunucusu kendi tuttuğu kalıcı bağlantının koptuğunu fark eder ve mesajları bekletir.');
  }
  deliver(k, list, how) { const L = this.L[k]; for (const m of list) { L.lat.push(this.t - m.t0 + HOP_MS); this.vis.push({ k, kind: 'msg', t: 1 }); } list.length = 0; void how; }
  step(dt) { // dt ms
    const c = this.cfg; const end = this.t + dt;
    while (this.t < end) {
      this.t += 50; const t = this.t, on = this.connected();
      // mesaj üretimi: aynı mesaj üç şeride de gelir
      if (t >= this.nextMsg) {
        this.nextMsg = t + this.expo(); this.msgs++;
        const m = { t0: t };
        this.L.poll.inbox[0].push({ ...m }); this.L.ws.inbox[0].push({ ...m });
        const srv = c.rr ? Math.floor(this.r() * 3) : 0; /* LB mesajı rastgele bir durumsuz sunucuya düşürür */ this.L.lp.inbox[srv].push({ ...m });
        this.vis.push({ k: 'lp', kind: 'in', srv, t: 1 });
      }
      // polling
      const P = this.L.poll;
      if (t >= P.nextPoll) {
        P.nextPoll = t + c.poll * 1000;
        if (on) { P.req++; this.vis.push({ k: 'poll', kind: 'req', t: 1 }); if (P.inbox[0].length) this.deliver('poll', P.inbox[0]); else P.empty++; }
      }
      // long polling
      const LP = this.L.lp;
      if (!LP.open && on) { LP.req++; LP.open = { srv: c.rr ? Math.floor(this.r() * 3) : 0, at: t }; this.vis.push({ k: 'lp', kind: 'req', srv: LP.open.srv, t: 1 }); }
      if (LP.open) {
        const box = LP.inbox[LP.open.srv];
        if (box.length) {
          if (on) this.deliver('lp', box); else { LP.lost += box.length; box.length = 0; this.say('Long polling: sunucu mesajı kopmuş istemcinin açık isteğine yazdı; mesaj boşa gitti.'); }
          LP.open = null;
        } else if (t - LP.open.at >= c.lpTimeout * 1000) { if (on) LP.empty++; LP.open = null; }
      }
      // websocket
      const WS = this.L.ws;
      if (!on) WS.wsUp = false;
      else if (!WS.wsUp) { WS.wsUp = true; WS.req++; this.say('WebSocket yeniden bağlandı (yeni handshake); bekleyen mesajlar anında itildi.'); }
      if (WS.wsUp && WS.inbox[0].length) this.deliver('ws', WS.inbox[0]);
    }
  }
  metrics(k) { const L = this.L[k]; const avg = L.lat.length ? L.lat.reduce((a, b) => a + b, 0) / L.lat.length : 0; const pend = L.inbox.reduce((a, b) => a + b.length, 0); return { avg, req: L.req, empty: L.req ? L.empty / L.req : 0, n: L.lat.length, pend, lost: L.lost }; }
  ok(k) { const m = this.metrics(k); return m.n > 0 && m.avg < 200 && m.empty < 0.1; }
}

// ============ AŞAMA 2: Mesaj Şehri ============
export const SHIFT = 1800;          // tick (100 ms) → 180 sn
const NAMES = ['Ada', 'Bora', 'Cem', 'Defne', 'Efe', 'Ferda', 'Gül', 'Hakan', 'Irmak', 'Jale', 'Kaya', 'Lale'];
const CAP = 8, HOP_T = 2;
export const CITY_DEFAULTS = () => ({ idStrategy: 'created_at', hb: 5, x: 30, naive: true, sdAuto: false });

export class City {
  constructor(cfg, seed = 7) {
    this.cfg = cfg; const r = this.r = rng(seed);
    this.t = 0; this.ev = []; this.ended = false; this.settle = 0;
    this.servers = [0, 1, 2].map(i => ({ i, up: true, conns: 0 }));
    this.users = NAMES.map((name, i) => ({ i, name, devices: Array.from({ length: r() < .4 ? 2 : 1 }, (_, k) => ({ kind: k ? 'laptop' : 'telefon', server: null, on: false, curMax: {} })),
      groups: [], status: 'offline', lastHB: -1e9, nextHB: 0, tunnelUntil: 0, away: true, waiting: false, outbox: [], loginAt: 4 + i * 5, server: null }));
    // 3 grup, 3-8 üye
    const sizes = [3, 5, 8];
    this.groups = sizes.map((n, g) => { const ids = []; while (ids.length < n) { const j = Math.floor(r() * 12); if (!ids.includes(j)) ids.push(j); } ids.forEach(j => this.users[j].groups.push(g)); return { g, name: ['Kampçılar', 'Proje', 'Aile'][g], members: ids }; });
    this.counter = {}; this.lastMs = {}; this.sfSeq = {}; this.mid = 1;
    this.flying = []; this.kv = this.users.map(() => []); this.pairs = new Map();
    this.s = { sent: 0, pairs: 0, ok: 0, push: 0, lost: 0, viol: 0, flicker: 0, copies: 0, lat: 0, latN: 0, crashAt: -1, recovered: -1, affected: [], tunnels: 0 };
    this.say('Vardiya hazır. Kullanıcılar sırayla giriş yapacak.');
  }
  say(m) { this.ev.push(`[${(this.t / 10).toFixed(1).padStart(5)} sn] ${m}`); if (this.ev.length > 80) this.ev.shift(); }
  online(u) { return u.devices.some(d => d.on); }
  pickServer() { const up = this.servers.filter(s => s.up); if (!up.length) return null; return up.reduce((a, b) => (b.conns < a.conns ? b : a)); }
  // ---- giriş / bağlantı ----
  login(u) {
    u.away = false;
    if (this.cfg.sdAuto) { const s = this.pickServer(); if (s) this.connect(u, s.i, 'Service discovery'); else u.waiting = true; }
    else if (!u.waiting) { u.waiting = true; this.say(`${u.name} giriş yaptı: bağlanacağı chat sunucusunu sen seç (service discovery elle).`); }
  }
  connect(u, si, who = 'Sen') {
    const s = this.servers[si]; if (!s.up) return false;
    u.waiting = false; u.server = si;
    for (const d of u.devices) { if (d.on) continue; d.server = si; d.on = true; s.conns++; }
    if (s.conns > CAP * .9) this.say(`Chat server ${si + 1} aşırı yüklü (${s.conns}/${CAP}); gecikme 3 katına çıktı.`);
    this.presenceUp(u);
    for (const d of u.devices) this.sync(u, d);
    if (who !== 'retry') this.say(`${u.name} → Chat server ${si + 1} (${who}). WebSocket kuruldu.`);
    // dışarıda bekleyen mesajlar retry ile yeniden gönderilir
    if (u.outbox.length) { const n = u.outbox.length; u.outbox.splice(0).forEach(m => this.dispatch(u, m)); this.say(`${u.name}: ${n} bekleyen mesaj retry ile yeniden gönderildi.`); }
    return true;
  }
  dropDevices(u) { for (const d of u.devices) if (d.on) { d.on = false; if (d.server != null) this.servers[d.server].conns--; } }
  // ---- presence ----
  presenceUp(u) { u.lastHB = this.t; u.nextHB = this.t + this.cfg.hb * 10; if (u.status !== 'online') { u.status = 'online'; } }
  presenceDown(u, why) {
    if (u.status === 'offline') return;
    u.status = 'offline';
    const present = this.online(u) || this.t < u.tunnelUntil;
    if (present) { this.s.flicker++; this.say(`Titreme! ${u.name} aslında ${this.online(u) ? 'bağlı' : 'sadece tünelde'} ama gösterge offline oldu (${why}).`); }
    // bekleyen mesajlar için push bildirimi
    for (const [k, p] of this.pairs) if (p.r === u.i && p.st === 'pending') { p.st = 'push'; this.s.push++; this.particle(p.m, 'pn', 'user', u.i); }
  }
  // ---- mesajlaşma ----
  channelOf(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
  newMessage(u, burstMs) {
    const r = this.r; let ch, rec;
    if (u.groups.length && r() < .4) { const g = this.groups[u.groups[Math.floor(r() * u.groups.length)]]; ch = 'g' + g.g; rec = g.members.filter(x => x !== u.i); }
    else { let j = Math.floor(r() * 11); if (j >= u.i) j++; ch = this.channelOf(u.i, j); rec = [j]; }
    return this.makeMsg(u, ch, rec, burstMs);
  }
  makeMsg(u, ch, rec, burstMs) { const m = { mid: this.mid++, from: u.i, ch, rec, ms: burstMs != null ? burstMs : this.t * 100 + Math.floor(this.r() * 100), ord: null }; this.s.sent++; return m; }
  dispatch(u, m) {
    const d = u.devices.find(x => x.on);
    if (!d) { u.outbox.push(m); return; }
    this.flying.push({ m, path: ['dev', 'srv'], at: { user: u.i, srv: d.server }, hop: 0, k: 0 });
  }
  assignId(m, srv) {
    const c = this.cfg.idStrategy;
    if (c === 'local') { m.ord = this.counter[m.ch] = (this.counter[m.ch] || 0) + 1; m.idTxt = String(m.ord); }
    else if (c === 'snowflake') { const key = m.ms + ':' + srv; const seq = this.sfSeq[key] = (this.sfSeq[key] ?? -1) + 1; m.ord = m.ms * 4096 + srv * 64 + seq;
      try { m.idTxt = ((BigInt(m.ms) << 22n) | (1n << 17n) | (BigInt(srv) << 12n) | BigInt(seq)).toString(); } catch (e) { m.idTxt = String(m.ord); } }
    else {
      m.ord = m.ms; m.idTxt = String(m.ms);
      if (this.lastMs[m.ch] === m.ms && this.r() < .5) { this.s.viol++; this.say(`Sıra ihlali! Kanal ${this.chName(m.ch)}: iki mesaj aynı milisaniyede (${m.ms}); created_at eşit, alıcının ekranında sıra karıştı.`); }
    }
    this.lastMs[m.ch] = m.ms;
  }
  chName(ch) { return ch[0] === 'g' ? this.groups[+ch.slice(1)].name : ch.split('-').map(i => NAMES[+i]).join('-'); }
  store(m) {
    for (const r of m.rec) { this.kv[r].push({ ch: m.ch, ord: m.ord, m }); this.pairs.set(m.mid + ':' + r, { m, r, st: 'pending' }); this.s.pairs++; }
    if (m.ch[0] === 'g') this.s.copies += m.rec.length; // her alıcının inbox'una bir kopya
  }
  fanout(m, overload) {
    for (const ri of m.rec) {
      const u = this.users[ri], p = this.pairs.get(m.mid + ':' + ri);
      if (u.status === 'online') {
        const devs = u.devices.filter(d => d.on && this.servers[d.server].up);
        devs.forEach(d => this.flying.push({ m, path: ['srv', 'dev'], at: { user: ri, srv: d.server, dev: d }, hop: 0, k: 0, over: overload || this.servers[d.server].conns > CAP * .9 }));
        // cihaz yoksa (bayat online): mesaj KV'de bekler, cihaz dönünce sync ile alır
      } else if (p.st === 'pending') { p.st = 'push'; this.s.push++; this.particle(m, 'pn', 'user', ri); }
    }
  }
  receive(u, d, m, over) {
    if ((d.curMax[m.ch] ?? -1) < m.ord) d.curMax[m.ch] = m.ord;
    const p = this.pairs.get(m.mid + ':' + u.i);
    if (p && p.st === 'pending') { p.st = 'ok'; this.s.ok++; this.s.lat += 6 * HOP_MS * (over ? 3 : 1); this.s.latN++; }
  }
  sync(u, d) { // recipient == ben VE message_id > cur_max_message_id
    let n = 0;
    for (const row of this.kv[u.i]) { if (row.ord > (d.curMax[row.ch] ?? -1)) { this.receive(u, d, row.m, false); n++; } }
    if (n) this.say(`${u.name} · ${d.kind}: KV store’dan cur_max’tan büyük ${n} mesaj çekildi (sync).`);
  }
  particle(m, from, to, user) { this.flying.push({ m, path: [from, to], at: { user }, hop: 0, k: 0, vis: true }); }
  // ---- olaylar ----
  tunnel(u, len) {
    if (!u || u.away || !this.online(u)) return false;
    u.tunnelUntil = this.t + len; u.tunnelSrv = u.devices.find(d => d.on).server; this.dropDevices(u); this.s.tunnels++;
    this.say(`${u.name} tünele girdi (${(len / 10).toFixed(0)} sn bağlantısız).`);
    if (this.cfg.naive) this.presenceDown(u, 'saf mod: kopunca offline');
    return true;
  }
  crash() {
    const s = this.servers.filter(x => x.up).reduce((a, b) => (b.conns > a.conns ? b : a));
    s.up = false; this.s.crashAt = this.t; this.s.recovered = -1; this.crashSrv = s.i;
    const aff = this.users.filter(u => u.devices.some(d => d.on && d.server === s.i));
    this.s.affected = aff.map(u => u.i);
    aff.forEach(u => { this.dropDevices(u); u.reconnectAt = this.t + 10 + Math.floor(this.r() * 20); u.waiting = true; });
    // o sunucuya giden / oradan çıkan uçuştaki mesajlar: ack yok → göndericinin outbox'ına (retry)
    this.flying = this.flying.filter(f => { if (f.path[1] === 'srv' && f.at.srv === s.i && f.path[0] === 'dev') { this.users[f.m.from].outbox.push(f.m); return false; } return true; });
    this.say(`ÇÖKME! Chat server ${s.i + 1} düştü; ${aff.length} kullanıcının bağlantısı koptu.${this.cfg.sdAuto ? ' Service discovery yeni sunucu önerecek.' : ' Service discovery kapalı: onları elle başka sunucuya bağla!'}`);
  }
  tick() {
    const c = this.cfg, S = this.s, r = this.r;
    if (this.ended) return;
    this.t++; const t = this.t, live = t <= SHIFT;
    // 1) girişler ve senaryo
    for (const u of this.users) {
      if (u.loginAt === t) this.login(u);
      if (u.waiting && c.sdAuto) { const s = this.pickServer(); if (s && (!u.reconnectAt || t >= u.reconnectAt)) this.connect(u, s.i, 'Service discovery'); }
      if (u.tunnelUntil && t === u.tunnelUntil) { // tünelden çıkış: aynı sunucuya yeniden bağlan
        const si = u.tunnelSrv; if (!u.away && !u.waiting) { if (this.servers[si].up) this.connect(u, si, 'retry'); else this.login(u); this.say(`${u.name} tünelden çıktı, yeniden bağlandı.`); }
        u.tunnelUntil = 0;
      }
    }
    if (live && t % 100 === 50 && t > 100 && t < SHIFT - 220) { const cand = this.users.filter(u => !u.away && this.online(u)); if (cand.length) this.tunnel(cand[Math.floor(r() * cand.length)], 30 + Math.floor(r() * 171)); }
    if (t === 600) { const u = this.users[3]; if (!u.away) { this.dropDevices(u); u.away = true; u.waiting = false; u.tunnelUntil = 0; this.presenceDown(u, 'logout'); u.loginAt = 900; this.say(`${u.name} çıkış yaptı (logout): API → presence → KV’de status = offline.`); } }
    if (t === 750) { const u = this.users[8]; if (!u.away && this.online(u)) { this.dropDevices(u); u.away = true; u.waiting = false; u.tunnelUntil = 0; u.loginAt = 1100; this.say(`${u.name} uygulamayı kapattı (bağlantı kesildi, logout yok).`); } }
    if (t === 1200) this.crash();
    if (t === 1500 && this.crashSrv != null) { this.servers[this.crashSrv].up = true; this.say(`Chat server ${this.crashSrv + 1} yeniden ayakta.`); }
    // kurtarma ölçümü
    if (S.crashAt >= 0 && S.recovered < 0) { const back = S.affected.every(i => { const u = this.users[i]; return u.away || this.online(u) || t < u.tunnelUntil; }); if (back) { S.recovered = t; if (S.affected.length) this.say(`Kurtarma tamam: etkilenen herkes ${((t - S.crashAt) / 10).toFixed(1)} sn içinde yeniden bağlandı.`); } }
    // 2) heartbeat / presence
    for (const u of this.users) {
      if (u.away) { continue; }
      if (c.naive) { if (this.online(u) && u.status !== 'online') this.presenceUp(u); else if (!this.online(u) && u.status === 'online') this.presenceDown(u, 'saf mod: kopunca offline'); continue; }
      if (this.online(u) && t >= u.nextHB) { u.lastHB = t; u.nextHB = t + c.hb * 10; if (u.status !== 'online') { u.status = 'online'; } u.beat = 1; }
      if (u.status === 'online' && t - u.lastHB > c.x * 10) this.presenceDown(u, `${c.x} sn nabız yok`);
    }
    for (const u of this.users) if (u.away && u.status === 'online' && !this.online(u)) { if (c.naive || t - u.lastHB > c.x * 10) this.presenceDown(u, 'uygulama kapalı'); }
    // 3) yeni mesajlar
    if (live) {
      for (const u of this.users) if (!u.away && (this.online(u) || u.waiting || t < u.tunnelUntil) && r() < 1 / 60) this.dispatch(u, this.newMessage(u));
      if (t % 150 === 0) { // hızlı yazışma: aynı milisaniyede iki mesaj
        const g = this.groups[Math.floor(r() * 3)]; const on = g.members.filter(i => this.online(this.users[i]));
        if (on.length >= 2) { const ms = t * 100 + 42; const a = this.users[on[0]], b = this.users[on[1]];
          this.dispatch(a, this.makeMsg(a, 'g' + g.g, g.members.filter(x => x !== a.i), ms)); this.dispatch(b, this.makeMsg(b, 'g' + g.g, g.members.filter(x => x !== b.i), ms));
          this.say(`Hızlı yazışma: “${g.name}” grubunda ${a.name} ve ${b.name} aynı milisaniyede yazdı.`); }
      }
    }
    // 4) uçuştaki mesajlar
    const keep = [];
    for (const f of this.flying) {
      f.k++; if (f.k < HOP_T) { keep.push(f); continue; }
      f.k = 0; const to = f.path[f.hop + 1];
      if (f.vis) continue;
      if (to === 'srv' && f.path[0] === 'dev') { // gönderici → kendi chat sunucusu
        const srv = this.servers[f.at.srv];
        if (!srv.up) { this.users[f.m.from].outbox.push(f.m); continue; }
        this.assignId(f.m, f.at.srv); f.path = ['srv', 'idg', 'q', 'kv']; f.hop = 0; f.over = srv.conns > CAP * .9; keep.push(f); continue;
      }
      if (to === 'idg' || to === 'q') { f.hop++; keep.push(f); continue; }
      if (to === 'kv') { this.store(f.m); this.fanout(f.m, f.over); continue; }
      if (to === 'dev') { const u = this.users[f.at.user]; if (f.at.dev.on && this.servers[f.at.srv].up) this.receive(u, f.at.dev, f.m, f.over); continue; }
    }
    this.flying = keep;
    for (const u of this.users) if (u.beat) u.beat = Math.max(0, u.beat - .1);
    // 5) vardiya sonu
    if (t > SHIFT) {
      this.settle++;
      const busy = this.flying.some(f => !f.vis) || this.users.some(u => u.outbox.length && (this.online(u) || t < u.tunnelUntil));
      if (!busy || this.settle > 220) this.finish();
    }
  }
  finish() {
    if (this.ended) return; this.ended = true; const S = this.s;
    // gönderilemeyen (outbox'ta kalan) mesajlar kayıp; bekleyen çiftler presence tespitinden sonra push alacak (çevrimdışılara push dahil)
    for (const u of this.users) for (const m of u.outbox) { S.lost += m.rec.length; S.pairs += m.rec.length; }
    for (const p of this.pairs.values()) if (p.st === 'pending') { const u = this.users[p.r]; if (this.online(u)) { const d = u.devices.find(x => x.on); this.sync(u, d); } if (p.st === 'pending') { p.st = 'push'; S.push++; } }
    this.say('Vardiya bitti.');
  }
  results() {
    const S = this.s, total = S.pairs || 1, del = (S.ok + S.push) / total;
    const recT = S.crashAt < 0 ? null : S.recovered < 0 ? Infinity : (S.recovered - S.crashAt) / 10;
    const c1 = S.lost === 0 && del >= 0.9999, c2 = S.viol === 0, c3 = S.flicker <= 3, crash = recT != null && recT <= 10;
    return { del, c1, c2, c3, recT, crash, star1: c1 && c2 && c3 };
  }
  hints() {
    const R = this.results(), c = this.cfg, h = [];
    if (!R.c1) h.push(`${this.s.lost} mesaj hiç gönderilemedi: bazı kullanıcılar sunucuya bağlanamadı. Service discovery’i otomatik yap ya da bekleyenleri hızla bağla.`);
    if (!R.c2) h.push(c.idStrategy === 'created_at' ? 'Sıra ihlali: created_at eşit olabilir. message_id için Local sequence ya da Global Snowflake seç.' : 'Sıra ihlali oldu.');
    if (!R.c3) h.push(c.naive ? 'Titreme: saf modda her tünel göstergeyi offline yapıyor. Heartbeat’e geç (saf modu kapat).' : c.x * 10 <= c.hb * 10 ? 'Titreme: eşik x nabız aralığından kısa; kullanıcı bağlıyken bile offline görünüyor.' : 'Titreme: x çok kısa; tünel süresini (≤ 20 sn) + nabız aralığını kapsayacak kadar büyüt.');
    if (R.recT != null && !R.crash) h.push('Sunucu çökmesinden sonra kurtarma 10 sn’yi aştı. Service discovery otomatik olsun.');
    return h;
  }
}

// ============ AŞAMA 3: Kalabalık Grup ============
export const CROWD_N = [100, 1000, 10000, 100000];
export function crowdEvents(n, lazy) { return lazy ? 0.001 * n : 0.01 * n * (n - 1); }

// ============ ARAYÜZ ============
export default function mount(host, api) {
  const done = { s1: false, s2: false, s2crash: false, s3: false };
  const prog = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '4px 0 10px' } });
  const tabs = el('div', { class: 'simctl', role: 'tablist', 'aria-label': 'Aşamalar' });
  const panel = el('div');
  host.append(prog, tabs, panel);
  const STAGES = [['s1', '1 · Protokol Arenası'], ['s2', '2 · Mesaj Şehri'], ['s3', '3 · Kalabalık Grup']];
  let cur = 's1', stageObj = null, won = false;
  const tBtns = STAGES.map(([k, n]) => el('button', { role: 'tab', text: n, onclick: () => show(k) }));
  tabs.append(...tBtns);
  function drawProg() {
    const stars = done.s2 ? 1 + (done.s2crash ? 1 : 0) + (done.s3 ? 1 : 0) : 0;
    prog.innerHTML = '';
    const chip = (ok, txt) => el('span', { class: 'chip', text: (ok ? '✓ ' : '○ ') + txt, style: { borderColor: ok ? C.good : C.line, color: ok ? C.good : C.muted } });
    prog.append(chip(done.s1, 'Aşama 1: ana protokol'), chip(done.s2, 'Aşama 2: teslim %100, sıra 0, titreme ≤ 3'), chip(done.s2crash, 'Çökme ≤ 10 sn'), chip(done.s3, 'Aşama 3: < 1000 olay/sn'),
      el('span', { class: 'chip', text: `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`, style: { color: C.gold, borderColor: C.gold } }));
    tBtns.forEach((b, i) => { const on = STAGES[i][0] === cur; b.setAttribute('aria-selected', String(on)); b.style.background = on ? C.coral : ''; b.style.color = on ? '#2b0b03' : ''; b.style.fontWeight = on ? '700' : ''; });
    if (!won && done.s1 && done.s2 && done.s2crash && done.s3) { won = true; api.win('Üç aşama da tamam: WebSocket, kayıpsız ve sıralı mesajlaşma, titremeyen çevrimiçi göstergesi, hızlı kurtarma ve kalabalık grupta lazy fetch!'); }
  }
  function show(k) { if (stageObj) { try { stageObj.destroy(); } catch (e) { console.error(e); } } panel.innerHTML = ''; cur = k; drawProg(); stageObj = ({ s1: stage1, s2: stage2, s3: stage3 })[k](panel); }
  const mark = (k, v = true) => { if (!done[k] && v) { done[k] = true; drawProg(); } };

  // ---------- Aşama 1 ----------
  const a1cfg = { poll: 2, lpTimeout: 30, rr: true };
  let arena = new Arena(a1cfg, 1 + Math.floor(Math.random() * 1e6));
  function stage1(root) {
    const hud = el('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,200px),1fr))', gap: '8px', margin: '6px 0' } });
    const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Üç şeritli protokol yarışı' });
    const sl = el('div', { class: 'sliders' });
    const pick = el('div', { class: 'simctl' });
    const out = el('div', { class: 'goal', 'aria-live': 'polite', hidden: true });
    const log = el('div', { class: 'log' });
    root.append(el('p', { class: 'muted', text: 'Aynı mesaj akışı (ortalama 4 sn’de bir) üç şeride de geliyor. Zaman 6 kat hızlı akar. Hedef: ortalama teslim < 200 ms VE boş istek oranı < %10.' }), hud, cv, sl, pick, out, log);
    const range = (label, key, min, max, step, fmt) => { const b = el('b', { text: fmt(a1cfg[key]) }); const inp = el('input', { type: 'range', min, max, step, value: a1cfg[key], oninput: () => { a1cfg[key] = +inp.value; b.textContent = fmt(a1cfg[key]); } }); sl.append(el('label', {}, el('span', {}, label + ' ', b), inp)); };
    range('Polling aralığı:', 'poll', .5, 10, .5, v => v + ' sn');
    range('Long polling timeout:', 'lpTimeout', 5, 60, 5, v => v + ' sn');
    const rr = el('input', { type: 'checkbox', checked: a1cfg.rr, onchange: () => { a1cfg.rr = rr.checked; arena = new Arena(a1cfg, 1 + Math.floor(Math.random() * 1e6)); arena.say(`Long polling: ${rr.checked ? '3 durumsuz sunucu, round robin LB' : 'tek sunucu'}. Ölçümler sıfırlandı.`); } });
    sl.append(el('label', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, rr, el('span', { text: 'Long polling: LB round robin, 3 durumsuz sunucu (gerçekçi kurulum)' })));
    pick.append(el('button', { class: 'ghost', text: 'İstemci koptu (6 sn)', onclick: () => arena.disconnect() }), el('button', { class: 'ghost', text: '↺ Ölçümleri sıfırla', onclick: () => { arena = new Arena(a1cfg, 1 + Math.floor(Math.random() * 1e6)); } }),
      el('b', { text: 'Ana protokol:', style: { marginLeft: '6px' } }), ...LANES.map(k => el('button', { text: LANE_NAME[k], onclick: () => choose(k) })));
    function choose(k) {
      const m = arena.metrics(k); out.hidden = false;
      if (arena.msgs < 8) { out.textContent = `Önce biraz izle: ölçümlerin anlamlı olması için en az 8 mesaj aksın (şu an ${arena.msgs}).`; return; }
      const pass = arena.ok(k), pct = x => Math.round(x * 100) + '%';
      if (k === 'ws' && pass) { out.innerHTML = ''; out.append(el('b', { text: 'Doğru seçim: WebSocket. ' }), `Ortalama ${Math.round(m.avg)} ms, boş istek ${pct(m.empty)}. Çift yönlü ve kalıcı bağlantı: sunucu mesajı anında iter, bağlantı koptuğunda da bunu fark edebilir. Gönderme için de kullanılabildiği için tasarım sadeleşir. Aşama 2 açıldı!`); mark('s1'); return; }
      if (k === 'poll') { out.textContent = `Polling: ortalama ${Math.round(m.avg)} ms, boş istek ${pct(m.empty)}. Aralığı kısaltırsan boş istek artar, uzatırsan gecikme artar: ikisini birden tutturamazsın.`; return; }
      if (k === 'lp') { out.textContent = pass ? `Long polling tek sunucuda iyi görünüyor (${Math.round(m.avg)} ms). Ama gerçekte durumsuz sunucular round robin arkasında: gerçekçi kurulumu açıp tekrar bak. Ayrıca “İstemci koptu”da sunucu kopmayı fark edemiyor.` : `Long polling: ortalama ${Math.round(m.avg)} ms. Mesaj, alıcının bekleyen isteğinin olmadığı sunucuya düşünce timeout’a kadar takılıyor. Kopan istemciyi de anlayamıyor.`; return; }
      out.textContent = m.avg >= 200 ? `WebSocket şu an ortalama ${Math.round(m.avg)} ms: kopma sırasında bekleyen mesajlar ortalamayı şişirdi (bağlantı yokken kimse teslim edemez). ↺ Ölçümleri sıfırla ve normal akışta tekrar bak.` : 'WebSocket hedefleri henüz tutmadı; biraz daha izle.';
    }
    let ctx, W, H; const resize = () => { ({ ctx, w: W, h: H } = fitCanvas(cv, (cv.clientWidth || 600) < 560 ? .95 : .42, 400)); };
    const ro = new ResizeObserver(resize); ro.observe(cv); resize();
    let hudAcc = 1;
    const vis = [];
    function drawHud() {
      hud.innerHTML = '';
      for (const k of LANES) { const m = arena.metrics(k), ok = arena.ok(k);
        hud.append(el('div', { class: 'stat', style: { borderColor: ok ? C.good : C.line } }, el('small', { text: LANE_NAME[k] }), el('b', { text: m.n ? Math.round(m.avg) + ' ms' : '—', style: { color: m.n ? (m.avg < 200 ? C.good : C.bad) : C.muted } }),
          el('small', { text: `istek ${m.req} · boş ${Math.round(m.empty * 100)}% · bekleyen ${m.pend}${m.lost ? ' · kayıp ' + m.lost : ''}` }))); }
      log.textContent = arena.ev.slice(-5).join('\n'); log.scrollTop = 1e9;
    }
    function frame(dt) {
      arena.step(dt * 6000);
      arena.vis.splice(0).forEach(v => vis.push({ ...v, t: 1 }));
      hudAcc += dt; if (hudAcc > .3) { hudAcc = 0; drawHud(); }
      ctx.clearRect(0, 0, W, H);
      const lh = H / 3, fs = Math.max(11, Math.min(14, W / 60)); ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.textBaseline = 'middle';
      const on = arena.connected();
      LANES.forEach((k, i) => {
        const y0 = i * lh, cy = y0 + lh / 2 + 6, px = Math.max(40, W * .1), sx = W - Math.max(60, W * .14);
        ctx.fillStyle = i % 2 ? '#062a2f' : '#04232a'; ctx.fillRect(0, y0, W, lh);
        ctx.fillStyle = C.sand; ctx.textAlign = 'left'; ctx.fillText(LANE_NAME[k], 10, y0 + 14);
        // telefon
        ctx.strokeStyle = on ? C.sand : C.bad; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(px - 10, cy - 16, 20, 32, 5); ctx.stroke();
        if (!on) { ctx.fillStyle = C.bad; ctx.textAlign = 'center'; ctx.fillText('koptu', px, cy + 26); }
        // sunucular
        const srvs = k === 'lp' && a1cfg.rr ? 3 : 1;
        const sy = s => srvs === 1 ? cy : cy + (s - 1) * Math.min(22, lh / 3.6);
        for (let s = 0; s < srvs; s++) {
          ctx.fillStyle = '#0d3b41'; ctx.strokeStyle = C.blue; ctx.beginPath(); ctx.roundRect(sx - 18, sy(s) - 8, 36, 16, 4); ctx.fill(); ctx.stroke();
          const n = arena.L[k].inbox[s].length; if (n) { ctx.fillStyle = C.gold; ctx.textAlign = 'left'; ctx.fillText('✉' + n, sx + 22, sy(s)); }
        }
        // kalıcı/bekleyen bağlantı çizgisi
        const L = arena.L[k];
        if (k === 'ws' && L.wsUp) { ctx.strokeStyle = C.teal; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px + 12, cy); ctx.lineTo(sx - 20, cy); ctx.stroke(); }
        if (k === 'lp' && L.open) { ctx.strokeStyle = C.violet; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(px + 12, cy); ctx.lineTo(sx - 20, sy(L.open.srv)); ctx.stroke(); ctx.setLineDash([]);
          const left = Math.max(0, a1cfg.lpTimeout - (arena.t - L.open.at) / 1000); ctx.fillStyle = C.violet; ctx.textAlign = 'center'; ctx.fillText(`bekleyen istek · ${left.toFixed(0)} sn`, (px + sx) / 2, cy - 14); }
        if (k === 'poll') { const nx = Math.max(0, (L.nextPoll - arena.t) / 1000); ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.fillText(`sonraki yoklama ${nx.toFixed(1)} sn`, (px + sx) / 2, cy - 14); }
        // görsel olaylar
        for (const v of vis) if (v.k === k && !api.reduced()) {
          const p = 1 - v.t;
          if (v.kind === 'req') { ctx.fillStyle = C.violet; const ty = sy(v.srv || 0); ctx.beginPath(); ctx.arc(px + (sx - px) * p, cy + (ty - cy) * p, 4, 0, 7); ctx.fill(); }
          if (v.kind === 'msg') { ctx.fillStyle = C.good; ctx.beginPath(); ctx.arc(sx - (sx - px) * p, cy, 6, 0, 7); ctx.fill(); }
        }
      });
      for (let i = vis.length - 1; i >= 0; i--) if ((vis[i].t -= dt * 2.5) <= 0) vis.splice(i, 1);
    }
    drawHud();
    return { frame, destroy() { ro.disconnect(); } };
  }

  // ---------- Aşama 2 ----------
  const cfg2 = CITY_DEFAULTS();
  let city = new City(cfg2, 1 + Math.floor(Math.random() * 1e6)), run2 = false, speed2 = 1;
  function stage2(root) {
    if (!done.s1) root.append(el('div', { class: 'goal', text: 'İpucu: önce Aşama 1’de ana protokolü seç. Bu şehirde istemciler chat sunucularına zaten WebSocket ile bağlanıyor.' }));
    const hud = el('div', { class: 'simhud' });
    const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Mesaj Şehri: kullanıcılar, chat sunucuları, presence, ID üreteci, kuyruk, KV store, PN' });
    const wait = el('div', { class: 'simctl', 'aria-live': 'polite' });
    const idRow = el('div', { class: 'simctl', role: 'group', 'aria-label': 'message_id stratejisi' });
    const sl = el('div', { class: 'sliders' });
    const ctl = el('div', { class: 'simctl' });
    const out = el('div', { class: 'goal', 'aria-live': 'polite', hidden: true });
    const log = el('div', { class: 'log' });
    root.append(hud, cv, wait, el('b', { text: 'message_id stratejisi' }), idRow, sl, ctl, out, log);
    const IDS = [['created_at', 'created_at'], ['snowflake', 'Global Snowflake'], ['local', 'Local sequence']];
    const idBtns = IDS.map(([k, n]) => el('button', { text: n, onclick: () => { if (city.t > 0 && !city.ended) { api.toast('message_id stratejisi vardiya sırasında değişmez. ↺ Yeni vardiya ile başla.'); return; } cfg2.idStrategy = k; paint(); } }));
    idRow.append(...idBtns);
    const paint = () => idBtns.forEach((b, i) => { const on = IDS[i][0] === cfg2.idStrategy; b.style.background = on ? C.coral : ''; b.style.color = on ? '#2b0b03' : ''; b.style.fontWeight = on ? '700' : ''; b.setAttribute('aria-pressed', String(on)); });
    paint();
    const range = (label, key, min, max, step, fmt) => { const b = el('b', { text: fmt(cfg2[key]) }); const inp = el('input', { type: 'range', min, max, step, value: cfg2[key], oninput: () => { cfg2[key] = +inp.value; b.textContent = fmt(cfg2[key]); } }); sl.append(el('label', {}, el('span', {}, label + ' ', b), inp)); };
    range('Heartbeat aralığı:', 'hb', 1, 15, 1, v => v + ' sn');
    range('Offline eşiği x:', 'x', 5, 120, 1, v => v + ' sn');
    const tog = (label, key, help) => { const inp = el('input', { type: 'checkbox', checked: cfg2[key], onchange: () => { cfg2[key] = inp.checked; city.say(`${label}: ${inp.checked ? 'açık' : 'kapalı'}.`); } }); sl.append(el('label', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, inp, el('span', {}, el('b', { text: label, style: { color: C.sand } }), el('small', { class: 'muted', text: ' ' + help })))); };
    tog('Saf mod', 'naive', '(heartbeat yok: kopunca offline)');
    tog('Service discovery otomatik', 'sdAuto', '(Zookeeper en az yüklü sunucuyu seçer)');
    const playBtn = el('button', { class: 'primary', text: '▶ Vardiyayı başlat', onclick: () => { if (city.ended) newShift(); run2 = !run2; playBtn.textContent = run2 ? '❚❚ Duraklat' : '▶ Devam'; } });
    const spBtn = el('button', { class: 'ghost', text: `Hız: ${speed2}×`, onclick: () => { speed2 = speed2 >= 8 ? 1 : speed2 * 2; spBtn.textContent = `Hız: ${speed2}×`; } });
    const newShift = () => { city = new City(cfg2, 1 + Math.floor(Math.random() * 1e6)); run2 = false; playBtn.textContent = '▶ Vardiyayı başlat'; out.hidden = true; drawHud(); };
    ctl.append(playBtn, spBtn, el('button', { class: 'ghost', text: '↺ Yeni vardiya', onclick: newShift }),
      el('button', { class: 'ghost', text: 'Tünel olayı', onclick: () => { const c = city.users.filter(u => !u.away && city.online(u)); if (!c.length || !city.tunnel(c[Math.floor(Math.random() * c.length)], 30 + Math.floor(Math.random() * 171))) api.toast('Şu an tünele girecek bağlı kullanıcı yok.'); } }));
    const stat = (l, v, cls = '') => el('div', { class: 'stat ' + cls }, el('small', { text: l }), el('b', { text: v }));
    function drawHud() {
      const S = city.s, R = city.results();
      hud.innerHTML = '';
      hud.append(stat('Süre', `${Math.min(180, Math.floor(city.t / 10))} / 180 sn`), stat('Teslim (anlık)', S.pairs ? Math.floor(R.del * 1000) / 10 + '%' : '—', S.lost ? 'bad' : 'good'),
        stat('Sıra ihlali', String(S.viol), S.viol ? 'bad' : 'good'), stat('Titreme', `${S.flicker} / 3`, S.flicker > 3 ? 'bad' : 'good'),
        stat('Push (offline)', String(S.push)), stat('Grup kopyası', String(S.copies)), stat('Ort. gecikme', S.latN ? Math.round(S.lat / S.latN) + ' ms' : '—'),
        stat('Çökme kurtarma', R.recT == null ? '—' : R.recT === Infinity ? 'bekliyor' : R.recT.toFixed(1) + ' sn', R.recT == null ? '' : R.crash ? 'good' : 'bad'));
      // bekleyen girişler
      const ws = city.users.filter(u => u.waiting && !cfg2.sdAuto);
      const sig = ws.map(u => u.i).join(',') + '|' + city.servers.map(s => +s.up).join('');
      if (sig !== wait.dataset.sig) { wait.dataset.sig = sig; drawWait(ws); }
      log.textContent = city.ev.slice(-8).join('\n'); log.scrollTop = 1e9;
    }
    function drawWait(ws) {
      wait.innerHTML = '';
      if (ws.length) { wait.append(el('b', { text: 'Sunucu bekleyenler:', style: { color: C.gold } }));
        ws.forEach(u => wait.append(el('span', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center', background: '#00000030', borderRadius: '10px', padding: '2px 6px' } }, el('span', { text: u.name }),
          ...city.servers.map(s => el('button', { text: 'S' + (s.i + 1), disabled: !s.up, style: { minHeight: '40px', minWidth: '40px', padding: '.2em .6em' }, 'aria-label': `${u.name} → Chat server ${s.i + 1}`, onclick: () => { city.connect(u, s.i); drawHud(); } }))))); }
    }
    function finish() {
      run2 = false; playBtn.textContent = '▶ Tekrar oyna';
      const R = city.results(), h = city.hints();
      out.hidden = false; out.innerHTML = '';
      out.append(el('b', { text: R.star1 ? (R.crash ? 'Vardiya kusursuz: tüm hedefler + hızlı kurtarma!' : 'Aşama 2 hedefleri tamam!') : 'Vardiya hedefleri tutmadı.' }), el('br'),
        el('span', { text: `Teslim %${(R.del * 100).toFixed(1)} · sıra ihlali ${city.s.viol} · titreme ${city.s.flicker} · çökme kurtarma ${R.recT == null ? '—' : R.recT === Infinity ? 'olmadı' : R.recT.toFixed(1) + ' sn'}` }));
      if (h.length) { const ul = el('ul', { class: 'kp' }); h.forEach(x => ul.append(el('li', { text: x }))); out.append(ul); }
      if (R.star1) { mark('s2'); if (R.crash) mark('s2crash'); }
      if (R.star1 && !done.s3) out.append(el('p', { text: 'Sıradaki: Aşama 3 (Kalabalık Grup).' }));
      drawHud();
    }
    let ctx, W, H, narrow = false; const resize = () => { narrow = (cv.clientWidth || 600) < 560; ({ ctx, w: W, h: H } = fitCanvas(cv, narrow ? 1.35 : .6, narrow ? 600 : 560)); };
    const ro = new ResizeObserver(resize); ro.observe(cv); resize();
    let acc = 0, hudAcc = 1;
    function pos() {
      const P = {};
      if (!narrow) {
        city.users.forEach((u, i) => { P['u' + i] = [i < 6 ? .07 : .93, .1 + (i % 6) * .16]; });
        Object.assign(P, { lb: [.3, .07], api: [.5, .07], sd: [.7, .07], s0: [.3, .3], s1: [.5, .3], s2: [.7, .3], pres: [.5, .5], idg: [.24, .78], q: [.42, .78], kv: [.6, .78], pn: [.78, .78] });
      } else {
        city.users.forEach((u, i) => { P['u' + i] = [.08 + (i % 6) * .168, i < 6 ? .05 : .95]; });
        Object.assign(P, { lb: [.2, .17], api: [.5, .17], sd: [.8, .17], s0: [.2, .34], s1: [.5, .34], s2: [.8, .34], pres: [.5, .5], idg: [.14, .7], q: [.38, .7], kv: [.62, .7], pn: [.86, .7] });
      }
      return P;
    }
    function nodePos(P, f, name) {
      if (name === 'dev' || name === 'user') return P['u' + f.at.user];
      if (name === 'srv') return P['s' + f.at.srv];
      return P[name];
    }
    function frame(dt) {
      if (run2 && !city.ended) { acc += dt * 10 * speed2; let n = 0; while (acc >= 1 && n < 80) { acc--; n++; city.tick(); if (city.ended) { finish(); break; } } }
      hudAcc += dt; if (hudAcc > .25) { hudAcc = 0; drawHud(); }
      const P = pos(), X = p => p[0] * W, Y = p => p[1] * H;
      ctx.clearRect(0, 0, W, H);
      const fs = Math.max(10, Math.min(13, W / 75)); ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      const bw = narrow ? Math.min(80, W * .22) : Math.max(54, Math.min(110, W * .12)), bh = Math.max(26, Math.min(40, H * .07));
      const box = (p, label, color, sub, hot) => { ctx.fillStyle = hot ? '#5a1a24' : '#0d3b41'; ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(X(p) - bw / 2, Y(p) - bh / 2, bw, bh, 8); ctx.fill(); ctx.stroke(); ctx.fillStyle = C.sand; ctx.fillText(label, X(p), Y(p) - (sub ? fs * .45 : 0)); if (sub) { ctx.fillStyle = C.muted; ctx.fillText(sub, X(p), Y(p) + fs * .6); } };
      // bağlantı çizgileri
      city.users.forEach((u, i) => {
        const up = P['u' + i];
        u.devices.forEach((d, k) => { if (d.on) { const sp = P['s' + d.server]; ctx.strokeStyle = 'rgba(60,198,180,.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(up) + k * 3, Y(up)); ctx.lineTo(X(sp), Y(sp)); ctx.stroke(); } });
        if (u.waiting) { ctx.strokeStyle = C.gold; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(X(up), Y(up)); ctx.lineTo(X(P.sd), Y(P.sd)); ctx.stroke(); ctx.setLineDash([]); }
        if (u.beat && !api.reduced()) { const pp = P.pres, k = 1 - u.beat; ctx.fillStyle = C.coral; ctx.beginPath(); ctx.arc(X(up) + (X(pp) - X(up)) * k, Y(up) + (Y(pp) - Y(up)) * k, 3, 0, 7); ctx.fill(); }
      });
      ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 1.5;
      [['lb', 'api'], ['api', 'sd'], ['s0', 'idg'], ['s1', 'q'], ['s2', 'q'], ['idg', 'q'], ['q', 'kv'], ['kv', 'pn'], ['s0', 'pres'], ['s2', 'pres']].forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(X(P[a]), Y(P[a])); ctx.lineTo(X(P[b]), Y(P[b])); ctx.stroke(); });
      box(P.lb, 'LB', C.teal); box(P.api, 'API', C.blue); box(P.sd, narrow ? 'Discovery' : 'Service disc.', C.violet, cfg2.sdAuto ? 'otomatik' : 'elle');
      city.servers.forEach(s => { const p = P['s' + s.i], over = s.conns > CAP * .9; box(p, `Chat ${s.i + 1}`, s.up ? (over ? C.bad : C.teal) : C.bad, s.up ? `${s.conns}/${CAP}` : 'ÇÖKTÜ', !s.up || over);
        if (s.up) { ctx.fillStyle = over ? C.bad : C.good; ctx.fillRect(X(p) - bw / 2 + 4, Y(p) + bh / 2 - 5, (bw - 8) * Math.min(1, s.conns / CAP), 3); } });
      box(P.pres, 'Presence', C.good, cfg2.naive ? 'saf mod' : `nabız ${cfg2.hb}s · x ${cfg2.x}s`);
      box(P.idg, 'ID gen', C.violet, cfg2.idStrategy === 'created_at' ? 'created_at' : cfg2.idStrategy === 'local' ? 'local seq' : 'snowflake');
      box(P.q, 'Sync queue', C.teal, 'inbox’lar'); box(P.kv, 'KV store', C.gold, String(city.kv.reduce((a, b) => a + b.length, 0)) + ' satır'); box(P.pn, 'PN', C.coral, String(city.s.push));
      // kullanıcılar
      const ur = Math.max(11, Math.min(18, W / 55));
      city.users.forEach((u, i) => {
        const p = P['u' + i], x = X(p), y = Y(p), tunnel = city.t < u.tunnelUntil;
        ctx.fillStyle = u.status === 'online' ? '#145a40' : '#2a3a3a'; ctx.strokeStyle = u.status === 'online' ? C.good : '#6b7f7c'; ctx.lineWidth = 2;
        if (tunnel || u.away) ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(x, y, ur, 0, 7); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = C.sand; ctx.fillText(u.name.slice(0, narrow ? 2 : 5), x, y);
        u.devices.forEach((d, k) => { ctx.fillStyle = d.on ? C.teal : '#4a5e5c'; ctx.fillRect(x + ur - 2 + k * 6, y - ur, 4, 7); });
        if (tunnel) { ctx.fillStyle = C.gold; ctx.fillText('tünel', x, y + ur + 8); }
        else if (u.away) { ctx.fillStyle = C.muted; ctx.fillText('çıktı', x, y + ur + 8); }
        else if (u.outbox.length) { ctx.fillStyle = C.bad; ctx.fillText('✉' + u.outbox.length, x, y + ur + 8); }
      });
      // uçuştaki mesajlar
      if (!api.reduced()) for (const f of city.flying) {
        const a = nodePos(P, f, f.path[f.hop]), b = nodePos(P, f, f.path[f.hop + 1]); if (!a || !b) continue;
        const k = Math.min(1, (f.k + acc) / HOP_T);
        ctx.fillStyle = f.path[1] === 'user' ? C.coral : f.m.ch[0] === 'g' ? C.violet : C.gold;
        ctx.beginPath(); ctx.arc(X(a) + (X(b) - X(a)) * k, Y(a) + (Y(b) - Y(a)) * k, 4, 0, 7); ctx.fill();
      }
      if (!run2 && city.t === 0) { ctx.fillStyle = '#041c20cc'; ctx.fillRect(0, H / 2 - 22, W, 44); ctx.fillStyle = C.sand; ctx.font = `700 ${fs + 2}px Rubik, sans-serif`; ctx.fillText('Ayarlarını yap ve “Vardiyayı başlat”a bas', W / 2, H / 2); }
    }
    drawHud();
    if (city.ended) finish();
    return { frame, destroy() { ro.disconnect(); } };
  }

  // ---------- Aşama 3 ----------
  const s3 = { n: 0, lazy: false };
  function stage3(root) {
    const hud = el('div', { class: 'simhud' });
    const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Kalabalık grupta durum olayları' });
    const sl = el('div', { class: 'sliders' });
    const msg = el('div', { class: 'goal', 'aria-live': 'polite' });
    root.append(el('p', { class: 'muted', text: 'Grupta saniyede (0,01 × üye) durum değişikliği olur. Fanout modunda her değişiklik diğer tüm üyelerin çift kanalına yayınlanır. Hedef: 100.000 üyede presence sunucusu saniyede 1.000 olayın altında kalsın.' }), hud, cv, sl, msg);
    const nb = el('b', {}); const inp = el('input', { type: 'range', min: 0, max: CROWD_N.length - 1, step: 1, value: s3.n, oninput: () => { s3.n = +inp.value; upd(); } });
    sl.append(el('label', {}, el('span', {}, 'Grup üye sayısı: ', nb), inp));
    const lz = el('input', { type: 'checkbox', checked: s3.lazy, onchange: () => { s3.lazy = lz.checked; upd(); } });
    sl.append(el('label', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, lz, el('span', {}, el('b', { text: 'Lazy fetch', style: { color: C.sand } }), el('small', { class: 'muted', text: ' (durumu yalnızca gruba girişte / elle yenilemede çek)' }))));
    function upd() {
      const n = CROWD_N[s3.n], ev = crowdEvents(n, s3.lazy), ok = ev < 1000;
      nb.textContent = n.toLocaleString('tr-TR');
      hud.innerHTML = '';
      hud.append(el('div', { class: 'stat' }, el('small', { text: 'Durum değişikliği/sn' }), el('b', { text: (0.01 * n).toLocaleString('tr-TR') })),
        el('div', { class: 'stat ' + (ok ? 'good' : 'bad') }, el('small', { text: s3.lazy ? 'Sorgu/sn (giriş + yenileme)' : 'Yayılan olay/sn' }), el('b', { text: Math.round(ev).toLocaleString('tr-TR') })));
      msg.textContent = s3.lazy ? (n === 100000 ? 'Lazy fetch ile yayın yok; yalnızca gruba giren ya da listeyi yenileyen üyeler durum sorguluyor. Presence rahat!' : 'Lazy fetch açık. Şimdi üye sayısını 100.000’e çıkar.')
        : ok ? 'Küçük grupta her çift kanala yayınlamak sorun değil (bölümdeki 3 arkadaşlı örnek gibi).' : `Her değişiklik ${(n - 1).toLocaleString('tr-TR')} olay doğuruyor: presence sunucusu kırmızıda!`;
      if (n === 100000 && s3.lazy) mark('s3');
    }
    let ctx, W, H; const resize = () => { ({ ctx, w: W, h: H } = fitCanvas(cv, (cv.clientWidth || 600) < 560 ? .9 : .42, 380)); };
    const ro = new ResizeObserver(resize); ro.observe(cv); resize();
    const pulses = []; let tAcc = 0;
    const rr = rng(99);
    function frame(dt) {
      const n = CROWD_N[s3.n], ev = crowdEvents(n, s3.lazy), dots = Math.min(160, 12 + Math.round(Math.log10(n) * 35));
      ctx.clearRect(0, 0, W, H);
      const cx = W * .38, cy = H / 2, R = Math.min(W * .3, H * .42);
      tAcc += dt; if (tAcc > .45 && !api.reduced()) { tAcc = 0; pulses.push({ i: Math.floor(rr() * dots), t: 1, lazy: s3.lazy }); }
      ctx.strokeStyle = 'rgba(255,107,74,.16)'; ctx.lineWidth = 1;
      for (const p of pulses) {
        const a = p.i / dots * 6.283, x0 = cx + Math.cos(a) * R, y0 = cy + Math.sin(a) * R;
        if (!p.lazy) { ctx.strokeStyle = `rgba(255,107,74,${p.t * .35})`; for (let j = 0; j < dots; j += Math.max(1, Math.floor(dots / 60))) { const b = j / dots * 6.283; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(cx + Math.cos(b) * R, cy + Math.sin(b) * R); ctx.stroke(); } }
        else { ctx.strokeStyle = `rgba(94,230,168,${p.t * .8})`; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(cx, cy); ctx.stroke(); }
        p.t -= dt * 1.2;
      }
      for (let i = pulses.length - 1; i >= 0; i--) if (pulses[i].t <= 0) pulses.splice(i, 1);
      for (let i = 0; i < dots; i++) { const a = i / dots * 6.283; ctx.fillStyle = (i * 7) % 5 ? C.good : '#4a5e5c'; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 3, 0, 7); ctx.fill(); }
      const bad = ev >= 1000;
      ctx.fillStyle = bad ? '#5a1a24' : '#0d3b41'; ctx.strokeStyle = bad ? C.bad : C.good; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(cx - 44, cy - 18, 88, 36, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.sand; ctx.font = `600 ${Math.max(11, Math.min(13, W / 60))}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Presence', cx, cy);
      // olay/sn ölçeği (log)
      const mx = W * .76, mw = Math.min(40, W * .06), top = H * .1, mh = H * .8, lg = v => Math.min(1, Math.log10(Math.max(1, v)) / 9);
      ctx.fillStyle = '#00000050'; ctx.fillRect(mx, top, mw, mh);
      ctx.fillStyle = bad ? C.bad : C.good; const fh = mh * lg(ev); ctx.fillRect(mx, top + mh - fh, mw, fh);
      const ty = top + mh - mh * lg(1000); ctx.strokeStyle = C.gold; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(mx - 6, ty); ctx.lineTo(mx + mw + 6, ty); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.gold; ctx.textAlign = 'left'; ctx.fillText('1.000/sn', mx + mw + 8, ty);
      ctx.fillStyle = C.muted; ctx.fillText('olay/sn', mx - 4, top - 10);
    }
    upd();
    return { frame, destroy() { ro.disconnect(); } };
  }

  let last = performance.now(), raf = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    try { stageObj && stageObj.frame(dt); } catch (e) { console.error(e); cancelAnimationFrame(raf); }
  }
  show('s1');
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); if (stageObj) stageObj.destroy(); };
}
