// Seviye 2: Peçete hesabı — diyagramlar ve mini görevler. Metin içeriği data/ch02.json'dadır.
// Ortak yardımcılar (sayı ayrıştırma, birimler, gecikme tablosu) simülasyonda da kullanılır.

// ---------- Ortak yardımcılar ----------
export const UNITS = [
  { k: 'kisi', n: 'kişi', dim: 'users', f: 1 }, { k: 'bkisi', n: 'bin kişi', dim: 'users', f: 1e3 },
  { k: 'mkisi', n: 'milyon kişi', dim: 'users', f: 1e6 }, { k: 'gkisi', n: 'milyar kişi', dim: 'users', f: 1e9 },
  { k: 'qps', n: 'istek/sn', dim: 'qps', f: 1 }, { k: 'bqps', n: 'bin istek/sn', dim: 'qps', f: 1e3 },
  { k: 'MB', n: 'MB', dim: 'bytes', f: 1e6 }, { k: 'GB', n: 'GB', dim: 'bytes', f: 1e9 },
  { k: 'TB', n: 'TB', dim: 'bytes', f: 1e12 }, { k: 'PB', n: 'PB', dim: 'bytes', f: 1e15 },
];
export const DIM_TR = { users: 'kişi sayısı', qps: 'istek/sn', bytes: 'veri boyutu (byte)' };

// "3.500" → 3500, "3,5" → 3.5, "1.5e3" → 1500, "150 000" → 150000
export function parseNum(s) {
  let t = String(s ?? '').trim().replace(/\s+/g, '').replace(/[~≈]/g, '');
  if (!t) return NaN;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3}){2,}$/.test(t)) t = t.replace(/,/g, '');
  else t = t.replace(',', '.');
  const v = Number(t);
  return Number.isFinite(v) && v >= 0 ? v : NaN;
}

// Türkçe kısa gösterim: 3472 → "3.472", 1.5e8 → "150 milyon"
export function fmtTR(v, digits = 1) {
  if (!Number.isFinite(v)) return '—';
  const r = (x, d) => { const s = x.toFixed(d).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1'); return s.replace('.', ','); };
  const a = Math.abs(v);
  if (a >= 1e12) return r(v / 1e12, digits) + ' trilyon';
  if (a >= 1e9) return r(v / 1e9, digits) + ' milyar';
  if (a >= 1e6) return r(v / 1e6, digits) + ' milyon';
  if (a >= 1e4) return Math.round(v).toLocaleString('tr-TR');
  if (a >= 100) return Math.round(v).toLocaleString('tr-TR');
  return r(v, 2);
}
export function fmtBytes(b) {
  const u = [['PB', 1e15], ['TB', 1e12], ['GB', 1e9], ['MB', 1e6], ['KB', 1e3]];
  for (const [n, f] of u) if (b >= f) { const x = b / f; return (x >= 100 ? Math.round(x).toLocaleString('tr-TR') : x.toFixed(x >= 10 ? 1 : 2).replace(/\.?0+$/, '').replace('.', ',')) + ' ' + n; }
  return Math.round(b) + ' B';
}

// Table 2-2 (2010) — ns cinsinden. 2020 değerleri Figure 2-1'den.
export const LAT = [
  { k: 'l1', n: 'L1 cache erişimi', ns: 0.5, ns20: 1 },
  { k: 'br', n: 'Branch mispredict', ns: 5, ns20: 3 },
  { k: 'l2', n: 'L2 cache erişimi', ns: 7, ns20: 4 },
  { k: 'mx', n: 'Mutex lock/unlock', ns: 100, ns20: 17 },
  { k: 'mm', n: 'Ana bellek (RAM) erişimi', ns: 100, ns20: 100 },
  { k: 'zp', n: 'Zippy ile 1 KB sıkıştırma', ns: 1e4, ns20: 2e3 },
  { k: 'nw', n: '1 Gbps ağda 2 KB gönderme', ns: 2e4 },
  { k: 'rm', n: 'Bellekten 1 MB sıralı okuma', ns: 2.5e5, ns20: 3e3 },
  { k: 'dc', n: 'Aynı veri merkezinde gidiş-dönüş', ns: 5e5, ns20: 5e5 },
  { k: 'sk', n: 'Disk seek', ns: 1e7, ns20: 2e6 },
  { k: 'rn', n: 'Ağdan 1 MB sıralı okuma', ns: 1e7 },
  { k: 'rd', n: 'Diskten 1 MB sıralı okuma', ns: 3e7, ns20: 8.25e5 },
  { k: 'ca', n: 'Paket: Kaliforniya → Hollanda → Kaliforniya', ns: 1.5e8, ns20: 1.5e8 },
];
export function fmtNs(ns) {
  const f = (x) => (x >= 100 ? Math.round(x).toLocaleString('tr-TR') : String(+x.toFixed(2)).replace('.', ','));
  if (ns >= 1e6) return f(ns / 1e6) + ' ms';
  if (ns >= 1e3) return f(ns / 1e3) + ' µs';
  return f(ns) + ' ns';
}
// "L1 = 1 saniye" ölçeğinde insan zamanı
export function humanScale(ns, base = 0.5) {
  const s = ns / base;
  if (s < 90) return Math.round(s) + ' saniye';
  if (s < 5400) return Math.round(s / 60) + ' dakika';
  if (s < 2 * 86400) return (s / 3600).toFixed(1).replace('.', ',') + ' saat';
  if (s < 2 * 365 * 86400) return Math.round(s / 86400) + ' gün';
  return (s / (365 * 86400)).toFixed(1).replace('.', ',') + ' yıl';
}

// ---------- Küçük widget yardımcıları ----------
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

// Adım adım hesaplayıcı: rows = [{label, formula, truth, dim, tol}]
function calcWidget(rows, idp, doneMsg) {
  return (root, api) => {
    const res = rows.map(() => false);
    const wrap = h('div', { style: { display: 'grid', gap: '10px' } });
    rows.forEach((r, i) => {
      const inp = h('input', { type: 'text', inputmode: 'decimal', id: `${idp}-v${i}`, 'aria-label': r.label + ' değeri', placeholder: 'sayı', style: { width: '9em' } });
      const sel = h('select', { id: `${idp}-u${i}`, 'aria-label': r.label + ' birimi' }, h('option', { value: '', text: 'Birim seç…' }), ...UNITS.map(u => h('option', { value: u.k, text: u.n })));
      const out = h('div', { class: 'muted', style: { fontSize: '14px' } });
      const btn = h('button', { class: 'ghost', text: 'Kontrol', onclick: () => {
        const v = parseNum(inp.value), u = UNITS.find(x => x.k === sel.value);
        if (!Number.isFinite(v)) { out.textContent = 'Önce bir sayı yaz (ör. 150 ya da 3,5).'; return; }
        if (!u) { out.textContent = 'Birimi seçmeyi unutma: “5” tek başına 5 KB mı 5 MB mı?'; return; }
        if (u.dim !== r.dim) { out.textContent = `Birim hatası! Burada ${DIM_TR[r.dim]} bekleniyor.`; out.style.color = '#ff5d73'; res[i] = false; return; }
        const g = v * u.f, err = Math.abs(g - r.truth) / r.truth;
        if (err <= (r.tol || 0.1)) { res[i] = true; out.style.color = '#5ee6a8'; out.textContent = `Doğru! ${r.formula} ≈ ${r.show}`; row.style.borderColor = '#5ee6a8'; }
        else { res[i] = false; out.style.color = '#ff5d73'; out.textContent = `Tahminin ${g > r.truth ? 'fazla büyük' : 'fazla küçük'} (~${Math.round(err * 100)}% sapma). Formülü tekrar düşün: ${r.hint}`; }
        if (res.every(Boolean)) api.solved(doneMsg);
      } });
      const row = h('div', { style: { border: '1.5px solid #1f5a60', borderRadius: '12px', padding: '10px' } },
        h('b', { text: r.label }), h('div', { class: 'muted', style: { fontSize: '14px', margin: '2px 0 6px' }, text: r.given }),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } }, inp, sel, btn), out);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') btn.click(); });
      wrap.append(row);
    });
    root.append(h('p', { class: 'muted', text: 'İpucu: 1 gün = 86.400 sn ≈ 10^5 sn diye yuvarlayabilirsin. Ondalık için virgül kullan (3,5); 3.500 üç bin beş yüz demektir. ±%10 tolerans var.' }), wrap);
  };
}

const D = (id, kind, x, y, label, sub) => ({ id, kind, x, y, label, sub });

export default {
  diagrams: {
    intro: {
      title: 'Kapasite Kâhininin araç çantası',
      nodes: [D('p2', 'hash', 150, 90, '2’nin kuvvetleri', 'KB → PB'), D('lat', 'clock', 150, 260, 'Gecikme sayıları', 'ns → ms'), D('av', 'monitor', 150, 430, 'Dokuzlar', '%99,9 …'),
        D('nap', 'doc', 500, 260, 'Peçete hesabı', 'varsayım + birim'),
        D('qps', 'server', 850, 90, 'QPS / peak', 'kaç sunucu?'), D('st', 'storage', 850, 260, 'Depolama', 'kaç disk?'), D('dec', 'dc', 850, 430, 'Tasarım kararı', 'cache? DC?')],
      edges: [['p2', 'nap'], ['lat', 'nap'], ['av', 'nap'], ['nap', 'qps'], ['nap', 'st'], ['nap', 'dec']],
      flows: [{ name: 'Bir tahminin doğuşu', steps: [
        { from: 'p2', to: 'nap', text: 'Veri birimlerini 2’nin kuvvetleriyle bilmek, TB ile PB’yi karıştırıp 1000 kat yanılmanı engeller.' },
        { from: 'lat', to: 'nap', text: 'Gecikme sayıları, bellek–disk–ağ arasındaki uçurumu sezgiye çevirir.' },
        { from: 'av', to: 'nap', text: 'Kullanılabilirlik yüzdesi, yılda ne kadar kesintiye izin verildiğini söyler.' },
        { from: 'nap', to: 'nap', text: 'Varsayımları yaz, yuvarla, her sayının yanına birim koy.' },
        { from: 'nap', to: 'qps', text: 'Sonuç 1: saniyede kaç istek (ve zirvede kaç)?' },
        { from: 'nap', to: 'st', text: 'Sonuç 2: her gün ve yıllar içinde ne kadar veri birikir?' },
        { from: 'nap', to: 'dec', text: 'Bu mertebeler, hangi tasarımın ihtiyaca uyduğunu hızlıca gösterir.' }] }],
    },
    'back-of-envelope': {
      nodes: [D('as', 'doc', 130, 80, 'Varsayımlar', 'düşünce deneyi'), D('p2', 'hash', 130, 190, '2’nin kuvvetleri'), D('lt', 'clock', 130, 300, 'Gecikmeler'), D('av', 'monitor', 130, 410, 'Kullanılabilirlik'),
        D('calc', 'doc', 500, 245, 'Peçete', 'yuvarla + birim yaz'), D('dec', 'dc', 850, 245, 'Hangi tasarım?', 'mertebe yeter')],
      edges: [['as', 'calc'], ['p2', 'calc'], ['lt', 'calc'], ['av', 'calc'], ['calc', 'dec', 'onlar? binler? milyonlar?']],
      flows: [{ name: 'Kaba hesap tarifi', steps: [
        { from: 'as', to: 'calc', text: 'Bir düşünce deneyiyle başla: kaç kullanıcı, kişi başı kaç işlem, ne kadar veri?' },
        { from: 'p2', to: 'calc', text: 'Bunu herkesin bilmesi gereken standart sayılarla birleştir: veri birimleri…' },
        { from: 'lt', to: 'calc', text: '…tipik işlem süreleri…' },
        { from: 'av', to: 'calc', text: '…ve kullanılabilirlik hedefleri.' },
        { from: 'calc', to: 'dec', text: 'Kesin sonuç değil, doğru büyüklük mertebesi aranır. Mülakatçı sürecine bakar.' }] }],
    },
    'power-of-two': {
      nodes: [D('b', 'generic', 100, 90, '1 byte', '8 bit · 1 ASCII'), D('kb', 'kv', 100, 300, 'KB', '2^10 ≈ bin'), D('mb', 'kv', 300, 300, 'MB', '2^20 ≈ milyon'), D('gb', 'kv', 500, 300, 'GB', '2^30 ≈ milyar'),
        D('tb', 'storage', 700, 300, 'TB', '2^40 ≈ trilyon'), D('pb', 'storage', 900, 300, 'PB', '2^50 ≈ katrilyon')],
      edges: [['b', 'kb', '×1024'], ['kb', 'mb', '×1024'], ['mb', 'gb', '×1024'], ['gb', 'tb', '×1024'], ['tb', 'pb', '×1024']],
      flows: [{ name: 'Her basamak 2^10 = 1024 ≈ 1000 kat', steps: [
        { from: 'b', to: 'b', text: '1 byte = 8 bit. Bir ASCII karakter bellekte tam 1 byte tutar.' },
        { from: 'b', to: 'kb', text: '2^10 = 1024 byte ≈ bin byte → 1 KB. Kaba hesapta 1000 demek yeterli.' },
        { from: 'kb', to: 'mb', text: '2^20 ≈ bir milyon byte → 1 MB (bir fotoğraf mertebesi).' },
        { from: 'mb', to: 'gb', text: '2^30 ≈ bir milyar byte → 1 GB.' },
        { from: 'gb', to: 'tb', text: '2^40 ≈ bir trilyon byte → 1 TB. Cıvıltı her gün ~30 TB medya üretiyor.' },
        { from: 'tb', to: 'pb', text: '2^50 ≈ bir katrilyon byte → 1 PB. Beş yılda ~55 PB birikir. Birimi kaydırırsan hata 1000 kat olur!' }] }],
    },
    'latency-numbers': {
      nodes: [D('cpu', 'server', 110, 260, 'İşlemci'), D('l1', 'cache', 320, 90, 'L1 cache', '0,5 ns'), D('ram', 'node', 320, 430, 'Ana bellek', '100 ns'),
        D('zp', 'hash', 560, 90, 'Zippy 1 KB', '10 µs'), D('dc', 'dc', 700, 260, 'Aynı DC', '500 µs gidiş-dönüş'), D('dk', 'storage', 560, 430, 'Disk seek', '10 ms'),
        D('nl', 'cloud', 900, 120, 'Hollanda', '150 ms gidiş-dönüş')],
      edges: [['cpu', 'l1'], ['cpu', 'ram'], ['cpu', 'zp'], ['cpu', 'dc'], ['cpu', 'dk'], ['dc', 'nl']],
      flows: [{ name: 'L1 = 1 saniye olsaydı', steps: [
        { from: 'cpu', to: 'l1', text: 'L1 cache: 0,5 ns. Bunu 1 saniyeye büyütelim (×2 milyar).' },
        { from: 'cpu', to: 'ram', text: 'Ana bellek 100 ns → bu ölçekte ~3 dakika. Hâlâ hızlı!' },
        { from: 'cpu', to: 'zp', text: 'Zippy ile 1 KB sıkıştırma 10 µs → ~5,6 saat.' },
        { from: 'cpu', to: 'dc', text: 'Aynı veri merkezinde bir gidiş-dönüş 500 µs → ~11,6 gün.' },
        { from: 'cpu', to: 'dk', text: 'Tek bir disk seek 10 ms → ~231 gün! Diskten kaçınmanın nedeni bu.' },
        { from: 'dc', to: 'nl', text: 'Kaliforniya → Hollanda → Kaliforniya paketi 150 ms → ~9,5 yıl.' }] }],
    },
    'latency-conclusions': {
      nodes: [D('app', 'server', 120, 260, 'Uygulama'), D('zp', 'hash', 380, 110, 'Sıkıştır', 'Zippy: hızlı'), D('net', 'cloud', 640, 110, 'İnternet'), D('dc2', 'dc', 880, 110, 'Uzak bölge', 'zaman alır'),
        D('mem', 'cache', 380, 410, 'Bellek', 'sıcak veri'), D('dk', 'storage', 680, 410, 'Disk', 'seek pahalı')],
      edges: [['app', 'zp'], ['zp', 'net'], ['net', 'dc2'], ['app', 'mem'], { from: 'app', to: 'dk', dashed: true }],
      flows: [
        { name: 'Sıkıştır ve gönder', color: '#5ee6a8', steps: [
          { from: 'app', to: 'zp', text: 'Basit sıkıştırma algoritmaları hızlıdır (1 KB ≈ 10 µs).' },
          { from: 'zp', to: 'net', text: 'İnternete göndermeden önce sıkıştırmak, yolculuğu kısaltır.' },
          { from: 'net', to: 'dc2', text: 'Veri merkezleri farklı bölgelerdedir; aralarında veri taşımak zaman alır.' }] },
        { name: 'Bellek mi disk mi?', steps: [
          { from: 'app', to: 'mem', text: 'Bellek hızlıdır: 1 MB sıralı okuma ~250 µs.' },
          { from: 'app', to: 'dk', text: 'Disk yavaştır: 1 MB okuma ~30 ms, her seek 10 ms. Seek’ten mümkünse kaçın.' },
          { from: 'mem', to: 'app', text: 'Sonuç: sık okunan veriyi bellekte/cache’te tut (Seviye 1’deki cache katmanının gerekçesi).' }] }],
    },
    sla: {
      nodes: [D('cu', 'user', 140, 260, 'Müşteri'), D('sla', 'doc', 500, 120, 'SLA', '%99,9 uptime'), D('pr', 'dc', 860, 260, 'Sağlayıcı', 'sen'), D('mon', 'monitor', 500, 410, 'Uptime ölçümü', 'kaç dokuz?')],
      edges: [{ from: 'pr', to: 'sla', label: 'vaat eder' }, { from: 'sla', to: 'cu' }, ['pr', 'mon'], ['mon', 'cu']],
      flows: [{ name: 'SLA nasıl işler?', steps: [
        { from: 'pr', to: 'sla', text: 'Sağlayıcı, sunacağı uptime seviyesini resmî bir anlaşmayla taahhüt eder.' },
        { from: 'sla', to: 'cu', text: 'Müşteri bu vaade güvenerek hizmeti kullanır. Büyük bulut sağlayıcıları %99,9 ve üstünü vaat eder.' },
        { from: 'pr', to: 'mon', text: 'Uptime “dokuz” sayısıyla ölçülür: %99,9 = three nines.' },
        { from: 'mon', to: 'cu', text: 'Daha fazla dokuz = daha az kesinti, ama daha yedekli ve pahalı bir mimari.' }] }],
    },
    'qps-dau': {
      nodes: [D('mau', 'user', 100, 260, '300M MAU'), D('dau', 'user', 300, 260, '150M DAU'), D('tw', 'doc', 500, 260, '300M tweet', 'günde'), D('qps', 'server', 700, 260, 'QPS', '≈ 3.500'), D('pk', 'monitor', 900, 260, 'Peak QPS', '≈ 7.000')],
      edges: [['mau', 'dau', '× %50'], ['dau', 'tw', '× 2'], ['tw', 'qps', '÷ 86.400'], ['qps', 'pk', '× 2']],
      flows: [{ name: 'Cıvıltı QPS hesabı', steps: [
        { from: 'mau', to: 'dau', text: 'Kullanıcıların yarısı her gün giriyor: 300 milyon × %50 = 150 milyon DAU.' },
        { from: 'dau', to: 'tw', text: 'Kişi başı günde 2 tweet → günde 300 milyon tweet.' },
        { from: 'tw', to: 'qps', text: 'Bir gün 24 × 3600 = 86.400 saniye: 300M / 86.400 ≈ 3.472 → ~3.500 QPS.' },
        { from: 'qps', to: 'pk', text: 'Trafik gün içinde dalgalanır; zirve ortalamanın 2 katı → ~7.000 QPS. Kapasiteyi zirveye göre planla.' }] }],
    },
    'storage-estimation': {
      nodes: [D('tw', 'doc', 100, 200, '300M tweet', 'günde'), D('md', 'video', 300, 200, 'Medyalı', '%10 → 30M'), D('day', 'storage', 500, 200, '30 TB', 'her gün'),
        D('y1', 'storage', 700, 200, '1 yıl', '≈ 11 PB'), D('y5', 'storage', 900, 200, '5 yıl', '≈ 55 PB'), D('sm', 'generic', 300, 420, 'id 64 B + metin 140 B', 'küçük kalem')],
      edges: [['tw', 'md', '× %10'], ['md', 'day', '× 1 MB'], ['day', 'y1', '× 365'], ['y1', 'y5', '× 5'], { from: 'tw', to: 'sm', dashed: true, label: 'şimdilik atla' }],
      flows: [{ name: 'Medya depolama', steps: [
        { from: 'tw', to: 'sm', text: 'Tweet id (64 B) ve metin (140 B) çok küçük; baskın kalem medya.' },
        { from: 'tw', to: 'md', text: 'Günde 150M × 2 = 300M tweet; %10’u medya içerir → 30 milyon medya.' },
        { from: 'md', to: 'day', text: '30 milyon × 1 MB = 30 milyon MB = 30 TB / gün.' },
        { from: 'day', to: 'y1', text: 'Bir yılda 30 TB × 365 ≈ 11.000 TB ≈ 11 PB.' },
        { from: 'y1', to: 'y5', text: 'Beş yıl saklama: 30 TB × 365 × 5 = 54.750 TB ≈ 55 PB.' }] }],
    },
    'flow:0': {
      nodes: [D('as', 'doc', 100, 130, 'Varsayımlar'), D('dau', 'user', 300, 130, 'DAU'), D('qps', 'server', 500, 130, 'QPS'), D('pk', 'monitor', 700, 130, 'Peak QPS'),
        D('day', 'storage', 500, 390, 'Günlük veri'), D('lt', 'storage', 700, 390, 'Uzun vade'), D('dec', 'dc', 900, 260, 'Yorum + karar')],
      edges: [['as', 'dau', 'MAU × oran'], ['dau', 'qps', '× işlem ÷ 86.400'], ['qps', 'pk', '× çarpan'], ['dau', 'day', '× işlem × oran × boyut'], ['day', 'lt', '× 365 × yıl'], ['pk', 'dec'], ['lt', 'dec']],
      flows: [{ name: 'Genel kalıp', steps: [
        { from: 'as', to: 'as', text: 'Varsayımları topla ve yaz: MAU, günlük oran, kişi başı işlem, medya oranı, boyut, saklama süresi.' },
        { from: 'as', to: 'dau', text: 'DAU = MAU × günlük kullanım oranı.' },
        { from: 'dau', to: 'qps', text: 'QPS = DAU × günlük işlem / 86.400 (yuvarlayarak).' },
        { from: 'qps', to: 'pk', text: 'Peak QPS = QPS × zirve çarpanı.' },
        { from: 'dau', to: 'day', text: 'Günlük depolama = DAU × işlem × medya oranı × boyut.' },
        { from: 'day', to: 'lt', text: 'Uzun vadeli depolama = günlük × 365 × yıl.' },
        { from: 'lt', to: 'dec', text: 'Birimleri etiketle, mertebeyi yorumla ve bir tasarım kararına bağla.' }] }],
    },
    'flow:1': {
      nodes: [D('as', 'doc', 100, 130, 'Varsayımlar', '300M MAU'), D('dau', 'user', 300, 130, 'DAU', '150M'), D('qps', 'server', 500, 130, 'QPS', '≈ 3.500'), D('pk', 'monitor', 700, 130, 'Peak', '≈ 7.000'),
        D('day', 'storage', 500, 390, 'Medya/gün', '30 TB'), D('lt', 'storage', 700, 390, '5 yıl', '≈ 55 PB'), D('sz', 'video', 300, 390, 'Boyutlar', 'medya 1 MB')],
      edges: [['as', 'dau'], ['dau', 'qps'], ['qps', 'pk'], ['dau', 'day'], ['sz', 'day'], ['day', 'lt']],
      flows: [{ name: 'Cıvıltı adım adım', steps: [
        { from: 'as', to: 'as', text: '300M MAU, %50 günlük, kişi başı 2 tweet, %10 medya, 5 yıl saklama.' },
        { from: 'as', to: 'dau', text: 'DAU = 300M × %50 = 150M.' },
        { from: 'dau', to: 'qps', text: 'QPS = 150M × 2 / 24 / 3600 ≈ 3.500.' },
        { from: 'qps', to: 'pk', text: 'Peak = 2 × QPS ≈ 7.000.' },
        { from: 'sz', to: 'day', text: 'tweet_id 64 B, metin 140 B, medya 1 MB — yalnızca medyayı hesaplıyoruz.' },
        { from: 'dau', to: 'day', text: '150M × 2 × %10 × 1 MB = 30 TB / gün.' },
        { from: 'day', to: 'lt', text: '30 TB × 365 × 5 ≈ 55 PB.' }] }],
    },
    'flow:2': {
      nodes: [D('a', 'doc', 100, 260, 'SLA hedefi', '%99,9'), D('r', 'generic', 300, 260, '1 − A', '0,001'), D('d', 'clock', 500, 260, 'Günlük', '86,4 sn'), D('y', 'clock', 700, 260, 'Yıllık', '≈ 8,77 saat'), D('m', 'dc', 900, 260, 'Mimari', 'yedeklilik')],
      edges: [['a', 'r'], ['r', 'd', '× 86.400 sn'], ['d', 'y', '× 365,25'], ['y', 'm']],
      flows: [{ name: '%99,9 → kesinti bütçesi', steps: [
        { from: 'a', to: 'r', text: 'Hedef %99,9 ise kesinti oranı 1 − 0,999 = 0,001.' },
        { from: 'r', to: 'd', text: 'Günde 0,001 × 86.400 sn = 86,4 sn ≈ 1,44 dakika.' },
        { from: 'd', to: 'y', text: 'Yılda 86,4 sn × 365,25 ≈ 31.558 sn ≈ 8,77 saat.' },
        { from: 'y', to: 'm', text: 'Bu bütçeyi tutturmak için yedeklilik ve failover gerekir; her ek dokuz bütçeyi 10’a böler.' }] }],
    },
  },

  interactions: [
    { id: 'boe-why', after: 'back-of-envelope', type: 'choice', title: 'Hızlı kontrol', q: 'Mülakatta peçete hesabı yaparken mülakatçı en çok neyi değerlendirir?',
      options: ['Virgülden sonra 3 basamağa kadar kesin sonucu', 'Problemi çözme sürecini: varsayımlar, yuvarlama, birimler', 'Hesap makinesini ne kadar hızlı kullandığını', 'Gerçek şirket verilerini ezbere bilip bilmediğini'], answer: 1,
      explain: 'Kaba hesap tamamen süreçle ilgilidir; kesinlik beklenmez, doğru mertebe ve şeffaf varsayımlar yeter.' },
    { id: 'pow2', after: 'power-of-two', type: 'match', title: 'Eşleştir', q: '2’nin kuvvetlerini yaklaşık değerleri ve birimleriyle eşleştir.',
      pairs: [['2^10', '≈ 1 bin → KB'], ['2^20', '≈ 1 milyon → MB'], ['2^30', '≈ 1 milyar → GB'], ['2^40', '≈ 1 trilyon → TB'], ['2^50', '≈ 1 katrilyon → PB']],
      explain: 'Her basamak ~1000 kat büyür. 2^10 = 1024 ≈ 1000 kabulü kafadan hesabı çok hızlandırır.' },
    { id: 'ascii', after: 'power-of-two', type: 'choice', title: 'Kafadan hesap', q: '1 milyon ASCII karakterlik düz bir metin bellekte yaklaşık ne kadar yer kaplar?',
      options: ['~1 KB', '~1 MB', '~1 GB', '~8 GB'], answer: 1,
      explain: 'Her ASCII karakter 1 byte (8 bit). 1 milyon byte ≈ 2^20 byte ≈ 1 MB.' },
    { id: 'latorder', after: 'latency-numbers', type: 'custom', title: 'Gecikme merdiveni', q: '13 işlemi en hızlıdan en yavaşa sırala. Eşit süreli olanlar (100 ns ve 10 ms) yer değiştirebilir.',
      mount(root, api) {
        const items = [...LAT].sort((a, b) => ((a.k.charCodeAt(0) * 7 + a.k.charCodeAt(1) * 3) % 13) - ((b.k.charCodeAt(0) * 7 + b.k.charCodeAt(1) * 3) % 13));
        const ol = h('ol', { class: 'olist' });
        const draw = (checked) => {
          ol.innerHTML = '';
          items.forEach((it, i) => {
            const ok = checked && (i === 0 || items[i - 1].ns <= it.ns) && (i === items.length - 1 || it.ns <= items[i + 1].ns);
            const li = h('li', { class: checked ? (ok ? 'right' : 'wrong') : '' }, h('b', { text: i + 1 + '.' }),
              h('span', {}, it.n, checked ? h('span', { class: 'muted', text: ' · ' + fmtNs(it.ns) }) : null,
                checked ? h('i', { style: { display: 'block', height: '6px', borderRadius: '4px', marginTop: '4px', background: '#ff6b4a', width: (8 + 92 * (Math.log10(it.ns) + 0.31) / 8.5).toFixed(1) + '%', transition: 'width .6s' } }) : null),
              h('button', { 'aria-label': 'Yukarı taşı', text: '↑', disabled: i === 0, onclick: () => { [items[i - 1], items[i]] = [items[i], items[i - 1]]; draw(false); } }),
              h('button', { 'aria-label': 'Aşağı taşı', text: '↓', disabled: i === items.length - 1, onclick: () => { [items[i + 1], items[i]] = [items[i], items[i + 1]]; draw(false); } }));
            ol.append(li);
          });
        };
        draw(false);
        root.append(ol, h('div', { class: 'navrow' }, h('button', { class: 'primary', text: 'Kontrol et', onclick: () => {
          draw(true);
          const ok = items.every((it, i) => i === 0 || items[i - 1].ns <= it.ns);
          ok ? api.solved('Kusursuz merdiven! Çubuklar logaritmik ölçekte: L1 ile kıtalar arası paket arasında ~300 milyon kat fark var.') : api.fail('Kırmızı satırlar komşularıyla ters sırada. Bellek < veri merkezi içi ağ < disk < kıtalar arası ağ kuralını hatırla.');
        } })));
      } },
    { id: 'units', after: 'latency-numbers', type: 'choice', title: 'Birim çevirisi', q: '1 milisaniye (ms) kaç nanosaniyedir (ns)?',
      options: ['1.000 ns', '100.000 ns', '1.000.000 ns', '1.000.000.000 ns'], answer: 2,
      explain: '1 ms = 1.000 µs ve 1 µs = 1.000 ns → 1 ms = 1.000.000 ns (10^-3 s).' },
    { id: 'y2020', after: 'latency-2020-visual', type: 'custom', title: '2010 mu 2020 mi?', q: 'Yılı değiştir ve çubukları izle. Sonra soruyu yanıtla: hangi işlem 10 yılda neredeyse hiç hızlanmadı?',
      mount(root, api) {
        const ops = LAT.filter(x => x.ns20 != null && ['l1', 'mm', 'zp', 'dc', 'sk', 'rd', 'ca'].includes(x.k));
        let y = 2010;
        const bars = h('div', { style: { display: 'grid', gap: '6px', margin: '8px 0' } });
        const tog = h('div', { class: 'simctl' });
        const b10 = h('button', { text: '2010 (Tablo)', 'aria-pressed': 'true', onclick: () => set(2010) }), b20 = h('button', { text: '2020 (Görselleştirme)', 'aria-pressed': 'false', onclick: () => set(2020) });
        tog.append(b10, b20);
        const rows = ops.map(o => { const bar = h('i', { style: { display: 'block', height: '10px', borderRadius: '5px', background: '#3cc6b4', transition: 'width .7s' } }); const val = h('small', { class: 'muted' }); bars.append(h('div', {}, h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '14px' } }, h('span', { text: o.n }), val), bar)); return { o, bar, val }; });
        function set(yy) { y = yy; b10.setAttribute('aria-pressed', String(y === 2010)); b20.setAttribute('aria-pressed', String(y === 2020)); b10.className = y === 2010 ? 'primary' : ''; b20.className = y === 2020 ? 'primary' : '';
          rows.forEach(({ o, bar, val }) => { const ns = y === 2010 ? o.ns : o.ns20; val.textContent = fmtNs(ns); bar.style.width = (6 + 94 * (Math.log10(ns) + 0.31) / 8.5).toFixed(1) + '%'; }); }
        set(2010);
        const opts = h('div', { class: 'opts' });
        [['Disk seek', false], ['Diskten 1 MB okuma', false], ['Kaliforniya → Hollanda → Kaliforniya paketi', true], ['Zippy ile 1 KB sıkıştırma', false]].forEach(([t, ok]) => {
          const b = h('button', { class: 'opt', text: t, onclick: () => { if (ok) { b.classList.add('right'); api.solved('Evet: kıtalar arası gidiş-dönüş ~150 ms’de kaldı; ışık hızını donanım yükseltmesiyle aşamazsın. Disk seek 10 ms → ~2 ms, diskten 1 MB okuma 30 ms → ~825 µs oldu.'); } else { b.classList.add('wrong'); api.fail('Bu işlem 2020’de belirgin biçimde hızlandı. Çubuğu en az değişeni bul.'); } } });
          opts.append(b);
        });
        root.append(tog, bars, h('p', { class: 'muted', text: 'Çubuklar logaritmik: her çentik 10 kat. Değerler değişse de sıralama aynı kalıyor.' }), opts);
      } },
    { id: 'doavoid', after: 'latency-conclusions', type: 'buckets', title: 'Yap mı, kaçın mı?', q: 'Gecikme sayılarından çıkan derslere göre her davranışı doğru kutuya koy.', buckets: ['Yap', 'Kaçın'],
      items: [{ text: 'Sık kullanılan veriyi bellekte tut', bucket: 0 }, { text: 'Gereksiz disk seek', bucket: 1 }, { text: 'İnternete göndermeden önce basit bir algoritmayla sıkıştır', bucket: 0 },
        { text: 'Her istekte başka kıtadaki veri merkezine senkron çağrı', bucket: 1 }, { text: 'Sıkıştırmayı “yavaştır” diye hiç kullanmamak', bucket: 1 }],
      explain: 'Bellek hızlı, disk yavaş; basit sıkıştırma ucuz; bölgeler arası trafik pahalı. Tasarımda bu sırayla düşün.' },
    { id: 'ha', after: 'high-availability', type: 'choice', title: 'Bir dokuz daha', q: 'Hizmetini %99,99’dan %99,999 kullanılabilirliğe çıkarırsan yıllık kesinti bütçen nasıl değişir?',
      options: ['Yarıya iner', 'Yaklaşık 10 kat azalır (52,6 dk → 5,26 dk)', 'Değişmez, sadece pazarlama farkı', '%0,009 azalır, yani fark edilmez'], answer: 1,
      explain: 'Kesinti = (1 − A) × süre. 0,0001’den 0,00001’e geçmek kesintiyi 10’a böler.' },
    { id: 'sla', after: 'sla', type: 'choice', title: 'SLA', q: 'Büyük bulut sağlayıcıları SLA’larını genelde hangi seviyede belirler?',
      options: ['%90 civarı', '%99 altı', '%99,9 veya üzeri', 'Her zaman %100'], answer: 2,
      explain: 'Büyük bulut sağlayıcıları %99,9 ve üzerini taahhüt eder. %100 (sıfır kesinti) pratikte vaat edilmez.' },
    { id: 'nines', after: 'nines-table', type: 'custom', title: 'Dokuz kaydırıcısı', q: 'Kaydırıcıyla dokuz sayısını değiştir, kesinti bütçesinin nasıl eridiğini gör. Sonra soruyu yanıtla.',
      mount(root, api) {
        const T = [['%99', '14,40 dk', '3,65 gün', 0.01], ['%99,9', '1,44 dk', '8,77 saat', 0.001], ['%99,99', '8,64 sn', '52,60 dk', 1e-4], ['%99,999', '864 ms', '5,26 dk', 1e-5], ['%99,9999', '86,40 ms', '31,56 sn', 1e-6]];
        const sl = h('input', { type: 'range', min: 0, max: 4, value: 0, step: 1, id: 'c2-nines', 'aria-label': 'Kullanılabilirlik' });
        const lab = h('b'), out = h('div', { class: 'simhud' });
        const bar = h('div', { style: { height: '18px', background: '#062a2f', borderRadius: '9px', border: '1px solid #1f5a60', overflow: 'hidden' } }, h('i', { style: { display: 'block', height: '100%', background: '#ff5d73', transition: 'width .5s' } }));
        const draw = () => { const r = T[+sl.value]; lab.textContent = r[0]; out.innerHTML = '';
          out.append(h('div', { class: 'stat' }, h('small', { text: 'Günlük kesinti' }), h('b', { text: r[1] })), h('div', { class: 'stat bad' }, h('small', { text: 'Yıllık kesinti' }), h('b', { text: r[2] })), h('div', { class: 'stat' }, h('small', { text: 'Formül' }), h('b', { style: { fontSize: '15px' }, text: `(1 − A) = ${String(r[3]).replace('.', ',')}` })));
          bar.firstChild.style.width = (100 * (Math.log10(r[3]) + 7) / 5).toFixed(0) + '%'; };
        sl.oninput = draw; draw();
        const qOpts = h('div', { class: 'opts' });
        [['~8,77 saat', true], ['~3,65 gün', false], ['~52,6 dakika', false], ['~1,44 dakika', false]].forEach(([t, ok]) => {
          const b = h('button', { class: 'opt', text: t, onclick: () => { if (ok) { b.classList.add('right'); api.solved('Doğru: 0,001 × 365,25 × 86.400 sn ≈ 31.558 sn ≈ 8,77 saat. (1,44 dk ise günlük bütçe.)'); } else { b.classList.add('wrong'); api.fail('Kaydırıcıyı %99,9’a getir ve “yıllık” kutusuna bak.'); } } });
          qOpts.append(b);
        });
        root.append(h('div', { class: 'sliders' }, h('label', {}, h('span', {}, 'Kullanılabilirlik: ', lab), sl)), out, h('p', { class: 'muted', text: 'Kırmızı çubuk: yıllık kesinti (log ölçek, her adım 10 kat).' }), bar,
          h('p', { style: { marginTop: '12px', fontWeight: 600 }, text: 'Soru: SLA’n %99,9. Yıllık kesinti bütçen ne kadar?' }), qOpts);
      } },
    { id: 'qpscalc', after: 'qps-dau', type: 'custom', title: 'Cıvıltı hesaplayıcısı (1/2)', q: 'Varsayımlar: 300M MAU, kullanıcıların %50’si her gün aktif, kişi başı günde 2 tweet, zirve ortalamanın 2 katı. Her kutuya sayıyı ve birimini gir.',
      mount: calcWidget([
        { label: 'DAU', given: 'MAU × günlük oran', truth: 150e6, dim: 'users', formula: '300M × 0,5', show: '150 milyon kişi', hint: 'aylık kullanıcıların yarısı.' },
        { label: 'Ortalama QPS', given: 'DAU × kişi başı tweet ÷ 86.400 sn', truth: 150e6 * 2 / 86400, dim: 'qps', formula: '150M × 2 ÷ 86.400', show: '3.500 istek/sn', hint: 'günlük toplam tweet sayısını bir gündeki saniyeye böl.' },
        { label: 'Peak QPS', given: 'zirve çarpanı × QPS', truth: 2 * 150e6 * 2 / 86400, dim: 'qps', formula: '2 × 3.500', show: '7.000 istek/sn', hint: 'ortalamanın iki katı.' },
      ], 'c2q', 'Harika: 150M DAU → ~3.500 QPS → zirvede ~7.000 QPS. 3.472 gibi tam sonuç yerine ~3.500 demek gayet yeterli.') },
    { id: 'storecalc', after: 'storage-estimation', type: 'custom', title: 'Cıvıltı hesaplayıcısı (2/2)', q: '150M DAU, kişi başı günde 2 tweet, tweet’lerin %10’u medya içerir, medya 1 MB, 5 yıl saklanır. Yalnızca medya depolamasını hesapla.',
      mount: calcWidget([
        { label: 'Günlük medya depolama', given: 'DAU × tweet × medya oranı × medya boyutu', truth: 30e12, dim: 'bytes', formula: '150M × 2 × 0,1 × 1 MB', show: '30 TB', hint: '30 milyon MB kaç TB eder? (1 TB ≈ 10^6 MB)' },
        { label: '5 yıllık medya depolama', given: 'günlük × 365 × 5', truth: 30e12 * 365 * 5, dim: 'bytes', formula: '30 TB × 365 × 5', show: '55 PB', hint: '54.750 TB ≈ kaç PB? (1 PB ≈ 1000 TB)' },
      ], 'c2s', 'Doğru: günde 30 TB, beş yılda ~55 PB. 64 B’lık id ve 140 B’lık metin bu devin yanında yuvarlama hatası kadar.') },
    { id: 'tips', after: 'estimation-tips', type: 'buckets', title: 'İyi alışkanlık mı, tuzak mı?', q: 'Mülakattaki davranışları doğru kutuya yerleştir.', buckets: ['İyi alışkanlık', 'Tuzak'],
      items: [{ text: '99987 / 9,1’i 100.000 / 10 diye yuvarlamak', bucket: 0 }, { text: 'Varsayımları tahtaya yazmak', bucket: 0 }, { text: 'Sonucu yalnızca “5” diye yazmak, birim koymamak', bucket: 1 },
        { text: 'Karmaşık bölmeyi tam yapmak için 3 dakika harcamak', bucket: 1 }, { text: 'QPS, peak, depolama, cache, sunucu sayısı hesaplarını önceden çalışmak', bucket: 0 }, { text: 'Süreci anlatmadan yalnızca sonucu söylemek', bucket: 1 }],
      explain: 'Yuvarla, varsayımları yaz, birimleri etiketle ve sık sorulan hesapları pratik et. Süreç sonuçtan önemlidir.' },
    { id: 'round', after: 'estimation-tips', type: 'choice', title: 'Yuvarlama refleksi', q: 'Mülakatta karşına “99.987 / 9,1” çıktı. En iyi hamle hangisi?',
      options: ['Uzun bölmeyi kâğıtta tam yapıp 10.987,58 bulmak', '100.000 / 10 diye yuvarlayıp ~10.000 demek', 'Hesabı atlayıp sonraki konuya geçmek', 'Telefonundan hesap makinesi açmak'], answer: 1,
      explain: 'Kesinlik beklenmez; yuvarlak sayılar zamanı düşünmeye ayırmanı sağlar.' },
    { id: 'flowsorder', after: 'flows', type: 'order', title: 'Kalıbı diz', q: 'Cıvıltı örneğindeki sırayı izle: önce trafik (DAU → QPS → peak), ardından depolama hesaplanıyor. Adımları bu sırayla diz.',
      items: ['Varsayımları topla ve yaz', 'DAU = MAU × günlük oran', 'QPS = DAU × işlem ÷ 86.400', 'Peak QPS = çarpan × QPS', 'Günlük depolama = DAU × işlem × oran × boyut', 'Uzun vade = günlük × 365 × yıl', 'Birimleri etiketle, mertebeyi yorumla'],
      explain: 'Her adım bir öncekinin sonucunu kullanır. Görev sekmesinde bu kalıbı üç farklı uygulama için yarışarak uygulayacaksın.' },
    { id: 'peak', after: 'trade', type: 'choice', title: 'Kapasite planı', q: 'Ortalama QPS 3.500, zirve 7.000. Sunucu sayısını hangi değere göre planlarsın?',
      options: ['Ortalamaya (3.500): zirve kısa sürer', 'Zirveye (~7.000): yoğun anda da ayakta kalmak için', 'Gecenin en düşük trafiğine', 'MAU sayısına'], answer: 1,
      explain: 'Trafik gün içinde dengeli değildir; kapasiteyi zirve yüke göre planla, yoksa en yoğun anda sistem çöker.' },
  ],
};
