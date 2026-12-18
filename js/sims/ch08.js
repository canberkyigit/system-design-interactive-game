// Seviye 8 görevi: ZıpLink Kontrol Odası. 180 tick boyunca kısalt, yönlendir, ayakta kal.
import { el, fitCanvas, C } from '../ui.js';

const ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
export function toBase62(n) { n = BigInt(n); if (n === 0n) return '0'; let s = ''; while (n > 0n) { s = ALPHA[Number(n % 62n)] + s; n /= 62n; } return s; }
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const ENC = new TextEncoder();
export function crc32(s) { let c = 0xFFFFFFFF; for (const b of ENC.encode(s)) c = CRC_T[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
const hex8 = n => n.toString(16).padStart(8, '0');

const TOTAL = 180;            // tick
const POST_BASE = 12, GET_MULT = 10;
const SRV_CAP = 40;           // paket / tick / sunucu
const DB_CAP = 100;           // DB işlemi / tick
const CACHE_MS = 2, DB_MS = 20;
const BROWSERS = 120, HOT = 30, B_TTL = 12;
const MINI_HEX = 3;           // hash modunda kod evreni 16^3 = 4096 (çakışmayı görmek için küçültüldü)
const BLOOM_M = 8192, BLOOM_K = 3;
const SEQ_START = 2009215674938n;
const EV = [
  { k: 'analytics', from: 50, to: 90, warn: 15, name: 'Analytics görevi', d: 'Pazarlama ekibi 40 saniye boyunca HER tıklamayı saymak istiyor (hedef ≥ %95).' },
  { k: 'viral', from: 105, to: 125, warn: 6, name: 'Viral link', d: 'Bir kısa kod patladı: tıklamalar 1,5 katına çıktı ve %60’ı tek koda gidiyor.' },
  { k: 'bot', from: 140, to: 155, warn: 6, name: 'Bot saldırısı', d: 'Tek bir IP’den saniyede +100 kısaltma isteği yağıyor.' },
];

export default function mount(host, api) {
  const hud = el('div', { class: 'simhud' });
  const conds = el('div', { class: 'simhud' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'URL kısaltıcı kontrol odası' });
  const evBox = el('div', { class: 'goal', 'aria-live': 'polite', style: { marginTop: '10px' } });
  const ctl = el('div', { class: 'simctl' });
  const set = el('div', { class: 'sliders' });
  const log = el('div', { class: 'log' });
  host.append(hud, conds, cv, evBox, ctl, set, log);

  // ---------- ayar kontrolleri ----------
  const seg = (name, opts, get, put) => {
    const wrap = el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } });
    const btns = opts.map(([v, t]) => el('button', { text: t, style: { minHeight: '44px', padding: '.3em .8em' }, onclick: () => { put(v); sync(); } }));
    wrap.append(...btns);
    const lab = el('label', {}, el('span', { text: name }), wrap);
    lab._sync = () => btns.forEach((b, i) => { const on = get() === opts[i][0]; b.className = on ? 'primary' : ''; b.setAttribute('aria-pressed', String(on)); b.disabled = !!(lab._dis && lab._dis()); });
    return lab;
  };
  const chk = (name, get, put, dis) => {
    const inp = el('input', { type: 'checkbox', onchange: () => { put(inp.checked); sync(); } });
    const lab = el('label', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, inp, el('span', { text: name }));
    lab._sync = () => { inp.checked = get(); inp.disabled = !!(dis && dis()); lab.style.opacity = inp.disabled ? .5 : 1; };
    return lab;
  };
  let S; // ayarlar
  const cacheIn = el('input', { type: 'range', min: 0, max: 600, step: 10, oninput: () => { S.cache = +cacheIn.value; trimCache(); sync(); } });
  const cacheB = el('b');
  const srvB = el('b', { style: { minWidth: '2ch', textAlign: 'center', fontSize: '20px' } });
  const controls = [
    seg('Kod üretimi', [['b62', 'Base 62'], ['hash', 'Hash + collision']], () => S.mode, v => S.mode = v),
    seg('ID stratejisi (base 62)', [['seq', 'Ardışık sayaç'], ['dist', 'Dağıtık (Bölüm 7)']], () => S.idStrat, v => S.idStrat = v),
    seg('Redirect tipi', [[301, '301 kalıcı'], [302, '302 geçici']], () => S.redirect, v => S.redirect = v),
    chk('Bloom filter (hash modu)', () => S.bloom, v => S.bloom = v, () => S.mode !== 'hash'),
    chk('Rate limiter (IP başına 5 POST/tick)', () => S.rl, v => S.rl = v),
    chk('Hile: DB kontrolünü atla (hash modu)', () => S.skip, v => S.skip = v, () => S.mode !== 'hash'),
  ];
  controls[1]._dis = () => S.mode !== 'b62';
  const cacheLab = el('label', {}, el('span', {}, 'Cache boyutu (LRU, kayıt) ', cacheB), cacheIn);
  const srvLab = el('label', {}, el('span', { text: 'Web sunucusu (stateless)' }), el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
    el('button', { text: '−', 'aria-label': 'Sunucu çıkar', style: { minWidth: '44px' }, onclick: () => { S.servers = Math.max(1, S.servers - 1); sync(); } }), srvB,
    el('button', { text: '+', 'aria-label': 'Sunucu ekle', style: { minWidth: '44px' }, onclick: () => { S.servers = Math.min(6, S.servers + 1); sync(); } })));
  set.append(controls[0], controls[1], controls[2], cacheLab, srvLab, controls[3], controls[4], controls[5]);
  function sync() { controls.forEach(c => c._sync()); cacheIn.value = S.cache; cacheB.textContent = S.cache; srvB.textContent = S.servers; drawHud(); }

  const startBtn = el('button', { class: 'primary', text: '▶ Başlat', onclick: () => toggleRun() });
  const speedBtn = el('button', { text: 'Hız ×1', onclick: () => { G.speed = G.speed === 1 ? 2 : G.speed === 2 ? 4 : 1; speedBtn.textContent = 'Hız ×' + G.speed; } });
  ctl.append(startBtn, speedBtn, el('button', { class: 'ghost', text: '↺ Baştan', onclick: () => reset() }), el('span', { class: 'muted', text: '1 tick = 1 sn (×1). Ayarları oyun sırasında da değiştirebilirsin.' }));

  // ---------- durum ----------
  let G;
  const lines = [];
  function say(m) { lines.push(m); if (lines.length > 60) lines.shift(); log.textContent = lines.slice(-9).join('\n'); log.scrollTop = 1e9; }
  function reset() {
    S = { mode: 'b62', idStrat: 'seq', redirect: 301, bloom: false, rl: false, skip: false, cache: 20, servers: 2 };
    G = { t: 0, run: false, done: false, speed: G ? G.speed : 1, acc: 0,
      byShort: new Map(), byLong: new Map(), codes: [], hot: [], cache: new Map(), bloom: new Uint8Array(BLOOM_M),
      browsers: Array.from({ length: BROWSERS }, () => new Map()), seq: SEQ_START, urlN: 0, botN: 0, lastId: null, ms: 500000,
      hist: new Uint32Array(1001), reqs: 0, hits: 0, lookups: 0, collisions: 0, wrong: 0, overTicks: 0, dropped: 0, posts: 0, invalid: 0,
      anaActual: 0, anaCaught: 0, postMs: 0, security: 100, cpu: 0, db: 0, p95tick: 0, viral: null, pk: [], flash: [], last: null, wonShown: false };
    lines.length = 0; say('Kontrol odasına hoş geldin. Ayarlarını yap ve “Başlat”a bas. Trafik yavaşça artacak.');
    // tohum: birkaç eski kayıt
    for (let i = 0; i < 40; i++) shortenOne(`https://ornek.test/eski/${i}`, true);
    startBtn.textContent = '▶ Başlat';
    sync(); drawEv(); drawConds();
  }

  // ---------- algoritmalar ----------
  const bloomIdx = code => { const r = []; for (let i = 0; i < BLOOM_K; i++) r.push(crc32(i + ':' + code) % BLOOM_M); return r; };
  const bloomAdd = code => bloomIdx(code).forEach(i => G.bloom[i] = 1);
  const bloomHas = code => bloomIdx(code).every(i => G.bloom[i]);
  function nextId(server) {
    if (S.idStrat === 'seq') { const id = G.seq; G.seq += 1n; return id; }
    // snowflake benzeri: (ms - custom epoch) << 22 | dc << 17 | makine << 12 | sequence
    // custom epoch oturumdan ~8 dk önce: ID’ler 7 karakterlik base 62 koda sığar
    G.ms = Math.max(G.ms + 1, 500000 + G.t * 1000);
    return (BigInt(G.ms) << 22n) | (1n << 17n) | (BigInt(server % 32) << 12n) | 0n;
  }
  function insert(code, long) { G.byShort.set(code, long); G.byLong.set(long, code); G.codes.push(code); if (G.hot.length < HOT) G.hot.push(code); }
  // dönüş: { code, dbOps, coll, existed, wrong }
  // dönüş: { code, dbOps, coll, existed, wrong, ms }  (ms: kısaltma gecikmesi; DB kontrolü 15 ms, yazma 20 ms, bloom 1 ms)
  function shortenOne(long, seed = false, server = 0) {
    let dbOps = 0, coll = 0, ms = 0;
    if (S.mode === 'b62') {
      dbOps++; ms += 15;                          // longURL zaten var mı?
      if (G.byLong.has(long)) return { code: G.byLong.get(long), dbOps, coll, existed: true, ms };
      const id = nextId(server); const code = toBase62(id); dbOps++; ms += 21; // ID + yeni satır
      if (G.byShort.has(code) && G.byShort.get(code) !== long) { G.wrong++; }
      insert(code, long); G.lastId = id;
      return { code, dbOps, coll, id, ms };
    }
    // hash + collision resolution
    let cand = long;
    for (let tries = 0; tries < 300; tries++) {
      const h = hex8(crc32(cand)); const code = h.slice(0, MINI_HEX);
      if (S.skip && !seed) {                      // kontrolsüz kayıt: çakışma fark edilmez
        const owner = G.byShort.get(code); let wrong = false;
        if (owner != null && owner !== long) { G.wrong++; wrong = true; }
        dbOps++; ms += 20; G.byShort.set(code, long); G.byLong.set(long, code); G.codes.push(code); bloomAdd(code);
        return { code, dbOps, coll, wrong, h, ms };
      }
      let maybe = true;
      if (S.bloom) { maybe = bloomHas(code); ms += 1; }
      if (maybe) {
        dbOps++; ms += 15; const owner = G.byShort.get(code);
        if (owner === long) return { code, dbOps, coll, existed: true, h, ms };
        if (owner != null) { coll++; cand = cand + '~'; continue; }
      }
      dbOps++; ms += 20; insert(code, long); bloomAdd(code);
      return { code, dbOps, coll, h, ms };
    }
    return { code: null, dbOps, coll, ms };
  }
  function cacheGet(code) { if (!G.cache.has(code)) return undefined; const v = G.cache.get(code); G.cache.delete(code); G.cache.set(code, v); return v; }
  function cachePut(code, v) { if (S.cache <= 0) return; G.cache.set(code, v); trimCache(); }
  function trimCache() { if (!G) return; while (G.cache.size > S.cache) G.cache.delete(G.cache.keys().next().value); }

  const evAt = t => EV.find(e => t >= e.from && t < e.to);
  const evNext = t => EV.find(e => t < e.from && t >= e.from - e.warn);
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- bir tick ----------
  function tick() {
    const t = G.t; const ev = evAt(t);
    const mult = Math.min(1, .35 + t / 40 * .65);
    let posts = Math.round(POST_BASE * mult * rnd(.94, 1.06));
    let gets = Math.round(POST_BASE * GET_MULT * mult * rnd(.94, 1.06) * (ev && ev.k === 'viral' ? 1.5 : 1));
    let bot = ev && ev.k === 'bot' ? 100 : 0;
    if (ev && ev.k === 'viral' && !G.viral) { G.viral = G.codes[G.codes.length - 1]; say(`VİRAL: ${G.viral} kodlu link her yerde paylaşılıyor!`); }
    if (!(ev && ev.k === 'viral')) G.viral = null;
    let botPass = bot; if (bot && S.rl) { botPass = 5; }
    // hot set yavaşça değişir
    if (G.codes.length > 50 && Math.random() < .5) G.hot[Math.floor(Math.random() * G.hot.length)] = G.codes[Math.floor(Math.random() * G.codes.length)];

    // 1) GET: tarayıcı cache (301) ya da servise
    const svcGets = []; let skipped = 0;
    for (let i = 0; i < gets; i++) {
      if (!G.codes.length) break;
      const b = Math.floor(Math.random() * BROWSERS); const r = Math.random(); let code;
      if (G.viral && r < .6) code = G.viral;
      else if (r < .02) code = 'zz' + Math.floor(Math.random() * 1e5).toString(36);     // geçersiz kod
      else if (Math.random() < .75 && G.hot.length) code = G.hot[Math.floor(Math.random() * G.hot.length)];
      else code = G.codes[Math.floor(Math.random() * G.codes.length)];
      const bc = G.browsers[b]; const exp = bc.get(code);
      if (ev && ev.k === 'analytics') G.anaActual++;
      if (exp != null && exp > t) { skipped++; continue; }    // 301 tarayıcıda cache’li: servise hiç gelmez
      if (exp != null) bc.delete(code);
      svcGets.push({ b, code });
    }
    // 2) web yükü
    const load = posts + botPass + svcGets.length, cap = S.servers * SRV_CAP;
    const u = load / cap; G.cpu = u;
    let dropFrac = 0;
    if (u > .85 && u < 1 && t % 4 === 0) say(`Uyarı: web CPU %${Math.round(u * 100)}. Sunucu eklemezsen yakında %100!`);
    if (u >= 1) { G.overTicks++; dropFrac = 1 - cap / load; if (G.overTicks === 1 || t % 5 === 0) say(`CPU %100! ${load} istek, kapasite ${cap}. İstekler düşüyor.`); }
    // 3) POST’lar
    let dbOps = 0, coll = 0; let lastRes = null; const postSamples = [];
    const runPost = (long, isBot, srv) => {
      if (Math.random() < dropFrac) { G.dropped++; return; }
      const r = shortenOne(long, false, srv); dbOps += r.dbOps; coll += r.coll; G.posts++; G.postMs += r.ms;
      if (r.wrong) { say(`YANLIŞ YÖNLENDİRME! ${r.code} artık iki farklı uzun URL’i gösteriyor.`); G.flash.push({ k: 'db', c: C.bad, t: 1 }); }
      if (!isBot) { lastRes = { long, ...r }; if (postSamples.length < 4) postSamples.push(r); }
    };
    for (let i = 0; i < posts; i++) { const again = Math.random() < .12 && G.codes.length > 40; const long = again ? [...G.byLong.keys()][Math.floor(Math.random() * Math.min(200, G.byLong.size))] : `https://ornek.test/sayfa/${++G.urlN}?ref=k${G.urlN % 7}`; runPost(long, false, i % S.servers); }
    for (let i = 0; i < botPass; i++) runPost(`https://spam.test/x${++G.botN}`, true, i % S.servers);
    if (bot && S.rl && t % 5 === 0) say(`Rate limiter: bot IP’sinin ${bot} isteğinden ${bot - botPass} tanesi 429 ile reddedildi.`);
    G.collisions += coll;
    if (lastRes && lastRes.code) {
      if (S.mode === 'b62') say(`POST ${lastRes.long.slice(8, 40)} → ${lastRes.existed ? 'zaten vardı: ' + lastRes.code : 'ID ' + lastRes.id + ' → ' + lastRes.code}`);
      else say(`POST ${lastRes.long.slice(8, 36)} → CRC32 ${lastRes.h || ''} → kod ${lastRes.code}${lastRes.coll ? ` (${lastRes.coll} çakışma, “~” eklendi)` : ''}${lastRes.existed ? ' (zaten vardı)' : ''}`);
    }
    // 4) servis GET’leri: cache → DB
    let hits = 0, miss = 0, inval = 0, dropG = 0;
    for (const g of svcGets) {
      if (Math.random() < dropFrac) { dropG++; continue; }
      G.lookups++;
      if (ev && ev.k === 'analytics') G.anaCaught++;      // servise gelen her tıklama sayılabilir
      let long = cacheGet(g.code);
      if (long !== undefined) hits++;
      else { miss++; dbOps++; long = G.byShort.get(g.code); if (long === undefined) { inval++; continue; } cachePut(g.code, long); }
      if (S.redirect === 301) G.browsers[g.b].set(g.code, t + B_TTL);
    }
    G.hits += hits; G.invalid += inval; G.dropped += dropG;
    // 5) gecikmeler
    const ud = dbOps / DB_CAP; G.db = ud;
    const webLat = 3 + 30 * Math.max(0, Math.min(1, u) - .6) / .4;
    const dbLat = ud <= .5 ? DB_MS : ud <= 1 ? DB_MS + 60 * (ud - .5) / .5 : 80 + 200 * (ud - 1);
    const add = (ms, n) => { if (n <= 0) return; G.hist[Math.min(1000, Math.round(ms))] += n; G.reqs += n; };
    add(1, skipped); add(webLat + CACHE_MS, hits); add(webLat + CACHE_MS + dbLat, miss); add(1000, dropG);
    const tickTot = skipped + hits + miss + dropG; const slowShare = (miss + dropG) / Math.max(1, tickTot);
    G.p95tick = dropG / Math.max(1, tickTot) > .05 ? 1000 : slowShare > .05 ? webLat + CACHE_MS + dbLat : webLat + CACHE_MS;
    if (ud > 1 && t % 4 === 0) say(`Veritabanı boğuluyor: ${dbOps} işlem/tick (kapasite ${DB_CAP}). ${S.cache < 60 ? 'Cache çok küçük olabilir.' : S.mode === 'hash' && !S.bloom ? 'Her aday kod için DB kontrolü pahalı.' : ''}`);
    // 6) tahminci
    if (t > 0 && t % 20 === 10 && S.mode === 'b62') {
      if (S.idStrat === 'seq' && G.lastId != null) { const guess = toBase62(G.lastId + 1n); G.security = Math.max(0, G.security - 10); say(`Tahminci: son kod ${toBase62(G.lastId)} → sıradakini tahmin etti: ${guess}. Ardışık ID = tahmin edilebilir kod! Güvenlik −10.`); }
      else say('Tahminci sıradaki kodu tahmin etmeye çalıştı ama dağıtık ID’ler +1 artmıyor. Başarısız.');
    }
    // animasyon paketleri
    G.last = { svc: svcGets.length, skipped, hits, miss, posts: posts + botPass, coll, postSamples, bot: botPass };
    spawnPackets(skipped, hits, miss, posts, botPass, coll);
    G.t++;
    if (G.t >= TOTAL) finish();
    drawHud(); drawEv(); drawConds();
  }

  function p95() { if (!G.reqs) return 0; const lim = G.reqs * .95; let c = 0; for (let i = 0; i <= 1000; i++) { c += G.hist[i]; if (c >= lim) return i; } return 1000; }
  function status() {
    const a = G.wrong === 0, b = p95() < 50, c = G.overTicks === 0;
    const anaDone = G.t >= EV[0].to; const ana = G.anaActual ? G.anaCaught / G.anaActual : 1; const d = ana >= .95;
    return { a, b, c, d, ana, anaDone, n: [a, b, c, d].filter(Boolean).length };
  }
  function finish() {
    G.run = false; G.done = true; startBtn.textContent = '▶ Başlat'; startBtn.disabled = true;
    const s = status(); const stars = s.n === 4 ? 3 : s.n === 3 ? 2 : s.n === 2 ? 1 : 0;
    say(`OTURUM BİTTİ: ${s.n}/4 koşul → ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}. p95 ${p95()} ms, ${G.collisions} çözülen çakışma, ${G.wrong} hatalı eşleme, güvenlik ${G.security}.`);
    if (s.n >= 3) api.win(`ZıpLink ayakta! ${s.n}/4 koşul (${'★'.repeat(stars)}). ${G.security < 100 ? 'Not: ardışık ID’ler kodları tahmin edilebilir yaptı.' : ''}`);
    else {
      const tips = [];
      if (!s.a) tips.push('hatalı eşleme: hash modunda DB kontrolünü atlama');
      if (!s.c) tips.push('CPU %100: yük artmadan önce sunucu ekle, bot saldırısında rate limiter aç');
      if (!s.b) tips.push('p95 yüksek: cache’i büyüt, CPU ve DB’yi taşırma');
      if (!s.d) tips.push('analytics düşük: görev başlamadan ~12 sn önce 302’ye geç');
      say('İpuçları: ' + tips.join('; ') + '.');
      api.toast('En az 3 koşul gerekli. ' + (tips[0] ? tips[0][0].toUpperCase() + tips[0].slice(1) + '.' : ''));
    }
    drawEv();
  }
  function toggleRun() {
    if (G.done) return;
    G.run = !G.run; startBtn.textContent = G.run ? '❚❚ Duraklat' : '▶ Devam';
    if (G.run && G.t === 0) say('Trafik başladı. CPU, DB ve p95’i izle; olay radarını takip et.');
  }

  // ---------- HUD ----------
  const stat = (l, v, cls = '') => el('div', { class: 'stat ' + cls }, el('small', { text: l }), el('b', { text: v }));
  function drawHud() {
    if (!G) return;
    const p = p95(), hr = G.lookups ? Math.round(G.hits / G.lookups * 100) : 0;
    hud.replaceChildren(stat('Süre', `${G.t}/${TOTAL}`), stat('Web CPU', Math.round(Math.min(1, G.cpu) * 100) + '%', G.cpu >= 1 ? 'bad' : G.cpu > .85 ? 'bad' : 'good'),
      stat('DB yükü', Math.round(G.db * 100) + '%', G.db > .75 ? 'bad' : 'good'), stat('p95 (oturum)', p + ' ms', p >= 50 ? 'bad' : 'good'),
      stat('Cache hit', hr + '%'), stat('Kısaltma ort.', (G.posts ? Math.round(G.postMs / G.posts) : 0) + ' ms'), stat('Çözülen collision', String(G.collisions)), stat('Kayıt', String(G.byShort.size)), stat('Güvenlik', String(G.security), G.security < 100 ? 'bad' : ''));
  }
  function drawConds() {
    const s = status(); const anaNow = G.t >= EV[0].from;
    const chip = (ok, txt, pend) => el('span', { class: 'chip', style: { borderColor: pend ? C.line : ok ? C.good : C.bad, color: pend ? C.muted : ok ? C.good : C.bad } }, (pend ? '… ' : ok ? '✓ ' : '✗ ') + txt);
    conds.replaceChildren(chip(s.a, 'Hatalı eşleme yok'), chip(s.b, 'p95 < 50 ms'), chip(s.c, 'CPU hiç %100 olmadı'),
      chip(s.d, `Analytics ≥ %95${anaNow ? ` (%${Math.round(s.ana * 100)})` : ''}`, !anaNow));
  }
  function drawEv() {
    if (G.done) { const s = status(); evBox.innerHTML = `<b>Oturum bitti:</b> ${s.n}/4 koşul. ${s.n >= 3 ? 'Görev tamam!' : 'Yeniden dene: “↺ Baştan”.'}`; return; }
    const e = evAt(G.t), n = evNext(G.t);
    let h = '';
    if (e) h = `<b>${e.name} (${e.to - G.t} sn kaldı):</b> ${e.d}`;
    else if (n) h = `<b>Olay radarı: ${n.from - G.t} sn sonra ${n.name}.</b> ${n.d}${n.k === 'analytics' ? ' İpucu: 301 cevapları tarayıcılarda ~12 sn cache’li kalır.' : ''}`;
    else if (G.t === 0) h = '<b>Hazırlık:</b> Trafik %35’ten başlayıp ilk 40 saniyede %100’e çıkacak (12 POST + 120 GET / tick). Her web sunucusu 40 paket/tick taşır; DB 100 işlem/tick.';
    else h = `<b>Normal trafik.</b> ${G.t < 40 ? 'Yük artıyor: CPU %85’i geçerse sunucu ekle.' : 'Göstergeler yeşil kalsın.'}`;
    evBox.innerHTML = h;
  }

  // ---------- çizim ----------
  let ctx, W, H;
  const resize = () => { ({ ctx, w: W, h: H } = fitCanvas(cv, (cv.clientWidth || 600) < 640 ? .9 : .5, 440)); };
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();
  function lay() {
    const bw = Math.max(58, W * .12), pad = bw * .5 + 3;
    const x = f => pad + f * (W - 2 * pad), y = f => f * H;
    const N = { br: { x: x(0), y: y(.5) }, rl: { x: x(.16), y: y(.5) }, lb: { x: x(.29), y: y(.5) }, cache: { x: x(.76), y: y(.22) }, db: { x: x(.76), y: y(.72) },
      gen: { x: x(.47), y: y(.9) }, bloom: { x: x(1), y: y(.72) }, tgt: { x: x(1), y: y(.16) } };
    N.srv = []; const n = S.servers, top = .14, bot = .74;
    for (let i = 0; i < n; i++) N.srv.push({ x: x(.47), y: y(n === 1 ? .44 : top + (bot - top) * i / (n - 1)) });
    return N;
  }
  function spawnPackets(skipped, hits, miss, posts, bot, coll) {
    if (api.reduced()) return;
    const N = lay(); const dur = 1 / G.speed; const tot = skipped + hits + miss;
    const k = Math.min(1, 12 / Math.max(1, tot));
    const add = (path, color, n, end) => { for (let i = 0; i < Math.round(n); i++) G.pk.push({ path, color, end, d: -Math.random() * dur * .9, sp: 1.6 / dur }); };
    const s = () => N.srv[Math.floor(Math.random() * N.srv.length)];
    const pre = S.rl ? [N.br, N.rl, N.lb] : [N.br, N.lb];
    add([N.br, N.tgt], C.good, skipped * k);
    for (let i = 0; i < Math.round(hits * k); i++) add([...pre, s(), N.cache], C.coral, 1, C.good);
    for (let i = 0; i < Math.round(miss * k); i++) add([...pre, s(), N.cache, N.db], C.coral, 1, C.gold);
    for (let i = 0; i < Math.min(4, posts); i++) { const sv = s(); add(S.mode === 'b62' ? [...pre, sv, N.gen, N.db] : S.bloom ? [...pre, sv, N.gen, N.bloom, N.db] : [...pre, sv, N.gen, N.db], C.blue, 1); }
    if (bot) add(S.rl ? [N.br, N.rl] : [...pre, s(), N.gen, N.db], C.violet, Math.min(8, bot / 6));
    if (coll) G.flash.push({ k: 'db', c: C.bad, t: .8 });
  }
  function box(p, w, h, label, color, sub, hot) {
    ctx.fillStyle = hot ? '#5a1a24' : '#0d3b41'; ctx.strokeStyle = hot ? C.bad : color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - h / 2, w, h, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.sand; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.fillText(label, p.x, p.y - (sub ? fs * .45 : 0));
    if (sub) { ctx.fillStyle = C.muted; ctx.font = `${fs - 2}px Rubik, sans-serif`; ctx.fillText(sub, p.x, p.y + fs * .65); }
  }
  let fs = 12;
  function bar(x, y, w, v, col) { ctx.fillStyle = '#ffffff18'; ctx.fillRect(x, y, w, 5); ctx.fillStyle = col; ctx.fillRect(x, y, w * Math.min(1, v), 5); }
  let raf = 0, last = performance.now(), tt = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now; tt += dt;
    if (G.run && !G.done) { G.acc += dt * G.speed; while (G.acc >= 1 && G.run) { G.acc -= 1; try { tick(); } catch (e) { console.error(e); G.run = false; } } }
    if (!W) return;
    const N = lay(); fs = Math.max(10, Math.min(13, W / 62));
    const bw = Math.max(58, W * .12), bh = Math.max(30, Math.min(40, H * .1));
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 1.5;
    const ln = (a, b, dash) => { ctx.setLineDash(dash ? [5, 5] : []); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); };
    if (S.rl) { ln(N.br, N.rl); ln(N.rl, N.lb); } else ln(N.br, N.lb);
    ln(N.br, N.tgt, true);
    N.srv.forEach(s => { ln(N.lb, s); ln(s, N.cache); ln(s, N.db); ln(s, N.gen); });
    ln(N.cache, N.db); ln(N.gen, N.db); if (S.mode === 'hash' && S.bloom) { ln(N.gen, N.bloom); ln(N.bloom, N.db); }
    // düğümler
    box(N.br, bw, bh * 1.6, W < 500 ? 'Tarayıcı' : 'Tarayıcılar', C.sand, S.redirect === 301 ? '301 cache’li' : '302');
    if (S.rl) box(N.rl, bw * .7, bh, 'Rate lim.', C.coral);
    box(N.lb, bw * .7, bh, 'LB', C.teal);
    const flashing = k => G.flash.some(f => f.k === k);
    const sh = N.srv.length > 1 ? Math.min(bh, Math.abs(N.srv[1].y - N.srv[0].y) * .82) : bh;
    N.srv.forEach((s, i) => { const hot = G.cpu >= 1 && Math.sin(tt * 10) > 0; box(s, bw, sh, 'Web ' + (i + 1), C.blue, null, hot); bar(s.x - bw / 2 + 6, s.y + sh / 2 - 7, bw - 12, G.cpu, G.cpu > .85 ? C.bad : C.good); });
    box(N.cache, bw, bh * 1.2, 'Cache', C.coral, `${G.cache.size}/${S.cache}`);
    box(N.db, bw, bh * 1.2, 'Veritabanı', C.gold, `${G.byShort.size} kayıt`, flashing('db') || G.db > 1);
    bar(N.db.x - bw / 2 + 6, N.db.y + bh * .6 - 8, bw - 12, G.db, G.db > .75 ? C.bad : C.gold);
    box(N.gen, bw * 1.1, bh, S.mode === 'b62' ? (S.idStrat === 'seq' ? 'ID: sayaç' : 'ID: dağıtık') : 'CRC32 → ' + MINI_HEX + ' hex', C.violet);
    if (S.mode === 'hash' && S.bloom) box(N.bloom, bw * .85, bh, 'Bloom', C.violet);
    box(N.tgt, bw, bh, W < 500 ? 'Hedef' : 'Hedef site', C.violet);
    // paketler
    G.pk = G.pk.filter(p => p.i == null || p.i < p.path.length - 1);
    for (const p of G.pk) {
      p.d += dt * G.speed * (G.run ? 1 : 0); if (p.d < 0) continue;
      const segs = p.path.length - 1; const f = Math.min(.999, p.d * p.sp / 1); p.i = Math.floor(f * segs * 1.0);
      if (p.d * p.sp >= 1) { p.i = segs; continue; }
      const a = p.path[p.i], b = p.path[p.i + 1], lt = f * segs - p.i;
      ctx.fillStyle = p.end && p.i === segs - 1 && lt > .7 ? p.end : p.color;
      ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * lt, a.y + (b.y - a.y) * lt, 3.5, 0, 7); ctx.fill();
    }
    G.flash = G.flash.filter(f => (f.t -= dt) > 0);
    if (!G.run && !G.done) { ctx.fillStyle = '#031417cc'; ctx.fillRect(0, H / 2 - 22, W, 44); ctx.fillStyle = C.gold; ctx.font = `600 ${fs + 2}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(G.t ? 'Duraklatıldı' : 'Hazır: ayarlarını yap, “Başlat”a bas', W / 2, H / 2); }
  }
  reset();
  host.__sim = { tick: () => tick(), get S() { return S; }, get G() { return G; }, sync: () => sync(), status: () => status(), p95: () => p95() }; // test kancası
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
