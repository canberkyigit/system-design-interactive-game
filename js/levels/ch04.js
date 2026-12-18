// Seviye 4: Rate limiter — diyagramlar ve mini görevler. Metin içeriği data/ch04.json'dadır.
const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166';

const D_ARCH = {
  title: 'Sayaçlar Redis’te: üst düzey mimari',
  nodes: [{ id: 'c', kind: 'user', x: 100, y: 260, label: 'İstemci' }, { id: 'mw', kind: 'limiter', x: 400, y: 260, label: 'Rate limiter', sub: 'middleware' },
    { id: 'r', kind: 'kv', x: 400, y: 440, label: 'Redis', sub: 'INCR · EXPIRE' }, { id: 'api', kind: 'api', x: 780, y: 260, label: 'API sunucuları' }],
  edges: [['c', 'mw'], ['mw', 'r', 'sayaç'], ['mw', 'api']],
  flows: [
    { name: 'Limit dolmadı', color: GREEN, steps: [
      { from: 'c', to: 'mw', text: 'İstek önce rate limiting middleware’ine gelir.' },
      { from: 'mw', to: 'r', text: 'Middleware bu kullanıcının (ya da IP’nin) kovasındaki sayacı Redis’ten çeker: 7, limit 10.' },
      { from: 'mw', to: 'api', text: 'Limit dolmamış: istek API sunucularına iletilir.' },
      { from: 'mw', to: 'r', text: 'Aynı anda sayaç INCR ile 8’e çıkar; EXPIRE sayesinde pencere bitince anahtar kendiliğinden silinir.' }] },
    { name: 'Limit doldu', color: RED, steps: [
      { from: 'c', to: 'mw', text: 'Aynı kullanıcıdan yeni bir istek.' },
      { from: 'mw', to: 'r', text: 'Sayaç zaten 10: limit dolmuş.' },
      { from: 'mw', to: 'c', text: 'İstek API’ye hiç ulaşmaz; istemciye HTTP 429 döner.' }] }],
};

const D_TOKEN = {
  title: 'Token bucket: kapasite 4, saniyede 2 jeton',
  nodes: [{ id: 'rf', kind: 'clock', x: 150, y: 100, label: 'Refiller', sub: '+2 jeton / sn' }, { id: 'u', kind: 'user', x: 150, y: 400, label: 'İstekler' },
    { id: 'b', kind: 'storage', x: 460, y: 260, label: 'Jeton kovası', sub: 'kapasite 4' }, { id: 'api', kind: 'api', x: 800, y: 140, label: 'API' }, { id: 'd', kind: 'generic', x: 800, y: 400, label: 'Drop', sub: 'HTTP 429' }],
  edges: [['rf', 'b', 'jeton'], ['u', 'b'], ['b', 'api'], ['b', 'd']],
  flows: [
    { name: 'Jeton var', color: GREEN, steps: [
      { from: 'u', to: 'b', text: 'İstek gelir: kovada en az bir jeton var mı?' },
      { from: 'b', to: 'b', text: 'Var: bir jeton kovadan alınır (4 → 3).' },
      { from: 'b', to: 'api', text: 'İstek geçer. Kovada jeton kaldıkça art arda gelen istekler de geçer: kısa burst’lere izin verilir.' }] },
    { name: 'Kova boş', color: RED, steps: [
      { from: 'u', to: 'b', text: 'Kısa sürede çok istek geldi; kovada jeton kalmadı.' },
      { from: 'b', to: 'd', text: 'Jeton yok: istek düşürülür (429).' },
      { from: 'rf', to: 'b', text: 'Refiller bir sonraki tikte jeton ekleyince istekler yeniden geçebilir.' }] },
    { name: 'Kova dolu', color: GOLD, steps: [
      { from: 'rf', to: 'b', text: 'Uzun süre istek gelmedi; refiller jeton eklemeye devam ediyor.' },
      { from: 'b', to: 'b', text: 'Kova 4 jetonla dolu: fazladan gelen jetonlar taşar ve kaybolur. Burst boyutu en fazla kapasite kadardır.' }] }],
};

const D_LEAK = {
  title: 'Leaking bucket: FIFO kuyruk + sabit çıkış hızı',
  nodes: [{ id: 'u', kind: 'user', x: 100, y: 260, label: 'İstekler' }, { id: 'q', kind: 'queue', x: 390, y: 260, label: 'FIFO kuyruk', sub: 'boyut = bucket size' },
    { id: 'd', kind: 'generic', x: 390, y: 440, label: 'Drop' }, { id: 'p', kind: 'worker', x: 640, y: 260, label: 'İşleyici', sub: 'outflow rate' }, { id: 'api', kind: 'api', x: 880, y: 260, label: 'API' }],
  edges: [['u', 'q'], ['q', 'd', 'dolu'], ['q', 'p'], ['p', 'api']],
  flows: [
    { name: 'Kuyrukta yer var', color: GREEN, steps: [
      { from: 'u', to: 'q', text: 'İstek gelir; kuyruk dolu değil, sona eklenir.' },
      { from: 'q', to: 'p', text: 'İşleyici kuyruğun başındaki isteği düzenli aralıklarla (ör. saniyede 1) çeker.' },
      { from: 'p', to: 'api', text: 'Çıkış hızı sabittir: API’ye giden trafik hiç dalgalanmaz.' }] },
    { name: 'Burst kuyruğu tıkadı', color: RED, steps: [
      { from: 'u', to: 'q', text: 'Kısa sürede çok istek geldi; kuyruk eski isteklerle doldu.' },
      { from: 'q', to: 'd', text: 'Yeni gelen istekler, kuyrukta yer açılana kadar düşürülür.' },
      { from: 'q', to: 'p', text: 'İşleyici hâlâ eski istekleri sabit hızda eritiyor; taze istekler cezalandırıldı.' }] }],
};

const D_LOG = {
  title: 'Sliding window log: limit dakikada 2',
  nodes: [{ id: 'u', kind: 'user', x: 100, y: 260, label: 'İstemci' }, { id: 'rl', kind: 'limiter', x: 400, y: 260, label: 'Limiter', sub: '2 istek / dk' },
    { id: 'z', kind: 'kv', x: 400, y: 450, label: 'Sorted set', sub: 'timestamp log' }, { id: 'api', kind: 'api', x: 760, y: 140, label: 'API' }, { id: 'd', kind: 'generic', x: 760, y: 400, label: 'Red', sub: '429' }],
  edges: [['u', 'rl'], ['rl', 'z'], ['rl', 'api'], ['rl', 'd']],
  flows: [{ name: 'Dört istek', steps: [
    { from: 'u', to: 'rl', text: '1:00:01 — log boş.' },
    { from: 'rl', to: 'z', text: 'Silinecek eski kayıt yok; 1:00:01 eklenir. Log boyutu 1 ≤ 2.' },
    { from: 'rl', to: 'api', text: 'Kabul.' },
    { from: 'u', to: 'rl', text: '1:00:30 — eklenir, boyut 2 ≤ 2: kabul.' },
    { from: 'rl', to: 'api', text: 'İkinci istek de geçer.' },
    { from: 'u', to: 'rl', text: '1:00:50 — eklenir, boyut 3 > 2.' },
    { from: 'rl', to: 'd', text: 'Reddedilir; ama timestamp’i log’da KALIR (bellek maliyeti buradan gelir).' },
    { from: 'u', to: 'rl', text: '1:01:40 — geçerli aralık [1:00:40, 1:01:40).' },
    { from: 'rl', to: 'z', text: '1:00:01 ve 1:00:30 eskidi, silinir. Log: 1:00:50, 1:01:40 → boyut 2.' },
    { from: 'rl', to: 'api', text: 'Kabul. Hiçbir kayan pencerede limit aşılmaz.' }] }],
};

const D_DETAIL = {
  title: 'Detaylı tasarım',
  nodes: [{ id: 'rules', kind: 'doc', x: 120, y: 80, label: 'Kurallar', sub: 'diskte config' }, { id: 'wk', kind: 'worker', x: 380, y: 80, label: 'Worker’lar' },
    { id: 'rc', kind: 'cache', x: 640, y: 80, label: 'Kural cache’i' }, { id: 'c', kind: 'user', x: 120, y: 300, label: 'İstemci' },
    { id: 'mw', kind: 'limiter', x: 400, y: 300, label: 'Rate limiter', sub: 'middleware' }, { id: 'r', kind: 'kv', x: 400, y: 460, label: 'Redis', sub: 'sayaç + son zaman' },
    { id: 'api', kind: 'api', x: 720, y: 270, label: 'API sunucuları' }, { id: 'q', kind: 'queue', x: 880, y: 440, label: 'Mesaj kuyruğu' }],
  edges: [['rules', 'wk'], ['wk', 'rc'], ['rc', 'mw'], ['c', 'mw'], ['mw', 'r'], ['mw', 'api'], { from: 'mw', to: 'q', dashed: true, label: 'seçenek 2' }],
  flows: [
    { name: 'Başarılı istek', color: GREEN, steps: [
      { from: 'rules', to: 'wk', text: 'Kurallar config dosyası olarak diskte durur; worker’lar onları sık sık okur.' },
      { from: 'wk', to: 'rc', text: 'Worker’lar kuralları hızlı erişim için cache’e koyar.' },
      { from: 'c', to: 'mw', text: 'İstemcinin isteği önce rate limiter middleware’ine gelir.' },
      { from: 'rc', to: 'mw', text: 'Middleware ilgili kuralı cache’ten yükler (ör. login: dakikada 5).' },
      { from: 'mw', to: 'r', text: 'Sayacı ve son istek zamanını Redis’ten çeker.' },
      { from: 'mw', to: 'api', text: 'Limitin altında: istek API sunucularına iletilir.' }] },
    { name: 'Limitlenen istek', color: RED, steps: [
      { from: 'c', to: 'mw', text: 'Aynı istemciden bir istek daha.' },
      { from: 'mw', to: 'r', text: 'Redis’teki sayaç limiti gösteriyor.' },
      { from: 'mw', to: 'c', text: 'İstemciye 429 Too Many Requests ve X-Ratelimit-Retry-After döner.' },
      { from: 'mw', to: 'q', text: 'İstek ya düşürülür (seçenek 1) ya da sonra işlenmek üzere kuyruğa yollanır (seçenek 2).' }] }],
};

const D_RACE = {
  title: 'Race condition: oku → kontrol et → yaz',
  nodes: [{ id: 'a', kind: 'server', x: 150, y: 120, label: 'İstek A' }, { id: 'b', kind: 'server', x: 150, y: 400, label: 'İstek B' },
    { id: 'r', kind: 'kv', x: 520, y: 260, label: 'Redis', sub: 'sayaç' }, { id: 'lua', kind: 'lock', x: 860, y: 260, label: 'Lua script', sub: 'atomik adım' }],
  edges: [['a', 'r'], ['b', 'r'], { from: 'lua', to: 'r', dashed: true }],
  flows: [
    { name: 'Bozuk akış', color: RED, steps: [
      { from: 'r', to: 'r', text: 'Redis’te sayaç = 3.' },
      { from: 'a', to: 'r', text: 'A sayacı okur: 3.' },
      { from: 'b', to: 'r', text: 'A yazmadan önce B de okur: 3.' },
      { from: 'a', to: 'r', text: 'A: 3+1 limiti aşmıyor → 4 yazar.' },
      { from: 'b', to: 'r', text: 'B: 3+1 limiti aşmıyor → yine 4 yazar.' },
      { from: 'r', to: 'r', text: 'Sonuç 4, olması gereken 5. Bir artış kayboldu; yoğun trafikte limit delinir.' }] },
    { name: 'Atomik çözüm', color: GREEN, steps: [
      { from: 'a', to: 'lua', text: 'A, oku-kontrol-artır işini tek bir Lua script’i olarak gönderir.' },
      { from: 'lua', to: 'r', text: 'Redis script’i bölünmeden çalıştırır: 3 → 4.' },
      { from: 'b', to: 'lua', text: 'B’nin script’i ancak A’nınki bitince çalışır: 4 → 5. Kilit kadar yavaşlatmaz.' }] }],
};

export default {
  diagrams: {
    intro: {
      title: 'Kapı bekçisi: rate limiter',
      nodes: [{ id: 'u', kind: 'user', x: 90, y: 260, label: 'İstemciler' }, { id: 'rules', kind: 'doc', x: 330, y: 80, label: 'Kurallar' },
        { id: 'rl', kind: 'limiter', x: 330, y: 260, label: 'Rate limiter' }, { id: 'redis', kind: 'kv', x: 330, y: 440, label: 'Redis', sub: 'sayaçlar' },
        { id: 'api', kind: 'api', x: 640, y: 150, label: 'API sunucuları' }, { id: 'q', kind: 'queue', x: 640, y: 380, label: 'Kuyruk' }, { id: 'w', kind: 'worker', x: 880, y: 380, label: 'Sonra işle' }],
      edges: [['u', 'rl'], ['rules', 'rl'], ['rl', 'redis'], ['rl', 'api'], { from: 'rl', to: 'q', dashed: true }, ['q', 'w']],
      flows: [
        { name: 'Normal istek', color: GREEN, steps: [
          { from: 'u', to: 'rl', text: 'Her istek API’ye varmadan önce kapı bekçisinden geçer.' },
          { from: 'rules', to: 'rl', text: 'Kural: kullanıcı başına dakikada 10 istek.' },
          { from: 'rl', to: 'redis', text: 'Bekçi bu kullanıcının sayacına bakar: 4/10.' },
          { from: 'rl', to: 'api', text: 'Limit altında: istek geçer, sayaç 5 olur.' }] },
        { name: 'Bot saldırısı', color: RED, steps: [
          { from: 'u', to: 'rl', text: 'Bir bot saniyede onlarca istek gönderiyor.' },
          { from: 'rl', to: 'redis', text: 'Sayaç limiti çoktan aşmış.' },
          { from: 'rl', to: 'u', text: 'Fazla istekler 429 ile geri döner; sunucular ve bütçe korunur.' },
          { from: 'rl', to: 'q', text: 'Önemli işler (ör. siparişler) atılmak yerine sonra işlenmek üzere kuyruğa da alınabilir.' }] }],
    },
    'rate-limiter-basics': {
      nodes: [{ id: 'p', kind: 'user', x: 110, y: 90, label: 'Kullanıcı', sub: '2 gönderi / sn' }, { id: 'ip', kind: 'browser', x: 110, y: 260, label: 'IP adresi', sub: '10 hesap / gün' },
        { id: 'dev', kind: 'mobile', x: 110, y: 430, label: 'Cihaz', sub: '5 ödül / hafta' }, { id: 'rl', kind: 'limiter', x: 470, y: 260, label: 'Rate limiter' }, { id: 'api', kind: 'api', x: 830, y: 260, label: 'API' }],
      edges: [['p', 'rl'], ['ip', 'rl'], ['dev', 'rl'], ['rl', 'api']],
      flows: [{ name: 'Farklı anahtarlar', steps: [
        { from: 'p', to: 'rl', text: 'Kural kullanıcıya bağlı olabilir: saniyede en fazla 2 gönderi.' },
        { from: 'ip', to: 'rl', text: '…IP adresine bağlı olabilir: aynı IP’den günde en fazla 10 hesap.' },
        { from: 'dev', to: 'rl', text: '…ya da cihaza: haftada en fazla 5 ödül talebi.' },
        { from: 'rl', to: 'api', text: 'Eşiğin altındaki çağrılar geçer; eşiği aşan tüm fazlalık engellenir.' }] }],
    },
    'rate-limiter-benefits': {
      nodes: [{ id: 'bot', kind: 'user', x: 110, y: 120, label: 'Bot / DoS' }, { id: 'u', kind: 'user', x: 110, y: 400, label: 'Gerçek kullanıcı' },
        { id: 'rl', kind: 'limiter', x: 400, y: 260, label: 'Rate limiter' }, { id: 'api', kind: 'api', x: 680, y: 140, label: 'Kendi API’miz' }, { id: 'pay', kind: 'cloud', x: 880, y: 380, label: '3. parti API', sub: 'çağrı başına ücret' }],
      edges: [['bot', 'rl'], ['u', 'rl'], ['rl', 'api'], ['api', 'pay']],
      flows: [{ name: 'Üç fayda', steps: [
        { from: 'bot', to: 'rl', text: 'DoS: kasıtlı ya da kazara yağan istekler kaynakları tüketmesin diye fazlası bloklanır.' },
        { from: 'u', to: 'rl', text: 'Gerçek kullanıcının makul istekleri geçer.' },
        { from: 'rl', to: 'api', text: 'Sunucular aşırı yüklenmez; daha az sunucuyla idare edilir.' },
        { from: 'api', to: 'pay', text: 'Kredi kontrolü, ödeme gibi ücretli dış API çağrıları sınırlanınca maliyet düşer.' }] }],
    },
    'limiter-placement': {
      nodes: [{ id: 'c', kind: 'mobile', x: 110, y: 260, label: 'İstemci' }, { id: 'mw', kind: 'limiter', x: 430, y: 260, label: 'Rate limiter', sub: 'middleware · 2 istek/sn' }, { id: 'api', kind: 'api', x: 800, y: 260, label: 'API sunucuları' }],
      edges: [['c', 'mw'], ['mw', 'api']],
      flows: [{ name: '1 saniyede 3 istek', steps: [
        { from: 'c', to: 'mw', text: 'İstek 1 middleware’e gelir.' },
        { from: 'mw', to: 'api', text: 'Limit 2/sn: geçer.' },
        { from: 'c', to: 'mw', text: 'İstek 2…' },
        { from: 'mw', to: 'api', text: '…o da geçer.' },
        { from: 'c', to: 'mw', text: 'Aynı saniyede istek 3.' },
        { from: 'mw', to: 'c', text: 'Middleware keser: HTTP 429 Too Many Requests. İstek API’ye hiç ulaşmadı.' }] }],
    },
    'api-gateway': {
      nodes: [{ id: 'c', kind: 'user', x: 100, y: 260, label: 'İstemci' }, { id: 'gw', kind: 'limiter', x: 370, y: 260, label: 'API gateway', sub: 'tam yönetilen' },
        { id: 's1', kind: 'service', x: 680, y: 110, label: 'Sipariş servisi' }, { id: 's2', kind: 'service', x: 680, y: 410, label: 'Ödeme servisi' }, { id: 'st', kind: 'storage', x: 890, y: 260, label: 'Statik içerik' }],
      edges: [['c', 'gw'], ['gw', 's1'], ['gw', 's2'], ['gw', 'st']],
      flows: [{ name: 'Gateway’in işleri', steps: [
        { from: 'c', to: 'gw', text: 'Mikroservis dünyasında istekler tek kapıdan girer.' },
        { from: 'gw', to: 'gw', text: 'SSL sonlandırma, kimlik doğrulama, IP whitelist… ve rate limiting de burada.' },
        { from: 'gw', to: 's1', text: 'Limit altındaki istek ilgili servise yönlenir.' },
        { from: 'gw', to: 'st', text: 'Statik içerik de gateway üzerinden sunulabilir.' }] }],
    },
    'token-bucket': D_TOKEN,
    'bucket-count': {
      nodes: [{ id: 'u', kind: 'user', x: 110, y: 260, label: 'Kullanıcı 42' }, { id: 'b1', kind: 'storage', x: 460, y: 90, label: 'Gönderi kovası', sub: '1 / sn' },
        { id: 'b2', kind: 'storage', x: 460, y: 260, label: 'Arkadaş kovası', sub: '150 / gün' }, { id: 'b3', kind: 'storage', x: 460, y: 430, label: 'Beğeni kovası', sub: '5 / sn' }, { id: 'api', kind: 'api', x: 820, y: 260, label: 'API' }],
      edges: [['u', 'b1'], ['u', 'b2'], ['u', 'b3'], ['b1', 'api'], ['b2', 'api'], ['b3', 'api']],
      flows: [{ name: 'Endpoint başına kova', steps: [
        { from: 'u', to: 'b1', text: 'POST /gonderi isteği yalnızca gönderi kovasından jeton harcar.' },
        { from: 'u', to: 'b3', text: 'Beğeni isteği ayrı bir kovaya bakar: farklı oran, farklı kova.' },
        { from: 'u', to: 'b2', text: 'Arkadaş ekleme günlük kovadan düşer.' },
        { from: 'b2', to: 'api', text: 'Sonuç: kullanıcı başına 3 kova. IP bazlı kuralda her IP’ye bir kova, sistem geneli limitte tek global kova.' }] }],
    },
    'leaking-bucket': D_LEAK,
    'fixed-window-counter': {
      nodes: [{ id: 'u', kind: 'user', x: 100, y: 260, label: 'İstemci' }, { id: 'cnt', kind: 'clock', x: 430, y: 260, label: 'Pencere sayacı', sub: 'limit 3 / sn' },
        { id: 'api', kind: 'api', x: 780, y: 130, label: 'API' }, { id: 'd', kind: 'generic', x: 780, y: 400, label: 'Drop' }],
      edges: [['u', 'cnt'], ['cnt', 'api'], ['cnt', 'd']],
      flows: [{ name: 'Bir saniyelik pencere', steps: [
        { from: 'u', to: 'cnt', text: 'Zaman 1 saniyelik bloklara bölünmüş; bu blokta sayaç 0.' },
        { from: 'cnt', to: 'api', text: 'İstek 1, 2, 3: sayaç her istekte 1 artar, hepsi geçer.' },
        { from: 'u', to: 'cnt', text: 'Aynı blokta 4. istek: sayaç eşikte.' },
        { from: 'cnt', to: 'd', text: 'Yeni pencere başlayana kadar gelen her şey düşürülür.' },
        { from: 'cnt', to: 'cnt', text: 'Saniye dolunca yeni pencere, yeni sayaç (0). Kota pencere başında sıfırlanır.' }] }],
    },
    'sliding-window-log': D_LOG,
    'redis-counter-architecture': D_ARCH,
    'rate-limiting-rules': {
      nodes: [{ id: 'f', kind: 'doc', x: 140, y: 260, label: 'Config dosyası', sub: 'diskte' }, { id: 'm', kind: 'bell', x: 500, y: 110, label: 'messaging', sub: 'marketing: 5 / gün' },
        { id: 'a', kind: 'lock', x: 500, y: 410, label: 'auth', sub: 'login: 5 / dk' }, { id: 'rl', kind: 'limiter', x: 840, y: 260, label: 'Rate limiter' }],
      edges: [['f', 'm', 'domain'], ['f', 'a', 'domain'], ['m', 'rl'], ['a', 'rl']],
      flows: [{ name: 'Kural okuma', steps: [
        { from: 'f', to: 'm', text: 'domain: messaging · key: message_type = marketing · unit: day · requests_per_unit: 5.' },
        { from: 'm', to: 'rl', text: 'Anlamı: günde en fazla 5 pazarlama mesajı.' },
        { from: 'f', to: 'a', text: 'domain: auth · key: auth_type = login · unit: minute · requests_per_unit: 5.' },
        { from: 'a', to: 'rl', text: 'Anlamı: bir dakikada en fazla 5 giriş denemesi.' }] }],
    },
    'exceeding-limit': {
      nodes: [{ id: 'c', kind: 'user', x: 100, y: 260, label: 'İstemci' }, { id: 'rl', kind: 'limiter', x: 400, y: 260, label: 'Rate limiter' },
        { id: 'd', kind: 'generic', x: 760, y: 110, label: 'Drop', sub: 'seçenek 1' }, { id: 'q', kind: 'queue', x: 700, y: 410, label: 'Kuyruk', sub: 'seçenek 2' }, { id: 'w', kind: 'worker', x: 900, y: 300, label: 'Sonra işle' }],
      edges: [['c', 'rl'], ['rl', 'd'], ['rl', 'q'], ['q', 'w']],
      flows: [
        { name: 'Drop', color: RED, steps: [
          { from: 'c', to: 'rl', text: 'Limit aşan istek.' },
          { from: 'rl', to: 'c', text: 'İstemciye 429 (too many requests).' },
          { from: 'rl', to: 'd', text: 'İstek atılır.' }] },
        { name: 'Kuyruğa al', color: GOLD, steps: [
          { from: 'c', to: 'rl', text: 'Aşırı yük anında gelen bir sipariş limitlendi.' },
          { from: 'rl', to: 'q', text: 'Kaybetmek yerine kuyruğa alınır.' },
          { from: 'q', to: 'w', text: 'Sistem rahatlayınca sipariş işlenir.' }] }],
    },
    'rate-limit-headers': {
      nodes: [{ id: 'c', kind: 'browser', x: 150, y: 260, label: 'İstemci' }, { id: 'rl', kind: 'limiter', x: 500, y: 260, label: 'Rate limiter' }, { id: 'api', kind: 'api', x: 850, y: 260, label: 'API' }],
      edges: [['c', 'rl'], ['rl', 'api']],
      flows: [
        { name: 'Normal yanıt', color: GREEN, steps: [
          { from: 'c', to: 'rl', text: 'İstemci istek gönderir.' },
          { from: 'rl', to: 'api', text: 'Limit altında: istek işlenir.' },
          { from: 'rl', to: 'c', text: 'Yanıtta: X-Ratelimit-Limit: 10 (pencere başına hak) · X-Ratelimit-Remaining: 3 (kalan hak).' }] },
        { name: '429 yanıtı', color: RED, steps: [
          { from: 'c', to: 'rl', text: 'Hak bitti ama istemci yine istek atıyor.' },
          { from: 'rl', to: 'c', text: '429 + X-Ratelimit-Retry-After: 18 → “18 saniye bekle, sonra dene.”' }] }],
    },
    'detailed-design': D_DETAIL,
    'race-condition': D_RACE,
    'synchronization-issue': {
      nodes: [{ id: 'c1', kind: 'user', x: 100, y: 120, label: 'İstemci 1' }, { id: 'c2', kind: 'user', x: 100, y: 400, label: 'İstemci 2' },
        { id: 'l1', kind: 'limiter', x: 430, y: 120, label: 'Limiter 1' }, { id: 'l2', kind: 'limiter', x: 430, y: 400, label: 'Limiter 2' }, { id: 'r', kind: 'kv', x: 810, y: 260, label: 'Merkezi Redis' }],
      edges: [['c1', 'l1'], ['c2', 'l2'], { from: 'c2', to: 'l1', dashed: true }, ['l1', 'r'], ['l2', 'r']],
      flows: [
        { name: 'Senkronizasyon yok', color: RED, steps: [
          { from: 'c1', to: 'l1', text: 'İstemci 1 limiter 1’e gidiyor; sayacı orada tutuluyor.' },
          { from: 'c2', to: 'l2', text: 'İstemci 2’nin sayacı limiter 2’nin belleğinde.' },
          { from: 'c2', to: 'l1', text: 'Web katmanı stateless: istemci 2’nin sıradaki isteği limiter 1’e düştü. Limiter 1 onu hiç tanımıyor, sayım bozuldu.' }] },
        { name: 'Merkezi Redis', color: GREEN, steps: [
          { from: 'c2', to: 'l1', text: 'İstek hangi limiter’a düşerse düşsün…' },
          { from: 'l1', to: 'r', text: '…sayaç ortak Redis’ten okunur ve yazılır.' },
          { from: 'l2', to: 'r', text: 'Tüm limiter’lar aynı gerçeği görür. Sticky session’a gerek kalmaz; limiter eklemek kolay.' }] }],
    },
    'performance-optimization': {
      groups: [{ label: 'Avrupa', x: 30, y: 20, w: 940, h: 210 }, { label: 'Asya', x: 30, y: 290, w: 940, h: 210 }],
      nodes: [{ id: 'u1', kind: 'user', x: 130, y: 135, label: 'Kullanıcı' }, { id: 'e1', kind: 'server', x: 470, y: 135, label: 'Edge limiter' }, { id: 'r1', kind: 'kv', x: 800, y: 135, label: 'Sayaçlar' },
        { id: 'u2', kind: 'user', x: 130, y: 405, label: 'Kullanıcı' }, { id: 'e2', kind: 'server', x: 470, y: 405, label: 'Edge limiter' }, { id: 'r2', kind: 'kv', x: 800, y: 405, label: 'Sayaçlar' }],
      edges: [['u1', 'e1'], ['e1', 'r1'], ['u2', 'e2'], ['e2', 'r2'], { from: 'r1', to: 'r2', dashed: true, label: 'eventual consistency' }],
      flows: [{ name: 'Yakın edge + gevşek senkron', steps: [
        { from: 'u1', to: 'e1', text: 'Trafik otomatik olarak kullanıcıya en yakın edge noktasına yönlenir: gecikme düşer.' },
        { from: 'e1', to: 'r1', text: 'Karar yerel sayaçlarla hızlıca verilir.' },
        { from: 'u2', to: 'e2', text: 'Asya’daki kullanıcı da kendi bölgesindeki edge’e gider.' },
        { from: 'r1', to: 'r2', text: 'Bölgeler arası sayaçlar eventual consistency ile senkronlanır (ayrıntısı Seviye 6’da).' }] }],
    },
    monitoring: {
      nodes: [{ id: 'rl', kind: 'limiter', x: 140, y: 260, label: 'Rate limiter' }, { id: 'mon', kind: 'monitor', x: 450, y: 260, label: 'Analitik' },
        { id: 'r', kind: 'doc', x: 790, y: 110, label: 'Kurallar' }, { id: 'alg', kind: 'storage', x: 790, y: 410, label: 'Algoritma' }],
      edges: [['rl', 'mon', 'metrikler'], ['mon', 'r'], ['mon', 'alg']],
      flows: [
        { name: 'Kural çok katı', color: GOLD, steps: [
          { from: 'rl', to: 'mon', text: 'Veriler: geçerli isteklerin büyük kısmı 429 alıyor.' },
          { from: 'mon', to: 'r', text: 'Kural fazla katı: limit biraz gevşetilir.' }] },
        { name: 'Flash sale', color: RED, steps: [
          { from: 'rl', to: 'mon', text: 'Ani kampanya trafiğinde limiter işe yaramıyor.' },
          { from: 'mon', to: 'alg', text: 'Burst’e izin veren bir algoritmaya geç: token bucket iyi bir aday.' }] }],
    },
    'client-best-practices': {
      nodes: [{ id: 'c', kind: 'mobile', x: 110, y: 300, label: 'İstemci' }, { id: 'cc', kind: 'cache', x: 400, y: 100, label: 'İstemci cache’i' }, { id: 'rl', kind: 'limiter', x: 520, y: 340, label: 'Rate limiter' }, { id: 'api', kind: 'api', x: 860, y: 340, label: 'API' }],
      edges: [['c', 'cc'], ['c', 'rl'], ['rl', 'api']],
      flows: [{ name: 'Nazik istemci', steps: [
        { from: 'c', to: 'cc', text: 'Aynı veri lazımsa önce kendi cache’ine bakar; gereksiz çağrı yok.' },
        { from: 'c', to: 'rl', text: 'Limiti bilir, kısa sürede istek yağdırmaz.' },
        { from: 'rl', to: 'c', text: 'Yine de 429 gelirse hatayı yakalar, çökmez.' },
        { from: 'c', to: 'c', text: 'Retry’dan önce yeterince bekler (back off) ve zarifçe toparlanır.' }] }],
    },
    'flow:0': D_ARCH,
    'flow:1': D_DETAIL,
    'flow:2': D_TOKEN,
    'flow:3': D_LEAK,
    'flow:4': D_LOG,
    'flow:5': D_RACE,
  },

  interactions: [
    { id: 'c4-place', after: 'limiter-placement', type: 'choice', title: 'Senaryo', q: 'Mobil uygulamana bir rate limiter eklemek istiyorsun. Takım arkadaşın “uygulamanın içine koyalım, sunucuya hiç fazla istek gitmez” diyor. En güçlü itiraz hangisi?',
      options: ['İstemci kodu daha yavaş çalışır', 'İstemci tarafı limit kolayca atlatılır/sahtelenir ve istemci kodunun kontrolü bizde olmayabilir', 'HTTP 429 istemcide üretilemez', 'Mobil cihazlarda saat yoktur'], answer: 1,
      explain: 'Kötü niyetli biri istekleri doğrudan API’ye gönderebilir. Güvenilir sınırlama sunucu tarafında ya da API’nin önündeki bir middleware’de yapılır.' },
    { id: 'c4-gw', after: 'api-gateway', type: 'choice', title: 'Karar ver', q: 'Mikroservis mimarin zaten kimlik doğrulama ve IP whitelist yapan bir API gateway kullanıyor; ekibin küçük. Rate limiter’ı nereye koymak mantıklı?',
      options: ['Her mikroservisin içine ayrı ayrı yazmak', 'Mobil istemciye', 'Mevcut API gateway’e eklemek', 'Veritabanı trigger’ına'], answer: 2,
      explain: 'Gateway zaten varsa limiter’ı oraya eklemek doğal. Kendi limiter’ını yazmak zaman ister; mühendis kaynağı azsa ticari gateway iyi bir seçenek. Tam algoritma kontrolü istersen sunucu tarafında kendin yazarsın.' },
    { id: 'c4-tb', after: 'token-bucket', type: 'custom', title: 'Jeton kovasını oynat', q: 'Kapasite 4, dakikada 4 jeton refill. Her adımda sonucu ve kovada kalan jeton sayısını tahmin et.',
      mount(el, api) {
        const steps = [
          { t: '1:00:00', d: '1 istek geliyor. Kova dolu (4).', out: 'pass', rem: 3 },
          { t: '1:00:05', d: '3 istek art arda geliyor.', out: 'pass', rem: 0 },
          { t: '1:00:20', d: '1 istek daha geliyor.', out: 'drop', rem: 0 },
          { t: '1:01:00', d: 'İstek yok; bir dakika doldu, refiller çalışıyor.', out: null, rem: 4 },
        ];
        let i = 0, tokens = 4;
        el.innerHTML = `<div class="sliders" style="align-items:center"><div><svg id="c4tb-svg" viewBox="0 0 220 120" width="100%" style="max-width:260px" role="img" aria-label="Jeton kovası"></svg></div><div><p id="c4tb-step" style="font-weight:600"></p><div id="c4tb-out" class="opts" style="grid-template-columns:1fr 1fr"></div><label class="muted" style="display:block;margin-top:8px">Kovada kalan jeton <select id="c4tb-rem">${[0, 1, 2, 3, 4].map(n => `<option>${n}</option>`).join('')}</select></label><div class="navrow"><button class="primary" id="c4tb-chk">Kontrol et</button></div></div></div>`;
        const $ = s => el.querySelector(s); let choice = null;
        const drawSvg = () => { let s = '<path d="M40 20 L52 110 L168 110 L180 20" fill="none" stroke="#ffb199" stroke-width="3"/>'; for (let k = 0; k < tokens; k++) s += `<circle cx="${70 + k * 27}" cy="94" r="11" fill="#ffd166"/>`; s += `<text x="110" y="14" fill="#f4ead5" font-size="13" text-anchor="middle" font-family="Rubik">${tokens}/4 jeton</text>`; $('#c4tb-svg').innerHTML = s; };
        const draw = () => {
          drawSvg(); if (i >= steps.length) { $('#c4tb-step').textContent = 'Senaryo tamam!'; $('#c4tb-out').innerHTML = ''; $('#c4tb-chk').disabled = true; return; }
          const s = steps[i]; $('#c4tb-step').textContent = `${s.t} — ${s.d}`; choice = null; $('#c4tb-out').innerHTML = '';
          if (s.out) [['pass', 'Geçer'], ['drop', 'Drop (429)']].forEach(([v, n]) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = n; b.onclick = () => { choice = v; [...$('#c4tb-out').children].forEach(x => x.classList.remove('right')); b.classList.add('right'); }; $('#c4tb-out').append(b); });
          else $('#c4tb-out').innerHTML = '<p class="muted">Bu adımda yalnızca kalan jetonu tahmin et.</p>';
        };
        $('#c4tb-chk').onclick = () => {
          const s = steps[i]; const rem = +$('#c4tb-rem').value;
          if (s.out && !choice) { api.fail('Önce Geçer ya da Drop seç.'); return; }
          if (s.out && choice !== s.out) { api.fail(s.out === 'drop' ? 'Kovada jeton kaldı mı? 1:00:05’te üç istek son jetonları harcadı; refill dakikada bir.' : 'Kovada yeterli jeton var: her istek bir jeton harcar ve geçer.'); return; }
          if (rem !== s.rem) { api.fail(s.out ? 'Her geçen istek tam bir jeton harcar; drop edilen istek jeton harcamaz.' : 'Refill 4 jeton ekler ama kapasite 4’ü aşamaz.'); return; }
          tokens = s.rem; i++; draw(); if (i >= steps.length) api.solved('Tüketim, drop ve refill tam kitaptaki gibi: burst’ler kova kapasitesi kadar geçer, sonra refill’i beklemek gerekir.');
        };
        draw();
      } },
    { id: 'c4-bc', after: 'bucket-count', type: 'buckets', title: 'Kaç kova?', q: 'Her kuralı doğru kova düzenine yerleştir.', buckets: ['Kullanıcı × endpoint başına kova', 'IP başına kova', 'Tek global kova'],
      items: [{ text: 'Kullanıcı saniyede 1 gönderi atabilir', bucket: 0 }, { text: 'Kullanıcı saniyede 5 gönderi beğenebilir', bucket: 0 }, { text: 'Aynı IP’den günde en fazla 10 hesap açılır', bucket: 1 }, { text: 'Bir IP’den gelen tüm istekler kısıtlanacak', bucket: 1 }, { text: 'Sistemin tamamı saniyede en fazla 10.000 istek alır', bucket: 2 }],
      explain: 'Farklı endpoint’ler ayrı kovalar ister (3 kural = kullanıcı başına 3 kova); IP bazlı kuralda her IP bir kova; sistem geneli limitte herkesin paylaştığı tek kova.' },
    { id: 'c4-lb', after: 'leaking-bucket', type: 'choice', title: 'Senaryo', q: 'Leaking bucket kullanan bir API’de bir dakikalık kampanya patlaması kuyruğu doldurdu. Kampanyadan hemen sonra gelen yeni kullanıcı isteklerine ne olur?',
      options: ['Kuyruğun önüne geçerler', 'Kuyrukta yer açılana kadar düşürülürler; eski istekler sabit hızda işlenmeyi bekler', 'Outflow rate otomatik artar', 'Hepsi token’a dönüşür'], answer: 1,
      explain: 'FIFO kuyruk eski isteklerle dolunca taze istekler limitlenir. Sabit çıkış hızı stabil yük için iyidir ama burst’lere karşı katıdır.' },
    { id: 'c4-fw', after: 'fixed-window-counter', type: 'choice', title: 'Hızlı kontrol', q: 'Pencere 1 saniye, limit 3. Saniyenin ilk 100 ms’sinde 5 istek geliyor. Ne olur?',
      options: ['5’i de geçer', 'İlk 3’ü geçer, 2’si yeni pencereye kadar düşürülür', 'Hepsi düşürülür', 'İstekler eşit aralıkla yayılır'], answer: 1,
      explain: 'Sayaç eşiğe gelince pencere bitene kadar gelen her şey atılır; yeni pencerede sayaç sıfırdan başlar.' },
    { id: 'c4-edge', after: 'window-edge-burst', type: 'custom', title: 'Kenar açığını bul', q: 'Limit dakikada 5, kota tam dakika başlarında sıfırlanıyor. Her sabit pencere kurala uyuyor. 60 saniyelik merceği kaydırarak limitin iki katının geçtiği bir anı bul.',
      mount(el, api) {
        const reqs = [32, 38, 44, 50, 56, 64, 70, 76, 82, 88]; // 2:00:00'dan itibaren saniye
        el.innerHTML = `<svg id="c4e-svg" viewBox="0 0 600 140" width="100%" role="img" aria-label="İki dakikalık zaman çizelgesi"></svg><div class="sliders"><label>Mercek başlangıcı <b id="c4e-v">2:00:00</b><input id="c4e-r" type="range" min="0" max="60" step="5" value="0"></label></div><div class="verdict" id="c4e-out"></div>`;
        const $ = s => el.querySelector(s); const X = s => 20 + s / 120 * 560; let done = false;
        const fmt = s => `2:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
        const draw = () => {
          const a = +$('#c4e-r').value; const n = reqs.filter(t => t >= a && t < a + 60).length;
          let s = `<rect x="20" y="40" width="280" height="50" fill="#0d3b41" stroke="#2b6d73"/><rect x="300" y="40" width="280" height="50" fill="#0d3b41" stroke="#2b6d73"/>`;
          s += `<text x="160" y="110" fill="#a9c4bf" font-size="13" text-anchor="middle" font-family="Rubik">2:00–2:01 · 5 istek ✓</text><text x="440" y="110" fill="#a9c4bf" font-size="13" text-anchor="middle" font-family="Rubik">2:01–2:02 · 5 istek ✓</text>`;
          reqs.forEach(t => { s += `<circle cx="${X(t)}" cy="65" r="7" fill="${t >= a && t < a + 60 ? '#ffd166' : '#5aa9ff'}"/>`; });
          s += `<rect x="${X(a)}" y="30" width="${X(a + 60) - X(a)}" height="70" fill="#ffd16618" stroke="#ffd166" stroke-width="3" rx="6"/><text x="${X(a + 30)}" y="22" fill="#ffd166" font-size="14" text-anchor="middle" font-family="Rubik" font-weight="600">${n} istek geçti</text>`;
          $('#c4e-svg').innerHTML = s; $('#c4e-v').textContent = fmt(a);
          $('#c4e-out').textContent = `${fmt(a)} – ${fmt(a + 60)} arasında ${n} istek geçti (limit 5).`;
          if (n >= 10 && !done) { done = true; api.solved(`${fmt(a)}–${fmt(a + 60)} arasındaki kayan bir dakikada 10 istek geçti: limitin iki katı! Sabit pencere yalnızca kendi bloğuna bakar.`); }
        };
        $('#c4e-r').oninput = draw; draw();
      } },
    { id: 'c4-swl', after: 'sliding-window-log', type: 'custom', title: 'Log’u sen yönet', q: 'Limit dakikada 2. Her istekte önce eskimiş timestamp’lere dokunup silinecek olarak işaretle, sonra kabul mü red mi seç.',
      mount(el, api) {
        const reqs = [{ s: 1, l: '1:00:01' }, { s: 30, l: '1:00:30' }, { s: 50, l: '1:00:50' }, { s: 100, l: '1:01:40' }];
        let i = 0, log = []; const del = new Set();
        el.innerHTML = `<p id="c4l-now" style="font-weight:600"></p><p class="muted">Log (sorted set):</p><div id="c4l-log" class="pool" style="min-height:44px"></div><div class="opts" style="grid-template-columns:1fr 1fr;margin-top:10px"><button class="opt" id="c4l-ok">Kabul</button><button class="opt" id="c4l-no">Red</button></div>`;
        const $ = s => el.querySelector(s);
        const draw = () => {
          if (i >= reqs.length) { $('#c4l-now').textContent = 'Dört istek tamam. Son log: ' + log.map(x => x.l).join(', '); $('#c4l-ok').disabled = $('#c4l-no').disabled = true; }
          else $('#c4l-now').textContent = `Yeni istek: ${reqs[i].l}. Geçerli aralık: son 60 saniye.`;
          const box = $('#c4l-log'); box.innerHTML = log.length ? '' : '<span class="muted">boş</span>';
          log.forEach((x, k) => { const b = document.createElement('button'); b.className = 'token' + (del.has(k) ? ' wrong' : ''); b.textContent = (del.has(k) ? '✕ ' : '') + x.l; b.setAttribute('aria-pressed', String(del.has(k))); b.onclick = () => { del.has(k) ? del.delete(k) : del.add(k); draw(); }; box.append(b); });
        };
        const decide = acc => {
          const r = reqs[i]; const old = new Set(log.map((x, k) => x.s < r.s - 60 ? k : -1).filter(k => k >= 0));
          if (old.size !== del.size || [...old].some(k => !del.has(k))) { api.fail(old.size ? `Eskimiş kayıtlar: ${r.l}’dan 60 sn öncesinden eski olanlar. Onları sil.` : 'Henüz hiçbir kayıt 60 saniyeden eski değil; hiçbir şey silme.'); return; }
          const next = log.filter((_, k) => !del.has(k)).concat([r]); const ok = next.length <= 2;
          if (acc !== ok) { api.fail(ok ? 'Yeni timestamp eklenince log boyutu limitten büyük değil.' : 'Yeni timestamp eklenince log boyutu 2’yi aştı.'); return; }
          log = next; del.clear(); i++; draw();
          if (i >= reqs.length) api.solved('Kitaptaki sıra: kabul, kabul, red (ama 1:00:50 log’da kaldı), kabul. Reddedilen isteğin timestamp’i de saklandığı için bu algoritma doğru ama bellek açısından pahalı.');
        };
        $('#c4l-ok').onclick = () => decide(true); $('#c4l-no').onclick = () => decide(false); draw();
      } },
    { id: 'c4-swc', after: 'sliding-window-counter', type: 'custom', title: 'Kayan pencere hesaplayıcı', q: 'Değerlerle oyna ve tahmini gör. Sonra soruyu cevapla: limit 7, önceki dakika 5, bu dakika 3 istek, konum %30 — bu istek kabul edildi ve sayaç 4 oldu. Tahmin aşağı yuvarlanıyor ve ancak limitin altındaysa istek geçiyor. Aynı anda gelen bir sonraki istek?',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label>Limit <b id="c4c-lv">7</b><input id="c4c-l" type="range" min="1" max="20" value="7"></label><label>Önceki pencere <b id="c4c-pv">5</b><input id="c4c-p" type="range" min="0" max="20" value="5"></label><label>Bu pencere <b id="c4c-cv">3</b><input id="c4c-c" type="range" min="0" max="20" value="3"></label><label>Konum <b id="c4c-xv">%30</b><input id="c4c-x" type="range" min="0" max="100" step="5" value="30"></label></div><label class="muted" style="display:inline-flex;align-items:center;gap:10px;min-height:44px;cursor:pointer"><input type="checkbox" id="c4c-up" style="width:22px;height:22px"> Yukarı yuvarla</label><div class="verdict" id="c4c-out" style="font-family:var(--mono)"></div><div class="opts" style="grid-template-columns:1fr 1fr;margin-top:10px"><button class="opt" id="c4c-a">Kabul edilir</button><button class="opt" id="c4c-r">Reddedilir</button></div>`;
        const $ = s => el.querySelector(s);
        const draw = () => { const L = +$('#c4c-l').value, p = +$('#c4c-p').value, c = +$('#c4c-c').value, x = +$('#c4c-x').value / 100; const raw = c + p * (1 - x); const est = $('#c4c-up').checked ? Math.ceil(raw - 1e-9) : Math.floor(raw + 1e-9);
          $('#c4c-lv').textContent = L; $('#c4c-pv').textContent = p; $('#c4c-cv').textContent = c; $('#c4c-xv').textContent = '%' + Math.round(x * 100);
          $('#c4c-out').textContent = `${c} + ${p} × ${(1 - x).toFixed(2)} = ${raw.toFixed(2)} → ${est}  ${est < L ? '< ' + L + ' → KABUL' : '≥ ' + L + ' → RED'}`; };
        ['#c4c-l', '#c4c-p', '#c4c-c', '#c4c-x', '#c4c-up'].forEach(s => $(s).oninput = draw); draw();
        $('#c4c-a').onclick = () => api.fail('Sayaç 4 olunca 4 + 5 × 0.7 = 7.5 → aşağı yuvarlayınca 7. 7 < 7 değil.');
        $('#c4c-r').onclick = () => api.solved('4 + 3.5 = 7.5 → 7: limit doldu, istek reddedilir. Formül önceki penceredeki isteklerin eşit yayıldığını varsayar; bu yüzden yaklaşık ama bellek dostu.');
      } },
    { id: 'c4-algs', after: 'sliding-window-counter', type: 'buckets', title: 'Algoritmaları tanı', q: 'Her özelliği ait olduğu algoritmaya yerleştir.', buckets: ['Token bucket', 'Leaking bucket', 'Fixed window', 'Sliding window log', 'Sliding window counter'],
      items: [{ text: 'Kovada jeton kaldıkça kısa burst geçer', bucket: 0 }, { text: 'Amazon ve Stripe kullanıyor', bucket: 0 }, { text: 'FIFO kuyruk, sabit çıkış hızı', bucket: 1 }, { text: 'Shopify kullanıyor', bucket: 1 }, { text: 'Pencere kenarında 2 kat istek geçebilir', bucket: 2 },
        { text: 'Kota pencere sonunda sıfırlanır', bucket: 2 }, { text: 'Redis sorted set’te timestamp tutar', bucket: 3 }, { text: 'Reddedilen isteğin zamanı bile saklanır', bucket: 3 }, { text: 'Önceki pencerenin örtüşme oranını kullanır', bucket: 4 }, { text: 'Deneyde 400 milyon istekte %0.003 hata', bucket: 4 }],
      explain: 'Seçim kullanım senaryosuna bağlı: burst gerekiyorsa token bucket, sabit çıkış gerekiyorsa leaking bucket, kesin doğruluk gerekiyorsa sliding log, bellek dostu yaklaşık çözüm için sliding counter.' },
    { id: 'c4-incr', after: 'redis-counter-architecture', type: 'choice', title: 'Hızlı kontrol', q: 'Sayaçlar neden ilişkisel veritabanında değil Redis gibi bir in-memory cache’te tutulur?',
      options: ['Veritabanları tam sayı saklayamaz', 'Disk erişimi yavaş; bellek hızlıdır ve EXPIRE ile zaman tabanlı silmeyi destekler', 'Redis race condition’ı kendiliğinden çözer', 'Veritabanı HTTP 429 dönemez'], answer: 1,
      explain: 'Limiter her isteğin yolunda; yavaş olursa tüm API yavaşlar. INCR sayacı artırır, EXPIRE pencere bitince anahtarı siler.' },
    { id: 'c4-rules', after: 'rate-limiting-rules', type: 'choice', title: 'Kuralı oku', q: 'domain: auth · key: auth_type, value: login · unit: minute · requests_per_unit: 5. Bu kural ne der?',
      options: ['Günde 5 kullanıcı giriş yapabilir', 'Dakikada en fazla 5 giriş denemesine izin verilir', 'Her girişte 5 dakika beklenir', 'Bir dakikada 5 kez çıkış yapılabilir'], answer: 1,
      explain: 'Kural bir domain, descriptor (anahtar/değer) ve rate_limit (birim + birim başına istek) içerir. Kurallar genellikle config dosyalarında, diskte durur.' },
    { id: 'c4-dd', after: 'detailed-design', type: 'order', title: 'Sırala', q: 'Detaylı tasarımda bir isteğin yolculuğunu sıraya diz.',
      items: ['Kurallar diskte config dosyası olarak saklanır', 'Worker’lar kuralları çekip cache’e koyar', 'İstemcinin isteği middleware’e gelir', 'Middleware kuralları cache’ten yükler', 'Sayaç ve son istek zamanı Redis’ten okunur', 'Limit altıysa API’ye iletilir; değilse 429 + drop ya da kuyruk'],
      explain: 'Kurallar yavaş diskten değil cache’ten okunur; sayaçlar Redis’te. Karar milisaniyeler içinde verilir.' },
    { id: 'c4-hdr', after: 'rate-limit-headers', type: 'match', title: 'Header eşleştir', q: 'Her header’ı anlamıyla eşleştir.',
      pairs: [['X-Ratelimit-Remaining', 'Penceredeki kalan istek hakkı'], ['X-Ratelimit-Limit', 'Pencere başına toplam hak'], ['X-Ratelimit-Retry-After', 'Tekrar denemeden önce beklenecek saniye']],
      explain: 'İstemci bu header’larla ne kadar hakkı kaldığını ve ne zaman tekrar deneyebileceğini bilir; 429 ile birlikte Retry-After döner.' },
    { id: 'c4-race', after: 'race-condition', type: 'custom', title: 'Yarışı yaşa', q: 'Sayaç 3. Önce “Ayrı adımlar” modunda A-Oku, B-Oku, A-Yaz, B-Yaz sırasıyla bir artışın kaybolduğunu gör. Sonra Lua script modunda iki isteği de işleyip doğru sonuca (5) ulaş.',
      mount(el, api) {
        let mode = 'split', counter = 3, rA = null, rB = null, doneA = false, doneB = false, lockBy = null, lat = 0, sawRace = false;
        el.innerHTML = `<div class="simctl" role="radiogroup" aria-label="Mod"><button data-m="split">Ayrı adımlar</button><button data-m="lock">Lock</button><button data-m="lua">Lua script (atomik)</button></div><div class="simhud"><div class="stat"><small>Redis sayacı</small><b id="c4r-c">3</b></div><div class="stat"><small>Beklenen</small><b id="c4r-e">3</b></div><div class="stat"><small>Ek gecikme</small><b id="c4r-l">0 ms</b></div></div><div class="sliders" id="c4r-t"></div><div class="navrow"><button class="ghost" id="c4r-reset">↺ Sıfırla</button><span class="muted" id="c4r-msg" aria-live="polite"></span></div>`;
        const $ = s => el.querySelector(s);
        const reset = () => { counter = 3; rA = rB = null; doneA = doneB = false; lockBy = null; lat = 0; draw(); };
        const thread = (name) => {
          const read = name === 'A' ? rA : rB, done = name === 'A' ? doneA : doneB; const box = document.createElement('div'); box.className = 'stat'; box.style.display = 'grid'; box.style.gap = '6px';
          box.innerHTML = `<small>İstek ${name} ${done ? '· bitti' : read != null ? '· okudu: ' + read : ''}</small>`;
          const btn = (t, fn, dis) => { const b = document.createElement('button'); b.textContent = t; b.disabled = !!dis; b.onclick = fn; box.append(b); };
          if (mode === 'lua') btn('Oku + kontrol + yaz (tek adım)', () => { counter += 1; name === 'A' ? doneA = true : doneB = true; lat += 1; after(); }, done);
          else {
            const waiting = mode === 'lock' && lockBy && lockBy !== name;
            btn(waiting ? 'Kilit bekleniyor…' : 'Oku', () => { if (mode === 'lock') { lockBy = name; } if (name === 'A') rA = counter; else rB = counter; draw(); }, done || read != null || waiting);
            btn('Yaz (okunan + 1)', () => { const v = (name === 'A' ? rA : rB) + 1; counter = v; if (name === 'A') { doneA = true; rA = null; } else { doneB = true; rB = null; } if (mode === 'lock') { lockBy = null; lat += 50; } after(); }, done || read == null);
          }
          return box;
        };
        const after = () => {
          draw();
          if (doneA && doneB) {
            if (counter === 4) { sawRace = true; $('#c4r-msg').textContent = 'Kayıp güncelleme! İki istek de 3 okuyup 4 yazdı. Şimdi Lua script modunu dene.'; }
            else if (counter === 5 && mode === 'lua' && sawRace) api.solved('Lua script oku-kontrol-artır işini tek atomik adımda yapar: sonuç her sırada 5. Lock da doğru sonuç verir ama gecikmeyi belirgin artırır.');
            else if (counter === 5 && mode === 'lock') $('#c4r-msg').textContent = 'Kilit doğru sonucu verdi ama bekleme gecikmesi ekledi. Yoğun trafikte sistemi ciddi yavaşlatır.';
            else if (counter === 5 && !sawRace) $('#c4r-msg').textContent = 'Bu sırada yarış olmadı. Önce Ayrı adımlar modunda A-Oku, B-Oku, A-Yaz, B-Yaz sırasını dene.';
            else $('#c4r-msg').textContent = 'Sonuç: ' + counter;
          }
        };
        const draw = () => {
          el.querySelectorAll('[data-m]').forEach(b => { b.className = b.dataset.m === mode ? 'primary' : 'ghost'; b.setAttribute('aria-checked', String(b.dataset.m === mode)); b.setAttribute('role', 'radio'); });
          $('#c4r-c').textContent = counter; $('#c4r-e').textContent = 3 + (doneA ? 1 : 0) + (doneB ? 1 : 0); $('#c4r-l').textContent = (mode === 'lua' ? lat : lat) + ' ms';
          const t = $('#c4r-t'); t.innerHTML = ''; t.append(thread('A'), thread('B'));
        };
        el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; reset(); $('#c4r-msg').textContent = mode === 'lock' ? 'Kilit modunda bir istek okuyunca diğeri, ilki yazana kadar bekler.' : mode === 'lua' ? 'Atomik modda oku-kontrol-yaz bölünemez.' : ''; });
        $('#c4r-reset').onclick = () => { reset(); $('#c4r-msg').textContent = ''; };
        draw();
      } },
    { id: 'c4-sync', after: 'synchronization-issue', type: 'choice', title: 'Senaryo', q: 'Trafik arttı, 3 rate limiter sunucusu çalıştırıyorsun. Her biri sayaçları kendi belleğinde tutuyor. En iyi düzeltme hangisi?',
      options: ['Sticky session: her istemci hep aynı limiter’a gitsin', 'Tüm limiter’lar Redis gibi merkezi bir veri deposunu kullansın', 'Limit değerini üçe böl', 'Limiter sayısını bire indir'], answer: 1,
      explain: 'Sticky session çalışır gibi görünür ama ölçeklenmez ve esnek değildir. Merkezi depo ile hangi limiter’a düşerse düşsün sayım doğru olur.' },
    { id: 'c4-mon', after: 'monitoring', type: 'match', title: 'Gözlem → aksiyon', q: 'İzleme verisine göre ne yaparsın?',
      pairs: [['Geçerli isteklerin çoğu 429 alıyor', 'Kuralları biraz gevşet'], ['Flash sale’de limiter etkisiz kalıyor', 'Burst destekleyen algoritmaya (token bucket) geç'], ['Botlar limitin altında kalarak sızıyor', 'Kuralı sıkılaştır: limiti düşür ya da kovayı IP gibi başka bir anahtara bağla']],
      explain: 'Limiter devreye alındıktan sonra hem algoritmanın hem kuralların etkili olup olmadığı analitik verilerle sürekli kontrol edilir.' },
    { id: 'c4-hs', after: 'hard-vs-soft', type: 'buckets', title: 'Hard mı soft mu?', q: 'Hangi davranış hangi sınırlama türüne uyar?', buckets: ['Hard', 'Soft'],
      items: [{ text: 'Eşik hiçbir koşulda aşılmaz', bucket: 0 }, { text: 'Kısa süreliğine eşiğin üstüne çıkılabilir', bucket: 1 }, { text: 'Ücretli API kotası kesin uygulanmalı', bucket: 0 }, { text: 'Anlık küçük taşmalar kullanıcı deneyimi için tolere edilir', bucket: 1 }],
      explain: 'Hard limitte istek sayısı eşiği aşamaz; soft limitte kısa süreli aşımlara izin verilir.' },
    { id: 'c4-osi', after: 'rate-limiting-layers', type: 'order', title: 'OSI katmanları', q: 'OSI modelinin 7 katmanını 1’den 7’ye sırala.',
      items: ['Physical', 'Data link', 'Network (IP — Iptables burada)', 'Transport', 'Session', 'Presentation', 'Application (HTTP — bu bölümün limiter’ı)'],
      explain: 'Bölümdeki limiter katman 7’de (HTTP) çalışır; Iptables ile katman 3’te IP bazlı sınırlama da yapılabilir.' },
    { id: 'c4-cbp', after: 'client-best-practices', type: 'buckets', title: 'İyi istemci, kötü istemci', q: 'Hangisi limitlenmemek için iyi pratik?', buckets: ['İyi pratik', 'Kötü pratik'],
      items: [{ text: 'Sık kullanılan cevabı istemci cache’inde tut', bucket: 0 }, { text: '429 gelince hemen ve sürekli tekrar dene', bucket: 1 }, { text: 'Retry’dan önce artan back off süresi bekle', bucket: 0 }, { text: 'Hataları yakala, uygulama zarifçe toparlansın', bucket: 0 }, { text: 'Limiti bilmeden kısa sürede yüzlerce istek at', bucket: 1 }],
      explain: 'İstemci cache’i, limiti bilmek, hata yakalama ve back off: hem kullanıcıyı hem sunucuyu korur.' },
  ],
};
