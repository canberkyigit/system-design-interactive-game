// Seviye 3: Sistem tasarımı mülakatı çerçevesi — diyagramlar ve mini görevler. Metin içeriği data/ch03.json'dadır.
const D = (id, kind, x, y, label, sub) => ({ id, kind, x, y, label, sub });

const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v;
    else if (k === 'style') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach(c => c != null && e.append(c.nodeType ? c : document.createTextNode(String(c))));
  return e;
};

// Figure 3-3 benzeri: detaylı yayınlama (kendi çizimimiz)
const PUB_DEEP = {
  nodes: [D('u', 'user', 90, 270, 'Kullanıcı', 'web / mobil'), D('lb', 'lb', 250, 270), D('w', 'server', 410, 270, 'Web sunucuları', 'auth + rate limit'),
    D('ps', 'service', 570, 60, 'Post Service'), D('pc', 'cache', 730, 60, 'Post Cache'), D('pd', 'db', 890, 60, 'Post DB'),
    D('ns', 'bell', 570, 160, 'Notification', 'Service'), D('fs', 'service', 570, 320, 'Fanout Service'), D('g', 'db', 410, 450, 'Graph DB', 'arkadaş id’leri'),
    D('uc', 'cache', 730, 160, 'User Cache'), D('ud', 'db', 890, 160, 'User DB'), D('mq', 'queue', 730, 270, 'Message Queue'), D('fw', 'worker', 890, 270, 'Fanout Workers'),
    D('nf', 'cache', 890, 390, 'News Feed', 'Cache')],
  edges: [['u', 'lb'], ['lb', 'w'], ['w', 'ps'], ['ps', 'pc'], ['pc', 'pd'], ['w', 'ns'], ['w', 'fs'], ['fs', 'g', '1'], ['fs', 'uc', '2'], ['uc', 'ud'], ['fs', 'mq', '3'], ['mq', 'fw', '4'], ['fw', 'nf', '5']],
  flows: [{ name: 'Gönderi yayınlama (detay)', steps: [
    { from: 'u', to: 'lb', text: 'İstemci v1/me/feed?content=Hello&auth_token=… isteğini load balancer’a yollar.' },
    { from: 'lb', to: 'w', text: 'Web sunucuları önce kimliği doğrular (authentication) ve rate limiting uygular.' },
    { from: 'w', to: 'ps', text: 'Gönderinin kendisi Post Service’e gider…' },
    { from: 'ps', to: 'pc', text: '…gönderi hem Post DB’de kalıcı olarak saklanır hem de hızlı okunsun diye Post Cache’e konur.' },
    { from: 'w', to: 'ns', text: 'Notification Service arkadaşlara bildirim hazırlar.' },
    { from: 'w', to: 'fs', text: 'Fanout Service gönderiyi arkadaşların akışına yaymaktan sorumlu.' },
    { from: 'fs', to: 'g', text: '(1) Graph DB’den arkadaş id’lerini alır.' },
    { from: 'fs', to: 'uc', text: '(2) Arkadaşların verisini User Cache’ten (arkasında User DB) çeker.' },
    { from: 'fs', to: 'mq', text: '(3) Yayma işlerini mesaj kuyruğuna bırakır.' },
    { from: 'mq', to: 'fw', text: '(4) Fanout worker’lar kuyruktan işleri alır.' },
    { from: 'fw', to: 'nf', text: '(5) Worker’lar her arkadaşın News Feed Cache’ine bu gönderinin id’sini ekler. Detaylar Seviye 11’de!' }] }],
};
// Figure 3-4 benzeri: detaylı okuma
const READ_DEEP = {
  nodes: [D('u', 'user', 90, 270, 'Kullanıcı'), D('cdn', 'cdn', 250, 450, 'CDN', 'medya'), D('lb', 'lb', 250, 270), D('w', 'server', 410, 270, 'Web sunucuları', 'auth + rate limit'),
    D('fs', 'service', 570, 270, 'News Feed', 'Service'), D('nf', 'cache', 730, 120, 'News Feed', 'Cache'),
    D('uc', 'cache', 730, 270, 'User Cache'), D('ud', 'db', 890, 270, 'User DB'), D('pc', 'cache', 730, 420, 'Post Cache'), D('pd', 'db', 890, 420, 'Post DB')],
  edges: [['u', 'lb'], ['lb', 'w'], ['w', 'fs'], ['fs', 'nf'], ['fs', 'uc'], ['uc', 'ud'], ['fs', 'pc'], ['pc', 'pd'], ['u', 'cdn']],
  flows: [{ name: 'Akışı okuma (detay)', steps: [
    { from: 'u', to: 'lb', text: '(1) Kullanıcı /v1/me/feed isteği gönderir.' },
    { from: 'lb', to: 'w', text: '(2) LB isteği web sunucularına verir; yine auth + rate limiting.' },
    { from: 'w', to: 'fs', text: '(3) Web sunucuları News Feed Service’i çağırır.' },
    { from: 'fs', to: 'nf', text: '(4) Servis, akıştaki gönderi id’lerini News Feed Cache’ten alır.' },
    { from: 'fs', to: 'uc', text: '(5) Kullanıcı bilgilerini User Cache / User DB’den…' },
    { from: 'fs', to: 'pc', text: '…gönderilerin tam içeriğini Post Cache / Post DB’den toplar.' },
    { from: 'fs', to: 'u', text: '(6) Hazır akış kullanıcıya döner.' },
    { from: 'u', to: 'cdn', text: 'Resim ve videolar CDN’den yüklenir.' }] }],
};
const PUB_HIGH = {
  nodes: [D('u', 'user', 90, 280, 'Kullanıcı', 'web / mobil'), D('dns', 'dns', 90, 90), D('lb', 'lb', 260, 280), D('w', 'server', 430, 280, 'Web sunucuları'),
    D('ps', 'service', 600, 100, 'Post Service'), D('fs', 'service', 600, 280, 'Fanout Service'), D('ns', 'bell', 600, 440, 'Notification', 'Service'),
    D('pc', 'cache', 760, 100, 'Post Cache'), D('pd', 'db', 910, 100, 'Post DB'), D('nf', 'cache', 820, 280, 'News Feed', 'Cache')],
  edges: [['u', 'dns'], ['u', 'lb', 'v1/me/feed?content=Hello'], ['lb', 'w'], ['w', 'ps'], ['w', 'fs'], ['w', 'ns'], ['ps', 'pc'], ['pc', 'pd'], ['fs', 'nf']],
  flows: [{ name: 'Feed publishing (üst seviye)', steps: [
    { from: 'u', to: 'dns', text: 'İstemci önce DNS’ten adresi çözer.' },
    { from: 'u', to: 'lb', text: 'Gönderi isteği (içerik + auth_token) load balancer’a gelir.' },
    { from: 'lb', to: 'w', text: 'LB isteği web sunucularından birine dağıtır.' },
    { from: 'w', to: 'ps', text: 'Post Service gönderiyi kaydeder…' },
    { from: 'ps', to: 'pc', text: '…hem cache’e hem kalıcı veritabanına (Post Cache + Post DB).' },
    { from: 'w', to: 'fs', text: 'Fanout Service gönderiyi arkadaşlara yayar…' },
    { from: 'fs', to: 'nf', text: '…yani onların News Feed Cache’ine ekler.' },
    { from: 'w', to: 'ns', text: 'Notification Service arkadaşları yeni gönderiden haberdar eder.' }] }],
};
const READ_HIGH = {
  nodes: [D('u', 'user', 100, 260, 'Kullanıcı'), D('dns', 'dns', 100, 90), D('lb', 'lb', 300, 260), D('w', 'server', 500, 260, 'Web sunucuları'), D('fs', 'service', 700, 260, 'News Feed', 'Service'), D('nf', 'cache', 900, 260, 'News Feed', 'Cache')],
  edges: [['u', 'dns'], ['u', 'lb', 'v1/me/feed'], ['lb', 'w'], ['w', 'fs'], ['fs', 'nf']],
  flows: [{ name: 'News feed building (üst seviye)', steps: [
    { from: 'u', to: 'dns', text: 'İstemci DNS’i çözer.' },
    { from: 'u', to: 'lb', text: 'Akışı görmek için v1/me/feed isteği gönderir.' },
    { from: 'lb', to: 'w', text: 'LB isteği bir web sunucusuna iletir.' },
    { from: 'w', to: 'fs', text: 'Web sunucusu News Feed Service’i çağırır.' },
    { from: 'fs', to: 'nf', text: 'Servis akışı News Feed Cache’ten okur: arkadaş gönderileri, en yeni en üstte (ters kronolojik).' },
    { from: 'fs', to: 'u', text: 'Akış kullanıcıya döner.' }] }],
};
const STEPS4 = (title) => ({
  title,
  nodes: [D('c', 'user', 100, 260, 'Aday'), D('i', 'user', 500, 80, 'Mülakatçı', 'takım arkadaşı'),
    D('s1', 'search', 280, 380, '1 · Kapsam', '3–10 dk'), D('s2', 'doc', 460, 380, '2 · Üst seviye', '10–15 dk'), D('s3', 'service', 640, 380, '3 · Derinlik', '10–25 dk'), D('s4', 'monitor', 820, 380, '4 · Kapanış', '3–5 dk'),
    D('ok', 'generic', 860, 120, 'Değerlendirme', 'güçlü sinyal')],
  edges: [['c', 's1'], ['s1', 's2'], ['s2', 's3'], ['s3', 's4'], { from: 'i', to: 's1', dashed: true, label: 'cevap / “varsay”' }, { from: 'i', to: 's2', dashed: true }, { from: 'i', to: 's3', dashed: true }, ['s4', 'ok']],
  flows: [{ name: '45 dakikalık yol', steps: [
    { from: 'c', to: 's1', text: 'Adım 1 (3–10 dk): Hemen çözüme atlama. Özellikleri, ölçeği, büyüme beklentisini ve tech stack’i sor.' },
    { from: 'i', to: 's1', text: 'Mülakatçı ya cevap verir ya da “sen varsay” der: varsayımını tahtaya yaz.' },
    { from: 's1', to: 's2', text: 'Adım 2 (10–15 dk): Kutu diyagramıyla bir taslak çiz, gerekirse peçete hesabı yap.' },
    { from: 'i', to: 's2', text: 'Geri bildirim iste ve taslak üzerinde onay (buy-in) al.' },
    { from: 's2', to: 's3', text: 'Adım 3 (10–25 dk): Mülakatçıyla birlikte önceliklendirdiğin kritik bileşenlerin derinine in.' },
    { from: 's3', to: 's4', text: 'Adım 4 (3–5 dk): Darboğazlar, özet, hata durumları, operasyon ve sonraki ölçek.' },
    { from: 's4', to: 'ok', text: 'Mülakat, mülakatçı “bitti” deyince biter. Sinyal ne kadar netse değerlendirme o kadar güçlü.' }] }],
});

export default {
  diagrams: {
    intro: STEPS4('Dört adımlık çerçeve'),
    'interview-purpose': {
      nodes: [D('a', 'user', 130, 150, 'Sen'), D('b', 'user', 130, 380, 'İş arkadaşın', 'mülakatçı'), D('p', 'cloud', 470, 265, 'Belirsiz problem', '“X’i tasarla”'), D('wb', 'doc', 820, 140, 'Tahta', 'süreç + kararlar'), D('s', 'generic', 820, 390, 'Çözüm', 'tek doğru yok')],
      edges: [['a', 'p'], ['b', 'p'], ['p', 'wb'], ['wb', 's'], { from: 'b', to: 'a', dashed: true, label: 'geri bildirim' }],
      flows: [{ name: 'Gerçek hayatın provası', steps: [
        { from: 'a', to: 'p', text: 'Problem açık uçlu ve belirsiz; kimse bir saatte gerçek bir ürünü baştan yazmanı beklemiyor.' },
        { from: 'b', to: 'p', text: 'Mülakatçı rakip değil: birlikte çalışan iki iş arkadaşı gibisiniz.' },
        { from: 'b', to: 'a', text: 'Geri bildirime yapıcı tepki vermen ve kararlarını savunman izlenir.' },
        { from: 'p', to: 'wb', text: 'Asıl değerlendirilen, tahtaya yansıyan tasarım süreci.' },
        { from: 'wb', to: 's', text: 'Nihai çözüm ikinci planda; mükemmel bir cevap zaten yok.' }] }],
    },
    'step1-scope': {
      nodes: [D('c', 'user', 130, 260, 'Aday'), D('i', 'user', 500, 260, 'Mülakatçı'), D('a', 'doc', 860, 120, 'Gereksinimler', 'netleşenler'), D('as', 'doc', 860, 400, 'Varsayımlar', 'tahtaya yazılır')],
      edges: [['c', 'i', 'soru'], ['i', 'a', 'cevap'], ['i', 'as', '“sen varsay”']],
      flows: [{ name: 'Netleştirme döngüsü', steps: [
        { from: 'c', to: 'i', text: '“Hangi özellikleri yapıyoruz?” — kapsamı daralt.' },
        { from: 'i', to: 'a', text: 'Mülakatçı doğrudan yanıtlarsa gereksinim netleşir.' },
        { from: 'c', to: 'i', text: '“3 ay, 6 ay, 1 yıl sonra ölçek ne olacak?”' },
        { from: 'i', to: 'as', text: '“Sen varsay” cevabı gelirse varsayımını tahtaya yaz; sonra lazım olacak.' },
        { from: 'c', to: 'i', text: '“Tech stack ne? Kullanabileceğim hazır servisler var mı?” Hızlı cevap bonus getirmez; doğru soru getirir.' }] }],
    },
    'newsfeed-clarification': {
      nodes: [D('c', 'user', 110, 260, 'Aday'), D('i', 'user', 420, 260, 'Mülakatçı'), D('r1', 'mobile', 730, 70, 'Mobil + web'), D('r2', 'doc', 890, 175, 'Paylaş + akış'),
        D('r3', 'clock', 730, 280, 'Ters kronolojik'), D('r4', 'user', 890, 385, '5000 arkadaş'), D('r5', 'monitor', 730, 470, '10M DAU'), D('r6', 'video', 420, 450, 'Resim + video')],
      edges: [['c', 'i'], ['i', 'r1'], ['i', 'r2'], ['i', 'r3'], ['i', 'r4'], ['i', 'r5'], ['i', 'r6']],
      flows: [{ name: 'News feed soru-cevap', steps: [
        { from: 'c', to: 'i', text: '“Mobil uygulama mı, web mi, ikisi mi?”' },
        { from: 'i', to: 'r1', text: 'İkisi de.' },
        { from: 'i', to: 'r2', text: 'En önemli özellikler: gönderi paylaşmak ve arkadaşların akışını görmek.' },
        { from: 'i', to: 'r3', text: 'Sıralama ağırlıklı değil, basitlik için ters kronolojik (en yeni üstte).' },
        { from: 'i', to: 'r4', text: 'Bir kullanıcının en fazla 5000 arkadaşı olabilir.' },
        { from: 'i', to: 'r5', text: 'Trafik: 10 milyon günlük aktif kullanıcı.' },
        { from: 'i', to: 'r6', text: 'Akış metnin yanında resim ve video da içerebilir. Altı cevap = altı tasarım kısıtı.' }] }],
    },
    'step2-high-level': {
      nodes: [D('c', 'mobile', 100, 260, 'İstemciler', 'mobil / web'), D('api', 'api', 280, 120, 'API'), D('cdn', 'cdn', 280, 420, 'CDN'), D('lb', 'lb', 450, 260),
        D('w', 'server', 620, 260, 'Web sunucuları'), D('ca', 'cache', 800, 100, 'Cache'), D('db', 'db', 880, 280, 'Veri deposu'), D('q', 'queue', 780, 440, 'Mesaj kuyruğu')],
      edges: [['c', 'api'], ['c', 'cdn'], ['api', 'lb'], ['lb', 'w'], ['w', 'ca'], ['w', 'db'], ['w', 'q']],
      flows: [{ name: 'Taslağı birlikte çiz', steps: [
        { from: 'c', to: 'api', text: 'Kutuları tek tek çiz: önce istemciler ve API. Ne çizdiğini sesli anlat.' },
        { from: 'lb', to: 'w', text: 'Load balancer ve web sunucuları eklenirken mülakatçıyı takım arkadaşı gibi sürece kat.' },
        { from: 'w', to: 'db', text: 'Veri deposu ve cache: bu taslak ölçeği kaldırır mı? Peçete hesabına girmeden önce gerekip gerekmediğini sor.' },
        { from: 'c', to: 'cdn', text: 'Somut bir senaryoyu (ör. resimli gönderi) baştan sona yürüt: CDN gibi unutulan parçalar ve edge case’ler böyle ortaya çıkar.' },
        { from: 'w', to: 'q', text: 'Kuyruk gibi son kutular da yerine oturunca geri bildirim iste ve taslağa onay (buy-in) al.' }] }],
    },
    'newsfeed-high-level': {
      nodes: [D('u', 'user', 90, 260, 'Kullanıcı'), D('lb', 'lb', 250, 260), D('w', 'server', 410, 260, 'Web sunucuları'),
        D('ps', 'service', 590, 70, 'Post Service'), D('fs', 'service', 590, 190, 'Fanout Service'), D('ns', 'bell', 590, 310, 'Notification'), D('rs', 'service', 590, 440, 'News Feed', 'Service'),
        D('pc', 'cache', 760, 70, 'Post Cache'), D('pd', 'db', 910, 70, 'Post DB'), D('nf', 'cache', 820, 315, 'News Feed', 'Cache')],
      edges: [['u', 'lb'], ['lb', 'w'], ['w', 'ps'], ['w', 'fs'], ['w', 'ns'], ['w', 'rs'], ['ps', 'pc'], ['pc', 'pd'], ['fs', 'nf'], ['rs', 'nf']],
      flows: [
        { name: 'Yayınlama (yazma)', steps: [
          { from: 'u', to: 'lb', text: 'Kullanıcı gönderi paylaşır.' }, { from: 'lb', to: 'w', text: 'İstek web sunucularına gelir.' },
          { from: 'w', to: 'ps', text: 'Gönderi Post Service ile…' }, { from: 'ps', to: 'pc', text: '…cache’e ve veritabanına yazılır.' },
          { from: 'w', to: 'fs', text: 'Fanout Service gönderiyi…' }, { from: 'fs', to: 'nf', text: '…arkadaşların akış cache’ine yayar.' },
          { from: 'w', to: 'ns', text: 'Arkadaşlara bildirim gider.' }] },
        { name: 'Akış oluşturma (okuma)', color: '#5ee6a8', steps: [
          { from: 'u', to: 'lb', text: 'Kullanıcı akışını açar.' }, { from: 'lb', to: 'w', text: 'İstek web sunucularına gelir.' },
          { from: 'w', to: 'rs', text: 'News Feed Service devreye girer.' }, { from: 'rs', to: 'nf', text: 'Arkadaş gönderileri ters kronolojik sırayla cache’ten toplanır.' },
          { from: 'rs', to: 'u', text: 'Hazır akış döner. İki akış, aynı giriş kapısı.' }] }],
    },
    'step3-deep-dive': {
      nodes: [D('i', 'user', 130, 260, 'Mülakatçının', 'ipuçları'), D('hl', 'doc', 470, 80, 'Üst seviyede kal', 'bunu isterse'), D('pf', 'monitor', 470, 260, 'Darboğaz + kaynak', 'kıdemli aday'),
        D('cd', 'service', 470, 440, 'Bileşen detayı', 'çoğu mülakat'), D('h', 'hash', 820, 340, 'URL kısaltıcı', 'hash fonksiyonu'), D('ws', 'ws', 820, 470, 'Sohbet', 'gecikme, online/offline')],
      edges: [['i', 'hl'], ['i', 'pf'], ['i', 'cd'], ['cd', 'h'], ['cd', 'ws']],
      flows: [{ name: 'Odağı birlikte seç', steps: [
        { from: 'i', to: 'hl', text: 'Bazı mülakatçılar üst seviyede kalmak ister; ipucunu oku.' },
        { from: 'i', to: 'pf', text: 'Kıdemli adaylarda konu performansa kayabilir: darboğazlar ve kaynak tahminleri.' },
        { from: 'i', to: 'cd', text: 'Çoğu zaman belirli bileşenlerin detayına inmen beklenir.' },
        { from: 'cd', to: 'h', text: 'URL kısaltıcıda ilginç olan: uzun URL’yi kısaya çeviren hash fonksiyonu.' },
        { from: 'cd', to: 'ws', text: 'Sohbet sisteminde: gecikmeyi azaltmak ve online/offline durumu.' }] }],
    },
    'newsfeed-deep-dive': PUB_DEEP,
    'step4-wrap-up': {
      nodes: [D('c', 'user', 500, 260, 'Son 3–5 dk'), D('b', 'monitor', 150, 100, 'Darboğazlar', '+ iyileştirme'), D('r', 'doc', 500, 70, 'Kısa özet'), D('e', 'server', 850, 100, 'Hata durumları', 'sunucu, ağ'),
        D('o', 'monitor', 150, 420, 'Operasyon', 'metrik, log, rollout'), D('n', 'dc', 500, 450, 'Sonraki ölçek', '1M → 10M'), D('m', 'generic', 850, 420, 'Ek iyileştirmeler')],
      edges: [['c', 'b'], ['c', 'r'], ['c', 'e'], ['c', 'o'], ['c', 'n'], ['c', 'm']],
      flows: [{ name: 'Kapanış menüsü', steps: [
        { from: 'c', to: 'b', text: 'Darboğazları kendin söyle ve iyileştirme öner. “Tasarımım kusursuz” asla deme.' },
        { from: 'c', to: 'r', text: 'Özellikle birden fazla çözüm önerdiysen tasarımı kısaca özetle.' },
        { from: 'c', to: 'e', text: 'Sunucu çökerse, ağ koparsa ne olur?' },
        { from: 'c', to: 'o', text: 'Metrikleri ve hata loglarını nasıl izlersin, sistemi nasıl yayına alırsın?' },
        { from: 'c', to: 'n', text: 'Bugün 1 milyon kullanıcıyı taşıyan tasarım 10 milyon için nasıl değişir?' },
        { from: 'c', to: 'm', text: 'Daha çok vaktin olsa neleri iyileştirirdin?' }] }],
    },
    'flow:0': STEPS4('4 adımlık mülakat akışı'),
    'flow:1': PUB_HIGH,
    'flow:2': READ_HIGH,
    'flow:3': PUB_DEEP,
    'flow:4': READ_DEEP,
  },

  interactions: [
    { id: 'purpose', after: 'interview-purpose', type: 'choice', title: 'Hızlı kontrol', q: 'Sistem tasarımı mülakatında en çok ne değerlendirilir?',
      options: ['Ünlü bir ürünün birebir aynısını çizebilmek', 'Tasarım süreci: kararları savunmak, geri bildirime yapıcı tepki vermek', 'Tek doğru cevabı en hızlı bulmak', 'Kaç teknoloji adı bildiğin'], answer: 1,
      explain: 'Problem açık uçlu ve kusursuz cevap yok; nihai tasarım, sürece koyduğun emek kadar önemli değil.' },
    { id: 'silent', after: 'interviewer-signals', type: 'choice', title: 'Senaryo', q: 'Aday 30 dakika boyunca tek kelime etmeden çok güzel bir diyagram çizdi. Mülakatçı açısından en büyük sorun ne?',
      options: ['Diyagram çok renkli', 'İş birliği, iletişim ve soru sorma hakkında yeterli sinyal toplanamadı', 'Hiçbir sorun yok, sonuç mükemmel', 'Fazla hızlı bitirdi'], answer: 1,
      explain: 'Mülakatçı yeteneğini doğru ölçmek ister; sinyal yoksa değerlendirme kararsız kalır. İş birliği, baskı altında çalışma ve belirsizliği çözme de ölçülür.' },
    { id: 'flags', after: 'red-flags', type: 'buckets', title: 'Sinyal mi, kırmızı bayrak mı?', q: 'Her davranışı doğru kutuya yerleştir.', buckets: ['Olumlu sinyal', 'Kırmızı bayrak'],
      items: [{ text: 'İyi, hedefli sorular sormak', bucket: 0 }, { text: 'Belirsizliği yapıcı biçimde çözmek', bucket: 0 }, { text: 'Baskı altında mülakatçıyla birlikte çalışmak', bucket: 0 },
        { text: 'Trade-off’ları yok sayıp “saf” ama karmaşık tasarım', bucket: 1 }, { text: 'Geri bildirime rağmen fikrinde inatla direnmek', bucket: 1 }, { text: 'Tek bir yaklaşımdan başkasını düşünmemek', bucket: 1 }, { text: 'Gereksinimleri anlamadan cevaba atlamak', bucket: 1 }],
      explain: 'Over-engineering, dar görüşlülük ve inatçılık kırmızı bayraktır; aşırı karmaşıklığın maliyeti zamanla katlanarak büyür.' },
    { id: 'order4', after: 'step1-scope', type: 'order', title: 'Çerçeveyi diz', q: 'Dört adımı doğru sıraya koy.',
      items: ['Problemi anla ve kapsamı belirle (3–10 dk)', 'Üst seviye tasarım öner ve onay al (10–15 dk)', 'Derinlemesine tasarım (10–25 dk)', 'Kapanış (3–5 dk)'],
      explain: 'Her mülakat farklıdır ama bu dört adım her seferinde üzerinden geçilecek ortak zemindir.' },
    { id: 'jimmy', after: 'step1-scope', type: 'choice', title: 'Hızlı cevapçı olma', q: 'Mülakatçı “Bir sohbet uygulaması tasarla” dedi. İlk hamlen ne olmalı?',
      options: ['Hemen WebSocket sunucularını çizmeye başlamak', 'Özellikleri, kullanıcı sayısını ve beklenen büyümeyi soran netleştirici sorular sormak', 'En sevdiğin veritabanının şemasını yazmak', 'Benzer bir ürünü ezberden anlatmak'], answer: 1,
      explain: 'Gereksinimleri anlamadan cevap vermek büyük bir kırmızı bayraktır. Yavaşla, sor, varsayımları yaz.' },
    { id: 'askwhat', after: 'newsfeed-clarification', type: 'custom', title: 'Hangi soruyu şimdi sorarsın?', q: 'Her kartı “Adım 1’de sor” ya da “Şimdi değil” olarak işaretle. Doğru “sor” kartları cevabını gösterir.',
      mount(root, api) {
        const cards = [
          ['Mobil mi, web mi, ikisi mi?', true, 'İkisi de.'], ['En önemli özellikler neler?', true, 'Gönderi paylaşmak ve arkadaşların akışını görmek.'],
          ['Akış ters kronolojik mi, ağırlıklı bir sırada mı?', true, 'Basitlik için ters kronolojik.'], ['Bir kullanıcının kaç arkadaşı olabilir?', true, '5000.'],
          ['Trafik hacmi (DAU) nedir?', true, '10 milyon DAU.'], ['Akış medya içerebilir mi?', true, 'Evet, resim ve video.'],
          ['Akış sıralama algoritmasının (EdgeRank) iç detayları nasıl olmalı?', false, 'Zaman yer, ölçeklenebilirlik sinyali vermez.'], ['Post DB’nin index şeması ne olsun?', false, 'Gereksinimler netleşmeden çok alçak seviye.'],
        ];
        const state = cards.map(() => null);
        const grid = h('div', { style: { display: 'grid', gap: '8px' } });
        const rows = cards.map(([q], i) => {
          const ans = h('div', { class: 'muted', style: { fontSize: '14px' } });
          const bA = h('button', { text: 'Sor', onclick: () => set(i, true) }), bB = h('button', { text: 'Şimdi değil', onclick: () => set(i, false) });
          const row = h('div', { style: { border: '1.5px solid #1f5a60', borderRadius: '12px', padding: '8px 10px', display: 'grid', gap: '6px' } },
            h('b', { text: q }), h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, bA, bB), ans);
          grid.append(row); return { row, bA, bB, ans };
        });
        function set(i, v) { state[i] = v; const r = rows[i]; r.bA.className = v ? 'primary' : ''; r.bB.className = v === false ? 'primary' : ''; r.row.style.borderColor = '#1f5a60'; r.ans.textContent = ''; }
        root.append(grid, h('div', { class: 'navrow' }, h('button', { class: 'primary', text: 'Kontrol et', onclick: () => {
          if (state.some(s => s === null)) { api.fail('Önce tüm kartları işaretle.'); return; }
          let ok = true;
          cards.forEach(([, good, a], i) => { const r = rows[i], right = state[i] === good; ok = ok && right; r.row.style.borderColor = right ? '#5ee6a8' : '#ff5d73'; r.ans.textContent = right ? (good ? 'Cevap: ' + a : a) : ''; });
          ok ? api.solved('Altı soru, altı tasarım kısıtı: mobil+web, paylaş+akış, ters kronolojik, 5000 arkadaş, 10M DAU, medya. Ayrıntılar sonra!') : api.fail('Kırmızı kartları tekrar düşün: bu soru gereksinimi mi netleştiriyor, yoksa erken bir detay mı?');
        } })));
      } },
    { id: 'estask', after: 'step2-high-level', type: 'choice', title: 'Peçete hesabı zamanı', q: 'Taslağın hazır ve ölçeğe uyup uymadığından emin değilsin. En iyi hamle?',
      options: ['Hiç sormadan 10 dakikalık ayrıntılı hesaba girişmek', 'Sesli düşünerek peçete hesabının gerekli olup olmadığını mülakatçıya sormak', 'Ölçeği tamamen görmezden gelmek', 'Sonucu tahmin edip yazmadan geçmek'], answer: 1,
      explain: 'Peçete hesabı taslağı ölçeğe karşı sınar; ama dalmadan önce gerekli olup olmadığını mülakatçıyla konuş.' },
    { id: 'apidepth', after: 'api-schema-depth', type: 'buckets', title: 'Ne kadar derine?', q: 'Bu problemlerde API endpoint’leri ve DB şemasını üst seviye tasarımda konuşmak uygun mu?', buckets: ['Uygun', 'Fazla alçak seviye'],
      items: [{ text: 'Çok oyunculu bir poker oyununun backend’i', bucket: 0 }, { text: 'Bir arama motorunun tamamı', bucket: 1 }],
      explain: 'Büyük problemlerde API/şema çok alçak seviyededir; dar problemlerde ise gayet yerinde. Emin değilsen mülakatçıya sor.' },
    { id: 'services', after: 'newsfeed-high-level', type: 'match', title: 'Kim ne yapar?', q: 'Üst seviye news feed tasarımındaki servisleri görevleriyle eşleştir.',
      pairs: [['Post Service', 'Gönderiyi cache’e ve veritabanına yazar'], ['Fanout Service', 'Gönderiyi arkadaşların akış cache’ine yayar'], ['Notification Service', 'Arkadaşlara yeni gönderi bildirimi yollar'], ['News Feed Service', 'Akışı cache’ten okuyup kullanıcıya döner']],
      explain: 'Yazma yolu (publishing) ile okuma yolu (building) ayrı servislerle çalışır; ortak giriş DNS → LB → web sunucuları.' },
    { id: 'focus', after: 'step3-deep-dive', type: 'choice', title: 'Derinlik seçimi', q: 'Sohbet sistemi mülakatında derinleşmek için en verimli konular hangileri?',
      options: ['Kullanılacak yazı tipi ve renkler', 'Gecikmeyi azaltmak ve online/offline durumunu desteklemek', 'Şirketin logo tasarımı', 'Programlama dilinin sözdizimi'], answer: 1,
      explain: 'Kritik bileşenlere odaklan: sohbette gecikme ve çevrimiçi durum, URL kısaltıcıda hash fonksiyonu gibi.' },
    { id: 'rabbit', after: 'time-management-detail', type: 'choice', title: 'Tavşan deliği', q: 'Derinleşme aşamasında 25. dakikadasın. Mülakatçı “akış sıralaması” dedi diye EdgeRank benzeri bir algoritmayı formülleriyle anlatmaya başlamak…',
      options: ['Harika fikir, ne kadar detay o kadar iyi', 'Değerli zamanı yer ve ölçeklenebilir sistem tasarlama becerini kanıtlamaz', 'Mülakatın en önemli kısmıdır', 'Zorunludur, yoksa mülakat geçersiz'], answer: 1,
      explain: 'Her detay “bana hangi sinyali kazandırıyor?” testinden geçmeli. Zaman yönetimi kritik.' },
    { id: 'fanoutpath', after: 'newsfeed-deep-dive', type: 'custom', title: 'Fanout yolunu kur', q: 'Gönderi yayınlandı. Fanout Service’ten başlayıp adımları doğru sırayla tıkla. Sonra ikinci tur: okuma yolu.',
      mount(root, api) {
        const ROUNDS = [
          { t: 'Yayınlama: Fanout Service’ten News Feed Cache’e', path: [['Graph DB', 'arkadaş id’lerini al'], ['User Cache', 'arkadaş verilerini al (arkasında User DB)'], ['Message Queue', 'yayma işlerini kuyruğa koy'], ['Fanout Workers', 'kuyruktan işleri çek'], ['News Feed Cache', 'arkadaşların akışına yaz']] },
          { t: 'Okuma: kullanıcıdan akışa', path: [['Load Balancer', 'istek gelir'], ['Web sunucuları', 'auth + rate limiting'], ['News Feed Service', 'akışı hazırlayan servis'], ['News Feed Cache', 'gönderi id’leri'], ['User Cache + Post Cache', 'tam kullanıcı ve gönderi verisi'], ['Kullanıcı (medya CDN’den)', 'akış döner']] },
        ];
        let r = 0, k = 0;
        const title = h('b'), chain = h('ol', { class: 'kp', style: { minHeight: '2em' } }), pool = h('div', { class: 'pool' }), msg = h('div', { class: 'muted', style: { minHeight: '1.4em' } });
        function draw() {
          const R = ROUNDS[r]; title.textContent = `Tur ${r + 1}/2 · ${R.t}`; chain.innerHTML = ''; pool.innerHTML = ''; msg.textContent = '';
          const order = R.path.map((_, i) => i).sort((a, b) => ((a * 7 + 3) % 5) - ((b * 7 + 3) % 5));
          order.forEach(i => {
            const b = h('button', { class: 'token', text: R.path[i][0], onclick: () => {
              if (i === k) { b.disabled = true; b.classList.add('right'); chain.append(h('li', {}, h('b', { text: R.path[i][0] }), ' — ' + R.path[i][1])); k++;
                if (k === R.path.length) { if (r === 0) { msg.textContent = 'Yayınlama yolu tamam! Şimdi okuma yolu…'; setTimeout(() => { r = 1; k = 0; draw(); }, 900); } else api.solved('İki yol da kuruldu. Kuyruk, yayma işini web isteğinden ayırır; okuma ise önceden hazırlanmış cache’ten hızlıca toplanır.'); } }
              else { b.classList.add('wrong'); b.animate && b.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 300); setTimeout(() => b.classList.remove('wrong'), 600); msg.textContent = `Henüz değil: sıradaki adım (${k + 1}) başka bir bileşen.`; }
            } });
            pool.append(b);
          });
        }
        root.append(title, chain, pool, msg); draw();
      } },
    { id: 'wrapcards', after: 'step4-wrap-up', type: 'custom', title: 'Son birkaç dakika', q: 'Mülakatçı: “Son birkaç dakikamız var, eklemek istediğin bir şey var mı?” Güçlü kapanış cevaplarını seç (en az 4), zayıf olanları seçme.',
      mount(root, api) {
        const C = [['En olası darboğaz fanout adımı; şöyle iyileştirebiliriz…', true], ['Tasarımı kısaca bir özetleyeyim.', true], ['Bir web sunucusu ya da ağ koparsa ne olur, konuşalım.', true],
          ['Metrikleri, hata loglarını ve rollout planını anlatayım.', true], ['10M kullanıcıdan 100M’e çıksak neler değişir?', true], ['Tasarımım kusursuz, geliştirilecek bir şey yok.', false], ['Sanırım bitti, teşekkürler.', false]];
        const sel = new Set(); const wrap = h('div', { class: 'pool' });
        const bs = C.map(([t], i) => { const b = h('button', { class: 'token', text: t, 'aria-pressed': 'false', onclick: () => { sel.has(i) ? sel.delete(i) : sel.add(i); b.classList.toggle('sel', sel.has(i)); b.setAttribute('aria-pressed', String(sel.has(i))); bs.forEach(x => x.classList.remove('right', 'wrong')); } }); wrap.append(b); return b; });
        root.append(wrap, h('div', { class: 'navrow' }, h('button', { class: 'primary', text: 'Kontrol et', onclick: () => {
          const bad = [...sel].filter(i => !C[i][1]);
          bs.forEach((b, i) => { if (sel.has(i)) b.classList.add(C[i][1] ? 'right' : 'wrong'); });
          if (bad.length) api.fail(bad.includes(5) ? '“Kusursuz” demek eleştirel düşünme fırsatını çöpe atar; her zaman iyileştirilecek bir şey vardır.' : 'Mülakat, mülakatçı “bitti” diyene kadar bitmez; erken ve sık geri bildirim iste.');
          else if (sel.size < 4) api.fail('Doğru yoldasın ama en az 4 güçlü cevap seç.');
          else api.solved('Darboğaz + iyileştirme, özet, hata durumları, operasyon ve sonraki ölçek eğrisi: güçlü bir son izlenim.');
        } })));
      } },
    { id: 'dosdonts', after: 'dos-donts', type: 'buckets', title: 'DO / DON’T', q: 'Her davranışı doğru kutuya koy.', buckets: ['Yap (DO)', 'Yapma (DON’T)'],
      items: [{ text: 'Her zaman netleştirme iste', bucket: 0 }, { text: 'Ne düşündüğünü mülakatçıya anlat', bucket: 0 }, { text: 'Mümkünse birden çok yaklaşım öner', bucket: 0 },
        { text: 'Taslakta anlaşınca en kritik bileşenden başla', bucket: 0 }, { text: 'Fikirlerini mülakatçıyla tart', bucket: 0 }, { text: 'Asla pes etme', bucket: 0 },
        { text: 'Gereksinimleri netleştirmeden çözüme atla', bucket: 1 }, { text: 'Başta tek bir bileşenin detayına gömül', bucket: 1 }, { text: 'Takılınca ipucu istemekten utan', bucket: 1 },
        { text: 'Sessizce düşün', bucket: 1 }, { text: 'Tasarımı verince mülakatın bittiğini varsay', bucket: 1 }, { text: 'Tipik sorulara hazırlıksız gel', bucket: 1 }],
      explain: 'Tek doğru cevap yok: genç bir startup ile milyonlarca kullanıcılı bir şirketin çözümü farklıdır. Gereksinimi anla, sesli düşün, iş birliği yap.' },
    { id: 'budget', after: 'time-allocation', type: 'custom', title: 'Zaman ustası', q: '45 dakikayı dört adıma paylaştır. Her adım önerilen aralıkta olsun ve toplam tam 45 dakika etsin.',
      mount(root, api) {
        const R = [['Adım 1 · Kapsam', 3, 10], ['Adım 2 · Üst seviye', 10, 15], ['Adım 3 · Derinlik', 10, 25], ['Adım 4 · Kapanış', 3, 5]];
        const val = [15, 15, 10, 5];
        const box = h('div', { class: 'sliders' }), bar = h('div', { style: { display: 'flex', height: '26px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #1f5a60', margin: '8px 0' } });
        const total = h('div', { class: 'verdict' });
        const cols = ['#5aa9ff', '#3cc6b4', '#ff6b4a', '#ffd166'];
        const parts = R.map((_, i) => { const p = h('i', { style: { display: 'block', background: cols[i], transition: 'width .3s', color: '#062a2f', fontSize: '12px', fontWeight: 700, fontStyle: 'normal', textAlign: 'center', lineHeight: '26px', overflow: 'hidden' } }); bar.append(p); return p; });
        const labs = R.map(([n, lo, hi], i) => {
          const b = h('b'), s = h('input', { type: 'range', min: 0, max: 30, step: 1, value: val[i], id: `c3-t${i}`, 'aria-label': n });
          s.oninput = () => { val[i] = +s.value; draw(); };
          box.append(h('label', {}, h('span', {}, `${n} (öneri ${lo}–${hi} dk): `, b), s)); return b;
        });
        let done = false;
        function draw() {
          const sum = val.reduce((a, b) => a + b, 0);
          R.forEach(([, lo, hi], i) => { const ok = val[i] >= lo && val[i] <= hi; labs[i].textContent = val[i] + ' dk'; labs[i].style.color = ok ? '#5ee6a8' : '#ff5d73'; parts[i].style.width = (100 * val[i] / Math.max(45, sum)) + '%'; parts[i].textContent = val[i] ? val[i] : ''; });
          total.textContent = `Toplam: ${sum} / 45 dk` + (sum > 45 ? ' — süre aşıldı!' : sum < 45 ? ' — kullanılmayan süre var.' : '');
          const all = R.every(([, lo, hi], i) => val[i] >= lo && val[i] <= hi);
          if (all && sum === 45 && !done) { done = true; api.solved(`Zaman Ustası! ${val.join(' / ')} dakika. Hatırla: bu kaba bir rehber; asıl dağılım problemin kapsamına ve mülakatçıya göre değişir.`); }
        }
        root.append(box, bar, total); draw();
      } },
    { id: 'startup', after: 'trade', type: 'choice', title: 'Bağlam', q: 'Aynı “dosya paylaşım servisi” sorusu iki kez soruldu: bir kez yeni kurulan bir startup için, bir kez milyonlarca kullanıcılı bir şirket için. Doğru tutum?',
      options: ['İkisine de aynı, en karmaşık tasarımı sunmak', 'Gereksinimleri netleştirip her bağlam için ona uygun en sade tasarımı önermek', 'Startup’a tasarım gerekmediğini söylemek', 'Büyük şirkete tek sunucu önermek'], answer: 1,
      explain: 'Tek bir doğru ya da en iyi cevap yok; çözüm gereksinimlere göre değişir. Over-engineering kırmızı bayraktır.' },
  ],
};
