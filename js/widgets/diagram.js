// Animasyonlu mimari diyagramı (SVG). Paketler bileşenler arasında adım adım akar.
// spec = { w?, h?, nodes:[{id,kind,label,x,y,sub?}], edges:[[from,to,label?]|{from,to,label,dashed}],
//          groups?:[{label,x,y,w,h}], flows?:[{name,color?,steps:[{from,to,text}]}], note? }
import { esc, reducedMotion } from '../ui.js';

const NS = 'http://www.w3.org/2000/svg';
export const KIND = {
  user: ['#f4ead5', 'Kullanıcı'], mobile: ['#f4ead5', 'Mobil'], browser: ['#f4ead5', 'Tarayıcı'],
  dns: ['#b48cff', 'DNS'], lb: ['#3cc6b4', 'Load balancer'], server: ['#5aa9ff', 'Sunucu'], api: ['#5aa9ff', 'API'],
  service: ['#5aa9ff', 'Servis'], db: ['#ffd166', 'Veritabanı'], cache: ['#ff6b4a', 'Cache'], cdn: ['#b48cff', 'CDN'],
  queue: ['#3cc6b4', 'Kuyruk'], worker: ['#5ee6a8', 'Worker'], storage: ['#ffd166', 'Depolama'], dc: ['#a9c4bf', 'Veri merkezi'],
  monitor: ['#5ee6a8', 'İzleme'], limiter: ['#ff6b4a', 'Rate limiter'], clock: ['#a9c4bf', 'Saat'], hash: ['#b48cff', 'Hash'],
  ws: ['#3cc6b4', 'WebSocket'], kv: ['#ffd166', 'KV'], node: ['#5aa9ff', 'Düğüm'], generic: ['#a9c4bf', ''], doc: ['#f4ead5', 'Belge'],
  bell: ['#ff6b4a', 'Bildirim'], video: ['#ff6b4a', 'Video'], search: ['#b48cff', 'Arama'], cloud: ['#b48cff', 'Bulut'], lock: ['#ff6b4a', 'Kilit'],
};

export function icon(kind, c) {
  // 0,0 merkezli ~36px simgeler
  const s = `stroke="${c}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  switch (kind) {
    case 'user': return `<circle cx="0" cy="-8" r="7" ${s}/><path d="M-13 14c2-10 24-10 26 0" ${s}/>`;
    case 'mobile': return `<rect x="-9" y="-16" width="18" height="32" rx="4" ${s}/><path d="M-3 11h6" ${s}/>`;
    case 'browser': return `<rect x="-17" y="-13" width="34" height="26" rx="4" ${s}/><path d="M-17 -5h34" ${s}/><circle cx="-12" cy="-9" r="1.2" fill="${c}"/>`;
    case 'dns': case 'cloud': case 'search': return kind === 'search' ? `<circle cx="-3" cy="-3" r="10" ${s}/><path d="M5 5l9 9" ${s}/>` : `<circle r="15" ${s}/><ellipse rx="6" ry="15" ${s}/><path d="M-15 0h30" ${s}/>`;
    case 'lb': return `<path d="M0-15v28M-15-6h30M-15-6l-6 12h12zM15-6l-6 12h12z" ${s}/>`;
    case 'server': case 'api': case 'service': case 'node': return `<rect x="-15" y="-15" width="30" height="12" rx="3" ${s}/><rect x="-15" y="3" width="30" height="12" rx="3" ${s}/><circle cx="-9" cy="-9" r="1.6" fill="${c}"/><circle cx="-9" cy="9" r="1.6" fill="${c}"/>`;
    case 'db': case 'kv': return `<ellipse cy="-11" rx="14" ry="5" ${s}/><path d="M-14-11v22c0 7 28 7 28 0v-22M-14 0c0 7 28 7 28 0" ${s}/>`;
    case 'cache': return `<path d="M3-17-9 2h9l-3 15 12-19H0z" ${s}/>`;
    case 'cdn': return `<path d="M-14 8a8 8 0 0 1 2-16 10 10 0 0 1 19-2 7 7 0 0 1 7 18z" ${s}/><path d="M-6 2h14" ${s}/>`;
    case 'queue': return `<rect x="-18" y="-8" width="9" height="16" rx="2" ${s}/><rect x="-5" y="-8" width="9" height="16" rx="2" ${s}/><rect x="8" y="-8" width="9" height="16" rx="2" ${s}/>`;
    case 'worker': return `<circle r="6" ${s}/><path d="M0-15v5M0 10v5M-15 0h5M10 0h5M-11-11l4 4M7 7l4 4M-11 11l4-4M7-7l4-4" ${s}/>`;
    case 'storage': return `<path d="M-15-10h30l-3 24h-24z" ${s}/><path d="M-16-10h32" ${s}/>`;
    case 'dc': return `<rect x="-15" y="-15" width="30" height="30" rx="3" ${s}/><path d="M-9-8h18M-9-1h18M-9 6h18" ${s}/>`;
    case 'monitor': return `<path d="M-16 12h32M-14 6l8-9 7 5 11-14" ${s}/>`;
    case 'limiter': case 'lock': return `<path d="M0-16 14-10v8c0 9-6 15-14 18-8-3-14-9-14-18v-8z" ${s}/>`;
    case 'clock': return `<circle r="15" ${s}/><path d="M0-8v8l6 4" ${s}/>`;
    case 'hash': return `<path d="M-6-14-9 14M6-14 3 14M-14-5h28M-15 5h28" ${s}/>`;
    case 'ws': return `<path d="M-16-5h26l-6-6M16 5h-26l6 6" ${s}/>`;
    case 'doc': return `<path d="M-11-15h14l8 8v22h-22z" ${s}/><path d="M-6-2h12M-6 5h12" ${s}/>`;
    case 'bell': return `<path d="M-11 8h22l-3-5v-7a8 8 0 0 0-16 0v7zM-3 12a3 3 0 0 0 6 0" ${s}/>`;
    case 'video': return `<rect x="-17" y="-12" width="34" height="24" rx="5" ${s}/><path d="M-4-6 7 0-4 6z" fill="${c}"/>`;
    default: return `<rect x="-14" y="-14" width="28" height="28" rx="6" ${s}/>`;
  }
}

function S(tag, attrs) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
const FONT = 'Rubik, system-ui, -apple-system, Segoe UI, sans-serif';
const BTN_ICONS = {
  play: '<svg class="dbi" viewBox="0 0 20 20" aria-hidden="true"><path class="i-play" d="M6 3.8v12.4L16 10z"/><g class="i-pause"><rect x="4.5" y="4" width="4" height="12" rx="1.2"/><rect x="11.5" y="4" width="4" height="12" rx="1.2"/></g></svg>',
  step: '<svg class="dbi" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 4.5 10.5 10 5 15.5M11 4.5 16.5 10 11 15.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  reset: '<svg class="dbi" viewBox="0 0 20 20" aria-hidden="true"><g class="i-rot"><path d="M4.2 10a5.8 5.8 0 1 0 1.9-4.3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M3.6 2.8v4.4H8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>',
};
let uid = 0;

export function mountDiagram(host, spec, opts = {}) {
  const P = 'dg' + (++uid);
  const W = spec.w || 1000, H = spec.h || 520;
  const box = document.createElement('div'); box.className = 'diagram';
  const svg = S('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': spec.title || 'Mimari diyagram' });
  const sc = document.createElement('div'); sc.className = 'dscroll'; sc.append(svg);
  const tip = document.createElement('div'); tip.className = 'dtip'; tip.setAttribute('aria-hidden', 'true');
  const hint = document.createElement('div'); hint.className = 'dhint'; hint.setAttribute('aria-hidden', 'true'); hint.textContent = 'kaydır →';
  box.append(sc, hint, tip);
  host.append(box);
  // Dar ekranda diyagram yatay kayar: kenar gölgesi + ipucu, oynatırken etkin düğümleri görünür tut
  const scrollState = () => {
    const can = sc.scrollWidth > sc.clientWidth + 4;
    box.classList.toggle('can-scroll', can);
    box.style.setProperty('--dg-h', sc.offsetHeight + 'px'); box.style.setProperty('--dg-t', sc.offsetTop + 'px');
    box.classList.toggle('at-start', sc.scrollLeft < 8);
    box.classList.toggle('at-end', sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 8);
  };
  sc.addEventListener('scroll', scrollState, { passive: true });
  const roSc = 'ResizeObserver' in window ? new ResizeObserver(scrollState) : null; roSc?.observe(sc);
  requestAnimationFrame(scrollState);
  const follow = (a, b) => {
    if (!a || sc.scrollWidth <= sc.clientWidth + 4) return;
    const k = svg.clientWidth / W, mid = ((a.x + (b || a).x) / 2) * k;
    const lo = Math.min(a.x, (b || a).x) * k - 70, hi = Math.max(a.x, (b || a).x) * k + 70;
    if (lo >= sc.scrollLeft && hi <= sc.scrollLeft + sc.clientWidth) return; // zaten görünür
    sc.scrollTo({ left: Math.max(0, mid - sc.clientWidth / 2), behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  const nodes = {}; (spec.nodes || []).forEach(n => nodes[n.id] = n);
  const anim = !reducedMotion() && 'IntersectionObserver' in window;

  // Arka plan: hafif nokta ızgarası + düğüm gövdesi için dikey degrade (ikisi de durağan)
  svg.innerHTML = `<defs>
  <pattern id="${P}-grid" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="14" cy="14" r="1.3" fill="#3cc6b4" fill-opacity=".09"/></pattern>
  <linearGradient id="${P}-nf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14525a"/><stop offset="1" stop-color="#0b343a"/></linearGradient>
  <radialGradient id="${P}-vig" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#041c20" stop-opacity="0"/><stop offset="1" stop-color="#020e10" stop-opacity=".55"/></radialGradient>
  </defs><rect class="dbg" width="${W}" height="${H}" fill="url(#${P}-grid)"/><rect width="${W}" height="${H}" fill="url(#${P}-vig)"/>`;
  for (const g of spec.groups || []) {
    const gg = S('g', { class: 'dgroup' });
    gg.append(S('rect', { x: g.x, y: g.y, width: g.w, height: g.h, rx: 18, fill: g.fill || '#ffffff06', stroke: '#2b6d73', 'stroke-dasharray': '7 6', 'stroke-width': 1.5 }));
    const t = S('text', { x: g.x + 14, y: g.y + 24, fill: '#a9c4bf', 'font-size': 17, 'font-family': FONT, 'font-weight': 500 }); t.textContent = g.label; gg.append(t);
    svg.append(gg);
  }
  const NW = 128, NH = 78;
  // giriş sırası: soldan sağa, yukarıdan aşağıya
  const order = [...(spec.nodes || [])].sort((a, b) => (a.x - b.x) || (a.y - b.y));
  const rank = {}; order.forEach((n, i) => rank[n.id] = i);
  const stepMs = Math.min(85, 760 / Math.max(1, order.length));
  const edgeEls = [];
  const clip = (a, b) => { // kenarı düğüm kutusunun dışında bitir
    const dx = b.x - a.x, dy = b.y - a.y; const tx = Math.abs(dx) > 0 ? (NW / 2 + 4) / Math.abs(dx) : 1e9, ty = Math.abs(dy) > 0 ? (NH / 2 + 4) / Math.abs(dy) : 1e9;
    const t = Math.min(tx, ty, 0.49); return [a.x + dx * t, a.y + dy * t, b.x - dx * t, b.y - dy * t];
  };
  for (const e0 of spec.edges || []) {
    const e = Array.isArray(e0) ? { from: e0[0], to: e0[1], label: e0[2] } : e0;
    const a = nodes[e.from], b = nodes[e.to]; if (!a || !b) continue;
    let [x1, y1, x2, y2] = clip(a, b);
    const ang = Math.atan2(y2 - y1, x2 - x1), arrow = !e.both;
    if (arrow) { x2 -= Math.cos(ang) * 7; y2 -= Math.sin(ang) * 7; } // ok ucu çizginin ucunu kapatsın
    const len = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
    const delay = Math.round((rank[e.from] ?? 0) * stepMs + 160);
    const g = S('g', { class: e.dashed ? 'dedge dsh' : 'dedge', style: `--len:${len.toFixed(1)};--gap:${(len + 16).toFixed(1)};--neg:${(-len).toFixed(1)};--d:${delay}ms;--k:${edgeEls.length}` });
    const line = S('line', { class: 'ln', x1, y1, x2, y2, stroke: '#2b6d73', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-dasharray': e.dashed ? '6 6' : '' });
    const fl = S('line', { class: 'fl', x1, y1, x2, y2, 'stroke-width': 2.2, 'stroke-linecap': 'round' });
    g.append(line, fl);
    let ah = null;
    if (arrow) {
      ah = S('path', { class: 'ah', d: 'M7 0-7-6.5-4 0-7 6.5Z', fill: '#3d7c82', transform: `translate(${(x2 + Math.cos(ang) * 1).toFixed(1)},${(y2 + Math.sin(ang) * 1).toFixed(1)}) rotate(${(ang * 180 / Math.PI).toFixed(1)})` });
      g.append(ah);
    }
    if (e.label) {
      const t = S('text', { class: 'dlbl', x: (x1 + x2) / 2, y: (y1 + y2) / 2 - 8, fill: '#a9c4bf', 'font-size': 15, 'text-anchor': 'middle', 'font-family': FONT, stroke: '#041c20', 'stroke-width': 5, 'stroke-linejoin': 'round', 'paint-order': 'stroke' });
      t.textContent = e.label; g.append(t);
    }
    svg.append(g); edgeEls.push({ e, line, g, ah });
  }
  const nodeEls = {};
  for (const n of spec.nodes || []) {
    const [c, def] = KIND[n.kind] || KIND.generic;
    const g = S('g', { class: 'dnode', transform: `translate(${n.x},${n.y})`, style: `--c:${c};--i:${rank[n.id]};--d:${Math.round(rank[n.id] * stepMs)}ms` });
    const inner = S('g', { class: 'dn' });
    const w = n.w || NW, h = n.h || NH;
    const glow = S('g', { class: 'glow' });
    glow.append(S('rect', { x: -w / 2 - 11, y: -h / 2 - 11, width: w + 22, height: h + 22, rx: 26, fill: c, 'fill-opacity': .06 }),
      S('rect', { x: -w / 2 - 5, y: -h / 2 - 5, width: w + 10, height: h + 10, rx: 20, fill: c, 'fill-opacity': .12 }));
    const shadow = S('rect', { x: -w / 2 + 2, y: -h / 2 + 6, width: w - 4, height: h, rx: 16, fill: '#010c0e', 'fill-opacity': .6 });
    const rect = S('rect', { class: 'body', x: -w / 2, y: -h / 2, width: w, height: h, rx: 16, fill: `url(#${P}-nf)`, stroke: c, 'stroke-opacity': .55, 'stroke-width': 2 });
    const tint = S('rect', { class: 'tint', x: -w / 2, y: -h / 2, width: w, height: h, rx: 16, fill: c });
    const shine = S('path', { d: `M${-w / 2 + 14} ${-h / 2 + 1.5}H${w / 2 - 14}`, stroke: '#fff', 'stroke-opacity': .12, 'stroke-width': 1.5, 'stroke-linecap': 'round' });
    inner.append(glow, shadow, rect, tint, shine);
    const ic = S('g', { transform: `translate(0,${n.label === '' ? 0 : -12})` }); ic.innerHTML = icon(n.kind, c); inner.append(ic);
    const label = n.label ?? def;
    if (label) { const t = S('text', { y: h / 2 - 12, fill: '#f4ead5', 'font-size': 15, 'font-weight': 600, 'text-anchor': 'middle', 'font-family': FONT }); t.textContent = label; inner.append(t); }
    if (n.sub) { const t = S('text', { y: h / 2 + 18, fill: '#a9c4bf', 'font-size': 13, 'text-anchor': 'middle', 'font-family': FONT }); t.textContent = n.sub; inner.append(t); }
    const ring = S('rect', { class: 'ring', x: -w / 2, y: -h / 2, width: w, height: h, rx: 16, fill: 'none', stroke: c, 'stroke-width': 2.5 });
    g.append(inner, ring);
    g.dataset.id = n.id;
    svg.append(g); nodeEls[n.id] = { g, inner, rect, ring, c, label: label || def || n.id };
  }
  const packetLayer = S('g', { class: 'dpk' }); svg.append(packetLayer);

  // ---------- Üzerine gelince: bağlı kenarları vurgula + küçük etiket ----------
  let focusId = null, lastPtr = 'mouse';
  const neighbors = id => {
    const out = [];
    for (const x of edgeEls) { if (x.e.from === id) out.push([x.e.to, x.e.both ? '↔' : '→']); else if (x.e.to === id) out.push([x.e.from, x.e.both ? '↔' : '←']); }
    return out;
  };
  function focusNode(id) {
    if (focusId === id) return;
    focusId = id;
    svg.classList.add('d-focus');
    const nb = new Set(neighbors(id).map(x => x[0]));
    for (const k in nodeEls) { nodeEls[k].g.classList.toggle('hl', k === id); nodeEls[k].g.classList.toggle('nb', nb.has(k)); }
    edgeEls.forEach(x => x.g.classList.toggle('hl', x.e.from === id || x.e.to === id));
    const n = nodeEls[id], list = neighbors(id);
    tip.innerHTML = `<b>${esc(n.label)}</b>` + (list.length ? `<span>${list.map(([o, d]) => `${d} ${esc(nodeEls[o]?.label || o)}`).join('<br>')}</span>` : '<span>Bağlantısı yok</span>');
    const br = box.getBoundingClientRect(), r = n.rect.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = r.left - br.left + r.width / 2 - tw / 2, y = r.top - br.top - th - 10, below = false;
    if (y < 6 || r.top - th - 10 < 72) { y = r.bottom - br.top + 10; below = true; }
    x = Math.max(6, Math.min(br.width - tw - 6, x));
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
    tip.classList.toggle('below', below); tip.classList.add('show');
  }
  function blurNode() {
    if (focusId == null) return; focusId = null;
    svg.classList.remove('d-focus'); tip.classList.remove('show');
    for (const k in nodeEls) nodeEls[k].g.classList.remove('hl', 'nb');
    edgeEls.forEach(x => x.g.classList.remove('hl'));
  }
  svg.addEventListener('pointerdown', e => { lastPtr = e.pointerType; }, { passive: true });
  svg.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const g = e.target.closest?.('.dnode'); if (g) focusNode(g.dataset.id); });
  svg.addEventListener('pointerout', e => { if (e.pointerType !== 'mouse') return; const g = e.target.closest?.('.dnode'); if (g && !g.contains(e.relatedTarget)) blurNode(); });
  svg.addEventListener('click', e => { if (lastPtr === 'mouse') return; const g = e.target.closest?.('.dnode'); if (g && focusId !== g.dataset.id) focusNode(g.dataset.id); else blurNode(); });
  sc.addEventListener('scroll', blurNode, { passive: true });

  // ---------- Giriş animasyonu ve görünürlük ----------
  let entered = !anim, enteredAt = 0, enterTimer = 0;
  if (anim) box.classList.add('d-pre');
  function enter() {
    if (entered) return; entered = true; enteredAt = performance.now();
    box.classList.remove('d-pre'); box.classList.add('d-in');
    enterTimer = setTimeout(() => box.classList.remove('d-in'), 1900);
  }

  const flows = spec.flows || [];
  let fi = 0, si = -1, playing = false, timer = 0, autoTimer = 0, destroyed = false, cur = null, visible = false;
  const setIdle = () => box.classList.toggle('d-idle', visible && !playing && !reducedMotion());
  let io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(es => {
      for (const e of es) {
        const r = e.intersectionRatio;
        visible = e.isIntersecting && r > 0;
        box.classList.toggle('d-vis', visible);
        if (r >= .15) enter();
        if (!visible) blurNode();
        if (flows.length) {
          if (r >= .5 && !playing && si < 0 && !reducedMotion() && opts.autoplay !== false && !autoTimer) {
            const wait = Math.max(0, 1000 - (performance.now() - enteredAt));
            autoTimer = setTimeout(() => { autoTimer = 0; if (!destroyed && visible && si < 0) play(); }, wait);
          }
          if (r < .5 && autoTimer) { clearTimeout(autoTimer); autoTimer = 0; }
          if (!visible && playing) stop();
        }
        setIdle();
      }
    }, { threshold: [0, .15, .5] });
    io.observe(box);
  }
  const baseDestroy = () => { destroyed = true; clearTimeout(enterTimer); clearTimeout(autoTimer); io && io.disconnect(); };

  if (!flows.length) {
    if (spec.note) { const cap = document.createElement('div'); cap.className = 'cap'; cap.innerHTML = spec.note; box.append(cap); }
    return { destroy() { baseDestroy(); box.remove(); }, box, svg };
  }

  const ctl = document.createElement('div'); ctl.className = 'dctl';
  const cap = document.createElement('div'); cap.className = 'cap'; cap.setAttribute('aria-live', 'polite');
  const capT = document.createElement('div'); capT.className = 'cap-t';
  const capDots = document.createElement('div'); capDots.className = 'cap-dots'; capDots.setAttribute('aria-hidden', 'true');
  cap.append(capT, capDots);
  box.append(cap, ctl);
  const flowBtns = flows.length > 1 ? flows.map((f, i) => { const b = document.createElement('button'); b.className = 'dflow'; b.textContent = f.name; b.onclick = () => { stop(); select(i); play(); }; ctl.append(b); return b; }) : [];
  const playBtn = document.createElement('button'); playBtn.className = 'dbtn d-play';
  const stepBtn = document.createElement('button'); stepBtn.className = 'dbtn'; stepBtn.innerHTML = `<span>Adım</span>${BTN_ICONS.step}`;
  const resetBtn = document.createElement('button'); resetBtn.className = 'dbtn'; resetBtn.innerHTML = `${BTN_ICONS.reset}<span>Baştan</span>`;
  playBtn.innerHTML = `${BTN_ICONS.play}<span class="d-pl"></span>`;
  const playLbl = playBtn.querySelector('.d-pl');
  ctl.append(playBtn, stepBtn, resetBtn);
  const setPlay = p => {
    playing = p; playLbl.textContent = p ? 'Durdur' : 'Oynat';
    playBtn.classList.toggle('is-on', p); playBtn.setAttribute('aria-label', p ? 'Durdur' : 'Oynat');
    box.classList.toggle('d-playing', p); setIdle();
  };
  playBtn.onclick = () => playing ? stop() : play();
  stepBtn.onclick = () => { stop(); next(); };
  resetBtn.onclick = () => {
    stop(); si = -1; clear(); showCap();
    if (!reducedMotion()) resetBtn.querySelector('.i-rot')?.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' });
  };

  function cancelPacket() { if (cur) { cancelAnimationFrame(cur.raf); cur.el.remove(); cur = null; } }
  function clear() {
    cancelPacket(); packetLayer.innerHTML = '';
    for (const id in nodeEls) hi(id, false);
    edgeEls.forEach(x => { x.line.setAttribute('stroke', '#2b6d73'); x.ah && x.ah.setAttribute('fill', '#3d7c82'); x.g.classList.remove('on', 'rev'); });
  }
  let dotsFor = -1;
  function showCap() {
    const f = flows[fi];
    flowBtns.forEach((b, i) => b.setAttribute('aria-pressed', i === fi));
    if (si < 0) capT.innerHTML = `<b>${esc(f.name)}</b> · ${f.steps.length} adım. Oynat'a bas ya da adım adım ilerle.`;
    else capT.innerHTML = `<b>${si + 1}/${f.steps.length}</b> ${esc(f.steps[si].text)}`;
    if (dotsFor !== fi) { dotsFor = fi; capDots.innerHTML = f.steps.map(() => '<i></i>').join(''); capDots.style.setProperty('--fc', f.color || '#ff6b4a'); }
    [...capDots.children].forEach((d, i) => { d.classList.toggle('on', i <= si); d.classList.toggle('cur', i === si); });
    if (!reducedMotion() && entered) capT.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }
  function select(i) { fi = i; si = -1; clear(); showCap(); }
  function hi(id, on) { const n = nodeEls[id]; if (!n) return; n.rect.setAttribute('stroke-opacity', on ? 1 : .55); n.g.classList.toggle('on', !!on); }
  function arrive(id, color) {
    const n = nodeEls[id]; if (!n) return;
    hi(id, true);
    if (reducedMotion()) return;
    n.ring.setAttribute('stroke', color);
    n.ring.animate([{ transform: 'scale(1)', opacity: .9 }, { transform: 'scale(1.32,1.45)', opacity: 0 }], { duration: 650, easing: 'cubic-bezier(.2,.7,.3,1)' });
    n.inner.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: .35 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.5,.5,1)' });
  }
  function animatePacket(a, b, color, done) {
    cancelPacket();
    const rm = reducedMotion();
    const g = S('g', { class: 'pkt' });
    const halo = S('circle', { r: 20, fill: color, 'fill-opacity': .16 });
    const trail = rm ? [] : [1, 2, 3, 4, 5].map(k => S('circle', { r: Math.max(2, 7.5 - k * 1.1), fill: color, 'fill-opacity': (.55 - k * .09).toFixed(2) }));
    const core = S('circle', { r: 9, fill: color, stroke: '#fff', 'stroke-width': 2 });
    const spark = S('circle', { r: 3, fill: '#fff', 'fill-opacity': .85 });
    g.append(halo, ...trail.slice().reverse(), core, spark);
    packetLayer.append(g);
    const lift = a === b ? 40 : 18;
    const pos = t => { const k = t < .5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2; return [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * lift]; };
    const put = (c, [x, y]) => { c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); };
    const dur = rm ? 1 : 850; const t0 = performance.now();
    const me = { el: g, raf: 0 }; cur = me;
    const tick = now => {
      if (destroyed || cur !== me) return;
      const t = Math.max(0, Math.min(1, (now - t0) / dur)); // rAF zamanı t0'dan önce olabilir
      const p = pos(t); put(halo, p); put(core, p); put(spark, [p[0] - 2.5, p[1] - 2.5]);
      trail.forEach((c, k) => put(c, pos(Math.max(0, t - (k + 1) * .045))));
      const s = Math.max(0, Math.min(1, t / .12, (1 - t) / .1 + .35)); core.setAttribute('r', (9 * (.4 + .6 * s)).toFixed(2)); halo.setAttribute('r', (20 * (.5 + .5 * Math.sin(Math.min(1, t) * Math.PI) )).toFixed(1));
      if (t < 1) me.raf = requestAnimationFrame(tick); else { g.remove(); cur = null; done && done(); }
    };
    tick(t0);
  }
  function next() {
    const f = flows[fi];
    if (si >= f.steps.length - 1) { si = -1; clear(); }
    si++;
    const st = f.steps[si]; showCap();
    cancelPacket();
    for (const id in nodeEls) hi(id, false);
    edgeEls.forEach(x => { x.line.setAttribute('stroke', '#2b6d73'); x.ah && x.ah.setAttribute('fill', '#3d7c82'); x.g.classList.remove('on', 'rev'); });
    const a = nodes[st.from], b = nodes[st.to] || a;
    const color = f.color || '#ff6b4a';
    follow(a, b);
    hi(st.from, true);
    const ed = edgeEls.find(x => (x.e.from === st.from && x.e.to === st.to) || (x.e.from === st.to && x.e.to === st.from));
    if (ed) {
      ed.line.setAttribute('stroke', color); ed.ah && ed.ah.setAttribute('fill', color);
      ed.g.style.setProperty('--fc', color); ed.g.classList.add('on'); ed.g.classList.toggle('rev', ed.e.from !== st.from);
    }
    if (a) animatePacket(a, b, color, () => { arrive(st.to, color); if (playing) timer = setTimeout(next, reducedMotion() ? 1600 : 900); });
    else if (playing) timer = setTimeout(next, 1400);
  }
  function play() { if (playing) return; clearTimeout(autoTimer); autoTimer = 0; enter(); setPlay(true); next(); }
  function stop() { clearTimeout(timer); clearTimeout(autoTimer); autoTimer = 0; setPlay(false); }
  setPlay(false); select(0);
  return { box, svg, play, stop, select, destroy() { roSc?.disconnect(); baseDestroy(); stop(); cancelPacket(); blurNode(); box.remove(); } };
}
