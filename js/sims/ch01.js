// Seviye 1 görevi: Ölçek Kulesi. Trafik büyür, darboğaz çıkar; doğru bileşeni ekleyerek 10M kullanıcıya ulaş.
import { el, fitCanvas, C } from '../ui.js';

const SHOP = [
  { k: 'dbsplit', n: 'Veritabanını ayır', d: 'Web katmanı ve veri katmanı ayrı sunuculara', cost: 2 },
  { k: 'vertical', n: 'Daha güçlü sunucu', d: 'CPU/RAM ekle (dikey ölçekleme)', cost: 3 },
  { k: 'lb', n: 'Load balancer + web sunucuları', d: 'Yatay ölçekleme, failover', cost: 3 },
  { k: 'replication', n: 'DB replikasyonu', d: 'Master yazar, slave’ler okur', cost: 3 },
  { k: 'cache', n: 'Cache katmanı', d: 'Sık okunan veriyi bellekte tut', cost: 2 },
  { k: 'cdn', n: 'CDN', d: 'Statik içeriği kullanıcıya yakın sun', cost: 2 },
  { k: 'stateless', n: 'Stateless web katmanı', d: 'Oturumu paylaşılan depoya taşı', cost: 2 },
  { k: 'multidc', n: 'İkinci veri merkezi', d: 'GeoDNS ile coğrafi yönlendirme', cost: 5 },
  { k: 'mq', n: 'Mesaj kuyruğu + worker', d: 'Uzun işleri asenkron yap', cost: 2 },
  { k: 'ops', n: 'Log, metrik, otomasyon', d: 'Gözlemle, CI/CD ile otomatikleştir', cost: 2 },
  { k: 'shard', n: 'Sharding', d: 'Veriyi shard key ile böl', cost: 4 },
];

const STAGES = [
  { at: 1e3, fix: 'dbsplit', title: 'Web ve veritabanı aynı makinede boğuşuyor', body: 'Tek sunucu hem istekleri işliyor hem sorgu çalıştırıyor. Katmanlar birbirinin kaynağını yiyor ve ayrı ayrı büyütülemiyor.' },
  { at: 1e4, fix: 'lb', title: 'Tek web sunucusu: çökerse site gider', body: 'CPU %95. Üstelik bu sunucu kapanırsa kullanıcılar siteye hiç erişemiyor. Hem kapasite hem yedeklilik lazım.' },
  { at: 5e4, fix: 'replication', title: 'Veritabanı tek hata noktası ve okuma yükü çok yüksek', body: 'Okuma istekleri yazmalardan çok daha fazla. DB tek kopya: arızalanırsa veri katmanı tamamen durur.' },
  { at: 1e5, fix: 'cache', title: 'Aynı sorgular tekrar tekrar veritabanına gidiyor', body: 'En popüler profiller saniyede binlerce kez okunuyor. Yanıt süresi yükseldi, DB’ye her seferinde gitmek pahalı.' },
  { at: 3e5, fix: 'cdn', title: 'Görseller ve JS dosyaları uzaktaki kullanıcılara yavaş', body: 'Statik dosyalar her ülkeden tek bir merkeze geliyor. Uzak kullanıcılar sayfanın yüklenmesini saniyelerce bekliyor.' },
  { at: 1e6, fix: 'stateless', title: 'Bir web sunucusu düşünce kullanıcıları oturumdan atılıyor', body: 'Oturum bilgisi her web sunucusunun kendi belleğinde. Sticky session’a bağımlıyız; sunucu ekleyip çıkarmak ve arızaları yönetmek zor.' },
  { at: 2e6, fix: 'multidc', title: 'Bölgesel kesinti tüm siteyi indirdi', body: 'Tek veri merkezimizdeki elektrik arızası herkesi etkiledi. Ayrıca başka kıtadaki kullanıcılar için gecikme yüksek.' },
  { at: 4e6, fix: 'mq', title: 'Fotoğraf işleme web isteklerini kilitliyor', body: 'Kırpma, bulanıklaştırma gibi uzun işler istek içinde yapılıyor; kullanıcı bekliyor, web sunucuları tıkanıyor.' },
  { at: 6e6, fix: 'ops', title: 'Sorunları kullanıcılardan duyuyoruz', body: 'Hangi sunucunun hata verdiğini bilmiyoruz, deploy’lar elle yapılıyor ve her seferinde bir şey kırılıyor.' },
  { at: 1e7, fix: 'shard', title: 'Veritabanı tek makineye sığmıyor', body: 'Yazma yükü ve veri boyutu tek master’ın sınırını aştı. Dikey ölçeklemenin de sonuna geldik.' },
];

const WRONG = {
  vertical: 'Dikey ölçekleme kısa vadede rahatlatır ama sert bir üst sınırı var ve yedeklilik/failover sağlamaz.',
  cache: 'Cache okuma yükünü azaltır; ama bu sorunun kökü başka bir yerde.',
  cdn: 'CDN yalnızca statik içeriği hızlandırır; bu darboğazı çözmez.',
  lb: 'Load balancer web katmanını ölçekler; buradaki sorun başka katmanda.',
  replication: 'Replikasyon veritabanı okumalarını ve dayanıklılığı iyileştirir; burada asıl dert o değil.',
  dbsplit: 'Katmanları ayırmak iyi bir başlangıç ama bu sorunu çözmez.',
  stateless: 'Stateless yapı yatay ölçeklemeyi kolaylaştırır ama bu sorunun cevabı değil.',
  multidc: 'İkinci veri merkezi pahalı bir hamle; şu anki sorunun çözümü daha basit.',
  mq: 'Kuyruk, uzun işleri ayırmaya yarar; burada başka bir darboğaz var.',
  ops: 'Gözlemlenebilirlik her zaman iyi; ama sistemi kilitleyen sorun bu değil.',
  shard: 'Sharding karmaşıklık getirir (resharding, celebrity, join); bu aşamada gereksiz.',
};

const GOAL = '10 darboğaz eşiğini geçerek Pikselya’yı 10 milyon kullanıcıya taşı. Her eşikte sistem zorlanır: belirtileri oku ve dükkândan sorunu kökünden çözen tek bileşeni seç. Kriz sürdükçe ve her yanlış hamlede uptime düşer; final anında uptime %95 veya üstündeyse görev tamamlanır.';

export default function mount(host, api) {
  try {
    const g = host.parentElement && host.parentElement.querySelector('.goal');
    if (g) { g.textContent = ''; g.append(el('b', { text: 'Hedef:' }), ' ' + GOAL); }
  } catch (e) { /* hedef metni değiştirilemezse oyun yine çalışır */ }
  const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : Math.round(n) + '';
  const hudEl = el('div', { class: 'simhud' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Mimari tuval' });
  const alertBox = el('div', { class: 'goal', 'aria-live': 'polite' });
  const shop = el('div', { class: 'grid', style: { marginTop: '10px' } });
  const ctl = el('div', { class: 'simctl' });
  const log = el('div', { class: 'log' });
  host.append(hudEl, cv, alertBox, el('h3', { text: 'Bileşen dükkânı', style: { marginTop: '14px' } }), shop, ctl, log);

  let st;
  function reset() {
    st = { users: 1, have: new Set(), stage: 0, crisis: false, uptime: 100, mistakes: 0, cost: 1, won: false, packets: [], t: 0, msg: [] };
    log.textContent = '';
    say('Tek sunucu: web uygulaması, veritabanı, cache hepsi aynı makinede. Trafik geliyor…');
    drawShop(); drawAlert();
  }
  function say(m) { st.msg.push(m); log.textContent = st.msg.slice(-8).join('\n'); log.scrollTop = 1e9; }
  function stat(lbl, v, cls = '') { return el('div', { class: 'stat ' + cls }, el('small', { text: lbl }), el('b', { text: v })); }
  function drawHud() {
    const lat = st.crisis ? 400 + Math.min(1600, st.crisisT * 120) : Math.max(60, 300 - st.have.size * 22);
    hudEl.innerHTML = '';
    hudEl.append(stat('Kullanıcı', fmt(st.users)), stat('Gecikme', Math.round(lat) + ' ms', st.crisis ? 'bad' : 'good'),
      stat('Uptime', st.uptime.toFixed(2) + '%', st.uptime < 99 ? 'bad' : 'good'), stat('Yanlış hamle', String(st.mistakes), st.mistakes ? 'bad' : ''), stat('Aylık maliyet', '$' + st.cost + 'K'));
  }
  function drawAlert() {
    if (st.won) { alertBox.innerHTML = '<b>10 milyon kullanıcı!</b> Ölçeklenebilir, yedekli, gözlemlenebilir bir mimari kurdun.'; return; }
    if (st.crisis) { const s = STAGES[st.stage]; alertBox.innerHTML = `<b>Darboğaz: ${s.title}</b><br>${s.body}<br><span class="muted">Dükkândan doğru bileşeni seç. Her saniye uptime düşüyor.</span>`; }
    else alertBox.innerHTML = `<b>Hedef:</b> Bir sonraki eşik ${fmt(STAGES[Math.min(st.stage, STAGES.length - 1)].at)} kullanıcı. Trafik büyüyor…`;
  }
  function drawShop() {
    shop.innerHTML = '';
    SHOP.forEach(s => {
      const owned = st.have.has(s.k) && s.k !== 'vertical';
      shop.append(el('button', { class: 'lvl', style: { minHeight: '84px' }, disabled: owned || st.won, onclick: () => buy(s) },
        el('b', { text: (owned ? '✓ ' : '') + s.n }), el('small', { text: s.d }), el('span', { class: 'n', text: `$${s.cost}K/ay` })));
    });
  }
  function buy(s) {
    if (!st.crisis) { api.toast('Şu an darboğaz yok. Erken optimizasyon da maliyettir; trafiği izle.'); return; }
    const want = STAGES[st.stage].fix;
    if (s.k === want) {
      st.have.add(s.k); st.cost += s.cost; st.crisis = false; st.stage++;
      say(`✔ ${s.n} eklendi. ${explain(s.k)}`);
      if (st.stage >= STAGES.length) { st.won = true; st.users = 1e7; finish(); }
    } else {
      st.mistakes++; st.uptime = Math.max(90, st.uptime - .5); st.cost += s.k === 'vertical' ? 1 : 0;
      say(`✘ ${s.n}: ${WRONG[s.k] || 'Bu hamle sorunu çözmedi.'}`);
    }
    drawShop(); drawAlert(); drawHud();
  }
  function explain(k) {
    return ({
      dbsplit: 'Artık web ve veri katmanları bağımsız ölçeklenebilir.',
      lb: 'Kullanıcılar LB’nin public IP’sine bağlanır; sunucular private IP ile konuşur. Biri düşerse trafik diğerine gider.',
      replication: 'Yazmalar master’a, okumalar slave’lere. Master düşerse bir slave terfi eder.',
      cache: 'Read-through: önce cache’e bak, yoksa DB’den oku ve cache’e yaz. TTL ve eviction politikasını unutma.',
      cdn: 'Statik dosyalar en yakın CDN noktasından geliyor; TTL ile tazelik kontrolü yapılıyor.',
      stateless: 'Oturum verisi paylaşılan NoSQL depoda; herhangi bir sunucu herhangi bir isteği karşılayabilir. Auto-scaling mümkün.',
      multidc: 'GeoDNS kullanıcıyı en yakın veri merkezine yönlendiriyor; biri düşerse trafik diğerine akar. Veri senkronizasyonuna dikkat.',
      mq: 'Producer işi kuyruğa bırakır, worker’lar asenkron işler. Bileşenler gevşek bağlı, bağımsız ölçeklenir.',
      ops: 'Host ve toplu metrikler, merkezi loglar ve CI/CD ile hızlı ve güvenli değişiklik.',
      shard: 'Kullanıcılar user_id % N ile shard’lara dağıldı. Resharding, celebrity sorunu ve join’lere dikkat.',
    })[k];
  }
  function finish() {
    drawShop(); drawAlert(); drawHud();
    say(`Tebrikler! ${st.mistakes} yanlış hamle, uptime %${st.uptime.toFixed(2)}.`);
    if (st.uptime >= 95) api.win(`10M kullanıcıya ulaştın! ${st.mistakes === 0 ? 'Tek hata yapmadan.' : st.mistakes + ' yanlış hamleyle.'}`);
    else { api.toast('Uptime %95’in altında kaldı. Yeniden dene ve daha hızlı teşhis et.'); say('Uptime %95’in altında kaldı: kriz anlarında daha hızlı ve daha az deneme-yanılmayla teşhis koy. “↺ Baştan başla” ile tekrar dene.'); }
  }
  ctl.append(el('button', { class: 'ghost', text: '↺ Baştan başla', onclick: reset }), el('span', { class: 'muted', text: 'İpucu: her darboğazda “hangi katman, hangi sorun?” diye sor.' }));

  // ---- çizim ----
  let ctx, W, H;
  let narrow = false;
  const resize = () => { narrow = (cv.clientWidth || 600) < 560; ({ ctx, w: W, h: H } = fitCanvas(cv, narrow ? 1.5 : .52, narrow ? 620 : 480)); };
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();

  function layout() {
    const h = st.have, s = W / 1000, y = v => v * H / 520;
    const N = {};
    // Dar ekranda (telefon) dikey ızgara: düğümler üst üste binmesin
    const nWeb = !h.has('dbsplit') ? 0 : h.has('lb') ? (h.has('stateless') ? 3 : 2) : 1, nDb = h.has('shard') ? 3 : 1;
    const cols = n => n === 1 ? [.5] : n === 2 ? [.3, .7] : [.18, .5, .82];
    const NP = { user: [.5, .07], dns: [.18, .07], cdn: [.82, .07], lb: [.5, .2], dc2: [.84, .2], cache: [.18, .49], sess: [.5, .49], mq: [.82, .49], rep0: [.3, .77], rep1: [.7, .77], wk: [.82, .91], ops: [.18, .91] };
    const npos = k => { if (NP[k]) return NP[k]; const m = k.match(/^(web|db)(\d)$/); if (!m) return null;
      if (m[1] === 'web') return [nWeb ? cols(nWeb)[+m[2]] : .5, .34]; return [cols(nDb)[+m[2]], .63]; };
    const P = (k, x, yy, label, color) => { const q = narrow && npos(k); N[k] = q ? { x: q[0] * W, y: q[1] * H, label, color } : { x: x * s, y: y(yy), label, color }; };
    P('user', 70, 260, 'Kullanıcılar', C.sand);
    P('dns', 200, 70, h.has('multidc') ? 'GeoDNS' : 'DNS', C.violet);
    if (h.has('cdn')) P('cdn', 200, 460, 'CDN', C.violet);
    if (!h.has('dbsplit')) { P('web0', 480, 260, 'Sunucu (web+DB)', C.blue); return N; }
    if (h.has('lb')) P('lb', 320, 260, 'Load balancer', C.teal);
    const webs = h.has('lb') ? (h.has('stateless') ? 3 : 2) : 1;
    for (let i = 0; i < webs; i++) P('web' + i, 480, 260 + (i - (webs - 1) / 2) * 110, 'Web ' + (i + 1), C.blue);
    if (h.has('cache')) P('cache', 640, 110, 'Cache', C.coral);
    if (h.has('stateless')) P('sess', 640, 400, 'Oturum deposu', C.gold);
    const shards = h.has('shard') ? 3 : 1;
    for (let i = 0; i < shards; i++) P('db' + i, 820, (h.has('replication') ? 200 : 260) + (i - (shards - 1) / 2) * 70 * (shards > 1 ? 1 : 0), shards > 1 ? 'Shard ' + i : 'DB master', C.gold);
    if (h.has('replication')) { P('rep0', 900, 340, 'Slave 1', C.gold); P('rep1', 900, 430, 'Slave 2', C.gold); }
    if (h.has('mq')) { P('mq', 640, 480, 'Kuyruk', C.teal); P('wk', 800, 490, 'Worker', C.good); }
    if (h.has('ops')) P('ops', 900, 60, 'İzleme', C.good);
    if (h.has('multidc')) P('dc2', 320, 460, 'Veri merkezi 2', C.muted);
    return N;
  }
  function route(N) {
    const r = [N.user];
    if (N.lb) r.push(N.lb);
    const webs = Object.keys(N).filter(k => k.startsWith('web')); const w = N[webs[Math.floor(Math.random() * webs.length)]]; r.push(w);
    if (N.cache && Math.random() < .7) { r.push(N.cache); return r; }
    const dbs = Object.keys(N).filter(k => k.startsWith('db') || k.startsWith('rep')); if (dbs.length) r.push(N[dbs[Math.floor(Math.random() * dbs.length)]]);
    return r;
  }
  function node(n, hot) {
    const w = narrow ? Math.min(108, W * .29) : Math.max(70, W * .11), h = narrow ? 38 : 44;
    ctx.fillStyle = hot ? '#5a1a24' : '#0d3b41'; ctx.strokeStyle = hot ? C.bad : n.color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(n.x - w / 2, n.y - h / 2, w, h, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.sand; ctx.font = `600 ${narrow ? 11 : Math.max(11, Math.min(14, W / 70))}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(n.label, n.x, n.y);
  }
  let last = performance.now(), raf = 0, acc = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now; st.t += dt;
    // büyüme
    if (!st.crisis && !st.won) {
      const target = STAGES[st.stage].at;
      st.users = Math.min(target, st.users * (1 + dt * 1.1) + dt * 30);
      if (st.users >= target) { st.crisis = true; st.crisisT = 0; say(`⚠ ${fmt(target)} kullanıcı: ${STAGES[st.stage].title}`); drawAlert(); }
    }
    if (st.crisis) { st.crisisT += dt; st.uptime = Math.max(90, st.uptime - dt * .02); }
    acc += dt; if (acc > .25) { acc = 0; drawHud(); }
    // çiz
    const N = layout();
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 2;
    const link = (a, b) => { if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); } };
    link(N.user, N.dns); link(N.user, N.cdn); link(N.user, N.lb || N.web0);
    Object.keys(N).filter(k => k.startsWith('web')).forEach(k => { link(N.lb, N[k]); link(N[k], N.cache); link(N[k], N.sess); link(N[k], N.mq); Object.keys(N).filter(d => d.startsWith('db')).forEach(d => link(N[k], N[d])); });
    if (N.rep0) { link(N.db0, N.rep0); link(N.db0, N.rep1); }
    link(N.mq, N.wk); link(N.dns, N.dc2);
    if (N.dc2) { ctx.setLineDash([6, 6]); ctx.strokeRect(N.dc2.x - W * .08, N.dc2.y - 34, W * .16, 68); ctx.setLineDash([]); }
    // paketler
    const rate = st.won ? 6 : Math.min(10, 1 + Math.log10(st.users + 1) * 1.6);
    if (!api.reduced() && Math.random() < rate * dt * 3) st.packets.push({ path: route(N), i: 0, t: 0 });
    st.packets = st.packets.filter(p => p.i < p.path.length - 1);
    st.packets.forEach(p => {
      p.t += dt * 2.2; if (p.t >= 1) { p.t = 0; p.i++; } if (p.i >= p.path.length - 1) return;
      const a = p.path[p.i], b = p.path[p.i + 1]; if (!a || !b) { p.i = 99; return; }
      ctx.fillStyle = st.crisis ? C.bad : C.coral; ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * p.t, a.y + (b.y - a.y) * p.t, 4, 0, 7); ctx.fill();
    });
    const hotKey = st.crisis ? ({ dbsplit: 'web0', lb: 'web0', replication: 'db0', cache: 'db0', cdn: 'user', stateless: 'lb', multidc: 'dns', mq: 'web0', ops: 'web1', shard: 'db0' })[STAGES[st.stage].fix] : null;
    Object.entries(N).forEach(([k, n]) => node(n, k === hotKey && Math.sin(st.t * 8) > -.3));
  }
  reset(); drawHud();
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
