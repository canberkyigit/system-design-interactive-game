// Küçük DOM yardımcıları, toast, XP bildirimi.
import * as St from './state.js';
import { flyXP } from './fx.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}

export function toast(msg, kind = '') {
  const box = $('#toasts'); if (!box) return;
  const t = el('div', { class: 'toast ' + kind, text: msg });
  box.append(t);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => t.remove(), 3200);
}

export function giveXP(key, amount, why) {
  const got = St.award(key, amount);
  if (got) { flyXP(got); if (got >= 50) toast(`+${got} XP · ${why}`, 'xp'); }
  return got;
}

export function reducedMotion() {
  return St.get().opts.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Canvas yardımcıları: retina çözünürlük + yeniden boyutlandırma
export function fitCanvas(canvas, aspect = 0.5, maxH = 520) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = canvas.clientWidth || canvas.parentElement.clientWidth || 600;
  const h = Math.min(maxH, Math.round(w * aspect));
  canvas.style.height = h + 'px';
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export const C = {
  sea: '#062a2f', deep: '#041c20', panel: '#0d3b41', line: '#1f5a60', sand: '#f4ead5', muted: '#a9c4bf',
  coral: '#ff6b4a', coral2: '#ffb199', teal: '#3cc6b4', gold: '#ffd166', bad: '#ff5d73', good: '#5ee6a8',
  blue: '#5aa9ff', violet: '#b48cff',
};

export function shuffle(a, seed = 7) {
  const r = [...a]; let s = seed;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  // sıralı kalırsa bir kez daha kaydır
  if (r.every((x, i) => x === a[i]) && r.length > 1) r.push(r.shift());
  return r;
}
