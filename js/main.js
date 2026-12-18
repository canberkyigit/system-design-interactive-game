// Uygulama girişi: HUD, yönlendirme (#harita, #seviye-N, #seviye-N-gorev …), harita ve ayarlar.
import * as St from './state.js';
import { el, esc, $, toast } from './ui.js';
import { ACTS, LEVELS } from './levels-meta.js';
import { renderLevel, starHTML } from './level.js';
import * as FX from './fx.js';

let prevRoute = '', map = null, mapTried = false, levelCleanup = null, selected = null, atlCleanup = null;

let lastRank = null, lastStars = null;
function hud() {
  const S = St.get(); const r = St.rank();
  const ri = St.RANKS.findIndex(x => x[1] === r.name);
  if (lastRank != null && ri > lastRank) FX.rankUp(r.name);
  lastRank = ri;
  const ts = St.totalStars();
  if (lastStars != null && ts > lastStars) { const st = $('#starsTotal'); st.classList.remove('fx-bump'); void st.offsetWidth; st.classList.add('fx-bump'); FX.burstAt(st, { n: 18, stars: true, power: 5, colors: ['#ffd166', '#ffe7a3'] }); }
  lastStars = ts;
  $('#rank').textContent = r.name;
  const prev = [...St.RANKS].reverse().find(x => S.xp >= x[0])[0];
  const pct = r.next ? (S.xp - prev) / (r.next - prev) * 100 : 100;
  $('#xpfill').style.width = pct + '%';
  $('#xptext').innerHTML = `${S.xp} XP` + (r.next ? `<small> · ${r.next - S.xp} kaldı</small>` : '');
  $('#starsTotal').textContent = `★ ${St.totalStars()}/48`;
  document.documentElement.classList.toggle('reduce', !!S.opts.motion);
}

function currentLevel() { let c = 1; for (const L of LEVELS) if (St.unlocked(L.id)) c = L.id; return c; }

function drawActs() {
  const cur = currentLevel();
  $('#acts').innerHTML = '';
  ACTS.forEach(a => {
    const grid = el('div', { class: 'grid' });
    a.ids.forEach(id => {
      const L = LEVELS[id - 1], open = St.unlocked(id);
      grid.append(el('a', { class: `lvl ${open ? '' : 'locked'} ${id === cur && !St.passed(id) ? 'current' : ''}`, href: open ? `#seviye-${id}` : '#harita', onclick: e => { if (!open) { e.preventDefault(); toast(`Önce Seviye ${id - 1} sınavını geç.`); } } },
        el('span', { class: 'n', text: `Seviye ${id}${open ? '' : ' · kilitli'}` }), el('b', { text: L.t }), el('small', { text: L.s }), el('span', { class: 'stars', html: starHTML(St.stars(id)) })));
    });
    $('#acts').append(el('div', { class: 'act fx-reveal' }, el('h3', { text: a.name }), grid));
    FX.stagger(grid, ':scope > .lvl', 60);
  });
  FX.reveal($('#acts'));
}

// ---------- Ada kartı (harita üstü) ----------
const ICON = {
  lock: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="9" width="12" height="9" rx="2.2" fill="currentColor"/><path d="M6.6 9V6.6a3.4 3.4 0 0 1 6.8 0V9" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  check: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor"/><path d="m5.8 10.2 2.8 2.8 5.6-6" fill="none" stroke="#062a2f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  flag: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.5v15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6 3.5h9l-2.4 3.2L15 10H6Z" fill="currentColor"/></svg>',
  chev: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7.5 5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
function lvlState(id) { return St.passed(id) ? 'done' : !St.unlocked(id) ? 'locked' : id === currentLevel() ? 'cur' : 'open'; }
const STATE_TXT = { done: 'Geçildi', cur: 'Sıradaki ada', open: 'Açık', locked: 'Kilitli' };

function islandCard(id) {
  const card = $('#islandCard'); const L = LEVELS[id - 1]; const open = St.unlocked(id);
  const prev = selected; selected = id;
  const dir = prev && prev !== id ? Math.sign(id - prev) : 0;
  const wasHidden = card.hidden;
  card.hidden = false;
  map?.select?.(id);
  const state = lvlState(id), act = ACTS.findIndex(a => a.ids.includes(id));
  card.dataset.state = state; card.dataset.act = act + 1;
  const stars = el('div', { class: 'stars', role: 'img', html: starHTML(St.stars(id)), 'aria-label': `${St.stars(id)}/3 yıldız` });
  [...stars.children].forEach((s, i) => s.style.setProperty('--i', i));
  const go = el('button', { class: 'primary', text: open ? (St.lv(id).seen.length ? 'Devam et' : 'Adaya çık') : 'Kilitli', disabled: !open, onclick: () => { location.hash = `seviye-${id}`; } });
  const body = el('div', { class: 'ic-body' },
    el('div', { class: 'ic-top' },
      el('div', { class: 'num', text: `Seviye ${id} · ${ACTS[act].name.split(' · ')[1]}` }),
      el('span', { class: `ic-chip ${state}`, html: (state === 'locked' ? ICON.lock : state === 'done' ? ICON.check : state === 'cur' ? ICON.flag : '') + `<span>${STATE_TXT[state]}</span>` })),
    el('h3', { text: L.t }), el('p', { class: 'muted', text: L.s }),
    stars,
    open ? null : el('p', { class: 'lockmsg', html: `${ICON.lock}<span>Kilitli: Seviye ${id - 1} sınavını en az %60 ile geç.</span>` }),
    el('div', { class: 'btns' },
      el('span', { class: `ic-go${state === 'cur' ? ' pulse' : ''}` }, go),
      id > 1 ? el('button', { class: 'ghost', text: '‹', 'aria-label': 'Önceki ada', onclick: () => { map?.focus(id - 1); islandCard(id - 1); } }) : null,
      id < 16 ? el('button', { class: 'ghost', text: '›', 'aria-label': 'Sonraki ada', onclick: () => { map?.focus(id + 1); islandCard(id + 1); } }) : null));
  const still = FX.reduced();
  card.querySelectorAll('.ic-old').forEach(o => o.remove()); // hâlâ solmakta olanlar
  const old = card.querySelector('.ic-body');
  if (dir && !still && old) {
    // eski içerik kayarak çıkar, yenisi diğer yönden gelir (çapraz geçiş)
    const focusIn = old.contains(document.activeElement);
    old.classList.add('ic-old'); old.inert = true; old.setAttribute('aria-hidden', 'true');
    old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * 28}px)` }], { duration: 170, easing: 'ease-in', fill: 'forwards' }).onfinish = () => old.remove();
    card.prepend(body);
    body.animate([{ opacity: 0, transform: `translateX(${dir * 34}px)` }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 110, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    // odak gezinme düğmesinde kalsın (klavye kullanıcıları için)
    const nav = body.querySelector(dir > 0 ? '[aria-label="Sonraki ada"]' : '[aria-label="Önceki ada"]');
    if (focusIn) (nav || go).focus({ preventScroll: true });
  } else {
    const hadFocus = card.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
    card.innerHTML = ''; card.append(body);
    if (hadFocus) body.querySelector(`[aria-label="${hadFocus}"]`)?.focus({ preventScroll: true });
    if (still) { /* son durum yeterli */ }
    else if (wasHidden || $('#view-map').classList.contains('fx-enter')) { card.classList.remove('ic-enter'); void card.offsetWidth; card.classList.add('ic-enter'); }
    else if (prev === id) FX.pop(card, 1.015); // aynı adaya yeniden dokunuldu: küçük bir onay
  }
  if (!still) stars.classList.add('ic-pop');
  titleProgress();
}

// ---------- Harita başlığı: üst satır, kelime kelime giriş, ilerleme ve "listeye in" ipucu ----------
function decorateTitle() {
  const t = $('.map-title'); if (!t || t.dataset.fx) return; t.dataset.fx = '1';
  t.prepend(el('div', { class: 'mt-kicker' }, el('span', { class: 'mt-dot', 'aria-hidden': 'true' }), el('span', { text: 'Takımada haritası · 16 ada' }), el('span', { class: 'mt-prog' })));
  const h = t.querySelector('h1');
  if (h) { const words = h.textContent.trim().split(/\s+/); h.textContent = ''; words.forEach((w, i) => { const sp = el('span', { class: 'mt-w', text: w }); sp.style.setProperty('--i', i); h.append(sp, i < words.length - 1 ? ' ' : ''); }); }
  const hint = el('button', { class: 'mt-scroll ghost', type: 'button', html: `<span>Seviye listesi</span>${ICON.chev}`, onclick: () => $('.levels-band')?.scrollIntoView({ behavior: FX.reduced() ? 'auto' : 'smooth', block: 'start' }) });
  t.after(hint);
  titleProgress();
}
function titleProgress() {
  const p = $('.mt-prog'); if (!p) return;
  const n = LEVELS.filter(L => St.passed(L.id)).length;
  p.textContent = n === LEVELS.length ? '· tümü geçildi' : n ? `· ${n} ada geçildi` : '';
}

// ---------- Seviye bandı süslemeleri: perde ilerlemesi, durum rozetleri, kilitli kart sarsıntısı ----------
// drawActs #acts içeriğini her yenilediğinde (MutationObserver) yeniden uygulanır; drawActs'a dokunmaz.
const ACT_COLORS = ['#58b38a', '#d9b26f', '#4fb0a6', '#e8d7b0'];
function decorActs() {
  const box = $('#acts'); if (!box) return;
  box.querySelectorAll('.act').forEach(actEl => {
    if (actEl.dataset.fxd) return; actEl.dataset.fxd = '1';
    const h = actEl.querySelector('h3'); const ai = ACTS.findIndex(a => a.name === h?.textContent);
    if (ai < 0) return;
    const ids = ACTS[ai].ids, done = ids.filter(id => St.passed(id)).length;
    actEl.dataset.act = ai + 1; actEl.style.setProperty('--ac', ACT_COLORS[ai]);
    const fill = el('b'); fill.style.setProperty('--p', (done / ids.length).toFixed(3));
    h.after(el('div', { class: 'act-prog', role: 'img', 'aria-label': `${ids.length} adadan ${done} tanesi geçildi` }, el('i', {}, fill), el('span', { text: `${done}/${ids.length}` })));
    actEl.querySelectorAll('.lvl').forEach((c, i) => {
      const id = ids[i]; if (!id) return;
      const s = lvlState(id);
      if (s === 'done') c.classList.add('fx-done');
      if (c.classList.contains('current')) c.append(el('span', { class: 'lvl-next', text: 'Sıradaki' }));
      else if (s === 'locked' || s === 'done') c.append(el('span', { class: `lvl-badge ${s}`, html: s === 'locked' ? ICON.lock : ICON.check }));
    });
  });
}
function installActsFx() {
  const box = $('#acts'); if (!box || box.dataset.fx) return; box.dataset.fx = '1';
  new MutationObserver(decorActs).observe(box, { childList: true });
  box.addEventListener('click', e => { const c = e.target.closest('.lvl.locked'); if (c) { FX.shake(c); const b = c.querySelector('.lvl-badge'); b && FX.pop(b, 1.3); } });
  decorActs();
}

async function ensureMap() {
  if (mapTried) return; mapTried = true;
  decorateTitle(); installActsFx();
  try {
    const { createMap } = await import('./map3d.js');
    map = createMap($('#map3d'), {
      onSelect: id => islandCard(id),
      onHover: (id, x, y) => {
        // Etiket adanın tepesine demirlenir; konum yumuşakça kayar, görünürlük solarak değişir.
        const t = $('#hoverTag');
        if (!id) { t.classList.remove('on'); return; }
        const wasOn = !t.hidden && t.classList.contains('on');
        if (t.dataset.id !== String(id)) {
          t.dataset.id = id; const s = lvlState(id), n = St.stars(id);
          t.innerHTML = `<span class="ht-in ${s}"><small>Seviye ${id}${s === 'locked' ? ' · kilitli' : s === 'done' ? ' · geçildi' : ''}</small><b>${esc(LEVELS[id - 1].t)}</b>${s === 'locked' ? '' : `<span class="ht-st">${starHTML(n)}</span>`}</span>`;
        }
        t.hidden = false;
        t.style.setProperty('--x', Math.round(x) + 'px'); t.style.setProperty('--y', Math.round(y) + 'px');
        if (!wasOn) { t.classList.add('snap'); void t.offsetWidth; t.classList.remove('snap'); }
        t.classList.add('on');
      },
    });
    if (!map) throw new Error('WebGL yok');
    $('#mapLoading').remove();
    map.start();
    islandCard(currentLevel());
  } catch (e) {
    console.warn(e);
    const l = $('#mapLoading'); if (l) l.textContent = '3B harita bu cihazda açılamadı. Aşağıdaki listeden devam edebilirsin.';
    islandCard(currentLevel());
  }
}

async function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  const m = /^seviye-(\d+)(?:-(gorev|sinav|kitap))?$/.exec(h);
  if (levelCleanup) { levelCleanup(); levelCleanup = null; }
  if (atlCleanup) { atlCleanup(); atlCleanup = null; }
  $('#view-atolye').hidden = true; $('#view-atolye').innerHTML = '';
  if (h === 'atolye') {
    prevRoute = 'atl';
    $('#view-map').hidden = true; $('#view-level').hidden = true; $('#view-level').innerHTML = ''; map?.stop();
    $('#view-atolye').hidden = false; window.scrollTo(0, 0); FX.enterView($('#view-atolye'));
    try { const { renderAtolye } = await import('./atolye.js'); atlCleanup = renderAtolye($('#view-atolye')); }
    catch (e) { console.error(e); $('#view-atolye').innerHTML = '<div class="lvl-body"><p>Atölye yüklenemedi.</p></div>'; }
    document.title = 'Serbest atölye · System Design Interactive Game';
    return;
  }
  if (m && +m[1] >= 1 && +m[1] <= 16) {
    const id = +m[1];
    if (!St.unlocked(id)) { toast(`Seviye ${id} kilitli. Önce Seviye ${id - 1} sınavını geç.`); location.hash = 'harita'; return; }
    $('#view-map').hidden = true; $('#view-level').hidden = false; map?.stop();
    window.scrollTo(0, 0);
    levelCleanup = await renderLevel($('#view-level'), id, m[2] || 'yol');
    if (prevRoute !== 'L' + id) FX.enterView($('#view-level'));
    prevRoute = 'L' + id;
    document.title = `Seviye ${id}: ${LEVELS[id - 1].t} · System Design Interactive Game`;
  } else {
    $('#view-level').hidden = true; $('#view-level').innerHTML = ''; $('#view-map').hidden = false;
    if (prevRoute !== 'map') { if (prevRoute) window.scrollTo(0, 0); FX.enterView($('#view-map')); }
    prevRoute = 'map';
    document.title = 'System Design Interactive Game';
    drawActs();
    await ensureMap();
    if (map) { map.refresh(); map.start(); }
    if (selected) islandCard(selected);
  }
}

function settings() {
  const d = $('#settings');
  $('#menuBtn').onclick = () => { $('#optFree').checked = !!St.get().opts.free; $('#optMotion').checked = !!St.get().opts.motion; d.showModal(); };
  $('#optFree').onchange = e => { St.setOpt('free', e.target.checked); drawActs(); map?.refresh(); };
  $('#optMotion').onchange = e => St.setOpt('motion', e.target.checked);
  let armed = false;
  $('#resetBtn').onclick = e => { if (!armed) { armed = true; e.target.textContent = 'Emin misin? Tekrar bas'; return; } St.reset(); armed = false; e.target.textContent = 'İlerlemeyi sıfırla'; d.close(); toast('İlerleme sıfırlandı.'); location.hash = 'harita'; drawActs(); map?.refresh(); };
}

function start(saved) {
  if (saved && saved.levels) St.replace(saved);
  St.onChange(() => { hud(); });
  hud(); settings(); FX.install();
  addEventListener('hashchange', route);
  route();
}
const hot = window.claude?.hot;
hot?.ready ? hot.ready(start) : start(hot?.data);
void esc;
