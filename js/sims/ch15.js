// Seviye 15 görevi: Dosyapp Senkron Kulesi.
// 8 dakikalık (oyun saati) bir iş günü: düzenlemeler, çevrimdışı cihazlar, çakışmalar, arızalar.
// Oyuncu mimari ayarlarını (delta sync, compression, dedup, resumable, bildirim modu, cache invalidation,
// offline queue, replikasyon, çakışma kuralı, sürüm politikası, cold storage) seçer; motor bölümün kurallarını işletir.
// Motor (Day) DOM'dan bağımsızdır; mount() onu çizer ve kontrol eder.
import { el, fitCanvas, C } from '../ui.js';

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const BLOCK = 4;                       // MB, blok başına üst sınır (bölüm: 4MB)
export const RATIO = { text: .3, image: .9, video: .97, zip: .97 }; // sıkıştırma oranları (oyun varsayımı)
export const DAY = 480;                       // oyun-saniyesi (8 dakika)
export const QUOTA = 740;                     // ekip kotası, MB (oyun ölçeği)
const COLD_W = .2;                            // soğuk depolama maliyet çarpanı (oyun varsayımı)
const COLD_FETCH = 30;                        // soğuk depodan geri getirme, oyun-sn (oyun varsayımı)
const RECONNECT = 20;                         // 1.000.000 bağlantı / saniyede 50.000 = 20 sn (oyun varsayımı)
const OUTAGE = 8;                             // yanlış müdahale başına kesinti, oyun-sn
const POLL = 30;                              // periyodik polling aralığı
export const DEVICES = [
  { id: 'a1', name: 'Ayşe · laptop', short: 'Ayşe-L', user: 'Ayşe', mobile: false, speed: 10 },
  { id: 'a2', name: 'Ayşe · telefon', short: 'Ayşe-T', user: 'Ayşe', mobile: true, speed: 4 },
  { id: 'b', name: 'Burak · tablet', short: 'Burak', user: 'Burak', mobile: true, speed: 4 },
  { id: 'c', name: 'Ceren · laptop', short: 'Ceren', user: 'Ceren', mobile: false, speed: 10 },
];
const TEAM = ['a1', 'a2', 'b', 'c'];
export const DEFAULTS = () => ({ delta: false, compress: false, dedup: false, resumable: false, notify: 'poll', invalidate: false, offlineQ: false, replication: false, conflict: 'lww', vlimit: 100, valuable: false, cold: 0 });

const CARDS = [
  { t: 85, comp: 'api', title: 'API sunucusu #2 yanıt vermiyor', body: 'Sağlık kontrolü başarısız. Bu sunucuya düşen istekler zaman aşımına uğruyor.', options: [
    ['Load balancer trafiği diğer API sunucularına yönlendirsin', true, 'API sunucuları stateless; herhangi biri herhangi bir isteği karşılayabilir.'],
    ['Herkesin oturumunu sıfırla, yeniden giriş yapsınlar', false, 'Gereksiz: API katmanı stateless olduğu için oturum kaybı yok.'],
    ['Metadata DB’yi yeniden başlat', false, 'Sorun veritabanında değil, tek bir API sunucusunda.'],
    ['Block server’ları kapatıp yükü azalt', false, 'Yüklemeler durur; API arızasını da çözmez.']] },
  { t: 160, comp: 'lb', title: 'Birincil load balancer’dan heartbeat gelmiyor', body: 'Load balancer’lar birbirini periyodik heartbeat sinyaliyle izler. Birincilden bir süredir sinyal yok.', options: [
    ['İkincil (secondary) load balancer aktif olsun, trafiği devralsın', true, 'Heartbeat kesilen LB arızalı sayılır; yedek LB trafiği alır.'],
    ['İstemciler API sunucularının IP’lerine doğrudan bağlansın', false, 'Dağıtım ve sağlık kontrolü kaybolur; istemcilere iç IP açmak da kötü fikir.'],
    ['Tüm API sunucularını yeniden başlat', false, 'API sunucuları sağlam; sorun LB katmanında.'],
    ['Heartbeat aralığını uzat, belki kendine gelir', false, 'Arızayı geç fark etmek yalnızca kesintiyi uzatır.']] },
  { t: 215, comp: 'db', title: 'Metadata DB master düştü', body: 'Yazma istekleri (yeni sürüm satırları, durum güncellemeleri) master’a gidemiyor.', options: [
    ['Bir slave’i yeni master yap, yerine yeni bir slave kur', true, 'Bölümdeki çözüm: terfi + yeni slave. Okumalar slave’lerden sürer.'],
    ['Yazmaları geçici olarak metadata cache’e yap', false, 'Cache kalıcı kaynak değil; strong consistency de bozulur.'],
    ['Yazmaları slave’lere rastgele dağıt', false, 'Replikalar ayrışır, ACID garantisi kaybolur.'],
    ['Master dönene kadar tüm yüklemeleri reddet', false, 'Gereksiz kesinti: terfi edilebilecek slave’ler var.']] },
  { t: 270, comp: 's3a', region: true, title: 'Bulut depolama: Bölge A erişilemez', body: 'Bölge A’daki bucket’lara ulaşılamıyor. Bloklar nereden okunacak?', options: [
    ['Blokları diğer bölgedeki replikadan oku', true, 'Bucket’lar farklı bölgelerde çoğaltıldığı için okuma Bölge B’den sürer.'],
    ['Bölge A dönene kadar indirmeleri durdur', false, 'Replika varken kullanıcıyı bekletmek gereksiz.'],
    ['İstemcilerden blokları yeniden yüklemelerini iste', false, 'İstemcilerde her sürüm yok; bu güvenilir bir kurtarma değil.'],
    ['Dosyaları cold storage’dan servis et', false, 'Cold storage yalnızca uzun süredir erişilmeyen veriler içindir ve yavaştır.']] },
  { t: 320, comp: 'bs', title: 'Block server #1 çöktü', body: 'Üzerinde yarım kalmış bölme/sıkıştırma/şifreleme işleri vardı.', options: [
    ['Diğer block server’lar yarım ve bekleyen işleri devralsın', true, 'Bölümdeki çözüm: diğer sunucular bitmemiş işleri alır.'],
    ['Yarım işleri iptal et, kullanıcılar baştan yüklesin', false, 'Bant israfı ve kötü deneyim.'],
    ['Durumu “uploaded” yapıp devam et', false, 'Bloklar buluta ulaşmadan “uploaded” demek veri kaybına davetiye.'],
    ['İstemciler bundan sonra doğrudan S3’e yüklesin', false, 'Bölme/sıkıştırma/şifreleme mantığı her platformda yeniden yazılmalı; şifreleme istemcide güvenli değil.']] },
  { t: 360, comp: 'notif', title: 'Bir notification sunucusu düştü', body: 'Bu makinede 1 milyondan fazla açık long poll bağlantısı vardı; hepsi koptu.', options: [
    ['İstemciler başka notification sunucularına kademeli olarak yeniden bağlansın', true, 'Doğru; ama bir sunucu kopan tüm bağlantıları bir anda kabul edemez, yeniden bağlanma yavaştır.'],
    ['Kopan 1 milyon istemci aynı anda tek sunucuya bağlansın', false, 'Bir sunucu çok bağlantı tutabilir ama hepsini aynı anda yeniden kuramaz.'],
    ['Bildirimleri kapat, istemciler değişikliği kendileri fark etsin', false, 'Senkron yavaşlar, çakışmalar artar.'],
    ['Değişiklikleri e-posta ile bildir', false, 'İstemci uygulaması e-postayı dinlemez; senkron tetiklenmez.']] },
  { t: 420, comp: 'oq', queue: true, title: 'Offline backup queue replikası çöktü', body: 'Çevrimdışı cihazlar için biriken değişiklikleri tutan kuyruklardan biri gitti.', options: [
    ['Tüketiciler yedek kuyruğa yeniden abone olsun (re-subscribe)', true, 'Kuyruklar replike edildiği için tüketiciler backup kuyruktan devam eder.'],
    ['Kuyruğu boşalt; cihazlar nasılsa bir gün senkronlanır', false, 'Çevrimdışı cihaz değişiklikleri hiç öğrenemez.'],
    ['Çevrimdışı cihazları hesaptan çıkar', false, 'Kullanıcıyı cezalandırmak çözüm değil.'],
    ['Kuyruğu metadata cache’e taşı', false, 'Cache bu iş için tasarlanmadı; kalıcılık garantisi yok.']] },
];

export class Day {
  constructor(cfg, seed = 15) {
    this.cfg = cfg; this.r = rng(seed); this.t = 0; this.q = []; this.seq = 0;
    this.logs = []; this.vis = []; this.flash = [];
    this.mob = 0; this.naive = 0; this.lat = []; this.incons = 0; this.rule = 0; this.lost = false; this.wrong = 0;
    this.ws = 0; this.outageUntil = 0; this.reconn = null; this.card = null; this.over = false; this.res = null;
    this.down = new Set(); this.objs = new Map(); this.byHash = new Map(); this.oseq = 0; this.cache = {}; this.last = null;
    this.devs = {}; DEVICES.forEach((d, i) => { this.devs[d.id] = { ...d, online: true, files: {}, busy: 0, poll: 3 + i * 7.3, offQ: [], missed: new Set(), fly: {} }; });
    this.files = {};
    const mk = (name, type, n, members, age = 0, have = members) => {
      const hashes = Array.from({ length: n }, () => this.hash());
      const objs = hashes.map(h => this.store(h, BLOCK * (type === 'zip' ? RATIO.zip : 1), true));
      this.files[name] = { name, type, n, members, age, version: 1, hist: { 1: hashes }, versions: [{ v: 1, objs }], status: 'uploaded' };
      have.forEach(id => { this.devs[id].files[name] = 1; });
    };
    mk('tez.docx', 'text', 6, TEAM); mk('sunum.pptx', 'text', 5, TEAM); mk('butce.xlsx', 'text', 3, TEAM); mk('notlar.txt', 'text', 2, TEAM);
    mk('proje_eski.docx', 'text', 4, ['a1', 'b', 'c'], 120, ['a1', 'c']);
    mk('kampanya_2025.zip', 'zip', 20, ['c'], 250); mk('tasarim.psd', 'image', 10, ['c']); mk('afis.png', 'image', 4, TEAM); mk('arsiv_2024.zip', 'zip', 30, ['a1'], 400);
    this.script();
    this.cardList = CARDS.map(c => ({ ...c }));
    this.cardList.forEach(c => this.at(c.t, () => this.openCard(c)));
    this.at(DAY, () => this.finish());
  }
  hash() { return Math.floor(this.r() * 2 ** 32).toString(16).padStart(8, '0'); }
  say(m) { this.logs.push(`[${fmtT(this.t)}] ${m}`); if (this.logs.length > 80) this.logs.shift(); }
  at(t, fn, sys = false) { this.q.push({ t, fn, sys, s: this.seq++ }); }
  pkt(path, color) { if (this.vis.length < 80) this.vis.push({ path, color }); }

  // ---- depolama ----
  store(h, size, force = false) {
    if (!force && this.cfg.dedup && this.byHash.has(h)) return this.byHash.get(h); // hesap düzeyinde dedup: aynı hash = aynı blok
    const id = ++this.oseq; this.objs.set(id, { h, size, rep: this.cfg.replication }); if (!this.byHash.has(h)) this.byHash.set(h, id); return id;
  }
  isCold(F) { return this.cfg.cold > 0 && F.age >= this.cfg.cold; }
  storage() {
    const hot = new Map();
    for (const F of Object.values(this.files)) { const c = this.isCold(F); for (const v of F.versions) for (const o of v.objs) hot.set(o, (hot.get(o) || false) || !c); }
    let s = 0; for (const [o, h] of hot) { const ob = this.objs.get(o); if (ob) s += ob.size * (h ? 1 : COLD_W); }
    return s;
  }
  gc() { const live = new Set(); for (const F of Object.values(this.files)) for (const v of F.versions) v.objs.forEach(o => live.add(o)); for (const id of [...this.objs.keys()]) if (!live.has(id)) { const ob = this.objs.get(id); this.objs.delete(id); if (this.byHash.get(ob.h) === id) this.byHash.delete(ob.h); } }
  policy(F) {
    const before = F.versions.length;
    if (this.cfg.valuable) { const vs = F.versions, keep = vs.filter((x, i) => i >= vs.length - 10 || x.v % 10 === 0); F.versions = keep; }
    while (F.versions.length > this.cfg.vlimit) F.versions.shift();      // limit dolunca en eski sürüm gider
    if (F.versions.length !== before) this.gc();
  }

  // ---- senaryo ----
  script() {
    const E = (t, d, f, ch, o) => this.at(t, () => this.edit(d, f, ch, o));
    E(10, 'a1', 'tez.docx', [1, 2]); E(22, 'b', 'butce.xlsx', [1]);
    this.at(30, () => this.newFile('c', 'tanitim.mp4', 'video', 15, ['c']));
    this.at(40, () => this.newFile('a2', 'foto.jpg', 'image', 2, TEAM));
    E(52, 'c', 'sunum.pptx', [3]); E(80, 'a2', 'afis.png', [1]);
    this.at(60, () => this.setOnline('b', false)); E(70, 'a1', 'tez.docx', [0, 4]);
    this.at(95, () => this.newFile('a2', 'klip.mp4', 'video', 25, ['a1', 'a2'], .7));
    E(110, 'c', 'notlar.txt', [1]);
    this.at(125, () => { this.say('Ayşe ve Ceren sunum.pptx’i aynı anda düzenledi!'); this.edit('a1', 'sunum.pptx', [1]); this.edit('c', 'sunum.pptx', [4], { lag: .8 }); });
    this.at(140, () => this.newFile('c', 'tanitim_yedek.mp4', 'video', 10, ['c'], 0, 'tanitim.mp4'));
    this.at(150, () => this.setOnline('b', true));
    this.at(172, () => this.say('Ceren’in tasarım programı tasarim.psd’yi her saniye otomatik kaydediyor (30 kayıt): her kayıt yeni bir sürüm!'));
    for (let i = 0; i < 30; i++) E(172 + i, 'c', 'tasarim.psd', [(i * 2) % 10, (i * 2 + 1) % 10]);
    E(210, 'b', 'tez.docx', [5]); E(222, 'b', 'afis.png', [3]); E(230, 'a2', 'butce.xlsx', [0, 2]); E(245, 'c', 'tez.docx', [2]);
    this.at(258, () => this.setOnline('a2', false)); E(285, 'a1', 'sunum.pptx', [0, 2]);
    this.at(300, () => { this.say('Burak ve Ceren butce.xlsx’i aynı anda düzenledi!'); this.edit('b', 'butce.xlsx', [2]); this.edit('c', 'butce.xlsx', [1], { lag: 1.5 }); });
    this.at(330, () => this.setOnline('a2', true)); E(345, 'c', 'notlar.txt', [0]);
    E(366, 'a1', 'tez.docx', [3]); E(375, 'a2', 'afis.png', [0]); E(385, 'b', 'sunum.pptx', [1, 3]);
    this.at(400, () => this.open('b', 'proje_eski.docx'));
    this.at(412, () => this.setOnline('b', false)); E(430, 'c', 'tez.docx', [4]); E(438, 'a2', 'afis.png', [2]); E(445, 'a1', 'butce.xlsx', [1]);
    this.at(455, () => this.setOnline('b', true)); E(465, 'c', 'sunum.pptx', [2]);
  }

  // ---- istemci olayları ----
  setOnline(id, on) {
    const d = this.devs[id]; d.online = on;
    if (!on) { this.say(`${d.name} çevrimdışı oldu (tünel, uçak modu…).`); return; }
    this.say(`${d.name} yeniden çevrimiçi.`);
    if (this.cfg.offlineQ) {
      const fs = [...new Set(d.offQ)]; d.offQ = [];
      if (fs.length) { this.say(`Offline backup queue boşaltılıyor: ${d.short} ${fs.length} dosyanın değişikliğini çekiyor.`); this.pkt(['oq', id], C.gold); }
      fs.forEach(f => this.download(d, f, null));
    } else {
      const stale = [...d.missed].filter(f => (d.files[f] || 0) < this.files[f].version);
      stale.forEach(f => { this.incons++; this.flash.push({ dev: id, txt: 'Split view', t: 2 }); this.say(`✘ ${d.short} döndü ama ${f} için kaçırdığı değişiklikten habersiz: cihazında eski sürüm görünüyor. Offline backup queue yok!`); });
    }
    d.missed.clear();
  }
  newFile(id, name, type, n, members, drop = 0, copyOf = null) {
    const d = this.devs[id];
    const hashes = copyOf ? [...this.files[copyOf].hist[this.files[copyOf].version]] : Array.from({ length: n }, () => this.hash());
    this.files[name] = { name, type, n, members, age: 0, version: 0, hist: { 0: [] }, versions: [], status: 'pending' };
    d.files[name] = 0;
    this.say(copyOf ? `${d.short}, ${copyOf} dosyasını ${name} olarak kopyaladı (aynı içerik, aynı blok hash’leri).` : `${d.short} yeni dosya yüklüyor: ${name} (${n} blok, ${n * BLOCK}MB).`);
    this.upload(d, name, hashes, hashes.map((_, i) => i), 0, { isNew: true, drop });
  }
  edit(id, name, changed, o = {}) {
    const d = this.devs[id], F = this.files[name];
    if (!d.online) return;
    const base = d.files[name] || 0;
    const hashes = [...(F.hist[base] || F.hist[F.version])];
    changed.forEach(i => { hashes[i] = this.hash(); });
    this.upload(d, name, hashes, changed, base, o);
  }
  open(id, name) {
    const d = this.devs[id], F = this.files[name];
    this.say(`${d.short}, ${F.age} gündür dokunulmamış ${name} dosyasını açıyor.`);
    this.download(d, name, this.t, true);
  }
  upload(d, name, hashes, changed, base, o = {}) {
    const F = this.files[name], cfg = this.cfg, n = hashes.length;
    const ratio = cfg.compress ? RATIO[F.type] : 1;
    const send = (cfg.delta && !o.isNew) ? changed : hashes.map((_, i) => i);   // delta sync: yalnız değişen bloklar
    let mb = send.length * BLOCK * ratio, extra = 0;
    if (o.drop) {
      if (cfg.resumable) { extra = 5; this.say(`Ağ koptu! ${name} %${Math.round(o.drop * 100)}’de kaldı. Resumable upload: aynı resumable URL ile kalan bloklardan devam.`); }
      else { const waste = mb * o.drop; mb += waste; extra = 5; this.say(`Ağ koptu! ${name} %${Math.round(o.drop * 100)}’de kaldı. Resumable kapalı: tüm dosya baştan gönderiliyor (+${waste.toFixed(0)}MB çöp trafik).`); }
    }
    if (d.mobile) { this.mob += mb; this.naive += n * BLOCK; }
    const start = Math.max(this.t + (o.lag || 0), d.busy), dur = mb / d.speed + extra; d.busy = start + dur;
    const editT = this.t;
    // metadata kolu: pending + "yükleniyor" bildirimi
    this.pkt([d.id, 'lb', 'api', 'db'], C.blue); if (o.isNew) this.pkt(['api', 'notif'], C.blue);
    // içerik kolu: block server → (böl, sıkıştır, şifrele) → bulut
    this.pkt([d.id, 'bs', this.down.has('s3a') ? 's3b' : 's3a'], C.coral);
    this.at(start + dur, () => this.commit(d, name, hashes, send, base, editT, o), true);
  }

  // ---- sunucu tarafı ----
  commit(d, name, hashes, sent, base, editT, o) {
    const F = this.files[name];
    if (!o.isNew && base !== F.version) {
      if (this.cfg.conflict === 'first') { this.conflictCard(d, name, hashes, sent, base, editT); return; }
      this.rule++; this.flash.push({ dev: d.id, txt: 'Kayıp güncelleme', t: 2 });
      this.say(`✘ ${name}: ${d.short} eski sürüm ${base} üzerinden yazdı, sunucu ise v${F.version}. “Son yazan kazanır” kuralı önceki kullanıcının değişikliğini sessizce sildi!`);
    }
    this.newVersion(F, hashes, sent, d, editT);
  }
  newVersion(F, hashes, sent, d, editT) {
    const cfg = this.cfg, ratio = cfg.compress ? RATIO[F.type] : 1;
    const prev = F.version; F.version++; const v = F.version; F.hist[v] = hashes; F.age = 0; F.status = 'uploaded';
    let skipped = 0;
    const objs = hashes.map((h, i) => {
      if (sent.includes(i)) { const had = cfg.dedup && this.byHash.has(h); if (had) skipped++; return this.store(h, BLOCK * ratio); }
      return this.byHash.get(h) || this.store(h, BLOCK * ratio, true);
    });
    F.versions.push({ v, objs });                                   // file_version satırı: eskiler read-only
    this.policy(F);
    this.last = { name: F.name, v, n: hashes.length, sent: [...sent], skipped, isNew: prev === 0 };
    if (skipped) this.say(`Dedup: ${F.name} için ${skipped} blok zaten hesapta vardı (aynı hash); yükleme atlandı, yalnızca referans eklendi.`);
    // strong consistency: yazımda cache invalidation
    if (cfg.invalidate) delete this.cache[F.name];
    else this.cache[F.name] = { v: prev, until: this.t + 10 };
    d.files[F.name] = v;
    this.pkt([this.down.has('s3a') ? 's3b' : 's3a', 'api', 'db'], C.teal); this.pkt(['api', 'notif'], C.gold);
    // naif referans: her düzenlemede her mobil alıcıya tam dosya, sıkıştırmasız
    F.members.forEach(id => { const m = this.devs[id]; if (id !== d.id && m.mobile) this.naive += hashes.length * BLOCK; });
    F.members.forEach(id => { if (id === d.id) return; const m = this.devs[id];
      if (!m.online) { if (cfg.offlineQ) { m.offQ.push(F.name); this.pkt(['notif', 'oq'], C.gold); } else m.missed.add(F.name); return; }
      this.at(this.t + this.notifyDelay(m), () => this.download(m, F.name, editT), true);
    });
  }
  notifyDelay(m) {
    let base = this.t;
    if (this.reconn && this.reconn[m.id] > base) base = this.reconn[m.id];  // bağlantı yeniden kurulmayı bekliyor
    const mode = this.cfg.notify;
    if (mode === 'lp') return base - this.t + .3;
    if (mode === 'ws') return base - this.t + .2;
    const k = Math.ceil((base - m.poll) / POLL); const next = m.poll + Math.max(0, k) * POLL;
    return next - this.t + .1;
  }
  download(m, name, editT, opening = false) {
    const F = this.files[name], V = F.version;
    if (!m.online) { if (this.cfg.offlineQ) m.offQ.push(name); else m.missed.add(name); return; }
    const mv = Math.max(m.files[name] || 0, m.fly[name] || 0);
    if (mv >= V) return;                                       // zaten güncel ya da yolda
    if (!opening) this.pkt(['notif', m.id], C.gold);
    // 1-5: metadata API üzerinden; cache tutarlı mı?
    const ce = this.cache[name];
    if (ce && ce.v < V && this.t < ce.until) {
      this.incons++; this.flash.push({ dev: m.id, txt: 'Split view', t: 2 }); this.pkt([m.id, 'lb', 'api', 'cache'], C.bad);
      this.say(`✘ ${m.short} metadata’yı cache’ten okudu: ${name} v${ce.v} (DB’de v${V}). Cihaz eski içeriği “en güncel” diye gösteriyor! Yazımda invalidation yok.`);
      this.at(ce.until + .2, () => this.download(m, name, editT, opening), true);
      return;
    }
    this.pkt([m.id, 'lb', 'api', 'db'], C.blue);
    // 6-9: yalnızca eksik/yeni bloklar block server'lar üzerinden
    const a = F.hist[mv] || [], b = F.hist[V];
    const diff = b.map((h, i) => (a[i] !== h ? i : -1)).filter(i => i >= 0);
    const blocks = this.cfg.delta ? diff.length : b.length;
    const mb = blocks * BLOCK * (this.cfg.compress ? RATIO[F.type] : 1);
    let extra = 0;
    if (this.isCold(F)) { extra = COLD_FETCH; F.age = 0; this.say(`${name} cold storage’daydı: geri getirme ${COLD_FETCH} sn sürdü (ucuz ama yavaş).`); this.pkt(['cold', 's3a'], C.blue); }
    if (m.mobile) this.mob += mb;
    const start = Math.max(this.t + .3 + extra, m.busy), dur = mb / m.speed; m.busy = start + dur; m.fly[name] = V;
    this.pkt([this.down.has('s3a') ? 's3b' : 's3a', 'bs', m.id], C.good);
    this.at(start + dur, () => {
      m.files[name] = Math.max(m.files[name] || 0, V);
      if (editT != null) this.lat.push(this.t - editT);
    }, true);
  }

  // ---- kararlar ----
  conflictCard(d, name, hashes, sent, base, editT) {
    const F = this.files[name], ext = name.slice(name.lastIndexOf('.')), stem = name.slice(0, name.lastIndexOf('.'));
    this.flash.push({ dev: d.id, txt: 'Conflict', t: 2.5 });
    this.say(`⚠ ${name}: ${d.short} sürüm ${base} üzerinden kaydetti ama sunucu artık v${F.version}. İlk işlenen kazandı; ${d.short} sync conflict aldı.`);
    this.card = { kind: 'conflict', title: `Sync conflict: ${name}`, body: `${d.user} cihazında iki kopya görüyor: “${stem}_${d.user}_conflicted_copy_2026-12-17${ext}” (yerel kopya) ve “${name}” (sunucudaki v${F.version}). Ne yapsın?`,
      options: [['Birleştir (merge): iki değişikliği tek yeni sürümde topla', true, 'Merge yeni bir sürüm üretir; iki kullanıcının emeği de korunur.'],
        ['Override: yerel kopyayla sunucudakini değiştir (yeni sürüm)', true, 'Kullanıcının bilinçli seçimi; eski sürüm yine geçmişte duruyor.'],
        ['Override: sunucudaki sürümü koru, yerel kopyayı bırak', true, 'Kullanıcı kendi kopyasından vazgeçti; çakışan kopya yerelde kalır.']],
      resolve: (i) => {
        if (i === 2) { d.files[name] = F.version; this.say(`${d.short} sunucudaki sürümü tuttu.`); return; }
        const cur = F.hist[F.version]; const merged = i === 0 ? cur.map((h, k) => (sent.includes(k) ? hashes[k] : h)) : hashes;
        const ch = merged.map((h, k) => (h !== cur[k] ? k : -1)).filter(k => k >= 0);
        this.say(i === 0 ? `${d.short} merge etti → v${F.version + 1}.` : `${d.short} yerel kopyasıyla override etti → v${F.version + 1}.`);
        this.newVersion(F, merged, this.cfg.delta ? ch : merged.map((_, k) => k), d, editT);
      } };
  }
  openCard(c) {
    if (c.region && !this.cfg.replication) {
      this.lost = true; this.over = true;
      this.say('✘✘ Bölge A çöktü ve bloklar yalnızca orada duruyordu. Bölgeler arası replikasyon kapalı: VERİ KAYBI. Depolama sisteminde bu kabul edilemez.');
      this.flash.push({ dev: null, txt: 'VERİ KAYBI', t: 4, shake: true }); this.finish(); return;
    }
    if (c.queue && !this.cfg.offlineQ) { this.say('Offline backup queue zaten kapalı; arıza kartı atlandı.'); return; }
    this.down.add(c.comp); this.say(`⚠ Arıza: ${c.title}`);
    this.card = { kind: 'fail', comp: c.comp, title: c.title, body: c.body, options: c.options, resolve: () => {
      if (c.comp !== 's3a') this.down.delete(c.comp);
      if (c.comp === 'notif') { this.reconn = {}; TEAM.forEach(id => { this.reconn[id] = this.t + 2 + this.r() * (RECONNECT - 2); }); this.say(`İstemciler kademeli olarak başka sunuculara bağlanıyor (~${RECONNECT} sn). Bu sürede bildirimler gecikir.`); }
    } };
  }
  choose(i) {
    const c = this.card; if (!c) return null;
    const [, ok, why] = c.options[i];
    if (!ok) { this.wrong++; this.outageUntil = Math.max(this.outageUntil, this.t) + OUTAGE; this.say(`✘ Yanlış müdahale: ${why} (+${OUTAGE} sn kesinti)`); return { ok, why }; }
    this.say(`✔ ${why}`); this.card = null; c.resolve(i); return { ok, why };
  }

  // ---- zaman ----
  step(dt) {
    const end = this.t + dt;
    while (!this.card && !this.over) {
      let bi = -1; for (let i = 0; i < this.q.length; i++) { const a = this.q[i]; if (bi < 0 || a.t < this.q[bi].t || (a.t === this.q[bi].t && a.s < this.q[bi].s)) bi = i; }
      if (bi < 0 || this.q[bi].t > end) { this.t = Math.max(this.t, Math.min(end, DAY)); break; }
      const a = this.q.splice(bi, 1)[0];
      this.t = Math.max(this.t, a.t);
      if (a.sys && this.t < this.outageUntil) { a.t = this.outageUntil; this.q.push(a); continue; }
      a.fn();
    }
    if (this.reconn && Object.values(this.reconn).every(x => x < this.t)) this.reconn = null;
    if (this.cfg.notify === 'ws') this.ws += TEAM.filter(id => this.devs[id].mobile && this.devs[id].online).length * dt * .02;
  }
  metrics() {
    const lat = this.lat.length ? this.lat.reduce((a, b) => a + b, 0) / this.lat.length : 0;
    const mob = this.mob + this.ws;
    return { lat, mob, naive: this.naive, ratio: this.naive ? mob / this.naive : 0, incons: this.incons + this.rule, storage: this.storage(), lost: this.lost };
  }
  conditions() {
    const m = this.metrics();
    return [
      { k: 'Kayıp dosya/blok = 0', ok: !m.lost, hint: 'Bloklar iki bölgede çoğaltılmalı (bölgeler arası replikasyon).' },
      { k: 'Mobil bant < naif referansın %35’i', ok: m.ratio < .35, hint: 'Delta sync + compression birlikte; kopan büyük yüklemede resumable upload.' },
      { k: 'Ortalama senkron < 5 sn', ok: this.lat.length > 0 && m.lat < 5, hint: 'Long polling değişikliği beklemeden iletir; 30 sn’lik polling ve tam dosya transferleri senkronu yavaşlatır.' },
      { k: 'Tutarsızlık sayacı = 0', ok: m.incons === 0, hint: 'Yazımda cache invalidation, offline backup queue ve “ilk işlenen kazanır” kuralı.' },
      { k: 'Depolama < kotanın %70’i', ok: m.storage / QUOTA < .7, hint: 'Blok dedup, sürüm limiti / değerli sürümler ve cold storage.' },
    ];
  }
  finish() {
    if (this.res) return;
    if (!this.lost) { // sırada kalan senkronları tamamla
      let guard = 0; while (this.q.length && guard++ < 2000 && !this.card) { this.q.sort((a, b) => a.t - b.t || a.s - b.s); const a = this.q.shift(); this.t = Math.max(this.t, a.t); a.fn(); }
    }
    this.over = true; this.card = null;
    const cs = this.conditions(), n = cs.filter(c => c.ok).length;
    const stars = this.lost ? 0 : n >= 5 ? 3 : n === 4 ? 2 : n === 3 ? 1 : 0;
    this.res = { cs, n, stars };
    this.say(this.lost ? 'Gün veri kaybıyla bitti: 0 yıldız.' : `Gün bitti: ${n}/5 koşul, ${stars} yıldız.`);
  }
}
export const fmtT = t => { const s = Math.max(0, Math.floor(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ================= Arayüz =================
const NODES = {
  lb: [300, 150, 'Load balancer', 'LB'], api: [470, 150, 'API sunucuları', 'API'], cache: [630, 60, 'Metadata cache', 'Cache'], db: [800, 150, 'Metadata DB', 'DB'],
  notif: [470, 300, 'Notification', 'Notif'], oq: [650, 300, 'Offline kuyruk', 'Kuyruk'], bs: [300, 440, 'Block servers', 'Blok'],
  s3a: [520, 440, 'Bulut · Bölge A', 'S3-A'], s3b: [700, 440, 'Bulut · Bölge B', 'S3-B'], cold: [890, 440, 'Cold storage', 'Soğuk'],
};
const DEVY = { a1: 70, a2: 190, b: 320, c: 440 };
const LINKS = [['lb', 'api'], ['api', 'cache'], ['api', 'db'], ['cache', 'db'], ['api', 'notif'], ['notif', 'oq'], ['bs', 's3a'], ['s3a', 's3b'], ['s3a', 'cold'], ['s3a', 'api']];

export default function mount(host, api) {
  const cfg = DEFAULTS();
  const hud = el('div', { class: 'simhud' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Senkron kulesi: cihazlar ve mimari' });
  const deck = el('div', { 'aria-live': 'polite' });
  const ctl = el('div', { class: 'simctl' });
  const setBox = el('div', { class: 'sliders' });
  const resBox = el('div');
  const log = el('div', { class: 'log', 'aria-live': 'off' });
  host.append(hud, cv, deck, ctl, el('h3', { text: 'Mimari ayarları', style: { marginTop: '12px' } }),
    el('p', { class: 'muted', text: 'Başlamadan önce ayarla; oyun sırasında da değiştirebilirsin (yeni olaylara uygulanır). Varsayılanlar “naif mod”: her şey kapalı.' }), setBox, resBox, log);

  let day, running = false, speed = 1, last = performance.now(), raf = 0, acc = 0, packets = [], flashes = [], shake = 0, lastLogLen = -1, won = false;

  // ---- ayarlar ----
  const toggles = [['delta', 'Delta sync', 'yalnız değişen bloklar'], ['compress', 'Compression', 'blokları sıkıştır'], ['dedup', 'Block dedup', 'aynı hash = tek kopya'], ['resumable', 'Resumable upload', 'kopunca kaldığı yerden'],
    ['invalidate', 'Yazımda cache invalidation', 'strong consistency'], ['offlineQ', 'Offline backup queue', 'çevrimdışı cihazlar için'], ['replication', 'Bölgeler arası replikasyon', 'bloklar iki bölgede'], ['valuable', 'Değerli sürümleri tut', 'yakın sürümlere ağırlık']];
  const inputs = {};
  function buildSettings() {
    setBox.innerHTML = '';
    toggles.forEach(([k, n, d]) => {
      const i = el('input', { type: 'checkbox', id: 'c15-' + k, style: { width: '24px', height: '24px', flex: '0 0 auto' }, onchange: () => { cfg[k] = i.checked; } }); i.checked = cfg[k]; inputs[k] = i;
      setBox.append(el('label', { for: 'c15-' + k, style: { display: 'flex', gap: '10px', alignItems: 'center', minHeight: '44px', cursor: 'pointer' } }, i, el('span', {}, el('b', { text: n, style: { color: 'var(--ink, #f4ead5)' } }), el('small', { class: 'muted', text: ' · ' + d }))));
    });
    const sel = (k, label, opts) => { const s = el('select', { id: 'c15-' + k, onchange: () => { cfg[k] = k === 'cold' ? +s.value : s.value; } }, ...opts.map(([v, t]) => el('option', { value: v, text: t }))); s.value = String(cfg[k]); inputs[k] = s; setBox.append(el('label', { for: 'c15-' + k }, el('span', { text: label }), s)); };
    sel('notify', 'Bildirim modu', [['poll', 'Periyodik polling (30 sn)'], ['lp', 'Long polling'], ['ws', 'WebSocket']]);
    sel('conflict', 'Çakışma kuralı', [['lww', 'Son yazan kazanır'], ['first', 'İlk işlenen kazanır']]);
    sel('cold', 'Cold storage’a taşı', [['0', 'Kapalı'], ['7', '7 gün erişilmeyen'], ['30', '30 gün'], ['90', '90 gün'], ['180', '180 gün'], ['365', '365 gün']]);
    const vb = el('b', { text: String(cfg.vlimit) });
    const r = el('input', { type: 'range', id: 'c15-vlimit', min: 5, max: 100, step: 1, value: cfg.vlimit, oninput: () => { cfg.vlimit = +r.value; vb.textContent = r.value; } }); inputs.vlimit = r;
    setBox.append(el('label', { for: 'c15-vlimit' }, el('span', {}, 'Sürüm limiti (dosya başına): ', vb), r));
  }

  // ---- kontrol ----
  const startBtn = el('button', { class: 'primary', text: '▶ Günü başlat', onclick: () => { if (day.over) { reset(); } running = !running; drawCtl(); } });
  const spBtn = el('button', { class: 'ghost', text: 'Hız: 1×', onclick: () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; spBtn.textContent = `Hız: ${speed}×`; } });
  ctl.append(startBtn, spBtn, el('button', { class: 'ghost', text: '↺ Baştan', onclick: () => { reset(); } }), el('span', { class: 'muted', text: '1 gerçek sn = 4 oyun sn (1× hızda gün 2 dakika).' }));
  function drawCtl() { startBtn.textContent = day.over ? '↺ Yeni gün' : running ? '❚❚ Duraklat' : (day.t > 0 ? '▶ Devam' : '▶ Günü başlat'); }

  function reset() {
    day = new Day(cfg); running = false; packets = []; flashes = []; shake = 0; lastLogLen = -1;
    day.say('Gün başlıyor. Ekip klasörü 4 cihazda senkron. Ayarlarını kontrol et ve “Günü başlat”a bas.');
    deck.innerHTML = ''; resBox.innerHTML = ''; drawCtl(); drawHud(); drawLog();
  }
  function stat(l, v, cls = '') { return el('div', { class: 'stat ' + cls }, el('small', { text: l }), el('b', { text: v })); }
  function drawHud() {
    const m = day.metrics();
    hud.innerHTML = '';
    hud.append(stat('Saat', fmtT(day.t) + ' / 8:00'), stat('Mobil bant', m.naive ? Math.round(m.ratio * 100) + '%' : '—', m.naive ? (m.ratio < .35 ? 'good' : 'bad') : ''),
      stat('Ort. senkron', day.lat.length ? m.lat.toFixed(1) + ' sn' : '—', day.lat.length ? (m.lat < 5 ? 'good' : 'bad') : ''), stat('Tutarsızlık', String(m.incons), m.incons ? 'bad' : 'good'),
      stat('Depolama', Math.round(m.storage / QUOTA * 100) + '% kota', m.storage / QUOTA < .7 ? 'good' : 'bad'), stat('Kayıp', m.lost ? 'VAR' : '0', m.lost ? 'bad' : 'good'));
  }
  function drawLog() { if (day.logs.length === lastLogLen) return; lastLogLen = day.logs.length; log.textContent = day.logs.slice(-12).join('\n'); log.scrollTop = 1e9; }
  function drawDeck() {
    const c = day.card;
    if (!c) { if (deck.firstChild && !deck.dataset.keep) deck.innerHTML = ''; return; }
    if (deck.dataset.card === c.title) return;
    deck.dataset.card = c.title; deck.innerHTML = '';
    const box = el('div', { class: 'ix', style: { borderColor: c.kind === 'fail' ? C.bad : C.gold } });
    box.append(el('div', { class: 'ixhead', text: (c.kind === 'fail' ? 'Arıza kartı · ' : 'Çakışma diyaloğu · ') + c.title }), el('div', { class: 'q', text: c.body }));
    const opts = el('div', { class: 'opts' }), fb = el('div', { class: 'fb', hidden: true });
    c.options.forEach(([t], i) => { const b = el('button', { class: 'opt', text: t, onclick: () => {
      const r = day.choose(i); if (!r) return;
      if (!r.ok) { b.classList.add('wrong'); b.disabled = true; fb.hidden = false; fb.className = 'fb no'; fb.textContent = r.why; drawLog(); drawHud(); return; }
      deck.dataset.card = ''; deck.innerHTML = ''; drawLog(); drawHud();
    } }); opts.append(b); });
    box.append(el('p', { class: 'muted', text: 'Oyun saati karar verene kadar durdu.' }), opts, fb); deck.append(box);
    if (box.scrollIntoView && !api.reduced()) box.scrollIntoView({ block: 'nearest' });
  }
  function drawResult() {
    const r = day.res; if (!r || resBox.firstChild) return;
    const ul = el('ul', { class: 'kp' });
    r.cs.forEach(c => ul.append(el('li', { style: { color: c.ok ? C.good : C.bad } }, el('b', { text: (c.ok ? '✓ ' : '✗ ') + c.k }), c.ok ? '' : el('span', { class: 'muted', text: ' — ' + c.hint }))));
    const m = day.metrics();
    resBox.append(el('div', { class: 'goal' }, el('b', { text: day.lost ? 'Veri kaybı: gün 0 yıldızla bitti.' : `Gün bitti: ${r.n}/5 koşul · ${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}` }),
      el('p', { class: 'muted', text: `Mobil trafik ${m.mob.toFixed(0)}MB (naif referans ${m.naive.toFixed(0)}MB) · ${day.lat.length} senkron, ort. ${m.lat.toFixed(1)} sn · depolama ${m.storage.toFixed(0)}/${QUOTA}MB · yanlış müdahale ${day.wrong}` }), ul));
    if (!day.lost && r.n >= 3) { if (!won) { won = true; } api.win(`Senkron kulesi ayakta: ${r.n}/5 koşul, ${r.stars} yıldız.${r.n < 5 ? ' Tam 3 yıldız için eksik koşulları dene!' : ' Kusursuz gün!'}`); }
    else api.toast('Görevi geçmek için veri kaybı olmadan en az 3 koşul gerekli. Ayarları düzeltip yeni günü başlat.');
    running = false; drawCtl();
  }

  // ---- çizim ----
  let ctx, W, H;
  const resize = () => { const w = cv.clientWidth || 600; ({ ctx, w: W, h: H } = fitCanvas(cv, w < 620 ? .95 : .54, 560)); };
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();
  const narrow = () => W < 620;
  const P = k => { if (NODES[k]) { const n = NODES[k]; return { x: n[0] / 1000 * W, y: n[1] / 520 * H }; } return { x: (narrow() ? 52 : 90) / 1000 * W + (narrow() ? 18 : 0), y: DEVY[k] / 520 * H }; };
  function box(x, y, w, h, stroke, fill = '#0d3b41') { ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 8); ctx.fill(); ctx.stroke(); }
  function txt(s, x, y, size, color = C.sand, weight = 600) { ctx.fillStyle = color; ctx.font = `${weight} ${size}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); }
  function draw(dtReal) {
    const nr = narrow(), fs = nr ? 10 : Math.max(11, Math.min(14, W / 75)), bw = nr ? W * .14 : Math.min(140, W * .13), bh = nr ? 34 : 44;
    ctx.save(); ctx.clearRect(0, 0, W, H);
    if (shake > 0) { ctx.translate((Math.random() - .5) * 10 * shake, (Math.random() - .5) * 10 * shake); shake = Math.max(0, shake - dtReal); }
    // bağlantılar
    ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 2;
    const line = (a, b, dash) => { ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); };
    LINKS.forEach(([a, b]) => { if (b === 's3b' && !day.cfg.replication) { ctx.strokeStyle = '#3a2a30'; line(P(a), P(b), [3, 6]); ctx.strokeStyle = '#1f5a60'; } else line(P(a), P(b)); });
    TEAM.forEach(id => {
      const d = day.devs[id]; line(P(id), P('lb')); line(P(id), P('bs'));
      if (d.online) { // bildirim kanalı
        const mode = day.cfg.notify, reconn = day.reconn && day.reconn[id] > day.t;
        ctx.strokeStyle = reconn ? '#5a3a20' : mode === 'ws' ? C.teal : mode === 'lp' ? '#3c8c84' : '#24464a'; ctx.lineWidth = mode === 'ws' ? 3 : 1.5;
        line(P(id), P('notif'), mode === 'poll' ? [2, 8] : mode === 'lp' ? [8, 5] : null); ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 2;
      }
    });
    // bileşenler
    Object.entries(NODES).forEach(([k, n]) => {
      const p = P(k), dn = day.down.has(k) || (k === 's3a' && day.down.has('s3a'));
      const dim = (k === 'oq' && !day.cfg.offlineQ) || (k === 's3b' && !day.cfg.replication) || (k === 'cold' && !day.cfg.cold);
      const hot = day.card && day.card.comp === k && Math.sin(performance.now() / 120) > -.3;
      ctx.globalAlpha = dim ? .35 : 1;
      box(p.x, p.y, bw, bh, dn || hot ? C.bad : k === 'cache' || k === 'cold' ? C.violet : k.startsWith('s3') || k === 'db' ? C.gold : C.teal, dn ? '#4a1822' : '#0d3b41');
      txt(nr ? n[3] : n[2], p.x, p.y - (nr ? 0 : 7), fs);
      if (!nr) {
        let sub = '';
        if (k === 'oq') sub = day.cfg.offlineQ ? `bekleyen: ${TEAM.reduce((a, id) => a + day.devs[id].offQ.length, 0)}` : 'kapalı';
        if (k === 'notif') sub = ({ poll: 'polling 30 sn', lp: 'long polling', ws: 'WebSocket' })[day.cfg.notify] + (day.reconn ? ' · bağlanıyor' : '');
        if (k === 'cache') sub = day.cfg.invalidate ? 'invalidate on write' : 'eventual';
        if (k === 'db') sub = 'ACID · master/slave';
        if (k === 'cold') sub = day.cfg.cold ? `> ${day.cfg.cold} gün` : 'kapalı';
        if (k === 's3b') sub = day.cfg.replication ? 'replika' : 'yok';
        if (k === 'bs') sub = 'böl·sıkıştır·şifrele';
        if (k === 'api' || k === 'lb') sub = 'stateless · yedekli';
        if (k === 's3a') sub = dn ? 'ERİŞİLEMEZ' : 'birincil';
        txt(sub, p.x, p.y + 11, fs - 2, C.muted, 400);
      }
      ctx.globalAlpha = 1;
    });
    // cihazlar
    TEAM.forEach(id => {
      const d = day.devs[id], p = P(id);
      const behind = Object.keys(day.files).filter(f => day.files[f].members.includes(id) && (d.files[f] ?? -1) >= 0 && (d.files[f] || 0) < day.files[f].version).length;
      const fl = flashes.find(f => f.dev === id);
      box(p.x, p.y, nr ? W * .19 : bw, bh + (nr ? 6 : 10), fl ? C.bad : !d.online ? C.muted : behind ? C.gold : C.good, fl ? '#4a1822' : d.online ? '#0d3b41' : '#0a2326');
      txt(nr ? d.short : d.name, p.x, p.y - (nr ? 6 : 9), fs, d.online ? C.sand : C.muted);
      txt(!d.online ? (day.cfg.offlineQ ? `çevrimdışı · kuyruk ${d.offQ.length}` : 'çevrimdışı') : behind ? `${behind} dosya geride` : 'güncel', p.x, p.y + (nr ? 8 : 10), fs - 2, !d.online ? C.muted : behind ? C.gold : C.good, 400);
      if (d.mobile && !nr) txt('mobil veri', p.x, p.y + bh / 2 + 12, fs - 3, C.muted, 400);
      if (fl) txt(fl.txt, p.x + (nr ? W * .12 : bw * .9), p.y - bh / 2 - 4, fs, C.bad, 700);
    });
    // blok şeridi
    if (day.last) {
      // dar ekranda şerit satırlara sarılır; tuval dışına taşmaz
      const L = day.last, x0 = (nr ? 560 : 590) / 1000 * W, y0 = (nr ? 200 : 210) / 520 * H, gap = nr ? 2 : 3, cw = nr ? 9 : Math.min(16, (W * .38) / Math.max(6, L.n));
      const cols = Math.max(1, Math.floor((W - x0 - 6 + gap) / (cw + gap)));
      ctx.textAlign = 'left'; ctx.fillStyle = C.muted; ctx.font = `400 ${fs - 2}px Rubik, sans-serif`;
      ctx.fillText(nr ? `${L.name} v${L.v} · ${L.sent.length}/${L.n} blok${L.skipped ? ` · ${L.skipped} dedup` : ''}` : `${L.name} v${L.v}: ${L.sent.length}/${L.n} blok gönderildi${L.skipped ? `, ${L.skipped} dedup` : ''}`, x0, y0 - (nr ? 7 : 10), W - x0 - 4);
      for (let i = 0; i < L.n; i++) { const s = L.sent.includes(i); ctx.fillStyle = s ? (L.skipped && L.isNew ? '#2b6d73' : C.gold) : '#1f5a60'; ctx.fillRect(x0 + (i % cols) * (cw + gap), y0 + Math.floor(i / cols) * (cw + gap), cw, cw); }
    }
    // paketler
    packets.forEach(p => {
      const a = P(p.path[p.i]), b = P(p.path[p.i + 1]);
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * p.t, a.y + (b.y - a.y) * p.t, nr ? 3.5 : 5, 0, 7); ctx.fill();
    });
    const big = flashes.find(f => !f.dev);
    if (big) { ctx.fillStyle = '#ff5d7333'; ctx.fillRect(0, 0, W, H); txt(big.txt, W / 2, H / 2, nr ? 26 : 40, C.bad, 800); }
    if (!running && !day.over && !day.card) txt(day.t > 0 ? 'Duraklatıldı' : 'Ayarlarını seç ve günü başlat', W / 2, H * .5 + (nr ? 0 : 0), nr ? 13 : 18, C.gold, 700);
    ctx.restore();
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    try {
      if (running && !day.over && !day.card) day.step(dt * 4 * speed);
      // görselleri al
      day.vis.splice(0).forEach(v => { if (!api.reduced() && packets.length < 70) packets.push({ path: v.path, color: v.color, i: 0, t: 0 }); });
      day.flash.splice(0).forEach(f => { flashes.push({ ...f }); if (f.shake && !api.reduced()) shake = 1.2; });
      packets.forEach(p => { p.t += dt * 3.2 * Math.min(2, speed); if (p.t >= 1) { p.t = 0; p.i++; } });
      packets = packets.filter(p => p.i < p.path.length - 1);
      flashes.forEach(f => { f.t -= dt; }); flashes = flashes.filter(f => f.t > 0);
      acc += dt; if (acc > .25) { acc = 0; drawHud(); drawLog(); drawCtl(); }
      drawDeck();
      if (day.over) drawResult();
      draw(dt);
    } catch (e) { console.error(e); cancelAnimationFrame(raf); }
  }
  buildSettings(); reset();
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
