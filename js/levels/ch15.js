// Seviye 15: Bulut depolama (Google Drive benzeri) — diyagramlar ve mini görevler. Metin içeriği data/ch15.json'dadır.
const N = (id, kind, x, y, label, sub) => ({ id, kind, x, y, label, sub });
const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166', BLUE = '#5aa9ff', VIOLET = '#b48cff';

// ---------- Yükleme akışı (Şekil 15-14 fikri) ----------
const UP_NODES = [N('c1', 'browser', 90, 260, 'Client 1'), N('api', 'api', 330, 100, 'API sunucuları'), N('db', 'db', 570, 100, 'Metadata DB'), N('ns', 'bell', 810, 100, 'Notification'),
  N('c2', 'mobile', 860, 330, 'Client 2'), N('bs', 'server', 330, 420, 'Block servers'), N('cs', 'storage', 600, 420, 'Cloud storage')];
const UP_EDGES = [['c1', 'api'], ['api', 'db'], ['api', 'ns'], ['ns', 'c2'], ['c1', 'bs'], ['bs', 'cs'], { from: 'cs', to: 'api', label: 'callback', dashed: true }];
const UP_META = { name: 'Metadata kolu', color: GOLD, steps: [
  { from: 'c1', to: 'api', text: '1. Client 1 yeni dosyanın metadata’sını eklemek için istek atar.' },
  { from: 'api', to: 'db', text: '2. Metadata DB’ye yazılır; dosyanın yükleme durumu “pending”.' },
  { from: 'api', to: 'ns', text: '3. Notification service’e “yeni dosya ekleniyor” haberi verilir.' },
  { from: 'ns', to: 'c2', text: '4. Client 2 “bu dosya yükleniyor” bildirimini alır.' }] };
const UP_CONTENT = { name: 'İçerik kolu (paralel)', color: GREEN, steps: [
  { from: 'c1', to: 'bs', text: '2.1 Aynı anda Client 1 dosyanın içeriğini block server’lara gönderir.' },
  { from: 'bs', to: 'cs', text: '2.2 Block server’lar böler, sıkıştırır, şifreler ve blokları cloud storage’a koyar.' },
  { from: 'cs', to: 'api', text: '2.3 Yükleme bitince cloud storage “upload completion callback” ile API sunucularını çağırır.' },
  { from: 'api', to: 'db', text: '2.4 Metadata DB’de durum “uploaded” olur.' },
  { from: 'api', to: 'ns', text: '2.5 Notification service’e durum değişikliği bildirilir.' },
  { from: 'ns', to: 'c2', text: '2.6 Client 2 “dosya tamamen yüklendi” haberini alır.' }] };

// ---------- İndirme akışı (Şekil 15-15 fikri) ----------
const DL_NODES = [N('ns', 'bell', 120, 90, 'Notification'), N('c2', 'mobile', 120, 330, 'Client 2'), N('api', 'api', 420, 130, 'API sunucuları'), N('db', 'db', 720, 130, 'Metadata DB'),
  N('bs', 'server', 420, 420, 'Block servers'), N('cs', 'storage', 720, 420, 'Cloud storage'), N('oq', 'queue', 900, 280, 'Offline kuyruk')];
const DL_EDGES = [['ns', 'c2'], ['c2', 'api'], ['api', 'db'], ['c2', 'bs'], ['bs', 'cs'], { from: 'ns', to: 'oq', dashed: true }];
const DL_ONLINE = { name: 'Çevrimiçi cihaz', steps: [
  { from: 'ns', to: 'c2', text: '1. Notification service: “Bir yerde bu dosya değişti.”' },
  { from: 'c2', to: 'api', text: '2. Client 2 önce değişikliğin metadata’sını ister.' },
  { from: 'api', to: 'db', text: '3. API sunucuları Metadata DB’den değişiklik bilgisini okur…' },
  { from: 'db', to: 'api', text: '4. …metadata API sunucularına döner.' },
  { from: 'api', to: 'c2', text: '5. Client 2 hangi blokların yeni olduğunu artık biliyor.' },
  { from: 'c2', to: 'bs', text: '6. Block server’lardan yalnızca bu blokları ister.' },
  { from: 'bs', to: 'cs', text: '7. Block server’lar blokları önce cloud storage’dan çeker…' },
  { from: 'cs', to: 'bs', text: '8. …bloklar block server’lara döner.' },
  { from: 'bs', to: 'c2', text: '9. Client 2 yeni blokları indirir ve dosyayı doğru sırayla yeniden kurar.' }] };
const DL_OFFLINE = { name: 'Cihaz çevrimdışıydı', color: GOLD, steps: [
  { from: 'ns', to: 'oq', text: 'Client 2 çevrimdışı: değişiklik bilgisi offline backup queue’da bekletilir.' },
  { from: 'oq', to: 'c2', text: 'Cihaz bağlanınca kaçırdığı değişiklikleri öğrenir…' },
  { from: 'c2', to: 'api', text: '…ve aynı indirme akışı çalışır: önce metadata…' },
  { from: 'c2', to: 'bs', text: '…sonra yalnızca eksik bloklar.' }] };

// ---------- Block server hattı ----------
const PIPE = {
  title: 'Block server işlem hattı',
  nodes: [N('f', 'doc', 90, 230, 'Dosya'), N('sp', 'hash', 260, 230, 'Böl', '≤ 4MB blok + hash'), N('cp', 'worker', 430, 230, 'Sıkıştır', 'tipe göre'), N('en', 'lock', 600, 230, 'Şifrele'), N('cs', 'storage', 800, 230, 'Cloud storage', 'her blok ayrı nesne'),
    N('db', 'db', 430, 430, 'Metadata DB', 'hash + block_order')],
  edges: [['f', 'sp'], ['sp', 'cp'], ['cp', 'en'], ['en', 'cs'], { from: 'sp', to: 'db', dashed: true }],
  flows: [
    { name: 'Yeni dosya', steps: [
      { from: 'f', to: 'sp', text: '1. Dosya en fazla 4MB’lık bloklara bölünür; her bloğun benzersiz bir hash’i olur.' },
      { from: 'sp', to: 'db', text: 'Hash’ler ve blokların sırası metadata DB’ye yazılır; dosya bu sırayla yeniden kurulur.' },
      { from: 'sp', to: 'cp', text: '2. Her blok dosya tipine uygun algoritmayla sıkıştırılır (metin için gzip, bzip2).' },
      { from: 'cp', to: 'en', text: '3. Güvenlik için her blok depoya gitmeden önce şifrelenir.' },
      { from: 'en', to: 'cs', text: '4. Bloklar cloud storage’a bağımsız nesneler olarak yüklenir.' }] },
    { name: 'Düzenleme (delta sync)', color: GOLD, steps: [
      { from: 'f', to: 'sp', text: 'Dosya düzenlendi: bloklar yeniden hash’lenir.' },
      { from: 'sp', to: 'sp', text: 'Hash’i değişen yalnızca blok 2 ve blok 5.' },
      { from: 'sp', to: 'cp', text: 'Sadece bu iki blok sıkıştırılır…' },
      { from: 'en', to: 'cs', text: '…şifrelenir ve yüklenir. Diğer 8 blok yerinde kalır.' }] }],
};

// ---------- Long polling ----------
const LP = {
  title: 'Long polling döngüsü',
  nodes: [N('c', 'mobile', 120, 260, 'İstemci'), N('ns', 'bell', 480, 260, 'Notification'), N('api', 'api', 840, 260, 'API / metadata'), N('o', 'browser', 480, 450, 'Başka cihaz')],
  edges: [['c', 'ns', 'long poll'], ['c', 'api'], ['o', 'ns']],
  flows: [
    { name: 'Değişiklik geldi', steps: [
      { from: 'c', to: 'ns', text: '1. İstemci notification service’e bir long poll isteği açar ve bekler.' },
      { from: 'ns', to: 'ns', text: '2. Bağlantı açık durur; sunucu boş yanıt dönmez.' },
      { from: 'o', to: 'ns', text: 'Başka bir cihaz bir dosyayı değiştirdi.' },
      { from: 'ns', to: 'c', text: '3. Bekleyen isteğe yanıt gelir; istemci bu long poll bağlantısını kapatır.' },
      { from: 'c', to: 'api', text: '4. İstemci metadata sunucusundan son değişiklikleri çeker.' },
      { from: 'c', to: 'ns', text: '5. Hemen yeni bir long poll açar.' }] },
    { name: 'Timeout', color: VIOLET, steps: [
      { from: 'c', to: 'ns', text: 'Long poll açık…' },
      { from: 'ns', to: 'c', text: 'Hiç değişiklik olmadı; süre doldu (timeout).' },
      { from: 'c', to: 'ns', text: 'İstemci beklemeden yeni bir istek açar: bağlantı hep canlı.' }] }],
};

// ---------- Çakışma ----------
const CONFLICT = {
  title: 'Sync conflict',
  nodes: [N('u1', 'browser', 110, 120, 'Kullanıcı 1'), N('u2', 'browser', 110, 400, 'Kullanıcı 2'), N('sv', 'server', 470, 260, 'Senkron sunucusu', 'sürüm 7'),
    N('f', 'doc', 840, 120, 'Dosya v8'), N('cc', 'doc', 840, 400, 'Çakışan kopya', '_conflicted_copy_')],
  edges: [['u1', 'sv'], ['u2', 'sv'], ['sv', 'f'], ['sv', 'cc']],
  flows: [{ name: 'İlk işlenen kazanır', steps: [
    { from: 'u1', to: 'sv', text: 'İki kullanıcı da sürüm 7’yi düzenledi. Kullanıcı 1’in isteği önce işlenir.' },
    { from: 'sv', to: 'f', text: 'Taban sürüm (7) güncel: kabul. Dosya artık sürüm 8.' },
    { from: 'u2', to: 'sv', text: 'Kullanıcı 2’nin isteği de sürüm 7 tabanlı geliyor…' },
    { from: 'sv', to: 'cc', text: '…ama sunucu 8’de: sync conflict! Kullanıcı 2’ye yerel kopyası ve sunucudaki son sürüm birlikte gösterilir.' },
    { from: 'cc', to: 'u2', text: 'Kullanıcı 2 karar verir: iki dosyayı birleştir (merge) ya da birini diğerinin üzerine yaz (override).' }] }],
};

// ---------- Tek sunucudan ölçeğe ----------
const EVO = {
  title: 'Tek sunucudan ayrık mimariye',
  nodes: [N('s', 'server', 110, 260, 'Tek sunucu', 'web + DB + 1TB'), N('sh', 'hash', 300, 110, 'Sharding', 'user_id'), N('s3', 'storage', 530, 110, 'Amazon S3', 'Bölge A'), N('s3b', 'storage', 790, 110, 'S3 · Bölge B', 'replika'),
    N('lb', 'lb', 300, 410), N('w', 'server', 530, 410, 'Web sunucuları'), N('db', 'db', 790, 410, 'Metadata DB', 'replication + sharding')],
  edges: [['s', 'sh'], ['sh', 's3'], { from: 's3', to: 's3b', label: 'çoğalt', dashed: true }, ['s', 'lb'], ['lb', 'w'], ['w', 'db'], ['w', 's3']],
  flows: [{ name: 'Evrim', steps: [
    { from: 's', to: 's', text: 'Başlangıç: tek sunucuda web sunucusu, veritabanı ve 1TB disk.' },
    { from: 's', to: 'sh', text: '“Sadece 10MB kaldı!” Yangını söndürmek için depolama user_id’ye göre shard’lanır.' },
    { from: 'sh', to: 's3', text: 'Ama bir depolama sunucusu çökerse dosyalar gider. Dosyalar S3’e taşınır.' },
    { from: 's3', to: 's3b', text: 'Dosyalar iki coğrafi bölgede çoğaltılır: kayba ve kesintiye karşı.' },
    { from: 's', to: 'lb', text: 'Load balancer eklenir; trafiği eşit dağıtır, düşen sunucunun yükünü başkasına verir.' },
    { from: 'lb', to: 'w', text: 'Web sunucuları yüke göre eklenip çıkarılır.' },
    { from: 'w', to: 'db', text: 'Metadata DB ayrı sunucuya taşınır; replication + sharding ile SPOF kalmaz.' }] }],
};

const RESUME = {
  title: 'Resumable upload',
  nodes: [N('c', 'mobile', 110, 260, 'İstemci', '1.2GB video'), N('api', 'api', 470, 100, 'Upload API', 'uploadType=resumable'), N('cs', 'storage', 830, 260, 'Depolama')],
  edges: [['c', 'api'], ['c', 'cs']],
  flows: [
    { name: 'Kesintisiz', steps: [
      { from: 'c', to: 'api', text: '1. İlk istek: “resumable yükleme başlatıyorum.” Yanıt: bir resumable URL.' },
      { from: 'c', to: 'cs', text: '2. Veri bu URL’ye yüklenir; istemci yükleme durumunu izler.' },
      { from: 'cs', to: 'c', text: 'Tamamlandı.' }] },
    { name: 'Ağ koptu', color: RED, steps: [
      { from: 'c', to: 'cs', text: 'Yükleme %70’teyken tren tünele girdi: bağlantı koptu.' },
      { from: 'c', to: 'api', text: 'Bağlantı dönünce istemci aynı URL için durumu sorar: “Ne kadarı ulaştı?”' },
      { from: 'c', to: 'cs', text: '3. Yalnızca kalan %30 gönderilir. Baştan başlamak yok.' }] }],
};

export default {
  diagrams: {
    intro: {
      title: 'Bulut kasasının büyük resmi',
      nodes: [N('u', 'user', 90, 260, 'Kullanıcı', 'web + mobil'), N('bs', 'server', 280, 100, 'Block servers'), N('cs', 'storage', 500, 100, 'Cloud storage'), N('cold', 'storage', 720, 100, 'Cold storage'),
        N('lb', 'lb', 280, 280), N('api', 'api', 500, 280, 'API sunucuları'), N('mc', 'cache', 720, 240, 'Metadata cache'), N('db', 'db', 890, 350, 'Metadata DB'),
        N('ns', 'bell', 500, 440, 'Notification'), N('oq', 'queue', 740, 450, 'Offline kuyruk')],
      edges: [['u', 'bs'], ['bs', 'cs'], ['cs', 'cold'], ['u', 'lb'], ['lb', 'api'], ['api', 'mc'], ['api', 'db'], ['api', 'ns'], { from: 'ns', to: 'u', label: 'long poll', dashed: true }, ['ns', 'oq']],
      flows: [{ name: 'Bir düzenlemenin yolculuğu', steps: [
        { from: 'u', to: 'bs', text: 'Laptopta bir dosya düzenlendi: değişen bloklar block server’lara gider.' },
        { from: 'bs', to: 'cs', text: 'Sıkıştırılıp şifrelenen bloklar cloud storage’da (iki bölgede) saklanır.' },
        { from: 'u', to: 'lb', text: 'Metadata isteği load balancer’a gelir…' },
        { from: 'lb', to: 'api', text: '…stateless API sunucularından birine dağıtılır.' },
        { from: 'api', to: 'db', text: 'Yeni sürüm metadata DB’ye yazılır (ilişkisel, ACID).' },
        { from: 'api', to: 'mc', text: 'Cache’teki eski girdi silinir: strong consistency.' },
        { from: 'api', to: 'ns', text: 'Notification service’e “dosya değişti” denir.' },
        { from: 'ns', to: 'u', text: 'Çevrimiçi cihazların bekleyen long poll’u yanıtlanır; onlar da değişeni çeker.' },
        { from: 'ns', to: 'oq', text: 'Çevrimdışı cihazlar için değişiklik offline kuyrukta bekler.' },
        { from: 'cs', to: 'cold', text: 'Aylardır dokunulmayan dosyalar ucuz cold storage’a taşınır.' }] }],
    },
    'drive-scope': {
      nodes: [N('l', 'browser', 110, 120, 'Laptop'), N('p', 'mobile', 110, 400, 'Telefon'), N('k', 'cloud', 480, 260, 'Bulut kasası', 'her dosya tipi · ≤ 10GB'), N('t', 'mobile', 850, 120, 'Tablet'), N('f', 'user', 850, 400, 'Ekip arkadaşı')],
      edges: [['l', 'k'], ['p', 'k'], ['k', 't'], ['k', 'f', 'paylaş']],
      flows: [{ name: 'Kapsamdaki özellikler', steps: [
        { from: 'l', to: 'k', text: 'Dosya ekle: laptopta sürükle-bırak; dosya depoda şifreli saklanır.' },
        { from: 'k', to: 't', text: 'Senkron: aynı dosya kullanıcının diğer cihazlarına kendiliğinden gelir.' },
        { from: 'k', to: 'p', text: 'İndir ve revizyon geçmişine bak: telefon da aynı dosyayı görür.' },
        { from: 'k', to: 'f', text: 'Paylaş: dosya düzenlenince, silinince ya da paylaşılınca bildirim gider.' }] }],
    },
    'single-server-start': {
      nodes: [N('u', 'user', 110, 260, 'Kullanıcılar'), N('w', 'server', 430, 260, 'Web sunucusu', 'Apache'), N('db', 'db', 780, 110, 'MySQL', 'kullanıcı, oturum, dosya bilgisi'), N('d', 'storage', 780, 410, 'drive/', '1TB · namespace’ler')],
      edges: [['u', 'w'], ['w', 'db'], ['w', 'd']],
      flows: [{ name: 'Tek sunuculu başlangıç', steps: [
        { from: 'u', to: 'w', text: 'Yükleme ve indirme isteklerini tek bir web sunucusu karşılar.' },
        { from: 'w', to: 'db', text: 'Metadata (kullanıcı, oturum, dosya bilgisi) aynı makinedeki MySQL’de.' },
        { from: 'w', to: 'd', text: 'Dosyalar drive/ altında; her kullanıcının kendi klasörü (namespace) var, dosya adı orijinaliyle aynı.' },
        { from: 'd', to: 'd', text: 'Bir dosyanın kimliği: namespace + göreli yol. Basit, ama tek makine = tek arıza noktası.' }] }],
    },
    'drive-apis': {
      nodes: [N('c', 'browser', 110, 260, 'İstemci', 'HTTPS + kimlik'), N('api', 'api', 460, 260, 'api.example.com'), N('st', 'storage', 820, 110, 'Dosyalar'), N('db', 'db', 820, 410, 'Revizyonlar')],
      edges: [['c', 'api'], ['api', 'st'], ['api', 'db']],
      flows: [
        { name: 'upload', steps: [
          { from: 'c', to: 'api', text: '/files/upload?uploadType=resumable · data = yerel dosya. Küçükse simple, büyükse resumable.' },
          { from: 'api', to: 'st', text: 'Dosya depoya yazılır.' }] },
        { name: 'download', color: GREEN, steps: [
          { from: 'c', to: 'api', text: '/files/download · path = “/recipes/soup/best_soup.txt”' },
          { from: 'api', to: 'st', text: 'Dosya yoldan bulunur…' },
          { from: 'api', to: 'c', text: '…ve istemciye döner.' }] },
        { name: 'list_revisions', color: VIOLET, steps: [
          { from: 'c', to: 'api', text: '/files/list_revisions · path + limit (ör. 20)' },
          { from: 'api', to: 'db', text: 'En fazla limit kadar revizyon okunur.' },
          { from: 'api', to: 'c', text: 'Revizyon listesi döner. Tüm uçlar kimlik doğrulama ister; trafik SSL ile korunur.' }] }],
    },
    'resumable-upload': RESUME,
    'move-away-single-server': {
      nodes: [N('w', 'server', 110, 260, 'Web sunucusu', 'disk dolu!'), N('h', 'hash', 330, 260, 'user_id shard'), N('d1', 'storage', 560, 110, 'Depo sunucusu 1'), N('d2', 'storage', 560, 410, 'Depo sunucusu 2'),
        N('a', 'storage', 820, 110, 'S3 · Bölge A'), N('b', 'storage', 820, 410, 'S3 · Bölge B')],
      edges: [['w', 'h'], ['h', 'd1'], ['h', 'd2'], { from: 'a', to: 'b', label: 'cross-region', dashed: true }],
      flows: [
        { name: 'Gece boyu sharding', color: GOLD, steps: [
          { from: 'w', to: 'h', text: 'Sadece 10MB kaldı! Dosyalar user_id’ye göre birden çok depo sunucusuna dağıtılır.' },
          { from: 'h', to: 'd1', text: 'Bazı kullanıcılar 1. sunucuya…' },
          { from: 'h', to: 'd2', text: '…diğerleri 2. sunucuya. Yangın söndü.' },
          { from: 'd2', to: 'd2', text: 'Ama bu sunucu çökerse oradaki dosyalar kaybolur. Endişe sürüyor.' }] },
        { name: 'S3’e geçiş', color: GREEN, steps: [
          { from: 'w', to: 'a', text: 'Dosyalar object storage’a (S3) taşınır; bucket, dosya sistemindeki klasöre benzer.' },
          { from: 'a', to: 'b', text: 'Cross-region replication: kopyalar başka bir coğrafi bölgede de durur. Bir bölge giderse veri gitmez.' }] }],
    },
    'decoupled-architecture': {
      groups: [{ label: 'Bölge A', x: 600, y: 300, w: 200, h: 200 }, { label: 'Bölge B', x: 800, y: 300, w: 190, h: 200 }],
      nodes: [N('u', 'user', 90, 260, 'Kullanıcılar'), N('lb', 'lb', 260, 260), N('w1', 'server', 450, 120, 'Web 1'), N('w2', 'server', 450, 400, 'Web 2'),
        N('db', 'db', 700, 110, 'Metadata DB', 'master'), N('dbr', 'db', 890, 110, 'Replika'), N('sa', 'storage', 700, 410, 'S3'), N('sb', 'storage', 890, 410, 'S3')],
      edges: [['u', 'lb'], ['lb', 'w1'], ['lb', 'w2'], ['w1', 'db'], ['w2', 'db'], { from: 'db', to: 'dbr', dashed: true }, ['w2', 'sa'], { from: 'sa', to: 'sb', dashed: true }],
      flows: [
        { name: 'Ayrık bileşenler', steps: [
          { from: 'u', to: 'lb', text: 'Trafik önce load balancer’a gelir.' },
          { from: 'lb', to: 'w1', text: 'LB yükü web sunucularına eşit dağıtır.' },
          { from: 'w1', to: 'db', text: 'Metadata artık ayrı bir veritabanında…' },
          { from: 'db', to: 'dbr', text: '…replike ve shard’lı: tek arıza noktası değil.' },
          { from: 'w2', to: 'sa', text: 'Dosyalar S3’te…' },
          { from: 'sa', to: 'sb', text: '…iki ayrı coğrafi bölgede saklanır.' }] },
        { name: 'Web 1 düştü', color: RED, steps: [
          { from: 'u', to: 'lb', text: 'Web 1 yanıt vermiyor.' },
          { from: 'lb', to: 'w2', text: 'LB trafiği Web 2’ye yönlendirir; yük artarsa yeni sunucu eklenir.' }] }],
    },
    'sync-conflict': CONFLICT,
    'block-servers': PIPE,
    'delta-sync-compression': {
      nodes: [N('c', 'browser', 110, 260, 'Laptop', '40MB · 10 blok'), N('bs', 'server', 470, 260, 'Block servers'), N('cs', 'storage', 830, 260, 'Cloud storage')],
      edges: [['c', 'bs'], ['bs', 'cs']],
      flows: [
        { name: 'Tam dosya', color: RED, steps: [
          { from: 'c', to: 'bs', text: 'İki blok değişti ama 10 bloğun hepsi gönderiliyor: 40MB.' },
          { from: 'bs', to: 'cs', text: 'Mobil veride bu, kullanıcının kotasını yer; senkron da yavaşlar.' }] },
        { name: 'Delta + compression', color: GREEN, steps: [
          { from: 'c', to: 'bs', text: 'Delta sync: yalnızca hash’i değişen blok 2 ve blok 5 gider (8MB).' },
          { from: 'bs', to: 'bs', text: 'Compression: metin bloğu gzip/bzip2 ile küçülür (örnekte ~2.4MB).' },
          { from: 'bs', to: 'cs', text: 'Daha az bant, daha hızlı senkron.' }] }],
    },
    'strong-consistency': {
      nodes: [N('api', 'api', 110, 260, 'API sunucusu'), N('mc', 'cache', 480, 110, 'Metadata cache'), N('db', 'db', 480, 410, 'Metadata DB', 'master · ACID'), N('c2', 'mobile', 850, 260, 'Diğer cihaz')],
      edges: [['api', 'mc'], ['api', 'db'], ['c2', 'mc']],
      flows: [
        { name: 'Yazımda invalidation', color: GREEN, steps: [
          { from: 'api', to: 'db', text: 'Yeni sürüm (v8) DB’ye yazılır.' },
          { from: 'api', to: 'mc', text: 'Aynı anda cache’teki girdi silinir (invalidate).' },
          { from: 'c2', to: 'mc', text: 'Diğer cihaz okur: cache’te yok (miss)…' },
          { from: 'mc', to: 'db', text: '…taze değer DB’den gelir. Her cihaz v8’i görür.' }] },
        { name: 'Invalidation yok', color: RED, steps: [
          { from: 'api', to: 'db', text: 'v8 DB’ye yazıldı ama cache’e dokunulmadı.' },
          { from: 'c2', to: 'mc', text: 'Diğer cihaz cache’ten okur: v7!' },
          { from: 'c2', to: 'c2', text: 'Aynı dosya iki cihazda farklı görünüyor. Bellek cache’leri varsayılan olarak eventual consistent’tır.' }] }],
    },
    'metadata-schema': {
      title: 'Sadeleştirilmiş metadata şeması',
      nodes: [N('user', 'doc', 120, 110, 'user', 'ad, e-posta, foto'), N('dev', 'mobile', 120, 410, 'device', 'push_id'), N('ns', 'doc', 380, 110, 'namespace', 'kök dizin'),
        N('file', 'doc', 640, 110, 'file', 'son sürüm, checksum'), N('fv', 'doc', 640, 410, 'file_version', 'read-only satırlar'), N('blk', 'doc', 880, 410, 'block', 'hash, block_order')],
      edges: [['user', 'dev', '1 → N'], ['user', 'ns'], ['ns', 'file', '1 → N'], ['file', 'fv', '1 → N'], ['fv', 'blk', '1 → N']],
      flows: [{ name: 'Bir sürümü yeniden kur', steps: [
        { from: 'user', to: 'dev', text: 'Bir kullanıcının birden çok cihazı olabilir; push_id mobil bildirim içindir.' },
        { from: 'user', to: 'ns', text: 'Namespace: kullanıcının kök dizini.' },
        { from: 'ns', to: 'file', text: 'file tablosu dosyanın en son haline dair her şeyi tutar.' },
        { from: 'file', to: 'fv', text: 'file_version geçmişi tutar; mevcut satırlar değiştirilmez (read-only), yeni sürüm = yeni satır.' },
        { from: 'fv', to: 'blk', text: 'block satırları block_order ile sıralanınca herhangi bir sürüm yeniden kurulur.' }] }],
    },
    'upload-flow': { nodes: UP_NODES, edges: UP_EDGES, flows: [UP_META, UP_CONTENT] },
    'download-flow': { nodes: DL_NODES, edges: DL_EDGES, flows: [DL_ONLINE, DL_OFFLINE] },
    'notification-service': LP,
    'offline-backup-queue': {
      nodes: [N('a', 'browser', 110, 260, 'Ayşe', 'düzenliyor'), N('api', 'api', 330, 260, 'API sunucuları'), N('ns', 'bell', 580, 120, 'Notification'), N('oq', 'queue', 580, 400, 'Offline backup queue'),
        N('on', 'browser', 860, 120, 'Ceren', 'çevrimiçi'), N('off', 'mobile', 860, 400, 'Burak', 'çevrimdışı')],
      edges: [['a', 'api'], ['api', 'ns'], ['ns', 'on'], ['ns', 'oq'], { from: 'oq', to: 'off', dashed: true }],
      flows: [{ name: 'Biri çevrimdışıyken', steps: [
        { from: 'a', to: 'api', text: 'Ayşe bir dosyayı değiştirdi.' },
        { from: 'api', to: 'ns', text: 'Notification service ilgili cihazları bulur.' },
        { from: 'ns', to: 'on', text: 'Ceren çevrimiçi: hemen haber alır ve değişeni çeker.' },
        { from: 'ns', to: 'oq', text: 'Burak çevrimdışı: bilgi offline backup queue’da saklanır.' },
        { from: 'oq', to: 'off', text: 'Burak bağlanınca kaçırdıkları gelir ve senkronlanır. Kuyruk replike edilir; biri düşerse tüketiciler yedeğe yeniden abone olur.' }] }],
    },
    'cold-storage': {
      nodes: [N('u', 'user', 110, 260, 'Kullanıcı'), N('cs', 'storage', 450, 260, 'Cloud storage', 'sık erişilen'), N('ck', 'clock', 450, 440, 'Son erişim', 'aylar / yıllar'), N('cold', 'storage', 820, 260, 'Cold storage', 'çok daha ucuz')],
      edges: [['u', 'cs'], ['cs', 'cold'], { from: 'ck', to: 'cs', dashed: true }],
      flows: [{ name: 'Soğuk veriyi taşı', steps: [
        { from: 'u', to: 'cs', text: 'Aktif dosyalar normal bulut depolamada.' },
        { from: 'ck', to: 'cs', text: 'Bazı dosyalara aylardır, hatta yıllardır dokunulmadı: bunlar “soğuk veri”.' },
        { from: 'cs', to: 'cold', text: 'Soğuk veri, Glacier benzeri çok daha ucuz bir depoya taşınır.' }] }],
    },
    'save-storage-space': {
      nodes: [N('f1', 'doc', 110, 110, 'rapor.docx'), N('f2', 'doc', 110, 410, 'rapor_kopya.docx'), N('h', 'hash', 400, 260, 'Hash karşılaştır', 'hesap düzeyinde'), N('st', 'storage', 700, 110, 'Blok deposu'),
        N('v', 'clock', 700, 410, 'Sürüm geçmişi'), N('cold', 'storage', 900, 260, 'Cold storage')],
      edges: [['f1', 'h'], ['f2', 'h'], ['h', 'st'], ['v', 'st'], { from: 'st', to: 'cold', dashed: true }],
      flows: [
        { name: 'Dedup', color: GREEN, steps: [
          { from: 'f1', to: 'h', text: 'rapor.docx’in blokları hash’lenir ve depolanır.' },
          { from: 'f2', to: 'h', text: 'Kopyası yüklenince aynı hash’ler çıkar…' },
          { from: 'h', to: 'st', text: '…aynı hash = aynı blok: ikinci kopya saklanmaz, sadece referans eklenir.' }] },
        { name: 'Akıllı yedekleme', color: GOLD, steps: [
          { from: 'v', to: 'v', text: 'Sık düzenlenen bir belge kısa sürede 1000’den fazla kez kaydedilebilir.' },
          { from: 'v', to: 'st', text: 'Sürüm limiti: limit dolunca en eski sürüm yenisine yer açar. Yakın sürümlere daha çok ağırlık ver.' }] },
        { name: 'Cold storage', color: VIOLET, steps: [
          { from: 'st', to: 'cold', text: 'Aylardır erişilmeyen bloklar ucuz soğuk depoya taşınır.' }] }],
    },
    'failure-handling': {
      nodes: [N('lb1', 'lb', 110, 110, 'LB (birincil)'), N('lb2', 'lb', 110, 410, 'LB (ikincil)'), N('a1', 'api', 370, 110, 'API 1'), N('a2', 'api', 370, 410, 'API 2'),
        N('m', 'db', 640, 110, 'DB master'), N('s', 'db', 640, 410, 'DB slave'), N('ns', 'bell', 880, 260, 'Notification')],
      edges: [{ from: 'lb1', to: 'lb2', label: 'heartbeat', dashed: true }, ['lb1', 'a1'], ['lb1', 'a2'], ['lb2', 'a2'], ['a1', 'm'], ['a2', 's'], { from: 'm', to: 's', dashed: true }, ['a2', 'ns']],
      flows: [
        { name: 'LB düştü', color: RED, steps: [
          { from: 'lb1', to: 'lb2', text: 'Load balancer’lar birbirine periyodik heartbeat yollar.' },
          { from: 'lb1', to: 'lb1', text: 'Birincilden bir süredir heartbeat yok: arızalı sayılır.' },
          { from: 'lb2', to: 'a2', text: 'İkincil LB aktif olur ve trafiği devralır.' }] },
        { name: 'API düştü', color: GOLD, steps: [
          { from: 'lb1', to: 'a1', text: 'API 1 yanıt vermiyor.' },
          { from: 'lb1', to: 'a2', text: 'API sunucuları stateless: LB trafiği API 2’ye yönlendirir.' }] },
        { name: 'DB master düştü', color: VIOLET, steps: [
          { from: 'a1', to: 'm', text: 'Master yanıt vermiyor.' },
          { from: 's', to: 's', text: 'Bir slave yeni master’a terfi eder; yerine yeni bir slave kurulur.' },
          { from: 'a1', to: 's', text: 'Yazmalar yeni master’a gider.' }] },
        { name: 'Notification düştü', color: BLUE, steps: [
          { from: 'ns', to: 'ns', text: 'Bu sunucuda 1 milyondan fazla long poll bağlantısı vardı; hepsi koptu.' },
          { from: 'a2', to: 'ns', text: 'İstemciler başka sunuculara yeniden bağlanır; bunu hepsi için aynı anda yapmak mümkün değil, süreç yavaştır.' }] }],
    },
    'direct-upload-alternative': {
      nodes: [N('c', 'mobile', 110, 260, 'İstemci', 'iOS · Android · Web'), N('bs', 'server', 470, 110, 'Block servers', 'böl · sıkıştır · şifrele'), N('cs', 'storage', 830, 260, 'Cloud storage')],
      edges: [['c', 'bs'], ['bs', 'cs'], { from: 'c', to: 'cs', label: 'doğrudan?', dashed: true }],
      flows: [
        { name: 'Bizim tasarım', steps: [
          { from: 'c', to: 'bs', text: 'Dosya önce block server’lara gider: mantık tek ve merkezi bir yerde.' },
          { from: 'bs', to: 'cs', text: 'Sonra buluta. Dosya iki kez aktarılır.' }] },
        { name: 'Doğrudan yükleme', color: GOLD, steps: [
          { from: 'c', to: 'cs', text: 'Tek aktarım: yükleme daha hızlı.' },
          { from: 'c', to: 'c', text: 'Ama bölme/sıkıştırma/şifreleme her platformda ayrı yazılmalı; istemci kurcalanabilir, şifrelemeyi oraya koymak riskli.' }] }],
    },
    'presence-service': {
      nodes: [N('c', 'mobile', 110, 260, 'İstemciler'), N('ns', 'bell', 450, 110, 'Notification'), N('ps', 'monitor', 450, 410, 'Presence service', 'çevrimiçi / dışı'), N('o', 'service', 820, 260, 'Diğer servisler')],
      edges: [['c', 'ns'], ['c', 'ps'], ['ns', 'ps'], ['o', 'ps']],
      flows: [{ name: 'Sorumlulukları ayır', steps: [
        { from: 'c', to: 'ps', text: 'Çevrimiçi/çevrimdışı mantığı notification sunucularından ayrılıp kendi servisine taşınır.' },
        { from: 'ns', to: 'ps', text: 'Notification bu bilgiyi presence service’ten sorar.' },
        { from: 'o', to: 'ps', text: 'Başka servisler de aynı bilgiyi kolayca kullanır.' }] }],
    },
    // Akışlar adımı
    'flow:0': { nodes: UP_NODES, edges: UP_EDGES, flows: [UP_META] },
    'flow:1': { nodes: UP_NODES, edges: UP_EDGES, flows: [UP_CONTENT] },
    'flow:2': { nodes: DL_NODES, edges: DL_EDGES, flows: [DL_ONLINE, DL_OFFLINE] },
    'flow:3': PIPE,
    'flow:4': LP,
    'flow:5': RESUME,
    'flow:6': CONFLICT,
    'flow:7': EVO,
  },

  interactions: [
    { id: 'scope', after: 'drive-scope', type: 'buckets', title: 'Kapsamı çiz', q: 'Mülakatçıyla anlaştığınız kapsama göre kartları ayır.', buckets: ['Kapsamda', 'Kapsam dışı'],
      items: [{ text: 'Dosyayı sürükle-bırak ile eklemek', bucket: 0 }, { text: 'Cihazlar arası otomatik senkron', bucket: 0 }, { text: 'Revizyon geçmişini görmek', bucket: 0 }, { text: 'Paylaşım ve değişiklik bildirimi', bucket: 0 },
        { text: 'Aynı belgeyi aynı anda birlikte düzenlemek', bucket: 1 }, { text: '25GB’lık tek bir dosya yüklemek', bucket: 1 }],
      explain: 'Ortak gerçek zamanlı düzenleme ayrı, zor bir problem olduğu için kapsam dışı; dosya boyutu sınırı da 10GB.' },
    { id: 'nfr', after: 'drive-nfr', type: 'match', title: 'Gereksinim eşleştir', q: 'Her işlevsel olmayan gereksinimi anlamıyla eşleştir.',
      pairs: [['Reliability', 'Veri kaybı asla kabul edilemez'], ['Fast sync', 'Senkron yavaşsa kullanıcı ürünü bırakır'], ['Bandwidth usage', 'Mobil veri kotasını boşa harcama'], ['Scalability', 'Yüksek trafik hacmini kaldır'], ['High availability', 'Bazı sunucular düşse de hizmet sürer']],
      explain: 'Bu tasarımı ilginç kılan üçlü: güçlü tutarlılık, düşük bant kullanımı ve hızlı senkron.' },
    { id: 'est', after: 'drive-estimation', type: 'custom', title: 'Zarf arkası hesap', q: 'Önce tahmin et: 10M DAU, kişi başı günde 2 yükleme. Upload API’nin ortalama QPS’i kaç?',
      mount(el, api) {
        el.innerHTML = `<div class="opts" id="c15e-o"></div><div id="c15e-calc" hidden><div class="sliders"><label>Kayıtlı kullanıcı (milyon) <b id="c15e-uv">50</b><input id="c15e-u" type="range" min="10" max="200" step="10" value="50"></label><label>Ücretsiz alan (GB) <b id="c15e-gv">10</b><input id="c15e-g" type="range" min="5" max="50" step="5" value="10"></label><label>DAU (milyon) <b id="c15e-dv">10</b><input id="c15e-d" type="range" min="1" max="50" step="1" value="10"></label><label>Günlük yükleme / kullanıcı <b id="c15e-pv">2</b><input id="c15e-p" type="range" min="1" max="10" step="1" value="2"></label></div><div class="verdict" id="c15e-out"></div></div>`;
        const $ = s => el.querySelector(s);
        const calc = () => {
          const u = +$('#c15e-u').value, g = +$('#c15e-g').value, d = +$('#c15e-d').value, p = +$('#c15e-p').value;
          $('#c15e-uv').textContent = u; $('#c15e-gv').textContent = g; $('#c15e-dv').textContent = d; $('#c15e-pv').textContent = p;
          const pb = u * 1e6 * g / 1e6, qps = d * 1e6 * p / 86400;
          $('#c15e-out').textContent = `Toplam alan = ${u}M × ${g}GB = ${pb.toLocaleString('tr-TR')} PB · Upload QPS = ${d}M × ${p} / 86.400 ≈ ${Math.round(qps)} (bölüm ~240’a yuvarlar) · Peak = 2 × QPS ≈ ${Math.round(qps * 2)} (bölüm: 2 × 240 = 480)`;
        };
        ['24', '240', '2.400', '24.000'].forEach((v, i) => {
          const b = document.createElement('button'); b.className = 'opt'; b.textContent = `~${v} QPS`;
          b.onclick = () => {
            if (i === 1) { b.classList.add('right'); [...$('#c15e-o').children].forEach(x => { x.disabled = true; }); $('#c15e-calc').hidden = false; calc(); api.solved('10M × 2 / 86.400 ≈ 231, yani ~240; zirve QPS = 2 × QPS ≈ 480. Toplam ayrılan alan 50M × 10GB = 500PB. Sürgülerle oynayıp farkı gör.'); }
            else { b.classList.add('wrong'); b.disabled = true; api.fail('Günde 20 milyon yükleme var; bir günde 86.400 saniye olduğunu hatırla.'); }
          };
          $('#c15e-o').append(b);
        });
        ['#c15e-u', '#c15e-g', '#c15e-d', '#c15e-p'].forEach(s => { $(s).oninput = calc; });
      } },
    { id: 'ns-id', after: 'single-server-start', type: 'choice', title: 'Hızlı kontrol', q: 'Tek sunuculu kurulumda bir dosyayı benzersiz biçimde tanımlayan nedir?',
      options: ['Yalnızca dosyanın adı', 'Namespace ile göreli yolun (relative path) birleşimi', 'Dosyanın boyutu', 'Yüklenme zamanı'], answer: 1,
      explain: 'Her kullanıcının drive/ altında bir namespace’i var; aynı ad farklı kullanıcılarda olabilir, ama namespace + yol tektir.' },
    { id: 'apis', after: 'drive-apis', type: 'match', title: 'API’leri eşleştir', q: 'Her uç noktayı aldığı parametrelerle eşleştir.',
      pairs: [['/files/upload', 'uploadType=resumable + data'], ['/files/download', 'Sadece path'], ['/files/list_revisions', 'path + limit'], ['Tüm uçlar', 'Kimlik doğrulama + HTTPS (SSL)']],
      explain: 'Temelde üç API yeterli: yükle, indir, revizyonları listele. Hepsi kimlik doğrulama ister ve SSL ile korunur.' },
    { id: 'resume', after: 'resumable-upload', type: 'choice', title: 'Senaryo', q: 'Kullanıcı trende, zayıf bağlantıyla 1.2GB’lık bir video yüklüyor. Hangi yükleme türü ve neden?',
      options: ['Simple upload; tek istekte biter', 'Resumable upload; kopma olursa kaldığı yerden devam eder', 'Önce zip’le, sonra simple upload', 'Dosyayı e-postayla gönder'], answer: 1,
      explain: 'Büyük dosya + yüksek kesinti riski = resumable: resumable URL al, yükle ve durumu izle, kesilirse devam et.' },
    { id: 'moveaway', after: 'move-away-single-server', type: 'choice', title: 'Gece yarısı', q: 'Depolamayı user_id’ye göre shard’ladın, disk sorunu çözüldü. Hâlâ seni uyutmayan risk ne ve çözüm ne?',
      options: ['DNS yavaş; CDN ekle', 'Depo sunucusu çökerse veri kaybı; dosyaları bölgeler arası replike edilen object storage’a (S3) taşı', 'Kullanıcı sayısı az; reklam ver', 'Shard sayısı tek; çift yap'], answer: 1,
      explain: 'S3 aynı bölge ve bölgeler arası replikasyonu destekler; kopyalar farklı coğrafyalarda durunca bir arıza veri kaybına dönüşmez.' },
    { id: 'decouple', after: 'decoupled-architecture', type: 'match', title: 'Ayrıştırma', q: 'Her iyileştirmeyi ne sağladığıyla eşleştir.',
      pairs: [['Load balancer', 'Trafiği eşit dağıtır, düşen sunucunun yükünü yeniden dağıtır'], ['Web sunucuları', 'Yüke göre kolayca eklenip çıkarılır'], ['Metadata DB', 'Sunucudan dışarı, replication + sharding'], ['Dosya depolama', 'S3, iki coğrafi bölgede replika']],
      explain: 'Sonuçta web sunucuları, metadata DB ve dosya deposu tek makineden ayrılıp bağımsız hale gelir.' },
    { id: 'conflict', after: 'sync-conflict', type: 'custom', title: 'Çakışmayı çöz', q: 'İki kullanıcı da sürüm 7’yi açtı. Kullanıcı 1 kaydetti (taban 7), bir saniye sonra Kullanıcı 2 kaydetti (taban 7). Sunucu sensin.',
      mount(el, api) {
        let v = 7;
        el.innerHTML = `<div class="simhud"><div class="stat"><small>Sunucu sürümü</small><b id="c15c-v">7</b></div><div class="stat"><small>Sıradaki istek</small><b id="c15c-n">K1 · taban 7</b></div></div><div class="opts" id="c15c-o"></div><p class="muted" id="c15c-m"></p>`;
        const $ = s => el.querySelector(s), o = $('#c15c-o');
        const btn = (t, f) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = t; b.onclick = () => f(b); o.append(b); return b; };
        const step1 = () => { o.innerHTML = '';
          btn('Kabul et: taban sürüm güncel', () => { v = 8; $('#c15c-v').textContent = v; $('#c15c-n').textContent = 'K2 · taban 7'; $('#c15c-m').textContent = 'Kullanıcı 1 geçti: dosya artık sürüm 8. Şimdi Kullanıcı 2’nin isteği geliyor (taban 7).'; step2(); });
          btn('Reddet: herkes beklesin', b => { b.classList.add('wrong'); b.disabled = true; api.fail('İlk gelen isteğin tabanı (7) sunucudakiyle aynı; reddetmek için neden yok.'); }); };
        const step2 = () => { o.innerHTML = '';
          btn('Son yazan kazanır: K2’yi yaz, K1’in değişikliği gitsin', b => { b.classList.add('wrong'); b.disabled = true; api.fail('Bu, Kullanıcı 1’in emeğini sessizce siler. Bölümün kuralı: ilk işlenen kazanır.'); });
          btn('İkisini sunucuda otomatik birleştir, kimseye sorma', b => { b.classList.add('wrong'); b.disabled = true; api.fail('Bölüm otomatik birleştirme önermez; kararı çakışan kullanıcıya bırakır.'); });
          btn('Sync conflict: K2’ye iki kopyayı göster', () => { o.innerHTML = ''; $('#c15c-n').textContent = 'K2’nin kararı';
            $('#c15c-m').textContent = 'K2 iki dosya görüyor: “rapor_kullanici2_conflicted_copy_2026-12-17.docx” (yerel) ve “rapor.docx” (sunucu v8). Ne yapsın?';
            const fin = (m) => { v = 9; $('#c15c-v').textContent = v; o.innerHTML = ''; api.solved(m); };
            btn('Merge: iki dosyayı birleştir → v9', () => fin('Taban 7 ≠ 8 olduğu için K2 conflict aldı; merge ile v9 oluştu. Override da geçerli bir seçimdi.'));
            btn('Override: birini diğerinin üzerine yaz → v9', () => fin('Taban 7 ≠ 8 olduğu için K2 conflict aldı; bilinçli override ile v9 oluştu. Merge de geçerliydi.'));
          }); };
        step1();
      } },
    { id: 'pipe', after: 'block-servers', type: 'order', title: 'Hattı kur', q: 'Yeni bir dosya eklenirken block server’ın yaptığı işleri sırala.',
      items: ['Dosyayı en fazla 4MB’lık bloklara böl', 'Her bloğu sıkıştır', 'Her bloğu şifrele', 'Blokları cloud storage’a yükle'],
      explain: 'Böl → sıkıştır → şifrele → yükle. Şifreleme depoya gitmeden önce yapılır; dosya blokların doğru sırayla birleşimidir.' },
    { id: 'delta', after: 'delta-sync-compression', type: 'custom', title: 'Bant tasarrufu', q: '40MB’lık (10 blok) bir metin dosyasında blok 2 ve blok 5 değişti. Anahtarlarla gönderilen veriyi en aza indir, sonra soruyu cevapla.',
      mount(el, api) {
        el.innerHTML = `<div id="c15d-g" style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px"></div><div class="sliders"><label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="c15d-d" style="width:24px;height:24px"> Delta sync</label><label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="c15d-c" style="width:24px;height:24px"> Compression (metin, oran 0.3)</label></div><div class="verdict" id="c15d-o"></div><p style="margin:10px 0 6px">Metin dosyaları için örnek sıkıştırma algoritmaları hangileri?</p><div class="opts" id="c15d-q"></div>`;
        const $ = s => el.querySelector(s); let alg = false;
        const draw = () => {
          const d = $('#c15d-d').checked, c = $('#c15d-c').checked, g = $('#c15d-g'); g.innerHTML = '';
          for (let i = 1; i <= 10; i++) { const ch = i === 2 || i === 5, sent = !d || ch; const b = document.createElement('div'); b.textContent = 'B' + i;
            Object.assign(b.style, { width: '42px', height: '34px', display: 'grid', placeItems: 'center', borderRadius: '8px', fontSize: '13px', border: `2px solid ${ch ? '#ffd166' : '#1f5a60'}`, background: sent ? (ch ? '#5a4a1a' : '#123c42') : 'transparent', opacity: sent ? 1 : .45 }); g.append(b); }
          const mb = (d ? 2 : 10) * 4 * (c ? .3 : 1);
          $('#c15d-o').textContent = `Gönderilen: ${mb % 1 ? mb.toFixed(1) : mb}MB  (tam dosya 40MB)`;
          if (d && c && alg) api.solved('Delta sync yalnız blok 2 ve 5’i (8MB) gönderir; sıkıştırmayla ~2.4MB kalır. Metin için gzip ve bzip2; görsel ve video için farklı algoritmalar gerekir.');
          else if (d && c && !alg) api.fail('Bant 2.4MB’a indi. Şimdi aşağıdaki soruyu cevapla.');
        };
        [['JPEG ve H.264', false], ['gzip ve bzip2', true], ['MD5 ve SHA-1', false], ['AES ve RSA', false]].forEach(([t, ok]) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = t;
          b.onclick = () => { if (ok) { alg = true; b.classList.add('right'); draw(); if (!($('#c15d-d').checked && $('#c15d-c').checked)) api.fail('Doğru algoritmalar! Şimdi iki anahtarı da aç.'); } else { b.classList.add('wrong'); b.disabled = true; api.fail(t.startsWith('MD5') ? 'Bunlar hash fonksiyonları, sıkıştırma değil.' : t.startsWith('AES') ? 'Bunlar şifreleme algoritmaları.' : 'Bunlar görsel/video kodlamalarıdır; metin için değil.'); } };
          $('#c15d-q').append(b); });
        $('#c15d-d').onchange = draw; $('#c15d-c').onchange = draw; draw();
      } },
    { id: 'consist', after: 'strong-consistency', type: 'choice', title: 'Senaryo', q: 'Metadata DB’ye yeni sürüm yazıldı ama bir cihaz hâlâ eski sürümü “en güncel” diye görüyor. Bölümün strong consistency şartlarından hangisi eksik?',
      options: ['Cache TTL’ini uzatmak', 'DB’ye yazarken ilgili cache girdisini geçersiz kılmak (invalidate)', 'Cache replikalarını kapatmak', 'Okumaları rastgele replikaya dağıtmak'], answer: 1,
      explain: 'İki şart: cache replikaları ile master tutarlı olmalı ve DB yazımında cache invalidate edilmeli. Bellek cache’leri varsayılan olarak eventual consistent’tır.' },
    { id: 'acid', after: 'strong-consistency', type: 'choice', title: 'Veritabanı seçimi', q: 'Metadata için neden ilişkisel veritabanı seçiliyor?',
      options: ['Daha ucuz olduğu için', 'ACID özellikleri yerleşik olduğu için; strong consistency kolay', 'Şema gerektirmediği için', 'Yatay ölçeklemesi NoSQL’den kolay olduğu için'], answer: 1,
      explain: 'NoSQL varsayılan olarak ACID sunmaz; bunu senkron mantığında elle kurmak gerekir. İlişkisel DB’de ACID hazır gelir.' },
    { id: 'schema', after: 'metadata-schema', type: 'match', title: 'Tablolar', q: 'Her tabloyu sakladığı bilgiyle eşleştir.',
      pairs: [['device', 'push_id; bir kullanıcının birden çok cihazı'], ['namespace', 'Kullanıcının kök dizini'], ['file', 'Dosyanın en son haline dair her şey'], ['file_version', 'Sürüm geçmişi; satırlar read-only'], ['block', 'Hash ve block_order; sürümü yeniden kurar']],
      explain: 'Eski sürüm satırları değiştirilmez: revizyon geçmişinin bütünlüğü böyle korunur.' },
    { id: 'upmeta', after: 'upload-flow', type: 'order', title: 'Şerit 1: metadata', q: 'Metadata kolunun adımlarını sırala.',
      items: ['Client 1 yeni dosyanın metadata’sı için istek atar', 'Metadata DB’ye yazılır, durum “pending”', 'Notification service’e yeni dosya eklendiği bildirilir', 'Client 2’ye “yükleniyor” haberi gider'],
      explain: 'Bu kol, içerik koluyla aynı anda (paralel) çalışır.' },
    { id: 'upcontent', after: 'upload-flow', type: 'order', title: 'Şerit 2: içerik', q: 'Paralel çalışan içerik kolunun adımlarını sırala.',
      items: ['Client 1 içeriği block server’lara yükler', 'Block server’lar böler, sıkıştırır, şifreler, buluta yükler', 'Cloud storage upload completion callback ile API’yi çağırır', 'Metadata DB’de durum “uploaded” olur', 'Notification service’e durum değişikliği bildirilir', 'Client 2’ye “tamamen yüklendi” haberi gider'],
      explain: 'Callback’i tetikleyen cloud storage’dır; Client 2 iki kez haber alır: “yükleniyor” ve “yüklendi”.' },
    { id: 'status', after: 'upload-flow', type: 'choice', title: 'Durum makinesi', q: 'Yükleme sırasında dosyanın durumu hangi iki değeri sırayla alır?',
      options: ['uploading → done', 'pending → uploaded', 'draft → published', 'locked → unlocked'], answer: 1,
      explain: 'Metadata yazılınca “pending”, cloud storage callback’inden sonra “uploaded”.' },
    { id: 'dl', after: 'download-flow', type: 'order', title: 'İndirme sırası', q: 'Başka bir cihazda değişen dosya Client 2’ye nasıl iner? Sırala.',
      items: ['Notification service Client 2’ye değişikliği bildirir', 'Client 2 API sunucularından metadata ister', 'API sunucuları değişikliklerin metadata’sını DB’den alır', 'Client 2 metadata’yı alıp block server’lardan blok ister', 'Block server’lar blokları cloud storage’dan çeker', 'Client 2 yeni blokları indirip dosyayı yeniden kurar'],
      explain: 'Önce metadata, sonra bloklar. İstemci hangi blokların yeni olduğunu metadata’dan öğrenir.' },
    { id: 'notif', after: 'notification-service', type: 'buckets', title: 'Long polling mi WebSocket mi?', q: 'Kartları doğru kovaya koy.', buckets: ['Long polling', 'WebSocket'],
      items: [{ text: 'Bu bölümde bildirimler için seçilen', bucket: 0 }, { text: 'Kalıcı, çift yönlü bağlantı', bucket: 1 }, { text: 'Chat gibi gerçek zamanlı çift yönlü iletişime uygun', bucket: 1 },
        { text: 'Değişiklik gelince istemci bağlantıyı kapatıp metadata’yı çeker', bucket: 0 }, { text: 'Yanıt ya da timeout sonrası hemen yeni istek açılır', bucket: 0 }, { text: 'Bilinen bir bulut depolama şirketinin kullandığı yöntem', bucket: 0 }],
      explain: 'İletişim tek yönlü (sunucudan istemciye) ve bildirimler seyrek; bu yüzden long polling yeterli.' },
    { id: 'offline', after: 'offline-backup-queue', type: 'choice', title: 'Senaryo', q: 'Burak’ın tableti uçakta, çevrimdışı. Bu sırada Ayşe ortak bir dosyayı düzenledi. Tablet değişikliği nasıl alır?',
      options: ['Hiç alamaz; Burak dosyayı elle indirmeli', 'Değişiklik bilgisi offline backup queue’da tutulur; tablet bağlanınca çeker ve senkronlanır', 'Ayşe dosyayı Burak’a e-postayla yollar', 'Notification service aynı mesajı her saniye yeniden dener'], answer: 1,
      explain: 'Kuyruk replike edilir; bir kopya düşerse tüketiciler yedek kuyruğa yeniden abone olur.' },
    { id: 'quota', after: 'save-storage-space', type: 'custom', title: 'Kota kurtarma', q: 'Ekip kotası kıpkırmızı. Teknikleri açıp kullanımı kotanın %70’inin altına indir.',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="c15q-d" style="width:24px;height:24px"> Blok dedup (hesap düzeyi)</label><label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="c15q-l" style="width:24px;height:24px"> Sürüm limiti: 20</label><label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="c15q-v" style="width:24px;height:24px"> Değerli sürümleri tut</label><label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="c15q-c" style="width:24px;height:24px"> Cold storage (aylardır erişilmeyen)</label></div><div id="c15q-bar" style="height:22px;border-radius:11px;background:#00000040;overflow:hidden;margin:8px 0"><i style="display:block;height:100%;width:0;transition:width .4s"></i></div><div class="verdict" id="c15q-o"></div>`;
        const $ = s => el.querySelector(s), Q = 800;
        const draw = () => {
          const d = $('#c15q-d').checked, l = $('#c15q-l').checked, v = $('#c15q-v').checked, c = $('#c15q-c').checked;
          const active = 150, dup = d ? 0 : 90, ver = 300 * (l && v ? .25 : l ? .4 : v ? .5 : 1), arch = 260 * (c ? .2 : 1), tot = active + dup + ver + arch, pct = tot / Q * 100;
          const bar = $('#c15q-bar i'); bar.style.width = Math.min(100, pct) + '%'; bar.style.background = pct < 70 ? '#5ee6a8' : pct < 90 ? '#ffd166' : '#ff5d73';
          $('#c15q-o').textContent = `Aktif dosyalar 150MB · kopyalar ${dup}MB · sürüm geçmişi ${Math.round(ver)}MB · arşiv ${Math.round(arch)}MB (maliyet) → %${Math.round(pct)} kota`;
          if (pct < 70) api.solved('Teknikler birbirini tamamlar: aynı hash’li bloklar tek kopya, sürüm sayısı sınırlı (yakın sürümlere ağırlık), soğuk veri ucuz depoda. Optimal sürüm sayısını deneyle bul.');
        };
        ['#c15q-d', '#c15q-l', '#c15q-v', '#c15q-c'].forEach(s => { $(s).onchange = draw; }); draw();
      } },
    { id: 'fail', after: 'failure-handling', type: 'match', title: 'Arıza → tepki', q: 'Her arızayı bölümdeki kurtarma yöntemiyle eşleştir.',
      pairs: [['Load balancer', 'İkincil LB aktif olur (heartbeat ile fark edilir)'], ['Block server', 'Diğerleri yarım/bekleyen işleri alır'], ['Cloud storage bölgesi', 'Dosyalar başka bölgedeki replikadan okunur'],
        ['API sunucusu', 'LB trafiği diğer (stateless) API sunucularına yollar'], ['Metadata cache düğümü', 'Diğer replikalardan oku, yeni cache sunucusu getir'], ['DB master', 'Bir slave terfi eder, yeni slave kurulur'],
        ['DB slave', 'Okumalar başka slave’e, yerine yeni sunucu'], ['Notification sunucusu', 'İstemciler başka sunucuya yavaşça yeniden bağlanır'], ['Offline backup queue', 'Tüketiciler yedek kuyruğa yeniden abone olur']],
      explain: 'Ortak fikir: her bileşen yedekli; arıza tespit edilir ve iş bir kopyaya devredilir.' },
    { id: 'direct', after: 'direct-upload-alternative', type: 'choice', title: 'Mülakat sonu', q: 'Mülakatçı soruyor: “Neden dosyaları istemciden doğrudan bulut depolamaya yüklemiyorsunuz? Daha hızlı olmaz mı?”',
      options: ['Bulut depolama doğrudan yüklemeyi desteklemez', 'Daha hızlı olur ama bölme/sıkıştırma/şifreleme her platformda ayrı yazılmalı ve istemcide şifreleme güvenli değil', 'Doğrudan yükleme daha yavaştır', 'Block server’lar olmadan metadata tutulamaz'], answer: 1,
      explain: 'Takası söyle: tek aktarım hızlıdır; ama merkezi mantık daha az hata ve daha güvenli şifreleme demek.' },
    { id: 'presence', after: 'presence-service', type: 'choice', title: 'Evrim', q: 'Çevrimiçi/çevrimdışı mantığını notification sunucularından ayırıp presence service’e taşımanın kazancı nedir?',
      options: ['Bildirimler daha hızlı şifrelenir', 'Diğer servisler bu bilgiyi kolayca kullanabilir; sorumluluklar ayrışır', 'Long polling gereksiz olur', 'Metadata DB küçülür'], answer: 1,
      explain: 'Presence ayrı bir servis olunca başka özellikler de “kim çevrimiçi?” sorusunu tek yerden sorar.' },
    { id: 'evo', after: 'flows', type: 'order', title: 'Büyük resim', q: 'Tek sunucudan ayrık tasarıma evrimi sırala.',
      items: ['Tek sunucu: web + MySQL + 1TB disk', 'Disk doldu: depolamayı user_id ile shard’la', 'Veri kaybı korkusu: dosyaları S3’e taşı, iki coğrafi bölgede replike et', 'Load balancer ekle, web sunucularını yüke göre büyüt', 'Metadata DB’yi ayır: replication + sharding'],
      explain: 'Her adım bir öncekinin zayıf noktasını kapatıyor. Görev sekmesinde bu mimariyi bir gün boyunca işleteceksin!' },
    { id: 'trade', after: 'trade', type: 'choice', title: 'Son karar', q: 'Ekip “hepsi WebSocket olsun, NoSQL kullanalım, her kayıtta tüm dosyayı gönderelim” diyor. Bölüme göre hangi üçlü doğru?',
      options: ['WebSocket · NoSQL · tam dosya', 'Long polling · ilişkisel DB · delta sync + compression', 'Periyodik polling · NoSQL · delta sync', 'Long polling · NoSQL · tam dosya'], answer: 1,
      explain: 'Seyrek, tek yönlü bildirim → long polling; strong consistency → ACID’li ilişkisel DB; bant ve hız → delta sync + compression.' },
  ],
};
