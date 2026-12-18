// Seviye 7 görevi: Kar Tanesi Fabrikası. Aşama 1: dört ID üreticisini gereksinim kapılarından geçir.
// Aşama 2: 4 veri merkezi × 4 makinelik snowflake fabrikasını 60 sn’lik yük testinden çakışmasız geçir.
import { el, fitCanvas, C } from '../ui.js';

export const EPOCH = 1288834974657n;
export function snowflake(tsMs, dc, m, seq) { return ((BigInt(tsMs) - EPOCH) << 22n) | (BigInt(dc) << 17n) | (BigInt(m) << 12n) | BigInt(seq); }
export function decode(id) { id = BigInt(id); return { ts: (id >> 22n) + EPOCH, dc: Number((id >> 17n) & 31n), m: Number((id >> 12n) & 31n), seq: Number(id & 4095n) }; }

const GATES = [['unique', 'Eşsiz'], ['numeric', 'Sayısal'], ['bits', '64-bit'], ['time', 'Zaman sıralı'], ['scale', '10K/sn + dayanıklılık']];
const GENS = [['mm', 'Multi-master'], ['uuid', 'UUID'], ['ticket', 'Ticket server'], ['snow', 'Snowflake']];
const MAX_SEQ = 4096, TEST_MS = 60000, LIM64 = 1n << 63n;
const DCN = ['A', 'B', 'C', 'D'];

// ---- Aşama 1: gerçek örnek ID üretimi ----
function sampleIds(kind) {
  const out = []; // {id, t}
  if (kind === 'mm') { // k = 2; B daha yoğun
    const next = [1, 2]; const pat = [1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 0];
    pat.forEach((s, i) => { out.push({ id: String(next[s]), t: i, srv: 'AB'[s] }); next[s] += 2; });
  } else if (kind === 'uuid') {
    for (let i = 0; i < 20; i++) { const b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
      const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); out.push({ id: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`, t: i }); }
  } else if (kind === 'ticket') { for (let i = 0; i < 20; i++) out.push({ id: String(1001 + i), t: i }); }
  else { const t0 = Date.now(); for (let i = 0; i < 20; i++) { out.push({ id: String(snowflake(t0 + i * 3, i % 4, (i * 7) % 32, 0)), t: i }); } }
  return out;
}
function runGate(kind, gate, ids) {
  const nums = ids.map(x => /^\d+$/.test(x.id) ? BigInt(x.id) : null);
  if (gate === 'unique') { const ok = new Set(ids.map(x => x.id)).size === ids.length; return [ok, ok ? '20 ID’nin hepsi farklı.' : 'Tekrar eden ID var!']; }
  if (gate === 'numeric') { const bad = ids.find(x => !/^\d+$/.test(x.id)); return [!bad, bad ? `Harf ve tire içeriyor: ${bad.id.slice(0, 18)}…` : 'Hepsi yalnızca rakam.']; }
  if (gate === 'bits') {
    if (kind === 'uuid') return [false, '128 bit: 64 hücrelik yuvaya sığmıyor, taşıyor.'];
    const ok = nums.every(n => n != null && n < LIM64); return [ok, ok ? 'Hepsi işaretli 64-bit tamsayıya sığıyor.' : '64 biti aşıyor.'];
  }
  if (gate === 'time') {
    if (kind === 'uuid') return [false, 'Rastgele: üretim sırası ile ID sırası alakasız.'];
    for (let i = 1; i < ids.length; i++) if (nums[i] <= nums[i - 1] && ids[i].t > ids[i - 1].t) {
      return [false, kind === 'mm' ? `${ids[i - 1].srv} sunucusu ${ids[i - 1].id} verdikten SONRA ${ids[i].srv} sunucusu ${ids[i].id} verdi: daha küçük!` : 'Sıra bozuk.'];
    }
    return [true, 'Daha sonra üretilen ID hep daha büyük.'];
  }
  // scale
  if (kind === 'mm') return [false, '“+1 sunucu” olayı: k 2’den 3’e çıktı; tüm sunucuların başlangıç ve adım ayarı değişmeli. Çoklu veri merkezine de zor ölçeklenir.'];
  if (kind === 'ticket') return [false, 'Dayanıklılık testi ticket server’ı çökertti: tek arıza noktası → tüm üretim durdu.'];
  if (kind === 'uuid') return [true, 'Bir web sunucusu çöktü, diğerleri kendi UUID’lerini üretmeye devam etti; koordinasyon yok.'];
  return [true, 'Bir makine çöktü, diğerleri sürdü. Makine başına 4096 ID/ms ≫ 10.000/sn.'];
}

export default function mount(host, api) {
  const reduced = () => api.reduced();
  const hud = el('div', { class: 'simhud' });
  const p1 = el('div');
  const p2 = el('div', { hidden: true });
  const log = el('div', { class: 'log', style: { marginTop: '10px' } });
  host.append(hud, p1, p2, log);
  const lines = []; const say = m => { lines.push(m); if (lines.length > 80) lines.shift(); log.textContent = lines.slice(-8).join('\n'); log.scrollTop = 1e9; };
  const stat = (l, v, cls = '') => el('div', { class: 'stat ' + cls }, el('small', { text: l }), el('b', { text: v }));
  const timers = new Set(); const later = (f, ms) => { const id = setTimeout(() => { timers.delete(id); f(); }, ms); timers.add(id); };

  // =================== AŞAMA 1 ===================
  const res = {}; // kind -> {gate: [ok,msg]}
  let phase = 1, winnerOk = false, busy = false;
  const table = el('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' } });
  const tableWrap = el('div', { class: 'scroll', style: { margin: '8px 0' } }, table);
  const detail = el('div', { class: 'verdict', text: 'Bir üreticinin “Test et” düğmesine bas: 20 örnek ID üretilir ve beş kapıda canlı test edilir.' });
  const pick = el('div', { class: 'simctl' });
  p1.append(el('h3', { text: 'Aşama 1 · ID Turnuvası' }), tableWrap, detail, el('p', { class: 'muted', style: { marginTop: '10px' }, text: 'Dört üreticiyi de test ettikten sonra tüm kapıları geçen kazananı seç:' }), pick);
  function drawTable() {
    table.innerHTML = '';
    // Dar ekranda yatay kaydırma olmasın: “Test et” düğmesi üretici adının altında, başlıklar küçük punto.
    const th = el('tr', {}, el('th', { text: 'Üretici', style: { textAlign: 'left', padding: '6px 4px' } }), ...GATES.map(g => el('th', { text: g[1], style: { padding: '6px 3px', fontWeight: 600, fontSize: '12px', lineHeight: 1.2, color: C.muted } })));
    table.append(th);
    GENS.forEach(([k, n]) => {
      const r = res[k] || {};
      table.append(el('tr', { style: { borderTop: `1px solid ${C.line}` } },
        el('td', { style: { padding: '6px 4px' } }, el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'center' } },
          el('b', { text: n }), el('button', { text: 'Test et', disabled: busy, style: { minHeight: '40px', padding: '.3em .8em' }, onclick: () => testGen(k) }))),
        ...GATES.map(([g]) => { const v = r[g]; return el('td', { style: { textAlign: 'center', padding: '6px 3px', fontSize: '20px', color: v ? (v[0] ? C.good : C.bad) : C.muted }, text: v ? (v[0] ? '✓' : '✗') : '·', title: v ? v[1] : '' }); })));
    });
    pick.innerHTML = '';
    const all = GENS.every(([k]) => res[k] && Object.keys(res[k]).length === GATES.length);
    GENS.forEach(([k, n]) => pick.append(el('button', { text: 'Kazanan: ' + n, disabled: !all || busy || winnerOk, onclick: () => choose(k, n) })));
    drawHud();
  }
  function testGen(k) {
    if (busy) return; busy = true; res[k] = {}; drawTable();
    const ids = sampleIds(k); const name = GENS.find(g => g[0] === k)[1];
    say(`${name} örnekleri: ${ids.slice(0, 3).map(x => x.srv ? `${x.srv}:${x.id}` : x.id).join(', ')} …`);
    let gi = 0; const msgs = [];
    const step = () => {
      const [g, gn] = GATES[gi]; const r = runGate(k, g, ids); res[k][g] = r; msgs.push(`${r[0] ? '✓' : '✗'} ${gn}: ${r[1]}`);
      detail.innerHTML = ''; detail.append(el('b', { text: name + ' · ' }), ...msgs.map(m => el('div', { text: m })));
      gi++; drawTable();
      if (gi < GATES.length) later(step, reduced() ? 0 : 420); else { busy = false; drawTable(); }
    };
    step();
  }
  function choose(k, n) {
    if (k === 'snow') { winnerOk = true; say('Doğru! Snowflake beş kapıyı da geçti. Şimdi kendi fabrikanı kur.'); api.toast('Aşama 1 tamam: snowflake kazandı.'); startPhase2(); }
    else { const fails = GATES.filter(([g]) => !res[k][g][0]).map(g => g[1]); say(`${n} kazanamaz: ${fails.join(', ')} kapısında kaldı.`); api.toast(`${n} şu kapılarda kaldı: ${fails.join(', ')}`); }
    drawTable();
  }
  drawTable();

  // =================== AŞAMA 2 ===================
  let F; // fabrika durumu
  const cfg = { dc: [1, 2, 2, 4], m: [[0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 1, 3]] };
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Snowflake fabrikası' });
  const evBox = el('div', { class: 'goal', 'aria-live': 'polite', style: { marginTop: '10px' } });
  const cfgBox = el('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,150px),1fr))', margin: '10px 0' } });
  const loadIn = el('input', { type: 'range', min: 0, max: 100, value: 35, oninput: () => { syncLoad(); } });
  const loadB = el('b');
  const speedSel = el('select', { 'aria-label': 'Simülasyon hızı' }, el('option', { value: 1000, text: '×1 (gerçek zaman)' }), el('option', { value: 3000, text: '×3', selected: true }), el('option', { value: 10000, text: '×10' }));
  const runBtn = el('button', { class: 'primary', text: '▶ Yük testini başlat', onclick: () => toggleTest() });
  const bonusBox = el('div');
  p2.append(el('h3', { text: 'Aşama 2 · Fabrika', style: { marginTop: '6px' } }),
    el('p', { class: 'muted', text: 'Kurulum dosyaları aceleyle kopyalandı. Testten önce her veri merkezinin datacenter ID’sini ve makinelerin machine ID’lerini gözden geçir: her (DC, makine) çifti eşsiz olmalı. Bu değerler startup’ta seçilir; test sırasında değiştirilemez.' }),
    cfgBox, cv, evBox,
    el('div', { class: 'sliders' }, el('label', {}, el('span', {}, 'Yük (ID isteği / sn): ', loadB), loadIn), el('label', {}, el('span', { text: 'Simülasyon hızı' }), speedSel)),
    el('div', { class: 'simctl' }, runBtn, el('button', { class: 'ghost', text: '↺ Testi sıfırla', onclick: () => resetTest() })),
    bonusBox);
  const rateOf = v => Math.round(1000 * Math.pow(5000, v / 100) / 100) * 100 || 1000; // 1.000 … 5.000.000 (log)
  const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 2).replace('.', ',') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  function syncLoad() { const r = rateOf(+loadIn.value); loadB.textContent = fmt(r) + ' /sn'; if (F) F.rate = r; }
  function drawCfg() {
    cfgBox.innerHTML = '';
    const opt = (v) => Array.from({ length: 32 }, (_, i) => el('option', { value: i, text: String(i), selected: i === v }));
    cfg.dc.forEach((d, di) => {
      const card = el('div', { class: 'lvl', style: { minHeight: 0, gap: '6px' } });
      const dsel = el('select', { 'aria-label': `Veri merkezi ${DCN[di]} datacenter ID`, disabled: F && F.running, onchange: e => { cfg.dc[di] = +e.target.value; resetTest(true); } }, ...opt(d));
      card.append(el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, el('b', { text: `DC ${DCN[di]} · DC ID` }), dsel));
      const row = el('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' } }, el('small', { text: 'Makineler:', style: { width: '100%' } }));
      cfg.m[di].forEach((m, mi) => {
        const bad = F && F.badKeys && F.badKeys.has(d * 32 + m);
        row.append(el('select', { 'aria-label': `${DCN[di]} makine ${mi + 1} machine ID`, disabled: F && F.running, style: { minHeight: '38px', padding: '.2em .2em', width: '3.6em', borderColor: bad ? C.bad : '' }, onchange: e => { cfg.m[di][mi] = +e.target.value; resetTest(true); } }, ...opt(m)));
      });
      card.append(row); cfgBox.append(card);
    });
  }
  function machines() { const L = []; cfg.dc.forEach((d, di) => cfg.m[di].forEach((m, mi) => L.push({ di, mi, dc: d, m, lastTs: -1, maxTs: -1, seq: 0, backlog: 0, off: 0, wait: false, gen: 0, lastN: 0, flash: 0, warn: 0 }))); return L; }
  function resetTest(silent) {
    const keepBonus = F ? { clockOk: F.clockOk, tuneOk: F.tuneOk, clockChoice: F.clockChoice } : { clockOk: false, tuneOk: false, clockChoice: null };
    cfg.m[3].length = 4; // 45. sn’de eklenen 5. makine her testte yeniden sorulur
    F = { running: false, done: false, simMs: 0, acc: 0, rate: rateOf(+loadIn.value), M: machines(), used: new Map(), gen: 0, dups: 0, viol: 0, waitMax: 0, ribbon: [], paused: null,
      ev: { burst: false, clock: false, add: false }, badKeys: new Set(), firstDup: null, ...keepBonus };
    runBtn.textContent = '▶ Yük testini başlat'; runBtn.disabled = false;
    if (!silent) say('Test sıfırlandı.');
    drawCfg(); drawEv(); drawHud(); drawBonus();
  }
  function toggleTest() {
    if (F.done) resetTest(true);
    if (F.paused) return;
    F.running = !F.running; runBtn.textContent = F.running ? '❚❚ Duraklat' : '▶ Devam'; drawCfg();
    if (F.running && F.simMs === 0) say(`Yük testi başladı: ${fmt(F.rate)} istek/sn, 16 makine, 60 sn.`);
  }

  // ---- bir simülasyon milisaniyesi ----
  function simStep() {
    const t = F.simMs; const M = F.M;
    // olaylar
    if (!F.ev.burst && t >= 15000) { F.ev.burst = true; const mm = M[5]; mm.backlog += 5000; mm.warn = 1; say(`Burst: (DC ${DCN[mm.di]}, M ${mm.m}) makinesi tek milisaniyede 5000 istek aldı. Sequence 4095’te dolacak; kalanlar sonraki ms’yi bekler.`); }
    if (!F.ev.clock && t >= 30000) { F.ev.clock = true; const mm = M[2]; mm.off -= 5; mm.warn = 1; F.paused = 'clock'; F.clockM = mm; say(`Saat geri kaydı: (DC ${DCN[mm.di]}, M ${mm.m}) makinesinin saati 5 ms geri gitti!`); drawEv(); return false; }
    if (!F.ev.add && t >= 45000) { F.ev.add = true; F.paused = 'add'; say('Kapasite artışı: Veri merkezi D’ye 5. makine ekleniyor. Machine ID seç.'); drawEv(); return false; }
    const r = F.rate / 1000; F.carry = (F.carry || 0) + r; let req = Math.floor(F.carry); F.carry -= req;
    const base = Math.floor(req / M.length); let rem = req - base * M.length;
    const extra = new Uint32Array(M.length); while (rem-- > 0) extra[Math.floor(Math.random() * M.length)]++;
    let waiting = 0;
    for (let i = 0; i < M.length; i++) {
      const mm = M[i]; const now = t + mm.off; let pending = mm.backlog + base + extra[i]; mm.lastN = 0;
      if (!pending) continue;
      if (now < mm.lastTs && mm.wait) { mm.backlog = pending; waiting += pending; continue; }   // saat geride: bekle
      let seq = now === mm.lastTs ? mm.seq : 0;
      const gen = Math.min(pending, MAX_SEQ - seq);
      mm.backlog = pending - gen; waiting += mm.backlog;
      if (gen > 0) {
        const key = mm.dc * 32 + mm.m; let mp = F.used.get(key); if (!mp) F.used.set(key, mp = new Map());
        const used = mp.get(now) || 0; const overlap = Math.max(0, Math.min(seq + gen, used) - seq);
        if (overlap > 0) { const clock = now < mm.maxTs; F.dups += overlap; mm.flash = 1; if (!clock) F.badKeys.add(key); if (!F.firstDup) { F.firstDup = { key, dc: mm.dc, m: mm.m, now, seq, clock, di: mm.di, mi: mm.mi }; } }
        mp.set(now, Math.max(used, seq + gen));
        if (now < mm.maxTs) { F.viol += gen; mm.warn = 1; }
        mm.seq = seq + gen; mm.lastTs = now; mm.maxTs = Math.max(mm.maxTs, now); mm.gen += gen; mm.lastN = gen; F.gen += gen;
        if (Math.random() < .004 * F.speedK || F.ribbon.length === 0) { F.ribbon.unshift({ id: snowflake(1700000000000 + now, mm.dc, mm.m, seq + gen - 1), at: performance.now(), dup: overlap > 0 }); if (F.ribbon.length > 6) F.ribbon.pop(); }
      }
    }
    F.waiting = waiting; F.waitMax = Math.max(F.waitMax, waiting);
    if (t % 50 === 0) for (const mp of F.used.values()) for (const k of mp.keys()) if (k < t - 60) mp.delete(k);
    F.simMs++;
    if (F.dups && !F.dupStopped) { F.dupStopped = true; F.running = false; runBtn.textContent = '▶ Devam'; const d = F.firstDup;
      say(d.clock ? `ÇAKIŞMA! Saati geri giden makine (DC ${d.dc}, makine ${d.m}) geçmiş bir milisaniyede sequence’i yine 0’dan başlattı → daha önce verdiği ID’lerin aynısı. Testi sıfırla; bu kez saat yetişene kadar beklet.` : `ÇAKIŞMA! (DC ${d.dc}, makine ${d.m}) çifti birden fazla makinede var: aynı ms ve aynı sequence → birebir aynı ID. Testi sıfırla, kimlikleri düzelt.`); drawCfg(); drawEv(); api.toast('Duplicate ID! Kırmızı işaretli kimlikleri düzelt.'); return false; }
    if (F.simMs >= TEST_MS) { finishTest(); return false; }
    return true;
  }
  function finishTest() {
    F.running = false; F.done = true; runBtn.textContent = '▶ Yeniden test et';
    const thr = F.gen / (TEST_MS / 1000); const ok = F.dups === 0 && F.viol === 0 && thr >= 10000;
    drawHud();
    say(`TEST BİTTİ: ${fmt(F.gen)} ID, ${fmt(thr)} ID/sn, ${F.dups} duplicate, ${F.viol} sıra ihlali.`);
    if (ok) api.win(`Fabrika hazır: ${fmt(thr)} ID/sn, sıfır çakışma, sıfır sıra ihlali.${F.clockOk ? ' Saat kaymasını da doğru yönettin.' : ''}${F.tuneOk ? ' Bit tasarım bonusu da senin!' : ''}`);
    else api.toast(thr < 10000 ? 'Verim 10.000 ID/sn’nin altında: yükü artır.' : 'Çakışma veya sıra ihlali var. Kimlikleri ve saat olayını gözden geçir.');
    drawEv(); drawCfg();
  }
  function resolveClock(wait) {
    const mm = F.clockM; mm.wait = wait; F.paused = null; F.clockOk = wait; F.clockChoice = wait ? 'wait' : 'ignore';
    say(wait ? `Doğru: (DC ${DCN[mm.di]}, M ${mm.m}) makinesi, saati son timestamp’i geçene kadar ID vermeyecek (birkaç ms bekleme). Kitap: saat senkronizasyonu için en yaygın çözüm NTP.` : 'Görmezden gelindi: makine geçmiş milisaniyeler için yeniden sequence 0’dan üretecek…');
    F.running = true; runBtn.textContent = '❚❚ Duraklat'; drawEv(); drawBonus();
  }
  function resolveAdd(mid) {
    cfg.m[3].push(mid); const mm = { di: 3, mi: 4, dc: cfg.dc[3], m: mid, lastTs: -1, maxTs: -1, seq: 0, backlog: 0, off: 0, wait: true, gen: 0, lastN: 0, flash: 0, warn: 0 };
    F.M.push(mm); F.paused = null; const clash = cfg.m[3].slice(0, 4).includes(mid);
    say(clash ? `Machine ID ${mid} DC D’de zaten kullanımda!` : `Yeni makine (${cfg.dc[3]}, ${mid}) ile üretime katıldı; koordinasyon gerekmedi.`);
    F.running = true; runBtn.textContent = '❚❚ Duraklat'; drawCfg(); drawEv();
  }
  function drawEv() {
    evBox.innerHTML = '';
    if (!F) return;
    if (F.paused === 'clock') {
      evBox.append(el('b', { text: 'Saat geri kaydı! ' }), `(DC ${DCN[F.clockM.di]}, M ${F.clockM.m}) makinesinin saati 5 ms geri gitti. Son ürettiği timestamp şu anki saatten büyük. Ne yapalım?`,
        el('div', { class: 'simctl' }, el('button', { class: 'primary', text: 'Bekle: saat yetişene kadar ID verme', onclick: () => resolveClock(true) }), el('button', { text: 'Görmezden gel, üretmeye devam', onclick: () => resolveClock(false) })),
        el('small', { class: 'muted', text: 'Not: bekle/reddet tepkisi yaygın bir uygulama pratiğidir; kitap sorunu “clock synchronization” başlığıyla anar ve NTP’yi önerir.' }));
      return;
    }
    if (F.paused === 'add') {
      const sel = el('select', { 'aria-label': 'Yeni makinenin machine ID’si' }, ...Array.from({ length: 32 }, (_, i) => el('option', { value: i, text: String(i), selected: i === 1 })));
      evBox.append(el('b', { text: 'Yeni makine: ' }), `Veri merkezi D (DC ID ${cfg.dc[3]}) 5. makinesini alıyor. Mevcut machine ID’ler: ${cfg.m[3].join(', ')}. Yeni makineye hangi ID?`,
        el('div', { class: 'simctl' }, sel, el('button', { class: 'primary', text: 'Ata ve başlat', onclick: () => resolveAdd(+sel.value) })));
      return;
    }
    if (F.done) { const thr = F.gen / 60; evBox.innerHTML = `<b>Test bitti:</b> ${F.dups === 0 && F.viol === 0 && thr >= 10000 ? 'tüm şartlar sağlandı!' : 'şartlardan biri tutmadı. Testi sıfırla ve yeniden dene.'}`; return; }
    if (F.dupStopped) { const d = F.firstDup; evBox.innerHTML = d.clock ? `<b>Çakışma:</b> saati geri giden makine aynı (timestamp, sequence) çiftlerini yeniden üretti. “Testi sıfırla” ve saat olayında bekle seçeneğini dene.` : `<b>Çakışma:</b> (DC ${d.dc}, makine ${d.m}) çifti birden fazla makinede var. Kırmızı kenarlı kimlikleri değiştir; değişiklik testi sıfırlar.`; return; }
    evBox.innerHTML = `<b>Yük testi:</b> 60 sn, ≥ 10.000 ID/sn, 0 duplicate, 0 sıra ihlali. Olaylar: 15. sn burst, 30. sn saat kayması, 45. sn yeni makine.`;
  }
  function drawHud() {
    if (phase === 1) { const done = GENS.filter(([k]) => res[k] && Object.keys(res[k]).length === GATES.length).length; hud.replaceChildren(stat('Aşama', '1 / 2'), stat('Test edilen', `${done}/4`)); return; }
    const sec = F.simMs / 1000, thr = sec > 0 ? F.gen / sec : 0;
    hud.replaceChildren(stat('Aşama', '2 / 2'), stat('Süre', sec.toFixed(1) + ' / 60 sn'), stat('Üretilen', fmt(F.gen)), stat('ID / sn', fmt(thr), sec > 1 ? (thr >= 10000 ? 'good' : 'bad') : ''),
      stat('Duplicate', String(F.dups), F.dups ? 'bad' : 'good'), stat('Sıra ihlali', String(F.viol), F.viol ? 'bad' : 'good'), stat('Bekleyen', fmt(F.waiting || 0), F.waiting > 100 ? 'bad' : ''));
  }
  // ---- bonus: bit tasarım masası ----
  const bonusV = { t: 41, e: 2010 }; // kilitlenen değerler yeniden çizimde korunur
  function drawBonus() {
    bonusBox.innerHTML = '';
    const tIn = el('input', { type: 'range', min: 35, max: 47, value: bonusV.t }), eIn = el('input', { type: 'range', min: 1970, max: 2026, value: bonusV.e });
    const tB = el('b'), eB = el('b'), out = el('div', { class: 'simhud' });
    const calc = () => { bonusV.t = +tIn.value; bonusV.e = +eIn.value; const t = +tIn.value, s = 53 - t, yrs = (2 ** t - 1) / 1000 / 3600 / 24 / 365; return { t, s, yrs, end: +eIn.value + yrs }; };
    const draw = () => { const c = calc(); tB.textContent = `${c.t} (sequence ${c.s})`; eB.textContent = eIn.value;
      out.replaceChildren(stat('Ömür', Math.round(c.yrs) + ' yıl', c.yrs >= 100 ? 'good' : 'bad'), stat('Taşma yılı', String(Math.floor(c.end))), stat('ms başına', String(2 ** c.s), 2 ** c.s >= 1000 ? 'good' : 'bad'), stat('DC × makine', '32 × 32')); };
    tIn.oninput = draw; eIn.oninput = draw;
    const lock = el('button', { class: 'primary', text: F && F.tuneOk ? '✓ Bonus alındı' : 'Düzeni kilitle', disabled: F && F.tuneOk, onclick: () => { const c = calc();
      if (c.yrs >= 100 && 2 ** c.s >= 1000) { F.tuneOk = true; say(`Bonus: ${c.t}/${c.s} düzeni ≈${Math.round(c.yrs)} yıl ömür ve ${2 ** c.s} ID/ms veriyor.`); api.toast('Bonus yıldız: bit tasarımı doğru!'); drawBonus(); }
      else api.toast(c.yrs < 100 ? 'Ömür 100 yılın altında: timestamp’e bit ekle.' : 'ms başına 1000 ID’nin altına düştün.'); } });
    bonusBox.append(el('h3', { text: 'Bonus · Bit tasarım masası', style: { marginTop: '16px' } }),
      el('p', { class: 'muted', text: 'Bir kardeş ekip, ms’de en fazla 1000 ID isteyen ama 100+ yıl yaşaması gereken bir arşiv sistemi kuruyor. Sign 1, DC 5, makine 5 bit sabit; timestamp ve sequence toplamı 53.' }),
      el('div', { class: 'sliders' }, el('label', {}, el('span', {}, 'Timestamp biti: ', tB), tIn), el('label', {}, el('span', {}, 'Custom epoch yılı: ', eB), eIn)), out, lock,
      el('p', { class: 'muted', style: { marginTop: '8px' }, text: `Bonuslar: saat kayması ${F && F.clockChoice ? (F.clockOk ? '✓' : '✗') : '…'} · bit tasarımı ${F && F.tuneOk ? '✓' : '…'}` }));
    draw();
  }

  // ---- çizim ----
  let ctx, W = 0, H = 0;
  const resize = () => { if (p2.hidden) return; ({ ctx, w: W, h: H } = fitCanvas(cv, (cv.clientWidth || 600) < 640 ? 1.2 : .52, 460)); };
  const ro = new ResizeObserver(resize); ro.observe(cv);
  const FCOL = [[1, '#a9c4bf'], [41, C.good], [5, C.violet], [5, C.gold], [12, C.blue]];
  function drawStrip(x, y, w, h, id, dup) {
    const bits = BigInt.asUintN(64, id).toString(2).padStart(64, '0'); const cw = w / 64; let k = 0;
    for (const [n, col] of FCOL) for (let j = 0; j < n; j++, k++) { ctx.globalAlpha = bits[k] === '1' ? 1 : .25; ctx.fillStyle = dup ? C.bad : col; ctx.fillRect(x + k * cw, y, Math.max(1, cw - .6), h); }
    ctx.globalAlpha = 1;
  }
  let raf = 0, last = performance.now(), tt = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now; tt += dt;
    if (phase !== 2 || !F) return;
    if (F.running && !F.paused) {
      F.speedK = 1000 / +speedSel.value; F.acc += dt * +speedSel.value;
      let n = Math.min(4000, Math.floor(F.acc)); F.acc -= n; if (F.acc > 4000) F.acc = 0;
      const t0 = performance.now();
      while (n-- > 0) { let ok; try { ok = simStep(); } catch (e) { console.error(e); ok = false; F.running = false; } if (!ok) break; if (performance.now() - t0 > 30) { F.acc += n; break; } }
      drawHudThrottled();
    }
    if (!W || !ctx) return;
    ctx.clearRect(0, 0, W, H);
    const fs = W < 640 ? 11 : Math.max(10, Math.min(13, W / 60));
    const narrow = W < 640, cols = narrow ? 2 : 4, rows = narrow ? 2 : 1;
    const top = 6, ribbonH = Math.min(150, H * .34), areaH = H - ribbonH - top - 6;
    const pw = (W - 12) / cols, ph = areaH / rows;
    F.M.forEach(mm => { mm.flash = Math.max(0, mm.flash - dt * .7); mm.warn = Math.max(0, mm.warn - dt * .5); });
    cfg.dc.forEach((d, di) => {
      const cx = 6 + (di % cols) * pw, cy = top + Math.floor(di / cols) * ph;
      ctx.strokeStyle = '#2b6d73'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.roundRect(cx + 3, cy + 3, pw - 6, ph - 6, 12); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.muted; ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(`DC ${DCN[di]} · ID ${d}`, cx + 12, cy + 10);
      const ms = F.M.filter(x => x.di === di); const n = ms.length; const mh = (ph - 40) / n;
      ms.forEach((mm, j) => {
        const x = cx + 12, y = cy + 32 + j * mh, w = pw - 24, h = Math.max(12, mh - 5);
        const bad = mm.flash > 0 || F.badKeys.has(mm.dc * 32 + mm.m);
        ctx.fillStyle = bad ? '#5a1a24' : mm.warn > 0 ? '#4a3a12' : '#0d3b41'; ctx.strokeStyle = bad ? C.bad : mm.warn > 0 ? C.gold : '#1f5a60';
        ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = C.sand; ctx.textBaseline = 'middle'; ctx.font = `${fs - 1}px Rubik, sans-serif`;
        ctx.fillText(`M ${mm.m}`, x + 6, y + h / 2);
        const gx = x + Math.min(48, w * .3), gw = w - (gx - x) - 8;
        const fill = mm.lastN / MAX_SEQ;
        ctx.fillStyle = '#ffffff14'; ctx.fillRect(gx, y + h / 2 - 3, gw, 6);
        ctx.fillStyle = mm.backlog > 0 ? C.gold : C.blue; ctx.fillRect(gx, y + h / 2 - 3, Math.max(mm.lastN ? 2 : 0, gw * Math.min(1, fill)), 6);
        if (mm.backlog > 0 && h > 16) { ctx.fillStyle = C.gold; ctx.textAlign = 'right'; ctx.fillText(`bekliyor ${fmt(mm.backlog)}`, x + w - 6, y + h / 2 - (h > 26 ? 8 : 0)); ctx.textAlign = 'left'; }
      });
    });
    // şerit
    const ry = H - ribbonH; ctx.fillStyle = C.muted; ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.fillText(narrow ? 'Son ID’ler: yeşil zaman · mor DC · sarı makine · mavi sıra' : 'Son üretilen ID’ler (yeşil zaman · mor DC · sarı makine · mavi sıra)', 10, ry);
    const rowH = (ribbonH - fs - 8) / 5;
    F.ribbon.slice(0, 5).forEach((r, i) => {
      const y = ry + fs + 6 + i * rowH, sw = narrow ? W - 20 : W * .62;
      drawStrip(10, y, sw, Math.max(4, rowH * (narrow ? .38 : .62)), r.id, r.dup);
      ctx.fillStyle = r.dup ? C.bad : C.sand; ctx.font = `${fs - 1}px JetBrains Mono, monospace`; ctx.textBaseline = narrow ? 'top' : 'top';
      ctx.fillText(String(r.id) + (r.dup ? '  DUPLICATE' : ''), narrow ? 10 : sw + 18, narrow ? y + rowH * .4 : y);
    });
    if (!F.running && !F.done && !F.paused && F.simMs === 0) { ctx.fillStyle = '#031417cc'; ctx.fillRect(0, areaH / 2 - 20, W, 40); ctx.fillStyle = C.gold; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `600 ${fs + 2}px Rubik, sans-serif`; ctx.fillText('Kimlikleri kontrol et, sonra testi başlat', W / 2, areaH / 2); }
  }
  let hudT = 0; function drawHudThrottled() { const n = performance.now(); if (n - hudT > 200) { hudT = n; drawHud(); } }
  function startPhase2() {
    phase = 2; p2.hidden = false; p1.hidden = true; host.insertBefore(el('div', { class: 'winbanner', style: { marginTop: '4px' }, text: 'Aşama 1 tamam: beş kapıyı da yalnızca snowflake geçti (multi-master zaman sırası ve ölçeklemede, UUID sayısal/64-bit/sıralamada, ticket server dayanıklılıkta kaldı).' }), p2); resetTest(true); syncLoad(); resize(); drawHud();
    say('Fabrika kuruldu: 4 veri merkezi × 4 makine. Sabit alanlar (DC, makine) startup’ta seçilir; zaman ve sıra her ID’de hesaplanır.');
  }
  drawHud();
  say('Turnuva başlıyor: her üretici 20 örnek ID üretecek ve beş gereksinim kapısından geçecek.');
  host.__sim = { get F() { return F; }, cfg, startPhase2, resetTest, toggleTest, simStep, resolveClock, resolveAdd, testGen, choose, get res() { return res; } }; // test kancası
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); timers.forEach(clearTimeout); timers.clear(); };
}
