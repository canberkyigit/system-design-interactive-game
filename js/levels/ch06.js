// Seviye 6: Key-value store. Diyagramlar ve mini görevler. Metin içeriği data/ch06.json'dadır.
const U = (id, x, y, label) => ({ id, kind: 'user', x, y, label });
const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166';

// 8 sunuculu halka (kitaptaki s0…s7 dizilimi, saat yönünde)
function ringNodes(prefix = 's', cx = 500, cy = 265, rx = 330, ry = 195, subs = {}) {
  return Array.from({ length: 8 }, (_, i) => {
    const a = i * Math.PI / 4;
    return { id: prefix + i, kind: 'server', x: Math.round(cx + rx * Math.sin(a)), y: Math.round(cy - ry * Math.cos(a)), label: prefix + i, sub: subs[i] };
  });
}
const ringEdges = (prefix = 's') => Array.from({ length: 8 }, (_, i) => ({ from: prefix + i, to: prefix + ((i + 1) % 8), dashed: true }));
const DCSUB = { 0: 'DC-A', 1: 'DC-B', 2: 'DC-C', 3: 'DC-A', 4: 'DC-B', 5: 'DC-C', 6: 'DC-A', 7: 'DC-B' };

const WRITE_PATH = {
  title: 'Bir node içinde yazma yolu',
  groups: [{ label: 'Tek bir node (sunucu)', x: 230, y: 30, w: 750, h: 470 }],
  nodes: [U('c', 100, 265, 'İstemci'), { id: 'log', kind: 'doc', x: 380, y: 130, label: 'Commit log', sub: 'disk · kalıcı' }, { id: 'mem', kind: 'cache', x: 610, y: 265, label: 'Memory cache', sub: 'bellek' },
    { id: 'sst', kind: 'storage', x: 840, y: 400, label: 'SSTable', sub: 'disk · sıralı' }],
  edges: [['c', 'log', '1'], ['log', 'mem', '2'], ['mem', 'sst', '3 flush']],
  flows: [{ name: 'put(key, value)', steps: [
    { from: 'c', to: 'log', text: '1. İstek önce diskteki commit log dosyasına eklenir. Node çökse bile bu kayıttan geri dönülür.' },
    { from: 'log', to: 'mem', text: '2. Veri bellekteki memory cache’e yazılır; okumalar buradan çok hızlı karşılanır.' },
    { from: 'mem', to: 'mem', text: 'Memory cache dolmaya başlar ya da belirlenen eşiğe yaklaşır…' },
    { from: 'mem', to: 'sst', text: '3. …ve içerik diske, sıralı <key, value> çiftlerinden oluşan bir SSTable olarak flush edilir.' }] }],
};

const READ_PATH = {
  title: 'Bir node içinde okuma yolu',
  groups: [{ label: 'Tek bir node', x: 240, y: 30, w: 740, h: 480 }],
  nodes: [U('c', 100, 265, 'İstemci'), { id: 'mem', kind: 'cache', x: 380, y: 120, label: 'Memory cache' }, { id: 'bf', kind: 'search', x: 380, y: 410, label: 'Bloom filter' },
    { id: 't1', kind: 'storage', x: 640, y: 140, label: 'SSTable 1' }, { id: 't2', kind: 'storage', x: 840, y: 280, label: 'SSTable 2' }, { id: 't3', kind: 'storage', x: 640, y: 420, label: 'SSTable 3' }],
  edges: [['c', 'mem'], ['mem', 'bf', 'yoksa'], ['bf', 't2', 'olabilir'], { from: 'bf', to: 't1', dashed: true }, { from: 'bf', to: 't3', dashed: true }, ['t2', 'c']],
  flows: [
    { name: 'Bellekte var (hit)', color: GREEN, steps: [
      { from: 'c', to: 'mem', text: 'Node önce verinin memory cache’te olup olmadığına bakar.' },
      { from: 'mem', to: 'c', text: 'Bellekte bulundu: disk hiç kullanılmadan sonuç döner.' }] },
    { name: 'Bellekte yok (miss)', steps: [
      { from: 'c', to: 'mem', text: '1. Memory cache kontrol edilir: anahtar orada yok.' },
      { from: 'mem', to: 'bf', text: '2. Diske gidilecek; ama yüzlerce SSTable olabilir. Önce bloom filter’a sorulur.' },
      { from: 'bf', to: 't2', text: '3. Bloom filter: “Bu anahtar yalnızca SSTable 2’de olabilir.” 1 ve 3 hiç taranmaz.' },
      { from: 't2', to: 't2', text: '4. SSTable 2 sonucu bulur ve döner.' },
      { from: 't2', to: 'c', text: '5. Sonuç istemciye iletilir.' }] }],
};

const GOSSIP = {
  title: 'Gossip ile arıza tespiti',
  nodes: [{ id: 's0', kind: 'node', x: 170, y: 110, label: 's0' }, { id: 's1', kind: 'node', x: 500, y: 70, label: 's1' }, { id: 's2', kind: 'node', x: 830, y: 110, label: 's2', sub: 'sessiz…' },
    { id: 's3', kind: 'node', x: 830, y: 410, label: 's3' }, { id: 's4', kind: 'node', x: 500, y: 460, label: 's4' }, { id: 's5', kind: 'node', x: 170, y: 410, label: 's5' },
    { id: 'm', kind: 'doc', x: 500, y: 265, label: 'Üyelik listesi', sub: 'üye ID + heartbeat' }],
  edges: [{ from: 's0', to: 's1', dashed: true }, { from: 's1', to: 's4', dashed: true }, { from: 's0', to: 's3', dashed: true }, { from: 's3', to: 's5', dashed: true }, { from: 's0', to: 'm', dashed: true }],
  flows: [
    { name: 'Gossip turu', steps: [
      { from: 's0', to: 's0', text: 'Her node kendi heartbeat sayacını periyodik olarak bir artırır.' },
      { from: 's0', to: 's1', text: 's0, üyelik listesini rastgele seçtiği birkaç node’a (ör. s1) gönderir.' },
      { from: 's1', to: 's4', text: 's1 de listeyi başka rastgele node’lara yayar; bilgi dedikodu gibi dalga dalga ilerler.' },
      { from: 's4', to: 's4', text: 'Alan node, her üye için daha büyük sayacı alıp listesini günceller.' }] },
    { name: 's2 sustu', color: RED, steps: [
      { from: 's0', to: 'm', text: 's0 listesine bakar: s2’nin sayacı uzun süredir artmıyor.' },
      { from: 's0', to: 's3', text: 's0 tek başına karar vermez; s2 bilgisini içeren heartbeat’leri rastgele node’lara yollar.' },
      { from: 's3', to: 's5', text: 'Diğer node’lar da s2’nin sayacının donduğunu doğrular (en az iki bağımsız kaynak).' },
      { from: 's2', to: 's2', text: 's2 “down” işaretlenir ve bu bilgi tüm kümeye yayılır.' }] },
    { name: 'All-to-all (kıyas)', color: GOLD, steps: [
      { from: 's0', to: 's1', text: 'Basit alternatif: herkes herkese heartbeat yollar…' },
      { from: 's0', to: 's3', text: '…n node için ~n² mesaj demek. Az node’da çalışır, büyük kümede verimsiz.' },
      { from: 's1', to: 's4', text: 'Gossip ise her turda yalnızca birkaç rastgele hedefle aynı bilgiyi yayar.' }] }],
};

const HINTED = {
  title: 'Sloppy quorum ve hinted handoff',
  nodes: [U('c', 120, 420, 'İstemci'), { id: 'co', kind: 'node', x: 500, y: 420, label: 'Coordinator' },
    { id: 's0', kind: 'server', x: 170, y: 120, label: 's0' }, { id: 's1', kind: 'server', x: 390, y: 120, label: 's1' }, { id: 's2', kind: 'server', x: 610, y: 120, label: 's2' }, { id: 's3', kind: 'server', x: 830, y: 120, label: 's3', sub: 'halkada sıradaki' }],
  edges: [['c', 'co'], ['co', 's0'], ['co', 's1'], ['co', 's2'], { from: 'co', to: 's3', dashed: true }, { from: 's3', to: 's2', label: 'handoff', dashed: true }],
  flows: [
    { name: 'Normal (N=3)', steps: [
      { from: 'c', to: 'co', text: 'put(key0) coordinator’a gelir. Replika listesi: s0, s1, s2.' },
      { from: 'co', to: 's0', text: 'Kopya s0’a…' }, { from: 'co', to: 's1', text: '…s1’e…' }, { from: 'co', to: 's2', text: '…ve s2’ye gider.' }] },
    { name: 's2 çöktü', color: RED, steps: [
      { from: 's2', to: 's2', text: 'Gossip s2’nin erişilemediğini tespit etti.' },
      { from: 'co', to: 's0', text: 'Sloppy quorum: halkadaki ilk sağlıklı sunucular seçilir; s0…' },
      { from: 'co', to: 's1', text: '…s1…' },
      { from: 'co', to: 's3', text: '…ve s2 yerine s3. s3 veriyi “aslında s2’nin” ipucuyla (hint) geçici olarak tutar.' }] },
    { name: 's2 geri döndü', color: GREEN, steps: [
      { from: 's2', to: 's2', text: 's2 yeniden çevrimiçi.' },
      { from: 's3', to: 's2', text: 'Hinted handoff: s3, s2 adına tuttuğu değişiklikleri ona geri iter ve tutarlılık sağlanır.' }] }],
};

const MERKLE = {
  title: 'Merkle tree karşılaştırması (Sunucu 1 | Sunucu 2)',
  nodes: [{ id: 'r', kind: 'hash', x: 500, y: 70, label: 'Kök', sub: '5357 | 9213' },
    { id: 'l', kind: 'hash', x: 270, y: 240, label: 'Sol', sub: '3545 | 3545' }, { id: 'rr', kind: 'hash', x: 730, y: 240, label: 'Sağ', sub: '4603 | 2960' },
    { id: 'b1', kind: 'storage', x: 120, y: 420, label: 'Kova 1–3', sub: '6901 | 6901' }, { id: 'b2', kind: 'storage', x: 380, y: 420, label: 'Kova 4–6', sub: '6773 | 6773' },
    { id: 'b3', kind: 'storage', x: 620, y: 420, label: 'Kova 7–9', sub: '8601 | 7975' }, { id: 'b4', kind: 'storage', x: 880, y: 420, label: 'Kova 10–12', sub: '7812 | 7812' }],
  edges: [['r', 'l'], ['r', 'rr'], ['l', 'b1'], ['l', 'b2'], ['rr', 'b3'], ['rr', 'b4']],
  flows: [{ name: 'Farkı bul', steps: [
    { from: 'r', to: 'r', text: 'Kök hash’leri karşılaştır: 5357 ≠ 9213. Veri bir yerde farklı.' },
    { from: 'r', to: 'l', text: 'Sol çocuk: 3545 = 3545. Bu daldaki 6 anahtar aynı; aşağı inmeye gerek yok.' },
    { from: 'r', to: 'rr', text: 'Sağ çocuk: 4603 ≠ 2960. Fark bu dalda.' },
    { from: 'rr', to: 'b3', text: 'Kova 7–9: 8601 ≠ 7975. Sunucu 2’de anahtar 8 eksik!' },
    { from: 'rr', to: 'b4', text: 'Kova 10–12: 7812 = 7812, aynı.' },
    { from: 'b3', to: 'b3', text: 'Yalnızca kova 7–9 senkronlanır. Taşınan veri, toplam veriyle değil farkla orantılı.' }] }],
};

export default {
  diagrams: {
    intro: {
      title: 'Anahtar Kasası: coordinator’lı merkeziyetsiz halka',
      groups: [{ label: 'Consistent hashing halkası', x: 300, y: 20, w: 680, h: 490 }],
      nodes: [U('c', 110, 265, 'İstemci'), ...ringNodes('n', 640, 265, 270, 190).map(n => ({ ...n, kind: 'node' }))],
      edges: [['c', 'n6', 'get / put'], ...ringEdges('n').map(e => ({ ...e })), ['n6', 'n0'], ['n6', 'n1'], ['n6', 'n2']],
      flows: [{ name: 'Bir put isteği', steps: [
        { from: 'c', to: 'n6', text: 'İstemci yalnızca iki API bilir: put(key, value) ve get(key). İstek n6’ya gelir; n6 bu istek için coordinator olur.' },
        { from: 'n6', to: 'n0', text: 'Anahtar halkaya hash’lenir; saat yönündeki ilk N=3 node replikadır: n0…' },
        { from: 'n6', to: 'n1', text: '…n1…' },
        { from: 'n6', to: 'n2', text: '…ve n2. Coordinator W kadar onay gelince başarı döner (quorum).' },
        { from: 'n1', to: 'n6', text: 'Bir node çökerse gossip fark eder; sloppy quorum ve hinted handoff işi devralır.' },
        { from: 'n6', to: 'c', text: 'Her node aynı görevleri taşır: tek hata noktası (SPOF) yok.' }] }],
    },
    'kv-basics': {
      nodes: [U('c', 120, 265, 'Uygulama'), { id: 'api', kind: 'api', x: 450, y: 265, label: 'KV API', sub: 'put / get' }, { id: 'kv', kind: 'kv', x: 820, y: 265, label: 'Key → value', sub: '145→ece · 147→mert' }],
      edges: [['c', 'api'], ['api', 'kv']],
      flows: [
        { name: 'put', steps: [
          { from: 'c', to: 'api', text: 'put(160, "selin"): anahtar benzersiz, değer opak bir kutu.' },
          { from: 'api', to: 'kv', text: 'Store değerin içine bakmaz; 160 anahtarının altına olduğu gibi saklar.' }] },
        { name: 'get', color: GREEN, steps: [
          { from: 'c', to: 'api', text: 'get(147): değere yalnızca anahtarla ulaşılır. Tablo, JOIN, şema yok.' },
          { from: 'kv', to: 'c', text: '"mert" döner. Kısa anahtarlar daha hızlıdır.' }] }],
    },
    'single-server-kv': {
      nodes: [U('c', 120, 265, 'İstemci'), { id: 's', kind: 'server', x: 480, y: 265, label: 'Tek sunucu', sub: 'bellekte hash table' }, { id: 'd', kind: 'storage', x: 840, y: 265, label: 'Disk', sub: 'soğuk veri' }],
      edges: [['c', 's'], ['s', 'd', 'az kullanılan']],
      flows: [{ name: 'Tek sunucunun sınırı', steps: [
        { from: 'c', to: 's', text: 'Her şey bellekteki bir hash table’da: basit ve çok hızlı.' },
        { from: 's', to: 's', text: 'Veri büyüdükçe bellek dolar. İlk hile: veriyi sıkıştır (compression).' },
        { from: 's', to: 'd', text: 'İkinci hile: sık kullanılanı bellekte tut, gerisini diske at.' },
        { from: 's', to: 's', text: 'Yine de tek makine çabucak tavana vurur → dağıtık tasarım gerekir.' }] }],
    },
    'distributed-hash-table': {
      nodes: [U('c', 110, 265, 'İstemci'), { id: 'h', kind: 'hash', x: 360, y: 265, label: 'hash(key)' },
        { id: 'a', kind: 'server', x: 650, y: 70, label: 'Parça A' }, { id: 'b', kind: 'server', x: 860, y: 200, label: 'Parça B' }, { id: 'c2', kind: 'server', x: 860, y: 340, label: 'Parça C' }, { id: 'd', kind: 'server', x: 650, y: 465, label: 'Parça D' }],
      edges: [['c', 'h'], ['h', 'a'], ['h', 'b'], ['h', 'c2'], ['h', 'd']],
      flows: [{ name: 'Tablo parçalara bölündü', steps: [
        { from: 'c', to: 'h', text: 'Mantık tek sunucudaki hash table ile aynı; ama tablo birçok makineye dağıtılmış.' },
        { from: 'h', to: 'b', text: 'Anahtarın hash’i hangi parçaya gideceğini belirler.' },
        { from: 'h', to: 'd', text: 'Veri birden çok makinede durunca ağ sorunları kaçınılmaz → ilk soru: CAP.' }] }],
    },
    'cap-theorem': {
      nodes: [{ id: 'C', kind: 'generic', x: 500, y: 80, label: 'Consistency', sub: 'herkes aynı veriyi görür' }, { id: 'A', kind: 'generic', x: 200, y: 420, label: 'Availability', sub: 'her istek yanıt alır' }, { id: 'P', kind: 'generic', x: 800, y: 420, label: 'Partition tol.', sub: 'bölünmede de çalışır' }],
      edges: [{ from: 'C', to: 'P', label: 'CP', both: true }, { from: 'A', to: 'P', label: 'AP', both: true }, { from: 'C', to: 'A', label: 'CA', both: true, dashed: true }],
      flows: [
        { name: 'CP', steps: [{ from: 'C', to: 'P', text: 'CP: tutarlılık + bölünme toleransı. Bedeli: bölünme anında bazı istekler hata alır (erişilebilirlik feda).' }] },
        { name: 'AP', color: GREEN, steps: [{ from: 'A', to: 'P', text: 'AP: erişilebilirlik + bölünme toleransı. Bedeli: bayat veri dönebilir (tutarlılık feda).' }] },
        { name: 'CA', color: RED, steps: [{ from: 'C', to: 'A', text: 'CA: bölünme toleransından vazgeçmek. Ağ arızası kaçınılmaz olduğu için gerçek dağıtık sistemde CA yoktur.' }] }],
    },
    'partition-scenario': {
      nodes: [{ id: 'n1', kind: 'node', x: 230, y: 120, label: 'n1' }, { id: 'n2', kind: 'node', x: 770, y: 120, label: 'n2' }, { id: 'n3', kind: 'node', x: 500, y: 420, label: 'n3' }],
      edges: [{ from: 'n1', to: 'n2', both: true }, { from: 'n1', to: 'n3', both: true }, { from: 'n2', to: 'n3', both: true }],
      flows: [
        { name: 'İdeal dünya', color: GREEN, steps: [
          { from: 'n1', to: 'n1', text: 'n1’e yeni bir değer yazılır.' },
          { from: 'n1', to: 'n2', text: 'Ağ hiç bölünmez: değer n2’ye…' },
          { from: 'n1', to: 'n3', text: '…ve n3’e otomatik kopyalanır. Hem tutarlı hem erişilebilir.' }] },
        { name: 'Bölünme + CP', color: RED, steps: [
          { from: 'n1', to: 'n3', text: 'n3 koptu: n1/n2’ye yazılan veri n3’e ulaşamaz.' },
          { from: 'n1', to: 'n1', text: 'CP seçimi: tutarsızlık olmasın diye n1 ve n2’ye yazmalar bloklanır, istemci hata alır.' },
          { from: 'n2', to: 'n2', text: 'Bankalar böyle davranır: güncel bakiyeyi garanti edemiyorsa hata döner.' }] },
        { name: 'Bölünme + AP', color: GOLD, steps: [
          { from: 'n1', to: 'n1', text: 'AP seçimi: n1 ve n2 yazmaları kabul etmeye devam eder.' },
          { from: 'n3', to: 'n3', text: 'n3 okumalara yanıt verir ama eski (bayat) değeri döndürebilir.' },
          { from: 'n1', to: 'n3', text: 'Bölünme bitince veri n3’e senkronlanır.' }] }],
    },
    'data-partition': {
      title: 'Halka: anahtar saat yönündeki ilk sunucuya',
      nodes: [...ringNodes(), { id: 'k', kind: 'hash', x: 500, y: 265, label: 'key0' }],
      edges: [...ringEdges(), { from: 'k', to: 's1' }],
      flows: [{ name: 'key0 nereye?', steps: [
        { from: 'k', to: 'k', text: 'key0, sunucularla aynı halkaya hash’lenir: s0 ile s1 arasına düşer.' },
        { from: 'k', to: 's1', text: 'Saat yönünde ilk rastlanan sunucu s1: key0’ın sahibi.' },
        { from: 's1', to: 's2', text: 'Sunucu eklenip çıkarılınca yalnızca komşu aralık taşınır (Seviye 5) → otomatik ölçekleme.' },
        { from: 's2', to: 's2', text: 'Güçlü sunucuya daha çok virtual node verilir → heterogeneity.' }] }],
    },
    'data-replication': {
      title: 'N = 3: saat yönündeki ilk 3 sunucu',
      nodes: [...ringNodes('s', 500, 265, 330, 195, DCSUB), { id: 'k', kind: 'hash', x: 500, y: 265, label: 'key0' }],
      edges: [...ringEdges(), { from: 'k', to: 's1' }],
      flows: [{ name: 'Replika listesi', steps: [
        { from: 'k', to: 's1', text: 'key0 halkaya eşlenir; saat yönündeki ilk sunucu s1 → 1. kopya.' },
        { from: 's1', to: 's2', text: 'Yürümeye devam: s2 → 2. kopya.' },
        { from: 's2', to: 's3', text: 's3 → 3. kopya. Kopyalama asenkron yapılır.' },
        { from: 's3', to: 's3', text: 'Virtual node varsa aynı fiziksel sunucuya ikinci kez rastlanabilir: o atlanır, yalnızca benzersiz sunucular seçilir.' },
        { from: 's1', to: 's1', text: 'Kopyalar farklı veri merkezlerinde (DC-B, DC-C, DC-A): aynı DC’deki node’lar birlikte çökebilir.' }] }],
    },
    'quorum-consensus': {
      nodes: [U('c', 100, 265, 'İstemci'), { id: 'co', kind: 'node', x: 360, y: 265, label: 'Coordinator', sub: 'proxy' },
        { id: 's0', kind: 'server', x: 720, y: 90, label: 's0' }, { id: 's1', kind: 'server', x: 720, y: 265, label: 's1' }, { id: 's2', kind: 'server', x: 720, y: 440, label: 's2' }],
      edges: [{ from: 'c', to: 'co', both: true }, { from: 'co', to: 's0', both: true }, { from: 'co', to: 's1', both: true }, { from: 'co', to: 's2', both: true }],
      flows: [
        { name: 'Yazma, W = 1', steps: [
          { from: 'c', to: 'co', text: 'put isteği coordinator’a gelir. N = 3.' },
          { from: 'co', to: 's0', text: 'Veri s0’a…' }, { from: 'co', to: 's1', text: '…s1’e…' }, { from: 'co', to: 's2', text: '…ve s2’ye gönderilir: W=1 olsa da kopyalar üç yere gider!' },
          { from: 's1', to: 'co', text: 'İlk ack s1’den geldi. W = 1 karşılandı.' },
          { from: 'co', to: 'c', text: 'Başarı döner; s0 ve s2’nin onayı beklenmez (onlar arkadan yetişir).' }] },
        { name: 'Okuma, R = 2', color: GREEN, steps: [
          { from: 'c', to: 'co', text: 'get isteği coordinator’a gelir.' },
          { from: 'co', to: 's1', text: 'İstek replikalara iletilir.' },
          { from: 's0', to: 'co', text: '1. yanıt s0’dan.' },
          { from: 's2', to: 'co', text: '2. yanıt s2’den: R = 2 tamam. En yavaş beklenen yanıt gecikmeyi belirler.' },
          { from: 'co', to: 'c', text: 'Yanıtlardaki sürümler karşılaştırılır, en yenisi istemciye döner.' }] }],
    },
    'nwr-tuning': {
      title: 'W + R > N: kümeler en az bir node’da kesişir',
      groups: [{ label: 'Yazma kümesi (W = 2)', x: 110, y: 120, w: 520, h: 300 }, { label: 'Okuma kümesi (R = 2)', x: 370, y: 170, w: 520, h: 300, fill: '#ffd16608' }],
      nodes: [{ id: 'a', kind: 'server', x: 240, y: 300, label: 'Replika 1' }, { id: 'b', kind: 'server', x: 500, y: 300, label: 'Replika 2', sub: 'kesişim' }, { id: 'd', kind: 'server', x: 760, y: 300, label: 'Replika 3' }],
      edges: [],
      flows: [{ name: 'N=3, W=2, R=2', steps: [
        { from: 'a', to: 'a', text: 'Yazma Replika 1’den ack aldı…' },
        { from: 'b', to: 'b', text: '…ve Replika 2’den. W = 2 tamam: en yeni veri bu ikisinde kesin.' },
        { from: 'd', to: 'd', text: 'Okuma Replika 3’e sordu (henüz eski veri olabilir)…' },
        { from: 'b', to: 'b', text: '…ve Replika 2’ye. 2 + 2 > 3 olduğu için iki küme mutlaka kesişir: en yeni veri okunur.' }] }],
    },
    'versioning-conflict': {
      nodes: [{ id: 'v1', kind: 'server', x: 150, y: 120, label: 'Sunucu 1' }, { id: 'v2', kind: 'server', x: 150, y: 410, label: 'Sunucu 2' },
        { id: 'n1', kind: 'kv', x: 620, y: 120, label: 'n1', sub: 'name' }, { id: 'n2', kind: 'kv', x: 620, y: 410, label: 'n2', sub: 'name' }],
      edges: [{ from: 'v1', to: 'n1', both: true }, { from: 'v2', to: 'n2', both: true }, { from: 'n1', to: 'n2', both: true, dashed: true }],
      flows: [
        { name: 'Aynı değeri oku', color: GREEN, steps: [
          { from: 'n1', to: 'v1', text: 'Sunucu 1, get(name) ile orijinal değeri okur: "ece".' },
          { from: 'n2', to: 'v2', text: 'Sunucu 2 de aynı değeri okur: "ece".' }] },
        { name: 'Eşzamanlı yazma', color: RED, steps: [
          { from: 'v1', to: 'n1', text: 'Sunucu 1 değeri "eceİzmir" yapar → sürüm v1.' },
          { from: 'v2', to: 'n2', text: 'Aynı anda Sunucu 2 değeri "eceAnkara" yapar → sürüm v2.' },
          { from: 'n1', to: 'n2', text: 'Replikalar birleşince iki çakışan sürüm var. Orijinal göz ardı edilebilir; ama v1 mi v2 mi? Bariz cevap yok.' }] }],
    },
    'vector-clock': {
      title: 'Vector clock ile sürüm ağacı',
      nodes: [{ id: 'd1', kind: 'doc', x: 130, y: 265, label: 'D1', sub: '[Sx,1]' }, { id: 'd2', kind: 'doc', x: 360, y: 265, label: 'D2', sub: '[Sx,2]' },
        { id: 'd3', kind: 'doc', x: 600, y: 110, label: 'D3', sub: '[Sx,2] [Sy,1]' }, { id: 'd4', kind: 'doc', x: 600, y: 420, label: 'D4', sub: '[Sx,2] [Sz,1]' },
        { id: 'd5', kind: 'doc', x: 840, y: 265, label: 'D5', sub: '[Sx,3] [Sy,1] [Sz,1]' }],
      edges: [['d1', 'd2', 'Sx'], ['d2', 'd3', 'Sy'], ['d2', 'd4', 'Sz'], ['d3', 'd5'], ['d4', 'd5']],
      flows: [{ name: 'Çatallanma ve birleşme', steps: [
        { from: 'd1', to: 'd1', text: 'İstemci D1’i yazar; Sx işler: [Sx,1] girdisi oluşur.' },
        { from: 'd1', to: 'd2', text: 'D1 okunup güncellenir, yine Sx işler: sayaç artar → [Sx,2]. D2, D1’in torunu; üzerine yazar.' },
        { from: 'd2', to: 'd3', text: 'Biri D2’yi güncelleyip yazar; Sy işler: yeni girdi [Sy,1] eklenir.' },
        { from: 'd2', to: 'd4', text: 'Başka biri de D2’den yola çıkar; Sz işler: [Sz,1]. D3 ve D4 kardeş: çakışma!' },
        { from: 'd3', to: 'd5', text: 'Bir istemci D3 ve D4’ü birlikte okur, çakışmayı kendisi çözer…' },
        { from: 'd4', to: 'd5', text: '…ve sonucu yazar; Sx işler: [Sx,3] [Sy,1] [Sz,1]. D5 ikisinin de torunu.' }] }],
    },
    'failure-detection-gossip': GOSSIP,
    'sloppy-quorum-hinted-handoff': HINTED,
    'anti-entropy-merkle': MERKLE,
    'datacenter-outage': {
      groups: [{ label: 'DC-A', x: 40, y: 220, w: 290, h: 270 }, { label: 'DC-B', x: 355, y: 220, w: 290, h: 270 }, { label: 'DC-C', x: 670, y: 220, w: 290, h: 270 }],
      nodes: [U('c', 500, 80, 'İstemciler'), { id: 'a', kind: 'dc', x: 185, y: 370, label: 'Replika 1' }, { id: 'b', kind: 'dc', x: 500, y: 370, label: 'Replika 2' }, { id: 'cc', kind: 'dc', x: 815, y: 370, label: 'Replika 3' }],
      edges: [['c', 'a'], ['c', 'b'], ['c', 'cc'], { from: 'a', to: 'b', dashed: true, both: true }, { from: 'b', to: 'cc', dashed: true, both: true }],
      flows: [
        { name: 'Normal', color: GREEN, steps: [
          { from: 'c', to: 'a', text: 'Veri üç ayrı veri merkezine replike edilmiş.' },
          { from: 'a', to: 'b', text: 'DC’ler hızlı ağlarla bağlı; kopyalar senkron tutulur.' }] },
        { name: 'DC-A karardı', color: RED, steps: [
          { from: 'a', to: 'a', text: 'Elektrik kesintisi, ağ kopması ya da doğal afet: DC-A tamamen çevrimdışı.' },
          { from: 'c', to: 'b', text: 'İstemciler veriye DC-B üzerinden…' },
          { from: 'c', to: 'cc', text: '…ya da DC-C üzerinden erişmeye devam eder. Cross-DC replikasyonun karşılığı.' }] }],
    },
    'kv-architecture': {
      title: 'Merkeziyetsiz mimari',
      groups: [{ label: 'Halka (consistent hashing)', x: 270, y: 20, w: 710, h: 490 }],
      nodes: [U('c', 100, 265, 'İstemci'), ...ringNodes('n', 625, 265, 290, 190).map(n => ({ ...n, kind: 'node', sub: n.id === 'n6' ? 'coordinator' : undefined }))],
      edges: [['c', 'n6', 'get / put'], ...ringEdges('n'), ['n6', 'n0'], ['n6', 'n1'], ['n6', 'n2']],
      flows: [{ name: 'Okuma/yazma', steps: [
        { from: 'c', to: 'n6', text: 'İstemcinin isteği n6’ya gelir; n6 coordinator (proxy) rolündedir.' },
        { from: 'n6', to: 'n0', text: 'n6 isteği anahtarın replikalarına iletir: n0…' },
        { from: 'n6', to: 'n1', text: '…n1…' },
        { from: 'n6', to: 'n2', text: '…n2.' },
        { from: 'n1', to: 'n6', text: 'Yanıtlar coordinator’da toplanır.' },
        { from: 'n6', to: 'c', text: 'Sonuç istemciye döner. Yarın başka bir istek n3’e gelirse coordinator n3 olur: her node eşit.' }] }],
    },
    'write-path': WRITE_PATH,
    'read-path-bloom': READ_PATH,

    'flow:0': WRITE_PATH,
    'flow:1': READ_PATH,
    'flow:2': {
      title: 'Dağıtık yazma',
      nodes: [U('c', 100, 265, 'İstemci'), { id: 'co', kind: 'node', x: 330, y: 265, label: 'Coordinator' },
        { id: 's1', kind: 'server', x: 620, y: 70, label: 's1' }, { id: 's2', kind: 'server', x: 860, y: 190, label: 's2' }, { id: 's3', kind: 'server', x: 860, y: 350, label: 's3' }, { id: 's4', kind: 'server', x: 620, y: 465, label: 's4' }],
      edges: [['c', 'co'], ['co', 's1'], ['co', 's2'], ['co', 's3'], { from: 'co', to: 's4', dashed: true }],
      flows: [
        { name: 'N=3, W=2', steps: [
          { from: 'c', to: 'co', text: 'put(key, value) bir node’a gelir; o node coordinator olur.' },
          { from: 'co', to: 'co', text: 'Anahtar halkaya eşlenir; saat yönündeki ilk 3 benzersiz fiziksel sunucu: s1, s2, s3.' },
          { from: 'co', to: 's1', text: 'Yazma üç replikanın hepsine gönderilir…' },
          { from: 's1', to: 'co', text: 'İlk ack s1’den…' },
          { from: 's2', to: 'co', text: '…ikinci ack s2’den. W = 2: istemciye başarı döner.' },
          { from: 'co', to: 's3', text: 's3 asenkron olarak arkadan yetişir.' }] },
        { name: 's2 ve s3 erişilemez (sloppy)', color: RED, steps: [
          { from: 'co', to: 's2', text: 's2 ve s3 yanıt vermiyor; gossip ikisini de down ilan etti. Katı quorum’da yalnızca s1’den ack gelir, W = 2 tutmaz: yazma bloklanır.' },
          { from: 'co', to: 's1', text: 'Sloppy quorum: halkadaki ilk W sağlıklı sunucu seçilir. Birincisi s1…' },
          { from: 'co', to: 's4', text: '…ikincisi, sırada bekleyen s4. s4 veriyi s3 adına ipucuyla (hint) geçici olarak tutar.' },
          { from: 's4', to: 'co', text: 's1 + s4 ack’leriyle W = 2 sağlanır: erişilebilirlik korunur. s3 dönünce veriyi hinted handoff ile geri alır.' }] }],
    },
    'flow:3': {
      title: 'Dağıtık okuma ve uzlaştırma',
      nodes: [U('c', 100, 265, 'İstemci'), { id: 'co', kind: 'node', x: 360, y: 265, label: 'Coordinator' },
        { id: 's1', kind: 'server', x: 720, y: 90, label: 's1', sub: '[s1,2]' }, { id: 's2', kind: 'server', x: 720, y: 265, label: 's2', sub: '[s1,2][s2,1]' }, { id: 's3', kind: 'server', x: 720, y: 440, label: 's3', sub: '[s1,2][s3,1]' }],
      edges: [{ from: 'c', to: 'co', both: true }, { from: 'co', to: 's1', both: true }, { from: 'co', to: 's2', both: true }, { from: 'co', to: 's3', both: true }],
      flows: [
        { name: 'Ata → en yeni döner', color: GREEN, steps: [
          { from: 'c', to: 'co', text: 'get(key) coordinator’a gelir.' },
          { from: 's1', to: 'co', text: 's1 yanıtı: [s1,2].' },
          { from: 's2', to: 'co', text: 's2 yanıtı: [s1,2][s2,1]. R=2 tamam. İkincinin tüm sayaçları ≥ birincininkiler → birinci atadır.' },
          { from: 'co', to: 'c', text: 'Çakışma yok: en yeni sürüm döner.' }] },
        { name: 'Kardeşler → istemci çözer', color: RED, steps: [
          { from: 's2', to: 'co', text: 's2 yanıtı: [s1,2][s2,1].' },
          { from: 's3', to: 'co', text: 's3 yanıtı: [s1,2][s3,1]. Biri s2’de, öbürü s3’te büyük: kardeş!' },
          { from: 'co', to: 'c', text: 'İki sürüm birden istemciye verilir.' },
          { from: 'c', to: 'co', text: 'İstemci birleştirir ve geri yazar; yeni saat ikisinin de torunudur.' }] }],
    },
    'flow:4': GOSSIP,
    'flow:5': HINTED,
    'flow:6': MERKLE,
  },

  interactions: [
    { id: 'c6-opaque', after: 'kv-basics', type: 'choice', title: 'Hızlı kontrol', q: 'Oyuncu profillerini tek bir değer olarak key-value store’a koydun. Ürün ekibi “seviyesi 30’dan büyük oyuncuları listele” istiyor. Neden zor?',
      options: ['Anahtarlar çok kısa olduğu için', 'Store değeri opak saklar ve değere yalnızca anahtarla erişilir; değerin içine göre sorgu yapılmaz', 'put işlemi yavaş olduğu için', 'Key-value store’lar sayı saklayamaz'], answer: 1,
      explain: 'API yalnızca put(key, value) ve get(key). Değerin içeriği sistem için kapalı bir kutu; içerik bazlı sorgu ilişkisel dünyanın işidir.' },
    { id: 'c6-scope', after: 'kv-requirements', type: 'buckets', title: 'Kapsam kutusu', q: 'Bu bölümde tasarlanan sistemin hedeflerini ayır.', buckets: ['Bu tasarımın hedefi', 'Hedef değil'],
      items: [{ text: 'Çift boyutu 10 KB’tan küçük', bucket: 0 }, { text: 'Büyük veri saklayabilme', bucket: 0 }, { text: 'Arıza sırasında bile hızlı yanıt', bucket: 0 }, { text: 'Trafiğe göre otomatik sunucu ekle/çıkar', bucket: 0 },
        { text: 'Ayarlanabilir tutarlılık', bucket: 0 }, { text: 'Düşük gecikme', bucket: 0 }, { text: 'Tablolar arası JOIN', bucket: 1 }, { text: 'Her koşulda sabit, en güçlü tutarlılık', bucket: 1 }, { text: 'Çift başına GB’larca nesne', bucket: 1 }],
      explain: 'Küçük çiftler, devasa toplam veri, yüksek erişilebilirlik/ölçeklenebilirlik, ayarlanabilir tutarlılık ve düşük gecikme: sonraki her bileşen bu listeye hizmet ediyor.' },
    { id: 'c6-single', after: 'single-server-kv', type: 'choice', title: 'Tek sunucu', q: 'Tek sunuculu hash table’a daha fazla veri sığdırmak için kitapta önerilen iki iyileştirme hangisi?',
      options: ['Replikasyon ve sharding', 'Veriyi sıkıştırmak; sık kullanılanı bellekte, kalanı diskte tutmak', 'Anahtarları uzatmak ve değerleri şifrelemek', 'CDN ve load balancer eklemek'], answer: 1,
      explain: 'Compression ve sıcak/soğuk veri ayrımı tek sunucuyu biraz rahatlatır; ama kapasite yine çabuk biter ve dağıtık tasarım gerekir.' },
    { id: 'c6-cap', after: 'cap-theorem', type: 'match', title: 'CAP sözlüğü', q: 'Her garantiyi tanımıyla eşleştir.',
      pairs: [['Consistency', 'Hangi node’a bağlanırsa bağlansın herkes aynı anda aynı veriyi görür'], ['Availability', 'Bazı node’lar çökmüş olsa da veri isteyen her istemci yanıt alır'], ['Partition tolerance', 'Node’lar arası iletişim kopsa da sistem çalışmaya devam eder']],
      explain: 'Üçünden en fazla ikisi aynı anda garanti edilebilir.' },
    { id: 'c6-ca', after: 'cp-ap-ca', type: 'choice', title: 'Tuzak soru', q: 'Bir ekip arkadaşın “Bizim sistemimiz CA olsun: hem tutarlı hem erişilebilir” diyor. Kitaba göre doğru itiraz hangisi?',
      options: ['CA en pahalı seçenek', 'Ağ arızası kaçınılmaz; dağıtık bir sistem bölünmeye dayanmak zorunda, yani gerçek dünyada CA yok', 'CA yalnızca SQL veritabanlarında olur', 'CA için en az 5 replika gerekir'], answer: 1,
      explain: 'Pratikte seçim, bölünme anında C mi A mı sorusudur: CP ya da AP.' },
    { id: 'c6-part', after: 'partition-scenario', type: 'custom', title: 'Bölünme laboratuvarı', q: 'Ağı böl, CP ve AP modlarını dene, sonra soruyu cevapla.',
      mount(el, api) {
        el.innerHTML = `<svg id="c6p-svg" viewBox="0 0 400 210" width="100%" style="max-width:480px;display:block;margin:auto" role="img" aria-label="n1 n2 n3 üçgeni"></svg>
          <div class="simctl"><button id="c6p-part" class="ghost">Partition: kapalı</button><span class="muted">Mod:</span><button id="c6p-cp">CP</button><button id="c6p-ap">AP</button><button id="c6p-ca">CA</button></div>
          <div class="simctl"><button id="c6p-w" class="primary">n1’e yaz (+20)</button><button id="c6p-r">n3’ten oku</button><button id="c6p-fix" class="ghost">Ağı onar</button></div>
          <div class="verdict" id="c6p-out">Bakiye her node’da 100. Bir şeyler dene.</div>
          <p style="margin-top:12px;font-weight:600">Soru: Güncel bakiyeyi göstermek zorunda olan bir banka, bölünme anında hangi modu seçmeli?</p>
          <div class="opts" style="grid-template-columns:1fr 1fr"><button class="opt" id="c6p-qcp">CP</button><button class="opt" id="c6p-qap">AP</button></div>`;
        const $ = s => el.querySelector(s);
        let part = false, mode = 'AP'; const v = { n1: 100, n2: 100, n3: 100 }; let stale = false;
        const draw = () => {
          const P = { n1: [80, 50], n2: [320, 50], n3: [200, 170] };
          let s = '';
          [['n1', 'n2'], ['n1', 'n3'], ['n2', 'n3']].forEach(([a, b]) => { const cut = part && (a === 'n3' || b === 'n3'); s += `<line x1="${P[a][0]}" y1="${P[a][1]}" x2="${P[b][0]}" y2="${P[b][1]}" stroke="${cut ? '#ff5d73' : '#3cc6b4'}" stroke-width="3" stroke-dasharray="${cut ? '6 6' : ''}"/>`; });
          if (part) s += '<path d="M120 120 L280 100" stroke="#ff5d73" stroke-width="4"/><text x="290" y="100" fill="#ff5d73" font-size="13" font-family="Rubik">kesik</text>';
          Object.entries(P).forEach(([k, [x, y]]) => { const bad = k === 'n3' && stale; s += `<rect x="${x - 42}" y="${y - 24}" width="84" height="48" rx="10" fill="#0d3b41" stroke="${bad ? '#ffd166' : '#5aa9ff'}" stroke-width="2"/><text x="${x}" y="${y - 4}" fill="#f4ead5" font-size="14" font-weight="600" text-anchor="middle" font-family="Rubik">${k}</text><text x="${x}" y="${y + 14}" fill="${bad ? '#ffd166' : '#a9c4bf'}" font-size="13" text-anchor="middle" font-family="Rubik">${v[k]}${bad ? ' (bayat)' : ''}</text>`; });
          $('#c6p-svg').innerHTML = s;
          $('#c6p-part').textContent = 'Partition: ' + (part ? 'açık' : 'kapalı');
          ['cp', 'ap'].forEach(m => $('#c6p-' + m).setAttribute('aria-pressed', String(mode === m.toUpperCase())));
          $('#c6p-cp').className = mode === 'CP' ? 'primary' : ''; $('#c6p-ap').className = mode === 'AP' ? 'primary' : '';
        };
        const out = t => { $('#c6p-out').textContent = t; };
        $('#c6p-part').onclick = () => { part = !part; out(part ? 'n3 artık n1 ve n2 ile konuşamıyor.' : 'Bağlantı geri geldi ama senkron için “Ağı onar”a bas.'); draw(); };
        $('#c6p-cp').onclick = () => { mode = 'CP'; out('CP: tutarlılık önce gelir.'); draw(); };
        $('#c6p-ap').onclick = () => { mode = 'AP'; out('AP: erişilebilirlik önce gelir.'); draw(); };
        $('#c6p-ca').onclick = () => { out('CA seçilemez: ağ arızası kaçınılmaz, dağıtık sistem bölünmeye dayanmak zorunda. Gerçek dünyada CA yok.'); api.fail('CA bir seçenek değil; CP ya da AP seç.'); };
        $('#c6p-w').onclick = () => {
          if (!part) { v.n1 += 20; v.n2 = v.n1; v.n3 = v.n1; stale = false; out('Bölünme yok: yazma üç node’a da kopyalandı. Tutarlı ve erişilebilir.'); }
          else if (mode === 'CP') out('Hata: tutarsızlık çözülene kadar n1/n2 yazma kabul etmiyor. Erişilebilirlik: düşük · Tutarlılık: korunuyor.');
          else { v.n1 += 20; v.n2 = v.n1; stale = true; out('AP: yazma n1 ve n2’de kabul edildi; n3’e ulaşamadı. Erişilebilirlik: yüksek · Tutarlılık: risk altında.'); }
          draw();
        };
        $('#c6p-r').onclick = () => {
          if (part && mode === 'CP') out('CP: n3 izole ve güncel olduğunu garanti edemiyor; okuma hata ile reddedildi.');
          else if (stale) out(`STALE: n3 eski değeri (${v.n3}) döndü, oysa güncel değer ${v.n1}.`);
          else out(`n3: ${v.n3} (güncel).`);
          draw();
        };
        $('#c6p-fix').onclick = () => { part = false; if (stale) { v.n3 = v.n1; stale = false; out('Ağ onarıldı: n3 senkronlandı, tüm replikalar yine aynı.'); } else out('Ağ sağlıklı; senkron edilecek fark yok.'); draw(); };
        $('#c6p-qap').onclick = () => api.fail('AP bayat bakiye gösterebilir. Banka için “hata ver ama yanlış gösterme” gerekir.');
        $('#c6p-qcp').onclick = () => { $('#c6p-qcp').classList.add('right'); api.solved('CP: tutarsızlık riski varken bankalar hata döner; erişilebilirlik feda edilir ama yanlış bakiye gösterilmez.'); };
        draw();
      } },
    { id: 'c6-hetero', after: 'data-partition', type: 'choice', title: 'Senaryo', q: 'Kümeye diğerlerinin iki katı kapasiteli bir sunucu ekliyorsun. Consistent hashing ile bu sunucuya daha fazla yükü nasıl verirsin?',
      options: ['Ona halkada iki kat virtual node veririm', 'Anahtarları elle o sunucuya taşırım', 'Halkayı iki kat büyütürüm', 'Mod N hash’e geri dönerim'], answer: 0,
      explain: 'Heterogeneity: bir sunucunun virtual node sayısı kapasitesiyle orantılı seçilir.' },
    { id: 'c6-repl', after: 'data-replication', type: 'custom', title: 'Replikaları seç', q: 'N = 3. key7’den saat yönünde yürürken karşına çıkan virtual node’lar aşağıda. Replikaları sırayla tıkla.',
      mount(el, api) {
        const seq = [['A#1', 'A'], ['A#2', 'A'], ['B#1', 'B'], ['A#3', 'A'], ['C#1', 'C'], ['B#2', 'B'], ['D#1', 'D']];
        el.innerHTML = '<div id="c6r-seq" class="pool"></div><p class="muted" id="c6r-st" style="margin-top:8px">Seçilen: —</p><button class="ghost" id="c6r-reset">↺ Baştan</button>';
        const $ = s => el.querySelector(s); let picked = [];
        const render = () => {
          $('#c6r-seq').innerHTML = '';
          seq.forEach(([n, phys], i) => {
            const b = document.createElement('button'); b.className = 'token'; b.textContent = `${i + 1}. ${n} (sunucu ${phys})`;
            if (picked.includes(i)) { b.classList.add('right'); b.disabled = true; }
            b.onclick = () => {
              const used = picked.map(j => seq[j][1]);
              const firstUnseen = seq.findIndex(([, p], j) => !used.includes(p) && j > (picked.length ? picked[picked.length - 1] : -1));
              if (used.includes(phys)) { b.classList.add('wrong'); api.fail(`${n}, zaten seçtiğin ${phys} sunucusunun virtual node’u. Aynı fiziksel makineye ikinci kopya güvenilirlik katmaz; atla.`); return; }
              if (i !== firstUnseen) { b.classList.add('wrong'); api.fail('Saat yönünde sırayla yürü: daha önce karşına çıkan uygun bir sunucuyu atladın.'); return; }
              picked.push(i); render();
              if (picked.length === 3) api.solved('A, B, C: yürürken yalnızca benzersiz fiziksel sunucular seçildi. Bir adım ötesi: bu kopyalar farklı veri merkezlerinde olmalı.');
            };
            $('#c6r-seq').append(b);
          });
          $('#c6r-st').textContent = 'Seçilen: ' + (picked.length ? picked.map(j => seq[j][0]).join(' → ') : '—');
        };
        $('#c6r-reset').onclick = () => { picked = []; render(); };
        render();
      } },
    { id: 'c6-rlat', after: 'quorum-consensus', type: 'choice', title: 'Zamanlama', q: 'N = 3, R = 2. Replikalar okuma isteğine 10 ms (s0), 40 ms (s1) ve 90 ms (s2) içinde yanıt veriyor. Coordinator ne zaman yanıt döner?',
      options: ['10 ms’de', '40 ms’de', '90 ms’de', '140 ms’de (toplam)'], answer: 1,
      explain: 'Coordinator R = 2 yanıt bekler: ikinci gelen yanıt (40 ms) yeterlidir. R büyüdükçe daha yavaş replikayı beklemek zorunda kalırsın.' },
    { id: 'c6-nwr', after: 'nwr-tuning', type: 'custom', title: 'N-W-R ayar masası', q: 'Kaydırıcılarla ayarla; her görev kartı için “Kontrol et”e bas.',
      mount(el, api) {
        const LAT = [5, 12, 30, 45, 80];
        el.innerHTML = `<div class="sliders"><label>N (replika) <b id="c6n-nv">3</b><input id="c6n-n" type="range" min="1" max="5" value="3"></label><label>W (yazma ack) <b id="c6n-wv">1</b><input id="c6n-w" type="range" min="1" max="3" value="1"></label><label>R (okuma yanıtı) <b id="c6n-rv">1</b><input id="c6n-r" type="range" min="1" max="3" value="1"></label></div>
          <svg id="c6n-svg" viewBox="0 0 520 120" width="100%" style="max-width:560px" role="img" aria-label="Replika kümeleri"></svg>
          <div class="verdict" id="c6n-out"></div>
          <div class="goal" style="margin-top:10px" id="c6n-task"></div>
          <div class="simctl" id="c6n-ctl"></div>`;
        const $ = s => el.querySelector(s); let task = 0;
        const TASKS = [
          { t: 'Görev 1/3: N = 3, güçlü tutarlılık şart; (yazma + okuma) bekleme toplamı en düşük olsun.', check: (n, w, r) => n === 3 && w === 2 && r === 2, bad: 'İpucu: W + R > N olmalı; 3-1 ya da 1-3 en yavaş replikayı bekletir. Toplamı karşılaştır.' },
          { t: 'Görev 2/3: N = 3; okumalar ışık hızında olsun ama her okuma en güncel değeri görsün.', check: (n, w, r) => n === 3 && r === 1 && w === 3, bad: 'Okuma tek yanıtla dönmeli (R = 1); o zaman güncelliği yazma tarafı garanti etmeli.' },
          { t: 'Görev 3/3: N = 3, W = 1, R = 1. Bu ayar güçlü tutarlılık garanti eder mi?', q: true },
        ];
        const draw = () => {
          const n = +$('#c6n-n').value; ['w', 'r'].forEach(k => { const i = $('#c6n-' + k); i.max = n; if (+i.value > n) i.value = n; });
          const w = +$('#c6n-w').value, r = +$('#c6n-r').value;
          $('#c6n-nv').textContent = n; $('#c6n-wv').textContent = w; $('#c6n-rv').textContent = r;
          let s = '';
          for (let i = 0; i < n; i++) {
            const x = 20 + i * 100, inW = i < w, inR = i >= n - r;
            s += `<rect x="${x}" y="30" width="80" height="50" rx="10" fill="${inW && inR ? '#5ee6a833' : '#0d3b41'}" stroke="${inW && inR ? '#5ee6a8' : '#2b6d73'}" stroke-width="2"/><text x="${x + 40}" y="52" fill="#f4ead5" font-size="14" text-anchor="middle" font-family="Rubik">s${i}</text><text x="${x + 40}" y="70" fill="#a9c4bf" font-size="12" text-anchor="middle" font-family="Rubik">${LAT[i]} ms</text>`;
            if (inW) s += `<rect x="${x}" y="18" width="80" height="6" rx="3" fill="#ff6b4a"/>`;
            if (inR) s += `<rect x="${x}" y="88" width="80" height="6" rx="3" fill="#5aa9ff"/>`;
          }
          s += '<text x="20" y="12" fill="#ff6b4a" font-size="12" font-family="Rubik">yazma kümesi</text><text x="20" y="112" fill="#5aa9ff" font-size="12" font-family="Rubik">okuma kümesi (en kötü durum)</text>';
          $('#c6n-svg').innerHTML = s;
          const strong = w + r > n; const tags = [];
          if (r === 1 && w === n) tags.push('Hızlı okuma için optimize'); if (w === 1 && r === n) tags.push('Hızlı yazma için optimize');
          $('#c6n-out').innerHTML = '';
          const b = document.createElement('b'); b.textContent = strong ? `W + R = ${w + r} > ${n}: güçlü tutarlılık garanti ✔ (yeşil node kesişim)` : `W + R = ${w + r} ≤ ${n}: garanti yok ✘`; b.style.color = strong ? '#5ee6a8' : '#ff5d73';
          $('#c6n-out').append(b, document.createElement('br'), `Yazma gecikmesi ≈ ${LAT[w - 1]} ms · okuma gecikmesi ≈ ${LAT[r - 1]} ms (W’inci / R’inci en hızlı yanıt)`, tags.length ? ' · ' + tags.join(' · ') : '');
        };
        const drawTask = () => {
          const T = TASKS[task]; $('#c6n-ctl').innerHTML = '';
          if (!T) { $('#c6n-task').textContent = 'Tüm görevler tamam!'; return; }
          $('#c6n-task').textContent = T.t;
          if (T.q) [['Evet', false], ['Hayır', true]].forEach(([lbl, ok]) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = lbl; b.onclick = () => { if (!ok) { api.fail('1 + 1 = 2, 3’ten büyük değil: okuma kümesi yazma kümesiyle kesişmeyebilir.'); return; } task++; drawTask(); api.solved('Doğru: W + R ≤ N olduğunda güçlü tutarlılık garanti değil. 3-2-2 yaygın, dengeli ayardır.'); }; $('#c6n-ctl').append(b); });
          else { const b = document.createElement('button'); b.className = 'primary'; b.textContent = 'Kontrol et'; b.onclick = () => { if (T.check(+$('#c6n-n').value, +$('#c6n-w').value, +$('#c6n-r').value)) { task++; drawTask(); } else api.fail(T.bad); }; $('#c6n-ctl').append(b); }
        };
        ['n', 'w', 'r'].forEach(k => $('#c6n-' + k).oninput = draw);
        draw(); drawTask();
      } },
    { id: 'c6-models', after: 'consistency-models', type: 'buckets', title: 'Tutarlılık yelpazesi', q: 'Her cümleyi doğru modele yerleştir.', buckets: ['Strong', 'Weak', 'Eventual'],
      items: [{ text: 'İstemci asla eski veri görmez', bucket: 0 }, { text: 'Replikalar anlaşana dek yeni işlem kabul edilmeyebilir', bucket: 0 }, { text: 'Sonraki okuma en güncel değeri görmeyebilir', bucket: 1 },
        { text: 'Yeterli zaman geçince tüm replikalar aynılaşır', bucket: 2 }, { text: 'Bu bölümün önerdiği model', bucket: 2 }, { text: 'Çakışan değerleri istemci uzlaştırır', bucket: 2 }],
      explain: 'Eventual, weak’in özel bir hâlidir. Strong genelde bloklayarak sağlandığı için yüksek erişilebilirlikle çatışır; bu yüzden eventual + versioning öneriliyor.' },
    { id: 'c6-why', after: 'versioning-conflict', type: 'choice', title: 'Neden versioning?', q: 'v1 = "eceİzmir" ve v2 = "eceAnkara" eşzamanlı yazıldı. Sistem neden “en son geleni seç” diyerek bunu kendiliğinden çözemiyor?',
      options: ['Saatler her zaman tam senkron olduğu için gerek yok', 'İki değişiklik de aynı orijinale dayanıyor; hangisinin doğru olduğu bariz değil, önce çakışmayı tespit edip sonra uzlaştırmak gerekir', 'Çünkü key-value store string saklayamaz', 'Çünkü orijinal değer kaybolmuştur'], answer: 1,
      explain: 'Bu yüzden her değişiklik değişmez (immutable) bir sürüm olarak tutulur ve çakışmayı tespit eden vector clock’lar kullanılır.' },
    { id: 'c6-vc', after: 'vector-clock', type: 'buckets', title: 'Ata mı kardeş mi?', q: 'Her (X, Y) çiftini doğru kovaya koy.', buckets: ['X, Y’nin atası', 'Y, X’in atası', 'Çakışma (kardeş)'],
      items: [{ text: 'X=[s0,1][s1,1] · Y=[s0,1][s1,2]', bucket: 0 }, { text: 'X=[s0,1][s1,2] · Y=[s0,2][s1,1]', bucket: 2 }, { text: 'X=[Sx,2][Sy,1] · Y=[Sx,2][Sz,1]', bucket: 2 },
        { text: 'X=[Sx,2] · Y=[Sx,2][Sy,1]', bucket: 0 }, { text: 'X=[Sx,3][Sy,1][Sz,1] · Y=[Sx,2][Sz,1]', bucket: 1 }, { text: 'X=[Sx,1] · Y=[Sx,2]', bucket: 0 }],
      explain: 'Kural: Y’deki her sayaç X’tekinden büyük ya da eşitse X atadır. Bir yönde büyük, öbür yönde küçük sayaç varsa kardeştirler. Eksik girdi 0 sayılır.' },
    { id: 'c6-vc2', after: 'vector-clock', type: 'choice', title: 'Saat kurmaca', q: 'D([Sx,3], [Sy,1]) sürümü okunup güncelleniyor; yazmayı bu kez Sz işliyor. Yeni vector clock ne olur?',
      options: ['D([Sx,3], [Sy,1], [Sz,1])', 'D([Sx,4], [Sy,1])', 'D([Sz,1])', 'D([Sx,3], [Sy,2])'], answer: 0,
      explain: 'Yazmayı işleyen sunucunun girdisi varsa sayacı artar, yoksa [Si, 1] eklenir. Sz’nin girdisi yoktu → [Sz,1] eklendi; diğer sayaçlar aynı kalır.' },
    { id: 'c6-gossip', after: 'failure-detection-gossip', type: 'custom', title: 'Üyelik listesi', q: 's0’ın üyelik listesini izle. “Gossip turu”na bas; sayacı donan üyeyi yeterince tur geçince şüpheli işaretle.',
      mount(el, api) {
        const M = [{ id: 's1', hb: 101 }, { id: 's2', hb: 87 }, { id: 's3', hb: 112 }, { id: 's4', hb: 95 }, { id: 's5', hb: 104 }];
        M.forEach(m => m.since = 0);
        let round = 0, phase = 0;
        el.innerHTML = '<div class="scroll"><table style="width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums" id="c6g-t"></table></div><div class="simctl"><button class="primary" id="c6g-go">Gossip turu ▶</button><span class="muted" id="c6g-r">Tur 0</span></div><div id="c6g-q"></div>';
        const $ = s => el.querySelector(s);
        const render = () => {
          const t = $('#c6g-t'); t.innerHTML = '<tr><th style="text-align:left">Üye</th><th>Heartbeat</th><th>Son artıştan beri</th><th></th></tr>';
          M.forEach(m => {
            const tr = document.createElement('tr'); tr.style.borderTop = '1px solid #1f5a60';
            const cells = [m.id, String(m.hb), m.since + ' tur'];
            cells.forEach((c, i) => { const td = document.createElement('td'); td.textContent = c; td.style.padding = '6px'; if (i) td.style.textAlign = 'center'; if (i === 2 && m.since >= 3) td.style.color = '#ff5d73'; tr.append(td); });
            const td = document.createElement('td'); const b = document.createElement('button'); b.textContent = 'Şüpheli'; b.className = 'ghost'; b.style.minHeight = '36px'; b.disabled = phase > 0;
            b.onclick = () => {
              if (m.id !== 's2') { api.fail(`${m.id}’in sayacı artıyor: canlı. Yanlış alarm sistemi gereksiz yere sarsar.`); return; }
              if (m.since < 3) { api.fail('Biraz erken: sayaç bir iki tur artmayabilir. Belirlenen süre boyunca artmazsa şüphelen.'); return; }
              phase = 1; render(); ask();
            };
            td.append(b); tr.append(td); t.append(tr);
          });
          $('#c6g-r').textContent = 'Tur ' + round;
        };
        const ask = () => {
          $('#c6g-q').innerHTML = '<p style="font-weight:600;margin-top:10px">s2 şüpheli. s0 şimdi ne yapmalı?</p>';
          const o = document.createElement('div'); o.className = 'opts';
          [['s2’yi hemen down ilan edip herkese duyurmalı', false], ['s2 bilgisini rastgele node’lara yaymalı; başkaları da sayacın donduğunu doğrularsa s2 down işaretlenir', true], ['Tüm node’lara tek tek ping atmalı (all-to-all)', false]].forEach(([t, ok]) => {
            const b = document.createElement('button'); b.className = 'opt'; b.textContent = t;
            b.onclick = () => { if (ok) { b.classList.add('right'); api.solved('Tek bir sunucunun “öldü” demesi yetmez; en az iki bağımsız kaynak gerekir. Gossip bunu merkeziyetsiz ve ölçeklenebilir şekilde sağlar.'); } else { b.classList.add('wrong'); api.fail(ok === false && t.includes('all-to-all') ? 'All-to-all çok node’da verimsiz; gossip zaten bu yüzden var.' : 'Tek kaynağa güvenmek yanlış alarm riskidir.'); } };
            o.append(b);
          });
          $('#c6g-q').append(o);
        };
        $('#c6g-go').onclick = () => { round++; M.forEach(m => { if (m.id === 's2' && round >= 1) m.since++; else { m.hb += 1 + (round + m.hb) % 2; m.since = 0; } }); render(); };
        render();
      } },
    { id: 'c6-hh', after: 'sloppy-quorum-hinted-handoff', type: 'order', title: 'Hinted handoff sırası', q: 'Geçici arızada olayları doğru sıraya diz.',
      items: ['Gossip, s2’nin erişilemediğini tespit eder', 'Sloppy quorum, s2 yerine halkadaki sıradaki sağlıklı sunucu s3’ü seçer', 's3, s2’ye ait okuma/yazmaları ipucuyla geçici olarak işler', 's2 yeniden çevrimiçi olur', 's3 tuttuğu veriyi s2’ye devreder'],
      explain: 'Strict quorum bu durumda işlemleri bloklayabilirdi; sloppy quorum + hinted handoff erişilebilirliği korur ve tutarlılığı sonradan sağlar.' },
    { id: 'c6-merkle', after: 'anti-entropy-merkle', type: 'custom', title: 'Merkle dedektifi', q: 'Ağacı adım adım kur, sonra kökten başlayarak karşılaştır. Sunucu 2’de bir anahtar eksik.',
      mount(el, api) {
        const B = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['10', '11', '12']];
        const H = { 1: 2343, 2: 1456, 3: 9865, 5: 2145, 6: 7456, 7: 9654, 8: 1356, 9: 4358, 10: 3542, 11: 8705, 12: 3697 };
        const BH = [[6901, 6901], [6773, 6773], [8601, 7975], [7812, 7812]], MID = [[3545, 3545], [4603, 2960]], ROOT = [5357, 9213];
        const STEPS = ['1) Anahtar uzayı (1–12) 4 kovaya bölündü. Kova, ağacın derinliğini sınırlayan kök seviyesi düğümdür.', '2) Her kovadaki her anahtar aynı hash yöntemiyle hash’lendi.', '3) Her kova için tek bir hash düğümü oluşturuldu.', '4) Çocukların hash’lerinden köke kadar ağaç kuruldu.'];
        const CMP = [['root', 'Kökler farklı (5357 ≠ 9213): veri bir yerde ayrışıyor.'], ['m0', 'Sol çocuklar eşit (3545): sol dal atlanır.'], ['m1', 'Sağ çocuklar farklı (4603 ≠ 2960): sağa in.'], ['b2', 'Kova 7–9 farklı (8601 ≠ 7975).'], ['b3', 'Kova 10–12 eşit (7812).']];
        let step = 0, cmp = -1;
        el.innerHTML = '<svg id="c6m-svg" viewBox="0 0 1000 330" width="100%" role="img" aria-label="Merkle ağacı"></svg><p id="c6m-cap" class="verdict"></p><div id="c6m-keys" class="buckets"></div><div class="simctl"><button class="primary" id="c6m-next">Sonraki adım ›</button></div><div id="c6m-q"></div>';
        const $ = s => el.querySelector(s);
        const col = (key) => { const i = CMP.findIndex(c => c[0] === key); if (cmp < i || i < 0) return '#2b6d73'; return /farklı/.test(CMP[i][1]) ? '#ff5d73' : '#5ee6a8'; };
        const box = (x, y, key, t1, t2) => `<rect x="${x - 90}" y="${y - 30}" width="180" height="60" rx="12" fill="#0d3b41" stroke="${col(key)}" stroke-width="3"/><text x="${x}" y="${y - 4}" fill="#f4ead5" font-size="22" text-anchor="middle" font-family="Rubik">${t1}</text><text x="${x}" y="${y + 20}" fill="#a9c4bf" font-size="18" text-anchor="middle" font-family="Rubik">${t2}</text>`;
        const draw = () => {
          let s = '';
          const bx = [130, 375, 625, 870];
          if (step >= 4) { s += '<path d="M500 70 L250 160 M500 70 L750 160 M250 160 L130 260 M250 160 L375 260 M750 160 L625 260 M750 160 L870 260" stroke="#2b6d73" stroke-width="3" fill="none"/>'; s += box(500, 45, 'root', 'Kök', `${ROOT[0]} | ${ROOT[1]}`) + box(250, 160, 'm0', 'Sol', `${MID[0][0]} | ${MID[0][1]}`) + box(750, 160, 'm1', 'Sağ', `${MID[1][0]} | ${MID[1][1]}`); }
          B.forEach((b, i) => { s += box(bx[i], 270, 'b' + i, `Kova ${b[0]}–${b[2]}`, step >= 3 ? `${BH[i][0]} | ${BH[i][1]}` : '…'); });
          $('#c6m-svg').innerHTML = s;
          $('#c6m-cap').textContent = cmp >= 0 ? CMP[cmp][1] : STEPS[Math.max(0, step - 1)] + ' (kutularda: Sunucu 1 | Sunucu 2)';
          $('#c6m-keys').innerHTML = '';
          B.forEach((b, i) => { const d = document.createElement('div'); d.className = 'bucket'; const h = document.createElement('h4'); h.textContent = `Kova ${i + 1}`; d.append(h);
            b.forEach(k => { const p = document.createElement('div'); p.style.fontSize = '14px'; const miss = k === '8'; const empty = k === '4';
              p.textContent = empty ? `${k}: (boş)` : step >= 2 ? `${k} → ${H[k]}${miss ? '  (Sunucu 2’de yok!)' : ''}` : k; if (miss && step >= 2) p.style.color = '#ff5d73'; d.append(p); });
            $('#c6m-keys').append(d); });
        };
        const ask = () => {
          $('#c6m-next').disabled = true;
          $('#c6m-q').innerHTML = '<p style="font-weight:600;margin-top:10px">Kaç kova senkronlanmalı?</p>';
          const o = document.createElement('div'); o.className = 'opts'; o.style.gridTemplateColumns = 'repeat(4,1fr)';
          [0, 1, 2, 4].forEach(n => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = String(n); b.onclick = () => { if (n === 1) { b.classList.add('right'); api.solved('Yalnızca kova 7–9 taşınır: aktarım farkla orantılı. Gerçekte 1 milyar anahtar / 1 milyon kova = kova başına 1000 anahtar.'); } else { b.classList.add('wrong'); api.fail('Kırmızı yanan kovaları say: sol dal tamamen eşit, sağ dalda bir kova eşit.'); } }; o.append(b); });
          $('#c6m-q').append(o);
        };
        $('#c6m-next').onclick = () => {
          if (step < 4) { step++; if (step === 4) $('#c6m-next').textContent = 'Karşılaştır ›'; }
          else if (cmp < CMP.length - 1) { cmp++; if (cmp === CMP.length - 1) ask(); }
          draw();
        };
        step = 1; draw();
      } },
    { id: 'c6-dc', after: 'datacenter-outage', type: 'choice', title: 'Senaryo', q: 'Tüm replikaların aynı veri merkezinde. O DC’de büyük bir elektrik kesintisi oldu. Ne olur ve kalıcı çözüm nedir?',
      options: ['Hinted handoff kurtarır', 'Tüm kopyalar aynı anda gider; çözüm veriyi birden çok veri merkezine replike etmek', 'Merkle tree eksik veriyi yeniden üretir', 'W’yi 1 yapmak yeterli'], answer: 1,
      explain: 'Aynı DC’deki node’lar birlikte çökebilir. Cross-DC replikasyon sayesinde bir DC tamamen giderse kullanıcılar diğerlerinden hizmet alır.' },
    { id: 'c6-spof', after: 'kv-architecture', type: 'choice', title: 'Mimari savunması', q: 'Mülakatçı: “Coordinator tek hata noktası değil mi?” En iyi cevap?',
      options: ['Evet, o yüzden onu dikey ölçekleriz', 'Hayır: coordinator sabit bir makine değil; isteği alan herhangi bir node bu rolü üstlenir ve her node aynı sorumlulukları taşır', 'Hayır, çünkü coordinator veri tutmaz', 'Evet ama yedeği vardır'], answer: 1,
      explain: 'Sistem tamamen merkeziyetsiz: her node client API, arıza tespiti, çakışma çözümü, onarım, replikasyon ve depolama motoru görevlerini taşır. Node eklemek/taşımak otomatik olabilir.' },
    { id: 'c6-wp', after: 'write-path', type: 'order', title: 'Yazma yolu', q: 'Bir node’a gelen yazmanın adımlarını sırala.',
      items: ['İstek commit log dosyasına kalıcı olarak yazılır', 'Veri memory cache’e kaydedilir', 'Cache dolunca ya da eşik aşılınca diskteki SSTable’a flush edilir'],
      explain: 'Önce kalıcılık (commit log), sonra hız (bellek), sonra kalıcı ve sıralı depolama (SSTable).' },
    { id: 'c6-rp', after: 'read-path-bloom', type: 'order', title: 'Okuma yolu (cache miss)', q: 'Bellekte olmayan bir anahtarın okuma adımlarını sırala.',
      items: ['Memory cache kontrol edilir', 'Yoksa bloom filter kontrol edilir', 'Bloom filter anahtarı içerebilecek SSTable’ları belirler', 'O SSTable’lar sonucu döner', 'Sonuç istemciye iletilir'],
      explain: 'Bloom filter sayesinde her okuma tüm SSTable’ları taramaz; yalnızca anahtarı içerebilecek olanlara bakılır.' },
    { id: 'c6-bloom', after: 'read-path-bloom', type: 'choice', title: 'Çeldirici', q: '“Bellekte olmayan her okuma, diskteki tüm SSTable’ları sırayla tarar.” Bu cümle doğru mu?',
      options: ['Doğru, başka yolu yok', 'Yanlış: bloom filter anahtarı içerebilecek SSTable’ları söyler, diğerleri hiç açılmaz', 'Doğru, ama sadece gece', 'Yanlış: okumalar her zaman commit log’dan yapılır'], answer: 1,
      explain: 'Bloom filter gereksiz disk aramalarını önleyen hızlı bir ön elemedir.' },
    { id: 'c6-sum', after: 'kv-summary-table', type: 'buckets', title: 'Hedef → teknik', q: 'Her hedefi onu sağlayan tekniğe yerleştir.', buckets: ['Consistent hashing', 'Replikasyon (çoklu / cross-DC)', 'Versioning + vector clock', 'Quorum consensus', 'Sloppy quorum + hinted handoff', 'Merkle tree'],
      items: [{ text: 'Büyük veri saklamak', bucket: 0 }, { text: 'Dataset partition', bucket: 0 }, { text: 'Incremental scalability', bucket: 0 }, { text: 'Heterogeneity', bucket: 0 }, { text: 'Okumada yüksek erişilebilirlik', bucket: 1 },
        { text: 'Yazmada yüksek erişilebilirlik', bucket: 2 }, { text: 'Ayarlanabilir tutarlılık', bucket: 3 }, { text: 'Geçici arızalar', bucket: 4 }, { text: 'Kalıcı arızalar', bucket: 5 }, { text: 'Veri merkezi kesintisi', bucket: 1 }],
      explain: 'Bu tabloyu tek cümlelik eşleşmeler olarak ezbere bilmek deep dive’da büyük güven verir.' },
    { id: 'c6-trade', after: 'trade', type: 'choice', title: 'Son karar', q: 'Oyun platformun için “arkadaş listesi ve son görülme” verisini saklayacaksın. Bölünme anında birkaç saniyelik bayat veri sorun değil ama sistem asla cevapsız kalmamalı. Seçimin?',
      options: ['CP + strict quorum: hata dönmek daha güvenli', 'AP + eventual consistency, sloppy quorum ve vector clock ile çakışma çözümü', 'CA: bölünmeyi yok say', 'Tek sunuculu hash table'], answer: 1,
      explain: 'Yanıt vermeye devam etmek bayatlıktan değerliyse AP. Bu bölümün key-value store’u da yüksek erişilebilirlik hedeflediği için bu yolu seçiyor.' },
  ],
};
