// Mini etkileşimler: choice | order | buckets | match | custom
// Her biri: mountInteraction(host, spec, onSolved) -> {destroy}
// spec ortak: { id, type, title?, q, explain? }
//  choice : { options:[...], answer:i }
//  order  : { items:[doğru sırayla...] }
//  buckets: { buckets:[ad...], items:[{text, bucket:i}] }
//  match  : { pairs:[[sol, sağ], ...] }
//  custom : { mount(el, api) }  api = { solved(), toast }
import { el, esc, shuffle, toast } from '../ui.js';
import { reduced, burstAt, shake, pop } from '../fx.js';

// Çizilerek beliren işaretler (pathLength=1 → stroke-dashoffset ile çizilir)
const MARK_OK = '<svg class="ix-mark ok" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const MARK_NO = '<svg class="ix-mark no" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M7 7l10 10"/><path pathLength="1" d="M17 7 7 17"/></svg>';
const GREENS = ['#5ee6a8', '#3cc6b4', '#ffd166', '#f4ead5'];
const EASE = 'cubic-bezier(.2,.8,.3,1)';

const mark = (host, ok) => { host.querySelector(':scope > .ix-mark')?.remove(); host.insertAdjacentHTML('beforeend', ok ? MARK_OK : MARK_NO); };
const unmark = host => host.querySelector(':scope > .ix-mark')?.remove();
// FLIP: önce konumları al, DOM'u değiştir, sonra eski yerden yeni yere kaydır
function flip(els, change, { dur = 360, lift = 0, focus = null, key = e => e } = {}) {
  const rm = reduced();
  const before = rm ? null : new Map(els().map(e => [key(e), e.getBoundingClientRect()]));
  change();
  if (rm) return;
  const f = typeof focus === 'function' ? focus() : focus;
  for (const e of els()) {
    const a = before.get(key(e)); if (!a) continue;
    const b = e.getBoundingClientRect();
    const dx = a.left - b.left, dy = a.top - b.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    const big = e === f;
    e.animate(big
      ? [{ transform: `translate(${dx}px,${dy}px) scale(1.04)` }, { transform: `translate(${dx * .25}px,${dy * .25 - lift}px) scale(1.06)`, offset: .55 }, { transform: 'none' }]
      : [{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: big ? dur + 80 : dur, easing: EASE });
  }
}
// Kademeli giriş (fx-in) bittiğinde sınıfı sök ki hover dönüşümleri çalışsın
function enterStagger(items, step = 45) {
  if (reduced()) return;
  items.forEach((c, i) => {
    c.animate([{ opacity: 0, transform: 'translateY(10px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: Math.min(i * step, 500), easing: EASE, fill: 'backwards' });
  });
}

export function mountInteraction(host, spec, onSolved) {
  const box = el('div', { class: 'ix' });
  const stamp = el('span', { class: 'ix-stamp', 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path pathLength="1" d="M7 12.5l3.2 3.2L17 9"/></svg><b>Çözüldü</b>' });
  const head = el('div', { class: 'ixhead', html: `<span class="ix-ico"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 3 7v10l9 5 9-5V7z" fill="none" stroke="currentColor" stroke-width="2"/></svg></span> <span class="ix-title">${esc(spec.title || 'Mini görev')}</span>` });
  head.append(stamp);
  box.append(head);
  if (spec.q) box.append(el('div', { class: 'q', text: spec.q }));
  const body = el('div', { class: 'ix-body' }); box.append(body);
  const fb = el('div', { class: 'fb', hidden: true, 'aria-live': 'polite' });
  host.append(box);
  let done = false, alive = true;
  const celebrate = from => {
    box.classList.add('solved');
    if (reduced()) return;
    stamp.animate([{ opacity: 0, transform: 'scale(1.9) rotate(-22deg)' }, { opacity: 1, transform: 'scale(.92) rotate(-4deg)', offset: .6 }, { opacity: 1, transform: 'rotate(-6deg)' }], { duration: 560, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    burstAt(from || stamp, { n: from ? 26 : 30, power: 6.5, colors: GREENS });
    setTimeout(() => { if (alive) pop(box, 1.012); }, 120);
  };
  const solve = (msg, from) => { if (!done) { done = true; onSolved && onSolved(spec.id); celebrate(from); } show(true, msg); };
  const show = (ok, msg) => {
    fb.hidden = false; fb.className = 'fb ' + (ok ? 'ok' : 'no');
    fb.innerHTML = (ok ? '<b>Doğru!</b> ' : '<b>Tam değil.</b> ') + esc(msg || (ok ? spec.explain || '' : spec.hint || 'Bir daha dene.'));
    if (!reduced()) fb.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: EASE });
  };
  const fail = (msg, targets) => { show(false, msg); (targets && targets.length ? targets : [fb]).forEach((t, i) => setTimeout(() => alive && shake(t), i * 50)); };
  const T = {
    choice() {
      const wrap = el('div', { class: 'opts ix-ch' });
      spec.options.forEach((o, i) => {
        const b = el('button', { class: 'opt', text: o, onclick: () => {
          if (i === spec.answer) { b.classList.add('right'); mark(b, true); pop(b, 1.03); [...wrap.children].forEach(x => x.disabled = true); solve(spec.explain, b); }
          else { b.classList.add('wrong'); mark(b, false); b.disabled = true; fail(spec.hint, [b]); }
        } });
        wrap.append(b);
      });
      body.append(wrap);
      enterStagger([...wrap.children], 55);
    },
    order() {
      const order = shuffle(spec.items.map((_, i) => i), spec.items.length * 13 + 3);
      const ol = el('ol', { class: 'olist' });
      const lis = () => [...ol.children];
      const move = (from, to, dir) => {
        let li = null;
        flip(lis, () => { const [m] = order.splice(from, 1); order.splice(to, 0, m); render(); li = ol.children[to]; }, { key: e => e.dataset.ix, dur: 340, lift: 4, focus: () => li });
        if (li) { li.classList.add('moved'); setTimeout(() => li.classList.remove('moved'), 650); }
        if (dir) { const btn = li?.querySelector(dir < 0 ? '.up' : '.down'); (btn && !btn.disabled ? btn : li?.querySelector(dir < 0 ? '.down' : '.up'))?.focus(); }
      };
      const render = () => {
        ol.innerHTML = '';
        order.forEach((ix, pos) => {
          const li = el('li', { draggable: 'true', 'data-pos': pos, 'data-ix': ix },
            el('b', { text: pos + 1 + '.' }), el('span', { text: spec.items[ix] }),
            el('button', { class: 'up', 'aria-label': 'Yukarı taşı', text: '↑', disabled: pos === 0, onclick: () => move(pos, pos - 1, -1) }),
            el('button', { class: 'down', 'aria-label': 'Aşağı taşı', text: '↓', disabled: pos === order.length - 1, onclick: () => move(pos, pos + 1, 1) }));
          li.addEventListener('dragstart', e => { li.classList.add('dragging'); e.dataTransfer.setData('text/plain', pos); e.dataTransfer.effectAllowed = 'move'; });
          li.addEventListener('dragend', () => { li.classList.remove('dragging'); lis().forEach(x => x.classList.remove('over')); });
          li.addEventListener('dragover', e => { e.preventDefault(); li.classList.add('over'); });
          li.addEventListener('dragleave', e => { if (!li.contains(e.relatedTarget)) li.classList.remove('over'); });
          li.addEventListener('drop', e => { e.preventDefault(); li.classList.remove('over'); const from = +e.dataTransfer.getData('text/plain'); if (from !== pos && !Number.isNaN(from)) move(from, pos, 0); });
          ol.append(li);
        });
      };
      render();
      enterStagger(lis(), 50);
      const chk = el('button', { class: 'primary', text: 'Kontrol et', onclick: () => {
        let ok = true; const bad = [];
        lis().forEach((li, p) => { const r = order[p] === p; ok = ok && r; li.classList.toggle('right', r); li.classList.toggle('wrong', !r); mark(li, r); if (!r) bad.push(li); if (r && !reduced()) li.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.015)' }, { transform: 'none' }], { duration: 360, delay: p * 45, easing: EASE }); });
        ok ? solve(spec.explain, ol) : fail('Yeşil olanlar doğru yerde. Kırmızıları yeniden sırala.', bad);
      } });
      body.append(ol, el('div', { class: 'navrow' }, chk));
    },
    buckets() {
      let sel = null; const place = {}; // item index -> bucket
      const pool = el('div', { class: 'pool ix-pool' });
      const bks = el('div', { class: 'buckets' });
      const items = shuffle(spec.items.map((_, i) => i), spec.items.length * 7 + 1);
      const tok = {};
      const allToks = () => Object.values(tok);
      const arm = () => { box.classList.toggle('ix-armed', sel != null); };
      items.forEach(i => {
        const t = el('button', { class: 'token', text: spec.items[i].text, onclick: () => {
          allToks().forEach(x => x.classList.remove('sel')); sel = sel === i ? null : i;
          if (sel != null) { t.classList.add('sel'); }
          arm();
        } });
        tok[i] = t; pool.append(t);
      });
      const zones = spec.buckets.map((name, b) => {
        const z = el('div', { class: 'bucket', tabindex: 0, role: 'button', 'aria-label': name + ' kutusuna koy' }, el('h4', { text: name }));
        const drop = () => {
          if (sel == null) { toast('Önce bir kart seç, sonra kutuya dokun.'); if (!reduced()) shake(pool); return; }
          const t = tok[sel];
          place[sel] = b; t.classList.remove('sel', 'right', 'wrong'); unmark(t);
          if (t.parentNode === z) { sel = null; arm(); return; }
          flip(allToks, () => z.append(t), { dur: 380, lift: 10, focus: t });
          if (!reduced()) z.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.015)', offset: .4 }, { transform: 'none' }], { duration: 420, delay: 160, easing: EASE });
          sel = null; arm();
        };
        z.addEventListener('click', e => { if (e.target === z || e.target.tagName === 'H4') drop(); });
        z.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drop(); } });
        bks.append(z); return z;
      });
      enterStagger(allToks(), 35);
      body.append(el('p', { class: 'muted', text: 'Bir karta dokun, sonra ait olduğu kutuya dokun.' }), pool, bks, el('div', { class: 'navrow' }, el('button', { class: 'primary', text: 'Kontrol et', onclick: () => {
        if (Object.keys(place).length < spec.items.length) { fail('Önce tüm kartları kutulara yerleştir.', [pool]); return; }
        let ok = true; const bad = [];
        for (const i in place) { const r = place[i] === spec.items[i].bucket; ok = ok && r; tok[i].classList.toggle('right', r); tok[i].classList.toggle('wrong', !r); mark(tok[i], r); if (!r) bad.push(tok[i]); }
        ok ? solve(spec.explain, bks) : fail('Kırmızı kartlar yanlış kutuda. Onlara dokunup doğru kutuya taşı.', bad);
      } })));
      void zones;
    },
    match() {
      const rights = shuffle(spec.pairs.map(p => p[1]), spec.pairs.length * 5 + 2);
      const rows = [];
      const sels = spec.pairs.map(([l]) => {
        const s = el('select', { 'aria-label': l }, el('option', { value: '', text: 'Seç…' }), ...rights.map(r => el('option', { value: r, text: r })));
        const pick = el('small', { class: 'mpick', hidden: true });
        const lb = el('b', { text: l }), row = el('div', { class: 'matchrow' }, lb, s, pick);
        s.addEventListener('change', () => { pick.hidden = !(s.value && s.value.length > 26); pick.textContent = s.value; row.classList.toggle('filled', !!s.value); row.classList.remove('ok', 'bad'); s.classList.remove('right', 'wrong'); unmark(lb); if (s.value) pop(s, 1.03); });
        body.append(row); rows.push(row); return s;
      });
      enterStagger(rows, 50);
      body.append(el('div', { class: 'navrow' }, el('button', { class: 'primary', text: 'Kontrol et', onclick: () => {
        let ok = true; const bad = [];
        sels.forEach((s, i) => { const r = s.value === spec.pairs[i][1]; ok = ok && r; s.classList.toggle('right', r); s.classList.toggle('wrong', !r); rows[i].classList.toggle('ok', r); rows[i].classList.toggle('bad', !r); mark(rows[i].firstChild, r); if (!r) bad.push(rows[i]); });
        ok ? solve(spec.explain, rows[rows.length - 1]) : fail('Kırmızı eşleşmeleri düzelt.', bad);
      } })));
    },
    custom() {
      try { spec.mount(body, { solved: (m) => solve(m || spec.explain), fail: (m) => fail(m), toast }); }
      catch (e) { console.error(e); body.textContent = 'Bu etkileşim yüklenemedi.'; }
    },
  };
  (T[spec.type] || T.choice)();
  box.append(fb);
  return { destroy() { alive = false; box.remove(); } };
}
