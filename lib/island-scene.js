/* ============================================================
   價值島 — 3D 島嶼場景 v2（Three.js，全部程式生成）
   Next.js 版：由 components/IslandHero.tsx 動態載入，呼叫 initIsland()；由 scripts/migrate/sync-static.py 從舊版產生
   天空＝政策氣候、外海＝國際海象、岸邊＝市場潮位、島上＝個別條件
   季節同時決定光線：復甦清晨、擴張正午、盤整黃昏、收縮夜晚
   ============================================================ */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * 在 root（首頁的 .island-hero）裡面建立 3D 島嶼。opts：
 *   D（data/site 的 DATA）、KN（data/knowledge 的 KN）、
 *   VI：{ toast(msg, ms), openDrawer(layerId), onSeason(fn) }，navigate(path)：站內換頁（例如 '/daily'）。
 * 點選層次與勘查點時照舊在 document 上發出 island:select、island:spot 事件。
 * 回傳 API（select、spot、spotClear、scenario、labels、currents、pause、bird、home、startTour…）；離開頁面時呼叫 API.dispose()。
 */
export function initIsland(opts) {
const { D, VI, navigate } = opts, KN = opts.KN || {}, NPCS = opts.NPCS || [], AMBIENT = opts.AMBIENT || [];
const root = opts.root;
const wrap = root.querySelector('#island-canvas');
const labelWrap = root.querySelector('#island-labels');
const loader = root.querySelector('#loader');
const tourEl = root.querySelector('#tour');
let disposed = false;
let walk = null, pendingWalk = false;   /* 走進島上（遊戲導覽模式），第一次用才載入；島還沒浮上來就按的話先記著 */
const setProgress = p => { const b = loader.querySelector('.bar i'); if (b) b.style.width = p + '%'; loader.style.setProperty('--p', Math.min(1, p / 100).toFixed(3)); };
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 小工具 ---------- */
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeBack = t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = rng(20261105);
const hash2 = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

/* ---------- 島的形狀（JS 與海面著色器共用同一條公式） ---------- */
/* K：整座島（連同建物的位置、外海的船與小島）往外放大的倍率；建物本身大小不變，只是彼此間距拉開 */
const K = 1.15;
const SX = 1.1, SZ = 0.94, BASE = 10.6 * K, TOP = 0.55, HILL = [-0.9 * K, -3.4 * K];
const shapeR = a => BASE * (1 + 0.07 * Math.sin(3 * a + 0.7) + 0.045 * Math.cos(5 * a) + 0.02 * Math.sin(9 * a + 1.3));
const P = (t, a) => { const r = t * shapeR(a); return [r * Math.cos(a) * SX, r * Math.sin(a) * SZ]; };
const tOf = (x, z) => { const ux = x / SX, uz = z / SZ; return Math.hypot(ux, uz) / shapeR(Math.atan2(uz, ux)); };
const profile = t => t < 0.78 ? TOP : t < 1.0 ? TOP * (1 - smooth(0.78, 1.0, t)) : -2.6 * smooth(1.0, 1.4, t);
function groundY(x, z) {
  const t = tOf(x, z); let y = profile(t);
  if (t < 0.8) { const dx = x - HILL[0], dz = z - HILL[1]; y += 1.7 * Math.exp(-(dx * dx + dz * dz) / 1.5) * (1 - smooth(0.6, 0.8, t)); }
  return y;
}
function shoreT(sea) { for (let t = 0.78; t < 1.4; t += 0.004) if (profile(t) <= sea) return t; return 1.4; }

/* ---------- 場景 ---------- */
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xfbeedd, 48, 125);
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
const HOME = new THREE.Vector3(24.5, 16, 27.5).multiplyScalar(1.13), INTRO = new THREE.Vector3(44, 32, 52).multiplyScalar(1.1), CENTER = new THREE.Vector3(0, 0.8, 0);
camera.position.copy(INTRO);

let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch (e) { loader.classList.add('off'); root.querySelector('.fallback-scene')?.classList.add('on'); return null; }
/* 手機螢幕小：解析度上限 1.5、陰影貼圖減半，畫面差不多但省很多電 */
const SMALL = Math.min(window.innerWidth, window.innerHeight) < 700;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, SMALL ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
wrap.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer({ element: labelWrap });

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.06;
controls.minDistance = 9; controls.maxDistance = 68;
controls.maxPolarAngle = Math.PI * 0.47; controls.minPolarAngle = 0.12;
controls.target.copy(CENTER);
controls.autoRotate = !reduceMotion; controls.autoRotateSpeed = 0.3;
controls.enabled = false;
/* 觸控：上下滑交給瀏覽器捲動頁面，左右拖曳才旋轉島嶼，雙指縮放 */
renderer.domElement.style.touchAction = 'pan-y';

/* ---------- 燈光 ---------- */
const hemi = new THREE.HemisphereLight(0xeaf6fb, 0x9cc48a, 1.15); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 1.75);
sun.castShadow = true; sun.shadow.mapSize.set(SMALL ? 1024 : 2048, SMALL ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 140 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xdcefff, 0.45); fill.position.set(-12, 9, -14); scene.add(fill);

/* ---------- 材質與幾何輔助 ---------- */
let curLayer = null;
const layerMats = { policy: new Set(), intl: new Set(), market: new Set(), ind: new Set() };
const matCache = new Map();
function M(color, o = {}) {
  const key = (curLayer || '_') + '|' + color + '|' + JSON.stringify(o);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: false, roughness: 0.78, metalness: 0, ...o });
    m.userData.e0 = m.emissive.clone();
    if (curLayer) layerMats[curLayer].add(m);
    matCache.set(key, m);
  }
  return m;
}
const asMat = (c, o) => typeof c === 'number' ? M(c, o) : c;
function mesh(geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; }
const box = (w, h, d, c, x, y, z, o) => mesh(new THREE.BoxGeometry(w, h, d), asMat(c, o), x, y, z);
const cyl = (rt, rb, h, n, c, x, y, z, o) => mesh(new THREE.CylinderGeometry(rt, rb, h, n), asMat(c, o), x, y, z);
const ball = (r, c, x, y, z, o, det = 1) => mesh(new THREE.IcosahedronGeometry(r, det), asMat(c, o), x, y, z);
const cone = (r, h, n, c, x, y, z, o) => mesh(new THREE.ConeGeometry(r, h, n), asMat(c, o), x, y, z);
const grp = layer => { const g = new THREE.Group(); if (layer) g.userData.layer = layer; return g; };
const noRay = o => { o.raycast = () => {}; return o; };
/* 勘查點：場景裡可以點開「勘查筆記」的物件 */
const spotObjs = {};
const spot = (o, id) => { o.userData.spot = id; (spotObjs[id] = spotObjs[id] || []).push(o); return o; };
const basic = (color, opacity = 1, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false, ...extra });

/* 窗戶：白天是玻璃，入夜會亮 */
const WIN = [0xffd98a, 0xbfe1ff, 0xfff1c4, 0x8fa4b8].map((e, i) => {
  const m = new THREE.MeshStandardMaterial({ color: 0x3d566f, roughness: 0.25, metalness: 0.35, emissive: e, emissiveIntensity: 0, flatShading: false });
  m.userData.k = i === 3 ? 0.12 : 0.75 + i * 0.15; return m;
});
const win = () => WIN[Math.floor(rand() * WIN.length)];
const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffd9a0, emissiveIntensity: 0.2 });
const blinkMat = new THREE.MeshStandardMaterial({ color: 0xff5544, emissive: 0xff3322, emissiveIntensity: 1 });

/* 會「長出來」的物件 */
const pops = [];
const pop = (o, delay = 0) => { o.userData.pop = { delay, s: o.scale.clone() }; o.scale.setScalar(0.0001); pops.push(o); return o; };

/* 沿路徑鋪設的帶狀面（道路、軌道、步道），高度貼地 */
function ribbon(pts, width, color, yOff, closed, o) {
  const n = pts.length, pos = [], idx = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    let dx, dz;
    if (!closed && i === 0) { dx = b[0] - p[0]; dz = b[1] - p[1]; }
    else if (!closed && i === n - 1) { dx = p[0] - a[0]; dz = p[1] - a[1]; }
    else { dx = b[0] - a[0]; dz = b[1] - a[1]; }
    const l = Math.hypot(dx, dz) || 1, nx = -dz / l * width / 2, nz = dx / l * width / 2;
    const xl = p[0] + nx, zl = p[1] + nz, xr = p[0] - nx, zr = p[1] - nz;
    pos.push(xl, groundY(xl, zl) + yOff, zl, xr, groundY(xr, zr) + yOff, zr);
  }
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) { const a = i * 2, b = a + 1, c = ((i + 1) % n) * 2, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const r = new THREE.Mesh(g, M(color, { side: THREE.DoubleSide, roughness: 0.95, ...o })); r.receiveShadow = true; return r;
}

/* ============================================================
   天空穹頂
   ============================================================ */
const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uStars: { value: 0 }, uTime: { value: 0 } };
const sky = noRay(new THREE.Mesh(new THREE.SphereGeometry(150, 32, 20), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform vec3 uTop, uHor, uSunCol, uSunDir; uniform float uStars, uTime; varying vec3 vDir;
    float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    void main(){
      vec3 d = normalize(vDir);
      vec3 col = mix(uHor, uTop, pow(clamp(d.y, 0.0, 1.0), 0.55));
      float s = max(dot(d, normalize(uSunDir)), 0.0);
      col += uSunCol * (pow(s, 420.0) * 1.8 + pow(s, 26.0) * 0.22 + pow(s, 4.0) * 0.07);
      vec3 g = floor(d * 95.0);
      float st = step(0.9968, hash(g)) * (0.6 + 0.4 * sin(uTime * 2.0 + hash(g + 1.0) * 40.0));
      col += vec3(st * uStars * smoothstep(0.03, 0.3, d.y));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
})));
sky.renderOrder = -10; scene.add(sky);

/* ============================================================
   海面：頂點波浪＋岸邊浪花＋淺水透色
   ============================================================ */
const waterU = {
  uTime: { value: 0 }, uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uFoam: { value: new THREE.Color(0xffffff) },
  uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
  uShoreT: { value: 1 }, uFoamAmt: { value: 0 }, uAmp: { value: 1 }, uFogCol: { value: new THREE.Color() }, uFogNear: { value: 48 }, uFogFar: { value: 125 }
};
const water = new THREE.Mesh(new THREE.PlaneGeometry(190, 190, 190, 190).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: waterU, transparent: true,
  vertexShader: `
    uniform float uTime, uAmp; varying vec3 vW; varying float vDepth;
    void main(){
      vec4 w = modelMatrix * vec4(position, 1.0);
      float a = sin(w.x * 0.42 + uTime * 1.05) * 0.11 + cos(w.z * 0.37 + uTime * 0.8) * 0.11 + sin((w.x + w.z) * 0.21 + uTime * 0.5) * 0.08 + sin(w.x * 1.3 - w.z * 0.9 + uTime * 1.7) * 0.035;
      a *= (smoothstep(8.0, 18.0, length(w.xz)) * 0.8 + 0.2) * uAmp;
      w.y += a; vW = w.xyz;
      vec4 mv = viewMatrix * w; vDepth = -mv.z; gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform vec3 uDeep, uShallow, uFoam, uSky, uSunCol, uSunDir, uFogCol; uniform float uTime, uShoreT, uFoamAmt, uFogNear, uFogFar;
    varying vec3 vW; varying float vDepth;
    float shapeR(float a){ return ${BASE.toFixed(2)} * (1.0 + 0.07 * sin(3.0 * a + 0.7) + 0.045 * cos(5.0 * a) + 0.02 * sin(9.0 * a + 1.3)); }
    void main(){
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (n.y < 0.0) n = -n;
      vec2 u = vec2(vW.x / ${SX.toFixed(2)}, vW.z / ${SZ.toFixed(2)});
      float a = atan(u.y, u.x); float t = length(u) / shapeR(a); float d = t - uShoreT;
      vec3 V = normalize(cameraPosition - vW); vec3 L = normalize(uSunDir);
      vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 0.7, d));
      col *= 0.74 + 0.36 * clamp(dot(n, L), 0.0, 1.0);
      float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0);
      col = mix(col, uSky, fres * 0.5);
      col += uSunCol * pow(max(dot(reflect(-L, n), V), 0.0), 90.0) * 0.9;
      float band = sin(d * 46.0 - uTime * 1.6 + sin(a * 7.0) * 1.5) * 0.5 + 0.5;
      float foam = smoothstep(0.05, 0.0, d) * 0.95 + smoothstep(0.86, 1.0, band) * smoothstep(0.32, 0.02, d) * 0.55;
      col = mix(col, uFoam, clamp(foam, 0.0, 1.0) * uFoamAmt);
      float alpha = mix(0.6, 0.97, smoothstep(0.0, 0.26, d));
      col = mix(col, uFogCol, smoothstep(uFogNear, uFogFar, vDepth));
      gl_FragColor = vec4(col, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
}));
water.userData.water = true; scene.add(water);
let seaY = -0.1;

/* 小島與浮標周圍的浪花圈 */
const foams = [];
function foamRing(x, z, r) {
  const m = noRay(new THREE.Mesh(new THREE.RingGeometry(r, r * 1.16, 28).rotateX(-Math.PI / 2), basic(0xffffff, 0.4)));
  m.position.set(x, 0, z); m.userData.ph = rand() * 6; scene.add(m); foams.push(m); return m;
}

/* ============================================================
   島本體：有機地形、沙灘、山丘
   ============================================================ */
const island = new THREE.Group(); island.position.y = -9; scene.add(island);
const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.92 });
(function buildTerrain() {
  const NR = 38, NS = 108, TMAX = 1.46, pos = [0, groundY(0, 0), 0], idx = [];
  for (let i = 1; i <= NR; i++) { const t = TMAX * Math.pow(i / NR, 0.9); for (let j = 0; j < NS; j++) { const [x, z] = P(t, j / NS * TAU); pos.push(x, groundY(x, z), z); } }
  for (let j = 0; j < NS; j++) idx.push(0, 1 + (j + 1) % NS, 1 + j);
  for (let i = 1; i < NR; i++) { const r0 = 1 + (i - 1) * NS, r1 = 1 + i * NS; for (let j = 0; j < NS; j++) { const j2 = (j + 1) % NS; idx.push(r0 + j, r0 + j2, r1 + j, r0 + j2, r1 + j2, r1 + j); } }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const cG1 = new THREE.Color(0x9fcf86), cG2 = new THREE.Color(0x78b86c), cHill = new THREE.Color(0x5e9f62), cSand = new THREE.Color(0xf3e6c8), cWet = new THREE.Color(0xdccaa4), cDeep = new THREE.Color(0x71877f);
  for (let f = 0; f < p.count; f++) {
    const cx = p.getX(f), cy = p.getY(f), cz = p.getZ(f);
    const t = tOf(cx, cz), n = hash2(cx, cz);
    if (t < 0.8) { c.copy(cG1).lerp(cG2, n); if (cy > TOP + 0.06) c.lerp(cHill, clamp((cy - TOP) / 1.2)); }
    else if (t < 0.9) c.copy(cG2).lerp(cSand, smooth(0.8, 0.9, t));
    else if (t < 1.05) { c.copy(cSand).lerp(cWet, smooth(0.96, 1.05, t)); c.offsetHSL(0, 0, (n - 0.5) * 0.04); }
    else c.copy(cWet).lerp(cDeep, smooth(1.05, 1.32, t));
    col[f * 3] = c.r; col[f * 3 + 1] = c.g; col[f * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, terrainMat); m.receiveShadow = true; m.castShadow = true; m.userData.layer = 'ind'; island.add(m);
})();

/* 衛星小島 */
function makeIslet(x, z, r) {
  x *= K; z *= K;
  const g = new THREE.Group();
  g.add(cyl(r, r * 0.72, 2.4, 7, 0x8a7656, 0, -1.15, 0), cyl(r * 1.02, r * 1.1, 0.22, 9, 0xeedfb2, 0, 0.02, 0), cyl(r * 0.8, r * 0.96, 0.34, 9, 0x7fbf63, 0, 0.28, 0));
  g.position.set(x, -7, z); g.rotation.y = rand() * 6; g.userData.rise = 0.3 + rand() * 0.4; g.userData.r = r; scene.add(g); foamRing(x, z, r * 1.12); return g;
}
const ISLET_TOP = 0.45;
const isLH = makeIslet(13.8, 8.2, 1.6), isTurb = makeIslet(-14.4, -7.3, 2.1), isPylon = makeIslet(12.6, -7.6, 1.0), isPalm = makeIslet(-11, 11.4, 1.3);
const islets = [isLH, isTurb, isPylon, isPalm];

/* ============================================================
   04 個別條件：道路、輕軌、建物、都更工地、公園
   ============================================================ */
curLayer = 'ind';
const zoneInd = grp('ind'); island.add(zoneInd);

/* 主要道路 */
const RC = [0, 0.9 * K], RANG = 0.347, RU = [Math.cos(RANG), Math.sin(RANG)], RN = [-RU[1], RU[0]], RL = 6.3;
/* s、off 用原本（放大前）的單位寫；沿路距離乘 K，離路超過 2 的也乘 K（貼著路的店面不動） */
const roadPt = (s, off = 0) => { s *= K; if (Math.abs(off) > 2) off *= K; return [RC[0] + RU[0] * s + RN[0] * off, RC[1] + RU[1] * s + RN[1] * off]; };
/* 主幹道兩端延伸，接上環島道路（s 用放大前的單位） */
const RLA = -8.1, RLB = 7.95;
const roadPts = Array.from({ length: 34 }, (_, i) => roadPt(RLA + i * ((RLB - RLA) / 33)));
const contColorsEarly = [0xf75c2f, 0xf2b93b, 0x3f9e78, 0x00758d, 0x00758d, 0xfaf6ea, 0xc0392b];
/* 道路：兩側人行道（比路面高一點、有路緣）、柏油路面、兩側白色邊線、中間虛線 */
const roadLine = off => Array.from({ length: 34 }, (_, i) => roadPt(RLA + i * ((RLB - RLA) / 33), off));
zoneInd.add(ribbon(roadPts, 2.0, 0xcfc5b2, 0.01), ribbon(roadPts, 1.16, 0x52565d, 0.03));
[-1, 1].forEach(sd => {
  zoneInd.add(ribbon(roadLine(sd * 0.79), 0.4, 0xe9e0cf, 0.042), ribbon(roadLine(sd * 0.6), 0.045, 0xb4a98f, 0.048), ribbon(roadLine(sd * 0.5), 0.035, 0xf4f0e6, 0.036));
});
/* 人行道上的地磚接縫 */
for (let s = RLA + 0.3; s < RLB; s += 0.42) [-1, 1].forEach(sd => { const [x, z] = roadPt(s, sd * 0.79); const d = box(0.012, 0.006, 0.38, 0xd6cbb6, x, TOP + 0.047, z); d.rotation.y = -RANG; d.castShadow = false; zoneInd.add(d); });
for (let s = RLA + 0.5; s < RLB - 0.3; s += 0.9) { if ([-4.4, -0.9, 3.3].some(c => Math.abs(s - c) < 0.5)) continue; const [x, z] = roadPt(s); const d = box(0.42, 0.012, 0.06, 0xf4f0e6, x, TOP + 0.04, z); d.rotation.y = -RANG; d.castShadow = false; zoneInd.add(d); }
/* 斑馬線：路中間與兩端各一條 */
const CROSS = [-4.4, -0.9, 3.3];
CROSS.forEach(c => { for (let k = -3; k <= 3; k++) { const [x, z] = roadPt(c + k * 0.13 / K); const d = box(0.075, 0.012, 1.0, 0xffffff, x, TOP + 0.042, z); d.rotation.y = -RANG; d.castShadow = false; zoneInd.add(d); } });
const roadDist = (x, z) => Math.abs((x - RC[0]) * RN[0] + (z - RC[1]) * RN[1]);

/* 環島步道與輕軌 */
const ringPts = t => Array.from({ length: 150 }, (_, i) => P(t, i / 150 * TAU));
const TRAM_T = 0.66, WALK_T = 0.745;
zoneInd.add(ribbon(ringPts(TRAM_T), 0.5, 0xb9b2a3, 0.012, true), ribbon(ringPts(TRAM_T), 0.42, 0x8f897c, 0.018, true),
  ribbon(ringPts(TRAM_T + 0.013), 0.045, 0x44474d, 0.034, true), ribbon(ringPts(TRAM_T - 0.013), 0.045, 0x44474d, 0.034, true));
/* 枕木 */
{ const n = 260, im = noRay(new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.02, 0.2), M(0x6e5a44), n)), d = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const a = i / n * TAU, [x, z] = P(TRAM_T, a), [x2, z2] = P(TRAM_T, a + 0.01); d.position.set(x, groundY(x, z) + 0.026, z); d.rotation.set(0, -Math.atan2(z2 - z, x2 - x), 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
  im.receiveShadow = true; zoneInd.add(im); }
/* 環島道路：雙向兩車道，兩側白色邊線、中間黃色虛線；外側是人行道（有路緣），路人走在人行道上 */
const SIDE_T = WALK_T + 0.043;
zoneInd.add(ribbon(ringPts(WALK_T), 0.98, 0xcfc5b2, 0.008, true), ribbon(ringPts(WALK_T), 0.72, 0x52565d, 0.026, true),
  ribbon(ringPts(WALK_T - 0.025), 0.03, 0xf4f0e6, 0.032, true), ribbon(ringPts(WALK_T + 0.025), 0.03, 0xf4f0e6, 0.032, true),
  ribbon(ringPts(SIDE_T), 0.3, 0xe9e0cf, 0.04, true), ribbon(ringPts(WALK_T + 0.031), 0.04, 0xb4a98f, 0.046, true));
{ const n = 150, im = noRay(new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.008, 0.035), M(0xf2b93b), n)), d = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const a = i / n * TAU, [x, z] = P(WALK_T, a), [x2, z2] = P(WALK_T, a + 0.01); d.position.set(x, groundY(x, z) + 0.033, z); d.rotation.set(0, -Math.atan2(z2 - z, x2 - x), 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
  zoneInd.add(im); }
/* 環島道路的路燈（外側人行道上） */
for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.12, [x, z] = P(SIDE_T + 0.017, a), g = new THREE.Group(); g.add(cyl(0.022, 0.03, 0.95, 5, 0x5d6168, 0, 0.47, 0), mesh(new THREE.SphereGeometry(0.06, 8, 6), lampMat, 0, 0.98, 0)); g.position.set(x, groundY(x, z), z); zoneInd.add(g); }
const tramPose = a => { const [x, z] = P(TRAM_T, a), [x2, z2] = P(TRAM_T, a + 0.01); return { x, z, y: groundY(x, z) + 0.05, rot: -Math.atan2(z2 - z, x2 - x) }; };
const tram = [0, 1].map(i => {
  const g = new THREE.Group();
  g.add(box(0.95, 0.34, 0.4, 0xf7f7f2, 0, 0.27, 0), box(0.97, 0.1, 0.42, 0xf75c2f, 0, 0.13, 0), box(0.8, 0.14, 0.41, WIN[1], 0, 0.32, 0), box(0.9, 0.05, 0.36, 0x8a8f96, 0, 0.47, 0));
  if (i === 0) g.add(mesh(new THREE.SphereGeometry(0.05, 6, 5), lampMat, 0.48, 0.2, 0.12), mesh(new THREE.SphereGeometry(0.05, 6, 5), lampMat, 0.48, 0.2, -0.12));
  zoneInd.add(g); return g;
});
let tramA = 0.4, tramStop = 0, tramCool = 0; const STA = 2.25;

/* 輕軌站 */
(function () {
  const p = tramPose(STA), [ix, iz] = P(TRAM_T - 0.055, STA), g = new THREE.Group();
  g.add(box(1.7, 0.1, 0.5, 0xcfc8ba, 0, 0.05, 0), box(1.5, 0.06, 0.6, 0x00758d, 0, 0.92, 0), box(0.5, 0.3, 0.05, 0x00758d, 0.5, 0.6, -0.2));
  [-0.65, 0.65].forEach(x => g.add(cyl(0.035, 0.035, 0.85, 6, 0x8a8f96, x, 0.5, -0.18)));
  g.add(box(0.5, 0.06, 0.14, 0x9a7b55, -0.3, 0.3, -0.12));
  g.position.set(ix, groundY(ix, iz), iz); g.rotation.y = p.rot; spot(g, 'station'); zoneInd.add(pop(g, 0.5));
})();

/* 新建大樓 */
const tower = new THREE.Group();
tower.add(box(1.6, 5.6, 1.6, 0xe9eef3, 0, 2.8, 0), box(1.9, 0.5, 1.9, 0xcfe3e6, 0, 0.25, 0));
for (let i = 0; i < 9; i++) tower.add(box(1.64, 0.2, 1.64, i % 4 === 3 ? WIN[3] : WIN[1 + (i % 2) * 1], 0, 0.95 + i * 0.52, 0));
for (let i = 0; i < 9; i++) tower.add(box(0.5, 0.05, 0.22, 0xffffff, 0.45, 0.82 + i * 0.52, 0.9));
tower.add(box(1.7, 0.12, 1.7, 0x00758d, 0, 5.66, 0), box(0.6, 0.45, 0.6, 0xc5cdd6, 0.3, 5.95, -0.3), cyl(0.02, 0.03, 1.1, 5, 0x8a8f96, -0.4, 6.25, 0.35), mesh(new THREE.SphereGeometry(0.06, 6, 5), blinkMat, -0.4, 6.82, 0.35));
tower.position.set(0.9 * K, TOP, -0.9 * K); spot(tower, 'tower'); zoneInd.add(pop(tower, 0.15));

/* 老公寓（含頂加與水塔） */
const apt = new THREE.Group();
apt.add(box(2.2, 2.2, 1.5, 0xefe9dd, 0, 1.1, 0), box(2.3, 0.1, 1.6, 0xcfc6b4, 0, 2.25, 0));
for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { apt.add(box(0.28, 0.3, 0.05, win(), -0.75 + c * 0.5, 0.95 + r * 0.55, 0.76)); apt.add(box(0.28, 0.3, 0.05, win(), -0.75 + c * 0.5, 0.95 + r * 0.55, -0.76)); }
apt.add(box(2.3, 0.06, 0.4, 0xc0392b, 0, 0.62, 0.92), box(0.36, 0.5, 0.05, 0x6b5a45, 0.3, 0.27, 0.77), box(1.3, 0.5, 1.1, 0x5f8f6f, -0.35, 2.55, 0), box(1.4, 0.05, 1.2, 0x4d7a5c, -0.35, 2.82, 0), cyl(0.22, 0.22, 0.42, 8, 0xc9d2d8, 0.7, 2.62, 0.2, { metalness: 0.5, roughness: 0.35 }));
[0.2, 0.75].forEach(x => apt.add(box(0.26, 0.18, 0.14, 0xdfe3e6, x, 1.4, 0.84)));
apt.position.set(-3.2 * K, TOP, -1.9 * K); apt.rotation.y = 0.3; apt.scale.setScalar(1.1); spot(apt, 'apt'); zoneInd.add(pop(apt, 0.3));

/* 華廈 */
const mid = new THREE.Group();
mid.add(box(1.8, 3.4, 1.8, 0xdfe3e2, 0, 1.7, 0));
for (let i = 0; i < 6; i++) { mid.add(box(1.86, 0.08, 1.86, 0xb9c2c3, 0, 0.55 + i * 0.52, 0)); mid.add(box(1.2, 0.22, 0.05, win(), 0, 0.85 + i * 0.52, 0.92), box(0.05, 0.22, 1.2, win(), 0.92, 0.85 + i * 0.52, 0)); }
mid.add(box(1.9, 0.14, 1.9, 0x00758d, 0, 3.47, 0), box(0.5, 0.3, 0.5, 0xb9c2c3, -0.4, 3.7, 0.3));
mid.position.set(2.9 * K, TOP, 0.1 * K); mid.rotation.y = -RANG; spot(mid, 'mid'); zoneInd.add(pop(mid, 0.45));

/* 街屋一排 */
[[-1.9, 0xf3ead6, 1.3, 0xf75c2f], [-1.0, 0xdde9ec, 1.6, 0x00758d], [-0.1, 0xece4d8, 1.4, 0x3f9e78], [0.8, 0xe3e6e1, 1.7, 0xf2b93b]].forEach(([s, c, h, aw], i) => {
  const [x, z] = roadPt(s, 1.5), g = new THREE.Group();
  g.add(box(0.86, h, 1.0, c, 0, h / 2, 0), box(0.9, 0.06, 1.05, 0x9a8a78, 0, h + 0.03, 0), box(0.9, 0.05, 0.3, aw, 0, 0.62, -0.62), box(0.5, 0.42, 0.04, WIN[2], 0, 0.3, -0.51));
  for (let f = 1; f * 0.5 + 0.5 < h; f++) g.add(box(0.5, 0.22, 0.04, win(), 0, 0.5 + f * 0.48, -0.51));
  g.position.set(x, TOP, z); g.rotation.y = -RANG; spot(g, 'shop'); zoneInd.add(pop(g, 0.55 + i * 0.08));
});

/* 都更工地：樓板一層層蓋上去，塔吊旋轉 */
const site = new THREE.Group(), slabs = [];
site.add(box(1.75, 0.04, 1.75, 0xcbbf9f, 0, 0.02, 0));
for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, f = box(1.8, 0.3, 0.04, i % 2 ? 0xf2b93b : 0x3a3f46, Math.sin(a) * 0.9, 0.17, Math.cos(a) * 0.9); f.rotation.y = a; site.add(f); }
for (let i = 0; i < 6; i++) { const lv = new THREE.Group(); lv.add(box(1.25, 0.07, 1.25, 0xbfc3c6, 0, 0.5, 0)); [[-.55, -.55], [.55, -.55], [-.55, .55], [.55, .55]].forEach(([x, z]) => lv.add(box(0.09, 0.5, 0.09, 0xa9adb0, x, 0.25, z))); lv.position.y = 0.04 + i * 0.5; lv.visible = false; site.add(lv); slabs.push(lv); }
const crane = new THREE.Group(); crane.add(box(0.14, 4.4, 0.14, 0xf2a71b, 0, 2.2, 0));
const craneArm = new THREE.Group(); craneArm.position.y = 4.3;
craneArm.add(box(3.0, 0.1, 0.12, 0xf2a71b, 1.2, 0.12, 0), box(1.0, 0.1, 0.12, 0xf2a71b, -0.75, 0.12, 0), box(0.4, 0.3, 0.3, 0x6b6f76, -1.1, 0, 0), box(0.3, 0.26, 0.26, 0xfaf6ea, 0.05, 0.02, 0.18), cone(0.1, 0.5, 4, 0xf2a71b, 0, 0.45, 0));
const hook = new THREE.Group(); hook.position.set(2.2, 0.08, 0);
const hookLine = box(0.02, 1, 0.02, 0x3a3f46, 0, -0.5, 0), hookLoad = box(0.3, 0.2, 0.3, 0x9a7b55, 0, -1.1, 0);
hook.add(hookLine, hookLoad); craneArm.add(hook); crane.add(craneArm); crane.position.set(-0.75, 0, -0.75); site.add(crane);
site.position.set(1.9 * K, TOP, 3.1 * K); site.rotation.y = -RANG; site.scale.setScalar(1.12); spot(site, 'site'); zoneInd.add(pop(site, 0.7));

/* 公園與池塘 */
const PARK = [-4.3 * K, 2.3 * K];
(function () {
  const g = new THREE.Group();
  const pond = mesh(new THREE.CircleGeometry(0.75, 18).rotateX(-Math.PI / 2), M(0x58b7d4, { roughness: 0.15, metalness: 0.3 }), 0, 0.03, 0); pond.castShadow = false;
  g.add(pond, mesh(new THREE.RingGeometry(0.75, 0.9, 18).rotateX(-Math.PI / 2), M(0xdcd3c0), 0, 0.025, 0));
  [[1.1, 0.2, 0.3], [-0.2, 1.15, 1.6]].forEach(([x, z, r]) => { const b = box(0.5, 0.06, 0.16, 0x9a7b55, x, 0.2, z); b.rotation.y = r; g.add(b); });
  g.add(cyl(0.5, 0.5, 0.05, 6, 0xc0392b, 1.2, 0.75, -0.9), cone(0.6, 0.35, 6, 0xc0392b, 1.2, 0.95, -0.9));
  for (let i = 0; i < 6; i++) g.add(cyl(0.03, 0.03, 0.72, 5, 0xfaf6ea, 1.2 + Math.cos(i * 1.047) * 0.42, 0.37, -0.9 + Math.sin(i * 1.047) * 0.42));
  g.position.set(PARK[0], TOP, PARK[1]); g.scale.setScalar(1.2); spot(g, 'park'); zoneInd.add(pop(g, 0.6));
})();

/* ============================================================
   擴建區：更多用途的土地。各自歸在不同層次，點了會看到不同的估價觀點
   ============================================================ */
/* 依道路座標擺放：s 是沿路距離，off 是離路中心的距離（正值在街屋那一側） */
const place = (g, s, off, rot = 0) => { const [x, z] = roadPt(s, off); g.position.set(x, groundY(x, z), z); g.rotation.y = -RANG + rot; return [x, z]; };
const extra = [];   /* [x, z, 半徑]：種樹時避開 */

/* 商辦大樓（收益型不動產） */
const office = new THREE.Group();
office.add(box(1.7, 6.6, 1.7, 0x9fd3dc, 0, 3.3, 0, { metalness: 0.35, roughness: 0.3 }), box(2.0, 0.6, 2.0, 0x55626e, 0, 0.3, 0));
for (let i = 0; i < 11; i++) office.add(box(1.74, 0.16, 1.74, i % 3 === 2 ? WIN[3] : WIN[1], 0, 1.0 + i * 0.52, 0));
office.add(box(1.8, 0.1, 1.8, 0x3b4a5a, 0, 6.65, 0), box(0.9, 0.3, 0.5, 0x00758d, 0, 6.9, 0.4), cyl(0.02, 0.03, 0.9, 5, 0x8a8f96, 0.5, 7.15, -0.5), mesh(new THREE.SphereGeometry(0.06, 6, 5), blinkMat, 0.5, 7.62, -0.5));
extra.push([...place(office, 4.6, -2.0), 1.7]); spot(office, 'office'); zoneInd.add(pop(office, 0.35));

/* 透天厝一排 */
[4.0, 4.85, 5.7].forEach((s, i) => {
  const g = new THREE.Group(), c = [0xf3e6d0, 0xe9d5c3, 0xdfe6dd][i];
  g.add(box(0.74, 1.15, 0.95, c, 0, 0.58, 0), box(0.74, 0.5, 0.6, c, 0, 1.4, 0.17), box(0.8, 0.05, 0.66, 0x8a5a44, 0, 1.67, 0.17), box(0.74, 0.04, 0.36, 0x9a8a78, 0, 1.17, -0.3), box(0.3, 0.44, 0.04, 0x6b5a45, -0.15, 0.24, -0.48), box(0.2, 0.22, 0.04, win(), 0.18, 0.75, -0.48), box(0.36, 0.2, 0.04, win(), 0, 1.4, -0.14));
  g.scale.setScalar(1.1); extra.push([...place(g, s, 1.5), 0.85]); spot(g, 'town'); zoneInd.add(pop(g, 0.75 + i * 0.07));
});

/* 學校：兩層樓的 L 形校舍（面向操場的一側有走廊與欄杆）、中間的鐘樓、紅瓦斜屋頂、
   校門、旗桿，以及跑道（有分道線）＋草地球場。+z 是離馬路較遠的一側 */
const school = new THREE.Group();
{
  const WALL = 0xf6ead2, TRIM = 0xe2cfae, ROOF = 0x52646a, RAIL = 0xfaf6ea;
  /* 三角柱屋頂：沿 x 方向，寬 w、長 L */
  const roof = (L, w, h, x, y, z, ry = 0) => { const m = mesh(new THREE.CylinderGeometry(w / Math.sqrt(3), w / Math.sqrt(3), L, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), M(ROOF, { roughness: 0.7 }), x, y, z); m.scale.y = h / (w / Math.sqrt(3) * 1.5); m.rotation.y = ry; return m; };
  /* 主棟（沿 x），兩層 */
  school.add(box(2.5, 1.0, 0.56, WALL, 0, 0.5, 0.78), box(2.56, 0.05, 0.62, TRIM, 0, 0.02, 0.78));
  school.add(roof(2.62, 0.7, 0.3, 0, 1.09, 0.78));
  /* 側邊不再是一整棟樓：改成開放的風雨走廊（只有柱子和屋頂），可以穿過去 */
  for (let i = 0; i < 3; i++) [-1.2, -0.8].forEach(x => school.add(box(0.035, 0.42, 0.035, RAIL, x, 0.21, 0.36 - i * 0.36)));
  school.add(box(0.5, 0.04, 0.86, ROOF, -1.0, 0.44, 0.0));
  /* 遊樂器材：溜滑梯與盪鞦韆 */
  { const sl = new THREE.Group(); sl.position.set(-1.0, 0, -0.7);
    sl.add(box(0.16, 0.26, 0.16, 0xf2b93b, 0, 0.13, 0), box(0.18, 0.02, 0.18, 0xf75c2f, 0, 0.27, 0));
    const ramp = box(0.12, 0.015, 0.36, 0x00758d, 0, 0.15, 0.22); ramp.rotation.x = 0.62; sl.add(ramp);
    sl.add(box(0.012, 0.24, 0.012, 0xc9ccd0, 0.32, 0.12, -0.08), box(0.012, 0.24, 0.012, 0xc9ccd0, 0.32, 0.12, 0.12), box(0.012, 0.012, 0.22, 0xc9ccd0, 0.32, 0.24, 0.02));
    [-0.03, 0.07].forEach(z => sl.add(box(0.004, 0.14, 0.004, 0x5d6168, 0.32, 0.17, z), box(0.06, 0.01, 0.035, 0xf75c2f, 0.32, 0.1, z)));
    sl.children.forEach(c => { c.userData.walk = true; }); school.add(sl); }
  /* 面向操場的走廊：每層一條樓板＋欄杆＋柱子 */
  [0.02, 0.5].forEach(y => {
    school.add(box(2.5, 0.05, 0.22, TRIM, 0.0, y + 0.02, 0.4), box(2.5, 0.09, 0.02, RAIL, 0.0, y + 0.12, 0.3));
  });
  for (let i = 0; i < 7; i++) school.add(box(0.04, 1.0, 0.04, RAIL, -1.18 + i * 0.4, 0.5, 0.3));
  /* 窗：走廊後面一排排的教室窗 */
  for (let f = 0; f < 2; f++) for (let i = 0; i < 6; i++) school.add(box(0.26, 0.2, 0.02, win(), -0.95 + i * 0.4 + (i > 2 ? 0.14 : 0), 0.28 + f * 0.48, 0.495));
  /* 鐘樓：在主棟中間、往前突出 */
  const tw = new THREE.Group(); tw.position.set(0.2, 0, 0.62);
  tw.add(box(0.5, 1.75, 0.5, WALL, 0, 0.875, 0), box(0.56, 0.06, 0.56, TRIM, 0, 1.2, 0), box(0.56, 0.06, 0.56, TRIM, 0, 1.75, 0));
  const tc = cone(0.42, 0.42, 4, ROOF, 0, 1.99, 0); tc.rotation.y = Math.PI / 4; tw.add(tc, cyl(0.012, 0.012, 0.25, 4, 0x8a8f96, 0, 2.3, 0));
  tw.add(mesh(new THREE.CircleGeometry(0.14, 24), M(0xfdfbf5), 0, 1.47, -0.252), mesh(new THREE.TorusGeometry(0.14, 0.018, 6, 24), M(0x3b4a5a), 0, 1.47, -0.253));
  const hand = (l, r) => { const h = box(0.016, l, 0.01, 0x3b4a5a, 0, 0, 0); h.geometry.translate(0, l / 2, 0); h.position.set(0, 1.47, -0.262); h.rotation.z = r; return h; };
  tw.add(hand(0.1, -0.5), hand(0.07, 1.6));
  tw.add(box(0.26, 0.4, 0.03, 0x6b5a45, 0, 0.2, -0.26), box(0.34, 0.04, 0.12, TRIM, 0, 0.42, -0.3));
  school.add(tw);
  /* 跑道與球場（平的，可以走上去） */
  const TX = 0.28, TZ = -0.62, SXT = 1.75;
  const flat = (geo, c, y) => { const m = mesh(geo.rotateX(-Math.PI / 2), M(c, { roughness: 0.95 }), TX, y, TZ); m.scale.set(SXT, 1, 1); m.castShadow = false; m.receiveShadow = true; school.add(m); return m; };
  flat(new THREE.RingGeometry(0.33, 0.55, 40), 0xc4664a, 0.02);
  [0.4, 0.475].forEach(r => flat(new THREE.RingGeometry(r - 0.006, r + 0.006, 48), 0xfaf6ea, 0.024));
  flat(new THREE.CircleGeometry(0.33, 40), 0x72b85a, 0.022);
  for (let i = 0; i < 5; i++) { const st = box(0.11, 0.004, 0.6, i % 2 ? 0x7cc263 : 0x6aae53, TX - 0.44 + i * 0.22, 0.026, TZ); st.castShadow = false; school.add(st); }
  { const cl = box(0.012, 0.004, 0.6, 0xfaf6ea, TX, 0.03, TZ); cl.castShadow = false; school.add(cl); }
  [-1, 1].forEach(sd => { const gx = TX + sd * 0.5; school.add(box(0.02, 0.12, 0.02, 0xffffff, gx, 0.08, TZ - 0.1), box(0.02, 0.12, 0.02, 0xffffff, gx, 0.08, TZ + 0.1), box(0.02, 0.02, 0.22, 0xffffff, gx, 0.14, TZ)); });
  /* 旗桿、校門、司令台 */
  school.add(cyl(0.015, 0.02, 1.3, 6, 0xc9ccd0, -0.95, 0.65, -0.92), box(0.26, 0.16, 0.012, 0xf75c2f, -0.82, 1.18, -0.92), mesh(new THREE.SphereGeometry(0.03, 8, 6), M(0xe9c46a), -0.95, 1.32, -0.92));
  school.add(box(0.5, 0.12, 0.3, TRIM, -1.0, 0.06, -0.62), box(0.5, 0.03, 0.34, ROOF, -1.0, 0.3, -0.62), box(0.03, 0.2, 0.03, RAIL, -1.22, 0.2, -0.75), box(0.03, 0.2, 0.03, RAIL, -0.78, 0.2, -0.75));
  /* 校門：在靠馬路那一側（學校轉了 180 度，+z 現在朝向馬路） */
  [-1, 1].forEach(sd => school.add(box(0.12, 0.42, 0.12, 0xefe9dd, 1.5 + sd * 0.3, 0.21, 1.3), box(0.13, 0.04, 0.13, ROOF, 1.5 + sd * 0.3, 0.44, 1.3)));
  school.add(box(0.62, 0.1, 0.05, 0x3f9e78, 1.5, 0.36, 1.3));
  /* 正面花圃：朝外那一面（走廊與鐘樓）前面種一排花 */
  [-0.95, -0.35, 0.75].forEach((x, k) => { school.add(box(0.42, 0.06, 0.12, 0xb08a5e, x, 0.03, 0.2)); for (let i = 0; i < 5; i++) school.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), M([0xf4a7a0, 0xf2b93b, 0xf75c2f, 0xffffff, 0xb07bd6][(i + k) % 5]), x - 0.16 + i * 0.08, 0.09, 0.2)); });
  /* 校舍後面幾棵小樹（不再圍成一排牆） */
  [[-0.9, 1.25], [0.5, 1.3], [1.3, 1.15]].forEach(([x, z]) => { const bsh = mesh(new THREE.SphereGeometry(0.13, 12, 9), M(0x6db457), x, 0.12, z); bsh.scale.y = 0.85; school.add(bsh); });
  /* 走進島上：只有校舍本體（主棟與鐘樓）擋路，操場、跑道、遊樂器材、花圃、校門都走得進去 */
  school.children.forEach(c => { const q = c.position; if (c !== tw && !(q.z > 0.28 && q.z < 1.2 && Math.abs(q.x) < 1.3)) c.userData.walk = true; });
}
/* 正面（走廊、鐘樓、操場）朝外，背面靠馬路 */
extra.push([...place(school, -0.9, 3.4, Math.PI), 1.9]); school.scale.setScalar(1.08); spot(school, 'school'); zoneInd.add(pop(school, 0.65));

/* 廟宇 */
const temple = new THREE.Group();
temple.add(box(1.3, 0.16, 1.1, 0xcfc8ba, 0, 0.08, 0), box(1.0, 0.6, 0.8, 0xc0392b, 0, 0.46, 0), box(1.4, 0.08, 1.2, 0xe2a23a, 0, 0.8, 0), box(0.9, 0.3, 0.7, 0xc0392b, 0, 0.98, 0), box(1.2, 0.08, 1.0, 0xe2a23a, 0, 1.17, 0), cone(0.3, 0.3, 4, 0xe2a23a, 0, 1.36, 0), box(0.3, 0.36, 0.04, 0x4a2f2a, 0, 0.34, 0.41));
[-0.75, 0.75].forEach(x => temple.add(cyl(0.035, 0.035, 0.7, 6, 0xc0392b, x, 0.35, 0.75), mesh(new THREE.SphereGeometry(0.07, 8, 6), lampMat, x, 0.74, 0.75)));
temple.position.set(-2.7 * K, groundY(-2.7 * K, -4.7 * K), -4.7 * K); temple.rotation.y = 0.4; extra.push([-2.7 * K, -4.7 * K, 1.2]); temple.scale.setScalar(1.2); spot(temple, 'temple'); zoneInd.add(pop(temple, 0.8));

/* 加油站（嫌惡設施之一） */
const gas = new THREE.Group();
gas.add(box(1.56, 0.12, 1.06, 0xfaf6ea, 0, 0.86, 0), box(1.5, 0.07, 1.0, 0xf75c2f, 0, 0.95, 0), box(0.7, 0.5, 0.5, 0xfaf6ea, 0, 0.25, 0.75), box(0.5, 0.24, 0.04, WIN[1], 0, 0.28, 0.49), cyl(0.02, 0.02, 1.5, 4, 0x8a8f96, 0.95, 0.75, -0.4), box(0.36, 0.36, 0.05, 0xf75c2f, 0.95, 1.45, -0.4));
[-0.55, 0.55].forEach(x => gas.add(cyl(0.05, 0.05, 0.85, 6, 0xdfe3e6, x, 0.42, 0), box(0.18, 0.34, 0.14, 0x00758d, x, 0.2, -0.28)));
extra.push([...place(gas, -5.5, 1.5), 1.1]); gas.scale.setScalar(1.12); spot(gas, 'gas'); zoneInd.add(pop(gas, 0.85));

/* 農地與溫室：三塊不同作物的田（生菜、稻麥、高麗菜）、拱形溫室（白色骨架、裡面有苗）、
   紅色小穀倉、水塔、稻草人與木圍籬。田可以走上去（userData.walk），溫室和穀倉會擋路 */
const farm = new THREE.Group();
{
  const flatM = (o) => { o.castShadow = false; o.receiveShadow = true; o.userData.walk = true; farm.add(o); return o; };
  const crop = (n, geo, mat, fill) => { const im = new THREE.InstancedMesh(geo, mat, n), d = new THREE.Object3D(); let k = 0; fill((x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) => { d.position.set(x, y, z); d.scale.set(sx, sy, sz); d.rotation.set(0, ry, 0); d.updateMatrix(); im.setMatrixAt(k++, d.matrix); }); im.count = k; im.castShadow = true; im.userData.walk = true; farm.add(im); };
  /* 田埂與土 */
  [[-0.78, -0.55, 0xa57c55], [-0.78, 0.25, 0xb08a5e], [-0.78, 0.95, 0x9c7450]].forEach(([x, z, c]) => {
    flatM(box(1.12, 0.05, 0.66, 0xc9b48a, x, 0.025, z)); flatM(box(1.02, 0.06, 0.56, c, x, 0.035, z));
  });
  /* 生菜 */
  crop(40, new THREE.SphereGeometry(0.055, 10, 8), M(0x7cc35a, { roughness: 0.8 }), put => { for (let r = 0; r < 4; r++) for (let i = 0; i < 10; i++) put(-1.22 + i * 0.098, 0.08, -0.75 + r * 0.13, 1, 0.75, 1); });
  /* 稻麥：一束束金黃色 */
  crop(44, new THREE.ConeGeometry(0.03, 0.18, 6), M(0xe3c16f, { roughness: 0.85 }), put => { for (let r = 0; r < 4; r++) for (let i = 0; i < 11; i++) put(-1.24 + i * 0.09, 0.15, 0.06 + r * 0.13, 1, 1, 1, i); });
  /* 高麗菜 */
  crop(30, new THREE.SphereGeometry(0.07, 12, 9), M(0xa9d48c, { roughness: 0.7 }), put => { for (let r = 0; r < 3; r++) for (let i = 0; i < 10; i++) put(-1.2 + i * 0.094, 0.1, 0.78 + r * 0.17, 1, 0.8, 1); });
  /* 拱形溫室：透明塑膠布＋白色骨架，裡面兩排苗 */
  const gh = new THREE.Group(); gh.position.set(0.72, 0, 0.42);
  gh.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.3, 20, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), M(0xe8f4f2, { transparent: true, opacity: 0.55, roughness: 0.15, side: THREE.DoubleSide }), 0, 0.04, 0));
  for (let i = 0; i < 6; i++) { const rb = mesh(new THREE.TorusGeometry(0.42, 0.012, 6, 20, Math.PI), M(0xfaf6ea), 0, 0.04, -0.63 + i * 0.252); gh.add(rb); }
  gh.add(box(0.02, 0.02, 1.3, 0xfaf6ea, 0, 0.46, 0));
  [-1, 1].forEach(sd => gh.add(mesh(new THREE.CircleGeometry(0.42, 20, 0, Math.PI), M(0xe8f4f2, { transparent: true, opacity: 0.45, side: THREE.DoubleSide }), 0, 0.04, sd * 0.65), box(0.2, 0.3, 0.012, 0x9ab8b0, 0, 0.19, sd * 0.656)));
  for (let r = -1; r <= 1; r += 2) for (let i = 0; i < 6; i++) gh.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), M(i % 2 ? 0x5fae4e : 0x8ccb6e), r * 0.17, 0.08, -0.52 + i * 0.21));
  farm.add(gh);
  /* 紅色小穀倉 */
  const barn = new THREE.Group(); barn.position.set(0.78, 0, -0.62); barn.rotation.y = Math.PI / 2;
  barn.add(box(0.62, 0.46, 0.5, 0xc0392b, 0, 0.23, 0));
  { const rf = mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.66, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), M(0x5b4636), 0, 0.53, 0); rf.scale.set(1, 0.6, 0.95); barn.add(rf); }
  barn.add(box(0.26, 0.3, 0.012, 0xf4efe4, 0, 0.15, 0.256), box(0.3, 0.02, 0.014, 0xf4efe4, 0, 0.15, 0.26));
  { const x1 = box(0.36, 0.02, 0.014, 0xf4efe4, 0, 0.15, 0.262), x2 = x1.clone(); x1.rotation.z = 0.85; x2.rotation.z = -0.85; barn.add(x1, x2); }
  farm.add(barn);
  /* 水塔、稻草人、木圍籬 */
  farm.add(cyl(0.13, 0.13, 0.24, 14, 0x6fa8c7, 1.12, 0.62, 0.36), cone(0.15, 0.1, 14, 0x4a7f99, 1.12, 0.79, 0.36));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dz]) => farm.add(box(0.025, 0.5, 0.025, 0x7a5a3a, 1.12 + dx * 0.08, 0.25, 0.36 + dz * 0.08)));
  const sc = new THREE.Group(); sc.position.set(-0.25, 0, 0.3);
  sc.add(box(0.03, 0.55, 0.03, 0x7a5a3a, 0, 0.28, 0), box(0.4, 0.03, 0.03, 0x7a5a3a, 0, 0.42, 0), box(0.16, 0.18, 0.08, 0x4f7fb0, 0, 0.4, 0), ball(0.07, 0xf2d48a, 0, 0.58, 0), cone(0.12, 0.08, 10, 0xc9a35a, 0, 0.66, 0));
  sc.children.forEach(c => { c.userData.walk = true; }); farm.add(sc);
  for (let i = 0; i < 9; i++) { const fp = box(0.03, 0.18, 0.03, 0x8a6a48, -1.34 + i * 0.3, 0.09, -1.02); fp.userData.walk = true; farm.add(fp); }
  { const rl = box(2.4, 0.025, 0.02, 0x8a6a48, -0.14, 0.14, -1.02); rl.userData.walk = true; farm.add(rl); }
}
farm.position.set(0.1, groundY(0.1, -6.35), -6.35); farm.rotation.y = 0; farm.scale.setScalar(0.82); extra.push([0.1, -6.35, 1.6]); spot(farm, 'farm'); zoneInd.add(pop(farm, 0.9));

/* 預售接待中心（屬市場潮位層）：旁邊的框線是還沒蓋的樓 */
curLayer = 'market';
const sales = grp('market');
sales.add(box(1.5, 0.62, 1.0, 0xfaf6ea, 0, 0.31, 0), box(1.3, 0.4, 0.04, WIN[2], 0, 0.32, -0.51), box(1.7, 0.07, 1.2, 0x3f9e78, 0, 0.66, 0), box(0.9, 0.36, 0.06, 0xf75c2f, 0, 0.98, -0.3));
[-0.95, 0.95].forEach((x, i) => sales.add(cyl(0.015, 0.015, 1.5, 4, 0x8a8f96, x, 0.75, -0.75), box(0.3, 0.2, 0.02, i ? 0xf2b93b : 0xf75c2f, x + 0.16, 1.35, -0.75)));
const ghost = noRay(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.0, 3.0, 1.0)), new THREE.LineBasicMaterial({ color: 0x3f9e78, transparent: true, opacity: 0.75 }))); ghost.position.set(1.55, 1.5, 0.1); sales.add(ghost, box(1.06, 0.03, 1.06, 0xd7e8df, 1.55, 0.02, 0.1));
extra.push([...place(sales, 2.9, 3.7), 1.9]); sales.scale.setScalar(1.1); spot(sales, 'presale'); island.add(pop(sales, 0.8));

/* 社會住宅（屬政策氣候層） */
curLayer = 'policy';
const social = grp('policy');
[[-0.62, 3.6], [0.62, 2.9]].forEach(([x, h], k) => {
  social.add(box(1.0, h, 1.3, k ? 0xf4e9d2 : 0xfbf3e2, x, h / 2, 0), box(1.06, 0.08, 1.36, 0xf2b93b, x, h + 0.04, 0));
  for (let f = 0; f * 0.5 + 0.9 < h; f++) social.add(box(0.7, 0.2, 0.04, win(), x, 0.6 + f * 0.5, 0.66), box(1.02, 0.03, 0.2, 0xf2b93b, x, 0.45 + f * 0.5, 0.72));
});
social.add(box(0.5, 0.5, 0.5, 0xe7d9bd, 0, 0.25, 0.2));
extra.push([...place(social, -5.9, -2.6), 1.6]); social.scale.setScalar(1.1); spot(social, 'social'); island.add(pop(social, 0.5));

/* 科技廠辦與貨櫃碼頭（屬國際海象層） */
curLayer = 'intl';
const plant = grp('intl');
plant.add(box(2.4, 0.8, 1.5, 0xdde3e8, 0, 0.4, 0), box(0.5, 1.3, 0.5, 0xcfd6dc, 1.3, 0.65, -0.4), box(2.0, 0.2, 0.04, WIN[1], 0, 0.45, 0.76), cyl(0.22, 0.22, 0.7, 10, 0xf2efe6, -1.45, 0.35, 0.3), box(0.6, 0.3, 0.3, 0xf75c2f, 0.3, 0.15, 1.15), box(0.2, 0.24, 0.28, 0xfaf6ea, 0.72, 0.14, 1.15));
for (let i = 0; i < 4; i++) { const r = mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.5, 3, 1).rotateX(Math.PI / 2), M(0x8fa4b8), -0.9 + i * 0.6, 0.86, 0); r.scale.y = 0.55; plant.add(r); }
plant.position.set(2.6 * K, groundY(2.6 * K, -3.6 * K), -3.6 * K); plant.rotation.y = 0.5; extra.push([2.6 * K, -3.6 * K, 1.9]); plant.scale.setScalar(1.12); spot(plant, 'plant'); island.add(pop(plant, 0.6));
const port = grp('intl'), PORT_A = -0.2;
{ const [x, z] = P(0.9, PORT_A), [x2, z2] = P(0.9, PORT_A + 0.01), red = 0xd9532b;
  port.add(box(3.2, 0.7, 1.5, 0xb9b3a6, 0, 0.1, 0));
  for (let c = 0; c < 4; c++) for (let l = 0; l < 1 + (c * 7 + 1) % 3; l++) port.add(box(0.62, 0.3, 0.3, contColorsEarly[(c * 3 + l * 2) % contColorsEarly.length], -1.1 + c * 0.7, 0.6 + l * 0.31, 0.38));
  [[-0.5, -0.55], [0.5, -0.55], [-0.5, 0.05], [0.5, 0.05]].forEach(([lx, lz]) => port.add(box(0.08, 1.6, 0.08, red, lx, 1.25, lz)));
  port.add(box(1.1, 0.1, 0.1, red, 0, 2.0, -0.55), box(1.1, 0.1, 0.1, red, 0, 2.0, 0.05), box(0.12, 0.1, 2.5, red, 0, 2.1, -0.95), box(0.26, 0.2, 0.26, 0xfaf6ea, 0, 1.95, -1.3), box(0.02, 0.5, 0.02, 0x3a3f46, 0, 1.75, -1.7), box(0.5, 0.26, 0.26, 0x00758d, 0, 1.4, -1.7));
  port.position.set(x, 0, z); port.rotation.y = -Math.atan2(z2 - z, x2 - x); extra.push([x, z, 2.2]); }
spot(port, 'port'); island.add(pop(port, 0.7));
curLayer = 'ind';

/* 小徑：彎彎的石板路，把馬路、環島步道、廟、學校、公園、山頂風向站、棧橋連起來 */
const pathPts = [];
function footpath(ctrl, w = 0.4) {
  const c = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const pts = c.getSpacedPoints(Math.max(8, Math.round(c.getLength() / 0.18))).map(v => [v.x, v.z]);
  zoneInd.add(ribbon(pts, w + 0.1, 0xd6c7aa, 0.008), ribbon(pts, w, 0xece1ca, 0.014));
  /* 一塊塊的石板 */
  for (let i = 2; i < pts.length - 1; i += 2) { const [x, z] = pts[i], [x2, z2] = pts[i + 1]; const st = box(w * 0.55, 0.008, 0.11, i % 4 ? 0xe2d5ba : 0xdacdb0, x, groundY(x, z) + 0.022, z); st.rotation.y = -Math.atan2(z2 - z, x2 - x) + Math.PI / 2; st.castShadow = false; zoneInd.add(st); }
  pathPts.push(...pts);
}
{
  const W = a => P(WALK_T, a), Rd = (s, off) => roadPt(s, off);
  const TEMPLE = [-2.7 * K, -4.7 * K];
  /* 馬路北側（負 off）→ 廟 → 環島步道 */
  footpath([Rd(-0.9, -1.0), [-1.6 * K, -2.4 * K], [TEMPLE[0] + 0.5, TEMPLE[1] + 1.0], [TEMPLE[0] + 0.2, TEMPLE[1] + 0.75]]);
  footpath([[TEMPLE[0] - 0.9, TEMPLE[1] - 0.2], [TEMPLE[0] - 1.6, TEMPLE[1] - 0.9], W(-2.1)]);
  /* 馬路 → 山頂風向站（繞著山坡上去） */
  footpath([Rd(-2.2, -1.0), [HILL[0] - 0.4, HILL[1] + 2.0], [HILL[0] + 0.9, HILL[1] + 1.1], [HILL[0] + 0.6, HILL[1] + 0.5]], 0.34);
  /* 馬路南側 → 學校校門 */
  { const [gx, gz] = roadPt(-0.9, 3.4); footpath([Rd(-0.9, 1.0), [gx - RU[0] * 1.1 - RN[0] * 2.3, gz - RU[1] * 1.1 - RN[1] * 2.3], [gx - RU[0] * 1.62 - RN[0] * 1.55, gz - RU[1] * 1.62 - RN[1] * 1.55]]); }
  /* 馬路 → 公園 → 環島步道 */
  footpath([Rd(-4.4, 1.0), [PARK[0] + 1.0, PARK[1] - 0.6], [PARK[0] + 0.95, PARK[1] + 0.2]]);
  footpath([[PARK[0] - 0.95, PARK[1] + 0.4], [PARK[0] - 1.6, PARK[1] + 1.2], W(2.55)]);
  /* 環島步道 → 漁人小屋 → 棧橋 */
  { const tm = 2.75; footpath([W(tm - 0.16), P(0.86, tm - 0.09), P(0.93, tm)]); }

}

/* 平交道：主幹道跨過輕軌的地方。
   順著馬路鋪一塊水泥平交道板，鐵軌從上面穿過；兩個方向各有停止線、
   一支警報桿（黃色叉形標誌＋兩顆輪流閃的紅燈）與黃黑相間的柵欄。輕軌靠近時燈會閃、柵欄放下 */
const crossings = [];
[RLA, RLB].forEach(end => {
  let sx = 0; for (let k = 0; k <= 400; k++) { const s = end * k / 400, [x, z] = roadPt(s); if (Math.abs(tOf(x, z) - TRAM_T) < 0.004) { sx = s; break; } }
  if (!sx) return;
  const [x, z] = roadPt(sx), a = Math.atan2(z / SZ, x / SX), [x1, z1] = P(TRAM_T, a - 0.01), [x2, z2] = P(TRAM_T, a + 0.01), tr = -Math.atan2(z2 - z1, x2 - x1), y0 = groundY(x, z);
  const flatBox = (w, h, d, c, px, py, pz, ry) => { const m = box(w, h, d, c, px, py, pz); m.rotation.y = ry; m.castShadow = false; m.receiveShadow = true; zoneInd.add(m); return m; };
  /* 平交道板：順著馬路，蓋住路面與兩側人行道 */
  flatBox(0.62, 0.02, 2.08, 0x8a8e94, x, y0 + 0.05, z, -RANG);
  flatBox(0.3, 0.022, 1.2, 0x55595f, x, y0 + 0.052, z, -RANG);
  /* 鐵軌從板子上穿過 */
  [-0.013, 0.013].forEach(dt => { const [rx, rz] = P(TRAM_T + dt, a); flatBox(1.2, 0.016, 0.035, 0x3a3d42, rx, groundY(rx, rz) + 0.066, rz, tr); });
  /* 停止線 */
  [-1, 1].forEach(sd => { const [lx, lz] = roadPt(sx + sd * 0.62 / K, sd * 0.27); flatBox(0.05, 0.01, 0.5, 0xffffff, lx, y0 + 0.04, lz, -RANG); });
  /* 警報桿與柵欄：每個方向在車道右側各一支（往 +s 走的車在 off 負側） */
  [-1, 1].forEach(sd => {
    const off = -sd * 0.86, [px, pz] = roadPt(sx - sd * 0.45 / K, off), g = new THREE.Group();
    g.add(box(0.12, 0.1, 0.12, 0x5d6168, 0, 0.05, 0), cyl(0.022, 0.026, 0.62, 8, 0xf4f0e6, 0, 0.36, 0));
    /* 叉形標誌 */
    const xs = new THREE.Group(); xs.position.y = 0.6; [0.7, -0.7].forEach(r => { const bar = box(0.26, 0.045, 0.012, 0xf2b93b, 0, 0, 0.03); bar.rotation.z = r; const bk = box(0.27, 0.012, 0.01, 0x1d1a16, 0, 0, 0.022); bk.rotation.z = r; xs.add(bar, bk); }); g.add(xs);
    /* 兩顆紅燈 */
    g.add(box(0.2, 0.08, 0.02, 0x1d1a16, 0, 0.47, 0.03));
    const lights = [-0.06, 0.06].map(lx => mesh(new THREE.SphereGeometry(0.03, 10, 8), M(0x5a1a14, { emissive: 0xff3b2a, emissiveIntensity: 0 }), lx, 0.47, 0.045));
    g.add(...lights);
    /* 柵欄：黃黑相間，從桿子伸向馬路中間 */
    const arm = new THREE.Group(); arm.position.set(0, 0.22, 0.05);
    for (let i = 0; i < 6; i++) arm.add(box(0.11, 0.03, 0.025, i % 2 ? 0x1d1a16 : 0xf2b93b, 0.08 + i * 0.11, 0, 0));
    g.add(arm);
    /* 柵欄指向馬路中線的方向 */
    const vx = -Math.sign(off) * RN[0], vz = -Math.sign(off) * RN[1];
    g.position.set(px, groundY(px, pz), pz); g.rotation.y = Math.atan2(-vz, vx); zoneInd.add(g);
    crossings.push({ a, arm, lights, cur: 1.45, on: false });
  });
});

/* 路燈 */
const lampPos = [-5.4, -2.7, 0, 2.7, 5.4].map(s => roadPt(s, -1.02));
lampPos.forEach(([x, z]) => { const g = new THREE.Group(); g.add(cyl(0.025, 0.035, 1.05, 5, 0x5d6168, 0, 0.52, 0), box(0.22, 0.03, 0.03, 0x5d6168, 0.1, 1.04, 0), mesh(new THREE.SphereGeometry(0.07, 8, 6), lampMat, 0.2, 1.0, 0)); g.position.set(x, TOP, z); g.rotation.y = -RANG - Math.PI / 2; zoneInd.add(g); });
const lampLights = [lampPos[0], lampPos[2], lampPos[4]].map(([x, z]) => { const l = new THREE.PointLight(0xffd9a0, 0, 7, 1.6); l.position.set(x, TOP + 1.2, z); island.add(l); return l; });

/* 高壓電塔（嫌惡設施）：島上一座、外海一座，電線相連 */
function makePylon() {
  const g = new THREE.Group(), c = 0x6e737a;
  g.add(cyl(0.05, 0.2, 3.3, 4, c, 0, 1.65, 0), box(1.5, 0.05, 0.05, c, 0, 2.5, 0), box(1.0, 0.05, 0.05, c, 0, 3.05, 0), box(0.5, 0.05, 0.5, c, 0, 0.9, 0));
  return g;
}
const PY1 = (() => { const [x, z] = P(0.56, -0.62); return [x, z]; })();
const pylon1 = makePylon(); pylon1.position.set(PY1[0], TOP, PY1[1]); pylon1.rotation.y = 0.5; spot(pylon1, 'pylon'); zoneInd.add(pop(pylon1, 0.85));
const pylon2 = makePylon(); pylon2.position.set(0, ISLET_TOP, 0); pylon2.rotation.y = 0.5; spot(pylon2, 'pylon'); isPylon.add(pylon2);
const wires = noRay(new THREE.Group()); wires.visible = false; scene.add(wires);
[[-0.7, 2.5], [0.7, 2.5], [0, 3.05]].forEach(([off, h]) => {
  const a = new THREE.Vector3(PY1[0] + Math.cos(0.5) * off, TOP + h, PY1[1] - Math.sin(0.5) * off), b = new THREE.Vector3(isPylon.position.x + Math.cos(0.5) * off, ISLET_TOP + h, isPylon.position.z - Math.sin(0.5) * off), pts = [];
  for (let i = 0; i <= 14; i++) { const u = i / 14, p = a.clone().lerp(b, u); p.y -= Math.sin(u * Math.PI) * 0.7; pts.push(p); }
  wires.add(noRay(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3a3f46 }))));
});

/* 車流 */
const cars = [[0xf75c2f, 1.5, 1], [0x00758d, 1.9, -1], [0xf2b93b, 1.2, 1], [0xfaf6ea, 1.7, -1], [0x3f9e78, 1.0, 1]].map(([c, sp, dir], i) => {
  const g = new THREE.Group(), bus = i === 4, L = bus ? 0.8 : 0.46;
  g.add(box(L, 0.16, 0.24, c, 0, 0.14, 0), box(L * (bus ? 0.96 : 0.55), bus ? 0.2 : 0.13, 0.22, bus ? WIN[1] : 0x2c3e50, bus ? 0 : -0.03, bus ? 0.3 : 0.27, 0));
  if (bus) g.add(box(L, 0.04, 0.24, c, 0, 0.42, 0));
  g.add(mesh(new THREE.SphereGeometry(0.035, 6, 4), lampMat, L / 2, 0.14, 0.08), mesh(new THREE.SphereGeometry(0.035, 6, 4), lampMat, L / 2, 0.14, -0.08));
  g.userData = { s: -RL + 1 + i * 1.9, sp: sp * 0.7, dir }; zoneInd.add(g); return g;
});
/* 環島道路上的車（靠右行駛，兩個方向） */
const ringCars = [[0x00758d, 1], [0xf4f0e6, 1], [0xf75c2f, -1], [0x00758d, -1]].map(([c, dir], i) => {
  const g = new THREE.Group();
  g.add(box(0.46, 0.16, 0.24, c, 0, 0.14, 0), box(0.25, 0.13, 0.22, 0x2c3e50, -0.03, 0.27, 0), mesh(new THREE.SphereGeometry(0.035, 6, 4), lampMat, 0.23, 0.14, 0.08), mesh(new THREE.SphereGeometry(0.035, 6, 4), lampMat, 0.23, 0.14, -0.08));
  g.userData = { a: i * 1.6, sp: 0.045 + i * 0.008, dir }; zoneInd.add(g); return g;
});

/* 行人 */
const people = [];
const HAIR = [0x2b2622, 0x4a3426, 0x6b4a33, 0x1d1a16, 0x8d8a85, 0x3a2a20];
[0xf75c2f, 0x00758d, 0x3f9e78, 0x00758d, 0xf2b93b, 0xc0392b, 0x3b4a5a, 0xf29e4c, 0x5fa8d3, 0xd97aa6, 0x6aa84f, 0xb5651d, 0x4a6fa5, 0xe07a5f, 0x8a6bb5, 0x3f8f7a, 0xd4a24c, 0x3f5f7a].forEach((c, i) => {
  /* 豆子人：沒有腳（比較可愛），有小手、頭髮、眼睛、腮紅；有些戴帽子或背包 */
  const g = new THREE.Group(), s = 0.85 + rand() * 0.3, hair = HAIR[i % HAIR.length];
  const torso = mesh(new THREE.CapsuleGeometry(0.13, 0.26, 6, 16), M(c), 0, 0.27, 0);
  [-1, 1].forEach(sd => { const a = mesh(new THREE.SphereGeometry(0.046, 12, 9), M(c), sd * 0.145, 0.03, 0); a.scale.set(0.85, 1.3, 0.85); a.rotation.z = sd * 0.25; torso.add(a); });
  if (i % 4 === 2) torso.add(mesh(new THREE.BoxGeometry(0.16, 0.18, 0.08), M(0x7a5a3a), 0, 0.03, -0.14));
  const head = new THREE.Group(); head.position.y = 0.6;
  head.add(mesh(new THREE.SphereGeometry(0.12, 22, 16), M(0xf5d2b8), 0, 0, 0));
  const hairCap = mesh(new THREE.SphereGeometry(0.126, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), M(hair), 0, 0.006, -0.012); hairCap.rotation.x = -0.32; head.add(hairCap);
  [-1, 1].forEach(sd => { const e = mesh(new THREE.SphereGeometry(0.015, 8, 6), M(0x22201d), sd * 0.042, -0.005, 0.108); e.castShadow = false; head.add(e); const ck = mesh(new THREE.SphereGeometry(0.019, 8, 6), M(0xf2a3a0), sd * 0.07, -0.04, 0.094); ck.scale.set(1, 0.6, 0.4); ck.castShadow = false; head.add(ck); });
  if (i % 5 === 1) { head.add(mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.07, 18), M(0xfaf6ea), 0, 0.1, 0), mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 20), M(0xfaf6ea), 0, 0.065, 0)); }
  g.add(torso, head);
  g.scale.setScalar(s);
  g.userData = { person: true, onRoad: i >= 9, a: rand() * TAU, s: (rand() - 0.5) * 10, dir: rand() < 0.5 ? 1 : -1, sp: 0.5 + rand() * 0.5, wait: rand() * 2, ph: rand() * 6, jump: 0, side: rand() < 0.5 ? 0.8 : -0.8, dodge: 0 };
  island.add(pop(g, 1.0 + i * 0.07)); people.push(g);
});

/* 樹（InstancedMesh）：依季節換色 */
const leafC = new THREE.MeshStandardMaterial({ color: 0x3f8f44, flatShading: false, roughness: 0.82 });
const leafR = new THREE.MeshStandardMaterial({ color: 0x6cc05a, flatShading: false, roughness: 0.82 });
const leafB = new THREE.MeshStandardMaterial({ color: 0xf6a9c4, flatShading: false, roughness: 0.82 });
const trees = [];
(function plantTrees() {
  const obst = [[0.9 * K, -0.9 * K, 1.6], [-3.2 * K, -1.9 * K, 1.8], [2.9 * K, 0.1 * K, 1.6], [1.9 * K, 3.1 * K, 1.6], [PARK[0], PARK[1], 1.0], [PARK[0] + 1.2, PARK[1] - 0.9, 0.8], [HILL[0], HILL[1], 0.55], [PY1[0], PY1[1], 0.6]];
  [-1.9, -1.0, -0.1, 0.8].forEach(s => { const [x, z] = roadPt(s, 1.5); obst.push([x, z, 0.85]); });
  { const [x, z] = P(TRAM_T - 0.055, STA); obst.push([x, z, 1.2]); }
  obst.push(...extra.map(([x, z, r]) => [x, z, r * 1.12]));
  for (let i = 0; i < pathPts.length; i += 2) obst.push([pathPts[i][0], pathPts[i][1], 0.45]);
  const ok = (x, z) => { const t = tOf(x, z); if (t > 0.9 || Math.abs(t - TRAM_T) < 0.05 || Math.abs(t - WALK_T) < 0.062) return false; if (roadDist(x, z) < 1.15 && Math.abs((x - RC[0]) * RU[0] + (z - RC[1]) * RU[1]) < 8.2 * K + 0.4) return false; return !obst.some(([ox, oz, r]) => Math.hypot(x - ox, z - oz) < r) && !trees.some(tr => Math.hypot(x - tr.x, z - tr.z) < 0.62); };
  const add = (x, z, kind) => trees.push({ x, z, y: groundY(x, z), s: 0.8 + rand() * 0.55, kind, ph: rand() * 6, rot: rand() * 6, delay: 0.3 + rand() * 1.6 });
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.3, x = PARK[0] + Math.cos(a) * 1.45, z = PARK[1] + Math.sin(a) * 1.45; if (ok(x, z)) add(x, z, rand() < 0.5 ? 'b' : 'r'); }
  let guard = 0;
  while (trees.length < 116 && guard++ < 9000) {
    const [x, z] = P(0.08 + rand() * 0.8, rand() * TAU); if (!ok(x, z)) continue;
    const nearHill = Math.hypot(x - HILL[0], z - HILL[1]) < 2.3;
    add(x, z, rand() < (nearHill ? 0.85 : 0.28) ? 'c' : rand() < 0.38 ? 'b' : 'r');
  }
})();
const nC = trees.filter(t => t.kind === 'c').length, nR = trees.filter(t => t.kind === 'r').length, nB = trees.filter(t => t.kind === 'b').length;
const trunkGeo = new THREE.CylinderGeometry(0.06, 0.1, 0.55, 10).translate(0, 0.27, 0), coneGeo = new THREE.ConeGeometry(0.42, 0.95, 18).translate(0, 0.47, 0), roundGeo = new THREE.IcosahedronGeometry(0.5, 2);
const imTrunk = noRay(new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.85 }), trees.length));
const imCone = noRay(new THREE.InstancedMesh(coneGeo, leafC, Math.max(1, nC * 2))), imRound = noRay(new THREE.InstancedMesh(roundGeo, leafR, Math.max(1, nR))), imBloom = noRay(new THREE.InstancedMesh(roundGeo, leafB, Math.max(1, nB)));
[imTrunk, imCone, imRound, imBloom].forEach(m => { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; island.add(m); });
const dummy = new THREE.Object3D();
function updateTrees(T, popT) {
  let ic = 0, ir = 0, ib = 0;
  const hide = walk?.active ? walk.treeHidden : null;
  trees.forEach((t, i) => {
    /* 走進島上時，擋住鏡頭的樹縮小讓開（u.hide 逐格趨近，不會突然消失） */
    t.hide = lerp(t.hide || 0, hide && hide(t.x, t.z) ? 1 : 0, 0.2);
    const k = popT < 0 ? 0 : easeBack(clamp((popT - t.delay) / 0.6)), s = Math.max(0.0001, t.s * k * (1 - t.hide * 0.92)), sw = Math.sin(T * 1.2 + t.ph) * 0.045;
    dummy.position.set(t.x, t.y - 0.03, t.z); dummy.rotation.set(sw, t.rot, sw * 0.7); dummy.scale.setScalar(s); dummy.updateMatrix(); imTrunk.setMatrixAt(i, dummy.matrix);
    if (t.kind === 'c') {
      dummy.position.y = t.y + 0.38 * s; dummy.updateMatrix(); imCone.setMatrixAt(ic++, dummy.matrix);
      dummy.position.y = t.y + 0.85 * s; dummy.scale.setScalar(s * 0.7); dummy.updateMatrix(); imCone.setMatrixAt(ic++, dummy.matrix);
    } else {
      dummy.position.y = t.y + 0.8 * s; dummy.scale.set(s * 1.05, s * 0.92, s * 1.05); dummy.updateMatrix();
      if (t.kind === 'r') imRound.setMatrixAt(ir++, dummy.matrix); else imBloom.setMatrixAt(ib++, dummy.matrix);
    }
  });
  [imTrunk, imCone, imRound, imBloom].forEach(m => m.instanceMatrix.needsUpdate = true);
}
updateTrees(0, -1);

/* ============================================================
   03 市場潮位：棧橋、潮位站、浮標、躍出水面的魚、漁船
   ============================================================ */
curLayer = 'market';
const zoneMarket = grp('market'); island.add(zoneMarket);
const TM = 2.75, pA = P(0.93, TM), pB = P(1.25, TM), pLen = Math.hypot(pB[0] - pA[0], pB[1] - pA[1]), pDir = [(pB[0] - pA[0]) / pLen, (pB[1] - pA[1]) / pLen], pAng = Math.atan2(pDir[1], pDir[0]);
const pier = new THREE.Group(); pier.position.set(pA[0], 0, pA[1]); pier.rotation.y = -pAng;
pier.add(box(pLen + 0.3, 0.07, 0.75, 0xa98562, pLen / 2 - 0.1, 0.36, 0));
for (let x = 0.2; x < pLen; x += 0.7) { pier.add(cyl(0.05, 0.05, 2.0, 5, 0x7a5a3a, x, -0.6, 0.33), cyl(0.05, 0.05, 2.0, 5, 0x7a5a3a, x, -0.6, -0.33), box(0.04, 0.3, 0.04, 0x7a5a3a, x, 0.54, 0.35)); }
pier.add(box(pLen, 0.03, 0.03, 0x7a5a3a, pLen / 2, 0.68, 0.35));
pier.children.forEach(c => { c.userData.walk = true; });   /* 走進島上：木板、樁、欄杆不算障礙 */
const gaugeG = new THREE.Group(); gaugeG.position.set(pLen + 0.25, 0, 0);
gaugeG.add(cyl(0.5, 0.56, 0.5, 8, 0x8a8f96, 0, 0.1, 0), cyl(0.36, 0.36, 3.1, 14, 0xffffff, 0, 1.75, 0, { transparent: true, opacity: 0.32, roughness: 0.15 }), cyl(0.42, 0.42, 0.1, 14, 0x3b4a5a, 0, 3.33, 0), cone(0.3, 0.35, 8, 0xf75c2f, 0, 3.55, 0));
const tideGeo = new THREE.CylinderGeometry(0.27, 0.27, 2.9, 14).translate(0, 1.45, 0);
const tideFill = mesh(tideGeo, M(0x3f9e78, { emissive: 0x1c5c48, emissiveIntensity: 0.5 }), 0, 0.36, 0); tideFill.scale.y = 0.4;
const tideFloat = ball(0.2, 0xf29e4c, 0, 1.5, 0, { emissive: 0xa85a10, emissiveIntensity: 0.4 });
gaugeG.add(tideFill, tideFloat);
for (let i = 0; i < 7; i++) gaugeG.add(box(i % 2 ? 0.14 : 0.24, 0.035, 0.035, 0x4a443c, -0.47, 0.5 + i * 0.44, 0));
pier.add(gaugeG); spot(pier, 'gauge'); zoneMarket.add(pop(pier, 0.4));
(function hut() {
  const x = pA[0] - pDir[0] * 1.0, z = pA[1] - pDir[1] * 1.0, g = new THREE.Group();
  g.add(box(0.8, 0.6, 0.65, 0xfaf6ea, 0, 0.3, 0), box(0.95, 0.07, 0.8, 0x3f9e78, 0, 0.64, 0), box(0.34, 0.02, 0.3, 0x2c3e50, 0.15, 0.7, 0.1, { metalness: 0.6, roughness: 0.3 }), cyl(0.015, 0.015, 0.8, 4, 0x6e737a, -0.3, 1.05, -0.2), box(0.26, 0.3, 0.04, WIN[1], 0, 0.32, 0.34));
  g.position.set(x, groundY(x, z), z); g.rotation.y = -pAng + Math.PI / 2; zoneMarket.add(pop(g, 0.5));
})();
const buoys = [[-14.2 * K, -3 * K, 0xf75c2f], [9.8 * K, 12.6 * K, 0xf2b93b], [15.4 * K, -2.4 * K, 0x3f9e78]].map(([x, z, c]) => {
  const g = grp('market');
  g.add(cyl(0.34, 0.26, 0.4, 8, c, 0, 0.05, 0), cyl(0.04, 0.04, 0.9, 5, 0xffffff, 0, 0.65, 0), mesh(new THREE.SphereGeometry(0.1, 8, 6), lampMat, 0, 1.12, 0));
  g.position.set(x, -4, z); g.userData.ph = rand() * 6; spot(g, 'buoy'); scene.add(g); foamRing(x, z, 0.5); return g;
});
const fishes = [0, 1].map(i => { const g = grp('market'); g.add(mesh(new THREE.ConeGeometry(0.12, 0.5, 5).rotateZ(-Math.PI / 2), M(0x9fc4d8, { metalness: 0.4, roughness: 0.3 })), mesh(new THREE.ConeGeometry(0.12, 0.2, 4).rotateZ(Math.PI / 2), M(0x7fa6bd), -0.3, 0, 0)); g.visible = false; g.userData = { next: 4 + i * 5, u: -1, base: [0, 0], ang: 0 }; scene.add(g); return g; });
function makeBoat(c) { const g = new THREE.Group(); g.add(box(0.9, 0.2, 0.36, c, 0, 0.08, 0), cone(0.18, 0.36, 4, c, 0.6, 0.08, 0).rotateZ(-Math.PI / 2), box(0.3, 0.26, 0.26, 0xfaf6ea, -0.15, 0.3, 0), mesh(new THREE.SphereGeometry(0.05, 6, 4), lampMat, -0.15, 0.48, 0)); return g; }
const boats = [[-14.8 * K, 8.6 * K, 0x00758d, 0.6], [-16.6 * K, 2.4 * K, 0xc0392b, -1.2]].map(([x, z, c, r]) => { const g = makeBoat(c); g.userData = { layer: 'market', ph: rand() * 6, r }; spot(g, 'boat'); g.position.set(x, -4, z); g.rotation.y = r; scene.add(g); return g; });

/* ============================================================
   02 國際海象：貨櫃輪、油輪、帆船、客機、海流箭頭
   ============================================================ */
curLayer = 'intl';
const zoneIntl = grp('intl'); scene.add(zoneIntl);
function hullGeo(L, W, H) { const s = new THREE.Shape(); s.moveTo(-L, -W * 0.85); s.lineTo(L * 0.55, -W); s.lineTo(L, 0); s.lineTo(L * 0.55, W); s.lineTo(-L, W * 0.85); s.lineTo(-L * 1.08, 0); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false }).rotateX(-Math.PI / 2); }
const ship = new THREE.Group();
ship.add(mesh(hullGeo(2.4, 0.72, 0.9), M(0x2f3e4e), 0, -0.3, 0), mesh(hullGeo(2.42, 0.74, 0.3), M(0xb5352a), 0, -0.45, 0), box(4.3, 0.04, 1.3, 0x6b7680, -0.2, 0.61, 0));
const contColors = [0xf75c2f, 0xf2b93b, 0x3f9e78, 0x00758d, 0x00758d, 0xfaf6ea, 0xc0392b];
for (let c = 0; c < 5; c++) for (let r = 0; r < 3; r++) { const n = 1 + Math.floor(rand() * 3); for (let l = 0; l < n; l++) ship.add(box(0.6, 0.32, 0.34, contColors[Math.floor(rand() * contColors.length)], -1.2 + c * 0.64, 0.79 + l * 0.33, -0.38 + r * 0.38)); }
ship.add(box(0.7, 1.25, 1.2, 0xfaf6ea, -2.0, 1.25, 0), box(0.72, 0.16, 1.22, WIN[1], -2.0, 1.6, 0), box(0.9, 0.06, 1.35, 0xfaf6ea, -2.0, 1.9, 0), cyl(0.14, 0.18, 0.6, 8, 0xf75c2f, -2.15, 2.2, 0), mesh(new THREE.SphereGeometry(0.05, 6, 4), lampMat, 2.2, 0.75, 0));
const puffs = Array.from({ length: 6 }, () => { const p = noRay(new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), basic(0xffffff, 0.4))); ship.add(p); return p; });
ship.position.set(0, -4, 0); spot(ship, 'ship'); zoneIntl.add(ship);
const SHIP = { rx: 22.5 * K, rz: 19.5 * K, a: 0.9, w: 0.05 };
let shipSteerPrev = null;
const wakes = Array.from({ length: 9 }, () => { const m = noRay(new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 20).rotateX(-Math.PI / 2), basic(0xffffff, 0.4))); scene.add(m); return m; });
const tanker = new THREE.Group();
tanker.add(mesh(hullGeo(3.0, 0.8, 0.8), M(0x4a2f2a), 0, -0.3, 0), mesh(hullGeo(3.02, 0.82, 0.28), M(0x7a1f1f), 0, -0.45, 0), box(5.2, 0.05, 1.4, 0x8a4a3a, -0.3, 0.52, 0));
for (let i = 0; i < 4; i++) tanker.add(mesh(new THREE.SphereGeometry(0.55, 10, 8, 0, TAU, 0, Math.PI / 2), M(0xf2efe6), -1.2 + i * 1.05, 0.52, 0));
tanker.add(box(0.7, 1.1, 1.3, 0xfaf6ea, -2.6, 1.05, 0), box(0.72, 0.14, 1.32, WIN[0], -2.6, 1.35, 0), cyl(0.12, 0.15, 0.5, 8, 0x2f3e4e, -2.75, 1.85, 0));
tanker.position.y = -4; spot(tanker, 'tanker'); zoneIntl.add(tanker);
const TANK = { rx: 35 * K, rz: 30 * K, a: 3.6, w: -0.024 };
const sails = [[5.8 * K, 13.4 * K, 0xffffff], [-7.8 * K, -13.8 * K, 0xffe9c2]].map(([x, z, c]) => {
  const g = new THREE.Group(), sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0, 1.5); sh.lineTo(0.75, 0.1); sh.closePath();
  g.add(box(0.95, 0.16, 0.32, 0x9a7b55, 0, 0.05, 0), cyl(0.02, 0.02, 1.7, 5, 0x6b5a45, 0, 0.9, 0), new THREE.Mesh(new THREE.ShapeGeometry(sh), M(c, { side: THREE.DoubleSide })).translateY(0.2).translateX(0.04));
  g.userData = { ph: rand() * 6, c: [x, z] }; g.position.set(x, -4, z); zoneIntl.add(g); return g;
});
const plane = new THREE.Group(); plane.rotation.order = 'YXZ';
plane.add(mesh(new THREE.CapsuleGeometry(0.14, 1.2, 3, 8).rotateZ(Math.PI / 2), M(0xfaf6ea)), box(0.36, 0.04, 1.9, 0xfaf6ea, 0.05, 0, 0), box(0.2, 0.03, 0.7, 0xfaf6ea, -0.62, 0.05, 0), box(0.24, 0.32, 0.03, 0xf75c2f, -0.64, 0.2, 0));
spot(plane, 'plane'); zoneIntl.add(plane);
const TRAIL_N = 70, trailPos = new Float32Array(TRAIL_N * 3);
const trail = noRay(new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(trailPos, 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })));
trail.frustumCulled = false; scene.add(trail); let trailInit = false;
const currents = new THREE.Group(); zoneIntl.add(currents);
(function () {
  const sh = new THREE.Shape(); sh.moveTo(0.34, 0); sh.lineTo(-0.2, 0.24); sh.lineTo(-0.04, 0); sh.lineTo(-0.2, -0.24); sh.closePath();
  const geo = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), m = basic(0xe6f8ff, 0.55);
  [[15.2, 0.2, 22], [18.6, -0.15, 28], [25.5, 0.1, 38]].forEach(([r, sp, n]) => {
    const ring = new THREE.Group(); ring.userData.sp = sp;
    for (let i = 0; i < n; i++) { const a = i / n * TAU, c = noRay(new THREE.Mesh(geo, m)); c.position.set(Math.cos(a) * r * K, 0, Math.sin(a) * r * K); c.rotation.y = -(a + Math.sign(sp) * Math.PI / 2); ring.add(c); }
    currents.add(ring);
  });
})();

/* ============================================================
   01 政策氣候：雲、雨、熱氣球、山頂風向站、風力機
   ============================================================ */
curLayer = 'policy';
const zonePolicy = grp('policy'); scene.add(zonePolicy);
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: false, roughness: 0.95, emissive: 0xffffff, emissiveIntensity: 0.22 });
const clouds = Array.from({ length: 10 }, (_, i) => {
  const g = new THREE.Group(), n = 4 + Math.floor(rand() * 3);
  for (let j = 0; j < n; j++) { const s = mesh(new THREE.IcosahedronGeometry(0.75 + rand() * 0.6, 1), cloudMat, (j - n / 2) * 0.95 + rand() * 0.3, rand() * 0.35, (rand() - 0.5) * 0.9); s.scale.y = 0.78; s.castShadow = i < 3; s.receiveShadow = false; g.add(s); }
  g.position.set(-28 + rand() * 56, i === 0 ? 11 : 12.5 + rand() * 5, i === 0 ? -1.5 : -22 + rand() * 38);
  g.userData = { sp: 0.22 + rand() * 0.3, s: i === 0 ? 0.95 : 0.65 + rand() * 0.45, ph: rand() * 6 }; g.scale.setScalar(0.001); zonePolicy.add(g); return g;
});
const RAIN_N = 160, rainPos = new Float32Array(RAIN_N * 6), rainSeed = Array.from({ length: RAIN_N }, () => [(rand() - 0.5) * 3.4, (rand() - 0.5) * 2.2, rand()]);
const rain = noRay(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(rainPos, 3)), new THREE.LineBasicMaterial({ color: 0xcfe2ff, transparent: true, opacity: 0 })));
rain.frustumCulled = false; scene.add(rain);

const balloon = new THREE.Group();
(function () {
  let g = new THREE.SphereGeometry(1.05, 36, 24); g.computeVertexNormals(); g = g.toNonIndexed();
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c1 = new THREE.Color(0xd8452c), c2 = new THREE.Color(0xfff2dc), c3 = new THREE.Color(0xd8452c);
  for (let f = 0; f < p.count; f += 3) { const a = Math.atan2((p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2)) / 3, (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3), k = Math.floor((a + Math.PI) / TAU * 12) % 2, c = k === 0 ? c1 : c2; for (let v = 0; v < 3; v++) { col[(f + v) * 3] = c.r; col[(f + v) * 3 + 1] = c.g; col[(f + v) * 3 + 2] = c.b; } }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const env = mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); env.scale.y = 1.15;
  layerMats.policy.add(env.material); env.material.userData.e0 = new THREE.Color(0);
  balloon.add(env, cyl(0.5, 0.2, 0.7, 10, 0xd8452c, 0, -1.3, 0));
  /* 吊籃：藤編（上下兩道深色編帶）、皮革包邊，外面掛沙包；搭上去時小人站在裡面 */
  balloon.add(box(0.6, 0.32, 0.6, 0xb08a5a, 0, -2.32, 0), box(0.64, 0.05, 0.64, 0x6e4a2e, 0, -2.16, 0), box(0.62, 0.04, 0.62, 0x8a6740, 0, -2.4, 0));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; balloon.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), M(0xcfc3a6), Math.cos(a) * 0.36, -2.3, Math.sin(a) * 0.36)); }
  balloon.add(cyl(0.06, 0.06, 0.08, 10, 0x3b3f46, 0, -1.68, 0));
  [[-.26, -.26], [.26, -.26], [-.26, .26], [.26, .26]].forEach(([x, z]) => { const r = cyl(0.008, 0.008, 0.6, 3, 0x4a443c, x * 0.78, -1.88, z * 0.78); r.rotation.set(z * 0.35, 0, -x * 0.35); balloon.add(r); });
})();
const flame = noRay(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 6), basic(0xffb347, 0.9))); flame.position.y = -1.6; balloon.add(flame);
const BALLOON = new THREE.Vector3(-2.6 * K, 10.4, -1.8 * K); balloon.position.copy(BALLOON); balloon.scale.setScalar(0.001); spot(balloon, 'balloon'); zonePolicy.add(balloon);

const station = grp('policy'), HY = groundY(HILL[0], HILL[1]);
station.add(cyl(0.34, 0.4, 0.3, 8, 0xfaf6ea, 0, 0.15, 0), mesh(new THREE.SphereGeometry(0.3, 10, 6, 0, TAU, 0, Math.PI / 2), M(0xdfe8f0), 0, 0.3, 0), cyl(0.03, 0.04, 1.9, 6, 0x8a8f96, 0.5, 0.95, 0));
const vaneHead = new THREE.Group(); vaneHead.position.set(0.5, 1.95, 0);
vaneHead.add(cone(0.11, 0.36, 6, 0xf2b93b, 0.42, 0, 0).rotateZ(-Math.PI / 2), box(0.72, 0.035, 0.035, 0xf2b93b, 0, 0, 0), box(0.04, 0.26, 0.2, 0xf2b93b, -0.36, 0, 0));
const cups = new THREE.Group(); cups.position.set(0.5, 1.55, 0);
for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; cups.add(box(0.26, 0.02, 0.02, 0x8a8f96, Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13).rotateY(-a), mesh(new THREE.SphereGeometry(0.055, 6, 5), M(0xf75c2f), Math.cos(a) * 0.27, 0, Math.sin(a) * 0.27)); }
station.add(vaneHead, cups); station.position.set(HILL[0], HY - 0.02, HILL[1]); spot(station, 'vane'); island.add(pop(station, 0.9));
const turbines = [[-0.8, 0.2, 0], [0.6, -0.7, 1.1], [0.5, 0.9, 2.3]].map(([x, z, ph]) => {
  const g = grp('policy'); g.add(cyl(0.04, 0.08, 2.4, 6, 0xfaf6ea, 0, 1.2, 0), box(0.2, 0.14, 0.3, 0xfaf6ea, 0, 2.42, 0));
  const bl = new THREE.Group(); bl.position.set(0, 2.42, 0.2); for (let i = 0; i < 3; i++) { const b = box(0.07, 1.0, 0.025, 0xffffff, 0, 0.5, 0), h = new THREE.Group(); h.rotation.z = i / 3 * TAU + ph; h.add(b); bl.add(h); }
  g.add(bl); g.position.set(x, ISLET_TOP, z); g.rotation.y = 0.9; g.userData.bl = bl; spot(g, 'turbine'); isTurb.add(g); return g;
});
curLayer = null;

/* ============================================================
   燈塔（每日觀測）、飛鳥、棕櫚
   ============================================================ */
const lighthouse = new THREE.Group(); lighthouse.userData.href = '/daily';
for (let i = 0; i < 5; i++) lighthouse.add(cyl(0.36 - i * 0.04, 0.4 - i * 0.04, 0.5, 10, i % 2 ? 0xf75c2f : 0xfaf6ea, 0, 0.25 + i * 0.5, 0));
lighthouse.add(cyl(0.34, 0.34, 0.06, 10, 0x3b4a5a, 0, 2.53, 0), mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 8), new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 1.6 }), 0, 2.73, 0), cone(0.3, 0.3, 8, 0x3b4a5a, 0, 3.05, 0), box(0.5, 0.4, 0.5, 0xfaf6ea, 0.6, 0.2, 0.2), cone(0.42, 0.25, 4, 0xf75c2f, 0.6, 0.52, 0.2).rotateY(Math.PI / 4));
const beam = new THREE.Group(); beam.position.y = 2.73;
const beamMat = basic(0xfff1c0, 0.08, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
[1, -1].forEach(s => { const c = noRay(new THREE.Mesh(new THREE.ConeGeometry(0.75, 7, 14, 1, true).rotateZ(s * Math.PI / 2).translate(-s * 3.5, 0, 0), beamMat)); beam.add(c); });
lighthouse.add(beam); lighthouse.position.set(0, ISLET_TOP, 0); isLH.add(lighthouse);
(function palm() { for (let k = 0; k < 2; k++) { const g = new THREE.Group(); g.add(cyl(0.05, 0.08, 1.3, 5, 0x9a7b55, 0, 0.65, 0)); for (let i = 0; i < 6; i++) { const l = cone(0.12, 0.9, 4, 0x4da043, 0, 0, 0); l.rotation.z = Math.PI / 2 + 0.5; const h = new THREE.Group(); h.position.y = 1.3; h.rotation.y = i / 6 * TAU; l.position.x = 0.36; h.add(l); g.add(h); } g.position.set(k ? 0.5 : -0.3, ISLET_TOP, k ? -0.2 : 0.3); g.rotation.z = k ? 0.12 : -0.1; isPalm.add(g); } })();
/* 海鷗：黏土風，圓身、黃嘴、灰翼尖，繞著島低空盤旋 */
const gullW = new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.7 }), gullG = new THREE.MeshStandardMaterial({ color: 0x8d969f, roughness: 0.7 });
const gullY = new THREE.MeshStandardMaterial({ color: 0xf2b632, roughness: 0.6 }), gullK = new THREE.MeshStandardMaterial({ color: 0x22201d, roughness: 0.5 });
const gullSph = new THREE.SphereGeometry(1, 18, 12);
const blob = (mat, sx, sy, sz, x = 0, y = 0, z = 0) => { const o = noRay(new THREE.Mesh(gullSph, mat)); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; return o; };
const birds = Array.from({ length: 6 }, (_, i) => {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const beak = noRay(new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 12).rotateZ(-Math.PI / 2), gullY)); beak.position.set(0.47, 0.06, 0);
  g.add(blob(gullW, 0.32, 0.16, 0.17), blob(gullW, 0.13, 0.12, 0.12, 0.3, 0.07, 0), beak,
    blob(gullK, 0.018, 0.018, 0.018, 0.38, 0.11, 0.08), blob(gullK, 0.018, 0.018, 0.018, 0.38, 0.11, -0.08), blob(gullW, 0.14, 0.03, 0.1, -0.34, 0.02, 0));
  const wing = sd => { const h = new THREE.Group(); h.position.set(0.02, 0.06, sd * 0.12); h.add(blob(gullW, 0.15, 0.03, 0.36, 0, 0, sd * 0.33), blob(gullG, 0.1, 0.028, 0.13, -0.03, 0, sd * 0.64)); return h; };
  const l = wing(1), r = wing(-1); g.add(l, r);
  g.userData = { l, r, off: i * 1.05 + rand() * 0.3, rad: (6.5 + (i % 3) * 1.8 + rand()) * K, h: 4.6 + rand() * 2.4, ph: rand() * 6 }; g.scale.setScalar(1.4); scene.add(g); return g;
});

/* 季節粒子：落花、落葉、雪 */
const PART_N = 340, partPos = new Float32Array(PART_N * 3), partSeed = new Float32Array(PART_N);
for (let i = 0; i < PART_N; i++) { const a = rand() * TAU, r = Math.sqrt(rand()) * 19; partPos[i * 3] = Math.cos(a) * r; partPos[i * 3 + 1] = rand() * 14; partPos[i * 3 + 2] = Math.sin(a) * r; partSeed[i] = rand() * 6; }
const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 2, 16, 16, 15); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.6, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const partMat = new THREE.PointsMaterial({ size: 0.13, map: dot, transparent: true, opacity: 0, depthWrite: false, color: 0xffc2d6 });
const parts = noRay(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(partPos, 3)), partMat)); parts.frustumCulled = false; scene.add(parts);

/* ============================================================
   標示（CSS2D）
   ============================================================ */
const pins = {};
function makePin(text, num, layer, parent, pos, cls = '', spotId = '') {
  const el = document.createElement('div'); el.className = 'pin ' + cls;
  el.innerHTML = num ? `<i class="dot" style="background:${(D.layers.find(l => l.id === layer) || {}).hex || '#e4572e'}"></i>${text}<span class="num">${num}</span>` : text;
  if (layer) { el.onclick = e => { e.stopPropagation(); API.spotClear(true); API.select(layer, true); }; pins[layer] = el; }
  if (spotId) { el.dataset.spot = spotId; el.onclick = e => { e.stopPropagation(); API.spot(spotId); }; }
  const o = new CSS2DObject(el); o.position.copy(pos); parent.add(o); return el;
}
makePin('政策氣候', '01', 'policy', balloon, new THREE.Vector3(0, 1.45, 0));
makePin('國際海象', '02', 'intl', ship, new THREE.Vector3(-0.4, 2.7, 0));
makePin('市場潮位', '03', 'market', gaugeG, new THREE.Vector3(0, 3.9, 0));
makePin('個別條件', '04', 'ind', tower, new THREE.Vector3(0, 7.1, 0));
makePin('每日觀測', '↗', null, lighthouse, new THREE.Vector3(0, 3.5, 0), 'link').onclick = () => { navigate('/daily'); };
makePin('都更工地', '', null, crane, new THREE.Vector3(0, 5.0, 0), 'small', 'site');
makePin('輕軌', '', null, tram[0], new THREE.Vector3(0, 0.8, 0), 'small', 'station');
makePin('高壓電塔', '', null, pylon1, new THREE.Vector3(0, 3.6, 0), 'small', 'pylon');
makePin('老公寓', '', null, apt, new THREE.Vector3(0, 3.2, 0), 'small', 'apt');
makePin('風向站', '', null, station, new THREE.Vector3(0.5, 2.5, 0), 'small', 'vane');
makePin('社會住宅', '', null, social, new THREE.Vector3(0, 4.2, 0), 'small', 'social');
makePin('科技廠辦', '', null, plant, new THREE.Vector3(0, 1.9, 0), 'small', 'plant');
makePin('貨櫃碼頭', '', null, port, new THREE.Vector3(0, 2.8, 0), 'small', 'port');
makePin('預售案', '', null, sales, new THREE.Vector3(1.55, 3.4, 0.1), 'small', 'presale');

/* ============================================================
   季節＝市場循環＝一天的光線
   ============================================================ */
/* 白天晚上：季節（市場）決定島上的季節，瀏覽者當地時間決定白天或晚上（18:00～隔天 6:00 是晚上）。
   網址加 ?night=1 或 ?night=0 可以強制切換，方便截圖與檢查。 */
function isNight() {
  try { const q = new URLSearchParams(location.search).get('night'); if (q === '1') return true; if (q === '0') return false; } catch {}
  const h = new Date().getHours(); return h >= 18 || h < 6;
}
const SEASON = {
  spring: { sunI: 2.0, hI: 1.05, glow: 0.05, lamp: 0, stars: 0, night: 0, exp: 1.02, cloud: 0xffffff, pN: 150, pCol: 0xffc2d6, pSize: 0.13, pFall: 0.45, pSway: 0.9, pOp: 0.85, rain: 0, vane: -0.6, tint: 0xffffff, dir: [14, 22, 10], top: 0x7cc4ee, hor: 0xfdf1f3, sun: 0xfff6ec, hSky: 0xe6f6fb, hG: 0x9cc58a, deep: 0x0089a7, shallow: 0x8edbdc, lC: 0x5dac81, lR: 0x86c166, lB: 0xf596aa },
  springN: { sunI: 0.9, hI: 1.0, glow: 1.5, lamp: 1.7, stars: 1, night: 1, exp: 1.25, cloud: 0x9fb2d0, pN: 150, pCol: 0xffc2d6, pSize: 0.13, pFall: 0.45, pSway: 0.9, pOp: 0.85, rain: 0, vane: -0.6, tint: 0xffffff, dir: [-9, 19, -7], top: 0x0e1d45, hor: 0x3a5a8a, sun: 0xb5c8ff, hSky: 0x7f97c8, hG: 0x4d5d78, deep: 0x0d3556, shallow: 0x2a6a86, lC: 0x5dac81, lR: 0x86c166, lB: 0xf596aa },
  summer: { sunI: 2.1, hI: 1.05, glow: 0.05, lamp: 0, stars: 0, night: 0, exp: 1.02, cloud: 0xffffff, pN: 0, pCol: 0xffffff, pSize: 0.1, pFall: 0.3, pSway: 0.5, pOp: 0, rain: 0, vane: 0.6, tint: 0xffffff, dir: [7, 26, 9], top: 0x4aa8e8, hor: 0xe6f5f7, sun: 0xfffbf2, hSky: 0xd8f0fb, hG: 0x91c07a, deep: 0x00758d, shallow: 0x7fd0d6, lC: 0x2f8a5a, lR: 0x5dac81, lB: 0x7cbf6a },
  summerN: { sunI: 0.9, hI: 1.0, glow: 1.5, lamp: 1.7, stars: 1, night: 1, exp: 1.25, cloud: 0x9fb2d0, pN: 0, pCol: 0xffffff, pSize: 0.1, pFall: 0.3, pSway: 0.5, pOp: 0, rain: 0, vane: 0.6, tint: 0xffffff, dir: [-9, 19, -7], top: 0x0e1d45, hor: 0x3a5a8a, sun: 0xb5c8ff, hSky: 0x7f97c8, hG: 0x4d5d78, deep: 0x0d3556, shallow: 0x2a6a86, lC: 0x2f8a5a, lR: 0x5dac81, lB: 0x7cbf6a },
  autumn: { sunI: 1.9, hI: 1.05, glow: 0.15, lamp: 0, stars: 0, night: 0, exp: 1.02, cloud: 0xffffff, pN: 170, pCol: 0xf9a03f, pSize: 0.15, pFall: 0.6, pSway: 1.4, pOp: 0.9, rain: 0, vane: 2.0, tint: 0xfff6e2, dir: [18, 14, 8], top: 0x6ab0e0, hor: 0xffeccf, sun: 0xffe2b0, hSky: 0xfdebd3, hG: 0xb9b070, deep: 0x0089a7, shallow: 0x86d0c8, lC: 0x6a9a4a, lR: 0xffb11b, lB: 0xf75c2f },
  autumnN: { sunI: 0.9, hI: 1.0, glow: 1.5, lamp: 1.7, stars: 1, night: 1, exp: 1.25, cloud: 0x9fb2d0, pN: 170, pCol: 0xf9a03f, pSize: 0.15, pFall: 0.6, pSway: 1.4, pOp: 0.9, rain: 0, vane: 2.0, tint: 0xfff6e2, dir: [-9, 19, -7], top: 0x0e1d45, hor: 0x3a5a8a, sun: 0xb5c8ff, hSky: 0x7f97c8, hG: 0x4d5d78, deep: 0x0d3556, shallow: 0x2a6a86, lC: 0x6a9a4a, lR: 0xffb11b, lB: 0xf75c2f },
  winter: { sunI: 1.8, hI: 1.15, glow: 0.05, lamp: 0, stars: 0, night: 0, exp: 1.05, cloud: 0xffffff, pN: 300, pCol: 0xffffff, pSize: 0.11, pFall: 1.0, pSway: 0.6, pOp: 0.95, rain: 0, vane: 3.4, tint: 0xf4fbff, dir: [-9, 19, -7], top: 0x8fc3e6, hor: 0xf3f8fb, sun: 0xfffaf2, hSky: 0xeef6fb, hG: 0xb8c8c8, deep: 0x2a7fa0, shallow: 0x9fd8e0, lC: 0x4f8f7a, lR: 0xcfe3e0, lB: 0xffffff },
  winterN: { sunI: 0.9, hI: 1.0, glow: 1.5, lamp: 1.7, stars: 1, night: 1, exp: 1.25, cloud: 0x9fb2d0, pN: 300, pCol: 0xffffff, pSize: 0.11, pFall: 1.0, pSway: 0.6, pOp: 0.95, rain: 0, vane: 3.4, tint: 0xf4fbff, dir: [-9, 19, -7], top: 0x0e1d45, hor: 0x3a5a8a, sun: 0xb5c8ff, hSky: 0x7f97c8, hG: 0x4d5d78, deep: 0x0d3556, shallow: 0x2a6a86, lC: 0x4f8f7a, lR: 0xc3d6d2, lB: 0xe6eeee },
};
const COL_KEYS = ['top', 'hor', 'sun', 'hSky', 'hG', 'deep', 'shallow', 'tint', 'lC', 'lR', 'lB', 'cloud', 'pCol'], NUM_KEYS = ['sunI', 'hI', 'glow', 'lamp', 'stars', 'night', 'exp', 'pSize', 'pFall', 'pSway', 'pOp', 'rain'];
const cur = {}, tgt = {}; let target = SEASON.spring, tideLevel = 0.4, policyGauge = 45, seasonInit = false;
COL_KEYS.forEach(k => { cur[k] = new THREE.Color(SEASON.spring[k]); tgt[k] = new THREE.Color(SEASON.spring[k]); });
NUM_KEYS.forEach(k => cur[k] = SEASON.spring[k]);
cur.dir = new THREE.Vector3(...SEASON.spring.dir).normalize(); tgt.dir = cur.dir.clone(); cur.vane = -0.6; cur.pN = 150;
VI.onSeason((s, data) => {
  target = SEASON[s + (isNight() ? 'N' : '')] || SEASON[s] || SEASON.spring; tideLevel = data.tide; policyGauge = data.gauges[1];
  COL_KEYS.forEach(k => tgt[k].setHex(target[k])); tgt.dir.set(...target.dir).normalize();
  if (!seasonInit) { seasonInit = true; COL_KEYS.forEach(k => cur[k].copy(tgt[k])); NUM_KEYS.forEach(k => cur[k] = target[k]); cur.dir.copy(tgt.dir); cur.vane = target.vane; seaY = -0.3 + tideLevel * 0.5; }
});

/* ============================================================
   互動：點選、滑過、鏡頭
   ============================================================ */
const VIEW = {
  ind: { pos: [12.5 * K, 9.5 * K, 15.5 * K], target: [0.4, 1.7, 0.6] },
  market: { pos: [pB[0] + pDir[0] * 9.5 + pDir[1] * 6, 6.2, pB[1] + pDir[1] * 9.5 - pDir[0] * 6], target: [pB[0] - pDir[0] * 0.5, 1.2, pB[1] - pDir[1] * 0.5] },
  intl: { pos: [27.5 * K, 8.5, 22.5 * K], target: [12.5 * K, 0.8, 7.5 * K] },
  policy: { pos: [13 * K, 16.5, 17.5 * K], target: [-1.5 * K, 8.2, -2.4 * K] }
};
const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
function pick(e) {
  const r = renderer.domElement.getBoundingClientRect();
  pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(scene.children, true)[0];
  if (!hit) return null;
  let o = hit.object;
  if (o.userData.water) return { water: hit.point };
  while (o) { if (o.userData.person) return { person: o }; if (o.userData.href) return { href: o.userData.href }; if (o.userData.spot) return { spot: o.userData.spot, obj: o }; if (o.userData.layer) return { layer: o.userData.layer }; o = o.parent; }
  return { none: true };
}
let down = null, hover = null, lastMove = 0, hoverSpot = null, selSpot = null;
const hero = wrap.parentElement;
/* 滑鼠提示 */
const tip = document.createElement('div'); tip.className = 'scene-tip'; hero.appendChild(tip);
function showTip(p, e) {
  let t = '';
  if (p && introDone && !tour.on) { if (p.spot && D.spots && D.spots[p.spot]) t = '<b>' + D.spots[p.spot].t + '</b>點一下看勘查筆記'; else if (p.person) t = '<b>路人</b>點一下聽一句'; else if (p.href) t = '<b>燈塔</b>每日觀測'; }
  if (!t) { tip.classList.remove('on'); return; }
  const r = hero.getBoundingClientRect(); tip.innerHTML = t; tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top) + 'px'; tip.classList.add('on');
}
/* 定位圈：滑過是白圈，選取是橘圈 */
const ringGeo = new THREE.RingGeometry(0.9, 1, 56).rotateX(-Math.PI / 2);
const mkRing = (c, op) => { const m = noRay(new THREE.Mesh(ringGeo, basic(c, op, { depthTest: false, transparent: true }))); m.renderOrder = 6; m.visible = false; scene.add(m); return m; };
const ringHover = mkRing(0xffffff, 0.85), ringSel = mkRing(0xf75c2f, 0.95), ringSel2 = mkRing(0xf75c2f, 0.5);
const _box = new THREE.Box3(), _v = new THREE.Vector3(), _c = new THREE.Vector3();
function placeRing(ring, o, grow) {
  if (!o) { ring.visible = false; return; }
  const u = o.userData; o.getWorldPosition(_v);
  if (!u.ring) { _box.setFromObject(o); _box.getSize(_c); const r = Math.max(_c.x, _c.z) * 0.6 + 0.3; _box.getCenter(_c); u.ring = { r: Math.min(r, 4.2), ox: _c.x - _v.x, oz: _c.z - _v.z, oy: _box.min.y - _v.y }; }
  const s = u.ring.r * grow; ring.visible = true; ring.position.set(_v.x + u.ring.ox, Math.max(_v.y + u.ring.oy, seaY) + 0.07, _v.z + u.ring.oz); ring.scale.set(s, 1, s);
}
/* 點一下的回饋：物件彈一下 */
const pulses = [];
function pulse(o) { if (!popsDone || o.userData.pulse) return; o.userData.pulse = { t: 0, s: o.scale.clone() }; pulses.push(o); }
/* 點海面：水波一圈圈散開 */
const ripples = Array.from({ length: 9 }, () => { const m = noRay(new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40).rotateX(-Math.PI / 2), basic(0xffffff, 0.5))); m.visible = false; m.userData.t = 0; scene.add(m); return m; });
function ripple(pt) { let n = 0; for (const r of ripples) { if (r.userData.live) continue; r.userData.t = -n * 0.16; r.userData.live = true; r.position.set(pt.x, 0, pt.z); if (++n === 3) break; } }
/* 情境推演的場景效果（逐格趨近目標值） */
const FX0 = { tide: 0, rain: 0, wave: 1, ship: 1, cloud: 0, tram: 1, glow: 0 }, fx = { ...FX0 }, fxT = { ...FX0 }, STORM = new THREE.Color(0x77818f);
/* ============================================================
   島上的天氣（純粹好玩，跟市場季節無關）：每 3 分鐘換一次，晴、多雲、陣雨、起霧，慢慢過渡
   ============================================================ */
const WEATHERS = [
  { id: 'sunny', name: '晴', w: 0.6, cloud: 0, rain: 0, fog: 0, dim: 0 },
  { id: 'cloudy', name: '多雲', w: 0.26, cloud: 0.55, rain: 0, fog: 0.1, dim: 0.22 },
  { id: 'shower', name: '陣雨', w: 0.1, cloud: 0.9, rain: 1, fog: 0.25, dim: 0.38 },
  { id: 'foggy', name: '起霧', w: 0.04, cloud: 0.3, rain: 0, fog: 1, dim: 0.18 },
];
const wx = { cur: { cloud: 0, rain: 0, fog: 0, dim: 0 }, tgt: WEATHERS[0], next: 0, id: '' };
function pickWeather(first) {
  let r = Math.random(), w = WEATHERS[0];
  for (const x of WEATHERS) { if (r < x.w) { w = x; break; } r -= x.w; }
  if (first && w.id === 'shower' && Math.random() < 0.5) w = WEATHERS[0];   /* 第一次進來不要太常下雨 */
  wx.tgt = w; wx.id = w.id;
  document.dispatchEvent(new CustomEvent('island:weather', { detail: { id: w.id, name: w.name, night: isNight() } }));
}
/* 大範圍的雨：跟著鏡頭的焦點下，陣雨時整座島都在下 */
const WR_N = 700, wrPos = new Float32Array(WR_N * 6), wrSeed = Array.from({ length: WR_N }, () => [(Math.random() - 0.5) * 34, (Math.random() - 0.5) * 34, Math.random()]);
const wxRain = noRay(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(wrPos, 3)), new THREE.LineBasicMaterial({ color: 0xd6e6ff, transparent: true, opacity: 0, depthWrite: false })));
wxRain.frustumCulled = false; wxRain.visible = false; scene.add(wxRain);
const allFacts = () => D.facts.concat(KN.facts || []);
renderer.domElement.addEventListener('pointerdown', e => { if (walk?.active) return; down = [e.clientX, e.clientY]; showTip(null); });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || walk?.active) return; const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null; if (moved > 6 || tour.on) return;
  const p = pick(e); if (!p) return;
  if (p.person) { const f = allFacts(); VI.toast('路人說：' + f[Math.floor(Math.random() * f.length)], 3400); p.person.userData.jump = 1; }
  else if (p.href) navigate(p.href);
  else if (p.spot) API.spot(p.spot, p.obj);
  else if (p.layer) { API.spotClear(true); API.select(p.layer, true); }
  else { if (p.water) ripple(p.water); API.spotClear(); API.select(null); }
});
renderer.domElement.addEventListener('pointermove', e => {
  const now = performance.now(); if (now - lastMove < 70 || down || walk?.active) return; lastMove = now;
  const p = pick(e); hover = p && p.layer ? p.layer : null; hoverSpot = p && p.spot ? p.obj : null;
  renderer.domElement.style.cursor = p && (p.layer || p.person || p.href || p.spot) ? 'pointer' : 'grab';
  if (e.pointerType === 'mouse') showTip(p, e);
});
renderer.domElement.addEventListener('pointerleave', () => { hover = null; hoverSpot = null; showTip(null); });

let active = null, flewTo = false;
const API = {
  select(layer, openDrawer = false) {
    active = active === layer ? null : layer;
    Object.entries(pins).forEach(([k, el]) => el.classList.toggle('active', k === active));
    document.dispatchEvent(new CustomEvent('island:select', { detail: { layer: active } }));
    if (!tour.on && introDone) { if (active && VIEW[active]) { flyTo(VIEW[active].pos, VIEW[active].target, 1.6); flewTo = true; } else if (flewTo) { API.home(); flewTo = false; } }
    if (openDrawer && active) VI.openDrawer(active);
  },
  highlight(layer) { active = layer; Object.entries(pins).forEach(([k, el]) => el.classList.toggle('active', k === active)); },
  /* 勘查點：鏡頭靠過去、物件彈一下、通知頁面顯示筆記 */
  spot(id, obj) {
    if (walk?.active) { if (!walk.goTo(id)) VI.toast('這個在海上或天上，走不過去：按「起飛」就能飛過去。', 3200); return; }
    const list = spotObjs[id]; if (!list || !introDone || tour.on) return;
    const o = obj || list[0]; selSpot = o; pulse(o); Object.assign(fxT, FX0);
    if (active) { active = null; Object.values(pins).forEach(el => el.classList.remove('active')); document.dispatchEvent(new CustomEvent('island:select', { detail: { layer: null } })); }
    _box.setFromObject(o); _box.getCenter(_c);
    const dir = camera.position.clone().sub(controls.target); dir.y = 0; if (dir.lengthSq() < 0.01) dir.set(1, 0, 1); dir.normalize();
    const dist = clamp(Math.max(_box.max.x - _box.min.x, _box.max.y - _box.min.y, _box.max.z - _box.min.z) * 2.6, 12.5, 19);
    /* 說明卡會蓋住畫面下半，視線中心往下放一點，讓主角落在上半 */
    flyTo([_c.x + dir.x * dist, Math.max(_c.y, 0.5) + dist * 0.55, _c.z + dir.z * dist], [_c.x, Math.max(_c.y, 0.6) - dist * 0.13, _c.z], 1.5); flewTo = true;
    document.dispatchEvent(new CustomEvent('island:spot', { detail: { id } }));
  },
  spotClear(keepView) { if (!selSpot) return; selSpot = null; document.dispatchEvent(new CustomEvent('island:spot', { detail: { id: null } })); if (!keepView && flewTo && !active) { API.home(); flewTo = false; } },
  spotIds() { return Object.keys(spotObjs); },
  /* 情境推演：sc 是 data.js 的 scenarios 其中一筆，null 表示還原 */
  scenario(sc) {
    Object.assign(fxT, FX0, sc ? sc.fx : {}); if (!introDone || tour.on) return;
    if (sc) { API.spotClear(true); API.highlight(sc.layer); if (VIEW[sc.layer]) { const v = VIEW[sc.layer]; flyTo(v.pos, [v.target[0], v.target[1] - 2.2, v.target[2]], 1.8); flewTo = true; } }
    else { API.highlight(null); if (flewTo) { API.home(); flewTo = false; } }
  },
  labels(on) { labelWrap.classList.toggle('hidden', !on); },
  currents(on) { currents.visible = on; },
  pause(on) { paused = on; controls.autoRotate = !on && !tour.on && !reduceMotion; },
  bird() { flyTo([0.01, 52, 0.01], [0, 0, 0], 1.8); },
  home() { flyTo(HOME.toArray(), CENTER.toArray(), 1.8); },
  startTour() { if (!introDone) return; API.spotClear(true); Object.assign(fxT, FX0); hero.classList.add('touring'); tour.on = true; tour.i = -1; controls.autoRotate = false; controls.enabled = false; nextStop(); tourEl.classList.add('on'); },
  stopTour() { hero.classList.remove('touring'); tour.on = false; controls.enabled = true; controls.autoRotate = !paused && !reduceMotion; tourEl.classList.remove('on'); API.highlight(null); API.home(); },
  tourNext() { nextStop(); },
  /* 走進島上（遊戲導覽模式）：程式到第一次用才下載 */
  async walk(on) {
    if (tour.on) return;
    if (!introDone) { pendingWalk = on; if (on) VI.toast('島還在浮上來，等一下就帶你走進去。', 2400); return; }
    if (on) {
      if (!walk) {
        const { createWalk } = await import('./walk-mode.js'); if (disposed) return;
        walk = createWalk({ scene, island, camera, controls, renderer, hero, groundY, tOf, P, spotObjs, people, trees, npcs: NPCS, ambient: AMBIENT,
          pier: { a: pA, dir: pDir, len: pLen, y: 0.4 }, islets, isletTop: ISLET_TOP, balloon, basketY: -2.46,
          tram: { cars: tram, angle: () => tramA, T: TRAM_T, stops: () => tramStop > 0 }, ships: { ship, tanker },
          onExit: () => { controls.enabled = true; controls.autoRotate = !paused && !reduceMotion; API.home(); } });
      }
      API.spotClear(true); API.highlight(null); Object.assign(fxT, FX0); fly.on = false; walk.enter();
    } else walk?.exit();
  },
  walkNpc(id) { walk?.goToNpc(id); },
  walkFly(on) { return walk ? walk.fly(on) : false; },
  walkLift(v) { walk?.lift(v); },
  hold(on) { held = on; if (!on) clock.getDelta(); },
  walkRide(on) { return walk ? walk.rideBalloon(on) : false; },
  walkBoost() { return walk ? walk.tramBoost() : false; },
  walkTram(on, kind) { return walk ? walk.rideTram(on, kind) : false; },
  walkCheck() { return walk?.check(); },
  walkTalking(id) { walk?.talking(id); },
  tourPrev() { tour.i = Math.max(-1, tour.i - 2); nextStop(); }
};
const fly = { on: false, t: 0, dur: 2, p0: new THREE.Vector3(), p1: new THREE.Vector3(), t0: new THREE.Vector3(), t1: new THREE.Vector3() };
function flyTo(pos, tg, dur = 2.2) { fly.on = true; fly.t = 0; fly.dur = dur; fly.p0.copy(camera.position); fly.p1.set(...pos); fly.t0.copy(controls.target); fly.t1.set(...tg); }
const tour = { on: false, i: -1, t: 0 };
function nextStop() {
  tour.i++; if (tour.i >= D.tour.length) { API.stopTour(); return; }
  const s = D.tour[tour.i], v = s.layer && VIEW[s.layer]; tour.t = 0;
  flyTo(v ? v.pos : (tour.i === 0 ? [31 * K, 19 * K, 35 * K] : HOME.toArray()), v ? v.target : CENTER.toArray(), 2.6);
  API.highlight(s.layer);
  tourEl.querySelector('.kicker').textContent = `估價師帶路 ${tour.i + 1} / ${D.tour.length}`;
  tourEl.querySelector('h4').textContent = s.title; tourEl.querySelector('p').textContent = s.text;
}

/* ============================================================
   動畫迴圈
   ============================================================ */
const needle = root.querySelector('#compassNeedle'); let needleAz = 999;
let paused = false, rise = 0, introDone = false, loaded = false, popStart = -1, popsDone = false, T = 0, RT = 0, shoreCache = [999, 1];
const clock = new THREE.Clock(), layerCol = {}, hl = { policy: 0, intl: 0, market: 0, ind: 0 };
D.layers.forEach(l => layerCol[l.id] = new THREE.Color(l.hex));
const ell = (o, a) => [Math.cos(a) * o.rx, Math.sin(a) * o.rz];
function sail(obj, o, bob, dt = 0) {
  const [x, z] = ell(o, o.a), [x2, z2] = ell(o, o.a + 0.01 * Math.sign(o.w)), ry = -Math.atan2(z2 - z, x2 - x), u = obj.userData;
  /* 剛被玩家開過：先從現在的位置慢慢滑回航線 */
  if (u.ret > 0) { u.ret -= dt; const k = Math.min(1, dt * 0.7); obj.position.x += (x - obj.position.x) * k; obj.position.z += (z - obj.position.z) * k; obj.position.y = seaY + bob; let d = ry - obj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); obj.rotation.y += d * k; return; }
  obj.position.set(x, seaY + bob, z); obj.rotation.y = ry;
}
/* 玩家放手以後：把航線上的位置對到船現在的位置附近，再慢慢滑回去 */
function releaseShip(obj, o) { const p = obj.position; o.a = Math.atan2(p.z / o.rz, p.x / o.rx); obj.userData.ret = 7; }

/* 影格率太低時自動降畫質：先降解析度，再關陰影 */
const perf = { n: 0, sum: 0, level: 0 };
function adapt(raw) {
  if (perf.level >= 2 || document.hidden || raw > 0.5) return;
  perf.n++; perf.sum += raw;
  if (perf.n < 50) return;
  const avg = perf.sum / perf.n; perf.n = 0; perf.sum = 0;
  if (avg > 0.036) {
    perf.level++;
    if (perf.level === 1) { renderer.setPixelRatio(1); resize(); }
    else { sun.castShadow = false; lampLights.forEach(l => l.visible = false); renderer.setPixelRatio(Math.min(1, window.devicePixelRatio * 0.8)); resize(); }
  }
}

/* 島捲出畫面外時不畫：往下讀內容時不再一直耗電 */
let offscreen = false, held = false;   /* held：小遊戲開著的時候島先不畫，省電 */
const io = new IntersectionObserver(([e]) => { offscreen = !e.isIntersecting; if (!offscreen) clock.getDelta(); });
io.observe(wrap);

function animate() {
  if (disposed) return;
  requestAnimationFrame(animate);
  if ((offscreen || held) && loaded) return;
  const raw = clock.getDelta(), rdt = Math.min(raw, 0.1), dt = paused ? 0 : rdt; T += dt; RT += rdt; adapt(raw);
  const k = 1 - Math.exp(-rdt * 1.8);

  /* 開場：島從海裡浮上來，鏡頭推近 */
  if (rise < 1) {
    rise = Math.min(1, rise + Math.min(raw, 0.25) / 2.8); const e = easeOut(rise);
    island.position.y = lerp(-9, 0, e); island.rotation.y = lerp(-0.5, 0, e);
    camera.position.lerpVectors(INTRO, HOME, easeInOut(rise));
    if (rise > 0.35 && !loaded) { loaded = true; loader.classList.add('off'); }
    if (rise === 1) { introDone = true; controls.enabled = true; wires.visible = true; popStart = RT; document.dispatchEvent(new CustomEvent('island:ready')); if (pendingWalk) { pendingWalk = false; setTimeout(() => API.walk(true), 400); } }
  }
  islets.forEach(g => { g.position.y = lerp(-7, 0, easeOut(clamp((rise - g.userData.rise * 0.6) / 0.6))); });
  if (introDone && !popsDone) {
    const pt = RT - popStart; let all = true;
    pops.forEach(o => { const u = clamp((pt - o.userData.pop.delay) / 0.65), s = o.userData.pop.s, e = Math.max(0.0001, easeBack(u)); o.scale.set(s.x * e, s.y * e, s.z * e); if (u < 1) all = false; });
    if (all && pt > 3) popsDone = true;
  }
  for (let i = pulses.length - 1; i >= 0; i--) { const o = pulses[i], u = o.userData.pulse; u.t += rdt / 0.55; if (u.t >= 1) { o.scale.copy(u.s); o.userData.pulse = null; pulses.splice(i, 1); } else o.scale.copy(u.s).multiplyScalar(1 + Math.sin(u.t * Math.PI) * 0.13); }
  for (const key in fx) fx[key] = lerp(fx[key], fxT[key], k * 0.9);
  if (introDone) { if (!wx.next) { pickWeather(true); wx.next = RT + 180; } else if (RT > wx.next) { pickWeather(false); wx.next = RT + 180; } }
  for (const key of ['cloud', 'rain', 'fog', 'dim']) wx.cur[key] = lerp(wx.cur[key], wx.tgt[key], Math.min(1, dt * 0.35));
  updateTrees(T, introDone ? RT - popStart : -1);

  /* 季節漸變 */
  COL_KEYS.forEach(c => cur[c].lerp(tgt[c], k)); NUM_KEYS.forEach(n => cur[n] = lerp(cur[n], target[n], k));
  cur.dir.lerp(tgt.dir, k).normalize(); cur.vane = lerp(cur.vane, target.vane, k * 0.8); cur.pN = lerp(cur.pN, target.pN, k);
  hemi.color.copy(cur.hSky); hemi.groundColor.copy(cur.hG); hemi.intensity = cur.hI;
  sun.color.copy(cur.sun); sun.intensity = cur.sunI; sun.position.copy(cur.dir).multiplyScalar(50);
  fill.intensity = 0.3 * (1 - cur.night * 0.6);
  scene.fog.color.copy(cur.hor); renderer.toneMappingExposure = cur.exp * (1 - wx.cur.dim * 0.35);
  scene.fog.near = lerp(80, 14, wx.cur.fog); scene.fog.far = lerp(200, 58, wx.cur.fog);
  sun.intensity *= 1 - wx.cur.dim; hemi.intensity *= 1 - wx.cur.dim * 0.4;
  wxRain.material.opacity = wx.cur.rain * 0.55; wxRain.visible = wx.cur.rain > 0.03 && !offscreen;
  if (wxRain.visible) { const c = controls.target; for (let i = 0; i < WR_N; i++) { const s = wrSeed[i], y = c.y + 14 - ((T * 9 + s[2] * 17) % 17), x = c.x + s[0], z = c.z + s[1]; wrPos.set([x, y, z, x - 0.04, y - 0.5, z], i * 6); } wxRain.geometry.attributes.position.needsUpdate = true; }
  skyU.uTop.value.copy(cur.top); skyU.uHor.value.copy(cur.hor); skyU.uSunDir.value.copy(cur.dir); skyU.uSunCol.value.copy(cur.sun); skyU.uStars.value = cur.stars; skyU.uTime.value = RT;
  waterU.uTime.value = T; waterU.uDeep.value.copy(cur.deep); waterU.uShallow.value.copy(cur.shallow); waterU.uSky.value.copy(cur.hor); waterU.uSunDir.value.copy(cur.dir); waterU.uSunCol.value.copy(cur.sun).multiplyScalar(cur.sunI * 0.5); waterU.uFogCol.value.copy(cur.hor); waterU.uFoamAmt.value = smooth(0.75, 1, rise);
  terrainMat.color.copy(cur.tint); leafC.color.copy(cur.lC); leafR.color.copy(cur.lR); leafB.color.copy(cur.lB); cloudMat.color.copy(cur.cloud).lerp(STORM, Math.max(fx.cloud, wx.cur.cloud) * 0.7); cloudMat.emissive.copy(cloudMat.color); cloudMat.emissiveIntensity = (0.3 - cur.night * 0.12) * (1 - fx.cloud * 0.5);
  WIN.forEach(m => m.emissiveIntensity = (cur.glow + fx.glow * 0.9) * m.userData.k);
  lampMat.emissiveIntensity = 0.15 + cur.lamp * 2.2; lampLights.forEach(l => l.intensity = cur.lamp * 7);
  beamMat.opacity = 0.025 + cur.night * 0.2;
  blinkMat.emissiveIntensity = Math.sin(RT * 3) > 0.5 ? 2.6 : 0.15;

  /* 潮位：海平面真的會升降 */
  const tideNow = clamp(tideLevel + fx.tide, 0.02, 1);
  seaY = lerp(seaY, -0.3 + tideNow * 0.5, k * 0.5); water.position.y = seaY; waterU.uAmp.value = fx.wave;
  if (Math.abs(shoreCache[0] - seaY) > 0.002) shoreCache = [seaY, shoreT(seaY)];
  waterU.uShoreT.value = shoreCache[1];
  tideFill.scale.y = lerp(tideFill.scale.y, 0.2 + tideNow * 0.85, k * 0.6); tideFloat.position.y = 0.36 + 2.9 * tideFill.scale.y + 0.1 + Math.sin(T * 2) * 0.03;
  const seaRise = easeOut(clamp(rise * 1.3));
  foams.forEach(f => { const s = 1 + Math.sin(T * 1.4 + f.userData.ph) * 0.06; f.position.y = seaY + 0.04; f.scale.set(s, 1, s); f.material.opacity = (0.3 + Math.sin(T * 1.4 + f.userData.ph) * 0.14) * seaRise; });
  buoys.forEach(b => { b.position.y = lerp(-4, seaY + 0.05 + Math.sin(T * 1.6 + b.userData.ph) * 0.12, seaRise); b.rotation.z = Math.sin(T * 1.2 + b.userData.ph) * 0.14; b.rotation.x = Math.cos(T * 1.0 + b.userData.ph) * 0.1; });
  boats.forEach(b => { b.position.y = lerp(-4, seaY + Math.sin(T * 1.3 + b.userData.ph) * 0.07, seaRise); b.rotation.z = Math.sin(T * 1.1 + b.userData.ph) * 0.06; });
  fishes.forEach(f => {
    const u = f.userData;
    if (u.u < 0) { u.next -= dt; if (u.next <= 0) { const b = buoys[Math.floor(Math.random() * buoys.length)].position; u.base = [b.x + (Math.random() - 0.5) * 3, b.z + (Math.random() - 0.5) * 3]; u.ang = Math.random() * TAU; u.u = 0; f.visible = true; } return; }
    u.u += dt / 1.1; if (u.u >= 1) { u.u = -1; u.next = 5 + Math.random() * 8; f.visible = false; return; }
    f.position.set(u.base[0] + Math.cos(u.ang) * u.u * 1.7, seaY - 0.15 + Math.sin(u.u * Math.PI) * 1.15, u.base[1] + Math.sin(u.ang) * u.u * 1.7); f.rotation.set(0, -u.ang, (0.5 - u.u) * 2.4);
  });

  /* 國際海象 */
  SHIP.a += SHIP.w * dt * fx.ship; TANK.a += TANK.w * dt * fx.ship;
  const steer = walk?.steering || null;
  if (steer === 'ship') ship.position.y = seaY + Math.sin(T * 1.2) * 0.06; else sail(ship, SHIP, lerp(-4, Math.sin(T * 1.2) * 0.06, seaRise), dt);
  ship.rotation.z = Math.sin(T * 0.9) * 0.025;
  if (steer !== shipSteerPrev) { if (shipSteerPrev === 'ship') releaseShip(ship, SHIP); if (shipSteerPrev === 'tanker') releaseShip(tanker, TANK); shipSteerPrev = steer; }
  if (steer === 'tanker') tanker.position.y = seaY + Math.sin(T * 1.0 + 2) * 0.05; else sail(tanker, TANK, lerp(-4, Math.sin(T * 1.0 + 2) * 0.05, seaRise), dt);
  puffs.forEach((p, i) => { const a = (T * 0.4 + i / 6) % 1; p.position.set(-2.15 - a * 1.3, 2.55 + a * 1.5, Math.sin(i * 2.1) * a * 0.3); p.scale.setScalar(0.5 + a * 1.6); p.material.opacity = (1 - a) * 0.45; });
  wakes.forEach((w, i) => { if (steer === 'ship') { w.visible = false; return; } w.visible = true; const a = (T * 0.33 + i / 9) % 1, [x, z] = ell(SHIP, SHIP.a - SHIP.w * (a * 3.0) - 0.15 * Math.sign(SHIP.w)); w.position.set(x, seaY + 0.05, z); const s = 0.9 + a * 2.6; w.scale.set(s, 1, s); w.material.opacity = (1 - a) * 0.4 * seaRise; });
  sails.forEach(s => { const u = s.userData; s.position.set(u.c[0] + Math.cos(T * 0.12 + u.ph) * 1.1, lerp(-4, seaY + 0.05 + Math.sin(T * 1.4 + u.ph) * 0.06, seaRise), u.c[1] + Math.sin(T * 0.12 + u.ph) * 1.1); s.rotation.y = -(T * 0.12 + u.ph + Math.PI / 2); s.rotation.z = Math.sin(T * 1.1 + u.ph) * 0.09; });
  currents.position.y = seaY + 0.06; currents.children.forEach(r => r.rotation.y += r.userData.sp * dt);
  { const a = T * 0.11 + 1.2, px = Math.cos(a) * 30 * K, pz = Math.sin(a) * 30 * K, py = 15.5 + Math.sin(T * 0.3) * 0.6; plane.position.set(px, py, pz); plane.rotation.y = -(a + Math.PI / 2); plane.rotation.x = 0.3;
    if (!trailInit) { for (let i = 0; i < TRAIL_N; i++) trailPos.set([px, py, pz], i * 3); trailInit = true; }
    if (dt > 0) { trailPos.copyWithin(3, 0, (TRAIL_N - 1) * 3); trailPos.set([px - Math.cos(a + Math.PI / 2) * 0.8, py, pz - Math.sin(a + Math.PI / 2) * 0.8], 0); trail.geometry.attributes.position.needsUpdate = true; } }

  /* 政策氣候 */
  clouds.forEach((c, i) => { const s = c.userData.s; c.scale.setScalar(lerp(c.scale.x, rise > 0.3 ? s * (1 + Math.max(fx.cloud, wx.cur.cloud) * 0.35) : 0.001, 0.04)); c.position.x += c.userData.sp * dt; if (c.position.x > 30) c.position.x = -30; c.position.y += Math.sin(T * 0.4 + c.userData.ph) * 0.0015; });
  rain.material.opacity = lerp(rain.material.opacity, (cur.rain > 0.5 || fx.rain > 0.5) && introDone ? 0.6 : 0, k);
  if (rain.material.opacity > 0.02) { const c = clouds[0].position; for (let i = 0; i < RAIN_N; i++) { const s = rainSeed[i], y = c.y - 0.3 - ((T * 5.5 + s[2] * 8) % 9.6), x = c.x + s[0] - (c.y - y) * 0.06, z = c.z + s[1]; rainPos.set([x, y, z, x - 0.02, y - 0.3, z], i * 6); } rain.geometry.attributes.position.needsUpdate = true; }
  balloon.scale.setScalar(lerp(balloon.scale.x, rise > 0.5 ? 1 : 0.001, 0.05));
  if (!walk?.riding) balloon.position.set(BALLOON.x + Math.sin(T * 0.21) * 1.3, BALLOON.y + Math.sin(T * 0.6) * 0.3, BALLOON.z + Math.cos(T * 0.17) * 1.0); balloon.rotation.y = Math.sin(T * 0.15) * 0.5;
  flame.scale.y = 0.8 + Math.sin(RT * 14) * 0.25 + Math.sin(RT * 23) * 0.15;
  vaneHead.rotation.y = cur.vane + Math.sin(T * 0.9) * 0.12; cups.rotation.y += dt * (2 + policyGauge / 14);
  turbines.forEach(t => t.userData.bl.rotation.z -= dt * (0.7 + policyGauge / 35));
  beam.rotation.y += dt * 0.55;

  /* 個別條件：輕軌、車、人、工地 */
  const tb = 1 + (walk?.boostK || 0) * 3.5;   /* 輕軌加速：最快 4.5 倍 */
  if (tramStop > 0 && tb < 1.5) tramStop -= dt; else { if (tb >= 1.5) tramStop = 0; tramA += dt * 0.13 * fx.tram * tb; tramCool -= dt; const am = ((tramA % TAU) + TAU) % TAU; if (Math.abs(am - STA) < 0.012 && tramCool <= 0) { tramStop = 2.6; tramCool = 12; } }
  tram.forEach((c, i) => { const p = tramPose(tramA - i * 0.125); c.position.set(p.x, p.y, p.z); c.rotation.y = p.rot; });
  crossings.forEach(c => { let d = Math.abs(((tramA - c.a) % TAU + TAU + Math.PI) % TAU - Math.PI); d = Math.min(d, Math.abs(((tramA - 0.125 - c.a) % TAU + TAU + Math.PI) % TAU - Math.PI)); const on = d < 0.36, want = d < 0.3 ? 0 : 1.45; c.cur += (want - c.cur) * Math.min(1, dt * 2.5); c.arm.rotation.z = c.cur; const bl = Math.floor(T * 3) % 2; c.lights[0].material.emissiveIntensity = on && bl ? 2.2 : 0; c.lights[1].material.emissiveIntensity = on && !bl ? 2.2 : 0; });
  ringCars.forEach(c => { const u = c.userData; u.a += u.dir * u.sp * dt; const t = WALK_T + u.dir * 0.012, [x, z] = P(t, u.a), [x2, z2] = P(t, u.a + 0.01 * u.dir); c.position.set(x, groundY(x, z) + 0.03, z); c.rotation.y = -Math.atan2(z2 - z, x2 - x); });
  cars.forEach(c => { const u = c.userData; u.s += u.dir * u.sp * dt; if (u.s > RLB - 0.4 || u.s < RLA + 0.4) { u.dir *= -1; u.s = Math.min(RLB - 0.4, Math.max(RLA + 0.4, u.s)); } const [x, z] = roadPt(u.s, -u.dir * 0.27); c.position.set(x, TOP + 0.03, z); c.rotation.y = -RANG + (u.dir < 0 ? Math.PI : 0); });
  const avoid = walk?.active ? walk.blockers() : null;
  people.forEach(g => {
    const u = g.userData; if (u.jump > 0) u.jump = Math.max(0, u.jump - dt * 2.2);
    const hop = Math.sin(u.jump * Math.PI) * 0.6;
    if (u.wait > 0) { u.wait -= dt; g.children[0].position.y = 0.27 + hop; g.children[1].position.y = 0.6 + hop; return; }
    let x, z, hx, hz;
    /* 前方有小人或站著的 NPC：往旁邊讓一點，走過去再回來 */
    let want = 0;
    if (avoid) for (const o of avoid) { if (o.g === g) continue; const dx = g.position.x - o.x, dz = g.position.z - o.z, d = Math.hypot(dx, dz); if (d < 0.8) { const side = u.onRoad ? dx * RN[0] + dz * RN[1] : Math.hypot(g.position.x / SX, g.position.z / SZ) - Math.hypot(o.x / SX, o.z / SZ); want = (side >= 0 ? 1 : -1) * (0.8 - d) / 0.8; } }
    u.dodge = (u.dodge || 0) + (want - (u.dodge || 0)) * Math.min(1, dt * 4);
    if (u.onRoad) { u.s += u.dir * u.sp * 0.6 * dt; if (u.s > RL - 0.5) u.dir = -1; else if (u.s < -RL + 0.5) u.dir = 1; [x, z] = roadPt(u.s, u.side + u.dodge * 0.55 * Math.sign(u.side)); hx = RU[0] * u.dir; hz = RU[1] * u.dir; }
    else { u.a += u.dir * u.sp * 0.085 * dt; const t = SIDE_T + u.dodge * 0.03; [x, z] = P(t, u.a); const [x2, z2] = P(t, u.a + 0.01 * u.dir); hx = x2 - x; hz = z2 - z; }
    const bob = Math.abs(Math.sin(T * 8 + u.ph)) * 0.035 + hop;
    g.position.set(x, groundY(x, z), z); g.rotation.y = Math.atan2(hx, hz); g.children[0].position.y = 0.27 + bob; g.children[1].position.y = 0.6 + bob;
    if (Math.random() < dt * 0.05) u.wait = 1 + Math.random() * 3;
  });
  craneArm.rotation.y = Math.sin(T * 0.22) * 1.9 + 0.6;
  { const h = 1.4 + Math.sin(T * 0.5) * 1.1; hookLine.scale.y = h; hookLine.position.y = -h / 2; hookLoad.position.y = -h - 0.1; }
  { const lv = Math.floor((T * 0.16) % 9); slabs.forEach((s, i) => s.visible = i < Math.min(6, lv)); }

  /* 飛鳥 */
  birds.forEach(b => { const u = b.userData, a = T * 0.2 + u.off; b.position.set(Math.cos(a) * u.rad + 1, u.h + Math.sin(T * 0.7 + u.ph) * 0.5, Math.sin(a) * u.rad); b.rotation.y = -(a + Math.PI / 2); b.rotation.x = 0.18; const f = Math.sin(T * 5 + u.ph) * 0.5; u.l.rotation.x = -f; u.r.rotation.x = f; });

  /* 季節粒子 */
  partMat.opacity = lerp(partMat.opacity, target.pOp * (introDone ? 1 : 0), k); partMat.size = cur.pSize; partMat.color.copy(cur.pCol);
  parts.geometry.setDrawRange(0, Math.round(cur.pN));
  if (partMat.opacity > 0.02 && dt > 0) { for (let i = 0; i < PART_N; i++) { const j = i * 3; partPos[j + 1] -= cur.pFall * (0.7 + (partSeed[i] % 1) * 0.6) * dt; partPos[j] += (Math.sin(T * cur.pSway + partSeed[i]) * 0.5 + 0.25) * dt; partPos[j + 2] += Math.cos(T * cur.pSway * 0.8 + partSeed[i]) * 0.4 * dt; if (partPos[j + 1] < 0.1) { partPos[j + 1] = 13 + Math.random() * 2; const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 19; partPos[j] = Math.cos(a) * r; partPos[j + 2] = Math.sin(a) * r; } } parts.geometry.attributes.position.needsUpdate = true; }

  /* 定位圈與水波 */
  placeRing(ringHover, hoverSpot !== selSpot ? hoverSpot : null, 1);
  placeRing(ringSel, selSpot, 1.04 + Math.sin(RT * 3.2) * 0.04);
  { const u = (RT * 0.55) % 1; placeRing(ringSel2, selSpot, 1.2 + u * 0.55); ringSel2.material.opacity = (1 - u) * 0.5; }
  ripples.forEach(r => { const u = r.userData; if (!u.live) return; u.t += rdt / 1.5; if (u.t >= 1) { u.live = false; r.visible = false; return; } if (u.t < 0) return; r.visible = true; const s = 0.6 + u.t * 5.5; r.position.y = seaY + 0.06; r.scale.set(s, 1, s); r.material.opacity = (1 - u.t) * 0.7; });
  /* 指北針：跟著鏡頭方位轉 */
  if (needle) { const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z) * 180 / Math.PI; if (Math.abs(az - needleAz) > 0.4) { needleAz = az; needle.style.transform = 'rotate(' + az.toFixed(1) + 'deg)'; } }

  /* 選取與滑過的高亮 */
  for (const L in layerMats) {
    const want = (L === active ? 0.55 + Math.sin(RT * 4) * 0.2 : 0) + (L === hover && L !== active ? 0.28 : 0);
    if (want === 0 && hl[L] < 0.004) { if (hl[L] !== 0) { hl[L] = 0; layerMats[L].forEach(m => m.emissive.copy(m.userData.e0)); } continue; }
    hl[L] = lerp(hl[L], want, 0.18); layerMats[L].forEach(m => m.emissive.copy(m.userData.e0).lerp(layerCol[L], hl[L] * 0.55));
  }

  /* 鏡頭 */
  if (walk?.active) walk.update(rdt, RT);
  else if (fly.on) { fly.t = Math.min(1, fly.t + rdt / fly.dur); const e = easeInOut(fly.t); camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (fly.t === 1) fly.on = false; }
  if (tour.on) { const s = D.tour[tour.i]; tour.t += rdt; tourEl.querySelector('.bar i').style.width = Math.min(100, tour.t / s.dur * 100) + '%'; if (tour.t >= s.dur) nextStop(); }
  controls.update();
  renderer.render(scene, camera); labelRenderer.render(scene, camera);
}

/* 黏土化：方塊換成圓角方塊、圓柱與球體加段數。只換「只有平移過」的幾何（比對外框大小），轉過方向或自訂上色的不動。
   四邊以下的錐體（屋頂、船頭）保留稜角。 */
function clayPass(root) {
  const sz = new THREE.Vector3(), sz2 = new THREE.Vector3(), c1 = new THREE.Vector3(), c2 = new THREE.Vector3(), flatClone = new Map();
  const same = (a, b) => { a.computeBoundingBox(); b.computeBoundingBox(); a.boundingBox.getSize(sz); b.boundingBox.getSize(sz2); return sz.distanceTo(sz2) < 1e-4; };
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const g = o.geometry, pr = g.parameters; if (!pr || g.attributes.color) return;
    let ng = null, keepFlat = false;
    if (g.type === 'BoxGeometry') { const m = Math.min(pr.width, pr.height, pr.depth); if (m >= 0.05) ng = new RoundedBoxGeometry(pr.width, pr.height, pr.depth, 2, Math.min(m * 0.22, 0.12)); }
    else if (g.type === 'CylinderGeometry' || g.type === 'ConeGeometry') {
      const n = pr.radialSegments; if (n <= 4) keepFlat = true;
      else if (n < 20) ng = g.type === 'ConeGeometry' ? new THREE.ConeGeometry(pr.radius, pr.height, 20, pr.heightSegments, pr.openEnded, pr.thetaStart, pr.thetaLength)
        : new THREE.CylinderGeometry(pr.radiusTop, pr.radiusBottom, pr.height, 20, pr.heightSegments, pr.openEnded, pr.thetaStart, pr.thetaLength);
    }
    else if (g.type === 'SphereGeometry' && pr.widthSegments < 20) ng = new THREE.SphereGeometry(pr.radius, 20, 14, pr.phiStart, pr.phiLength, pr.thetaStart, pr.thetaLength);
    else if (g.type === 'IcosahedronGeometry' && pr.detail < 2) ng = new THREE.IcosahedronGeometry(pr.radius, 2);
    if (ng && same(g, ng)) { g.boundingBox.getCenter(c1); ng.boundingBox.getCenter(c2); ng.translate(c1.x - c2.x, c1.y - c2.y, c1.z - c2.z); o.geometry = ng; g.dispose(); }
    if (keepFlat && o.material.isMeshStandardMaterial && !o.material.flatShading) {
      let m = flatClone.get(o.material);
      if (!m) { m = o.material.clone(); m.flatShading = true; m.userData = { ...o.material.userData }; for (const set of Object.values(layerMats)) if (set.has(o.material)) set.add(m); flatClone.set(o.material, m); }
      o.material = m;
    }
  });
}

/* 直式螢幕（手機）時放大垂直視角，讓左右取景維持跟方形畫面一樣寬，島不會被切掉 */
const BASE_FOV = 36;
function resize() { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return; camera.aspect = w / h;
  camera.fov = camera.aspect >= 1 ? BASE_FOV : Math.min(58, 2 * Math.atan(Math.tan(BASE_FOV * Math.PI / 360) / camera.aspect) * 180 / Math.PI);
  camera.updateProjectionMatrix(); renderer.setSize(w, h); labelRenderer.setSize(w, h); }
const ro = new ResizeObserver(resize); ro.observe(wrap); resize();
clayPass(scene);
setProgress(70);
requestAnimationFrame(() => { setProgress(100); animate(); });

/* 離開頁面時收掉：停止動畫、釋放 WebGL、清掉標示與提示 */
API.dispose = () => {
  disposed = true; walk?.dispose(); ro.disconnect(); io.disconnect(); controls.dispose();
  renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss();
  renderer.domElement.remove(); labelWrap.innerHTML = ''; tip.remove();
  root.classList.remove('touring');
};
return API;
}
