// Seviye 9: Web crawler — diyagramlar ve mini görevler. Metin içeriği data/ch09.json'dadır.
const N = (id, kind, x, y, label, sub) => ({ id, kind, x, y, label, sub });
// dar ekranda uzun URL'ler '/' sonrasında satır kırabilsin (sıfır genişlikli boşluk)
const WB = s => s.replace(/\/(?=[^/])/g, '/\u200b');
const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166', VIOLET = '#b48cff';

// Figure 9-2 düzeni: üst sıra dış dünya ve depolar, orta sıra boru hattı, alt sıra URL kontrolleri
const PIPE = [
  N('seed', 'doc', 90, 90, 'Seed URL’ler'), N('web', 'cloud', 250, 90, 'İnternet'), N('dns', 'dns', 410, 90, 'DNS Resolver'), N('cst', 'storage', 570, 90, 'Content Storage'),
  N('fr', 'queue', 90, 260, 'URL Frontier'), N('dl', 'server', 250, 260, 'HTML Downloader'), N('cp', 'doc', 410, 260, 'Content Parser'), N('cs', 'hash', 570, 260, 'Content Seen?'),
  N('le', 'search', 730, 260, 'Link Extractor'), N('uf', 'limiter', 890, 260, 'URL Filter'), N('us', 'hash', 570, 430, 'URL Seen?'), N('ust', 'db', 730, 430, 'URL Storage'),
];
const PIPE_E = [['seed', 'fr'], ['fr', 'dl'], ['dl', 'web'], ['dl', 'dns'], ['dl', 'cp'], ['cp', 'cs'], ['cs', 'cst'], ['cs', 'le'], ['le', 'uf'], ['uf', 'us'], ['us', 'ust'], ['us', 'fr']];

const FRONTIER = {
  title: 'URL Frontier: önce öncelik, sonra nezaket',
  groups: [{ label: 'Front queues — öncelik', x: 20, y: 30, w: 570, h: 165 }, { label: 'Back queues — nezaket', x: 210, y: 205, w: 770, h: 300 }],
  nodes: [N('pr', 'hash', 110, 115, 'Prioritizer'), N('fq', 'queue', 300, 115, 'f1 … fn'), N('fs', 'lb', 490, 115, 'Front selector'),
    N('br', 'lb', 680, 290, 'Back router'), N('mt', 'kv', 880, 290, 'Mapping table'), N('bq', 'queue', 680, 430, 'b1 … bn'), N('bs', 'lb', 480, 430, 'Back selector'), N('wk', 'worker', 290, 430, 'Worker thread’ler'), N('in', 'doc', 110, 300, 'Yeni URL’ler')],
  edges: [['in', 'pr'], ['pr', 'fq'], ['fq', 'fs'], ['fs', 'br'], ['br', 'mt'], ['br', 'bq'], ['bq', 'bs'], ['bs', 'wk']],
  flows: [{ name: 'Bir URL’in frontier yolculuğu', steps: [
    { from: 'in', to: 'pr', text: 'Yeni çıkarılan URL’ler önce Prioritizer’a gelir.' },
    { from: 'pr', to: 'fq', text: 'Prioritizer önemi (PageRank, trafik, güncelleme sıklığı) hesaplar ve URL’i uygun öncelikteki f kuyruğuna koyar.' },
    { from: 'fq', to: 'fs', text: 'Front selector rastgele ama yüksek önceliğe eğilimli seçer: f1 daha sık çekilir, düşükler de sırası gelince çekilir.' },
    { from: 'fs', to: 'br', text: 'Seçilen URL back queue router’a gider.' },
    { from: 'br', to: 'mt', text: 'Router mapping table’a bakar: “kum.ornek → b1”. Her host’un tek bir kuyruğu vardır.' },
    { from: 'br', to: 'bq', text: 'URL kendi host’unun b kuyruğuna girer. Kural: bir b kuyruğunda yalnızca tek host’un URL’leri bulunur.' },
    { from: 'bq', to: 'bs', text: 'Back selector her worker thread’i bir b kuyruğuna bağlar.' },
    { from: 'bs', to: 'wk', text: 'Worker yalnızca kendi kuyruğundan, sayfaları birer birer indirir ve iki indirme arasına gecikme koyar.' }] }],
};
const HYBRID = {
  title: 'Frontier depolama: bellek buffer + disk',
  nodes: [N('enq', 'search', 90, 260, 'Link Extractor'), N('ib', 'cache', 290, 140, 'Enqueue buffer', 'bellek'), N('disk', 'storage', 500, 260, 'Disk', 'URL’lerin çoğu'), N('ob', 'cache', 710, 140, 'Dequeue buffer', 'bellek'), N('dl', 'server', 910, 260, 'Downloader')],
  edges: [['enq', 'ib'], ['ib', 'disk', 'periyodik yaz'], ['disk', 'ob', 'toplu oku'], ['ob', 'dl']],
  flows: [{ name: 'Hibrit frontier', steps: [
    { from: 'enq', to: 'ib', text: 'Yeni URL’ler önce bellekteki enqueue buffer’ına yazılır: hızlı.' },
    { from: 'ib', to: 'disk', text: 'Buffer periyodik olarak diske boşaltılır. Yüz milyonlarca URL için yer sorunu kalmaz ve veri kalıcıdır.' },
    { from: 'disk', to: 'ob', text: 'Dequeue için URL’ler diskten toplu halde belleğe okunur; diske tek tek gitmenin yavaşlığından kaçılır.' },
    { from: 'ob', to: 'dl', text: 'Downloader URL’leri bellekteki buffer’dan alır. Sadece bellek dayanıksız, sadece disk yavaş: hibrit ikisinin ortası.' }] }],
};

export default {
  diagrams: {
    intro: {
      title: 'Crawler boru hattı (yüksek seviye tasarım)', nodes: PIPE, edges: PIPE_E,
      flows: [{ name: 'Tarama döngüsü', steps: [
        { from: 'seed', to: 'fr', text: 'Birkaç tohum URL ile başlarız; hepsi URL Frontier’a girer.' },
        { from: 'fr', to: 'dl', text: 'Downloader indirilecek URL’leri frontier’dan çeker.' },
        { from: 'dl', to: 'web', text: 'IP’yi öğrendikten sonra sayfayı HTTP ile internetten indirir.' },
        { from: 'cp', to: 'cs', text: 'Sayfa ayrıştırılır, doğrulanır ve “bu içeriği gördük mü?” diye sorulur.' },
        { from: 'cs', to: 'le', text: 'Yeni içerikse linkleri çıkarılır.' },
        { from: 'uf', to: 'us', text: 'Linkler filtreden ve “bu URL’i gördük mü?” kapısından geçer.' },
        { from: 'us', to: 'fr', text: 'Yeni URL’ler frontier’a döner. Döngü milyarlarca sayfa boyunca sürer.' }] }],
    },
    'crawler-purpose': {
      title: 'Bir crawler, dört iş',
      nodes: [N('c', 'search', 500, 260, 'Crawler', 'robot / spider'), N('i', 'search', 160, 110, 'Arama indeksi'), N('a', 'storage', 840, 110, 'Web arşivi'), N('m', 'monitor', 160, 410, 'Web madenciliği'), N('w', 'lock', 840, 410, 'Web izleme')],
      edges: [['c', 'i'], ['c', 'a'], ['c', 'm'], ['c', 'w']],
      flows: [{ name: 'Kullanım alanları', steps: [
        { from: 'c', to: 'i', text: 'En yaygını: arama motoru için sayfaları toplayıp yerel bir indeks kurmak.' },
        { from: 'c', to: 'a', text: 'Web arşivleme: ulusal kütüphaneler gibi kurumlar siteleri gelecek için saklar.' },
        { from: 'c', to: 'm', text: 'Web madenciliği: örneğin yatırım firmaları şirket raporlarını toplayıp analiz eder.' },
        { from: 'c', to: 'w', text: 'Web izleme: telif ve marka ihlallerini (korsan içerik) yakalamak.' }] }],
    },
    'basic-crawl-algorithm': {
      title: 'Temel algoritma: üç adım, sonsuz tekrar',
      nodes: [N('l', 'queue', 200, 130, 'İndirilecek URL’ler'), N('d', 'server', 800, 130, 'Sayfaları indir'), N('x', 'search', 500, 400, 'URL’leri çıkar')],
      edges: [['l', 'd'], ['d', 'x'], ['x', 'l', 'yeni URL’ler']],
      flows: [{ name: 'Döngü', steps: [
        { from: 'l', to: 'd', text: '1) Elimizdeki URL kümesindeki tüm sayfaları indir.' },
        { from: 'd', to: 'x', text: '2) İndirilen sayfalardan URL’leri çıkar.' },
        { from: 'x', to: 'l', text: '3) Yeni URL’leri indirilecekler listesine ekle ve tekrarla. Kâğıtta basit; milyarlarca sayfada değil!' }] }],
    },
    'crawler-characteristics': {
      title: 'İyi bir crawler’ın dört özelliği',
      nodes: [N('c', 'search', 500, 260, 'Crawler'), N('s', 'node', 160, 110, 'Scalability', 'paralellik'), N('r', 'lock', 840, 110, 'Robustness', 'tuzaklara dayanıklı'), N('p', 'clock', 160, 410, 'Politeness', 'siteyi boğma'), N('e', 'generic', 840, 410, 'Extensibility', 'modül tak')],
      edges: [['c', 's'], ['c', 'r'], ['c', 'p'], ['c', 'e']],
      flows: [{ name: 'Dört özellik', steps: [
        { from: 'c', to: 's', text: 'Web milyarlarca sayfa: tarama paralel ve çok verimli olmalı.' },
        { from: 'c', to: 'r', text: 'Bozuk HTML, cevapsız sunucu, çökme, kötü niyetli link… Hiçbiri sistemi devirmemeli.' },
        { from: 'c', to: 'p', text: 'Bir siteye kısa sürede çok fazla istek atılmaz.' },
        { from: 'c', to: 'e', text: 'Yarın görsel taramak istersek tüm sistemi baştan tasarlamak zorunda kalmayız.' }] }],
    },
    'seed-urls': {
      title: 'Tohum seçimi: URL uzayını böl',
      groups: [{ label: 'Locality’ye göre', x: 20, y: 30, w: 330, h: 460 }, { label: 'Konuya göre', x: 650, y: 30, w: 330, h: 460 }],
      nodes: [N('t1', 'doc', 185, 140, 'Ülke A', 'popüler siteler'), N('t2', 'doc', 185, 380, 'Ülke B', 'popüler siteler'), N('fr', 'queue', 500, 260, 'URL Frontier'), N('k1', 'doc', 815, 140, 'Alışveriş'), N('k2', 'doc', 815, 380, 'Spor · Sağlık')],
      edges: [['t1', 'fr'], ['t2', 'fr'], ['k1', 'fr'], ['k2', 'fr']],
      flows: [{ name: 'Tohumları ek', steps: [
        { from: 't1', to: 'fr', text: 'Her ülkenin popüler siteleri farklı olabilir: ülke bazlı tohumlar.' },
        { from: 't2', to: 'fr', text: 'İyi bir tohum, olabildiğince çok linke ulaştıran bir başlangıçtır.' },
        { from: 'k1', to: 'fr', text: 'Ya da URL uzayını konulara böl: alışveriş, spor, sağlık…' },
        { from: 'k2', to: 'fr', text: 'Mükemmel cevap yoktur; mülakatta yüksek sesle düşünmen yeterli.' }] }],
    },
    'url-frontier-basic': {
      title: 'Crawl state ikiye ayrılır',
      nodes: [N('fr', 'queue', 170, 260, 'İndirilecekler', 'URL Frontier · FIFO'), N('dl', 'server', 500, 260, 'Downloader'), N('done', 'db', 830, 260, 'İndirilmişler')],
      edges: [['fr', 'dl'], ['dl', 'done']],
      flows: [{ name: 'FIFO', steps: [
        { from: 'fr', to: 'dl', text: 'Yüksek seviyede frontier bir FIFO kuyruğudur: ilk giren URL ilk indirilir.' },
        { from: 'dl', to: 'done', text: 'İndirilen URL “indirilmişler” tarafına geçer. Deep dive’da bu kuyruk çok daha akıllanacak.' }] }],
    },
    'html-downloader': {
      title: 'HTML Downloader’ın çevresi',
      nodes: [N('fr', 'queue', 110, 260, 'URL Frontier'), N('dl', 'server', 420, 260, 'HTML Downloader'), N('dns', 'dns', 420, 90, 'DNS Resolver'), N('rb', 'kv', 420, 430, 'robots.txt cache'), N('web', 'cloud', 760, 140, 'Web sunucusu'), N('cp', 'doc', 840, 390, 'Content Parser')],
      edges: [['fr', 'dl'], ['dl', 'dns'], ['dl', 'rb'], ['dl', 'web', 'HTTP'], ['dl', 'cp']],
      flows: [{ name: 'Bir indirme', steps: [
        { from: 'fr', to: 'dl', text: 'Frontier indirilecek URL’leri verir.' },
        { from: 'dl', to: 'rb', text: 'Önce sitenin kurallarına bakılır: bu yolu indirmeye izin var mı?' },
        { from: 'dl', to: 'dns', text: 'Alan adı IP adresine çevrilir.' },
        { from: 'dl', to: 'web', text: 'Sayfa HTTP protokolüyle indirilir.' },
        { from: 'dl', to: 'cp', text: 'İndirilen HTML ayrıştırılmak üzere parser’a gider.' }] }],
    },
    'dns-resolver': {
      title: 'Senkron DNS: bir thread bekler, diğerleri de bekler',
      nodes: [N('t1', 'worker', 150, 110, 'Thread 1'), N('t2', 'worker', 150, 260, 'Thread 2'), N('t3', 'worker', 150, 410, 'Thread 3'), N('dns', 'dns', 600, 260, 'DNS Resolver', '10–200 ms'), N('ip', 'doc', 880, 260, '198.35.26.96')],
      edges: [['t1', 'dns'], ['t2', 'dns'], ['t3', 'dns'], ['dns', 'ip']],
      flows: [{ name: 'Bloklanma', color: RED, steps: [
        { from: 't1', to: 'dns', text: 'Thread 1, www.wikipedia.org’un IP’sini sorar (bölümün örneği).' },
        { from: 'dns', to: 'ip', text: 'Cevap 10–200 ms sürebilir; örnekte 198.35.26.96 döner.' },
        { from: 't2', to: 't2', text: 'Bu sırada Thread 2 de bekler: DNS arayüzü senkron olduğu için diğer thread’ler bloklanır.' },
        { from: 't3', to: 't3', text: 'Thread 3 de bekler. Yüzlerce sayfa/sn’de bu ciddi bir darboğaz! Çözüm: kendi DNS cache’in.' }] }],
    },
    'content-parser': {
      nodes: [N('dl', 'server', 140, 260, 'Downloader'), N('cp', 'doc', 480, 260, 'Content Parser', 'ayrı bileşen'), N('cs', 'hash', 840, 140, 'Content Seen?'), N('bin', 'generic', 840, 400, 'Çöp', 'bozuk HTML')],
      edges: [['dl', 'cp'], ['cp', 'cs'], ['cp', 'bin']],
      flows: [
        { name: 'Geçerli sayfa', color: GREEN, steps: [
          { from: 'dl', to: 'cp', text: 'İndirilen sayfa ayrı çalışan parser’a gider; parser crawl sunucusunda olsaydı taramayı yavaşlatırdı.' },
          { from: 'cp', to: 'cs', text: 'Ayrıştırılıp doğrulanan sayfa yoluna devam eder.' }] },
        { name: 'Bozuk HTML', color: RED, steps: [
          { from: 'dl', to: 'cp', text: 'Bozuk (malformed) bir sayfa geldi.' },
          { from: 'cp', to: 'bin', text: 'Parser onu eler: hem sorun çıkarmasını hem depolama israfını önler.' }] }],
    },
    'content-seen': {
      title: 'İçerik kapısı: hash karşılaştır',
      nodes: [N('cp', 'doc', 120, 260, 'Content Parser'), N('cs', 'hash', 420, 260, 'Content Seen?', 'hash(sayfa)'), N('cst', 'storage', 720, 110, 'Content Storage'), N('le', 'search', 880, 300, 'Link Extractor'), N('bin', 'generic', 560, 440, 'Atıldı')],
      edges: [['cp', 'cs'], ['cs', 'cst'], ['cs', 'le'], ['cs', 'bin']],
      flows: [
        { name: 'Yeni içerik', color: GREEN, steps: [
          { from: 'cp', to: 'cs', text: 'Sayfanın hash’i (checksum) hesaplanır; karakter karakter karşılaştırma milyarlarca sayfada çok yavaş olurdu.' },
          { from: 'cs', to: 'cst', text: 'Bu hash depoda yok: içerik yeni, saklanır.' },
          { from: 'cs', to: 'le', text: 'Yeni içerik linkleri çıkarılmak üzere Link Extractor’a geçer.' }] },
        { name: 'Kopya içerik', color: RED, steps: [
          { from: 'cp', to: 'cs', text: 'Aynı makale başka bir URL’den geldi (web’in ~%29’u kopya!).' },
          { from: 'cs', to: 'cst', text: 'Hash depoda zaten var: aynı içerik başka URL’de işlenmiş.' },
          { from: 'cs', to: 'bin', text: 'Sayfa atılır: tekrar saklanmaz, linkleri tekrar çıkarılmaz.' }] }],
    },
    'content-storage': {
      nodes: [N('cs', 'hash', 140, 260, 'Content Seen?'), N('st', 'storage', 500, 260, 'Content Storage'), N('mem', 'cache', 840, 120, 'Bellek', 'popüler içerik'), N('disk', 'storage', 840, 400, 'Disk', 'içeriğin çoğu')],
      edges: [['cs', 'st'], ['st', 'mem'], ['st', 'disk']],
      flows: [{ name: 'Nereye yazılır?', steps: [
        { from: 'cs', to: 'st', text: 'Yeni HTML depoya gelir. Seçim; veri türü, boyutu, erişim sıklığı ve ömrüne bağlıdır.' },
        { from: 'st', to: 'disk', text: 'Veri seti belleğe sığmayacak kadar büyük: çoğunluk diskte.' },
        { from: 'st', to: 'mem', text: 'Sık erişilen popüler içerik gecikmeyi azaltmak için bellekte tutulur.' }] }],
    },
    'url-extractor': {
      title: 'Göreli yol → mutlak URL',
      nodes: [N('pg', 'doc', 130, 260, 'HTML sayfası', 'ansiklopedi.ornek'), N('le', 'search', 430, 260, 'Link Extractor'), N('abs', 'doc', 730, 120, 'Mutlak URL’ler'), N('uf', 'limiter', 840, 390, 'URL Filter')],
      edges: [['pg', 'le'], ['le', 'abs'], ['abs', 'uf']],
      flows: [{ name: 'Link çıkarma', steps: [
        { from: 'pg', to: 'le', text: 'Sayfada <a href="/wiki/Fener"> gibi göreli linkler var.' },
        { from: 'le', to: 'abs', text: 'Sitenin öneki eklenir: https://ansiklopedi.ornek/wiki/Fener.' },
        { from: 'abs', to: 'uf', text: 'Mutlak URL listesi filtreye gönderilir.' }] }],
    },
    'url-filter': {
      nodes: [N('le', 'search', 130, 260, 'Link Extractor'), N('uf', 'limiter', 470, 260, 'URL Filter'), N('us', 'hash', 840, 130, 'URL Seen?'), N('bin', 'generic', 840, 400, 'Elendi')],
      edges: [['le', 'uf'], ['uf', 'us'], ['uf', 'bin']],
      flows: [
        { name: 'Geçer', color: GREEN, steps: [
          { from: 'le', to: 'uf', text: 'https://kum.ornek/hakkinda geldi.' },
          { from: 'uf', to: 'us', text: 'HTML sayfası, kara listede değil, hatalı değil: geçer.' }] },
        { name: 'Elenir', color: RED, steps: [
          { from: 'le', to: 'uf', text: 'kum.ornek/harita.jpg, kara listedeki bir site ve bozuk bir link geldi.' },
          { from: 'uf', to: 'bin', text: 'İstenmeyen dosya uzantısı/içerik türü, hatalı link ve kara liste elenir.' }] }],
    },
    'url-seen': {
      title: 'Adres kapısı: bu URL’i gördük mü?',
      nodes: [N('uf', 'limiter', 120, 260, 'URL Filter'), N('us', 'hash', 430, 260, 'URL Seen?', 'bloom filter / hash table'), N('ust', 'db', 760, 110, 'URL Storage'), N('fr', 'queue', 820, 400, 'URL Frontier')],
      edges: [['uf', 'us'], ['us', 'ust'], ['us', 'fr']],
      flows: [
        { name: 'Yeni URL', color: GREEN, steps: [
          { from: 'uf', to: 'us', text: 'Filtreden geçen URL kontrol edilir.' },
          { from: 'us', to: 'ust', text: 'Ne ziyaret edilmiş ne de frontier’da bekliyor.' },
          { from: 'us', to: 'fr', text: 'Frontier’a eklenir.' }] },
        { name: 'Görülmüş URL', color: RED, steps: [
          { from: 'uf', to: 'us', text: 'Bu URL daha önce işlenmiş.' },
          { from: 'us', to: 'ust', text: 'Kayıt bulundu. Hiçbir şey yapılmaz: aynı URL’i tekrar eklemek sunucu yükünü artırır ve sonsuz döngü riski doğurur.' }] }],
    },
    'crawler-workflow': {
      title: 'Figure 9-4: 11 adımlı akış', nodes: PIPE, edges: PIPE_E,
      flows: [{ name: '11 adım', steps: [
        { from: 'seed', to: 'fr', text: '1) Tohum URL’ler frontier’a eklenir.' },
        { from: 'fr', to: 'dl', text: '2) HTML Downloader frontier’dan bir URL listesi çeker.' },
        { from: 'dl', to: 'dns', text: '3) DNS Resolver’dan IP’leri alır ve indirmeye başlar.' },
        { from: 'dl', to: 'cp', text: '4) Content Parser sayfaları ayrıştırır, bozuk mu diye bakar.' },
        { from: 'cp', to: 'cs', text: '5) Doğrulanan içerik “Content Seen?”e geçer.' },
        { from: 'cs', to: 'cst', text: '6) Depoda aynısı var mı? Varsa atılır; yoksa Link Extractor’a geçer.' },
        { from: 'cs', to: 'le', text: '7) Link Extractor linkleri çıkarır.' },
        { from: 'le', to: 'uf', text: '8) Linkler URL Filter’a gider.' },
        { from: 'uf', to: 'us', text: '9) Filtrelenen linkler “URL Seen?”e geçer.' },
        { from: 'us', to: 'ust', text: '10) URL Storage’da varsa daha önce işlenmiştir: hiçbir şey yapılmaz.' },
        { from: 'us', to: 'fr', text: '11) İşlenmemişse frontier’a eklenir; döngü sürer.' }] }],
    },
    'dfs-vs-bfs': {
      title: 'Düz BFS neden kaba?',
      nodes: [N('q', 'queue', 110, 260, 'FIFO kuyruk'), N('w1', 'worker', 360, 110, 'Worker 1'), N('w2', 'worker', 360, 260, 'Worker 2'), N('w3', 'worker', 360, 410, 'Worker 3'),
        N('a', 'server', 680, 260, 'ansiklopedi.ornek'), N('b', 'server', 880, 110, 'kum.ornek'), N('c', 'server', 880, 410, 'dalga.ornek')],
      edges: [['q', 'w1'], ['q', 'w2'], ['q', 'w3'], ['w1', 'a'], ['w2', 'a'], ['w3', 'a'], { from: 'w1', to: 'b', dashed: true }, { from: 'w3', to: 'c', dashed: true }],
      flows: [
        { name: 'Düz BFS', color: RED, steps: [
          { from: 'q', to: 'w1', text: 'Bir sayfadaki linklerin çoğu aynı host’a döner; kuyruğun başı hep ansiklopedi.ornek URL’leri.' },
          { from: 'w1', to: 'a', text: 'Worker 1 ansiklopedi.ornek’e gider…' },
          { from: 'w2', to: 'a', text: '…Worker 2 de aynı anda oraya…' },
          { from: 'w3', to: 'a', text: '…Worker 3 de! Site isteklerle boğulur: impolite, hatta DoS gibi görünür. Üstelik öncelik de yok.' }] },
        { name: 'Akıllı frontier', color: GREEN, steps: [
          { from: 'w1', to: 'b', text: 'Host başına tek kuyruk: Worker 1 kum.ornek’e…' },
          { from: 'w2', to: 'a', text: 'Worker 2 ansiklopedi.ornek’e, iki indirme arasında gecikmeyle…' },
          { from: 'w3', to: 'c', text: 'Worker 3 dalga.ornek’e. Her site rahat, filo paralel çalışıyor.' }] }],
    },
    'politeness-back-queues': {
      title: 'Back queues: host başına tek kuyruk',
      nodes: [N('r', 'lb', 130, 200, 'Queue router'), N('mt', 'kv', 130, 400, 'Mapping table', 'host → kuyruk'), N('b1', 'queue', 410, 110, 'b1', 'kum.ornek'), N('b2', 'queue', 410, 260, 'b2', 'dalga.ornek'), N('b3', 'queue', 410, 410, 'b3', 'ruzgar.ornek'),
        N('qs', 'lb', 640, 260, 'Queue selector'), N('t1', 'worker', 880, 110, 'Worker 1'), N('t2', 'worker', 880, 260, 'Worker 2'), N('t3', 'worker', 880, 410, 'Worker 3')],
      edges: [['r', 'mt'], ['r', 'b1'], ['r', 'b2'], ['r', 'b3'], ['b1', 'qs'], ['b2', 'qs'], ['b3', 'qs'], ['qs', 't1'], ['qs', 't2'], ['qs', 't3']],
      flows: [{ name: 'Nazik indirme', steps: [
        { from: 'r', to: 'mt', text: 'kum.ornek/s/12 geldi. Router mapping table’a bakar: kum.ornek → b1.' },
        { from: 'r', to: 'b1', text: 'URL b1’e girer. b1’de yalnızca kum.ornek URL’leri olur.' },
        { from: 'r', to: 'b2', text: 'dalga.ornek URL’leri b2’ye…' },
        { from: 'qs', to: 't1', text: 'Queue selector her worker’ı tek bir kuyruğa bağlar: Worker 1 ↔ b1.' },
        { from: 't1', to: 't1', text: 'Worker 1 kum.ornek’ten sayfaları birer birer indirir, aralarına gecikme koyar. Aynı host’a aynı anda iki istek gitmez.' }] }],
    },
    'priority-front-queues': {
      title: 'Front queues: önemli olan önce',
      nodes: [N('in', 'doc', 110, 260, 'URL’ler'), N('pr', 'hash', 330, 260, 'Prioritizer', 'PageRank, trafik…'), N('f1', 'queue', 580, 110, 'f1', 'yüksek öncelik'), N('f2', 'queue', 580, 260, 'f2', 'orta'), N('f3', 'queue', 580, 410, 'fn', 'düşük'), N('qs', 'lb', 860, 260, 'Queue selector', 'eğilimli rastgele')],
      edges: [['in', 'pr'], ['pr', 'f1'], ['pr', 'f2'], ['pr', 'f3'], ['f1', 'qs'], ['f2', 'qs'], ['f3', 'qs']],
      flows: [{ name: 'Önceliklendirme', color: GOLD, steps: [
        { from: 'in', to: 'pr', text: 'Her URL aynı değerde değil: çok ziyaret edilen bir ana sayfa, birkaç kişinin okuduğu bir forum mesajından önce taranmalı.' },
        { from: 'pr', to: 'f1', text: 'Ana sayfa yüksek öncelik alır: f1.' },
        { from: 'pr', to: 'f3', text: 'Forum mesajı düşük öncelikli kuyruğa gider.' },
        { from: 'f1', to: 'qs', text: 'Selector rastgele seçer ama f1’e eğilimlidir: yüksek öncelikli kuyruk daha sık seçilir.' },
        { from: 'f3', to: 'qs', text: 'Düşük öncelik de unutulmaz; sadece daha seyrek seçilir.' }] }],
    },
    'url-frontier-design': FRONTIER,
    freshness: {
      title: 'Tazelik: her şeyi değil, akıllıca yeniden tara',
      nodes: [N('st', 'db', 140, 260, 'İndirilmiş sayfalar', 'güncelleme geçmişi'), N('cl', 'clock', 470, 120, 'Recrawl planlayıcı'), N('pr', 'hash', 470, 400, 'Prioritizer'), N('fr', 'queue', 840, 260, 'URL Frontier')],
      edges: [['st', 'cl'], ['cl', 'pr'], ['pr', 'fr']],
      flows: [{ name: 'Recrawl', steps: [
        { from: 'st', to: 'cl', text: 'Sayfalar sürekli eklenir, silinir, düzenlenir. Hepsini yeniden taramak çok pahalı.' },
        { from: 'cl', to: 'pr', text: 'Güncelleme geçmişi sık değişen sayfaları işaret eder.' },
        { from: 'pr', to: 'fr', text: 'Önemli sayfalar önce ve daha sık yeniden taranmak üzere frontier’a girer.' }] }],
    },
    'frontier-storage': HYBRID,
    'robots-txt': {
      title: 'Önce kurallar: robots.txt',
      nodes: [N('dl', 'server', 140, 260, 'Downloader'), N('rc', 'kv', 480, 110, 'robots cache'), N('site', 'server', 840, 110, 'carsi.ornek', '/robots.txt'), N('ok', 'doc', 840, 400, '/urun/42', 'izinli'), N('no', 'generic', 480, 420, '/sepet/…', 'Disallow')],
      edges: [['dl', 'rc'], ['rc', 'site'], ['dl', 'ok'], ['dl', 'no']],
      flows: [
        { name: 'İlk ziyaret', steps: [
          { from: 'dl', to: 'rc', text: 'carsi.ornek’i taramadan önce kurallar cache’te var mı diye bakılır: yok.' },
          { from: 'rc', to: 'site', text: 'robots.txt indirilir: “User-agent: *  Disallow: /sepet/”.' },
          { from: 'site', to: 'rc', text: 'Kurallar cache’lenir ve periyodik olarak yenilenir; her sayfada tekrar indirilmez.' }] },
        { name: 'Kurala uy', color: GREEN, steps: [
          { from: 'dl', to: 'rc', text: 'Cache’ten okunur: anında.' },
          { from: 'dl', to: 'ok', text: '/urun/42 izinli: indirilir.' },
          { from: 'dl', to: 'no', text: '/sepet/… Disallow: atlanır.' }] }],
    },
    'distributed-crawl': {
      title: 'Dağıtık tarama: çok sunucu × çok thread',
      nodes: [N('fr', 'queue', 110, 260, 'URL Frontier'), N('d1', 'server', 470, 110, 'Downloader 1', 'a–h host’ları'), N('d2', 'server', 470, 260, 'Downloader 2', 'i–p host’ları'), N('d3', 'server', 470, 410, 'Downloader 3', 'q–z host’ları'), N('web', 'cloud', 850, 260, 'Web')],
      edges: [['fr', 'd1'], ['fr', 'd2'], ['fr', 'd3'], ['d1', 'web'], ['d2', 'web'], ['d3', 'web']],
      flows: [{ name: 'URL uzayını böl', steps: [
        { from: 'fr', to: 'd1', text: 'URL uzayı küçük parçalara bölünür; her downloader bir alt kümeden sorumludur.' },
        { from: 'fr', to: 'd2', text: 'Frontier URL’leri sorumlu downloader’a dağıtır.' },
        { from: 'fr', to: 'd3', text: 'Her sunucu birden çok thread çalıştırır.' },
        { from: 'd2', to: 'web', text: 'Hepsi paralel indirir: ölçeklenebilirliğin anahtarı.' }] }],
    },
    'dns-cache': {
      title: 'Kendi DNS cache’in',
      nodes: [N('dl', 'server', 140, 260, 'Downloader'), N('c', 'kv', 480, 260, 'DNS cache', 'alan adı → IP'), N('dns', 'dns', 840, 120, 'DNS Resolver', '10–200 ms'), N('cron', 'clock', 840, 400, 'Cron job')],
      edges: [['dl', 'c'], ['c', 'dns'], ['cron', 'c', 'periyodik yenile']],
      flows: [
        { name: 'Cache hit', color: GREEN, steps: [
          { from: 'dl', to: 'c', text: 'kum.ornek’in IP’si cache’te: bekleme yok, thread’ler bloklanmaz.' },
          { from: 'c', to: 'dl', text: 'IP anında döner.' }] },
        { name: 'Cache miss', steps: [
          { from: 'dl', to: 'c', text: 'Yeni bir alan adı: cache’te yok.' },
          { from: 'c', to: 'dns', text: 'Bir kez gerçek DNS’e sorulur (yavaş, senkron).' },
          { from: 'dns', to: 'c', text: 'Sonuç cache’e yazılır; sonraki istekler hızlı.' },
          { from: 'cron', to: 'c', text: 'Cron job’lar eşlemeleri periyodik olarak tazeler.' }] }],
    },
    locality: {
      title: 'Locality: hedefe yakın sunucu',
      groups: [{ label: 'Bölge A', x: 20, y: 30, w: 440, h: 460 }, { label: 'Bölge B', x: 540, y: 30, w: 440, h: 460 }],
      nodes: [N('ca', 'server', 150, 160, 'Crawler A'), N('ha', 'cloud', 330, 360, 'A’daki siteler'), N('cb', 'server', 850, 160, 'Crawler B'), N('hb', 'cloud', 670, 360, 'B’deki siteler')],
      edges: [['ca', 'ha', 'yakın'], ['cb', 'hb', 'yakın'], { from: 'ca', to: 'hb', dashed: true, label: 'uzak' }],
      flows: [
        { name: 'Yakın', color: GREEN, steps: [{ from: 'ca', to: 'ha', text: 'Crawler A, kendi bölgesindeki siteleri indirir: kısa yol, hızlı indirme.' }, { from: 'cb', to: 'hb', text: 'B de kendi bölgesini. Aynı ilke cache, kuyruk ve depolamaya da uygulanır.' }] },
        { name: 'Uzak', color: RED, steps: [{ from: 'ca', to: 'hb', text: 'A’nın okyanus ötesindeki siteyi indirmesi daha uzun sürer. Locality bunu önler.' }] }],
    },
    'short-timeout': {
      title: 'Short timeout: bekleme, geç',
      nodes: [N('w', 'worker', 150, 260, 'Worker'), N('slow', 'server', 520, 110, 'kaplumbaga.ornek', 'cevap yok…'), N('clk', 'clock', 520, 410, 'Zaman aşımı', 'ör. 3 sn'), N('next', 'server', 860, 260, 'dalga.ornek')],
      edges: [['w', 'slow'], ['w', 'clk'], ['w', 'next']],
      flows: [{ name: 'Yanıtsız host', color: RED, steps: [
        { from: 'w', to: 'slow', text: 'Worker yavaş bir host’a istek atar.' },
        { from: 'w', to: 'clk', text: 'Önceden tanımlı maksimum bekleme süresi dolar.' },
        { from: 'w', to: 'next', text: 'Worker işi bırakır ve başka sayfaları taramaya geçer; takılıp kalmaz.' }] }],
    },
    robustness: {
      title: 'Sağlamlık: çöküşe hazırlıklı ol',
      nodes: [N('ring', 'hash', 500, 260, 'Hash ring', 'consistent hashing'), N('d1', 'server', 180, 110, 'Downloader 1'), N('d2', 'server', 820, 110, 'Downloader 2'), N('d3', 'server', 820, 410, 'Downloader 3'), N('st', 'db', 180, 410, 'Crawl state', 'kayıtlı durum + veri')],
      edges: [['ring', 'd1'], ['ring', 'd2'], ['ring', 'd3'], { from: 'd2', to: 'st', dashed: true }, { from: 'd1', to: 'st', dashed: true }],
      flows: [{ name: 'Downloader 2 çöktü', color: RED, steps: [
        { from: 'ring', to: 'd2', text: 'Downloader 2 çöktü!' },
        { from: 'ring', to: 'd3', text: 'Consistent hashing: yalnızca onun host aralığı halkadaki komşuya geçer, diğerleri yerinde kalır.' },
        { from: 'st', to: 'd3', text: 'Kaydedilmiş crawl state ve veri yüklenir: tarama kaldığı yerden sürer.' },
        { from: 'd1', to: 'd1', text: 'Exception handling sayesinde hatalar sistemi çökertmez; data validation hataları baştan önler.' }] }],
    },
    extensibility: {
      title: 'Genişletilebilirlik: modül tak',
      nodes: [N('fr', 'queue', 100, 200, 'URL Frontier'), N('dl', 'server', 300, 200, 'HTML Downloader'), N('cs', 'hash', 500, 200, 'Content Seen?'), N('le', 'search', 700, 200, 'Link Extractor'), N('uf', 'limiter', 900, 200, 'URL Filter'),
        N('png', 'storage', 300, 420, 'PNG Downloader', 'yeni modül'), N('wm', 'monitor', 700, 420, 'Web Monitor', 'yeni modül')],
      edges: [['fr', 'dl'], ['dl', 'cs'], ['cs', 'le'], ['le', 'uf'], { from: 'fr', to: 'png', dashed: true }, { from: 'cs', to: 'wm', dashed: true }],
      flows: [{ name: 'Yeni yetenekler', color: VIOLET, steps: [
        { from: 'fr', to: 'png', text: 'PNG dosyalarını indirmek için PNG Downloader modülü takılır; mevcut boru hattı aynen kalır.' },
        { from: 'cs', to: 'wm', text: 'Web Monitor modülü telif ve marka ihlallerini izler.' },
        { from: 'le', to: 'uf', text: 'Sistemin geri kalanı değişmedi: yeni içerik türü = yeni modül, yeniden tasarım değil.' }] }],
    },
    'problematic-content': {
      title: 'Örümcek tuzağı ve filtre',
      nodes: [N('trap', 'server', 150, 120, 'tuzak.ornek', '/foo/bar/foo/bar…'), N('le', 'search', 150, 400, 'Link Extractor'), N('uf', 'limiter', 500, 400, 'URL Filter', 'max URL uzunluğu'), N('fr', 'queue', 850, 400, 'URL Frontier'), N('bin', 'generic', 500, 120, 'Elendi', 'çok uzun URL')],
      edges: [['trap', 'le'], ['le', 'uf'], ['uf', 'fr'], ['uf', 'bin'], { from: 'fr', to: 'trap', dashed: true }],
      flows: [{ name: 'Sonsuz döngüyü kes', color: VIOLET, steps: [
        { from: 'trap', to: 'le', text: 'Her sayfa bir seviye daha derin bir link verir: /foo/bar/foo/bar/…' },
        { from: 'le', to: 'uf', text: 'Link filtreye gelir; URL her döngüde uzar.' },
        { from: 'uf', to: 'fr', text: 'Başta kısa: geçer ve frontier’a girer…' },
        { from: 'fr', to: 'trap', text: '…crawler tekrar tuzağa gider. Site alışılmadık sayıda sayfa üretiyor: tuzak belirtisi!' },
        { from: 'uf', to: 'bin', text: 'Maksimum URL uzunluğu aşılınca link elenir. Ayrıca site elle doğrulanıp hariç tutulabilir ya da özel filtre yazılabilir.' }] }],
    },
    'crawler-wrapup': {
      title: 'Zaman kalırsa: dinamik içerik ve kalite',
      nodes: [N('dl', 'server', 130, 260, 'Downloader'), N('r', 'browser', 420, 260, 'Server-side render', 'JS / AJAX çalıştır'), N('cp', 'doc', 700, 120, 'Content Parser'), N('spam', 'limiter', 700, 400, 'Anti-spam'), N('st', 'storage', 900, 260, 'Depo')],
      edges: [['dl', 'r'], ['r', 'cp'], ['cp', 'spam'], ['spam', 'st']],
      flows: [{ name: 'Dinamik link', steps: [
        { from: 'dl', to: 'r', text: 'Linkleri JavaScript ile anlık üreten bir sayfa indirildi; ham HTML’de bu linkler yok.' },
        { from: 'r', to: 'cp', text: 'Önce sunucu tarafında render edilir (dynamic rendering), sonra ayrıştırılır: linkler artık görünür.' },
        { from: 'cp', to: 'spam', text: 'Anti-spam bileşeni düşük kaliteli ve spam sayfaları eler; depolama ve tarama kaynağı sınırlı.' },
        { from: 'spam', to: 'st', text: 'Değerli içerik saklanır. Veri katmanı replication ve sharding ile, downloader’lar stateless yatay ölçeklenir.' }] }],
    },
    'flow:0': {
      title: 'Akıştaki iki kapı', nodes: PIPE, edges: PIPE_E,
      flows: [
        { name: 'Yeni sayfa', color: GREEN, steps: [
          { from: 'fr', to: 'dl', text: 'Downloader frontier’dan URL alır.' }, { from: 'dl', to: 'dns', text: 'IP öğrenilir.' }, { from: 'dl', to: 'cp', text: 'İndirilen sayfa ayrıştırılır.' },
          { from: 'cs', to: 'cst', text: 'İçerik yeni: saklanır.' }, { from: 'cs', to: 'le', text: 'Linkler çıkarılır.' }, { from: 'le', to: 'uf', text: 'Filtreden geçer.' }, { from: 'us', to: 'fr', text: 'Yeni URL’ler frontier’a.' }] },
        { name: 'Kopya içerik', color: RED, steps: [
          { from: 'dl', to: 'cp', text: 'Başka URL’de aynı içerik indirildi.' }, { from: 'cp', to: 'cs', text: 'Hash hesaplanır.' }, { from: 'cs', to: 'cst', text: 'Depoda var: sayfa atılır, linkleri çıkarılmaz (6. adım).' }] },
        { name: 'Görülmüş URL', color: GOLD, steps: [
          { from: 'le', to: 'uf', text: 'Çıkarılan link filtreden geçti.' }, { from: 'uf', to: 'us', text: 'URL Seen? kontrolü.' }, { from: 'us', to: 'ust', text: 'Zaten işlenmiş: hiçbir şey yapılmaz (10. adım).' }] }],
    },
    'flow:1': FRONTIER,
    'flow:2': {
      title: 'Link çıkarma (Figure 9-3)',
      nodes: [N('pg', 'doc', 120, 260, 'İndirilen HTML'), N('a', 'search', 380, 260, '<a href> bul'), N('abs', 'hash', 640, 260, 'Önek ekle'), N('uf', 'limiter', 890, 260, 'URL Filter')],
      edges: [['pg', 'a'], ['a', 'abs'], ['abs', 'uf']],
      flows: [{ name: 'Link çıkarma', steps: [
        { from: 'pg', to: 'a', text: 'Link Extractor sayfadaki <a href> değerlerini toplar: /wiki/Fener, /wiki/Liman…' },
        { from: 'a', to: 'abs', text: 'Göreli yollar sitenin önekiyle birleşir: https://ansiklopedi.ornek/wiki/Fener.' },
        { from: 'abs', to: 'uf', text: 'Mutlak URL listesi URL Filter’a aktarılır.' }] }],
    },
    'flow:3': HYBRID,
  },

  interactions: [
    { id: 'c9-uses', after: 'crawler-purpose', type: 'match', title: 'Eşleştir', q: 'Her senaryoyu crawler kullanım alanıyla eşleştir.',
      pairs: [['Arama motoru için yerel indeks kurmak', 'Search engine indexing'], ['Bir milli kütüphanenin siteleri gelecek için saklaması', 'Web archiving'], ['Yatırım firmasının şirket raporlarını toplaması', 'Web mining'], ['Korsan kopyaları ve marka ihlallerini bulmak', 'Web monitoring']],
      explain: 'Arama indeksleme en yaygın kullanım; arşivleme, madencilik ve izleme de crawler’a dayanır.' },
    { id: 'c9-basic', after: 'basic-crawl-algorithm', type: 'order', title: 'Sırala', q: 'Temel crawl algoritmasının adımlarını sırala.',
      items: ['Verilen URL kümesindeki sayfaları indir', 'Bu sayfalardan URL’leri çıkar', 'Yeni URL’leri indirilecekler listesine ekle', 'Baştan tekrarla'],
      explain: 'Üç adım ve tekrar. Basit görünür, ama milyarlarca sayfada tasarım çok karmaşıklaşır; bu yüzden önce kapsamı netleştiririz.' },
    { id: 'c9-scope', after: 'crawler-requirements', type: 'choice', title: 'Kapsam', q: 'Mülakatçı “sadece HTML, ayda 1 milyar sayfa, kopyalar yok sayılsın” dedi. Hangisi bu varsayımlara göre kapsam DIŞIDIR?',
      options: ['Yeni eklenen ve düzenlenen sayfaları da dikkate almak', 'PDF ve görselleri indirip saklamak', 'HTML sayfalarını 5 yıla kadar saklamak', 'Kopya içerikli sayfaları atlamak'], answer: 1,
      explain: 'İçerik türü yalnızca HTML. Görsel/PDF ileride bir modülle eklenebilir (extensibility), ama bu tasarımın kapsamında değil.' },
    { id: 'c9-traits', after: 'crawler-characteristics', type: 'match', title: 'Dört özellik', q: 'Her özelliği doğru açıklamayla eşleştir.',
      pairs: [['Scalability', 'Milyarlarca sayfa için paralel ve verimli tarama'], ['Robustness', 'Bozuk HTML, cevapsız sunucu ve çökmelere dayanmak'], ['Politeness', 'Bir siteye kısa sürede çok fazla istek atmamak'], ['Extensibility', 'Yeni içerik türü için tüm sistemi yeniden tasarlamamak']],
      explain: 'Bu dördü bölümün geri kalanında her bileşeni değerlendirdiğimiz ölçütler.' },
    { id: 'c9-est', after: 'crawler-estimation', type: 'custom', title: 'Kaba hesap atölyesi', q: 'Ayda 1 milyar sayfa, ortalama 500 KB, 5 yıl saklama. Önce tahminini gir (±%10 kabul), sonra kaydırıcılarla oyna.',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label>Ortalama QPS tahminin (sayfa/sn)<input id="c9e-q" type="number" min="0" placeholder="örn. 1000"></label><label>5 yıllık depolama tahminin (PB)<input id="c9e-s" type="number" min="0" step="0.1" placeholder="örn. 3"></label></div>
        <button class="primary" id="c9e-chk">Kontrol et</button>
        <div id="c9e-lab" hidden><div class="sliders" style="margin-top:12px">
          <label>Aylık sayfa <b id="c9e-pv"></b><input id="c9e-p" type="range" min="1" max="50" value="10"></label>
          <label>Ortalama sayfa boyutu <b id="c9e-kv"></b><input id="c9e-k" type="range" min="100" max="1000" step="50" value="500"></label>
          <label>Saklama süresi <b id="c9e-yv"></b><input id="c9e-y" type="range" min="1" max="10" value="5"></label>
          <label>Peak çarpanı <b id="c9e-mv"></b><input id="c9e-m" type="range" min="1" max="4" step="0.5" value="2"></label></div>
          <div class="simhud" id="c9e-out"></div></div>`;
        const $ = s => el.querySelector(s);
        const calc = (pages, kb, yrs, peak) => { const qps = pages / (30 * 24 * 3600); const monthTB = pages * kb / 1e9; return { qps, peak: qps * peak, monthTB, totalPB: monthTB * 12 * yrs / 1000 }; };
        const fmt = (n, d = 0) => n.toLocaleString('tr-TR', { maximumFractionDigits: d });
        const draw = () => {
          const p = +$('#c9e-p').value * 1e8, k = +$('#c9e-k').value, y = +$('#c9e-y').value, m = +$('#c9e-m').value; const r = calc(p, k, y, m);
          $('#c9e-pv').textContent = fmt(p / 1e9, 1) + ' milyar'; $('#c9e-kv').textContent = k + ' KB'; $('#c9e-yv').textContent = y + ' yıl'; $('#c9e-mv').textContent = '×' + m;
          $('#c9e-out').innerHTML = '';
          [['QPS', fmt(r.qps) + ' /sn'], ['Peak QPS', fmt(r.peak) + ' /sn'], ['Aylık depolama', fmt(r.monthTB) + ' TB'], [`${y} yıl toplam`, fmt(r.totalPB, 1) + ' PB']].forEach(([a, b]) => { const d = document.createElement('div'); d.className = 'stat'; d.innerHTML = '<small></small><b></b>'; d.firstChild.textContent = a; d.lastChild.textContent = b; $('#c9e-out').append(d); });
        };
        ['#c9e-p', '#c9e-k', '#c9e-y', '#c9e-m'].forEach(s => $(s).oninput = draw);
        $('#c9e-chk').onclick = () => {
          const q = +$('#c9e-q').value, s = +$('#c9e-s').value, r = calc(1e9, 500, 5, 2);
          const qOk = q >= 386 * .9 && q <= 400 * 1.1, sOk = s >= 27 && s <= 33;
          if (qOk && sOk) { $('#c9e-lab').hidden = false; draw(); api.solved(`1 milyar / (30×24×3600) ≈ ${fmt(r.qps)} → bölüm ~400’e yuvarlar; peak = 2 × 400 = 800. Depolama: 1 milyar × 500 KB = 500 TB/ay; × 12 × 5 = 30 PB. Şimdi kaydırıcılarla oyna.`); }
          else api.fail(!qOk ? 'QPS: 1.000.000.000 sayfayı bir aydaki saniye sayısına (30 × 24 × 3600 ≈ 2,6 milyon) böl.' : 'Depolama: aylık 1 milyar × 500 KB = 500 TB. Bunu 12 ay ve 5 yılla çarp, TB’yi PB’ye çevir (1000 TB = 1 PB).');
        };
      } },
    { id: 'c9-seed', after: 'seed-urls', type: 'choice', title: 'Senaryo', q: 'Sadece bir üniversitenin web sitesini tarayacaksın. En sezgisel tohum hangisi?',
      options: ['Rastgele 1000 popüler site', 'Üniversitenin alan adı', 'Bir arama motorunun sonuç sayfası', 'Tohum gerekmez, crawler kendisi bulur'], answer: 1,
      explain: 'Küçük kapsamda alan adı yeterli. Tüm web’de ise URL uzayını ülkeye (locality) ya da konuya göre bölerek yaratıcı tohumlar seçeriz.' },
    { id: 'c9-dns', after: 'dns-resolver', type: 'choice', title: 'Darboğaz', q: 'Neden DNS çözümlemesi crawler için bir darboğaz olabilir?',
      options: ['DNS sayfanın içeriğini indirir', 'Birçok DNS arayüzü senkron çalışır; bir thread’in 10–200 ms’lik sorgusu diğer thread’leri bloklar', 'DNS sadece IPv6 destekler', 'DNS her sayfa için robots.txt indirir'], answer: 1,
      explain: 'Cevap 10–200 ms sürebilir ve senkron arayüzde diğer thread’ler bekler. Çözüm: alan adı → IP eşlemesini kendi cache’inde tutmak.' },
    { id: 'c9-hash', after: 'content-seen', type: 'choice', title: 'Ölçekte karşılaştırma', q: 'Milyarlarca sayfa arasında “bu içeriği daha önce sakladık mı?” sorusunu en verimli nasıl cevaplarsın?',
      options: ['Yeni sayfayı depodaki her sayfayla karakter karakter karşılaştır', 'Sayfanın hash/checksum değerini hesaplayıp saklanmış hash’lerle karşılaştır', 'Sadece URL’lerine bak', 'Sayfa boyutlarını karşılaştır'], answer: 1,
      explain: 'Karakter karakter karşılaştırma çok yavaş. Hash değerleri kısa ve hızlı karşılaştırılır; web’in ~%29’u kopya olduğu için bu kapı çok iş kurtarır. URL’e bakmak işe yaramaz: kopyalar farklı URL’lerde durur.' },
    { id: 'c9-abs', after: 'url-extractor', type: 'choice', title: 'Mutlak URL', q: 'https://ansiklopedi.ornek/wiki/Ana_Sayfa sayfasında href="/wiki/Liman" linki var. Link Extractor hangi URL’i üretir?',
      options: ['/wiki/Liman', 'https://ansiklopedi.ornek/wiki/Liman', 'https://ansiklopedi.ornek/wiki/Ana_Sayfa/wiki/Liman', 'https://liman.ornek'].map(WB), answer: 1,
      explain: 'Göreli yol sitenin önekiyle (https://ansiklopedi.ornek) birleştirilerek mutlak URL yapılır.' },
    { id: 'c9-filter', after: 'url-filter', type: 'buckets', title: 'Filtre', q: 'Yalnızca HTML tarıyoruz. Hangi linkler URL Filter’dan geçer?', buckets: ['Geçer', 'Elenir'],
      items: [{ text: 'https://kum.ornek/hakkinda', bucket: 0 }, { text: 'https://dalga.ornek/haber/42', bucket: 0 }, { text: 'https://kum.ornek/harita.jpg', bucket: 1 }, { text: 'https://dalga.ornek/brosur.pdf', bucket: 1 }, { text: 'Kara listedeki spam-cenneti.ornek', bucket: 1 }, { text: 'htp:/kirik//link', bucket: 1 }],
      explain: 'Filtre istenmeyen içerik türlerini ve dosya uzantılarını, hatalı linkleri ve kara listedeki siteleri dışarıda bırakır.' },
    { id: 'c9-seen', after: 'url-seen', type: 'choice', title: 'Kapsam', q: '“URL Seen?” hangi URL’leri bilmelidir?',
      options: ['Sadece son 1 saatte indirilenleri', 'Daha önce ziyaret edilenleri ve şu an frontier’da bekleyenleri', 'Sadece kara listedekileri', 'Sadece tohum URL’leri'], answer: 1,
      explain: 'Frontier’da bekleyen bir URL’i tekrar eklemek de israftır ve döngüye yol açar. Bloom filter veya hash table ile gerçeklenir.' },
    { id: 'c9-flow', after: 'crawler-workflow', type: 'order', title: '11 adımı sırala', q: 'Crawler iş akışını doğru sıraya diz.',
      items: ['Seed URL’leri frontier’a ekle', 'Downloader frontier’dan URL listesi çeker', 'DNS’ten IP alır ve indirir', 'Content Parser ayrıştırır, bozuk mu bakar', 'İçerik “Content Seen?”e geçer', 'Depoda varsa at, yoksa devam et', 'Link Extractor linkleri çıkarır', 'Linkler URL Filter’a gider', 'Filtrelenen linkler “URL Seen?”e gider', 'URL Storage’da varsa hiçbir şey yapma', 'Yeni URL’i frontier’a ekle'],
      explain: 'İki kapı var: önce içerik (Content Seen?), sonra adres (URL Seen?). Frontier hem başlangıç hem dönüş noktası.' },
    { id: 'c9-trav', after: 'dfs-vs-bfs', type: 'custom', title: 'Gezinme laboratuvarı', q: 'Üç stratejiyi de çalıştır ve ne olduğunu izle. Sonra sonucu seç.',
      mount(el, api) {
        el.innerHTML = `<div class="simctl"><button data-m="dfs">DFS</button><button data-m="bfs">BFS (düz FIFO)</button><button data-m="smart">Akıllı Frontier</button></div>
          <div class="simhud"><div class="stat" id="c9t-d"><small>Derinlik</small><b>0</b></div><div class="stat" id="c9t-g"><small>İlk 6 ziyarette altın</small><b>0</b></div></div>
          <div id="c9t-seq" style="display:flex;flex-wrap:wrap;gap:4px;min-height:34px;margin:6px 0"></div>
          <div id="c9t-bars" style="display:grid;gap:6px"></div><p class="muted" id="c9t-msg" style="margin-top:8px">Bir strateji seç.</p>
          <div class="opts" id="c9t-q" hidden style="display:grid;gap:8px;margin-top:8px"></div>`;
        const $ = s => el.querySelector(s);
        const hosts = ['merkez', 'kum', 'dalga', 'ruzgar'], seen = new Set(); let timer = 0, done = false;
        const bars = hosts.map(h => { const row = document.createElement('div'); row.style.cssText = 'display:grid;grid-template-columns:70px 1fr 70px;gap:8px;align-items:center;font-size:14px'; row.innerHTML = '<span></span><div style="height:10px;border-radius:9px;background:#ffffff14;overflow:hidden"><i style="display:block;height:100%;width:0;background:#5ee6a8;transition:width .2s"></i></div><small class="muted"></small>'; row.firstChild.textContent = h + '.ornek'; $('#c9t-bars').append(row); return row; });
        // ziyaret dizileri: [host, sınıf(0 altın,1 gümüş,2 bronz), derinlik]
        const PLAN = {
          dfs: Array.from({ length: 14 }, (_, i) => [0, i === 0 ? 0 : 2, i]),
          bfs: [[0, 0, 0], [0, 2, 1], [0, 1, 1], [0, 2, 1], [0, 2, 2], [0, 2, 2], [0, 0, 2], [0, 2, 2], [0, 1, 2], [1, 0, 1], [0, 2, 2], [0, 2, 2], [0, 2, 2], [2, 0, 1]],
          smart: [[0, 0, 0], [1, 0, 1], [2, 0, 1], [3, 0, 1], [0, 0, 1], [1, 1, 2], [2, 1, 2], [3, 1, 2], [0, 1, 1], [1, 2, 2], [2, 2, 2], [3, 2, 2], [0, 2, 2], [1, 2, 2]],
        };
        const COL = ['#ffd166', '#c9d6d3', '#cd8a5a'];
        const run = m => {
          clearInterval(timer); const plan = PLAN[m]; let i = 0; const load = [0, 0, 0, 0]; let depth = 0, gold = 0;
          $('#c9t-seq').innerHTML = ''; $('#c9t-msg').textContent = '…';
          el.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
          const step = () => {
            if (i >= plan.length) { clearInterval(timer); finish(m, load, depth, gold); return; }
            const [h, c, d] = plan[i]; depth = Math.max(depth, d); if (i < 6 && c === 0) gold++;
            // DFS tek thread; BFS 8 paralel worker'ın hepsi aynı host'a; akıllıda host başına tek worker + gecikme
            load[h] += m === 'bfs' ? 8 : m === 'smart' ? 1.2 : 1.6; for (let k = 0; k < 4; k++) load[k] = Math.max(0, load[k] - (m === 'smart' ? .8 : .3));
            const dot = document.createElement('span'); dot.title = hosts[h]; dot.textContent = hosts[h][0].toUpperCase();
            dot.style.cssText = `display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;font-size:12px;font-weight:700;color:#041c20;background:${COL[c]}`; $('#c9t-seq').append(dot);
            bars.forEach((r, k) => { const p = Math.min(100, load[k] * 6); const bar = r.querySelector('i'); bar.style.width = p + '%'; bar.style.background = p > 70 ? '#ff5d73' : p > 40 ? '#ffd166' : '#5ee6a8'; r.lastChild.textContent = p > 70 ? 'impolite!' : p > 0 ? 'rahat' : ''; });
            $('#c9t-d').lastChild.textContent = depth; $('#c9t-d').className = 'stat ' + (depth > 8 ? 'bad' : '');
            $('#c9t-g').lastChild.textContent = gold + '/6';
            i++;
          };
          if (api && document.documentElement.classList.contains('reduce')) { while (i < plan.length) step(); finish(m, load, depth, gold); }
          else timer = setInterval(step, 220);
        };
        const finish = (m, load, depth, gold) => {
          seen.add(m);
          $('#c9t-msg').textContent = m === 'dfs' ? `DFS tek bir dal boyunca ${depth} seviye derine indi ve hâlâ dibe ulaşmadı: web’in derinliği çok büyük olabilir.` :
            m === 'bfs' ? 'BFS katman katman yayıldı ama linklerin çoğu merkez.ornek’e döndüğü için 8 paralel worker’ın hepsi aynı siteye yüklendi: impolite! Altın sayfalar da rastgele sırada geldi.' :
            'Akıllı frontier: host başına tek worker + gecikme ile siteler rahat; front queue’lar sayesinde altın sayfalar önce geldi.';
          if (seen.size === 3 && !done) showQ();
        };
        const showQ = () => {
          const q = $('#c9t-q'); q.hidden = false; q.innerHTML = '<b>Sonuç: crawler’lar genelde ne kullanır?</b>';
          [['DFS, çünkü az bellek ister', 0], ['Düz FIFO BFS, başka bir şey gerekmez', 0], ['BFS; ama nezaket (back queues) ve öncelik (front queues) ekleyen bir URL Frontier ile', 1]].forEach(([t, ok]) => {
            const b = document.createElement('button'); b.className = 'opt'; b.textContent = t;
            b.onclick = () => { if (ok) { b.classList.add('right'); done = true; api.solved('Web bir directed graph; BFS doğal seçim ama düz FIFO kaba ve önceliksiz. URL Frontier ikisini de çözer.'); } else { b.classList.add('wrong'); api.fail('Gördüklerini hatırla: derinlik sorunu kimdeydi, impolite olan kimdi?'); } };
            q.append(b);
          });
        };
        el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => run(b.dataset.m));
        const obs = new MutationObserver(() => { if (!el.isConnected) { clearInterval(timer); obs.disconnect(); } }); obs.observe(document.body, { childList: true, subtree: true });
      } },
    { id: 'c9-queues', after: 'politeness-back-queues', type: 'buckets', title: 'Router ol', q: 'Mapping table: kum.ornek → b1, dalga.ornek → b2, ruzgar.ornek → b3, tas.ornek → b4. Gelen 12 URL’i doğru back queue’ya koy.', buckets: ['b1', 'b2', 'b3', 'b4'],
      items: [{ text: 'kum.ornek/plaj', bucket: 0 }, { text: 'dalga.ornek/sorf', bucket: 1 }, { text: 'tas.ornek/ocak', bucket: 3 }, { text: 'ruzgar.ornek/gul', bucket: 2 }, { text: 'kum.ornek/kale', bucket: 0 }, { text: 'tas.ornek/duvar', bucket: 3 },
        { text: 'dalga.ornek/boy', bucket: 1 }, { text: 'ruzgar.ornek/lodos', bucket: 2 }, { text: 'kum.ornek/saat', bucket: 0 }, { text: 'ruzgar.ornek/poyraz', bucket: 2 }, { text: 'tas.ornek/heykel', bucket: 3 }, { text: 'dalga.ornek/kopuk', bucket: 1 }],
      explain: 'Her b kuyruğunda yalnızca tek host var. Bu yüzden b1’den aynı anda iki worker çekmez: her worker yalnızca kendi kuyruğundan, birer birer ve aralarına gecikme koyarak indirir.' },
    { id: 'c9-polite', after: 'politeness-back-queues', type: 'choice', title: 'Kontrol', q: 'b1’de kum.ornek’in 300 URL’i birikti. İşi hızlandırmak için iki worker’ı aynı anda b1’e bağlamak doğru mu?',
      options: ['Evet, paralellik her zaman iyidir', 'Hayır: aynı host’tan aynı anda tek sayfa indirilir; worker kendi kuyruğundan birer birer ve aralarına gecikme koyarak çeker', 'Evet, ama sadece gece', 'Hayır, çünkü b1 bir öncelik kuyruğudur'], answer: 1,
      explain: 'Politeness’ın özü: host başına tek bağlantı ve araya gecikme. Paralellik farklı host’lar arasında kazanılır.' },
    { id: 'c9-prio', after: 'priority-front-queues', type: 'choice', title: 'Selector', q: 'f1 (yüksek), f2 (orta), f3 (düşük) kuyrukları dolu. Front queue selector nasıl davranır?',
      options: ['Her zaman f1’i boşaltır, f3’e asla dokunmaz', 'Rastgele seçer ama yüksek öncelikli kuyruklara eğilimlidir', 'Sırayla f1, f2, f3, f1… çeker', 'En kalabalık kuyruğu seçer'], answer: 1,
      explain: 'Biased random: f1 daha yüksek olasılıkla seçilir ama düşük öncelikli URL’ler de aç kalmaz.' },
    { id: 'c9-design', after: 'url-frontier-design', type: 'order', title: 'Frontier’ı kur', q: 'URL Frontier bileşenlerini girişten worker’a doğru sırala.',
      items: ['Prioritizer', 'Front queues f1 … fn', 'Front queue selector', 'Back queue router (+ mapping table)', 'Back queues b1 … bn', 'Back queue selector', 'Worker thread’ler'],
      explain: 'Front queues önceliği, back queues nezaketi yönetir.' },
    { id: 'c9-design2', after: 'url-frontier-design', type: 'match', title: 'Kim neyi yönetir?', q: 'Modülleri sorumluluklarıyla eşleştir.',
      pairs: [['Front queues', 'Prioritization (öncelik)'], ['Back queues', 'Politeness (nezaket)'], ['Mapping table', 'Host → kuyruk eşlemesi']],
      explain: 'Önce “ne kadar önemli?”, sonra “bu siteyi yormadan nasıl?”.' },
    { id: 'c9-fresh', after: 'freshness', type: 'choice', title: 'Tazelik', q: 'Milyarlarca sayfayı her hafta yeniden taramaya kaynağın yetmiyor. Bölümün önerdiği strateji hangisi?',
      options: ['Hiç yeniden tarama', 'Güncelleme geçmişine göre recrawl et; önemli sayfaları önce ve daha sık tara', 'Rastgele %1’i yeniden tara', 'Yalnızca yeni keşfedilen sayfaları tara'], answer: 1,
      explain: 'Sık değişen ve önemli sayfalar daha sık taranır; böylece kaynak en değerli tazeliğe harcanır.' },
    { id: 'c9-store', after: 'frontier-storage', type: 'choice', title: 'Depolama', q: 'Frontier’da yüz milyonlarca URL var. Hangisi bölümün yaklaşımı?',
      options: ['Hepsi bellekte: en hızlısı', 'Hepsi diskte, her işlemde diske git', 'Çoğu diskte; enqueue/dequeue için bellekte buffer, periyodik diske yazma', 'URL’leri saklama, her seferinde yeniden keşfet'], answer: 2,
      explain: 'Sadece bellek dayanıksız ve ölçeklenmez; sadece disk yavaş. Hibrit yaklaşım ikisinin iyi yanını alır.' },
    { id: 'c9-robots', after: 'robots-txt', type: 'buckets', title: 'robots.txt oku', q: 'carsi.ornek/robots.txt:  User-agent: *  ·  Disallow: /sepet/  ·  Disallow: /hesap/  — Bu URL’leri sınıflandır.', buckets: ['İndirilebilir', 'Disallow: atla'],
      items: [{ text: 'carsi.ornek/urun/42', bucket: 0 }, { text: 'carsi.ornek/sepet/ekle', bucket: 1 }, { text: 'carsi.ornek/hesap/siparisler', bucket: 1 }, { text: 'carsi.ornek/kampanya', bucket: 0 }, { text: 'carsi.ornek/sepet/', bucket: 1 }, { text: 'carsi.ornek/', bucket: 0 }],
      explain: 'Taramadan önce robots.txt okunur ve kurallara uyulur. Dosya cache’lenir ve periyodik olarak yenilenir; her sayfada tekrar indirilmez.' },
    { id: 'c9-perf', after: 'dns-cache', type: 'match', title: 'Performans optimizasyonları', q: 'Her sorunu doğru optimizasyonla eşleştir.',
      pairs: [['Senkron DNS sorguları thread’leri bloklıyor', 'DNS cache + cron ile yenileme'], ['Tek sunucu yetmiyor', 'Distributed crawl: çok sunucu × çok thread'], ['Okyanus ötesindeki siteler yavaş iniyor', 'Locality: sunucuları host’lara yakın koy'], ['Bazı host’lar hiç cevap vermiyor', 'Short timeout: bekleme, geç']],
      explain: 'Bölümdeki dört HTML Downloader optimizasyonu.' },
    { id: 'c9-timeout', after: 'short-timeout', type: 'choice', title: 'Senaryo', q: 'kaplumbaga.ornek 30 saniyedir cevap vermiyor ve bir worker onu bekliyor. Ne olmalı?',
      options: ['Worker sonsuza kadar beklemeli, sayfa önemli olabilir', 'Önceden tanımlı süre dolunca worker işi bırakmalı ve başka sayfalara geçmeli', 'Tüm crawler yeniden başlatılmalı', 'DNS cache temizlenmeli'], answer: 1,
      explain: 'Maksimum bekleme süresi yavaş/yanıtsız host’ların worker’ları kilitlemesini önler.' },
    { id: 'c9-robust', after: 'robustness', type: 'choice', title: 'Çöküş', q: 'Downloader sunucularından biri çöktü. Host’ları sunuculara hash(host) % N ile dağıtıyorsan ne olur?',
      options: ['Sadece çöken sunucunun host’ları taşınır', 'N değiştiği için host’ların büyük kısmı başka sunucuya taşınır; consistent hashing bunu yalnızca çökenin aralığıyla sınırlar', 'Hiçbir şey olmaz', 'Tüm URL’ler silinir'], answer: 1,
      explain: 'Bölüm 5’i hatırla: consistent hashing ekle/çıkar işlemlerinde sadece komşu aralığı taşır. Ayrıca kaydedilmiş crawl state ile tarama kaldığı yerden sürer.' },
    { id: 'c9-ext', after: 'extensibility', type: 'choice', title: 'Genişlet', q: 'Ekip ileride PNG görsellerini de taramak istiyor. İyi tasarlanmış bir crawler’da ne yaparız?',
      options: ['Tüm sistemi yeniden tasarlarız', 'Boru hattına bir PNG Downloader modülü takarız', 'HTML Downloader’ı silip yerine PNG yazarız', 'Görselleri de HTML gibi parse ederiz'], answer: 1,
      explain: 'Extensibility: yeni içerik türü = yeni modül. Aynı şekilde telif ihlalleri için bir Web Monitor modülü takılabilir.' },
    { id: 'c9-problems', after: 'problematic-content', type: 'buckets', title: 'Sorunlu içerik', q: 'Her kartı doğru soruna yerleştir.', buckets: ['Redundant → hash/checksum', 'Spider trap → max URL uzunluğu, elle tespit, özel filtre', 'Data noise → dışla'],
      items: [{ text: 'Aynı makale 5 farklı URL’de', bucket: 0 }, { text: 'Sayfaların ~%30’u kopya', bucket: 0 }, { text: 'site.ornek/foo/bar/foo/bar/foo/bar/…', bucket: 1 }, { text: 'Bir siteden anormal sayıda sayfa keşfediliyor', bucket: 1 }, { text: 'Reklam blokları', bucket: 2 }, { text: 'Kod parçacıkları', bucket: 2 }, { text: 'Spam URL’ler', bucket: 2 }],
      explain: 'Kopyalar hash ile, tuzaklar uzunluk sınırı/elle doğrulama/özel filtreyle yakalanır; değersiz gürültü mümkünse dışlanır. Tuzaklar için herkese uyan tek çözüm yok.' },
    { id: 'c9-ssr', after: 'crawler-wrapup', type: 'choice', title: 'Wrap-up', q: 'Bir site linklerini JavaScript ile anlık üretiyor; crawler ham HTML’de bu linkleri göremiyor. Çözüm?',
      options: ['Siteyi kara listeye al', 'Sayfayı ayrıştırmadan önce sunucu tarafında render et (dynamic rendering)', 'Timeout’u uzat', 'robots.txt’i yok say'], answer: 1,
      explain: 'Server-side (dynamic) rendering ile script’ler çalıştırılır, sonra sayfa ayrıştırılır ve dinamik linkler görünür hale gelir.' },
  ],
};
