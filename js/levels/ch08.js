// Seviye 8: URL kısaltıcı — diyagramlar ve mini görevler. Metin içeriği data/ch08.json'dadır.
const U = (id, x, y, label, sub) => ({ id, kind: 'user', x, y, label, sub });
const GREEN = '#5ee6a8', RED = '#ff5d73', BLUE = '#5aa9ff', GOLD = '#ffd166';
const DOMAIN = 'ziplink.test';
const ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const toB62 = n => { n = BigInt(n); if (n === 0n) return '0'; let s = ''; while (n > 0n) { s = ALPHA[Number(n % 62n)] + s; n /= 62n; } return s; };
const fromB62 = s => { let n = 0n; for (const ch of s) { const v = ALPHA.indexOf(ch); if (v < 0) return null; n = n * 62n + BigInt(v); } return n; };
const fmtTR = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// ---- yeniden kullanılan diyagramlar ----
const SHORTEN = {
  title: 'Kısaltma akışı (base 62)',
  nodes: [U('u', 100, 260, 'İstemci'), { id: 'w', kind: 'server', x: 320, y: 260, label: 'Web sunucusu' }, { id: 'db', kind: 'db', x: 620, y: 110, label: 'Veritabanı', sub: 'id | shortURL | longURL' },
    { id: 'id', kind: 'hash', x: 620, y: 410, label: 'Unique ID gen.', sub: 'Bölüm 7' }, { id: 'b62', kind: 'generic', x: 880, y: 410, label: 'Base 62', sub: 'ID → kısa kod' }],
  edges: [['u', 'w', 'POST'], ['w', 'db'], ['w', 'id'], ['id', 'b62']],
  flows: [
    { name: 'Yeni uzun URL', steps: [
      { from: 'u', to: 'w', text: 'POST api/v1/data/shorten gövdesinde {longUrl} gelir.' },
      { from: 'w', to: 'db', text: 'Önce sorulur: bu longURL daha önce kısaltıldı mı? Cevap: hayır, yeni.' },
      { from: 'w', to: 'id', text: 'Unique ID generator yeni bir benzersiz ID üretir: 2009215674938.' },
      { from: 'id', to: 'b62', text: 'ID 62’lik tabana çevrilir: 2009215674938 → zn9edcu.' },
      { from: 'w', to: 'db', text: 'Yeni satır yazılır: (2009215674938, zn9edcu, longURL).' },
      { from: 'w', to: 'u', text: `İstemci kısa adresi alır: ${DOMAIN}/zn9edcu` }] },
    { name: 'Zaten kısaltılmış', color: GREEN, steps: [
      { from: 'u', to: 'w', text: 'Aynı uzun URL ikinci kez kısaltılmak isteniyor.' },
      { from: 'w', to: 'db', text: 'DB kontrolü: longURL zaten var!' },
      { from: 'db', to: 'w', text: 'Mevcut shortURL okunur; yeni ID harcanmaz, yeni satır açılmaz.' },
      { from: 'w', to: 'u', text: 'Aynı kısa kod geri döner. Aynı uzun URL için mükerrer kayıt oluşmaz.' }] }],
};
const REDIRECT = {
  title: 'Cache’li yönlendirme',
  nodes: [U('u', 100, 260, 'Kullanıcı'), { id: 'lb', kind: 'lb', x: 300, y: 260 }, { id: 'w', kind: 'server', x: 510, y: 260, label: 'Web sunucuları', sub: 'stateless' },
    { id: 'c', kind: 'cache', x: 760, y: 110, label: 'Cache', sub: '<short, long>' }, { id: 'db', kind: 'db', x: 760, y: 410, label: 'Veritabanı' }],
  edges: [['u', 'lb', 'GET'], ['lb', 'w'], ['w', 'c'], ['w', 'db']],
  flows: [
    { name: 'Cache hit', color: GREEN, steps: [
      { from: 'u', to: 'lb', text: `Kullanıcı ${DOMAIN}/zn9edcu linkine tıklar.` },
      { from: 'lb', to: 'w', text: 'Load balancer isteği web sunucularından birine verir.' },
      { from: 'w', to: 'c', text: 'Kısa kod cache’te var: longURL anında bulunur.' },
      { from: 'w', to: 'u', text: 'longURL, 301/302 redirect cevabıyla döner; tarayıcı hedefe gider.' }] },
    { name: 'Cache miss', steps: [
      { from: 'u', to: 'lb', text: 'Daha az popüler bir kısa linke tıklandı.' },
      { from: 'lb', to: 'w', text: 'İstek bir web sunucusuna düşer.' },
      { from: 'w', to: 'c', text: 'Cache’te yok (miss).' },
      { from: 'w', to: 'db', text: 'longURL veritabanından okunur ve sonraki tıklamalar için cache’e konur.' },
      { from: 'w', to: 'u', text: 'Redirect cevabı kullanıcıya gider.' }] },
    { name: 'Geçersiz kod', color: RED, steps: [
      { from: 'u', to: 'lb', text: 'Kullanıcı kısa kodu yanlış yazdı: zn9edcX.' },
      { from: 'lb', to: 'w', text: 'İstek web katmanına gelir.' },
      { from: 'w', to: 'c', text: 'Cache’te yok.' },
      { from: 'w', to: 'db', text: 'Veritabanında da yok: kısa URL büyük ihtimalle geçersiz.' },
      { from: 'w', to: 'u', text: 'Yönlendirme yerine hata (ör. 404) döner.' }] }],
};
const COLLIDE = {
  title: 'Hash + collision resolution',
  nodes: [{ id: 'in', kind: 'doc', x: 110, y: 260, label: 'longURL' }, { id: 'h', kind: 'hash', x: 320, y: 260, label: 'CRC32', sub: '8 hex karakter' },
    { id: 'cut', kind: 'generic', x: 540, y: 260, label: 'İlk 7 karakter' }, { id: 'bf', kind: 'search', x: 760, y: 110, label: 'Bloom filter' }, { id: 'db', kind: 'db', x: 760, y: 410, label: 'Veritabanı' }],
  edges: [['in', 'h'], ['h', 'cut'], ['cut', 'bf', 'var mı?'], ['cut', 'db', 'var mı?']],
  flows: [
    { name: 'Çakışma yok', color: GREEN, steps: [
      { from: 'in', to: 'h', text: 'Uzun URL hash fonksiyonuna girer.' },
      { from: 'h', to: 'cut', text: 'CRC32 = 5cb54054 (8 karakter). İlk 7’si alınır: 5cb5405.' },
      { from: 'cut', to: 'bf', text: 'Bloom filter “kesinlikle yok” der: DB’ye sormaya gerek kalmaz.' },
      { from: 'cut', to: 'db', text: 'Kod veritabanına kaydedilir. Bitti.' }] },
    { name: 'Çakışma var', color: RED, steps: [
      { from: 'in', to: 'h', text: 'Başka bir uzun URL hash’lenir.' },
      { from: 'h', to: 'cut', text: 'İlk 7 karakter, mevcut bir kodla aynı çıktı!' },
      { from: 'cut', to: 'bf', text: 'Bloom filter “belki var” der; kesin cevap için DB’ye bakılır.' },
      { from: 'cut', to: 'db', text: 'DB: bu kod başka bir URL’e ait → collision.' },
      { from: 'in', to: 'in', text: 'longURL’in sonuna önceden belirlenmiş bir string eklenir…' },
      { from: 'in', to: 'h', text: '…ve tekrar hash’lenir. Çakışma kalmayana kadar döngü sürer.' }] }],
};
const R301 = {
  title: '301 mi, 302 mi?',
  nodes: [{ id: 'b', kind: 'browser', x: 120, y: 260, label: 'Tarayıcı' }, { id: 's', kind: 'server', x: 500, y: 110, label: 'Kısaltma servisi' }, { id: 't', kind: 'cloud', x: 860, y: 260, label: 'Hedef sunucu', sub: 'longURL' }],
  edges: [['b', 's', 'kısa URL'], ['b', 't', 'longURL']],
  flows: [
    { name: '301 kalıcı', color: GREEN, steps: [
      { from: 'b', to: 's', text: 'İlk tıklama: tarayıcı kısa URL’i servise sorar.' },
      { from: 's', to: 'b', text: '301 Moved Permanently + Location: longURL. Tarayıcı bu cevabı cache’ler.' },
      { from: 'b', to: 't', text: 'Tarayıcı hedefe gider.' },
      { from: 'b', to: 'b', text: 'İkinci tıklama: tarayıcı cache’inde cevap var…' },
      { from: 'b', to: 't', text: '…servise hiç uğramadan doğrudan hedefe gider. Sunucu yükü düşer ama bu tıklamayı göremezsin.' }] },
    { name: '302 geçici', color: GOLD, steps: [
      { from: 'b', to: 's', text: 'İlk tıklama: servis 302 Found + Location: longURL döner.' },
      { from: 'b', to: 't', text: 'Tarayıcı hedefe gider.' },
      { from: 'b', to: 's', text: 'İkinci tıklama yine servise gelir (geçici yönlendirme cache’lenmez)…' },
      { from: 's', to: 's', text: '…servis tıklamayı sayar: ne zaman, nereden geldi? Analytics kolaylaşır.' },
      { from: 'b', to: 't', text: 'Sonra hedefe yönlendirilir. Bedeli: her tıklama sunucu yükü demek.' }] }],
};

export default {
  diagrams: {
    intro: {
      title: 'Kısalt ve yönlendir: iki ana yol',
      nodes: [U('u', 90, 260, 'Kullanıcılar'), { id: 'lb', kind: 'lb', x: 270, y: 260 }, { id: 'w', kind: 'server', x: 460, y: 260, label: 'Web katmanı', sub: 'stateless' },
        { id: 'id', kind: 'hash', x: 460, y: 440, label: 'ID üretici' }, { id: 'c', kind: 'cache', x: 700, y: 110, label: 'Cache' }, { id: 'db', kind: 'db', x: 700, y: 400, label: 'url tablosu' }, { id: 't', kind: 'cloud', x: 900, y: 110, label: 'Hedef site' }],
      edges: [['u', 'lb'], ['lb', 'w'], ['w', 'id'], ['w', 'c'], ['w', 'db'], { from: 'u', to: 't', dashed: true }],
      flows: [
        { name: 'Kısalt (POST)', color: BLUE, steps: [
          { from: 'u', to: 'lb', text: 'Uzun URL gönderilir: POST api/v1/data/shorten.' },
          { from: 'lb', to: 'w', text: 'İstek stateless web sunucularından birine düşer.' },
          { from: 'w', to: 'db', text: 'Bu uzun URL daha önce kısaltılmış mı? Kontrol edilir.' },
          { from: 'w', to: 'id', text: 'Yeni ise benzersiz bir ID alınır…' },
          { from: 'w', to: 'db', text: '…base 62’ye çevrilip kısa kodla (örn. 7 karakterlik zn9edcu) birlikte kaydedilir.' }] },
        { name: 'Yönlendir (GET)', steps: [
          { from: 'u', to: 'lb', text: 'Kısa linke tıklanır: GET /zn9edcu. Okumalar yazmaların ~10 katı!' },
          { from: 'lb', to: 'w', text: 'Web sunucusu kısa kodu çözmeye çalışır.' },
          { from: 'w', to: 'c', text: 'Önce cache’e bakar; popüler linkler buradadır.' },
          { from: 'w', to: 'db', text: 'Cache’te yoksa DB’den okur.' },
          { from: 'u', to: 't', text: 'Redirect cevabıyla tarayıcı asıl hedefe ışınlanır.' }] }],
    },
    'url-shortener-scope': {
      nodes: [{ id: 'l', kind: 'doc', x: 130, y: 140, label: 'Uzun URL', sub: '…/q=chatsystem&c=…' }, { id: 's', kind: 'service', x: 500, y: 260, label: 'Kısaltma servisi', sub: '100M yeni URL/gün' }, { id: 'k', kind: 'doc', x: 870, y: 140, label: 'Kısa URL', sub: `${DOMAIN}/y7keocw` }, { id: 'b', kind: 'browser', x: 870, y: 400, label: 'Tıklayan kullanıcı' }, { id: 't', kind: 'cloud', x: 130, y: 400, label: 'Orijinal sayfa' }],
      edges: [['l', 's', 'kısalt'], ['s', 'k'], ['b', 's', 'tıkla'], ['s', 't', 'yönlendir']],
      flows: [
        { name: 'İki kullanım senaryosu', steps: [
          { from: 'l', to: 's', text: 'Senaryo 1 (shortening): uzun URL verilir.' },
          { from: 's', to: 'k', text: 'Çok daha kısa bir takma ad döner. Karakterler: 0-9, a-z, A-Z.' },
          { from: 'b', to: 's', text: 'Senaryo 2 (redirecting): biri kısa linke tıklar.' },
          { from: 's', to: 't', text: 'Servis onu orijinal adrese yönlendirir. Linkler silinmez/güncellenmez.' }] }],
    },
    'url-estimation': {
      nodes: [{ id: 'w', kind: 'doc', x: 130, y: 130, label: 'Yazma', sub: '100M / gün' }, { id: 'q', kind: 'clock', x: 420, y: 130, label: '≈ 1160 QPS', sub: '÷ 24 ÷ 3600' }, { id: 'r', kind: 'monitor', x: 720, y: 130, label: '≈ 11.600 QPS', sub: 'okuma (10:1)' },
        { id: 'y', kind: 'clock', x: 270, y: 390, label: '10 yıl', sub: '×365 ×10' }, { id: 'rec', kind: 'db', x: 560, y: 390, label: '365 milyar', sub: 'kayıt' }, { id: 'tb', kind: 'storage', x: 850, y: 390, label: '≈ 365 TB', sub: 'bölümün tahmini' }],
      edges: [['w', 'q'], ['q', 'r', '× 10'], ['w', 'y'], ['y', 'rec'], ['rec', 'tb', '× 100 byte?']],
      flows: [{ name: 'Kaba hesap zinciri', steps: [
        { from: 'w', to: 'q', text: '100 milyon / 86.400 saniye ≈ 1160 yazma/saniye.' },
        { from: 'q', to: 'r', text: 'Okuma:yazma = 10:1 → ≈ 11.600 yönlendirme/saniye. Sistem okuma ağırlıklı.' },
        { from: 'w', to: 'y', text: 'Servis 10 yıl yaşayacak…' },
        { from: 'y', to: 'rec', text: '100 milyon × 365 × 10 = 365 milyar kayıt saklanmalı.' },
        { from: 'rec', to: 'tb', text: 'Ortalama URL 100 byte. Bölüm sonucu 365 TB yazar; dikkat: 365 milyar × 100 byte tek başına ≈ 36,5 TB eder. Formülü mülakatçıyla yüksek sesle netleştir.' }] }],
    },
    'url-api': {
      nodes: [{ id: 'c', kind: 'mobile', x: 120, y: 260, label: 'İstemci' }, { id: 'p', kind: 'api', x: 520, y: 120, label: 'POST', sub: 'api/v1/data/shorten' }, { id: 'g', kind: 'api', x: 520, y: 400, label: 'GET', sub: 'api/v1/shortUrl' }, { id: 'r', kind: 'doc', x: 870, y: 120, label: 'shortURL' }, { id: 'l', kind: 'cloud', x: 870, y: 400, label: 'HTTP redirect', sub: 'longURL' }],
      edges: [['c', 'p', '{longUrl}'], ['c', 'g'], ['p', 'r'], ['g', 'l']],
      flows: [
        { name: 'Kısaltma uç noktası', color: BLUE, steps: [
          { from: 'c', to: 'p', text: 'Yeni kayıt oluşturuyoruz → POST. Tek parametre: {longUrl: longURLString}.' },
          { from: 'p', to: 'r', text: 'Cevap: kısa URL.' }] },
        { name: 'Yönlendirme uç noktası', steps: [
          { from: 'c', to: 'g', text: 'Var olan bir eşlemeyi okuyoruz → GET api/v1/shortUrl.' },
          { from: 'g', to: 'l', text: 'Cevap: HTTP yönlendirmesi için longURL.' }] }],
    },
    'redirect-301-302': R301,
    'hash-table-mapping': {
      nodes: [{ id: 'l', kind: 'doc', x: 120, y: 130, label: 'longURL' }, { id: 'f', kind: 'hash', x: 420, y: 130, label: 'fx', sub: 'hash fonksiyonu' }, { id: 'v', kind: 'doc', x: 720, y: 130, label: 'hashValue', sub: '7 karakter' },
        { id: 'u', kind: 'browser', x: 120, y: 400, label: 'Tıklama' }, { id: 't', kind: 'kv', x: 520, y: 400, label: 'Hash table', sub: '<shortURL, longURL>' }, { id: 'r', kind: 'cloud', x: 860, y: 400, label: 'Redirect' }],
      edges: [['l', 'f'], ['f', 'v'], ['u', 't', 'get(short)'], ['t', 'r', 'longURL']],
      flows: [
        { name: 'Kısaltma: fx', color: BLUE, steps: [
          { from: 'l', to: 'f', text: 'Her longURL tek bir hashValue’ya gitmeli.' },
          { from: 'f', to: 'v', text: 'Ve her hashValue tekrar longURL’e geri eşlenebilmeli.' }] },
        { name: 'Yönlendirme: get', steps: [
          { from: 'u', to: 't', text: 'longURL = hashTable.get(shortURL)' },
          { from: 't', to: 'r', text: 'Değer bulununca yönlendirme yapılır. Basit ve hızlı… ama hepsi bellekte.' }] }],
    },
    'url-data-model': {
      nodes: [{ id: 'w', kind: 'server', x: 140, y: 260, label: 'Web sunucusu' }, { id: 'm', kind: 'kv', x: 520, y: 110, label: 'Bellekte hash table', sub: 'sınırlı ve pahalı' }, { id: 'db', kind: 'db', x: 520, y: 410, label: 'url tablosu', sub: 'id | shortURL | longURL' }, { id: 'c', kind: 'cache', x: 860, y: 410, label: 'Cache', sub: 'sıcak kayıtlar' }],
      edges: [{ from: 'w', to: 'm', dashed: true }, ['w', 'db'], ['db', 'c']],
      flows: [
        { name: 'Neden veritabanı?', steps: [
          { from: 'w', to: 'm', text: 'Her şeyi bellekte tutmak başlangıç için iyi; ama 365 milyar kayıt RAM’e sığmaz, pahalı.' },
          { from: 'w', to: 'db', text: 'Eşlemeler ilişkisel veritabanına taşınır: id (primary key), shortURL, longURL.' },
          { from: 'db', to: 'c', text: 'Sık okunan eşlemeler önünde bir cache’te tutulur (yönlendirme deep dive).' }] }],
    },
    'hash-value-length': {
      nodes: [{ id: 'c', kind: 'doc', x: 120, y: 260, label: '62 karakter', sub: '10 + 26 + 26' }, { id: 'n5', kind: 'generic', x: 400, y: 90, label: 'n = 5', sub: '≈ 916 milyon' },
        { id: 'n6', kind: 'generic', x: 400, y: 260, label: 'n = 6', sub: '≈ 56,8 milyar' }, { id: 'n7', kind: 'generic', x: 400, y: 430, label: 'n = 7', sub: '≈ 3,5 trilyon' }, { id: 't', kind: 'db', x: 800, y: 260, label: 'Hedef', sub: '365 milyar kayıt' }],
      edges: [['c', 'n5'], ['c', 'n6'], ['c', 'n7'], { from: 'n5', to: 't', dashed: true }, { from: 'n6', to: 't', dashed: true }, ['n7', 't', 'yeter!']],
      flows: [{ name: 'En küçük n’i bul', steps: [
        { from: 'c', to: 'n5', text: 'n karakterle 62^n farklı kod yazılabilir. n = 5 → yaklaşık 916 milyon.' },
        { from: 'n5', to: 't', text: '365 milyar kaydın yanında devede kulak.', },
        { from: 'n6', to: 't', text: 'n = 6 → 56,8 milyar: hâlâ yetmez.' },
        { from: 'n7', to: 't', text: 'n = 7 → ~3,5 trilyon ≥ 365 milyar. hashValue uzunluğu 7.' }] }],
    },
    'base62-conversion': {
      nodes: [{ id: 'n', kind: 'doc', x: 100, y: 130, label: '11157', sub: 'onluk sayı' }, { id: 'd1', kind: 'hash', x: 330, y: 130, label: '11157 ÷ 62', sub: '= 179, kalan 59' }, { id: 'd2', kind: 'hash', x: 560, y: 130, label: '179 ÷ 62', sub: '= 2, kalan 55' }, { id: 'd3', kind: 'hash', x: 790, y: 130, label: '2 ÷ 62', sub: '= 0, kalan 2' },
        { id: 'x', kind: 'generic', x: 330, y: 400, label: '59 → X' }, { id: 't', kind: 'generic', x: 560, y: 400, label: '55 → T' }, { id: 'two', kind: 'generic', x: 790, y: 400, label: '2 → 2' }, { id: 'r', kind: 'doc', x: 100, y: 400, label: '2TX', sub: 'alttan üste oku' }],
      edges: [['n', 'd1'], ['d1', 'd2'], ['d2', 'd3'], ['d1', 'x'], ['d2', 't'], ['d3', 'two'], { from: 'two', to: 'r', dashed: true }],
      flows: [{ name: '11157 → 2TX', steps: [
        { from: 'n', to: 'd1', text: 'Sayıyı 62’ye böl: 11157 = 179 × 62 + 59.' },
        { from: 'd1', to: 'x', text: 'Kalan 59. Alfabe: 0-9, a(10)…z(35), A(36)…Z(61) → 59 = X.' },
        { from: 'd1', to: 'd2', text: 'Bölümle devam: 179 = 2 × 62 + 55.' },
        { from: 'd2', to: 't', text: 'Kalan 55 → T.' },
        { from: 'd2', to: 'd3', text: '2 = 0 × 62 + 2; bölüm 0 olunca dur.' },
        { from: 'd3', to: 'two', text: 'Kalan 2 → 2.' },
        { from: 'two', to: 'r', text: 'Kalanları sondan başa oku: [2, 55, 59] → 2TX. Kısa adres: …/2TX' }] }],
    },
    'hash-collision-resolution': COLLIDE,
    'bloom-filter': {
      nodes: [{ id: 'w', kind: 'server', x: 130, y: 260, label: 'Web sunucusu', sub: 'aday kod' }, { id: 'bf', kind: 'search', x: 470, y: 260, label: 'Bloom filter', sub: 'bit dizisi' }, { id: 'db', kind: 'db', x: 830, y: 110, label: 'Veritabanı' }, { id: 'ok', kind: 'generic', x: 830, y: 410, label: 'Kaydet', sub: 'DB sorgusu yok' }],
      edges: [['w', 'bf', 'var mı?'], ['bf', 'db', 'belki'], ['bf', 'ok', 'kesin yok']],
      flows: [
        { name: '“Kesin yok”', color: GREEN, steps: [
          { from: 'w', to: 'bf', text: 'Aday kod bloom filter’a sorulur; birkaç bit kontrol edilir, çok ucuz.' },
          { from: 'bf', to: 'ok', text: 'Bitlerden biri 0: bu kod kümede kesinlikle yok. Pahalı DB sorgusu atlanır.' }] },
        { name: '“Belki var”', color: GOLD, steps: [
          { from: 'w', to: 'bf', text: 'Başka bir aday kod sorulur.' },
          { from: 'bf', to: 'db', text: 'Tüm bitler 1: belki var (yanlış pozitif olabilir). Kesin cevap için DB’ye bakılır.' },
          { from: 'db', to: 'w', text: 'DB doğrular: gerçekten varsa collision çözümüne geçilir.' }] }],
    },
    'hash-vs-base62': {
      groups: [{ label: 'Hash + collision', x: 40, y: 30, w: 440, h: 460 }, { label: 'Base 62', x: 520, y: 30, w: 440, h: 460 }],
      nodes: [{ id: 'hl', kind: 'doc', x: 150, y: 160, label: 'longURL' }, { id: 'hh', kind: 'hash', x: 360, y: 160, label: 'hash + kırp' }, { id: 'hd', kind: 'db', x: 260, y: 380, label: 'DB kontrol', sub: 'çakışma olabilir' },
        { id: 'bi', kind: 'hash', x: 630, y: 160, label: 'ID generator' }, { id: 'bb', kind: 'generic', x: 840, y: 160, label: 'Base 62' }, { id: 'bd', kind: 'db', x: 740, y: 380, label: 'DB yaz', sub: 'çakışma imkânsız' }],
      edges: [['hl', 'hh'], ['hh', 'hd'], ['bi', 'bb'], ['bb', 'bd']],
      flows: [
        { name: 'Hash yolu', color: GOLD, steps: [
          { from: 'hl', to: 'hh', text: 'ID üreticiye gerek yok; çıktı hep sabit 7 karakter ve sıradaki kod tahmin edilemez.' },
          { from: 'hh', to: 'hd', text: 'Ama kırpma çakışma doğurabilir → her seferinde DB kontrolü (pahalı).' }] },
        { name: 'Base 62 yolu', color: BLUE, steps: [
          { from: 'bi', to: 'bb', text: 'Benzersiz ID şart: ID generator’a bağımlı.' },
          { from: 'bb', to: 'bd', text: 'ID eşsiz olduğu için çakışma imkânsız; kod uzunluğu ID büyüdükçe artar. ID 1’er artıyorsa sıradaki kod tahmin edilebilir (güvenlik endişesi).' }] }],
    },
    'shortening-flow': SHORTEN,
    'unique-id-generator-link': {
      nodes: [{ id: 'w1', kind: 'server', x: 140, y: 110, label: 'Web 1' }, { id: 'w2', kind: 'server', x: 140, y: 260, label: 'Web 2' }, { id: 'w3', kind: 'server', x: 140, y: 410, label: 'Web 3' },
        { id: 'g', kind: 'hash', x: 500, y: 260, label: 'Unique ID gen.', sub: 'dağıtık, Bölüm 7' }, { id: 'db', kind: 'db', x: 850, y: 260, label: 'url tablosu', sub: 'id = PK' }],
      edges: [['w1', 'g'], ['w2', 'g'], ['w3', 'g'], ['w1', 'db'], ['w3', 'db']],
      flows: [{ name: 'Herkes eşsiz ID ister', steps: [
        { from: 'w1', to: 'g', text: 'Üç sunucu aynı anda kısaltma yapıyor; her biri yeni bir ID ister.' },
        { from: 'w3', to: 'g', text: 'ID’ler global olarak benzersiz olmalı; aksi halde iki URL aynı kısa kodu alır.' },
        { from: 'w1', to: 'db', text: 'ID primary key olur ve base 62 ile kısa koda dönüşür.' },
        { from: 'g', to: 'g', text: 'Dağıtık ortamda bunu yapmak zor: çözümler Bölüm 7’deki snowflake ve benzerleri.' }] }],
    },
    'redirect-flow-cache': REDIRECT,
    'url-wrapup': {
      nodes: [U('u', 90, 260, 'İstemciler'), { id: 'rl', kind: 'limiter', x: 270, y: 260, label: 'Rate limiter', sub: 'IP kuralı' }, { id: 'w', kind: 'server', x: 470, y: 260, label: 'Web ×N', sub: 'stateless' },
        { id: 'c', kind: 'cache', x: 700, y: 90, label: 'Cache' }, { id: 'db', kind: 'db', x: 700, y: 260, label: 'DB', sub: 'replica + shard' }, { id: 'a', kind: 'monitor', x: 700, y: 430, label: 'Analytics' }, { id: 'r', kind: 'db', x: 900, y: 260, label: 'Replica' }],
      edges: [['u', 'rl'], ['rl', 'w'], ['w', 'c'], ['w', 'db'], ['w', 'a'], ['db', 'r', 'kopya']],
      flows: [{ name: 'Zaman kalırsa konuş', steps: [
        { from: 'u', to: 'rl', text: 'Bir IP’den sel gibi kısaltma isteği geliyor: rate limiter (Bölüm 4) süzer.' },
        { from: 'rl', to: 'w', text: 'Web katmanı stateless: sunucu ekleyip çıkararak kolayca ölçeklenir.' },
        { from: 'db', to: 'r', text: 'Veritabanı replication ve sharding ile büyür.' },
        { from: 'w', to: 'a', text: 'Analytics: kaç kişi, ne zaman tıkladı? İşin verisi.' },
        { from: 'w', to: 'c', text: 'Ve her zaman: availability, consistency, reliability (Bölüm 1).' }] }],
    },
    'flow:0': SHORTEN,
    'flow:1': REDIRECT,
    'flow:2': COLLIDE,
    'flow:3': R301,
  },

  interactions: [
    { id: 'c8-scope', after: 'url-shortener-scope', type: 'buckets', title: 'Kapsamı çiz', q: 'Mülakatçının cevaplarına göre bu sistem için hangisi geçerli?', buckets: ['Gereksinim / varsayım', 'Kapsam dışı'],
      items: [{ text: 'Günde 100 milyon yeni kısa URL', bucket: 0 }, { text: 'Kısa URL olabildiğince kısa', bucket: 0 }, { text: 'Karakterler 0-9, a-z, A-Z', bucket: 0 }, { text: 'Yüksek erişilebilirlik ve hata toleransı', bucket: 0 },
        { text: 'Kısa URL’i sonradan silme/güncelleme', bucket: 1 }, { text: 'Kısa kodda tire ve alt çizgi', bucket: 1 }],
      explain: 'Silme/güncelleme basitlik için kapsam dışı; karakter seti 62 karakterle sınırlı. Bu cevaplar tasarımın geri kalanını belirliyor.' },
    { id: 'c8-est', after: 'url-estimation', type: 'custom', title: 'Kaba hesap tezgâhı', q: 'Günlük yeni URL sayısını ve okuma oranını değiştir; QPS ve 10 yıllık kayıt sayısını gör. Sonra kitabın varsayımlarına dön ve hesabı onayla.',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label>Günlük yeni URL (milyon) <b id="c8e-dv">100</b><input id="c8e-d" type="range" min="10" max="500" step="10" value="100"></label><label>Okuma:yazma oranı <b id="c8e-rv">10:1</b><input id="c8e-r" type="range" min="1" max="50" value="10"></label></div><div class="simhud" id="c8e-hud"></div><button class="primary" id="c8e-ok">Kitabın değerleriyle onayla</button>`;
        const $ = s => el.querySelector(s);
        const st = (l, v) => `<div class="stat"><small>${l}</small><b>${v}</b></div>`;
        const draw = () => { const d = +$('#c8e-d').value * 1e6, r = +$('#c8e-r').value; $('#c8e-dv').textContent = d / 1e6; $('#c8e-rv').textContent = r + ':1';
          const w = d / 86400; $('#c8e-hud').innerHTML = st('Write QPS', fmtTR(Math.round(w))) + st('Read QPS', fmtTR(Math.round(w) * r)) + st('10 yıllık kayıt', fmtTR(d * 3650 / 1e9) + ' milyar'); };
        $('#c8e-d').oninput = draw; $('#c8e-r').oninput = draw; draw();
        $('#c8e-ok').onclick = () => { if (+$('#c8e-d').value === 100 && +$('#c8e-r').value === 10) api.solved('100M/gün → ≈1160 yazma QPS, 10:1 → ≈11.600 okuma QPS, 10 yılda 365 milyar kayıt. Okuma ağırlıklı → cache şart.'); else api.fail('Kitabın varsayımı: günde 100 milyon URL ve 10:1 okuma oranı. Kaydırıcıları bu değerlere getir.'); };
      } },
    { id: 'c8-api', after: 'url-api', type: 'match', title: 'Uç noktaları eşleştir', q: 'Her API parçasını doğru açıklamayla eşleştir.',
      pairs: [['POST api/v1/data/shorten', 'Yeni kısa URL oluşturur'], ['{longUrl: longURLString}', 'Kısaltma isteğinin tek parametresi'], ['GET api/v1/shortUrl', 'HTTP yönlendirmesi için longURL döner']],
      explain: 'Yazma işi POST, okuma işi GET: REST fiilleri işin anlamına uyuyor. Tüm tasarım bu iki akış etrafında dönüyor.' },
    { id: 'c8-301', after: 'redirect-301-302', type: 'custom', title: '301 / 302 anahtarı', q: 'Aynı tarayıcıdan aynı kısa linke 10 kez tıkla. Sonra iki senaryo kartında doğru kodu seç.',
      mount(el, api) {
        el.innerHTML = `<div class="simctl"><button id="c8r-301" class="primary">301</button><button id="c8r-302">302</button><button id="c8r-go" class="ghost">10 tıklama gönder</button></div><div class="simhud" id="c8r-hud"></div><p class="muted" id="c8r-note"></p>
        <div id="c8r-cards" hidden><p><b>Kart 1:</b> “Sunucu maliyetini düşürmek istiyoruz.”</p><div class="simctl"><button data-a="1" data-v="301">301</button><button data-a="1" data-v="302">302</button></div>
        <p><b>Kart 2:</b> “Pazarlama, hangi kaynaktan kaç tıklama geldiğini görmek istiyor.”</p><div class="simctl"><button data-a="2" data-v="301">301</button><button data-a="2" data-v="302">302</button></div></div>`;
        const $ = s => el.querySelector(s); let mode = 301; const tried = new Set(); const ans = {};
        const st = (l, v) => `<div class="stat"><small>${l}</small><b>${v}</b></div>`;
        const hud = (srv, an, cached) => { $('#c8r-hud').innerHTML = st('Servise gelen', srv) + st('Analytics sayacı', an) + st('Tarayıcı cache', cached ? 'var' : 'yok'); };
        const setMode = m => { mode = m; $('#c8r-301').className = m === 301 ? 'primary' : ''; $('#c8r-302').className = m === 302 ? 'primary' : ''; hud(0, 0, false); $('#c8r-note').textContent = ''; };
        $('#c8r-301').onclick = () => setMode(301); $('#c8r-302').onclick = () => setMode(302); hud(0, 0, false);
        $('#c8r-go').onclick = () => {
          let srv = 0, cached = false; for (let i = 0; i < 10; i++) { if (mode === 301 && cached) continue; srv++; if (mode === 301) cached = true; }
          hud(srv, srv, cached); tried.add(mode);
          $('#c8r-note').textContent = mode === 301 ? 'Yalnızca ilk tıklama servise ulaştı; tarayıcı cevabı cache’ledi ve kalan 9 tıklama doğrudan hedefe gitti.' : 'Her tıklama servisten geçti: 10 kez yük, ama 10 tıklamanın hepsi sayıldı.';
          if (tried.size === 2) $('#c8r-cards').hidden = false; else $('#c8r-note').textContent += ' Şimdi diğer kodu dene.';
        };
        el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
          const a = b.dataset.a, v = b.dataset.v, ok = (a === '1' && v === '301') || (a === '2' && v === '302');
          el.querySelectorAll(`[data-a="${a}"]`).forEach(x => x.className = ''); b.className = ok ? 'primary' : 'danger'; ans[a] = ok;
          if (!ok) api.fail(a === '1' ? '302’de her tıklama servise gelir; yükü azaltan kalıcı yönlendirmedir.' : '301’de tarayıcı cevabı cache’lediği için tekrar tıklamaları göremezsin.');
          if (ans[1] && ans[2]) api.solved('Yük öncelikse 301 (yalnızca ilk istek gelir), analytics öncelikse 302 (her tıklama görünür).');
        });
      } },
    { id: 'c8-fx', after: 'hash-table-mapping', type: 'choice', title: 'Hızlı kontrol', q: 'Kısaltma fonksiyonu fx için iki şarttan biri hangisidir?',
      options: ['Her hashValue rastgele bir longURL’e gidebilmeli', 'Her hashValue tekrar ilgili longURL’e geri eşlenebilmeli', 'Aynı longURL her seferinde farklı kod almalı', 'hashValue en az 10 karakter olmalı'], answer: 1,
      explain: 'Şartlar: her longURL tek bir hashValue’ya gitmeli ve her hashValue kendi longURL’ine geri eşlenebilmeli. Yönlendirme bu geri eşlemeye dayanır.' },
    { id: 'c8-mem', after: 'url-data-model', type: 'choice', title: 'Senaryo', q: 'Neden tüm <shortURL, longURL> eşlemelerini sadece bellekteki bir hash table’da tutmuyoruz?',
      options: ['Hash table’lar okuma için yavaştır', 'Bellek sınırlı ve pahalı; 365 milyar kayıt için gerçekçi değil', 'Hash table’da anahtar tekrar edebilir', 'REST API hash table ile çalışmaz'], answer: 1,
      explain: 'Hash table iyi bir başlangıç fikri, ama gerçek ölçekte eşlemeler ilişkisel veritabanına (id, shortURL, longURL) taşınır; hız için önüne cache konur.' },
    { id: 'c8-len', after: 'hash-value-length', type: 'custom', title: 'Kaç karakter yeter?', q: 'Kaydırıcıyla n’i seç: 62^n, 10 yılda gereken 365 milyar kaydı karşılamalı. Karşılayan EN KÜÇÜK n’i kilitle.',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label>Karakter sayısı n <b id="c8l-nv">4</b><input id="c8l-n" type="range" min="1" max="8" value="4"></label></div>
        <div style="background:#00000030;border-radius:10px;padding:10px;margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:14px"><span id="c8l-cap"></span><span class="muted">hedef: 365.000.000.000</span></div>
        <div style="position:relative;height:18px;background:#ffffff12;border-radius:9px;margin-top:6px;overflow:hidden"><i id="c8l-bar" style="position:absolute;inset:0 auto 0 0;background:var(--teal);border-radius:9px;transition:width .3s"></i><i style="position:absolute;top:0;bottom:0;width:3px;background:var(--gold);left:75%"></i></div></div>
        <button class="primary" id="c8l-ok">Bu n’i kilitle</button>`;
        const $ = s => el.querySelector(s); const T = 365e9;
        const draw = () => { const n = +$('#c8l-n').value, v = 62n ** BigInt(n); $('#c8l-nv').textContent = n; $('#c8l-cap').textContent = `62^${n} = ${fmtTR(v)}`;
          const lg = Math.log10(Number(v)), w = Math.min(100, lg / Math.log10(T) * 75); $('#c8l-bar').style.width = w + '%'; $('#c8l-bar').style.background = Number(v) >= T ? 'var(--good)' : 'var(--teal)'; };
        $('#c8l-n').oninput = draw; draw();
        $('#c8l-ok').onclick = () => { const n = +$('#c8l-n').value;
          if (n === 7) api.solved('62^7 ≈ 3,5 trilyon ≥ 365 milyar. 62^6 = 56,8 milyar yetmezdi. hashValue uzunluğu = 7.');
          else if (n < 7) api.fail(`Yetersiz: 62^${n} = ${fmtTR(62n ** BigInt(n))} < 365 milyar.`);
          else api.fail('Yeterli ama en kısa değil: daha küçük bir n de 365 milyarı karşılıyor. Kısa URL olabildiğince kısa olmalı!'); };
      } },
    { id: 'c8-crc', after: 'hash-collision-resolution', type: 'custom', title: 'Hash laboratuvarı', q: 'Bir URL yaz ve gerçek CRC32 çıktısını gör. Sonra küçültülmüş bir kod evreninde (ilk 2 hex = 256 kod) çakışma yakala ve collision resolution döngüsünü çalıştır.',
      mount(el, api) {
        const T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
        const crc = s => { let c = 0xFFFFFFFF; for (const b of new TextEncoder().encode(s)) c = T[(c ^ b) & 255] ^ (c >>> 8); return ((c ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0'); };
        el.innerHTML = `<label class="sliders" style="display:block">Uzun URL <input id="c8h-u" style="width:100%" value="https://en.wikipedia.org/wiki/Systems_design"></label>
        <div class="verdict" id="c8h-out" style="font-family:var(--mono);overflow-wrap:anywhere"></div>
        <div class="simctl"><button class="primary" id="c8h-add">Mini evrene kaydet</button><button class="ghost" id="c8h-rnd">Rastgele 20 URL ekle</button></div><div class="log" id="c8h-log"></div>`;
        const $ = s => el.querySelector(s); const store = new Map(); let collisions = 0; const lines = [];
        const say = m => { lines.push(m); $('#c8h-log').textContent = lines.slice(-10).join('\n'); $('#c8h-log').scrollTop = 1e9; };
        const show = () => { const h = crc($('#c8h-u').value); $('#c8h-out').textContent = `CRC32 = ${h} (8 karakter, 7’den uzun) → ilk 7: ${h.slice(0, 7)} · mini evrende ilk 2: ${h.slice(0, 2)}`; };
        const add = url => { let cand = url, tries = 0;
          while (tries < 50) { const code = crc(cand).slice(0, 2); const owner = store.get(code);
            if (owner === url) { say(`${code}: bu URL zaten kayıtlı, aynı kod döner.`); return; }
            if (owner == null) { store.set(code, url); say(`${code} ← ${url.slice(0, 40)}${tries ? `  (${tries} ek string sonrası)` : ''}`); return; }
            collisions++; tries++; say(`ÇAKIŞMA: ${code} zaten başka URL’de → “${url.slice(-12)}” sonuna “#” ekle, tekrar hash’le`); cand += '#'; } };
        $('#c8h-u').oninput = show; show();
        $('#c8h-add').onclick = () => { add($('#c8h-u').value.trim() || 'bos'); check(); };
        let k = 0; $('#c8h-rnd').onclick = () => { for (let i = 0; i < 20; i++) add(`https://ornek.test/urun?id=${++k * 7919 % 100000}&ref=kampanya${k}`); check(); };
        const check = () => { if (collisions > 0) api.solved(`${store.size} kayıt, ${collisions} çakışma; hepsi “önceden belirlenmiş string ekle + tekrar hash’le” ile çözüldü. Bedeli: her denemede bir DB kontrolü.`); };
      } },
    { id: 'c8-bloom', after: 'bloom-filter', type: 'choice', title: 'Senaryo', q: 'Aday kod için bloom filter “kesinlikle yok” cevabı verdi. Ne yaparsın?',
      options: ['Yine de DB’ye sorup emin olurum', 'DB sorgusunu atlar, kodu kaydederim', 'Kodu çöpe atıp yeniden hash’lerim', 'Base 62’ye geçerim'], answer: 1,
      explain: '“Yok” cevabı kesindir; pahalı DB kontrolü atlanır. Sadece “belki var” cevabında (yanlış pozitif olabilir) DB ile doğrulama gerekir.' },
    { id: 'c8-b62', after: 'base62-conversion', type: 'custom', title: 'Base 62 dönüştürücü', q: 'Sayıyı adım adım 62’ye böl, kalanları karaktere çevir, alttan üste oku. Sonra 2009215674938’in kısa kodunu tahmin et.',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label>Onluk sayı <input id="c8b-n" inputmode="numeric" value="11157"></label><label>Ters yön: kısa kod → sayı <input id="c8b-s" value="2TX"></label></div>
        <div class="log" id="c8b-steps" style="max-height:220px"></div><div class="verdict" id="c8b-rev"></div>
        <p style="margin-top:10px"><b>Tahmin:</b> 2009215674938 → ?</p><div class="simctl"><input id="c8b-g" placeholder="7 karakter" maxlength="12" style="max-width:160px"><button class="primary" id="c8b-ok">Kontrol et</button></div>`;
        const $ = s => el.querySelector(s);
        const steps = () => { let v; try { v = BigInt(($('#c8b-n').value || '0').replace(/\D/g, '') || '0'); } catch { v = 0n; }
          const L = []; let n = v; if (n === 0n) L.push('0 → "0"');
          while (n > 0n) { const q = n / 62n, r = n % 62n; L.push(`${n} ÷ 62 = ${q}  kalan ${r} → '${ALPHA[Number(r)]}'`); n = q; }
          L.push(`Kalanları alttan üste oku: ${toB62(v)}`); $('#c8b-steps').textContent = L.join('\n'); };
        const rev = () => { const s = $('#c8b-s').value.trim(); const n = s ? fromB62(s) : null; $('#c8b-rev').textContent = n == null ? 'Geçersiz karakter: yalnızca 0-9, a-z, A-Z.' : `${s} = ${[...s].map((c, i) => `${ALPHA.indexOf(c)}×62^${s.length - 1 - i}`).join(' + ')} = ${n}`; };
        $('#c8b-n').oninput = steps; $('#c8b-s').oninput = rev; steps(); rev();
        $('#c8b-ok').onclick = () => { const g = $('#c8b-g').value.trim();
          if (g === 'zn9edcu') api.solved('2009215674938 → zn9edcu. Alfabe sırası: 0-9 (0..9), a-z (10..35), A-Z (36..61).');
          else if (g.toLowerCase() === 'zn9edcu') api.fail('Neredeyse! Büyük/küçük harf önemli: a=10 … z=35, A=36 … Z=61.');
          else api.fail('Yukarıdaki dönüştürücüye 2009215674938 yazıp adımları izle.'); };
      } },
    { id: 'c8-vs', after: 'hash-vs-base62', type: 'buckets', title: 'Kovalara ayır', q: 'Her özelliği ait olduğu yaklaşıma koy.', buckets: ['Hash + collision resolution', 'Base 62 conversion'],
      items: [{ text: 'Sabit kısa URL uzunluğu', bucket: 0 }, { text: 'Uzunluk ID ile birlikte artar', bucket: 1 }, { text: 'Unique ID generator gerekmez', bucket: 0 }, { text: 'Unique ID generator’a bağımlı', bucket: 1 },
        { text: 'Collision mümkün, çözülmeli', bucket: 0 }, { text: 'Collision imkânsız', bucket: 1 }, { text: 'Sıradaki kısa URL tahmin edilemez', bucket: 0 }, { text: 'Sıradaki kısa URL tahmin edilebilir (güvenlik endişesi)', bucket: 1 }],
      explain: 'Bölümün tasarımı base 62’yi seçer: çakışmasız ve basit; bedeli ID üreticiye bağımlılık ve tahmin edilebilirlik.' },
    { id: 'c8-sflow', after: 'shortening-flow', type: 'order', title: 'Kısaltma akışını sırala', q: 'Base 62 ile kısaltmanın adımlarını doğru sıraya diz.',
      items: ['longURL girdi olarak gelir', 'longURL veritabanında var mı kontrol edilir', 'Varsa mevcut shortURL döndürülür', 'Yoksa unique ID generator yeni ID üretir', 'ID base 62 ile shortURL’e çevrilir', 'id, shortURL, longURL yeni satır olarak yazılır'],
      explain: 'Önce “zaten var mı?” kontrolü mükerrer kaydı önler; yeni URL’ler için ID → base 62 → DB.' },
    { id: 'c8-idgen', after: 'unique-id-generator-link', type: 'choice', title: 'Senaryo', q: 'İki web sunucusu aynı anda aynı ID’yi alırsa base 62 tasarımında ne olur?',
      options: ['Hiçbir şey; base 62 bunu düzeltir', 'İki farklı uzun URL aynı kısa koda sahip olur', 'Kısa kod daha uzun olur', 'Sadece cache bozulur'], answer: 1,
      explain: 'Base 62 deterministik bir dönüşüm: aynı ID → aynı kod. Bu yüzden ID’lerin global benzersizliği şart; çözüm Bölüm 7’deki dağıtık ID üretici.' },
    { id: 'c8-rflow', after: 'redirect-flow-cache', type: 'order', title: 'Yönlendirme akışını sırala', q: 'Bir kısa link tıklamasının yolculuğunu sırala.',
      items: ['Kullanıcı kısa linke tıklar', 'Load balancer isteği bir web sunucusuna iletir', 'shortURL cache’teyse longURL hemen döner', 'Cache’te yoksa DB’den okunur (DB’de de yoksa geçersiz kod)', 'longURL kullanıcıya döndürülür'],
      explain: 'Okumalar yazmaların 10 katı; cache bu yolun kahramanı.' },
    { id: 'c8-wrap', after: 'url-wrapup', type: 'match', title: 'Ek konuşma başlıkları', q: 'Her sorunu wrap-up’taki doğru cevapla eşleştir.',
      pairs: [['Tek IP’den binlerce kısaltma isteği', 'Rate limiter (IP veya başka kurallarla süz)'], ['Web sunucuları yetmiyor', 'Stateless web katmanına sunucu ekle'], ['Veritabanı büyüdü, yük arttı', 'Replication ve sharding'], ['“Kim, ne zaman tıkladı?”', 'Analytics entegrasyonu']],
      explain: 'Bunlar mülakatın sonunda zaman kalırsa açılacak başlıklar; hepsi önceki bölümlerdeki yapı taşlarına dayanıyor.' },
    { id: 'c8-trade', after: 'trade', type: 'choice', title: 'Mimar kararı', q: 'Ürün ekibi hem düşük sunucu maliyeti hem de her kampanya linki için tıklama raporu istiyor. Hangi redirect kodu neyi feda ettirir?',
      options: ['301 seçersek tıklama raporu eksik kalır; 302 seçersek sunucu yükü artar', '301 ve 302 arasında hiçbir fark yoktur', '302 hem yükü azaltır hem tıklamaları sayar', '301 her tıklamayı servise getirir'], answer: 0,
      explain: 'Bedava öğle yemeği yok: 301’de tarayıcı cevabı cache’ler (yük düşer, tıklama görünmez), 302’de her tıklama servise gelir (analytics kolay, yük yüksek).' },
  ],
};
