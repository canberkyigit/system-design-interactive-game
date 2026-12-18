// Seviye 2 görevi: Kapasite Kâhini — peçete hesabı yarışı.
// 5 tur × 100 puan: 3 tahmin senaryosu (5 adım × 20), 1 Gecikme Refleksi (sıralama), 1 Sezgi turu (2'nin kuvvetleri + "ne kadar sürer?").
// Kazanma: toplam ≥ 400 ve birim hatası = 0.
import { el, fitCanvas, C } from '../ui.js';
import { UNITS, DIM_TR, parseNum, fmtTR, fmtBytes, LAT, fmtNs, humanScale } from '../levels/ch02.js';

const TOL = 0.25, PEAK = 2, SEC_DAY = 86400, SCEN_SEC = 120, REFLEX_SEC = 30, QUIZ_SEC = 75;
const SCEN = [
  { name: 'Cıvıltı', what: 'kısa mesaj', act: 'gönderi', MAU: 300e6, daily: 0.5, per: 2, media: 0.1, mb: 1, years: 5 },
  { name: 'Fotoğrafçık', what: 'fotoğraf paylaşımı', act: 'paylaşım', MAU: 100e6, daily: 0.4, per: 3, media: 0.5, mb: 2, years: 3 },
  { name: 'SesliNot', what: 'sesli mesaj', act: 'not', MAU: 50e6, daily: 0.6, per: 5, media: 0.2, mb: 0.5, years: 10 },
];
const ROUNDS = [{ t: 'scen', i: 0 }, { t: 'reflex' }, { t: 'scen', i: 1 }, { t: 'quiz' }, { t: 'scen', i: 2 }];
const SHORT = { ca: 'CA → Hollanda → CA paketi', rm: 'Bellekten 1 MB okuma', rd: 'Diskten 1 MB okuma', rn: 'Ağdan 1 MB okuma', dc: 'DC içi gidiş-dönüş', nw: '1 Gbps ağda 2 KB', zp: 'Zippy 1 KB sıkıştırma', mm: 'Ana bellek erişimi' };
const pct = x => '%' + Math.round(x * 100);
const num = x => String(x).replace('.', ',');

function steps(s) {
  const dau = s.MAU * s.daily, qps = dau * s.per / SEC_DAY, peak = PEAK * qps, day = dau * s.per * s.media * s.mb * 1e6, tot = day * 365 * s.years;
  return [
    { k: 'dau', label: 'Günlük aktif kullanıcı (DAU)', dim: 'users', truth: dau, f: `${fmtTR(s.MAU)} × ${num(s.daily)}`, show: fmtTR(dau) + ' kişi',
      tip: 'DAU = MAU × günlük kullanım oranı.', round: `${fmtTR(s.MAU)} × ${pct(s.daily)} → yüzdeyi kesre çevir ve çarp.` },
    { k: 'qps', label: 'Ortalama QPS', dim: 'qps', truth: qps, f: `${fmtTR(dau)} × ${s.per} ÷ 86.400`, show: '≈ ' + fmtTR(Math.round(qps / 10) * 10) + ' istek/sn',
      tip: 'QPS = DAU × kişi başı günlük işlem ÷ 86.400 sn.', round: `86.400 ≈ 10^5 al: ${fmtTR(dau * s.per)} ÷ 100.000 ≈ ${fmtTR(dau * s.per / 1e5)} (gerçek değer biraz daha büyük, ~%16).` },
    { k: 'peak', label: 'Peak QPS', dim: 'qps', truth: peak, f: `${PEAK} × ${fmtTR(Math.round(qps))}`, show: '≈ ' + fmtTR(Math.round(peak / 10) * 10) + ' istek/sn',
      tip: 'Peak QPS = zirve çarpanı × ortalama QPS.', round: `Ortalama QPS’i yuvarla (≈ ${fmtTR(Math.round(qps / 100) * 100)}) ve ${PEAK} ile çarp.` },
    { k: 'day', label: 'Günlük medya depolama', dim: 'bytes', truth: day, f: `${fmtTR(dau)} × ${s.per} × ${num(s.media)} × ${num(s.mb)} MB`, show: fmtBytes(day) + ' / gün',
      tip: 'Günlük = DAU × işlem × medya oranı × medya boyutu. 1 TB ≈ 10^6 MB.', round: `Önce medyalı kayıt sayısı: ${fmtTR(dau * s.per * s.media)}; × ${num(s.mb)} MB = ${fmtTR(dau * s.per * s.media * s.mb)} MB → 10^6’ya böl → TB.` },
    { k: 'tot', label: `${s.years} yıllık medya depolama`, dim: 'bytes', truth: tot, f: `${fmtBytes(day)} × 365 × ${s.years}`, show: '≈ ' + fmtBytes(tot),
      tip: `Toplam = günlük × 365 × ${s.years}. 1 PB ≈ 1000 TB.`, round: `365 ≈ 400 de diyebilirsin ama ±%25’e dikkat; ${fmtBytes(day)} × 365 ≈ ${fmtBytes(day * 365)} / yıl.` },
  ];
}

const QPOOL = [
  { q: '2^40 byte yaklaşık kaçtır?', o: ['1 GB (milyar)', '1 TB (trilyon)', '1 PB (katrilyon)', '1 MB (milyon)'], a: 1, e: '2^40 ≈ 1 trilyon byte = 1 TB.' },
  { q: '2^30 byte yaklaşık kaçtır?', o: ['1 MB', '1 GB', '1 TB', '1 KB'], a: 1, e: '2^30 ≈ 1 milyar byte = 1 GB.' },
  { q: '2^50 byte hangi birime denk gelir?', o: ['TB', 'GB', 'PB', 'EB'], a: 2, e: '2^50 ≈ 1 katrilyon byte = 1 PB.' },
  { q: '1 milyar ASCII karakter yaklaşık ne kadar yer tutar?', o: ['~1 MB', '~1 GB', '~8 GB', '~1 TB'], a: 1, e: 'Her ASCII karakter 1 byte → 10^9 byte ≈ 1 GB.' },
  { q: '1 µs kaç ns’dir?', o: ['10', '100', '1.000', '1.000.000'], a: 2, e: '1 µs = 10^-6 s = 1.000 ns.' },
  { q: 'Diskten 1 MB sıralı okuma (Tablo, 2010) yaklaşık ne kadar sürer?', o: ['250 µs', '3 ms', '30 ms', '150 ms'], a: 2, e: '~30 ms; bellekten 1 MB okumanın (~250 µs) ~120 katı.' },
  { q: 'Bellekten 1 MB sıralı okuma yaklaşık ne kadar sürer?', o: ['250 ns', '250 µs', '25 ms', '250 ms'], a: 1, e: '~250 µs (250.000 ns).' },
  { q: 'Aynı veri merkezi içinde bir gidiş-dönüş yaklaşık ne kadar sürer?', o: ['5 ns', '500 µs', '50 ms', '500 ms'], a: 1, e: '~500 µs; servisler arası her çağrının taban maliyeti.' },
  { q: 'Kaliforniya → Hollanda → Kaliforniya paketi ne kadar sürer?', o: ['1,5 ms', '15 ms', '150 ms', '1,5 sn'], a: 2, e: '~150 ms; 2020’de de neredeyse aynı.' },
  { q: 'L1 cache erişimini 1 saniye kabul edersek, tek bir disk seek ne kadar sürer?', o: ['~3 dakika', '~5 saat', '~231 gün', '~95 yıl'], a: 2, e: '10 ms / 0,5 ns = 2×10^7 → 2×10^7 saniye ≈ 231 gün.' },
  { q: 'Disk seek (10 ms) bir ana bellek erişiminden (100 ns) kaç kat yavaştır?', o: ['100', '1.000', '100.000', '10 milyon'], a: 2, e: '10.000.000 ns / 100 ns = 100.000 kat.' },
  { q: '%99,99 kullanılabilirlikte yıllık kesinti bütçesi yaklaşık ne kadar?', o: ['8,77 saat', '52,6 dakika', '5,26 dakika', '31,6 saniye'], a: 1, e: '0,0001 × 365,25 gün ≈ 52,6 dakika.' },
  { q: '%99,9 kullanılabilirlikte günlük kesinti bütçesi?', o: ['14,4 dakika', '1,44 dakika', '8,64 saniye', '864 ms'], a: 1, e: '0,001 × 86.400 sn = 86,4 sn ≈ 1,44 dakika.' },
  { q: '30 TB/gün veriyi 1 yıl saklarsan yaklaşık ne kadar eder?', o: ['~1 PB', '~11 PB', '~110 PB', '~365 TB'], a: 1, e: '30 × 365 = 10.950 TB ≈ 11 PB.' },
];

export default function mount(host, api) {
  const style = el('style', { text: `.c2-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.c2-nap{background:#f4ead5;color:#2a2016;border-radius:12px;padding:10px 14px;font-family:var(--mono);font-size:14px;line-height:1.5;box-shadow:inset 0 0 0 1px #d6c7a5;margin-top:10px;transform:rotate(-.3deg)}
.c2-nap h4{margin:0 0 4px;font-family:var(--font);font-size:15px;color:#7a3b12}.c2-nap .ok{color:#126b45}.c2-nap .no{color:#b3122f;text-decoration:line-through}.c2-nap .fix{color:#b3122f}
.c2-asm{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}.c2-card{display:grid;gap:8px}.c2-pick{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:8px}.c2-pick button{text-align:left;font-size:15px}
.c2-pick button.used{opacity:.35}.c2-seq{list-style:none;padding:0;margin:6px 0;display:grid;gap:4px}.c2-seq li{background:#124a51;border-radius:10px;padding:4px 10px;font-size:14px}
.c2-shake{animation:c2s .35s}@keyframes c2s{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}` });
  const hud = el('div', { class: 'simhud' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Mertebe çubuğu ve veri merkezi görünümü' });
  const panel = el('div', { class: 'c2-card', style: { marginTop: '12px' } });
  const ctl = el('div', { class: 'simctl' });
  const log = el('div', { class: 'log', 'aria-live': 'polite' });
  host.append(style, hud, cv, panel, ctl, log);

  let st, timer = 0, raf = 0, destroyed = false;
  const say = m => { st.msg.push(m); log.textContent = st.msg.slice(-7).join('\n'); log.scrollTop = 1e9; };
  const stat = (l, v, c = '') => el('div', { class: 'stat ' + c }, el('small', { text: l }), el('b', { text: v }));
  function drawHud() {
    hud.innerHTML = '';
    hud.append(stat('Tur', `${Math.min(st.round + 1, ROUNDS.length)} / ${ROUNDS.length}`), stat('Puan (hedef ≥ 400)', String(st.score), st.score >= 400 ? 'good' : ''), stat('Bonus', '+' + st.bonus),
      stat('Birim hatası', String(st.unitErr), st.unitErr ? 'bad' : 'good'), stat('Süre', st.left == null ? '—' : st.left + ' sn', st.left != null && st.left <= 15 ? 'bad' : ''));
  }
  function reset() {
    clearInterval(timer);
    st = { round: 0, score: 0, bonus: 0, unitErr: 0, left: null, msg: [], won: false, viz: { mode: 'idle' }, racks: 0, disks: 0, t: 0, parts: [] };
    log.textContent = '';
    say('Kâhin masaya oturdu. 5 tur: 3 tahmin senaryosu, 1 gecikme refleksi, 1 sezgi turu. Hedef: ≥ 400 puan ve sıfır birim hatası.');
    startRound();
  }
  function tick(sec, onEnd) {
    clearInterval(timer); st.left = sec; drawHud();
    timer = setInterval(() => { if (destroyed) return; st.left--; drawHud(); if (st.left <= 0) { clearInterval(timer); onEnd(); } }, 1000);
  }
  function startRound() {
    panel.innerHTML = ''; ctl.innerHTML = '';
    ctl.append(el('button', { class: 'ghost', text: '↺ Baştan başla', onclick: reset }));
    if (st.round >= ROUNDS.length) return finish();
    const R = ROUNDS[st.round];
    if (R.t === 'scen') scenario(SCEN[R.i]); else if (R.t === 'reflex') reflex(); else quiz();
    drawHud();
  }
  function nextBtn(txt = 'Sonraki tur ›') {
    const b = el('button', { class: 'primary', text: st.round >= ROUNDS.length - 1 ? 'Karneyi gör ›' : txt, onclick: () => { st.round++; startRound(); } });
    panel.append(el('div', { class: 'navrow' }, el('span'), b)); b.focus({ preventScroll: true });
  }

  // ---------- Senaryo turu ----------
  function scenario(s) {
    const S = steps(s);
    let si = 0, pts = 0, roundUsed = false, over = false;
    st.viz = { mode: 'scale', marks: [], step: S[0] }; st.racks = 0; st.disks = 0;
    const asm = el('div', { class: 'c2-asm' });
    [['MAU', fmtTR(s.MAU)], ['Günlük aktif', pct(s.daily)], ['Kişi başı/gün', `${s.per} ${s.act}`], ['Medya oranı', pct(s.media)], ['Medya boyutu', num(s.mb) + ' MB'], ['Saklama', s.years + ' yıl'], ['Zirve çarpanı', PEAK + '×']]
      .forEach(([a, b]) => asm.append(el('span', { class: 'chip' }, el('span', { class: 'muted', text: a + ':' }), el('b', { text: b }))));
    const head = el('div', {}, el('h3', { text: `Senaryo: ${s.name} (${s.what})`, style: { margin: '0 0 2px' } }), el('p', { class: 'muted', style: { margin: 0 }, text: 'Varsayımlar (alıştırma için uydurma sayılar):' }), asm);
    const qbox = el('div', { class: 'goal' });
    const inp = el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Tahmin değeri', placeholder: 'ör. 150 ya da 3,5', style: { width: '10em' } });
    const sel = el('select', { 'aria-label': 'Birim' }, el('option', { value: '', text: 'Birim seç…' }), ...UNITS.map(u => el('option', { value: u.k, text: u.n })));
    const preview = el('div', { class: 'muted', style: { fontSize: '14px', minHeight: '1.4em' } });
    const ok = el('button', { class: 'primary', text: 'Onayla', onclick: submit });
    const tipB = el('button', { class: 'ghost', text: 'Formül ipucu', onclick: () => { feedback.textContent = 'İpucu: ' + S[si].tip; } });
    const rB = el('button', { class: 'ghost', text: 'Yuvarla (+5)', onclick: () => { feedback.textContent = 'Yuvarlama: ' + S[si].round; if (!roundUsed) { roundUsed = true; st.bonus += 5; st.score += 5; drawHud(); say('+5 bonus: yuvarlamayı kullandın.'); } } });
    const feedback = el('div', { 'aria-live': 'polite', style: { minHeight: '1.5em', fontSize: '15px' } });
    const note = el('textarea', { rows: 2, placeholder: 'Varsayım notun (ör. “1 gün ≈ 10^5 sn, 1 TB ≈ 10^6 MB”) — tur sonunda +10 bonus', 'aria-label': 'Varsayım notu', style: { width: '100%', font: 'inherit', fontSize: '15px', color: 'inherit', background: '#041c20', border: '1.5px solid #1f5a60', borderRadius: '10px', padding: '8px' } });
    const nap = el('div', { class: 'c2-nap' }, el('h4', { text: 'Peçete' }));
    const napLines = el('div'); nap.append(napLines);
    inp.addEventListener('input', () => { const v = parseNum(inp.value), u = UNITS.find(x => x.k === sel.value); preview.textContent = Number.isFinite(v) ? `Okunan: ${v.toLocaleString('tr-TR')}${u ? ' ' + u.n : ''}` : (inp.value ? 'Sayı okunamadı' : ''); });
    sel.addEventListener('change', () => inp.dispatchEvent(new Event('input')));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    panel.append(head, qbox, el('div', { class: 'c2-row' }, inp, sel, ok, tipB, rB), preview, feedback, note, nap);
    function ask() {
      const x = S[si]; st.viz.step = x;
      qbox.innerHTML = '';
      qbox.append(el('b', { text: `Adım ${si + 1}/5: ` }), document.createTextNode(x.label + ' kaç? '), el('span', { class: 'muted', text: `(beklenen: ${DIM_TR[x.dim]}, tolerans ±%25)` }));
      inp.value = ''; preview.textContent = ''; sel.value = ''; inp.focus({ preventScroll: true });
    }
    function line(x, cls, extra) {
      napLines.append(el('div', {}, el('span', { text: `${x.label}: ${x.f} = ` }), el('b', { class: 'ok', text: x.show }), extra ? el('span', { class: cls, text: '  ' + extra }) : null));
    }
    function submit() {
      if (over) return;
      const x = S[si], v = parseNum(inp.value), u = UNITS.find(q => q.k === sel.value);
      if (!Number.isFinite(v)) { feedback.textContent = 'Bir sayı yaz. Ondalık için virgül: 3,5'; inp.classList.add('c2-shake'); setTimeout(() => inp.classList.remove('c2-shake'), 400); return; }
      if (!u) { feedback.textContent = 'Birimi seç! “5” tek başına 5 KB mı 5 MB mı belli değil.'; sel.classList.add('c2-shake'); setTimeout(() => sel.classList.remove('c2-shake'), 400); return; }
      const g = v * u.f;
      if (u.dim !== x.dim) {
        st.unitErr++; feedback.innerHTML = ''; feedback.append(el('b', { style: { color: C.bad }, text: 'Birim hatası! ' }), `${u.n} bir ${DIM_TR[u.dim]} birimi; burada ${DIM_TR[x.dim]} lazım. 0 puan.`);
        line(x, 'fix', `(senin: ${v} ${u.n} — birim hatası)`); say(`✘ ${x.label}: birim hatası (${u.n}).`);
        st.viz.marks.push({ g: null, t: x.truth, ok: false });
      } else {
        const err = Math.abs(g - x.truth) / x.truth, good = err <= TOL;
        st.viz.marks.push({ g, t: x.truth, ok: good });
        if (good) { pts += 20; st.score += 20; feedback.innerHTML = ''; feedback.append(el('b', { style: { color: C.good }, text: '+20 ' }), `Doğru değerden sapman yalnızca %${Math.round(err * 100)}. (${x.show})`); line(x, 'ok', '✓'); say(`✔ ${x.label}: ${x.show}`); }
        else { feedback.innerHTML = ''; feedback.append(el('b', { style: { color: C.bad }, text: '±%25 dışında. ' }), `Senin: ${fmtTR(g)} · Doğru: ${x.show}. Peçeteye doğrusu yazıldı, oradan devam.`); line(x, 'fix', `(senin: ${fmtTR(g)} ✗)`); say(`✘ ${x.label}: sapma %${Math.round(err * 100)}.`); }
      }
      if (x.k === 'peak') st.racks = Math.min(14, Math.max(2, Math.round(Math.log10(x.truth) * 3)));
      if (x.k === 'day' || x.k === 'tot') st.disks = Math.min(40, Math.round(x.truth / 1e15 * (x.k === 'tot' ? 0.3 : 6)) + 2);
      si++; drawHud();
      if (si >= 5) end(false); else ask();
    }
    function end(timeout) {
      over = true; clearInterval(timer); st.left = null;
      if (timeout) { feedback.textContent = 'Süre doldu! Kalan adımların doğru değerleri peçeteye kırmızıyla yazıldı.'; for (; si < 5; si++) line(S[si], 'fix', '(süre doldu)'); say('⏱ Süre doldu.'); }
      if (note.value.trim().length >= 5) { st.bonus += 10; st.score += 10; say('+10 bonus: varsayım notu yazdın.'); }
      [inp, sel, ok, tipB, rB, note].forEach(e => e.disabled = true);
      qbox.innerHTML = ''; qbox.append(el('b', { text: `${s.name} bitti: ${pts}/100. ` }), document.createTextNode('Peçetedeki satırlar baştan sona hesabın kendisi; bir kez daha göz at.'));
      drawHud(); nextBtn();
    }
    ask(); tick(SCEN_SEC, () => end(true));
  }

  // ---------- Gecikme Refleksi ----------
  function reflex() {
    const pool = [...LAT].sort(() => Math.random() - .5).slice(0, 8);
    const seq = []; let done = false;
    st.viz = { mode: 'lanes', ops: pool, seq, show: false };
    panel.append(el('h3', { text: 'Gecikme Refleksi', style: { margin: '0' } }), el('div', { class: 'goal', html: `<b>${REFLEX_SEC} saniye:</b> işlemlere <b>en hızlıdan en yavaşa</b> doğru sırayla dokun. Yanlış dokunduysan “Geri al”.` }));
    const grid = el('div', { class: 'c2-pick' }), ol = el('ol', { class: 'c2-seq' });
    const btns = pool.map(o => { const b = el('button', { text: o.n, onclick: () => { if (done || b.disabled) return; seq.push(o); b.disabled = true; b.classList.add('used'); drawSeq(); if (seq.length === pool.length) check(); } }); grid.append(b); return b; });
    const undo = el('button', { class: 'ghost', text: '↶ Geri al', onclick: () => { if (done || !seq.length) return; const o = seq.pop(); const b = btns[pool.indexOf(o)]; b.disabled = false; b.classList.remove('used'); drawSeq(); } });
    const res = el('div');
    panel.append(grid, el('div', { class: 'c2-row' }, undo, el('span', { class: 'muted', text: 'Senin sıran:' })), ol, res);
    function drawSeq() { ol.innerHTML = ''; seq.forEach((o, i) => ol.append(el('li', { text: `${i + 1}. ${o.n}` }))); }
    function check() {
      if (done) return; done = true; clearInterval(timer); st.left = null;
      const rest = pool.filter(o => !seq.includes(o)); const full = [...seq, ...rest.sort(() => Math.random() - .5)];
      let good = 0; for (let i = 0; i < full.length - 1; i++) if (full[i].ns <= full[i + 1].ns) good++;
      const p = Math.round(good / (full.length - 1) * 100); st.score += p;
      btns.forEach(b => b.disabled = true);
      st.viz.show = true; st.viz.t0 = st.t;
      res.innerHTML = '';
      res.append(el('div', { class: 'goal', html: `<b>+${p} puan</b> — ${good}/${full.length - 1} komşu çifti doğru sırada${rest.length ? ` (${rest.length} işlem süre bitince rastgele eklendi)` : ''}.` }));
      const tbl = el('div', { class: 'c2-nap' }, el('h4', { text: 'Doğru sıra · “L1 = 1 saniye” ölçeğinde' }));
      [...pool].sort((a, b) => a.ns - b.ns).forEach(o => tbl.append(el('div', {}, el('b', { text: fmtNs(o.ns) }), ` · ${o.n} `, el('span', { style: { color: '#7a3b12' }, text: `→ ${humanScale(o.ns)}` }))));
      res.append(tbl);
      say(`Gecikme Refleksi: +${p}. Hatırla: bellek ≪ veri merkezi içi ağ ≪ disk ≪ kıtalar arası.`);
      drawHud(); nextBtn();
    }
    tick(REFLEX_SEC, check);
  }

  // ---------- Sezgi turu ----------
  function quiz() {
    const qs = [...QPOOL].sort(() => Math.random() - .5).slice(0, 5);
    let qi = 0, got = 0, over = false;
    st.viz = { mode: 'pow', hi: -1 };
    panel.append(el('h3', { text: 'Sezgi turu: 2’nin kuvvetleri ve “ne kadar sürer?”', style: { margin: 0 } }), el('p', { class: 'muted', text: `5 hızlı soru, her biri 20 puan, toplam ${QUIZ_SEC} saniye.` }));
    const box = el('div', { class: 'ix', style: { margin: '6px 0' } });
    panel.append(box);
    function draw() {
      box.innerHTML = '';
      if (qi >= qs.length) return end();
      const q = qs[qi];
      st.viz.hi = /2\^(\d+)/.test(q.q) ? (+q.q.match(/2\^(\d+)/)[1] / 10 - 1) : -1;
      box.append(el('div', { class: 'q', text: `${qi + 1}/5 · ${q.q}` }));
      const og = el('div', { class: 'opts' }); box.append(og);
      const fb = el('div', { class: 'fb', hidden: true });
      q.o.forEach((o, i) => og.append(el('button', { class: 'opt', text: o, onclick: e => {
        if (over) return;
        const right = i === q.a; if (right) { got++; st.score += 20; drawHud(); }
        [...og.children].forEach((b, j) => { b.disabled = true; if (j === q.a) b.classList.add('right'); });
        if (!right) e.currentTarget.classList.add('wrong');
        fb.hidden = false; fb.className = 'fb ' + (right ? 'ok' : 'no'); fb.textContent = (right ? 'Doğru! ' : 'Yanlış. ') + q.e;
        box.append(el('div', { class: 'navrow' }, el('span'), el('button', { class: 'primary', text: qi < 4 ? 'Sonraki soru ›' : 'Turu bitir', onclick: () => { qi++; draw(); } })));
      } })));
      box.append(fb);
    }
    function end() {
      if (over) return; over = true; clearInterval(timer); st.left = null;
      box.innerHTML = ''; box.append(el('div', { class: 'q', text: `Sezgi turu bitti: ${got}/5 doğru (+${got * 20}).` }));
      say(`Sezgi turu: ${got}/5.`); drawHud(); nextBtn();
    }
    draw(); tick(QUIZ_SEC, end);
  }

  // ---------- Karne ----------
  function finish() {
    clearInterval(timer); st.left = null; drawHud();
    const won = st.score >= 400 && st.unitErr === 0;
    st.viz = { mode: 'end', won };
    panel.append(el('div', { class: 'goal', html: won
      ? `<b>Kapasite Kâhini oldun!</b> ${st.score} puan (bonus +${st.bonus}), sıfır birim hatası.`
      : `<b>Bu sefer olmadı.</b> ${st.score} puan, ${st.unitErr} birim hatası. Geçmek için ≥ 400 puan ve 0 birim hatası gerekiyor.${st.unitErr ? ' Birimi seçmeden önce “kişi mi, istek/sn mi, byte mı?” diye sor.' : ' Formül ipucu ve yuvarlama yardımını kullan.'}` }));
    ctl.prepend(el('button', { class: 'primary', text: 'Yeniden oyna', onclick: reset }));
    say(won ? '★ Kazandın!' : 'Yeniden dene.');
    if (won && !st.won) { st.won = true; api.win(`Kapasite Kâhini: ${st.score} puan, sıfır birim hatası. QPS, peak ve depolamayı artık kafadan çıkarabilirsin.`); }
  }

  // ---------- Çizim ----------
  let ctx, W, H;
  const resize = () => { const w = cv.clientWidth || 600; ({ ctx, w: W, h: H } = fitCanvas(cv, w < 560 ? .72 : .36, 380)); };
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();
  const font = (s, wgt = 600) => `${wgt} ${Math.round(s)}px Rubik, sans-serif`;
  function drawScale() {
    const v = st.viz, x0 = 30, x1 = W - 30, y = H * .28, L = 0, R = 18;
    const X = e => x0 + (x1 - x0) * (e - L) / (R - L);
    ctx.fillStyle = C.muted; ctx.font = font(Math.max(11, Math.min(14, W / 60)), 500); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(W < 560 ? 'Mertebe çubuğu (log ölçek)' : 'Mertebe çubuğu (log ölçek, taban birim: kişi · istek/sn · byte)', x0, 8);
    ctx.strokeStyle = C.line; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    const labs = { 0: '1', 3: 'bin·KB', 6: 'milyon·MB', 9: 'milyar·GB', 12: 'TB', 15: 'PB', 18: 'EB' };
    for (let e = 0; e <= 18; e++) { const x = X(e); ctx.strokeStyle = e % 3 ? '#1f5a60' : C.muted; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - (e % 3 ? 4 : 8)); ctx.lineTo(x, y + (e % 3 ? 4 : 8)); ctx.stroke();
      if (labs[e] != null && (W > 520 || e % 6 === 0)) { ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.fillText(labs[e], x, y + 12); } }
    if (v.step) { ctx.fillStyle = C.gold; ctx.textAlign = 'left'; ctx.fillText((v.marks.length >= 5 ? 'Son: ' : 'Şimdi: ') + v.step.label, x0, y + 32); ctx.fillStyle = C.muted; ctx.fillText(W < 560 ? 'yeşil: doğru ±%25 · üçgen: sen' : 'yeşil nokta = doğru değer ve ±%25 bandı · üçgen = senin tahminin', x0, y + 50); }
    v.marks.forEach((m, i) => {
      const xt = X(Math.log10(m.t)), last = i === v.marks.length - 1, a = last ? 1 : .35;
      ctx.globalAlpha = a; ctx.fillStyle = '#5ee6a833'; ctx.fillRect(X(Math.log10(m.t * (1 - TOL))), y - 14, Math.max(3, X(Math.log10(m.t * (1 + TOL))) - X(Math.log10(m.t * (1 - TOL)))), 28);
      ctx.fillStyle = C.good; ctx.beginPath(); ctx.arc(xt, y, 6, 0, 7); ctx.fill();
      if (m.g) { const xg = X(Math.max(0, Math.min(18, Math.log10(m.g)))); ctx.fillStyle = m.ok ? C.good : C.coral; ctx.beginPath(); ctx.moveTo(xg, y - 10); ctx.lineTo(xg - 7, y - 22); ctx.lineTo(xg + 7, y - 22); ctx.fill(); }
      ctx.globalAlpha = 1;
    });
    // veri merkezi
    const gy = H * .62, rw = Math.max(14, Math.min(26, W / 40)), rh = H * .26;
    ctx.fillStyle = '#0a2a2e'; ctx.fillRect(0, gy + rh + 4, W, H - gy - rh - 4);
    ctx.fillStyle = C.muted; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(W < 560 ? 'Raflar: peak QPS · Kutular: depolama' : 'Sunucu rafları (peak QPS büyüdükçe) · Disk konteynerleri (depolama büyüdükçe)', x0, gy - 10);
    if (!st.racks) { ctx.fillStyle = '#2b6d73'; ctx.fillText('Henüz raf yok — peak QPS’i tahmin edince sunucular belirecek.', x0, gy + rh / 2); }
    for (let i = 0; i < st.racks; i++) { const x = x0 + i * (rw + 6); ctx.fillStyle = '#0d3b41'; ctx.strokeStyle = C.blue; ctx.lineWidth = 1.5; ctx.fillRect(x, gy, rw, rh); ctx.strokeRect(x, gy, rw, rh);
      for (let j = 0; j < 5; j++) { ctx.fillStyle = (Math.sin(st.t * 6 + i + j) > 0) ? C.good : '#1f5a60'; ctx.fillRect(x + 3, gy + 6 + j * rh / 5.5, 3, 3); } }
    const dx0 = W * .55, dw = Math.max(10, Math.min(18, W / 60));
    for (let i = 0; i < st.disks; i++) { const cx = dx0 + (i % 16) * (dw + 3), cy = gy + rh - Math.floor(i / 16) * (dw + 3) - dw; ctx.fillStyle = C.gold; ctx.globalAlpha = .85; ctx.fillRect(cx, cy, dw, dw); ctx.globalAlpha = 1; }
    if (!api.reduced() && st.racks) { if (Math.random() < .3) st.parts.push({ x: 0, y: gy + Math.random() * rh, v: 120 + Math.random() * 120 }); }
    st.parts = st.parts.filter(p => p.x < x0 + st.racks * (rw + 6)); st.parts.forEach(p => { ctx.fillStyle = C.coral; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill(); });
  }
  function drawLanes() {
    const v = st.viz, ops = v.show ? [...v.ops].sort((a, b) => a.ns - b.ns) : v.ops, n = ops.length, top = 26, lh = (H - top - 10) / n;
    const lx = Math.min(W * .42, 260), x0 = lx + 8, x1 = W - 16;
    ctx.fillStyle = C.muted; ctx.font = font(Math.max(10, Math.min(13, W / 64)), 500); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(v.show ? 'Doğru sıra — top, log ölçekte gecikmesi kadar yol alır' : 'Hangisi en hızlı? Dokunarak sırala…', 8, 6);
    const prog = v.show ? Math.min(1, (st.t - v.t0) / (api.reduced() ? .01 : 2.2)) : 0;
    ops.forEach((o, i) => {
      const y = top + i * lh + lh / 2; ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillStyle = C.sand;
      let name = SHORT[o.k] || o.n; while (name.length > 4 && ctx.measureText(name).width > lx - 8) name = name.slice(0, -2) + '…'; ctx.fillText(name, lx, y);
      ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      const f = (Math.log10(o.ns) + 0.31) / 8.5, x = x0 + (x1 - x0) * f * (v.show ? prog : 0);
      const pos = v.seq.indexOf(o);
      ctx.fillStyle = v.show ? C.coral : (pos >= 0 ? C.teal : '#2b6d73'); ctx.beginPath(); ctx.arc(v.show ? x : x0 + 8, y, Math.min(7, lh / 3), 0, 7); ctx.fill();
      if (v.show && prog >= 1) { ctx.textAlign = 'left'; ctx.fillStyle = C.gold; ctx.fillText(fmtNs(o.ns), Math.min(x + 10, x1 - 60), y); }
      else if (!v.show && pos >= 0) { ctx.textAlign = 'left'; ctx.fillStyle = C.teal; ctx.fillText('#' + (pos + 1), x0 + 20, y); }
    });
  }
  function drawPow() {
    const n = 5, labels = ['KB', 'MB', 'GB', 'TB', 'PB'], sub = ['2^10 ≈ bin', '2^20 ≈ milyon', '2^30 ≈ milyar', '2^40 ≈ trilyon', '2^50 ≈ katrilyon'];
    const bw = (W - 40) / n;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (let i = 0; i < n; i++) {
      const hh = (H - 70) * (i + 1) / n, x = 20 + i * bw, y = H - 20 - hh, hot = st.viz.hi === i;
      ctx.fillStyle = hot ? '#5a3a10' : '#0d3b41'; ctx.strokeStyle = hot ? C.gold : C.teal; ctx.lineWidth = hot ? 3 : 1.5;
      ctx.fillRect(x + 6, y, bw - 12, hh); ctx.strokeRect(x + 6, y, bw - 12, hh);
      ctx.fillStyle = C.sand; ctx.font = font(Math.max(13, Math.min(22, W / 30)), 700); ctx.fillText(labels[i], x + bw / 2, y - 22);
      ctx.fillStyle = C.muted; ctx.font = font(Math.max(9, Math.min(13, W / 60)), 500); ctx.fillText(sub[i], x + bw / 2, y - 6);
    }
    ctx.textAlign = 'left'; ctx.fillStyle = C.muted; ctx.fillText('Her basamak ~1000 kat', 20, 16);
  }
  function drawEnd() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = st.viz.won ? C.good : C.coral; ctx.font = font(Math.max(18, W / 22), 800);
    ctx.fillText(st.viz.won ? 'KAPASİTE KÂHİNİ' : 'Peçete buruşturuldu', W / 2, H / 2 - 16);
    ctx.fillStyle = C.sand; ctx.font = font(Math.max(13, W / 50), 500); ctx.fillText(`${st.score} puan · ${st.unitErr} birim hatası`, W / 2, H / 2 + 20);
  }
  let last = performance.now();
  function frame(now) {
    if (destroyed) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now; st.t += dt;
    st.parts.forEach(p => p.x += p.v * dt);
    ctx.clearRect(0, 0, W, H);
    try { const m = st.viz.mode; if (m === 'scale') drawScale(); else if (m === 'lanes') drawLanes(); else if (m === 'pow') drawPow(); else if (m === 'end') drawEnd(); } catch (e) { /* çizim hatası oyunu durdurmasın */ }
  }
  reset();
  raf = requestAnimationFrame(frame);
  return () => { destroyed = true; cancelAnimationFrame(raf); clearInterval(timer); ro.disconnect(); };
}
