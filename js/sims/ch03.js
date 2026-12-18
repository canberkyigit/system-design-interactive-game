// Seviye 3 görevi: Mülakat Arenası — 45 dakikalık sistem tasarımı mülakatı simülatörü.
// Kart oynayarak 4 adımı geç; her kartın dakika maliyeti var. Mülakatçı Defne her hamleye tepki verir.
// Kazanma: 4 adım bitti, ≤ 45 dk, ≥ 5/6 gereksinim keşfedildi, iki akış (yayınlama + okuma) doğru, skor ≥ 80, kırmızı bayrak ≤ 1.
import { el, fitCanvas, C } from '../ui.js';

const TOTAL = 45, RANGE = { 1: [3, 10], 2: [10, 15], 3: [10, 25], 4: [3, 5] }, TOLR = 2;
const STEP_NAME = { 1: 'Problemi anla, kapsamı belirle', 2: 'Üst seviye tasarım + onay', 3: 'Derinlemesine tasarım', 4: 'Kapanış' };
const SIGNAME = { collab: 'İş birliği', clarify: 'Netleştirme', design: 'Tasarım', comm: 'İletişim' };

const QUESTIONS = [
  { k: 'platform', q: 'Mobil mi, web mi, ikisi mi?', a: 'İkisi de: hem mobil uygulama hem web.', req: 'Mobil + web' },
  { k: 'features', q: 'En önemli özellikler neler?', a: 'Gönderi paylaşmak ve arkadaşların akışını görmek.', req: 'Paylaş + akış' },
  { k: 'order', q: 'Akış ters kronolojik mi, ağırlıklı mı sıralanıyor?', a: 'Basit tutalım: ters kronolojik.', req: 'Ters kronolojik' },
  { k: 'friends', q: 'Bir kullanıcının kaç arkadaşı olabilir?', a: 'En fazla 5000.', req: '5000 arkadaş' },
  { k: 'traffic', q: 'Trafik hacmi ne kadar?', a: '10 milyon günlük aktif kullanıcı (DAU).', req: '10M DAU' },
  { k: 'media', q: 'Akışta resim/video olabilir mi?', a: 'Evet, metnin yanında resim ve video da var.', req: 'Resim + video' },
  { k: 'growth', q: '3 ay, 6 ay ve 1 yıl sonra ölçek ne olacak?', a: 'Güzel soru. Bunu sen varsay.', assume: true },
  { k: 'stack', q: 'Tech stack ne, kullanabileceğim hazır servisler var mı?', a: 'Sen bir varsayım yap.', assume: true },
  { k: 'redis', q: 'Hangi Redis sürümünü kullanıyorsunuz?', a: 'Hmm… şu aşamada bunun tasarıma bir etkisi yok.', bad: true },
  { k: 'edgerank', q: 'Sıralama formülünün ağırlıkları tam olarak ne?', a: 'Akış zaten ters kronolojik; o detaya hiç girmeyelim.', bad: true },
];
// Bileşenler: k, etiket, kısa etiket, grid (col,row)
const COMP = {
  client: ['İstemci', 'İstemci', 0, 2], dns: ['DNS', 'DNS', 0, 0.9], cdn: ['CDN', 'CDN', 0, 4],
  lb: ['Load balancer', 'LB', 1, 2], web: ['Web sunucuları', 'Web', 2, 2],
  postsvc: ['Post Service', 'Post Svc', 3, 0], postcache: ['Post Cache', 'Post $', 4, 0], postdb: ['Post DB', 'Post DB', 5, 0],
  notif: ['Notification Svc', 'Bildirim', 3, 1], fanout: ['Fanout Service', 'Fanout', 3, 2], nfsvc: ['News Feed Svc', 'Feed Svc', 3, 3],
  nfcache: ['News Feed Cache', 'Feed $', 5, 3], graph: ['Graph DB', 'Graph DB', 2, 4], usercache: ['User Cache', 'User $', 4, 1], userdb: ['User DB', 'User DB', 5, 1],
  mq: ['Message Queue', 'Kuyruk', 4, 2], workers: ['Fanout Workers', 'Worker', 5, 2],
};
const PALETTE = ['client', 'dns', 'lb', 'web', 'postsvc', 'postcache', 'postdb', 'fanout', 'notif', 'nfsvc', 'nfcache'];
const TRAPS = [{ k: 'chain', n: 'Blockchain defteri' }, { k: 'cache3', n: 'Ekstra 3. cache katmanı' }];
const EDGES = [['client', 'dns'], ['client', 'lb'], ['lb', 'web'], ['web', 'postsvc'], ['postsvc', 'postcache'], ['postcache', 'postdb'], ['web', 'fanout'], ['fanout', 'nfcache'], ['web', 'notif'], ['web', 'nfsvc'], ['nfsvc', 'nfcache']];
const PUB = [['client', 'lb'], ['lb', 'web'], ['web', 'postsvc'], ['postsvc', 'postcache'], ['postcache', 'postdb'], ['web', 'fanout'], ['fanout', 'nfcache'], ['web', 'notif']];
const READ = [['client', 'lb'], ['lb', 'web'], ['web', 'nfsvc'], ['nfsvc', 'nfcache']];
const DEEP_FAN = { title: 'Fanout detayı', cost: 6, hops: [['auth', 'Web: authentication + rate limiting'], ['graph', '1 · Graph DB: arkadaş id’leri'], ['usercache', '2 · User Cache (+User DB): arkadaş verisi'], ['mq', '3 · Message Queue: işleri kuyruğa koy'], ['workers', '4 · Fanout Workers: işleri çek'], ['nfcache', '5 · News Feed Cache: akışlara yaz']],
  edges: [['fanout', 'graph', '1'], ['fanout', 'usercache', '2'], ['usercache', 'userdb', ''], ['fanout', 'mq', '3'], ['mq', 'workers', '4'], ['workers', 'nfcache', '5']], adds: ['graph', 'usercache', 'userdb', 'mq', 'workers'] };
const DEEP_READ = { title: 'Okuma yolu detayı', cost: 5, hops: [['lb', '1 · Load balancer'], ['auth', '2 · Web: auth + rate limiting'], ['nfsvc', '3 · News Feed Service'], ['nfcache', '4 · News Feed Cache: gönderi id’leri'], ['hyd', '5 · User Cache + Post Cache: tam veri'], ['cdn', '6 · Kullanıcıya dön; medya CDN’den']],
  edges: [['nfsvc', 'usercache', ''], ['nfsvc', 'postcache', ''], ['usercache', 'userdb', ''], ['client', 'cdn', '']], adds: ['usercache', 'userdb', 'cdn'] };
const WRAP = [
  { k: 'bottle', n: 'Darboğazları ve iyileştirmeleri söyle', sig: 'design', say: 'Evet, 5000 arkadaşa yayma pahalı; bunu fark etmen önemli.' },
  { k: 'recap', n: 'Tasarımı kısaca özetle', sig: 'comm', say: 'Teşekkürler, özet hafızamı tazeledi.' },
  { k: 'errors', n: 'Hata durumları: sunucu çökmesi, ağ kaybı', sig: 'design', say: 'İyi; bir worker ölürse ne olacağını düşünmüşsün.' },
  { k: 'ops', n: 'Operasyon: metrik, hata logları, rollout', sig: 'comm', say: 'Gözlemlenebilirliği unutmaman güzel.' },
  { k: 'scale', n: 'Sonraki ölçek: 10M → 100M kullanıcı', sig: 'design', say: 'Bir sonraki ölçek eğrisini düşünmek tam aradığım şey.' },
  { k: 'more', n: 'Daha çok vakit olsa yapacağın iyileştirmeler', sig: 'design', say: 'Not aldım.' },
];

export default function mount(host, api) {
  const style = el('style', { text: `.c3-grid{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}.c3-card{display:flex;flex-direction:column;align-items:flex-start;gap:0;text-align:left;font-size:14px;padding:.4em .75em;min-height:44px;border:1.5px solid transparent;background:#124a51;border-radius:12px;max-width:100%}
.c3-card small{color:var(--muted);font-size:12px}.c3-card.trap{}.c3-card.done{opacity:.4}.c3-card:hover{border-color:var(--coral)}
.c3-h{font-size:13px;color:var(--coral2);font-weight:700;margin-top:6px;text-transform:uppercase;letter-spacing:.04em}
.c3-say{display:flex;gap:10px;align-items:flex-start;background:#f4ead512;border:1px solid #f4ead540;border-radius:14px;padding:10px 12px;margin:10px 0;min-height:3.2em}.c3-say b{color:var(--gold);flex:none}
.c3-bars{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:6px 12px;margin:4px 0 8px}.c3-bar small{display:flex;justify-content:space-between;color:var(--muted);font-size:12px}.c3-bar i{display:block;height:8px;border-radius:5px;background:#0d3b41;overflow:hidden}.c3-bar i span{display:block;height:100%;background:var(--teal);transition:width .4s}
.c3-rep{display:grid;gap:8px}.c3-rrow{display:grid;grid-template-columns:minmax(0,170px) minmax(0,1fr) auto;gap:8px;align-items:center;font-size:14px}.c3-track{position:relative;height:14px;background:#0d3b41;border-radius:7px}.c3-track .rg{position:absolute;top:0;bottom:0;background:#5ee6a833;border:1px dashed #5ee6a8;border-radius:7px}.c3-track .ac{position:absolute;top:3px;height:8px;border-radius:4px}
@media(max-width:560px){.c3-rrow{grid-template-columns:minmax(0,1fr) auto}.c3-rrow .c3-track{grid-column:1/-1;order:3}}` });
  const hud = el('div', { class: 'simhud' });
  const bars = el('div', { class: 'c3-bars' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Beyaz tahta ve mülakat saati' });
  const say = el('div', { class: 'c3-say', 'aria-live': 'polite' });
  const cards = el('div');
  const log = el('div', { class: 'log' });
  host.append(style, hud, bars, cv, say, cards, log);

  let st, raf = 0, destroyed = false, moodT = 0;
  function reset() {
    st = { min: 0, step: 1, stepStart: { 1: 0 }, dur: {}, sig: { collab: 0, clarify: 0, design: 0, comm: 0 }, flags: [], disc: new Set(), asked: new Set(), pending: 0,
      board: new Set(), edges: [], buyIn: false, estAsked: false, est: false, useCase: false, think: 0, hints: 0, multi: false, prio: false, deepFan: false, deepRead: false, auth: false,
      wrap: new Set(), over: false, won: false, mood: 'neutral', t: 0, msg: [], deep: null, timeBonus: 0, pkts: [] };
    log.textContent = '';
    talk('Hoş geldin. Ben Defne. Senden bir news feed sistemi tasarlamanı istiyorum. 45 dakikamız var; nereden başlamak istersin?', 'neutral');
    note('Mülakat başladı. Saat çalışıyor: her kartın bir dakika maliyeti var.');
    render();
  }
  function note(m) { st.msg.push(m); log.textContent = st.msg.slice(-8).join('\n'); log.scrollTop = 1e9; }
  function talk(m, mood) { say.innerHTML = ''; say.append(el('b', { text: 'Defne:' }), el('span', { text: m })); if (mood) { st.mood = mood; moodT = 3.5; } }
  function sig(k, v) { st.sig[k] = Math.max(0, st.sig[k] + v); }
  function flag(reason) { st.flags.push(reason); st.mood = 'frown'; moodT = 4; note('⚑ Kırmızı bayrak: ' + reason); }
  function spend(m) { st.min = Math.round((st.min + m) * 100) / 100; if (st.min > TOTAL && !st.over) { st.over = true; st.dur[st.step] = st.min - st.stepStart[st.step]; talk('Maalesef süremiz doldu. Değerlendirmeyi yapacağım.', 'frown'); note('⏱ 45 dakika aşıldı.'); report(true); return false; } return true; }
  const has = (a, b) => st.edges.some(e => e[0] === a && e[1] === b);
  const flowOk = F => F.every(([a, b]) => has(a, b));
  function addComp(k) {
    if (st.board.has(k)) return 0;
    st.board.add(k); let n = 0;
    EDGES.forEach(([a, b]) => { if ((a === k || b === k) && st.board.has(a) && st.board.has(b) && !has(a, b)) { st.edges.push([a, b, '']); n++; } });
    return n;
  }
  function score() { return Math.max(0, Math.min(100, Math.round(Object.values(st.sig).reduce((a, b) => a + b, 0) + st.timeBonus - 10 * st.flags.length))); }

  // ---------- Kart oynama ----------
  function play(c) {
    if (st.over || st.deep) return;
    if (!spend(c.cost)) { render(); return; }
    try { c.run(); } catch (e) { console.error(e); }
    render();
  }
  const card = (n, cost, run, opt = {}) => ({ n, cost, run, ...opt });

  function stepCards() {
    const s = st.step, L = [];
    if (s === 1) {
      QUESTIONS.forEach(q => L.push(card('Sor: ' + q.q, 1, () => {
        st.asked.add(q.k);
        if (q.bad) { sig('clarify', -3); talk(q.a, 'frown'); note('Gereksiz detay sorusu (−3 netleştirme).'); return; }
        sig('clarify', 4);
        if (q.assume) { st.pending++; talk(q.a + ' Varsayımını not etmeyi unutma.', 'neutral'); note('“Sen varsay” cevabı geldi.'); }
        else { st.disc.add(q.k); talk(q.a, 'happy'); note(`✔ Gereksinim: ${q.req} (${st.disc.size}/6)`); }
      }, { done: st.asked.has(q.k) })));
      L.push(card('Varsayımı tahtaya yaz', 0.5, () => { st.pending--; sig('clarify', 3); talk('Güzel, varsayımı tahtada görüyorum. İleride döneriz.', 'happy'); note('Varsayım yazıldı.'); }, { done: st.pending <= 0 }));
      L.push(card('Hemen çizmeye başla!', 1, () => { flag('Gereksinimleri netleştirmeden çözüme atladın'); talk('Dur bir saniye… Daha neyi tasarladığımızı konuşmadık bile.', 'frown'); }, { trap: true }));
    } else if (s === 2) {
      PALETTE.forEach(k => L.push(card('Çiz: ' + COMP[k][0], 0.5, () => {
        const n = addComp(k); if (n) spend(n * 0.25);
        note(`Tahtaya ${COMP[k][0]} çizildi${n ? ` (+${n} bağlantı)` : ''}.`);
        const msgs = { postsvc: 'Gönderiler nereye yazılacak?', fanout: 'Fanout ne demek, biraz açar mısın?', nfsvc: 'Okuma tarafı da önemli, evet.', notif: 'Bildirimleri unutmaman güzel.' };
        if (msgs[k]) talk(msgs[k], 'neutral');
        if (flowOk(PUB) && !st._pubSaid) { st._pubSaid = true; talk('Yayınlama akışı mantıklı görünüyor.', 'happy'); note('✔ Yayınlama (feed publishing) akışı tamam.'); }
        if (flowOk(READ) && !st._readSaid) { st._readSaid = true; talk('Okuma akışı da tamam görünüyor.', 'happy'); note('✔ Akış okuma (news feed building) tamam.'); }
      }, { done: st.board.has(k) })));
      TRAPS.forEach(t => L.push(card('Çiz: ' + t.n, 0.5, () => { st[t.k] = true; sig('design', -5); flag('Over-engineering: ' + t.n); talk('Buna gerçekten ihtiyacımız var mı? Trade-off’u ne?', 'frown'); }, { done: st[t.k], trap: true })));
      L.push(card('Peçete hesabı gerekli mi? (sor)', 0.5, () => { st.estAsked = true; talk('Evet, 10M DAU için kabaca bir bakalım.', 'happy'); }, { done: st.estAsked || st.est }));
      L.push(card('Peçete hesabı yap', 3, () => { st.est = true; sig('comm', st.estAsked ? 4 : 1); talk(st.estAsked ? 'Sesli düşünmen ve önce sorman çok iyiydi.' : 'Hmm, bu hesaba ihtiyaç olup olmadığını önce sorabilirdin.', st.estAsked ? 'happy' : 'neutral'); note(`Peçete hesabı (${st.estAsked ? '+4' : '+1'} iletişim).`); }, { done: st.est }));
      L.push(card('Somut use case yürüt', 2, () => { st.useCase = true; sig('design', 3); talk('Peki 5000 arkadaşı olan biri paylaşınca ne olacak? Bunu derinleşirken konuşalım.', 'happy'); note('Use case yürütüldü; bir edge case ortaya çıktı (+3 tasarım).'); }, { done: st.useCase }));
      L.push(card('Geri bildirim iste', 1, () => {
        if (flowOk(PUB) || flowOk(READ)) { st.buyIn = true; sig('collab', 6); talk('Bu taslak bana uygun. Anlaştık, derinleşebiliriz.', 'happy'); note('✔ Onay (buy-in) alındı.'); }
        else talk('Henüz tahtada uçtan uca bir akış göremiyorum; önce bir yolu tamamla.', 'neutral');
      }, { done: st.buyIn }));
    } else if (s === 3) {
      L.push(card('Bileşenleri birlikte önceliklendir', 1, () => { st.prio = true; sig('collab', 3); talk('Bence en kritik iki konu: yayınlamada fanout ve akışı okuma.', 'happy'); }, { done: st.prio }));
      L.push(card('Fanout detayını çiz', DEEP_FAN.cost, () => startDeep(DEEP_FAN, 'deepFan'), { done: st.deepFan, need: flowOk(PUB) ? '' : 'Önce yayınlama akışını kur' }));
      L.push(card('Okuma yolunu çiz', DEEP_READ.cost, () => startDeep(DEEP_READ, 'deepRead'), { done: st.deepRead, need: flowOk(READ) ? '' : 'Önce okuma akışını kur' }));
      L.push(card('Sıralama algoritmasına (EdgeRank) dal', 8, () => {
        talk('İlginç… ama bu bana ölçeklenebilir bir sistem tasarlayıp tasarlayamayacağını göstermiyor.', 'frown'); note('8 dakika sinyalsiz detay.');
        if (st.min - st.stepStart[3] > RANGE[3][1]) flag('Derinleşmede zamanı gereksiz detaya harcadın');
      }, { trap: true }));
    } else if (s === 4) {
      WRAP.forEach(w => L.push(card(w.n, 1, () => { st.wrap.add(w.k); sig(w.sig, 3); talk(w.say, 'happy'); }, { done: st.wrap.has(w.k) })));
      L.push(card('“Tasarımım kusursuz, geliştirilecek bir şey yok.”', 1, () => { flag('“Tasarımım kusursuz” dedin'); talk('Her tasarımın geliştirilecek bir yanı vardır…', 'frown'); }, { trap: true, done: st.flags.some(f => f.includes('kusursuz')) }));
      L.push(card('“Sanırım bitti, teşekkürler.”', 0.5, () => { flag('Mülakatçı bitti demeden mülakatı bitirdin'); talk('Bitti mi? Ben henüz öyle bir şey demedim.', 'frown'); }, { trap: true, done: st.flags.some(f => f.includes('bitirdin')) }));
    }
    return L;
  }
  function globalCards() {
    return [
      card('Sesli düşün', 0, () => { st.think++; if (st.think <= 5) sig('comm', 2); talk(['Mantığını duymak hoşuma gidiyor.', 'Anladım, devam et.', 'Evet, takip ediyorum.'][st.think % 3], 'happy'); }),
      card('Sessizce düşün', 3, () => { sig('comm', -4); talk('…', 'frown'); note('3 dakika sessizlik (−4 iletişim).'); }, { trap: true }),
      card('İpucu iste', 1, () => { st.hints++; if (st.hints <= 2) sig('collab', 2); talk(hintText(), 'neutral'); }),
      card('Birden çok yaklaşım öner', 2, () => { st.multi = true; sig('design', 3); talk('İki seçeneği karşılaştırman güzel; hangisini neden seçtiğini de söyle.', 'happy'); }, { done: st.multi || st.step === 1 || st.step === 4 }),
    ];
  }
  function hintText() {
    if (st.step === 1) return `Gereksinimleri netleştir: platform, özellikler, sıralama, arkadaş sayısı, trafik, medya… Şu an ${st.disc.size}/6.`;
    if (st.step === 2) { const miss = [...new Set([...PUB, ...READ].flat())].filter(k => !st.board.has(k)).map(k => COMP[k][0]); return miss.length ? 'Tahtada eksik: ' + miss.join(', ') + '.' : (st.buyIn ? 'Derinleşmeye geçebilirsin.' : 'Benden geri bildirim iste.'); }
    if (st.step === 3) return 'En kritik iki yol: fanout ile yayınlama ve akışı okuma.';
    return 'Darboğazlar, özet, hata durumları, operasyon, sonraki ölçek…';
  }
  function startDeep(D, key) {
    st.deep = { D, key, k: 0 };
    talk(`${D.title}: adımları doğru sırayla göster.`, 'neutral');
  }
  function nextStep() {
    if (st.over || st.deep) return;
    const s = st.step;
    st.dur[s] = Math.round((st.min - st.stepStart[s]) * 100) / 100;
    if (s === 1) {
      if (st.disc.size < 3) flag('Yeterli netleştirme yapmadan tasarıma geçtin');
      if (st.pending > 0) { sig('clarify', -5); note('Yazılmayan varsayım (−5 netleştirme).'); }
      talk('Tamam, gereksinimler netleşti gibi. Üst seviyede nasıl bir tasarım düşünüyorsun?', 'neutral');
    } else if (s === 2) {
      if (!st.buyIn) { flag('Onay (buy-in) almadan derinleşmeye geçtin'); talk('Hmm, taslak hakkında henüz anlaşmamıştık ama devam edelim.', 'frown'); }
      else talk('Harika. Hangi bileşenlere odaklanalım?', 'neutral');
    } else if (s === 3) talk('Son birkaç dakikamız var. Eklemek istediğin bir şey var mı?', 'neutral');
    const [lo, hi] = RANGE[s], ok = st.dur[s] >= lo - TOLR && st.dur[s] <= hi + TOLR; st.timeBonus += ok ? 5 : -5;
    note(`Adım ${s} bitti: ${fmtMin(st.dur[s])} (öneri ${lo}–${hi} dk) → ${ok ? '+5' : '−5'} zaman.`);
    st.step++; st.stepStart[st.step] = st.min; render();
  }
  function finishInterview() {
    if (st.over) return;
    const s = 4; st.dur[s] = Math.round((st.min - st.stepStart[s]) * 100) / 100;
    const [lo, hi] = RANGE[s], ok = st.dur[s] >= lo - TOLR && st.dur[s] <= hi + TOLR; st.timeBonus += ok ? 5 : -5;
    note(`Adım 4 bitti: ${fmtMin(st.dur[s])} → ${ok ? '+5' : '−5'} zaman.`);
    st.over = true; st.step = 5; talk('Süremiz bu kadar. Teşekkürler, çok keyifli bir sohbetti!', 'happy');
    report(false);
  }
  const fmtMin = m => (Math.round(m * 10) / 10).toString().replace('.', ',') + ' dk';

  // ---------- Karne ----------
  function report(timeout) {
    const sc = score(), pubOk = flowOk(PUB), readOk = flowOk(READ);
    const conds = [
      ['4 adımın tamamı bitti', !timeout && st.step === 5],
      ['45 dakika içinde', st.min <= TOTAL],
      [`Gereksinim keşfi ≥ 5/6 (senin: ${st.disc.size})`, st.disc.size >= 5],
      ['Yayınlama akışı doğru', pubOk], ['Okuma akışı doğru', readOk],
      [`Sinyal skoru ≥ 80 (senin: ${sc})`, sc >= 80],
      [`Kırmızı bayrak ≤ 1 (senin: ${st.flags.length})`, st.flags.length <= 1],
    ];
    const won = conds.every(c => c[1]);
    cards.innerHTML = '';
    const rep = el('div', { class: 'c3-rep' });
    rep.append(el('h3', { text: won ? 'Karne: GÜÇLÜ EVET' : 'Karne: henüz değil', style: { margin: '8px 0 0', color: won ? C.good : C.coral } }));
    for (let s = 1; s <= 4; s++) {
      const [lo, hi] = RANGE[s], d = st.dur[s]; const tr = el('div', { class: 'c3-track' });
      const X = m => (100 * m / 30).toFixed(1) + '%';
      tr.append(el('i', { class: 'rg', style: { left: X(lo), width: X(hi - lo) } }));
      if (d != null) tr.append(el('i', { class: 'ac', style: { left: '0', width: X(Math.min(30, d)), background: d >= lo - TOLR && d <= hi + TOLR ? C.good : C.bad } }));
      rep.append(el('div', { class: 'c3-rrow' }, el('span', { text: `${s}. ${STEP_NAME[s]}` }), tr, el('b', { text: d == null ? '—' : `${fmtMin(d)} / ${lo}–${hi}` })));
    }
    rep.append(el('p', { class: 'muted', style: { margin: 0, fontSize: '13px' }, text: 'Yeşil kesikli alan: önerilen süre aralığı (ölçek 0–30 dk). Çubuk: senin harcadığın.' }));
    const ul = el('ul', { class: 'kp' }); conds.forEach(([t, ok]) => ul.append(el('li', { style: { color: ok ? C.good : C.bad }, text: (ok ? '✓ ' : '✗ ') + t }))); rep.append(ul);
    if (st.flags.length) { const fl = el('ul', { class: 'kp' }); st.flags.forEach(f => fl.append(el('li', { text: '⚑ ' + f }))); rep.append(el('b', { text: 'Kırmızı bayraklar:' }), fl); }
    rep.append(el('div', { class: 'simctl' }, el('button', { class: 'primary', text: '↺ Yeni mülakat', onclick: reset })));
    cards.append(rep);
    note(won ? '★ Güçlü bir değerlendirme aldın!' : 'Değerlendirme yeterli değil; karneye bak ve yeniden dene.');
    if (won && !st.won) { st.won = true; api.win(`Defne’nin notu: “Güçlü evet.” Skor ${sc}/100, ${st.flags.length} kırmızı bayrak, ${fmtMin(st.min)}.`); }
    drawHud();
  }

  // ---------- Arayüz ----------
  function drawHud() {
    const s = Math.min(4, st.step), [lo, hi] = RANGE[s], inStep = st.min - (st.stepStart[s] ?? st.min);
    const stat = (l, v, c = '') => el('div', { class: 'stat ' + c }, el('small', { text: l }), el('b', { text: v }));
    hud.innerHTML = '';
    hud.append(stat('Saat', `${fmtMin(st.min)} / 45`, st.min > 40 ? 'bad' : ''), stat(`Adım ${s}/4 süresi`, st.over ? '—' : `${fmtMin(inStep)} (${lo}–${hi})`, !st.over && inStep > hi + TOLR ? 'bad' : ''),
      stat('Gereksinim', `${st.disc.size}/6`, st.disc.size >= 5 ? 'good' : ''), stat('Sinyal skoru', `${score()}`, score() >= 80 ? 'good' : ''), stat('Kırmızı bayrak', String(st.flags.length), st.flags.length > 1 ? 'bad' : st.flags.length ? '' : 'good'));
    bars.innerHTML = '';
    Object.entries(st.sig).forEach(([k, v]) => bars.append(el('div', { class: 'c3-bar' }, el('small', {}, el('span', { text: SIGNAME[k] }), el('span', { text: String(v) })), el('i', {}, el('span', { style: { width: Math.min(100, v / 35 * 100) + '%' } })))));
  }
  function render() {
    drawHud();
    if (st.over) return;
    cards.innerHTML = '';
    if (st.deep) return renderDeep();
    const mk = c => {
      const dis = c.done || !!c.need;
      return el('button', { class: 'c3-card' + (c.done ? ' done' : ''), disabled: dis, title: c.need || '', onclick: () => play(c) },
        el('span', { text: c.n }), el('small', { text: c.need ? c.need : `${String(c.cost).replace('.', ',')} dk` }));
    };
    const sc = stepCards();
    const main = sc.filter(c => !c.n.startsWith('Çiz: ') || st.step !== 2), draw = st.step === 2 ? sc.filter(c => c.n.startsWith('Çiz: ')) : [];
    cards.append(el('div', { class: 'c3-h', text: `Adım ${st.step}: ${STEP_NAME[st.step]}` }));
    if (draw.length) { cards.append(el('div', { class: 'muted', style: { fontSize: '13px' }, text: 'Tahtaya çiz (her kutu 0,5 dk, her bağlantı 0,25 dk):' }), el('div', { class: 'c3-grid' }, draw.map(mk))); }
    cards.append(el('div', { class: 'c3-grid' }, main.map(mk)));
    cards.append(el('div', { class: 'c3-h', text: 'Her an oynanabilir' }), el('div', { class: 'c3-grid' }, globalCards().map(mk)));
    const nav = el('div', { class: 'simctl' });
    if (st.step < 4) nav.append(el('button', { class: 'primary', text: `Adım ${st.step + 1}’e geç ›`, onclick: nextStep }));
    else nav.append(el('button', { class: 'primary', text: 'Sözü Defne’ye bırak: “Başka sorunuz var mı?”', onclick: finishInterview }));
    nav.append(el('button', { class: 'ghost', text: '↺ Baştan', onclick: reset }));
    cards.append(nav);
  }
  function renderDeep() {
    const { D, k } = st.deep;
    cards.append(el('div', { class: 'c3-h', text: D.title + ` — sıradaki adım ${k + 1}/${D.hops.length}` }), el('p', { class: 'muted', style: { margin: '2px 0' }, text: 'Doğru sırayla dokun. Yanlış dokunuş +0,5 dk.' }));
    const order = D.hops.map((_, i) => i).sort((a, b) => ((a * 5 + 2) % D.hops.length) - ((b * 5 + 2) % D.hops.length));
    const g = el('div', { class: 'c3-grid' });
    order.forEach(i => {
      const done = i < k;
      const b = el('button', { class: 'c3-card' + (done ? ' done' : ''), disabled: done, onclick: () => {
        if (i === st.deep.k) {
          st.deep.k++; note('✔ ' + D.hops[i][1]);
          if (D.hops[i][0] === 'auth') st.auth = true;
          if (st.deep.k >= D.hops.length) {
            D.adds.forEach(c => st.board.add(c)); D.edges.forEach(([a, b2, lb]) => { if (!has(a, b2)) st.edges.push([a, b2, lb]); });
            st[st.deep.key] = true; sig('design', 10); st.deep = null;
            talk(D === DEEP_FAN ? 'Kuyrukla yayma işini web isteğinden ayırmak çok yerinde. Güzel!' : 'Okuma tarafı da net: önceden hazırlanmış cache’ten hızlıca topluyoruz.', 'happy');
          }
          render();
        } else { b.animate && b.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 300); if (spend(0.5)) { talk('Hmm, o adım biraz sonra gelmiyor mu?', 'neutral'); drawHud(); } else render(); }
      } }, el('span', { text: D.hops[i][1].replace(/^\d · /, '') }), el('small', { text: done ? '✓' : '' }));
      g.append(b);
    });
    const ol = el('ol', { class: 'kp' }); D.hops.slice(0, k).forEach(hp => ol.append(el('li', { text: hp[1] })));
    cards.append(g, ol);
  }

  // ---------- Çizim ----------
  let ctx, W, H, narrow = false;
  const resize = () => { const w = cv.clientWidth || 600; narrow = w < 600; ({ ctx, w: W, h: H } = fitCanvas(cv, narrow ? 1.25 : .5, narrow ? 560 : 520)); };
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();
  const F = (s, w = 600) => `${w} ${Math.round(s)}px Rubik, sans-serif`;
  function pos(k) {
    const [, , c, r] = COMP[k], top = 54, bot = narrow ? 58 : 50, pad = narrow ? 8 : 14;
    if (!narrow) return { x: pad + 55 + c * (W - 2 * pad - 110) / 5, y: top + 26 + r * (H - top - bot - 52) / 4 };
    return { x: pad + 34 + r * (W - 2 * pad - 68) / 4, y: top + 22 + c * (H - top - bot - 44) / 5 };
  }
  function face(x, y, r) {
    const m = st.mood;
    ctx.fillStyle = '#f4ead5'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#3a2a20'; ctx.beginPath(); ctx.arc(x, y - r * .25, r * 1.02, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.fillStyle = '#062a2f'; ctx.beginPath(); ctx.arc(x - r * .35, y, r * .1, 0, 7); ctx.arc(x + r * .35, y, r * .1, 0, 7); ctx.fill();
    ctx.strokeStyle = '#062a2f'; ctx.lineWidth = 2; ctx.beginPath();
    if (m === 'happy') ctx.arc(x, y + r * .2, r * .35, .15 * Math.PI, .85 * Math.PI); else if (m === 'frown') ctx.arc(x, y + r * .65, r * .3, 1.15 * Math.PI, 1.85 * Math.PI); else { ctx.moveTo(x - r * .28, y + r * .45); ctx.lineTo(x + r * .28, y + r * .45); }
    ctx.stroke();
  }
  function drawFrame() {
    ctx.clearRect(0, 0, W, H);
    // tahta
    ctx.fillStyle = '#e9f1ee'; ctx.globalAlpha = .06; ctx.fillRect(6, 46, W - 12, H - 76); ctx.globalAlpha = 1;
    ctx.strokeStyle = '#2b6d73'; ctx.lineWidth = 1.5; ctx.strokeRect(6, 46, W - 12, H - 76);
    // üst bant: saat + adım + Defne
    const cr = 17, cx = 26, cy = 24;
    ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, cr, 0, 7); ctx.stroke();
    const cols = { 1: C.blue, 2: C.teal, 3: C.coral, 4: C.gold };
    for (let s = 1; s <= Math.min(4, st.step); s++) {
      const a0 = (st.stepStart[s] || 0) / TOTAL, a1 = (st.dur[s] != null ? st.stepStart[s] + st.dur[s] : st.min) / TOTAL;
      ctx.strokeStyle = cols[s]; ctx.beginPath(); ctx.arc(cx, cy, cr, -Math.PI / 2 + a0 * Math.PI * 2, -Math.PI / 2 + Math.min(1, a1) * Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = C.sand; ctx.font = F(11, 700); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(Math.floor(st.min), cx, cy);
    ctx.textAlign = 'left'; ctx.font = F(narrow ? 12 : 14, 700); ctx.fillStyle = C.sand;
    ctx.fillText(st.step <= 4 ? (narrow ? `Adım ${st.step}/4` : `Adım ${st.step}: ${STEP_NAME[st.step]}`) : 'Mülakat bitti', cx + cr + 12, cy - 6);
    ctx.font = F(narrow ? 11 : 12, 500); ctx.fillStyle = C.muted;
    ctx.fillText(st.step <= 4 ? `öneri ${RANGE[st.step][0]}–${RANGE[st.step][1]} dk · toplam 45 dk` : `${(Math.round(st.min * 10) / 10)} dk sürdü`, cx + cr + 12, cy + 10);
    face(W - 26, 24, 17);
    ctx.textAlign = 'right'; ctx.fillStyle = C.muted; ctx.font = F(11, 600); ctx.fillText('Defne', W - 50, 24);
    // kırmızı bayraklar
    st.flags.forEach((_, i) => { const x = W - 100 - i * 18, y = 10; ctx.strokeStyle = C.sand; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 26); ctx.stroke(); ctx.fillStyle = C.bad; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 13, y + 6); ctx.lineTo(x, y + 12); ctx.fill(); });
    // gereksinim çipleri (adım 1) ya da tahta
    if (st.board.size === 0) {
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.font = F(narrow ? 12 : 14, 600);
      let y = 60; ctx.fillStyle = C.gold; ctx.fillText('Tahtadaki notlar', 18, y); y += 22; ctx.font = F(narrow ? 12 : 14, 500);
      QUESTIONS.filter(q => st.disc.has(q.k)).forEach(q => { ctx.fillStyle = C.good; ctx.fillText('• ' + q.req, 18, y); y += 20; });
      const asm = QUESTIONS.filter(q => q.assume && st.asked.has(q.k)).length - st.pending;
      for (let i = 0; i < asm; i++) { ctx.fillStyle = C.coral2; ctx.fillText('• Varsayım ' + (i + 1) + (i === 0 ? ' (büyüme)' : ' (tech stack)'), 18, y); y += 20; }
      if (st.disc.size === 0 && !asm) { ctx.fillStyle = '#2b6d73'; ctx.fillText('Boş tahta. Önce soru sor, cevapları buraya yazalım.', 18, y); }
    } else drawBoard();
    // alt zaman çizgisi
    const ty = H - 18, tx0 = 10, tx1 = W - 10, X = m => tx0 + (tx1 - tx0) * Math.min(m, TOTAL) / TOTAL;
    ctx.fillStyle = '#0d3b41'; ctx.fillRect(tx0, ty - 5, tx1 - tx0, 10);
    for (let s = 1; s <= Math.min(4, st.step); s++) { const a = st.stepStart[s] || 0, b = st.dur[s] != null ? a + st.dur[s] : st.min; ctx.fillStyle = cols[s]; ctx.fillRect(X(a), ty - 5, Math.max(1, X(b) - X(a)), 10); }
    ctx.fillStyle = C.sand; ctx.fillRect(X(st.min) - 1, ty - 9, 2, 18);
    ctx.fillStyle = C.muted; ctx.font = F(10, 500); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('45 dk', tx1, ty - 7);
  }
  function drawBoard() {
    const bw = narrow ? Math.min(74, (W - 20) / 5 - 6) : Math.min(124, (W - 30) / 6 - 14), bh = narrow ? 30 : 34;
    const pub = flowOk(PUB), read = flowOk(READ);
    st.edges.forEach(([a, b, lb]) => {
      if (!st.board.has(a) || !st.board.has(b)) return;
      const p = pos(a), q = pos(b), deep = lb !== '' || ['graph', 'usercache', 'userdb', 'mq', 'workers', 'cdn'].includes(b);
      ctx.strokeStyle = deep ? C.violet : '#3d7c82'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      if (lb) { const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2; ctx.fillStyle = C.violet; ctx.beginPath(); ctx.arc(mx, my, 8, 0, 7); ctx.fill(); ctx.fillStyle = '#062a2f'; ctx.font = F(10, 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lb, mx, my); }
    });
    // paketler
    if (!api.reduced()) {
      const paths = [];
      if (pub) paths.push([['client', 'lb', 'web', 'postsvc', 'postcache', 'postdb'], C.coral], [['client', 'lb', 'web', 'fanout', st.deepFan ? 'mq' : 'nfcache', ...(st.deepFan ? ['workers', 'nfcache'] : [])], C.coral]);
      if (read) paths.push([['client', 'lb', 'web', 'nfsvc', 'nfcache'], C.good]);
      if (paths.length && Math.random() < .04) { const [p, c] = paths[Math.floor(Math.random() * paths.length)]; st.pkts.push({ p, c, i: 0, t: 0 }); }
    }
    st.pkts = st.pkts.filter(k => k.i < k.p.length - 1);
    st.pkts.forEach(k => { const a = pos(k.p[k.i]), b = pos(k.p[k.i + 1]); ctx.fillStyle = k.c; ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * k.t, a.y + (b.y - a.y) * k.t, 4, 0, 7); ctx.fill(); });
    [...st.board].forEach(k => {
      const p = pos(k), name = narrow || bw < 110 ? COMP[k][1] : COMP[k][0];
      ctx.fillStyle = '#0d3b41'; ctx.strokeStyle = ['graph', 'usercache', 'userdb', 'mq', 'workers', 'cdn'].includes(k) ? C.violet : (k === 'web' && st.auth ? C.gold : C.teal); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(p.x - bw / 2, p.y - bh / 2, bw, bh, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.sand; ctx.font = F(narrow ? 10 : 12, 600); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(name, p.x, p.y + (k === 'web' && st.auth ? -5 : 0));
      if (k === 'web' && st.auth) { ctx.fillStyle = C.gold; ctx.font = F(9, 600); ctx.fillText(narrow ? 'auth+RL' : 'auth + rate limit', p.x, p.y + 9); }
    });
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.font = F(11, 600);
    ctx.fillStyle = pub ? C.good : C.muted; ctx.fillText((pub ? '✓' : '○') + ' Yayınlama', 14, H - 30);
    ctx.fillStyle = read ? C.good : C.muted; ctx.fillText((read ? '✓' : '○') + ' Okuma', 104, H - 30);
  }
  let last = performance.now();
  function frame(now) {
    if (destroyed) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now; st.t += dt;
    if (moodT > 0) { moodT -= dt; if (moodT <= 0 && !st.over) st.mood = 'neutral'; }
    st.pkts.forEach(k => { k.t += dt * 2.4; if (k.t >= 1) { k.t = 0; k.i++; } });
    try { drawFrame(); } catch (e) { /* çizim hatası oyunu durdurmasın */ }
  }
  reset();
  raf = requestAnimationFrame(frame);
  return () => { destroyed = true; cancelAnimationFrame(raf); ro.disconnect(); };
}
