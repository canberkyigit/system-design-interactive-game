// Seviye başlığındaki küçük 3B ada: yavaşça döner, süzülür, imleci izler; kazanılan yıldızlar madalya olarak etrafında döner.
// Yalnızca görünürken çizer, sekme gizliyken durur; "Animasyonları azalt" açıksa tek kare çizer. WebGL yoksa SVG'ye düşer.
import * as St from './state.js';
import { reduced, burstAt } from './fx.js';

const PAL = { sand: 0xf4ead5, coral: 0xff6b4a, coral2: 0xffb199, teal: 0x3cc6b4, gold: 0xffd166, blue: 0x5aa9ff, violet: 0xb48cff, rock: 0x6b5b4f, dark: 0x0d3b41 };
const ACT_TOP = { 1: 0x58b38a, 2: 0xd9b26f, 3: 0x4fb0a6, 4: 0xe8d7b0 };
const actOf = id => id <= 3 ? 1 : id <= 7 ? 2 : id <= 15 ? 3 : 4;

// Haritadaki yapıların küçük kopyaları (map3d.js ile aynı dil)
function building(THREE, kind, mat) {
  const g = new THREE.Group();
  const add = (geo, color, x = 0, y = 0, z = 0, ex) => { const m = new THREE.Mesh(geo, mat(color, ex)); m.position.set(x, y, z); g.add(m); return m; };
  switch (kind) {
    case 'tower':
      [[-1.3, 1.2, PAL.blue], [0, 2.6, PAL.coral], [1.3, 1.8, PAL.teal]].forEach(([x, h, c]) => { add(new THREE.BoxGeometry(1, h, 1), c, x, h / 2, 0); for (let k = 0; k < h / .45 - 1; k++) add(new THREE.BoxGeometry(1.04, .06, 1.04), PAL.dark, x, .3 + k * .45, 0); });
      break;
    case 'abacus':
      add(new THREE.BoxGeometry(3.2, .2, .3), PAL.rock, 0, 2.6, 0); add(new THREE.BoxGeometry(.2, 2.6, .3), PAL.rock, -1.5, 1.3, 0); add(new THREE.BoxGeometry(.2, 2.6, .3), PAL.rock, 1.5, 1.3, 0);
      for (let r = 0; r < 3; r++) { add(new THREE.CylinderGeometry(.04, .04, 3, 6), PAL.sand, 0, .8 + r * .7, 0).rotation.z = Math.PI / 2; for (let b = 0; b < 4; b++) { const s = add(new THREE.SphereGeometry(.2, 8, 6), [PAL.coral, PAL.gold, PAL.teal][r], -1 + b * .35 + r * .3, .8 + r * .7, 0); s.userData.slide = { x: s.position.x, ph: r * 1.3 + b * .4 }; } }
      break;
    case 'compass': {
      add(new THREE.CylinderGeometry(1.5, 1.6, .4, 24), PAL.sand, 0, .2, 0);
      const n = add(new THREE.ConeGeometry(.3, 2.2, 4), PAL.coral, 0, 1.1, 0); n.userData.spinY = .9;
      add(new THREE.TorusGeometry(1.2, .08, 6, 32), PAL.gold, 0, .5, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(.25, .7, .25), PAL.teal, Math.cos(i * Math.PI / 2) * 1.3, .7, Math.sin(i * Math.PI / 2) * 1.3);
      break; }
    case 'gate':
      add(new THREE.BoxGeometry(.6, 3, .6), PAL.rock, -1.4, 1.5, 0); add(new THREE.BoxGeometry(.6, 3, .6), PAL.rock, 1.4, 1.5, 0); add(new THREE.BoxGeometry(3.6, .5, .8), PAL.coral, 0, 3.1, 0);
      for (let i = 0; i < 5; i++) { const t = add(new THREE.CylinderGeometry(.18, .18, .25, 10), PAL.gold, -.9 + i * .45, 3.5, 0); t.rotation.x = Math.PI / 2; t.userData.hop = i * .5; }
      break;
    case 'ring': {
      const t = add(new THREE.TorusGeometry(1.6, .14, 8, 48), PAL.violet, 0, 2, 0); t.userData.spin = .5;
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const s = new THREE.Mesh(new THREE.BoxGeometry(.35, .35, .35), mat([PAL.coral, PAL.teal, PAL.gold][i % 3])); s.position.set(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0); t.add(s); }
      add(new THREE.CylinderGeometry(.12, .12, 1.2, 6), PAL.rock, 0, .3, 0);
      break; }
    case 'vault':
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) add(new THREE.BoxGeometry(.9, .9, .9), [PAL.gold, PAL.teal, PAL.coral][(i + j) % 3], -0.9 + j * 1 + i * .5, .45 + i * .92, 0);
      break;
    case 'obelisk':
      add(new THREE.CylinderGeometry(.35, .8, 3.6, 4), PAL.sand, 0, 1.8, 0); add(new THREE.ConeGeometry(.5, .7, 4), PAL.gold, 0, 3.95, 0, { emissive: PAL.gold, emissiveIntensity: .35 });
      for (let i = 0; i < 4; i++) { const r = add(new THREE.BoxGeometry(.9 - i * .1, .08, .9 - i * .1), [PAL.coral, PAL.teal, PAL.blue, PAL.violet][i], 0, .8 + i * .7, 0); r.rotation.y = Math.PI / 4; r.userData.spinY = (i % 2 ? -1 : 1) * .6; }
      break;
    case 'chain':
      for (let i = 0; i < 3; i++) { const t = add(new THREE.TorusGeometry(.6, .16, 8, 20), i === 1 ? PAL.coral : PAL.teal, -1 + i * 1, 1.4, 0); t.rotation.y = i % 2 ? Math.PI / 2 : 0; }
      add(new THREE.CylinderGeometry(.1, .1, 1, 6), PAL.rock, -1.6, .5, 0); add(new THREE.CylinderGeometry(.1, .1, 1, 6), PAL.rock, 1.6, .5, 0);
      break;
    case 'spider': {
      add(new THREE.SphereGeometry(.8, 10, 8), 0x2d2a3a, 0, 1.1, 0); add(new THREE.SphereGeometry(.45, 10, 8), PAL.coral, 0, 1.4, .8);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const l = add(new THREE.CylinderGeometry(.06, .06, 1.8, 5), 0x2d2a3a, Math.cos(a) * 1.1, .6, Math.sin(a) * 1.1); l.rotation.z = Math.cos(a) * .9; l.rotation.x = -Math.sin(a) * .9; }
      const web = add(new THREE.TorusGeometry(2, .03, 4, 6), PAL.sand, 0, .15, 0); web.rotation.x = Math.PI / 2;
      break; }
    case 'bell': {
      const b = new THREE.Group(); b.position.y = 2.85; g.add(b); b.userData.swing = 1;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(.4, 1.3, 1.8, 12, 1, true), mat(PAL.gold, { side: THREE.DoubleSide })); cup.position.y = -.95; b.add(cup);
      const clap = new THREE.Mesh(new THREE.SphereGeometry(.3, 8, 6), mat(PAL.coral)); clap.position.y = -1.9; b.add(clap);
      b.add(new THREE.Mesh(new THREE.SphereGeometry(.42, 10, 8), mat(PAL.gold)));
      add(new THREE.CylinderGeometry(.08, .08, .9, 6), PAL.rock, 0, .45, 0);
      break; }
    case 'stack':
      for (let i = 0; i < 5; i++) { const s = add(new THREE.BoxGeometry(2.4, .35, 1.5), [PAL.sand, PAL.coral2, PAL.sand, PAL.teal, PAL.sand][i], (i % 2 - .5) * .2, .2 + i * .42, 0); s.userData.slide = { x: s.position.x, ph: i * .7, amp: .12 }; }
      break;
    case 'twin':
      add(new THREE.BoxGeometry(.9, 2.6, .9), PAL.blue, -1.3, 1.3, 0); add(new THREE.BoxGeometry(.9, 2, .9), PAL.teal, 1.3, 1, 0);
      { const a = add(new THREE.TorusGeometry(1.3, .07, 6, 24, Math.PI), PAL.coral, 0, 2.2, 0); a.userData.pulse = 0; }
      { const b = add(new THREE.TorusGeometry(1.3, .07, 6, 24, Math.PI), PAL.gold, 0, 1.6, 0); b.rotation.z = Math.PI; b.userData.pulse = Math.PI; }
      break;
    case 'tree':
      add(new THREE.CylinderGeometry(.18, .25, 1.4, 6), PAL.rock, 0, .7, 0);
      [[0, 1.7, 0, .55, PAL.coral], [-1, 2.5, 0, .4, PAL.teal], [1, 2.5, 0, .4, PAL.teal], [-1.5, 3.2, 0, .3, PAL.gold], [-.5, 3.2, 0, .3, PAL.gold], [1.3, 3.2, 0, .3, PAL.gold]].forEach(([x, y, z, r, c], i) => { const m = add(new THREE.IcosahedronGeometry(r, 0), c, x, y, z); m.userData.breathe = i * .8; });
      break;
    case 'screen': {
      add(new THREE.BoxGeometry(3, 1.9, .2), 0x1a1a24, 0, 1.9, 0);
      const s = add(new THREE.BoxGeometry(2.7, 1.6, .05), PAL.coral, 0, 1.9, .12, { emissive: PAL.coral, emissiveIntensity: .35 }); s.userData.glow = 1;
      const tri = add(new THREE.ConeGeometry(.45, .7, 3), PAL.sand, 0, 1.9, .25); tri.rotation.z = -Math.PI / 2;
      add(new THREE.BoxGeometry(.3, .9, .3), PAL.rock, 0, .45, 0);
      break; }
    case 'cloud':
      [[0, 2.2, 0, .9], [-.9, 1.9, 0, .7], [.9, 1.9, 0, .7], [-.4, 2.6, 0, .6], [.5, 2.6, .2, .55]].forEach(([x, y, z, r], i) => { const m = add(new THREE.IcosahedronGeometry(r, 1), PAL.sand, x, y, z); m.userData.breathe = i * .9; });
      add(new THREE.BoxGeometry(.25, 1.2, .25), PAL.teal, -.6, .6, 0); add(new THREE.BoxGeometry(.25, 1.2, .25), PAL.coral, .6, .6, 0);
      break;
    case 'lighthouse': {
      add(new THREE.CylinderGeometry(.5, .9, 3.4, 10), PAL.sand, 0, 1.7, 0);
      for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(.62 - i * .1, .7 - i * .1, .3, 10), PAL.coral, 0, .7 + i * 1, 0);
      const lamp = add(new THREE.CylinderGeometry(.55, .55, .6, 10), PAL.gold, 0, 3.7, 0, { emissive: PAL.gold, emissiveIntensity: .8 }); lamp.userData.glow = 1;
      add(new THREE.ConeGeometry(.65, .6, 10), PAL.coral, 0, 4.3, 0);
      const beam = new THREE.Mesh(new THREE.ConeGeometry(.9, 4.2, 16, 1, true), new THREE.MeshBasicMaterial({ color: PAL.gold, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide }));
      beam.rotation.z = Math.PI / 2; beam.position.x = 2.1; const piv = new THREE.Group(); piv.position.y = 3.7; piv.add(beam); piv.userData.spinY = .8; g.add(piv);
      break; }
  }
  return g;
}

// WebGL yoksa: statik, düz renkli SVG ada
function fallbackSVG(host) {
  host.insertAdjacentHTML('beforeend', `<svg class="lh-fallback" viewBox="0 0 120 120" aria-hidden="true">
    <path d="M60 96 26 78l8-14h52l8 14Z" fill="#6b5b4f"/><path d="M60 50 92 64 60 80 28 64Z" fill="#4fb0a6"/><path d="M28 64v6l32 16 32-16v-6L60 80Z" fill="#f4ead5"/>
    <path d="M52 40h16v28H52Z" fill="#ff6b4a"/><path d="M52 40l8-6 8 6Z" fill="#ffb199"/><path d="M40 52h8v14h-8Z" fill="#5aa9ff"/><path d="M72 48h8v18h-8Z" fill="#3cc6b4"/></svg>`);
}

export function mountHero(host, { id, kind, stars = 0 }) {
  let dead = false, renderer = null, raf = 0, visible = true, api = null;
  const cleanups = [];
  const state = { stars, wantStars: stars };

  (async () => {
    let THREE;
    try { THREE = await import('three'); } catch (e) { if (!dead) fallbackSVG(host); return; }
    if (dead) return;
    // bağlamı kendimiz açalım: WebGL yoksa three.js konsola hata basmadan SVG'ye düşeriz
    const canvas = document.createElement('canvas');
    let gl = null;
    try { gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power', premultipliedAlpha: true }); } catch (e) { gl = null; }
    if (!gl) { fallbackSVG(host); return; }
    try { renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true }); }
    catch (e) { fallbackSVG(host); return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    const cv = renderer.domElement; cv.className = 'lh-canvas'; cv.setAttribute('aria-hidden', 'true');
    host.append(cv);

    const mats = [];
    const mat = (color, ex = {}) => { const m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: .72, metalness: .05, ...ex }); mats.push(m); return m; };
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, .1, 100);
    cam.position.set(0, 8.6, 23.5); cam.lookAt(0, 1.25, 0);
    scene.add(new THREE.HemisphereLight(0xcfe9ff, 0x0a3a40, 1.05));
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.6); sun.position.set(-6, 10, 7); scene.add(sun);
    const rim = new THREE.DirectionalLight(0x3cc6b4, .55); rim.position.set(6, 3, -6); scene.add(rim);

    const root = new THREE.Group(); scene.add(root);      // eğim + zıplama
    const isl = new THREE.Group(); root.add(isl);         // dönüş
    const top = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.3, 1.2, 7), mat(ACT_TOP[actOf(id)])); isl.add(top);
    const sandRim = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.5, .4, 7), mat(PAL.sand)); sandRim.position.y = -.6; isl.add(sandRim);
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(4.4, 4.2, 7), mat(PAL.rock)); cliff.rotation.x = Math.PI; cliff.position.y = -2.9; isl.add(cliff);
    const b = building(THREE, kind, mat); b.position.y = .6; isl.add(b);
    // küçük kıyı taşları
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + .4; const r = new THREE.Mesh(new THREE.DodecahedronGeometry(.28 + (i % 2) * .12, 0), mat(i % 2 ? PAL.sand : 0x8a7766)); r.position.set(Math.cos(a) * 3.3, .75, Math.sin(a) * 3.3); isl.add(r); }

    // su halkaları (genişleyip söner)
    const ripples = [0, 1].map(k => { const m = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.55, 40), new THREE.MeshBasicMaterial({ color: PAL.teal, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.y = -.7; m.userData.k = k; root.add(m); return m; });

    // yıldız madalyaları
    const medals = new THREE.Group(); medals.position.y = 4.9; root.add(medals);
    const medalGeo = new THREE.OctahedronGeometry(.42), medalMat = mat(PAL.gold, { emissive: PAL.gold, emissiveIntensity: .55 });
    const medal = [0, 1, 2].map(s => { const m = new THREE.Mesh(medalGeo, medalMat); m.position.set(Math.cos(s * 2.094) * 3, 0, Math.sin(s * 2.094) * 3); m.scale.setScalar(s < state.stars ? 1 : .001); m.userData.born = s < state.stars ? -1e9 : null; medals.add(m); return m; });

    const resize = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); draw(performance.now()); };

    const t0 = performance.now();
    let spinT = -1e9, tx = 0, ty = 0, px = 0, py = 0;
    const ease = k => 1 - Math.pow(1 - k, 3);
    const back = k => { const c = 1.6; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
    function draw(now) {
      const still = reduced();
      const t = still ? 0 : (now - t0) / 1000;
      const intro = still ? 1 : Math.min(1, t / 1.1);
      root.scale.setScalar(.35 + .65 * back(intro));
      // tıklayınca tam tur + zıplama
      const sk = Math.min(1, (now - spinT) / 900), spin = still ? 0 : ease(sk) * Math.PI * 2;
      const hop = still || sk >= 1 ? 0 : Math.sin(sk * Math.PI) * .9;
      px += (tx - px) * .08; py += (ty - py) * .08;
      isl.rotation.y = -0.55 + (still ? 0 : t * .22 - (1 - ease(intro)) * 1.6) + spin + px * .5;
      root.rotation.x = py * .18; root.rotation.z = -px * .06;
      root.position.y = (still ? 0 : Math.sin(t * 1.1) * .18) + hop;
      b.traverse(o => {
        const u = o.userData;
        if (u.spin) o.rotation.z = t * u.spin;
        if (u.spinY) o.rotation.y = t * u.spinY + (o.userData.r0 ??= o.rotation.y);
        if (u.slide) o.position.x = u.slide.x + Math.sin(t * 1.4 + u.slide.ph) * (u.slide.amp ?? .08);
        if (u.hop != null) o.position.y = 3.5 + Math.max(0, Math.sin(t * 3 + u.hop)) * .18;
        if (u.swing) o.rotation.z = Math.sin(t * 1.8) * .22;
        if (u.pulse != null) o.scale.setScalar(1 + Math.sin(t * 2.4 + u.pulse) * .06);
        if (u.breathe != null) o.scale.setScalar(1 + Math.sin(t * 1.6 + u.breathe) * .07);
        if (u.glow) o.material.emissiveIntensity = .45 + Math.sin(t * 2.2) * .3;
      });
      ripples.forEach(r => { const k = still ? .5 : ((t * .32 + r.userData.k * .5) % 1); r.scale.setScalar(1 + k * .45); r.material.opacity = still ? .12 : (1 - k) * .28; });
      medals.rotation.y = still ? .4 : t * .7;
      medal.forEach((m, i) => {
        const on = i < state.stars;
        if (on && m.userData.born == null) m.userData.born = now;
        if (!on) { m.scale.setScalar(.001); m.userData.born = null; return; }
        const k = still ? 1 : Math.min(1, (now - m.userData.born) / 700);
        m.scale.setScalar(Math.max(.001, back(k)));
        m.rotation.y = t * 2 + i; m.position.y = still ? 0 : Math.sin(t * 2 + i * 2) * .2;
      });
      renderer.render(scene, cam);
    }
    const busy = () => !reduced() && visible && !document.hidden && !dead;
    function frame(now) { raf = 0; if (dead) return; draw(now); if (busy()) raf = requestAnimationFrame(frame); }
    const kick = () => { if (dead) return; if (busy()) { if (!raf) raf = requestAnimationFrame(frame); } else draw(performance.now()); };

    const ro = new ResizeObserver(resize); ro.observe(host); cleanups.push(() => ro.disconnect());
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; kick(); }); io.observe(host); cleanups.push(() => io.disconnect()); }
    const onVis = () => kick(); document.addEventListener('visibilitychange', onVis); cleanups.push(() => document.removeEventListener('visibilitychange', onVis));
    cleanups.push(St.onChange(() => kick()));
    // imleç paralaksı: yalnız ince işaretçili cihazlarda
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const onMove = e => { const r = host.getBoundingClientRect(); if (r.bottom < 0) return; tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 500)); ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 400)); };
      addEventListener('pointermove', onMove, { passive: true }); cleanups.push(() => removeEventListener('pointermove', onMove));
    }
    api = {
      spin() { if (reduced()) return; spinT = performance.now(); kick(); },
      setStars(n) { state.stars = n; kick(); },
    };
    if (state.wantStars !== state.stars) api.setStars(state.wantStars);
    cleanups.push(() => {
      cancelAnimationFrame(raf); raf = 0;
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      mats.forEach(m => m.dispose()); ripples.forEach(r => r.material.dispose());
      scene.traverse(o => { if (o.material && !mats.includes(o.material)) o.material.dispose?.(); });
      renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) {}
      cv.remove();
    });
    resize();
    requestAnimationFrame(() => host.classList.add('ready'));
    kick();
  })().catch(e => { console.warn('hero', e); if (!dead && !host.querySelector('.lh-fallback')) fallbackSVG(host); });

  const onClick = () => { if (api) api.spin(); if (!reduced()) burstAt(host, { n: 16, power: 5, colors: ['#ffd166', '#3cc6b4', '#ff6b4a', '#f4ead5'] }); };
  host.addEventListener('click', onClick);
  return {
    spin: () => api?.spin(),
    setStars: n => { state.wantStars = n; api?.setStars(n); },
    destroy() { dead = true; host.removeEventListener('click', onClick); cleanups.splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } }); },
  };
}
