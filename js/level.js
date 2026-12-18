// Seviye oynatıcı: Yolculuk (brifing + kavramlar + akışlar + trade-off) · Görev (simülasyon) · Sınav · Kitapçık
import * as St from './state.js';
import { el, esc, toast, giveXP, shuffle, C, reducedMotion } from './ui.js';
import { mountDiagram } from './widgets/diagram.js';
import { mountInteraction } from './widgets/interact.js';
import { LEVELS } from './levels-meta.js';
import * as FX from './fx.js';

const pad = n => String(n).padStart(2, '0');
// Sayıya yönelme eki: 2'ye, 3'e, 6'ya, 9'a, 10'a …
const dat = n => (n % 10 === 0 ? 'a' : ({ 2: 'ye', 6: 'ya', 7: 'ye', 9: 'a' })[n % 10] || 'e');
const cache = {};
const tries = {}; // oturum içi sınav denemesi: her denemede farklı soru sırası
const EASE = 'cubic-bezier(.2,.8,.3,1)';
const SPRING = 'cubic-bezier(.3,1.5,.5,1)';
const GOLDS = ['#ffd166', '#ffe7a3', '#ff6b4a', '#f4ead5'];
const GREENS = ['#5ee6a8', '#3cc6b4', '#ffd166', '#f4ead5'];
const anim = (node, frames, opts) => (node && !FX.reduced() ? node.animate(frames, { easing: EASE, ...opts }) : null);
// Kademeli giriş; bitince fx-in sınıfını sök ki hover dönüşümleri yeniden çalışsın
function stagger(box, sel, step) {
  if (!box || FX.reduced()) return;
  FX.stagger(box, sel, step);
  box.querySelectorAll('.fx-in').forEach(c => c.addEventListener('animationend', function done(e) { if (e.target !== c) return; c.classList.remove('fx-in'); c.style.animationDelay = ''; c.removeEventListener('animationend', done); }));
}

// Küçük çizgi ikonlar (stroke: currentColor)
const ico = (d, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const TAB_ICONS = {
  yol: ico('<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 17c4-1 2-5 5-7s3-1 3-2"/>'),
  gorev: ico('<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/>'),
  sinav: ico('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8.5 12.2 2.6 2.6 4.6-5.3"/>'),
  kitap: ico('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/>'),
};
const CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path pathLength="1" d="m3.6 8.4 2.9 2.9 5.9-6.6"/></svg>';
const HB_ICONS = {
  nums: ico('<path d="M9 4 7 20M17 4l-2 16M4 9h16M3.5 15h16"/>'),
  tips: ico('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5.9 1.2.9 2V16h5.4v-.2c0-.8.3-1.5.9-2A6 6 0 0 0 12 3Z"/>'),
  concepts: ico('<path d="M12 3 3 7.5l9 4.5 9-4.5Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>'),
  glossary: ico('<path d="M4 18 8.5 6 13 18M5.7 14h5.6"/><path d="M15 10.5c.6-.9 1.5-1.3 2.6-1.3 1.6 0 2.4.9 2.4 2.4V18m0-4.2c-3.8 0-5.3.7-5.3 2.2 0 1.2.9 2 2.2 2 1.7 0 3.1-1.3 3.1-3"/>'),
  reading: ico('<path d="M12 6.5C10 5 7.5 4.5 4 4.8V18c3.5-.3 6 .2 8 1.7 2-1.5 4.5-2 8-1.7V4.8C16.5 4.5 14 5 12 6.5Z"/><path d="M12 6.5v13"/>'),
  blogs: ico('<path d="M5 19a1 1 0 1 0 0 .01"/><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/>'),
};

async function loadLevel(id) {
  if (cache[id]) return cache[id];
  const res = await fetch(`data/ch${pad(id)}.json`);
  if (!res.ok) throw new Error('İçerik bulunamadı');
  const data = await res.json();
  let mod = {};
  try { mod = (await import(`./levels/ch${pad(id)}.js`)).default || {}; } catch (e) { console.warn('level module', id, e); }
  return (cache[id] = { data, mod });
}

// Bir yıldızın bir öğeden başlıktaki yıldıza uçması
function flyStar(from, to, done) {
  if (!from || !to || FX.reduced()) { done && done(); return; }
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const s = el('div', { class: 'lv-flystar', 'aria-hidden': 'true', text: '★' });
  const x = a.left + a.width / 2, y = a.top + a.height / 2;
  s.style.left = x + 'px'; s.style.top = y + 'px';
  document.body.append(s);
  const dx = b.left + b.width / 2 - x, dy = b.top + b.height / 2 - y;
  const an = s.animate([
    { transform: 'translate(-50%,-50%) scale(.4) rotate(0)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1.6) rotate(40deg)', opacity: 1, offset: .2 },
    { transform: `translate(calc(-50% + ${dx * .5}px), calc(-50% + ${dy * .5 - 60}px)) scale(1.2) rotate(160deg)`, opacity: 1, offset: .6 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.7) rotate(300deg)`, opacity: .3 }], { duration: 950, easing: 'cubic-bezier(.4,.1,.3,1)' });
  an.onfinish = () => { s.remove(); done && done(); };
}

export async function renderLevel(root, id, sub) {
  const cleanups = [];
  const cleanup = () => { cleanups.splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } }); };
  root.innerHTML = '<div class="lvl-body"><div class="lv-loading" role="status"><span class="lv-spin" aria-hidden="true"></span><p class="muted">Ada yükleniyor…</p></div></div>';
  let pack;
  try { pack = await loadLevel(id); }
  catch (e) { root.innerHTML = `<div class="lvl-body"><div class="card"><h2>Bu ada henüz inşa ediliyor</h2><p>${esc(e.message)}</p><a href="#harita">Haritaya dön</a></div></div>`; return cleanup; }
  const { data: D, mod: M } = pack;
  const meta = LEVELS.find(l => l.id === id) || {};
  const diagrams = M.diagrams || {};
  const ixs = M.interactions || [];

  // Yolculuk adımları
  const steps = [{ key: 'brief', name: 'Brifing' }];
  (D.concepts || []).forEach(c => steps.push({ key: 'c:' + c.id, name: c.name.split(' — ')[0], concept: c }));
  if ((D.flows || []).length) steps.push({ key: 'flows', name: 'Akışlar' });
  if ((D.tradeoffs || []).length) steps.push({ key: 'trade', name: 'Trade-off arenası' });
  const nConcepts = (D.concepts || []).length;

  // ---------- Başlık: metin + 3B ada rozeti + ilerleme halkası ----------
  const starsEl = el('span', { class: 'stars', html: starHTML(St.stars(id)) });
  const tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Seviye bölümleri' });
  const ARC = [['yol', 'Yolculuk', 6], ['gorev', 'Görev', 126], ['sinav', 'Sınav', 246]];
  const ring = el('div', { class: 'lh-ring-wrap', html: `<svg class="lh-ring" viewBox="0 0 120 120" aria-hidden="true">${ARC.map(([k, , a]) => `<g transform="rotate(${a - 90} 60 60)"><circle class="trk" cx="60" cy="60" r="56" pathLength="360" stroke-dasharray="108 400"/><circle class="arc arc-${k} zero" cx="60" cy="60" r="56" pathLength="360" stroke-dasharray="108 400" stroke-dashoffset="108"/></g>`).join('')}</svg>` });
  const heroHost = el('div', { class: 'lh-hero', title: 'Adayı döndür' });
  const legend = el('div', { class: 'lh-legend' });
  const badge = el('div', { class: 'lh-badge' }, el('div', { class: 'lh-disk', 'aria-hidden': 'true' }), ring, heroHost);
  const head = el('div', { class: 'lvl-head' },
    el('div', { class: 'lh-main' },
      el('div', { class: 'crumbs' }, el('a', { href: '#harita', class: 'lh-back', text: '← Harita' }), el('span', { class: 'lh-num', text: `Seviye ${id} / 16` }), starsEl),
      el('h1', { text: D.title_tr || meta.t }),
      el('p', { class: 'tag', text: D.tagline || meta.s }),
      tabs),
    el('div', { class: 'lh-side' }, badge, legend));
  const body = el('div', { class: 'lvl-body' });
  root.innerHTML = ''; root.append(head, body);
  if (!FX.reduced()) {
    [...starsEl.children].forEach((s, i) => anim(s, [{ transform: 'scale(0) rotate(-90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: 350 + i * 130, easing: SPRING, fill: 'backwards' }));
    anim(head.querySelector('.lh-side'), [{ opacity: 0, transform: 'translateY(10px) scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 120, fill: 'backwards' });
  }

  let hero = null, alive = true;
  cleanups.push(() => { alive = false; });
  import('./hero3d.js').then(m => { if (!alive || !heroHost.isConnected) return; hero = m.mountHero(heroHost, { id, kind: meta.b, stars: St.stars(id) }); cleanups.push(() => hero.destroy()); })
    .catch(e => console.warn('hero', e));

  let lastStars = St.stars(id);
  function refreshHead(fromEl) {
    const L = St.lv(id);
    const seen = steps.filter(s => L.seen.includes(s.key)).length;
    const r = L.quizTotal ? L.quizBest / L.quizTotal : 0;
    const prog = { yol: seen / steps.length, gorev: L.sim ? 1 : 0, sinav: St.passed(id) ? 1 : 0 };
    ARC.forEach(([k]) => { const a = ring.querySelector('.arc-' + k); a.setAttribute('stroke-dashoffset', String(108 - 108 * prog[k])); a.classList.toggle('zero', prog[k] <= 0); });
    const pct = Math.round((prog.yol + prog.gorev + prog.sinav) / 3 * 100);
    legend.innerHTML = `<div class="lh-pct"><b>%${pct}</b><span>ada tamamlandı</span></div>
      <ul><li class="k-yol${prog.yol >= 1 ? ' ok' : ''}"><i></i>Yolculuk <b>${seen}/${steps.length}</b></li>
      <li class="k-gorev${L.sim ? ' ok' : ''}"><i></i>Görev <b>${L.sim ? 'tamam' : 'bekliyor'}</b></li>
      <li class="k-sinav${St.passed(id) ? ' ok' : ''}"><i></i>Sınav <b>${L.quizTotal ? `%${Math.round(r * 100)}` : 'bekliyor'}</b></li></ul>`;
    const n = St.stars(id);
    const spans = [...starsEl.children];
    spans.forEach((s, i) => s.className = i < n ? '' : 'off');
    if (n > lastStars) {
      for (let i = lastStars; i < n; i++) {
        const s = spans[i], src = typeof fromEl === 'function' ? fromEl(i) : fromEl;
        const land = () => { FX.pop(s, 1.8); FX.burstAt(s, { n: 18, stars: true, power: 5, colors: GOLDS }); };
        if (src && !FX.reduced()) { s.classList.add('pending'); setTimeout(() => flyStar(src, s, () => { s.classList.remove('pending'); land(); }), (i - lastStars) * 140); }
        else setTimeout(land, (i - lastStars) * 160);
      }
      FX.pop(badge, 1.06);
    }
    lastStars = n;
    hero?.setStars(n);
  }

  const TABS = [['yol', 'Yolculuk'], ['gorev', 'Görev'], ['sinav', 'Sınav'], ['kitap', 'Kitapçık']];
  let current = TABS.some(t => t[0] === sub) ? sub : 'yol';
  const tabBtn = {};
  TABS.forEach(([k, n]) => {
    const b = el('button', { role: 'tab', id: 'tab-' + k, class: 'no-ripple', 'aria-selected': 'false', onclick: () => { if (k !== current) show(k); else FX.pop(b, 1.04); }, html: `${TAB_ICONS[k]}<span>${esc(n)}</span><span class="ck" hidden>${CHECK}</span>` });
    tabBtn[k] = b; tabs.append(b);
  });
  const ind = el('span', { class: 'tab-ind', 'aria-hidden': 'true' });
  tabs.append(ind); tabs.classList.add('has-ind');
  tabs.addEventListener('keydown', e => {
    const i = TABS.findIndex(t => t[0] === current);
    const j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (j == null) return;
    e.preventDefault(); const k = TABS[(j + TABS.length) % TABS.length][0]; show(k); tabBtn[k].focus();
  });
  let indReady = false;
  const placeInd = () => {
    const b = tabBtn[current]; if (!b || !b.offsetWidth) return;
    if (!indReady || FX.reduced()) ind.style.transition = 'none';
    ind.style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth / 100})`;
    if (!indReady || FX.reduced()) { void ind.offsetWidth; ind.style.transition = ''; }
    indReady = true;
  };
  const ro = new ResizeObserver(() => { indReady = false; placeInd(); }); ro.observe(tabs); Object.values(tabBtn).forEach(b => ro.observe(b));
  cleanups.push(() => ro.disconnect());
  let doneWas = null;
  function drawTabs(opt = {}) {
    const L = St.lv(id);
    const done = { yol: steps.every(s => L.seen.includes(s.key)), gorev: L.sim, sinav: St.passed(id), kitap: false };
    TABS.forEach(([k]) => {
      const b = tabBtn[k];
      b.setAttribute('aria-selected', String(k === current));
      b.tabIndex = k === current ? 0 : -1;
      const ck = b.querySelector('.ck');
      ck.hidden = !done[k];
      if (doneWas && done[k] && !doneWas[k]) { ck.classList.add('new'); setTimeout(() => ck.classList.remove('new'), 900); FX.burstAt(ck, { n: 16, power: 4.5, colors: GREENS }); }
    });
    doneWas = done;
    placeInd();
    if (opt.head !== false) refreshHead(opt.from);
  }
  let tabClean = [];
  let firstShow = true;
  function show(k) {
    const dir = Math.sign(TABS.findIndex(t => t[0] === k) - TABS.findIndex(t => t[0] === current)) || 1;
    tabClean.splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } });
    current = k; drawTabs(); body.innerHTML = '';
    ({ yol: journey, gorev: mission, sinav: quiz, kitap: handbook })[k]();
    if (k !== 'yol') window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    if (!firstShow) anim(body, [{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'none' }], { duration: 380 });
    firstShow = false;
  }
  cleanups.push(() => tabClean.splice(0).forEach(f => f()));

  // ---------- Yolculuk ----------
  let stepIdx = 0;
  function journey() {
    const L = St.lv(id);
    const firstUnseen = steps.findIndex(s => !L.seen.includes(s.key));
    if (stepIdx === 0 && firstUnseen > 0) stepIdx = firstUnseen;
    const wrap = el('div', { class: 'journey' });
    const side = el('nav', { class: 'steps hl', 'aria-label': 'Ders adımları' });
    const main = el('div', { class: 'jmain' });
    const jbar = el('i'), jlabel = el('span', { class: 'jlabel' }), jcount = el('span', { class: 'jcount' });
    const jhead = el('div', { class: 'jhead' }, jlabel, el('div', { class: 'jbar', 'aria-hidden': 'true' }, jbar), jcount);
    const stage = el('div', { class: 'jstage' });
    main.append(jhead, stage);
    wrap.append(side, main); body.append(wrap);
    const sbtn = steps.map((s, i) => {
      const b = el('button', { class: 'no-ripple', onclick: () => { go(i); if (main.getBoundingClientRect().top < 0) main.scrollIntoView({ block: 'start' }); } }, el('i', { class: 'dot', html: `<em>${i + 1}</em>${CHECK}` }), el('span', { text: s.name }));
      side.append(b); return b;
    });
    const placeHl = smooth => {
      const b = sbtn[stepIdx]; if (!b || !b.offsetWidth) return;
      if (!smooth || FX.reduced()) side.style.setProperty('--hl-tr', 'none'); else side.style.removeProperty('--hl-tr');
      side.style.setProperty('--hx', b.offsetLeft + 'px'); side.style.setProperty('--hy', b.offsetTop + 'px');
      side.style.setProperty('--hw', b.offsetWidth + 'px'); side.style.setProperty('--hh', b.offsetHeight + 'px');
      // yatay şeritte (mobil) etkin adımı görünür tut
      if (side.scrollWidth > side.clientWidth + 4) {
        const left = b.offsetLeft - (side.clientWidth - b.offsetWidth) / 2;
        side.scrollTo({ left, behavior: smooth && !FX.reduced() ? 'smooth' : 'auto' });
      } else if (side.scrollHeight > side.clientHeight + 4) {
        const top = b.offsetTop, bot = top + b.offsetHeight;
        if (top < side.scrollTop || bot > side.scrollTop + side.clientHeight) side.scrollTo({ top: top - side.clientHeight / 3, behavior: smooth && !FX.reduced() ? 'smooth' : 'auto' });
      }
    };
    const drawSide = smooth => {
      const seen = St.lv(id).seen;
      sbtn.forEach((b, i) => {
        const was = b.classList.contains('done');
        const d = seen.includes(steps[i].key);
        b.classList.toggle('done', d);
        b.classList.toggle('link', d && i < steps.length - 1 && seen.includes(steps[i + 1].key));
        if (i === stepIdx) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
        if (d && !was && smooth) b.classList.add('just');
      });
      const n = steps.filter(s => seen.includes(s.key)).length;
      jbar.style.transform = `scaleX(${n / steps.length})`;
      jlabel.textContent = `Adım ${stepIdx + 1} / ${steps.length}`;
      jcount.textContent = n === steps.length ? 'Yolculuk tamam' : `${n}/${steps.length} görüldü`;
      jhead.classList.toggle('all', n === steps.length);
      placeHl(smooth);
    };
    const roS = new ResizeObserver(() => placeHl(false)); roS.observe(side); sbtn.forEach(b => roS.observe(b));
    // dar ekranda adım şeridi de görünsün diye şeridin başına, genişte içeriğin başına kaydır
    const toTop = () => (side.scrollWidth > side.clientWidth + 4 ? side : main).scrollIntoView({ block: 'start' });
    let stepClean = [];
    let firstGo = true;
    const go = i => {
      stepClean.splice(0).forEach(f => f());
      const prev = stepIdx;
      stepIdx = Math.max(0, Math.min(steps.length - 1, i));
      const s = steps[stepIdx];
      St.markSeen(id, s.key); giveXP(`seen:${id}:${s.key}`, 10, 'Yeni kavram');
      drawSide(!firstGo); drawTabs(); stage.innerHTML = '';
      const card = el('article', { class: 'card jcard' }); stage.append(card);
      const ci = s.concept ? D.concepts.indexOf(s.concept) + 1 : 0;
      card.append(el('div', { class: 'kicker', text: s.key === 'brief' ? `Seviye ${id} · Brifing` : s.concept ? `Kavram ${ci} / ${nConcepts}` : s.key === 'flows' ? 'Akışlar' : 'Karşılaştırma' }));
      if (s.key === 'brief') briefing(card, stepClean);
      else if (s.concept) concept(card, s.concept, stepClean);
      else if (s.key === 'flows') flows(card, stepClean);
      else if (s.key === 'trade') trade(card, stepClean);
      const after = ixs.filter(x => x.after === (s.concept ? s.concept.id : s.key));
      after.forEach(x => { const h = mountInteraction(stage, x, key => { St.markSolved(id, key); giveXP(`ix:${id}:${key}`, 25, 'Mini görev'); }); stepClean.push(() => h.destroy()); });
      const last = stepIdx >= steps.length - 1;
      const nextName = last ? '' : steps[stepIdx + 1].name;
      const nav = el('div', { class: 'navrow jnav' },
        el('button', { class: 'ghost', text: '‹ Önceki', disabled: stepIdx === 0, onclick: () => { go(stepIdx - 1); toTop(); } }),
        !last
          ? el('button', { class: 'primary next-btn', 'aria-label': `Sonraki adım: ${nextName}`, onclick: () => { go(stepIdx + 1); toTop(); } },
            el('span', { class: 'nb-txt' }, el('small', { text: 'Sonraki' }), el('b', { text: nextName })), el('span', { class: 'arr', 'aria-hidden': 'true', text: '›' }))
          : el('button', { class: 'primary next-btn', onclick: () => show('gorev') },
            el('span', { class: 'nb-txt' }, el('small', { text: 'Yolculuk bitti' }), el('b', { text: 'Göreve geç' })), el('span', { class: 'arr', 'aria-hidden': 'true', text: '→' })));
      stage.append(nav);
      if (!firstGo && stepIdx !== prev) {
        const dir = stepIdx > prev ? 1 : -1;
        anim(stage, [{ opacity: 0, transform: `translateX(${dir * 40}px)` }, { opacity: 1, transform: 'none' }], { duration: 420 });
      }
      stagger(card, ':scope > .analogy, :scope > .verdict, :scope .kp > li, :scope .tgrid > .topt', 55);
      firstGo = false;
    };
    tabClean.push(() => { stepClean.splice(0).forEach(f => f()); roS.disconnect(); });
    go(stepIdx);
  }

  function diag(host, key, clean) {
    const d = diagrams[key]; if (!d) return;
    try { const h = mountDiagram(host, d); clean.push(() => h.destroy()); } catch (e) { console.error('diagram', key, e); }
  }

  function briefing(card, clean) {
    const g = el('div', { class: 'briefing' });
    const left = el('div', {},
      el('h2', { text: 'Görev brifingi' }),
      el('p', { class: 'story', text: D.story || '' }));
    if ((D.builds_on || []).length) {
      left.append(el('p', { class: 'muted', text: 'Önceki adalardan getirdiklerin:' }));
      const chips = el('div', { class: 'chips' }); D.builds_on.forEach(b => chips.append(el('span', { class: 'chip', text: typeof b === 'string' ? b : (b.text || JSON.stringify(b)) }))); left.append(chips);
      stagger(chips, ':scope > .chip', 50);
    }
    const facts = [[nConcepts, 'kavram'], [ixs.length, 'mini görev'], [1, 'simülasyon'], [(D.quiz || []).length, 'soruluk sınav']];
    const fx = el('div', { class: 'bfacts', 'aria-label': `${nConcepts} kavram · ${ixs.length} mini görev · 1 simülasyon · ${(D.quiz || []).length} soruluk sınav` });
    facts.forEach(([n, t]) => fx.append(el('div', { class: 'bfact' }, el('b', { text: String(n) }), el('span', { text: t }))));
    left.append(fx);
    stagger(fx, ':scope > .bfact', 70);
    const right = el('div'); g.append(left, right); card.append(g);
    if (diagrams.intro) diag(right, 'intro', clean);
    else right.append(el('div', { class: 'diagram', html: `<div class="cap">${esc(meta.s || '')}</div>` }));
  }

  function concept(card, c, clean) {
    card.append(el('h2', { text: c.name }));
    diag(card, c.id, clean);
    String(c.explain || '').split(/\n+/).forEach(p => card.append(el('p', { text: p })));
    if ((c.key_points || []).length) { const ul = el('ul', { class: 'kp' }); c.key_points.forEach(k => ul.append(el('li', { text: k }))); card.append(ul); }
    if (c.analogy) card.append(el('div', { class: 'analogy' }, el('b', { html: `${ico('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5.9 1.2.9 2V16h5.4v-.2c0-.8.3-1.5.9-2A6 6 0 0 0 12 3Z"/>')}Benzetme` }), el('span', { text: c.analogy })));
  }

  function flows(card, clean) {
    card.append(el('h2', { text: 'Akışlar: istek nereden nereye gider?' }));
    (D.flows || []).forEach((f, i) => {
      card.append(el('h3', { class: 'flow-h', style: { marginTop: '18px' } }, el('span', { class: 'flow-n', text: String(i + 1) }), f.name));
      if (diagrams['flow:' + i]) diag(card, 'flow:' + i, clean);
      const ol = el('ol', { class: 'kp flow-steps' }); (f.steps || []).forEach(s => ol.append(el('li', { text: s }))); card.append(ol);
    });
  }

  function trade(card) {
    card.append(el('h2', { text: 'Trade-off arenası' }), el('p', { class: 'muted', text: 'Sistem tasarımında “en iyi” yoktur; bağlama göre doğru seçim vardır.' }));
    (D.tradeoffs || []).forEach(t => {
      card.append(el('h3', { text: t.topic, style: { marginTop: '18px' } }));
      const g = el('div', { class: 'tgrid' });
      (t.options || []).forEach(o => {
        const pro = el('ul', { class: 'pro' }); (o.pros || []).forEach(x => pro.append(el('li', { text: x })));
        const con = el('ul', { class: 'con' }); (o.cons || []).forEach(x => con.append(el('li', { text: x })));
        g.append(el('div', { class: 'topt' }, el('h4', { text: o.name }), pro, con));
      });
      card.append(g);
      if (t.verdict) card.append(el('div', { class: 'verdict', text: t.verdict }));
    });
  }

  // ---------- Görev (simülasyon) ----------
  function mission() {
    const S = D.simulation || {};
    const card = el('article', { class: 'card mission' });
    card.append(el('div', { class: 'kicker', text: `Seviye ${id} · Görev` }), el('h2', { text: S.title || 'Görev' }));
    const goalBox = el('div', { class: 'goal mission-goal', html: `<b>Hedef:</b> ${esc(S.goal || '')}`, hidden: !S.goal }); card.append(goalBox);
    const box = el('div', { class: 'simbox' }); card.append(box);
    const L = St.lv(id);
    if (L.sim) card.append(el('div', { class: 'winbanner past', html: `${ico('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a4 4 0 0 0 3.5 4M17 6h3v1a4 4 0 0 1-3.5 4"/>', 'wb-ico')}<span>Bu görevi daha önce tamamladın. İstersen yeniden oyna.</span>` }));
    if ((S.teaches || []).length) { const p = el('p', { class: 'muted teaches', style: { marginTop: '12px' } }, 'Pekiştirdiği kavramlar: '); S.teaches.forEach(t => p.append(el('span', { class: 'chip', text: t }))); card.append(p); }
    body.append(card);
    const api = {
      level: id, data: D, colors: C, toast, reduced: reducedMotion,
      setGoal(text) {
        goalBox.hidden = !text; goalBox.innerHTML = `<b>Hedef:</b> ${esc(text || '')}`;
        if (text) anim(goalBox, [{ opacity: .4, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 380 });
      },
      win(msg) {
        const first = !St.lv(id).sim;
        let banner = box.parentElement.querySelector('.winbanner.now');
        if (!banner) {
          banner = el('div', { class: 'winbanner now', role: 'status' },
            el('span', { class: 'wb-ico', 'aria-hidden': 'true', html: ico('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a4 4 0 0 0 3.5 4M17 6h3v1a4 4 0 0 1-3.5 4"/>') }),
            el('span', { class: 'wb-txt' }, el('b', { text: 'Görev tamamlandı!' }), ' ', el('span', { text: msg || 'Şimdi sınavla adayı fethet.' })),
            ' ', el('button', { class: 'primary', text: 'Sınava geç →', onclick: () => show('sinav') }));
          box.after(banner);
          anim(banner, [{ opacity: 0, transform: 'translateY(14px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: SPRING });
          const r = banner.getBoundingClientRect();
          if (r.bottom > innerHeight - 140 || r.top < 0) banner.scrollIntoView({ block: 'center', behavior: FX.reduced() ? 'auto' : 'smooth' });
        }
        if (first) { St.markSim(id); giveXP(`sim:${id}`, 100, 'Görev tamamlandı'); toast('★ Görev yıldızı kazandın!'); }
        const ic = banner.querySelector('.wb-ico');
        setTimeout(() => {
          FX.burstAt(ic, { n: first ? 40 : 22, power: first ? 8 : 6, stars: first, colors: first ? GOLDS : GREENS });
          if (first) FX.confetti({ n: 22 });
          FX.pop(ic, 1.25);
        }, 260);
        if (first) drawTabs({ from: ic });
      },
    };
    import(`./sims/ch${pad(id)}.js`).then(m => {
      if (!box.isConnected) return;
      const un = (m.default || m.mount)(box, api); if (typeof un === 'function') tabClean.push(un);
    }).catch(e => { console.error(e); box.append(el('p', { class: 'muted', text: 'Bu adanın simülasyonu henüz hazır değil.' })); if (S.mechanic) box.append(el('p', { text: S.mechanic })); });
  }

  // ---------- Sınav ----------
  function quiz() {
    const Q = D.quiz || [];
    tries[id] = (tries[id] || 0) + 1;
    const order = shuffle(Q.map((_, i) => i), (St.lv(id).quizTotal || 0) * 31 + id * 17 + Q.length + (tries[id] - 1) * 101);
    let qi = 0, score = 0, streak = 0, answered = false; const res = [];
    const card = el('article', { class: 'card quiz' }); body.append(card);
    let nxRef = null, optsRef = null;
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const draw = () => {
      card.innerHTML = ''; answered = false;
      if (qi >= order.length) return finish();
      const q = Q[order[qi]];
      const prog = el('div', { class: 'qprog', 'aria-hidden': 'true' }); order.forEach((_, i) => prog.append(el('i', { class: i < qi ? (res[i] ? 'ok' : 'no') : i === qi ? 'cur' : '' })));
      const streakEl = el('span', { class: 'qstreak' + (streak >= 2 ? ' on' : ''), text: `Seri ×${streak}` });
      const qbody = el('div', { class: 'qbody' });
      card.append(prog, qbody);
      qbody.append(el('div', { class: 'qmeta' }, el('div', { class: 'qn', text: `Soru ${qi + 1} / ${order.length}` }), streakEl), el('div', { class: 'qq', text: q.q }));
      const opts = el('div', { class: 'qbox' }); const og = el('div', { class: 'opts', role: 'group', 'aria-label': 'Seçenekler' }); opts.append(og);
      const fb = el('div', { class: 'fb', hidden: true, 'aria-live': 'polite' });
      q.options.forEach((o, i) => og.append(el('button', { class: 'opt', onclick: e => {
        if (answered) return; answered = true;
        const btn = e.currentTarget;
        const ok = i === q.answer; res[qi] = ok; if (ok) { score++; streak++; giveXP(`q:${id}:${order[qi]}`, 10, 'Doğru cevap'); } else streak = 0;
        [...og.children].forEach((b, j) => { b.disabled = true; if (j === q.answer) b.classList.add('right'); else if (b !== btn) b.classList.add('dim'); });
        if (!ok) btn.classList.add('wrong');
        btn.classList.add('picked');
        const seg = prog.children[qi]; seg.className = (ok ? 'ok' : 'no') + ' just';
        fb.hidden = false; fb.className = 'fb ' + (ok ? 'ok' : 'no'); fb.innerHTML = `<b>${ok ? 'Doğru!' : 'Yanlış.'}</b> ${esc(q.explain || '')}`;
        nx.hidden = false; nx.focus(); // odak gerekirse sayfayı kaydırır; patlamalar ondan sonra ölçülsün
        anim(fb, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 360 });
        if (ok) {
          FX.pop(btn, 1.03); FX.burstAt(btn.querySelector('.ol'), { n: 22, power: 5.5, colors: GREENS });
          if (streak >= 2) { streakEl.textContent = `Seri ×${streak}`; streakEl.classList.add('on'); FX.pop(streakEl, 1.3); }
        } else {
          FX.shake(btn); streakEl.classList.remove('on');
          const r = og.children[q.answer]; setTimeout(() => FX.pop(r, 1.025), 380);
        }
        anim(nx, [{ opacity: 0, transform: 'translateX(-10px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: SPRING });
      } }, el('span', { class: 'ol', 'aria-hidden': 'true', text: 'ABCD'[i] || String(i + 1) }), el('span', { class: 'ot', text: o }))));
      const nx = el('button', { class: 'primary', hidden: true, text: qi < order.length - 1 ? 'Sonraki soru ›' : 'Sonucu gör', onclick: () => { qi++; draw(); } });
      opts.append(fb, el('div', { class: 'navrow' }, fine ? el('span', { class: 'qhint muted', text: 'Klavye: 1–4 ile seç, Enter ile ilerle' }) : el('span'), nx));
      qbody.append(opts);
      nxRef = nx; optsRef = og;
      if (qi > 0) anim(qbody, [{ opacity: 0, transform: 'translateX(36px)' }, { opacity: 1, transform: 'none' }], { duration: 400 });
      stagger(og, ':scope > .opt', 50);
    };
    const onKey = e => {
      if (!card.isConnected || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (document.querySelector('dialog[open], .fx-rank:not(.out)')) return;
      const k = e.key.toLowerCase(); const map = { 1: 0, 2: 1, 3: 2, 4: 3, a: 0, b: 1, c: 2, d: 3 };
      if (!answered && optsRef && k in map && optsRef.children[map[k]]) { e.preventDefault(); optsRef.children[map[k]].click(); }
      else if (answered && nxRef && !nxRef.hidden && (k === 'enter' || k === 'arrowright') && document.activeElement !== nxRef) { e.preventDefault(); nxRef.click(); }
    };
    document.addEventListener('keydown', onKey);
    tabClean.push(() => document.removeEventListener('keydown', onKey));
    const finish = () => {
      optsRef = nxRef = null;
      const was = St.passed(id), prevSt = St.stars(id);
      St.recordQuiz(id, score, order.length);
      const r = score / order.length, st = St.stars(id), pass = r >= .6;
      const need = Math.ceil(order.length * .6);
      const big = el('div', { class: 'big', 'data-c': '0' }, el('span', { class: 'big-real', text: `${score}/${order.length}` }));
      const C2 = 2 * Math.PI * 52;
      const ringSvg = el('div', { class: 'res-ring', html: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="trk" cx="60" cy="60" r="52"/><circle class="val" cx="60" cy="60" r="52" transform="rotate(-90 60 60)" stroke-dasharray="${C2}" stroke-dashoffset="${C2}"/><line class="mark" x1="60" y1="-3" x2="60" y2="6" transform="rotate(216 60 60)"/></svg>` });
      const starRow = el('p', { class: 'stars res-stars', html: starHTML(st) });
      const sum = el('div', { class: 'qprog res-prog', 'aria-hidden': 'true' }); order.forEach((_, i) => sum.append(el('i', { class: res[i] ? 'ok' : 'no' })));
      const title = pass ? (r >= .9 ? 'Ada ustalığı!' : 'Ada fethedildi!') : (r >= .4 ? 'Az kaldı!' : 'İyi bir başlangıç');
      const resBox = el('div', { class: 'result ' + (pass ? 'pass' : 'fail') },
        el('div', { class: 'res-score' }, ringSvg, el('div', { class: 'res-center' }, big, el('small', { text: 'doğru' }))),
        starRow,
        el('h3', { class: 'res-title', text: title }),
        el('p', { text: r >= .9 ? (st === 3 ? 'Kusursuza yakın! Bu adanın ustasısın.' : 'Kusursuza yakın! Sınavın iki yıldızı senin.') : r >= .6 ? 'Geçtin! Köprü kuruldu, sıradaki ada açıldı.' : 'Geçmek için %60 gerekiyor. Kitapçığa göz atıp yeniden dene.' }),
        pass ? null : el('p', { class: 'muted res-need', text: `Geçme sınırı ${need} doğru; ${need - score} doğru daha yeterli.` }),
        el('p', { class: 'muted res-key', text: 'Yıldızlar: %60 ile sınavı geç · Görevi tamamla · %90 ve üstü yap' }),
        St.lv(id).sim ? null : el('p', { class: 'res-hint' }, 'Bir yıldız da Görev sekmesinde seni bekliyor. ', el('button', { class: 'ghost', text: 'Göreve git', onclick: () => show('gorev') })),
        sum);
      const newUnlock = !was && St.passed(id) && id < 16;
      if (newUnlock) resBox.append(unlockCard(id + 1));
      resBox.append(el('div', { class: 'navrow', style: { justifyContent: 'center' } },
        el('button', { class: 'ghost', text: 'Yeniden dene', onclick: () => { reward(); body.innerHTML = ''; quiz(); drawTabs(); } }), // sahne yarıda kesilirse başlık yine güncellensin
        pass ? null : el('button', { class: 'ghost', text: 'Kitapçığa göz at', onclick: () => show('kitap') }),
        id < 16 && St.unlocked(id + 1) ? el('a', { href: `#seviye-${id + 1}`, class: 'btnlink' }, el('button', { class: 'primary', text: `Seviye ${id + 1}'${dat(id + 1)} geç →` })) : el('a', { href: '#harita' }, el('button', { class: 'primary', text: 'Haritaya dön' }))));
      card.append(resBox);
      // Geçme ödülü: sahne bitince ver (ekrandan çıkılırsa hemen ver ki kaybolmasın)
      let rewarded = false;
      const reward = () => {
        if (rewarded) return; rewarded = true;
        if (was || !St.passed(id)) return;
        // Sonuç kartı zaten "Yeni ada açıldı" diyor; toast yerine XP skor halkasından uçsun
        if (resBox.isConnected) { const got = St.award(`pass:${id}`, 50); if (got) { const r0 = resBox.querySelector('.res-score')?.getBoundingClientRect(); FX.flyXP(got, r0 ? { x: r0.left + r0.width / 2, y: r0.top + r0.height / 2 } : undefined); } }
        else { giveXP(`pass:${id}`, 50, 'Ada fethedildi'); if (id < 16) toast(`Yeni ada açıldı: Seviye ${id + 1}`); }
      };
      tabClean.push(reward);
      // Sahne: halka dolar, sayı sayar, yıldızlar tek tek düşer, geçtiyse konfeti
      const rm = FX.reduced();
      const val = ringSvg.querySelector('.val');
      if (rm) { val.setAttribute('stroke-dashoffset', String(C2 * (1 - r))); drawTabs(); reward(); return; }
      drawTabs({ head: false }); // sekme işaretleri hemen; başlık yıldızları sahne sonunda
      [...starRow.children].forEach(s => s.classList.add('wait'));
      anim(resBox.querySelector('.res-score'), [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 560, easing: SPRING });
      requestAnimationFrame(() => requestAnimationFrame(() => val.setAttribute('stroke-dashoffset', String(C2 * (1 - r)))));
      big.classList.add('counting');
      const t0 = performance.now(), dur = 900;
      const step = t => {
        if (!big.isConnected) return;
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        big.dataset.c = `${Math.round(score * e)}/${order.length}`;
        if (k < 1) requestAnimationFrame(step);
        else { big.classList.remove('counting'); FX.pop(big, 1.12); afterCount(); }
      };
      requestAnimationFrame(step);
      [...resBox.children].slice(2).forEach((c, i) => anim(c, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: 500 + i * 90, fill: 'backwards' }));
      const afterCount = () => {
        if (!resBox.isConnected) return;
        const ss = [...starRow.children];
        ss.forEach((s, i) => setTimeout(() => {
          if (!s.isConnected) return;
          s.classList.remove('wait');
          s.animate([{ transform: 'scale(0) rotate(-120deg)', opacity: 0 }, { transform: 'scale(1.35) rotate(10deg)', opacity: 1, offset: .6 }, { transform: 'none', opacity: 1 }], { duration: 560, easing: SPRING });
          if (i < st && i >= prevSt) FX.burstAt(s, { n: 20, stars: true, power: 6, colors: GOLDS });
        }, i * 200));
        setTimeout(() => {
          if (!resBox.isConnected) return;
          drawTabs({ from: i => starRow.children[i] });
          reward();
          if (pass) FX.confetti({ n: newUnlock ? 30 : 20 });
          else FX.pop(resBox.querySelector('.res-title'), 1.06);
        }, 3 * 200 + 100);
      };
    };
    draw();
  }

  function unlockCard(nid) {
    const N = LEVELS[nid - 1] || {};
    const c = el('div', { class: 'unlock', role: 'status' });
    c.innerHTML = `<svg class="ul-art" viewBox="0 0 320 110" aria-hidden="true">
      <path class="ul-sea" d="M0 92c20-6 40 6 60 0s40-6 60 0 40 6 60 0 40-6 60 0 40 6 80 0"/>
      <g class="ul-isl a"><path d="M20 70 60 52l40 18-40 18Z" fill="#4fb0a6"/><path d="M20 70v7l40 18 40-18v-7L60 88Z" fill="#f4ead5"/><path d="M50 40h20v30H50Z" fill="#ffb199"/><path d="M50 40l10-8 10 8Z" fill="#ff6b4a"/></g>
      <path class="ul-bridge" pathLength="1" d="M96 66C140 30 180 30 224 66"/>
      <g class="ul-pk"><circle r="4.5" fill="#ffd166"/></g>
      <g class="ul-isl b"><path d="M220 70l40-18 40 18-40 18Z" fill="#58b38a"/><path d="M220 70v7l40 18 40-18v-7l-40 18Z" fill="#f4ead5"/><path d="M252 34h16v36h-16Z" fill="#5aa9ff"/><path d="M252 34l8-7 8 7Z" fill="#f4ead5"/>
        <g class="ul-lock"><rect x="249" y="12" width="22" height="16" rx="3" fill="#ffd166"/><path class="ul-shackle" d="M253 12V8a7 7 0 0 1 14 0v4" fill="none" stroke="#ffd166" stroke-width="3"/></g></g>
    </svg>
    <div class="ul-txt"><small>Yeni ada açıldı</small><b>Seviye ${nid}: ${esc(N.t || '')}</b><span>${esc(N.s || '')}</span></div>`;
    return c;
  }

  // ---------- Kitapçık ----------
  function handbook() {
    const g = el('div', { class: 'hb' });
    const card = (icon, title, ...kids) => el('article', { class: 'card hb-card' }, el('h2', { class: 'hb-h', html: `<span class="hb-ico">${HB_ICONS[icon]}</span><span>${esc(title)}</span>` }), ...kids);
    if ((D.numbers || []).length) { const n = el('div', { class: 'nums' }); D.numbers.forEach(x => n.append(el('div', { class: 'numrow' }, el('span', { text: x.label }), el('b', { text: x.value }), x.note ? el('small', { text: x.note }) : null))); g.append(card('nums', 'Akılda tutulacak sayılar', n)); }
    if ((D.interview_tips || []).length) { const ul = el('ul', { class: 'kp' }); D.interview_tips.forEach(t => ul.append(el('li', { text: t }))); g.append(card('tips', 'Mülakat ipuçları', ul)); }
    if ((D.concepts || []).length) { const ul = el('ul', { class: 'kp' }); D.concepts.forEach(c => ul.append(el('li', {}, el('b', { text: c.name.split(' — ')[0] + ': ' }), (c.key_points || [])[0] || ''))); g.append(card('concepts', 'Kavram özeti', ul)); }
    if ((D.glossary || []).length) { const dl = el('dl', { class: 'gl' }); D.glossary.forEach(x => dl.append(el('dt', { text: x.term }), el('dd', { text: x.tr }))); g.append(card('glossary', 'Sözlük', dl)); }
    if ((D.reading_list || []).length) {
      const dl = el('dl', { class: 'gl' });
      D.reading_list.forEach(x => dl.append(el('dt', { text: `${x.company ? x.company + ' · ' : ''}${x.title}` }), el('dd', {}, x.topic || '', ...(x.related_levels || []).map(n => el('a', { class: 'chip', href: `#seviye-${n}`, text: `Seviye ${n}` })))));
      g.append(card('reading', 'Gerçek sistemlerden okuma listesi', el('p', { class: 'muted', text: 'Başlıklarıyla arayıp bulabilirsin. Etiketler ilgili adaya götürür.' }), dl));
    }
    if ((D.engineering_blogs || []).length) { const w = el('div'); D.engineering_blogs.forEach(b => w.append(el('span', { class: 'chip', text: typeof b === 'string' ? b : b.name || '' }))); g.append(card('blogs', 'Takip edilecek mühendislik blogları', w)); }
    body.append(g);
    stagger(g, ':scope > .card', 80);
  }

  show(current);
  return cleanup;
}

export function starHTML(n) { return [0, 1, 2].map(i => `<span class="${i < n ? '' : 'off'}">★</span>`).join(''); }
