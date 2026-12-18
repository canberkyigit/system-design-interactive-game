// Seviye 7: Dağıtık benzersiz ID üretici — diyagramlar ve mini görevler. Metin içeriği data/ch07.json'dadır.
const GREEN = '#5ee6a8', RED = '#ff5d73', BLUE = '#5aa9ff', GOLD = '#ffd166', VIOLET = '#b48cff';
const EPOCH = 1288834974657n;
const fmtTR = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const utc = ms => { const d = new Date(Number(ms)); return isNaN(d) ? '—' : d.toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC'); };
// bit şeridi (64 hücre) çizimi: alanlar sign/ts/dc/m/seq
const FIELDS = [['sign', 1, '#a9c4bf'], ['timestamp', 41, GREEN], ['datacenter', 5, VIOLET], ['machine', 5, GOLD], ['sequence', 12, BLUE]];
function strip(bits, colors) {
  return `<div style="display:grid;grid-template-columns:repeat(64,1fr);gap:1px;margin:8px 0">${bits.split('').map((b, i) => `<i title="bit ${63 - i}" style="height:22px;background:${colors[i]};opacity:${b === '1' ? 1 : .32};border-radius:2px"></i>`).join('')}</div>`;
}
const fieldColors = () => FIELDS.flatMap(([, n, c]) => Array(n).fill(c));

// ---- yeniden kullanılan diyagramlar ----
const SNOW_GEN = {
  title: 'Snowflake ID üretimi (tek makine)',
  nodes: [{ id: 'cfg', kind: 'doc', x: 120, y: 110, label: 'Startup ayarı', sub: 'DC=10, makine=12' }, { id: 'clk', kind: 'clock', x: 120, y: 410, label: 'Saat', sub: 'şimdiki ms' },
    { id: 'm', kind: 'server', x: 440, y: 260, label: 'ID üretici', sub: 'makine (10, 12)' }, { id: 'seq', kind: 'generic', x: 440, y: 450, label: 'Sequence', sub: '0…4095' },
    { id: 'id', kind: 'hash', x: 760, y: 260, label: '64-bit ID', sub: '0|ts|dc|m|seq' }, { id: 'c', kind: 'service', x: 900, y: 450, label: 'İstemci' }],
  edges: [['cfg', 'm', 'sabit'], ['clk', 'm'], ['m', 'seq'], ['m', 'id', 'birleştir'], ['id', 'c']],
  flows: [{ name: 'Bir ID’nin doğuşu', steps: [
    { from: 'cfg', to: 'm', text: 'Makine ayağa kalkarken datacenter ID (5 bit) ve machine ID (5 bit) atanır; sonra sabit kalır.' },
    { from: 'clk', to: 'm', text: 'ID isteği gelir; üretici şimdiki zamanı milisaniye olarak okur.' },
    { from: 'm', to: 'm', text: 'Timestamp = şimdiki ms − epoch (1288834974657).' },
    { from: 'm', to: 'seq', text: 'Aynı ms’de daha önce ID verdiyse sequence +1; yeni bir ms ise sequence 0’a döner.' },
    { from: 'm', to: 'id', text: 'Bitler yan yana dizilir: 0 | 41 bit zaman | 5 bit DC | 5 bit makine | 12 bit sıra.' },
    { from: 'id', to: 'c', text: 'Ortaya çıkan 64-bit sayısal ID döner. Kimseye danışılmadı!' }] }],
};
const DECODE = {
  title: 'ID’den UTC zamanına',
  nodes: [{ id: 'id', kind: 'hash', x: 110, y: 130, label: '64-bit ID', sub: 'ikili gösterim' }, { id: 'ts', kind: 'generic', x: 380, y: 130, label: '41 bit ayır', sub: 'sign’dan sonrası' },
    { id: 'dec', kind: 'doc', x: 660, y: 130, label: '297616116568', sub: 'ondalık' }, { id: 'ep', kind: 'clock', x: 660, y: 400, label: '+ epoch', sub: '1288834974657' }, { id: 'u', kind: 'clock', x: 300, y: 400, label: 'UTC', sub: '09.04.2020 16:51:31' }],
  edges: [['id', 'ts'], ['ts', 'dec'], ['dec', 'ep'], ['ep', 'u']],
  flows: [{ name: 'Çözümleme', steps: [
    { from: 'id', to: 'ts', text: 'İkili ID’de sign bitinden sonraki 41 bit timestamp’tir; onu ayırırız.' },
    { from: 'ts', to: 'dec', text: 'Bu 41 bit ondalığa çevrilir: 297616116568 ms.' },
    { from: 'dec', to: 'ep', text: 'Epoch eklenir: 297616116568 + 1288834974657 = 1586451091225.' },
    { from: 'ep', to: 'u', text: 'Bu milisaniye değeri UTC’ye çevrilir: 9 Nisan 2020, 16:51:31. Ters yön de aynı yöntemle yapılır.' }] }],
};
const MULTI = {
  title: 'Multi-master replication (k = 2)',
  nodes: [{ id: 'w1', kind: 'server', x: 130, y: 130, label: 'Web 1' }, { id: 'w2', kind: 'server', x: 130, y: 390, label: 'Web 2' },
    { id: 'a', kind: 'db', x: 560, y: 130, label: 'MySQL A', sub: '1, 3, 5, 7…' }, { id: 'b', kind: 'db', x: 560, y: 390, label: 'MySQL B', sub: '2, 4, 6, 8…' }, { id: 'c', kind: 'db', x: 880, y: 260, label: 'Yeni sunucu?', sub: 'k = 3 olursa…' }],
  edges: [['w1', 'a'], ['w1', 'b'], ['w2', 'a'], ['w2', 'b'], { from: 'a', to: 'c', dashed: true }, { from: 'b', to: 'c', dashed: true }],
  flows: [
    { name: 'k adımlı sayaç', steps: [
      { from: 'a', to: 'a', text: 'k = 2 sunucu var. A 1’den başlar ve hep 2 ekler: 1, 3, 5…' },
      { from: 'b', to: 'b', text: 'B 2’den başlar: 2, 4, 6… İki sunucu asla aynı sayıyı üretmez.' },
      { from: 'w1', to: 'a', text: 'Web sunucuları ID’yi bu veritabanlarından alır; ID üretimi DB sayısıyla ölçeklenir.' },
      { from: 'w2', to: 'b', text: 'Web 2, B’den ID alır.' }] },
    { name: 'Zaman sırası bozulur', color: RED, steps: [
      { from: 'w2', to: 'b', text: '10:00:05 — B çok meşgul, şimdiden 4’e ulaştı ve 4’ü verdi.' },
      { from: 'w1', to: 'a', text: '10:00:07 — A sakin; daha sonra üretmesine rağmen 3’ü verdi.' },
      { from: 'a', to: 'a', text: 'Sonra üretilen ID daha küçük: sunucular arası ID’ler zamanla artmıyor.' },
      { from: 'a', to: 'c', text: 'Üçüncü sunucu eklenirse k değişir; tüm diziler yeniden ayarlanmalı. Çoklu veri merkezinde daha da zor.' }] }],
};
const INTERVIEW = {
  title: 'Mülakat akışı',
  nodes: [{ id: 's1', kind: 'doc', x: 120, y: 130, label: 'Step 1', sub: 'netleştir' }, { id: 's2', kind: 'search', x: 400, y: 130, label: 'Step 2', sub: '4 seçenek' }, { id: 's3', kind: 'hash', x: 680, y: 130, label: 'Step 3', sub: 'snowflake deep dive' }, { id: 's4', kind: 'clock', x: 680, y: 400, label: 'Step 4', sub: 'wrap-up' }],
  edges: [['s1', 's2'], ['s2', 's3'], ['s3', 's4']],
  flows: [{ name: 'Adım adım', steps: [
    { from: 's1', to: 's1', text: 'Sor: eşsiz mi, sıralı mı, 1’er mi artar, yalnız sayı mı, kaç bit, saniyede kaç ID?' },
    { from: 's1', to: 's2', text: 'Seçenekleri artı/eksileriyle sun: multi-master, UUID, ticket server, snowflake.' },
    { from: 's2', to: 's3', text: 'Snowflake’i seç ve derine in: bit düzeni, sabit/dinamik alanlar, timestamp ve sequence.' },
    { from: 's3', to: 's4', text: 'Kapanış: saat senkronizasyonu (NTP), bölüm uzunluğu ayarı, yüksek erişilebilirlik.' }] }],
};

export default {
  diagrams: {
    intro: {
      title: 'Kar tanesi fabrikası',
      groups: [{ label: 'Veri merkezi 1', x: 300, y: 30, w: 330, h: 210 }, { label: 'Veri merkezi 2', x: 300, y: 280, w: 330, h: 210 }],
      nodes: [{ id: 'u', kind: 'mobile', x: 110, y: 260, label: 'Mesaj/gönderi', sub: 'binlerce/sn' }, { id: 'a1', kind: 'server', x: 390, y: 145, label: 'M 0', sub: 'DC 1' }, { id: 'a2', kind: 'server', x: 545, y: 145, label: 'M 1', sub: 'DC 1' },
        { id: 'b1', kind: 'server', x: 390, y: 395, label: 'M 0', sub: 'DC 2' }, { id: 'b2', kind: 'server', x: 545, y: 395, label: 'M 1', sub: 'DC 2' }, { id: 'db', kind: 'db', x: 860, y: 260, label: 'Kayıtlar', sub: 'ID ile sıralı' }],
      edges: [['u', 'a1'], ['u', 'b2'], ['a1', 'db'], ['a2', 'db'], ['b1', 'db'], ['b2', 'db']],
      flows: [{ name: 'Koordinasyonsuz üretim', steps: [
        { from: 'u', to: 'a1', text: 'Yeni bir mesaj doğdu; kimlik lazım. İstek DC 1’deki makine 0’a gider.' },
        { from: 'a1', to: 'db', text: 'Makine kimseye sormadan ID üretir: zaman + DC + makine + sıra.' },
        { from: 'u', to: 'b2', text: 'Aynı milisaniyede başka bir istek DC 2 / makine 1’e düşer.' },
        { from: 'b2', to: 'db', text: 'DC ve makine numaraları farklı olduğu için iki ID asla çakışmaz.' },
        { from: 'db', to: 'db', text: 'Timestamp en önde: akşam üretilen ID sabahkinden büyük. Hedef: 64-bit, sayısal, 10.000+ ID/sn.' }] }],
    },
    'unique-id-problem': {
      nodes: [{ id: 'w1', kind: 'server', x: 140, y: 110, label: 'Web 1' }, { id: 'w2', kind: 'server', x: 140, y: 260, label: 'Web 2' }, { id: 'w3', kind: 'server', x: 140, y: 410, label: 'Web 3' },
        { id: 'db', kind: 'db', x: 520, y: 260, label: 'Tek DB', sub: 'auto_increment' }, { id: 'dc', kind: 'dc', x: 860, y: 260, label: 'Uzak veri merkezi' }],
      edges: [['w1', 'db'], ['w2', 'db'], ['w3', 'db'], { from: 'dc', to: 'db', dashed: true, label: 'yüksek gecikme' }],
      flows: [{ name: 'auto_increment neden yetmez?', color: RED, steps: [
        { from: 'w1', to: 'db', text: 'Tek veritabanında her yeni satır bir sonraki sayıyı alır: 1, 2, 3… Basit.' },
        { from: 'w2', to: 'db', text: 'Ama herkes aynı sayaca sıra bekler; trafik büyüdükçe tek sunucu yetmez.' },
        { from: 'dc', to: 'db', text: 'Başka kıtadaki veri merkezi her ID için okyanus aşırı istek atmak zorunda.' },
        { from: 'db', to: 'db', text: 'Soru: birçok makine, birbirine danışmadan ve düşük gecikmeyle nasıl çakışmasız ID üretir?' }] }],
    },
    'id-requirements': INTERVIEW,
    'multi-master-replication': MULTI,
    uuid: {
      nodes: [{ id: 'w1', kind: 'server', x: 150, y: 120, label: 'Web 1' }, { id: 'w2', kind: 'server', x: 150, y: 400, label: 'Web 2' }, { id: 'g1', kind: 'hash', x: 480, y: 120, label: 'UUID gen.', sub: 'yerel' }, { id: 'g2', kind: 'hash', x: 480, y: 400, label: 'UUID gen.', sub: 'yerel' },
        { id: 'o', kind: 'doc', x: 830, y: 260, label: '128-bit ID', sub: '09c93e62-50b4-…' }],
      edges: [['w1', 'g1'], ['w2', 'g2'], ['g1', 'o'], ['g2', 'o']],
      flows: [{ name: 'Herkes kendi ID’sini üretir', steps: [
        { from: 'w1', to: 'g1', text: 'Her web sunucusunun içinde kendi ID üreticisi var.' },
        { from: 'w2', to: 'g2', text: 'Koordinasyon yok, senkronizasyon derdi yok; sunucu ekledikçe üretici de çoğalır.' },
        { from: 'g1', to: 'o', text: 'Çıktı 128 bit ve hex harfler içerir: 64-bit ve “sadece sayı” şartlarına uymaz.' },
        { from: 'g2', to: 'o', text: 'Ayrıca rastgele olduğu için zamanla artmaz. Çakışma olasılığı ise yok denecek kadar az.' }] }],
    },
    'ticket-server': {
      nodes: [{ id: 'w1', kind: 'server', x: 150, y: 110, label: 'Web 1' }, { id: 'w2', kind: 'server', x: 150, y: 260, label: 'Web 2' }, { id: 'w3', kind: 'server', x: 150, y: 410, label: 'Web 3' },
        { id: 't', kind: 'db', x: 560, y: 260, label: 'Ticket server', sub: 'tek auto_increment' }, { id: 't2', kind: 'db', x: 860, y: 260, label: 'İkinci ticket?', sub: 'senkron derdi' }],
      edges: [['w1', 't'], ['w2', 't'], ['w3', 't'], { from: 't', to: 't2', dashed: true }],
      flows: [
        { name: 'Normal', color: GREEN, steps: [
          { from: 'w1', to: 't', text: 'Herkes bileti tek merkezden alır: 1001.' },
          { from: 'w2', to: 't', text: 'Sonraki: 1002. Sayısal, sıralı, kurması kolay.' },
          { from: 'w3', to: 't', text: 'Küçük–orta ölçekli uygulamalar için gayet yeterli.' }] },
        { name: 'Ticket server çöktü', color: RED, steps: [
          { from: 't', to: 't', text: 'Tek ticket server düştü: single point of failure!' },
          { from: 'w1', to: 't', text: 'Web 1 ID alamıyor → yeni kayıt oluşturulamıyor.' },
          { from: 'w2', to: 't', text: 'Bütün bağımlı sistemler aynı anda durur.' },
          { from: 't', to: 't2', text: 'İkinci bir ticket server eklenebilir ama bu sefer ikisini senkron tutmak zorlaşır.' }] }],
    },
    'snowflake-layout': {
      nodes: [{ id: 's', kind: 'generic', x: 100, y: 110, label: 'Sign', sub: '1 bit' }, { id: 't', kind: 'clock', x: 300, y: 110, label: 'Timestamp', sub: '41 bit' }, { id: 'd', kind: 'dc', x: 500, y: 110, label: 'Datacenter', sub: '5 bit' },
        { id: 'm', kind: 'server', x: 700, y: 110, label: 'Machine', sub: '5 bit' }, { id: 'q', kind: 'generic', x: 900, y: 110, label: 'Sequence', sub: '12 bit' }, { id: 'id', kind: 'hash', x: 500, y: 400, label: '64-bit ID', sub: '1+41+5+5+12' }],
      edges: [['s', 'id'], ['t', 'id'], ['d', 'id'], ['m', 'id'], ['q', 'id']],
      flows: [{ name: 'Böl ve yönet', steps: [
        { from: 's', to: 'id', text: 'En solda 1 bit: hep 0, gelecekte kullanılmak üzere ayrılmış.' },
        { from: 't', to: 'id', text: '41 bit zaman damgası en anlamlı bitlerde → ID’ler zamana göre sıralanır.' },
        { from: 'd', to: 'id', text: '5 bit veri merkezi numarası: 32 veri merkezi.' },
        { from: 'm', to: 'id', text: '5 bit makine numarası: veri merkezi başına 32 makine. (DC, makine) çifti her makinenin imzası.' },
        { from: 'q', to: 'id', text: '12 bit sıra numarası: aynı milisaniyedeki ID’leri ayırır. Toplam 64 bit!' }] }],
    },
    'snowflake-timestamp': DECODE,
    'datacenter-machine-id': {
      groups: [{ label: 'DC 3', x: 40, y: 30, w: 440, h: 460 }, { label: 'DC 7', x: 520, y: 30, w: 440, h: 460 }],
      nodes: [{ id: 'a', kind: 'server', x: 160, y: 150, label: 'Makine 0', sub: '(3, 0)' }, { id: 'b', kind: 'server', x: 360, y: 150, label: 'Makine 1', sub: '(3, 1)' }, { id: 'c', kind: 'server', x: 640, y: 150, label: 'Makine 0', sub: '(7, 0)' },
        { id: 'x', kind: 'server', x: 840, y: 150, label: 'Kopya!', sub: '(7, 0) ✕' }, { id: 'ia', kind: 'hash', x: 260, y: 390, label: 'ID’ler', sub: 'çakışmasız' }, { id: 'ix', kind: 'hash', x: 740, y: 390, label: 'ID’ler', sub: 'çakışma!' }],
      edges: [['a', 'ia'], ['b', 'ia'], ['c', 'ix'], ['x', 'ix']],
      flows: [
        { name: 'Doğru kurulum', color: GREEN, steps: [
          { from: 'a', to: 'ia', text: 'Her makinenin (datacenter, machine) çifti eşsiz: (3,0) ve (3,1).' },
          { from: 'b', to: 'ia', text: 'Aynı ms’de, aynı sıra numarasıyla bile üretseler, imza bitleri farklı → farklı ID.' }] },
        { name: 'Yanlış değişiklik', color: RED, steps: [
          { from: 'x', to: 'x', text: 'Biri yeni makinenin ayarını aceleyle kopyaladı: o da (7, 0) oldu.' },
          { from: 'c', to: 'ix', text: 'Makine (7,0) bu ms’de sequence 0 ile bir ID üretir…' },
          { from: 'x', to: 'ix', text: '…kopya da aynı ms’de sequence 0 üretir: bitler birebir aynı → çakışma! Bu alanların değişimi dikkatli inceleme ister.' }] }],
    },
    'sequence-number': {
      nodes: [{ id: 'r', kind: 'user', x: 120, y: 260, label: 'İstekler', sub: 'aynı ms’de 3 tane' }, { id: 'm', kind: 'server', x: 420, y: 260, label: 'Makine' }, { id: 'q', kind: 'generic', x: 420, y: 450, label: 'Sayaç', sub: '12 bit' },
        { id: 'o', kind: 'hash', x: 760, y: 130, label: 'ts=T', sub: 'seq 0, 1, 2' }, { id: 'o2', kind: 'hash', x: 760, y: 400, label: 'ts=T+1', sub: 'seq 0' }],
      edges: [['r', 'm'], ['m', 'q'], ['m', 'o'], ['m', 'o2']],
      flows: [{ name: 'Milisaniye içi sayaç', steps: [
        { from: 'r', to: 'm', text: 'Aynı milisaniye T’de üç istek geldi.' },
        { from: 'm', to: 'o', text: 'İlk ID seq 0, ikincisi seq 1, üçüncüsü seq 2 alır; zaman bitleri aynı.' },
        { from: 'm', to: 'q', text: '12 bit → en fazla 4096 değer (0…4095). Dolarsa bir sonraki ms beklenir.' },
        { from: 'm', to: 'o2', text: 'Yeni milisaniye T+1: sayaç 0’a döner. Tek istek gelirse sequence hep 0’dır.' }] }],
    },
    'snowflake-deep-dive': SNOW_GEN,
    'clock-sync': {
      nodes: [{ id: 'n', kind: 'clock', x: 500, y: 90, label: 'NTP sunucusu' }, { id: 'a', kind: 'server', x: 200, y: 400, label: 'Makine A', sub: 'saat 12:00:00.005' }, { id: 'b', kind: 'server', x: 800, y: 400, label: 'Makine B', sub: 'saat 11:59:59.990' }, { id: 'o', kind: 'hash', x: 500, y: 400, label: 'ID sırası' }],
      edges: [['n', 'a'], ['n', 'b'], ['a', 'o'], ['b', 'o']],
      flows: [
        { name: 'Saatler kayarsa', color: RED, steps: [
          { from: 'a', to: 'o', text: 'A’nın saati 15 ms ileride; ürettiği ID’nin zaman bitleri büyük.' },
          { from: 'b', to: 'o', text: 'B biraz sonra üretse bile saati geride olduğu için daha küçük ID verir: sıra bozulur.' },
          { from: 'o', to: 'o', text: 'Tasarım tüm üreticilerin aynı saati gördüğünü varsayar; çok çekirdek ve çok makinede bu varsayım kırılabilir.' }] },
        { name: 'NTP ile hizalama', color: GREEN, steps: [
          { from: 'n', to: 'a', text: 'En yaygın çözüm Network Time Protocol: makineler saatlerini düzenli olarak eşitler.' },
          { from: 'n', to: 'b', text: 'Kayma küçültülür. Detaylar kitabın kapsamı dışında, ama sorunu bilmek mülakatta artı puan.' }] }],
    },
    'section-length-tuning': {
      nodes: [{ id: 'd', kind: 'doc', x: 130, y: 260, label: '64 bit bütçe' }, { id: 'a', kind: 'clock', x: 480, y: 120, label: '41 / 12', sub: '≈69 yıl · 4096/ms' }, { id: 'b', kind: 'clock', x: 480, y: 400, label: '43 / 10', sub: '≈279 yıl · 1024/ms' },
        { id: 'x', kind: 'monitor', x: 840, y: 120, label: 'Yoğun sistem' }, { id: 'y', kind: 'storage', x: 840, y: 400, label: 'Uzun ömürlü arşiv' }],
      edges: [['d', 'a'], ['d', 'b'], ['a', 'x'], ['b', 'y']],
      flows: [{ name: 'Bitleri kaydır', steps: [
        { from: 'd', to: 'a', text: 'Varsayılan: 41 bit zaman, 12 bit sıra.' },
        { from: 'a', to: 'x', text: 'Milisaniyede çok ID isteyen sistemler için iyi.' },
        { from: 'd', to: 'b', text: 'Sıradan 2 bit alıp zamana ver: her bit ömrü ikiye katlar, ms kapasitesini yarıya indirir.' },
        { from: 'b', to: 'y', text: 'Eşzamanlılığı düşük, çok uzun yaşayacak sistemler için daha uygun.' }] }],
    },
    'id-high-availability': {
      nodes: [{ id: 's', kind: 'service', x: 130, y: 260, label: 'Tüm yazmalar', sub: 'mesaj, gönderi…' }, { id: 't', kind: 'db', x: 480, y: 110, label: 'Ticket server', sub: 'tek nokta' },
        { id: 'm1', kind: 'server', x: 480, y: 300, label: 'Snowflake M1' }, { id: 'm2', kind: 'server', x: 480, y: 440, label: 'Snowflake M2' }, { id: 'ok', kind: 'monitor', x: 840, y: 370, label: 'Sistem ayakta' }],
      edges: [['s', 't'], ['s', 'm1'], ['s', 'm2'], ['m1', 'ok'], ['m2', 'ok']],
      flows: [
        { name: 'Merkezi tasarımda arıza', color: RED, steps: [
          { from: 's', to: 't', text: 'ID üretici görev-kritik: neredeyse her yazma ona bağlı.' },
          { from: 't', to: 't', text: 'Tek merkez düşerse hiçbir yeni kayıt oluşturulamaz.' }] },
        { name: 'Dağıtık snowflake', color: GREEN, steps: [
          { from: 's', to: 'm1', text: 'Snowflake’te her makine kendi ID’sini üretir.' },
          { from: 'm1', to: 'm1', text: 'M1 arızalanırsa…' },
          { from: 's', to: 'm2', text: '…istekler M2’ye gider; merkezi tek nokta yok.' },
          { from: 'm2', to: 'ok', text: 'Üretim sürer. Yine de üreticilerin yüksek erişilebilir kurulması şart.' }] }],
    },
    'flow:0': SNOW_GEN,
    'flow:1': DECODE,
    'flow:2': INTERVIEW,
    'flow:3': MULTI,
  },

  interactions: [
    { id: 'c7-why', after: 'unique-id-problem', type: 'choice', title: 'Hızlı kontrol', q: 'Dağıtık bir sistemde tek veritabanının auto_increment’ini kullanmak neden yetmez?',
      options: ['auto_increment sayıları negatif olabilir', 'Tek DB sunucusu yükü taşımaz; birçok DB arasında düşük gecikmeyle eşsiz ID üretmek zordur', 'auto_increment yalnızca metin üretir', 'Veritabanları ID tutamaz'], answer: 1,
      explain: 'Tek sayaç hem darboğaz hem tek arıza noktası; birden çok veritabanında ise sayaçları çakıştırmadan ve hızlı tutmak zor.' },
    { id: 'c7-req', after: 'id-requirements', type: 'buckets', title: 'Gereksinim avı', q: 'Mülakatçının cevaplarından çıkan gereksinimleri ayır.', buckets: ['Gereksinim', 'Gereksinim değil'],
      items: [{ text: 'ID’ler eşsiz', bucket: 0 }, { text: 'Yalnızca sayısal', bucket: 0 }, { text: '64 bit’e sığar', bucket: 0 }, { text: 'Tarihe göre sıralı', bucket: 0 }, { text: 'Saniyede 10.000+ ID', bucket: 0 },
        { text: 'Her kayıtta tam olarak 1 artar', bucket: 1 }, { text: '128 bit olabilir', bucket: 1 }, { text: 'Harf içerebilir', bucket: 1 }],
      explain: 'ID zamanla artmalı ama 1’er artmak zorunda değil: akşamki ID sabahkinden büyük olsun yeter.' },
    { id: 'c7-mm', after: 'multi-master-replication', type: 'custom', title: 'k adımlı sayaç laboratuvarı', q: 'İstekleri rastgele sunuculara gönder ve üretilen ID’leri saatleriyle izle. Üç görevi tamamla.',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label>Sunucu sayısı k <b id="c7m-kv">2</b><input id="c7m-k" type="range" min="2" max="4" value="2"></label></div>
        <div class="simctl"><button class="primary" id="c7m-go">İstek gönder</button><button class="ghost" id="c7m-rs">Sıfırla</button></div><div class="log" id="c7m-log"></div><div id="c7m-q"></div>`;
        const $ = s => el.querySelector(s); let k = 2, next, clock, rows, stage = 0, warned = false;
        const reset = () => { next = Array.from({ length: k }, (_, i) => i + 1); clock = 0; rows = []; $('#c7m-log').textContent = `k = ${k}: ${next.map((v, i) => `sunucu ${'ABCD'[i]} ${v}, ${v + k}, ${v + 2 * k}…`).join(' · ')}`; };
        const tm = s => `10:00:${String(s).padStart(2, '0')}`;
        $('#c7m-k').oninput = () => { const nk = +$('#c7m-k').value; $('#c7m-kv').textContent = nk;
          if (rows.length && nk !== k) { warned = true; $('#c7m-log').textContent += `\nUYARI: k ${k} → ${nk}. Mevcut sunucuların adımı ve başlangıç değerleri değişmeli; aksi halde çakışma olur.`; }
          k = nk; next = Array.from({ length: k }, (_, i) => i + 1 + (rows.length ? 100 : 0)); if (stage === 2) ask(); };
        $('#c7m-rs').onclick = () => { reset(); };
        $('#c7m-go').onclick = () => { // B daha yoğun: sunucu B daha sık seçilir
          for (let j = 0; j < 3; j++) { clock++; const srv = Math.random() < .65 ? 1 % k : Math.floor(Math.random() * k); const id = next[srv]; next[srv] += k; rows.push({ id, srv, t: clock }); }
          $('#c7m-log').textContent = rows.slice(-9).map(r => `${tm(r.t)}  sunucu ${'ABCD'[r.srv]} → ID ${r.id}`).join('\n');
          if (stage === 0) ask();
        };
        const ask = () => {
          const q = $('#c7m-q'); q.innerHTML = '';
          const mk = (text, opts, ok, msg, then) => { q.append(Object.assign(document.createElement('p'), { textContent: text, style: 'font-weight:600;margin-top:10px' }));
            const row = document.createElement('div'); row.className = 'simctl'; opts.forEach((o, i) => { const b = document.createElement('button'); b.textContent = o; b.onclick = () => { if (i === ok) { b.className = 'primary'; then(); } else { b.className = 'danger'; api.fail(msg); } }; row.append(b); }); q.append(row); };
          if (stage === 0) mk('Görev 1: k = 2 iken sunucu A’nın son ID’si 5. A’nın üreteceği bir sonraki ID?', ['6', '7', '10'], 1, 'Her sunucu önceki ID’ye k ekler: 5 + 2.', () => { stage = 1; ask(); });
          else if (stage === 1) mk('Görev 2: B, 10:00:05’te 4’ü; A, 10:00:07’de 3’ü üretti. Sunucular arası ID’ler zamanla artıyor mu?', ['Evet', 'Hayır'], 1, 'Daha sonra üretilen 3, daha önce üretilen 4’ten küçük.', () => { stage = 2; ask(); });
          else if (stage === 2) { if (!warned && k === 2) { q.append(Object.assign(document.createElement('p'), { className: 'muted', textContent: 'Görev 3: Birkaç istek gönderdikten sonra kaydırıcıyla k’yı 3’e çıkar.' })); return; }
            mk('Görev 3: k değişince ne oldu? Bu, hangi eksiye örnek?', ['Sunucu ekle/çıkar durumunda iyi ölçeklenmez', 'ID’ler 128 bit olur', 'Tek arıza noktası oluşur'], 0, 'k değişince tüm sunucuların adımı ve başlangıcı yeniden ayarlanmalı.', () => { stage = 3; api.solved('Multi-master: ID üretimi DB sayısıyla ölçeklenir ama zaman sırası yok, sunucu eklemek/çıkarmak zahmetli ve çoklu veri merkezine taşımak zor.'); }); }
        };
        reset();
      } },
    { id: 'c7-cmp', after: 'uuid', type: 'buckets', title: 'Dört fabrika', q: 'Her özelliği ait olduğu yaklaşıma koy.', buckets: ['Multi-master', 'UUID', 'Ticket server', 'Snowflake'],
      items: [{ text: 'Her sunucu ID’yi k artırır', bucket: 0 }, { text: 'Çoklu veri merkezine ölçeklemek zor', bucket: 0 }, { text: 'Sunucu ekle/çıkar durumunda iyi ölçeklenmez', bucket: 0 },
        { text: '128 bit uzunluğunda', bucket: 1 }, { text: 'Koordinasyonsuz, web sunucularıyla ölçeklenir', bucket: 1 }, { text: 'Sayısal olmayabilir', bucket: 1 },
        { text: 'Merkezi tek DB’de auto_increment', bucket: 2 }, { text: 'Single point of failure', bucket: 2 }, { text: 'Küçük–orta ölçek için kolay ve yeterli', bucket: 2 },
        { text: '1+41+5+5+12 bit düzeni', bucket: 3 }, { text: 'Makine başına ms’de 4096 ID', bucket: 3 }, { text: 'Sunucu saatlerinin senkron olduğunu varsayar', bucket: 3 }],
      explain: 'Hepsinin bir artısı var; ama eşsiz + sayısal + 64 bit + zaman sıralı + 10K/sn şartlarının hepsini yalnızca snowflake karşılıyor.' },
    { id: 'c7-ticket', after: 'ticket-server', type: 'choice', title: 'Senaryo', q: 'Tek ticket server’ın diski yandı. Ne olur ve kitabın önerdiği önlemin bedeli nedir?',
      options: ['Hiçbir şey; web sunucuları UUID’ye geçer', 'Bağımlı tüm sistemler ID alamaz; birden çok ticket server kurulabilir ama veri senkronizasyonu zorlaşır', 'ID’ler 1 yerine 2 artar', 'Yalnızca okuma işlemleri durur'], answer: 1,
      explain: 'Ticket server basit ve sayısal ID verir ama tek arıza noktasıdır. Çoğaltmak SPOF’u azaltır, senkronizasyon derdini getirir.' },
    { id: 'c7-layout', after: 'snowflake-layout', type: 'custom', title: '64 bitlik şerit', q: 'Blokları soldan sağa doğru sırayla şeride yerleştir (blok düğmesine dokun). Toplam 64 bit olmalı.',
      mount(el, api) {
        const B = [['timestamp', 41, '#5ee6a8'], ['sequence number', 12, '#5aa9ff'], ['sign bit', 1, '#a9c4bf'], ['machine ID', 5, '#ffd166'], ['datacenter ID', 5, '#b48cff']];
        const RIGHT = ['sign bit', 'timestamp', 'datacenter ID', 'machine ID', 'sequence number'];
        el.innerHTML = `<div id="c7l-strip" style="display:flex;height:46px;border:1.5px dashed var(--line);border-radius:10px;overflow:hidden;margin:6px 0"></div><div class="muted" id="c7l-sum">0 / 64 bit</div><div class="simctl" id="c7l-pool"></div><div class="simctl"><button class="ghost" id="c7l-undo">Geri al</button><button class="primary" id="c7l-ok">Kontrol et</button></div>`;
        const $ = s => el.querySelector(s); let placed = [];
        const draw = () => {
          $('#c7l-strip').innerHTML = placed.map(n => { const b = B.find(x => x[0] === n); return `<div title="${n}" style="flex:${Math.max(b[1], 4)};background:${b[2]};color:#041c20;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap;border-right:2px solid #041c20">${b[1]}</div>`; }).join('');
          $('#c7l-sum').textContent = `${placed.reduce((a, n) => a + B.find(x => x[0] === n)[1], 0)} / 64 bit · sıra: ${placed.join(' → ') || '—'}`;
          $('#c7l-pool').innerHTML = ''; B.filter(b => !placed.includes(b[0])).forEach(b => { const bt = document.createElement('button'); bt.textContent = `${b[0]} (${b[1]})`; bt.style.borderLeft = `6px solid ${b[2]}`; bt.onclick = () => { placed.push(b[0]); draw(); }; $('#c7l-pool').append(bt); });
        };
        $('#c7l-undo').onclick = () => { placed.pop(); draw(); };
        $('#c7l-ok').onclick = () => {
          if (placed.length < 5) return api.fail('Önce beş bloğun hepsini yerleştir.');
          if (placed.every((n, i) => n === RIGHT[i])) api.solved('0 | 41 bit zaman | 5 bit DC | 5 bit makine | 12 bit sıra = 64 bit. Zaman en anlamlı bitlerde olduğu için ID’ler zamanla sıralanır.');
          else api.fail('İpucu: ID’lerin zamana göre sıralanması için hangi alan en anlamlı (en soldaki) bitlerde olmalı? İşaret biti hep en baştadır.');
        };
        draw();
      } },
    { id: 'c7-sign', after: 'sign-bit', type: 'choice', title: 'Hızlı kontrol', q: 'Snowflake ID’sinin en soldaki biti için hangisi doğru?',
      options: ['Rastgele 0 ya da 1’dir', 'Her zaman 0’dır; gelecekte kullanım için ayrılmıştır', 'Veri merkezi numarasının ilk bitidir', 'ID’nin tek mi çift mi olduğunu gösterir'], answer: 1,
      explain: 'Sign bit hep 0: rezerve edilmiştir, işaretli/işaretsiz ayrımında kullanılabilir. 0 olması ID’yi işaretli 64-bit tamsayıda pozitif tutar.' },
    { id: 'c7-decode', after: 'snowflake-timestamp', type: 'custom', title: 'ID çözücü', q: 'Kitaptaki örnek ID’yi adım adım çöz: her adımda önce tahmin et. Sonra kendi tarihini seçip ters yönde ID üret.',
      mount(el, api) {
        const ts = 297616116568n, id = (ts << 22n) | (10n << 17n) | (12n << 12n);
        const bits = id.toString(2).padStart(64, '0');
        el.innerHTML = `<div style="font-family:var(--mono);font-size:13px;overflow-wrap:anywhere">${bits.slice(0, 1)}-${bits.slice(1, 42)}-${bits.slice(42, 47)}-${bits.slice(47, 52)}-${bits.slice(52)}</div>${strip(bits, fieldColors())}
        <div id="c7d-q"></div><div class="log" id="c7d-log" style="margin-top:8px"></div>
        <h4 style="margin:14px 0 4px">Ters yön</h4><div class="sliders"><label>UTC tarih-saat <input id="c7d-dt" type="datetime-local" step="1" value="2024-01-01T12:00:00"></label><label>Datacenter <b id="c7d-dcv">3</b><input id="c7d-dc" type="range" min="0" max="31" value="3"></label><label>Machine <b id="c7d-mv">7</b><input id="c7d-m" type="range" min="0" max="31" value="7"></label></div><div id="c7d-rev"></div>`;
        const $ = s => el.querySelector(s); const L = []; const say = m => { L.push(m); $('#c7d-log').textContent = L.join('\n'); };
        const Q = [
          ['Adım 1: 41 bitlik timestamp bölümü ondalıkta kaç?', ['1586451091225', '297616116568', '1288834974657'], 1, `41 bit → ${ts}`],
          ['Adım 2: Twitter epoch (1288834974657) eklenince?', ['1586451091225', '1009218858089', '2199023255551'], 0, `${ts} + 1288834974657 = ${ts + EPOCH}`],
          ['Adım 3: Bu milisaniye hangi UTC zamanı?', ['4 Kasım 2010 01:42:54', '9 Nisan 2020 16:51:31', '1 Ocak 2080 00:00:00'], 1, `${ts + EPOCH} ms → ${utc(ts + EPOCH)}`],
          ['Adım 4: Datacenter (01010) ve machine (01100) kaç?', ['DC 10, makine 12', 'DC 5, makine 6', 'DC 12, makine 10'], 0, 'DC 01010 = 10, makine 01100 = 12, sequence = 0'],
        ];
        let qi = 0;
        const ask = () => { const q = $('#c7d-q'); q.innerHTML = ''; if (qi >= Q.length) return;
          const [t, opts, ok, res] = Q[qi]; q.append(Object.assign(document.createElement('p'), { textContent: t, style: 'font-weight:600' }));
          const row = document.createElement('div'); row.className = 'opts'; opts.forEach((o, i) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = o; b.onclick = () => { if (i === ok) { say('✓ ' + res); qi++; if (qi === Q.length) api.solved(`Çözüldü: ${utc(ts + EPOCH)}, DC 10, makine 12, sequence 0. ID = ${id}.`); ask(); } else { b.classList.add('wrong'); b.disabled = true; api.fail('Tam değil; renkli şeridi ve adımı yeniden düşün.'); } }; row.append(b); }); q.append(row); };
        const rev = () => { const dc = BigInt(+$('#c7d-dc').value), m = BigInt(+$('#c7d-m').value); $('#c7d-dcv').textContent = dc; $('#c7d-mv').textContent = m;
          const ms = Date.parse(($('#c7d-dt').value || '') + 'Z'); if (isNaN(ms)) { $('#c7d-rev').textContent = 'Geçerli bir tarih seç.'; return; }
          const t = BigInt(ms) - EPOCH;
          if (t < 0n || t >= 1n << 41n) { $('#c7d-rev').innerHTML = `<div class="verdict">Bu tarih 41 bitlik aralığın dışında (epoch’tan önce ya da ~69 yıllık ömrün sonrasında).</div>`; return; }
          const nid = (t << 22n) | (dc << 17n) | (m << 12n); const b = nid.toString(2).padStart(64, '0');
          $('#c7d-rev').innerHTML = `${strip(b, fieldColors())}<div class="verdict">ms − epoch = ${t} → ID = ${nid} (sequence 0)</div>`; };
        ['#c7d-dt', '#c7d-dc', '#c7d-m'].forEach(s => $(s).oninput = rev); rev(); ask();
      } },
    { id: 'c7-dcm', after: 'datacenter-machine-id', type: 'choice', title: 'Senaryo', q: 'Bir operatör, çalışan bir makinenin machine ID’sini yanlışlıkla aynı veri merkezindeki başka bir makineninkiyle aynı yaptı. Ne riski doğar?',
      options: ['Risk yok; timestamp her şeyi ayırır', 'Aynı ms ve aynı sequence ile üretilen ID’ler birebir aynı olur: çakışma', 'ID’ler 128 bite çıkar', 'Sadece sıralama bozulur, eşsizlik korunur'], answer: 1,
      explain: 'Makineler arası eşsizliği sabit alanlar sağlar. Bu yüzden datacenter ve machine ID’leri startup’ta seçilir ve değişiklikleri dikkatle incelenir.' },
    { id: 'c7-seq', after: 'sequence-number', type: 'custom', title: 'Milisaniye dolunca', q: 'Bir makineye bir milisaniyede gelen istek sayısını ayarla. Sayaç nasıl davranıyor? Sonra kapasite sorularını cevapla.',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label>İstek / ms <b id="c7s-nv">1</b><input id="c7s-n" type="range" min="1" max="6000" value="1"></label></div>
        <div style="position:relative;height:22px;background:#ffffff12;border-radius:11px;overflow:hidden"><i id="c7s-bar" style="position:absolute;inset:0 auto 0 0;background:var(--teal)"></i><i id="c7s-over" style="position:absolute;top:0;bottom:0;background:var(--bad)"></i></div>
        <p id="c7s-txt" class="muted" style="margin-top:6px"></p>
        <p style="font-weight:600">Bir makine bir milisaniyede teorik olarak en fazla kaç ID üretir?</p><div class="simctl"><input id="c7s-a1" inputmode="numeric" style="max-width:140px"><button class="primary" id="c7s-k1">Kontrol</button></div>
        <p style="font-weight:600">Peki saniyede (makine başına)?</p><div class="simctl"><input id="c7s-a2" inputmode="numeric" style="max-width:160px"><button class="primary" id="c7s-k2">Kontrol</button></div>`;
        const $ = s => el.querySelector(s); const ok = {};
        const draw = () => { const n = +$('#c7s-n').value; $('#c7s-nv').textContent = n; const g = Math.min(n, 4096), w = n - g;
          $('#c7s-bar').style.width = (g / 6000 * 100) + '%'; $('#c7s-over').style.left = (g / 6000 * 100) + '%'; $('#c7s-over').style.width = (w / 6000 * 100) + '%';
          $('#c7s-txt').textContent = n === 1 ? 'Tek istek: sequence = 0. Alan, aynı ms’de birden fazla ID üretilmedikçe 0 kalır.' : w ? `Sequence 0…4095 doldu (${fmtTR(4096)} ID). Kalan ${fmtTR(w)} istek bir sonraki milisaniyeyi bekliyor; orada sayaç yine 0’dan başlar.` : `Sequence 0…${n - 1} kullanıldı. Bir sonraki ms’de 0’a döner.`; };
        $('#c7s-n').oninput = draw; draw();
        const num = s => +String($(s).value).replace(/\D/g, '');
        const fin = () => { if (ok[1] && ok[2]) api.solved('12 bit → 4096 ID/ms/makine ≈ 4,1 milyon ID/sn. 10.000 ID/sn gereksinimini tek makine bile rahatça aşar.'); };
        $('#c7s-k1').onclick = () => { if (num('#c7s-a1') === 4096) { ok[1] = 1; $('#c7s-k1').textContent = '✓'; fin(); } else api.fail('Sequence 12 bit: 2^12 kaç eder?'); };
        $('#c7s-k2').onclick = () => { if (num('#c7s-a2') === 4096000) { ok[2] = 1; $('#c7s-k2').textContent = '✓'; fin(); } else api.fail('1 saniye = 1000 ms. 4096 × 1000 = ?'); };
      } },
    { id: 'c7-fix', after: 'snowflake-deep-dive', type: 'buckets', title: 'Sabit mi, dinamik mi?', q: 'Hangi alan ne zaman belirlenir?', buckets: ['Startup’ta seçilir, sabit kalır', 'Her ID üretiminde hesaplanır'],
      items: [{ text: 'Datacenter ID', bucket: 0 }, { text: 'Machine ID', bucket: 0 }, { text: 'Timestamp', bucket: 1 }, { text: 'Sequence number', bucket: 1 }],
      explain: 'Makineler arasındaki farkı sabit alanlar, zaman içindeki farkı timestamp, aynı ms içindeki farkı sequence sağlar.' },
    { id: 'c7-ntp', after: 'clock-sync', type: 'choice', title: 'Hızlı kontrol', q: 'Birden çok makinenin saatlerinin kayması sorununa en popüler çözüm hangisi?',
      options: ['UUID’ye geçmek', 'Network Time Protocol (NTP)', 'Sequence bitlerini artırmak', 'Ticket server kurmak'], answer: 1,
      explain: 'Kitap çözüm detaylarını kapsam dışı bırakır ama NTP’yi en yaygın çözüm olarak anar. Mülakatta sorunun farkında olduğunu göstermek önemli.' },
    { id: 'c7-tune', after: 'section-length-tuning', type: 'custom', title: 'Bit tasarım masası', q: 'Görev: düşük eşzamanlılıklı (ms’de en fazla 1000 ID) ve 100+ yıl yaşaması gereken bir arşiv sistemi. DC ve makine 5’er bit sabit. Timestamp bitlerini ayarla ve kilitle.',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label>Timestamp biti <b id="c7t-tv">41</b><input id="c7t-t" type="range" min="35" max="47" value="41"></label><label>Custom epoch yılı <b id="c7t-ev">2010</b><input id="c7t-e" type="range" min="1970" max="2026" value="2010"></label></div>
        <div id="c7t-strip"></div><div class="simhud" id="c7t-hud"></div><button class="primary" id="c7t-ok">Bu düzeni kilitle</button>`;
        const $ = s => el.querySelector(s);
        const st = (l, v, c = '') => `<div class="stat ${c}"><small>${l}</small><b>${v}</b></div>`;
        const calc = () => { const t = +$('#c7t-t').value, sq = 53 - t, yrs = (2 ** t - 1) / 1000 / 3600 / 24 / 365, ey = +$('#c7t-e').value; return { t, sq, yrs, ey, end: ey + yrs }; };
        const draw = () => { const c = calc(); $('#c7t-tv').textContent = c.t; $('#c7t-ev').textContent = c.ey;
          const cols = [...Array(1).fill('#a9c4bf'), ...Array(c.t).fill('#5ee6a8'), ...Array(10).fill('#b48cff'), ...Array(c.sq).fill('#5aa9ff')];
          $('#c7t-strip').innerHTML = strip('1'.repeat(64), cols) + `<div class="muted" style="font-size:13px">1 sign · ${c.t} timestamp · 5 DC · 5 makine · ${c.sq} sequence</div>`;
          $('#c7t-hud').innerHTML = st('Ömür', c.yrs < 10 ? c.yrs.toFixed(1) + ' yıl' : Math.round(c.yrs) + ' yıl', c.yrs >= 100 ? 'good' : 'bad') + st('Taşma yılı', String(Math.floor(c.end))) + st('ms başına ID', fmtTR(2 ** c.sq), 2 ** c.sq >= 1000 ? 'good' : 'bad') + st('Toplam üretici', '1024'); };
        $('#c7t-t').oninput = draw; $('#c7t-e').oninput = draw; draw();
        $('#c7t-ok').onclick = () => { const c = calc();
          if (c.yrs < 100) api.fail(`Ömür ${Math.round(c.yrs)} yıl: 100 yıla yetmez. Timestamp’e bit ekle (her bit ömrü ikiye katlar).`);
          else if (2 ** c.sq < 1000) api.fail(`ms başına yalnızca ${2 ** c.sq} ID: 1000’in altına düştün. Sequence’ten bu kadar bit alma.`);
          else api.solved(`${c.t} bit zaman → ≈${Math.round(c.yrs)} yıl, ${c.sq} bit sıra → ${2 ** c.sq} ID/ms. Düşük eşzamanlılık + uzun ömür için sıradan zamana bit kaydırmak doğru hamle.`); };
      } },
    { id: 'c7-ha', after: 'id-high-availability', type: 'choice', title: 'Senaryo', q: 'ID üretici neden “görev-kritik” sayılır ve snowflake bu açıdan neden avantajlıdır?',
      options: ['Sadece raporlar ona bağlı; avantajı hızlı olması', 'Neredeyse her yazma ona bağlı; snowflake’te merkezi tek nokta yok, her makine kendi ID’sini üretir', 'Kullanıcı şifrelerini o üretir', 'Ticket server’dan daha az bit kullanır'], answer: 1,
      explain: 'Üretici durursa yeni mesaj, gönderi, kayıt oluşamaz. Dağıtık üretim ticket server’ın SPOF sorununu ortadan kaldırır; yine de üreticiler yüksek erişilebilir kurulmalıdır.' },
    { id: 'c7-flow', after: 'flows', type: 'order', title: 'ID’nin doğuşunu sırala', q: 'Tek bir makinede snowflake ID üretim adımlarını sırala.',
      items: ['Startup’ta datacenter ID ve machine ID atanır', 'İstek gelince şimdiki zaman ms olarak okunur', 'Timestamp = şimdiki ms − epoch', 'Aynı ms ise sequence +1, yeni ms ise 0', 'Bitler 0 | ts | dc | m | seq olarak birleştirilir', '64-bit ID istemciye döner'],
      explain: 'Sabit alanlar bir kere, dinamik alanlar her istekte. Hiçbir merkezi koordinatöre gerek yok.' },
  ],
};
