// Seviye 11: Haber akışı (news feed) — diyagramlar ve mini görevler. Metin içeriği data/ch11.json'dadır.
const U = (id, x, y, label, sub) => ({ id, kind: 'user', x, y, label, sub });
const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166';

// Yayınlama (Şekil 11-2 benzeri) düğümleri: yüksek seviye ve flow:0 aynı yerleşimi paylaşır
const PUB_NODES = [
  { id: 'dns', kind: 'dns', x: 90, y: 100 }, U('u', 90, 300, 'Ece', 'tarayıcı / mobil'),
  { id: 'lb', kind: 'lb', x: 250, y: 300 }, { id: 'w', kind: 'server', x: 410, y: 300, label: 'Web sunucuları' },
  { id: 'ps', kind: 'service', x: 600, y: 110, label: 'Post service' }, { id: 'fo', kind: 'service', x: 600, y: 300, label: 'Fanout service' },
  { id: 'ns', kind: 'bell', x: 600, y: 460, label: 'Notification' },
  { id: 'pc', kind: 'cache', x: 830, y: 60, label: 'Post cache' }, { id: 'pdb', kind: 'db', x: 830, y: 180, label: 'Post DB' },
  { id: 'fc', kind: 'cache', x: 830, y: 300, label: 'News feed cache' }, { id: 'fr', kind: 'mobile', x: 830, y: 460, label: 'Arkadaşlar' },
];
const PUB_EDGES = [['u', 'dns'], ['u', 'lb', 'POST'], ['lb', 'w'], ['w', 'ps'], ['w', 'fo'], ['w', 'ns'], ['ps', 'pc'], ['ps', 'pdb'], ['fo', 'fc'], ['ns', 'fr', 'push']];

// Fanout derin dalış (Şekil 11-4/11-5 benzeri)
const FAN_NODES = [
  U('u', 90, 120, 'Ece'), { id: 'w', kind: 'server', x: 90, y: 330, label: 'Web', sub: 'auth + rate limit' },
  { id: 'fo', kind: 'service', x: 290, y: 330, label: 'Fanout service' },
  { id: 'g', kind: 'db', x: 290, y: 110, label: 'Graph DB', sub: 'arkadaş ID’leri' },
  { id: 'uc', kind: 'cache', x: 500, y: 110, label: 'User cache', sub: 'ayarlar: mute…' },
  { id: 'mq', kind: 'queue', x: 500, y: 330, label: 'Message queue' },
  { id: 'wk', kind: 'worker', x: 700, y: 330, label: 'Fanout workers' },
  { id: 'fc', kind: 'cache', x: 880, y: 330, label: 'News feed cache' },
  { id: 'udb', kind: 'db', x: 700, y: 110, label: 'User DB' },
];
const FAN_EDGES = [['u', 'w', 'POST'], ['w', 'fo'], ['fo', 'g', '1'], ['fo', 'uc', '2'], { from: 'uc', to: 'udb', label: 'yoksa', dashed: true }, ['fo', 'mq', '3'], ['mq', 'wk', '4'], ['wk', 'fc', '5']];

// Okuma derin dalış (Şekil 11-7 benzeri)
const READ_NODES = [
  U('u', 90, 260, 'Kaan'), { id: 'cdn', kind: 'cdn', x: 250, y: 450, sub: 'resim, video' }, { id: 'lb', kind: 'lb', x: 250, y: 260 },
  { id: 'w', kind: 'server', x: 410, y: 260, label: 'Web sunucuları' }, { id: 'nf', kind: 'service', x: 580, y: 260, label: 'News feed svc' },
  { id: 'fc', kind: 'cache', x: 790, y: 80, label: 'News feed cache', sub: 'sadece ID' },
  { id: 'uc', kind: 'cache', x: 790, y: 260, label: 'User cache' }, { id: 'pc', kind: 'cache', x: 790, y: 440, label: 'Post cache' },
];
const READ_EDGES = [['u', 'lb', 'GET'], ['u', 'cdn'], ['lb', 'w'], ['w', 'nf'], ['nf', 'fc'], ['nf', 'uc'], ['nf', 'pc']];

export default {
  diagrams: {
    intro: {
      title: 'Haber akışının iki yolu: yayınla ve oku',
      nodes: [U('a', 90, 120, 'Ece', 'paylaşır'), U('r', 90, 400, 'Kaan', 'okur'), { id: 'lb', kind: 'lb', x: 250, y: 260 }, { id: 'w', kind: 'server', x: 400, y: 260, label: 'Web' },
        { id: 'ps', kind: 'service', x: 580, y: 80, label: 'Post service' }, { id: 'fo', kind: 'service', x: 580, y: 200, label: 'Fanout' },
        { id: 'ns', kind: 'bell', x: 580, y: 320, label: 'Notification' }, { id: 'nf', kind: 'service', x: 580, y: 440, label: 'News feed svc' },
        { id: 'pc', kind: 'db', x: 820, y: 80, label: 'Post DB + cache' }, { id: 'fc', kind: 'cache', x: 820, y: 320, label: 'News feed cache' }],
      edges: [['a', 'lb'], ['r', 'lb'], ['lb', 'w'], ['w', 'ps'], ['w', 'fo'], ['w', 'ns'], ['w', 'nf'], ['ps', 'pc'], ['fo', 'fc'], ['nf', 'fc']],
      flows: [
        { name: 'Yayınla (POST)', steps: [
          { from: 'a', to: 'lb', text: 'Ece “Merhaba” yazıp gönderir: POST /v1/me/feed.' },
          { from: 'lb', to: 'w', text: 'Load balancer isteği bir web sunucusuna verir.' },
          { from: 'w', to: 'ps', text: 'Gönderi kalıcı olarak post DB’ye ve post cache’e yazılır.' },
          { from: 'w', to: 'fo', text: 'Fanout servisi gönderiyi arkadaşlara dağıtmaya başlar…' },
          { from: 'fo', to: 'fc', text: '…her arkadaşın akış cache’ine yeni gönderinin ID’si eklenir.' },
          { from: 'w', to: 'ns', text: 'Bildirim servisi arkadaşlara “yeni içerik var” diye haber verir.' }] },
        { name: 'Oku (GET)', color: GREEN, steps: [
          { from: 'r', to: 'lb', text: 'Kaan ana sayfasını açar: GET /v1/me/feed.' },
          { from: 'lb', to: 'w', text: 'İstek bir web sunucusuna düşer.' },
          { from: 'w', to: 'nf', text: 'Web sunucusu isteği news feed servisine yönlendirir.' },
          { from: 'nf', to: 'fc', text: 'Akış hazır bekliyor: servis ID listesini cache’ten alır. Hızlı!' }] }],
    },

    'news-feed-definition': {
      nodes: [U('e', 130, 90, 'Ece', 'fotoğraf'), U('k', 130, 260, 'Selin', 'durum'), { id: 'g', kind: 'generic', x: 130, y: 430, label: 'Topluluk', sub: 'bağlantı' },
        { id: 'f', kind: 'doc', x: 520, y: 260, label: 'Haber akışı', sub: 'en yeni en üstte' }, { id: 'r', kind: 'mobile', x: 850, y: 260, label: 'Kaan' }],
      edges: [['e', 'f'], ['k', 'f'], ['g', 'f'], ['f', 'r']],
      flows: [{ name: 'Akış nasıl dolar?', steps: [
        { from: 'e', to: 'f', text: 'Ece bir fotoğraf paylaşır; Kaan’ın akışına girer.' },
        { from: 'k', to: 'f', text: 'Selin bir durum yazar; o da aynı şeride düşer.' },
        { from: 'g', to: 'f', text: 'Takip edilen topluluklar da linkler, etkinlikler ve beğenilerle akışı besler.' },
        { from: 'f', to: 'r', text: 'Kaan sürekli tazelenen, kendine özel bir listeyi kaydırır. Bizim işimiz: dağıtmak ve hızlı okutmak.' }] }],
    },

    'two-flows': {
      nodes: [U('a', 100, 120, 'Ece', 'yazar'), U('r', 100, 400, 'Kaan', 'okur'), { id: 'w', kind: 'server', x: 380, y: 260, label: 'Sistem' },
        { id: 'st', kind: 'db', x: 680, y: 110, label: 'Cache + DB', sub: 'gönderi' }, { id: 'fd', kind: 'cache', x: 680, y: 410, label: 'Arkadaş akışları' }],
      edges: [['a', 'w'], ['r', 'w'], ['w', 'st'], ['w', 'fd']],
      flows: [
        { name: 'Feed publishing', steps: [
          { from: 'a', to: 'w', text: 'Yazma yolu: Ece bir gönderi paylaşır.' },
          { from: 'w', to: 'st', text: 'Gönderi verisi cache’e ve veritabanına yazılır.' },
          { from: 'w', to: 'fd', text: 'Gönderi, arkadaşlarının akışlarına yerleştirilir.' }] },
        { name: 'News feed building', color: GREEN, steps: [
          { from: 'r', to: 'w', text: 'Okuma yolu: Kaan akışını ister.' },
          { from: 'w', to: 'fd', text: 'Arkadaşların gönderileri bir araya getirilir…' },
          { from: 'w', to: 'r', text: '…ve ters kronolojik sırayla (en yeni üstte) döndürülür. İki yol ayrı ayrı optimize edilir.' }] }],
    },

    'feed-apis': {
      nodes: [{ id: 'c', kind: 'mobile', x: 110, y: 260, label: 'İstemci' }, { id: 'p', kind: 'api', x: 460, y: 120, label: 'POST', sub: '/v1/me/feed' }, { id: 'g', kind: 'api', x: 460, y: 400, label: 'GET', sub: '/v1/me/feed' },
        { id: 'ps', kind: 'service', x: 820, y: 120, label: 'Yayınlama' }, { id: 'nf', kind: 'service', x: 820, y: 400, label: 'Akış okuma' }],
      edges: [['c', 'p', 'content + auth_token'], ['c', 'g', 'auth_token'], ['p', 'ps'], ['g', 'nf']],
      flows: [
        { name: 'Gönderi yayınla', steps: [
          { from: 'c', to: 'p', text: 'HTTP POST: content (gönderi metni) ve auth_token (kimlik doğrulama) birlikte gider.' },
          { from: 'p', to: 'ps', text: 'Örnek: /v1/me/feed?content=Hello&auth_token=… → yayınlama akışı başlar.' }] },
        { name: 'Akışı getir', color: GREEN, steps: [
          { from: 'c', to: 'g', text: 'HTTP GET: yalnızca auth_token yeterli; okuma içerik göndermez.' },
          { from: 'g', to: 'nf', text: 'Sunucu bu kullanıcının akışını oluşturup döndürür.' }] }],
    },

    'publish-high-level': {
      nodes: PUB_NODES, edges: PUB_EDGES,
      flows: [{ name: 'Yayınlama bileşenleri', steps: [
        { from: 'u', to: 'dns', text: 'İstemci önce alan adını DNS ile çözer.' },
        { from: 'u', to: 'lb', text: 'Ece “Hello” içerikli gönderiyi POST eder.' },
        { from: 'lb', to: 'w', text: 'Load balancer trafiği web sunucularına dağıtır.' },
        { from: 'w', to: 'ps', text: 'Web sunucusu isteği iç servislere yönlendirir; Post service…' },
        { from: 'ps', to: 'pdb', text: '…gönderiyi post DB’ye kalıcı yazar…' },
        { from: 'ps', to: 'pc', text: '…ve post cache’e koyar.' },
        { from: 'w', to: 'fo', text: 'Fanout service yeni içeriği arkadaşların akışına iter.' },
        { from: 'fo', to: 'fc', text: 'Akış verisi hızlı okuma için news feed cache’te durur.' },
        { from: 'w', to: 'ns', text: 'Notification service devreye girer…' },
        { from: 'ns', to: 'fr', text: '…ve arkadaşlara push bildirimi gönderir.' }] }],
    },

    'build-high-level': {
      nodes: [U('u', 100, 260, 'Kaan'), { id: 'lb', kind: 'lb', x: 280, y: 260 }, { id: 'w', kind: 'server', x: 460, y: 260, label: 'Web sunucuları' },
        { id: 'nf', kind: 'service', x: 650, y: 260, label: 'News feed svc' }, { id: 'fc', kind: 'cache', x: 850, y: 260, label: 'News feed cache', sub: 'post ID’leri' }],
      edges: [['u', 'lb', 'GET'], ['lb', 'w'], ['w', 'nf'], ['nf', 'fc']],
      flows: [{ name: 'Akış okuma', color: GREEN, steps: [
        { from: 'u', to: 'lb', text: 'Kaan akışını ister: GET /v1/me/feed.' },
        { from: 'lb', to: 'w', text: 'Load balancer isteği bir web sunucusuna yollar.' },
        { from: 'w', to: 'nf', text: 'Web sunucusu isteği news feed servisine yönlendirir.' },
        { from: 'nf', to: 'fc', text: 'Servis, akışı oluşturmak için gereken gönderi ID’lerini cache’ten alır.' },
        { from: 'nf', to: 'u', text: 'Akış önceden hazırlandığı için yanıt hızlı döner.' }] }],
    },

    'web-servers-auth-ratelimit': {
      nodes: [U('u', 100, 110, 'Ece', 'geçerli token'), U('b', 100, 410, 'Bot', 'spam'), { id: 'w', kind: 'server', x: 420, y: 260, label: 'Web sunucusu', sub: 'kapı bekçisi' },
        { id: 'rl', kind: 'limiter', x: 420, y: 460, label: 'Rate limiter', sub: 'gönderi/pencere' }, { id: 'ps', kind: 'service', x: 780, y: 260, label: 'Post service' }],
      edges: [['u', 'w'], ['b', 'w'], ['w', 'rl'], ['w', 'ps']],
      flows: [
        { name: 'Geçerli istek', color: GREEN, steps: [
          { from: 'u', to: 'w', text: 'Ece auth_token ile gönderi yapar; token geçerli.' },
          { from: 'w', to: 'rl', text: 'Bu zaman penceresindeki gönderi sayısı sınırın altında mı? Evet.' },
          { from: 'w', to: 'ps', text: 'İstek içeri alınır; gönderi işlenir.' }] },
        { name: 'Token yok', color: RED, steps: [
          { from: 'b', to: 'w', text: 'Bot auth_token olmadan gönderi yapmaya çalışır.' },
          { from: 'w', to: 'w', text: 'Yalnızca oturum açmış kullanıcılar paylaşabilir: istek reddedilir.' }] },
        { name: 'Sınır aşıldı', color: GOLD, steps: [
          { from: 'b', to: 'w', text: 'Token’ı olan bir hesap kısa sürede yüzlerce gönderi deniyor.' },
          { from: 'w', to: 'rl', text: 'Rate limiter: bu pencere için kota doldu.' },
          { from: 'w', to: 'b', text: 'Fazla istekler reddedilir. Spam ve kötüye kullanım akışlara hiç ulaşmaz.' }] }],
    },

    'fanout-on-write': {
      nodes: [U('a', 90, 260, 'Ece', 'paylaştı'), { id: 'fo', kind: 'service', x: 300, y: 260, label: 'Fanout service' },
        { id: 'f1', kind: 'cache', x: 560, y: 90, label: 'Kaan’ın akışı' }, { id: 'f2', kind: 'cache', x: 560, y: 260, label: 'Selin’in akışı' }, { id: 'f3', kind: 'cache', x: 560, y: 430, label: 'Deniz’in akışı', sub: 'pasif kullanıcı' },
        U('r', 840, 175, 'Kaan', 'akışı açar')],
      edges: [['a', 'fo'], ['fo', 'f1'], ['fo', 'f2'], ['fo', 'f3'], ['r', 'f1']],
      flows: [
        { name: 'Push: yazarken dağıt', steps: [
          { from: 'a', to: 'fo', text: 'Ece paylaşır; akışlar daha yazma anında hesaplanır.' },
          { from: 'fo', to: 'f1', text: 'Gönderi ID’si anında Kaan’ın akış cache’ine eklenir…' },
          { from: 'fo', to: 'f2', text: '…Selin’inkine de…' },
          { from: 'fo', to: 'f3', text: '…ve aylardır girmeyen Deniz’inkine de. Bu yazma boşa gidiyor!' },
          { from: 'r', to: 'f1', text: 'Kaan akışını açtığında her şey hazır: okuma çok hızlı.' }] },
        { name: 'Ünlü paylaşırsa', color: RED, steps: [
          { from: 'a', to: 'fo', text: 'Ece’nin 5000 arkadaşı olsaydı…' },
          { from: 'fo', to: 'fo', text: 'Arkadaş listesini çekip 5000 akışı tek tek yazmak yavaşlar: hotkey problemi.' }] }],
    },

    'fanout-on-read': {
      nodes: [U('r', 90, 260, 'Kaan', 'akışı açar'), { id: 'nf', kind: 'service', x: 330, y: 260, label: 'News feed svc' },
        { id: 'p1', kind: 'db', x: 620, y: 90, label: 'Ece’nin gönderileri' }, { id: 'p2', kind: 'db', x: 620, y: 260, label: 'Selin’in gönderileri' }, { id: 'p3', kind: 'db', x: 620, y: 430, label: 'Mert’in gönderileri' }],
      edges: [['r', 'nf'], ['nf', 'p1'], ['nf', 'p2'], ['nf', 'p3']],
      flows: [{ name: 'Pull: okurken topla', color: GREEN, steps: [
        { from: 'r', to: 'nf', text: 'Kaan ana sayfayı açar. Hazır bir akış yok; şimdi hesaplanacak.' },
        { from: 'nf', to: 'p1', text: 'Ece’nin son gönderileri çekilir…' },
        { from: 'nf', to: 'p2', text: '…Selin’inkiler…' },
        { from: 'nf', to: 'p3', text: '…Mert’inkiler. Arkadaş sayısı arttıkça bu tur uzar.' },
        { from: 'nf', to: 'nf', text: 'Hepsi zamana göre birleştirilip sıralanır.' },
        { from: 'nf', to: 'r', text: 'Yanıt daha yavaş gelir; ama pasif kullanıcılar için hiç işlem harcanmadı ve hotkey yok.' }] }],
    },

    'hybrid-fanout': {
      nodes: [U('a', 90, 110, 'Ece', '180 arkadaş'), { id: 'c', kind: 'user', x: 90, y: 410, label: 'Ünlü Şef', sub: 'milyonlarca takipçi' },
        { id: 'fo', kind: 'service', x: 330, y: 110, label: 'Fanout service' }, { id: 'cp', kind: 'cache', x: 330, y: 410, label: 'Post cache', sub: 'ünlü gönderileri' },
        { id: 'fc', kind: 'cache', x: 600, y: 110, label: 'News feed cache' }, { id: 'nf', kind: 'service', x: 600, y: 410, label: 'News feed svc' },
        U('r', 860, 260, 'Kaan', 'ikisini de takip eder')],
      edges: [['a', 'fo', 'push'], ['fo', 'fc'], ['c', 'cp', 'sadece kaydet'], ['r', 'nf'], ['nf', 'fc'], { from: 'nf', to: 'cp', label: 'pull', dashed: true }],
      flows: [{ name: 'Hibrit okuma', steps: [
        { from: 'a', to: 'fo', text: 'Ece sıradan bir kullanıcı: gönderisi push ile dağıtılır.' },
        { from: 'fo', to: 'fc', text: 'Kaan’ın akış cache’ine Ece’nin gönderi ID’si önceden yazılır.' },
        { from: 'c', to: 'cp', text: 'Ünlü Şef paylaşır: milyonlarca akışa yazılmaz, sadece saklanır.' },
        { from: 'r', to: 'nf', text: 'Kaan akışını açar.' },
        { from: 'nf', to: 'fc', text: 'Önce hazır (push edilmiş) kısmı cache’ten alır.' },
        { from: 'nf', to: 'cp', text: 'Takip ettiği ünlünün yeni gönderilerini o an çeker (pull).' },
        { from: 'nf', to: 'r', text: 'İkisi birleştirilir: çoğunluk için hızlı okuma, ünlüler için aşırı yük yok. Consistent hashing de yükü düğümlere daha dengeli yayar.' }] }],
    },

    'fanout-service-steps': {
      nodes: FAN_NODES, edges: FAN_EDGES,
      flows: [{ name: 'Fanout servisinin 5 adımı', steps: [
        { from: 'w', to: 'fo', text: 'Doğrulanmış gönderi fanout servisine gelir.' },
        { from: 'fo', to: 'g', text: '1) Arkadaş ID’leri graph veritabanından çekilir.' },
        { from: 'fo', to: 'uc', text: '2) Arkadaş bilgileri user cache’ten alınır; mute ve seçili paylaşım ayarlarına göre filtrelenir.' },
        { from: 'fo', to: 'mq', text: '3) Kalan arkadaş listesi ve yeni post ID’si mesaj kuyruğuna bırakılır.' },
        { from: 'mq', to: 'wk', text: '4) Fanout worker’ları işleri kuyruktan çeker.' },
        { from: 'wk', to: 'fc', text: '5) Her arkadaş için <post_id, user_id> çifti akış cache’ine eklenir.' }] }],
    },

    'graph-database': {
      groups: [{ label: 'Graph DB: düğüm = kullanıcı, kenar = arkadaşlık', x: 40, y: 20, w: 920, h: 490 }],
      nodes: [U('e', 160, 140, 'Ece'), U('k', 480, 140, 'Kaan'), U('s', 800, 140, 'Selin'), U('d', 320, 410, 'Deniz'), U('m', 640, 410, 'Mert')],
      edges: [{ from: 'e', to: 'k', both: true }, { from: 'k', to: 's', both: true }, { from: 'e', to: 'd', both: true }, { from: 'd', to: 'm', both: true }, { from: 'k', to: 'm', both: true }],
      flows: [
        { name: 'Arkadaş ID’leri', steps: [
          { from: 'e', to: 'k', text: 'Fanout: “Ece’nin arkadaşları kim?” Kenarları izlemek yeter: Kaan…' },
          { from: 'e', to: 'd', text: '…ve Deniz. İlişki sorgusu doğrudan kenarlar üzerinden yürür.' }] },
        { name: 'Arkadaşının arkadaşı', color: GREEN, steps: [
          { from: 'e', to: 'k', text: 'Öneri: Ece → Kaan (1. derece)…' },
          { from: 'k', to: 's', text: '…Kaan → Selin (2. derece). Selin, Ece için “tanıyor olabilirsin” adayı.' },
          { from: 'd', to: 'm', text: 'Deniz üzerinden de Mert bulunur. Bu tür sorgular graf yapısında doğal ve hızlıdır.' }] }],
    },

    'user-settings-filtering': {
      nodes: [{ id: 'fo', kind: 'service', x: 110, y: 260, label: 'Fanout service', sub: 'Ece paylaştı' }, { id: 'uc', kind: 'cache', x: 320, y: 260, label: 'User cache', sub: 'ayarlar' },
        { id: 'mq', kind: 'queue', x: 540, y: 260, label: 'Message queue' },
        { id: 'k', kind: 'cache', x: 820, y: 90, label: 'Kaan’ın akışı' }, { id: 's', kind: 'cache', x: 820, y: 260, label: 'Selin’in akışı', sub: 'Ece’yi sessizde' }, { id: 'd', kind: 'cache', x: 820, y: 430, label: 'Deniz’in akışı', sub: 'gönderi gizli' }],
      edges: [['fo', 'uc'], ['uc', 'mq'], ['mq', 'k'], { from: 'mq', to: 's', dashed: true }, { from: 'mq', to: 'd', dashed: true }],
      flows: [{ name: 'Filtre kuyruktan önce', steps: [
        { from: 'fo', to: 'uc', text: 'Arkadaş listesi: Kaan, Selin, Deniz. Bilgileri ve ayarları user cache’ten okunur.' },
        { from: 'uc', to: 'uc', text: 'Selin, Ece’yi sessize almış (hâlâ arkadaşlar). Ece de bu gönderiyi Deniz’den gizlemiş.' },
        { from: 'uc', to: 'mq', text: 'Kuyruğa yalnızca Kaan gider. Gereksiz yazma da yapılmaz.' },
        { from: 'mq', to: 'k', text: 'Kaan’ın akışına eklenir; Selin ve Deniz’in akışında bu gönderi hiç görünmez.' }] }],
    },

    'newsfeed-cache-ids': {
      nodes: [{ id: 'wk', kind: 'worker', x: 120, y: 260, label: 'Fanout worker' }, { id: 'fc', kind: 'cache', x: 440, y: 260, label: 'News feed cache', sub: '<post_id, user_id>' },
        { id: 'pc', kind: 'cache', x: 780, y: 110, label: 'Post cache', sub: 'tam gönderi, 1 kopya' }, { id: 'uc', kind: 'cache', x: 780, y: 410, label: 'User cache', sub: 'tam profil, 1 kopya' }],
      edges: [['wk', 'fc', 'ID çifti ekle'], { from: 'fc', to: 'pc', dashed: true }, { from: 'fc', to: 'uc', dashed: true }],
      flows: [{ name: 'Sadece ID', steps: [
        { from: 'wk', to: 'fc', text: 'Yeni gönderi: Kaan’ın satırına sadece <post_id, user_id> eklenir; birkaç bayt.' },
        { from: 'fc', to: 'fc', text: 'Ayarlanabilir limit aşılırsa en eski ID düşer. Çoğu kişi zaten en yenilere bakar, miss oranı düşük kalır.' },
        { from: 'fc', to: 'pc', text: 'Gönderinin kendisi post cache’te tek kopya durur; binlerce akışa kopyalanmaz.' },
        { from: 'fc', to: 'uc', text: 'Yazarın profili de user cache’te tek kopya. Okumada ID’ler bu nesnelerle doldurulur.' }] }],
    },

    'feed-retrieval-hydration': {
      nodes: READ_NODES, edges: READ_EDGES,
      flows: [
        { name: 'Okuma + hydration', color: GREEN, steps: [
          { from: 'u', to: 'lb', text: '1) Kaan GET /v1/me/feed isteği yollar.' },
          { from: 'lb', to: 'w', text: '2) Load balancer isteği web sunucularına dağıtır.' },
          { from: 'w', to: 'nf', text: '3) Web sunucuları news feed servisini çağırır.' },
          { from: 'nf', to: 'fc', text: '4) Servis akış cache’inden post ID listesini alır: #9071, #8840, …' },
          { from: 'nf', to: 'uc', text: '5a) Yazarların adı ve profil fotoğrafı user cache’ten…' },
          { from: 'nf', to: 'pc', text: '5b) …gönderi metni ve görsel bağlantıları post cache’ten gelir: akış “doldurulur”.' },
          { from: 'nf', to: 'u', text: '6) Tamamen doldurulmuş akış JSON olarak döner.' },
          { from: 'u', to: 'cdn', text: 'İstemci resim ve videoları doğrudan CDN’den çekip ekrana basar.' }] }],
    },

    'cdn-media': {
      nodes: [{ id: 'c', kind: 'mobile', x: 120, y: 260, label: 'Kaan’ın telefonu' }, { id: 'w', kind: 'server', x: 480, y: 110, label: 'Web / akış', sub: 'JSON' },
        { id: 'cdn', kind: 'cdn', x: 480, y: 410, sub: 'yakın uç nokta' }, { id: 'o', kind: 'storage', x: 840, y: 410, label: 'Medya deposu' }],
      edges: [['c', 'w'], ['c', 'cdn'], ['cdn', 'o']],
      flows: [{ name: 'Ağır yük CDN’de', steps: [
        { from: 'c', to: 'w', text: 'Akış JSON’u gelir: metin, isimler ve medya bağlantıları.' },
        { from: 'c', to: 'cdn', text: 'Fotoğraf ve videolar bu bağlantılarla en yakın CDN noktasından alınır.' },
        { from: 'cdn', to: 'o', text: 'CDN’de yoksa bir kez kaynaktan çekilip saklanır (Seviye 1’deki CDN akışı).' },
        { from: 'cdn', to: 'c', text: 'Ağır medya trafiği web sunucularına ve cache katmanına hiç uğramaz.' }] }],
    },

    'cache-architecture': {
      groups: [{ label: 'Cache katmanı', x: 470, y: 20, w: 490, h: 495 }],
      nodes: [{ id: 'nf', kind: 'service', x: 200, y: 270, label: 'News feed svc' },
        { id: 'c1', kind: 'cache', x: 640, y: 100, label: 'News Feed', sub: 'akış ID’leri' }, { id: 'c2', kind: 'cache', x: 830, y: 190, label: 'Content', sub: 'hot + normal' },
        { id: 'c3', kind: 'cache', x: 640, y: 280, label: 'Social Graph', sub: 'follower/ing' }, { id: 'c4', kind: 'cache', x: 830, y: 370, label: 'Action', sub: 'beğendi mi?' },
        { id: 'c5', kind: 'cache', x: 640, y: 460, label: 'Counters', sub: 'beğeni sayısı' }],
      edges: [['nf', 'c1'], ['nf', 'c2'], ['nf', 'c3'], ['nf', 'c4'], ['nf', 'c5']],
      flows: [{ name: 'Bir akış sayfası 5 katmana dokunur', steps: [
        { from: 'nf', to: 'c1', text: 'News Feed: hangi gönderiler? Sadece ID listesi.' },
        { from: 'nf', to: 'c2', text: 'Content: gönderilerin verisi. Popüler olanlar hot cache’te.' },
        { from: 'nf', to: 'c3', text: 'Social Graph: kimi takip ediyorum, beni kim takip ediyor?' },
        { from: 'nf', to: 'c4', text: 'Action: bu gönderiyi beğendim mi, yanıtladım mı?' },
        { from: 'nf', to: 'c5', text: 'Counters: beğeni, yanıt, takipçi sayıları. Her katman kendi erişim desenine göre ayrı ölçeklenir.' }] }],
    },

    'flow:0': {
      nodes: PUB_NODES, edges: PUB_EDGES,
      flows: [{ name: 'Yayınlama (yüksek seviye)', steps: [
        { from: 'u', to: 'lb', text: 'POST /v1/me/feed: content=Hello ve auth_token.' },
        { from: 'lb', to: 'w', text: 'Load balancer bir web sunucusu seçer.' },
        { from: 'w', to: 'ps', text: 'Web sunucusu iç servislere yönlendirir.' },
        { from: 'ps', to: 'pdb', text: 'Post service gönderiyi DB’ye…' },
        { from: 'ps', to: 'pc', text: '…ve cache’e yazar.' },
        { from: 'w', to: 'fo', text: 'Fanout service devreye girer.' },
        { from: 'fo', to: 'fc', text: 'Yeni içerik arkadaşların akış cache’lerine itilir.' },
        { from: 'w', to: 'ns', text: 'Notification service…' },
        { from: 'ns', to: 'fr', text: '…arkadaşlara push bildirimi gönderir.' }] }],
    },
    'flow:1': {
      nodes: FAN_NODES, edges: FAN_EDGES,
      flows: [
        { name: 'Normal kullanıcı', steps: [
          { from: 'u', to: 'w', text: 'Web sunucusu auth_token’ı doğrular ve gönderi sınırını kontrol eder.' },
          { from: 'w', to: 'fo', text: 'İstek fanout servisine geçer.' },
          { from: 'fo', to: 'g', text: 'Graph DB’den arkadaş ID’leri çekilir.' },
          { from: 'fo', to: 'uc', text: 'User cache’ten bilgiler alınır; mute / seçili paylaşım filtresi uygulanır.' },
          { from: 'uc', to: 'udb', text: 'Cache’te olmayan kullanıcı için user DB’ye inilir.' },
          { from: 'fo', to: 'mq', text: 'Filtrelenmiş liste + post ID kuyruğa gider.' },
          { from: 'mq', to: 'wk', text: 'Worker’lar işleri kuyruktan çeker.' },
          { from: 'wk', to: 'fc', text: '<post_id, user_id> eklenir; limit aşılırsa en eski kayıt düşer.' }] },
        { name: 'Ünlü kullanıcı (hibrit)', color: GOLD, steps: [
          { from: 'u', to: 'w', text: 'Bu kez paylaşan, takipçisi çok fazla olan bir ünlü.' },
          { from: 'w', to: 'fo', text: 'Fanout servisi takipçi sayısına bakar…' },
          { from: 'fo', to: 'fo', text: '…ünlü için push yapılmaz; takipçiler okurken bu gönderiyi kendileri çeker.' }] }],
    },
    'flow:2': {
      nodes: READ_NODES, edges: READ_EDGES,
      flows: [{ name: 'Okuma (derin dalış)', color: GREEN, steps: [
        { from: 'u', to: 'lb', text: 'GET /v1/me/feed.' },
        { from: 'lb', to: 'w', text: 'Load balancer web sunucularına dağıtır.' },
        { from: 'w', to: 'nf', text: 'Auth ve rate limiting’den sonra news feed servisi çağrılır.' },
        { from: 'nf', to: 'fc', text: 'Akış cache’inden post ID listesi alınır.' },
        { from: 'nf', to: 'uc', text: 'Kullanıcı nesneleri user cache’ten…' },
        { from: 'nf', to: 'pc', text: '…gönderi nesneleri post cache’ten gelir (yoksa DB’ye inilir).' },
        { from: 'nf', to: 'u', text: 'Doldurulmuş akış JSON olarak döner.' },
        { from: 'u', to: 'cdn', text: 'Medya CDN’den çekilir ve akış render edilir.' }] }],
    },
  },

  interactions: [
    { id: 'c11-def', after: 'news-feed-definition', type: 'choice', title: 'Hızlı kontrol', q: 'Mülakatta aşağıdakilerden hangisi “haber akışı tasarla” sorusunun yakın akrabasıdır?',
      options: ['Bir URL kısaltıcı tasarla', 'Bir sosyal ağın zaman tünelini (timeline) tasarla', 'Bir rate limiter tasarla', 'Dağıtık bir ID üreteci tasarla'], answer: 1,
      explain: 'Fotoğraf uygulaması akışı, zaman tüneli ya da sosyal ağ akışı aynı iki problemi çözer: gönderiyi dağıtmak ve kişiye özel listeyi hızlı okutmak.' },
    { id: 'c11-req', after: 'feed-requirements', type: 'match', title: 'Kapsamı netleştir', q: 'Adayın sorusunu mülakatçının bu bölümdeki cevabıyla eşleştir.',
      pairs: [['Mobil mi, web mi?', 'İkisi de'], ['Akış nasıl sıralanır?', 'Ters kronolojik'], ['Bir kullanıcının en fazla kaç arkadaşı olur?', '5000'], ['Trafik hacmi?', '10 milyon DAU'], ['Akışta medya var mı?', 'Resim ve video da olabilir']],
      explain: 'Bu beş cevap tasarımın sınırlarını çizer: 5000 arkadaş fanout maliyetinin tavanı, medya da CDN ihtiyacı demek.' },
    { id: 'c11-two', after: 'two-flows', type: 'buckets', title: 'Hangi akış?', q: 'Her olayı ait olduğu akışa yerleştir.', buckets: ['Feed publishing (yayınlama)', 'News feed building (okuma)'],
      items: [{ text: 'Gönderi cache’e ve DB’ye yazılır', bucket: 0 }, { text: 'Gönderi arkadaşların akışına yerleştirilir', bucket: 0 }, { text: 'POST /v1/me/feed', bucket: 0 },
        { text: 'Arkadaş gönderileri en yeni üstte toplanır', bucket: 1 }, { text: 'Kullanıcı ana sayfasını açar', bucket: 1 }, { text: 'GET /v1/me/feed', bucket: 1 }],
      explain: 'Tasarım bu iki akışa bölünür; her biri farklı darboğazlara sahip olduğu için ayrı ayrı optimize edilir.' },
    { id: 'c11-api', after: 'feed-apis', type: 'match', title: 'API eşleştirme', q: 'Her parçayı görevine bağla.',
      pairs: [['POST /v1/me/feed', 'Gönderi yayınlama'], ['GET /v1/me/feed', 'Akışı getirme'], ['content', 'Gönderinin metni'], ['auth_token', 'İsteği doğrulamak (iki API’de de)']],
      explain: 'Yayınlama içerik + token taşır; okuma için token yeterlidir.' },
    { id: 'c11-url', after: 'feed-apis', type: 'choice', title: 'Bu istek ne?', q: '/v1/me/feed?content=Hello&auth_token={auth_token} isteği hangi akışa aittir?',
      options: ['Akış okuma (GET); content filtre olarak kullanılır', 'Gönderi yayınlama (POST)', 'Arkadaş ekleme', 'Bildirim gönderme'], answer: 1,
      explain: 'content parametresi yalnızca yayınlamada vardır: “Hello” metni POST ile gönderilir. Okuma isteği içerik taşımaz.' },
    { id: 'c11-pub', after: 'publish-high-level', type: 'choice', title: 'Kim ne yapar?', q: 'Ece paylaştı. Arkadaşlarının telefonuna “yeni içerik var” uyarısını hangi bileşen yollar?',
      options: ['Post service', 'Fanout service', 'Notification service', 'Load balancer'], answer: 2,
      explain: 'Post service gönderiyi DB+cache’e yazar, fanout servisi akışlara dağıtır, notification servisi ise push bildirimini gönderir.' },
    { id: 'c11-build', after: 'build-high-level', type: 'choice', title: 'Hızlı kontrol', q: 'Yüksek seviyeli okuma akışında news feed cache ne tutar?',
      options: ['Tüm gönderilerin tam metni ve görselleri', 'Akışı oluşturmak için gereken gönderi ID’leri', 'Kullanıcı şifreleri', 'Videoların kendisi'], answer: 1,
      explain: 'Cache, akışı oluşturacak ID listesini tutar; ayrıntılar okuma anında başka cache’lerden doldurulur.' },
    { id: 'c11-auth', after: 'web-servers-auth-ratelimit', type: 'choice', title: 'Senaryo', q: 'Geçerli token’ı olan bir hesap bir dakikada 400 reklam gönderisi atmaya çalışıyor. Bunu tasarımda ne durdurur?',
      options: ['Fanout worker’ları', 'Web sunucularındaki rate limiting (zaman penceresi başına gönderi sınırı)', 'CDN', 'News feed cache limiti'], answer: 1,
      explain: 'Token kimliği doğrular ama miktarı sınırlamaz. Web sunucuları kullanıcı başına gönderi sayısını sınırlayarak spam’i daha kapıda keser.' },
    { id: 'c11-pp', after: 'fanout-on-read', type: 'buckets', title: 'Push mu, pull mu?', q: 'Her özelliği doğru modelin artısı ya da eksisi olarak yerleştir.', buckets: ['Push (on write) +', 'Push (on write) −', 'Pull (on read) +', 'Pull (on read) −'],
      items: [{ text: 'Akış gerçek zamanlı üretilir, anında itilir', bucket: 0 }, { text: 'Okuma hızlı: akış önceden hesaplanmış', bucket: 0 },
        { text: 'Çok arkadaşlı kullanıcıda yavaş (hotkey)', bucket: 1 }, { text: 'Pasif kullanıcılar için boşa hesaplama', bucket: 1 },
        { text: 'Pasif kullanıcılara kaynak harcanmaz', bucket: 2 }, { text: 'Veri itilmediği için hotkey yok', bucket: 2 },
        { text: 'Okuma yavaş: akış önceden hazır değil', bucket: 3 }],
      explain: 'İki modelin artıları birbirinin eksisini kapatıyor. Sıradaki adım: ikisini birleştiren hibrit yaklaşım.' },
    { id: 'c11-hyb', after: 'hybrid-fanout', type: 'custom', title: 'Ünlü eşiği ayarı', q: '10 hesabın takipçi sayıları aşağıda. Eşiğin ÜSTÜNDEKİ hesaplar pull’a geçer. Hedef: bir paylaşım turunda push yazması ≤ 3000 VE okuma maliyeti ≤ 90 ms.',
      mount(el, api) {
        const F = [50, 120, 300, 800, 1500, 2500, 4000, 5000, 5000, 5000];
        el.innerHTML = `<div class="sliders"><label><span>Ünlü eşiği: <b id="c11h-v">5000</b> takipçi</span><input id="c11h-t" type="range" min="100" max="5000" step="50" value="5000"></label></div>
          <svg id="c11h-bars" viewBox="0 0 500 170" style="width:100%;max-width:520px;display:block" role="img" aria-label="Hesapların takipçi çubukları"></svg>
          <div class="simhud"><div class="stat"><small>Push yazması / tur</small><b id="c11h-w">0</b></div><div class="stat"><small>Pull kaynak</small><b id="c11h-p">0</b></div><div class="stat"><small>Okuma maliyeti</small><b id="c11h-r">0</b></div></div>
          <p class="muted" id="c11h-msg"></p>`;
        const $ = s => el.querySelector(s); let done = false;
        const draw = () => {
          const t = +$('#c11h-t').value; $('#c11h-v').textContent = t;
          const push = F.filter(f => f <= t), pull = F.filter(f => f > t);
          const writes = push.reduce((a, b) => a + b, 0), read = pull.length * 15;
          const ty = 150 - t / 5000 * 140;
          $('#c11h-bars').innerHTML = F.map((f, i) => { const h = f / 5000 * 140, x = 12 + i * 48; const c = f > t ? '#ffd166' : '#3cc6b4';
            return `<rect x="${x}" y="${150 - h}" width="34" height="${h}" rx="4" fill="${c}" opacity=".85"/><text x="${x + 17}" y="166" fill="#a9c4bf" font-size="11" text-anchor="middle">${f}</text><text x="${x + 17}" y="${146 - h}" fill="${c}" font-size="10" text-anchor="middle">${f > t ? 'pull' : 'push'}</text>`; }).join('') +
            `<line x1="0" x2="500" y1="${ty}" y2="${ty}" stroke="#ff6b4a" stroke-dasharray="6 5" stroke-width="2"/>`;
          const okW = writes <= 3000, okR = read <= 90;
          $('#c11h-w').textContent = writes.toLocaleString('tr-TR'); $('#c11h-w').parentElement.className = 'stat ' + (okW ? 'good' : 'bad');
          $('#c11h-p').textContent = pull.length; $('#c11h-r').textContent = read + ' ms'; $('#c11h-r').parentElement.className = 'stat ' + (okR ? 'good' : 'bad');
          $('#c11h-msg').textContent = !okW ? 'Çok fazla hesap push ediliyor: kuyruk ve cache yazmaları patlıyor (hotkey). Eşiği düşür.' : !okR ? 'Bu kez çok fazla hesap pull’a geçti: her okumada o kadar kaynağı ayrı ayrı çekmek gerekiyor. Eşiği yükselt.' : 'Denge bulundu: küçük hesaplar push, büyükler pull.';
          if (okW && okR && !done) { done = true; api.solved(`Eşik ${t}: ${writes} yazma, ${read} ms okuma. Düşük eşik yazmayı azaltıp okumayı yavaşlatır; yüksek eşik tersini yapar. Bölümün hibrit yaklaşımı bu dengeyi ünlüleri pull’a alarak kurar.`); }
        };
        $('#c11h-t').oninput = draw; draw();
      } },
    { id: 'c11-steps', after: 'fanout-service-steps', type: 'order', title: 'Fanout sırası', q: 'Fanout servisinin adımlarını doğru sıraya diz.',
      items: ['Graph DB’den arkadaş ID’lerini çek', 'User cache’ten arkadaş bilgilerini al, mute / seçili paylaşım ayarlarına göre filtrele', 'Arkadaş listesi + yeni post ID’sini message queue’ya gönder', 'Fanout worker’ları işleri kuyruktan çeker', '<post_id, user_id> çiftlerini news feed cache’e yaz'],
      explain: 'Filtre kuyruktan önce gelir; böylece sessize alınmış ya da hariç tutulmuş kişiler için hiç iş üretilmez.' },
    { id: 'c11-graph', after: 'graph-database', type: 'choice', title: 'Doğru araç', q: 'Ekip, “arkadaşının arkadaşı” önerileri üretmek ve fanout için arkadaş ID’lerini hızla bulmak istiyor. Bölümün önerisi?',
      options: ['Graph database', 'CDN', 'Mesaj kuyruğu', 'Sadece news feed cache'], answer: 0,
      explain: 'Graph veritabanları düğüm-kenar ilişkilerini doğal tutar; arkadaşlık ve arkadaş önerisi sorguları için uygundur.' },
    { id: 'c11-mute', after: 'user-settings-filtering', type: 'choice', title: 'Senaryo', q: 'Selin, Ece’yi sessize aldı ama arkadaşlıkları sürüyor. Ece paylaşınca fanout ne yapar?',
      options: ['Selin’in akışına yazar, Selin istemcide gizler', 'Arkadaşlığı otomatik siler', '2. adımda user cache’teki ayarlara bakıp Selin’i listeden çıkarır; ona hiç yazmaz', 'Gönderiyi Selin’e bildirimle yollar'], answer: 2,
      explain: 'Filtre user cache verisiyle kuyruktan önce uygulanır: mute edilen kişinin gönderisi akışa düşmez ve boşuna yazma yapılmaz.' },
    { id: 'c11-ids', after: 'newsfeed-cache-ids', type: 'custom', title: 'Akış cache’i: limit = 5', q: 'Kaan’ın akış satırına yeni gönderiler ekle; limit aşılınca ne oluyor izle. Sonra kaydırmayı dene.',
      mount(el, api) {
        const LIM = 5; let ids = [9001, 9002, 9003].reverse(), next = 9004, dropped = 0, missSeen = false;
        el.innerHTML = `<div id="c11i-row" style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0"></div><div class="simctl"><button class="primary" id="c11i-add">Yeni gönderi ekle</button><button id="c11i-top">İlk 5’i oku</button><button id="c11i-deep">7. gönderiye kaydır</button></div><div class="log" id="c11i-log"></div>`;
        const $ = s => el.querySelector(s); const lines = [];
        const log = m => { lines.push(m); $('#c11i-log').textContent = lines.slice(-6).join('\n'); };
        const draw = () => { $('#c11i-row').innerHTML = ids.map((x, i) => `<span class="chip" style="${i === 0 ? 'border-color:#5ee6a8' : ''}">&lt;#${x}, kaan&gt;</span>`).join('') + `<span class="muted" style="align-self:center">${ids.length}/${LIM}</span>`; };
        const check = () => { if (dropped > 0 && missSeen) api.solved('Sadece ID tutmak ve bir limit koymak belleği küçük tutar. Limitin ötesine kaydıran nadir kullanıcı için veritabanına inilir; çoğu kişi en yenilere baktığından miss oranı düşük kalır.'); };
        $('#c11i-add').onclick = () => { ids.unshift(next++); if (ids.length > LIM) { const o = ids.pop(); dropped++; log(`Limit aşıldı: en eski #${o} satırdan düştü.`); } else log(`#${next - 1} eklendi (en üste).`); draw(); check(); };
        $('#c11i-top').onclick = () => log(`Cache HIT: ${ids.slice(0, 5).map(x => '#' + x).join(', ')} anında geldi.`);
        $('#c11i-deep').onclick = () => { if (ids.length < 7) { missSeen = true; log('7. gönderi cache’te yok (limit 5): cache MISS → veritabanından okunur. Nadir bir durum.'); } check(); };
        draw(); log('Satır en yeniden eskiye sıralı. Sadece ID çiftleri: tam gönderi burada değil.');
      } },
    { id: 'c11-hyd', after: 'feed-retrieval-hydration', type: 'custom', title: 'Akışı sen doldur', q: 'Kaan GET /v1/me/feed gönderdi. İsteğin uğradığı bir sonraki bileşene tıkla; akış kartlarının nasıl dolduğunu izle.',
      mount(el, api) {
        const SEQ = [
          ['lb', 'Load balancer', 'İstek web sunucularına dağıtıldı.'],
          ['web', 'Web sunucuları', 'Web sunucusu news feed servisini çağıracak.'],
          ['nf', 'News feed service', 'Servis devrede. Önce akışın iskeleti lazım.'],
          ['fc', 'News feed cache', 'ID listesi geldi: kartlarda sadece numaralar var.'],
          ['hyd', 'User cache + Post cache', 'Hydration: isimler, avatarlar ve metinler doldu.'],
          ['json', 'İstemciye JSON dön', 'Doldurulmuş akış JSON olarak istemcide.'],
          ['cdn', 'CDN', 'Görseller CDN’den geldi; akış tamam!'],
        ];
        const EXTRA = [['pdb', 'Post DB'], ['dns', 'DNS']];
        const HINT = { pdb: 'Önce cache’teki ID listesi alınır; veritabanına yalnızca cache’te olmayanlar için inilir.', dns: 'Bu aşamada alan adı çözümü çoktan yapıldı.' };
        const POSTS = [[9071, 'Ece', 'Kayakta ilk gün!'], [8840, 'Selin', 'Yeni kitabım çıktı.'], [8702, 'Mert', 'Bugünkü koşu: 10 km']];
        let i = 0;
        const btns = el.ownerDocument.createElement('div'); btns.className = 'simctl';
        const cards = el.ownerDocument.createElement('div'); cards.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:8px;margin:8px 0';
        const msg = el.ownerDocument.createElement('p'); msg.className = 'muted'; msg.textContent = 'İstek yola çıktı. İlk durak?';
        const all = [...SEQ.map(s => [s[0], s[1]]), ...EXTRA];
        const order = [3, 0, 7, 5, 1, 8, 4, 2, 6];
        order.forEach(k => { const [id, name] = all[k]; const b = el.ownerDocument.createElement('button'); b.textContent = name; b.dataset.k = id; b.onclick = () => pick(id, b); btns.append(b); });
        el.append(btns, msg, cards);
        const drawCards = () => {
          cards.innerHTML = '';
          if (i < 4) { cards.innerHTML = '<div class="muted">Henüz kart yok.</div>'; return; }
          POSTS.forEach(([id, who, txt]) => {
            const c = el.ownerDocument.createElement('div'); c.className = 'stat'; c.style.minHeight = '96px';
            const h = i >= 5;
            c.innerHTML = `<small>#${id}</small><b style="font-size:16px">${h ? who : '…'}</b><div style="font-size:14px">${h ? txt : ''}</div>` + (i >= 7 ? '<div style="height:28px;margin-top:6px;border-radius:8px;background:linear-gradient(90deg,#3cc6b4,#5aa9ff)"></div>' : i >= 5 ? '<div class="muted" style="font-size:12px">görsel bağlantısı: cdn/…</div>' : '');
            cards.append(c);
          });
        };
        function pick(id, b) {
          if (i >= SEQ.length) return;
          if (id === SEQ[i][0]) { b.disabled = true; b.style.background = '#5ee6a833'; b.style.boxShadow = 'inset 0 0 0 2px #5ee6a8'; msg.textContent = `${i + 1}. ${SEQ[i][2]}`; i++; drawCards(); if (i === SEQ.length) api.solved('Sıra: LB → web → news feed servisi → ID listesi → user/post cache ile hydration → JSON → medya CDN’den. Akış ID’lerle başlar, nesnelerle dolar.'); }
          else api.fail(HINT[id] || 'Bu durak şimdi değil. İsteğin bir sonraki adımı ne olmalı?');
        }
        drawCards();
      } },
    { id: 'c11-cdn', after: 'cdn-media', type: 'choice', title: 'Senaryo', q: 'Akıştaki videolar web sunucularını boğuyor. Bölümün tasarımına göre doğru hamle?',
      options: ['Videoları news feed cache’e koymak', 'Medyayı CDN’de tutmak; istemci JSON’daki bağlantıyla doğrudan CDN’den çekmek', 'Videoları post DB’de saklayıp her okumada çekmek', 'Fanout worker sayısını artırmak'], answer: 1,
      explain: 'Medya CDN’den hızlı gelir ve ağır trafik web/cache katmanına uğramaz.' },
    { id: 'c11-cache', after: 'cache-architecture', type: 'buckets', title: '5 katmanlı cache', q: 'Her veriyi doğru cache katmanına yerleştir.', buckets: ['News Feed', 'Content', 'Social Graph', 'Action', 'Counters'],
      items: [{ text: 'Akışın ID listesi', bucket: 0 }, { text: 'Popüler gönderinin verisi (hot)', bucket: 1 }, { text: 'Sıradan gönderi verisi', bucket: 1 },
        { text: 'Takipçi listesi', bucket: 2 }, { text: 'Takip edilen listesi', bucket: 2 }, { text: 'Bu gönderiyi beğendim mi?', bucket: 3 }, { text: 'Bu gönderiye yanıt verdim mi?', bucket: 3 },
        { text: 'Beğeni sayısı', bucket: 4 }, { text: 'Takipçi sayısı', bucket: 4 }],
      explain: 'Her katman farklı bir erişim desenine sahip veriyi tutar; bu yüzden ayrı ayrı boyutlandırılıp ölçeklenebilir.' },
    { id: 'c11-wrap', after: 'feed-wrapup-scaling', type: 'choice', title: 'Toparlama', q: 'Bölüm, izlenmesi ilginç metrik örneği olarak hangisini verir?',
      options: ['Kullanıcıların ortalama yaşı', 'Zirve saatlerde QPS ve akış yenilenirken gecikme', 'Sunucu odasının sıcaklığı', 'Sadece toplam gönderi sayısı'], answer: 1,
      explain: 'Bölüm izlenmeye değer örnek olarak yoğun saatteki istek hızını (QPS) ve kullanıcının akışı yenilerken beklediği süreyi (gecikme) verir.' },
    { id: 'c11-trade', after: 'trade', type: 'choice', title: 'Son karar', q: 'Akışı hızlı okutmak kritik ve bazı hesapların takipçisi çok fazla. Hangi kurgu bölümün tercihidir?',
      options: ['Herkes için push', 'Herkes için pull', 'Çoğunluk push, ünlüler pull; hotkey için consistent hashing', 'Hiç cache kullanmamak'], answer: 2,
      explain: 'Hibrit yaklaşım iki modelin artılarını alır: çoğunluğa hızlı okuma, ünlülerde aşırı yükten kaçınma.' },
  ],
};
