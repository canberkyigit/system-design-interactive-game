// Seviye 5: Consistent hashing — diyagramlar ve mini görevler. Metin içeriği data/ch05.json'dadır.
import { sha1_32, buildRing, lookup } from '../sims/ch05.js';

const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166';

// Diyagram halkası: düğümleri saat yönünde (üstten başlayarak) bir elips üzerine dizer, ardışık düğümleri okla bağlar.
function ring(items, opts = {}) {
  const n = items.length, cx = 500, cy = 265, rx = opts.rx || 370, ry = opts.ry || 195;
  const nodes = items.map(([id, kind, label, sub], k) => { const a = -Math.PI / 2 + k * 2 * Math.PI / n; return { id, kind, label, sub, x: Math.round(cx + rx * Math.cos(a)), y: Math.round(cy + ry * Math.sin(a)) }; });
  const edges = opts.noRing ? [] : items.map((it, k) => ({ from: it[0], to: items[(k + 1) % n][0], dashed: true }));
  return { nodes, edges };
}
const K = (id, label) => [id, 'doc', label || id];
const S = (id, label, sub) => [id, 'server', label || id, sub];

const R8 = ring([K('key0'), S('s0'), K('key1'), S('s1'), K('key2'), S('s2'), K('key3'), S('s3')]);
const D_LOOKUP = {
  title: 'Saat yönünde ilk sunucu',
  ...R8,
  flows: [{ name: 'Lookup', steps: [
    { from: 'key0', to: 's0', text: 'key0’ın konumundan saat yönünde yürü: ilk rastlanan sunucu s0. key0 orada.' },
    { from: 'key1', to: 's1', text: 'key1 → s1.' },
    { from: 'key2', to: 's2', text: 'key2 → s2.' },
    { from: 'key3', to: 's3', text: 'key3 → s3. Halkanın sonuna gelseydik 0’dan devam ederdik.' }] }],
};
const R9 = ring([K('key0'), S('s4', 's4', 'yeni'), S('s0'), K('key1'), S('s1'), K('key2'), S('s2'), K('key3'), S('s3')]);
const D_ADD = {
  title: 's4 eklendi: yalnızca key0 taşınır',
  ...R9,
  flows: [
    { name: 'Önce', steps: [{ from: 'key0', to: 's0', text: 's4 yokken key0’dan saat yönünde ilk sunucu s0’dı.' }, { from: 'key1', to: 's1', text: 'key1 s1’de, key2 s2’de, key3 s3’te.' }] },
    { name: 's4 eklendi', color: GOLD, steps: [
      { from: 's4', to: 's4', text: 's4 adının hash’iyle halkaya iner: key0 ile s0’ın arasına.' },
      { from: 'key0', to: 's4', text: 'Artık key0’dan saat yönünde ilk sunucu s4: key0 taşınır.' },
      { from: 'key1', to: 's1', text: 'key1, key2, key3 için hiçbir şey değişmedi; yerlerinde kalırlar.' }] }],
};
const D_REMOVE = {
  title: 's1 çıkarıldı: yalnızca key1 taşınır',
  ...ring([K('key0'), S('s0'), K('key1'), S('s1', 's1 ✕', 'kaldırıldı'), K('key2'), S('s2'), K('key3'), S('s3')]),
  flows: [{ name: 's1 kaldırıldı', color: RED, steps: [
    { from: 's1', to: 's1', text: 's1 halkadan çıkıyor.' },
    { from: 'key1', to: 's2', text: 'key1’den saat yönünde yürüyünce artık ilk sunucu s2: key1 oraya taşınır.' },
    { from: 'key0', to: 's0', text: 'key0, key2 ve key3 etkilenmez.' }] }],
};
const D_AFF = {
  title: 'Etkilenen aralık: saat yönünün tersine tara',
  ...ring([S('s0'), K('ka'), S('s1'), K('kb'), S('s2'), K('kc'), S('s3'), K('kd'), S('s4', 's4', 'yeni')]),
  flows: [
    { name: 's4 eklendi', color: GOLD, steps: [
      { from: 's4', to: 's3', text: 's4’ten saat yönünün TERSİNE git; ilk rastlanan sunucu s3.' },
      { from: 'kd', to: 's4', text: 's3 ile s4 arasındaki key’ler (kd) s4’e taşınır. Başka hiçbir key etkilenmez.' }] },
    { name: 's1 kaldırıldı', color: RED, steps: [
      { from: 's1', to: 's0', text: 'Kaldırılan s1’den saat yönünün tersine git: ilk sunucu s0.' },
      { from: 'ka', to: 's2', text: 's0 ile s1 arasındaki key’ler (ka) saat yönündeki bir sonraki sunucuya, s2’ye taşınır.' }] }],
};
const D_MOD = {
  title: 'serverIndex = hash(key) % N',
  nodes: [{ id: 'c', kind: 'user', x: 110, y: 265, label: 'Cache istemcisi' }, { id: 'h', kind: 'hash', x: 380, y: 265, label: 'hash % N' },
    { id: 's0', kind: 'server', x: 760, y: 60, label: 'server 0' }, { id: 's1', kind: 'server', x: 760, y: 197, label: 'server 1' }, { id: 's2', kind: 'server', x: 760, y: 333, label: 'server 2' }, { id: 's3', kind: 'server', x: 760, y: 470, label: 'server 3' }],
  edges: [['c', 'h'], ['h', 's0'], ['h', 's1'], ['h', 's2'], ['h', 's3']],
  flows: [
    { name: 'N = 4', color: GREEN, steps: [
      { from: 'c', to: 'h', text: 'key0’ın hash’i 18358617.' },
      { from: 'h', to: 's1', text: '18358617 % 4 = 1 → istemci server 1’e gider. Havuz sabitken sorun yok.' }] },
    { name: 'server 1 düştü (N = 3)', color: RED, steps: [
      { from: 's1', to: 's1', text: 'server 1 çevrimdışı; havuzda 3 sunucu kaldı.' },
      { from: 'c', to: 'h', text: 'Hash aynı (18358617) ama artık % 3 alınıyor.' },
      { from: 'h', to: 's0', text: '18358617 % 3 = 0 → server 0. Veri orada değil: cache miss.' },
      { from: 'h', to: 's3', text: 'Kalan sunucular [server 0, server 2, server 3] sırayla 0, 1, 2 indeksini alır. Sorunsuz key3 bile (35863496 % 3 = 2) server 0’dan server 3’e kaydı. 8 key’den 5’i yer değiştirdi.' }] }],
};

export default {
  diagrams: {
    intro: {
      title: 'Hash ring: key’ler ve sunucular aynı halkada',
      ...R8,
      flows: [
        { name: 'Lookup', steps: [
          { from: 'key0', to: 's0', text: 'Her key halkadaki konumundan saat yönünde ilerler; ilk sunucu sahibidir.' },
          { from: 'key2', to: 's2', text: 'key2 → s2. Sunucu sayısı formüle hiç girmiyor.' }] },
        { name: 'Sunucu düştü', color: RED, steps: [
          { from: 's1', to: 's1', text: 's1 çöktü.' },
          { from: 'key1', to: 's2', text: 'Yalnızca s1’in key’i (key1) bir sonraki sunucuya kayar. Fırtına yok!' }] }],
    },
    'rehashing-problem': D_MOD,
    'cache-miss-storm': {
      nodes: [{ id: 'c', kind: 'user', x: 110, y: 265, label: 'Binlerce istemci' }, { id: 'a', kind: 'cache', x: 450, y: 90, label: 'Cache 0' }, { id: 'b', kind: 'cache', x: 450, y: 265, label: 'Cache 2' }, { id: 'd', kind: 'cache', x: 450, y: 440, label: 'Cache 3' }, { id: 'db', kind: 'db', x: 830, y: 265, label: 'Veritabanı', sub: 'aşırı yük' }],
      edges: [['c', 'a'], ['c', 'b'], ['c', 'd'], ['a', 'db'], ['b', 'db'], ['d', 'db']],
      flows: [{ name: 'Fırtına', color: RED, steps: [
        { from: 'c', to: 'a', text: 'N değişti; istemcilerin çoğu key’i artık başka bir sunucuda arıyor.' },
        { from: 'a', to: 'db', text: 'Yeni sunucuda veri yok: miss → veritabanına git.' },
        { from: 'c', to: 'd', text: 'Aynı şey key’lerin çoğu için aynı anda oluyor…' },
        { from: 'd', to: 'db', text: '…tüm yük arkadaki veritabanına biner: cache miss fırtınası.' }] }],
    },
    'hash-space-ring': {
      title: 'Doğrudan halkaya',
      ...ring([['x0', 'hash', 'x0 = 0'], ['q1', 'generic', '¼ uzay'], ['q2', 'generic', '½ uzay'], ['q3', 'generic', '¾ uzay'], ['xn', 'hash', 'xn', '2^160 − 1']]),
      flows: [{ name: 'Uçları birleştir', steps: [
        { from: 'x0', to: 'q1', text: 'SHA-1 çıktısı 0’dan başlar…' },
        { from: 'q2', to: 'q3', text: '…ve 2^160 − 1’e kadar tek bir doğru üzerinde sıralanır.' },
        { from: 'q3', to: 'xn', text: 'xn en büyük değer.' },
        { from: 'xn', to: 'x0', text: 'İki ucu birleştir: xn’den sonra yine 0 gelir. Doğru bir halkaya dönüştü.' }] }],
    },
    'hash-servers': {
      title: 'Sunucuları halkaya yerleştir',
      nodes: [...ring([S('s0'), S('s1'), S('s2'), S('s3')]).nodes, { id: 'f', kind: 'hash', x: 500, y: 265, label: 'f = SHA-1' }],
      edges: [...ring([S('s0'), S('s1'), S('s2'), S('s3')]).edges, ['f', 's0'], ['f', 's1'], ['f', 's2'], ['f', 's3']],
      flows: [{ name: 'Konum = f(IP ya da ad)', steps: [
        { from: 'f', to: 's0', text: 'f(“s0” ya da IP’si) halkadaki konumunu verir.' },
        { from: 'f', to: 's1', text: 'Aynı fonksiyon s1 için…' },
        { from: 'f', to: 's2', text: '…s2 için…' },
        { from: 'f', to: 's3', text: '…ve s3 için. Sunucular ve key’ler aynı uzayda yaşar.' }] }],
    },
    'hash-keys': {
      title: 'Key’leri de aynı halkaya hashle',
      nodes: [...R8.nodes, { id: 'f', kind: 'hash', x: 500, y: 265, label: 'f(key)', sub: 'modulo yok' }],
      edges: [...R8.edges, ['f', 'key0'], ['f', 'key1'], ['f', 'key2'], ['f', 'key3']],
      flows: [{ name: 'Key konumları', steps: [
        { from: 'f', to: 'key0', text: 'key0’ın konumu doğrudan hash değeri: % N yok.' },
        { from: 'f', to: 'key1', text: 'Sunucu sayısı değişse de key1’in konumu değişmez.' },
        { from: 'f', to: 'key2', text: 'key2…' },
        { from: 'f', to: 'key3', text: 'key3. Değişebilecek tek şey, saat yönündeki ilk sunucunun kim olduğu.' }] }],
    },
    'server-lookup': D_LOOKUP,
    'add-server': D_ADD,
    'remove-server': D_REMOVE,
    'basic-approach-issues': {
      title: 'Temel yaklaşımın açığı',
      ...ring([S('s0'), K('k0', 'key'), S('s1', 's1 ✕'), K('k1', 'key'), S('s2'), K('k2', 'key'), S('s3'), K('k3', 'key')]),
      flows: [
        { name: 'Partition dengesizliği', color: RED, steps: [
          { from: 's1', to: 's1', text: 'Başta dört sunucu eşit aralıklı; her birinin partition’ı (komşu sunucuyla arasındaki aralık) çeyrek halka.' },
          { from: 'k0', to: 's2', text: 's1 çıkınca s0 ile s1 arasındaki aralık da s2’ye kaldı.' },
          { from: 'k1', to: 's2', text: 's2’nin partition’ı artık s0 ve s3’ünkünün iki katı.' }] },
        { name: 'Key dağılımı', color: GOLD, steps: [
          { from: 'k2', to: 's3', text: 'Sunucular halkada rastgele konumlara düşer; bazıları birbirine çok yakın olabilir.' },
          { from: 'k3', to: 's0', text: 'O zaman key’lerin çoğu tek bir sunucuya yığılır, diğerleri boş kalır. Çare: virtual node’lar.' }] }],
    },
    'virtual-nodes': {
      title: 'Her sunucu, halkada birçok sanal düğüm',
      ...ring([K('k0'), [ 's1_1', 'node', 's1_1', 'server 1'], ['s0_1', 'server', 's0_1', 'server 0'], K('k1'), ['s1_2', 'node', 's1_2', 'server 1'], ['s0_2', 'server', 's0_2', 'server 0'], ['s1_0', 'node', 's1_0', 'server 1'], ['s0_0', 'server', 's0_0', 'server 0']]),
      flows: [{ name: 'Vnode lookup', steps: [
        { from: 'k0', to: 's1_1', text: 'k0’dan saat yönünde ilk karşılaşılan virtual node s1_1.' },
        { from: 's1_1', to: 's1_1', text: 's1_1, server 1’i temsil eder: k0 server 1’de saklanır.' },
        { from: 'k1', to: 's1_2', text: 'k1 → s1_2 → yine server 1.' },
        { from: 's0_2', to: 's0_2', text: 'Her sunucu artık tek büyük değil, birçok küçük partition’dan sorumlu: dağılım dengelenir.' }] }],
    },
    'find-affected-keys': D_AFF,
    'consistent-hashing-benefits': {
      nodes: [{ id: 'a', kind: 'doc', x: 120, y: 90, label: 'Ünlü A' }, { id: 'b', kind: 'doc', x: 120, y: 265, label: 'Ünlü B' }, { id: 'c', kind: 'doc', x: 120, y: 440, label: 'Ünlü C' },
        { id: 'h', kind: 'hash', x: 450, y: 265, label: 'Hash ring', sub: 'vnode’lu' }, { id: 's0', kind: 'server', x: 820, y: 90, label: 'Shard 0' }, { id: 's1', kind: 'server', x: 820, y: 265, label: 'Shard 1' }, { id: 's2', kind: 'server', x: 820, y: 440, label: 'Shard 2' }],
      edges: [['a', 'h'], ['b', 'h'], ['c', 'h'], ['h', 's0'], ['h', 's1'], ['h', 's2']],
      flows: [{ name: 'Hotspot’u dağıt', steps: [
        { from: 'a', to: 'h', text: 'Üç süper popüler profil key’i.' },
        { from: 'h', to: 's0', text: 'Dengeli dağılım sayesinde biri shard 0’a…' },
        { from: 'h', to: 's1', text: '…biri shard 1’e…' },
        { from: 'h', to: 's2', text: '…biri shard 2’ye düşer; tek bir shard boğulmaz. Üstelik ekleme/çıkarmada az key taşınır, yatay ölçekleme kolaylaşır.' }] }],
    },
    'real-world-usage': {
      nodes: [{ id: 'h', kind: 'hash', x: 500, y: 265, label: 'Consistent hashing' }, { id: 'dy', kind: 'kv', x: 500, y: 70, label: 'Dynamo', sub: 'partitioning' },
        { id: 'ca', kind: 'db', x: 850, y: 180, label: 'Cassandra', sub: 'veri partitioning' }, { id: 'di', kind: 'ws', x: 760, y: 450, label: 'Discord', sub: 'sohbet' },
        { id: 'ak', kind: 'cdn', x: 240, y: 450, label: 'Akamai', sub: 'CDN' }, { id: 'mg', kind: 'lb', x: 150, y: 180, label: 'Maglev', sub: 'load balancer' }],
      edges: [['h', 'dy'], ['h', 'ca'], ['h', 'di'], ['h', 'ak'], ['h', 'mg']],
      flows: [{ name: 'Nerelerde?', steps: [
        { from: 'h', to: 'dy', text: 'Amazon Dynamo’nun partitioning bileşeni.' },
        { from: 'h', to: 'ca', text: 'Apache Cassandra’da kümedeki veri bölümlendirmesi.' },
        { from: 'h', to: 'di', text: 'Discord sohbet uygulaması.' },
        { from: 'h', to: 'ak', text: 'Akamai içerik dağıtım ağı.' },
        { from: 'h', to: 'mg', text: 'Maglev ağ load balancer’ı. Seviye 6’daki key-value store da bu halkayı kullanacak.' }] }],
    },
    'flow:0': D_MOD,
    'flow:1': D_LOOKUP,
    'flow:2': D_ADD,
    'flow:3': D_REMOVE,
  },

  interactions: [
    { id: 'c5-mod', after: 'rehashing-problem', type: 'custom', title: 'Modulo hesap makinesi', q: 'Önce her key için hash % 4 sunucusunu seç. Sonra server 1 çöksün: kalan sunucular [server 0, server 2, server 3] sırasıyla 0, 1, 2 indeksini alır; hash % 3 ile yeni sunucuyu seç.',
      mount(el, api) {
        const H = [18358617, 26143584, 18131146, 35863496, 34085809, 27581703, 38164978, 22530351];
        const alive = ['server 0', 'server 2', 'server 3'];
        let phase = 1;
        el.innerHTML = `<div class="scroll"><table style="border-collapse:collapse;width:100%;font-size:14px" id="c5m-t"></table></div><div class="navrow"><button class="primary" id="c5m-chk">Kontrol et</button></div><div id="c5m-q"></div>`;
        const $ = s => el.querySelector(s);
        const sel = (id, opts) => `<select id="${id}" aria-label="${id}"><option value="">?</option>${opts.map(o => `<option>${o}</option>`).join('')}</select>`;
        const draw = () => {
          let h = `<tr style="text-align:left"><th>Key</th><th>Hash</th><th>% 4 → sunucu</th>${phase >= 2 ? '<th>% 3 → sunucu</th>' : ''}</tr>`;
          H.forEach((x, i) => { h += `<tr style="border-top:1px solid #1f5a60"><td>key${i}</td><td style="font-family:var(--mono)">${x}</td><td>${phase === 1 ? sel('a' + i, ['server 0', 'server 1', 'server 2', 'server 3']) : 'server ' + (x % 4)}</td>${phase >= 2 ? `<td>${phase === 2 ? sel('b' + i, alive) : `<b style="color:${alive[x % 3] !== 'server ' + (x % 4) ? '#ff5d73' : '#5ee6a8'}">${alive[x % 3]}</b>`}</td>` : ''}</tr>`; });
          $('#c5m-t').innerHTML = h;
        };
        $('#c5m-chk').onclick = () => {
          if (phase === 1) { const bad = H.filter((x, i) => $('#a' + i).value !== 'server ' + (x % 4)).length; if (bad) return api.fail(`${bad} satır hatalı. Örnek: 18358617 % 4 = 1 (son iki hane 17, 17 % 4 = 1).`); phase = 2; draw(); $('#c5m-q').innerHTML = '<p class="muted">Server 1 çöktü! Şimdi % 3 sütununu doldur. İpucu: bir sayının % 3’ü, rakamları toplamının % 3’üne eşittir.</p>'; return; }
          if (phase === 2) { const bad = H.filter((x, i) => $('#b' + i).value !== alive[x % 3]).length; if (bad) return api.fail(`${bad} satır hatalı. İndeks 0 → server 0, 1 → server 2, 2 → server 3.`); phase = 3; draw(); $('#c5m-chk').hidden = true;
            $('#c5m-q').innerHTML = '<p style="font-weight:600">Kırmızılar yer değiştirdi. Kaç key taşındı?</p><div class="opts" style="grid-template-columns:repeat(4,1fr)">' + [2, 3, 5, 8].map(n => `<button class="opt" data-n="${n}">${n}</button>`).join('') + '</div>';
            $('#c5m-q').querySelectorAll('[data-n]').forEach(b => b.onclick = () => { if (+b.dataset.n === 5) { b.classList.add('right'); api.solved('8 key’den 5’i (key0, key3, key4, key5, key7) taşındı; oysa çöken sunucuda yalnızca 2 key vardı. İstemcilerin çoğu yanlış sunucuya gider: cache miss fırtınası.'); } else { b.classList.add('wrong'); api.fail('Kırmızı satırları say.'); } });
          }
        };
        draw();
      } },
    { id: 'c5-storm', after: 'cache-miss-storm', type: 'choice', title: 'Senaryo', q: 'Modulo hashing kullanan bir cache kümesinde gece bir sunucu çöktü ve veritabanı CPU’su tavan yaptı. En iyi açıklama?',
      options: ['Çöken sunucudaki key’ler kayboldu, bu kadar', 'N değiştiği için key’lerin çoğu başka sunucuya eşlendi; istemciler yanlış yerde arayıp toplu miss yaşıyor', 'Veritabanı indeksleri bozuldu', 'Cache TTL’leri aynı anda doldu'], answer: 1,
      explain: 'Sorun yalnızca kaybolan sunucu değil; % N’deki N değişince key’lerin çoğu yeniden eşlenir ve miss’ler veritabanına yığılır.' },
    { id: 'c5-kn', after: 'consistent-hashing-definition', type: 'choice', title: 'Hesapla', q: '1.000.000 key ve 10 slot var. Consistent hashing ile bir slot eklenip çıkarıldığında ortalama kaç key yeniden eşlenir?',
      options: ['Yaklaşık 10', 'Yaklaşık 100.000 (k/n)', 'Yaklaşık 900.000', '1.000.000’un hepsi'], answer: 1,
      explain: 'Ortalama k/n = 1.000.000 / 10 = 100.000 key. Geleneksel hash tablosunda neredeyse hepsi yer değiştirirdi.' },
    { id: 'c5-wrap', after: 'hash-space-ring', type: 'choice', title: 'Hızlı kontrol', q: 'SHA-1 halkasında, en büyük değer olan 2^160 − 1’den saat yönünde bir adım sonra hangi değer gelir?',
      options: ['2^160', '0', 'Halka orada biter', '2^159'], answer: 1,
      explain: 'Hash uzayının iki ucu birleştirildiği için en büyük değerden sonra yeniden 0 gelir; saat yönünde arama her zaman bir sunucu bulur.' },
    { id: 'c5-nomod', after: 'hash-keys', type: 'choice', title: 'Neden işe yarıyor?', q: 'Halkada key konumu neden sunucu sayısı değişince değişmez?',
      options: ['Çünkü key’ler sunuculara kopyalanır', 'Çünkü konum doğrudan f(key); hesaba % N gibi sunucu sayısına bağlı bir işlem girmez', 'Çünkü SHA-1 her zaman aynı sunucuyu döndürür', 'Çünkü key’ler sıralı saklanır'], answer: 1,
      explain: 'Modulo yok: key’in konumu sabittir. Değişebilecek tek şey, saat yönünde ilk karşılaşılan sunucunun kim olduğudur.' },
    { id: 'c5-look', after: 'server-lookup', type: 'custom', title: 'Halkada yürü', q: 'Önce her key için saat yönündeki sunucuya dokun. Sonra s4 eklenince ve s1 çıkınca taşınan key’leri işaretle.',
      mount(el, api) {
        const P = { key0: 20, s0: 60, key1: 110, s1: 150, key2: 200, s2: 240, key3: 290, s3: 330, s4: 40 };
        const keys = ['key0', 'key1', 'key2', 'key3'];
        let servers = ['s0', 's1', 's2', 's3'], phase = 0, qi = 0, marked = new Set();
        el.innerHTML = `<p id="c5l-p" style="font-weight:600"></p><svg id="c5l-s" viewBox="0 0 360 300" width="100%" style="max-width:440px;display:block;margin:auto" role="img" aria-label="Hash halkası"></svg><div class="navrow"><span></span><button class="primary" id="c5l-ok" hidden>Onayla</button></div>`;
        const $ = s => el.querySelector(s);
        const owner = (k, srv) => { const p = P[k]; return srv.slice().sort((a, b) => ((P[a] - p + 360) % 360) - ((P[b] - p + 360) % 360))[0]; };
        const xy = (deg, r = 110) => { const a = (deg - 90) * Math.PI / 180; return [180 + r * Math.cos(a), 150 + r * Math.sin(a)]; };
        const draw = () => {
          const s = $('#c5l-s'); let h = '<circle cx="180" cy="150" r="110" fill="none" stroke="#1f5a60" stroke-width="8"/><text x="180" y="150" fill="#a9c4bf" font-size="12" text-anchor="middle" font-family="Rubik">saat yönü ↻</text>';
          [...servers, ...keys].forEach(id => { const [x, y] = xy(P[id]); const isS = id[0] === 's'; const [lx, ly] = xy(P[id], 138);
            h += `<g data-id="${id}" style="cursor:pointer" tabindex="0" role="button" aria-label="${id}"><circle cx="${x}" cy="${y}" r="20" fill="transparent"/><circle cx="${x}" cy="${y}" r="${isS ? 13 : 9}" fill="${isS ? '#5aa9ff' : marked.has(id) ? '#ffd166' : '#f4ead5'}" stroke="#062a2f" stroke-width="3"/><text x="${lx}" y="${ly + 4}" fill="${isS ? '#5aa9ff' : '#f4ead5'}" font-size="13" text-anchor="middle" font-family="Rubik" font-weight="600">${id}</text></g>`; });
          s.innerHTML = h;
          s.querySelectorAll('[data-id]').forEach(g => { const f = () => click(g.dataset.id); g.addEventListener('click', f); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }); });
          $('#c5l-p').textContent = phase === 0 ? `${keys[qi]} hangi sunucuda? Sunucuya dokun.` : phase === 1 ? 's4 eklendi (key0 ile s0 arasına). Taşınan key’lere dokunup işaretle, sonra Onayla.' : phase === 2 ? 'Şimdi s1 kaldırıldı. Taşınan key’leri işaretle ve Onayla.' : 'Tamam!';
          $('#c5l-ok').hidden = !(phase === 1 || phase === 2);
        };
        let prevOwners = {};
        const click = id => {
          if (phase === 0) { if (id[0] !== 's') return; const want = owner(keys[qi], servers); if (id !== want) return api.fail(`${keys[qi]}’dan saat yönünde (artan açıyla) yürü; ilk rastladığın sunucu sahibidir.`); qi++; if (qi >= keys.length) { phase = 1; keys.forEach(k => prevOwners[k] = owner(k, servers)); servers = [...servers, 's4']; } draw(); return; }
          if (phase === 1 || phase === 2) { if (id[0] !== 'k') return; marked.has(id) ? marked.delete(id) : marked.add(id); draw(); }
        };
        $('#c5l-ok').onclick = () => {
          const moved = keys.filter(k => owner(k, servers) !== prevOwners[k]);
          if (moved.length !== marked.size || moved.some(k => !marked.has(k))) return api.fail(phase === 1 ? 'Yalnızca yeni sunucu ile saat yönünün tersindeki önceki sunucu arasındaki key’ler taşınır.' : 'Kaldırılan sunucunun key’leri saat yönündeki bir sonraki sunucuya geçer; diğerleri yerinde kalır.');
          if (phase === 1) { phase = 2; marked.clear(); keys.forEach(k => prevOwners[k] = owner(k, servers)); servers = servers.filter(s => s !== 's1'); draw(); return; }
          phase = 3; draw(); api.solved('s4 eklenince yalnızca key0 (s0 → s4), s1 çıkınca yalnızca key1 (s1 → s2) taşındı. Modulo’daki 5/8’lik fırtınayla karşılaştır!');
        };
        draw();
      } },
    { id: 'c5-issues', after: 'basic-approach-issues', type: 'custom', title: 'İki sorunu gör', q: 'Sahne 1: s1’i kaldır ve s2’nin partition’ını karşılaştır. Sahne 2: sunucular halkaya kötü düşmüş; key’lerin çoğu kime gidiyor?',
      mount(el, api) {
        let scene = 1, removed = false, vn = false, ok1 = false, ok2 = false;
        el.innerHTML = `<div class="simctl" id="c5i-ctl"></div><svg id="c5i-s" viewBox="0 0 360 300" width="100%" style="max-width:440px;display:block;margin:auto" role="img" aria-label="Halka"></svg><p id="c5i-q" style="font-weight:600"></p><div class="opts" id="c5i-o" style="grid-template-columns:repeat(4,1fr)"></div>`;
        const $ = s => el.querySelector(s);
        const xy = (deg, r = 110) => { const a = (deg - 90) * Math.PI / 180; return [180 + r * Math.cos(a), 150 + r * Math.sin(a)]; };
        const arc = (a0, a1, col) => { const [x0, y0] = xy(a0), [x1, y1] = xy(a1); const big = ((a1 - a0 + 360) % 360) > 180 ? 1 : 0; return `<path d="M${x0} ${y0} A110 110 0 ${big} 1 ${x1} ${y1}" fill="none" stroke="${col}" stroke-width="10" stroke-opacity=".8"/>`; };
        const COL = ['#5aa9ff', '#ff6b4a', '#5ee6a8', '#ffd166'];
        const keys2 = [60, 75, 90, 105, 120, 135, 150, 165, 180, 330, 10];
        const draw = () => {
          const c = $('#c5i-ctl'); c.innerHTML = '';
          const b = (t, f, on) => { const x = document.createElement('button'); x.textContent = t; x.className = on ? 'primary' : 'ghost'; x.onclick = f; c.append(x); };
          let h = '<circle cx="180" cy="150" r="110" fill="none" stroke="#1f5a60" stroke-width="10"/>';
          let srv; const counts = [0, 0, 0, 0];
          if (scene === 1) {
            b(removed ? 's1’i geri koy' : 's1’i kaldır', () => { removed = !removed; draw(); }, removed);
            srv = [[0, 0], [90, 1], [180, 2], [270, 3]].filter(s => !(removed && s[1] === 1));
            srv.forEach((s, k) => { const prev = srv[(k - 1 + srv.length) % srv.length][0]; h += arc(prev, s[0], COL[s[1]]); });
          } else {
            if (ok2) b(vn ? 'Virtual node’ları kapat' : 'Virtual node’ları aç (3’er)', () => { vn = !vn; draw(); }, vn);
            srv = vn ? [[40, 0], [45, 1], [200, 2], [205, 3], [100, 0], [130, 1], [160, 3], [250, 2], [280, 1], [310, 3], [340, 0], [20, 2]] : [[40, 0], [45, 1], [200, 2], [205, 3]];
            const sorted = srv.slice().sort((a, b2) => a[0] - b2[0]);
            keys2.forEach(k => { const o = sorted.find(s => s[0] >= k) || sorted[0]; counts[o[1]]++; const [x, y] = xy(k, 92); h += `<circle cx="${x}" cy="${y}" r="5" fill="${COL[o[1]]}"/>`; });
          }
          srv.forEach(([d, i]) => { const [x, y] = xy(d); const [lx, ly] = xy(d, 134); h += `<circle cx="${x}" cy="${y}" r="9" fill="${COL[i]}" stroke="#062a2f" stroke-width="3"/>`; if (scene === 1 || !vn) h += `<text x="${lx}" y="${ly + 4}" fill="${COL[i]}" font-size="13" text-anchor="middle" font-family="Rubik" font-weight="600">s${i}</text>`; });
          if (scene === 2) h += `<text x="180" y="146" fill="#f4ead5" font-size="12" text-anchor="middle" font-family="Rubik">${counts.map((n, i) => 's' + i + ':' + n).join('  ')}</text>`;
          $('#c5i-s').innerHTML = h;
          const o = $('#c5i-o'); o.innerHTML = '';
          if (scene === 1) { $('#c5i-q').textContent = removed ? 's2’nin partition’ı (s0’dan s2’ye kadar), s0’ınkinin kaç katı?' : 'Önce s1’i kaldır.'; if (removed) [1, 2, 3, 4].forEach(n => { const x = document.createElement('button'); x.className = 'opt'; x.textContent = n + ' kat'; x.onclick = () => { if (n === 2) { ok1 = true; scene = 2; api.toast('Doğru: 2 kat. Sahne 2’ye geçildi.'); draw(); } else { x.classList.add('wrong'); api.fail('Renkli yayların uzunluklarını karşılaştır: s2’nin yayı yarım halka, s0’ınki çeyrek.'); } }; o.append(x); }); }
          else { $('#c5i-q').textContent = vn ? 'Virtual node’larla dağılım nasıl oldu? (Sayılar halkanın ortasında.)' : 'Sunucular dar bölgelere toplanmış. Key’lerin çoğu hangi sunucuya gidiyor?';
            if (!vn) ['s0', 's1', 's2', 's3'].forEach(n => { const x = document.createElement('button'); x.className = 'opt'; x.textContent = n; x.onclick = () => { if (n === 's2') { ok2 = true; api.toast('Doğru: çoğu s2’de, s1 ve s3 boş. Şimdi virtual node’ları aç.'); draw(); } else { x.classList.add('wrong'); api.fail('Key’lerden saat yönünde ilk sunucuyu bul; s1 ve s3 kendinden önceki sunucuya çok yakın.'); } }; o.append(x); });
            else if (ok1 && ok2) api.solved('Temel yaklaşımda partition boyutları eşit tutulamaz ve key’ler tek sunucuya yığılabilir. Virtual node’lar her sunucuyu halkaya serpiştirerek ikisini de hafifletir.'); }
        };
        draw();
      } },
    { id: 'c5-vn', after: 'virtual-nodes', type: 'custom', title: 'Vnode laboratuvarı', q: '4 sunucu, 10.000 key. Sunucu başına vnode sayısını değiştir; yük dengesini ve metadata maliyetini izle. Sonra iki soruyu cevapla.',
      mount(el, api) {
        const STOPS = [1, 3, 10, 50, 100, 200, 300];
        const KH = []; for (let i = 0; i < 10000; i++) KH.push(sha1_32('lab' + i));
        el.innerHTML = `<div class="sliders"><label>Sunucu başına vnode <b id="c5v-v">1</b><input id="c5v-r" type="range" min="0" max="${STOPS.length - 1}" value="0"></label></div><svg id="c5v-s" viewBox="0 0 410 172" width="100%" style="max-width:560px;display:block" role="img" aria-label="Yük çubukları"></svg><p class="muted" id="c5v-t"></p>
          <p style="font-weight:600">1) Kitaptaki deneye göre std’yi ortalamanın ~%5’ine indirmek için sunucu başına kaç vnode gerekir?</p><div class="opts" id="c5v-a" style="grid-template-columns:repeat(4,1fr)"></div>
          <p style="font-weight:600;margin-top:10px">2) k0’dan saat yönünde ilk vnode s1_1. k0 nerede saklanır?</p><div class="opts" id="c5v-b" style="grid-template-columns:1fr 1fr"></div>`;
        const $ = s => el.querySelector(s); const got = [false, false];
        const draw = () => {
          const V = STOPS[+$('#c5v-r').value]; $('#c5v-v').textContent = V;
          const r = buildRing(['s0', 's1', 's2', 's3'], V); const L = { s0: 0, s1: 0, s2: 0, s3: 0 }; KH.forEach(h => L[lookup(r, h).s]++);
          const v = Object.values(L), mean = 2500, sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / 4), max = Math.max(5000, ...v);
          let h = ''; v.forEach((n, i) => { const bh = n / max * 120; h += `<rect x="${20 + i * 70}" y="${140 - bh}" width="46" height="${bh}" fill="${['#5aa9ff', '#ff6b4a', '#5ee6a8', '#ffd166'][i]}"/><text x="${43 + i * 70}" y="160" fill="#a9c4bf" font-size="13" text-anchor="middle" font-family="Rubik">s${i}: ${n}</text>`; });
          const my = 140 - mean / max * 120; h += `<line x1="10" x2="290" y1="${my}" y2="${my}" stroke="#a9c4bf" stroke-dasharray="4 4"/><text x="294" y="${my + 4}" fill="#a9c4bf" font-size="12" font-family="Rubik">ortalama</text>`;
          const mem = 4 * V; h += `<text x="306" y="14" fill="#f4ead5" font-size="13" font-family="Rubik">metadata</text><rect x="310" y="20" width="80" height="10" fill="#031417"/><rect x="310" y="20" width="${Math.min(80, mem / 1200 * 80)}" height="10" fill="#3cc6b4"/><text x="306" y="46" fill="#a9c4bf" font-size="12" font-family="Rubik">${mem} vnode kaydı</text>`;
          $('#c5v-s').innerHTML = h;
          $('#c5v-t').textContent = `Bu halkada ölçülen std / ortalama: %${(sd / mean * 100).toFixed(1)}. (Kitaptaki deney: 100 vnode ≈ %10, 200 vnode ≈ %5. Senin ölçümün rastgeleliğe göre biraz farklı olabilir; eğilim aynı: vnode arttıkça sapma azalır, metadata artar.)`;
        };
        $('#c5v-r').oninput = draw; draw();
        const opts = (box, list, right, ok, bad) => list.forEach((t, i) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = t; b.onclick = () => { if (i === right) { b.classList.add('right'); got[ok] = true; if (got[0] && got[1]) api.solved('Yaklaşık 200 vnode ile std ortalamanın ~%5’i; bedeli daha fazla metadata alanı. Vnode, gerçek sunucusunu temsil eder: s1_1 → server 1.'); else api.toast('Doğru!'); } else { b.classList.add('wrong'); api.fail(bad); } }; $(box).append(b); });
        opts('#c5v-a', ['10', '50', '100', '200'], 3, 0, 'Deneyde 100 vnode ~%10, 200 vnode ~%5 verdi.');
        opts('#c5v-b', ['server 0', 'server 1', 's1_1 adlı ayrı bir fiziksel makine', 'server 2'], 1, 1, 'Virtual node fiziksel bir makine değil, gerçek sunucuya bir referanstır.');
      } },
    { id: 'c5-std', after: 'vnode-std-deviation', type: 'buckets', title: 'Takası tart', q: 'Her sonucu doğru tarafa koy.', buckets: ['Az vnode', 'Çok vnode'],
      items: [{ text: 'Düşük metadata / bellek', bucket: 0 }, { text: 'Yüksek standart sapma, dengesiz yük', bucket: 0 }, { text: 'Daha dengeli key dağılımı', bucket: 1 }, { text: 'Vnode bilgisi için daha fazla alan', bucket: 1 }, { text: '200 vnode’da std ≈ ortalamanın %5’i', bucket: 1 }],
      explain: 'Bu bir takas: vnode sayısını sistemin denge ve bellek ihtiyacına göre ayarlarsın.' },
    { id: 'c5-aff', after: 'find-affected-keys', type: 'custom', title: 'Etkilenen yayı seç', q: 'Görev A: s4 eklendi; taşınacak key’lerin bulunduğu yaya dokun. Görev B: s1 kaldırıldı; etkilenen yayı seç ve key’lerin gideceği sunucuyu söyle.',
      mount(el, api) {
        const SV = { s0: 30, s1: 120, s2: 210, s3: 300, s4: 345 };
        let task = 'A', arcPicked = null;
        el.innerHTML = `<p id="c5a-p" style="font-weight:600"></p><svg id="c5a-s" viewBox="0 0 360 300" width="100%" style="max-width:440px;display:block;margin:auto" role="img" aria-label="Halka ve yaylar"></svg><div class="opts" id="c5a-o" style="grid-template-columns:repeat(4,1fr)"></div>`;
        const $ = s => el.querySelector(s);
        const xy = (deg, r = 110) => { const a = (deg - 90) * Math.PI / 180; return [180 + r * Math.cos(a), 150 + r * Math.sin(a)]; };
        const draw = () => {
          const names = task === 'A' ? ['s0', 's1', 's2', 's3', 's4'] : ['s0', 's1', 's2', 's3', 's4'];
          const sorted = names.slice().sort((a, b) => SV[a] - SV[b]);
          let h = '';
          sorted.forEach((n, k) => { const prev = sorted[(k - 1 + sorted.length) % sorted.length]; const a0 = SV[prev], a1 = SV[n]; const [x0, y0] = xy(a0), [x1, y1] = xy(a1); const big = ((a1 - a0 + 360) % 360) > 180 ? 1 : 0; const id = prev + '-' + n;
            h += `<path data-arc="${id}" d="M${x0} ${y0} A110 110 0 ${big} 1 ${x1} ${y1}" fill="none" stroke="${arcPicked === id ? '#ffd166' : '#1f5a60'}" stroke-width="16" style="cursor:pointer" tabindex="0" role="button" aria-label="${prev} ile ${n} arası"/>`; });
          names.forEach(n => { const [x, y] = xy(SV[n]); const [lx, ly] = xy(SV[n], 136); const gone = task === 'B' && n === 's1'; h += `<circle cx="${x}" cy="${y}" r="10" fill="${gone ? '#5a1a24' : n === 's4' ? '#ffd166' : '#5aa9ff'}" stroke="${gone ? '#ff5d73' : '#062a2f'}" stroke-width="3"/><text x="${lx}" y="${ly + 4}" fill="#f4ead5" font-size="13" text-anchor="middle" font-family="Rubik" font-weight="600">${n}${gone ? ' ✕' : ''}${n === 's4' && task === 'A' ? ' (yeni)' : ''}</text>`; });
          h += '<text x="180" y="154" fill="#a9c4bf" font-size="12" text-anchor="middle" font-family="Rubik">saat yönü ↻</text>';
          $('#c5a-s').innerHTML = h;
          $('#c5a-s').querySelectorAll('[data-arc]').forEach(p => { const f = () => pick(p.dataset.arc); p.addEventListener('click', f); p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }); });
          $('#c5a-p').textContent = task === 'A' ? 'Görev A: s4 eklendi. Hangi yaydaki key’ler s4’e taşınır?' : task === 'B' ? (arcPicked ? 'Bu yaydaki key’ler hangi sunucuya gider?' : 'Görev B: s1 kaldırıldı. Hangi yaydaki key’ler etkilenir?') : 'Tamam!';
          const o = $('#c5a-o'); o.innerHTML = '';
          if (task === 'B' && arcPicked) ['s0', 's2', 's3', 's4'].forEach(n => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = n; b.onclick = () => { if (n === 's2') { task = 'done'; b.classList.add('right'); draw(); api.solved('Ekleme: yeni sunucudan saat yönünün tersine ilk sunucuya kadar olan aralık yeni sunucuya geçer. Çıkarma: kaldırılan sunucudan saat yönünün tersine ilk sunucuya kadar olan aralık, saat yönündeki bir sonraki sunucuya (s2) geçer.'); } else { b.classList.add('wrong'); api.fail('Sahipsiz kalan key’ler saat yönünde yürüyünce ilk hangi sunucuya rastlar?'); } }; o.append(b); });
        };
        const pick = id => {
          if (task === 'A') { if (id === 's3-s4') { arcPicked = null; task = 'B'; api.toast('Doğru: s3 ile s4 arası. Görev B’ye geçildi.'); } else { arcPicked = id; api.fail(id === 's4-s0' ? 'Yanlış yön: etkilenen key’ler yeni sunucunun ÖNCESİNDEDİR (saat yönünün tersine tara).' : 's4’ten saat yönünün tersine yürü; ilk sunucuya kadar olan aralığı seç.'); } draw(); return; }
          if (task === 'B') { if (id === 's0-s1') { arcPicked = id; } else { arcPicked = null; api.fail(id === 's1-s2' ? 'Yanlış yön: s1’den saat yönünün tersine tara.' : 'Kaldırılan s1’den saat yönünün tersine ilk sunucuya kadar olan yay.'); } draw(); }
        };
        draw();
      } },
    { id: 'c5-ben', after: 'consistent-hashing-benefits', type: 'choice', title: 'Senaryo', q: 'Üç süper popüler sanatçının verisi aynı shard’a düştü ve o sunucu sürekli boğuluyor. Bu sorunun adı ve consistent hashing’in katkısı nedir?',
      options: ['Race condition; kilitle çözülür', 'Hotspot key problemi; veriyi daha eşit dağıtarak hafifletir', 'Split brain; quorum ile çözülür', 'Cache miss fırtınası; TTL artırılarak çözülür'], answer: 1,
      explain: 'Belirli bir shard’a aşırı erişim sunucuyu boğar. Consistent hashing (özellikle vnode’larla) veriyi daha eşit dağıtarak bu riski azaltır.' },
    { id: 'c5-use', after: 'real-world-usage', type: 'buckets', title: 'Kovalara ayır', q: 'Kartları ait oldukları kovaya yerleştir.', buckets: ['Consistent hashing kullanan sistem', 'Consistent hashing’in faydası'],
      items: [{ text: 'Amazon Dynamo (partitioning)', bucket: 0 }, { text: 'Apache Cassandra', bucket: 0 }, { text: 'Discord', bucket: 0 }, { text: 'Akamai CDN', bucket: 0 }, { text: 'Maglev load balancer', bucket: 0 },
        { text: 'Ekleme/çıkarmada minimum key taşınır', bucket: 1 }, { text: 'Yatay ölçekleme kolaylaşır', bucket: 1 }, { text: 'Hotspot key problemi hafifler', bucket: 1 }],
      explain: 'Veritabanından CDN’e, sohbetten load balancer’a: hash ring dağıtık sistemlerin temel yapı taşlarından biri.' },
  ],
};
