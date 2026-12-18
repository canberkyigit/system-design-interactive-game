// Seviye 13: Arama otomatik tamamlama (autocomplete) — diyagramlar ve mini görevler. Metin içeriği data/ch13.json'dadır.
const N = (id, kind, x, y, label, sub) => ({ id, kind, x, y, label, sub });
const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166';

// --- Trie (Tablo 13-2): tree 10, try 29, true 35, toy 14, wish 25, win 50 ---
function trie6(withFreq) {
  const f = (w, n) => withFreq ? `${w} · ${n}` : w;
  return {
    nodes: [
      N('root', 'generic', 615, 60, 'kök', ''), N('t', 'generic', 410, 160, 't'), N('w', 'generic', 820, 160, 'w'),
      N('tr', 'generic', 250, 260, 'tr'), N('to', 'generic', 570, 260, 'to'), N('wi', 'generic', 820, 260, 'wi'),
      N('tre', 'generic', 90, 360, 'tre'), N('try', 'doc', 250, 360, f('try', 29)), N('tru', 'generic', 410, 360, 'tru'),
      N('toy', 'doc', 570, 360, f('toy', 14)), N('wis', 'generic', 740, 360, 'wis'), N('win', 'doc', 900, 360, f('win', 50)),
      N('tree', 'doc', 90, 460, f('tree', 10)), N('true', 'doc', 410, 460, f('true', 35)), N('wish', 'doc', 740, 460, f('wish', 25)),
    ],
    edges: [['root', 't'], ['root', 'w'], ['t', 'tr'], ['t', 'to'], ['w', 'wi'], ['tr', 'tre'], ['tr', 'try'], ['tr', 'tru'], ['to', 'toy'],
      ['wi', 'wis'], ['wi', 'win'], ['tre', 'tree'], ['tru', 'true'], ['wis', 'wish']],
  };
}

// --- 'b' ailesi trie'si (Şekil 13-8 / 13-13 fikri) ---
function trieB(withBet, beer = 10) {
  const nodes = [N('root', 'generic', 500, 60, 'kök', ''), N('b', 'generic', 500, 160, 'b'), N('be', 'doc', 500, 260, 'be · 15')];
  const edges = [['root', 'b'], ['b', 'be']];
  if (withBet) {
    nodes.push(N('bee', 'doc', 250, 360, 'bee · 20'), N('bes', 'generic', 500, 360, 'bes'), N('bet', 'doc', 750, 360, 'bet · 29'),
      N('beer', 'doc', 250, 460, `beer · ${beer}`), N('best', 'doc', 500, 460, 'best · 35'));
    edges.push(['be', 'bee'], ['be', 'bes'], ['be', 'bet'], ['bee', 'beer'], ['bes', 'best']);
  } else {
    nodes.push(N('bee', 'doc', 330, 360, 'bee · 20'), N('bes', 'generic', 670, 360, 'bes'),
      N('beer', 'doc', 330, 460, `beer · ${beer}`), N('best', 'doc', 670, 460, 'best · 35'));
    edges.push(['be', 'bee'], ['be', 'bes'], ['bee', 'beer'], ['bes', 'best']);
  }
  return { nodes, edges };
}

const NAIVE_FLOW = { name: 'Temel trie: "tr", k = 2', steps: [
  { from: 'root', to: 't', text: 'Adım 1 · O(p): prefix düğümünü bul. Kökten "t" dalına in…' },
  { from: 't', to: 'tr', text: '…sonra "r" dalına: "tr" düğümü bulundu.' },
  { from: 'tr', to: 'tre', text: 'Adım 2 · O(c): "tr" altındaki tüm alt ağaç dolaşılır.' },
  { from: 'tre', to: 'tree', text: 'Geçerli sorgu bulundu: tree · 10.' },
  { from: 'tr', to: 'try', text: 'Geçerli sorgu: try · 29.' },
  { from: 'tr', to: 'tru', text: 'Bir dal daha…' },
  { from: 'tru', to: 'true', text: 'Geçerli sorgu: true · 35.' },
  { from: 'tr', to: 'tr', text: 'Adım 3 · O(c log c): [true 35, try 29, tree 10] sıralanır, ilk 2 alınır → true, try.' },
] };
const OPT_FLOW = { name: 'Optimize trie: "tr"', color: GREEN, steps: [
  { from: 'root', to: 't', text: 'Prefix en fazla 50 karakter: bulma adımı sabit süreli, yani O(1).' },
  { from: 't', to: 'tr', text: '"tr" düğümüne varıldı.' },
  { from: 'tr', to: 'tr', text: 'Düğümde hazır duran liste [true 35, try 29, tree 10] aynen döner: O(1). Alt ağaç dolaşılmaz.' },
] };

const READ_PATH = { name: 'Okuma yolu', steps: [
  { from: 'u', to: 'u', text: 'Kullanıcı bir harf yazar. Tarayıcı önbelleğinde taze yanıt varsa sunucuya hiç gidilmez.' },
  { from: 'u', to: 'lb', text: 'Yoksa AJAX isteği (search?q=prefix) load balancer’a gider.' },
  { from: 'lb', to: 'api', text: 'LB isteği bir API sunucusuna yönlendirir.' },
  { from: 'api', to: 'filter', text: 'API sunucusu öneriyi filtre katmanı üzerinden ister.' },
  { from: 'filter', to: 'cache', text: 'Trie Cache bellekte: prefix düğümünün top 5 listesi anında okunur.' },
  { from: 'cache', to: 'tdb', text: 'Cache miss olursa veri Trie DB’den alınıp önbelleğe geri doldurulur.' },
  { from: 'api', to: 'u', text: 'En popüler 5 öneri döner ve tarayıcıda önbelleğe alınır.' },
] };
const WRITE_PATH = { name: 'Veri toplama yolu', color: GOLD, steps: [
  { from: 'u', to: 'logs', text: 'Aramalar (örnekleme ile) Analytics Logs’a sona ekleme biçiminde yazılır.' },
  { from: 'logs', to: 'agg', text: 'Aggregator’lar ham logu toplulaştırır: sorgu + hafta + frekans.' },
  { from: 'agg', to: 'aggd', text: 'Sonuç Aggregated Data tablosunda durur.' },
  { from: 'aggd', to: 'wk', text: 'Worker’lar haftalık asenkron işle trie’yi (top 5 listeleriyle) kurar.' },
  { from: 'wk', to: 'tdb', text: 'Kurulan trie Trie DB’ye yazılır.' },
  { from: 'tdb', to: 'cache', text: 'Trie Cache, DB’nin haftalık snapshot’ını belleğe alır.' },
] };

const INTRO = {
  title: 'Autocomplete: okuma yolu ve veri toplama yolu',
  nodes: [N('u', 'browser', 90, 260, 'Kullanıcı'), N('lb', 'lb', 250, 100), N('api', 'api', 410, 100, 'API sunucuları'), N('filter', 'limiter', 570, 100, 'Filtre'),
    N('cache', 'cache', 730, 100, 'Trie Cache'), N('tdb', 'db', 890, 260, 'Trie DB'),
    N('logs', 'doc', 250, 420, 'Analytics Logs'), N('agg', 'worker', 410, 420, 'Aggregator'), N('aggd', 'db', 570, 420, 'Aggregated'), N('wk', 'worker', 730, 420, 'Workers')],
  edges: [['u', 'lb'], ['lb', 'api'], ['api', 'filter'], ['filter', 'cache'], ['cache', 'tdb'], ['u', 'logs'], ['logs', 'agg'], ['agg', 'aggd'], ['aggd', 'wk'], ['wk', 'tdb']],
  flows: [READ_PATH, WRITE_PATH],
};

const UPDATE_FLOW = { name: 'beer: 10 → 30', color: GOLD, steps: [
  { from: 'beer', to: 'beer', text: 'Sorgu düğümünün frekansı değişir: beer 10 → 30.' },
  { from: 'beer', to: 'bee', text: 'Ebeveyn "bee": liste yeniden sıralanır → [beer 30, bee 20].' },
  { from: 'bee', to: 'be', text: '"be": [best 35, beer 30, bee 20, be 15]. Atalar çocukların top listesini taşır.' },
  { from: 'be', to: 'b', text: '"b": aynı yeni liste.' },
  { from: 'b', to: 'root', text: 'Köke kadar her ata güncellenir. "bes" ve "best" dalına dokunulmaz.' },
] };

const DELETE_DIAG = {
  nodes: [N('api', 'api', 110, 260, 'API sunucuları'), N('filter', 'limiter', 400, 260, 'Filtre katmanı'), N('cache', 'cache', 690, 120, 'Trie Cache'),
    N('tdb', 'db', 690, 400, 'Trie DB'), N('job', 'worker', 900, 260, 'Asenkron silme')],
  edges: [['api', 'filter'], ['filter', 'cache'], ['cache', 'tdb'], ['job', 'tdb']],
  flows: [
    { name: 'Filtreli okuma', steps: [
      { from: 'api', to: 'filter', text: 'API sunucusu "be" önerilerini ister.' },
      { from: 'filter', to: 'cache', text: 'Filtre katmanı Trie Cache’ten listeyi alır; listede yasaklı bir öneri var.' },
      { from: 'filter', to: 'filter', text: 'Kural eşleşir: yasaklı öneri listeden anında çıkarılır.' },
      { from: 'filter', to: 'api', text: 'Kullanıcıya yalnızca temiz öneriler gider.' }] },
    { name: 'Kalıcı silme', color: GOLD, steps: [
      { from: 'job', to: 'tdb', text: 'Arka planda iş, yasaklı sorguyu veritabanından fiziksel olarak siler (asenkron).' },
      { from: 'tdb', to: 'cache', text: 'Sonraki haftalık inşada trie temiz veriyle kurulur; öneri artık hiç yoktur.' }] }],
};

const SHARD_MAP = {
  nodes: [N('web', 'server', 110, 260, 'Web sunucusu'), N('smm', 'kv', 420, 110, 'Shard map manager', ''), N('s1', 'db', 790, 110, 'Shard 1', ''), N('s2', 'db', 790, 410, 'Shard 2', '')],
  edges: [['web', 'smm', 'hangi shard?'], ['web', 's1'], ['web', 's2']],
  flows: [
    { name: '"sun" isteği', steps: [
      { from: 'web', to: 'smm', text: '"sun" prefix’i için web sunucusu lookup DB’ye sorar.' },
      { from: 'smm', to: 'web', text: 'Geçmiş veriye göre "s" tek başına bir shard dolduruyor: Shard 1.' },
      { from: 'web', to: 's1', text: 'Veri Shard 1’den okunur.' }] },
    { name: '"zebra" isteği', color: GOLD, steps: [
      { from: 'web', to: 'smm', text: '"zebra" nerede?' },
      { from: 'smm', to: 'web', text: '"u"–"z" harflerinin toplam hacmi yaklaşık "s" kadar: hepsi Shard 2’de.' },
      { from: 'web', to: 's2', text: 'Veri Shard 2’den okunur. Shard’lar hacimce dengeli.' }] }],
};

export default {
  diagrams: {
    intro: INTRO,
    'autocomplete-estimation': {
      nodes: [N('b', 'browser', 140, 260, 'Arama kutusu'), N('api', 'api', 820, 260, 'Autocomplete API')],
      edges: [['b', 'api', 'her harf = 1 istek']],
      flows: [{ name: '"dinner" yazılırken', steps: ['d', 'di', 'din', 'dinn', 'dinne', 'dinner'].map((p, i) => ({ from: 'b', to: 'api', text: `${i + 1}. istek: search?q=${p}${i === 5 ? ' → tek kelime için 6 istek; ortalama sorgu ~20 karakter olduğundan ~20 istek.' : ''}` })) }],
    },
    'high-level-two-services': {
      nodes: [N('u', 'user', 100, 260, 'Kullanıcılar'), N('g', 'service', 450, 110, 'Data gathering'), N('q', 'search', 450, 410, 'Query service'), N('t', 'db', 820, 260, 'Frekans tablosu', 'query | frequency')],
      edges: [['u', 'g'], ['u', 'q'], ['g', 't'], ['q', 't']],
      flows: [
        { name: 'Toplama', color: GOLD, steps: [
          { from: 'u', to: 'g', text: 'Kullanıcı "twitch" arar.' }, { from: 'g', to: 't', text: 'Tabloya yeni satır: twitch · 1.' },
          { from: 'u', to: 'g', text: 'İki kişi "twitter" arar.' }, { from: 'g', to: 't', text: 'twitter · 1, sonra twitter · 2.' },
          { from: 'u', to: 'g', text: 'Biri "twillo" arar.' }, { from: 'g', to: 't', text: 'Son durum: twitch 1, twitter 2, twillo 1.' }] },
        { name: 'Sorgu: "tw"', steps: [
          { from: 'u', to: 'q', text: 'Kullanıcı "tw" yazdı.' },
          { from: 'q', to: 't', text: 'SQL: … WHERE query LIKE \'tw%\' ORDER BY frequency DESC LIMIT 5.' },
          { from: 't', to: 'q', text: 'Küçük veride iş görür; veri büyüyünce bu sorgu darboğaz olur.' },
          { from: 'q', to: 'u', text: 'En sık 5 terim döner.' }] }],
    },
    'trie-basics': { ...trie6(false), flows: [{ name: 'Ortak prefix paylaşımı', steps: [
      { from: 'root', to: 'root', text: 'Kök boş dizgiyi temsil eder.' },
      { from: 'root', to: 't', text: '"tree", "try", "true", "toy" hepsi aynı "t" düğümünden geçer.' },
      { from: 't', to: 'tr', text: '"tree", "try", "true" ayrıca "tr" prefix’ini paylaşır: harfler bir kez saklanır.' },
      { from: 'tr', to: 'try', text: 'Her düğüm bir prefix ya da tam bir kelimedir (try).' },
      { from: 'root', to: 'w', text: '"wish" ve "win" de "w" → "wi" yolunu ortak kullanır.' },
      { from: 'wi', to: 'win', text: 'Her düğümün en fazla 26 çocuğu olabilir; boş bağlantılar çizilmez.' }] }] },
    'trie-frequency': { ...trie6(true), flows: [{ name: 'Frekanslar yerleşiyor', color: GOLD, steps: [
      { from: 'tru', to: 'true', text: 'Tam sorgu düğümlerine frekans yazılır: true · 35.' },
      { from: 'tr', to: 'try', text: 'try · 29.' },
      { from: 'wi', to: 'win', text: 'win · 50: tablonun en popüler sorgusu.' },
      { from: 'tr', to: 'tr', text: 'Artık bir prefix altındaki sorgular popülerliğe göre karşılaştırılabilir.' }] }] },
    'topk-naive-algorithm': { ...trie6(true), flows: [NAIVE_FLOW] },
    'limit-prefix-length': { ...trie6(true), flows: [{ name: 'p ≤ 50', color: GREEN, steps: [
      { from: 'root', to: 't', text: 'Arama kutusuna roman yazan yok: prefix’e 50 karakter gibi bir tavan koymak güvenli.' },
      { from: 't', to: 'tr', text: 'En fazla 50 adım iner: "prefix’i bul" artık O(1).' }] }] },
    'cache-topk-per-node': { ...trieB(true), flows: [{ name: '"be" sorgusu', color: GREEN, steps: [
      { from: 'root', to: 'b', text: 'Kullanıcı "be" yazdı; düğüme iniyoruz.' },
      { from: 'b', to: 'be', text: '"be" düğümü bulundu.' },
      { from: 'be', to: 'be', text: 'Düğümde hazır liste: [best 35, bet 29, bee 20, be 15, beer 10] → doğrudan döner.' },
      { from: 'be', to: 'bee', text: 'Bedeli: "bee", "bes" gibi her düğüm de kendi listesini saklar. Alan karşılığında hız.' }] }] },
    'why-not-realtime-gathering': {
      nodes: [N('u', 'user', 100, 260, 'Milyarlarca sorgu'), N('q', 'search', 440, 110, 'Query service'), N('t', 'cache', 800, 110, 'Trie'),
        N('l', 'doc', 440, 410, 'Analytics Logs'), N('w', 'worker', 800, 410, 'Haftalık workers')],
      edges: [['u', 'q'], ['q', 't'], ['u', 'l'], ['l', 'w'], ['w', 't']],
      flows: [
        { name: 'Her sorguda güncelle', color: RED, steps: [
          { from: 'u', to: 'q', text: 'Her arama geldiğinde…' },
          { from: 'q', to: 't', text: '…trie’de frekans ve köke kadar top listeleri güncelleniyor. Okumalar yavaşlıyor!' },
          { from: 't', to: 't', text: 'Üstelik en popüler öneriler bir kez kurulunca pek değişmez: bu emek boşa.' }] },
        { name: 'Toplu (haftalık)', color: GREEN, steps: [
          { from: 'u', to: 'l', text: 'Sorgular sadece loglanır; okuma yolu etkilenmez.' },
          { from: 'l', to: 'w', text: 'Toplulaştırılmış veri haftada bir worker’lara gider.' },
          { from: 'w', to: 't', text: 'Yeni trie kurulur ve eskisinin yerine geçer.' }] }],
    },
    'gathering-pipeline': {
      nodes: [N('logs', 'doc', 110, 120, 'Analytics Logs', ''), N('agg', 'worker', 370, 120, 'Aggregators'), N('aggd', 'db', 630, 120, 'Aggregated Data'), N('wk', 'worker', 890, 120, 'Workers'),
        N('tdb', 'db', 890, 400, 'Trie DB'), N('cache', 'cache', 630, 400, 'Trie Cache')],
      edges: [['logs', 'agg'], ['agg', 'aggd'], ['aggd', 'wk'], ['wk', 'tdb'], ['tdb', 'cache', 'haftalık snapshot']],
      flows: [{ name: 'Haftalık boru hattı', color: GOLD, steps: [
        { from: 'logs', to: 'logs', text: 'Ham satırlar: (sorgu, zaman). Sadece sona eklenir, indeks yoktur.' },
        { from: 'logs', to: 'agg', text: 'Aggregator’lar logu işlenebilir biçime getirir. Gerçek zamanlı ürünlerde aralık kısa, çoğu üründe haftalık yeterli.' },
        { from: 'agg', to: 'aggd', text: 'Satır: sorgu · hafta başlangıcı · o haftaki toplam frekans.' },
        { from: 'aggd', to: 'wk', text: 'Worker’lar düzenli aralıklarla asenkron çalışır.' },
        { from: 'wk', to: 'tdb', text: 'Trie’yi kurup kalıcı depoya yazarlar.' },
        { from: 'tdb', to: 'cache', text: 'Dağıtık Trie Cache, hızlı okuma için trie’yi bellekte tutar.' }] }],
    },
    'trie-cache-db': {
      nodes: [N('wk', 'worker', 110, 260, 'Workers'), N('doc', 'doc', 470, 110, 'Document store', ''), N('kv', 'kv', 470, 410, 'Key-value store'), N('cache', 'cache', 860, 260, 'Trie Cache')],
      edges: [['wk', 'doc'], ['wk', 'kv'], ['doc', 'cache'], ['kv', 'cache']],
      flows: [
        { name: 'Seçenek 1: document', steps: [
          { from: 'wk', to: 'doc', text: 'Her hafta trie’nin snapshot’ı alınır, serileştirilir ve tek belge olarak saklanır.' },
          { from: 'doc', to: 'cache', text: 'Cache bu snapshot’ı belleğe yükler.' }] },
        { name: 'Seçenek 2: KV', color: GOLD, steps: [
          { from: 'wk', to: 'kv', text: 'Her prefix bir anahtar olur: "be".' },
          { from: 'wk', to: 'kv', text: 'Düğümdeki veri değer olur: [best 35, bee 20, be 15, beer 10].' },
          { from: 'wk', to: 'kv', text: '"bee" → [bee 20, beer 10], "bes" → [best 35] …' },
          { from: 'kv', to: 'cache', text: 'Okumada tek bir anahtar araması yeter: prefix → top k.' }] }],
    },
    'query-service-flow': {
      nodes: [N('u', 'browser', 90, 260, 'İstemci'), N('lb', 'lb', 270, 260), N('api', 'api', 470, 260, 'API sunucuları'), N('cache', 'cache', 720, 110, 'Trie Cache'), N('tdb', 'db', 880, 410, 'Trie DB')],
      edges: [['u', 'lb'], ['lb', 'api'], ['api', 'cache'], ['api', 'tdb'], ['tdb', 'cache', 'geri doldur']],
      flows: [
        { name: 'Cache hit', color: GREEN, steps: [
          { from: 'u', to: 'lb', text: '1. Sorgu load balancer’a gelir.' }, { from: 'lb', to: 'api', text: '2. LB bir API sunucusu seçer.' },
          { from: 'api', to: 'cache', text: '3. Trie verisi Trie Cache’ten alınır, öneriler oluşturulur.' }, { from: 'api', to: 'u', text: 'Öneriler milisaniyeler içinde döner.' }] },
        { name: 'Cache miss', color: RED, steps: [
          { from: 'api', to: 'cache', text: 'Cache sunucusu belleği doldu ya da çevrimdışı: veri yok.' },
          { from: 'api', to: 'tdb', text: '4. Veri Trie DB’den alınır.' },
          { from: 'tdb', to: 'cache', text: 'Önbelleğe geri doldurulur; aynı prefix için sonraki istekler cache’ten gelir.' },
          { from: 'api', to: 'u', text: 'Yanıt döner.' }] }],
    },
    'query-optimizations': {
      nodes: [N('b', 'browser', 120, 260, 'Tarayıcı', 'önbellekli'), N('api', 'api', 500, 260, 'API sunucuları'), N('logs', 'doc', 860, 410, 'Analytics Logs')],
      edges: [['b', 'api', 'AJAX'], ['api', 'logs', '1/N']],
      flows: [
        { name: 'İlk istek', steps: [
          { from: 'b', to: 'api', text: 'AJAX: sayfa yenilenmeden arka planda GET search?q=sys.' },
          { from: 'api', to: 'b', text: 'Yanıt başlığı: cache-control: private, max-age=3600 → yalnız bu kullanıcıya, 1 saat.' }] },
        { name: 'Bir saat içinde', color: GREEN, steps: [
          { from: 'b', to: 'b', text: 'Aynı prefix tekrar yazıldı: sonuç doğrudan tarayıcı önbelleğinden, sunucuya gidilmez.' }] },
        { name: 'Data sampling', color: GOLD, steps: [
          { from: 'b', to: 'api', text: 'Saniyede on binlerce istek…' },
          { from: 'api', to: 'logs', text: 'Her N istekten yalnızca 1’i loglanır: işlem gücü ve depolama tasarrufu.' }] }],
    },
    'trie-create-update': { ...trieB(false), flows: [UPDATE_FLOW] },
    'trie-delete-filter': DELETE_DIAG,
    'first-level-sharding': {
      nodes: [N('api', 'api', 120, 260, 'Uygulama'), N('h', 'hash', 400, 260, 'İlk harf'), N('s1', 'db', 760, 80, 'a – i'), N('s2', 'db', 760, 260, 'j – r'), N('s3', 'db', 760, 440, 's – z')],
      edges: [['api', 'h'], ['h', 's1'], ['h', 's2'], ['h', 's3']],
      flows: [
        { name: '3 sunucu', steps: [
          { from: 'api', to: 'h', text: '"dinner" prefix’i geldi; ilk karaktere bakılır.' },
          { from: 'h', to: 's1', text: '"d" → a–i aralığı.' },
          { from: 'api', to: 'h', text: '"twitch" geldi.' },
          { from: 'h', to: 's3', text: '"t" → s–z aralığı. Aynı mantıkla 26 sunucuya kadar bölünebilir.' }] },
        { name: 'Dengesizlik', color: RED, steps: [
          { from: 'h', to: 's1', text: '"c" ile başlayan kelime çok…' },
          { from: 'h', to: 's3', text: '…"x" ile başlayan çok az. Eşit harf aralıkları eşit yük demek değildir!' }] }],
    },
    'shard-map-manager': SHARD_MAP,
    'multi-language-country': {
      nodes: [N('tr', 'user', 100, 120, 'Ülke A'), N('jp', 'user', 100, 400, 'Ülke B'), N('c1', 'cdn', 460, 120, 'CDN', 'Ülke A trie’si'), N('c2', 'cdn', 460, 400, 'CDN', 'Ülke B trie’si'),
        N('b', 'worker', 840, 260, 'Trie inşası', 'ülke başına, Unicode')],
      edges: [['tr', 'c1'], ['jp', 'c2'], ['b', 'c1'], ['b', 'c2']],
      flows: [{ name: 'Ülkeye özel öneriler', steps: [
        { from: 'b', to: 'b', text: 'Düğümler Unicode karakter saklar: tüm dünya yazı sistemleri desteklenir.' },
        { from: 'b', to: 'c1', text: 'Her ülkenin popüler sorguları farklı: ülke başına ayrı trie kurulur…' },
        { from: 'b', to: 'c2', text: '…ve yanıt süresi için CDN’lerde saklanır.' },
        { from: 'tr', to: 'c1', text: 'Kullanıcı kendi ülkesinin trie’sinden, yakın CDN’den öneri alır.' }] }],
    },
    'trending-realtime': {
      nodes: [N('n', 'bell', 100, 260, 'Son dakika'), N('w', 'worker', 440, 110, 'Haftalık workers'), N('s', 'queue', 440, 410, 'Stream processing'), N('t', 'cache', 820, 260, 'Trie')],
      edges: [['n', 'w'], ['n', 's'], ['w', 't'], ['s', 't']],
      flows: [
        { name: 'Mevcut tasarım', color: RED, steps: [
          { from: 'n', to: 'w', text: 'Bir haber patladı, bir sorgu aniden popüler. Ama worker’ların sırası haftaya!' },
          { from: 'w', to: 't', text: 'Zamanı gelse bile trie’yi baştan kurmak çok uzun sürer.' }] },
        { name: 'Fikirler', color: GREEN, steps: [
          { from: 'n', to: 's', text: 'Veri sürekli akan bir stream olarak gelir; stream işleme sistemleri gerekir.' },
          { from: 's', to: 't', text: 'Sıralama modelinde yakın tarihli sorgulara daha çok ağırlık ver; sharding ile çalışma kümesini küçült.' }] }],
    },
    'flow:0': { ...INTRO, title: 'Okuma yolu', flows: [READ_PATH] },
    'flow:1': { ...INTRO, title: 'Veri toplama yolu', flows: [WRITE_PATH] },
    'flow:2': { ...trie6(true), flows: [NAIVE_FLOW] },
    'flow:3': { ...trie6(true), flows: [OPT_FLOW] },
    'flow:4': { ...trieB(false), flows: [UPDATE_FLOW] },
    'flow:5': DELETE_DIAG,
    'flow:6': SHARD_MAP,
  },

  interactions: [
    { id: 'scope', after: 'autocomplete-scope', type: 'buckets', title: 'Kapsamı netleştir', q: 'Mülakat diyaloğundan sonra hangi özellik kapsamda, hangisi dışarıda?',
      buckets: ['Kapsamda', 'Kapsam dışı'],
      items: [{ text: 'Sadece sorgunun başından eşleşme', bucket: 0 }, { text: '5 öneri döndürmek', bucket: 0 }, { text: 'Geçmiş sıklığa göre sıralama', bucket: 0 },
        { text: 'Sorgunun ortasından eşleşme', bucket: 1 }, { text: 'Yazım düzeltme (spell check)', bucket: 1 }, { text: 'Büyük harf ve özel karakterler', bucket: 1 }],
      explain: 'Kapsam: prefix eşleşme, 5 öneri, popülerliğe göre sıra, küçük harfli İngilizce, 10M DAU. Spell check ve özel karakter yok.' },
    { id: 'req', after: 'autocomplete-requirements', type: 'choice', title: 'Senaryo', q: 'Öneri listesi her harfte 250 ms sonra geliyor. Kullanıcı ne yaşar?',
      options: ['Hiçbir şey; 250 ms fark edilmez', 'Liste takılarak (stuttering) gelir; hedef 100 ms içinde yanıt', 'Öneriler alakasız olur', 'Sistem erişilemez hale gelir'], answer: 1,
      explain: 'Bölümde anılan bir mühendislik yazısına göre yanıt 100 ms’yi geçerse yazarken takılma hissedilir.' },
    { id: 'est', after: 'autocomplete-estimation', type: 'custom', title: 'Tahmin hesaplayıcı', q: 'Varsayımları değiştir, sonuçları izle. Sonra iki soruyu cevapla: "dinner" için kaç istek gider ve varsayılan değerlerle tepe QPS ne olur?',
      mount(el, api) {
        el.innerHTML = `<div class="sliders">
          <label>DAU (milyon) <b id="c13-dauv"></b><input id="c13-dau" type="range" min="1" max="50" value="10"></label>
          <label>Kişi başı arama / gün <b id="c13-sv"></b><input id="c13-s" type="range" min="1" max="30" value="10"></label>
          <label>Sorgu başına karakter (= istek = bayt) <b id="c13-cv"></b><input id="c13-c" type="range" min="5" max="40" value="20"></label>
          <label>Yeni sorgu oranı <b id="c13-nv"></b><input id="c13-n" type="range" min="5" max="50" step="5" value="20"></label></div>
          <div class="simhud" id="c13-out"></div>
          <div class="sliders"><label>"dinner" yazılırken kaç istek gider? <input id="c13-din" type="number" min="0" max="50" value="0"></label>
          <label>Varsayılanlarla tepe QPS? <select id="c13-peak"><option value="">Seç…</option><option>~12.000</option><option>~24.000</option><option>~48.000</option><option>~480.000</option></select></label></div>
          <button class="primary" id="c13-chk">Kontrol et</button>`;
        const $ = s => el.querySelector(s);
        const f = n => Math.round(n).toLocaleString('tr-TR');
        const draw = () => {
          const dau = +$('#c13-dau').value * 1e6, s = +$('#c13-s').value, c = +$('#c13-c').value, nr = +$('#c13-n').value / 100;
          $('#c13-dauv').textContent = $('#c13-dau').value + 'M'; $('#c13-sv').textContent = s; $('#c13-cv').textContent = c; $('#c13-nv').textContent = '%' + Math.round(nr * 100);
          const qps = dau * s * c / 86400, gb = dau * s * c * nr / 1e9; // ASCII: 1 karakter = 1 bayt
          $('#c13-out').innerHTML = '';
          [['QPS', '≈ ' + f(qps)], ['Tepe QPS (×2)', '≈ ' + f(qps * 2)], ['Günlük yeni veri', gb.toFixed(2).replace('.', ',') + ' GB']].forEach(([a, b]) => {
            const d = document.createElement('div'); d.className = 'stat'; const sm = document.createElement('small'); sm.textContent = a; const bb = document.createElement('b'); bb.textContent = b; d.append(sm, bb); $('#c13-out').append(d);
          });
        };
        ['#c13-dau', '#c13-s', '#c13-c', '#c13-n'].forEach(s => $(s).oninput = draw); draw();
        $('#c13-chk').onclick = () => {
          const din = +$('#c13-din').value, pk = $('#c13-peak').value;
          if (din !== 6) return api.fail('İstek sayısını yeniden say: d, di, din, dinn, dinne, dinner…');
          if (pk !== '~48.000') return api.fail('10M × 10 × 20 / 86.400 ≈ 23.000–24.000 QPS; tepe bunun iki katı.');
          api.solved('Harika: her harf bir istek (dinner → 6), QPS ≈ 24.000, tepe ≈ 48.000; günde ≈ 0,4 GB yeni veri.');
        };
      } },
    { id: 'freqtab', after: 'high-level-two-services', type: 'choice', title: 'Frekans tablosu', q: 'Boş tabloya sırayla "twitch", "twitter", "twitter", "twillo" gelirse tablo ne olur?',
      options: ['twitch 1, twitter 1, twillo 1', 'twitch 1, twitter 2, twillo 1', 'twitter 4', 'twitch 2, twitter 2'], answer: 1,
      explain: 'Her sorgu kendi satırının frekansını 1 artırır. Query service ise "tw" için LIKE + ORDER BY + LIMIT 5 çalıştırır; büyük veride bu darboğaz olur.' },
    { id: 'triebasic', after: 'trie-basics', type: 'choice', title: 'Ağacı oku', q: '"tree", "try", "true", "toy", "wish", "win" trie’sinde "tree" ile "true" hangi düğümleri ortak kullanır (kök dahil)?',
      options: ['Yalnızca kök', 'Kök, "t" ve "tr"', 'Kök, "t", "tr" ve "tre"', 'Hiçbirini'], answer: 1,
      explain: 'İkisi de t → tr yolundan geçer, sonra "tre" ve "tru" olarak ayrılır. Ortak prefix’ler bir kez saklanır.' },
    { id: 'naive', after: 'topk-naive-algorithm', type: 'custom', title: 'Adım adım top k', q: 'Prefix ve k seç, algoritmayı adım adım yürüt. 3. adımda geçerli sorguları büyükten küçüğe tıklayarak top k listesini sen kur.',
      mount(el, api) {
        const W = { tree: 10, try: 29, true: 35, toy: 14, wish: 25, win: 50 };
        el.innerHTML = `<div class="sliders"><label>Prefix <select id="c13n-p"><option>tr</option><option>t</option><option>w</option><option>wi</option></select></label>
          <label>k <select id="c13n-k"><option>2</option><option>3</option><option>5</option></select></label></div>
          <div class="simctl"><button class="primary" id="c13n-step">Adım 1 ›</button><button class="ghost" id="c13n-opt" disabled>Optimize et</button></div>
          <div class="verdict" id="c13n-out">Prefix ve k seç, sonra adımlara başla.</div><div class="pool" id="c13n-pool" style="margin-top:8px"></div><p class="muted" id="c13n-res"></p>`;
        const $ = s => el.querySelector(s);
        let step = 0, cands = [], picked = [], k = 2, p = 'tr';
        const reset = () => { step = 0; picked = []; $('#c13n-step').textContent = 'Adım 1 ›'; $('#c13n-step').disabled = false; $('#c13n-opt').disabled = true; $('#c13n-pool').innerHTML = ''; $('#c13n-res').textContent = ''; $('#c13n-out').textContent = 'Prefix ve k seç, sonra adımlara başla.'; };
        $('#c13n-p').onchange = reset; $('#c13n-k').onchange = reset;
        $('#c13n-step').onclick = () => {
          p = $('#c13n-p').value; k = +$('#c13n-k').value;
          if (step === 0) { $('#c13n-out').textContent = `Adım 1 · O(p): kökten ${[...p].map(c => '"' + c + '"').join(' → ')} dallarına inildi; "${p}" düğümü bulundu (p = ${p.length}).`; step = 1; $('#c13n-step').textContent = 'Adım 2 ›'; }
          else if (step === 1) {
            cands = Object.keys(W).filter(w => w.startsWith(p));
            $('#c13n-out').textContent = `Adım 2 · O(c): alt ağaç dolaşıldı, ${cands.length} geçerli sorgu bulundu: ${cands.map(w => w + ' ' + W[w]).join(', ')}.`;
            step = 2; $('#c13n-step').textContent = 'Adım 3 ›';
          } else if (step === 2) {
            step = 3; $('#c13n-step').disabled = true; const need = Math.min(k, cands.length);
            $('#c13n-out').textContent = `Adım 3 · O(c log c): sırala ve ilk ${need} sorguyu al. Kartlara büyükten küçüğe tıkla.`;
            const pool = $('#c13n-pool'); pool.innerHTML = '';
            [...cands].sort().forEach(w => { const b = document.createElement('button'); b.className = 'token'; b.textContent = `${w} · ${W[w]}`; b.onclick = () => {
              const want = [...cands].sort((a, c) => W[c] - W[a])[picked.length];
              if (w === want) { picked.push(w); b.classList.add('right'); b.disabled = true; if (picked.length === need) { $('#c13n-res').textContent = `Top ${k}: ${picked.map(x => x + ' ' + W[x]).join(', ')}. Toplam: O(p) + O(c) + O(c log c).`; $('#c13n-opt').disabled = false; } }
              else { b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 600); api.fail('Önce frekansı en yüksek olan kalan sorguyu seç.'); }
            }; pool.append(b); });
          }
        };
        $('#c13n-opt').onclick = () => { $('#c13n-out').textContent = `Optimize trie: "${p}" düğümü O(1)'de bulunur (p ≤ 50) ve düğümde saklı top listesi O(1)'de döner: ${picked.map(x => x + ' ' + W[x]).join(', ')}. Dolaşma ve sıralama yok!`; api.solved('Temel algoritma tüm alt ağacı dolaşıp sıralar; iki optimizasyonla aynı cevap O(1)’de gelir.'); };
      } },
    { id: 'plimit', after: 'limit-prefix-length', type: 'choice', title: 'Hızlı kontrol', q: 'Prefix uzunluğunu 50 karakterle sınırlamak neyi değiştirir?',
      options: ['Sıralama adımını O(1) yapar', '"Prefix’i bul" adımını O(p)’den O(1)’e indirir', 'Trie’nin boyutunu yarıya indirir', 'Cache miss’leri ortadan kaldırır'], answer: 1,
      explain: 'p küçük bir sabitle sınırlanınca prefix düğümüne iniş sabit süreli olur. Alt ağaç dolaşmayı ise ikinci optimizasyon çözer.' },
    { id: 'topkcost', after: 'cache-topk-per-node', type: 'choice', title: 'Trade-off', q: 'Her düğümde top 5 listesi saklamanın bedeli nedir ve neden ödemeye değer?',
      options: ['Bedeli yok', 'Çok daha fazla bellek/alan; ama hızlı yanıt çok önemli olduğu için değer', 'Doğruluk kaybı; ama hız için kabul edilir', 'Yazma işlemleri imkânsız hale gelir'], answer: 1,
      explain: 'Space-for-time: alan harcanır, sorgu süresi O(1)’e iner. 100 ms hedefi için iyi bir takas.' },
    { id: 'realtime', after: 'why-not-realtime-gathering', type: 'choice', title: 'Senaryo', q: 'Neden her aramada trie’yi anında güncellemiyoruz?',
      options: ['Trie güncellenemez bir yapıdır', 'Günde milyarlarca sorgu okuma yolunu yavaşlatır; üstelik top öneriler pek değişmez', 'Loglar indekssiz olduğu için', 'Tarayıcı önbelleği buna izin vermez'], answer: 1,
      explain: 'Bu iki sebeple veri log/analitik kaynağından toplu (ör. haftalık) işlenir. Gerçek zamanlılık ihtiyacı ürüne göre değişir.' },
    { id: 'pipe', after: 'gathering-pipeline', type: 'order', title: 'Boru hattını diz', q: 'Veri toplama boru hattının adımlarını sırala.',
      items: ['Analytics Logs: ham sorgu + zaman (append-only)', 'Aggregators: logu toplulaştır', 'Aggregated Data: sorgu · hafta · frekans', 'Workers: trie’yi kur', 'Trie DB: kalıcı depo', 'Trie Cache: haftalık snapshot bellekte'],
      explain: 'Ham veri → toplulaştırma → worker’lar → kalıcı DB → bellekteki cache. Okuma yolu bu sürecin hiçbir adımını beklemez.' },
    { id: 'kv', after: 'trie-cache-db', type: 'match', title: 'Trie → KV tablosu', q: 'Trie: be 15, bee 20, beer 10, best 35 (bes ara düğüm). Her prefix anahtarını değeriyle (top listesi) eşleştir.',
      pairs: [['be', '[best 35, bee 20, be 15, beer 10]'], ['bee', '[bee 20, beer 10]'], ['beer', '[beer 10]'], ['bes', '[best 35]']],
      explain: 'Her prefix bir anahtar, düğümdeki top listesi değer. ("b" anahtarı da "be" ile aynı listeyi taşır; "best" → [best 35].)' },
    { id: 'miss', after: 'query-service-flow', type: 'choice', title: 'Cache miss', q: 'Trie Cache’te veri bulunamadı. Doğru davranış hangisi?',
      options: ['Kullanıcıya boş liste dön', 'Veriyi Trie DB’den al ve cache’e geri doldur; sonraki aynı prefix istekleri cache’ten gelsin', 'Trie’yi baştan kur', 'İsteği reddet'], answer: 1,
      explain: 'Miss genelde cache sunucusunun belleği dolunca ya da sunucu çevrimdışıyken olur; replenish ile cache tekrar ısınır.' },
    { id: 'hdr', after: 'query-optimizations', type: 'custom', title: 'Yanıt başlığını çöz', q: 'Autocomplete yanıtı şu başlıkla geliyor: cache-control: private, max-age=3600. İki parçanın anlamını seç; sonra AJAX ve örnekleme ayarlarını dene.',
      mount(el, api) {
        el.innerHTML = `<div class="verdict" style="font-family:var(--mono)">cache-control: private, max-age=3600</div>
          <div class="sliders"><label>"private" ne demek? <select id="c13h-p"><option value="">Seç…</option><option value="a">Sonuç tek kullanıcıya özel; paylaşılan önbellekte saklanmamalı</option><option value="b">Sonuç şifrelidir</option><option value="c">Yalnızca sunucu önbelleğinde saklanır</option></select></label>
          <label>"max-age=3600" ne demek? <select id="c13h-m"><option value="">Seç…</option><option value="a">3600 milisaniye</option><option value="b">3600 saniye = 1 saat geçerli</option><option value="c">3600 istek boyunca geçerli</option></select></label></div>
          <div class="sliders"><label style="display:flex;gap:8px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="c13h-ajax" checked style="width:24px;height:24px;flex:none"> <span>AJAX ile iste</span></label>
          <label>Data sampling: her N istekten 1’i loglanır, N = <b id="c13h-nv">10</b><input id="c13h-n" type="range" min="1" max="100" value="10"></label></div>
          <div class="verdict" id="c13h-out"></div><button class="primary" id="c13h-chk">Kontrol et</button>`;
        const $ = s => el.querySelector(s);
        const draw = () => { const n = +$('#c13h-n').value; $('#c13h-nv').textContent = n;
          const ajax = $('#c13h-ajax').checked;
          $('#c13h-out').textContent = (ajax ? 'AJAX açık: öneriler sayfa yenilenmeden gelir. ' : 'AJAX kapalı: her harfte tüm sayfa yenilenir; kullanıcı yazarken ekran yanıp söner! ') +
            `Örnekleme: 48.000 QPS’in yalnızca ${Math.round(48000 / n).toLocaleString('tr-TR')} tanesi/sn loglanıyor (%${(100 / n).toFixed(n > 30 ? 1 : 0)}).`;
          $('#c13h-out').style.opacity = ajax ? 1 : .55; };
        $('#c13h-n').oninput = draw; $('#c13h-ajax').onchange = draw; draw();
        $('#c13h-chk').onclick = () => {
          if ($('#c13h-p').value !== 'a') return api.fail('"private": yanıt tek kullanıcıya aittir; ortak (shared) önbelleklerde saklanmamalı.');
          if ($('#c13h-m').value !== 'b') return api.fail('max-age birimi saniyedir.');
          api.solved('Öneriler 1 saat boyunca bu kullanıcının tarayıcısında kalır; aynı prefix sunucuya hiç gitmeden gösterilir.');
        };
      } },
    { id: 'upd', after: 'trie-create-update', type: 'custom', title: 'Güncellemeyi yay', q: '"beer" 10’dan 30’a çıktı. Hangi düğümlerin top listesi değişmeli? Düğümleri aç/kapat, sonra kontrol et.',
      mount(el, api) {
        const nodes = ['b', 'be', 'bee', 'beer', 'bes', 'best'], want = new Set(['b', 'be', 'bee', 'beer']), on = new Set(['beer']);
        el.innerHTML = `<p class="muted">Başlangıç listeleri — b ve be: [best 35, bee 20, be 15, beer 10] · bee: [bee 20, beer 10] · bes: [best 35]</p>
          <div class="pool" id="c13u-pool"></div><div class="simctl"><button class="primary" id="c13u-chk">Kontrol et</button></div><div class="verdict" id="c13u-out" hidden></div>
          <div id="c13u-q2" hidden><p><b>Son soru:</b> "be" düğümünün yeni listesi hangisi?</p><div class="pool" id="c13u-opts"></div></div>`;
        const $ = s => el.querySelector(s);
        nodes.forEach(n => { const b = document.createElement('button'); b.className = 'token'; b.textContent = n; b.setAttribute('aria-pressed', on.has(n)); if (on.has(n)) b.classList.add('sel');
          b.onclick = () => { if (on.has(n)) on.delete(n); else on.add(n); b.classList.toggle('sel', on.has(n)); b.setAttribute('aria-pressed', on.has(n)); b.classList.remove('right', 'wrong'); }; $('#c13u-pool').append(b); });
        $('#c13u-chk').onclick = () => {
          const ok = nodes.every(n => on.has(n) === want.has(n));
          [...$('#c13u-pool').children].forEach(b => { const n = b.textContent; b.classList.toggle('right', on.has(n) === want.has(n)); b.classList.toggle('wrong', on.has(n) !== want.has(n)); });
          if (!ok) return api.fail('Kural: güncellenen düğüm ve köke kadar tüm ataları. Kardeş dal (bes, best) etkilenmez.');
          const out = $('#c13u-out'); out.hidden = false; out.textContent = 'Doğru küme: beer → bee → be → b (ve kök). bee artık [beer 30, bee 20].';
          $('#c13u-q2').hidden = false; const box = $('#c13u-opts'); box.innerHTML = '';
          ['[best 35, bee 20, be 15, beer 10]', '[beer 30, best 35, bee 20, be 15]', '[best 35, beer 30, bee 20, be 15]'].forEach((t, i) => { const b = document.createElement('button'); b.className = 'token'; b.textContent = t;
            b.onclick = () => { if (i === 2) { b.classList.add('right'); api.solved('Liste frekansa göre azalan sırada kalmalı: best 35, beer 30, bee 20, be 15. Bu yavaş işlem yüzünden genelde haftalık yeniden inşa tercih edilir.'); } else { b.classList.add('wrong'); api.fail(i === 0 ? 'Bu eski liste; beer artık 30.' : 'Sıralama frekansa göre: 35 > 30.'); } }; box.append(b); });
        };
      } },
    { id: 'filter', after: 'trie-delete-filter', type: 'choice', title: 'Filtre nerede?', q: 'Nefret söylemi içeren bir öneri hemen kaybolmalı. En doğru yaklaşım?',
      options: ['Trie’yi hemen baştan kurmak', 'Trie Cache’in önüne bir filtre katmanı koymak ve sorguyu DB’den asenkron silmek', 'Kullanıcının tarayıcısında gizlemek', 'Bir sonraki haftayı beklemek'], answer: 1,
      explain: 'Filtre katmanı kurallara göre anında süzer; fiziksel silme asenkron olur ve sonraki inşa temiz veriyle yapılır.' },
    { id: 'split', after: 'first-level-sharding', type: 'custom', title: 'Alfabeyi böl', q: 'Her turda yeni shard’ın başladığı harflere tıkla. Seçtiklerin aralıkları oluşturur.',
      mount(el, api) {
        const AL = 'abcdefghijklmnopqrstuvwxyz'.split('');
        const ROUNDS = [
          { t: 'Tur 1: 2 sunucu — ilk harfe göre eşit böl.', units: AL, want: ['n'] },
          { t: 'Tur 2: 3 sunucu — ilk harfe göre eşit böl.', units: AL, want: ['j', 's'] },
          { t: 'Tur 3: "a" ile başlayan sorgular 4 sunucuya — ikinci harfe göre böl.', units: AL.map(c => 'a' + c), want: ['ah', 'ao', 'av'] },
        ];
        let r = 0; const sel = new Set();
        el.innerHTML = `<p id="c13s-t"></p><div class="pool" id="c13s-pool"></div><p class="muted" id="c13s-r"></p><div class="simctl"><button class="primary" id="c13s-chk">Kontrol et</button></div>
          <div id="c13s-q" hidden><p><b>Son soru:</b> Geçmiş veriye göre "s" ile başlayan sorgu sayısı, "u"–"z" toplamına yakın. İki shard nasıl olmalı?</p><div class="pool" id="c13s-o"></div></div>`;
        const $ = s => el.querySelector(s);
        const draw = () => {
          const R = ROUNDS[r]; $('#c13s-t').textContent = R.t; const pool = $('#c13s-pool'); pool.innerHTML = '';
          R.units.forEach((u, i) => { const b = document.createElement('button'); b.className = 'token' + (sel.has(u) ? ' sel' : ''); b.textContent = u; b.style.minWidth = '44px'; b.style.minHeight = '44px'; b.disabled = i === 0;
            b.onclick = () => { sel.has(u) ? sel.delete(u) : sel.add(u); draw(); }; pool.append(b); });
          const cuts = R.units.map((u, i) => sel.has(u) ? i : -1).filter(i => i > 0); const b = [0, ...cuts, R.units.length];
          $('#c13s-r').textContent = 'Aralıklar: ' + b.slice(0, -1).map((s, i) => R.units[s] + '–' + R.units[b[i + 1] - 1]).join(' | ');
        };
        draw();
        $('#c13s-chk').onclick = () => {
          const R = ROUNDS[r]; const ok = R.want.length === sel.size && R.want.every(w => sel.has(w));
          if (!ok) return api.fail(r === 2 ? 'İpucu: aa–ag, ah–an, ao–au, av–az.' : `İpucu: ${R.want.length + 1} eşit parça; 26 harfi böl.`);
          r++; sel.clear();
          if (r < ROUNDS.length) { api.toast('Doğru! Sıradaki tura geçtin.'); draw(); return; }
          $('#c13s-pool').innerHTML = ''; $('#c13s-t').textContent = 'Birinci ve ikinci seviye sharding tamam.'; $('#c13s-r').textContent = ''; $('#c13s-chk').hidden = true; $('#c13s-q').hidden = false;
          ['a–m ve n–z', '"s" tek başına bir shard, "u"–"z" bir shard', 'Her harfe bir shard (26 shard)'].forEach((t, i) => { const b = document.createElement('button'); b.className = 'token'; b.textContent = t;
            b.onclick = () => { if (i === 1) { b.classList.add('right'); api.solved('Eşit harf aralıkları dengesizdir ("c" ≫ "x"). Geçmiş hacme göre bölmek ve bunu shard map manager’da tutmak yükü dengeler.'); } else { b.classList.add('wrong'); api.fail('Hacimleri eşitlemeyi düşün: harf sayısı değil, sorgu hacmi önemli.'); } }; $('#c13s-o').append(b); });
        };
      } },
    { id: 'smm', after: 'shard-map-manager', type: 'choice', title: 'Hızlı kontrol', q: 'Shard map manager’ın görevi nedir?',
      options: ['Trie’yi haftalık kurmak', 'Bir prefix’in hangi shard’da durduğunu söyleyen lookup veritabanını tutmak', 'Yasaklı önerileri süzmek', 'Logları örneklemek'], answer: 1,
      explain: 'Web sunucuları önce "hangi shard?" diye sorar, sonra veriyi o shard’dan okur. Aralıklar geçmiş dağılıma göre belirlenir.' },
    { id: 'lang', after: 'multi-language-country', type: 'match', title: 'Wrap-up eşleştir', q: 'Mülakatçının ek sorusunu doğru cevapla eşleştir.',
      pairs: [['İngilizce dışı diller?', 'Trie düğümlerinde Unicode karakter sakla'], ['Ülkeye göre farklı popüler sorgular?', 'Ülke başına ayrı trie kur, CDN’de sakla'], ['Anlık trend sorgular?', 'Stream processing ve yakın tarihe ağırlık veren sıralama']],
      explain: 'Wrap-up soruları tasarımı genişletmeyi ölçer; çekirdek mimari aynı kalır.' },
    { id: 'trend', after: 'trending-realtime', type: 'choice', title: 'Senaryo', q: 'Hangisi trend sorgular için bölümde verilen fikirlerden biri DEĞİLDİR?',
      options: ['Sharding ile çalışma kümesini küçültmek', 'Sıralama modelinde yakın tarihli sorgulara daha fazla ağırlık', 'Veriyi stream olarak işlemek', 'Worker’ları ayda bir çalıştırmak'], answer: 3,
      explain: 'Sorun zaten worker’ların seyrek çalışması ve inşanın uzun sürmesi. Diğer üçü bölümün önerdiği fikirlerdir.' },
    { id: 'readorder', after: 'flows', type: 'order', title: 'Okuma yolunu diz', q: 'Kullanıcı bir harf yazdığında (tarayıcı önbelleğinde sonuç yokken) olanları sırala.',
      items: ['Tarayıcı AJAX isteği gönderir', 'Load balancer isteği bir API sunucusuna verir', 'API sunucusu filtre katmanı üzerinden Trie Cache’e sorar', 'Miss ise Trie DB’den alıp cache’e geri doldurur', 'Top 5 öneri döner ve tarayıcıda önbelleğe alınır'],
      explain: 'Hızın sırrı: tarayıcı önbelleği, bellekteki trie ve düğümde hazır top listeleri.' },
  ],
};
