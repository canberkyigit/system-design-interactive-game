// Görsel efektler: konfeti, uçan XP, sayaç, dalga (ripple), eğim (tilt), sahne geçişi, kademeli giriş, rütbe kutlaması.
// Kural: yalnızca transform/opacity canlandırılır; filtreli/blend öğeler canlandırılmaz. "Animasyonları azalt" açıksa hepsi susar.
import * as St from './state.js';

const PAL = ['#ff6b4a', '#ffb199', '#3cc6b4', '#ffd166', '#5ee6a8', '#5aa9ff', '#f4ead5'];
export const reduced = () => !!(St.get().opts.motion || matchMedia('(prefers-reduced-motion: reduce)').matches);
const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

// Son dokunma noktası: XP'nin nereden uçacağını bilmek için.
export const pointer = { x: innerWidth / 2, y: innerHeight / 2, t: 0 };
addEventListener('pointerdown', e => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = performance.now(); }, { capture: true, passive: true });

// ---------- Parçacık katmanı (tek, tam ekran, tıklamayı engellemez) ----------
let cv = null, ctx = null, parts = [], raf = 0;
function layer() {
  if (cv) return;
  cv = document.createElement('canvas');
  cv.className = 'fx-layer'; cv.setAttribute('aria-hidden', 'true');
  document.body.append(cv);
  ctx = cv.getContext('2d');
  const fit = () => { const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  fit(); addEventListener('resize', fit);
}
function tick() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter(p => p.life > 0);
  for (const p of parts) {
    p.life -= 1; p.vy += p.g; p.vx *= p.drag; p.vy *= p.drag; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
    const a = Math.min(1, p.life / 25);
    ctx.globalAlpha = a; ctx.fillStyle = p.c;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    if (p.shape === 0) ctx.fillRect(-p.s, -p.s * 0.45, p.s * 2, p.s * 0.9);
    else if (p.shape === 1) { ctx.beginPath(); ctx.arc(0, 0, p.s * 0.7, 0, 6.283); ctx.fill(); }
    else { ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? p.s * 0.45 : p.s * 1.1, an = i * Math.PI / 5; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.fill(); }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  if (parts.length) raf = requestAnimationFrame(tick); else { raf = 0; ctx.clearRect(0, 0, innerWidth, innerHeight); }
}
function run() { if (!raf) raf = requestAnimationFrame(tick); }

// Bir noktadan patlama. opts: {n, colors, spread, power, stars}
export function burst(x, y, opts = {}) {
  if (reduced()) return;
  layer();
  const n = Math.min(opts.n ?? 36, 160), cols = opts.colors || PAL, power = opts.power ?? 9;
  for (let i = 0; i < n; i++) {
    const an = (opts.angle ?? -Math.PI / 2) + (Math.random() - 0.5) * (opts.spread ?? Math.PI * 2);
    const v = power * (0.35 + Math.random() * 0.75);
    parts.push({ x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, g: opts.g ?? 0.28, drag: 0.965, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      s: 3 + Math.random() * 4, c: cols[i % cols.length], life: (opts.life ?? 55) + Math.random() * (opts.life ?? 55) * 0.8, shape: opts.stars ? 2 : (i % 3 === 0 ? 1 : 0) });
  }
  if (parts.length > 600) parts.splice(0, parts.length - 600);
  run();
}
// Öğenin ortasından patlama
export function burstAt(elm, opts) { if (!elm) return; const r = elm.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, opts); }
// Ekranın üstünden konfeti yağmuru
export function confetti(opts = {}) {
  if (reduced()) return;
  const w = innerWidth;
  for (let k = 0; k < 5; k++) burst(w * (0.1 + k * 0.2), -10, { n: opts.n ?? 26, angle: Math.PI / 2, spread: 1.2, power: 6 + Math.random() * 4, ...opts });
}

// ---------- Uçan XP ----------
export function flyXP(amount, from) {
  const bar = document.querySelector('.xpbar');
  if (!bar) return;
  const pulse = () => { bar.classList.remove('xp-pulse'); void bar.offsetWidth; bar.classList.add('xp-pulse'); };
  if (reduced()) { pulse(); return; }
  let x = from?.x, y = from?.y;
  if (x == null) { const fresh = performance.now() - pointer.t < 1500; x = fresh ? pointer.x : innerWidth / 2; y = fresh ? pointer.y : innerHeight - 90; }
  const b = bar.getBoundingClientRect();
  const tx = b.left + b.width / 2, ty = b.top + b.height / 2;
  // üst çubuk görünmüyorsa (mobilde kaydırılmış) sadece yerinde süzül
  const visible = b.bottom > 0;
  const chip = document.createElement('div');
  chip.className = 'fx-xp'; chip.textContent = `+${amount} XP`;
  chip.style.left = x + 'px'; chip.style.top = y + 'px';
  document.body.append(chip);
  const dx = tx - x, dy = ty - y;
  const frames = visible
    ? [{ transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-140%) scale(1.15)', opacity: 1, offset: .22 },
       { transform: `translate(calc(-50% + ${dx * .45}px), calc(-50% + ${dy * .45 - 40}px)) scale(1)`, opacity: 1, offset: .6 },
       { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.45)`, opacity: .2 }]
    : [{ transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-160%) scale(1.1)', opacity: 1, offset: .3 }, { transform: 'translate(-50%,-260%) scale(1)', opacity: 0 }];
  const a = chip.animate(frames, { duration: visible ? 1000 : 900, easing: 'cubic-bezier(.3,.7,.3,1)' });
  a.onfinish = () => { chip.remove(); if (visible) { pulse(); burst(tx, ty, { n: 14, power: 3.5, g: 0.04, life: 28, colors: ['#5ee6a8', '#3cc6b4', '#ffd166'] }); } };
}

// ---------- Sayaç ----------
export function countUp(elm, to, { dur = 900, from = 0, fmt = v => String(Math.round(v)) } = {}) {
  if (!elm) return;
  if (reduced()) { elm.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); elm.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// ---------- Kademeli giriş: kabın çocuklarına sırayla görünme ----------
export function stagger(container, sel = ':scope > *', step = 45) {
  if (!container || reduced()) return;
  [...container.querySelectorAll(sel)].forEach((c, i) => {
    c.style.setProperty('--fx-i', i); c.style.animationDelay = Math.min(i * step, 700) + 'ms'; c.classList.add('fx-in');
    // bitince sınıfı kaldır: dolgu (fill) sonradan gelen transform'ları (eğim, hover) ezmesin
    const done = e => { if (e.target !== c) return; c.classList.remove('fx-in'); c.style.animationDelay = ''; c.removeEventListener('animationend', done); };
    c.addEventListener('animationend', done);
  });
}

// Kaydırınca beliren öğeler (.fx-reveal)
let io = null;
export function reveal(root = document) {
  const items = root.querySelectorAll('.fx-reveal:not(.fx-shown)');
  if (reduced() || !('IntersectionObserver' in window)) { items.forEach(i => i.classList.add('fx-shown')); return; }
  io ||= new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('fx-shown'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  items.forEach(i => io.observe(i));
}

// Sahne geçişi: gösterilen görünüme giriş animasyonu
export function enterView(view) {
  if (!view || reduced()) return;
  view.classList.remove('fx-enter'); void view.offsetWidth; view.classList.add('fx-enter');
  setTimeout(() => view.classList.remove('fx-enter'), 700);
}

// Sarsıntı (yanlış cevap)
export function shake(elm) {
  if (!elm || reduced()) return;
  elm.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-out' });
}
// Zıplama (doğru cevap, yıldız)
export function pop(elm, scale = 1.12) {
  if (!elm || reduced()) return;
  elm.animate([{ transform: 'scale(1)' }, { transform: `scale(${scale})` }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.3,1.6,.5,1)' });
}

// ---------- Dalga (ripple) + eğim (tilt): global, temsilci dinleyici ----------
const RIPPLE_SEL = 'button:not(:disabled), .lvl:not(.locked), .atl-cta, .navlink, a.btn';
function ripple(e) {
  if (reduced() || e.button > 0) return;
  const host = e.target.closest?.(RIPPLE_SEL);
  if (!host || host.closest('svg') || host.classList.contains('no-ripple')) return;
  const r = host.getBoundingClientRect();
  if (r.width < 24 || r.height < 24) return;
  const cs = getComputedStyle(host);
  if (cs.position === 'static') host.style.position = 'relative';
  host.classList.add('fx-rip-host');
  const d = Math.max(r.width, r.height) * 2.2;
  const s = document.createElement('span');
  s.className = 'fx-rip';
  s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  host.append(s);
  const a = s.animate([{ transform: 'scale(0)', opacity: .38 }, { transform: 'scale(1)', opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.2,.7,.3,1)' });
  a.onfinish = () => s.remove();
}
const TILT_SEL = '.lvl:not(.locked), .atl-cta, .fx-tilt';
let tiltEl = null;
function tiltMove(e) {
  if (reduced() || !finePointer()) return;
  const t = e.target.closest?.(TILT_SEL);
  if (tiltEl && tiltEl !== t) { tiltEl.style.removeProperty('--rx'); tiltEl.style.removeProperty('--ry'); tiltEl.classList.remove('fx-tilting'); }
  tiltEl = t;
  if (!t) return;
  const r = t.getBoundingClientRect();
  const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
  const amp = t.classList.contains('atl-cta') ? 3 : 7;
  t.classList.add('fx-tilting');
  t.style.setProperty('--rx', (-py * amp).toFixed(2) + 'deg');
  t.style.setProperty('--ry', (px * amp).toFixed(2) + 'deg');
  t.style.setProperty('--mx', ((px + 0.5) * 100).toFixed(1) + '%');
  t.style.setProperty('--my', ((py + 0.5) * 100).toFixed(1) + '%');
}

// ---------- Rütbe atlama kutlaması ----------
export function rankUp(name) {
  const old = document.querySelector('.fx-rank'); if (old) { old._close?.(); old.remove(); }
  const prevFocus = document.activeElement;
  const box = document.createElement('div');
  box.className = 'fx-rank'; box.setAttribute('role', 'status');
  box.innerHTML = `<div class="fx-rank-card"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4 58 18v28L32 60 6 46V18Z" fill="#ffd166"/><path d="M32 4 58 18 32 32 6 18Z" fill="#ffe7a3"/><path d="M32 32v28L6 46V18Z" fill="#e0a93a"/><path d="m32 20 3.7 7.5 8.3 1.2-6 5.9 1.4 8.2-7.4-3.9-7.4 3.9 1.4-8.2-6-5.9 8.3-1.2Z" fill="#5a3b00"/></svg><small>Yeni rütbe</small><b></b><span>Takımadada bir basamak daha yükseldin.</span></div>`;
  box.querySelector('b').textContent = name;
  box.tabIndex = -1;
  document.body.append(box);
  box.focus({ preventScroll: true });
  let closed = false;
  // Kaplama açıkken klavye arkadaki sayfaya (ör. sınav kısayolları) gitmesin
  const onKey = e => { e.stopPropagation(); if (['Enter', 'Escape', ' '].includes(e.key)) { e.preventDefault(); close(); } };
  const close = () => {
    if (closed) return; closed = true;
    removeEventListener('keydown', onKey, true);
    box.classList.add('out'); setTimeout(() => box.remove(), 350);
    try { if (prevFocus && prevFocus.isConnected) prevFocus.focus({ preventScroll: true }); } catch (e) {}
  };
  box._close = close;
  addEventListener('keydown', onKey, true);
  box.addEventListener('click', close);
  setTimeout(close, reduced() ? 2600 : 3400);
  if (!reduced()) { confetti({ n: 30 }); setTimeout(() => burstAt(box.querySelector('svg'), { n: 50, stars: true, colors: ['#ffd166', '#ffe7a3', '#ff6b4a'] }), 250); }
}

// ---------- Kurulum ----------
let installed = false;
export function install() {
  if (installed) return; installed = true;
  addEventListener('pointerdown', ripple, { passive: true });
  addEventListener('pointermove', tiltMove, { passive: true });
  document.addEventListener('pointerleave', () => { if (tiltEl) { tiltEl.style.removeProperty('--rx'); tiltEl.style.removeProperty('--ry'); tiltEl.classList.remove('fx-tilting'); tiltEl = null; } });
}
