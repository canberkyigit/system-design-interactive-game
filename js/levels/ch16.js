// Seviye 16 (final): Öğrenme sürer. Diyagramlar ve mini görevler. Metin içeriği data/ch16.json'dadır.
const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166';
const HABIT_KEY = 'olcek-ustasi:ch16:habit';

// Önceki 15 seviyenin kısa adları ve simgeleri (intro yolculuk haritası)
const LV = [
  [1, 'Ölçekleme', 'server'], [2, 'Peçete hesabı', 'clock'], [3, '4 adım', 'doc'], [4, 'Rate limiter', 'limiter'], [5, 'Hash halkası', 'hash'],
  [6, 'Key-value', 'kv'], [7, 'Unique ID', 'generic'], [8, 'URL kısaltıcı', 'browser'], [9, 'Crawler', 'search'], [10, 'Bildirim', 'bell'],
  [11, 'News feed', 'queue'], [12, 'Chat', 'ws'], [13, 'Autocomplete', 'search'], [14, 'Video', 'video'], [15, 'Bulut sürücü', 'cloud'],
];
const XS = [90, 295, 500, 705, 910], YS = [75, 200, 325];
const introNodes = LV.map(([n, t, k], i) => {
  const row = Math.floor(i / 5), col = i % 5;
  const x = row === 1 ? XS[4 - col] : XS[col];
  return { id: 'l' + n, kind: k, x, y: YS[row], label: 'L' + n, sub: t };
});
introNodes.push({ id: 'l16', kind: 'doc', x: 500, y: 450, label: 'L16', sub: 'öğrenme sürer' });

const INTRO = {
  title: 'On beş seviyelik yolculuk ve final',
  nodes: introNodes,
  edges: [...LV.slice(0, 14).map(([n]) => ({ from: 'l' + n, to: 'l' + (n + 1) })), { from: 'l15', to: 'l16', dashed: true }],
  flows: [{ name: 'Geri sarma', steps: [
    { from: 'l1', to: 'l3', text: 'Temeller: tek sunucudan milyonlara, peçete hesabı ve 4 adımlı mülakat çerçevesi.' },
    { from: 'l4', to: 'l7', text: 'Yapı taşları: rate limiter, consistent hashing, key-value store ve benzersiz ID üretici.' },
    { from: 'l8', to: 'l10', text: 'Ürünler: URL kısaltıcı, web crawler, bildirim sistemi…' },
    { from: 'l11', to: 'l15', text: '…news feed, chat, autocomplete, video platformu ve bulut sürücü.' },
    { from: 'l15', to: 'l16', text: 'Final: öğrendiklerini gerçek sistemlerle karşılaştır ve kendi okuma alışkanlığını kur.' }] }],
};

// Vaka çalışması → prensip → oyundaki seviye
const LEARN = {
  title: 'Vaka çalışmasından prensibe, prensipten seviyeye',
  nodes: [
    { id: 'a1', kind: 'doc', x: 150, y: 80, label: 'Memcache', sub: 'vaka' }, { id: 'p1', kind: 'cache', x: 500, y: 80, label: 'Cache', sub: 'prensip' }, { id: 'v1', kind: 'server', x: 850, y: 80, label: 'Seviye 1' },
    { id: 'a2', kind: 'doc', x: 150, y: 200, label: 'Dynamo', sub: 'vaka' }, { id: 'p2', kind: 'kv', x: 500, y: 200, label: 'Quorum', sub: 'prensip' }, { id: 'v2', kind: 'kv', x: 850, y: 200, label: 'Seviye 6' },
    { id: 'a3', kind: 'doc', x: 150, y: 320, label: 'Snowflake', sub: 'vaka' }, { id: 'p3', kind: 'clock', x: 500, y: 320, label: 'Zaman+ID', sub: 'prensip' }, { id: 'v3', kind: 'generic', x: 850, y: 320, label: 'Seviye 7' },
    { id: 'a4', kind: 'doc', x: 150, y: 440, label: 'Timelines', sub: 'vaka' }, { id: 'p4', kind: 'queue', x: 500, y: 440, label: 'Fanout', sub: 'prensip' }, { id: 'v4', kind: 'queue', x: 850, y: 440, label: 'Seviye 11' },
  ],
  edges: [['a1', 'p1'], ['p1', 'v1'], ['a2', 'p2'], ['p2', 'v2'], ['a3', 'p3'], ['p3', 'v3'], ['a4', 'p4'], ['p4', 'v4']],
  flows: [{ name: 'Bir makaleyi oku', steps: [
    { from: 'a1', to: 'p1', text: 'Makaleyi okurken önce ortak prensibi yakala: burada okuma yükünü bellekte karşılamak, yani cache.' },
    { from: 'p1', to: 'v1', text: 'Sonra bu prensibi oyunda nerede gördüğünü hatırla: Seviye 1’deki cache katmanı.' },
    { from: 'a2', to: 'p2', text: 'Aynı alışkanlık her vakada işler: replikasyon ve quorum fikri…' },
    { from: 'p2', to: 'v2', text: '…Seviye 6’daki N, W, R ayarına bağlanır.' },
    { from: 'a3', to: 'v3', text: 'Zaman damgası + makine kimliği + sayaçtan ID üretmek Seviye 7’nin konusu.' },
    { from: 'a4', to: 'v4', text: 'Akışları ölçekte üretmek ise Seviye 11’deki fanout tartışmasının ta kendisi.' }] }],
};

// Prensip (alt katman) ↔ teknoloji (üst katman)
const SHARED = {
  title: 'Teknolojiler değişir, prensipler kalır',
  groups: [{ label: 'Teknoloji (nasıl)', x: 20, y: 20, w: 960, h: 190 }, { label: 'Prensip (neden)', x: 20, y: 300, w: 960, h: 200 }],
  nodes: [
    { id: 't1', kind: 'cache', x: 120, y: 120, label: 'Memcache' }, { id: 't2', kind: 'kv', x: 315, y: 120, label: 'Dynamo' }, { id: 't3', kind: 'db', x: 510, y: 120, label: 'Bigtable' },
    { id: 't4', kind: 'storage', x: 705, y: 120, label: 'Haystack' }, { id: 't5', kind: 'clock', x: 900, y: 120, label: 'Snowflake' },
    { id: 'q1', kind: 'cache', x: 150, y: 410, label: 'Cache' }, { id: 'q2', kind: 'kv', x: 383, y: 410, label: 'Replikasyon' }, { id: 'q3', kind: 'hash', x: 617, y: 410, label: 'Bölümleme' },
    { id: 'q4', kind: 'generic', x: 850, y: 410, label: 'Benzersiz ID' },
  ],
  edges: [['t1', 'q1'], ['t2', 'q2'], ['t2', 'q3'], ['t3', 'q3'], ['t4', 'q2'], ['t5', 'q4']],
  flows: [{ name: 'Köprü kur', steps: [
    { from: 't1', to: 'q1', text: 'Memcache bir araç; arkasındaki kalıcı fikir: sık okunan veriyi bellekte tutmak.' },
    { from: 't2', to: 'q2', text: 'Dynamo veriyi birden çok kopyada tutar (replikasyon)…' },
    { from: 't2', to: 'q3', text: '…ve anahtarları halkaya dağıtır (bölümleme). Tek araç, birden çok prensip.' },
    { from: 't3', to: 'q3', text: 'Bigtable da büyük tabloları parçalara bölerek ölçeklenir.' },
    { from: 't5', to: 'q4', text: 'Snowflake: koordinasyonsuz, sıralanabilir ID üretmek. Araç eskiyebilir, bu fikir eskimez.' }] }],
};

// Teknoloji → problem eşlemesi (iki sütun çift)
const TECH = {
  title: 'Her teknoloji bir problemi çözmek için doğdu',
  nodes: [
    { id: 'm1', kind: 'cache', x: 90, y: 75, label: 'Memcache' }, { id: 'r1', kind: 'generic', x: 330, y: 75, label: 'Okuma yükü' },
    { id: 'm2', kind: 'kv', x: 90, y: 200, label: 'Dynamo' }, { id: 'r2', kind: 'generic', x: 330, y: 200, label: 'Hep açık KV' },
    { id: 'm3', kind: 'db', x: 90, y: 325, label: 'Bigtable' }, { id: 'r3', kind: 'generic', x: 330, y: 325, label: 'Yapılı veri' },
    { id: 'm4', kind: 'storage', x: 90, y: 450, label: 'GFS' }, { id: 'r4', kind: 'generic', x: 330, y: 450, label: 'Dağıtık dosya' },
    { id: 'm5', kind: 'storage', x: 670, y: 75, label: 'Haystack' }, { id: 'r5', kind: 'generic', x: 910, y: 75, label: 'Fotoğraflar' },
    { id: 'm6', kind: 'db', x: 670, y: 200, label: 'TAO' }, { id: 'r6', kind: 'generic', x: 910, y: 200, label: 'Sosyal graf' },
    { id: 'm7', kind: 'clock', x: 670, y: 325, label: 'Snowflake' }, { id: 'r7', kind: 'generic', x: 910, y: 325, label: 'Benzersiz ID' },
    { id: 'm8', kind: 'doc', x: 670, y: 450, label: 'Diff. Sync' }, { id: 'r8', kind: 'generic', x: 910, y: 450, label: 'Belge eşitleme' },
  ],
  edges: [['m1', 'r1'], ['m2', 'r2'], ['m3', 'r3'], ['m4', 'r4'], ['m5', 'r5'], ['m6', 'r6'], ['m7', 'r7'], ['m8', 'r8']],
  flows: [{ name: '“Bu ne işe yarar?”', steps: [
    { from: 'm1', to: 'r1', text: 'Memcache: veritabanına giden tekrar tekrar aynı okumaları bellekte karşılar.' },
    { from: 'm2', to: 'r2', text: 'Dynamo: arıza anında bile yazmaları kabul eden, yüksek erişilebilir key-value store.' },
    { from: 'm3', to: 'r3', text: 'Bigtable: yapılandırılmış verinin dağıtık depolanması.' },
    { from: 'm5', to: 'r5', text: 'Haystack: milyarlarca fotoğrafı verimli saklamak.' },
    { from: 'm7', to: 'r7', text: 'Snowflake: yüksek ölçekte benzersiz ve sıralanabilir ID.' },
    { from: 'm8', to: 'r8', text: 'Differential Synchronization: birlikte düzenlenen belgeleri farklar üzerinden eşitlemek.' }] }],
};

// Okuma listesi arşivi
const ARCHIVE = {
  title: 'Okuma listesi: 33 kaynak',
  nodes: [
    { id: 'hub', kind: 'doc', x: 500, y: 265, label: 'Arşiv', sub: '33 kaynak' },
    { id: 'fb', kind: 'dc', x: 130, y: 100, label: 'Facebook', sub: '9 kaynak' }, { id: 'go', kind: 'dc', x: 500, y: 75, label: 'Google', sub: '6 kaynak · YouTube dahil' },
    { id: 'tw', kind: 'dc', x: 870, y: 100, label: 'Twitter', sub: '4 kaynak' }, { id: 'am', kind: 'dc', x: 130, y: 430, label: 'Amazon', sub: '2 kaynak' },
    { id: 'nf', kind: 'dc', x: 500, y: 455, label: 'Netflix', sub: '4 kaynak' }, { id: 'ot', kind: 'dc', x: 870, y: 430, label: 'Diğerleri', sub: '8 kaynak' },
  ],
  edges: [['fb', 'hub'], ['go', 'hub'], ['tw', 'hub'], ['am', 'hub'], ['nf', 'hub'], ['ot', 'hub']],
  flows: [{ name: 'Rafları gez', steps: [
    { from: 'fb', to: 'hub', text: 'Facebook rafı: zaman tüneli, sohbet, fotoğraf deposu, akış, Memcache ve sosyal graf.' },
    { from: 'am', to: 'hub', text: 'Amazon rafı: genel mimari ve Dynamo (Seviye 6’nın kaynağı).' },
    { from: 'nf', to: 'hub', text: 'Netflix rafı: tüm yığına bakış, deney (A/B) platformu ve öneri sistemleri.' },
    { from: 'go', to: 'hub', text: 'Google rafı: dosya sistemi, Bigtable, belge eşitleme; YouTube’un ölçekleme hikâyeleri.' },
    { from: 'tw', to: 'hub', text: 'Twitter rafı: zaman tünelleri, performans ve Snowflake.' },
    { from: 'ot', to: 'hub', text: 'Diğer raflar: Instagram, Uber, Pinterest, LinkedIn, Flickr, Dropbox, WhatsApp.' }] }],
};

const BLOGS = {
  title: 'Blog radarı',
  nodes: [
    { id: 'me', kind: 'user', x: 500, y: 265, label: 'Sen' },
    { id: 'b1', kind: 'doc', x: 150, y: 90, label: 'Hedef şirket', sub: 'mülakattan önce' }, { id: 'b2', kind: 'doc', x: 850, y: 90, label: 'Büyük şirketler' },
    { id: 'b3', kind: 'doc', x: 150, y: 440, label: 'Startup’lar' }, { id: 'b4', kind: 'doc', x: 850, y: 440, label: 'Derlemeler' },
    { id: 'st', kind: 'monitor', x: 500, y: 80, label: 'Tech stack notu' },
  ],
  edges: [['b1', 'me'], { from: 'b2', to: 'me', dashed: true }, { from: 'b3', to: 'me', dashed: true }, { from: 'b4', to: 'me', dashed: true }, ['b1', 'st']],
  flows: [
    { name: 'Mülakat haftası', color: GOLD, steps: [
      { from: 'b1', to: 'me', text: 'Hedef şirketin mühendislik blogunu oku.' },
      { from: 'b1', to: 'st', text: 'Kullandıkları teknolojileri ve sistemleri not al.' },
      { from: 'st', to: 'me', text: 'Adım 1’de “Hangi teknoloji yığını, hangi mevcut servisler?” sorusuna hazırlıklı gir.' }] },
    { name: 'Her hafta', color: GREEN, steps: [
      { from: 'b2', to: 'me', text: 'Büyük şirketlerin yazıları ölçek problemlerine farklı açılardan bakar.' },
      { from: 'b3', to: 'me', text: 'Startup yazıları kısıtlı kaynakla verilen kararları gösterir.' },
      { from: 'b4', to: 'me', text: 'Derlemeler boşlukları doldurur. Düzenli okumak seni zamanla daha iyi mühendis yapar.' }] }],
};

const PRACTICE = {
  title: 'Pratik döngüsü',
  nodes: [
    { id: 'o', kind: 'doc', x: 230, y: 110, label: 'Oku' }, { id: 'b', kind: 'hash', x: 770, y: 110, label: 'Bağla', sub: 'kavrama' },
    { id: 'u', kind: 'clock', x: 770, y: 420, label: 'Uygula', sub: '45 dk · 4 adım' }, { id: 'g', kind: 'monitor', x: 230, y: 420, label: 'Gözden geçir' },
    { id: 'm', kind: 'user', x: 500, y: 265, label: 'Sen' },
  ],
  edges: [['o', 'b'], ['b', 'u'], ['u', 'g'], ['g', 'o'], { from: 'm', to: 'o', dashed: true }],
  flows: [{ name: 'Bir tur', steps: [
    { from: 'm', to: 'o', text: 'Bir vaka çalışması ya da blog yazısı seç.' },
    { from: 'o', to: 'b', text: 'Prensipleri işaretle; oyundaki ilgili seviyeye bağla.' },
    { from: 'b', to: 'u', text: 'Bir tasarım problemini 4 adımla, 45 dakikada çöz.' },
    { from: 'u', to: 'g', text: 'Darboğazlarını ve eksiklerini yaz.' },
    { from: 'g', to: 'o', text: 'Eksiklere göre bir sonraki okumayı seç. Döngü hiç bitmez: practice makes perfect.' }] }],
};

const READFLOW = {
  title: 'Vaka çalışması okuma akışı',
  nodes: [
    { id: 'f1', kind: 'search', x: 150, y: 130, label: 'Kaynak seç' }, { id: 'f2', kind: 'doc', x: 500, y: 130, label: 'Tek cümle', sub: 'çözülen problem' },
    { id: 'f3', kind: 'hash', x: 850, y: 130, label: 'Prensipler' }, { id: 'f4', kind: 'service', x: 850, y: 400, label: 'Teknolojiler', sub: 'ne çözüyor?' },
    { id: 'f5', kind: 'generic', x: 500, y: 400, label: 'Seviyeye bağla' }, { id: 'f6', kind: 'clock', x: 150, y: 400, label: 'Uygula' },
  ],
  edges: [['f1', 'f2'], ['f2', 'f3'], ['f3', 'f4'], ['f4', 'f5'], ['f5', 'f6']],
  flows: [{ name: 'Örnek: Snowflake', steps: [
    { from: 'f1', to: 'f2', text: 'Benzersiz ID konusunu merak ettin ve Snowflake duyurusunu seçtin.' },
    { from: 'f2', to: 'f3', text: 'Tek cümle: “Çok sayıda makinede, koordinasyon olmadan sıralanabilir ID üretmek.”' },
    { from: 'f3', to: 'f4', text: 'Prensipler: zaman damgası, makine kimliği, sayaç. Teknoloji: ağ servisi olarak ID üretici.' },
    { from: 'f4', to: 'f5', text: 'Seviye 7’ye dön: 64 bitin bölümleri aynı fikri anlatıyordu.' },
    { from: 'f5', to: 'f6', text: 'Bir alıştırmada (ör. URL kısaltıcı) bu ID üreticiyi kullan.' }] }],
};

const PREPFLOW = {
  title: 'Mülakat öncesi şirket hazırlığı',
  nodes: [
    { id: 'h1', kind: 'search', x: 130, y: 130, label: 'Blogu bul' }, { id: 'h2', kind: 'doc', x: 500, y: 130, label: 'Teknolojiler' },
    { id: 'h3', kind: 'hash', x: 870, y: 130, label: 'Ne çözüyor?' }, { id: 'h4', kind: 'user', x: 690, y: 400, label: 'Adım 1', sub: 'tech stack sorusu' },
    { id: 'h5', kind: 'clock', x: 310, y: 400, label: 'Alışkanlık' },
  ],
  edges: [['h1', 'h2'], ['h2', 'h3'], ['h3', 'h4'], ['h4', 'h5'], { from: 'h5', to: 'h1', dashed: true }],
  flows: [{ name: 'Kurgusal: Akıntı Video', steps: [
    { from: 'h1', to: 'h2', text: 'Akıntı Video’nun mühendislik blogunu bul ve teknoloji yazılarını tara.' },
    { from: 'h2', to: 'h3', text: 'Benimsedikleri sistemleri not et; her biri hangi problemi çözüyor, araştır.' },
    { from: 'h3', to: 'h4', text: 'Adım 1’de mevcut servisleri ve yığını sorarken bu bilgiyi kullan.' },
    { from: 'h4', to: 'h5', text: 'Mülakattan sonra bırakma: okumayı haftalık alışkanlığa çevir.' },
    { from: 'h5', to: 'h1', text: 'Bir sonraki hedef şirket için döngü yeniden başlar.' }] }],
};

// ---- Arşiv kartları (okuma listesinden seçme; ilgili seviyeler spec'teki related_levels) ----
// near: tartışmalı olabilecek (kısmen ilgili) seviyeler çeldirici olarak sunulmaz
const ARCH = [
  { t: 'Scaling Memcache at Facebook', ok: [1], near: [6] }, { t: 'Dynamo: yüksek erişilebilir key-value store', ok: [5, 6], near: [1] },
  { t: 'Announcing Snowflake', ok: [7], near: [8, 12] }, { t: 'Timelines at Scale', ok: [11], near: [1, 10] }, { t: 'Facebook Chat', ok: [12], near: [10] },
  { t: 'YouTube Architecture', ok: [14], near: [1, 15] }, { t: 'How We’ve Scaled Dropbox', ok: [15], near: [1] }, { t: 'The Google File System', ok: [15], near: [6, 14] },
  { t: 'Bigtable: yapılandırılmış veri deposu', ok: [6], near: [1, 5] }, { t: 'The WhatsApp Architecture', ok: [12], near: [10] }, { t: 'Haystack: fotoğraf depolama', ok: [14, 15], near: [1] },
  { t: 'Netflix deney (A/B) platformu', ok: [] }, { t: 'Netflix öneri sistemleri', ok: [] }, { t: 'Uber gerçek zamanlı pazar platformu', ok: [] },
  { t: 'Scaling Pinterest', ok: [1], near: [5, 6] }, { t: 'Serving Facebook Multifeed', ok: [11], near: [1] },
];
const LVNAME = { 1: 'Sıfırdan milyonlara', 5: 'Consistent hashing', 6: 'Key-value store', 7: 'Benzersiz ID', 11: 'News feed', 12: 'Chat', 14: 'Video platformu', 15: 'Bulut sürücü', 4: 'Rate limiter', 8: 'URL kısaltıcı', 9: 'Web crawler', 10: 'Bildirim', 13: 'Autocomplete', 2: 'Peçete hesabı', 3: 'Mülakat çerçevesi' };
const rnd = n => Math.floor(Math.random() * n);
const shuf = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = rnd(i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// ---- Okuma planı ----
const PLAN_CO = [
  { n: 'Akıntı Video', d: 'video platformu', dom: 'video' },
  { n: 'Pusula Mesaj', d: 'mesajlaşma uygulaması', dom: 'chat' },
  { n: 'Kasa Drive', d: 'bulut depolama servisi', dom: 'storage' },
];
const PLAN_SRC = [
  { t: 'YouTube Architecture', dom: ['video'] }, { t: 'YouTube Scalability konuşması', dom: ['video'] }, { t: 'Netflix yığınına 360° bakış', dom: ['video'] },
  { t: 'Facebook Chat', dom: ['chat'] }, { t: 'Erlang at Facebook', dom: ['chat'] }, { t: 'The WhatsApp Architecture', dom: ['chat'] },
  { t: 'How We’ve Scaled Dropbox', dom: ['storage'] }, { t: 'The Google File System', dom: ['storage'] }, { t: 'Differential Synchronization', dom: ['storage'] },
  { t: 'Haystack: fotoğraf depolama', dom: ['storage', 'video'] }, { t: 'Announcing Snowflake', dom: ['chat'] }, { t: 'Timelines at Scale', dom: [] }, { t: 'Scaling Pinterest', dom: [] },
];

export default {
  diagrams: {
    intro: INTRO,
    'learn-from-real-systems': LEARN,
    'shared-principles': SHARED,
    'real-world-reading-list': ARCHIVE,
    'tech-to-problem': TECH,
    'engineering-blogs': BLOGS,
    'practice-journey': PRACTICE,
    'flow:0': READFLOW,
    'flow:1': PREPFLOW,
  },
  interactions: [
    { id: 'c16-learn', after: 'learn-from-real-systems', type: 'choice', title: 'Kestirme', q: 'Tasarım becerisi yıllar içinde birikir. Bölümün önerdiği kestirme ve okurken sorman gereken soru hangisi?',
      options: ['Gerçek sistemlerin mimarisini incelemek; her teknoloji için “hangi problemi çözüyor?” diye sormak', 'Popüler teknolojilerin adlarını ezberlemek', 'Sadece algoritma sorusu çözmek', 'Tek bir şirketin bütün kodunu okumak'], answer: 0,
      explain: 'Gerçek mimariler, başkalarının yıllarca yaşadığı sorunlara ve çözümlere kısa yoldan bakmanı sağlar; “neden bu araç?” sorusu bilgiyi kalıcı kılar.' },
    { id: 'c16-princ', after: 'shared-principles', type: 'buckets', title: 'Prensip mi, teknoloji mi?', q: 'Her kartı doğru katmana yerleştir.', buckets: ['Prensip (neden)', 'Teknoloji (nasıl)'],
      items: [{ text: 'Cache', bucket: 0 }, { text: 'Replikasyon', bucket: 0 }, { text: 'Denormalizasyon', bucket: 0 }, { text: 'Sharding', bucket: 0 }, { text: 'Asenkron kuyruk', bucket: 0 },
        { text: 'Memcache', bucket: 1 }, { text: 'Dynamo', bucket: 1 }, { text: 'Bigtable', bucket: 1 }, { text: 'Erlang', bucket: 1 }, { text: 'Snowflake', bucket: 1 }],
      explain: 'Prensip kalıcı fikirdir; teknoloji onun bir uygulaması. İkisini birlikte öğrenince hem “neden” hem “nasıl” sorusunu cevaplarsın.' },
    { id: 'c16-case', after: 'shared-principles', type: 'match', title: 'Vaka ↔ seviye', q: 'Her vaka çalışmasını bu oyunda karşılığı olan seviyeyle eşleştir.',
      pairs: [['Announcing Snowflake', 'Seviye 7 · Benzersiz ID'], ['Dynamo', 'Seviye 6 · Key-value store'], ['Timelines at Scale', 'Seviye 11 · News feed'], ['Facebook Chat', 'Seviye 12 · Chat'],
        ['YouTube Architecture', 'Seviye 14 · Video'], ['How We’ve Scaled Dropbox', 'Seviye 15 · Bulut sürücü'], ['Scaling Memcache at Facebook', 'Seviye 1 · Cache katmanı']],
      explain: 'Okuduğun her makaleyi daha önce kurduğun bir kavrama bağladığında, mülakatta “bunu gerçek bir sistem nasıl çözüyor?” sorusuna somut örnekle cevap verebilirsin.' },
    { id: 'c16-company', after: 'real-world-reading-list', type: 'buckets', title: 'Hangi raf?', q: 'Kaynakları şirket raflarına diz.', buckets: ['Facebook', 'Amazon', 'Netflix', 'Google', 'Twitter'],
      items: [{ text: 'Haystack: fotoğraf depolama', bucket: 0 }, { text: 'TAO: sosyal graf deposu', bucket: 0 }, { text: 'Multifeed', bucket: 0 }, { text: 'Dynamo', bucket: 1 },
        { text: 'Deney (A/B) platformu', bucket: 2 }, { text: 'Öneriler: beş yıldızın ötesi', bucket: 2 }, { text: 'Google File System', bucket: 3 }, { text: 'Differential Synchronization', bucket: 3 },
        { text: 'Bigtable', bucket: 3 }, { text: 'Snowflake', bucket: 4 }, { text: 'Timelines at Scale', bucket: 4 }],
      explain: 'Raf bilgisi tek başına amaç değil; ama hedef şirketin hangi problemleri yaşadığını bilmek mülakatın ilk adımında işini kolaylaştırır.' },
    { id: 'c16-arsiv', after: 'real-world-reading-list', type: 'custom', title: 'Arşiv rafı', q: 'Raftan çekilen 5 kartın her birini oyundaki ilgili seviyeye bağla. Karşılığı yoksa “yeni keşif alanı” de.',
      mount(root, api) {
        const blank = shuf(ARCH.filter(c => !c.ok.length))[0];
        const cards = shuf([blank, ...shuf(ARCH.filter(c => c !== blank)).slice(0, 4)]);
        let i = 0, wrong = 0;
        const wrap = h('div'), out = h('div', 'verdict', ''), prog = h('p', 'muted', '');
        out.hidden = true;
        new MutationObserver(() => { out.hidden = !out.textContent; }).observe(out, { childList: true, characterData: true, subtree: true });
        root.append(prog, wrap, out);
        const next = () => {
          wrap.innerHTML = '';
          if (i >= cards.length) { prog.textContent = `${cards.length}/${cards.length} kart bağlandı · ${wrong} yanlış deneme`; api.solved('Arşivdeki her kart ya bildiğin bir seviyeye bağlandı ya da yeni bir keşif alanı açtı: öğrenme burada bitmiyor.'); return; }
          const c = cards[i];
          prog.textContent = `Kart ${i + 1}/${cards.length}`;
          wrap.append(h('p', '', null));
          wrap.lastChild.append(h('b', '', c.t));
          const pool = new Set(c.ok.length ? [c.ok[0]] : []);
          const all = Object.keys(LVNAME).map(Number).filter(n => !c.ok.includes(n) && !(c.near || []).includes(n));
          while (pool.size < 3) pool.add(all[rnd(all.length)]);
          const opts = shuf([...pool]).map(n => ({ n, label: `Seviye ${n} · ${LVNAME[n]}` })).concat([{ n: 0, label: 'Bu oyunda karşılığı yok — yeni keşif alanı' }]);
          const box = h('div', 'opts');
          opts.forEach(o => {
            const b = h('button', 'opt', o.label);
            b.onclick = () => {
              const ok = o.n === 0 ? c.ok.length === 0 : c.ok.includes(o.n);
              if (!ok) { wrong++; b.classList.add('wrong'); b.disabled = true; out.textContent = o.n === 0 ? 'Bu konunun oyunda bir karşılığı var. Başlığa tekrar bak.' : 'Bu kart o seviyenin konusuyla örtüşmüyor.'; return; }
              b.classList.add('right'); [...box.children].forEach(x => x.disabled = true);
              out.textContent = '';
              if (o.n) { const a = h('a', '', `Seviye ${o.n}’e dönüp tekrar et ↗`); a.href = '#seviye-' + o.n; a.target = '_blank'; a.rel = 'noopener'; out.append(document.createTextNode('Doğru bağlantı. '), a); }
              else out.textContent = 'Doğru: kitabın hiçbir bölümü bu konuyu işlemiyor; yeni bir keşif alanı. Okuma listene ekle!';
              const nb = h('button', 'primary', 'Sonraki kart ›'); nb.style.marginTop = '8px'; nb.onclick = () => { i++; out.textContent = ''; next(); }; wrap.append(nb);
            };
            box.append(b);
          });
          wrap.append(box);
        };
        next();
      } },
    { id: 'c16-tech', after: 'tech-to-problem', type: 'match', title: 'Alet çantası', q: 'Her teknolojiyi çözdüğü problemle eşleştir (son çift bonus).',
      pairs: [['Memcache', 'Okuma yükünü bellekte karşılamak (cache)'], ['Dynamo', 'Yüksek erişilebilir key-value store'], ['Bigtable', 'Yapılandırılmış veri için dağıtık depolama'], ['Haystack', 'Fotoğraf depolama'],
        ['TAO', 'Sosyal graf veri deposu'], ['Snowflake', 'Yüksek ölçekte benzersiz ID üretmek'], ['Differential Synchronization', 'Birlikte düzenlenen belgeleri eşitlemek']],
      explain: 'Tornavidayı tanıyan, vidayı görünce çekiç aramaz: mülakatta bir teknoloji önerirken hangi problemi çözdüğünü de söyle.' },
    { id: 'c16-blog', after: 'engineering-blogs', type: 'buckets', title: 'Hazırlık listesi', q: 'Gelecek hafta kurgusal Akıntı Video’da mülakatın var. Eylemleri ayır.', buckets: ['Bölümün önerisi', 'Önerilmiyor'],
      items: [{ text: 'Şirketin mühendislik blogunu okumak', bucket: 0 }, { text: 'Benimsedikleri teknolojileri ve sistemleri tanımak', bucket: 0 }, { text: 'Okuduğun teknolojinin hangi problemi çözdüğünü araştırmak', bucket: 0 },
        { text: 'Hem ortak prensiplere hem alttaki teknolojilere dikkat etmek', bucket: 0 }, { text: 'Teknoloji adlarını ezberleyip nedenini önemsememek', bucket: 1 }, { text: '“Kitap bitti, artık okumaya gerek yok” demek', bucket: 1 }],
      explain: 'Hedef şirketi tanımak Adım 1’deki “teknoloji yığını ve mevcut servisler” sorularında avantaj sağlar; okumak ise mülakattan sonra da süren bir alışkanlıktır.' },
    { id: 'c16-plan', after: 'engineering-blogs', type: 'custom', title: 'Okuma planı', q: 'Kurgusal hedef şirketin için tam 5 kaynaklık bir plan kur. Plan puanı en az 60 olmalı.',
      mount(root, api) {
        const co = PLAN_CO[rnd(PLAN_CO.length)];
        const OWN = { t: `${co.n} mühendislik blogu`, own: true, dom: [] };
        const list = [OWN, ...shuf(PLAN_SRC)];
        const picked = new Set();
        root.append(h('p', 'muted', `Hedef: ${co.n} (${co.d}). Alanla eşleşen her kaynak +20, şirketin kendi blogu +20 ve zorunlu.`));
        const pool = h('div', 'pool'); root.append(pool);
        const meter = h('div', 'verdict', ''); root.append(meter);
        const row = h('div', 'simctl'); const go = h('button', 'primary', 'Planı değerlendir'); row.append(go); root.append(row);
        const score = () => [...picked].reduce((s, k) => s + (list[k].own || list[k].dom.includes(co.dom) ? 20 : 0), 0);
        const draw = () => { meter.textContent = `Seçilen: ${picked.size}/5 · plan puanı: ${score()}`; };
        list.forEach((s, k) => {
          const b = h('button', 'token', s.t);
          b.onclick = () => { if (picked.has(k)) picked.delete(k); else if (picked.size < 5) picked.add(k); b.classList.toggle('sel', picked.has(k)); [...pool.children].forEach(x => x.classList.remove('right', 'wrong')); draw(); };
          pool.append(b);
        });
        go.onclick = () => {
          if (picked.size !== 5) { api.fail('Tam 5 kaynak seç.'); return; }
          [...picked].forEach(k => pool.children[k].classList.add(list[k].own || list[k].dom.includes(co.dom) ? 'right' : 'wrong'));
          if (!picked.has(0)) { api.fail(`Zorunlu madde eksik: hedef şirketin kendi mühendislik blogu (${co.n} mühendislik blogu). Mülakattan önce ilk okunacak kaynak o.`); return; }
          if (score() < 60) { api.fail('Kırmızı kaynaklar şirketin alanıyla zayıf bağlantılı. Alanla ilgili olanlarla değiştir.'); return; }
          api.solved(`Plan puanı ${score()}. Hem şirketin kendi yığınını hem de alanındaki gerçek sistemleri okuyacaksın.`);
        };
        draw();
      } },
    { id: 'c16-habit', after: 'practice-journey', type: 'custom', title: 'Pratik zinciri', q: '7 günlük zinciri başlat. Her gün bir görevi bitirince kutuyu işaretle; ilerlemen bu tarayıcıda saklanır.',
      mount(root, api) {
        const DAYS = ['Bir vaka çalışması oku, çözdüğü problemi tek cümleyle yaz', 'Bir mühendislik blog yazısı oku', 'Bir problemi 4 adımla 45 dakikada çöz (Seviye 3)', 'Bir peçete hesabı yap (Seviye 2)',
          'Okuduğun bir teknolojiyi bir seviye kavramına bağla', 'Bir arkadaşınla bir tasarımı tartış', 'Kendi tasarımının darboğazlarını yaz'];
        let done = [];
        try { done = JSON.parse(localStorage.getItem(HABIT_KEY) || '[]'); if (!Array.isArray(done)) done = []; } catch (e) { done = []; }
        const grid = h('div', 'opts'); const out = h('div', 'verdict', ''); root.append(grid, out);
        const save = () => { try { localStorage.setItem(HABIT_KEY, JSON.stringify(done)); } catch (e) { /* depolama kapalı olabilir */ } };
        const draw = () => {
          grid.innerHTML = '';
          DAYS.forEach((d, i) => {
            const on = done.includes(i);
            const b = h('button', 'opt' + (on ? ' right' : ''), `${on ? '✓' : '○'} Gün ${i + 1}: ${d}`);
            b.setAttribute('aria-pressed', String(on));
            b.onclick = () => { done = on ? done.filter(x => x !== i) : [...done, i]; save(); draw(); };
            grid.append(b);
          });
          out.textContent = done.length >= 7 ? '7/7 — “Practice makes perfect” rozeti senin! Yeni bir zincire başlayabilirsin.' : `${done.length}/7 gün tamam.`;
          if (done.length >= 1) api.solved(done.length >= 7 ? 'Zincir tamam: practice makes perfect.' : 'Zincir başladı. Asıl ödül her gün biraz pratik.');
        };
        draw();
      } },
    { id: 'c16-flow', after: 'flows', type: 'order', title: 'Okuma ritüeli', q: 'Bir vaka çalışmasını okuma adımlarını sırala.',
      items: ['İlgilendiğin problemle ilgili bir kaynak seç', 'Sistemin çözdüğü problemi tek cümleyle yaz', 'Kullanılan ortak prensipleri işaretle', 'Teknolojileri listele ve her birinin hangi problemi çözdüğünü cevapla', 'Oyundaki ilgili seviyeye dönüp bağlantı kur', 'Öğrendiğini bir tasarım alıştırmasında uygula'],
      explain: 'Seç → özetle → prensip → teknoloji → bağla → uygula. Son adım olmadan okuma bilgi olarak kalır, beceriye dönüşmez.' },
    { id: 'c16-trade', after: 'trade', type: 'choice', title: 'Strateji', q: 'Mülakatına iki hafta var ve uzun vadede de gelişmek istiyorsun. En dengeli okuma stratejisi hangisi?',
      options: ['Kısa vadede hedef şirketin bloguna odaklan, uzun vadede düzenli ve geniş okumayı alışkanlık yap', 'Sadece hedef şirketin blogunu oku, sonra bırak', 'Sadece prensip oku; teknoloji adları önemsiz', 'Mülakattan sonra okumaya başla'], answer: 0,
      explain: 'Hedef şirket bilgisi Adım 1’de işe yarar; geniş ve düzenli okuma ise seni zamanla daha iyi bir mühendis yapar. İkisi birbirini tamamlar.' },
  ],
};
