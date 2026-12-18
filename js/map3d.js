// Three.js takımada haritası: her ada bir seviye, adalar arasında veri paketleri akan bir köprü.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { LEVELS } from './levels-meta.js';
import * as St from './state.js';
import { reducedMotion } from './ui.js';
import { burst } from './fx.js';

const PAL = { sand: 0xf4ead5, coral: 0xff6b4a, coral2: 0xffb199, teal: 0x3cc6b4, gold: 0xffd166, blue: 0x5aa9ff, violet: 0xb48cff, deep: 0x041c20, rock: 0x6b5b4f, grass: 0x3f8f6b, grey: 0x55666a };
const ACT_TOP = { 1: 0x58b38a, 2: 0xd9b26f, 3: 0x4fb0a6, 4: 0xe8d7b0 };

function actOf(id) { return id <= 3 ? 1 : id <= 7 ? 2 : id <= 15 ? 3 : 4; }
export function islandPos(i) { // i: 0..15
  return new THREE.Vector3(Math.sin(i * 0.82) * 15, 0, 40 - i * 10.5);
}

function mat(color, extra = {}) { return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: .75, metalness: .05, ...extra }); }

// Seviyeye özgü küçük low-poly yapılar
function building(kind) {
  const g = new THREE.Group();
  const add = (geo, color, x = 0, y = 0, z = 0, ex) => { const m = new THREE.Mesh(geo, mat(color, ex)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  switch (kind) {
    case 'tower': // büyüyen sunucu kuleleri
      [[-1.3, 1.2, PAL.blue], [0, 2.6, PAL.coral], [1.3, 1.8, PAL.teal]].forEach(([x, h, c]) => { add(new THREE.BoxGeometry(1, h, 1), c, x, h / 2, 0); for (let k = 0; k < h / .45 - 1; k++) add(new THREE.BoxGeometry(1.04, .06, 1.04), 0x0d3b41, x, .3 + k * .45, 0); });
      break;
    case 'abacus':
      add(new THREE.BoxGeometry(3.2, .2, .3), PAL.rock, 0, 2.6, 0); add(new THREE.BoxGeometry(.2, 2.6, .3), PAL.rock, -1.5, 1.3, 0); add(new THREE.BoxGeometry(.2, 2.6, .3), PAL.rock, 1.5, 1.3, 0);
      for (let r = 0; r < 3; r++) { add(new THREE.CylinderGeometry(.04, .04, 3, 6), PAL.sand, 0, .8 + r * .7, 0).rotation.z = Math.PI / 2; for (let b = 0; b < 4; b++) add(new THREE.SphereGeometry(.2, 8, 6), [PAL.coral, PAL.gold, PAL.teal][r], -1 + b * .35 + r * .3, .8 + r * .7, 0); }
      break;
    case 'compass':
      add(new THREE.CylinderGeometry(1.5, 1.6, .4, 24), PAL.sand, 0, .2, 0); add(new THREE.ConeGeometry(.3, 2.2, 4), PAL.coral, 0, 1.1, 0); add(new THREE.TorusGeometry(1.2, .08, 6, 32), PAL.gold, 0, .5, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(.25, .7, .25), PAL.teal, Math.cos(i * Math.PI / 2) * 1.3, .7, Math.sin(i * Math.PI / 2) * 1.3);
      break;
    case 'gate':
      add(new THREE.BoxGeometry(.6, 3, .6), PAL.rock, -1.4, 1.5, 0); add(new THREE.BoxGeometry(.6, 3, .6), PAL.rock, 1.4, 1.5, 0); add(new THREE.BoxGeometry(3.6, .5, .8), PAL.coral, 0, 3.1, 0);
      for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(.18, .18, .25, 10), PAL.gold, -.9 + i * .45, 3.5, 0).rotation.x = Math.PI / 2;
      break;
    case 'ring': {
      const t = add(new THREE.TorusGeometry(1.6, .14, 8, 48), PAL.violet, 0, 2, 0); t.userData.spin = .4;
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const s = add(new THREE.BoxGeometry(.35, .35, .35), [PAL.coral, PAL.teal, PAL.gold][i % 3], Math.cos(a) * 1.6, 2 + Math.sin(a) * 1.6, 0); t.add(s); s.position.set(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0); }
      add(new THREE.CylinderGeometry(.12, .12, 1.2, 6), PAL.rock, 0, .3, 0);
      break; }
    case 'vault':
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) add(new THREE.BoxGeometry(.9, .9, .9), [PAL.gold, PAL.teal, PAL.coral][(i + j) % 3], -0.9 + j * 1 + i * .5, .45 + i * .92, 0);
      break;
    case 'obelisk':
      add(new THREE.CylinderGeometry(.35, .8, 3.6, 4), PAL.sand, 0, 1.8, 0); add(new THREE.ConeGeometry(.5, .7, 4), PAL.gold, 0, 3.95, 0);
      for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(.9 - i * .1, .08, .9 - i * .1), [PAL.coral, PAL.teal, PAL.blue, PAL.violet][i], 0, .8 + i * .7, 0).rotation.y = Math.PI / 4;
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
    case 'bell':
      add(new THREE.CylinderGeometry(.4, 1.3, 1.8, 12, 1, true), PAL.gold, 0, 1.9, 0, { side: THREE.DoubleSide }); add(new THREE.SphereGeometry(.3, 8, 6), PAL.coral, 0, .95, 0); add(new THREE.SphereGeometry(.42, 10, 8), PAL.gold, 0, 2.85, 0);
      add(new THREE.CylinderGeometry(.08, .08, .9, 6), PAL.rock, 0, .45, 0);
      break;
    case 'stack':
      for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(2.4, .35, 1.5), [PAL.sand, PAL.coral2, PAL.sand, PAL.teal, PAL.sand][i], (i % 2 - .5) * .2, .2 + i * .42, 0);
      break;
    case 'twin':
      add(new THREE.BoxGeometry(.9, 2.6, .9), PAL.blue, -1.3, 1.3, 0); add(new THREE.BoxGeometry(.9, 2, .9), PAL.teal, 1.3, 1, 0);
      { const a = add(new THREE.TorusGeometry(1.3, .07, 6, 24, Math.PI), PAL.coral, 0, 2.2, 0); a.userData.pulse = 1; }
      { const b = add(new THREE.TorusGeometry(1.3, .07, 6, 24, Math.PI), PAL.gold, 0, 1.6, 0); b.rotation.z = Math.PI; }
      break;
    case 'tree':
      add(new THREE.CylinderGeometry(.18, .25, 1.4, 6), PAL.rock, 0, .7, 0);
      [[0, 1.7, 0, .55, PAL.coral], [-1, 2.5, 0, .4, PAL.teal], [1, 2.5, 0, .4, PAL.teal], [-1.5, 3.2, 0, .3, PAL.gold], [-.5, 3.2, 0, .3, PAL.gold], [1.3, 3.2, 0, .3, PAL.gold]].forEach(([x, y, z, r, c]) => add(new THREE.IcosahedronGeometry(r, 0), c, x, y, z));
      break;
    case 'screen':
      add(new THREE.BoxGeometry(3, 1.9, .2), 0x1a1a24, 0, 1.9, 0); add(new THREE.BoxGeometry(2.7, 1.6, .05), PAL.coral, 0, 1.9, .12, { emissive: PAL.coral, emissiveIntensity: .35 });
      { const tri = add(new THREE.ConeGeometry(.45, .7, 3), PAL.sand, 0, 1.9, .25); tri.rotation.z = -Math.PI / 2; }
      add(new THREE.BoxGeometry(.3, .9, .3), PAL.rock, 0, .45, 0);
      break;
    case 'cloud':
      [[0, 2.2, 0, .9], [-.9, 1.9, 0, .7], [.9, 1.9, 0, .7], [-.4, 2.6, 0, .6], [.5, 2.6, .2, .55]].forEach(([x, y, z, r]) => add(new THREE.IcosahedronGeometry(r, 1), PAL.sand, x, y, z));
      add(new THREE.BoxGeometry(.25, 1.2, .25), PAL.teal, -.6, .6, 0); add(new THREE.BoxGeometry(.25, 1.2, .25), PAL.coral, .6, .6, 0);
      break;
    case 'lighthouse':
      add(new THREE.CylinderGeometry(.5, .9, 3.4, 10), PAL.sand, 0, 1.7, 0);
      for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(.62 - i * .1, .7 - i * .1, .3, 10), PAL.coral, 0, .7 + i * 1, 0);
      add(new THREE.CylinderGeometry(.55, .55, .6, 10), PAL.gold, 0, 3.7, 0, { emissive: PAL.gold, emissiveIntensity: .8 }); add(new THREE.ConeGeometry(.65, .6, 10), PAL.coral, 0, 4.3, 0);
      break;
  }
  return g;
}

// Ada numarası rozeti: duruma göre (geçildi / sıradaki / açık / kilitli) yeniden çizilir.
const BADGE = { done: ['#0b3f3a', '#3cc6b4', '#f4ead5'], cur: ['#3a2a06', '#ffd166', '#fff3d1'], open: ['#041c20', '#ffb199', '#f4ead5'], locked: ['#0c2326', '#55666a', '#8fa3a3'] };
function numberSprite(n) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(1.6, 1.6, 1); s.renderOrder = 5;
  let last = '';
  s.userData.draw = (state, force) => {
    if (state === last && !force) return; last = state;
    const [bg, ring, fg] = BADGE[state];
    x.clearRect(0, 0, 128, 128);
    x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.fill();
    x.lineWidth = 9; x.strokeStyle = ring; x.stroke();
    x.fillStyle = fg; x.font = '700 58px Rubik, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 64, 68);
    if (state === 'done') { // küçük onay işareti
      x.fillStyle = '#3cc6b4'; x.beginPath(); x.arc(104, 24, 20, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#041c20'; x.lineWidth = 6; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(95, 24); x.lineTo(102, 31); x.lineTo(114, 17); x.stroke();
    }
    tex.needsUpdate = true;
  };
  return s;
}

const easeIO = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

export function createMap(container, { onSelect, onHover }) {
  let renderer;
  const fail = () => { // WebGL yoksa: haritanın yerine sakin bir not (aşağıdaki liste her zaman çalışır)
    container.innerHTML = '<div class="map-fallback"><svg viewBox="0 0 64 40" aria-hidden="true"><path d="M4 30c6-3 10-3 16 0s10 3 16 0 10-3 16 0 8 3 8 3" fill="none" stroke="#3cc6b4" stroke-width="2.5" stroke-linecap="round"/><path d="M18 26l6-12 6 12Z" fill="#ffb199"/><path d="M34 26l7-16 7 16Z" fill="#ff6b4a"/></svg><p>3B harita bu cihazda açılamadı. Aşağıdaki listeden devam edebilirsin.</p></div>';
    return null;
  };
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' });
    if (!context) return fail();
    renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
  } catch (e) { return fail(); }
  const small = Math.min(innerWidth, innerHeight) < 700;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x062a2f, 45, 125);
  const cam = new THREE.PerspectiveCamera(45, 1, .1, 400);
  cam.position.set(18, 26, 62);
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = .07; controls.maxPolarAngle = 1.32; controls.minDistance = 12; controls.maxDistance = 90; controls.target.set(0, 0, 30);
  controls.enablePan = true; controls.screenSpacePanning = false;

  scene.add(new THREE.HemisphereLight(0xcfe9ff, 0x0a3a40, .9));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.5); sun.position.set(-30, 50, 20); sun.castShadow = true;
  const sm = small ? 1024 : 2048;
  sun.shadow.mapSize.set(sm, sm); Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -110, far: 200 });
  scene.add(sun);
  // sıcak bir dolgu ışığı: adaların gölge tarafı ölü görünmesin
  const rim = new THREE.DirectionalLight(0xff9a7a, .35); rim.position.set(40, 12, -30); scene.add(rim);

  const pr = () => renderer.getPixelRatio();
  const time = { value: 0 };

  // ---------- Okyanus: dalgalar, ada çevresinde sığlık + köpük halkaları, seçili ada halkası, üzerine gelinen adanın parıltısı ----------
  const oceanU = {
    uTime: time,
    uSel: { value: new THREE.Vector2(0, 9999) }, uSelK: { value: 0 },
    uHov: { value: new THREE.Vector2(0, 9999) }, uHovK: { value: 0 },
  };
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(400, 400, small ? 110 : 160, small ? 110 : 160), new THREE.ShaderMaterial({
    uniforms: oceanU, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime; varying float vH; varying vec2 vUv; varying vec3 vW;
      void main(){ vUv=uv; vec3 p=position; float h=sin(p.x*.18+uTime*.8)*.35+cos(p.y*.21+uTime*.6)*.35+sin((p.x+p.y)*.07+uTime*.4)*.5; p.z+=h; vH=h;
        vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime; uniform vec2 uSel; uniform float uSelK; uniform vec2 uHov; uniform float uHovK;
      varying float vH; varying vec2 vUv; varying vec3 vW;
      void main(){
        vec3 a=vec3(.02,.16,.18); vec3 b=vec3(.07,.33,.35); vec3 c=mix(a,b,smoothstep(-.8,1.,vH));
        float grid=step(.985,fract(vUv.x*120.))+step(.985,fract(vUv.y*120.)); c+=grid*.02;
        // adalar z ekseninde 10.5 aralıklı: yalnızca en yakın üç adaya bak (islandPos ile aynı formül)
        float dmin=1e4; float foam=0.; float c0=clamp(floor((40.-vW.z)/10.5+.5),0.,15.);
        for(int k=-1;k<=1;k++){
          float fi=c0+float(k); if(fi<0.||fi>15.) continue;
          float d=distance(vW.xz,vec2(sin(fi*.82)*15.,40.-fi*10.5)); dmin=min(dmin,d);
          if(d>8.4) continue;
          foam+=smoothstep(.55,0.,abs(d-4.35-.18*sin(uTime*1.6+fi)))*.55;
          float e=fract(uTime*.22+fi*.37);
          foam+=smoothstep(.35,0.,abs(d-(4.6+e*3.6)))*(1.-e)*.32;
        }
        float shallow=exp(-max(dmin-4.,0.)*.22);
        c=mix(c,vec3(.13,.48,.47),shallow*.55);
        c+=vec3(.95,.92,.84)*min(foam,1.)*.55;
        c+=vec3(.9,.95,.9)*pow(smoothstep(.55,1.25,vH),2.)*.10;
        // üzerine gelinen ada: yumuşak turkuaz parıltı
        float dh=distance(vW.xz,uHov);
        if(uHovK>.002&&dh<10.) c+=vec3(.24,.78,.71)*exp(-pow(max(dh-4.,0.)*.45,2.))*uHovK*.32;
        // seçili ada: dönen kesikli halka + dışa yayılan dalga
        vec2 q=vW.xz-uSel; float ds=length(q);
        if(uSelK>.002&&ds<11.){
          float dash=step(.45,fract(atan(q.y,q.x)/6.2832*28.+uTime*.12));
          float r1=smoothstep(.22,0.,abs(ds-6.3))*dash;
          float r0=smoothstep(.16,0.,abs(ds-5.6));
          float e2=fract(uTime*.5); float r2=smoothstep(.35,0.,abs(ds-(5.4+e2*5.)))*(1.-e2);
          c+=(vec3(1.,.42,.29)*r1+vec3(1.,.82,.4)*(r0*.7+r2*.8))*uSelK;
        }
        float dv=distance(vUv,vec2(.5));
        gl_FragColor=vec4(c,1.-smoothstep(.35,.5,dv));
      }`,
  }));
  ocean.rotation.x = -Math.PI / 2; ocean.position.y = -1.6; ocean.position.z = -40; ocean.renderOrder = -1;
  scene.add(ocean);

  // ---------- Yıldızlar: tek Points, gölgelendiricide göz kırpar ----------
  {
    const g = new THREE.BufferGeometry(); const sp = [], ph = [];
    for (let i = 0; i < 700; i++) { const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 60, y = 20 + Math.random() * 80; sp.push(Math.cos(a) * r, y, Math.sin(a) * r - 40); ph.push(Math.random()); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(ph, 1));
    scene.add(new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uTime: time, uPR: { get value() { return pr(); } } }, transparent: true, depthWrite: false,
      vertexShader: `attribute float aSeed; uniform float uTime; uniform float uPR; varying float vA;
        void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=(1.2+aSeed*1.6)*uPR; vA=.35+.45*(.5+.5*sin(uTime*(.8+aSeed*1.7)+aSeed*40.)); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(.96,.92,.84,vA*smoothstep(.5,.1,d)); }`,
    })));
  }

  // ---------- Ateşböcekleri: adaların üstünde süzülen ışıklar (tek Points, hareket gölgelendiricide) ----------
  const glowVS = `attribute float aSeed; attribute vec3 aColor; uniform float uTime; uniform float uPR; varying vec3 vC; varying float vA;`;
  const glowFS = `varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d); gl_FragColor=vec4(vC,a*a*vA); }`;
  {
    const g = new THREE.BufferGeometry(); const P = [], S = [], Cc = [];
    const cols = [new THREE.Color(PAL.gold), new THREE.Color(PAL.teal), new THREE.Color(PAL.coral2), new THREE.Color(0xfff1d6)];
    const per = small ? 4 : 6;
    LEVELS.forEach((_, i) => { const p = islandPos(i); for (let k = 0; k < per; k++) { const a = Math.random() * 6.283, r = 3 + Math.random() * 4.5; P.push(p.x + Math.cos(a) * r, 1.2 + Math.random() * 4.5, p.z + Math.sin(a) * r); S.push(Math.random()); const c = cols[(i + k) % 4]; Cc.push(c.r, c.g, c.b); } });
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 1)); g.setAttribute('aColor', new THREE.Float32BufferAttribute(Cc, 3));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uTime: time, uPR: { get value() { return pr(); } } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: glowVS + `void main(){ vec3 p=position; float t=uTime*.45+aSeed*6.283;
          p.x+=sin(t*1.3)*1.1; p.y+=sin(t*.9+aSeed*3.)*.7; p.z+=cos(t*1.1)*1.1;
          vec4 mv=modelViewMatrix*vec4(p,1.); gl_PointSize=(4.+3.*fract(aSeed*7.))*uPR*(26./max(-mv.z,1.));
          vA=.35+.65*pow(.5+.5*sin(uTime*1.7+aSeed*31.),2.); vC=aColor; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: glowFS,
    }));
    pts.frustumCulled = false; scene.add(pts);
  }
  // Sıradaki adanın ışık sütununda yükselen kıvılcımlar
  const beamU = { uTime: time, uPR: { get value() { return pr(); } }, uPos: { value: new THREE.Vector3(0, -99, 0) } };
  {
    const g = new THREE.BufferGeometry(); const P = [], S = [], Cc = [];
    for (let k = 0; k < 28; k++) { P.push(0, 0, 0); S.push(Math.random()); const c = new THREE.Color(k % 3 ? PAL.gold : 0xfff1d6); Cc.push(c.r, c.g, c.b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 1)); g.setAttribute('aColor', new THREE.Float32BufferAttribute(Cc, 3));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: glowVS + `uniform vec3 uPos; void main(){ float h=mod(aSeed*16.+uTime*1.5,16.); float a=aSeed*40.+uTime*.6; float r=1.4-h*.06;
          vec3 p=uPos+vec3(cos(a)*r,h+.8,sin(a)*r); vec4 mv=modelViewMatrix*vec4(p,1.);
          gl_PointSize=(3.+2.*fract(aSeed*5.))*uPR*(26./max(-mv.z,1.)); vA=smoothstep(0.,1.5,h)*(1.-h/16.); vC=aColor; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: glowFS,
    }));
    pts.frustumCulled = false; scene.add(pts);
  }

  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();

  // ---------- Adalar ----------
  const islands = []; const pickables = [];
  // dalgalanan bayrak (geçilen adalar): tek geometri, tüm bayraklar paylaşır
  const flagGeo = new THREE.PlaneGeometry(1.3, .8, 6, 1).translate(.65, 0, 0);
  const flagBase = flagGeo.attributes.position.array.slice();
  const flagMats = { gold: mat(PAL.gold, { side: THREE.DoubleSide, emissive: PAL.gold, emissiveIntensity: .25 }), coral: mat(PAL.coral, { side: THREE.DoubleSide, emissive: PAL.coral, emissiveIntensity: .2 }) };
  LEVELS.forEach((L, i) => {
    const g = new THREE.Group(); const p = islandPos(i); g.position.copy(p);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.3, 1.2, 7), mat(ACT_TOP[actOf(L.id)], { emissive: 0xffffff, emissiveIntensity: 0 }));
    top.receiveShadow = true; top.castShadow = true; g.add(top);
    const sandRim = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.5, .4, 7), mat(PAL.sand)); sandRim.position.y = -.6; sandRim.receiveShadow = true; g.add(sandRim);
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(4.4, 5, 7), mat(PAL.rock)); cliff.rotation.x = Math.PI; cliff.position.y = -3.3; g.add(cliff);
    const b = building(L.b); b.position.y = .6; b.rotation.y = -0.5 + i * .3; g.add(b);
    const spin = []; b.traverse(o => { if (o.userData.spin) spin.push(o); });
    const num = numberSprite(L.id); num.position.set(0, 6.4, 0); g.add(num);
    // kilit
    const lock = new THREE.Group();
    lock.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, .5), mat(PAL.grey)));
    const sh = new THREE.Mesh(new THREE.TorusGeometry(.4, .1, 6, 16, Math.PI), mat(PAL.grey)); sh.position.y = .5; lock.add(sh);
    lock.position.y = 4.8; g.add(lock);
    // işaret ışığı
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.6, 22, 16, 1, true), new THREE.MeshBasicMaterial({ color: PAL.gold, transparent: true, opacity: .14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 11; g.add(beam);
    // bayrak
    const flag = new THREE.Group(); flag.position.set(2.7, .6, -1.4);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, 2.6, 6), mat(PAL.sand)); pole.position.y = 1.3; pole.castShadow = true; flag.add(pole);
    const cloth = new THREE.Mesh(flagGeo, flagMats.coral); cloth.position.y = 2.2; cloth.castShadow = true; flag.add(cloth);
    flag.rotation.y = -.6 + i * .2; g.add(flag);
    // yıldız madalyaları
    const starsG = new THREE.Group(); starsG.position.y = 5.2; g.add(starsG);
    for (let s = 0; s < 3; s++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.32), mat(PAL.gold, { emissive: PAL.gold, emissiveIntensity: .5 })); m.position.set(Math.cos(s * 2.09) * 2.4, 0, Math.sin(s * 2.09) * 2.4); starsG.add(m); }
    // tıklanabilir hacim
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 9, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 2; hit.userData.id = L.id; g.add(hit); pickables.push(hit);
    scene.add(g);
    islands.push({ L, g, top, b, spin, num, lock, beam, flag, cloth, starsG, base: p.clone(), phase: i * .7, hk: 0, sk: 0, pop: 0, state: 'open' });
  });

  // ---------- Köprü yolu + izli veri paketleri ----------
  const pts = []; LEVELS.forEach((_, i) => { const a = islandPos(i), c = islandPos(i + 1); pts.push(a.clone().setY(.2)); if (i < LEVELS.length - 1) pts.push(a.clone().lerp(c, .5).setY(1.6)); });
  const curve = new THREE.CatmullRomCurve3(pts);
  const pathDim = new THREE.Mesh(new THREE.TubeGeometry(curve, 400, .14, 6), new THREE.MeshBasicMaterial({ color: 0x2b6d73 }));
  scene.add(pathDim);
  let pathLit = null, pathGlow = null;
  const glowMat = new THREE.MeshBasicMaterial({ color: PAL.coral, transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false });
  const NP = 14, TR = 4;
  const packets = new THREE.InstancedMesh(new THREE.SphereGeometry(.28, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), NP * TR);
  { const cA = new THREE.Color(PAL.coral), cB = new THREE.Color(PAL.gold), cT = new THREE.Color(PAL.coral2);
    for (let k = 0; k < NP; k++) for (let j = 0; j < TR; j++) packets.setColorAt(k * TR + j, j === 0 ? (k % 3 ? cA : cB) : (k % 3 ? cT : cB).clone().multiplyScalar(1 - j * .18)); }
  packets.frustumCulled = false; scene.add(packets);
  let litFrac = 0;

  let curId = 0;
  function refresh() {
    let lastOpen = 1;
    islands.forEach(I => { if (St.unlocked(I.L.id)) lastOpen = Math.max(lastOpen, I.L.id); });
    curId = St.passed(lastOpen) ? 0 : lastOpen;
    islands.forEach(I => {
      const id = I.L.id, open = St.unlocked(id), st = St.stars(id), done = St.passed(id);
      I.lock.visible = !open;
      I.b.visible = true;
      I.baseColor = open ? ACT_TOP[actOf(id)] : PAL.grey;
      I.top.material.color.setHex(I.baseColor); I.top.material.emissive.setHex(I.baseColor);
      I.b.traverse(o => { if (o.isMesh) { o.material.transparent = !open; o.material.opacity = open ? 1 : .35; } });
      I.beam.visible = open && !done;
      I.beamBase = id === curId ? .17 : .06;
      I.flag.visible = done;
      I.cloth.material = st >= 3 ? flagMats.gold : flagMats.coral;
      I.starsG.children.forEach((m, k) => m.visible = k < st);
      I.state = done ? 'done' : id === curId ? 'cur' : open ? 'open' : 'locked';
      I.num.userData.draw(I.state);
    });
    const passedCount = LEVELS.filter(L => St.passed(L.id)).length;
    litFrac = Math.min(1, passedCount / (LEVELS.length - 1));
    [pathLit, pathGlow].forEach(m => { if (m) { scene.remove(m); m.geometry.dispose(); if (m.material !== glowMat) m.material.dispose(); } });
    pathLit = pathGlow = null;
    if (litFrac > 0) {
      const sub = []; const n = 200; for (let k = 0; k <= n; k++) sub.push(curve.getPointAt(k / n * litFrac));
      const c2 = new THREE.CatmullRomCurve3(sub);
      pathLit = new THREE.Mesh(new THREE.TubeGeometry(c2, 300, .22, 8), new THREE.MeshBasicMaterial({ color: PAL.coral }));
      pathGlow = new THREE.Mesh(new THREE.TubeGeometry(c2, 200, .55, 8), glowMat);
      scene.add(pathLit, pathGlow);
    }
    packets.visible = litFrac > 0;
    if (curId) { const p = islandPos(curId - 1); beamU.uPos.value.set(p.x, 0, p.z); } else beamU.uPos.value.set(0, -99, 0);
    invalidate();
    return lastOpen;
  }

  // ---------- Seçim / üzerine gelme ----------
  let selId = 0, hoverId = null;
  function select(id) {
    if (!id || id === selId) return;
    selId = id;
    const I = islands[id - 1]; I.pop = 1;
    const p = islandPos(id - 1); oceanU.uSel.value.set(p.x, p.z); oceanU.uSelK.value = still ? 1 : 0;
    invalidate();
  }

  // ---------- Kamera uçuşu ----------
  let fly = null, intro = false;
  function camFor(id) {
    const p = islandPos(id - 1);
    const narrow = container.clientWidth < 560;
    return { t: new THREE.Vector3(p.x, 1, p.z - (narrow ? 1.5 : 0)), c: new THREE.Vector3(p.x + (narrow ? 9 : 10), narrow ? 20 : 14, p.z + (narrow ? 31 : 22)) };
  }
  function flyTo(toT, toC, dur, lift) {
    fly = { t0: performance.now(), dur, fromT: controls.target.clone(), toT, fromC: cam.position.clone(), toC, lift };
  }
  function focus(id, instant) {
    const { t, c } = camFor(id);
    intro = false;
    if (instant || still) { fly = null; controls.target.copy(t); cam.position.copy(c); controls.update(); invalidate(); return; }
    const dist = cam.position.distanceTo(c);
    flyTo(t, c, Math.min(1600, 900 + dist * 12), Math.min(7, dist * .12));
  }

  const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
  let down = null, lastPX = 0, lastPY = 0;
  const pick = e => {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, cam); const h = ray.intersectObjects(pickables, false)[0];
    return h ? h.object.userData.id : null;
  };
  const anchor = id => { const I = islands[id - 1]; const v = I.g.position.clone(); v.y += 7.6; v.project(cam); const r = renderer.domElement; return [(v.x + 1) / 2 * r.clientWidth, (1 - v.y) / 2 * r.clientHeight]; };
  const cv = renderer.domElement;
  const onDown = e => { down = [e.clientX, e.clientY]; };
  const onUp = e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const id = pick(e);
    if (id) { focus(id); select(id); onSelect && onSelect(id); if (!still) burst(e.clientX, e.clientY, { n: 16, power: 5, colors: ['#ffd166', '#f4ead5', '#3cc6b4'] }); }
  };
  const setHover = id => {
    if (id === hoverId) return;
    hoverId = id; cv.style.cursor = id ? 'pointer' : 'grab';
    if (id) { const p = islandPos(id - 1); oceanU.uHov.value.set(p.x, p.z); }
    if (!id) onHover && onHover(null);
    invalidate();
  };
  const onMove = e => {
    if (e.pointerType !== 'mouse') return;
    lastPX = e.clientX; lastPY = e.clientY;
    setHover(pick(e));
    if (hoverId) { const [x, y] = anchor(hoverId); onHover && onHover(hoverId, x, y); }
  };
  const onLeave = () => setHover(null);
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerleave', onLeave);
  // Kullanıcı kamerayı tutunca uçuş biter: kontrol onda.
  controls.addEventListener('start', () => { fly = null; intro = false; });
  // Azaltılmış hareket: sürekli döngü yok; yalnız kamera/üzerine gelme/seçim değişince bir kare çizilir.
  controls.addEventListener('change', () => invalidate());

  function resize() { const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); invalidate(); }
  const ro = new ResizeObserver(resize); ro.observe(container);

  // ---------- Döngü: yalnızca harita görünürken ve sekme açıkken çalışır ----------
  let running = false, inView = true, raf = 0, last = 0, still = reducedMotion(), stillCheck = 0, dirty = true;
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { inView = es[es.length - 1].isIntersecting; invalidate(); }) : null;
  io?.observe(container);
  const onVis = () => invalidate();
  document.addEventListener('visibilitychange', onVis);
  const active = () => running && inView && !document.hidden;
  // Azaltılmış hareket açıkken döngü yalnız "kirli" karede çalışır; tercih değişince hemen uyum sağlar.
  function syncStill() { const s = reducedMotion(); if (s !== still) { still = s; controls.enableDamping = !s; if (s) { fly = null; intro = false; } invalidate(); } }
  St.onChange(syncStill); matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', syncStill);
  controls.enableDamping = !still;
  resize();
  function invalidate() { dirty = true; kick(); }
  function kick() { if (active() && !raf && (!still || dirty || fly)) { last = performance.now(); raf = requestAnimationFrame(loop); } else if (!active() && raf) { cancelAnimationFrame(raf); raf = 0; } }

  const lerpK = (dt, speed) => 1 - Math.exp(-dt * speed);
  function loop(now) {
    raf = 0;
    if (!active()) return;
    if (now - stillCheck > 500) { stillCheck = now; syncStill(); }
    if (!still) raf = requestAnimationFrame(loop);
    dirty = false;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!still) time.value += dt;
    const t = time.value;
    const kh = still ? 1 : lerpK(dt, 10), ks = still ? 1 : lerpK(dt, 5);
    islands.forEach((I, i) => {
      const hov = I.L.id === hoverId ? 1 : 0, sel = I.L.id === selId ? 1 : 0;
      I.hk += (hov - I.hk) * kh; I.sk += (sel - I.sk) * ks;
      if (I.pop > 0) I.pop = still ? 0 : Math.max(0, I.pop - dt * 2.2);
      const bob = still ? 0 : Math.sin(t * .8 + I.phase) * .25;
      I.g.position.y = bob + I.hk * .7 + I.sk * .35;
      const sq = Math.sin(I.pop * Math.PI) * .07;
      I.g.scale.set(1 + I.hk * .035 + sq, 1 + I.hk * .035 - sq * .6, 1 + I.hk * .035 + sq);
      I.top.material.emissiveIntensity = I.hk * .22 + I.sk * .08;
      I.starsG.rotation.y = t * .6;
      for (const o of I.spin) o.rotation.z = t * o.userData.spin;
      if (I.beam.visible) I.beam.material.opacity = I.beamBase + Math.sin(t * 2 + I.phase) * .04 + I.hk * .05;
      const ns = (I.state === 'cur' ? 1.85 + Math.sin(t * 2.6) * .12 : 1.6) + I.sk * .25 + I.hk * .2;
      I.num.scale.set(ns, ns, 1);
      if (I.lock.visible) { I.lock.rotation.y = Math.sin(t * .9 + I.phase) * .45; I.lock.position.y = 4.8 + Math.sin(t * 1.4 + I.phase) * .12; }
    });
    // bayrak dalgası (paylaşılan geometri)
    const fp = flagGeo.attributes.position;
    for (let v = 0; v < fp.count; v++) { const x = flagBase[v * 3]; fp.array[v * 3 + 2] = Math.sin(x * 4 - t * 5) * .14 * x; }
    fp.needsUpdate = true;
    oceanU.uHovK.value += ((hoverId ? 1 : 0) - oceanU.uHovK.value) * kh;
    oceanU.uSelK.value += ((selId ? 1 : 0) - oceanU.uSelK.value) * ks;
    if (litFrac > 0) {
      for (let k = 0; k < NP; k++) for (let j = 0; j < TR; j++) {
        const u = (((t * .03 + k / NP - j * .0035) % 1) + 1) % 1 * litFrac;
        curve.getPointAt(u, tmpP); tmpP.y += .25;
        const s = 1 - j * .2; tmpS.set(s, s, s);
        packets.setMatrixAt(k * TR + j, tmpM.compose(tmpP, tmpQ.identity(), tmpS));
      }
      packets.instanceMatrix.needsUpdate = true;
    }
    // açılış uçuşu ilk (gölgelendirici derleyen, yavaş) kareden sonra başlar; yoksa iniş atlanmış görünür
    if (fly && !fly.t0 && ++fly.wait > 1) fly.t0 = now;
    if (fly && fly.t0) {
      const k = Math.min(1, (now - fly.t0) / fly.dur); const e = easeIO(k);
      controls.target.lerpVectors(fly.fromT, fly.toT, e); cam.position.lerpVectors(fly.fromC, fly.toC, e);
      cam.position.y += Math.sin(Math.PI * e) * (fly.lift || 0);
      if (k >= 1) { fly = null; intro = false; }
    }
    controls.update();
    if (hoverId) { const [x, y] = anchor(hoverId); onHover && onHover(hoverId, x, y); }
    renderer.render(scene, cam);
    if (still && !raf && (dirty || fly)) raf = requestAnimationFrame(loop);
  }
  function start() { if (!running) { running = true; dirty = true; kick(); } }
  function stop() {
    running = false; kick();
    // yarıda kalan uçuş (ör. açılış inişi) kamerayı havada bırakmasın: hedefe atla
    if (fly) { controls.target.copy(fly.toT); cam.position.copy(fly.toC); controls.update(); }
    fly = null; intro = false; setHover(null);
  }
  function project(id) { const p = islandPos(id - 1).clone().setY(6); p.project(cam); const r = renderer.domElement; return [(p.x + 1) / 2 * r.clientWidth, (1 - p.y) / 2 * r.clientHeight]; }

  const lastOpen = refresh();
  // Rubik yüklenince rozet numaralarını yeni yazı tipiyle yeniden çiz (ilk çizim yedek yazı tipine düşmüş olabilir).
  document.fonts?.ready?.then(() => { islands.forEach(I => I.num.userData.draw(I.state, true)); invalidate(); });
  focus(lastOpen, true);
  select(lastOpen);
  // ---------- Açılış: takımadanın üstünden sıradaki adaya sinematik iniş (her girdi atlatır) ----------
  if (!still) {
    const end = camFor(lastOpen);
    const from = { t: new THREE.Vector3(end.t.x * .5, 0, end.t.z - 20), c: new THREE.Vector3(end.c.x - 30, 58, end.c.z + 34) };
    controls.target.copy(from.t); cam.position.copy(from.c); controls.update();
    flyTo(end.t, end.c, 2800, 0); fly.t0 = 0; fly.wait = 0; intro = true;
    const skip = () => { if (intro && fly) { flyTo(fly.toT, fly.toC, 450, 0); } intro = false; off(); };
    const off = () => { removeEventListener('keydown', skip, true); removeEventListener('wheel', skip, true); removeEventListener('pointerdown', skipOut, true); };
    const skipOut = e => { if (e.target !== cv) skip(); else off(); };
    addEventListener('keydown', skip, true); addEventListener('wheel', skip, { capture: true, passive: true }); addEventListener('pointerdown', skipOut, true);
    setTimeout(off, 3200);
  }
  return { refresh, focus, start, stop, project, select };
}
