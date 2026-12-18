// Seviye 16 görevi: Final mülakat simülatörü. (A) Önceki 15 seviyenin sorularından karışık sınav,
// (B) rastgele bir ürün için 4 adımlı mülakat çerçevesi turu. İkisi de geçilince Baş Mimar takımyıldızı yanar.
import { el, fitCanvas, C } from '../ui.js';
import { LEVELS } from '../levels-meta.js';

const pad = n => String(n).padStart(2, '0');
const rnd = n => Math.floor(Math.random() * n);
const shuf = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = rnd(i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const EXAM_N = 15, PASS = 0.7, CLOCK = 45, TRUST_MIN = 50;
const GOAL = 'İki turu da geç: (A) önceki 15 seviyeden karışık sınavda en az %70 (15 soruda 11 doğru), (B) rastgele bir ürün için 4 adımlı mülakat çerçevesini 45 dakikayı aşmadan ve mülakatçı güvenini 50’nin altına düşürmeden tamamla. Turların sırası serbest.';

const STEPS = [
  { n: 'Problemi anla, kapsamı belirle', s: 'Kapsam', range: '3–10 dk', budget: 10, cost: 2 },
  { n: 'Üst seviye tasarım öner, onay al', s: 'Üst seviye', range: '10–15 dk', budget: 15, cost: 3 },
  { n: 'Derinlemesine tasarım', s: 'Derin dalış', range: '10–25 dk', budget: 25, cost: 5 },
  { n: 'Toparla (wrap-up)', s: 'Kapanış', range: '3–5 dk', budget: 5, cost: 1 },
];
const GENERIC = [
  ['Varsayımlarını yaz ve mülakatçıyla teyit et', 'Ölçek beklentisini sor: 3, 6 ve 12 ay sonra kaç kullanıcı?', 'Kullanabileceğimiz mevcut servisler ve teknoloji yığını ne?'],
  ['Taslağı göster, mülakatçıdan erken geri bildirim iste', 'Bir iki somut kullanım senaryosunu kutular üzerinde yürüt'],
  ['Hangi bileşene odaklanacağını mülakatçıyla birlikte seç', 'Darboğazları ve kaynak tahminlerini tartış'],
  ['Tasarımı kısaca özetle (recap)', 'Hata senaryolarını konuş: sunucu çökmesi, ağ kaybı', 'Bir sonraki ölçek: 1M’den 10M kullanıcıya ne değişir?', 'Metrikler, loglar ve dağıtım (rollout) planını an'],
];
const FLAGS = [
  [{ t: 'Hiç soru sormadan hemen çözüme atla', why: 'Kırmızı bayrak: gereksinimi anlamadan cevaba atlamak. Hızlı cevap bonus puan getirmez.' },
    { t: 'Kapsamı sormadan 1 milyar kullanıcı varsay', why: 'Varsayım yapacaksan önce sor, sonra yaz. Ölçeği mülakatçıyla birlikte netleştir.' }],
  [{ t: 'Hiç konuşmadan bütün diyagramı tek başına çiz', why: 'Mülakatçı takım arkadaşındır: sesli düşün, erken geri bildirim iste.' },
    { t: '“İleride lazım olur” diye her bileşeni ekle', why: 'Over-engineering: trade-off’ları yok sayan gereksiz karmaşıklık kırmızı bayraktır.' }],
  [{ t: 'Önemsiz bir algoritmanın ayrıntısına 15 dakika harca', why: 'Detay sinyal değildir. Ölçeklenebilirliği gösteren konulara odaklan.' },
    { t: 'Mülakatçının itirazını dinlemeden kendi çözümünde ısrar et', why: 'İnatçılık kırmızı bayraktır: geri bildirime açık ol, seçenekleri tart.' }],
  [{ t: '“Tasarımım kusursuz, iyileştirilecek bir şey yok” de', why: 'Her tasarımın darboğazı vardır; eleştirel bakışını göstermek bu adımın amacı.' },
    { t: 'Mülakatçı “bitti” demeden toparlanıp kalk', why: 'Bitti sanma: son dakikaları özet, hata senaryoları ve iyileştirmeler için kullan.' }],
];
// Kitaptaki ürün bölümlerinden: her adım için 3 ürüne özgü doğru hamle
const PRODUCTS = [
  { name: 'URL kısaltıcı', lv: 8, prompt: 'Uzun adresleri kısa bağlantılara çeviren bir servis tasarla.', c: [
    ['Nasıl çalışmalı: uzun URL → kısa takma ad, tıklayınca yönlendirme mi?', 'Günde kaç yeni URL? Okuma/yazma oranı yaklaşık kaç?', 'Kısa URL ne kadar kısa olmalı, hangi karakterler kullanılabilir?'],
    ['İki uç nokta: kısaltma için POST, yönlendirme için GET (301 mi 302 mi?)', 'Peçete hesabı: 10 yılda kaç kayıt ve ne kadar depolama?', 'İlk taslak: <kısa URL, uzun URL> çiftlerini bir hash tablosunda tut'],
    ['Hash + çakışma çözümü ile base62 dönüşümünü karşılaştır', 'Benzersiz ID üretici + base62 (Seviye 7 ile bağ)', 'Kısa → uzun eşlemesi için okuma cache’i'],
    ['Kötüye kullanıma karşı rate limiter (Seviye 4)', 'Web katmanını stateless tutup yatay ölçekle', 'Tıklama analitiği için veri topla'],
  ] },
  { name: 'Chat sistemi', lv: 12, prompt: 'Bire bir ve grup sohbeti destekleyen bir mesajlaşma uygulaması tasarla.', c: [
    ['Bire bir mi, grup mu? Grup üye sınırı kaç?', 'Mobil mi web mi? Günlük aktif kullanıcı kaç?', 'Mesaj uzunluğu sınırı ve sohbet geçmişi ne kadar saklanacak?'],
    ['İstemci–sunucu bağlantısı için WebSocket', 'Stateless (giriş, profil) ve stateful (sohbet) servisleri ayır', 'Mesaj geçmişi için key-value store öner'],
    ['Service discovery (ör. Zookeeper) ile istemciye uygun chat sunucusunu seç', 'Heartbeat ile çevrimiçi durumu (presence) yönet', 'Çoklu cihaz senkronu: cihaz başına son okunan mesaj ID’si'],
    ['Chat sunucusu çökerse istemci başka sunucuya yeniden bağlansın', 'Medya dosyaları için ayrı depolama ve sıkıştırma', 'Uçtan uca şifreleme ihtimalini an'],
  ] },
  { name: 'News feed', lv: 11, prompt: 'Arkadaşların gönderilerini gösteren bir haber akışı sistemi tasarla.', c: [
    ['Akış sırası ters kronolojik mi?', 'Kullanıcı başına arkadaş sınırı ve günlük aktif kullanıcı kaç?', 'Gönderilerde metin, resim, video var mı?'],
    ['İki akış: gönderi yayınlama ve akış oluşturma', 'API: gönderi paylaş ve akışı getir uç noktaları', 'Post, fanout ve bildirim servislerini kutu olarak çiz'],
    ['Fanout on write mı, on read mı? Ünlüler için hibrit', 'Cache’i katmanlara ayır: akış, içerik, sosyal graf, etkileşim, sayaçlar', 'Fanout’u kuyruk ve worker’larla asenkron yap'],
    ['Veritabanını replikasyon ve sharding ile ölçekle', 'Önemli metrikleri izle: QPS, akış yenileme gecikmesi', 'Web katmanını stateless tut'],
  ] },
  { name: 'Bildirim sistemi', lv: 10, prompt: 'Push, SMS ve e-posta gönderebilen bir bildirim sistemi tasarla.', c: [
    ['Hangi türler: push, SMS, e-posta?', 'Gerçek zamanlı mı, kabul edilebilir gecikme ne?', 'Günde kaç push, SMS ve e-posta gönderilecek?'],
    ['Bildirim servisi + üçüncü taraf iletim servisleri', 'Her bildirim türü için ayrı mesaj kuyruğu', 'Cihaz token’ları ve iletişim bilgileri için veritabanı'],
    ['Yeniden deneme ve aynı bildirimi iki kez göndermemek için tekrar kontrolü', 'Kullanıcı tercihleri ve bildirimden çıkma (opt-out)', 'Kullanıcıya bildirim yağdırmamak için rate limiting'],
    ['Tasarımı özetle: üç bildirim türü, bileşenleri ayıran mesaj kuyrukları', 'Kuyruk birikimini ve iletim başarısını metriklerle nasıl izleyeceğini anlat', 'Günlük bildirim sayısı 10 katına çıkarsa kuyruk ve worker’lar nasıl ölçeklenir?'],
  ] },
  { name: 'Web crawler', lv: 9, prompt: 'Arama motoru için web sayfalarını toplayan bir crawler tasarla.', c: [
    ['Amaç ne: arama indekslemesi mi, veri madenciliği mi?', 'Ayda kaç sayfa toplanacak?', 'Yalnızca HTML mi? Yeni ve güncellenen sayfalar da mı?'],
    ['Tohum URL’ler → URL frontier → indirici → ayrıştırıcı', '“İçerik görüldü mü?” ve “URL görüldü mü?” kontrolleri', 'URL’leri IP adresine çevirmek için DNS çözümleyici ekle'],
    ['Nezaket: host başına ayrı kuyruk ve bekleme', 'Önceliklendirme: sayfa önemine göre kuyruklar', 'Örümcek tuzakları ve robots.txt kuralları'],
    ['Veritabanını replikasyon ve sharding ile ölçekle', 'JavaScript ile üretilen sayfalar için sunucu tarafı render', 'Spam ve düşük kaliteli sayfaları filtrele'],
  ] },
  { name: 'Otomatik tamamlama', lv: 13, prompt: 'Arama kutusu için yazarken öneri gösteren bir sistem tasarla.', c: [
    ['Eşleşme yalnızca sorgunun başından (önek) mi?', 'Kaç öneri dönmeli, neye göre sıralanmalı?', 'Yazım hatası düzeltme ya da çok dil desteği gerekiyor mu?'],
    ['Veri toplama servisi ve sorgu servisi olarak iki parça', 'İlk taslak: sorgu frekans tablosu', 'Peçete hesabı: saniyede kaç istek?'],
    ['Trie: her düğümde en popüler k sonucu önbellekle', 'Önek uzunluğunu sınırla', 'Trie’yi her istekte değil, periyodik olarak yeniden kur'],
    ['Çok dil desteği (trie’de Unicode)', 'Ülkeye göre farklı trie’ler', 'Trend (gerçek zamanlı) sorgular için hızlı güncelleme'],
  ] },
  { name: 'Video platformu', lv: 14, prompt: 'Video yüklenip izlenebilen bir video paylaşım platformu tasarla.', c: [
    ['Yükleme ve izleme mi? Hangi çözünürlükler?', 'Günlük aktif kullanıcı ve azami video boyutu?', 'Bulut servislerini kullanabilir miyiz?'],
    ['Videolar CDN’den, meta veri API sunucularından', 'Yükleme akışı: orijinal depolama → transcoding → CDN', 'Peçete hesabıyla CDN maliyetini göster'],
    ['Transcoding’i DAG ile paralel adımlara böl', 'Ön imzalı URL ile doğrudan yükleme', 'Popüler videolar CDN’den, az izlenenler kendi sunucularından'],
    ['Telif ihlali ya da yasa dışı içerikli videoları kaldırma (takedown) sürecini an', 'Canlı yayını ayrı bir konu olarak an', 'API katmanını stateless ölçekle'],
  ] },
  { name: 'Bulut sürücü', lv: 15, prompt: 'Dosya yükleme, indirme ve cihazlar arası senkron sunan bir bulut sürücü tasarla.', c: [
    ['Temel özellikler: yükle, indir, senkronize et, paylaş?', 'Dosya boyutu sınırı ve günlük aktif kullanıcı?', 'Şifreleme ve sürüm geçmişi gerekli mi?'],
    ['Tek sunucuyla başla, sonra blok depolamaya geç', 'Blok sunucuları + meta veri DB + bildirim servisi', 'Çakışma: ilk işlenen kazanır, diğeri çakışan kopya olur'],
    ['Delta senkronu: yalnızca değişen blokları gönder', 'Değişiklik bildirimi için long polling', 'Meta veri için güçlü tutarlılık'],
    ['İstemciden doğrudan bulut depolamaya yükleme seçeneğini tartış', 'Çevrimiçi/çevrimdışı mantığını ayrı bir servise taşı', 'Tasarım ve teknoloji seçimlerinin trade-off’larını konuş'],
  ] },
];

export default function mount(host, api) {
  const card = host.parentElement;
  try {
    const g = card && card.querySelector('.goal');
    if (g) { g.textContent = ''; g.append(el('b', { text: 'Hedef:' }), ' ' + GOAL); }
    const t = card && card.querySelector('h2');
    if (t) t.textContent = 'Final mülakat simülatörü: Bilgi Takımyıldızı';
  } catch (e) { /* başlık değiştirilemezse oyun yine çalışır */ }

  const st = {
    lit: {}, // seviye → 1 doğru, -1 yanlış
    exam: null, qi: 0, right: 0, answered: false, examDone: false, examPassed: false, attempts: 0, loaded: false, srcCount: 0,
    fw: { phase: 'order', ord: [], prod: null, step: 0, hand: [], used: 0, stepUsed: 0, stepOk: 0, trust: 100, stepsDone: 0, done: false, failed: '' },
    won: false, tab: 'A',
  };
  const titles = {};
  LEVELS.forEach(l => { titles[l.id] = l.t; });

  // ---------- iskelet ----------
  const hud = el('div', { class: 'simhud' });
  const stat = (lbl) => { const b = el('b', { text: '–' }); const s = el('div', { class: 'stat' }, el('small', { text: lbl }), b); hud.append(s); return { s, b }; };
  const hExam = stat('Sınav'), hFw = stat('Çerçeve'), hClock = stat('Mülakat saati'), hTrust = stat('Güven');
  const cv = el('canvas', { class: 'simcanvas', role: 'img', 'aria-label': 'Önceki 15 seviyeyi temsil eden yıldızlar; doğru cevaplar yıldızları yakar' });
  const tabs = el('div', { class: 'simctl', role: 'tablist' });
  const bA = el('button', { role: 'tab', text: 'A · Karışık sınav', onclick: () => setTab('A') });
  const bB = el('button', { role: 'tab', text: 'B · 4 adım çerçevesi', onclick: () => setTab('B') });
  tabs.append(bA, bB);
  const pA = el('div', { class: 'ix' }), pB = el('div', { class: 'ix' });
  const fin = el('div');
  host.append(hud, cv, tabs, pA, pB, fin);

  function setTab(k) { st.tab = k; pA.hidden = k !== 'A'; pB.hidden = k !== 'B'; bA.setAttribute('aria-selected', String(k === 'A')); bB.setAttribute('aria-selected', String(k === 'B')); bA.className = k === 'A' ? 'primary' : 'ghost'; bB.className = k === 'B' ? 'primary' : 'ghost'; }

  function drawHud() {
    const n = st.exam ? st.exam.length : EXAM_N, need = Math.ceil(n * PASS);
    hExam.b.textContent = st.exam ? `${st.right}/${n}` : '…';
    hExam.s.className = 'stat' + (st.examPassed ? ' good' : st.examDone ? ' bad' : '');
    hExam.s.querySelector('small').textContent = `Sınav (geçme ≥ ${need})`;
    const f = st.fw;
    hFw.b.textContent = f.done ? 'tamam' : f.phase === 'order' ? `sıra ${f.ord.length}/4` : `${f.stepsDone}/4 adım`;
    hFw.s.className = 'stat' + (f.done ? ' good' : f.failed ? ' bad' : '');
    hClock.b.textContent = `${f.used}/${CLOCK} dk`;
    hClock.s.className = 'stat' + (f.used > CLOCK ? ' bad' : '');
    hTrust.b.textContent = String(f.trust);
    hTrust.s.className = 'stat' + (f.trust < TRUST_MIN ? ' bad' : f.trust >= 80 ? ' good' : '');
    dirty = true;
  }

  // ---------- takımyıldız ----------
  let W = 600, H = 300, ctx = null, raf = 0, dirty = true;
  const dots = Array.from({ length: 40 }, () => [Math.random(), Math.random(), Math.random()]);
  function resize() {
    const narrow = (host.clientWidth || 600) < 560;
    const r = fitCanvas(cv, narrow ? 0.7 : 0.34, 340); ctx = r.ctx; W = r.w; H = r.h; dirty = true;
  }
  function starPos(i) {
    const a = -Math.PI / 2 + i * 2 * Math.PI / 15;
    return [W / 2 + Math.cos(a) * W * 0.42, H / 2 + Math.sin(a) * H * 0.38];
  }
  function draw(t) {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#031417'; ctx.fillRect(0, 0, W, H);
    dots.forEach(([x, y, s]) => { ctx.fillStyle = `rgba(244,234,213,${0.15 + 0.25 * s})`; ctx.fillRect(x * W, y * H, 1.5, 1.5); });
    const cx = W / 2, cy = H / 2, small = W < 500;
    // yanmış yıldızlar arası çizgiler
    const litIdx = []; for (let i = 0; i < 15; i++) if (st.lit[i + 1] === 1) litIdx.push(i);
    ctx.strokeStyle = 'rgba(255,209,102,.45)'; ctx.lineWidth = 1.5;
    if (litIdx.length > 1) { ctx.beginPath(); litIdx.forEach((i, k) => { const [x, y] = starPos(i); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); }
    if (st.won) { ctx.strokeStyle = 'rgba(94,230,168,.35)'; litIdx.forEach(i => { const [x, y] = starPos(i); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke(); }); }
    for (let i = 0; i < 15; i++) {
      const [x, y] = starPos(i), s = st.lit[i + 1];
      const tw = api.reduced() ? 1 : 0.8 + 0.2 * Math.sin(t / 380 + i * 1.7);
      const r = (s === 1 ? 7 : 4.5) * (small ? 0.85 : 1);
      if (s === 1) { ctx.fillStyle = `rgba(255,209,102,${0.18 * tw})`; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, 7); ctx.fill(); }
      ctx.fillStyle = s === 1 ? C.gold : s === -1 ? C.bad : '#3d6f73';
      ctx.globalAlpha = s === 1 ? tw : 0.9;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = s === 1 ? C.sand : C.muted; ctx.font = `${small ? 11 : 12}px Rubik, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x, y + r + 13);
    }
    // merkez: çerçeve halkası + Baş Mimar yıldızı
    const R = Math.min(W, H) * 0.16;
    for (let k = 0; k < 4; k++) {
      ctx.strokeStyle = k < st.fw.stepsDone ? C.teal : '#1f5a60'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2 + k * Math.PI / 2 + 0.08, -Math.PI / 2 + (k + 1) * Math.PI / 2 - 0.08); ctx.stroke();
    }
    const glow = st.won ? 1 : 0.25;
    ctx.fillStyle = st.won ? C.good : '#2b6d73'; ctx.globalAlpha = glow;
    ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? R * 0.28 : R * 0.6; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = C.sand; ctx.font = `600 ${small ? 11 : 13}px Rubik, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(st.won ? 'Baş Mimar' : '16', cx, cy + R + 18);
  }
  function loop(t) { if (dirty || !api.reduced()) { draw(t || 0); dirty = false; } raf = requestAnimationFrame(loop); }
  const ro = new ResizeObserver(() => resize());
  ro.observe(host);
  resize();
  raf = requestAnimationFrame(loop);

  // ---------- A: karışık sınav ----------
  let bank = {}; // seviye → soru listesi
  function buildExam() {
    const lvls = shuf(Object.keys(bank).map(Number).filter(n => bank[n].length));
    const used = new Set(), out = [];
    lvls.slice(0, EXAM_N).forEach(n => { const k = rnd(bank[n].length); used.add(n + ':' + k); out.push([n, k]); });
    const rest = shuf(lvls.flatMap(n => bank[n].map((_, k) => [n, k])).filter(([n, k]) => !used.has(n + ':' + k)));
    while (out.length < EXAM_N && rest.length) out.push(rest.pop());
    return shuf(out).map(([n, k]) => {
      const q = bank[n][k];
      const keep = q.options.some(o => /hepsi|yukarıdaki|ikisi de/i.test(o));
      const idx = keep ? q.options.map((_, i) => i) : shuf(q.options.map((_, i) => i));
      return { lv: n, q: q.q, options: idx.map(i => q.options[i]), answer: idx.indexOf(q.answer), explain: q.explain || '' };
    });
  }
  function startExam() {
    st.exam = buildExam(); st.qi = 0; st.right = 0; st.answered = false; st.examDone = false; st.attempts++;
    drawHud(); renderA();
  }
  function renderA() {
    pA.innerHTML = '';
    pA.append(el('div', { class: 'ixhead', text: 'Tur A · Karışık sınav' }));
    if (!st.loaded) { pA.append(el('p', { class: 'muted', text: 'Arşivden önceki seviyelerin soruları getiriliyor…' })); return; }
    if (!st.exam.length) { pA.append(el('p', { text: 'Soru bankası bulunamadı. Sayfayı yerel bir sunucu üzerinden açtığından emin ol.' })); return; }
    const n = st.exam.length, need = Math.ceil(n * PASS);
    if (st.examDone) {
      const pct = Math.round(st.right / n * 100);
      pA.append(el('div', { class: 'verdict', text: st.examPassed ? `Sınav geçildi: ${st.right}/${n} (%${pct}).` : `${st.right}/${n} (%${pct}). Geçmek için en az ${need} doğru gerekiyor.` }));
      const miss = st.exam.filter(q => q.got === false);
      if (miss.length) {
        pA.append(el('p', { class: 'muted', text: 'Tekrar etmen önerilen seviyeler:' }));
        const p = el('p');
        [...new Set(miss.map(q => q.lv))].sort((a, b) => a - b).forEach(lv => p.append(el('a', { class: 'chip', href: '#seviye-' + lv, target: '_blank', rel: 'noopener', text: `Seviye ${lv} · ${titles[lv] || ''}` })));
        pA.append(p);
      }
      pA.append(el('div', { class: 'simctl' }, el('button', { class: st.examPassed ? 'ghost' : 'primary', text: st.examPassed ? 'Yeni bir sınav çöz' : 'Yeni sınavla tekrar dene', onclick: startExam }),
        !st.fw.done ? el('button', { class: st.examPassed ? 'primary' : 'ghost', text: 'Tur B’ye geç ›', onclick: () => setTab('B') }) : null));
      return;
    }
    const q = st.exam[st.qi];
    pA.append(el('p', { class: 'muted', text: `Soru ${st.qi + 1}/${n} · doğru ${st.right} · geçmek için ${need}` }));
    pA.append(el('p', {}, el('span', { class: 'chip', text: `Seviye ${q.lv} · ${titles[q.lv] || ''}` })));
    pA.append(el('div', { class: 'q', text: q.q }));
    const opts = el('div', { class: 'opts' });
    const fb = el('div', { class: 'fb', hidden: true });
    q.options.forEach((o, i) => opts.append(el('button', { class: 'opt', text: o, onclick: (e) => answer(i, e.currentTarget, opts, fb) })));
    pA.append(opts, fb);
  }
  function answer(i, btn, opts, fb) {
    if (st.answered) return;
    const q = st.exam[st.qi]; st.answered = true;
    const ok = i === q.answer; q.got = ok;
    [...opts.children].forEach((b, k) => { b.disabled = true; if (k === q.answer) b.classList.add('right'); });
    if (!ok) btn.classList.add('wrong');
    if (ok) { st.right++; st.lit[q.lv] = 1; } else if (st.lit[q.lv] !== 1) st.lit[q.lv] = -1;
    fb.hidden = false; fb.className = 'fb ' + (ok ? 'ok' : 'no'); fb.textContent = '';
    fb.append(el('b', { text: ok ? 'Doğru! ' : 'Yanlış. ' }), q.explain + ' ');
    if (!ok) fb.append(el('a', { href: '#seviye-' + q.lv, target: '_blank', rel: 'noopener', text: `Seviye ${q.lv}’e dön ↗` }));
    const last = st.qi >= st.exam.length - 1;
    pA.append(el('div', { class: 'simctl' }, el('button', { class: 'primary', text: last ? 'Sonucu gör' : 'Sonraki soru ›', onclick: () => {
      if (last) { st.examDone = true; st.examPassed = st.right >= Math.ceil(st.exam.length * PASS); check(); } else st.qi++;
      st.answered = false; renderA(); drawHud();
    } })));
    drawHud();
  }

  // ---------- B: 4 adım çerçevesi ----------
  let ordPool = shuf([0, 1, 2, 3]);
  function newInterview(note) {
    const f = st.fw;
    let p; do { p = PRODUCTS[rnd(PRODUCTS.length)]; } while (PRODUCTS.length > 1 && f.prod && p === f.prod);
    Object.assign(f, { phase: 'deck', prod: p, step: 0, used: 0, stepUsed: 0, stepOk: 0, trust: 100, stepsDone: 0, done: false, failed: '' });
    dealHand(); if (typeof note === 'string') f.note = note; drawHud(); renderB();
  }
  function dealHand() {
    const f = st.fw, k = f.step, p = f.prod;
    const spec = p.c[k].map(t => ({ t, step: k }));
    const gen = { t: GENERIC[k][rnd(GENERIC[k].length)], step: k };
    const d = k === 2 ? 0 : 2;
    const other = { t: p.c[d][rnd(3)], step: d };
    const flag = Object.assign({ flag: true, step: -1 }, FLAGS[k][rnd(2)]);
    f.hand = shuf([...spec, gen, other, flag]).map(c => Object.assign({ used: false }, c));
    f.stepUsed = 0; f.stepOk = 0; f.note = '';
  }
  function play(c) {
    const f = st.fw, k = f.step, cost = STEPS[k].cost;
    if (c.used || f.failed || f.done) return;
    c.used = true;
    f.used += cost; f.stepUsed += cost;
    if (c.step === k) { f.stepOk++; c.res = 'ok'; f.note = `İyi hamle (+${cost} dk).`; }
    else if (c.flag) { f.trust -= 20; c.res = 'bad'; f.note = `${c.why} (güven −20, +${cost} dk)`; }
    else {
      f.trust -= 10; c.res = 'bad';
      f.note = c.step > k ? `Bu bir Adım ${c.step + 1} (${STEPS[c.step].s}) hamlesi: henüz erken. Önce ${STEPS[k].s} adımını bitir. (güven −10)`
        : `Bu Adım ${c.step + 1}’in (${STEPS[c.step].s}) işiydi; şimdi geri dönmek zaman kaybettirir. (güven −10)`;
    }
    if (f.used > CLOCK) f.failed = 'Süre doldu: 45 dakikayı aştın. Hamle seçerken saati ve adım bütçelerini gözet.';
    else if (f.trust < TRUST_MIN) f.failed = 'Mülakatçının güveni 50’nin altına düştü. Kırmızı bayraklardan ve yanlış adımdaki hamlelerden kaçın.';
    drawHud(); renderB();
  }
  function endStep() {
    const f = st.fw, k = f.step;
    if (f.stepOk < 3) return;
    let extra = '';
    if (f.stepUsed > STEPS[k].budget) { f.trust -= 10; extra = ` Bu adıma ${f.stepUsed} dk harcadın, önerilen üst sınır ${STEPS[k].budget} dk (güven −10).`; }
    f.stepsDone++;
    if (f.trust < TRUST_MIN) { f.failed = 'Mülakatçının güveni 50’nin altına düştü.'; drawHud(); renderB(); return; }
    if (k === 3) {
      f.done = true; f.phase = 'done'; f.note = `Mülakat ${f.used} dakikada bitti, güven ${f.trust}.${extra}`;
      check();
    } else { f.step++; dealHand(); f.note = `Adım ${k + 1} tamam.${extra}`; }
    drawHud(); renderB();
  }
  function renderB() {
    const f = st.fw;
    pB.innerHTML = '';
    pB.append(el('div', { class: 'ixhead', text: 'Tur B · 4 adımlı mülakat çerçevesi' }));
    if (f.phase === 'order') {
      pB.append(el('div', { class: 'q', text: 'Önce çerçeveyi hatırla: dört adımı mülakattaki sırasıyla seç.' }));
      const done = el('ol', { class: 'kp' });
      f.ord.forEach(k => done.append(el('li', { text: `${STEPS[k].n} · ${STEPS[k].range}` })));
      pB.append(done);
      const pool = el('div', { class: 'pool' });
      ordPool.filter(k => !f.ord.includes(k)).forEach(k => pool.append(el('button', { class: 'token', text: STEPS[k].n, onclick: (e) => {
        if (k === f.ord.length) { f.ord.push(k); f.note = ''; if (f.ord.length === 4) { newInterview('Sıra doğru. Toplam yaklaşık 45 dakika; en büyük dilim derin dalışta. Şimdi gerçek bir soru geliyor.'); return; } }
        else { e.currentTarget.classList.add('wrong'); f.note = `“${STEPS[k].n}” ${k > f.ord.length ? 'daha sonra gelir' : 'zaten geçti'}. Kapsamı anlamadan tasarlamak, taslak olmadan derine dalmak kırmızı bayraktır.`; }
        drawHud(); renderB();
      } })));
      pB.append(pool);
      if (f.note) pB.append(el('div', { class: 'fb no', text: f.note }));
      pB.append(el('p', { class: 'muted' }, 'Hatırlamıyorsan: ', el('a', { href: '#seviye-3', target: '_blank', rel: 'noopener', text: 'Seviye 3 · Mülakat çerçevesi ↗' })));
      return;
    }
    const p = f.prod;
    pB.append(el('div', { class: 'verdict' }, el('b', { text: 'Mülakatçı: ' }), `“${p.prompt}”`, ' ',
      el('a', { href: '#seviye-' + p.lv, target: '_blank', rel: 'noopener', text: `(Seviye ${p.lv} · ${titles[p.lv] || p.name} ↗)` })));
    const pills = el('div', { class: 'simctl' });
    STEPS.forEach((s, k) => pills.append(el('span', { class: 'chip', style: k < f.stepsDone ? { borderColor: C.good, color: C.good } : k === f.step && !f.done ? { borderColor: C.gold, color: C.gold } : {}, text: `${k + 1}. ${s.s} · ${s.range}` })));
    pB.append(pills);
    if (f.done) {
      pB.append(el('div', { class: 'fb ok', text: `Çerçeve turu tamam. ${f.note}` }));
      pB.append(el('div', { class: 'simctl' }, el('button', { class: 'ghost', text: 'Başka bir ürünle tekrar oyna', onclick: () => newInterview() }),
        !st.examPassed ? el('button', { class: 'primary', text: 'Tur A’ya geç ›', onclick: () => setTab('A') }) : null));
      return;
    }
    const k = f.step;
    pB.append(el('div', { class: 'q', text: `Adım ${k + 1}: ${STEPS[k].n}. Bu adıma ait hamleleri seç (en az 3). Her hamle ${STEPS[k].cost} dk; adım bütçesi en fazla ${STEPS[k].budget} dk.` }));
    pB.append(el('p', { class: 'muted', text: `Bu adımda: ${f.stepUsed} dk · doğru hamle ${f.stepOk}/3` }));
    const hand = el('div', { class: 'opts' });
    f.hand.forEach(c => {
      const b = el('button', { class: 'opt' + (c.res === 'ok' ? ' right' : c.res === 'bad' ? ' wrong' : ''), text: c.t, disabled: c.used || !!f.failed, onclick: () => play(c) });
      hand.append(b);
    });
    pB.append(hand);
    if (f.note) pB.append(el('div', { class: 'fb ' + (/güven −/.test(f.note) ? 'no' : 'ok'), text: f.note }));
    if (f.failed) {
      pB.append(el('div', { class: 'fb no', text: f.failed }));
      pB.append(el('div', { class: 'simctl' }, el('button', { class: 'primary', text: '↺ Yeni mülakat (başka ürün)', onclick: () => newInterview() })));
      return;
    }
    pB.append(el('div', { class: 'simctl' }, el('button', { class: 'primary', text: k === 3 ? 'Mülakatı bitir ✓' : 'Adımı bitir ›', disabled: f.stepOk < 3, onclick: endStep })));
  }

  // ---------- kazanma ----------
  function check() {
    if (st.won || !st.examPassed || !st.fw.done) { drawHud(); return; }
    st.won = true; drawHud();
    const pct = Math.round(st.right / st.exam.length * 100);
    fin.innerHTML = '';
    fin.append(el('div', { class: 'verdict', text: 'Yolculuğun burada bitmiyor: okuma listesinden bir kaynak seç, oyundaki seviyesine bağla ve her hafta bir tasarımı 45 dakikada çöz. Practice makes perfect.' }));
    api.win(`Baş Mimar takımyıldızı yandı! Sınav %${pct}, çerçeve turu ${st.fw.used} dk ve güven ${st.fw.trust} ile tamam.`);
  }

  // ---------- veri yükleme ----------
  setTab('A'); renderA(); renderB(); drawHud();
  let alive = true;
  const ids = Array.from({ length: 15 }, (_, i) => i + 1);
  Promise.allSettled(ids.map(n => fetch(`data/ch${pad(n)}.json`).then(r => (r.ok ? r.json() : null)))).then(res => {
    if (!alive) return;
    res.forEach((r, i) => {
      const d = r.status === 'fulfilled' ? r.value : null;
      const qs = d && Array.isArray(d.quiz) ? d.quiz.filter(q => q && q.q && Array.isArray(q.options) && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length) : [];
      if (qs.length) { bank[ids[i]] = qs; if (d.title_tr) titles[ids[i]] = d.title_tr; }
    });
    st.srcCount = Object.keys(bank).length;
    if (!st.srcCount && Array.isArray(api.data.quiz)) bank = { 16: api.data.quiz };
    st.loaded = true;
    startExam();
  });

  /* test kancası */ host._c16 = { get st() { return st; }, answer: (i) => { const b = pA.querySelectorAll('.opts .opt')[i]; if (b) b.click(); }, next: () => { const b = pA.querySelector('.simctl .primary'); if (b) b.click(); }, setTab, renderB };

  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); delete host._c16; };
}
