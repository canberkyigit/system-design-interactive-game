// Serbest atölye simülasyon motoru (DOM'suz, saf fonksiyonlar).
// Model: kullanıcı → (DNS) → LB → web → cache / DB master(shard) → replika; web → oturum deposu, kuyruk → worker; kullanıcı → CDN → origin.
// Sayılar öğretici, stilize değerlerdir; amaç gerçek ölçüm değil, kitaptaki nedensellikleri hissettirmek.

export const TYPES = {
  user:    { n: 'Kullanıcılar', kind: 'user', cap: Infinity, lat: 0, cost: 0, d: 'Trafiğin kaynağı (silinemez)' },
  dns:     { n: 'DNS', kind: 'dns', cap: Infinity, lat: 0, cost: 20, d: 'Alan adını IP’ye çevirir' },
  mono:    { n: 'Tek sunucu', kind: 'server', cap: 250, lat: 30, cost: 200, d: 'Web + veritabanı aynı makinede' },
  lb:      { n: 'Load balancer', kind: 'lb', cap: 20000, lat: 1, cost: 300, d: 'Trafiği sağlıklı sunuculara dağıtır' },
  web:     { n: 'Web sunucusu', kind: 'server', cap: 500, lat: 20, cost: 250, d: 'Uygulama mantığı' },
  cache:   { n: 'Cache', kind: 'cache', cap: 20000, lat: 1, cost: 250, d: 'Sık okunan veriyi bellekte tutar' },
  db:      { n: 'DB master', kind: 'db', cap: 600, lat: 8, cost: 700, d: 'Yazmalar buraya. Birden fazla = shard' },
  replica: { n: 'DB replika', kind: 'db', cap: 1000, lat: 8, cost: 500, d: 'Okumaları üstlenir, master düşerse terfi eder' },
  cdn:     { n: 'CDN', kind: 'cdn', cap: 500000, lat: 15, cost: 400, d: 'Statik içeriği kullanıcıya yakın sunar' },
  storage: { n: 'Nesne deposu', kind: 'storage', cap: 5000, lat: 40, cost: 100, d: 'Görseller/dosyalar (S3 benzeri)' },
  kv:      { n: 'Oturum deposu', kind: 'kv', cap: 20000, lat: 1, cost: 200, d: 'Paylaşılan oturum verisi: stateless web' },
  queue:   { n: 'Mesaj kuyruğu', kind: 'queue', cap: 20000, lat: 2, cost: 150, d: 'Uzun işleri asenkron yapar' },
  worker:  { n: 'Worker', kind: 'worker', cap: 40, lat: 0, cost: 200, d: 'Kuyruktaki işleri tüketir (iş/sn)' },
  monitor: { n: 'Log ve metrik', kind: 'monitor', cap: Infinity, lat: 0, cost: 150, d: 'Gözlemlenebilirlik ve otomasyon' },
};

// İzinli bağlantılar (yönlü). Ters yönde çizilirse otomatik çevrilir.
export const LINKS = {
  user: ['dns', 'lb', 'web', 'mono', 'cdn'],
  dns: ['lb', 'web', 'mono'],
  lb: ['web', 'mono'],
  web: ['cache', 'db', 'kv', 'queue', 'storage', 'monitor'],
  mono: ['cache', 'queue', 'kv', 'storage', 'monitor'],
  db: ['replica', 'monitor'],
  cdn: ['web', 'lb', 'mono', 'storage'],
  queue: ['worker', 'monitor'],
  worker: ['db', 'storage', 'monitor'],
  cache: ['monitor'], replica: ['monitor'], kv: ['monitor'], storage: ['monitor'],
};
export function canLink(a, b) { return b === 'monitor' ? a !== 'user' && a !== 'monitor' : (LINKS[a] || []).includes(b); }

export const DEFAULT_PARAMS = { dau: 1e5, rpd: 20, read: 0.9, statics: 3, jobs: 0, hit: 0.8, peak: 2 };
// Dışarıdan gelen (içe aktarılan / kayıtlı) parametreleri güvenli aralığa çek: NaN, negatif, %100 üstü olmasın.
const PR = { dau: [1e3, 5e7], rpd: [5, 100], read: [0.5, 0.99], statics: [0, 10], jobs: [0, 2], hit: [0.5, 0.95], peak: [1, 10] }; // kaydırıcı aralıkları
export function cleanParams(P0) {
  const P = { ...DEFAULT_PARAMS };
  for (const k in PR) { const v = Number(P0 && P0[k]); if (P0 && P0[k] != null && Number.isFinite(v)) P[k] = Math.max(PR[k][0], Math.min(PR[k][1], v)); }
  return P;
}

const lat = (t, u) => t.lat / (1 - Math.min(u, 0.9)) + (u > 1 ? 400 * Math.min(3, u - 1) + 200 : 0);
const avg = (arr, f) => arr.length ? arr.reduce((a, x) => a + f(x), 0) / arr.length : 0;

export function simulate(model, P0, dead = new Set()) {
  const P = cleanParams(P0);
  const nodes = (model && model.nodes) || [], edges = (model && model.edges) || [];
  const N = {}; nodes.forEach(n => N[n.id] = n);
  const out = {}; nodes.forEach(n => out[n.id] = []);
  edges.forEach(([a, b]) => { if (N[a] && N[b] && canLink(N[a].type, N[b].type) && !out[a].includes(b)) out[a].push(b); });
  const alive = id => !dead.has(id);
  const ty = id => N[id].type;
  const nb = (id, ...types) => out[id].filter(x => types.includes(ty(x)));
  const load = {}; nodes.forEach(n => load[n.id] = 0);

  const Q = P.dau * P.rpd / 86400 * P.peak;           // tepe dinamik QPS
  const R = Q * P.read, W = Q - R, S = Q * P.statics, J = W * P.jobs;
  const user = nodes.find(n => n.type === 'user');
  const notes = new Set(); const warn = [];
  let lost = 0, sessionLoss = 0;                        // kaybedilen dinamik pay
  const servers = {};                                   // web/mono id -> pay (0..1)
  const via = {};                                       // web/mono id -> [[lb id | null, pay]]
  const addSrv = (id, x, l = null) => { servers[id] = (servers[id] || 0) + x; (via[id] = via[id] || []).push([l, x]); };
  const lbIn = {};
  const hasKv = s => nb(s, 'kv').length > 0;           // oturumu paylaşılan depoda tutuyor mu (stateless)?

  // 0) Statik içerik CDN'den mi gelecek? (LB yükünü doğru hesaplamak için önce bakılır)
  const cdns = user ? nb(user.id, 'cdn') : [];
  const liveCdn = cdns.filter(alive);
  const staticViaCdn = S > 0 && liveCdn.length > 0;

  // 1) Giriş noktaları
  const entries = [];
  if (user) for (const t of out[user.id]) {
    if (ty(t) === 'dns') { const tg = nb(t, 'lb', 'web', 'mono'); for (const u of tg) entries.push({ via: t, to: u }); if (!tg.length) entries.push({ via: t, to: null }); }
    else if (ty(t) !== 'cdn') entries.push({ via: null, to: t });
  }
  if (!entries.length) notes.add('noentry');
  const share = entries.length ? 1 / entries.length : 0;
  let lbShare = 0; const lbs = new Set(), allLbs = new Set(); const monoPool = new Set(); // lbs: trafik alabilen LB'ler
  for (const e of entries) {
    if (e.to && ty(e.to) === 'mono') monoPool.add(e.to);
    if (e.to && ty(e.to) === 'lb') allLbs.add(e.to);
    if (e.via && !alive(e.via)) { lost += share; continue; }
    if (!e.to) { lost += share; continue; }
    if (ty(e.to) === 'lb') { lbShare += share; lbs.add(e.to); }
    else if (alive(e.to)) addSrv(e.to, share);
    else lost += share;                                 // sağlık kontrolü yok: ölü sunucunun payı kaybolur
  }
  allLbs.forEach(l => nb(l, 'mono').forEach(m => monoPool.add(m)));
  const liveLbs = [...lbs].filter(alive);
  if (lbShare) { if (liveLbs.length) liveLbs.forEach(l => lbIn[l] = lbShare / liveLbs.length); else lost += lbShare; }
  for (const l of liveLbs) {
    const pool = nb(l, 'web', 'mono'); const ok = pool.filter(alive);
    load[l] += lbIn[l] * (Q + (staticViaCdn ? 0 : S));
    if (!ok.length) { lost += lbIn[l]; continue; }
    ok.forEach(s => addSrv(s, lbIn[l] / ok.length, l)); // sağlık kontrolü: yalnızca ayaktaki sunuculara
    const deadOnes = pool.length - ok.length;
    if (deadOnes && ok.some(s => !hasKv(s))) sessionLoss += lbIn[l] * deadOnes / pool.length; // stateful: düşen sunucunun oturumları kaybolur
  }
  const srvIds = Object.keys(servers);
  if (srvIds.length > 1 && srvIds.some(s => !hasKv(s))) notes.add('stateful');

  // 2) Statik içerik
  let staticLost = 0;
  if (staticViaCdn) {
    liveCdn.forEach(c => load[c] += S / liveCdn.length);
    const origins = [...new Set(liveCdn.flatMap(c => nb(c, 'web', 'lb', 'mono', 'storage')))].filter(alive);
    if (origins.length) origins.forEach(o => load[o] += S * 0.05 / origins.length); else staticLost = 0.05; // cache kaçırmaları origin'e gider
  }

  // 3) Sunucular, veri katmanı, kuyruk
  const per = {}; // sunucu id -> ayrıntı
  // Her DB master bir shard'dır; verinin tamamı tüm shard'ların birleşimidir. Bir sunucu bağlı olmadığı shard'daki veriye ulaşamaz.
  const allMasters = [...new Set(srvIds.flatMap(s => ty(s) === 'web' ? nb(s, 'db') : []))];
  const nSh = allMasters.length || 1; let partial = false;
  let jobsOk = 0, jobsTotal = 0, inlineJobs = false, backlog = false, noDb = false, failover = false, kvDown = false;
  const qLoad = {};
  for (const s of srvIds) {
    const x = servers[s]; const t = ty(s);
    load[s] += x * (R + W);
    let stor = [];
    if (S > 0 && !staticViaCdn) { stor = nb(s, 'storage').filter(alive); if (stor.length) { stor.forEach(o => load[o] += x * S / stor.length); load[s] += x * S * 0.05; } else load[s] += x * S * 0.2; }
    const kvs = nb(s, 'kv').filter(alive); kvs.forEach(k => load[k] += x * Q / kvs.length);
    const sessDown = hasKv(s) && !kvs.length;           // oturum deposu var ama hepsi çökmüş: oturum okunamaz
    if (sessDown) kvDown = true;
    // işler
    if (J > 0) {
      jobsTotal += x * J;
      const qs = nb(s, 'queue');
      if (qs.length) { const lq = qs.filter(alive); if (lq.length) { lq.forEach(q => { load[q] += x * J / lq.length; qLoad[q] = (qLoad[q] || 0) + x * J / lq.length; }); jobsOk += x * J; } }
      else { inlineJobs = true; load[s] += x * J * 8; jobsOk += x * J; }
    }
    const caches = nb(s, 'cache').filter(alive);
    const missR = caches.length ? x * R * (1 - P.hit) : x * R;   // cache-aside: yalnızca ıskalar DB'ye gider
    caches.forEach(c => load[c] += x * R / caches.length);
    const common = { caches, x, stor, sessDown, inline: J > 0 && !nb(s, 'queue').length };
    if (t === 'mono') { load[s] += missR * 0.5 + x * W; per[s] = { ...common, mono: true }; continue; } // mono: veritabanı işi de aynı makinede
    const masters = nb(s, 'db');
    if (!masters.length) { noDb = true; per[s] = { ...common, noDb: true }; continue; }
    if (masters.length < allMasters.length) partial = true;
    const shards = masters.map(m => {
      const reps = nb(m, 'replica').filter(alive);
      const rr = missR / nSh, ww = x * W / nSh;
      if (alive(m)) {
        load[m] += ww * 2;
        if (reps.length) reps.forEach(r => load[r] += rr / reps.length); else load[m] += rr; // replika yoksa okumalar da master'a
        return { m, reps, primary: m, ok: true };
      }
      if (reps.length) { failover = true; const p = reps[0]; load[p] += ww * 2; reps.forEach(r => load[r] += rr / reps.length); return { m, reps, primary: p, ok: true, promoted: true }; }
      return { m, reps, ok: false };                    // bu shard'ın verisine erişilemiyor
    });
    per[s] = { ...common, shards };
  }
  // worker'lar
  for (const q in qLoad) {
    const ws = nb(q, 'worker').filter(alive); const cap = ws.length * TYPES.worker.cap;
    ws.forEach(w => load[w] += qLoad[q] / ws.length);
    if (qLoad[q] > cap + 1e-9) backlog = true;
  }

  // 4) Kullanım oranları
  const util = {}; const pass = {}; const L = {};
  for (const n of nodes) {
    const T = TYPES[n.type]; const u = T.cap === Infinity ? 0 : load[n.id] / T.cap;
    util[n.id] = dead.has(n.id) ? 0 : u;
    pass[n.id] = dead.has(n.id) ? 0 : (n.type === 'worker' || n.type === 'queue') ? 1 : Math.min(1, u > 0 ? 1 / u : 1);
    L[n.id] = lat(T, util[n.id]);
  }

  // Birden çok "tek sunucu": her birinin kendi veritabanı var, veri sunucular arasında bölünmüş durumda.
  const monoSplit = monoPool.size > 1;
  const monoData = monoSplit ? [...monoPool].filter(alive).length / monoPool.size : 1;

  // 5) Başarı ve gecikme (gecikme yalnızca başarılı isteklerin ortalaması)
  let succ = 0, latSum = 0, stOk = 0, stLat = 0;
  for (const s of srvIds) {
    const p = per[s]; const x = p.x;
    const lbF = via[s].reduce((a, [l, w]) => a + w * (l ? pass[l] : 1), 0) / x;   // bu sunucuya gelen trafiğin LB'den geçebilen payı
    const lbLat = via[s].some(([l]) => l) ? 1 : 0;
    const base = pass[s] * lbF;
    const baseLat = 20 + lbLat + L[s] + (hasKv(s) ? 1 : 0);
    // statik (CDN yoksa sunucu / nesne deposu verir)
    const stP = p.stor.length ? avg(p.stor, o => pass[o]) : 1;
    stOk += x * base * stP; stLat += x * base * stP * (L[s] + (p.stor.length ? avg(p.stor, o => L[o]) : 0));
    if (p.sessDown || p.noDb) continue;
    const cP = p.caches.length ? avg(p.caches, c => pass[c]) : 1, cL = p.caches.length ? 1 : 0;
    const jobLat = p.inline ? P.jobs * 300 : 0;
    if (p.mono) {
      const ok = base * monoData;
      succ += x * ok; latSum += x * ok * (baseLat + jobLat * (1 - P.read)); continue;
    }
    // her shard verinin 1/n'ini tutar: başarısı ve gecikmesi ayrı ayrı hesaplanır
    let rS = 0, rLS = 0, wS = 0, wLS = 0; const n = nSh;
    const hit = p.caches.length ? P.hit : 0;
    for (const sh of p.shards) {
      if (!sh.ok) continue;
      const rNodes = sh.reps.length ? sh.reps : [sh.primary];
      const dbP = avg(rNodes, r => pass[r]), dbL = avg(rNodes, r => L[r]);
      const hitOk = hit * cP, missOk = (1 - hit) * cP * dbP;
      rS += (hitOk + missOk) / n; rLS += (hitOk * cL + missOk * (cL + dbL)) / n;
      wS += pass[sh.primary] / n; wLS += pass[sh.primary] * L[sh.primary] / n;
    }
    const okR = base * rS, okW = base * wS;
    succ += x * (P.read * okR + (1 - P.read) * okW);
    latSum += x * base * (P.read * (rS * baseLat + rLS) + (1 - P.read) * (wS * (baseLat + jobLat) + wLS));
  }
  const dynOk = succ;
  succ = Math.max(0, Math.min(1, succ - sessionLoss));
  const dynLat = dynOk > 1e-9 ? latSum / dynOk : 0;
  // statik
  let sSucc = 1, sLat = 0;
  if (S > 0) {
    if (staticViaCdn) { sSucc = avg(liveCdn, c => pass[c]) * (1 - staticLost); sLat = avg(liveCdn, c => L[c]); }
    else { sSucc = Math.min(1, stOk); sLat = stOk > 1e-9 ? 80 + stLat / stOk : 0; } // origin uzak: +80 ms
  }
  const total = Math.max(0, Math.min(1, (Q * succ + S * sSucc) / (Q + S || 1))) || 0;
  const cost = nodes.reduce((a, n) => a + TYPES[n.type].cost, 0);
  const jobsLost = J > 0 ? Math.max(0, 1 - jobsOk / Math.max(1e-9, jobsTotal || J)) : 0;

  // 6) Uyarılar
  const reach = new Set(); if (user) { const st = [user.id]; while (st.length) { const c = st.pop(); if (reach.has(c)) continue; reach.add(c); out[c].forEach(x => st.push(x)); } }
  const mons = nodes.filter(n => n.type === 'monitor'), monitored = mons.some(n => reach.has(n.id));
  if (!entries.length) warn.push({ k: 'noentry', t: 'Kullanıcılar hiçbir sunucuya bağlı değil. Kullanıcılar → (DNS) → Load balancer → Web hattını kur.', lvl: 1, bad: true });
  if (entries.length && !srvIds.length) warn.push({ k: 'nosrv', t: 'Trafik hiçbir sunucuya ulaşmıyor: DNS ya da load balancer’ın arkasında çalışan bir sunucu yok.', lvl: 1, bad: true });
  if (noDb) warn.push({ k: 'nodb', t: 'Bir web sunucusunun veritabanı yok: okuma/yazmalar başarısız. Web → DB master bağla.', lvl: 1, bad: true });
  if (partial) warn.push({ k: 'partial', t: 'Bazı web sunucuları her DB master’a (shard’a) bağlı değil: verinin bir kısmını göremiyorlar ve o istekler başarısız. Her web sunucusunu tüm shard’lara bağla.', lvl: 1, bad: true });
  if (kvDown) warn.push({ k: 'kvdown', t: 'Oturum deposuna ulaşılamıyor: sunucular kimin giriş yaptığını bilemiyor, istekler başarısız. Oturum deposunu da yedekli kur.', lvl: 1, bad: true });
  if (monoSplit) warn.push({ k: 'monosplit', t: 'Birden fazla “Tek sunucu” var: her birinin veritabanı ayrı, yani veri sunuculara dağılmış ve kopyası yok. Web ve veri katmanını ayır: web sunucuları + ortak DB master.', lvl: 1, bad: true });
  const over = nodes.filter(n => util[n.id] > 1 && n.type !== 'worker');
  if (over.length) warn.push({ k: 'over', t: `Aşırı yük: ${over.map(n => TYPES[n.type].n).join(', ')}. Kapasiteyi aşan istekler düşüyor.`, lvl: 1, bad: true });
  if (notes.has('stateful')) warn.push({ k: 'stateful', t: 'Stateful web katmanı: oturum her sunucunun belleğinde. Bir sunucu düşerse kullanıcıları oturumdan atılır. Oturum deposu ekleyip web sunucularına bağla.', lvl: 1 });
  if (inlineJobs) warn.push({ k: 'inline', t: 'Uzun işler istek içinde çalışıyor: yazmalar yavaş, web sunucuları tıkanıyor. Mesaj kuyruğu + worker ekle.', lvl: 1 });
  if (backlog) warn.push({ k: 'backlog', t: 'Worker kapasitesi yetersiz: kuyruk birikiyor. Kullanıcı hata görmez ama işler gecikir; worker ekle.', lvl: 10 });
  if (jobsLost > 1e-9) warn.push({ k: 'jobslost', t: 'Kuyruk erişilemez durumda: arka plan işleri kayboluyor.', lvl: 10, bad: true });
  if (S > 0 && !staticViaCdn && Q > 50) warn.push({ k: 'nocdn', t: 'Statik içerik origin’den geliyor: uzak kullanıcılar için yavaş ve web sunucularına yük. CDN ekle.', lvl: 1 });
  if (failover) warn.push({ k: 'failover', t: 'Master düştü; bir replika master’a terfi etti. Sistem ayakta ama yeni replika eklemelisin.', lvl: 1 });
  if (!monitored) warn.push({ k: 'nomon', t: mons.length ? 'Log ve metrik bileşeni hiçbir şeye bağlı değil: boşta duran izleme hiçbir şey görmez. Sunuculardan ona bağlantı çiz.' : 'Log ve metrik yok: sorunları kullanıcılardan duyarsın. İzleme ekle.', lvl: 1 });
  const orphan = nodes.filter(n => !reach.has(n.id) && n.type !== 'monitor' && n.type !== 'user');
  if (orphan.length) warn.push({ k: 'orphan', t: `Bağlantısız: ${orphan.map(n => TYPES[n.type].n).join(', ')}. Trafik bu bileşenlere ulaşmıyor.`, lvl: 1 });

  return { lat: L, Q, R, W, S, J, succ, sSucc, total, dynLat, sLat, page: dynLat + (S > 0 ? sLat : 0), cost, load, util, pass, warn, stateful: notes.has('stateful'), backlog, inlineJobs, jobsLost, monitored, lost, sessionLoss, staticViaCdn };
}

// Her bileşeni tek tek düşürüp sistemin dayanıklılığını ölç.
export function chaos(model, P, base) {
  base = base || simulate(model, P);
  const res = [];
  for (const n of model.nodes) {
    if (n.type === 'user' || n.type === 'monitor') continue;
    const r = simulate(model, P, new Set([n.id]));
    res.push({ id: n.id, type: n.type, total: r.total, jobs: r.jobsLost > base.jobsLost + 1e-6 });
  }
  // DNS ve CDN yönetilen hizmetler sayılır (CDN çökerse istemci origin'e düşer); yine de etkileri listede görünür.
  // Tek başına düştüğünde arka plan işlerini kaybettiren bileşen (ör. tek kuyruk) de tek arıza noktasıdır.
  const spof = res.filter(r => r.type !== 'dns' && r.type !== 'cdn' && ((r.total < base.total - 0.05 && r.total < 0.95) || r.jobs));
  const worst = res.reduce((a, r) => (!a || r.total < a.total ? r : a), null);
  return { res, spof, worst };
}

export const fmtN = n => n >= 1e6 ? +(n / 1e6).toFixed(n < 1e7 ? 1 : 0) + 'M' : n >= 1e3 ? +(n / 1e3).toFixed(n < 1e4 ? 1 : 0) + 'K' : String(Math.round(n));

// Görevler: kitaptaki darboğazları sırayla deneyimlet.
export const CHALLENGES = [
  { id: 'ilk', t: 'İlk kullanıcılar', lvl: 1, p: { dau: 1e3, statics: 3, jobs: 0, read: 0.9 }, req: { succ: 0.99, budget: 500 },
    d: 'Pikselya yeni açıldı: 1.000 günlük kullanıcı. Ucuz ve çalışan en basit mimariyi kur.', hint: 'Tek bir sunucu bu yükü rahatça kaldırır. Erken optimizasyon da bir maliyettir.' },
  { id: 'spof', t: 'Tek arıza noktası kalmasın', lvl: 1, p: { dau: 1e5, statics: 3, jobs: 0, read: 0.9 }, req: { succ: 0.99, noSpof: true },
    d: '100 bin kullanıcı. Herhangi bir bileşen düştüğünde site ayakta kalmalı. Kaos testi her parçayı tek tek düşürecek.', hint: 'Her katmanda yedeklilik: birden fazla LB ve web sunucusu, replikalı veritabanı, paylaşılan oturum deposu (o da en az iki tane).' },
  { id: 'okuma', t: 'Okuma fırtınası', lvl: 1, p: { dau: 2e6, read: 0.95, statics: 0, jobs: 0 }, req: { succ: 0.99, lat: 90, budget: 2500 },
    d: 'Profiller viral oldu: istekler %95 okuma. Gecikme 90 ms altında, bütçe aylık $2.500.', hint: 'Aynı veriyi tekrar tekrar DB’den okumak pahalı. Sık okunanı bellekte tut.' },
  { id: 'statik', t: 'Dünyaya görsel servis et', lvl: 1, p: { dau: 1e6, statics: 8, jobs: 0, read: 0.9 }, req: { succ: 0.99, page: 120 },
    d: 'Her sayfada 8 görsel/JS/CSS dosyası var ve kullanıcılar her kıtada. Sayfa yükleme 120 ms altında olmalı.', hint: 'Statik içerik kullanıcıya yakın kenar sunuculardan gelmeli.' },
  { id: 'isler', t: 'Ağır fotoğraf işleri', lvl: 1, p: { dau: 5e5, read: 0.7, statics: 0, jobs: 1 }, req: { succ: 0.99, lat: 80, noBacklog: true },
    d: 'Her yüklemede filtre ve küçültme işi çalışıyor. Kullanıcı beklememeli, işler de birikmemeli.', hint: 'Uzun işler istekten ayrılmalı: üretici işi bırakır, tüketiciler kendi hızında işler.' },
  { id: 'shard', t: 'Yazma seli', lvl: 1, p: { dau: 1e7, read: 0.8, statics: 0, jobs: 0 }, req: { succ: 0.99, lat: 150 },
    d: '10 milyon kullanıcı ve %20 yazma. Tek master yazmaları kaldıramıyor.', hint: 'Replika yazmaya yardım etmez. Veriyi birden fazla master’a böl (her DB master bir shard).' },
  { id: 'kaos', t: 'Kaos maymunu', lvl: 1, p: { dau: 3e6, read: 0.9, statics: 3, jobs: 0 }, req: { succ: 0.99, noSpof: true, stateless: true, monitor: true },
    d: '3 milyon kullanıcı. Rastgele bir bileşen her an kapanabilir; sorunları da ilk sen görmelisin.', hint: 'N+1 kapasite: bir sunucu düşünce kalanlar yükü taşıyabilmeli. Stateless web ve izleme şart.' },
  { id: 'final', t: 'Büyük final: 10 milyon', lvl: 1, p: { dau: 1e7, read: 0.9, statics: 4, jobs: 0.5 }, req: { succ: 0.995, noSpof: true, page: 150, noBacklog: true, budget: 13000 },
    d: 'Her şey bir arada: 10 milyon kullanıcı, statik içerik, arka plan işleri. Aylık $13.000 bütçeyle.', hint: 'Seviye 1’in tüm dersleri: LB, stateless web, cache, CDN, kuyruk, shard + replika, izleme.' },
];

export function checkChallenge(ch, r, ch2) {
  const q = ch.req, rows = [];
  rows.push({ t: `Başarı oranı ≥ %${(q.succ * 100).toFixed(1).replace('.0', '')}`, ok: r.total >= q.succ - 1e-9, v: `%${(r.total * 100).toFixed(2)}` });
  if (q.lat) rows.push({ t: `İstek gecikmesi ≤ ${q.lat} ms`, ok: r.dynLat <= q.lat, v: `${Math.round(r.dynLat)} ms` });
  if (q.page) rows.push({ t: `Sayfa yükleme ≤ ${q.page} ms`, ok: r.page <= q.page, v: `${Math.round(r.page)} ms` });
  if (q.budget) rows.push({ t: `Maliyet ≤ $${q.budget.toLocaleString('tr-TR')}/ay`, ok: r.cost <= q.budget, v: `$${r.cost.toLocaleString('tr-TR')}` });
  if (q.noSpof) rows.push({ t: 'Tek arıza noktası yok (kaos testi)', ok: !!ch2 && ch2.spof.length === 0, v: ch2 ? (ch2.spof.length ? `${ch2.spof.length} SPOF` : 'yok') : '?' });
  if (q.noBacklog) rows.push({ t: 'Arka plan işleri birikmiyor ve istek içinde çalışmıyor', ok: !r.backlog && !r.inlineJobs && !(r.jobsLost > 1e-9), v: r.inlineJobs ? 'satır içi' : r.jobsLost > 1e-9 ? 'kayboluyor' : r.backlog ? 'birikiyor' : 'tamam' });
  if (q.stateless) rows.push({ t: 'Web katmanı stateless', ok: !r.stateful, v: r.stateful ? 'stateful' : 'stateless' });
  if (q.monitor) rows.push({ t: 'Log ve metrik bağlı', ok: !!r.monitored, v: r.monitored ? 'var' : 'yok' });
  return { rows, ok: rows.every(x => x.ok) };
}

// Hazır şablonlar (x,y: 1000×640 tuval)
export const TEMPLATES = {
  bos: { n: 'Boş tuval', nodes: [{ id: 'u', type: 'user', x: 80, y: 320 }], edges: [] },
  tek: { n: 'Tek sunucu', nodes: [{ id: 'u', type: 'user', x: 80, y: 320 }, { id: 'd', type: 'dns', x: 260, y: 140 }, { id: 's', type: 'mono', x: 460, y: 320 }], edges: [['u', 'd'], ['d', 's']] },
  klasik: { n: 'LB + 2 web + DB', nodes: [{ id: 'u', type: 'user', x: 80, y: 320 }, { id: 'd', type: 'dns', x: 230, y: 130 }, { id: 'lb', type: 'lb', x: 300, y: 320 }, { id: 'w1', type: 'web', x: 520, y: 220 }, { id: 'w2', type: 'web', x: 520, y: 420 }, { id: 'db', type: 'db', x: 760, y: 320 }],
    edges: [['u', 'd'], ['d', 'lb'], ['lb', 'w1'], ['lb', 'w2'], ['w1', 'db'], ['w2', 'db']] },
};
