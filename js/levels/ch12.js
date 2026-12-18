// Seviye 12: Sohbet sistemi — diyagramlar ve mini görevler. Metin içeriği data/ch12.json'dadır.
const M = (id, x, y, label, sub) => ({ id, kind: 'mobile', x, y, label, sub });
const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166';

// Üst düzey mimari (Şekil 12-8 benzeri): intro ve high-level-components paylaşır
const HL_NODES = [
  M('u', 90, 260, 'Kullanıcı', 'mobil / web'),
  { id: 'cs', kind: 'ws', x: 330, y: 90, label: 'Chat servers' }, { id: 'ps', kind: 'monitor', x: 330, y: 250, label: 'Presence servers' },
  { id: 'lb', kind: 'lb', x: 330, y: 420 }, { id: 'api', kind: 'api', x: 570, y: 420, label: 'API servers' },
  { id: 'kv', kind: 'kv', x: 600, y: 170, label: 'KV store', sub: 'sohbet geçmişi' }, { id: 'ns', kind: 'bell', x: 840, y: 330, label: 'Notification', sub: 'push' },
];
const HL_EDGES = [['u', 'cs', 'ws'], ['u', 'ps', 'ws'], ['u', 'lb', 'http'], ['lb', 'api'], ['cs', 'kv'], ['ps', 'kv'], ['api', 'ns'], { from: 'cs', to: 'ns', dashed: true }];

// Service discovery / giriş (Şekil 12-11 benzeri)
const SD_NODES = [M('a', 90, 260, 'Ada', 'giriş yapıyor'), { id: 'lb', kind: 'lb', x: 260, y: 260 }, { id: 'api', kind: 'api', x: 430, y: 260, label: 'API servers' },
  { id: 'zk', kind: 'search', x: 620, y: 260, label: 'Service discovery', sub: 'Zookeeper' },
  { id: 'c1', kind: 'ws', x: 850, y: 90, label: 'Chat server 1', sub: '%85 dolu' }, { id: 'c2', kind: 'ws', x: 850, y: 260, label: 'Chat server 2', sub: '%30 dolu' }, { id: 'c3', kind: 'ws', x: 850, y: 430, label: 'Chat server 3', sub: 'uzak bölge' },
  { id: 'kv', kind: 'kv', x: 430, y: 450, label: 'KV store', sub: 'presence' }];
const SD_EDGES = [['a', 'lb', 'login'], ['lb', 'api'], ['api', 'zk'], { from: 'zk', to: 'c1', dashed: true }, { from: 'zk', to: 'c2', dashed: true }, { from: 'zk', to: 'c3', dashed: true }, ['a', 'c2', 'WebSocket'], ['a', 'kv']];

// Birebir akış (Şekil 12-12 benzeri)
const ONE_NODES = [M('a', 90, 120, 'Ada'), { id: 'c1', kind: 'ws', x: 280, y: 120, label: 'Chat server 1' }, { id: 'id', kind: 'hash', x: 280, y: 360, label: 'ID generator' },
  { id: 'q', kind: 'queue', x: 490, y: 120, label: 'Message sync q.' }, { id: 'kv', kind: 'kv', x: 490, y: 360, label: 'KV store' },
  { id: 'c2', kind: 'ws', x: 700, y: 120, label: 'Chat server 2' }, { id: 'pn', kind: 'bell', x: 700, y: 360, label: 'PN servers' }, M('b', 890, 240, 'Bora')];
const ONE_EDGES = [['a', 'c1', 'ws'], ['c1', 'id'], ['c1', 'q'], ['q', 'kv'], ['q', 'c2', '5a'], ['q', 'pn', '5b'], ['c2', 'b', 'ws'], { from: 'pn', to: 'b', dashed: true }];

// Presence: giriş/çıkış
const PR_NODES = [M('a', 100, 260, 'Ada'), { id: 'api', kind: 'api', x: 400, y: 110, label: 'API servers' }, { id: 'ps', kind: 'monitor', x: 400, y: 410, label: 'Presence servers' },
  { id: 'kv', kind: 'kv', x: 790, y: 260, label: 'KV store', sub: 'status, last_active_at' }];
const PR_EDGES = [['a', 'api', 'http'], ['a', 'ps', 'ws'], ['api', 'ps'], ['ps', 'kv']];

// Heartbeat
const HB_NODES = [M('a', 120, 260, 'Ada', 'her 5 sn nabız'), { id: 'ps', kind: 'monitor', x: 480, y: 260, label: 'Presence servers' }, { id: 'ck', kind: 'clock', x: 480, y: 450, label: 'x = 30 sn', sub: 'son nabızdan beri' },
  { id: 'kv', kind: 'kv', x: 840, y: 260, label: 'KV store', sub: 'online / offline' }];
const HB_EDGES = [['a', 'ps', 'heartbeat'], ['ps', 'kv'], { from: 'ps', to: 'ck', dashed: true }];

// Durum yayma (pub/sub)
const PF_NODES = [M('a', 90, 260, 'Ada', 'durumu değişti'), { id: 'ps', kind: 'monitor', x: 300, y: 260, label: 'Presence servers' },
  { id: 'ch1', kind: 'queue', x: 540, y: 90, label: 'Kanal Ada-Bora' }, { id: 'ch2', kind: 'queue', x: 540, y: 260, label: 'Kanal Ada-Cem' }, { id: 'ch3', kind: 'queue', x: 540, y: 430, label: 'Kanal Ada-Defne' },
  M('b', 820, 90, 'Bora'), M('c', 820, 260, 'Cem'), M('d', 820, 430, 'Defne')];
const PF_EDGES = [['a', 'ps'], ['ps', 'ch1', 'publish'], ['ps', 'ch2'], ['ps', 'ch3'], ['b', 'ch1', 'subscribe'], ['c', 'ch2'], ['d', 'ch3']];

// Sunucu çökmesi
const CR_NODES = [M('u1', 100, 120, 'Ada'), M('u2', 100, 400, 'Bora'), { id: 'c1', kind: 'ws', x: 430, y: 120, label: 'Chat server 1', sub: 'çöktü' }, { id: 'c2', kind: 'ws', x: 430, y: 400, label: 'Chat server 2', sub: 'sağlıklı' },
  { id: 'zk', kind: 'search', x: 800, y: 260, label: 'Service discovery', sub: 'Zookeeper' }];
const CR_EDGES = [{ from: 'u1', to: 'c1', dashed: true }, ['u1', 'zk'], ['u1', 'c2', 'yeni ws'], ['u2', 'c2'], { from: 'zk', to: 'c2', dashed: true }];

export default {
  diagrams: {
    intro: {
      title: 'Sohbet sisteminin parçaları',
      nodes: HL_NODES, edges: HL_EDGES,
      flows: [
        { name: 'Mesaj (WebSocket)', steps: [
          { from: 'u', to: 'cs', text: 'Kullanıcı bir chat sunucusuyla kalıcı WebSocket bağlantısı tutar; mesajlar buradan gider gelir.' },
          { from: 'cs', to: 'kv', text: 'Her mesaj kalıcı olarak KV store’a yazılır; geçmiş hiç silinmez.' },
          { from: 'cs', to: 'ns', text: 'Alıcı çevrimdışıysa push bildirimiyle haber verilir.' }] },
        { name: 'Durum (presence)', color: GREEN, steps: [
          { from: 'u', to: 'ps', text: 'Presence sunucusu kimin çevrimiçi olduğunu takip eder (o da WebSocket ile konuşur).' },
          { from: 'ps', to: 'kv', text: 'Durum ve son aktif zamanı KV store’da tutulur.' }] },
        { name: 'Giriş, profil (HTTP)', color: GOLD, steps: [
          { from: 'u', to: 'lb', text: 'Kayıt, giriş, profil gibi işler klasik HTTP istek/yanıtı ile yapılır.' },
          { from: 'lb', to: 'api', text: 'Load balancer bunları durumsuz API sunucularına dağıtır.' }] }],
    },

    'chat-service-role': {
      nodes: [M('s', 110, 130, 'Gönderen'), { id: 'cs', kind: 'ws', x: 480, y: 260, label: 'Chat service' }, M('r', 860, 130, 'Alıcı'), { id: 'st', kind: 'storage', x: 480, y: 450, label: 'Bekleyen mesajlar' }],
      edges: [['s', 'cs'], ['cs', 'r'], ['cs', 'st']],
      flows: [
        { name: 'Alıcı çevrimiçi', steps: [
          { from: 's', to: 'cs', text: '1) Servis gönderenden mesajı alır; istemciler birbirine doğrudan bağlanmaz.' },
          { from: 'cs', to: 'cs', text: '2) Mesajın doğru alıcısını bulur…' },
          { from: 'cs', to: 'r', text: '…ve ona iletir (relay).' }] },
        { name: 'Alıcı çevrimdışı', color: GOLD, steps: [
          { from: 's', to: 'cs', text: 'Mesaj gelir ama alıcı şu an bağlı değil.' },
          { from: 'cs', to: 'st', text: '3) Servis mesajı sunucuda tutar.' },
          { from: 'st', to: 'cs', text: 'Alıcı çevrimiçi olunca bekleyen mesaj çıkarılır…' },
          { from: 'cs', to: 'r', text: '…ve teslim edilir. Hiçbir mesaj kaybolmaz.' }] }],
    },

    'http-sender-keepalive': {
      nodes: [M('s', 110, 260, 'Gönderen'), { id: 'cs', kind: 'ws', x: 480, y: 260, label: 'Chat service' }, M('r', 860, 260, 'Alıcı')],
      edges: [['s', 'cs', 'HTTP + keep-alive'], { from: 'cs', to: 'r', label: '?', dashed: true }],
      flows: [
        { name: 'Gönderen tarafı: rahat', steps: [
          { from: 's', to: 'cs', text: 'Gönderen bir HTTP bağlantısı açar ve mesajı yollar: isteği istemci başlatır, HTTP’nin doğal hali.' },
          { from: 's', to: 'cs', text: 'keep-alive başlığı bağlantıyı açık tutar: sıradaki mesaj aynı bağlantıdan gider, yeni TCP handshake gerekmez.' }] },
        { name: 'Alıcı tarafı: sorun', color: RED, steps: [
          { from: 'cs', to: 'cs', text: 'Servisin elinde alıcıya gidecek bir mesaj var…' },
          { from: 'cs', to: 'r', text: '…ama HTTP’de konuşmayı istemci başlatır. Sunucu alıcıya kendiliğinden yazamaz. Çözüm arayışı: polling, long polling, WebSocket.' }] }],
    },

    polling: {
      nodes: [M('c', 160, 260, 'Alıcı istemci'), { id: 's', kind: 'server', x: 800, y: 260, label: 'Chat sunucusu' }],
      edges: [['c', 's', 'her T saniyede: var mı?']],
      flows: [{ name: 'Periyodik yoklama', steps: [
        { from: 'c', to: 's', text: 'Yeni mesaj var mı?' }, { from: 's', to: 'c', text: 'Hayır. (Boş cevap: sunucu kaynağı harcandı.)' },
        { from: 'c', to: 's', text: 'Peki şimdi?' }, { from: 's', to: 'c', text: 'Hayır.' },
        { from: 'c', to: 's', text: 'Şimdi?' }, { from: 's', to: 'c', text: 'Evet, 1 mesaj. Cevapların çoğu “hayır”; sıklık arttıkça maliyet de artar.' }] }],
    },

    'long-polling': {
      nodes: [M('c', 100, 260, 'Alıcı'), { id: 's1', kind: 'server', x: 480, y: 110, label: 'Sunucu 1' }, { id: 's2', kind: 'server', x: 480, y: 410, label: 'Sunucu 2' }, M('g', 860, 260, 'Gönderen')],
      edges: [['c', 's1', 'açık istek'], { from: 'c', to: 's2', dashed: true }, ['g', 's2', 'round robin'], { from: 'g', to: 's1', dashed: true }],
      flows: [
        { name: 'Bekleyen istek', steps: [
          { from: 'c', to: 's1', text: 'Alıcı bir istek açar; sunucu hemen cevap vermez, bekletir.' },
          { from: 's1', to: 's1', text: 'Ya yeni mesaj gelene ya da timeout dolana kadar bağlantı açık kalır.' },
          { from: 's1', to: 'c', text: 'Mesaj geldi: yanıt döner.' },
          { from: 'c', to: 's1', text: 'İstemci hemen yeni bir istek açar; döngü yeniden başlar.' }] },
        { name: 'Round robin sorunu', color: RED, steps: [
          { from: 'g', to: 's2', text: 'Gönderenin mesajı round robin ile Sunucu 2’ye düşer.' },
          { from: 's2', to: 's2', text: 'Ama alıcının bekleyen isteği Sunucu 1’de. Sunucular durumsuz; birbirinden habersiz.' },
          { from: 's1', to: 'c', text: 'Sunucu 1 timeout’a kadar boş bekler. Üstelik alıcı kopsa bile sunucu bunu iyi anlayamaz; az konuşan kullanıcıda da istekler boşuna yenilenir.' }] }],
    },

    websocket: {
      nodes: [M('c', 150, 260, 'İstemci'), { id: 's', kind: 'ws', x: 820, y: 260, label: 'Chat sunucusu', sub: 'port 80 / 443' }],
      edges: [{ from: 'c', to: 's', label: 'çift yönlü, kalıcı', both: true }],
      flows: [{ name: 'Handshake ve sonrası', steps: [
        { from: 'c', to: 's', text: 'İstemci bağlantıyı başlatır: sıradan bir HTTP isteği + “upgrade” talebi.' },
        { from: 's', to: 'c', text: 'Sunucu kabul eder: bağlantı artık WebSocket. HTTP ile aynı portlar, güvenlik duvarından genelde geçer.' },
        { from: 'c', to: 's', text: 'İstemci mesaj gönderir…' },
        { from: 's', to: 'c', text: '…sunucu da istediği an mesaj iter. Boş yoklama yok.' },
        { from: 's', to: 's', text: 'Bağlantılar kalıcı olduğundan sunucuda verimli bağlantı yönetimi kritik.' }] }],
    },

    'stateless-services': {
      groups: [{ label: 'Durumsuz servisler (HTTP)', x: 420, y: 15, w: 540, h: 495 }],
      nodes: [M('u', 90, 260, 'Kullanıcı'), { id: 'lb', kind: 'lb', x: 270, y: 260 },
        { id: 'sd', kind: 'search', x: 590, y: 80, label: 'Service discovery' }, { id: 'au', kind: 'lock', x: 800, y: 190, label: 'Authentication' },
        { id: 'gm', kind: 'service', x: 590, y: 320, label: 'Grup yönetimi' }, { id: 'pr', kind: 'service', x: 800, y: 440, label: 'Kullanıcı profili' }],
      edges: [['u', 'lb'], ['lb', 'sd', '/discovery'], ['lb', 'au'], ['lb', 'gm'], ['lb', 'pr', '/profile']],
      flows: [{ name: 'Path’e göre yönlendirme', color: GOLD, steps: [
        { from: 'u', to: 'lb', text: 'Klasik istek/yanıt trafiği load balancer’a gelir.' },
        { from: 'lb', to: 'au', text: 'İstek yoluna bakılır: giriş isteği kimlik doğrulama servisine…' },
        { from: 'lb', to: 'pr', text: '…profil isteği profil servisine. Monolit ya da mikroservis olabilir; çoğu hazır alınabilir.' },
        { from: 'lb', to: 'sd', text: 'Service discovery: istemciye bağlanabileceği chat sunucularının adlarını verir.' }] }],
    },

    'stateful-chat-service': {
      nodes: [M('a', 100, 100, 'Ada'), M('b', 100, 260, 'Bora'), M('c', 100, 420, 'Cem'),
        { id: 's1', kind: 'ws', x: 500, y: 150, label: 'Chat server 1' }, { id: 's2', kind: 'ws', x: 500, y: 380, label: 'Chat server 2' }, { id: 'sd', kind: 'search', x: 850, y: 260, label: 'Service discovery' }],
      edges: [['a', 's1', 'ws'], ['b', 's1', 'ws'], ['c', 's2', 'ws'], { from: 'sd', to: 's1', dashed: true }, { from: 'sd', to: 's2', dashed: true }],
      flows: [{ name: 'Durum bağlantıda', steps: [
        { from: 'a', to: 's1', text: 'Ada’nın Chat server 1 ile kalıcı bağlantısı var: sunucu bu bağlantıyı (durumu) tutuyor.' },
        { from: 'b', to: 's1', text: 'Bora da aynı sunucuda.' },
        { from: 'c', to: 's2', text: 'Cem diğer sunucuda. Sunucu ayakta oldukça kimse sunucu değiştirmez.' },
        { from: 'sd', to: 's1', text: 'Service discovery sunucuların doluluğunu izler; yeni gelenleri aşırı yüklenmeyen sunucuya yollar.' }] }],
    },

    'push-notification-integration': {
      nodes: [{ id: 'cs', kind: 'ws', x: 130, y: 260, label: 'Chat sistemi' }, { id: 'pn', kind: 'bell', x: 480, y: 260, label: 'Push bildirimi', sub: 'üçüncü taraf' }, M('p', 840, 260, 'Telefon', 'uygulama kapalı')],
      edges: [['cs', 'pn'], ['pn', 'p']],
      flows: [{ name: 'Uygulama kapalıyken', steps: [
        { from: 'cs', to: 'cs', text: 'Yeni mesaj geldi; alıcı çevrimdışı.' },
        { from: 'cs', to: 'pn', text: 'En önemli üçüncü taraf entegrasyonu devreye girer (ayrıntısı Seviye 10’daki bildirim sistemi).' },
        { from: 'pn', to: 'p', text: 'Uygulama çalışmıyor olsa bile kullanıcı yeni mesajdan haberdar olur.' }] }],
    },

    'single-server-scalability': {
      nodes: [M('u1', 120, 120, 'Kullanıcılar', '1M eşzamanlı'), M('u2', 120, 400, '…'), { id: 's', kind: 'server', x: 520, y: 260, label: 'Tek sunucu', sub: '~10 GB bellek' }, { id: 'x', kind: 'generic', x: 860, y: 260, label: 'Tek arıza noktası' }],
      edges: [['u1', 's'], ['u2', 's'], { from: 's', to: 'x', dashed: true }],
      flows: [{ name: 'Teoride sığar…', color: RED, steps: [
        { from: 'u1', to: 's', text: '1M eşzamanlı bağlantı × kabaca 10K bellek ≈ 10 GB: tek modern sunucuya sığabilir.' },
        { from: 's', to: 's', text: 'Sınırlayan şey büyük ihtimalle sunucu başına eşzamanlı bağlantı sayısı.' },
        { from: 's', to: 'x', text: 'Ama sunucu düşerse herkes düşer: tek arıza noktası. Başlangıç noktası olarak anlat, hedef olarak değil.' }] }],
    },

    'high-level-components': {
      nodes: HL_NODES, edges: HL_EDGES,
      flows: [{ name: 'Bileşen turu', steps: [
        { from: 'u', to: 'cs', text: 'Chat servers: mesaj gönderme ve alma (kalıcı WebSocket).' },
        { from: 'u', to: 'ps', text: 'Presence servers: çevrimiçi / çevrimdışı durumunu yönetir.' },
        { from: 'u', to: 'lb', text: 'Giriş, kayıt, profil gibi diğer her şey HTTP ile…' },
        { from: 'lb', to: 'api', text: '…API sunucularında.' },
        { from: 'api', to: 'ns', text: 'Notification servers push bildirimlerini gönderir.' },
        { from: 'cs', to: 'kv', text: 'KV store sohbet geçmişini saklar: çevrimdışı kullanıcı dönünce eski mesajlarını görür.' }] }],
    },

    'chat-storage-patterns': {
      nodes: [{ id: 'app', kind: 'server', x: 130, y: 260, label: 'Uygulama' }, { id: 'rdb', kind: 'db', x: 500, y: 110, label: 'İlişkisel DB', sub: 'profil, ayar, arkadaş' },
        { id: 'rep', kind: 'db', x: 840, y: 110, label: 'Replika + shard' }, { id: 'kv', kind: 'kv', x: 500, y: 410, label: 'KV store', sub: 'sohbet geçmişi' }],
      edges: [['app', 'rdb'], ['rdb', 'rep'], ['app', 'kv', 'oku ≈ yaz']],
      flows: [{ name: 'İki tür veri', steps: [
        { from: 'app', to: 'rdb', text: 'Genel veri (profil, ayarlar, arkadaş listesi): sağlam ve güvenilir ilişkisel veritabanı.' },
        { from: 'rdb', to: 'rep', text: 'Erişilebilirlik ve ölçek için replikasyon ve sharding.' },
        { from: 'app', to: 'kv', text: 'Sohbet geçmişi: devasa hacim, çoğunlukla son mesajlar okunur ama arama ve mention için rastgele erişim de lazım. 1-1 sohbette okuma:yazma ≈ 1:1.' }] }],
    },

    'message-id-generation': {
      nodes: [{ id: 'cs', kind: 'ws', x: 130, y: 260, label: 'Chat server' }, { id: 'g', kind: 'hash', x: 500, y: 100, label: 'Global 64-bit', sub: 'Snowflake (Sv. 7)' },
        { id: 'l', kind: 'clock', x: 500, y: 420, label: 'Local sequence', sub: 'kanal başına sayaç' }, { id: 'kv', kind: 'kv', x: 850, y: 260, label: 'KV store' }],
      edges: [{ from: 'cs', to: 'g', dashed: true }, ['cs', 'l'], ['g', 'kv'], ['l', 'kv']],
      flows: [
        { name: 'Local sequence', color: GREEN, steps: [
          { from: 'cs', to: 'l', text: 'Kanal “Ada-Bora” için sayaç: 41 → 42.' },
          { from: 'l', to: 'kv', text: 'ID sadece kanal içinde eşsiz; ama sıra yalnızca kanal içinde önemli olduğundan bu yeterli. Kurması daha kolay.' }] },
        { name: 'Global Snowflake', steps: [
          { from: 'cs', to: 'g', text: 'Tüm sistemde eşsiz, zamana göre sıralanabilir 64-bit ID (Seviye 7’deki üreteç).' },
          { from: 'g', to: 'kv', text: 'İki şart da sağlanır ama ayrı bir dağıtık servis gerekir. auto_increment ise NoSQL’de genelde yok.' }] }],
    },

    'service-discovery': {
      nodes: SD_NODES, edges: SD_EDGES,
      flows: [{ name: 'En iyi sunucuyu seç', steps: [
        { from: 'a', to: 'lb', text: '1) Ada uygulamaya giriş yapmaya çalışır.' },
        { from: 'lb', to: 'api', text: '2) Load balancer giriş isteğini API sunucularına iletir.' },
        { from: 'api', to: 'zk', text: '3) Kimlik doğrulandıktan sonra service discovery devreye girer.' },
        { from: 'zk', to: 'c2', text: 'Kayıtlı sunucular arasından konum ve kapasiteye göre en uygunu: Chat server 2.' },
        { from: 'zk', to: 'a', text: 'Sunucu bilgisi Ada’ya döner.' },
        { from: 'a', to: 'c2', text: '4) Ada, Chat server 2’ye WebSocket ile bağlanır.' }] }],
    },

    'one-on-one-flow': {
      nodes: ONE_NODES, edges: ONE_EDGES,
      flows: [
        { name: 'Bora çevrimiçi', color: GREEN, steps: [
          { from: 'a', to: 'c1', text: '1) Ada mesajı bağlı olduğu Chat server 1’e yollar.' },
          { from: 'c1', to: 'id', text: '2) Sunucu ID generator’dan bir message_id alır (sıra bundan belli olur).' },
          { from: 'c1', to: 'q', text: '3) Mesaj message sync queue’ya konur.' },
          { from: 'q', to: 'kv', text: '4) Mesaj KV store’a kalıcı yazılır.' },
          { from: 'q', to: 'c2', text: '5a) Bora çevrimiçi: mesaj onun bağlı olduğu Chat server 2’ye iletilir.' },
          { from: 'c2', to: 'b', text: '6) Kalıcı WebSocket üzerinden Bora’ya teslim.' }] },
        { name: 'Bora çevrimdışı', color: GOLD, steps: [
          { from: 'a', to: 'c1', text: 'Ada yazar; adımlar 1-4 aynı.' },
          { from: 'q', to: 'kv', text: 'Mesaj yine KV store’a yazılır: Bora dönünce oradan alacak.' },
          { from: 'q', to: 'pn', text: '5b) Bora çevrimdışı: PN sunucuları devreye girer…' },
          { from: 'pn', to: 'b', text: '…ve Bora’nın telefonuna push bildirimi gider.' }] }],
    },

    'multi-device-sync': {
      nodes: [M('ph', 110, 110, 'Ada · telefon', 'cur_max = 653'), { id: 'lp', kind: 'browser', x: 110, y: 410, label: 'Ada · laptop', sub: 'cur_max = 842' },
        { id: 'c1', kind: 'ws', x: 450, y: 260, label: 'Chat server 1', sub: 'iki ayrı oturum' }, { id: 'kv', kind: 'kv', x: 820, y: 260, label: 'KV store', sub: 'alıcı = Ada' }],
      edges: [['ph', 'c1', 'ws'], ['lp', 'c1', 'ws'], ['c1', 'kv']],
      flows: [{ name: 'Her cihaz kendi ayracıyla', steps: [
        { from: 'ph', to: 'c1', text: 'Telefon: “alıcısı ben olan ve ID’si 653’ten büyük mesajları ver.”' },
        { from: 'c1', to: 'kv', text: 'KV store iki koşulu birlikte uygular: recipient = Ada VE message_id > 653.' },
        { from: 'c1', to: 'ph', text: 'Telefon eksiklerini alır, cur_max’ı en büyük ID’ye günceller.' },
        { from: 'lp', to: 'c1', text: 'Laptop aynı şeyi 842 ile sorar; sadece 842’den yenileri gelir. İki cihaz birbirinden bağımsız eşitlenir.' }] }],
    },

    'small-group-flow': {
      nodes: [M('a', 90, 260, 'Ada', 'gruba yazar'), { id: 'c1', kind: 'ws', x: 300, y: 260, label: 'Chat server 1' },
        { id: 'qb', kind: 'queue', x: 560, y: 110, label: 'Bora’nın inbox’u' }, { id: 'qc', kind: 'queue', x: 560, y: 410, label: 'Cem’in inbox’u' }, M('b', 840, 110, 'Bora'), M('c', 840, 410, 'Cem')],
      edges: [['a', 'c1'], ['c1', 'qb', 'kopya 1'], ['c1', 'qc', 'kopya 2'], ['b', 'qb', 'kontrol'], ['c', 'qc', 'kontrol']],
      flows: [{ name: 'Inbox modeli', steps: [
        { from: 'a', to: 'c1', text: 'Ada 3 kişilik gruba (Ada, Bora, Cem) yazar.' },
        { from: 'c1', to: 'qb', text: 'Mesaj Bora’nın message sync queue’suna (inbox) kopyalanır…' },
        { from: 'c1', to: 'qc', text: '…ve Cem’inkine. Üye sayısı − 1 kopya.' },
        { from: 'b', to: 'qb', text: 'Her istemci yalnızca kendi inbox’una bakar: eşitleme çok basit.' },
        { from: 'c', to: 'qc', text: 'Küçük grupta kopya maliyeti düşük. Ama 100 bin üyede her mesajı 100 bin kez kopyalamak kabul edilemez.' }] }],
    },

    'presence-login-logout': {
      nodes: PR_NODES, edges: PR_EDGES,
      flows: [
        { name: 'Giriş', color: GREEN, steps: [
          { from: 'a', to: 'ps', text: 'Giriş ve service discovery’den sonra gerçek zamanlı servisle WebSocket kurulur.' },
          { from: 'ps', to: 'kv', text: 'KV store’a {status: online, last_active_at: şimdi} yazılır; gösterge yeşile döner.' }] },
        { name: 'Çıkış', color: GOLD, steps: [
          { from: 'a', to: 'api', text: 'Ada çıkış yapar: istek API sunucularına gider.' },
          { from: 'api', to: 'ps', text: 'API sunucuları presence sunucularına haber verir.' },
          { from: 'ps', to: 'kv', text: 'KV store’da durum offline olur; gösterge gri.' }] }],
    },

    heartbeat: {
      nodes: HB_NODES, edges: HB_EDGES,
      flows: [
        { name: 'Kısa tünel', color: GREEN, steps: [
          { from: 'a', to: 'ps', text: 'Nabız (5. sn)…' }, { from: 'a', to: 'ps', text: 'Nabız (10. sn)… Sonra Ada tünele girdi, bağlantı koptu.' },
          { from: 'ps', to: 'ck', text: 'Presence hemen offline demez; son nabızdan beri geçen süreyi x ile karşılaştırır.' },
          { from: 'a', to: 'ps', text: '18. saniyede yeniden bağlandı, nabız geldi: 8 sn < 30 sn. Gösterge hiç değişmedi.' }] },
        { name: 'Gerçek kopma', color: RED, steps: [
          { from: 'a', to: 'ps', text: 'Son nabız. Ada’nın interneti tamamen gitti.' },
          { from: 'ps', to: 'ck', text: 'x = 30 saniye boyunca yeni nabız yok…' },
          { from: 'ps', to: 'kv', text: '…durum offline yapılır. (30 keyfi bir örnek değer.)' }] }],
    },

    'presence-fanout': {
      nodes: PF_NODES, edges: PF_EDGES,
      flows: [{ name: 'Pub/sub ile yayma', steps: [
        { from: 'a', to: 'ps', text: 'Ada çevrimdışı oldu.' },
        { from: 'ps', to: 'ch1', text: 'Olay, Ada’nın her arkadaş çifti kanalına yayınlanır: Ada-Bora…' },
        { from: 'ps', to: 'ch2', text: '…Ada-Cem…' },
        { from: 'ps', to: 'ch3', text: '…Ada-Defne. 3 arkadaş = 3 olay.' },
        { from: 'ch1', to: 'b', text: 'Her arkadaş kendi kanalına abone; güncellemeyi WebSocket ile alır.' },
        { from: 'ch3', to: 'd', text: '100 bin üyeli grupta her değişiklik 100 bin olay demek: orada durum yalnızca gruba girişte ya da elle yenilemede çekilir.' }] }],
    },

    'chat-wrapup': {
      nodes: CR_NODES, edges: CR_EDGES,
      flows: [{ name: 'Sunucu çöktü', color: RED, steps: [
        { from: 'u1', to: 'c1', text: 'Chat server 1 düştü; üzerindeki yüz binlerce kalıcı bağlantı koptu.' },
        { from: 'u1', to: 'zk', text: 'İstemciler service discovery’ye (Zookeeper) yeniden başvurur.' },
        { from: 'zk', to: 'c2', text: 'Sağlıklı bir sunucu önerilir.' },
        { from: 'u1', to: 'c2', text: 'Yeni WebSocket kurulur; ack almamış mesajlar retry ve kuyruklama ile yeniden gönderilir.' }] }],
    },

    'flow:0': {
      nodes: SD_NODES, edges: SD_EDGES,
      flows: [{ name: 'Giriş ve sunucu atama', steps: [
        { from: 'a', to: 'lb', text: 'Ada giriş isteği yollar.' },
        { from: 'lb', to: 'api', text: 'Load balancer isteği API sunucularına iletir.' },
        { from: 'api', to: 'zk', text: 'Kimlik doğrulanır; service discovery konum ve kapasiteye bakar.' },
        { from: 'zk', to: 'a', text: 'En iyi sunucu: Chat server 2. Bilgisi Ada’ya döner.' },
        { from: 'a', to: 'c2', text: 'Ada, Chat server 2’ye WebSocket ile bağlanır.' },
        { from: 'a', to: 'kv', text: 'Presence: {status: online, last_active_at} KV store’a yazılır.' }] }],
    },
    'flow:1': {
      nodes: ONE_NODES, edges: ONE_EDGES,
      flows: [{ name: 'Ada → Bora', steps: [
        { from: 'a', to: 'c1', text: 'Ada mesajı WebSocket ile Chat server 1’e gönderir.' },
        { from: 'c1', to: 'id', text: 'Sunucu bir message_id alır.' },
        { from: 'c1', to: 'q', text: 'Mesaj message sync queue’ya konur.' },
        { from: 'q', to: 'kv', text: 'KV store’a kalıcı yazılır.' },
        { from: 'q', to: 'c2', text: '5a: Bora çevrimiçiyse Chat server 2’ye iletilir.' },
        { from: 'q', to: 'pn', text: '5b: çevrimdışıysa PN sunucuları push gönderir.' },
        { from: 'c2', to: 'b', text: 'Chat server 2 mesajı kalıcı WebSocket ile Bora’ya teslim eder.' }] }],
    },
    'flow:2': {
      nodes: [M('ph', 110, 110, 'Ada · telefon', 'cur_max = 653'), { id: 'lp', kind: 'browser', x: 110, y: 410, label: 'Ada · laptop', sub: 'cur_max = 842' },
        { id: 'c1', kind: 'ws', x: 450, y: 260, label: 'Chat server 1' }, { id: 'kv', kind: 'kv', x: 820, y: 260, label: 'KV store' }],
      edges: [['ph', 'c1', 'ws'], ['lp', 'c1', 'ws'], ['c1', 'kv']],
      flows: [{ name: 'Çoklu cihaz eşitleme', steps: [
        { from: 'ph', to: 'c1', text: 'Telefon ve laptop ayrı WebSocket oturumlarıyla aynı sunucuya bağlı.' },
        { from: 'lp', to: 'c1', text: 'Her cihaz kendi cur_max_message_id’sini tutar (653 ve 842).' },
        { from: 'c1', to: 'kv', text: 'Cihaz, alıcısı Ada olan ve ID’si kendi ayracından büyük mesajları çeker.' },
        { from: 'c1', to: 'ph', text: 'Yeni mesajlar gösterilir; cur_max en büyük alınan ID’ye güncellenir.' }] }],
    },
    'flow:3': {
      nodes: [M('a', 90, 100, 'Ada', 'gönderen'), { id: 'c1', kind: 'ws', x: 290, y: 100, label: 'Chat server 1' }, M('b2', 90, 420, 'Bora', 'gönderen'), { id: 'c2', kind: 'ws', x: 290, y: 420, label: 'Chat server 2' },
        { id: 'qb', kind: 'queue', x: 560, y: 100, label: 'Bora’nın inbox’u' }, { id: 'qc', kind: 'queue', x: 560, y: 330, label: 'Cem’in inbox’u' }, M('b', 840, 100, 'Bora', 'alıcı'), M('c', 840, 330, 'Cem', 'alıcı')],
      edges: [['a', 'c1'], ['c1', 'qb'], ['c1', 'qc'], ['b2', 'c2'], ['c2', 'qc'], ['b', 'qb'], ['c', 'qc']],
      flows: [{ name: 'Gönderen ve alıcı tarafı', steps: [
        { from: 'a', to: 'c1', text: 'Ada grup mesajını Chat server 1’e gönderir.' },
        { from: 'c1', to: 'qb', text: 'Kopya Bora’nın inbox’una…' },
        { from: 'c1', to: 'qc', text: '…ve Cem’in inbox’una.' },
        { from: 'b', to: 'qb', text: 'Bora ve Cem yalnızca kendi inbox’larını kontrol eder.' },
        { from: 'b2', to: 'c2', text: 'Alıcı tarafı: Bora da (Chat server 2 üzerinden) gruba yazar…' },
        { from: 'c2', to: 'qc', text: '…Cem’in tek inbox’u farklı göndericilerden gelen mesajları birlikte toplar.' },
        { from: 'c', to: 'qc', text: 'Cem hepsini tek yerden okur.' }] }],
    },
    'flow:4': {
      nodes: PR_NODES, edges: PR_EDGES,
      flows: [{ name: 'Çıkış (logout)', color: GOLD, steps: [
        { from: 'a', to: 'api', text: 'Ada logout isteğini API sunucularına yollar.' },
        { from: 'api', to: 'ps', text: 'API sunucuları isteği presence sunucularına iletir.' },
        { from: 'ps', to: 'kv', text: 'KV store’da durum {status: offline} olur.' },
        { from: 'ps', to: 'a', text: 'Çevrimiçi göstergesi Ada’yı artık çevrimdışı gösterir.' }] }],
    },
    'flow:5': {
      nodes: HB_NODES, edges: HB_EDGES,
      flows: [{ name: 'Heartbeat ile kopma tespiti', steps: [
        { from: 'a', to: 'ps', text: 'Çevrimiçi istemci her 5 saniyede bir nabız yollar.' },
        { from: 'ps', to: 'kv', text: 'Her nabızda son görülme zamanı güncellenir; durum online kalır.' },
        { from: 'a', to: 'a', text: 'Bağlantı koptu: nabızlar durdu.' },
        { from: 'ps', to: 'ck', text: 'x = 30 sn içinde nabız gelmezse offline; gelirse hiçbir şey değişmez.' },
        { from: 'ps', to: 'kv', text: 'Süre doldu: durum offline yazılır.' }] }],
    },
    'flow:6': {
      nodes: PF_NODES, edges: PF_EDGES,
      flows: [{ name: 'Durum yayma', steps: [
        { from: 'a', to: 'ps', text: 'Ada’nın durumu değişti.' },
        { from: 'ps', to: 'ch1', text: 'Olay Ada-Bora kanalına…' },
        { from: 'ps', to: 'ch2', text: '…Ada-Cem kanalına…' },
        { from: 'ps', to: 'ch3', text: '…Ada-Defne kanalına yayınlanır.' },
        { from: 'ch2', to: 'c', text: 'Abone arkadaşlar güncellemeyi WebSocket ile alır.' },
        { from: 'ps', to: 'ps', text: 'Büyük gruplarda bunun yerine durum yalnızca gruba girişte ya da elle yenilemede çekilir.' }] }],
    },
    'flow:7': {
      nodes: CR_NODES, edges: CR_EDGES,
      flows: [{ name: 'Hata yönetimi', color: RED, steps: [
        { from: 'u1', to: 'c1', text: 'Chat server 1 çevrimdışı oldu; kalıcı bağlantılar koptu.' },
        { from: 'u1', to: 'zk', text: 'İstemciler service discovery’ye başvurur.' },
        { from: 'zk', to: 'c2', text: 'Zookeeper sağlıklı bir sunucu önerir.' },
        { from: 'u1', to: 'c2', text: 'Yeni WebSocket kurulur; teslim edilemeyen mesajlar retry ve kuyruklamayla yeniden gönderilir.' }] }],
    },
  },

  interactions: [
    { id: 'c12-scope', after: 'chat-scope', type: 'match', title: 'Kapsamı netleştir', q: 'Adayın sorusunu bu bölümdeki mülakatçı cevabıyla eşleştir.',
      pairs: [['Birebir mi, grup mu?', 'İkisi de'], ['Ölçek?', '50 milyon DAU'], ['Grup üye sınırı?', 'En fazla 100 kişi'], ['Mesaj boyutu sınırı?', '100.000 karakterden kısa'], ['Geçmiş ne kadar saklanacak?', 'Sonsuza kadar'], ['Ek dosya?', 'Hayır, sadece metin']],
      explain: 'Bu cevaplar tasarımı belirler: 100 kişilik grup sınırı her üyeye kopya bırakan inbox modelini makul kılar; sonsuza kadar saklanan devasa geçmiş de depolamada KV store seçimine götürür.' },
    { id: 'c12-trap', after: 'chat-scope', type: 'choice', title: 'Tuzak', q: 'Mülakatçı “bir sohbet uygulaması tasarla” dedi. İlk iş ne olmalı?',
      options: ['Hemen WebSocket sunucularını çizmek', 'Birebir mi grup mu (ya da ikisi) odaklı bir uygulama istendiğini netleştirmek', 'Uçtan uca şifrelemeyi detaylandırmak', 'Veritabanı markası seçmek'], answer: 1,
      explain: 'Birebir sohbet, ofis içi grup sohbeti ve büyük gruplu, düşük gecikmeli sesli oyun sohbeti çok farklı sistemlerdir. Yanlış olanı tasarlamak en pahalı hatadır.' },
    { id: 'c12-role', after: 'chat-service-role', type: 'choice', title: 'Senaryo', q: 'Ada, şu an çevrimdışı olan Bora’ya yazdı. Chat servisinin görevi ne?',
      options: ['Mesajı reddetmek', 'Mesajı sunucuda tutmak ve Bora çevrimiçi olunca teslim etmek', 'Ada’nın cihazından Bora’nın cihazına doğrudan bağlantı açmak', 'Mesajı Ada’ya geri göndermek'], answer: 1,
      explain: 'Servisin üç görevi: mesajı almak, doğru alıcıya iletmek, alıcı yoksa saklayıp sonra teslim etmek. İstemciler birbirine doğrudan bağlanmaz.' },
    { id: 'c12-ka', after: 'http-sender-keepalive', type: 'choice', title: 'Hızlı kontrol', q: 'Gönderen tarafta HTTP keep-alive ne kazandırır?',
      options: ['Sunucunun alıcıya mesaj itmesini sağlar', 'Kalıcı bağlantı sayesinde her mesajda yeni TCP handshake yapılmaz', 'Mesajları şifreler', 'Mesaj sırasını garanti eder'], answer: 1,
      explain: 'keep-alive bağlantıyı açık tutar; gönderen tarafı için HTTP gayet uygundur. Asıl zorluk alıcı tarafında, çünkü HTTP’yi istemci başlatır.' },
    { id: 'c12-poll', after: 'polling', type: 'choice', title: 'Hesap', q: 'Bir kullanıcıya ortalama 60 saniyede bir mesaj geliyor ve istemci her 2 saniyede bir yokluyor. Yaklaşık kaç yoklamanın biri dolu döner?',
      options: ['Her yoklama dolu döner', 'Yaklaşık 30 yoklamada 1', 'Yaklaşık 2 yoklamada 1', 'Hiçbiri'], answer: 1,
      explain: '60 / 2 = 30 yoklamada ancak 1 mesaj var; geri kalan 29 cevap “hayır”. Polling’in israfı tam olarak bu.' },
    { id: 'c12-lp', after: 'long-polling', type: 'choice', title: 'Senaryo', q: 'Long polling kullanan, durumsuz sunucular round robin LB arkasında. Gönderenin mesajı Sunucu 2’ye düştü; alıcının bekleyen isteği Sunucu 1’de. Ne olur?',
      options: ['Mesaj anında teslim edilir', 'Sunucu 2’nin alıcıyla açık isteği yok; mesaj takılır, Sunucu 1 timeout’a kadar boş bekler', 'LB mesajı otomatik Sunucu 1’e taşır', 'Alıcı WebSocket’e geçer'], answer: 1,
      explain: 'Long polling’in zaafları: farklı sunuculara düşme, kopan istemciyi anlayamama ve az konuşan kullanıcıda bile timeout sonrası sürekli yeniden bağlanma.' },
    { id: 'c12-proto', after: 'websocket', type: 'buckets', title: 'Üç teknik', q: 'Her özelliği doğru tekniğe yerleştir.', buckets: ['Polling', 'Long polling', 'WebSocket'],
      items: [{ text: 'İstemci periyodik sorar, cevap çoğunlukla boş', bucket: 0 }, { text: 'Sunucu kaynakları çoğunlukla “hayır” demeye gider', bucket: 0 },
        { text: 'Mesaj gelene ya da timeout’a kadar bağlantı açık kalır', bucket: 1 }, { text: 'Round robin’de gönderen ve alıcı farklı sunuculara düşebilir', bucket: 1 }, { text: 'Sunucu istemcinin koptuğunu iyi anlayamaz', bucket: 1 },
        { text: 'HTTP handshake ile upgrade edilir', bucket: 2 }, { text: 'Çift yönlü ve kalıcı', bucket: 2 }, { text: '80/443 portlarıyla güvenlik duvarından genelde geçer', bucket: 2 }],
      explain: 'WebSocket hem gönderme hem alma için kullanılabildiğinden tasarımı sadeleştirir; bu yüzden ana protokol seçildi.' },
    { id: 'c12-cat', after: 'stateful-chat-service', type: 'buckets', title: 'Üç kategori', q: 'Bileşenleri kategorilerine ayır.', buckets: ['Stateless servisler', 'Stateful servis', 'Üçüncü taraf entegrasyonu'],
      items: [{ text: 'Giriş / kayıt', bucket: 0 }, { text: 'Kullanıcı profili', bucket: 0 }, { text: 'Service discovery', bucket: 0 }, { text: 'Grup yönetimi', bucket: 0 },
        { text: 'Chat servisi (kalıcı bağlantılar)', bucket: 1 }, { text: 'Push bildirimi', bucket: 2 }],
      explain: 'Tek stateful servis chat servisidir, çünkü her istemci bir sunucuyla kalıcı bağlantı tutar. Push bildirimi en önemli dış entegrasyondur.' },
    { id: 'c12-pn', after: 'push-notification-integration', type: 'choice', title: 'Hızlı kontrol', q: 'Uygulama tamamen kapalıyken kullanıcıya yeni mesajı nasıl haber veririz?',
      options: ['WebSocket ile', 'Long polling ile', 'Push bildirimi (üçüncü taraf entegrasyonu) ile', 'Haber veremeyiz'], answer: 2,
      explain: 'Uygulama çalışmıyorken açık bir bağlantı yoktur; push bildirimi bu durum için vardır.' },
    { id: 'c12-mem', after: 'single-server-scalability', type: 'custom', title: 'Bellek hesabı', q: 'Kaydırıcılarla oyna, sonra soruyu cevapla: 1 milyon eşzamanlı kullanıcı, bağlantı başına ~10K bellek. Toplam?',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label><span>Eşzamanlı bağlantı: <b id="c12m-uv">1.000.000</b></span><input id="c12m-u" type="range" min="0" max="4" step="1" value="2"></label><label><span>Bağlantı başına bellek: <b id="c12m-kv">10</b> KB</span><input id="c12m-k" type="range" min="5" max="50" step="5" value="10"></label></div>
          <div class="simhud"><div class="stat"><small>Toplam bellek</small><b id="c12m-t">—</b></div></div>
          <div class="opts" id="c12m-o" style="display:grid;gap:8px"></div>`;
        const U = [10000, 100000, 1000000, 5000000, 10000000];
        const $ = s => el.querySelector(s);
        const draw = () => { const u = U[+$('#c12m-u').value], k = +$('#c12m-k').value; $('#c12m-uv').textContent = u.toLocaleString('tr-TR'); $('#c12m-kv').textContent = k; const gb = u * k / 1e6; $('#c12m-t').textContent = (gb >= 1 ? gb.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' GB' : Math.round(gb * 1000) + ' MB'); };
        $('#c12m-u').oninput = draw; $('#c12m-k').oninput = draw; draw();
        [['~1 GB', 0], ['~10 GB', 1], ['~100 GB', 0], ['~1 TB', 0]].forEach(([t, ok]) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = t;
          b.onclick = () => { if (ok) { b.classList.add('right'); api.solved('1.000.000 × 10 KB ≈ 10 GB: teoride tek sunucuya sığar. Ama tek sunucu tek arıza noktasıdır; mülakatta bunu yalnızca başlangıç noktası olarak sun.'); } else { b.classList.add('wrong'); api.fail('Kaydırıcıları 1.000.000 ve 10 KB’ye getirip toplamı oku.'); } }; $('#c12m-o').append(b); });
      } },
    { id: 'c12-hl', after: 'high-level-components', type: 'match', title: 'Kim ne yapar?', q: 'Bileşeni görevine bağla.',
      pairs: [['Chat servers', 'Mesaj gönderme ve alma'], ['Presence servers', 'Çevrimiçi / çevrimdışı durumu'], ['API servers', 'Giriş, kayıt, profil değişikliği'], ['Notification servers', 'Push bildirimleri'], ['KV store', 'Sohbet geçmişini saklamak']],
      explain: 'Gerçek zamanlı kısım WebSocket ile, geri kalan her şey HTTP ile çalışır.' },
    { id: 'c12-store', after: 'chat-storage-patterns', type: 'buckets', title: 'Hangi depo?', q: 'Her veriyi bölümün önerdiği depolama türüne yerleştir.', buckets: ['İlişkisel DB (+ replikasyon, sharding)', 'Key-value store'],
      items: [{ text: 'Kullanıcı profili', bucket: 0 }, { text: 'Kullanıcı ayarları', bucket: 0 }, { text: 'Arkadaş listesi', bucket: 0 }, { text: 'Sohbet geçmişi (mesajlar)', bucket: 1 }],
      explain: 'Genel veriler güvenilir ilişkisel veritabanlarında; devasa hacimli, okuma≈yazma desenli sohbet geçmişi KV store’da.' },
    { id: 'c12-kv', after: 'kv-store-choice', type: 'choice', title: 'Gerekçe', q: 'Aşağıdakilerden hangisi bölümün KV store önerisinin gerekçelerinden biri DEĞİLDİR?',
      options: ['Kolay yatay ölçekleme', 'Çok düşük erişim gecikmesi', 'İlişkisel DB’de indeks büyüyünce rastgele erişim pahalılaşır (long tail)', 'KV store’ların karmaşık JOIN sorgularında daha güçlü olması'], answer: 3,
      explain: 'Gerekçeler: yatay ölçekleme, düşük gecikme, ilişkisel DB’nin uzun kuyrukta zorlanması ve sahada kanıtlanmış olması. JOIN gücü bunlardan biri değil.' },
    { id: 'c12-cat2', after: 'message-table-1on1', type: 'choice', title: 'Neden?', q: 'Birebir mesaj tablosunda sırayı neden created_at değil message_id belirler?',
      options: ['created_at çok yer kaplar', 'İki mesaj aynı anda oluşturulabilir; zaman damgası sırayı kesin belirleyemez', 'created_at sadece gruplarda vardır', 'KV store’lar tarih saklayamaz'], answer: 1,
      explain: 'Aynı milisaniyede iki mesaj gelebilir. Sıralamayı eşsiz ve zamanla artan message_id üstlenir.' },
    { id: 'c12-tbl', after: 'group-message-table', type: 'custom', title: 'Anahtarları işaretle', q: 'Her alan için “PK parçası” ve (grup tablosunda) “partition key” anahtarlarını doğru ayarla.',
      mount(el, api) {
        const T = [
          { name: 'message (birebir)', part: false, rows: [['message_id', 1, 0], ['message_from', 0, 0], ['message_to', 0, 0], ['content', 0, 0], ['created_at', 0, 0]] },
          { name: 'group_message', part: true, rows: [['channel_id', 1, 1], ['message_id', 1, 0], ['user_id', 0, 0], ['content', 0, 0], ['created_at', 0, 0]] },
        ];
        const st = T.map(t => t.rows.map(() => [false, false]));
        const wrap = document.createElement('div'); wrap.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px';
        T.forEach((t, ti) => {
          const box = document.createElement('div'); box.style.cssText = 'background:#041c20;border-radius:12px;padding:10px';
          const h = document.createElement('b'); h.textContent = t.name; h.style.color = '#ffd166'; box.append(h);
          t.rows.forEach((r, ri) => {
            const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:6px;align-items:center;margin-top:6px;flex-wrap:wrap';
            const n = document.createElement('code'); n.textContent = r[0]; n.style.flex = '1 1 110px'; row.append(n);
            const mk = (k, lbl) => { const b = document.createElement('button'); b.textContent = lbl; b.style.cssText = 'min-height:40px;padding:.2em .7em;font-size:14px'; b.setAttribute('aria-pressed', 'false');
              b.onclick = () => { st[ti][ri][k] = !st[ti][ri][k]; b.setAttribute('aria-pressed', String(st[ti][ri][k])); b.style.background = st[ti][ri][k] ? '#ff6b4a' : ''; b.style.color = st[ti][ri][k] ? '#2b0b03' : ''; }; return b; };
            row.append(mk(0, 'PK'));
            if (t.part) row.append(mk(1, 'Partition'));
            box.append(row);
          });
          wrap.append(box);
        });
        const chk = document.createElement('button'); chk.className = 'primary'; chk.textContent = 'Kontrol et'; chk.style.marginTop = '10px';
        chk.onclick = () => {
          let bad = 0; T.forEach((t, ti) => t.rows.forEach((r, ri) => { if (st[ti][ri][0] !== !!r[1]) bad++; if (t.part && st[ti][ri][1] !== !!r[2]) bad++; }));
          if (!bad) api.solved('Birebir tabloda birincil anahtar message_id. Grup tablosunda birleşik anahtar (channel_id, message_id); channel_id partition key, çünkü grup sorgularının hepsi tek bir kanal içinde çalışır.');
          else api.fail(`${bad} ayar yanlış. İpucu: grup sorguları hep bir kanal içinde çalışır; sırayı ise message_id belirler.`);
        };
        el.append(wrap, chk);
      } },
    { id: 'c12-id', after: 'message-id-generation', type: 'match', title: 'ID seçenekleri', q: 'Her yaklaşımı doğru değerlendirmeyle eşleştir.',
      pairs: [['auto_increment', 'NoSQL veritabanlarında genelde yok'], ['Global 64-bit (Snowflake)', 'Sistem genelinde eşsiz ve sıralı; ayrı bir üreteç gerekir'], ['Local sequence', 'Yalnızca kanal içinde eşsiz; yeterli ve kurması daha kolay'], ['created_at zaman damgası', 'Aynı anda iki mesajda sırayı belirleyemez']],
      explain: 'message_id’nin iki şartı var: eşsiz olmak ve zamana göre sıralanabilmek. Sıra sadece kanal içinde önemli olduğundan local sequence yeterli.' },
    { id: 'c12-sd', after: 'service-discovery', type: 'order', title: 'Giriş sırası', q: 'Service discovery ile girişin adımlarını sırala.',
      items: ['Ada uygulamaya giriş yapmaya çalışır', 'Load balancer giriş isteğini API sunucularına gönderir', 'Backend kimliği doğrular; service discovery en uygun chat sunucusunu seçer', 'Sunucu bilgisi Ada’ya döner', 'Ada o chat sunucusuna WebSocket ile bağlanır'],
      explain: 'Zookeeper tüm chat sunucularını kayıtlı tutar ve konum, kapasite gibi kriterlere göre seçim yapar.' },
    { id: 'c12-1on1', after: 'one-on-one-flow', type: 'order', title: 'Ada → Bora', q: 'Birebir mesaj akışını sırala.',
      items: ['Ada mesajı Chat server 1’e gönderir', 'Chat server 1, ID generator’dan message_id alır', 'Chat server 1 mesajı message sync queue’ya gönderir', 'Mesaj KV store’a yazılır', 'Bora çevrimiçiyse mesaj Chat server 2’ye iletilir (değilse PN sunucuları push gönderir)', 'Chat server 2 mesajı WebSocket ile Bora’ya teslim eder'],
      explain: 'ID önce alınır, mesaj teslimden önce kalıcı yazılır. Böylece Bora çevrimdışı olsa bile mesaj kaybolmaz.' },
    { id: 'c12-1on1b', after: 'one-on-one-flow', type: 'choice', title: 'Bonus', q: 'Bora çevrimdışıyken 5. adımda hangi bileşen devreye girer?',
      options: ['Presence servers', 'PN (push notification) servers', 'API servers', 'Service discovery'], answer: 1,
      explain: 'Çevrimdışı alıcıya push bildirimi gider; mesajın kendisi KV store’da onu bekler.' },
    { id: 'c12-sync', after: 'multi-device-sync', type: 'custom', title: 'Eşitleme hesabı', q: 'KV store’daki mesajlardan her cihazın çekeceklerini işaretle. Telefon: cur_max = 653, laptop: cur_max = 842. Cihazlar Ada’ya ait.',
      mount(el, api) {
        const ROWS = [[640, 'Ada'], [653, 'Ada'], [700, 'Ada'], [842, 'Ada'], [850, 'Ada'], [860, 'Bora'], [901, 'Ada']];
        const DEV = [['Telefon', 653], ['Laptop', 842]];
        const sel = DEV.map(() => new Set());
        let h = '<div style="overflow-x:auto"><table style="border-collapse:collapse;width:100%;max-width:520px"><thead><tr><th style="text-align:left;padding:4px 8px">message_id</th><th style="text-align:left;padding:4px 8px">alıcı</th>' + DEV.map(d => `<th style="padding:4px 8px">${d[0]}<br><small class="muted">cur_max ${d[1]}</small></th>`).join('') + '</tr></thead><tbody>';
        ROWS.forEach(([id, to], ri) => { h += `<tr style="border-top:1px solid #1f5a60"><td style="padding:4px 8px"><code>${id}</code></td><td style="padding:4px 8px">${to}</td>` + DEV.map((_, di) => `<td style="text-align:center"><label style="display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;cursor:pointer"><input type="checkbox" data-r="${ri}" data-d="${di}" aria-label="${DEV[di][0]} ${id}" style="width:24px;height:24px"></label></td>`).join('') + '</tr>'; });
        h += '</tbody></table></div><div class="navrow"><button class="primary" id="c12s-chk">Kontrol et</button></div>';
        el.innerHTML = h;
        el.querySelectorAll('input[type=checkbox]').forEach(cb => cb.onchange = () => { const s = sel[+cb.dataset.d], id = ROWS[+cb.dataset.r][0]; cb.checked ? s.add(id) : s.delete(id); });
        el.querySelector('#c12s-chk').onclick = () => {
          const want = DEV.map(([, cur]) => ROWS.filter(([id, to]) => to === 'Ada' && id > cur).map(r => r[0]));
          const ok = want.every((w, di) => w.length === sel[di].size && w.every(x => sel[di].has(x)));
          if (ok) api.solved('Telefon 700, 842, 850, 901’i; laptop 850 ve 901’i çeker. İkisinin de yeni cur_max’ı 901. 860 hiçbirine gelmez: alıcısı Bora.');
          else api.fail('İki koşulu birlikte kontrol et: alıcı ben miyim VE ID benim cur_max’ımdan büyük mü? (Eşit olan zaten bende.)');
        };
      } },
    { id: 'c12-grp', after: 'small-group-flow', type: 'choice', title: 'Senaryo', q: '8 kişilik bir gruba 1 mesaj gönderildi. Inbox modelinde kaç kopya oluşur ve bu model ne zaman sorun olur?',
      options: ['1 kopya; hiçbir zaman', '7 kopya (gönderen hariç her üyeye); grup çok büyüdüğünde kopya maliyeti kabul edilemez olur', '8 kopya; sadece gece', '64 kopya; küçük gruplarda'], answer: 1,
      explain: 'Her alıcının kendi inbox’una bir kopya: üye − 1. Küçük grupta ucuz ve senkronizasyonu basitleştirir; devasa gruplarda değil.' },
    { id: 'c12-pres', after: 'presence-login-logout', type: 'choice', title: 'Hızlı kontrol', q: 'Kullanıcı logout yaptığında durum nasıl offline olur?',
      options: ['Chat sunucusu kendi belleğinde işaretler', 'API sunucuları presence sunucularına iletir, presence da KV store’da status’u offline yapar', 'İstemci doğrudan KV store’a yazar', 'Load balancer günceller'], answer: 1,
      explain: 'Logout açık bir olaydır: API → presence → KV store. Login’de ise WebSocket kurulunca online ve last_active_at yazılır.' },
    { id: 'c12-hb', after: 'heartbeat', type: 'custom', title: 'Nabız zaman çizelgesi', q: 'Ada 0–15 sn bağlı (0, 5, 10, 15’te nabız), 15–23 sn tünelde, 23’te döner (23, 28, 33, 38’de nabız), 40’tan sonra tamamen kopar. Kural: son nabızdan beri geçen süre x’i AŞARSA offline. x’i değiştir, çizelgeyi izle ve iki soruyu cevapla.',
      mount(el, api) {
        const HB = [0, 5, 10, 15, 23, 28, 33, 38], END = 90;
        el.innerHTML = `<div class="sliders"><label><span>Eşik x: <b id="c12h-xv">30</b> sn</span><input id="c12h-x" type="range" min="5" max="60" step="1" value="30"></label>
          <label style="display:flex;gap:8px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="c12h-n" style="width:24px;height:24px;flex:none"> <span>Saf mod (heartbeat yok: kopunca offline, bağlanınca online)</span></label></div>
          <svg id="c12h-svg" viewBox="0 0 600 120" style="width:100%;max-width:720px;display:block" role="img" aria-label="Çevrimiçi durum zaman çizelgesi"></svg>
          <p class="muted" id="c12h-info"></p>
          <div class="sliders"><label><span>Titremeyi önleyen en küçük tam sayı x?</span><input id="c12h-a1" type="number" min="1" max="60" inputmode="numeric"></label>
          <label><span>x = 30 iken Ada kaçıncı saniyeden sonra offline görünür?</span><input id="c12h-a2" type="number" min="1" max="120" inputmode="numeric"></label></div>
          <div class="navrow"><button class="primary" id="c12h-chk">Kontrol et</button></div>`;
        const $ = s => el.querySelector(s);
        const status = (t, x, naive) => {
          if (naive) return (t < 15 || (t >= 23 && t < 40)) ? 1 : 0;
          const last = HB.filter(h => h <= t).pop(); return t - last > x ? 0 : 1;
        };
        const draw = () => {
          const x = +$('#c12h-x').value, naive = $('#c12h-n').checked; $('#c12h-xv').textContent = x;
          const sx = t => 20 + t / END * 560; let svg = '', prev = null, changes = 0, offAt = null;
          for (let t = 0; t < END; t += .25) { const s = status(t, x, naive); svg += `<rect x="${sx(t)}" y="40" width="${560 / END * .25 + .3}" height="26" fill="${s ? '#5ee6a8' : '#4a5e5c'}"/>`; if (prev !== null && s !== prev) { changes++; if (!s) offAt = t; } prev = s; }
          svg += `<rect x="${sx(15)}" y="30" width="${sx(23) - sx(15)}" height="6" fill="#ffd166"/><text x="${sx(19)}" y="24" fill="#ffd166" font-size="11" text-anchor="middle">tünel</text>`;
          svg += `<rect x="${sx(40)}" y="30" width="${sx(END) - sx(40)}" height="6" fill="#ff5d73"/><text x="${sx(55)}" y="24" fill="#ff5d73" font-size="11" text-anchor="middle">tamamen koptu</text>`;
          HB.forEach(h => { svg += `<path d="M${sx(h)} 72 l-4 8 h8 z" fill="#ff6b4a"/>`; });
          for (let t = 0; t <= END; t += 10) svg += `<text x="${sx(t)}" y="100" fill="#a9c4bf" font-size="11" text-anchor="middle">${t}</text>`;
          svg += `<text x="20" y="116" fill="#a9c4bf" font-size="11">saniye · ▲ nabız · yeşil = online</text>`;
          $('#c12h-svg').innerHTML = svg;
          const flick = naive ? 'Saf mod: tünel yüzünden 2 gereksiz değişim (15’te offline, 23’te online).' : changes > 1 ? `Titreme var! Tünelde ${x} sn eşik aşıldı; gösterge offline olup geri döndü.` : 'Tünel göstergeyi değiştirmedi.';
          $('#c12h-info').textContent = `${flick} Durum değişimi: ${changes}.` + (offAt != null ? ` Son offline geçişi: ${Math.floor(offAt)}. saniyeden hemen sonra.` : '');
        };
        $('#c12h-x').oninput = draw; $('#c12h-n').onchange = draw; draw();
        $('#c12h-chk').onclick = () => {
          const a1 = +$('#c12h-a1').value, a2 = +$('#c12h-a2').value;
          if (a1 === 8 && a2 === 68) api.solved('Tüneldeki boşluk 15 → 23 = 8 sn. x ≥ 8 olursa gösterge hiç titremez. x = 30 iken son nabız 38’de olduğu için 38 + 30 = 68. saniyeden sonra offline.');
          else api.fail(a1 !== 8 ? 'İlk soru: tünel boyunca nabızlar arasındaki en büyük boşluk kaç saniye? x bundan küçükse eşik aşılır.' : 'İkinci soru: son nabız kaçıncı saniyede? Ona x’i ekle.');
        };
      } },
    { id: 'c12-pf', after: 'presence-fanout', type: 'custom', title: 'Durum olayı hesabı', q: 'Üye sayısını seç; olay sayısını gör. 100.000 üyeli grubu ayakta tutacak modu bul.',
      mount(el, api) {
        const NS = [3, 100, 500, 5000, 100000];
        el.innerHTML = `<div class="sliders"><label><span>Arkadaş / grup üyesi N: <b id="c12p-nv">3</b></span><input id="c12p-n" type="range" min="0" max="4" step="1" value="0"></label>
          <label><span>Saatte durum değişikliği S: <b id="c12p-sv">1</b></span><input id="c12p-s" type="range" min="1" max="10" step="1" value="1"></label>
          <label style="display:flex;gap:8px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="c12p-l" style="width:24px;height:24px;flex:none"> <span>Lazy fetch: durumu yalnızca gruba girişte / elle yenilemede çek</span></label></div>
          <div class="simhud"><div class="stat"><small>Saatte yayılan olay</small><b id="c12p-e">3</b></div><div class="stat"><small>Kanal örneği</small><b id="c12p-c" style="font-size:15px">Ada-Bora…</b></div></div><p class="muted" id="c12p-m"></p>`;
        const $ = s => el.querySelector(s); let done = false;
        const draw = () => {
          const n = NS[+$('#c12p-n').value], s = +$('#c12p-s').value, lazy = $('#c12p-l').checked;
          $('#c12p-nv').textContent = n.toLocaleString('tr-TR'); $('#c12p-sv').textContent = s;
          const ev = lazy ? 0 : n * s; $('#c12p-e').textContent = ev.toLocaleString('tr-TR'); $('#c12p-e').parentElement.className = 'stat ' + (ev > 10000 ? 'bad' : 'good');
          $('#c12p-c').textContent = lazy ? 'abonelik yok' : n === 3 ? 'Ada-Bora, Ada-Cem, Ada-Defne' : `${n.toLocaleString('tr-TR')} çift kanal`;
          $('#c12p-m').textContent = lazy ? 'Lazy fetch: yayın yok. Yalnızca gruba giren ya da listeyi yenileyen kişi başına 1 sorgu.' : n >= 5000 ? `Her durum değişikliği ${n.toLocaleString('tr-TR')} olay üretiyor. Presence sunucuları boğulur.` : 'Küçük grupta pub/sub yayma gayet makul.';
          if (n === 100000 && lazy && !done) { done = true; api.solved('Pub/sub yayma küçük gruplarda harika ama 100.000 üyede her değişiklik 100.000 olay. Çözüm: durumu yalnızca gruba girişte ya da arkadaş listesi elle yenilendiğinde çekmek.'); }
        };
        ['#c12p-n', '#c12p-s'].forEach(s => $(s).oninput = draw); $('#c12p-l').onchange = draw; draw();
      } },
    { id: 'c12-wrap', after: 'chat-wrapup', type: 'match', title: 'Ek konular', q: 'Her ek tartışma konusunu ilgili fikirle eşleştir.',
      pairs: [['Medya desteği', 'Sıkıştırma, bulut depolama, küçük önizleme (thumbnail)'], ['Uçtan uca şifreleme', 'Mesajı yalnızca gönderen ve alıcı okuyabilir'], ['İstemci tarafı önbellek', 'İstemci ile sunucu arasındaki veri transferini azaltır'], ['Chat sunucusu çökmesi', 'Service discovery yeni sunucu verir'], ['Mesaj tekrar gönderimi', 'Retry ve kuyruklama']],
      explain: 'Vakit kalırsa bu başlıklar tasarımı derinleştirir; özellikle hata yönetimi her sistemde sorulur.' },
  ],
};
