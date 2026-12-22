/* ============================================================
   價值島 — 小遊戲「蓋高樓」
   在都更工地的卷宗裡按「來蓋一棟」才動態載入，平常不下載。
   樓層在基地上方來回移動，看準時機點一下（或按空白鍵）放下去；
   沒對齊的部分會被切掉掉下去，對得剛好是「完美」，連續完美樓板會長回來一點。
   蓋得越高等級越高：透天厝 → 公寓 → 華廈 → 電梯大樓 → 超高層 → 地標摩天樓。
   ============================================================ */
import * as THREE from 'three';
import { TOWERS, towerOf, nextTower, towerSvg, heightOf, fmtH } from './towers.js';
import { INFO, photoOf } from './tower-info.js';
import { BASE, RANGE, STEP, axisOf, newTop, place, speedOf } from './stack-rules.mjs';   /* 規則跟排行榜伺服器共用 */
const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const FLOOR_M = 3.5;          /* 一層 3.5 公尺 */
const H = 0.5;                /* 一層在畫面裡的高度 */
const FOUND = 0.34;           /* 地基高度 */
const tierOf = towerOf, nextTier = nextTower;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const lerp = (a, b, t) => a + (b - a) * t;
const hm = n => fmtH(heightOf(n));   /* 第 n 層的高度（自動換單位） */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function startStackGame({ onClose } = {}) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* ---------- 畫面外框與文字 ---------- */
  const root = document.createElement('div');
  root.className = 'sg'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '小遊戲：蓋高樓');
  root.innerHTML = `
    <div class="sg-sky"><i class="sg-stars"></i></div>
    <div class="sg-hud">
      <div class="sg-h"><b class="sg-m">0</b><span class="sg-unit">公尺</span></div>
      <div class="sg-t"><em class="sg-f">0 層</em><span class="sg-tier">空地</span></div>
      <div class="sg-next"><i></i></div><small class="sg-nx"></small>
    </div>
    <button class="sg-x" aria-label="回到島上">✕</button>
    <div class="sg-combo" aria-live="polite"></div>
    <div class="sg-banner" aria-live="polite"><span class="sg-bsil"></span><span><small>達到這個高度</small><b class="sg-bname"></b><em class="sg-bplace"></em></span></div>
    <p class="sg-hint">${matchMedia('(pointer:coarse)').matches ? '點一下畫面放下樓層' : '點一下畫面（或按空白鍵）放下樓層'}</p>
    <div class="sg-panel sg-start">
      <small class="sg-kick">都更工地・小遊戲</small>
      <h3>蓋高樓</h3>
      <p>樓板在基地上方來回移動，看準時機點一下放下去。沒對齊的部分會被切掉，對得剛好就是「完美」。</p>
      <p class="sg-rule">一層 <b>3.5 公尺</b>。蓋到知名高樓的高度就收進圖鑑；過了哈里發塔，還有高山、太空和行星。</p>
      <div class="sg-strip">${TOWERS.slice(1).filter(t => !t.special).map(t => towerSvg(t, 'mini')).join('')}<span class="sg-strip-q" title="828 公尺以上還有特別收藏">？</span></div>
      <p class="sg-best"></p>
      <div class="sg-btns sg-start-btns"><button class="btn sg-go">開工</button><button class="btn ghost sg-lbbtn">排行榜</button><button class="btn ghost sg-dexbtn">高樓圖鑑</button><button class="btn ghost sg-recbtn">我的紀錄</button><button class="btn ghost sg-invite">邀朋友來玩</button></div>
      <p class="sg-shared sg-invited" hidden>已複製遊戲連結，可以貼到 LINE 給朋友。</p>
    </div>
    <div class="sg-panel sg-end" hidden>
      <div class="sg-poster"><i class="sg-rays"></i><span class="sg-rsil"></span><span class="sg-seal"><span class="sg-seal-t"></span><b class="sg-seal-f"></b></span><button class="sg-card-btn" hidden aria-label="放大這一局的成績圖片"><img class="sg-endcard" alt="這一局的成績圖片"><small>點圖放大</small></button></div>
      <div class="sg-cert">
        <small class="sg-kick">完工證明</small>
        <p class="sg-res"></p>
        <h3 class="sg-tname"></h3>
        <p class="sg-chips"></p>
        <p class="sg-note"></p>
        <p class="sg-egg" hidden></p>
        <div class="sg-stats"></div>
        <div class="sg-btns"><button class="btn sg-share">分享成績</button><button class="btn sg-again">再蓋一棟</button><button class="btn ghost sg-lbbtn">排行榜</button><button class="btn ghost sg-dexbtn">高樓圖鑑</button><button class="btn ghost sg-back">回到島上</button></div>
        <div class="sg-goal"></div>
        <div class="sg-up" hidden>
          <label for="sg-name">送上排行榜</label>
          <div class="sg-up-row"><input id="sg-name" class="sg-name" type="text" maxlength="24" placeholder="取個暱稱（12 字內）" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"><button class="btn sg-send">送出</button></div>
          <p class="sg-up-msg" aria-live="polite"></p>
        </div>
        <p class="sg-shared" hidden>已複製，可以貼到 LINE 給朋友。</p>
      </div>
    </div>
    <div class="sg-panel sg-pic" hidden>
      <div class="sg-dex-h"><b>成績圖片</b><span class="sg-dex-c">存下來或傳給朋友</span><button class="sg-pic-x" aria-label="關閉成績圖片">✕</button></div>
      <div class="sg-pic-box"><img class="sg-pic-img" alt="這一局的成績圖片"></div>
      <div class="sg-btns"><button class="btn sg-pic-share">分享圖片</button><button class="btn sg-pic-cp" hidden>複製圖片</button><button class="btn ghost sg-pic-dl">存成圖片</button><button class="btn ghost sg-pic-copy">複製連結</button></div>
      <p class="sg-shared sg-pic-msg" hidden></p>
    </div>
    <div class="sg-panel sg-rec" hidden>
      <div class="sg-dex-h"><b>我的紀錄</b><span class="sg-dex-c">只存在這台裝置上</span><button class="sg-rec-x" aria-label="關閉我的紀錄">✕</button></div>
      <div class="sg-rec-body"></div>
    </div>
    <div class="sg-panel sg-rec sg-lb" hidden>
      <div class="sg-dex-h"><b>排行榜</b><span class="sg-dex-c">每人取最好的一局</span><button class="sg-rec-x sg-lb-x" aria-label="關閉排行榜">✕</button></div>
      <div class="sg-lb-tabs" role="group" aria-label="期間"><button data-p="week" aria-pressed="true">本週</button><button data-p="all" aria-pressed="false">歷史</button></div>
      <div class="sg-lb-body" aria-live="polite"></div>
    </div>
    <div class="sg-panel sg-dex" hidden>
      <div class="sg-dex-h"><b>高樓圖鑑</b><span class="sg-dex-c"></span><button class="sg-dex-x" aria-label="關閉圖鑑">✕</button></div>
      <div class="sg-dex-grid"></div>
      <div class="sg-dex-d" hidden></div>
    </div>`;
  document.body.appendChild(root);
  document.documentElement.classList.add('sg-open');
  const $ = s => root.querySelector(s);
  const ui = { unit: $('.sg-unit'), m: $('.sg-m'), f: $('.sg-f'), tier: $('.sg-tier'), next: $('.sg-next i'), nx: $('.sg-nx'), combo: $('.sg-combo'), banner: $('.sg-banner'), hint: $('.sg-hint'), start: $('.sg-start'), end: $('.sg-end') };

  /* ---------- three.js ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  root.insertBefore(renderer.domElement, root.children[1]);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 600);
  const hemi = new THREE.HemisphereLight(0xfff6e8, 0x8fae7c, 1.35); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 60 }); sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });
  const unit = new THREE.BoxGeometry(1, 1, 1);

  /* 基地：草地、圍籬、地基、旁邊一座慢慢轉的塔吊 */
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.4, 0.6, 48), M(0x9cc786, { roughness: 0.95 })); ground.position.y = -0.3; ground.receiveShadow = true; scene.add(ground);
  /* 基地外一圈人行道鋪面，讓工地像在城市街廓裡 */
  const pave = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.03, 6.4), M(0xe6e1d6, { roughness: 0.95 })); pave.position.y = 0.015; pave.receiveShadow = true; scene.add(pave);
  const plot = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.04, 4.6), M(0xd3c7ab, { roughness: 1 })); plot.position.y = 0.02; plot.receiveShadow = true; scene.add(plot);
  /* 工地圍籬：白色鋼板、上緣一道墨綠色飾條（台灣工地常見的樣子），每隔一段一根立柱 */
  {
    const panelM = M(0xf2f1ec, { roughness: 0.6 }), stripM = M(0x004953, { roughness: 0.5 }), postM = M(0xc9ccc8, { roughness: 0.6 });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, side = new THREE.Group(); side.position.set(Math.sin(a) * 2.3, 0, Math.cos(a) * 2.3); side.rotation.y = a;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.34, 0.04), panelM); panel.position.y = 0.19;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.62, 0.05, 0.05), stripM); strip.position.y = 0.33;
      side.add(panel, strip);
      for (let k = -2; k <= 2; k++) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.06), postM); post.position.set(k * 1.1, 0.19, 0.02); side.add(post); }
      side.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      scene.add(side);
    }
  }
  const found = new THREE.Mesh(unit, M(0xaeb1ae)); found.scale.set(BASE + 0.25, FOUND, BASE + 0.25); found.position.y = FOUND / 2; found.castShadow = found.receiveShadow = true; scene.add(found);
  const crane = new THREE.Group(); crane.position.set(-3.6, 0, -2.6); scene.add(crane);
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1, 0.14), M(0xf2b93b, { roughness: 0.55 })); mast.geometry.translate(0, 0.5, 0); crane.add(mast);
  const jib = new THREE.Group(); crane.add(jib);
  { const arm = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.09, 0.11), M(0xf2b93b, { roughness: 0.55 })), cw = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 0.28), M(0x5c6460)); arm.position.x = 1.4; cw.position.set(-0.8, -0.05, 0); arm.castShadow = cw.castShadow = true; jib.add(arm, cw); }
  [ground, mast].forEach(m => { m.castShadow = true; });
  /* 一些樹與隔壁的矮房子，讓基地看起來在城市裡 */
  const deco = [[-5.5, 3.2, 0xece4d8, 1.1], [5.2, -3.8, 0xdde9ec, 1.6], [4.8, 3.9, 0xe3e6e1, 0.9], [-4.6, -5, 0xf3ead6, 1.3]];
  /* 隔壁的房子：一圈一圈的窗帶＋屋頂板，看得出是樓，不是空白方塊 */
  const winM = M(0x587c85, { roughness: 0.3, metalness: 0.1 }), roofM = M(0xd8d3c7, { roughness: 0.8 });
  const winGeo = new THREE.BoxGeometry(1.316, 0.07, 1.316), roofGeo = new THREE.BoxGeometry(1.38, 0.05, 1.38);
  deco.forEach(([x, z, c, h]) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const b = new THREE.Mesh(unit, M(c)); b.scale.set(1.3, h, 1.3); b.position.y = h / 2; g.add(b);
    for (let y = 0.24; y < h - 0.12; y += 0.27) { const w = new THREE.Mesh(winGeo, winM); w.position.y = y; g.add(w); }
    const roof = new THREE.Mesh(roofGeo, roofM); roof.position.y = h + 0.025; g.add(roof);
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    scene.add(g);
  });
  /* 行道樹：樹幹＋兩種綠的樹冠 */
  const trunkGeo = new THREE.CylinderGeometry(0.045, 0.065, 0.36, 6).translate(0, 0.18, 0), crownGeo = new THREE.IcosahedronGeometry(0.42, 1), trunkM = M(0x7a5f48, { roughness: 0.9 });
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + 0.3, r = 6.4 + (i % 3) * 0.7, g = new THREE.Group();
    const crown = new THREE.Mesh(crownGeo, M(i % 3 ? 0x78b86c : 0x3f9e78, { roughness: 0.85, flatShading: true })); crown.position.y = 0.66; crown.scale.set(1, 1.1, 1);
    g.add(new THREE.Mesh(trunkGeo, trunkM), crown); g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.rotation.y = a * 3;
    g.traverse(m => { if (m.isMesh) m.castShadow = true; }); scene.add(g);
  }
  /* 雲：蓋到一定高度會穿過雲層 */
  const cloudMat = M(0xffffff, { roughness: 0.95, emissive: 0xffffff, emissiveIntensity: 0.25, transparent: true, opacity: 0.92 });
  const clouds = [];
  [[12, 1], [24, -1], [42, 1], [66, -1], [100, 1], [135, -1], [175, 1], [220, -1], [300, 1], [380, -1], [470, 1], [560, -1], [700, 1], [850, -1], [1000, 1]].forEach(([fl, dir], k) => {
    const g = new THREE.Group(); const n = 5;
    for (let j = 0; j < n; j++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + (j % 2) * 0.35, 2), cloudMat); s.position.set((j - n / 2) * 1.05, (j % 2) * 0.25, (j % 3 - 1) * 0.5); s.scale.y = 0.72; g.add(s); }
    g.position.set(dir * 9 - (k % 2) * 4, FOUND + fl * H, -3.5 + (k % 3) * 2.2); g.userData = { dir, sp: 0.35 + (k % 3) * 0.12 }; scene.add(g); clouds.push(g);
  });

  /* ---------- 樓層 ---------- */
  const HB = H * STEP;
  const bodyGeo = new THREE.BoxGeometry(1, HB, 1).translate(0, HB / 2, 0);
  const bandGeo = new THREE.BoxGeometry(1.012, H * 0.42, 1.012);
  const slabGeo = new THREE.BoxGeometry(1.035, 0.03, 1.035);
  const slabMat = M(0xf4f1ea);
  const bands = [];
  /* 顏色：低樓層暖色磚牆，越往上越接近玻璃帷幕 */
  function floorColor(n) {
    const t = tierOf(n), nt = nextTier(n) || t;
    const a = new THREE.Color(t.col ? t.col[0] : '#f6e3c8'), b = new THREE.Color(nt.col ? nt.col[0] : '#f6e3c8');
    const u = nt === t ? 0 : clamp((n - t.n) / (nt.n - t.n));
    const c = a.lerp(b, u * 0.6); const hsl = {}; c.getHSL(hsl);
    c.setHSL(hsl.h, Math.min(0.75, hsl.s * 1.1), clamp(hsl.l, 0.45, 0.86) + ((n / STEP) % 2 ? 0.03 : -0.01));
    return c;
  }
  const accentOf = n => { const t = tierOf(n); return new THREE.Color(t.col ? t.col[1] : '#e4572e'); };
  function makeFloor(n, w, d) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: floorColor(n), roughness: lerp(0.7, 0.35, clamp(n / 200)), metalness: lerp(0, 0.2, clamp(n / 200)) }));
    const bm = new THREE.MeshStandardMaterial({ color: 0x4d7b86, roughness: 0.25, metalness: 0.15, emissive: 0xffd9a0, emissiveIntensity: 0 });
    const am = new THREE.MeshStandardMaterial({ color: accentOf(n), roughness: 0.5 });
    body.castShadow = body.receiveShadow = true; g.add(body);
    /* 兩層樓：各一排窗帶、各一道樓板（顏色取那棟名樓的陰影色） */
    for (let k = 0; k < STEP; k++) {
      const band = new THREE.Mesh(bandGeo, bm); band.position.y = H * k + H * 0.5; band.castShadow = true; g.add(band);
      const slab = new THREE.Mesh(slabGeo, k === STEP - 1 ? slabMat : am); slab.position.y = H * (k + 1) - 0.015; slab.castShadow = slab.receiveShadow = true; g.add(slab);
    }
    bands.push(bm); g.scale.set(w, 1, d); scene.add(g); return g;
  }

  /* ---------- 特效：完美的光圈、灰塵、碎片、彩帶 ---------- */
  const fx = [];
  function ring(y, w, d, color = 0xffffff) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 4, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    m.position.set(top.x, y + 0.02, top.z); m.scale.set(w * 1.41, 1, d * 1.41); scene.add(m);
    fx.push({ m, t: 0, life: 0.7, kind: 'ring', w, d });
  }
  const puffGeo = new THREE.IcosahedronGeometry(0.12, 1);
  function dust(x, y, z, n = 8, color = 0xe9e0cf) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
      const a = Math.random() * Math.PI * 2; m.position.set(x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3); scene.add(m);
      fx.push({ m, t: 0, life: 0.8 + Math.random() * 0.4, kind: 'puff', v: new THREE.Vector3(Math.cos(a) * 1.2, 0.6 + Math.random() * 0.6, Math.sin(a) * 1.2) });
    }
  }
  const confGeo = new THREE.PlaneGeometry(0.09, 0.16);
  const confCols = [0xf75c2f, 0xf2b93b, 0x3f9e78, 0x00758d, 0x00758d, 0xffffff];
  function confetti(y, n = 46) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(confGeo, new THREE.MeshBasicMaterial({ color: confCols[i % confCols.length], side: THREE.DoubleSide, transparent: true }));
      m.position.set(top.x + (Math.random() - 0.5) * 0.6, y + 0.4, top.z + (Math.random() - 0.5) * 0.6); scene.add(m);
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 2.5;
      fx.push({ m, t: 0, life: 2.2, kind: 'conf', v: new THREE.Vector3(Math.cos(a) * s, 3 + Math.random() * 3, Math.sin(a) * s), av: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8) });
    }
  }
  const debris = [];
  /* 對齊輔助 */
  const guide = new THREE.Group(); scene.add(guide);
  const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xf75c2f, transparent: true, opacity: 0.55, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1, 0.035), beamMat);
  const cross = new THREE.Group();
  [0, Math.PI / 2].forEach(r => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.012, 0.03), new THREE.MeshBasicMaterial({ color: 0xf75c2f })); m.rotation.y = r; cross.add(m); });
  guide.add(ghost, beam, cross);
  const markMat = new THREE.MeshBasicMaterial({ color: 0xf75c2f });
  const mark = new THREE.Group();
  [1, -1].forEach(sd => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, H * 1.9, 0.06), markMat); m.userData.sd = sd; mark.add(m); });
  scene.add(mark);
  function updateGuide() {
    if (!cur || over) { guide.visible = mark.visible = false; return; }
    guide.visible = mark.visible = true;
    const y = topY();
    ghost.scale.set(top.w, H, top.d); ghost.position.set(top.x, y + H / 2, top.z);
    beam.scale.set(1.6, 3.2, 1.6); beam.position.set(top.x, y + 1.6, top.z); cross.position.set(top.x, y + 0.012, top.z);
    /* 移動中的樓板：前後兩面中間各一道直線（對齊時會跟中心光線重疊） */
    const ax = cur.axis;
    mark.position.set(cur.x, y + H / 2, cur.z);
    mark.children.forEach(m => { if (ax === 'x') m.position.set(0, 0, m.userData.sd * (cur.d / 2 + 0.02)); else m.position.set(m.userData.sd * (cur.w / 2 + 0.02), 0, 0); });
    const off = Math.abs(cur[ax] - top[ax]), size = ax === 'x' ? cur.w : cur.d, near = off < Math.max(0.16, size * 0.1);
    beamMat.opacity = near ? 0.95 : 0.45; beamMat.color.set(near ? 0x3f9e78 : 0xf75c2f); markMat.color.set(near ? 0x3f9e78 : 0xf75c2f);
    ghost.material.color.set(near ? 0x7dffc0 : 0xffffff);
  }

  /* ---------- 遊戲狀態 ---------- */
  let stack = [], top = null, cur = null, n = 0, combo = 0, over = true, started = false, speed = 1.7, camY = 2, best = +(store.get('vi-stack-best3') || 0), lastTier = TOWERS[0];
  let dex = []; try { dex = JSON.parse(store.get('vi-stack-dex') || '[]'); } catch {}
  const topY = () => FOUND + n * H;
  function clearScene() {
    stack.forEach(s => scene.remove(s.g)); debris.forEach(d => scene.remove(d.g)); fx.forEach(f => scene.remove(f.m));
    stack = []; debris.length = 0; fx.length = 0; bands.length = 0;
    if (cur) scene.remove(cur.g); cur = null;
  }
  function reset() {
    clearScene();
    n = 0; combo = 0; speed = speedOf(0); lastTier = TOWERS[0];
    top = newTop(); startRun();
    spawn(); updateHud(); over = false; started = true;
    ui.hint.classList.remove('off'); ui.combo.textContent = ''; root.classList.remove('sg-over');
  }
  function spawn() {
    const axis = axisOf(n), g = makeFloor(n + 1, top.w, top.d);
    cur = { g, axis, p: -RANGE, dir: 1, w: top.w, d: top.d, x: top.x, z: top.z };
    if (axis === 'x') cur.x = -RANGE; else cur.z = -RANGE;
    g.position.set(cur.x, topY(), cur.z);
  }
  function drop() {
    if (over || !cur) return;
    ui.hint.classList.add('off');
    const ax = cur.axis, delta = cur[ax] - top[ax], y = topY(), hit = place(top, n, combo, delta);
    run.drops.push(delta);
    if (!hit) { fall(cur.g, cur, ax, Math.sign(delta) || 1); cur = null; if (n === 0) setTimeout(() => showEgg('一層都沒蓋起來？', '沒關係，素地也有素地的價值。'), 300); return end(); }
    const { placed, ov } = hit; combo = hit.combo;
    if (hit.perfect) {
      /* 完美：對齊；連續三次以上，樓板長回來一點 */
      ring(y + HB, placed.w, placed.d); if (combo >= 3) ring(y + HB, placed.w * 1.15, placed.d * 1.15, 0xf2b93b);
      ui.combo.textContent = combo >= 2 ? `完美 ×${combo}` : '完美！';
      if (combo === 10) showEgg('連續 10 次完美！', '工地主任跑來跟你要名片。');
      if (combo === 20) showEgg('連續 20 次完美！', '這棟樓的垂直度，連估價師的水平儀都挑不出毛病。'); ui.combo.classList.remove('pop'); void ui.combo.offsetWidth; ui.combo.classList.add('pop');
    } else {
      ui.combo.textContent = '';
      /* 切掉的那一塊掉下去 */
      const cut = { w: cur.w, d: cur.d, x: cur.x, z: cur.z }, sd = Math.sign(delta);
      if (ax === 'x') { cut.w = Math.abs(delta); cut.x = placed.x + sd * (ov / 2 + cut.w / 2); } else { cut.d = Math.abs(delta); cut.z = placed.z + sd * (ov / 2 + cut.d / 2); }
      const cg = makeFloor(n + 1, cut.w, cut.d); cg.position.set(cut.x, y, cut.z); fall(cg, cut, ax, sd);
    }
    cur.g.scale.set(placed.w, 1, placed.d); cur.g.position.set(placed.x, y, placed.z);
    cur.g.userData.land = 0;   /* 落下時壓一下 */
    stack.push({ g: cur.g, ...placed });
    dust(placed.x, y, placed.z, 6);
    n += STEP; top = placed; speed = speedOf(n);
    const t = tierOf(n);
    if (n === 101) showEgg('你蓋到第 101 層了！', '在台北，101 這個數字很特別。');
    if (t !== lastTier) { lastTier = t; showBanner(t); flyBy(t); confetti(topY()); if (!dex.includes(t.id)) { dex.push(t.id); store.set('vi-stack-dex', JSON.stringify(dex)); } }
    updateHud(); spawn();
  }
  function fall(g, r, ax, sd) {
    const v = new THREE.Vector3(ax === 'x' ? sd * 1.6 : 0, 0.5, ax === 'z' ? sd * 1.6 : 0), av = new THREE.Vector3(ax === 'z' ? sd * 2.2 : 0, 0, ax === 'x' ? -sd * 2.2 : 0);
    debris.push({ g, v, av, t: 0 });
  }
  /* 星球從旁邊飄過 */
  const BODY = { moon: [0xe6e4dc, 3.5], mars: [0xe07b4f, 3], sun: [0xffc94a, 7], jupiter: [0xe2b98a, 6], saturn: [0xefdca6, 5], neptune: [0x5d8fe0, 4.5], proxima: [0xff8a6a, 4], geo: [0x6fb1e0, 6], karman: [0x6fb1e0, 9] };
  const bodies = [];
  function flyBy(t) {
    const b = BODY[t.id]; if (!b) return;
    const m = new THREE.Mesh(new THREE.SphereGeometry(b[1], 32, 24), new THREE.MeshStandardMaterial({ color: b[0], roughness: 0.8, emissive: t.id === 'sun' || t.id === 'proxima' ? b[0] : 0x000000, emissiveIntensity: t.id === 'sun' || t.id === 'proxima' ? 0.9 : 0 }));
    if (t.id === 'saturn') { const ring = new THREE.Mesh(new THREE.RingGeometry(b[1] * 1.35, b[1] * 2, 48), new THREE.MeshStandardMaterial({ color: 0xd9c48e, side: THREE.DoubleSide, roughness: 0.9 })); ring.rotation.x = 1.2; m.add(ring); }
    m.position.set(-16, topY() + 4, -12); scene.add(m); bodies.push({ m, t: 0 });
  }
  function showEgg(h, msg) {
    const el = document.createElement('div'); el.className = 'sg-eggpop'; el.innerHTML = `<b>彩蛋</b><strong></strong><span></span>`;
    el.querySelector('strong').textContent = h; el.querySelector('span').textContent = msg; root.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }
  function showBanner(t) {
    root.querySelector('.sg-bsil').innerHTML = towerSvg(t); root.querySelector('.sg-bname').textContent = t.name; root.querySelector('.sg-bplace').textContent = t.place + `・約 ${fmtH(t.h)}`;
    ui.banner.classList.remove('on'); void ui.banner.offsetWidth; ui.banner.classList.add('on');
  }
  function updateHud() {
    const t = tierOf(n), nt = nextTier(n);
    { const hs = hm(n).split(' '); ui.m.textContent = hs[0]; ui.unit.textContent = hs[1]; } ui.f.textContent = n + ' 層'; ui.tier.textContent = t.name;
    const p = nt ? (n - t.n) / (nt.n - t.n) : 1; ui.next.style.width = (clamp(p) * 100) + '%';
    ui.nx.textContent = nt ? `再 ${nt.n - n} 層到「${nt.name}」（${fmtH(nt.h)}）` : '你已經蓋到宇宙的盡頭了！';
  }
  function end() {
    over = true; root.classList.add('sg-over');
    const t = tierOf(n), isBest = n > best; if (isBest) { best = n; store.set('vi-stack-best3', String(n)); }
    lastRun = { n, t: Date.now(), isBest: isBest && n > 0 };
    const log = readLog(); log.push({ n, t: lastRun.t }); store.set(LOG_KEY, JSON.stringify(log.slice(-300)));
    prepCard(lastRun);
    setTimeout(() => {
      ui.end.hidden = false; ui.end.classList.add('on');
      ui.end.style.setProperty('--tb', t.col ? t.col[0] : '#f6e3c8'); ui.end.style.setProperty('--ts', t.col ? t.col[1] : '#e4572e');
      $('.sg-seal-t').textContent = hm(n); $('.sg-seal-f').textContent = n + ' 層';
      $('.sg-rsil').innerHTML = t.svg ? towerSvg(t, 'big') : '';
      $('.sg-res').textContent = t.n ? '恭喜你蓋出了' : '這次沒蓋起來';
      $('.sg-tname').textContent = t.n ? `${t.name}的高度！` : '再試一次吧';
      $('.sg-chips').innerHTML = t.n ? [t.place, t.year, `約 ${fmtH(t.h)}`].filter(Boolean).map(x => `<span>${x}</span>`).join('') + (t.title ? `<span class="hl">${t.title}</span>` : '') : '';
      $('.sg-note').textContent = t.note;
      const eg = $('.sg-egg'); eg.hidden = !t.egg; eg.innerHTML = t.egg ? `<b>彩蛋</b>${t.egg}` : '';
      $('.sg-stats').innerHTML = `<span><b>${n}</b>層</span><span><b>${hm(n).split(' ')[0]}</b>${hm(n).split(' ')[1]}</span><span class="${isBest && n ? 'nb' : ''}"><b>${best}</b>${isBest && n ? '新紀錄！' : '最高紀錄'}</span>`;
      const nt = nextTier(n);
      /* 下一個目標：下一棟可以收進圖鑑的建築，以及離它還差幾層（進度條從目前這一級算起） */
      const gp = nt ? Math.round(clamp((n - t.n) / (nt.n - t.n)) * 100) : 100;
      $('.sg-goal').innerHTML = nt
        ? `<small>下一個目標</small><b>${esc(nt.name)}<em>${fmtH(nt.h)}・第 ${nt.n} 層</em></b><span>還差 <strong>${nt.n - n}</strong> 層</span><i class="sg-goal-bar" aria-hidden="true"><i style="width:${gp}%"></i></i>`
        : '<small>下一個目標</small><b>你已經蓋到最高的高度了！</b>';
      showUpload();
      ui.end.querySelector('.sg-again').focus({ preventScroll: true });
    }, 900);
  }
  /* ---------- 我的紀錄（存在這台裝置的 localStorage，不上傳） ---------- */
  const LOG_KEY = 'vi-stack-log1';
  let lastRun = null;
  function readLog() { try { const a = JSON.parse(store.get(LOG_KEY) || '[]'); return Array.isArray(a) ? a.filter(x => x && Number.isFinite(x.n) && Number.isFinite(x.t)) : []; } catch { return []; } }
  const dayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const weekStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
  const fmtDate = (t, time) => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}` + (time ? ` ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : ''); };
  function recStats() {
    const log = readLog(), d0 = dayStart(), w0 = weekStart(), mx = a => a.reduce((m, x) => Math.max(m, x.n), 0);
    return { log, plays: log.length, today: mx(log.filter(x => x.t >= d0)), week: mx(log.filter(x => x.t >= w0)), all: Math.max(best, mx(log)) };
  }
  function renderRec() {
    const s = recStats(), top = [...s.log].sort((a, b) => b.n - a.n || a.t - b.t).slice(0, 8), recent = [...s.log].reverse().slice(0, 6);
    const cell = (k, v) => `<div><small>${k}</small><b>${v ? v + ' 層' : '—'}</b><em>${v ? hm(v) : '還沒有紀錄'}</em></div>`;
    $('.sg-rec-body').innerHTML = !s.plays && !best ? '<p class="sg-rec-empty">還沒有紀錄。蓋完一棟樓，成績就會記在這裡。</p>' : `
      <div class="sg-rec-sum">${cell('今日最佳', s.today)}${cell('本週最佳', s.week)}${cell('最高紀錄', s.all)}</div>
      <p class="sg-rec-n">一共蓋了 <b>${s.plays}</b> 棟</p>
      ${top.length ? `<h4>我的前幾名</h4><ol class="sg-rec-list">${top.map((x, i) => `<li><span class="rk">${i + 1}</span><b>${x.n} 層</b><span>${tierOf(x.n).name}</span><time>${fmtDate(x.t)}</time></li>`).join('')}</ol>` : ''}
      ${recent.length ? `<h4>最近幾局</h4><ol class="sg-rec-list recent">${recent.map(x => `<li><b>${x.n} 層</b><span>${hm(x.n)}</span><time>${fmtDate(x.t, true)}</time></li>`).join('')}</ol>` : ''}`;
  }

  /* ---------- 排行榜：玩家自己按「送出」才上傳；連不上時遊戲照樣能玩 ---------- */
  const lbEl = $('.sg-lb'), lbBody = $('.sg-lb-body'), upEl = $('.sg-up'), nameEl = $('.sg-name'), sendEl = $('.sg-send'), upMsg = $('.sg-up-msg');
  const UP_NOTE = '暱稱會公開顯示，請不要填本名或電話。';
  let run = { drops: [], pass: null }, lbPeriod = 'week', lbCache = {}, lbFrom = null;
  async function api(path, body) {
    const res = await fetch('/api/tower/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '排行榜暫時連不上，等一下再試');
    return data;
  }
  const errText = e => e instanceof TypeError ? '網路連不上，等一下再試' : e.message;
  /* 開局時領通行證，伺服器靠它知道這一局是什麼時候開始的 */
  function startRun() { lbCache = {}; run = { drops: [], pass: api('run', {}).then(d => d.run).catch(() => null) }; }
  /* 這台裝置的隨機代碼：讓同一個人的成績算在一起，不含任何個人資料 */
  function playerId() {
    let id = store.get('vi-stack-player');
    if (!/^[0-9a-f-]{36}$/.test(id || '')) { const b = crypto.getRandomValues(new Uint8Array(16)), h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); id = [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-'); store.set('vi-stack-player', id); }
    return id;
  }
  function showUpload() {
    upEl.hidden = n < 1; nameEl.value = store.get('vi-stack-name') || ''; nameEl.disabled = sendEl.disabled = false; sendEl.textContent = '送出';
    upMsg.className = 'sg-up-msg'; upMsg.textContent = UP_NOTE;
  }
  async function send() {
    if (sendEl.disabled) return;
    const mine = run, name = nameEl.value.trim();
    const say = (t, cls) => { upMsg.className = 'sg-up-msg ' + cls; upMsg.textContent = t; };
    if (!name) { say('先取個暱稱吧', 'bad'); nameEl.focus(); return; }
    nameEl.disabled = sendEl.disabled = true; sendEl.textContent = '送出中…';
    let ok = false;
    try {
      const pass = await mine.pass;
      if (!pass) throw new Error('開局時沒連上排行榜，這一局沒辦法上榜。再蓋一棟吧！');
      const d = await api('score', { run: pass, name, player: playerId(), drops: mine.drops });
      ok = true; store.set('vi-stack-name', d.name); lbCache = { week: d.week, all: d.all };
      if (run === mine) say(`已送出！你是本週第 ${d.week.me?.rank ?? '—'} 名、歷史第 ${d.all.me?.rank ?? '—'} 名（取你最好的一局）`, 'good');
    } catch (e) { if (run === mine) say(errText(e), 'bad'); }
    if (run !== mine) return;   /* 等待時已經開了下一局 */
    sendEl.textContent = ok ? '已送出' : '送出'; nameEl.disabled = sendEl.disabled = ok;
  }
  sendEl.addEventListener('click', send);
  nameEl.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } else if (e.key === 'Escape') nameEl.blur(); });
  const lbRow = r => `<li class="${r.me ? 'me' : ''}"><span class="rk">${r.rank}</span><b>${esc(r.name)}${r.me ? '<i>你</i>' : ''}</b><span>${tierOf(r.floors).name}</span><em>${r.floors} 層</em></li>`;
  function renderLb(d) {
    lbBody.innerHTML = !d.top.length ? `<p class="sg-rec-empty">${lbPeriod === 'week' ? '這週還沒有人上榜，第一名等你來拿。' : '還沒有人上榜，第一名等你來拿。'}</p>`
      : `<ol class="sg-rec-list sg-lb-list">${d.top.map(lbRow).join('')}</ol>${d.me && !d.top.some(r => r.me) ? `<p class="sg-lb-mine">你的名次</p><ol class="sg-rec-list sg-lb-list">${lbRow(d.me)}</ol>` : ''}`;
  }
  async function loadLb(p) {
    lbPeriod = p; lbEl.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === p)));
    if (lbCache[p]) { renderLb(lbCache[p]); return; }
    lbBody.innerHTML = '<p class="sg-rec-empty">讀取中…</p>';
    try { const d = await api('leaderboard?period=' + p); if (lbPeriod === p) renderLb(d); }
    catch (e) { if (lbPeriod === p) lbBody.innerHTML = `<p class="sg-rec-empty">${esc(errText(e))}</p>`; }
  }
  function closeLb() { lbEl.hidden = true; if (lbFrom) lbFrom.hidden = false; }
  root.querySelectorAll('.sg-lbbtn').forEach(b => b.addEventListener('click', () => { lbFrom = b.closest('.sg-panel'); lbFrom.hidden = true; lbEl.hidden = false; loadLb(lbPeriod); }));
  lbEl.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => loadLb(b.dataset.p)));
  $('.sg-lb-x').addEventListener('click', closeLb);

  /* ---------- 成績圖片：用 canvas 畫一張 1080×1350 的直式卡片 ---------- */
  const SHARE_URL = 'https://value-isle.zonetai.com/tower';
  const cssVar = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
  function towerImg(t) {
    if (!t.svg) return Promise.resolve(null);
    const b = t.col ? t.col[0] : '#f2c9a8', s = t.col ? t.col[1] : '#e4572e';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 240" width="480" height="960"><style>.g{stroke:#b9ab8f;stroke-width:1.5;fill:none}.b{fill:${b};stroke:#1d1a16;stroke-width:1.4;stroke-linejoin:round}.s{fill:${s};stroke:#1d1a16;stroke-width:1.4;stroke-linejoin:round}.w{fill:#3b4a5a}.l{fill:none;stroke:#1d1a16;stroke-width:1;stroke-linecap:round;opacity:.55}</style>${t.svg}</svg>`;
    return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  }
  /* 版型跟網站一致：紙色底、墨綠主色、宋體標題、Outfit 數字、細線，右上一枚朱紅「完工」印章 */
  async function drawCard(run) {
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), t = tierOf(run.n), st = recStats();
    const SERIF = `'Chiron Sung HK','Noto Serif TC','PMingLiU',serif`, SANS = `'Chiron Hei HK','PingFang TC','Microsoft JhengHei',sans-serif`, NUM = `'Outfit','Chiron Hei HK',sans-serif`;
    const PAPER = '#f7f5f0', SURF = '#fffefb', INK = '#17211f', INK2 = '#47514e', INK3 = '#5c6460', LINE = '#e2ddd2', LINE2 = '#c9c2b4', ACC = '#004953', ACCI = '#00343b', SEAL = '#a3402a';
    const hs = hm(run.n).split(' ');
    const title = t.n ? `${t.name}的高度` : '這次還沒蓋起來';
    const sub = t.n ? [t.place, t.year].filter(Boolean).join('・') : '下一局一定行';
    /* Google Fonts 的中文字是分片下載的：先把卡片上會用到的字載進來，畫出來才不會變成系統字 */
    try {
      await Promise.all([
        document.fonts.load(`900 80px 'Chiron Sung HK'`, `價值島蓋高樓完工${title}你能多？`),
        document.fonts.load(`500 30px 'Chiron Hei HK'`, `${sub}這一局本週最佳最高紀錄層新蓋出了的高度`),
        document.fonts.load(`300 200px 'Outfit'`, `0123456789/.:-${hs[0]}${hs[1] || ''}value-isle.zonetai.com/tower VALUE ISLE TOWER`),
      ]);
    } catch {}
    const fit = (txt, max, size, fam, weight) => { let z = size; do { g.font = `${weight} ${z}px ${fam}`; z -= 2; } while (g.measureText(txt).width > max && z > 20); };
    const X = 72;
    /* 底 */
    g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
    /* 頁眉：像網站的刊頭，英文小字＋宋體品牌，下面一條墨線 */
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = ACC; g.font = `500 22px ${NUM}`; if ('letterSpacing' in g) g.letterSpacing = '6px';
    g.fillText('VALUE ISLE · TOWER', X, 92);
    if ('letterSpacing' in g) g.letterSpacing = '4px';
    g.fillStyle = INK; g.font = `900 40px ${SERIF}`; g.fillText('價值島・蓋高樓', X, 148);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    g.textAlign = 'right'; g.fillStyle = INK3; g.font = `400 24px ${NUM}`; g.fillText(fmtDate(run.t, false), W - X, 148);
    g.fillStyle = INK; g.fillRect(X, 176, W - X * 2, 2);
    /* 左：塔，畫在淡天色的格子裡，底下一條地平線 */
    const PX = X, PY = 214, PW = 420, PH = 720;
    const sky = g.createLinearGradient(0, PY, 0, PY + PH); sky.addColorStop(0, '#e3ecea'); sky.addColorStop(1, SURF);
    g.fillStyle = sky; g.fillRect(PX, PY, PW, PH);
    g.strokeStyle = LINE2; g.lineWidth = 1.5; g.strokeRect(PX + .75, PY + .75, PW - 1.5, PH - 1.5);
    const im = await towerImg(t);
    const ground = PY + PH - 56;
    if (im) { const th = 620; g.drawImage(im, PX + PW / 2 - th / 4, ground - th * 232 / 240, th / 2, th); }
    else { g.textAlign = 'center'; g.fillStyle = INK3; g.font = `900 56px ${SERIF}`; g.fillText('空地', PX + PW / 2, ground - 120); }
    g.fillStyle = INK; g.fillRect(PX, ground, PW, 2);
    g.fillStyle = '#eeeae1'; g.fillRect(PX + 1.5, ground + 2, PW - 3, PH - (ground - PY) - 3.5);
    /* 右：大數字 */
    const RX = PX + PW + 56, RW = W - X - RX;
    g.textAlign = 'left';
    g.fillStyle = INK3; g.font = `500 28px ${SANS}`; g.fillText(t.n ? '這一局蓋出了' : '這一局', RX, PY + 44);
    fit(String(run.n), RW - 90, 230, NUM, 300); g.fillStyle = INK; g.fillText(String(run.n), RX - 8, PY + 250);
    const nw = g.measureText(String(run.n)).width;
    g.font = `900 52px ${SERIF}`; g.fillStyle = INK; g.fillText('層', RX + nw + 6, PY + 250);
    g.fillStyle = ACC; g.font = `400 40px ${NUM}`; g.fillText(`${hs[0]} ${hs[1] || ''}`.trim(), RX, PY + 320);
    g.fillStyle = LINE2; g.fillRect(RX, PY + 360, RW, 1.5);
    fit(title, RW, 58, SERIF, 900); g.fillStyle = INK; g.fillText(title, RX, PY + 440);
    fit(sub, RW, 30, SANS, 500); g.fillStyle = INK2; g.fillText(sub, RX, PY + 494);
    if (run.isBest) {
      g.strokeStyle = SEAL; g.lineWidth = 2; g.strokeRect(RX + 1, PY + 540, 150, 50);
      g.fillStyle = SEAL; g.font = `900 28px ${SERIF}`; g.textAlign = 'center'; g.fillText('新紀錄', RX + 76, PY + 576); g.textAlign = 'left';
    }
    /* 朱紅印章：方形「完工」二字，微微歪一點（有蓋起來才蓋章） */
    if (t.n) {
    g.save(); g.translate(RX + RW - 92, PY + PH - 120); g.rotate(-0.08); g.globalAlpha = .92;
    g.strokeStyle = SEAL; g.lineWidth = 6; g.strokeRect(-78, -78, 156, 156); g.lineWidth = 2; g.strokeRect(-66, -66, 132, 132);
    g.fillStyle = SEAL; g.font = `900 52px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('完', 0, -26); g.fillText('工', 0, 32);
    g.restore(); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    }
    /* 三格數字：細線分隔 */
    const SY = PY + PH + 48, bw = (W - X * 2) / 3;
    g.fillStyle = INK; g.fillRect(X, SY, W - X * 2, 2);
    [['這一局', run.n], ['本週最佳', Math.max(st.week, run.n)], ['最高紀錄', Math.max(st.all, run.n)]].forEach(([k, v], i) => {
      const x = X + i * bw + (i ? 28 : 0);
      if (i) { g.fillStyle = LINE2; g.fillRect(X + i * bw, SY + 28, 1.5, 120); }
      g.fillStyle = INK3; g.font = `500 26px ${SANS}`; g.fillText(k, x, SY + 64);
      g.fillStyle = INK; g.font = `300 72px ${NUM}`; g.fillText(String(v), x, SY + 140);
      const w = g.measureText(String(v)).width; g.font = `500 26px ${SANS}`; g.fillStyle = INK2; g.fillText('層', x + w + 8, SY + 140);
    });
    g.fillStyle = LINE2; g.fillRect(X, SY + 176, W - X * 2, 1.5);
    /* 頁尾：墨綠色帶 */
    g.fillStyle = ACCI; g.fillRect(0, H - 128, W, 128);
    g.fillStyle = '#ffffff'; g.font = `900 42px ${SERIF}`; if ('letterSpacing' in g) g.letterSpacing = '4px';
    g.fillText('你能蓋多高？', X, H - 52);
    if ('letterSpacing' in g) g.letterSpacing = '1px';
    g.textAlign = 'right'; g.fillStyle = '#cfe0dd'; g.font = `400 30px ${NUM}`; g.fillText('value-isle.zonetai.com/tower', W - X, H - 56);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    return new Promise(res => c.toBlob(b => res(b), 'image/png'));
  }
  const picEl = $('.sg-pic'), recEl = $('.sg-rec');
  let picBlob = null, picUrl = '', picFrom = null;
  const shareText = run => { const t = tierOf(run.n); return t.n ? `我在價值島的「蓋高樓」蓋出了「${t.name}」的高度：${run.n} 層、${hm(run.n)}！你能蓋多高？` : '我在價值島玩「蓋高樓」，你能蓋多高？'; };
  const picMsg = m => { const el = $('.sg-pic-msg'); el.textContent = m; el.hidden = false; clearTimeout(picMsg.t); picMsg.t = setTimeout(() => { el.hidden = true; }, 2800); };
  /* 遊戲一結束就先在背景畫好成績圖：結束畫面直接顯示，按「分享成績」可以馬上叫出分享選單（不用等畫圖） */
  let endBlob = null, endBlobP = null, endUrl = '';
  function prepCard(run) {
    endBlob = null; const btn = $('.sg-card-btn'), poster = $('.sg-poster');
    btn.hidden = true; poster.classList.remove('has-card');
    endBlobP = drawCard(run).then(b => {
      if (run !== lastRun) return b;
      endBlob = b;
      if (b) { if (endUrl) URL.revokeObjectURL(endUrl); endUrl = URL.createObjectURL(b); $('.sg-endcard').src = endUrl; btn.hidden = false; poster.classList.add('has-card'); }
      return b;
    }).catch(() => null);
  }
  async function openPic(from, autoCopy = false) {
    const run = lastRun || { n, t: Date.now(), isBest: false };
    picFrom = from; from.hidden = true; picEl.hidden = false; $('.sg-pic-msg').hidden = true;
    const img = $('.sg-pic-img'); img.removeAttribute('src'); picEl.classList.add('busy');
    picBlob = from === ui.end && lastRun ? (endBlob || await endBlobP) : await drawCard(run); picEl.classList.remove('busy');
    if (picUrl && picUrl !== endUrl) URL.revokeObjectURL(picUrl);
    if (!picBlob) { picMsg('這台裝置沒辦法產生圖片，可以改用複製連結。'); return; }
    picUrl = picBlob === endBlob && endUrl ? endUrl : URL.createObjectURL(picBlob); img.src = picUrl;
    const f = new File([picBlob], 'value-isle-tower.png', { type: 'image/png' });
    const canFile = !!(navigator.canShare && navigator.canShare({ files: [f] }));
    $('.sg-pic-share').hidden = !canFile;
    $('.sg-pic-cp').hidden = canFile || !(navigator.clipboard?.write && window.ClipboardItem);
    $('.sg-pic-dl').textContent = canFile ? '存成圖片' : '下載圖片';
    /* 電腦上按「分享成績」：打開預覽的同時就把圖片複製好，到 LINE、Facebook 直接貼上 */
    if (autoCopy && !canFile && navigator.clipboard?.write && window.ClipboardItem) {
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': picBlob })]); picMsg('成績圖已經複製好了，到 LINE 或 Facebook 的對話框貼上（Ctrl＋V）就能傳出去。'); } catch {}
    }
  }
  function closePic() { picEl.hidden = true; if (picFrom) picFrom.hidden = false; }
  $('.sg-pic-x').addEventListener('click', closePic);
  $('.sg-pic-share').addEventListener('click', async () => {
    if (!picBlob) return;
    const run = lastRun || { n }, f = new File([picBlob], `value-isle-tower-${run.n}.png`, { type: 'image/png' });
    try { await navigator.share({ files: [f], title: '價值島・蓋高樓', text: shareText(run) + ' ' + SHARE_URL }); } catch {}
  });
  $('.sg-pic-cp').addEventListener('click', async () => {
    if (!picBlob) return;
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': picBlob })]); picMsg('圖片已複製，到 LINE 或 Facebook 的對話框貼上（Ctrl＋V）就能傳出去。'); }
    catch { picMsg('這個瀏覽器不能複製圖片，請改用「下載圖片」再傳。'); }
  });
  $('.sg-pic-dl').addEventListener('click', () => {
    if (!picUrl) return;
    const a = document.createElement('a'); a.href = picUrl; a.download = `value-isle-tower-${(lastRun || { n }).n}.png`; document.body.appendChild(a); a.click(); a.remove();
    picMsg(matchMedia('(pointer:coarse)').matches ? '如果沒有自動存檔，可以長按圖片選「儲存影像」。' : '圖片已經下載。');
  });
  $('.sg-pic-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(shareText(lastRun || { n }) + ' ' + SHARE_URL); picMsg('已複製，可以貼到 LINE 給朋友。'); } catch { picMsg(SHARE_URL); }
  });
  function openRec(from) { renderRec(); from.hidden = true; recEl.hidden = false; recEl.dataset.from = from === ui.start ? 'start' : 'end'; }
  function closeRec() { recEl.hidden = true; (recEl.dataset.from === 'end' ? ui.end : ui.start).hidden = false; }
  $('.sg-recbtn').addEventListener('click', () => openRec(ui.start));
  $('.sg-rec-x').addEventListener('click', closeRec);

  ui.start.querySelector('.sg-best').textContent = best ? `你的最高紀錄：${best} 層（${hm(best)}，${tierOf(best).name}）` : '';

  /* ---------- 高樓圖鑑 ---------- */
  const dexEl = $('.sg-dex'), grid = dexEl.querySelector('.sg-dex-grid'), det = dexEl.querySelector('.sg-dex-d');
  let dexFrom = null;
  function openDex(from) {
    dexFrom = from; from.hidden = true; dexEl.hidden = false; det.hidden = true; grid.hidden = false;
    const list = TOWERS.slice(1), got = list.filter(t => dex.includes(t.id) || best >= t.n);
    dexEl.querySelector('.sg-dex-c').textContent = `已收集 ${got.length} / ${list.length}`;
    grid.innerHTML = list.map(t => { const on = got.includes(t); return `<button class="sg-card${on ? ' on' : ''}${t.special ? ' sp' : ''}${t.space ? ' space' : ''}" data-id="${t.id}" aria-label="${on ? t.name : '還沒解鎖'}">${towerSvg(t)}<b>${on ? t.name : '？？？'}</b><small>${on ? t.place : `蓋到 ${t.n} 層解鎖`}</small><em>${fmtH(t.h)}</em></button>`; }).join('');
  }
  grid.addEventListener('click', e => {
    const b = e.target.closest('.sg-card'); if (!b) return;
    const t = TOWERS.find(x => x.id === b.dataset.id), on = b.classList.contains('on');
    const inf = INFO[t.id], ph = on ? photoOf(t.id) : null;
    det.innerHTML = `<button class="sg-dex-back">← 回圖鑑</button>
      <article class="sg-dd3">
        ${ph ? `<figure class="sg-hero"><img src="${ph.src}" alt="${esc(t.name)}的照片" loading="lazy" decoding="async"><figcaption>照片：<a href="${ph.url}" target="_blank" rel="noopener noreferrer">${esc(ph.by)}</a>・${esc(ph.lic)}・Wikimedia Commons</figcaption></figure>`
             : `<div class="sg-hero sg-hero-art">${towerSvg(t, on ? 'big' : 'big locked')}</div>`}
        <header class="sg-dd-head">
          ${ph ? `<span class="sg-dd-ic" style="--ib:${t.col ? t.col[0] : '#f6e3c8'};--is:${t.col ? t.col[1] : '#e4572e'}">${towerSvg(t, 'ic')}</span>` : ''}
          <div><small>${on ? esc(t.place) : '還沒解鎖'}</small><h4>${on ? esc(t.name) : '？？？'}</h4>
          <p class="sg-dt">${on ? [t.title, t.year].filter(Boolean).map(esc).join('・') : `蓋到 ${t.n} 層（${hm(t.n)}）就能解鎖`}</p></div>
        </header>
        ${on && inf ? `<dl class="sg-facts">${inf.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : `<p class="sg-dh"><b>${fmtH(t.h)}</b> ＝ 第 <b>${t.n}</b> 層</p>`}
        ${on && inf ? `<p class="sg-sci">${esc(inf.sci)}</p>` : ''}
        ${on ? `<p class="sg-nt">${esc(t.note)}</p>` : ''}
        ${on && t.egg ? `<p class="sg-egg"><b>彩蛋</b>${esc(t.egg)}</p>` : ''}
        ${on ? `<p class="sg-dh2">在遊戲裡：第 <b>${t.n}</b> 層解鎖（${fmtH(t.h)}）</p>` : ''}
      </article>`;
    grid.hidden = true; det.hidden = false;
    det.querySelectorAll('.sg-dd-ic svg').forEach(fitSvg);
  });
  det.addEventListener('click', e => { if (e.target.closest('.sg-dex-back')) { det.hidden = true; grid.hidden = false; } });
  dexEl.querySelector('.sg-dex-x').addEventListener('click', () => { dexEl.hidden = true; if (dexFrom) dexFrom.hidden = false; });
  root.querySelectorAll('.sg-dexbtn').forEach(b => b.addEventListener('click', () => openDex(b.closest('.sg-panel'))));

  /* 小圖示：依圖案實際的範圍重新取景，行星、衛星這種只占中間一小塊的圖也會填滿 */
  function fitSvg(svg) {
    try {
      const b = svg.getBBox(); if (!b.width || !b.height) return;
      const p = Math.max(b.width, b.height) * 0.08;
      svg.setAttribute('viewBox', `${b.x - p} ${b.y - p} ${b.width + p * 2} ${b.height + p * 2}`);
    } catch {}
  }

  /* ---------- 輸入 ---------- */
  const onDown = e => { if (e.target.closest('button,.sg-panel')) return; if (!dexEl.hidden || !picEl.hidden || !recEl.hidden || !lbEl.hidden) return; if (!over) { e.preventDefault(); drop(); } };
  const onKey = e => {
    if (e.key === 'Escape') { if (!picEl.hidden) { closePic(); return; } if (!recEl.hidden) { closeRec(); return; } if (!lbEl.hidden) { closeLb(); return; } if (!dexEl.hidden) { dexEl.querySelector('.sg-dex-x').click(); return; } close(); return; }
    if (e.key === ' ' || e.key === 'Enter') { if (!over) { e.preventDefault(); drop(); } else if (!ui.end.hidden && e.key === ' ') { e.preventDefault(); again(); } }
  };
  function begin() { ui.start.hidden = true; reset(); }
  function again() { ui.end.hidden = true; ui.end.classList.remove('on'); reset(); }
  root.addEventListener('pointerdown', onDown);
  window.addEventListener('keydown', onKey);
  $('.sg-go').addEventListener('click', begin);
  $('.sg-again').addEventListener('click', again);
  $('.sg-back').addEventListener('click', () => close());
  $('.sg-x').addEventListener('click', () => close());
  /* 邀朋友來玩：分享遊戲的專屬網址 */
  $('.sg-invite').addEventListener('click', async () => {
    const url = 'https://value-isle.zonetai.com/tower', text = '來玩價值島的「蓋高樓」：從透天厝蓋到台北 101，再一路蓋到太空。你能蓋多高？';
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: '價值島・蓋高樓', text, url }); } catch {} return; }
    try { await navigator.clipboard.writeText(text + ' ' + url); } catch {}
    const m = $('.sg-invited'); m.hidden = false; setTimeout(() => { m.hidden = true; }, 2600);
  });
  /* 分享成績：一鍵完成。手機直接叫出系統分享選單（LINE、IG、FB…）並帶上成績圖；
     電腦打開成績圖並自動複製，貼上就能傳。分享選單叫不出來時，改開成績圖讓人存下來 */
  async function quickShare() {
    const run = lastRun || { n, t: Date.now(), isBest: false };
    const blob = endBlob;
    if (blob) {
      const f = new File([blob], `value-isle-tower-${run.n}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f], title: '價值島・蓋高樓', text: shareText(run) + ' ' + SHARE_URL }); return; }
        catch (e) { if (e && e.name === 'AbortError') return; }
      }
    }
    openPic(ui.end, true);
  }
  $('.sg-share').addEventListener('click', quickShare);
  $('.sg-card-btn').addEventListener('click', () => openPic(ui.end));
  setTimeout(() => $('.sg-go').focus({ preventScroll: true }), 50);

  /* ---------- 尺寸 ---------- */
  function resize() {
    const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h); camera.aspect = w / h;
    camera.fov = w >= h ? 38 : Math.min(62, 2 * Math.atan(Math.tan(38 * Math.PI / 360) / (w / h) * 0.8) * 180 / Math.PI);
    camera.updateProjectionMatrix();
  }
  resize(); window.addEventListener('resize', resize);

  /* ---------- 天空：越高越接近傍晚，再高變成夜晚（窗戶亮燈、星星） ---------- */
  const SKY = [[0, '#c6e0ec', '#f5efe3'], [65, '#a7c9e4', '#fbe6cc'], [120, '#f3a47c', '#6d77b3'], [180, '#1d2a55', '#3a4d86'], [280, '#0f1a44', '#2c3f7a'], [440, '#1a0f3d', '#4b2f7a'], [580, '#2a1a5e', '#e88aa8'], [319, '#0b1a4a', '#3b5fa0'], [330, '#060a24', '#1a2a5a'], [361, '#020308', '#0a0f24'], [900, '#020308', '#0a0f24']];
  const hex = c => new THREE.Color(c);
  let night = 0;
  function sky(fl) {
    let i = 0; while (i < SKY.length - 2 && fl > SKY[i + 1][0]) i++;
    const [a0, t0, b0] = SKY[i], [a1, t1, b1] = SKY[i + 1], u = clamp((fl - a0) / (a1 - a0));
    const top = hex(t0).lerp(hex(t1), u), bot = hex(b0).lerp(hex(b1), u);
    root.style.setProperty('--sg-top', '#' + top.getHexString()); root.style.setProperty('--sg-bot', '#' + bot.getHexString());
    const nn = fl > 330 ? 1 : clamp((fl - 115) / 60) * (fl > 260 && fl < 300 ? 0.6 : 1);
    if (Math.abs(nn - night) > 0.01) { night = nn; root.style.setProperty('--sg-stars', String(nn)); bands.forEach(m => { m.emissiveIntensity = nn * 1.1; }); sun.intensity = lerp(2.1, 0.5, nn); hemi.intensity = lerp(1.35, 0.6, nn); }
  }

  /* ---------- 每一格 ---------- */
  const clock = new THREE.Clock(); let raf = 0, T = 0;
  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05); T += dt;
    if (cur && !over) {
      const ax = cur.axis; cur[ax] += cur.dir * speed * dt;
      if (cur[ax] > RANGE) { cur[ax] = RANGE; cur.dir = -1; } else if (cur[ax] < -RANGE) { cur[ax] = -RANGE; cur.dir = 1; }
      cur.g.position.set(cur.x, topY() + Math.sin(T * 6) * 0.01, cur.z);
    }
    if (!over) for (let i = 0; i < stack.length - 30; i++) stack[i].g.visible = stack[i].g.position.y > camY - 16;
    else if (stack.length > 30 && !stack[0].g.visible) stack.forEach(q => { q.g.visible = true; });
    updateGuide();
    /* 剛放下的樓層：壓一下再彈回來 */
    for (let i = Math.max(0, stack.length - 3); i < stack.length; i++) { const s = stack[i], u = s.g.userData; if (u.land === undefined || u.land >= 1) continue; u.land = Math.min(1, u.land + dt * 5); const k = Math.sin(u.land * Math.PI) * 0.12; s.g.scale.set(s.w * (1 + k * 0.25), 1 - k, s.d * (1 + k * 0.25)); }
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i]; d.t += dt; d.v.y -= 11 * dt; d.g.position.addScaledVector(d.v, dt);
      d.g.rotation.x += d.av.x * dt; d.g.rotation.z += d.av.z * dt;
      if (d.g.position.y < -14) { scene.remove(d.g); debris.splice(i, 1); }
    }
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt; const u = f.t / f.life;
      if (u >= 1) { scene.remove(f.m); f.m.material.dispose(); fx.splice(i, 1); continue; }
      if (f.kind === 'ring') { const s = 1 + u * 0.7; f.m.scale.set(f.w * 1.41 * s, 1, f.d * 1.41 * s); f.m.material.opacity = 0.9 * (1 - u); }
      else if (f.kind === 'puff') { f.m.position.addScaledVector(f.v, dt); f.v.multiplyScalar(0.94); f.m.scale.setScalar(1 + u * 2); f.m.material.opacity = 0.6 * (1 - u); }
      else { f.v.y -= 6 * dt; f.v.multiplyScalar(0.985); f.m.position.addScaledVector(f.v, dt); f.m.rotation.x += f.av.x * dt; f.m.rotation.y += f.av.y * dt; f.m.material.opacity = 1 - Math.max(0, u - 0.7) / 0.3; }
    }
    jib.rotation.y = Math.sin(T * 0.25) * 1.2; mast.scale.y = Math.max(5, topY() + 1.6); jib.position.y = mast.scale.y;
    for (let i = bodies.length - 1; i >= 0; i--) { const o = bodies[i]; o.t += dt; o.m.position.x += dt * 1.6; o.m.position.y += (topY() + 2 - o.m.position.y) * Math.min(1, dt * 0.6); o.m.rotation.y += dt * 0.2; if (o.t > 26) { scene.remove(o.m); bodies.splice(i, 1); } }
    clouds.forEach(c => { c.position.x += c.userData.dir * c.userData.sp * dt; if (c.position.x > 14) c.position.x = -14; if (c.position.x < -14) c.position.x = 14; });
    /* 鏡頭：跟著樓頂往上；遊戲結束時拉遠看整棟 */
    const h = topY(), want = over && started ? Math.max(2, h * 0.5) : h + 0.9;
    camY = lerp(camY, want, 1 - Math.exp(-dt * (over ? 1.6 : 4)));
    const dist = over && started ? Math.max(10, h * 1.25 + 5) : 9.5;
    const ang = 0.78 + (reduce ? 0 : Math.sin(T * 0.12) * 0.08);
    const lift = over && started ? 0.22 : 0.5;
    camera.position.set(Math.sin(ang) * dist, camY + dist * lift, Math.cos(ang) * dist); camera.lookAt(0, camY, 0);
    sun.position.set(5, camY + 9, 4); sun.target.position.set(0, camY - 1, 0);
    sky(h > FOUND ? (h - FOUND) / H : 0);
    renderer.render(scene, camera);
  }
  frame();

  let closed = false;
  function close() {
    if (closed) return; closed = true;
    cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('keydown', onKey);
    clearScene();
    scene.traverse(o => { if (o.isMesh) { o.geometry?.dispose?.(); o.material?.dispose?.(); } });
    renderer.dispose(); renderer.forceContextLoss?.();
    if (picUrl) URL.revokeObjectURL(picUrl);
    root.remove(); document.documentElement.classList.remove('sg-open');
    onClose?.();
  }
  return { close };
}
