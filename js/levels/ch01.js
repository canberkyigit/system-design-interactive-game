// Seviye 1: diyagramlar ve mini görevler. Metin içeriği data/ch01.json'dadır.
const U = (id, x, y, label) => ({ id, kind: 'user', x, y, label });

export default {
  diagrams: {
    intro: {
      title: 'Tek sunucudan çok katmanlı mimariye',
      nodes: [U('u', 90, 260, 'Kullanıcılar'), { id: 'dns', kind: 'dns', x: 270, y: 90 }, { id: 'cdn', kind: 'cdn', x: 270, y: 430 }, { id: 'lb', kind: 'lb', x: 320, y: 260 },
        { id: 'w', kind: 'server', x: 520, y: 260, label: 'Web katmanı' }, { id: 'c', kind: 'cache', x: 720, y: 110 }, { id: 'db', kind: 'db', x: 720, y: 290 }, { id: 'q', kind: 'queue', x: 720, y: 440, label: 'Kuyruk' }, { id: 'wk', kind: 'worker', x: 900, y: 440 }],
      edges: [['u', 'dns'], ['u', 'cdn'], ['u', 'lb'], ['lb', 'w'], ['w', 'c'], ['w', 'db'], ['w', 'q'], ['q', 'wk']],
      flows: [{ name: 'Bir isteğin yolculuğu', steps: [
        { from: 'u', to: 'dns', text: 'Tarayıcı alan adını DNS’e sorar ve IP adresini alır.' },
        { from: 'u', to: 'cdn', text: 'Görseller, CSS ve JS en yakın CDN noktasından gelir.' },
        { from: 'u', to: 'lb', text: 'Dinamik istek load balancer’ın public IP’sine gider.' },
        { from: 'lb', to: 'w', text: 'LB isteği sağlıklı bir web sunucusuna dağıtır.' },
        { from: 'w', to: 'c', text: 'Sunucu önce cache’e bakar: veri buradaysa DB’ye hiç gitmez.' },
        { from: 'w', to: 'db', text: 'Cache’te yoksa veritabanından okur ve cache’e yazar.' },
        { from: 'w', to: 'q', text: 'Uzun işler kuyruğa bırakılır, kullanıcı beklemez.' },
        { from: 'q', to: 'wk', text: 'Worker’lar işi asenkron tamamlar.' }] }],
    },
    'single-server': {
      nodes: [U('u', 120, 260, 'Tarayıcı / mobil'), { id: 'dns', kind: 'dns', x: 480, y: 90, label: 'DNS', sub: 'api.mysite.com' }, { id: 's', kind: 'server', x: 820, y: 260, label: 'Tek sunucu', sub: 'web + DB + cache' }],
      edges: [['u', 'dns'], ['u', 's']],
      flows: [{ name: 'İstek akışı', steps: [
        { from: 'u', to: 'dns', text: 'Kullanıcı api.mysite.com’u ister; DNS (genelde üçüncü parti hizmet) sorgulanır.' },
        { from: 'dns', to: 'u', text: 'DNS, IP adresini döndürür (ör. 15.125.23.214).' },
        { from: 'u', to: 's', text: 'Tarayıcı HTTP isteğini doğrudan bu IP’deki sunucuya gönderir.' },
        { from: 's', to: 'u', text: 'Sunucu HTML sayfası ya da JSON yanıt döndürür.' }] }],
    },
    'web-data-tier-split': {
      nodes: [U('u', 120, 260), { id: 'w', kind: 'server', x: 480, y: 260, label: 'Web katmanı' }, { id: 'db', kind: 'db', x: 830, y: 260, label: 'Veri katmanı' }],
      edges: [['u', 'w'], ['w', 'db', 'oku / yaz / güncelle']],
      flows: [{ name: 'Ayrı katmanlar', steps: [
        { from: 'u', to: 'w', text: 'Web/mobil trafiği yalnızca web sunucusuna gelir.' },
        { from: 'w', to: 'db', text: 'Web sunucusu veriyi ayrı bir DB sunucusundan okur/yazar.' },
        { from: 'db', to: 'w', text: 'İki katman artık birbirinden bağımsız ölçeklenebilir.' }] }],
    },
    'load-balancer': {
      groups: [{ label: 'Private IP ağı', x: 520, y: 40, w: 440, h: 440 }],
      nodes: [U('u', 100, 260), { id: 'lb', kind: 'lb', x: 340, y: 260, sub: 'public IP' }, { id: 's1', kind: 'server', x: 700, y: 150, label: 'Sunucu 1' }, { id: 's2', kind: 'server', x: 700, y: 370, label: 'Sunucu 2' }],
      edges: [['u', 'lb'], ['lb', 's1'], ['lb', 's2']],
      flows: [
        { name: 'Normal dağıtım', steps: [
          { from: 'u', to: 'lb', text: 'Kullanıcılar sunuculara değil LB’nin public IP’sine bağlanır.' },
          { from: 'lb', to: 's1', text: 'LB, private IP üzerinden isteği Sunucu 1’e iletir.' },
          { from: 'u', to: 'lb', text: 'Sıradaki istek…' },
          { from: 'lb', to: 's2', text: '…Sunucu 2’ye gider: yük dengelenir.' }] },
        { name: 'Sunucu 1 çöktü', color: '#ff5d73', steps: [
          { from: 'u', to: 'lb', text: 'Sunucu 1 offline oldu. İstek yine LB’ye gelir.' },
          { from: 'lb', to: 's2', text: 'LB tüm trafiği sağlıklı Sunucu 2’ye yönlendirir; site ayakta kalır.' },
          { from: 'lb', to: 's1', text: 'Düşen makinenin yerine havuza sağlıklı bir sunucu konur; LB yeni gelene de iş vermeye başlar. Trafik artınca da aynı şekilde sunucu eklenir.' }] }],
    },
    'db-replication': {
      nodes: [{ id: 'w', kind: 'server', x: 150, y: 260, label: 'Web sunucuları' }, { id: 'm', kind: 'db', x: 520, y: 120, label: 'Master', sub: 'yalnızca yazma' }, { id: 's1', kind: 'db', x: 520, y: 400, label: 'Slave 1', sub: 'okuma' }, { id: 's2', kind: 'db', x: 830, y: 400, label: 'Slave 2', sub: 'okuma' }],
      edges: [['w', 'm', 'yaz'], ['w', 's1', 'oku'], ['m', 's1', 'kopyala'], ['m', 's2', 'kopyala']],
      flows: [{ name: 'Yazma ve okuma ayrımı', steps: [
        { from: 'w', to: 'm', text: 'INSERT/UPDATE/DELETE yalnızca master’a gider.' },
        { from: 'm', to: 's1', text: 'Master değişikliği slave’lere kopyalar.' },
        { from: 'm', to: 's2', text: 'Birden fazla slave: okumalar paralel işlenir, performans artar.' },
        { from: 'w', to: 's1', text: 'Okumalar (çoğunluk!) slave’lerden yapılır.' }] }],
    },
    'replication-failover': {
      nodes: [{ id: 'w', kind: 'server', x: 150, y: 260, label: 'Web' }, { id: 'm', kind: 'db', x: 520, y: 120, label: 'Master ✕' }, { id: 's1', kind: 'db', x: 520, y: 400, label: 'Slave 1' }, { id: 's2', kind: 'db', x: 830, y: 400, label: 'Yeni slave' }],
      edges: [['w', 'm'], ['w', 's1'], ['s1', 's2']],
      flows: [{ name: 'Master düşerse', color: '#ff5d73', steps: [
        { from: 'w', to: 'm', text: 'Master offline: yazma isteği yanıtsız kalır.' },
        { from: 's1', to: 's1', text: 'Bir slave yeni master olarak terfi ettirilir.' },
        { from: 'w', to: 's1', text: 'Tüm yazma/okuma geçici olarak yeni master’a gider.' },
        { from: 's1', to: 's2', text: 'Hemen yeni bir slave kurulur; eksik veri kurtarma script’leriyle tamamlanır.' }] }],
    },
    'cache-tier': {
      nodes: [{ id: 'w', kind: 'server', x: 150, y: 260, label: 'Web sunucusu' }, { id: 'c', kind: 'cache', x: 500, y: 130 }, { id: 'db', kind: 'db', x: 830, y: 330 }],
      edges: [['w', 'c'], ['w', 'db']],
      flows: [
        { name: 'Cache hit', color: '#5ee6a8', steps: [
          { from: 'w', to: 'c', text: '1. Web sunucusu önce cache’e sorar.' },
          { from: 'c', to: 'w', text: '2. Veri cache’te: anında döner, DB rahat.' }] },
        { name: 'Cache miss', steps: [
          { from: 'w', to: 'c', text: '1. Cache’e sorulur: veri yok (miss).' },
          { from: 'w', to: 'db', text: '2. Veri veritabanından okunur.' },
          { from: 'w', to: 'c', text: '3. Sonuç cache’e yazılır (read-through).' },
          { from: 'c', to: 'w', text: '4. Sonraki okumalar artık cache’ten gelir.' }] }],
    },
    cdn: {
      nodes: [U('a', 120, 150, 'Kullanıcı A'), U('b', 120, 400, 'Kullanıcı B'), { id: 'cdn', kind: 'cdn', x: 480, y: 270 }, { id: 'o', kind: 'storage', x: 840, y: 270, label: 'Origin', sub: 'web sunucusu / S3' }],
      edges: [['a', 'cdn'], ['b', 'cdn'], ['cdn', 'o']],
      flows: [{ name: 'CDN iş akışı', steps: [
        { from: 'a', to: 'cdn', text: 'A, image.png’yi CDN alan adındaki URL ile ister.' },
        { from: 'cdn', to: 'o', text: 'CDN’de yok: CDN dosyayı origin’den çeker.' },
        { from: 'o', to: 'cdn', text: 'Origin dosyayı, ne kadar cache’leneceğini söyleyen TTL başlığıyla döner.' },
        { from: 'cdn', to: 'a', text: 'CDN dosyayı saklar ve A’ya sunar.' },
        { from: 'b', to: 'cdn', text: 'B aynı dosyayı ister.' },
        { from: 'cdn', to: 'b', text: 'TTL dolmadığı sürece doğrudan CDN cache’inden döner.' }] }],
    },
    'stateful-vs-stateless': {
      nodes: [U('u', 100, 260, 'Kullanıcı A'), { id: 'lb', kind: 'lb', x: 330, y: 260 }, { id: 's1', kind: 'server', x: 580, y: 120, label: 'Sunucu 1' }, { id: 's2', kind: 'server', x: 580, y: 400, label: 'Sunucu 2' }, { id: 'st', kind: 'kv', x: 870, y: 260, label: 'Paylaşılan depo', sub: 'NoSQL / Redis' }],
      edges: [['u', 'lb'], ['lb', 's1'], ['lb', 's2'], ['s1', 'st'], ['s2', 'st']],
      flows: [{ name: 'Stateless istek', steps: [
        { from: 'u', to: 'lb', text: 'A’nın ilk isteği gelir.' },
        { from: 'lb', to: 's1', text: 'LB onu Sunucu 1’e verir.' },
        { from: 's1', to: 'st', text: 'Sunucu oturum verisini kendi belleğinde değil paylaşılan depoda arar.' },
        { from: 'u', to: 'lb', text: 'A’nın ikinci isteği…' },
        { from: 'lb', to: 's2', text: '…bu kez Sunucu 2’ye gider. Sorun yok!' },
        { from: 's2', to: 'st', text: 'Aynı oturum verisi depodan okunur. Sticky session gerekmez, autoscaling kolay.' }] }],
    },
    'multi-datacenter': {
      groups: [{ label: 'US-East', x: 420, y: 30, w: 540, h: 210 }, { label: 'US-West', x: 420, y: 280, w: 540, h: 210 }],
      nodes: [U('u', 90, 260), { id: 'g', kind: 'dns', x: 270, y: 260, label: 'GeoDNS' }, { id: 'e', kind: 'server', x: 580, y: 135, label: 'Web' }, { id: 'edb', kind: 'db', x: 830, y: 135, label: 'DB' }, { id: 'wv', kind: 'server', x: 580, y: 385, label: 'Web' }, { id: 'wdb', kind: 'db', x: 830, y: 385, label: 'DB' }],
      edges: [['u', 'g'], ['g', 'e'], ['g', 'wv'], ['e', 'edb'], ['wv', 'wdb'], { from: 'edb', to: 'wdb', label: 'çoğaltma', dashed: true }],
      flows: [
        { name: 'Normal', steps: [
          { from: 'u', to: 'g', text: 'GeoDNS kullanıcının konumuna bakar.' },
          { from: 'g', to: 'e', text: 'Doğudaki kullanıcı US-East’e (ör. %60 trafik)…' },
          { from: 'g', to: 'wv', text: '…batıdaki US-West’e (ör. %40) yönlendirilir.' },
          { from: 'edb', to: 'wdb', text: 'Veri merkezleri arasında veri asenkron çoğaltılır.' }] },
        { name: 'US-West düştü', color: '#ff5d73', steps: [
          { from: 'u', to: 'g', text: 'US-West’te büyük kesinti!' },
          { from: 'g', to: 'e', text: 'Trafiğin %100’ü sağlıklı US-East’e gider. Veri oraya da çoğaltıldıysa kullanıcı kesintiyi fark etmez.' }] }],
    },
    'message-queue': {
      nodes: [{ id: 'p', kind: 'server', x: 140, y: 260, label: 'Web (producer)' }, { id: 'q', kind: 'queue', x: 500, y: 260, label: 'Mesaj kuyruğu' }, { id: 'w1', kind: 'worker', x: 850, y: 140, label: 'Worker 1' }, { id: 'w2', kind: 'worker', x: 850, y: 380, label: 'Worker 2' }],
      edges: [['p', 'q', 'yayınla'], ['q', 'w1', 'tüket'], ['q', 'w2', 'tüket']],
      flows: [{ name: 'Fotoğraf işleme', steps: [
        { from: 'p', to: 'q', text: 'Kullanıcı fotoğraf yükler; web sunucusu “işle” görevini kuyruğa bırakır ve hemen yanıt verir.' },
        { from: 'q', to: 'w1', text: 'Worker 1 görevi alır: kırp, keskinleştir, bulanıklaştır.' },
        { from: 'p', to: 'q', text: 'Kuyruk büyürse daha fazla worker eklenir; küçülürse azaltılır.' },
        { from: 'q', to: 'w2', text: 'Producer ve consumer birbirinden bağımsız: biri kapalıyken diğeri çalışabilir.' }] }],
    },
    sharding: {
      nodes: [{ id: 'w', kind: 'server', x: 140, y: 260, label: 'Uygulama' }, { id: 'h', kind: 'hash', x: 380, y: 260, label: 'user_id % 4' }, { id: 'd0', kind: 'db', x: 700, y: 60, label: 'Shard 0' }, { id: 'd1', kind: 'db', x: 860, y: 200, label: 'Shard 1' }, { id: 'd2', kind: 'db', x: 860, y: 340, label: 'Shard 2' }, { id: 'd3', kind: 'db', x: 700, y: 470, label: 'Shard 3' }],
      edges: [['w', 'h'], ['h', 'd0'], ['h', 'd1'], ['h', 'd2'], ['h', 'd3']],
      flows: [{ name: 'Yönlendirme', steps: [
        { from: 'w', to: 'h', text: 'user_id = 6 için sorgu geliyor; shard key = user_id.' },
        { from: 'h', to: 'd2', text: '6 % 4 = 2 → Shard 2.' },
        { from: 'w', to: 'h', text: 'user_id = 13 …' },
        { from: 'h', to: 'd1', text: '13 % 4 = 1 → Shard 1. Her shard aynı şemaya ama farklı verilere sahip.' }] }],
    },
  },

  interactions: [
    { id: 'tiers', after: 'web-data-tier-split', type: 'choice', title: 'Hızlı kontrol', q: 'Web katmanını veri katmanından ayırmanın asıl kazancı nedir?',
      options: ['Kodun daha kısa olması', 'İki katmanın birbirinden bağımsız ölçeklenebilmesi', 'DNS’e ihtiyaç kalmaması', 'Cache’in gereksiz hale gelmesi'], answer: 1,
      explain: 'Web trafiği ve veritabanı farklı kaynak profillerine sahip; ayrılınca her biri kendi ihtiyacına göre büyütülür.' },
    { id: 'sqlnosql', after: 'sql-vs-nosql', type: 'buckets', title: 'Kovalara ayır', q: 'Hangi ihtiyaç hangi veritabanını işaret eder?', buckets: ['İlişkisel (SQL) yeterli', 'NoSQL düşün'],
      items: [{ text: 'Çok düşük gecikme şart', bucket: 1 }, { text: 'Veri yapılandırılmamış, ilişki yok', bucket: 1 }, { text: 'Sadece JSON/YAML serileştirip okuyorum', bucket: 1 }, { text: 'Devasa miktarda veri saklanacak', bucket: 1 }, { text: 'Tablolar arası JOIN gerekiyor', bucket: 0 }, { text: 'Klasik, ilişkisel iş verisi', bucket: 0 }],
      explain: 'Uzun süredir sınanmış ilişkisel veritabanları çoğu proje için güvenli başlangıçtır. NoSQL’e ancak belirgin bir ihtiyaç varsa yönel: aşırı düşük gecikme, ilişkisiz/yapısız veri, yalnızca serileştir-oku kullanımı ya da çok büyük hacim.' },
    { id: 'scaling', after: 'vertical-vs-horizontal', type: 'buckets', title: 'Dikey mi yatay mı?', q: 'Özellikleri doğru ölçekleme türüne yerleştir.', buckets: ['Dikey (scale up)', 'Yatay (scale out)'],
      items: [{ text: 'Mevcut sunucuya CPU/RAM ekle', bucket: 0 }, { text: 'Sert bir donanım üst sınırı var', bucket: 0 }, { text: 'Failover ve yedeklilik yok', bucket: 0 }, { text: 'Havuza yeni sunucular ekle', bucket: 1 }, { text: 'Büyük ölçekli sistemler için tercih edilir', bucket: 1 }, { text: 'Düşük trafikte basitliğiyle harika', bucket: 0 }],
      explain: 'Dikey ölçekleme basittir ama sınırı ve tek arıza noktası vardır; büyük ölçekte yatay ölçekleme kazanır.' },
    { id: 'spof', after: 'single-point-of-failure', type: 'choice', title: 'Senaryo', q: 'LB + 2 web sunucusu kurdun ama tek bir veritabanın var. Sistemin zayıf noktası nedir?',
      options: ['Load balancer çok hızlı', 'Veritabanı tek arıza noktası (SPOF)', 'İki web sunucusu fazla', 'DNS cache’i'], answer: 1,
      explain: 'Web katmanı yedekli olsa da tek DB düşerse veri katmanı tamamen durur. Çözüm: replikasyon.' },
    { id: 'failover', after: 'replication-failover', type: 'match', title: 'Arıza senaryoları', q: 'Her arızayı doğru tepkiyle eşleştir.',
      pairs: [['Tek slave var ve düştü', 'Okumalar geçici olarak master’a gider, yeni slave kurulur'], ['Birden fazla slave var, biri düştü', 'Okumalar diğer slave’lere yönlenir, düşen değiştirilir'], ['Master düştü', 'Bir slave master’a terfi eder, yeni slave eklenir']],
      explain: 'Replikasyon sayesinde her arıza durumunda sistem ayakta kalır; prodüksiyonda veri kurtarma script’leri ya da multi-master gibi ek yöntemler gerekebilir.' },
    { id: 'eviction', after: 'cache-eviction', type: 'match', title: 'Eviction politikaları', q: 'Cache dolunca kimi çıkarırız?',
      pairs: [['LRU', 'En uzun süredir kullanılmayanı'], ['LFU', 'En az sıklıkla kullanılanı'], ['FIFO', 'İlk gireni']],
      explain: 'LRU en yaygın olanıdır; kullanım desenine göre LFU veya FIFO da seçilebilir.' },
    { id: 'cdnorder', after: 'cdn', type: 'order', title: 'Sırala', q: 'CDN iş akışını doğru sıraya diz.',
      items: ['Kullanıcı görseli CDN alan adı üzerinden ister', 'CDN’de yoksa origin’den çeker', 'Origin dosyayı TTL başlığıyla döner', 'CDN dosyayı saklar ve kullanıcıya sunar', 'Başka bir kullanıcı aynı dosyayı ister', 'TTL dolmadıysa CDN cache’ten döner'],
      explain: 'TTL dolana kadar dosya CDN kenarında kalır; böylece origin yükü ve gecikme azalır.' },
    { id: 'cdncons', after: 'cdn-considerations', type: 'choice', title: 'Senaryo', q: 'CDN sağlayıcın geçici olarak çöktü. İyi tasarlanmış bir istemci ne yapmalı?',
      options: ['Hata sayfası göstermeli', 'Kaynakları doğrudan origin’den istemeli', 'TTL’i sıfırlamalı', 'Kullanıcıyı başka siteye yönlendirmeli'], answer: 1,
      explain: 'CDN fallback: CDN kesintisini tespit edip içeriği origin’den çekmek sistemi ayakta tutar.' },
    { id: 'stateless', after: 'stateful-vs-stateless', type: 'choice', title: 'Senaryo', q: 'Stateful bir web katmanında A kullanıcısının oturumu Sunucu 1’de. LB, A’nın isteğini Sunucu 2’ye gönderirse ne olur?',
      options: ['Her şey normal çalışır', 'Kimlik doğrulama başarısız olur; Sunucu 2 A’nın oturum verisini bilmez', 'Sunucu 2 veriyi DNS’ten çeker', 'İstek otomatik cache’lenir'], answer: 1,
      explain: 'Bu yüzden stateful mimaride sticky session gerekir. Çözüm: oturumu paylaşılan bir depoya taşıyıp web katmanını stateless yapmak.' },
    { id: 'shardcalc', after: 'sharding', type: 'custom', title: 'Shard hesaplayıcı', q: 'Önce user_id % N ile birkaç kullanıcının shard’ını bul. Sonra tahmin et: shard sayısı 4’ten 5’e çıkarsa kullanıcıların yüzde kaçı başka bir shard’a taşınmak zorunda kalır?',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label>user_id <input id="sh-id" type="number" value="13" min="0" inputmode="numeric"></label><label>Shard sayısı (N) <b id="sh-nv">4</b><input id="sh-n" type="range" min="2" max="8" value="4" aria-label="Shard sayısı"></label></div><div id="sh-out" class="verdict"></div>
          <p style="margin:12px 0 6px"><b>Tahminin:</b> N = 4 → 5 geçişinde taşınan kullanıcı oranı</p>
          <div class="sliders"><label>Tahmin <b id="sh-gv">%30</b><input id="sh-g" type="range" min="0" max="100" step="5" value="30" aria-label="Taşınan kullanıcı oranı tahmini"></label></div>
          <div class="simctl"><button class="primary" id="sh-chk">Tahmini kontrol et</button></div><p class="muted" id="sh-move" aria-live="polite"></p>`;
        const $ = s => el.querySelector(s);
        const moved = (a, b) => { let m = 0; for (let i = 0; i < 1000; i++) if (i % a !== i % b) m++; return m; };
        const draw = () => { const id = Math.max(0, +$('#sh-id').value | 0), n = +$('#sh-n').value; $('#sh-nv').textContent = n; $('#sh-out').textContent = `${id} % ${n} = ${id % n} → Shard ${id % n}`; $('#sh-gv').textContent = '%' + $('#sh-g').value; };
        $('#sh-id').oninput = draw; $('#sh-n').oninput = draw; $('#sh-g').oninput = draw; draw();
        $('#sh-chk').onclick = () => {
          const g = +$('#sh-g').value, real = moved(4, 5) / 10;
          if (Math.abs(g - real) <= 10) {
            $('#sh-move').textContent = `Gerçek: 1000 kullanıcıdan ${moved(4, 5)} tanesi (%${real}) yeni bir shard’a gitmek zorunda. Diğer geçişler: ${[3, 5, 6].map(n => `${n}→${n + 1}: %${moved(n, n + 1) / 10}`).join(' · ')}.`;
            api.solved('Doğru sezgi: basit mod hash’te N değişince verinin büyük kısmı (~%80) yer değiştirir. Bu yüzden resharding pahalıdır; Seviye 5’teki consistent hashing bu taşımayı en aza indirir.');
          } else api.fail(g < real ? 'Daha fazla! Bir kullanıcı ancak id % 4 ile id % 5 aynı çıkarsa yerinde kalır; bu her 20 id’de yalnızca 4 kez olur.' : 'Biraz daha az. id % 4 = id % 5 olan id’ler (her 20’de 4) yerinde kalır.');
        };
      } },
    { id: 'celeb', after: 'celebrity-hotspot', type: 'choice', title: 'Senaryo', q: 'Ünlü bir sanatçının profili Shard 2’de ve o shard aşırı yükleniyor. Kitaptaki öneri hangisi?',
      options: ['Shard 2’yi kapatmak', 'Her ünlüye ayrı bir shard ayırmak; gerekirse o shard’ı daha da bölmek', 'Tüm shard’ları tek DB’de birleştirmek', 'Shard key’i rastgele yapmak'], answer: 1,
      explain: 'Hotspot anahtarlar için ünlülere özel shard ayırmak yaygın bir çözüm.' },
    { id: 'evo', after: 'scaling-checklist', type: 'order', title: 'Büyük resim', q: 'Bu bölümde mimariyi hangi sırayla büyüttük? Adımları bölümdeki sırasıyla diz.',
      items: ['Tek sunucu', 'Web ve veri katmanını ayır', 'Load balancer + birden fazla web sunucusu', 'DB replikasyonu', 'Cache ve CDN', 'Stateless web katmanı', 'Çoklu veri merkezi', 'Mesaj kuyruğu, log/metrik/otomasyon', 'Sharding'],
      explain: 'Her adım bir önceki adımın darboğazını çözüyor. Görev sekmesinde bunu canlı oynayacaksın!' },
  ],
};
