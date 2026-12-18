// Seviye 14 görevi: Kareflix Kontrol Odası — Fabrika ve Fatura.
// FAZ 1: Transcoding fabrikası (DAG + resource manager + worker havuzu + hata playbook'u), 600 oyun-saniyesi.
// FAZ 2: Uzun kuyruk faturası (Zipf dağılımı, CDN eşiği, bölgesel dağıtım, on-demand encode, kendi CDN'i).
import { el, fitCanvas, C } from '../ui.js';

// ---------- FAZ 1 parametreleri (spec) ----------
const ROUND = 600, ARRIVE = 8, BUDGET = 20, MAX_RETRY = 3, SEG_FAIL = 0.08, OLD_CLIENT = 0.2, DT = 0.5;
const BW = 10, GOP_STREAMS = 4, MQ_BW = 25; // MB/sn (oyun varsayımları)
const TYPES = [['enc', 'Encoder', C.coral], ['thumb', 'Thumbnail', C.violet], ['wm', 'Watermark', C.blue], ['aud', 'Audio encoder', C.teal], ['merge', 'Merger', C.gold]];
const TNAME = Object.fromEntries(TYPES.map(t => [t[0], t[1]]));
const TCOL = Object.fromEntries(TYPES.map(t => [t[0], t[2]]));
const RES = ['360p', '480p', '720p', '1080p', '4k'];
const EVENT_T = [55, 150, 250, 350, 455];
const CARDS = {
  worker: { t: 'Task worker çöktü', d: 'Bir encoder worker’ı görev ortasında öldü. Görevi running queue’da sahipsiz kaldı.', o: [['Görevi yeni bir worker’da tekrar dene', 1], ['Worker geri gelene kadar kayıt running queue’da kalsın', 'orphan'], ['Videoyu tamamen iptal et', 'kill']] },
  rmq: { t: 'Resource manager kuyruğu çöktü', d: 'Task queue’yu tutan sunucu cevap vermiyor; scheduler görev dağıtamıyor.', o: [['Kuyruğun replikasına geç', 1], ['Kuyruğu sıfırdan kur', 'stallS'], ['Görevleri worker’lara rastgele dağıt', 'stallS']] },
  master: { t: 'Metadata DB master çöktü', d: 'Completion handler “hazır” bilgisini yazamıyor.', o: [['Bir slave’i master’a terfi ettir', 1], ['Master onarılana kadar bekle', 'stallH'], ['Sadece cache’e yaz, DB’yi atla', 'stallH']] },
  slave: { t: 'Metadata DB slave çöktü', d: 'Okuma replikalarından biri gitti.', o: [['Başka slave’den oku, yeni sunucu ekle', 1], ['Tüm okumaları durdur', 'stallH'], ['Master’ı kapat', 'stallH']] },
  api: { t: 'API sunucusu çöktü', d: 'Yükleme isteklerini karşılayan sunuculardan biri düştü.', o: [['Stateless: istekleri diğer API sunucularına yönlendir', 1], ['Sunucu dönene kadar yüklemeleri durdur', 'stallA'], ['Kullanıcıların oturumunu kapat', 'stallA']] },
  cache: { t: 'Metadata cache sunucusu çöktü', d: 'Cache düğümlerinden biri cevap vermiyor.', o: [['Diğer replika düğümden oku, yeni cache sunucusu başlat', 1], ['Cache’i tamamen kapat', 'stallH'], ['DB’yi yeniden başlat', 'stallH']] },
  pre: { t: 'Preprocessor hatası', d: 'Yeni bir videonun DAG’i üretilemedi.', o: [['DAG’i yeniden üret', 1], ['Videoyu sil', 'kill'], ['Kullanıcıdan yeniden yüklemesini iste', 'stallA']] },
  dag: { t: 'DAG scheduler hatası', d: 'Bir görev aşamalara yerleştirilirken hata verdi.', o: [['Görevi yeniden planla', 1], ['DAG’i silip videoyu iptal et', 'kill'], ['Tüm worker’ları yeniden başlat', 'stallS']] },
  upload: { t: 'Upload hatası', d: 'Bir kullanıcının yüklemesi ağ hatasıyla kesildi.', o: [['Birkaç kez yeniden dene', 1], ['Videoyu reddet', 'kill'], ['Kullanıcıya bozuk dosya de', 'kill']] },
  split: { t: 'Split video hatası', d: 'Eski bir istemci videoyu GOP hizasında bölemiyor.', o: [['Videoyu bütün olarak gönder, sunucuda böl', 1], ['Bu istemcileri engelle', 'kill'], ['Bölmeden transcode et', 'stallS']] },
};
const OTHER = ['rmq', 'master', 'slave', 'api', 'cache', 'pre', 'dag', 'upload', 'split'];

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- FAZ 2 parametreleri ----------
const CAT = 1000, VIEWS = 25e6, GB = 0.3, P_CDN = 0.02, P_OWN = 0.004, OWN_FIX = 60000, LAT_CDN = 0.3, LAT_OWN = 0.2, LAT_VS = 2.2, REGIONAL = 0.15, SHORT = 0.4;
const HN = (() => { let h = 0; for (let i = 1; i <= CAT; i++) h += 1 / i; return h; })();
const PREFIX = (() => { const a = [0]; for (let i = 1; i <= CAT; i++) a.push(a[i - 1] + 1 / i); return a; })();
function bill(c) {
  const share = PREFIX[c.k] / HN, tail = 1 - share, gbAll = VIEWS * GB;
  const pC = c.own ? P_OWN : P_CDN;
  const cdn = gbAll * share * pC * (c.regional ? 1 - REGIONAL : 1);
  const pTail = 0.003 + 0.002 * (c.ver / 5) * (c.od ? 1 - SHORT : 1); // aktarım + encoded kopya payı (oyun varsayımı)
  const vs = gbAll * tail * pTail;
  const fixed = c.own ? OWN_FIX : 0;
  const lat = share * (c.own ? LAT_OWN : LAT_CDN) + tail * LAT_VS + (c.od ? tail * SHORT * 0.05 * 1 : 0);
  return { cdn, vs, fixed, total: cdn + vs + fixed, lat, share };
}

export default function mount(host, api) {
  const stars = [false, false];
  const tabs = el('div', { class: 'simctl', role: 'tablist' });
  const hud = el('div', { class: 'simhud' });
  const cv = el('canvas', { class: 'simcanvas', 'aria-label': 'Kontrol odası' });
  const card = el('div', { 'aria-live': 'assertive' });
  const panels = [el('div'), el('div', { hidden: true })];
  const log = el('div', { class: 'log', 'aria-live': 'polite' });
  host.append(tabs, hud, card, cv, ...panels, log);
  let msgs = [];
  const say = m => { msgs.push(m); msgs = msgs.slice(-60); log.textContent = msgs.slice(-9).join('\n'); log.scrollTop = 1e9; };
  const stat = (l, v, cls = '') => el('div', { class: 'stat ' + cls }, el('small', { text: l }), el('b', { text: v }));
  const money = n => '$' + Math.round(n).toLocaleString('tr-TR');
  let ctx, W = 600, H = 300, phase = 0;
  const ASP = [.6, .5];
  const resize = () => { const narrow = (cv.clientWidth || 600) < 600; ({ ctx, w: W, h: H } = fitCanvas(cv, narrow ? 1.45 : ASP[phase], 520)); };
  const ro = new ResizeObserver(resize); ro.observe(cv);
  function star(i, m) { if (!stars[i]) { stars[i] = true; api.toast(`★ Faz ${i + 1} tamam!`); say('★ ' + m); drawTabs(); } if (stars.every(Boolean)) api.win('İki faz da tamam: fabrika hızlı ve hatasız, fatura yarıdan aşağı. Kareflix yayında!'); }
  function drawTabs() { tabs.innerHTML = ''; ['Faz 1 · Transcoding fabrikası', 'Faz 2 · Uzun kuyruk faturası'].forEach((n, i) => tabs.append(el('button', { role: 'tab', class: i === phase ? 'primary' : 'ghost', 'aria-selected': String(i === phase), text: (stars[i] ? '★ ' : '☆ ') + n, onclick: () => setPhase(i) }))); }

  // ===================== FAZ 1 =====================
  let F;
  const cfg = { gop: false, presign: false, mq: false, alloc: { enc: 4, thumb: 4, wm: 4, aud: 4, merge: 4 }, speed: 10 };
  function f1Reset() {
    const r = rng(14 + Math.floor(Math.random() * 1e6));
    F = { r, t: 0, running: false, done: false, vid: 0, nextArrive: 1, videos: [], tq: [], rq: [], workers: [], wid: 0, ready: [], malDetected: 0, malStopped: 0, malWrong: 0, orphans: 0, wasted: 0, unauthorized: 0, lost: 0,
      stallS: 0, stallH: 0, stallA: 0, events: EVENT_T.map((t, i) => ({ t, k: i === 1 ? 'worker' : null })), card: null, mistakes: 0, dots: [], acc: 0 };
    const pool = [...OTHER]; F.events.forEach(e => { if (!e.k) e.k = pool.splice(Math.floor(r() * pool.length), 1)[0]; });
    syncWorkers(); card.innerHTML = ''; drawF1Panel();
    say('Faz 1 hazır. Worker dağılımını, GOP bölme, pre-signed URL ve message queue anahtarlarını ayarla; sonra Başlat.');
  }
  function syncWorkers() {
    for (const [k] of TYPES) {
      const have = F.workers.filter(w => w.type === k && !w.retire && !w.dead);
      const want = cfg.alloc[k];
      if (have.length < want) for (let i = have.length; i < want; i++) F.workers.push({ id: ++F.wid, type: k, task: null, util: 0, dead: false, retire: false });
      else if (have.length > want) { let n = have.length - want; for (const w of [...have].sort((a, b) => (a.task ? 1 : 0) - (b.task ? 1 : 0))) { if (n-- <= 0) break; w.retire = true; } }
    }
    F.workers = F.workers.filter(w => !(w.retire && !w.task));
  }
  function drawF1Panel() {
    const p = panels[0]; p.innerHTML = '';
    const total = () => Object.values(cfg.alloc).reduce((a, b) => a + b, 0);
    const budget = el('b', { text: `${total()} / ${BUDGET}` });
    const sl = el('div', { class: 'sliders' });
    TYPES.forEach(([k, n]) => {
      const v = el('b', { text: String(cfg.alloc[k]) });
      sl.append(el('label', {}, el('span', {}, `${n}: `, v), el('input', { type: 'range', min: 0, max: BUDGET, value: cfg.alloc[k], 'aria-label': n + ' sayısı', oninput: e => {
        const others = total() - cfg.alloc[k]; let val = Math.min(+e.target.value, BUDGET - others); e.target.value = val; cfg.alloc[k] = val; v.textContent = val; budget.textContent = `${total()} / ${BUDGET}`; syncWorkers();
      } })));
    });
    const sw = (k, label, desc) => el('label', {}, el('span', {}, el('input', { type: 'checkbox', checked: cfg[k], id: 'c14f-' + k, onchange: e => { cfg[k] = e.target.checked; say(`${cfg[k] ? '✓' : '✗'} ${label} (yeni yüklemelere uygulanır)`); } }), ' ' + label), el('small', { class: 'muted', text: desc }));
    p.append(
      el('div', { class: 'simctl' },
        el('button', { class: 'primary', id: 'c14f-start', disabled: !!F.card, text: F.running ? '❚❚ Duraklat' : F.done ? '↺ Yeni tur' : '▶ Başlat', onclick: () => { if (F.done) { f1Reset(); return; } F.running = !F.running; drawF1Panel(); } }),
        el('button', { class: 'ghost', text: '↺ Baştan', onclick: f1Reset }),
        el('span', { class: 'muted', text: 'Hız:' }),
        ...[[5, '1×'], [10, '2×'], [20, '4×']].map(([s, n]) => el('button', { class: cfg.speed === s ? 'primary' : 'ghost', text: n, 'aria-pressed': String(cfg.speed === s), onclick: () => { cfg.speed = s; drawF1Panel(); } }))),
      el('div', { class: 'sliders' }, sw('gop', 'İstemci tarafı GOP bölme', 'Paralel + kaldığı yerden devam eden yükleme'), sw('presign', 'Pre-signed URL', 'Sadece yetkili, doğru konuma yükleme'), sw('mq', 'Modüller arası message queue', 'Download → encoding → upload birbirini beklemez')),
      el('p', { class: 'muted' }, 'Worker havuzu (compute bütçesi: ', budget, '). Her video için 5 çözünürlük × 6 sn encode + 2 sn inspection Encoder’da; thumbnail 1 sn, watermark 2 sn, ses 2 sn, assemble 2 sn.'),
      sl);
  }
  function newVideo(attacker) {
    const r = F.r, id = ++F.vid;
    const size = Math.round(50 + r() * 950), old = r() < OLD_CLIENT, mal = !attacker && (id === 5 || id === 31 || r() < 0.03);
    const v = { id, size, old, attacker, mal, wm: r() < 0.4, t0: F.t, state: 'upload', tasks: [], gop: cfg.gop, mq: cfg.mq, stage: 'upload' };
    const split = cfg.gop && !old;
    let dur = split ? size / (BW * GOP_STREAMS) : size / BW;
    if (r() < 0.3) { const f = r(); dur += split ? 2 : f * dur; v.interrupted = true; }
    v.left = dur; v.uploadDur = dur;
    F.videos.push(v);
    if (attacker) { F.unauthorized++; say(`⚠ #${id}: imzasız yükleme depoya sızdı (yetkisiz) — boşa compute harcatacak.`); }
    else if (v.interrupted) say(`#${id} yüklemesi kesildi: ${split ? 'sadece eksik GOP yeniden gönderildi (+2 sn)' : 'GOP yok, baştan yükleniyor'}.`);
    return v;
  }
  function makeTasks(v) {
    const T = (name, type, dur, prio) => ({ v, name, type, dur, left: dur, prio, st: 'ready', retries: 0, w: null });
    v.tasks = [T('inspection', 'enc', 2, 5), ...RES.map(r => T('encode_' + r, 'enc', 6, 3)), T('thumbnail', 'thumb', 1, 2), T('audio', 'aud', 2, 3)];
    if (v.wm) v.tasks.push(T('watermark', 'wm', 2, 2));
    v.assemble = T('assemble', 'merge', 2, 100);
    v.tasks.forEach(t => F.tq.push(t));
  }
  function popTask() {
    // priority queue: en yüksek (öncelik + yaş) önce; uygun boş worker'ı olan tipler arasından
    let best = -1, bs = -Infinity;
    for (let i = 0; i < F.tq.length; i++) {
      const t = F.tq[i]; if (t.st !== 'ready') continue;
      if (!F.workers.some(w => !w.task && !w.dead && !w.retire && w.type === t.type)) continue;
      const s = t.prio + (F.t - t.v.t0) / 10; if (s > bs) { bs = s; best = i; }
    }
    return best < 0 ? null : F.tq.splice(best, 1)[0];
  }
  function schedule() {
    if (F.stallS > 0) return;
    for (let guard = 0; guard < 60; guard++) {
      const t = popTask(); if (!t) break;
      // worker queue: uygun tipte, kullanımı en düşük boş worker
      const w = F.workers.filter(x => !x.task && !x.dead && !x.retire && x.type === t.type).sort((a, b) => a.util - b.util)[0];
      t.st = 'run'; t.w = w; w.task = t; F.rq.push({ t, w });
    }
  }
  function finishTask(rec) {
    const { t, w } = rec; w.task = null; F.rq = F.rq.filter(x => x !== rec);
    if (w.retire) F.workers = F.workers.filter(x => x !== w);
    const v = t.v;
    if (t.st === 'cancel' || v.state === 'stopped' || v.state === 'failed') { F.wasted += t.dur - t.left; return; }
    if (t.name === 'inspection' && v.mal) { t.st = 'done'; malformed(v); return; }
    if (t.name.startsWith('encode') && F.r() < SEG_FAIL) {
      if (t.retries < MAX_RETRY) { t.retries++; t.left = t.dur; t.st = 'ready'; F.tq.push(t); F.wasted += t.dur; say(`↻ #${v.id} ${t.name}: segment transcode hatası (kurtarılabilir) → retry ${t.retries}/${MAX_RETRY}`); return; }
      v.state = 'failed'; cancelVideo(v); say(`✘ #${v.id}: 3 retry de başarısız → istemciye hata kodu.`); return;
    }
    t.st = 'done';
    if (t === v.assemble) { v.stage = 'post'; v.left = v.mq ? 1 : v.size / MQ_BW; return; }
    if (v.tasks.every(x => x.st === 'done')) { F.tq.push(v.assemble); v.stage = 'assemble'; }
  }
  function cancelVideo(v) {
    for (const t of [...v.tasks, v.assemble]) {
      if (!t) continue;
      if (t.st === 'ready') { F.tq = F.tq.filter(x => x !== t); t.st = 'cancel'; }
      if (t.st === 'run') { const rec = F.rq.find(x => x.t === t); if (rec) { F.rq = F.rq.filter(x => x !== rec); rec.w.task = null; F.wasted += t.dur - t.left; if (rec.w.retire) F.workers = F.workers.filter(x => x !== rec.w); } t.st = 'cancel'; }
    }
  }
  function malformed(v) {
    F.malDetected++;
    openCard({ t: `Bozuk video formatı (#${v.id})`, d: 'Inspection görevi dosyanın bozuk (malformed) olduğunu buldu. Bu videonun diğer görevleri hâlâ çalışıyor.', o: [['Tüm görevlerini durdur, istemciye hata kodu dön', 1], ['3 kez retry et', 'retry'], ['Yoksay, diğer görevler sürsün', 'ignore']] }, res => {
      if (res === 1) { v.state = 'stopped'; cancelVideo(v); F.malStopped++; say(`✓ #${v.id}: kurtarılamaz hata → görevler durduruldu, running queue temizlendi, hata kodu döndü.`); }
      else if (res === 'retry') { F.malWrong++; F.wasted += 3 * 2 + v.tasks.filter(t => t.st !== 'done').length * 6; v.state = 'stopped'; cancelVideo(v); say(`✘ #${v.id}: bozuk dosyayı retry etmek boşa compute; sonunda yine durduruldu (doğru durdurma sayılmadı).`); }
      else { F.malWrong++; const n = v.tasks.filter(t => t.st === 'run' || t.st === 'ready').length; F.orphans += n; v.state = 'stopped'; say(`✘ #${v.id}: yoksayıldı → ${n} görev sahipsiz (yetim) kaldı, assemble asla gelmeyecek.`); }
    });
  }
  function fireEvent(k) {
    const c = CARDS[k];
    let victim = null;
    if (k === 'worker') { victim = F.rq.find(x => x.w.type === 'enc'); if (!victim) victim = F.rq[0]; }
    const opts = c.o.map(o => o);
    openCard({ t: c.t, d: c.d, o: opts }, res => {
      if (res === 1) {
        if (victim) { const { t, w } = victim; F.rq = F.rq.filter(x => x !== victim); F.wasted += t.dur - t.left; t.left = t.dur; t.st = 'ready'; t.w = null; F.tq.push(t); w.task = null; say(`✓ ${c.t}: ${t.name} (#${t.v.id}) yeni bir worker’da yeniden kuyruğa alındı; yerine yeni worker başlatıldı.`); }
        else say(`✓ ${c.t}: playbook’a uygun çözüm uygulandı.`);
        return;
      }
      F.mistakes++;
      if (res === 'orphan') { F.orphans++; if (victim) { const { t, w } = victim; w.task = null; F.rq = F.rq.filter(x => x !== victim); t.st = 'orphan'; F.orphanTasks = (F.orphanTasks || []); F.orphanTasks.push({ t, at: F.t + 60 }); } say('✘ Görev running queue’da sahipsiz kaldı: YETİM görev! (60 sn sonra zaman aşımıyla yeniden kuyruğa girecek)'); }
      else if (res === 'kill') { const v = victim ? victim.t.v : F.videos.find(x => x.state === 'transcode' || x.state === 'upload'); if (v) { v.state = 'failed'; cancelVideo(v); F.lost++; } say('✘ Kurtarılabilir bir hata için video feda edildi.'); }
      else if (res === 'stallS') { F.stallS = 40; say('✘ Scheduler 40 sn boyunca görev dağıtamadı; kuyruklar birikti.'); }
      else if (res === 'stallH') { F.stallH = 45; say('✘ Completion handler 45 sn boyunca metadata yazamadı; videolar “hazır” olamıyor.'); }
      else if (res === 'stallA') { F.stallA = 40; say('✘ 40 sn boyunca yeni yükleme alınamadı.'); }
      const right = c.o.find(o => o[1] === 1)[0]; say(`   Playbook: “${right}”.`);
    });
  }
  function openCard(c, cb) {
    F.card = c; F.wasRunning = F.running; F.running = false;
    const order = [...c.o].sort(() => F.r() - .5);
    card.innerHTML = '';
    card.append(el('div', { class: 'goal' }, el('b', { text: 'Olay: ' + c.t }), el('p', { text: c.d, style: { margin: '.3em 0 .6em' } }),
      el('div', { class: 'pool' }, ...order.map(([txt, res]) => el('button', { class: 'token', text: txt, onclick: () => {
        card.innerHTML = ''; F.card = null; try { cb(res); } catch (e) { console.error(e); }
        if (res === 1) api.toast('Doğru hamle!'); F.running = F.wasRunning; drawF1Panel(); drawHud();
      } }))), el('small', { class: 'muted', text: 'Oyun duraklatıldı; bir aksiyon seç.' })));
    drawF1Panel();
  }
  function f1Step() {
    F.t += DT;
    F.stallS = Math.max(0, F.stallS - DT); F.stallH = Math.max(0, F.stallH - DT); F.stallA = Math.max(0, F.stallA - DT);
    // geliş
    if (F.t >= F.nextArrive && F.t < ROUND) {
      F.nextArrive += ARRIVE;
      if (F.stallA > 0) say('… yükleme reddedildi (API kesintisi)'); else {
        newVideo(false);
        if (!cfg.presign && F.vid % 10 === 0) newVideo(true);
      }
    }
    // olaylar
    const ev = F.events.find(e => !e.fired && F.t >= e.t);
    if (ev) { ev.fired = true; fireEvent(ev.k); }
    // yetim zaman aşımı
    (F.orphanTasks || []).forEach(o => { if (!o.re && F.t >= o.at) { o.re = true; if (o.t.v.state !== 'stopped' && o.t.v.state !== 'failed') { o.t.st = 'ready'; o.t.left = o.t.dur; F.tq.push(o.t); } } });
    // videolar
    for (const v of F.videos) {
      if (v.state === 'stopped' || v.state === 'failed' || v.state === 'ready') continue;
      if (v.state === 'upload') { v.left -= DT; if (v.left <= 0) { v.state = 'pre'; v.left = 1 + (v.gop && !v.old ? 0 : 3); if (v.old && v.gop) v.serverSplit = true; } }
      else if (v.state === 'pre') { v.left -= DT; if (v.left <= 0) { v.state = 'dl'; v.left = v.mq ? 1 : v.size / MQ_BW; } }
      else if (v.state === 'dl') { v.left -= DT; if (v.left <= 0) { v.state = 'transcode'; v.stage = 'stage2'; makeTasks(v); } }
      else if (v.state === 'transcode' && v.stage === 'post') { v.left -= DT; if (v.left <= 0) { v.state = 'complete'; v.left = 1; } }
      else if (v.state === 'complete') { if (F.stallH > 0) continue; v.left -= DT; if (v.left <= 0) { v.state = 'ready'; v.readyAt = F.t; if (!v.attacker) F.ready.push(F.t - v.t0); } }
    }
    // worker'lar
    schedule();
    for (const rec of [...F.rq]) { rec.t.left -= DT; if (rec.t.left <= 0) finishTask(rec); }
    for (const w of F.workers) w.util = w.util * 0.98 + (w.task ? 0.02 : 0);
    schedule();
    if (F.t >= ROUND) f1End();
  }
  function f1End() {
    F.running = false; F.done = true;
    const n = F.ready.length, avg = n ? F.ready.reduce((a, b) => a + b, 0) / n : 0;
    const okReady = n >= 40, okAvg = n > 0 && avg < 60, okMal = F.malWrong === 0 && F.malStopped === F.malDetected, okOrph = F.orphans === 0;
    say(`Tur bitti: hazır ${n} (hedef ≥ 40) · ort. ${avg.toFixed(1)} sn (hedef < 60) · bozuk ${F.malStopped}/${F.malDetected} doğru durduruldu · yetim ${F.orphans}.`);
    if (okReady && okAvg && okMal && okOrph) star(0, 'Fabrika hedefleri tuttu!');
    else {
      const tips = [];
      if (!okReady) tips.push('daha fazla video bitirmek için Encoder sayısını artır, kesintilerde doğru playbook’u seç');
      if (!okAvg) tips.push(`ortalama süre yüksek: ${!cfg.gop ? 'GOP bölmeyi aç; ' : ''}${!cfg.mq ? 'message queue’yu aç; ' : ''}Encoder kuyruğuna bak`);
      if (!okMal) tips.push('bozuk videoda retry etme, yoksayma: görevleri durdurup hata kodu dön');
      if (!okOrph) tips.push('çöken worker’ın görevini yeni worker’da tekrar dene; running queue’da sahipsiz bırakma');
      say('✘ İpucu: ' + tips.join(' · ')); api.toast('Hedeflerden biri tutmadı. Log’a bak ve yeni tur başlat.');
    }
    drawF1Panel();
  }
  function f1Draw() {
    const wide = W >= 600, s = W / 1000, y = v => v * H / 560, fs = wide ? Math.max(9, Math.min(13, W / 70)) : 10.5;
    const L = wide ? {
      up: { x: 10, y: y(50), w: 130 * s, step: y(52), n: 9, cols: 1 }, bw: 150 * s, bh: y(60),
      orig: [270 * s, y(90)], pre: [270 * s, y(270)], dag: [270 * s, y(450)], rm: { x: 420 * s, y: y(130), w: 150 * s, h: y(310) },
      wk: { x: 620 * s, y: y(70), rowH: y(95), w: 230 * s, sz: Math.min(26, 230 * s / 10) }, out: [920 * s, y(120)], cq: [920 * s, y(300)], ready: [920 * s, y(440)],
    } : {
      up: { x: 8, y: H * .06, w: (W - 30) / 2, step: H * .058, n: 8, cols: 2 }, bw: W * .29, bh: H * .07,
      orig: [W * .17, H * .35], pre: [W * .5, H * .35], dag: [W * .83, H * .35], rm: { x: W * .03, y: H * .44, w: W * .44, h: H * .3 },
      wk: { x: W * .52, y: H * .45, rowH: H * .06, w: W * .46, sz: Math.min(H * .028, W * .46 / 11) }, out: [W * .17, H * .87], cq: [W * .5, H * .87], ready: [W * .83, H * .86],
    };
    ctx.textBaseline = 'middle';
    const box = ([cx, cy], label, col, hot) => { ctx.fillStyle = hot ? '#4a1620' : '#0d3b41'; ctx.strokeStyle = hot ? C.bad : col; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(cx - L.bw / 2, cy - L.bh / 2, L.bw, L.bh, 8); ctx.fill(); ctx.stroke(); ctx.fillStyle = C.sand; ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(label, cx, cy, L.bw - 6); };
    const line = (a, b) => { ctx.strokeStyle = '#1f5a60'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); };
    const rmC = [L.rm.x + L.rm.w / 2, L.rm.y + L.rm.h / 2], wkC = [L.wk.x, L.wk.y + L.wk.rowH * 2.2];
    line(L.orig, L.pre); line(L.pre, L.dag); line(L.dag, rmC); line(rmC, wkC); line(wide ? [L.wk.x + L.wk.w + 4, L.wk.y + L.wk.rowH * .5] : [L.wk.x + L.wk.w * .3, L.wk.y + L.wk.rowH * 5.1], L.out); line(L.out, L.cq); line(L.cq, L.ready);
    // yükleme şeridi
    ctx.fillStyle = C.muted; ctx.font = `${fs}px Rubik, sans-serif`; ctx.textAlign = 'left'; ctx.fillText('Yüklemeler', L.up.x, L.up.y - fs * 1.2);
    const ups = F.videos.filter(v => v.state === 'upload').slice(-L.up.n);
    const rows = Math.ceil(L.up.n / L.up.cols);
    ups.forEach((v, i) => {
      const col = Math.floor(i / rows), row = i % rows, x = L.up.x + col * (L.up.w + 14), yy = L.up.y + row * L.up.step, bh = Math.max(5, L.up.step * .3), p = 1 - Math.max(0, v.left) / v.uploadDur;
      ctx.fillStyle = '#ffffff12'; ctx.fillRect(x, yy, L.up.w, bh); ctx.fillStyle = v.attacker ? C.bad : v.gop && !v.old ? C.good : C.gold; ctx.fillRect(x, yy, L.up.w * p, bh);
      ctx.fillStyle = C.sand; ctx.font = `${wide ? fs - 2 : fs - 1}px Rubik, sans-serif`; ctx.fillText(`#${v.id} ${v.size}MB${v.old ? ' eski' : ''}${v.attacker ? ' yetkisiz' : ''}`, x + 2, yy + bh + fs * .6);
    });
    const preN = F.videos.filter(v => v.state === 'pre').length, dlN = F.videos.filter(v => v.state === 'dl').length;
    box(L.orig, 'Original storage', C.gold);
    box(L.pre, `Preprocessor${preN ? ' · ' + preN : ''}`, C.blue);
    box(L.dag, `DAG scheduler${dlN && !cfg.mq ? ' · bekliyor ' + dlN : ''}`, C.violet);
    // resource manager: 3 kuyruk
    const hot = F.stallS > 0, R = L.rm;
    ctx.fillStyle = hot ? '#4a1620' : '#0d3b41'; ctx.strokeStyle = hot ? C.bad : C.teal; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(R.x, R.y, R.w, R.h, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.sand; ctx.textAlign = 'center'; ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.fillText('Resource manager', R.x + R.w / 2, R.y + fs * 1.2, R.w - 6);
    const freeW = F.workers.filter(w => !w.task && !w.dead).length;
    [['Task queue', F.tq.filter(t => t.st === 'ready').length, 60], ['Worker queue', freeW, BUDGET], ['Running queue', F.rq.length, BUDGET]].forEach(([n, v, mx], i) => {
      const yy = R.y + fs * 2.6 + i * (R.h - fs * 3) / 3; ctx.fillStyle = C.muted; ctx.font = `${fs - 1}px Rubik, sans-serif`; ctx.textAlign = 'left'; ctx.fillText(`${n}: ${v}`, R.x + 8, yy, R.w - 14);
      const bh = Math.max(5, fs * .8); ctx.fillStyle = '#ffffff12'; ctx.fillRect(R.x + 8, yy + fs * .7, R.w - 16, bh); ctx.fillStyle = i === 0 && v > 30 ? C.bad : C.teal; ctx.fillRect(R.x + 8, yy + fs * .7, (R.w - 16) * Math.min(1, v / mx), bh);
    });
    // worker havuzu
    ctx.textAlign = 'left'; ctx.font = `${fs - 1}px Rubik, sans-serif`;
    TYPES.forEach(([k, n, col], i) => {
      const yy = L.wk.y + i * L.wk.rowH; ctx.fillStyle = C.muted; ctx.fillText(n, L.wk.x, yy);
      const ws = F.workers.filter(w => w.type === k), sz = Math.max(6, Math.min(L.wk.sz, L.wk.w / Math.max(1, ws.length) - 3)), per = Math.max(1, Math.floor(L.wk.w / (sz + 3)));
      ws.forEach((w, j) => { const x = L.wk.x + (j % per) * (sz + 3), yyy = yy + fs * .7 + Math.floor(j / per) * (sz + 3); ctx.fillStyle = w.task ? col : '#ffffff14'; ctx.globalAlpha = w.retire ? .4 : 1; ctx.fillRect(x, yyy, sz, sz); ctx.globalAlpha = 1; });
    });
    // çıkış
    const postN = F.videos.filter(v => v.stage === 'post' && v.state === 'transcode').length, compN = F.videos.filter(v => v.state === 'complete').length;
    box(L.out, `Transcoded → CDN${postN ? ' · ' + postN : ''}`, C.violet);
    box(L.cq, `Completion queue${compN ? ' · ' + compN : ''}`, C.teal, F.stallH > 0);
    ctx.fillStyle = C.good; ctx.font = `800 ${fs * 1.8}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(String(F.ready.length), L.ready[0], L.ready[1] - fs * .6); ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.fillText('HAZIR', L.ready[0], L.ready[1] + fs * 1.3);
    const p = Math.min(1, F.t / ROUND); ctx.fillStyle = '#ffffff12'; ctx.fillRect(0, H - 6, W, 6); ctx.fillStyle = C.coral; ctx.fillRect(0, H - 6, W * p, 6);
    if (F.stallA > 0) { ctx.fillStyle = C.bad; ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.textAlign = 'left'; ctx.fillText('Yükleme durdu (API)', 10, H - 18); }
    if (!F.running && !F.done && !F.card) { ctx.fillStyle = '#041c20b0'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = C.sand; ctx.textAlign = 'center'; ctx.font = `600 ${fs * 1.3}px Rubik, sans-serif`; ctx.fillText(F.t ? 'Duraklatıldı' : 'Ayarla ve Başlat’a bas', W / 2, H / 2); }
  }

  // ===================== FAZ 2 =====================
  const c2 = { k: CAT, ver: 5, od: false, regional: false, own: false };
  let G = null;
  function f2Panel() {
    const p = panels[1]; p.innerHTML = '';
    const kv = el('b', { text: c2.k >= CAT ? 'hepsi (1000)' : String(c2.k) });
    const toK = v => v >= 100 ? CAT : Math.max(1, Math.round(Math.pow(10, v / 100 * 3)));
    const fromK = k => k >= CAT ? 100 : Math.round(Math.log10(k) / 3 * 100);
    const vv = el('b', { text: String(c2.ver) });
    const sw = (k, label, desc) => el('label', {}, el('span', {}, el('input', { type: 'checkbox', checked: c2[k], id: 'c14g-' + k, onchange: e => { c2[k] = e.target.checked; f2Note(k); drawHud(); } }), ' ' + label), el('small', { class: 'muted', text: desc }));
    p.append(
      el('div', { class: 'sliders' },
        el('label', {}, el('span', {}, 'CDN eşiği — ilk K popüler video CDN’den: ', kv), el('input', { type: 'range', min: 0, max: 100, value: fromK(c2.k), id: 'c14g-k', 'aria-label': 'CDN eşiği', oninput: e => { c2.k = toK(+e.target.value); kv.textContent = c2.k >= CAT ? 'hepsi (1000)' : String(c2.k); drawHud(); } }), el('input', { type: 'number', min: 1, max: 1000, value: c2.k, 'aria-label': 'K değeri', style: { maxWidth: '110px' }, onchange: e => { c2.k = Math.max(1, Math.min(CAT, Math.round(+e.target.value) || 1)); kv.textContent = c2.k >= CAT ? 'hepsi (1000)' : String(c2.k); p.querySelector('#c14g-k').value = fromK(c2.k); drawHud(); } })),
        el('label', {}, el('span', {}, 'Az popülerler için encoded versiyon: ', vv), el('input', { type: 'range', min: 2, max: 5, value: c2.ver, oninput: e => { c2.ver = +e.target.value; vv.textContent = c2.ver; drawHud(); } }))),
      el('div', { class: 'sliders' }, sw('od', 'Kısa videoları on-demand encode et', 'Depolama yok; ilk izlemede +1 sn'), sw('regional', 'Bölgesel dağıtım', 'Bölgesel popüler video sadece kendi bölgesine'), sw('own', 'Kendi CDN’i + ISP ortaklığı', `Sabit ${money(OWN_FIX)}/gün, $${P_OWN}/GB`)),
      el('div', { class: 'simctl' }, el('button', { class: 'primary', id: 'c14g-run', text: '▶ Günü oynat (24 saat)', onclick: f2Run }), el('span', { class: 'muted', text: 'Hedef: fatura ≤ $75.000 ve ortalama başlatma < 1,5 sn.' })));
  }
  function f2Note(k) {
    const b = bill(c2);
    if (k === 'own' && c2.own) { const big = bill({ ...c2, own: false }); say(`Kendi CDN’i: sabit ${money(OWN_FIX)}/gün. Bu ölçekte toplam ${money(b.total)} (onsuz ${money(big.total)}). Sabit maliyet ancak çok daha büyük trafikte kendini öder.`); }
    else if (k === 'regional') say(c2.regional ? 'Bölgesel dağıtım: bölgesel popüler videolar diğer bölgelere kopyalanmıyor (CDN kalemi −%15, oyun varsayımı).' : 'Bölgesel dağıtım kapalı.');
    else if (k === 'od') say(c2.od ? 'Kısa az popüler videolar istek gelince encode ediliyor: encoded kopya depolaması yok, ilk izleme biraz gecikmeli.' : 'On-demand kapalı.');
    void b;
  }
  function f2Run() {
    if (G && G.running) return;
    G = { h: 0, acc: 0, running: true, cost: 0, cfg: { ...c2 } };
    panels[1].querySelectorAll('input,button#c14g-run').forEach(x => x.disabled = true);
    say(`Gün başladı: K=${c2.k}, versiyon=${c2.ver}, on-demand=${c2.od ? 'açık' : 'kapalı'}, bölgesel=${c2.regional ? 'açık' : 'kapalı'}, kendi CDN=${c2.own ? 'açık' : 'kapalı'}.`);
  }
  const DIURNAL = Array.from({ length: 24 }, (_, h) => 0.6 + 0.4 * Math.sin((h - 9) / 24 * Math.PI * 2) + (h >= 19 && h <= 22 ? .5 : 0));
  const DSUM = DIURNAL.reduce((a, b) => a + b, 0);
  function f2Tick(dt) {
    if (!G || !G.running) return;
    G.acc += dt * (api.reduced() ? 8 : 2);
    while (G.acc >= 1 && G.h < 24) {
      G.acc -= 1; const b = bill(G.cfg); const part = DIURNAL[G.h] / DSUM; G.cost += (b.cdn + b.vs) * part + b.fixed / 24; G.h++;
      if (G.h === 24) {
        G.running = false; panels[1].querySelectorAll('input,button#c14g-run').forEach(x => x.disabled = false);
        const okC = G.cost <= 75000, okL = b.lat < 1.5;
        say(`Gün bitti: fatura ${money(G.cost)} (%${Math.round((1 - G.cost / 150000) * 100)} tasarruf) · ort. başlatma ${b.lat.toFixed(2).replace('.', ',')} sn.`);
        if (okC && okL) star(1, 'Fatura yarıya indi, izleyiciler beklemiyor.');
        else say('✘ ' + (!okC ? 'Fatura hâlâ yüksek: daha az videoyu CDN’den sun ya da bölgesel dağıtım/daha az versiyon dene. ' : '') + (!okL ? 'Başlatma gecikmesi yüksek: popüler videoların çoğu CDN’de kalmalı (K’yı büyüt).' : ''));
      }
    }
  }
  function f2Draw() {
    const nar = W < 600, b = bill(c2), fs = nar ? 10.5 : Math.max(9, Math.min(13, W / 70));
    const x0 = W * .05, x1 = nar ? W * .95 : W * .62, y0 = nar ? H * .07 : H * .1, y1 = nar ? H * .42 : H * .82, N = 120;
    const vmax = 1; // i=1 için 1/i
    ctx.fillStyle = C.muted; ctx.font = `${fs}px Rubik, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(nar ? 'Popülerlik (Zipf) · altın = CDN, gri = sunucu' : 'Popülerlik (ilk 120 video, Zipf) · altın = CDN, gri = video sunucuları', x0, y0 - fs, W - x0 - 4);
    const bw = (x1 - x0) / (N + 8);
    for (let i = 1; i <= N; i++) { const h = (y1 - y0) * Math.sqrt((1 / i) / vmax); ctx.fillStyle = i <= c2.k ? C.gold : '#6f8f8b'; ctx.fillRect(x0 + (i - 1) * bw, y1 - h, Math.max(1, bw - .5), h); }
    // kuyruk özeti
    const tailShare = 1 - PREFIX[Math.min(CAT, Math.max(N, 0))] / HN;
    const ht = (y1 - y0) * Math.sqrt(tailShare / 3); ctx.fillStyle = c2.k > N ? C.gold : '#6f8f8b'; ctx.fillRect(x0 + (N + 1) * bw, y1 - ht, bw * 6, ht);
    ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.fillText('121–1000', x0 + (N + 4) * bw, y1 + fs); ctx.fillText('1', x0 + bw / 2, y1 + fs);
    ctx.textAlign = 'left'; ctx.fillStyle = C.sand; ctx.fillText(`CDN’den sunulan izlenme payı: %${(b.share * 100).toFixed(1)}`, x0, y1 + fs * 2.6);
    // fatura göstergesi
    const gx = nar ? W * .05 : W * .7, gw = nar ? W * .9 : W * .26, gy = nar ? H * .54 : H * .12;
    const bar = (yy, label, val, max, target, good, txt) => {
      ctx.fillStyle = C.muted; ctx.textAlign = 'left'; ctx.font = `${fs}px Rubik, sans-serif`; ctx.fillText(label, gx, yy);
      ctx.fillStyle = '#ffffff12'; ctx.fillRect(gx, yy + fs, gw, fs * 1.4); ctx.fillStyle = good ? C.good : C.bad; ctx.fillRect(gx, yy + fs, gw * Math.min(1, val / max), fs * 1.4);
      ctx.strokeStyle = C.gold; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(gx + gw * target / max, yy + fs * .6); ctx.lineTo(gx + gw * target / max, yy + fs * 2.8); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.sand; ctx.font = `600 ${fs * 1.2}px Rubik, sans-serif`; ctx.fillText(txt, gx, yy + fs * 3.6);
    };
    bar(gy, 'Günlük fatura (tahmin)', b.total, 160000, 75000, b.total <= 75000, money(b.total));
    bar(gy + fs * 6, 'Ort. başlatma gecikmesi', b.lat, 2.5, 1.5, b.lat < 1.5, b.lat.toFixed(2).replace('.', ',') + ' sn');
    ctx.font = `${fs - 1}px Rubik, sans-serif`; ctx.fillStyle = C.muted;
    [['CDN', b.cdn], ['Video sunucuları', b.vs], ['Sabit (kendi CDN)', b.fixed]].forEach(([n, v], i) => ctx.fillText(`${n}: ${money(v)}`, gx, gy + fs * (12.5 + i * 1.5)));
    if (G) {
      const yy = nar ? H * .95 : H * .9; ctx.fillStyle = '#ffffff12'; ctx.fillRect(gx, yy, gw, fs); ctx.fillStyle = C.coral; ctx.fillRect(gx, yy, gw * G.h / 24, fs);
      ctx.fillStyle = C.sand; ctx.font = `600 ${fs}px Rubik, sans-serif`; ctx.fillText(`Saat ${G.h}/24 · ${money(G.cost)}`, gx, yy - fs * .8);
    }
  }

  // ===================== HUD + döngü =====================
  function drawHud() {
    hud.innerHTML = '';
    hud.append(stat('Yıldız', stars.filter(Boolean).length + ' / 2', stars.every(Boolean) ? 'good' : ''));
    if (phase === 0 && F) {
      const n = F.ready.length, avg = n ? F.ready.reduce((a, b) => a + b, 0) / n : 0;
      hud.append(stat('Oyun saati', `${Math.floor(F.t)} / ${ROUND} sn`), stat('Hazır', `${n} / 40`, n >= 40 ? 'good' : ''), stat('Ort. yükleme→hazır', n ? avg.toFixed(1) + ' sn' : '—', n ? (avg < 60 ? 'good' : 'bad') : ''),
        stat('Bozuk durduruldu', `${F.malStopped} / ${F.malDetected}`, F.malWrong ? 'bad' : 'good'), stat('Yetim görev', String(F.orphans), F.orphans ? 'bad' : 'good'), stat('Boşa compute', Math.round(F.wasted) + ' w·sn'), stat('Yetkisiz yükleme', String(F.unauthorized), F.unauthorized ? 'bad' : 'good'));
    }
    if (phase === 1) { const b = bill(c2); hud.append(stat('Günlük fatura', money(b.total), b.total <= 75000 ? 'good' : 'bad'), stat('Tasarruf', '%' + Math.round((1 - b.total / 150000) * 100)), stat('Ort. başlatma', b.lat.toFixed(2).replace('.', ',') + ' sn', b.lat < 1.5 ? 'good' : 'bad')); }
  }
  function setPhase(i) {
    phase = i; panels.forEach((p, j) => p.hidden = j !== i); card.hidden = i !== 0;
    if (i === 1 && !panels[1].childNodes.length) { f2Panel(); say('Faz 2: Katalogda 1000 video, günde 25M izlenme, hepsi CDN’den: tam $150.000. Ayarları değiştir, tahmini izle, sonra günü oynat.'); }
    if (i === 1 && F && F.running) { F.running = false; drawF1Panel(); say('Faz 1 duraklatıldı.'); }
    resize(); drawTabs(); drawHud();
  }
  let last = performance.now(), raf = 0, hudAcc = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    try {
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      if (phase === 0) {
        if (F.running) { F.acc += dt * cfg.speed; let g = 0; while (F.acc >= DT && F.running && g++ < 200) { F.acc -= DT; f1Step(); } }
        f1Draw();
      } else { f2Tick(dt); f2Draw(); }
      hudAcc += dt; if (hudAcc > .3) { hudAcc = 0; drawHud(); }
    } catch (e) { console.error(e); cancelAnimationFrame(raf); }
  }
  f1Reset(); resize(); drawTabs(); drawHud();
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
