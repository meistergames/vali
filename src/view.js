/* Vali — 3D görünüm (Three.js). Durumu değiştirmez; G'yi okuyup çizer.
   Kare (x,y) dünyada (x - N/2 + .5, 0, y - N/2 + .5) noktasına düşer. */
import * as THREE from 'three';

const V = self.Vali;
const C = (h) => new THREE.Color(h);
const pick = (arr, r) => arr[Math.floor(r * arr.length) % arr.length];

const PAL = {
  grass: ['#86b55e', '#80af58', '#8cba63', '#7caa55'], forestFloor: '#5d8c43',
  bed: '#43605f', bank: '#8c7552', skirt: '#6b5a44', skirtDark: '#4e4132',
  rock: ['#9a9188', '#8e857b', '#a59c90'], snow: '#eef1f2',
  roadDirt: '#b4936a', roadStone: '#a39a86', bridge: '#8a6845', rail: '#6d5134',
  wall: ['#ece0c4', '#e6d4b3', '#dccaa6', '#f0e7d3'], roof: ['#a9553a', '#9b4a33', '#b8673f', '#7f4b3a'],
  wall3: ['#dac5a7', '#cbb391', '#e2cfb2', '#c1ab8c'], roof3: ['#5f5852', '#6c4b3b', '#555e66'],
  comWall: ['#d9cba9', '#cfbc98', '#e3d6ba'], comRoof: ['#5b6b78', '#4f5d68', '#66717a'],
  awning: ['#c0392b', '#2e86c1', '#27ae60', '#d4ac0d', '#7d4a63'],
  timber: '#c9a56f', barn: '#9c3b2e', barnRoof: '#4a3b34', silo: '#c7c2b8', hay: '#d8b85a',
  stone: '#bdb5a5', waterLit: '#5aa6d6', crimson: '#b0262f', govWall: '#efe6d2', govRoof: '#7b3f2e',
  leaf: ['#3f7a3a', '#4c8a3f', '#356b35', '#5a9446', '#2f6431'], trunk: '#6e4f33',
  zone: { 1: '#4cbf6a', 2: '#e6c445', 3: '#4a90e2' },
};
// Mevsime göre tarla rengi (ay 0 = Ocak)
const FIELD = ['#7d6a4c', '#7d6a4c', '#8a8f4e', '#7fa84a', '#79b048', '#a6b84c', '#cdb756', '#d9b24f', '#c99f4a', '#9a7d4c', '#86704c', '#7d6a4c'];

export function createView(canvas, G0) {
  let G = G0, N = G.N;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.16;
  const scene = new THREE.Scene();
  const sky = C('#b9cdb4');
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 60, 170);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 400);

  const hemi = new THREE.HemisphereLight('#cfe4ff', '#8f7d58', 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffe6bd', 3.4);
  sun.castShadow = true;
  const small = Math.min(innerWidth, innerHeight) < 600;
  sun.shadow.mapSize.set(small ? 1536 : 2048, small ? 1536 : 2048); sun.shadow.radius = 2.5;
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  scene.add(sun); scene.add(sun.target);
  const SUN_DIR = new THREE.Vector3(-0.72, 0.9, 0.42).normalize();
  const LK = lookUniforms();

  const world = new THREE.Group(); scene.add(world);
  const W = (x) => x - N / 2 + 0.5;               // kare -> dünya

  /* ---------- ortak geometri ---------- */
  const geo = {
    box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    roof: prismGeometry(),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0),
    cone: new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0),
    blob: new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0),
    leafy: leafyGeometry(), fir: firGeometry(),
    pyr: new THREE.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
  };
  const lam = (o) => new THREE.MeshLambertMaterial(Object.assign({ flatShading: true }, o));
  function pool(g, cap, shadow = true, kind = 'build') {
    const m = new THREE.InstancedMesh(g, dress(lam({ flatShading: kind !== 'leaf' }), LK, kind), cap); m.userData.kind = kind;
    m.count = 0; m.over = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    world.add(m); return m;
  }
  // Statik (ağaçlar) ve dinamik (binalar) havuzlar ayrı: binalar her gün yenilenir, ağaçlar sadece değişince
  const P = {
    tCone: pool(geo.fir, 9000, true, 'fir'), tBlob: pool(geo.leafy, 4000, true, 'leaf'), tTrunk: pool(geo.box, 13000, false, 'plain'),
    box: pool(geo.box, 16000), roof: pool(geo.roof, 10000, true, 'roof'), cyl: pool(geo.cyl, 1500), cone: pool(geo.cone, 1500), pyr: pool(geo.pyr, 200), blob: pool(geo.blob, 800),
    agent: pool(geo.box, 900, false, 'plain'), deco: pool(geo.box, 3000, true, 'plain'), lamp: pool(geo.blob, 900, false, 'lamp'), train: pool(geo.box, 200, true, 'plain'), bridge: pool(geo.box, 3000, true, 'plain'), boat: pool(geo.box, 40, true, 'plain'), smoke: smokePool(world, geo.blob),
  };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T = new THREE.Vector3(), E = new THREE.Euler(), COL = new THREE.Color();
  const UP = new THREE.Vector3(0, 1, 0);
  function put(p, x, y, z, sx, sy, sz, rot, color) {
    const k = p.count; if (k >= p.instanceMatrix.count) { p.over++; return; }
    Q.setFromAxisAngle(UP, rot); T.set(x, y, z); S.set(sx, sy, sz);
    M.compose(T, Q, S); p.setMatrixAt(k, M);
    p.setColorAt(k, COL.set(color)); p.count = k + 1;
  }
  const basePut = put;
  function flush(p) { p.instanceMatrix.needsUpdate = true; if (p.instanceColor) p.instanceColor.needsUpdate = true; }
  /* Havuz dolarsa parçalar sessizce düşer (duvarsız çatılar, yarım binalar). Taşan havuzu büyütüp yeniden çiz. */
  function grow(keys) {
    let any = false;
    for (const k of keys) {
      const p = P[k]; if (!p.over) continue;
      const need = Math.ceil((p.instanceMatrix.count + p.over) * 1.4);
      world.remove(p); p.material.dispose(); p.dispose();
      P[k] = pool(p.geometry, need, p.castShadow, p.userData.kind); any = true;
    }
    return any;
  }

  /* Bina parçası: kare merkezine göre yerel (lx, lz), yönle döndürülmüş */
  function part(p, cx, cz, rot, lx, ly, lz, sx, sy, sz, color) {
    const c = Math.cos(rot), s = Math.sin(rot);
    put(p, cx + lx * c + lz * s, ly, cz - lx * s + lz * c, sx, sy, sz, rot, color);
  }

  /* Birleşik modeller: her model bir çizim çağrısı, iki renk (duvar, çatı/vurgu). Dolunca kendiliğinden büyür. */
  const MP = {};
  function modelPool(name, kind, cap) {
    const old = MP[name], src = old ? old.geometry : buildModel(kind === 'mover' ? MOVERS[name] : BUILDINGS[name.replace('~', '')], name.endsWith('~')), g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color', 'aM']) g.setAttribute(k, src.attributes[k]);
    const t2 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); t2.setUsage(THREE.DynamicDrawUsage); g.setAttribute('tint2', t2);
    const m = new THREE.InstancedMesh(g, old ? old.material : dress(lam({ vertexColors: true, flatShading: false }), LK, kind), cap);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.receiveShadow = true; m.castShadow = true; m.count = 0; m.userData.kind = kind;
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); m.instanceColor.array.set(old.instanceColor.array); t2.array.set(old.geometry.attributes.tint2.array); m.count = old.count; world.remove(old); old.dispose(); }
    world.add(m); MP[name] = m; return m;
  }
  function mdl(name, kind, x, y, z, rot, sx, sy, sz, c1, c2) {
    let p = MP[name] || modelPool(name, kind, kind === 'mover' ? 96 : 64); if (p.count >= p.instanceMatrix.count) p = modelPool(name, kind, p.count * 2);
    const k = p.count++; Q.setFromAxisAngle(UP, rot); T.set(x, y, z); S.set(sx, sy, sz); M.compose(T, Q, S); p.setMatrixAt(k, M); p.setColorAt(k, COL.set(c1)); COL.set(c2).toArray(p.geometry.attributes.tint2.array, k * 3);
  }
  /* Binalar listede durur; sahneye yalnız görüş alanındakiler girer, uzaktakiler sade modelle ('~'). Kamera oynadıkça yenilenir. */
  let BL = [], packPos = new THREE.Vector3(1e9, 0, 0), packDir = new THREE.Vector3(), packD = 0;
  const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), SP = new THREE.Sphere(), CD = new THREE.Vector3();
  const bmodel = (name, x, z, rot, sy, c1, c2) => BL.push([name, x, z, rot, sy, c1, c2]);
  function packBuildings() {
    camera.updateMatrixWorld(); FR.setFromProjectionMatrix(PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); packPos.copy(camera.position); camera.getWorldDirection(packDir); packD = cam.dist;
    mReset('model'); const near2 = small ? 26 * 26 : 36 * 36;
    for (const b of BL) {
      SP.center.set(b[1], 1.2, b[2]); SP.radius = 5; if (!FR.intersectsSphere(SP)) continue;
      const dx = b[1] - packPos.x, dz = b[2] - packPos.z, far = dx * dx + dz * dz + packPos.y * packPos.y > near2;
      mdl(far ? b[0] + '~' : b[0], 'model', b[1], 0, b[2], b[3], 1, b[4], 1, b[5], b[6]);
    }
    mFlush('model');
  }
  function repack() { camera.getWorldDirection(CD); if (camera.position.distanceToSquared(packPos) > 4 || CD.dot(packDir) < 0.9985 || Math.abs(cam.dist - packD) > 2) packBuildings(); }
  const mReset = (kind) => { for (const k in MP) if (MP[k].userData.kind === kind) MP[k].count = 0; };
  const mFlush = (kind) => { for (const k in MP) { const p = MP[k]; if (p.userData.kind !== kind) continue; p.visible = p.count > 0; p.instanceMatrix.needsUpdate = p.instanceColor.needsUpdate = p.geometry.attributes.tint2.needsUpdate = true; } };

  /* ---------- arazi ---------- */
  let terrain = null, water = null;
  /* Dağlar basamak değil yamaç: köşeler çevredeki kayaların ortalaması (kaya olmayan komşuda yere iner), ortada tepe */
  const isRock = (x, y) => x >= 0 && y >= 0 && x < N && y < N ? (G.t[y * N + x] === V.T_ROCK ? G.h[y * N + x] : -1) : -2;
  function cornerH(x, y) {
    let s = 0, n = 0; for (const [a, b] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]]) { const h = isRock(a, b); if (h === -2) continue; if (h < 0) return 0; s += h; n++; }
    return n ? s / n * 0.45 * (0.82 + V.hash2(x, y, G.seed + 8) * 0.3) : 0;
  }
  const peakH = (x, y) => { const m = Math.max(cornerH(x, y), cornerH(x + 1, y), cornerH(x, y + 1), cornerH(x + 1, y + 1)); return Math.max(G.h[y * N + x] * 0.45 * (0.8 + V.hash2(x, y, G.seed + 9) * 0.25), m * 0.9); };
  // Kaya karesinde (u,v: -0.5..0.5) yüzey yüksekliği; ağaçlar yamaca oturur
  function rockY(x, y, u, v) {
    const m = 2 * Math.max(Math.abs(u), Math.abs(v)); if (m < 1e-3) return peakH(x, y);
    const eu = u / m + 0.5, ev = v / m + 0.5, a = cornerH(x, y), b = cornerH(x + 1, y), c = cornerH(x, y + 1), d = cornerH(x + 1, y + 1);
    return peakH(x, y) * (1 - m) + m * ((a * (1 - eu) + b * eu) * (1 - ev) + (c * (1 - eu) + d * eu) * ev);
  }
  /* Kıyı yumuşatma: su-kara sınırındaki kare köşeleri komşularına doğru kayar, basamaklı kıyı kıvrılır.
     Üzerinde yapı ya da yol olan kıyı düz rıhtım gibi kalır. */
  const RIM = 46;                                   // haritanın dışında sise karışan çevre arazi
  let vx = null, vz = null, coastSig = '';
  const usedAt = (i) => G.r[i] || (G.rl && G.rl[i]) || G.z[i] || G.sv[i];
  const wet = (x, y) => G.t[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))] === V.T_WATER;
  function coastOf() { let a = 0, b = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!wet(x, y) && usedAt(y * N + x) && (wet(x + 1, y) || wet(x - 1, y) || wet(x, y + 1) || wet(x, y - 1) || wet(x + 1, y + 1) || wet(x - 1, y - 1) || wet(x + 1, y - 1) || wet(x - 1, y + 1))) { a++; b = (b * 31 + y * N + x) | 0; } return G.tv + ':' + a + ':' + b; }
  function smoothCoast() {
    const M1 = N + 1; vx = new Float32Array(M1 * M1); vz = new Float32Array(M1 * M1);
    const px = [], pz = [], nb = [], lim = new Float32Array(M1 * M1);
    for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) {
      const k = y * M1 + x; px[k] = x; pz[k] = y; nb[k] = null; if (!x || !y || x === N || y === N) continue;
      const a = wet(x - 1, y - 1), b = wet(x, y - 1), c = wet(x - 1, y), d = wet(x, y), L = [];
      if (a !== b) L.push(k - M1); if (c !== d) L.push(k + M1); if (a !== c) L.push(k - 1); if (b !== d) L.push(k + 1);
      if (L.length !== 2) continue; nb[k] = L;
      let u = false; for (const [q, w] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]]) if (usedAt(w * N + q)) u = true;
      lim[k] = u ? 0.05 : 0.42;
    }
    for (let it = 0; it < 5; it++) {
      const qx = px.slice(), qz = pz.slice();
      for (let k = 0; k < nb.length; k++) if (nb[k]) { const [a, b] = nb[k]; qx[k] = px[k] * 0.4 + (px[a] + px[b]) * 0.3; qz[k] = pz[k] * 0.4 + (pz[a] + pz[b]) * 0.3; const x = k % M1, y = (k / M1) | 0; qx[k] = Math.max(x - lim[k], Math.min(x + lim[k], qx[k])); qz[k] = Math.max(y - lim[k], Math.min(y + lim[k], qz[k])); }
      for (let k = 0; k < nb.length; k++) { px[k] = qx[k]; pz[k] = qz[k]; }
    }
    for (let k = 0; k < nb.length; k++) { vx[k] = px[k] - (k % M1); vz[k] = pz[k] - ((k / M1) | 0); }
  }
  function buildTerrain() {
    if (terrain) { world.remove(terrain); terrain.geometry.dispose(); terrain.material.dispose(); }
    if (water) { world.remove(water); water.geometry.dispose(); water.material.dispose(); }
    smoothCoast(); coastSig = coastOf();
    const M1 = N + 1, pos = [], col = [], wpos = [], wsh = [];
    const X = (x, y) => x - N / 2 + (x >= 0 && y >= 0 && x <= N && y <= N ? vx[y * M1 + x] : 0), Z = (x, y) => y - N / 2 + (x >= 0 && y >= 0 && x <= N && y <= N ? vz[y * M1 + x] : 0);
    const out = (x, y) => Math.max(0, -x, -y, x - N + 1, y - N + 1);
    const typeAt = (x, y) => {
      const o = out(x, y); if (!o) return G.t[y * N + x];
      if (wet(x, y)) return V.T_WATER;                                  // nehir ve deniz haritanın dışında da sürer
      return V.fbm(x / 11 + 40, y / 11 + 40, G.seed + 5) > 0.56 ? V.T_FOREST : V.T_GRASS;
    };
    // Renkler köşelerde ortalanır: çimen, orman ve kıyı birbirine yumuşak geçer
    const cc = new THREE.Color(), tc = new Map();
    const tileCol = (x, y) => {
      const key = (x + 200) * 1000 + y + 200; let c = tc.get(key); if (c) return c;
      const t = typeAt(x, y); c = new THREE.Color();
      if (t === V.T_WATER) c.set('#b7a273'); else if (t === V.T_FOREST) c.set('#55813a');
      else if (t === V.T_ROCK) c.set('#8b8a68');
      else c.set('#83b054').offsetHSL((V.fbm(x / 9, y / 9, G.seed + 31) - 0.5) * 0.07, 0, (V.fbm(x / 6, y / 6, G.seed + 17) - 0.5) * 0.12);
      tc.set(key, c); return c;
    };
    const corner = (x, y) => { const c = new THREE.Color(0, 0, 0); for (const [a, b] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]]) c.add(tileCol(a, b)); return c.multiplyScalar(0.25); };
    const tri3 = (a, b, c, ca, cb, c3) => { pos.push(...a, ...b, ...c); for (const q of [ca, cb, c3]) col.push(q.r, q.g, q.b); };
    const bed = new THREE.Color('#4f6b58'), bank = new THREE.Color('#a48b60');
    for (let y = -RIM; y < N + RIM; y++) for (let x = -RIM; x < N + RIM; x++) {
      const t = typeAt(x, y), o = out(x, y), i = y * N + x;
      const A = [X(x, y), 0, Z(x, y)], B = [X(x + 1, y), 0, Z(x + 1, y)], C3 = [X(x, y + 1), 0, Z(x, y + 1)], D = [X(x + 1, y + 1), 0, Z(x + 1, y + 1)];
      if (t === V.T_WATER) {
        for (const q of [A, B, C3, D]) q[1] = -0.5;
        tri3(A, C3, D, bed, bed, bed); tri3(A, D, B, bed, bed, bed);
        const wl = (a, b) => typeAt(a, b) !== V.T_WATER, sh = (a, b) => (wl(a - 1, b - 1) || wl(a, b - 1) || wl(a - 1, b) || wl(a, b)) ? 1 : 0;
        const sa = sh(x, y), sb = sh(x + 1, y), sc = sh(x, y + 1), sd = sh(x + 1, y + 1), n4 = wl(x - 1, y) + wl(x + 1, y) + wl(x, y - 1) + wl(x, y + 1), sm = n4 ? 0.5 : sa + sb + sc + sd ? 0.32 : 0;
        const m = [(A[0] + B[0] + C3[0] + D[0]) / 4, -0.12, (A[2] + B[2] + C3[2] + D[2]) / 4], up = (q) => [q[0], -0.12, q[2]];
        for (const [p1, s1, p2, s2] of [[A, sa, C3, sc], [C3, sc, D, sd], [D, sd, B, sb], [B, sb, A, sa]]) { wpos.push(...up(p1), ...up(p2), ...m); wsh.push(s1, s2, sm); }
        const wall = (nx, ny, p, q) => { if (typeAt(nx, ny) === V.T_WATER) return; const a = [p[0], 0, p[2]], b = [q[0], 0, q[2]], a2 = [p[0], -0.5, p[2]], b2 = [q[0], -0.5, q[2]]; tri3(a, a2, b2, bank, bed, bed); tri3(a, b2, b, bank, bed, bank); };
        wall(x, y - 1, A, B); wall(x + 1, y, B, D); wall(x, y + 1, D, C3); wall(x - 1, y, C3, A);
      } else if (t === V.T_ROCK) {
        const r = V.hash2(x, y, G.seed), dep = G.dep && G.dep[i];
        if (dep) cc.set(dep === V.D_COAL ? '#33302f' : '#a3552f'); else cc.set(G.h[i] >= 5 ? PAL.snow : pick(PAL.rock, r));
        cc.offsetHSL(0, 0, (r - 0.5) * 0.05); const q = cc.clone();
        A[1] = cornerH(x, y); B[1] = cornerH(x + 1, y); C3[1] = cornerH(x, y + 1); D[1] = cornerH(x + 1, y + 1);
        const m = [x - N / 2 + 0.5 + (r - 0.5) * 0.3, peakH(x, y), y - N / 2 + 0.5 + (V.hash2(y, x, 3) - 0.5) * 0.3];
        const cv = (p, a, b) => p[1] < 0.02 ? corner(a, b) : q, ca = cv(A, x, y), cb = cv(B, x + 1, y), c3 = cv(C3, x, y + 1), cd = cv(D, x + 1, y + 1);
        tri3(A, C3, m, ca, c3, q); tri3(C3, D, m, c3, cd, q); tri3(D, B, m, cd, cb, q); tri3(B, A, m, cb, ca, q);
      } else {
        const ca = corner(x, y), cb = corner(x + 1, y), c3 = corner(x, y + 1), cd = corner(x + 1, y + 1);
        if (o > 1) { const lift = (a, b) => { const d = Math.max(0, out(a, b) - 6); return d <= 0 ? 0 : Math.max(0, V.fbm(a / 9, b / 9, G.seed + 77) - 0.42) * Math.min(1, d / 12) * 9 * (typeAt(a, b) === V.T_WATER || typeAt(a - 1, b) === V.T_WATER || typeAt(a, b - 1) === V.T_WATER || typeAt(a - 1, b - 1) === V.T_WATER ? 0 : 1); }; A[1] = lift(x, y); B[1] = lift(x + 1, y); C3[1] = lift(x, y + 1); D[1] = lift(x + 1, y + 1); }
        tri3(A, C3, D, ca, c3, cd); tri3(A, D, B, ca, cd, cb);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    terrain = new THREE.Mesh(g, dress(lam({ vertexColors: true, flatShading: false }), LK, 'ground'));
    terrain.receiveShadow = true; terrain.castShadow = true; world.add(terrain);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3)); wg.setAttribute('shore', new THREE.Float32BufferAttribute(wsh, 1)); wg.computeVertexNormals();
    water = new THREE.Mesh(wg, waterMaterial(LK)); water.receiveShadow = true; world.add(water);
  }

  /* ---------- düz katmanlar: yol, bölge, tarla ---------- */
  const flat = {};
  function flatMesh(key, mat, build) {
    if (flat[key]) { world.remove(flat[key]); flat[key].geometry.dispose(); }
    const pos = [], col = [], uv = [];
    // Serbest dörtgen (a,b,c,d çevre sırasıyla), yüzü yukarı bakacak şekilde
    const quad4 = (ax, az, bx, bz, cx, cz, dx, dz, y, color) => {
      if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0) { [bx, bz, dx, dz] = [dx, dz, bx, bz]; }
      pos.push(ax, y, az, bx, y, bz, cx, y, cz, ax, y, az, cx, y, cz, dx, y, dz);
      for (let k = 0; k < 6; k++) col.push(color.r, color.g, color.b);
      uv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
    };
    build((x0, z0, x1, z1, y, color, u) => {
      pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
      for (let k = 0; k < 6; k++) col.push(color.r, color.g, color.b);
      if (u) uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);    // döndürülmüş sıralar
      else uv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
    }, quad4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false;
    flat[key] = m; world.add(m); return m;
  }
  const roadMat = dress(lam({ vertexColors: true, flatShading: false }), LK, 'road');
  const zoneMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false });
  const fieldTex = makeFieldTexture();
  const fieldMat = dress(lam({ vertexColors: true, map: fieldTex, flatShading: false }), LK, 'field');

  /* Şerit çizici: bir karedeki bağlantılara göre düz kollar ya da iki dik bağlantıda yuvarlak köşe.
     DIRS: kuzey, doğu, güney, batı. offs: şeridin ekseninden kaymalar (raylar için ±). */
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  function band(q, quad4, cx, cz, links, w, y, color, offs = [0]) {
    const on = links.map(Boolean), n = on.filter(Boolean).length;
    const corner = n === 2 && ((on[0] && on[1]) || (on[1] && on[2]) || (on[2] && on[3]) || (on[3] && on[0]));
    if (corner) {
      const p = [0, 1, 2, 3].find(k => on[k] && on[(k + 1) % 4]), A = DIRS[p], Bd = DIRS[(p + 1) % 4];
      const ox = cx + (A[0] + Bd[0]) * 0.5, oz = cz + (A[1] + Bd[1]) * 0.5;      // köşe noktası
      const t0 = Math.atan2(-Bd[1], -Bd[0]), t1 = Math.atan2(-A[1], -A[0]);
      let d = t1 - t0; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
      for (const o of offs) for (let k = 0; k < 8; k++) {
        const u0 = t0 + d * k / 8, u1 = t0 + d * (k + 1) / 8, r0 = 0.5 + o - w, r1 = 0.5 + o + w;
        quad4(ox + Math.cos(u0) * r0, oz + Math.sin(u0) * r0, ox + Math.cos(u0) * r1, oz + Math.sin(u0) * r1,
          ox + Math.cos(u1) * r1, oz + Math.sin(u1) * r1, ox + Math.cos(u1) * r0, oz + Math.sin(u1) * r0, y, color);
      }
      return;
    }
    for (const o of offs) {
      if (o === 0) {           // tek şerit: merkez kare ve bağlantı kolları
        q(cx - w, cz - w, cx + w, cz + w, y, color);
        if (on[0]) q(cx - w, cz - 0.5, cx + w, cz - w, y, color);
        if (on[2]) q(cx - w, cz + w, cx + w, cz + 0.5, y, color);
        if (on[3]) q(cx - 0.5, cz - w, cx - w, cz + w, y, color);
        if (on[1]) q(cx + w, cz - w, cx + 0.5, cz + w, y, color);
        continue;
      }
      // ray çifti: her eksende ayrı
      const v = on[0] || on[2], h = on[1] || on[3] || !v;
      if (v) q(cx + o - w, cz - (on[0] ? 0.5 : 0.22), cx + o + w, cz + (on[2] ? 0.5 : 0.22), y, color);
      if (h) q(cx - (on[3] ? 0.5 : 0.22), cz + o - w, cx + (on[1] ? 0.5 : 0.22), cz + o + w, y, color);
    }
  }
  function linksOf(arr, x, y, extEdge) {
    const L = (nx, ny) => (nx >= 0 && ny >= 0 && nx < N && ny < N) ? !!arr[ny * N + nx] : extEdge && nx < 0;
    return [L(x, y - 1), L(x + 1, y), L(x, y + 1), L(x - 1, y)];
  }
  const DECK = 0.2;   // köprü tablası yüksekliği
  function buildRoads() {
    const cc = new THREE.Color(), rail = new THREE.Color('#8e877b'), steel = new THREE.Color('#4b4846'), wood = new THREE.Color('#7a5a3a');
    P.bridge.count = 0; P.deco.count = 0; P.deco.over = 0; P.lamp.count = 0; P.lamp.over = 0;
    const walk = new THREE.Color('#b9b1a1'), verge = new THREE.Color('#a3895f');
    flatMesh('road', roadMat, (q, quad4) => {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x, onWater = G.t[i] === V.T_WATER, over = !onWater && G.t[i] !== V.T_ROCK && G.r[i] && G.rl && G.rl[i];   // ray üstünden üst geçit
        if (G.r[i]) {
          const mw = G.r[i] === 3, gr = G.r[i] === 1 && G.rq ? G.rq[i] || 0 : 0;   // yol sınıfı: toprak, parke, asfalt, bulvar
          cc.set(mw ? '#4f4d4a' : gr === 3 ? '#4a4b4d' : gr === 2 ? '#5d5e60' : onWater || over ? '#b3a68b' : gr === 1 || G.r[i] === 2 ? PAL.roadStone : PAL.roadDirt);
          const L = linksOf(G.r, x, y, G.r[i] >= 2);
          if (!onWater && !over && !mw) band(q, quad4, W(x), W(y), L, gr === 3 ? 0.5 : gr ? 0.43 : 0.33, 0.009, gr ? walk : verge);
          if (!onWater && !over && (gr || mw)) streetDeco(x, y, L, gr, mw);
          band(q, quad4, W(x), W(y), L, mw || gr === 3 ? 0.46 : gr === 2 ? 0.34 : 0.29, onWater || over ? DECK + 0.002 : 0.014, cc);
          if (gr === 2) band(q, quad4, W(x), W(y), L, 0.015, 0.018, new THREE.Color('#e8e4da'));
          if (gr === 3) { band(q, quad4, W(x), W(y), L, 0.06, 0.02, new THREE.Color('#6f9a4e')); band(q, quad4, W(x), W(y), L, 0.012, 0.019, new THREE.Color('#e8e4da'), [-0.3, 0.3]); }
          if (gr >= 2 && !onWater && !over && L.filter(Boolean).length >= 3) { const zb = new THREE.Color('#ece8de'), hw = gr === 3 ? 0.42 : 0.3; for (let k = 0; k < 4; k++) if (L[k]) for (let u = -hw + 0.03; u < hw; u += 0.12) { const [dx, dy] = DIRS[k], a = W(x) + dx * 0.43 + (dx ? 0 : u), b = W(y) + dy * 0.43 + (dx ? u : 0), ex = dx ? 0.05 : 0.03, ez = dx ? 0.03 : 0.05; q(a - ex, b - ez, a + ex, b + ez, 0.021, zb); } }
          if (mw) { band(q, quad4, W(x), W(y), L, 0.02, 0.02, new THREE.Color('#f2d27a')); band(q, quad4, W(x), W(y), L, 0.012, 0.019, new THREE.Color('#e8e4da'), [-0.33, 0.33]); }
          if (onWater) bridgeTile(x, y, L, 'stone');
          else if (over) overpass(x, y, L);
          else rampTo(q, x, y, G.r, 0.29, 0.014, cc);
        }
        portals(x, y);
        if (G.rl && G.rl[i]) {
          const L = linksOf(G.rl, x, y, G.rl[i] === 2), y0 = onWater ? DECK + 0.012 : 0.022;
          band(q, quad4, W(x), W(y), L, 0.22, y0, onWater ? wood : rail);
          band(q, quad4, W(x), W(y), L, 0.022, y0 + 0.012, steel, [-0.11, 0.11]);
          if (onWater && !G.r[i]) bridgeTile(x, y, L, 'iron');
        }
      }
    });
    flush(P.bridge); flush(P.deco); flush(P.lamp);
  }
  /* Sokak lambaları (gece yanar) ve bulvar ağaçları */
  function streetDeco(x, y, L, gr, mw) {
    const straight = (L[0] && L[2] && !L[1] && !L[3]) ? 1 : (L[1] && L[3] && !L[0] && !L[2]) ? 2 : 0; if (!straight) return;
    const k = straight === 1 ? y : x, cx = W(x), cz = W(y), sd = (k >> 1) % 2 ? 1 : -1, off = mw || gr === 3 ? 0.47 : 0.4;
    if (k % 2 === 0) {
      const px = cx + (straight === 1 ? sd * off : 0), pz = cz + (straight === 2 ? sd * off : 0);
      put(P.deco, px, 0, pz, 0.022, 0.42, 0.022, 0, '#3b4046'); put(P.lamp, px, 0.4, pz, 0.075, 0.075, 0.075, 0, '#ffe2a0');
    }
    if (gr === 3 && k % 2) { put(P.deco, cx, 0, cz, 0.03, 0.16, 0.03, 0, PAL.trunk); put(P.deco, cx, 0.13, cz, 0.17, 0.2, 0.17, 0.6, '#5d9446'); }
  }
  /* Köprü: taş ayaklar, tabla ve korkuluk; demiryolu köprüsü demir kafesli */
  function bridgeTile(x, y, L, kind) {
    const cx = W(x), cz = W(y), along = (L[1] || L[3]) && !(L[0] || L[2]) ? 0 : Math.PI / 2;   // 0: doğu-batı
    const stone = '#c2b69c', dark = '#8f8470', iron = '#55504a';
    put(P.bridge, cx, DECK - 0.07, cz, 1.0, 0.07, 0.72, along, kind === 'iron' ? '#6e655a' : stone);          // tabla
    for (const s of [-0.36, 0.36]) {
      const ox = Math.sin(along) * s, oz = Math.cos(along) * s;
      put(P.bridge, cx + ox, DECK, cz + oz, 1.0, 0.1, 0.05, along, kind === 'iron' ? iron : dark);            // korkuluk
      if (kind === 'iron') put(P.bridge, cx + ox, DECK + 0.1, cz + oz, 1.0, 0.03, 0.03, along, iron);
    }
    if ((x + y) % 2 === 0) put(P.bridge, cx, -0.42, cz, 0.24, DECK + 0.35, 0.6, along, kind === 'iron' ? '#7d7366' : stone);   // ayak
  }
  /* Tünel ağzı: dağın içine giren yol ya da rayın kayaya değdiği kenarda taş kemerli kapı */
  function portals(x, y) {
    const i = y * N + x; if (G.t[i] === V.T_ROCK || !(G.r[i] || (G.rl && G.rl[i]))) return;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx; if (G.t[j] !== V.T_ROCK || !((G.r[i] && G.r[j]) || (G.rl && G.rl[i] && G.rl[j]))) continue;
      const ex = W(x) + dx * 0.47, ez = W(y) + dy * 0.47, rot = dx ? Math.PI / 2 : 0;
      put(P.bridge, ex, 0, ez, 0.82, 0.46, 0.08, rot, '#8f8470');
      put(P.bridge, ex - dx * 0.01, 0, ez - dy * 0.01, 0.56, 0.36, 0.09, rot, '#1e1b18');
    }
  }
  /* Üst geçit: yol, rayın üstünden taş ayaklı bir köprüyle geçer; ray altından akar */
  function overpass(x, y, L) {
    const cx = W(x), cz = W(y), along = (L[1] || L[3]) && !(L[0] || L[2]) ? 0 : Math.PI / 2;
    put(P.bridge, cx, DECK - 0.07, cz, 1.0, 0.07, 0.72, along, '#c2b69c');
    for (const s of [-0.36, 0.36]) put(P.bridge, cx + Math.sin(along) * s, DECK, cz + Math.cos(along) * s, 1.0, 0.1, 0.05, along, '#8f8470');
    for (const e of [-0.46, 0.46]) put(P.bridge, cx + Math.cos(along) * e, 0, cz - Math.sin(along) * e, 0.08, DECK - 0.07, 0.72, along, '#a89c84');   // yan ayaklar
  }
  const elevated = (j) => G.t[j] === V.T_WATER || (G.r[j] && G.rl && G.rl[j]);
  /* Köprüye ve üst geçide çıkan yolun karada kısa bir rampası olur */
  function rampTo(q, x, y, arr, w, y0, cc) {
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx; if (!arr[j] || !elevated(j)) continue;
      const cx = W(x), cz = W(y);
      for (let k = 0; k < 4; k++) {    // basamaklı rampa: kenara doğru yükselir
        const a = 0.1 + k * 0.1, b = a + 0.1, yy = y0 + (DECK - y0) * (k + 1) / 5;
        if (dx) q(Math.min(cx + dx * a, cx + dx * b), cz - w, Math.max(cx + dx * a, cx + dx * b), cz + w, yy, cc);
        else q(cx - w, Math.min(cz + dy * a, cz + dy * b), cx + w, Math.max(cz + dy * a, cz + dy * b), yy, cc);
      }
    }
  }

  const ownMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false }), edgeMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false });
  function buildOwn() {      // satın alınmamış arazi koyu görünür
    if (!G.own) return;
    const hy = (i) => G.t[i] === V.T_ROCK ? G.h[i] * 0.5 : G.t[i] === V.T_WATER ? -0.08 : 0;
    flatMesh('ownedge', edgeMat, (q) => {      // sahip olunan arazinin sınırı: kesik altın çizgi
      const c = new THREE.Color('#ffe3a0'), own = (x, y) => x >= 0 && y >= 0 && x < N && y < N && G.own[y * N + x];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if (!G.own[y * N + x] || G.t[y * N + x] === V.T_ROCK) continue; const x0 = x - N / 2, z0 = y - N / 2, h = 0.03;
        if (y && !own(x, y - 1)) q(x0 + 0.2, z0 - 0.03, x0 + 0.8, z0 + 0.03, h, c); if (y < N - 1 && !own(x, y + 1)) q(x0 + 0.2, z0 + 0.97, x0 + 0.8, z0 + 1.03, h, c);
        if (x && !own(x - 1, y)) q(x0 - 0.03, z0 + 0.2, x0 + 0.03, z0 + 0.8, h, c); if (x < N - 1 && !own(x + 1, y)) q(x0 + 0.97, z0 + 0.2, x0 + 1.03, z0 + 0.8, h, c);
      }
    }).renderOrder = 4;
    flatMesh('own', ownMat, (q) => {
      const c = new THREE.Color('#20303a');
      for (let i = 0; i < N * N; i++) {
        if (G.own[i]) continue;
        const x = i % N, y = (i / N) | 0, x0 = x - N / 2, z0 = y - N / 2;
        q(x0, z0, x0 + 1, z0 + 1, hy(i) + 0.04, c);
      }
    }).renderOrder = 4;
  }
  function buildFlats() {
    const cc = new THREE.Color(), month = V.dateOf(G).month;
    flatMesh('zone', zoneMat, (q) => {
      for (let i = 0; i < N * N; i++) {
        const z = G.z[i]; if (!z) continue;
        if (z === V.Z_FARM && G.lv[i] > 0) continue;
        if (z !== V.Z_FARM && G.lv[i] > 0 && G.pg[i] >= 1) continue;
        cc.set(PAL.zone[z]);
        const x = i % N, y = (i / N) | 0, x0 = x - N / 2, z0 = y - N / 2;
        q(x0 + 0.04, z0 + 0.04, x0 + 0.96, z0 + 0.96, 0.008, cc);
      }
    });
    // Yapıların altındaki zemin: konakta bahçe taşı, çarşı ve apartmanda döşeme, tesislerde toprak avlu
    flatMesh('pad', roadMat, (q) => {
      const pave = new THREE.Color('#b5ad9d'), yard = new THREE.Color('#a48e66'), gard = new THREE.Color('#6f9f48');
      for (let i = 0; i < N * N; i++) {
        const z = G.z[i], sv = G.sv[i]; if (!z && !sv || G.t[i] === V.T_WATER || G.t[i] === V.T_ROCK || z === V.Z_FARM || (z && (!G.lv[i] || G.pg[i] < 1))) continue;
        const x0 = i % N - N / 2, z0 = ((i / N) | 0) - N / 2;
        if (V.isMultiCode(sv) || sv === V.S_LANDMARK || sv === V.S_GOV) { q(x0, z0, x0 + 1, z0 + 1, 0.006, yard); continue; }
        const c = z === V.Z_COM || G.lv[i] >= 4 ? pave : z ? gard : yard; q(x0 + 0.02, z0 + 0.02, x0 + 0.98, z0 + 0.98, 0.006, c);
      }
    });
    const ash = new THREE.Color('#3a332c'), wet = new THREE.Color('#3d7fc0');
    flatMesh('marks', zoneMat, (q) => {
      for (const k in G.mark || {}) {
        const i = +k, x = i % N, y = (i / N) | 0, x0 = x - N / 2, z0 = y - N / 2;
        q(x0 + 0.02, z0 + 0.02, x0 + 0.98, z0 + 0.98, 0.03, G.mark[k].k === 'burn' ? ash : wet);
      }
    }).renderOrder = 2;
    flatMesh('field', fieldMat, (q) => {
      for (let i = 0; i < N * N; i++) {
        if (G.z[i] !== V.Z_FARM || G.lv[i] === 0) continue;
        const x = i % N, y = (i / N) | 0, x0 = x - N / 2, z0 = y - N / 2, r = V.hash2(x, y, 9);
        const ready = G.lv[i] > 1 || G.pg[i] >= 1;
        cc.set(ready ? FIELD[month] : '#8a7550').offsetHSL((r - 0.5) * 0.03, 0, (r - 0.5) * 0.06);
        q(x0 + 0.03, z0 + 0.03, x0 + 0.97, z0 + 0.97, 0.01, cc, r < 0.5);
      }
    });
  }

  /* ---------- ağaçlar (statik) ---------- */
  const TK = ['tCone', 'tBlob', 'tTrunk'];
  function buildTrees() { drawTrees(); if (grow(TK)) drawTrees(); }
  function drawTrees() {
    for (const k of TK) { P[k].count = 0; P[k].over = 0; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, t = G.t[i];
      const used = G.r[i] || (G.rl && G.rl[i]) || G.z[i] || G.sv[i];
      let n = 0;
      if (t === V.T_FOREST && !used) n = 3;
      else if (t === V.T_GRASS && !used && V.hash2(x, y, G.seed + 3) < 0.045) n = 1;
      else if (t === V.T_ROCK && G.h[i] <= 2 && V.hash2(x, y, G.seed + 4) < 0.25) n = 1;
      for (let k = 0; k < n; k++) {
        const r1 = V.hash2(x * 3 + k, y, 21), r2 = V.hash2(x, y * 3 + k, 22), r3 = V.hash2(x + k, y + k, 23);
        const base = t === V.T_ROCK ? rockY(x, y, (r1 - 0.5) * 0.62, (r2 - 0.5) * 0.62) - 0.04 : 0;
        const px = W(x) + (r1 - 0.5) * 0.62, pz = W(y) + (r2 - 0.5) * 0.62, s = 0.7 + r3 * 0.6;
        put(P.tTrunk, px, base, pz, 0.06 * s, 0.22 * s, 0.06 * s, 0, PAL.trunk);
        const lc = pick(PAL.leaf, r2);
        if (r1 > 0.92 && t !== V.T_ROCK) put(P.tCone, px, base + 0.16 * s, pz, 0.2 * s, 1.05 * s, 0.2 * s, r1 * 6, '#2f6431');
        else if (r3 < 0.62 || t === V.T_ROCK) {
          put(P.tCone, px, base + 0.08 * s, pz, 0.56 * s, 1.0 * s, 0.56 * s, r1 * 6, lc);
        } else {
          put(P.tBlob, px, base + 0.14 * s, pz, 0.62 * s, 0.6 * s, 0.62 * s, r1 * 6, lc);
        }
      }
    }
    // Haritanın dışındaki seyrek orman (sise karışır)
    for (let y = -18; y < N + 18; y++) for (let x = -18; x < N + 18; x++) {
      if (x >= 0 && y >= 0 && x < N && y < N || wet(x, y)) continue;
      const f = V.fbm(x / 11 + 40, y / 11 + 40, G.seed + 5) > 0.56, r1 = V.hash2(x, y, 51), r2 = V.hash2(y, x, 52); if (r1 > (f ? 0.8 : 0.03)) continue;
      const s = 0.9 + r2 * 0.6, px = x - N / 2 + r2, pz = y - N / 2 + r1; put(r2 < 0.55 ? P.tCone : P.tBlob, px, r2 < 0.55 ? 0.05 : 0.12, pz, (r2 < 0.55 ? 0.6 : 0.66) * s, (r2 < 0.55 ? 1.15 : 0.62) * s, (r2 < 0.55 ? 0.6 : 0.66) * s, r1 * 6, pick(PAL.leaf, r1 * 7 % 1));
    }
    for (const k of ['tCone', 'tBlob', 'tTrunk']) flush(P[k]);
  }

  /* ---------- binalar (her gün) ---------- */
  function facing(i) {
    // Binanın önü yola bakar: +z yerel yön. Döndürme açısı.
    const x = i % N, y = (i / N) | 0;
    const R = (a, b) => a >= 0 && b >= 0 && a < N && b < N && G.r[b * N + a];
    if (R(x, y + 1)) return 0; if (R(x + 1, y)) return Math.PI / 2; if (R(x, y - 1)) return Math.PI; if (R(x - 1, y)) return -Math.PI / 2;
    return 0;
  }
  let govGroup = null;
  function buildGov() {
    if (govGroup) { world.remove(govGroup); govGroup.traverse(o => o.material && o.material.dispose()); govGroup = null; }
    if (!G.gov) return;
    const g = new THREE.Group(), add = (gg, color, x, y, z, sx, sy, sz) => {
      const m = new THREE.Mesh(gg, lam({ color })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; g.add(m); return m;
    };
    add(geo.cyl, '#5b5b5b', 0.62, 0.12, 0.62, 0.03, 1.25, 0.03);
    const flag = add(geo.box, PAL.crimson, 0.77, 1.17, 0.62, 0.3, 0.18, 0.012);
    flag.userData.flag = true;
    const tiles = V.govTiles(G), x = G.gov.x + 0.5, y = G.gov.y + 0.5;
    const rot = govRot();
    g.rotation.y = rot;
    g.position.set(x - N / 2 + 0.5, 0, y - N / 2 + 0.5);
    govGroup = g; world.add(g);
    void tiles;
  }
  function govRot() {      // önü yola baksın
    let rot = 0; const R = (a, b) => G.r[b * N + a];
    if (G.gov.y + 2 < N && (R(G.gov.x, G.gov.y + 2) || R(G.gov.x + 1, G.gov.y + 2))) rot = 0;
    else if (G.gov.x + 2 < N && (R(G.gov.x + 2, G.gov.y) || R(G.gov.x + 2, G.gov.y + 1))) rot = Math.PI / 2;
    else if (G.gov.y > 0 && (R(G.gov.x, G.gov.y - 1) || R(G.gov.x + 1, G.gov.y - 1))) rot = Math.PI;
    else if (G.gov.x > 0 && (R(G.gov.x - 1, G.gov.y) || R(G.gov.x - 1, G.gov.y + 1))) rot = -Math.PI / 2;
    return rot;
  }

  const WALL_OLD = ['#efe3c8', '#e6cfa8', '#dcb99a', '#f3ecdc', '#d9c2b8', '#c9d0c0', '#e9d7a8', '#cfc3b2'], WALL_NEW = ['#f1ece2', '#e4d6c2', '#dbe2e3', '#eadcc8', '#d9cbbb', '#c98f72', '#eee6d2', '#cfd5cc'];
  const WALL_COM = ['#e3d2ac', '#d9bfa0', '#ead9ba', '#c9b49a', '#cf9f80', '#d8d3c4'], ROOF_OLD = ['#b0583a', '#a04a32', '#c06a42', '#8a4a38', '#94553c'], ROOF_CITY = ['#5f5852', '#7a4a3a', '#55606a', '#6b4438'], ACC_NEW = ['#b5654a', '#5b7f8c', '#8a8f5a', '#e8e4da', '#7a6a5a', '#c9a86a'];
  const SVC_MODEL = { [V.S_POLICE]: ['police', '#e3dccb', '#3d5478'], [V.S_FIRE]: ['fire', '#c9694f', '#5a4038'], [V.S_SCHOOL]: ['school', '#f0e2bd', '#b0583a'], [V.S_CLINIC]: ['clinic', '#f6f3ec', '#4f8680'], [V.S_LYCEUM]: ['lyceum', '#e8d3ae', '#8a4a38'], [V.S_HOSPITAL]: ['hospital', '#f4f4ef', '#4f8680'], [V.S_TIYATRO]: ['tiyatro', '#eedfc0', '#8a4a38'], [V.S_SINEMA]: ['sinema', '#dccbb4', '#b8332a'],
    [V.S_DEPO]: ['depo', '#cdb393', '#8a4a38'], [V.S_ATOLYE]: ['atolye', '#dcb090', '#94553c'], [V.S_MARANGOZ]: ['marangoz', '#c79a68', '#7a4f36'], [V.S_DOKUM]: ['dokum', '#a8806a', '#55504c'] };
  const BIG_MODEL = { [V.S_FACTORY]: ['factory', '#b56a4c', '#5f6468'], [V.S_POWER]: ['power', '#a85a42', '#4f4a47'], [V.S_TECH]: ['tech', '#dfe6e8', '#5b7f8c'], [V.S_SANAYI]: ['sanayi', '#d3cbbb', '#7a5a4a'], [V.S_LOJ]: ['lojistik', '#dfe2e2', '#2f6f9f'], [V.S_AVM]: ['avm', '#e9e4da', '#c0392b'], [V.S_HAN]: ['han', '#dcc7a0', '#9a5238'], [V.S_BARRACKS]: ['barracks', '#e6d3a8', '#94503a'] };
  const BK = ['box', 'roof', 'cyl', 'cone', 'pyr', 'blob'];
  function buildBuildings() { drawBuildings(); if (grow(BK)) drawBuildings(); }
  function drawBuildings() {
    const yrNow = V.yearOf(G);
    for (const k of BK) { P[k].count = 0; P[k].over = 0; }
    BL = []; if (G.gov) bmodel('gov', G.gov.x + 1 - N / 2, G.gov.y + 1 - N / 2, govRot(), 1, PAL.govWall, '#8a4a38');
    for (let i = 0; i < N * N; i++) {
      const z = G.z[i], lv = G.lv[i], sv = G.sv[i];
      if (sv === V.S_FOUNTAIN) {
        const x = i % N, y = (i / N) | 0, cx = W(x), cz = W(y);
        put(P.cyl, cx, 0, cz, 0.52, 0.1, 0.52, 0, PAL.stone);
        put(P.cyl, cx, 0.02, cz, 0.42, 0.1, 0.42, 0, PAL.waterLit);
        put(P.cyl, cx, 0.1, cz, 0.08, 0.36, 0.08, 0, PAL.stone);
        put(P.cyl, cx, 0.42, cz, 0.18, 0.05, 0.18, 0, PAL.stone);
        continue;
      }
      if (V.isMultiCode(sv)) continue;   // çok kareli yapılar aşağıda
      if (sv && sv !== V.S_GOV) { drawService(i, sv); continue; }
      if (!z || !lv) continue;
      const x = i % N, y = (i / N) | 0, cx = W(x), cz = W(y), r = V.hash2(x, y, G.seed + 1), r2 = V.hash2(y, x, 5);
      const rot = facing(i), pg = G.pg[i], building = pg < 1;
      if (z === V.Z_FARM) {
        if (building) { put(P.box, cx + 0.2, 0, cz + 0.2, 0.08, 0.3 * pg + 0.05, 0.08, 0, PAL.timber); continue; }
        if (lv >= 2) {
          part(P.box, cx, cz, rot, -0.22, 0, -0.18, 0.36, 0.28, 0.3, PAL.barn);
          part(P.roof, cx, cz, rot, -0.22, 0.28, -0.18, 0.4, 0.18, 0.34, PAL.barnRoof);
          part(P.cyl, cx, cz, rot, 0.08, 0, -0.26, 0.14, 0.5, 0.14, PAL.silo);
          part(P.cone, cx, cz, rot, 0.08, 0.5, -0.26, 0.16, 0.12, 0.16, PAL.barnRoof);
        } else if (r < 0.45) {
          part(P.cone, cx, cz, rot, (r2 - 0.5) * 0.5, 0, (r - 0.5) * 0.5, 0.2, 0.2, 0.2, PAL.hay);
        }
        continue;
      }
      if (building) {   // iskele: ahşap çatkı yükselir
        const hgt = (z === V.Z_RES ? [0, 0.34, 0.55, 0.85, 1.5, 2.6, 4.2] : [0, 0.42, 0.65, 1.1, 1.7, 2.6, 4.2])[lv] * (0.15 + 0.85 * pg);
        const w = lv === 1 ? 0.5 : lv === 2 ? 0.66 : 0.84;
        part(P.box, cx, cz, rot, 0, 0, 0.05, w, hgt, w * 0.85, PAL.timber);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) part(P.box, cx, cz, rot, a * w * 0.55, 0, 0.05 + b * w * 0.48, 0.03, hgt + 0.12, 0.03, '#8a6a42');
        continue;
      }
      // Yenilenme: 1935'ten sonra eski evler ve dükkânlar yıllar içinde (her kare kendi zamanında) çağdaş yapıya döner
      const modern = yrNow >= 1935 + V.hash2(x, y, 91) * 60;
      const res = z === V.Z_RES, set = (res ? modern ? RES_NEW : RES_OLD : modern ? COM_NEW : COM_OLD)[lv], name = set[Math.floor(r * 97) % set.length], late = modern || lv >= 5;
      const c1 = pick(lv === 6 ? ['#dfe4e4', '#c9d3d8', '#e6dfd2', '#b9c6cf'] : res ? late ? WALL_NEW : WALL_OLD : late ? ['#e2ddd2', '#cfd6d8', '#dccbb4', '#d3c3b4'] : WALL_COM, r2);
      const c2 = pick(res ? name[0] === 'm' || lv >= 5 || name === 'r4b' ? ACC_NEW : lv >= 3 ? ROOF_CITY : ROOF_OLD : PAL.awning, (r * 7 + r2) % 1), k = lv >= 5 ? 1 : 0.95 + r2 * 0.1;
      bmodel(name, cx, cz, rot, k, c1, c2);
    }
    for (const m of G.multi || []) drawMulti(m);
    findStacks();
    for (const k of ['box', 'roof', 'cyl', 'cone', 'pyr', 'blob']) flush(P[k]);
    packBuildings();
  }

  /* Hizmet ve üretim binaları (1×1) */
  function drawService(i, sv) {
    const x = i % N, y = (i / N) | 0, cx = W(x), cz = W(y), rot = facing(i), r = V.hash2(x, y, 77);
    if (SVC_MODEL[sv]) { const [k, a, b] = SVC_MODEL[sv]; bmodel(k, cx, cz, rot, 1, a, b); return; }
    const B_ = (lx, ly, lz, sx, sy, sz, c) => part(P.box, cx, cz, rot, lx, ly, lz, sx, sy, sz, c);
    const R_ = (lx, ly, lz, sx, sy, sz, c) => part(P.roof, cx, cz, rot, lx, ly, lz, sx, sy, sz, c);
    if (sv === V.S_LUMBER) {
      B_(-0.2, 0, -0.15, 0.4, 0.3, 0.34, '#8b6a45'); R_(-0.2, 0.3, -0.15, 0.44, 0.16, 0.38, '#5b4636');
      for (const [a, b] of [[0, 0], [0.09, 0], [0.045, 0.08]]) B_(0.22 + a - 0.04, b, 0.18, 0.08, 0.08, 0.5, '#a07a4c');
    } else if (sv === V.S_QUARRY) {
      for (const [a, b, h] of [[-0.2, -0.15, 0.16], [0.05, -0.2, 0.22], [-0.1, 0.15, 0.12], [0.22, 0.12, 0.18]]) B_(a, 0, b, 0.2, h, 0.2, pick(PAL.rock, r + a));
      B_(0.3, 0, -0.3, 0.05, 0.8, 0.05, '#6d5134'); B_(0.15, 0.78, -0.3, 0.4, 0.04, 0.04, '#6d5134');
    } else if (sv === V.S_METRO) {
      put(P.box, cx, 0, cz, 0.9, 0.04, 0.9, rot, '#bdb5a5'); B_(0, 0.04, 0, 0.6, 0.32, 0.4, '#d9dde0'); B_(0, 0.36, 0, 0.7, 0.05, 0.5, '#c0392b');
      B_(0, 0.04, 0.21, 0.3, 0.22, 0.012, '#2b2f33'); B_(0.36, 0.04, 0.3, 0.04, 0.75, 0.04, '#3a3a3a'); B_(0.36, 0.72, 0.3, 0.16, 0.16, 0.04, '#c0392b');
    } else if (sv === V.S_WIND) {
      put(P.cyl, cx, 0, cz, 0.1, 2.4, 0.1, 0, '#eef0f2'); put(P.box, cx, 2.38, cz, 0.12, 0.12, 0.24, rot, '#eef0f2');
      for (const a of [0, 2.09, 4.19]) { const sx = Math.cos(a) * 0.45, sy = Math.sin(a) * 0.45; put(P.box, cx + sx * Math.cos(rot), 2.44 + sy, cz - sx * Math.sin(rot), 0.9 * Math.abs(Math.cos(a)) + 0.05, 0.9 * Math.abs(Math.sin(a)) + 0.05, 0.02, rot, '#f6f7f8'); }
    } else if (sv === V.S_VFARM) {
      B_(0, 0, 0, 0.82, 2.4, 0.82, '#a9c9a0'); for (let k = 0; k < 7; k++) B_(0, 0.25 + k * 0.32, 0.415, 0.84, 0.12, 0.012, '#5a9446');
      B_(0, 2.4, 0, 0.86, 0.06, 0.86, '#3f6b5a');
    } else if (sv === V.S_FAYTON) {
      put(P.box, cx, 0, cz, 0.8, 0.03, 0.4, rot, '#bdb5a5'); B_(0.3, 0.03, 0.12, 0.04, 0.6, 0.04, '#5b4636'); B_(0.3, 0.6, 0.12, 0.16, 0.12, 0.02, '#c9a24a');
      B_(-0.1, 0.12, -0.05, 0.4, 0.22, 0.26, '#6b3d2a'); R_(-0.1, 0.34, -0.05, 0.44, 0.1, 0.3, '#2f2a26');
      for (const a of [-0.25, 0.05]) part(P.cyl, cx, cz, rot, a, 0, -0.05, 0.16, 0.16, 0.03, '#3a3532');
      B_(-0.48, 0.1, -0.05, 0.22, 0.16, 0.1, '#8a5a3a'); B_(-0.6, 0.2, -0.05, 0.08, 0.14, 0.07, '#8a5a3a');
    } else if (sv === V.S_GOZCU) {
      part(P.cyl, cx, cz, rot, 0, 0, 0, 0.5, 1.7, 0.5, '#c8bba0'); part(P.cyl, cx, cz, rot, 0, 1.7, 0, 0.58, 0.12, 0.58, '#b5a78b');
      part(P.cone, cx, cz, rot, 0, 1.82, 0, 0.56, 0.7, 0.56, '#5a6b74'); for (const h2 of [0.5, 1.0, 1.4]) B_(0, h2, 0.25, 0.07, 0.14, 0.02, '#2f2a26');
    } else if (sv === V.S_KIZKULE) {
      put(P.cyl, cx, -0.1, cz, 0.86, 0.16, 0.86, 0, '#a39a86'); put(P.box, cx - 0.12, 0.06, cz, 0.42, 0.34, 0.4, 0, '#eee6d6'); put(P.roof, cx - 0.12, 0.4, cz, 0.46, 0.14, 0.44, 0, '#8a4a36');
      put(P.cyl, cx + 0.18, 0.06, cz + 0.1, 0.24, 0.9, 0.24, 0, '#f2ece0'); put(P.cone, cx + 0.18, 0.96, cz + 0.1, 0.28, 0.4, 0.28, 0, '#5a6b74');
    } else if (sv === V.S_BUS) {
      put(P.box, cx, 0, cz, 0.8, 0.04, 0.4, rot, '#bdb5a5'); B_(0, 0.38, -0.1, 0.7, 0.03, 0.3, '#2e6fb0');
      for (const a of [-0.3, 0.3]) part(P.cyl, cx, cz, rot, a, 0.04, -0.22, 0.03, 0.34, 0.03, '#3a3a3a');
      B_(0, 0.04, -0.2, 0.5, 0.07, 0.08, '#6b6b6b'); B_(0.36, 0.04, 0.16, 0.03, 0.7, 0.03, '#3a3a3a'); B_(0.36, 0.7, 0.16, 0.14, 0.14, 0.02, '#2e6fb0');
    } else if (sv === V.S_CEMENT) {
      B_(-0.18, 0, 0.1, 0.5, 0.42, 0.5, '#b7b2a8'); R_(-0.18, 0.42, 0.1, 0.54, 0.14, 0.54, '#6f6c66');
      part(P.cyl, cx, cz, rot, 0.25, 0, -0.2, 0.22, 0.75, 0.22, '#c9c5bc'); part(P.cone, cx, cz, rot, 0.25, 0.75, -0.2, 0.24, 0.12, 0.24, '#8d8a84');
      B_(0.28, 0, 0.28, 0.06, 0.95, 0.06, '#8d8a84');
    } else if (sv === V.S_TRAM) {
      put(P.box, cx, 0, cz, 0.9, 0.05, 0.5, rot, '#bdb5a5');
      B_(0, 0.42, -0.08, 0.8, 0.04, 0.34, '#3f6b5a');
      for (const a of [-0.34, 0.34]) part(P.cyl, cx, cz, rot, a, 0.05, -0.2, 0.035, 0.38, 0.035, '#3a3a3a');
      B_(0, 0.05, -0.18, 0.5, 0.08, 0.1, '#8a6845'); B_(0.4, 0.05, 0.18, 0.03, 0.75, 0.03, '#3a3a3a'); B_(0.4, 0.72, 0.18, 0.12, 0.1, 0.02, '#e8c66a');
    } else if (sv === V.S_HYDRO) {
      put(P.box, cx, -0.42, cz, 1.0, 0.62, 0.5, rot, '#b9b1a2'); put(P.box, cx, 0.2, cz, 0.5, 0.36, 0.42, rot, '#d8ccb0');
      put(P.roof, cx, 0.56, cz, 0.56, 0.16, 0.48, rot, '#5f5852'); put(P.box, cx, -0.2, cz, 0.9, 0.06, 0.62, rot, PAL.waterLit);
    } else if (sv === V.S_PIER) {
      // Kıyıya bakan yönü bul
      let d = [0, 1]; for (const [a, b] of DIRS) { const j = (y + b) * N + (x + a); if (x + a >= 0 && x + a < N && y + b >= 0 && y + b < N && G.t[j] !== V.T_WATER) { d = [a, b]; break; } }
      const ang = Math.atan2(d[0], d[1]);
      put(P.box, cx, 0.04, cz, 0.36, 0.05, 1.0, ang, '#8a6a42');
      for (const s of [-0.35, 0.05, 0.4]) for (const t of [-0.15, 0.15]) put(P.box, cx + Math.sin(ang) * s + Math.cos(ang) * t, -0.35, cz + Math.cos(ang) * s - Math.sin(ang) * t, 0.05, 0.42, 0.05, ang, '#5b4636');
      const bx = cx - Math.sin(ang) * 0.1 + Math.cos(ang) * 0.32, bz = cz - Math.cos(ang) * 0.1 - Math.sin(ang) * 0.32;
      put(P.box, bx, -0.08, bz, 0.18, 0.08, 0.5, ang, '#7a4a2a'); put(P.box, bx, 0, bz, 0.02, 0.4, 0.02, ang, '#5b4636'); put(P.box, bx, 0.12, bz + 0.0, 0.01, 0.22, 0.18, ang, '#f1ece0');
    } else if (sv === V.S_SMALLSQ) {
      put(P.box, cx, 0, cz, 0.96, 0.025, 0.96, 0, '#cdbf9e');
      put(P.box, cx - 0.22, 0, cz - 0.22, 0.06, 0.18, 0.06, 0, PAL.trunk); put(P.blob || P.cone, cx - 0.22, 0.12, cz - 0.22, 0.4, 0.45, 0.4, 0, PAL.leaf[3]);
      B_(0.1, 0.025, 0.25, 0.36, 0.07, 0.1, '#8a6845');
      put(P.cyl, cx + 0.3, 0, cz - 0.3, 0.03, 0.5, 0.03, 0, '#3a3a3a'); put(P.box, cx + 0.3, 0.5, cz - 0.3, 0.08, 0.08, 0.08, 0, '#f2d27a');
    } else if (sv === V.S_MILL) {
      part(P.cyl, cx, cz, rot, 0, 0, 0, 0.42, 0.72, 0.42, '#ece4d2'); part(P.cone, cx, cz, rot, 0, 0.72, 0, 0.5, 0.3, 0.5, '#6b4b3b');
      B_(0, 0.72, 0.26, 0.07, 0.95, 0.03, '#8a6a42'); B_(0, 1.16, 0.26, 0.95, 0.07, 0.03, '#8a6a42');
      B_(0, 0, 0.22, 0.14, 0.24, 0.02, '#4b3a2c');
    } else if (sv === V.S_LEVEE) {
      put(P.box, cx, 0, cz, 0.98, 0.2, 0.98, 0, '#7f8f55'); put(P.box, cx, 0.2, cz, 0.7, 0.06, 0.7, 0, '#8ea05f');
    } else if (sv === V.S_COAL || sv === V.S_IRON) {
      const pile = sv === V.S_COAL ? '#262524' : '#8a4b2e';
      B_(-0.2, 0, 0.12, 0.44, 0.3, 0.36, sv === V.S_COAL ? '#55504a' : '#6b5040'); R_(-0.2, 0.3, 0.12, 0.48, 0.14, 0.4, '#3a3532');
      B_(0.14, 0, -0.26, 0.04, 0.9, 0.04, '#5a4430'); B_(0.34, 0, -0.26, 0.04, 0.9, 0.04, '#5a4430'); B_(0.24, 0.88, -0.26, 0.28, 0.06, 0.06, '#5a4430');
      part(P.cyl, cx, cz, rot, 0.24, 0.8, -0.26, 0.14, 0.03, 0.14, '#3a3532');
      part(P.cone, cx, cz, rot, 0.24, 0, 0.18, 0.3, 0.18, 0.3, pile);
    }
  }

  /* 2×2 yapılar: meydan, şantiye, tamamlanmış görev anıtları */
  function drawMulti(m) {
    const cx = m.x - N / 2 + (m.w || 2) / 2, cz = m.y - N / 2 + (m.h || 2) / 2;
    // Döndürülmüş bina: bütün model merkez etrafında 90° çevrilir
    const put = m.r ? (p, x, y, z, sx, sy, sz, rot, c) => basePut(p, cx + (z - cz), y, cz - (x - cx), sx, sy, sz, rot + Math.PI / 2, c) : basePut;
    const Bx = (x, y, z, sx, sy, sz, c) => put(P.box, cx + x, y, cz + z, sx, sy, sz, 0, c);
    if (BIG_MODEL[m.k]) { const [k, a, b] = BIG_MODEL[m.k]; bmodel(k, cx, cz, m.r ? Math.PI / 2 : 0, 1, a, b); return; }
    if (m.k === V.S_SQUARE) {
      Bx(0, 0, 0, 1.94, 0.03, 1.94, '#cdbf9e');
      Bx(0, 0.03, 0, 0.42, 0.22, 0.42, PAL.stone); put(P.cyl, cx, 0.25, cz, 0.16, 0.5, 0.16, 0, '#7d6b48'); put(P.cone, cx, 0.75, cz, 0.12, 0.14, 0.12, 0, '#7d6b48');
      for (const [a, b] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
        put(P.box, cx + a, 0, cz + b, 0.06, 0.2, 0.06, 0, PAL.trunk); put(P.cone, cx + a, 0.14, cz + b, 0.42, 0.6, 0.42, 0, PAL.leaf[1]);
      }
      for (const [a, b, w, d] of [[0, -0.42, 0.5, 0.1], [0, 0.42, 0.5, 0.1], [-0.42, 0, 0.1, 0.5], [0.42, 0, 0.1, 0.5]]) Bx(a, 0.03, b, w, 0.08, d, '#8a6845');
      return;
    }
    if (m.k === V.S_SAHA) {
      Bx(0, 0, 0, 2.94, 0.03, 1.94, '#6fa04a');
      for (let k = -1.2; k <= 1.2; k += 0.4) Bx(k + 0.1, 0.03, 0, 0.2, 0.005, 1.5, '#7fb058');
      Bx(0, 0.035, 0, 0.03, 0.01, 1.5, '#f4f6f8'); Bx(0, 0.035, 0.75, 2.5, 0.01, 0.03, '#f4f6f8'); Bx(0, 0.035, -0.75, 2.5, 0.01, 0.03, '#f4f6f8');
      for (const a of [-1.25, 1.25]) { Bx(a, 0.035, 0, 0.03, 0.01, 1.5, '#f4f6f8'); Bx(a, 0.03, -0.2, 0.03, 0.2, 0.03, '#f4f6f8'); Bx(a, 0.03, 0.2, 0.03, 0.2, 0.03, '#f4f6f8'); Bx(a, 0.22, 0, 0.03, 0.03, 0.43, '#f4f6f8'); }
      Bx(0, 0.03, -0.92, 2.2, 0.22, 0.14, '#c9c2b4'); Bx(0, 0.25, -0.95, 2.2, 0.04, 0.2, '#c0392b');
      return;
    }
    if (m.k === V.S_TAPINAK) {
      Bx(0, 0, 0, 1.94, 0.03, 1.94, '#cdbf9e'); Bx(0, 0.03, -0.1, 1.4, 0.12, 1.0, '#ddd3bd');
      for (let k = -0.55; k <= 0.56; k += 0.22) for (const b of [-0.5, 0.3]) if (!(k > 0.2 && b > 0)) put(P.cyl, cx + k, 0.15, cz + b, 0.1, 0.8, 0.1, 0, '#eee6d6');
      Bx(-0.15, 0.95, -0.1, 1.0, 0.1, 1.0, '#e2d9c4'); Bx(0.55, 0.15, 0.35, 0.3, 0.12, 0.12, '#cfc5ae'); Bx(0.6, 0.03, 0.7, 0.5, 0.3, 0.3, '#b9a47e');
      return;
    }
    if (m.k === V.S_SARAY) {
      Bx(0, 0, 0, 2.94, 0.03, 1.94, '#cdbf9e'); Bx(0, 0.03, -0.25, 2.7, 0.6, 1.0, '#f2ece0'); Bx(0, 0.63, -0.25, 2.74, 0.05, 1.04, '#c9b28e');
      Bx(0, 0.03, -0.25, 0.8, 0.95, 1.04, '#f6f1e6'); put(P.blob, cx, 0.95, cz - 0.25, 0.6, 0.45, 0.6, 0, '#8fa6b8');
      for (let k = -1.2; k <= 1.21; k += 0.24) Bx(k, 0.15, 0.255, 0.08, 0.3, 0.01, '#5a6b74');
      for (const a of [-1, -0.5, 0.5, 1]) { put(P.box, cx + a, 0.03, cz + 0.7, 0.06, 0.2, 0.06, 0, PAL.trunk); put(P.cone, cx + a, 0.16, cz + 0.7, 0.32, 0.4, 0.32, 0, PAL.leaf[2]); }
      return;
    }
    if (m.k === V.S_NUCLEAR) {
      Bx(0, 0, 0, 1.94, 0.04, 1.94, '#a39a86');
      put(P.cyl, cx - 0.45, 0.04, cz - 0.4, 0.95, 1.4, 0.95, 0, '#d8d4cc'); put(P.cyl, cx - 0.45, 1.44, cz - 0.4, 0.85, 0.06, 0.85, 0, '#bfbab0');
      put(P.cyl, cx + 0.55, 0.04, cz + 0.4, 0.6, 0.6, 0.6, 0, '#e6e2da'); put(P.blob, cx + 0.55, 0.4, cz + 0.4, 0.62, 0.5, 0.62, 0, '#e6e2da');
      Bx(0.5, 0.04, -0.5, 0.6, 0.4, 0.5, '#c8c2b6');
      return;
    }
    if (m.k === V.S_RECYCLE) {
      Bx(0, 0, 0, 1.94, 0.03, 1.94, '#8d8a84'); Bx(-0.2, 0.03, 0, 1.3, 0.55, 1.1, '#4f8a5a'); put(P.roof, cx - 0.2, 0.58, cz, 1.36, 0.2, 1.16, 0, '#3b4a40');
      for (const [a, b, c2] of [[0.75, -0.6, '#2e6fb0'], [0.75, -0.2, '#d4ac0d'], [0.75, 0.2, '#27ae60']]) Bx(a, 0.03, b, 0.3, 0.25, 0.3, c2);
      return;
    }
    if (m.k === V.S_SOLAR) {
      Bx(0, 0, 0, 1.94, 0.02, 1.94, '#8fae5e');
      for (let a = -0.7; a <= 0.71; a += 0.35) for (let b = -0.7; b <= 0.71; b += 0.47) { Bx(a, 0.02, b, 0.03, 0.12, 0.03, '#8d8a84'); put(P.box, cx + a, 0.14, cz + b, 0.3, 0.02, 0.38, 0, '#26456b'); }
      return;
    }
    if (m.k === V.S_FUSION) {
      Bx(0, 0, 0, 1.94, 0.05, 1.94, '#b3b8bc'); put(P.cyl, cx, 0.05, cz, 1.5, 0.5, 1.5, 0, '#dfe4e8'); put(P.blob, cx, 0.35, cz, 1.4, 1.0, 1.4, 0, '#cfd8de');
      put(P.cyl, cx, 0.55, cz, 1.7, 0.04, 1.7, 0, '#6fc3e6'); for (const a of [-0.8, 0.8]) Bx(a, 0.05, 0.8, 0.25, 0.35, 0.25, '#9aa3a8');
      return;
    }
    if (m.k === V.S_GAS) {
      Bx(0, 0, 0, 1.94, 0.04, 1.94, '#a39a86');
      Bx(-0.35, 0.04, 0.3, 1.1, 0.6, 0.9, '#c8c2b6'); Bx(-0.35, 0.64, 0.3, 1.14, 0.05, 0.94, '#5f6f78');
      for (const [a, b] of [[0.55, -0.5], [0.55, 0.35]]) { put(P.cyl, cx + a, 0.04, cz + b, 0.5, 0.55, 0.5, 0, '#dcd8d0'); put(P.cone, cx + a, 0.59, cz + b, 0.52, 0.1, 0.52, 0, '#b9b4aa'); }
      put(P.cyl, cx - 0.6, 0.04, cz - 0.6, 0.14, 1.6, 0.14, 0, '#d8d2c4'); put(P.cyl, cx - 0.6, 1.5, cz - 0.6, 0.16, 0.12, 0.16, 0, '#c0392b');
      return;
    }
    if (m.k === V.S_RANCH) {
      Bx(0, 0, 0, 2.94, 0.02, 1.94, '#8fae5e');
      for (const [a, b, w, d] of [[0, -0.95, 2.9, 0.03], [0, 0.95, 2.9, 0.03], [-1.45, 0, 0.03, 1.9], [1.45, 0, 0.03, 1.9], [-0.3, 0.2, 0.03, 1.5]]) Bx(a, 0.02, b, w, 0.14, d, '#8a6a42');
      Bx(-0.9, 0.02, -0.35, 0.9, 0.5, 0.7, PAL.barn); put(P.roof, cx - 0.9, 0.52, cz - 0.35, 0.96, 0.28, 0.76, 0, PAL.barnRoof);
      put(P.cyl, cx - 0.9, 0.02, cz + 0.5, 0.26, 0.7, 0.26, 0, PAL.silo); put(P.cone, cx - 0.9, 0.72, cz + 0.5, 0.3, 0.16, 0.3, 0, PAL.barnRoof);
      for (const [a, b, c2] of [[0.1, -0.5, '#f1ece0'], [0.5, -0.2, '#6b4b2e'], [0.9, -0.6, '#f1ece0'], [0.3, 0.4, '#3a3028'], [0.8, 0.5, '#f1ece0'], [1.2, 0.1, '#6b4b2e'], [1.15, 0.65, '#d8c9a8']]) {
        Bx(a, 0.08, b, 0.2, 0.11, 0.1, c2); Bx(a + 0.11, 0.13, b, 0.07, 0.08, 0.07, c2);
      }
      put(P.cone, cx + 0.05, 0.02, cz + 0.75, 0.24, 0.2, 0.24, 0, PAL.hay); Bx(1.0, 0.02, -0.85, 0.5, 0.07, 0.1, '#7a5a3a');
      return;
    }
    if (m.k === V.S_DUMP) {
      Bx(0, 0, 0, 1.94, 0.03, 1.94, '#7d6f55');
      for (const [a, b, w, d] of [[0, -0.95, 1.9, 0.04], [0, 0.95, 1.9, 0.04], [-0.95, 0, 0.04, 1.9], [0.95, 0, 0.04, 1.9]]) Bx(a, 0, b, w, 0.18, d, '#6b5a44');
      for (const [a, b, s2, c2] of [[-0.4, -0.3, 0.8, '#6f6a5e'], [0.35, 0.2, 0.7, '#7a6a52'], [-0.2, 0.5, 0.5, '#5e5a50'], [0.5, -0.5, 0.45, '#857a66']]) put(P.cone, cx + a, 0.03, cz + b, s2, s2 * 0.45, s2, 0, c2);
      Bx(0.6, 0.03, 0.65, 0.3, 0.16, 0.2, '#6b4b2e');
      return;
    }
    if (m.k === V.S_PSTATION) {
      Bx(0, 0, 0, 1.94, 0.06, 0.94, '#bdb5a5');
      Bx(0, 0.06, -0.12, 1.3, 0.48, 0.5, '#d6b98c'); put(P.roof, cx, 0.54, cz - 0.12, 1.36, 0.22, 0.56, 0, '#5b4b44');
      Bx(0, 0.5, 0.28, 1.9, 0.04, 0.34, '#4f5d68');
      for (const a of [-0.8, -0.27, 0.27, 0.8]) put(P.cyl, cx + a, 0.06, cz + 0.4, 0.04, 0.44, 0.04, 0, '#3a3a3a');
      Bx(0, 0.62, -0.12, 0.18, 0.18, 0.04, '#f4efe2');
      for (const a of [-0.5, 0.1, 0.55]) Bx(a, 0.06, 0.22, 0.05, 0.12, 0.05, ['#7a3b2e', '#2e4a7a', '#4a6b3a'][Math.abs(Math.round(a * 10)) % 3]);
      return;
    }
    if (m.k === V.S_FSTATION) {
      Bx(0, 0, 0, 1.94, 0.04, 0.94, '#a89a80');
      Bx(-0.35, 0.04, -0.1, 1.1, 0.55, 0.6, '#9c6b4a'); put(P.roof, cx - 0.35, 0.59, cz - 0.1, 1.16, 0.2, 0.66, 0, '#4a4440');
      for (const [a, b] of [[0.5, 0.15], [0.68, 0.15], [0.5, -0.05], [0.68, 0.3]]) Bx(a, 0.04, b, 0.15, 0.15, 0.15, '#a07a4c');
      Bx(0.75, 0.04, -0.3, 0.05, 0.95, 0.05, '#5a4430'); Bx(0.55, 0.95, -0.3, 0.45, 0.04, 0.04, '#5a4430');
      return;
    }
    if (m.k === V.S_PORT) {
      // Suya bakan kenar
      let sx = 0, sz = 1;
      for (const [a, b] of DIRS) { const tx = m.x + (a > 0 ? 2 : a < 0 ? -1 : 0), ty = m.y + (b > 0 ? 2 : b < 0 ? -1 : 0); if (tx >= 0 && ty >= 0 && tx < N && ty < N && G.t[ty * N + tx] === V.T_WATER) { sx = a; sz = b; break; } }
      Bx(0, 0, 0, 1.94, 0.1, 1.94, '#b8ac94');
      Bx(-sx * 0.4, 0.1, -sz * 0.4, sx ? 0.8 : 1.6, 0.6, sz ? 0.8 : 1.6, '#a9553a');
      put(P.roof, cx - sx * 0.4, 0.7, cz - sz * 0.4, sx ? 0.86 : 1.66, 0.24, sz ? 0.86 : 1.66, sx ? Math.PI / 2 : 0, '#5f5852');
      Bx(sx * 0.7, 0.1, sz * 0.7, 0.07, 1.4, 0.07, '#6d5134'); Bx(sx * 0.95, 1.45, sz * 0.95, sx ? 0.6 : 0.05, 0.05, sz ? 0.6 : 0.05, '#6d5134');
      for (const [a, b] of [[0.25, 0.25], [0.45, 0.1], [0.1, 0.45]]) put(P.cyl, cx + a * (sz ? 1 : sx) + sx * 0.3, 0.1, cz + b * (sx ? 1 : sz) + sz * 0.3, 0.14, 0.18, 0.14, 0, '#7a5a3a');
      return;
    }
    if (m.k === V.S_BIGSQ) {
      put(P.cyl, cx, 0, cz, 2.9, 0.03, 2.9, 0, '#cdbf9e');
      put(P.cyl, cx, 0.03, cz, 2.0, 0.02, 2.0, 0, '#86b55e');
      put(P.cyl, cx, 0.05, cz, 1.2, 0.03, 1.2, 0, '#d9cdb2');
      put(P.cyl, cx, 0.05, cz, 0.95, 0.16, 0.95, 0, PAL.stone); put(P.cyl, cx, 0.08, cz, 0.8, 0.14, 0.8, 0, PAL.waterLit);
      put(P.cyl, cx, 0.2, cz, 0.12, 0.6, 0.12, 0, PAL.stone); put(P.cyl, cx, 0.78, cz, 0.36, 0.06, 0.36, 0, PAL.stone);
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.39, x = cx + Math.cos(a) * 1.15, z = cz + Math.sin(a) * 1.15;
        put(P.box, x, 0, z, 0.06, 0.2, 0.06, 0, PAL.trunk); put(P.cone, x, 0.14, z, 0.36, 0.55, 0.36, 0, PAL.leaf[k % 5]); }
      for (const [a, b] of [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]]) { put(P.cyl, cx + a, 0, cz + b, 0.03, 0.55, 0.03, 0, '#3a3a3a'); put(P.box, cx + a, 0.55, cz + b, 0.09, 0.09, 0.09, 0, '#f2d27a'); }
      return;
    }
    if (m.k === V.S_HIPPO) {
      put(P.cyl, cx, 0, cz, 3.8, 0.04, 2.7, 0, '#a98861');
      put(P.cyl, cx, 0.04, cz, 2.9, 0.02, 1.8, 0, '#7fae58');
      for (const a of [-1, 1]) put(P.box, cx + a * 0.5, 0.06, cz, 0.04, 0.04, 1.2, 0, '#f4efe2');
      Bx(0, 0, -1.3, 2.9, 0.36, 0.34, '#d8ccb0'); put(P.roof, cx, 0.36, cz - 1.3, 2.95, 0.22, 0.4, 0, '#7b3f2e');
      for (let k = -1.2; k <= 1.2; k += 0.4) Bx(k, 0.36, -1.1, 0.04, 0.05, 0.08, k % 0.8 === 0 ? PAL.crimson : '#efe6d2');
      for (const [a, b, c] of [[1.35, 0.6, '#5a3a24'], [1.1, 0.75, '#2e2a26'], [-1.4, -0.4, '#8a5a34']]) { Bx(a, 0.04, b, 0.22, 0.12, 0.07, c); Bx(a + 0.1, 0.1, b, 0.06, 0.1, 0.06, c); }
      for (const a of [-1.7, 1.7]) { put(P.cyl, cx + a, 0, cz - 1.25, 0.03, 0.9, 0.03, 0, '#5b5b5b'); Bx(a + 0.12, 0.78, -1.25, 0.22, 0.12, 0.01, PAL.crimson); }
      return;
    }
    if (m.k === V.S_SITE) {
      const P0 = G.proj, p = P0 && V.PROJECTS[P0.i];
      let f = 0; if (p) { let a = 0, b = 0; for (const k in p.needs) { a += P0.got[k] || 0; b += p.needs[k]; } f = b ? a / b : 0; }
      for (const [a, b, w, d] of [[0, -0.95, 1.9, 0.04], [0, 0.95, 1.9, 0.04], [-0.95, 0, 0.04, 1.9], [0.95, 0, 0.04, 1.9]]) Bx(a, 0, b, w, 0.16, d, '#8a6a42');
      Bx(0, 0, 0, 1.5, 0.04, 1.5, '#a89a80');
      Bx(0, 0.04, 0, 1.2, 0.05 + f * 0.9, 0.9, '#c9c0ad');
      for (const [a, b] of [[-0.6, -0.45], [0.6, -0.45], [-0.6, 0.45], [0.6, 0.45]]) Bx(a, 0, b, 0.04, 0.2 + f * 1.1, 0.04, '#8a6a42');
      Bx(0.75, 0, -0.75, 0.06, 1.6, 0.06, '#b5482f'); Bx(0.45, 1.56, -0.75, 0.7, 0.05, 0.05, '#b5482f');
      for (const [a, b] of [[-0.7, 0.7], [-0.45, 0.72]]) Bx(a, 0, b, 0.2, 0.14, 0.2, '#9b7348');
      return;
    }
    // Anıtlar
    if (m.pid === 'aqueduct') {
      for (const a of [-0.78, -0.26, 0.26, 0.78]) Bx(a, 0, 0, 0.2, 0.95, 0.3, '#cfc4ab');
      Bx(0, 0.95, 0, 1.96, 0.22, 0.34, '#d8ceb6'); Bx(0, 1.17, 0, 1.96, 0.04, 0.16, PAL.waterLit);
      Bx(-0.55, 0, 0.62, 0.6, 0.28, 0.5, '#bfb39a'); Bx(-0.55, 0.28, 0.62, 0.5, 0.02, 0.4, PAL.waterLit);
    } else if (m.pid === 'rail') {
      Bx(0, 0, -0.25, 1.6, 0.55, 0.7, '#b9895f'); put(P.roof, cx, 0.55, cz - 0.25, 1.66, 0.3, 0.76, 0, '#4f4a48');
      Bx(0, 0, 0.3, 1.9, 0.1, 0.4, '#bdb5a5');
      for (const b of [0.62, 0.78]) Bx(0, 0, b, 1.96, 0.04, 0.03, '#4a4a4a');
      for (let a = -0.9; a <= 0.9; a += 0.2) Bx(a, 0, 0.7, 0.06, 0.02, 0.3, '#6b4b2e');
      Bx(0, 0.86, -0.25, 0.2, 0.2, 0.2, PAL.govWall);
    } else if (m.pid === 'quay') {
      Bx(0, 0, 0, 1.9, 0.18, 1.9, '#b8ac94');
      Bx(-0.5, 0.18, -0.4, 0.6, 0.4, 0.5, '#a9553a'); put(P.roof, cx - 0.5, 0.58, cz - 0.4, 0.66, 0.2, 0.56, 0, '#5f5852');
      Bx(0.6, 0.18, 0.5, 0.06, 1.2, 0.06, '#6d5134'); Bx(0.35, 1.36, 0.5, 0.55, 0.05, 0.05, '#6d5134');
      for (const [a, b] of [[0.2, 0.3], [0.35, 0.45], [0.1, 0.55]]) put(P.cyl, cx + a, 0.18, cz + b, 0.14, 0.18, 0.14, 0, '#7a5a3a');
    } else if (m.pid === 'power') {
      Bx(0, 0, 0, 1.94, 0.05, 1.94, '#a39a86'); Bx(0, 0.05, 0.2, 1.7, 0.9, 1.2, '#93503a'); put(P.roof, cx, 0.95, cz + 0.2, 1.76, 0.3, 1.26, 0, '#4a4440');
      for (const a of [-0.6, 0, 0.6]) { put(P.cyl, cx + a, 0.05, cz - 0.65, 0.24, 2.0, 0.24, 0, '#7a4634'); put(P.cyl, cx + a, 2.05, cz - 0.65, 0.28, 0.07, 0.28, 0, '#3a3532'); }
      for (const a of [-0.55, 0, 0.55]) Bx(a, 0.3, 0.81, 0.3, 0.45, 0.012, '#f2d27a');
    } else if (m.pid === 'sewer') {
      Bx(0, 0, 0, 1.94, 0.05, 1.94, '#b3aa98'); put(P.cyl, cx - 0.3, 0.05, cz, 1.1, 0.7, 1.1, 0, '#c9bfa8'); put(P.cone, cx - 0.3, 0.75, cz, 1.2, 0.35, 1.2, 0, '#5f6f6a');
      put(P.cyl, cx + 0.6, 0.05, cz + 0.4, 0.5, 0.22, 0.5, 0, '#8f8470'); put(P.cyl, cx + 0.6, 0.1, cz + 0.4, 0.4, 0.2, 0.4, 0, PAL.waterLit); Bx(0.3, 0.2, 0.4, 0.6, 0.1, 0.1, '#55504a');
    } else if (m.pid === 'univ') {
      Bx(0, 0, 0, 1.94, 0.08, 1.94, '#cdbf9e'); Bx(0, 0.08, -0.2, 1.7, 0.8, 1.0, '#efe6d2'); put(P.roof, cx, 0.88, cz - 0.2, 1.76, 0.24, 1.06, 0, '#7b3f2e');
      for (const a of [-0.6, -0.3, 0, 0.3, 0.6]) put(P.cyl, cx + a, 0.08, cz + 0.42, 0.1, 0.72, 0.1, 0, '#f8f4ea');
      Bx(0, 0.8, 0.42, 1.5, 0.1, 0.24, '#efe6d2'); put(P.cyl, cx, 1.0, cz - 0.2, 0.6, 0.25, 0.6, 0, '#efe6d2'); put(P.cone, cx, 1.25, cz - 0.2, 0.66, 0.42, 0.66, 0, '#5f8f8a');
    } else if (m.pid === 'dam') {
      Bx(0, 0, 0, 1.94, 0.1, 1.94, '#9aa0a0'); Bx(0, 0.1, -0.3, 1.94, 0.9, 0.5, '#c5c7c2');
      Bx(0, 1.0, -0.3, 1.94, 0.06, 0.6, '#8d8f8a'); Bx(0, 0.1, 0.35, 1.9, 0.04, 1.1, PAL.waterLit);
      for (const a of [-0.6, 0, 0.6]) Bx(a, 0.3, -0.04, 0.2, 0.5, 0.02, '#e8eef2');
      Bx(0.6, 0.1, 0.6, 0.6, 0.45, 0.5, '#b7b2a8'); put(P.roof, cx + 0.6, 0.55, cz + 0.6, 0.64, 0.16, 0.54, 0, '#5f6f78');
    } else if (m.pid === 'metroline') {
      Bx(0, 0, 0, 1.96, 0.04, 1.96, '#cdbf9e'); Bx(0, 0.04, 0, 1.2, 0.5, 0.8, '#e6e9ec'); put(P.blob, cx, 0.4, cz, 1.3, 0.6, 0.9, 0, '#9fb4c4');
      Bx(0, 0.04, 0.55, 0.5, 0.32, 0.3, '#2b2f33'); Bx(0.8, 0.04, 0.8, 0.05, 1.0, 0.05, '#3a3a3a'); Bx(0.8, 0.98, 0.8, 0.24, 0.24, 0.05, '#c0392b');
    } else if (m.pid === 'osb') {
      Bx(0, 0, 0, 1.96, 0.03, 1.96, '#9a8f7c'); for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]]) { Bx(a, 0.03, b, 0.85, 0.5, 0.85, '#b7b2a8'); for (const k of [-0.28, 0, 0.28]) put(P.roof, cx + a + k, 0.53, cz + b, 0.28, 0.14, 0.85, 0, '#5f6f78'); }
      put(P.cyl, cx + 0.5, 0.03, cz + 0.5, 0.18, 1.5, 0.18, 0, '#8e3527');
    } else if (m.pid === 'techuni' || m.pid === 'research') {
      Bx(0, 0, 0, 1.96, 0.05, 1.96, '#9db07a'); Bx(-0.3, 0.05, -0.3, 1.1, m.pid === 'research' ? 1.6 : 1.0, 1.0, '#cfd8de'); Bx(0.55, 0.05, 0.45, 0.7, 0.6, 0.7, '#9fb4c4');
      put(P.blob, cx - 0.3, m.pid === 'research' ? 1.5 : 0.9, cz - 0.3, 0.8, 0.6, 0.8, 0, m.pid === 'research' ? '#6fc3e6' : '#e8eef2');
    } else if (m.pid === 'expo') {
      Bx(0, 0, 0, 1.96, 0.04, 1.96, '#cdbf9e'); put(P.blob, cx, 0.0, cz, 1.8, 1.2, 1.6, 0, '#e6e9ec'); for (let k = -0.6; k <= 0.6; k += 0.3) Bx(k, 0.04, 0.85, 0.04, 1.0, 0.04, '#5b5b5b');
      for (const [a, c2] of [[-0.6, '#c0392b'], [-0.3, '#2e6fb0'], [0, '#27ae60'], [0.3, '#d4ac0d'], [0.6, '#8e44ad']]) Bx(a + 0.08, 0.86, 0.85, 0.14, 0.1, 0.01, c2);
    } else if (m.pid === 'smart') {
      Bx(0, 0, 0, 1.96, 0.04, 1.96, '#cdbf9e'); Bx(0, 0.04, 0, 0.9, 2.2, 0.9, '#8fa6b8'); for (let k = 0; k < 6; k++) Bx(0, 0.3 + k * 0.33, 0.455, 0.92, 0.04, 0.012, '#6fc3e6');
      put(P.cyl, cx, 2.24, cz, 0.04, 0.6, 0.04, 0, '#3a3a3a'); put(P.cyl, cx, 2.8, cz, 0.12, 0.06, 0.12, 0, '#6fc3e6');
    } else if (m.pid === 'hsr') {
      Bx(0, 0, 0, 1.96, 0.05, 1.96, '#bdb5a5'); put(P.blob, cx, 0.05, cz - 0.2, 1.9, 0.8, 1.0, 0, '#cfd8de'); Bx(0, 0.05, 0.6, 1.96, 0.06, 0.5, '#8e877b');
      Bx(0, 0.11, 0.6, 1.5, 0.18, 0.2, '#f4f6f8'); Bx(0.7, 0.11, 0.6, 0.12, 0.14, 0.2, '#c0392b');
    } else if (m.pid === 'climate' || m.pid === 'forest') {
      Bx(0, 0, 0, 1.96, 0.03, 1.96, m.pid === 'forest' ? '#5a8c43' : '#7fae58'); if (m.pid === 'climate') Bx(0.5, 0.03, 0.5, 0.8, 0.02, 0.8, PAL.waterLit);
      for (let k = 0; k < 9; k++) { const a = -0.7 + (k % 3) * 0.7, b = -0.7 + ((k / 3) | 0) * 0.7; if (m.pid === 'climate' && a > 0 && b > 0) continue; put(P.box, cx + a, 0.03, cz + b, 0.07, 0.25, 0.07, 0, PAL.trunk); put(P.cone, cx + a, 0.2, cz + b, 0.5, m.pid === 'forest' ? 0.9 : 0.6, 0.5, 0, PAL.leaf[k % 5]); }
    } else if (m.pid === 'renew') {
      Bx(0, 0, 0, 1.96, 0.03, 1.96, '#8fae5e'); for (let a = -0.6; a <= 0.61; a += 0.4) put(P.box, cx + a, 0.14, cz + 0.4, 0.34, 0.02, 0.6, 0, '#26456b');
      for (const a of [-0.5, 0.5]) { put(P.cyl, cx + a, 0.03, cz - 0.5, 0.08, 1.8, 0.08, 0, '#eef0f2'); Bx(a, 1.8, -0.5, 0.05, 0.8, 0.02, '#f6f7f8'); }
    } else if (m.pid === 'motorway') {      // karayolları bakım merkezi: garaj, kamyonlar, tuz yığını
      Bx(0, 0, 0, 1.94, 0.03, 1.94, '#8d8a84');
      Bx(-0.3, 0.03, -0.35, 1.2, 0.6, 0.9, '#d8a23a'); put(P.roof, cx - 0.3, 0.63, cz - 0.35, 1.26, 0.2, 0.96, 0, '#5f5852');
      for (const a of [-0.65, -0.3, 0.05]) Bx(a, 0.03, 0.11, 0.28, 0.4, 0.012, '#3b3a38');
      for (const [a, b] of [[0.55, 0.35], [0.55, 0.75]]) { Bx(a, 0.03, b, 0.5, 0.16, 0.22, '#e07a1f'); Bx(a + 0.22, 0.03, b, 0.14, 0.26, 0.22, '#e07a1f'); }
      put(P.cone, cx - 0.55, 0.03, cz + 0.6, 0.5, 0.3, 0.5, 0, '#e8e4da');
    } else if (m.pid === 'airport') {
      Bx(0, 0, 0, 1.96, 0.02, 1.96, '#8fae5e'); Bx(0.25, 0.02, 0, 0.5, 0.02, 1.96, '#5e5c59');
      for (let k = -0.8; k <= 0.8; k += 0.4) Bx(0.25, 0.04, k, 0.04, 0.005, 0.18, '#f4efe2');
      Bx(-0.55, 0.02, 0.3, 0.7, 0.4, 1.0, '#d8d2c4'); Bx(-0.55, 0.42, 0.3, 0.74, 0.04, 1.04, '#5f6f78');
      put(P.cyl, cx - 0.55, 0.02, cz - 0.6, 0.14, 0.95, 0.14, 0, '#d8d2c4'); put(P.cyl, cx - 0.55, 0.97, cz - 0.6, 0.26, 0.16, 0.26, 0, '#4d6a80');
      Bx(0.25, 0.05, -0.45, 0.12, 0.08, 0.55, '#eef0f2'); Bx(0.25, 0.08, -0.45, 0.55, 0.02, 0.12, '#eef0f2'); Bx(0.25, 0.09, -0.7, 0.2, 0.08, 0.04, '#c0392b');
    } else if (m.pid === 'stadium') {
      put(P.cyl, cx, 0, cz, 1.96, 0.45, 1.6, 0, '#cfc9bd'); put(P.cyl, cx, 0.3, cz, 1.5, 0.18, 1.14, 0, '#7fae58');
      for (const a of [-0.25, 0.25]) Bx(a, 0.48, 0, 0.02, 0.01, 0.6, '#f4efe2');
      for (const [a, b] of [[0.9, 0.7], [-0.9, 0.7], [0.9, -0.7], [-0.9, -0.7]]) { put(P.cyl, cx + a, 0, cz + b, 0.03, 1.2, 0.03, 0, '#5b5b5b'); Bx(a, 1.2, b, 0.16, 0.1, 0.04, '#f2d27a'); }
    } else if (m.pid === 'victory') {
      put(P.cyl, cx, 0, cz, 1.94, 0.04, 1.94, 0, '#cdbf9e'); put(P.cyl, cx, 0.04, cz, 1.0, 0.1, 1.0, 0, '#bdb5a5'); put(P.cyl, cx, 0.14, cz, 0.7, 0.1, 0.7, 0, '#c9c0ad');
      Bx(0, 0.24, 0, 0.36, 0.5, 0.36, '#d9cdb2'); Bx(0, 0.74, 0, 0.24, 1.7, 0.24, '#e6dcc4'); put(P.pyr, cx, 2.44, cz, 0.3, 0.3, 0.3, 0, '#d4ac0d');
      for (const [a, b] of [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) { put(P.cyl, cx + a, 0, cz + b, 0.03, 0.9, 0.03, 0, '#5b5b5b'); put(P.box, cx + a + 0.1, 0.78, cz + b, 0.2, 0.12, 0.01, 0, PAL.crimson); }
    } else if (m.pid === 'tower') {
      Bx(0, 0, 0, 1.94, 0.03, 1.94, '#cdbf9e');
      Bx(0, 0.03, 0, 0.56, 2.1, 0.56, '#d9cdb2'); part(P.pyr, cx, cz, 0, 0, 2.13, 0, 0.66, 0.5, 0.66, '#5f5852');
      for (const [a, b] of [[0, 0.29], [0, -0.29], [0.29, 0], [-0.29, 0]]) put(P.box, cx + a, 1.62, cz + b, a ? 0.02 : 0.3, 0.3, a ? 0.3 : 0.02, 0, '#f4efe2');
    }
  }

  /* ---------- trafik ve yayalar ----------
     Araç sayısı gerçek trafik hesabından gelir (c.jam: trafik katmanıyla aynı sayı) ve yol sınıfına göre şeride dağılır:
     yol yükselince şerit, hız, kaldırım ve araç sayısı kendiliğinden değişir. Yaya sayısı çevrede oturanlara ve dükkânlara bağlı.
     Sadece kameranın çevresi canlandırılır; araçlar önündekini bekler, kalabalık kavşakta sırayla geçer. */
  let agents = [], folk = [], idle = [], agentEra = '', carD = new Float32Array(0), footD = carD, near = [], nearT = 9, nearX = 1e9, nearZ = 0;
  const DV = [[0, -1], [1, 0], [0, 1], [-1, 0]], inMap = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const grade = (i) => G.r[i] === 3 ? 4 : G.r[i] === 2 ? 1 : (G.rq && G.rq[i]) || 0;                     // 0 toprak, 1 parke, 2 asfalt, 3 bulvar, 4 otoyol
  const lanesOf = (i) => grade(i) >= 3 && !elevated(i) ? 2 : 1;                                           // yön başına şerit
  const laneOff = (i, l) => lanesOf(i) === 2 ? (l ? 0.36 : 0.17) : grade(i) === 2 && !elevated(i) ? 0.165 : 0.135;
  const walkOff = (i) => elevated(i) ? 0.29 : [0.31, 0.36, 0.385, 0.48, 0.48][grade(i)];
  const roadH = (i) => elevated(i) ? DECK + 0.005 : 0.016;
  function syncAgents() {
    const c = V.cache(G), yr = V.yearOf(G); if (!c.jam) V.traffic(G, c);
    const era = [!!c.cnt.tram, !!c.cnt.bus, yr >= 1905, yr >= 1925, yr >= 1955].join(); if (era !== agentEra) { agentEra = era; agents = []; }
    carD = new Float32Array(N * N); footD = new Float32Array(N * N); idle = [];
    for (let i = 0; i < N * N; i++) {
      const x = i % N, y = (i / N) | 0;
      if (G.sv[i] === V.S_SMALLSQ || ((G.sv[i] === V.S_SQUARE || G.sv[i] === V.S_BIGSQ) && V.hash2(x, y, 31) < 0.8)) for (let k = 0; k < 2; k++) idle.push({ x: W(x) + (V.hash2(x, y, 40 + k) - 0.5) * 0.7, z: W(y) + (V.hash2(y, x, 44 + k) - 0.5) * 0.7, rot: V.hash2(x, y, 48 + k) * 6.28, w: V.hash2(x, y, 52 + k) });
      if (!G.r[i]) continue;
      const g = c.net[i] ? c.jam[i] || 0 : 0, per = g < 1 ? 0.05 * Math.min(1, g * 20) + 1.7 * Math.pow(g, 1.5) : Math.min(2.8, 1.75 + (g - 1) * 3);
      carD[i] = per * lanesOf(i) * 2;
      if (G.r[i] === 3) continue;
      let f = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!inMap(x + a, y + b)) continue; const j = (y + b) * N + x + a; f += (G.pop[j] || 0) / 45 + (G.z[j] === V.Z_COM && G.pg[j] >= 1 ? G.lv[j] * 0.3 : 0) + (G.sv[j] ? 0.25 : 0); }
      footD[i] = Math.min(3.2, f);
    }
    nearT = 9;
  }
  const vehicle = (i) => {
    const yr = V.yearOf(G), c = V.cache(G).cnt, gr = grade(i), u = Math.random(), k = Math.random();
    if (c.tram && gr >= 1 && gr < 4 && u < 0.06) return ['tram', 0.46, 0.7, '#b8342a']; if (c.bus && gr >= 1 && u > 0.93) return ['bus', 0.42, 0.8, pick(['#2f74b8', '#c23b2e', '#3f8f5a'], k)];
    const horse = yr < 1905 ? 1 : yr < 1925 ? 0.6 : yr < 1955 ? 0.12 : 0;
    if (Math.random() < horse) return k < 0.68 ? ['cart', 0.36, 0.5, pick(['#8a6238', '#7a5230', '#9c7446'], u)] : ['coach', 0.36, 0.65, pick(['#6b2a22', '#23394f', '#2f4a35', '#3a2c24'], u)];
    if (yr < 1955) return k < 0.8 ? ['old', 0.23, 0.8, pick(['#2b2f35', '#5a2320', '#23405a', '#3f5038', '#7a6a4a'], u)] : ['oldtruck', 0.29, 0.65, pick(['#4a5a3a', '#6b3a2a', '#3a4a5a'], u)];
    if (k < 0.07) return ['taxi', 0.26, 1, '#f0b81e']; const paint = pick(['#c23b2e', '#ecebe6', '#2b2f35', '#3a6ea5', '#aab2b8', '#5b7a5a', '#8d959c', '#e2ddd0', '#7a2f2a', '#26466b'], u);
    return k < 0.5 ? ['sedan', 0.26, 1, paint] : k < 0.78 ? ['hatch', 0.22, 1, paint] : k < 0.9 ? ['van', 0.27, 0.9, pick(['#ecebe6', '#d9dcdc', '#3a6ea5', '#c9a23a'], u)] : ['truck', 0.34, 0.75, pick(['#c23b2e', '#3a6ea5', '#e2ddd0', '#3f7a4a'], u)];
  };
  function turn(i, din, foot) {          // sıradaki yön: düz gitmeyi ve kalabalık yolu sever, geri dönmez
    const x = i % N, y = (i / N) | 0, w = [0, 0, 0, 0]; let s = 0;
    for (let k = 0; k < 4; k++) { if (k === (din + 2) % 4) continue; const a = x + DV[k][0], b = y + DV[k][1], j = b * N + a; if (!inMap(a, b) || !G.r[j] || (foot && G.r[j] === 3)) continue; w[k] = (foot ? 0.3 + footD[j] : 0.12 + carD[j]) * (k === din ? 1.8 : 1); s += w[k]; }
    if (!s) return -1; let u = Math.random() * s; for (let k = 0; k < 4; k++) if (w[k] && (u -= w[k]) <= 0) return k; return w.findIndex(v => v > 0);
  }
  const PT = { x: 0, z: 0, rot: 0 };
  function along(g) {                    // kare içindeki yol: düz ya da dönüşte yay; sağdan gidilir, g.o sağa kayma
    const cx = W(g.i % N), cz = W((g.i / N) | 0), a = DV[g.din], o = g.o, b = DV[g.dout], t = Math.min(1, g.t), ax = cx - a[0] * 0.5 - a[1] * o, az = cz - a[1] * 0.5 + a[0] * o, bx = cx + b[0] * 0.5 - b[1] * o, bz = cz + b[1] * 0.5 + b[0] * o;
    if (g.din === g.dout) { PT.x = ax + (bx - ax) * t; PT.z = az + (bz - az) * t; PT.rot = Math.atan2(a[0], a[1]); return; }
    const back = (g.din + 2) % 4 === g.dout, kx = back ? cx + a[0] * 0.3 : cx + (-a[1] - b[1]) * o, kz = back ? cz + a[1] * 0.3 : cz + (a[0] + b[0]) * o, q = 1 - t;
    PT.x = q * q * ax + 2 * q * t * kx + t * t * bx; PT.z = q * q * az + 2 * q * t * kz + t * t * bz; PT.rot = Math.atan2(q * (kx - ax) + t * (bx - kx), q * (kz - az) + t * (bz - kz));
  }
  function heightAt(g) { const h = roadH(g.i), a = DV[g.t < 0.5 ? g.din : g.dout], s = g.t < 0.5 ? -1 : 1, x = g.i % N + a[0] * s, y = ((g.i / N) | 0) + a[1] * s, j = y * N + x; if (!inMap(x, y) || !G.r[j]) return h; return h + (roadH(j) - h) * Math.abs(g.t - 0.5); }
  function spawn(i, foot, full) {
    const x = i % N, y = (i / N) | 0, k0 = (Math.random() * 4) | 0; let din = -1;
    for (let q = 0; q < 4; q++) { const k = (k0 + q) % 4, a = x - DV[k][0], b = y - DV[k][1]; if (inMap(a, b) && G.r[b * N + a]) { din = k; break; } } if (din < 0) return null;
    const out = turn(i, din, foot), g = { i, din, dout: out < 0 ? (din + 2) % 4 : out, t: Math.random() * 0.98, s: full ? 1 : 0, die: 0 };
    if (foot) {
      const yr = V.yearOf(G), old = yr < 1925, u = Math.random(), v = Math.random(); g.side = Math.random() < 0.5 ? 1 : -1; g.o = g.side * walkOff(i); g.j = (Math.random() - 0.5) * 0.05; g.sp = 0.13 + Math.random() * 0.07; g.k = u < 0.42 ? 'lady' : old && u < 0.85 ? 'hat' : 'man'; g.z = Math.random() < 0.13 ? 0.68 : 0.95 + Math.random() * 0.12;
      g.c = pick(old ? ['#7a3b2e', '#2e4a7a', '#4a6b3a', '#6a5a7a', '#8a7a5a', '#3a3a3a', '#b9a88a'] : ['#c9473a', '#3f7fc0', '#f0ece2', '#e0a83a', '#4f9a6a', '#33363c', '#c97fa0', '#7fb6c9'], v); g.p = pick(old ? ['#3a332c', '#4a3f3a', '#5a4a5f', '#7a5a4a'] : ['#2f3f5a', '#23262b', '#6b6459', '#4a5f7f', '#8a7f6a'], Math.random());
    } else { [g.k, g.len, g.sp, g.c] = vehicle(i); g.lane = lanesOf(i) === 2 && Math.random() < 0.5 ? 1 : 0; g.o = laneOff(i, g.lane); g.sp *= 0.92 + Math.random() * 0.16; }
    return g;
  }
  /* Kameranın çevresindeki her kare için istenen sayıyı tutturur; eksik yere ekler, fazlayı usulca siler */
  function populate(list, dens, cap, foot, R) {
    let sum = 0; for (const i of near) sum += dens[i]; const night = foot ? 1 - LK.uNight.value * 0.65 : 1, k = Math.min(1, cap / Math.max(1, sum * night)) * night, have = new Map(), lim = (R + 2) ** 2; let total = 0, n = 0;
    for (let q = list.length - 1; q >= 0; q--) { const g = list[q], x = W(g.i % N) - cam.tx, z = W((g.i / N) | 0) - cam.tz; if (!G.r[g.i] || x * x + z * z > lim) { list[q] = list[list.length - 1]; list.pop(); continue; } if (!g.die) { have.set(g.i, (have.get(g.i) || 0) + 1); n++; } }
    const miss = []; for (const i of near) { const w = Math.floor(dens[i] * k + V.hash2(i % N, (i / N) | 0, foot ? 63 : 64)); total += w; for (let d = w - (have.get(i) || 0); d > 0; d--) miss.push(i); }
    const full = n < total * 0.5; let add = total - n;
    if (add > 0) { if (!full) add = Math.min(add, 24); while (add-- > 0 && miss.length) { const q = (Math.random() * miss.length) | 0, g = spawn(miss[q], foot, full); miss[q] = miss[miss.length - 1]; miss.pop(); if (g) list.push(g); } }
    else if (-add > total * 0.08 + 2) { let rem = -add; for (const g of list) { if (!rem) break; if (!g.die && have.get(g.i) > dens[g.i] * k + 1) { g.die = 1; have.set(g.i, have.get(g.i) - 1); rem--; } } }
  }
  const lineup = new Map(), keyOf = (i, d, l) => i * 8 + d * 2 + l;
  function advance(g, foot) {            // sonraki kareye geç
    const x = g.i % N + DV[g.dout][0], y = ((g.i / N) | 0) + DV[g.dout][1], j = y * N + x; if (!inMap(x, y) || !G.r[j]) { g.die = 1; g.t = 1; return; }
    g.i = j; g.t -= 1; g.din = g.dout; const k = turn(j, g.din, foot); g.dout = k < 0 ? (g.din + 2) % 4 : k; if (k < 0 && !foot && G.r[j] >= 2) g.die = 1;
    if (!foot) { const l = lanesOf(j); g.lane = l === 1 ? 0 : g.wide ? g.lane : Math.random() < 0.5 ? 1 : 0; g.wide = l === 2; }
  }
  function stepAgents(dt) {
    const R = Math.max(9, Math.min(32, cam.dist * 0.8 + 5)); nearT += dt || 0.016;
    if (nearT > 0.4 || Math.abs(cam.tx - nearX) + Math.abs(cam.tz - nearZ) > 1.2 || near.R !== Math.round(R)) {
      nearT = 0; nearX = cam.tx; nearZ = cam.tz; near = []; const x0 = Math.max(0, Math.floor(cam.tx + N / 2 - R)), x1 = Math.min(N - 1, Math.ceil(cam.tx + N / 2 + R)), y0 = Math.max(0, Math.floor(cam.tz + N / 2 - R)), y1 = Math.min(N - 1, Math.ceil(cam.tz + N / 2 + R));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * N + x; if (G.r[i] && (W(x) - cam.tx) ** 2 + (W(y) - cam.tz) ** 2 <= R * R) near.push(i); }
      near.R = Math.round(R); populate(agents, carD, small ? 700 : 1000, false, R); populate(folk, footD, cam.dist > 60 ? 0 : small ? 380 : 600, true, R);
    }
    const fade = Math.max(dt, 0.016) * 2.5, blend = Math.min(1, dt * 4), jam = V.cache(G).jam;
    const life = (l) => { for (let q = l.length - 1; q >= 0; q--) { const g = l[q]; g.s = g.die ? g.s - fade : Math.min(1, g.s + fade); if (g.s <= 0) { l[q] = l[l.length - 1]; l.pop(); } } };
    life(agents); life(folk); mReset('mover');
    lineup.clear(); for (const g of agents) { const k = keyOf(g.i, g.din, g.lane), a = lineup.get(k); if (a) a.push(g); else lineup.set(k, [g]); }
    if (dt) for (const row of lineup.values()) {
      row.sort((a, b) => b.t - a.t);
      for (let q = 0; q < row.length; q++) {
        const g = row[q], gr = grade(g.i), heavy = jam ? jam[g.i] || 0 : 0; let lim = 2;
        if (q) lim = row[q - 1].i === g.i ? row[q - 1].t - (row[q - 1].len + g.len) / 2 - 0.04 : 2;
        else {
          const x = g.i % N + DV[g.dout][0], y = ((g.i / N) | 0) + DV[g.dout][1], j = y * N + x;
          if (inMap(x, y) && G.r[j]) {
            const nx = lineup.get(keyOf(j, g.dout, Math.min(g.lane, lanesOf(j) - 1))); if (nx) { let last = 9, len = 0; for (const o of nx) if (o.i === j && o.t < last) { last = o.t; len = o.len; } if (last < 9) lim = 1 + last - (len + g.len) / 2 - 0.04; }
            if (jam && jam[j] > 0.45) { let l = 0; for (const [a, b] of DV) if (inMap(x + a, y + b) && G.r[(y + b) * N + x + a]) l++; if (l >= 3 && g.t < 0.92 && ((Math.floor(clock * 0.28 + V.hash2(x, y, 9)) & 1) !== (g.dout & 1))) lim = Math.min(lim, 0.9 - g.len * 0.3); }   // kavşakta sıra
          }
        }
        const v = g.sp * [0.75, 0.85, 1, 1.25, 2][gr] / (1 + Math.max(0, heavy - 0.4) * 1.4), go = Math.min(g.t + dt * v, Math.max(g.t, lim)); g.t = go; if (g.t >= 1) advance(g, false);
      }
    }
    for (const g of agents) { g.o += (laneOff(g.i, g.lane) - g.o) * blend; along(g); mdl(g.k, 'mover', PT.x, heightAt(g), PT.z, PT.rot, g.s, g.s, g.s, g.c, '#ffffff'); }
    for (const g of folk) { if (dt) { g.t += dt * g.sp; if (g.t >= 1) advance(g, true); g.o += (g.side * walkOff(g.i) + g.j - g.o) * blend; } along(g); const s = g.s * g.z; mdl(g.k, 'mover', PT.x, heightAt(g) - 0.003, PT.z, PT.rot, s, s, s, g.c, g.p); }
    if (cam.dist < 50) for (const p of idle) if ((p.x - cam.tx) ** 2 + (p.z - cam.tz) ** 2 < R * R && p.w > LK.uNight.value * 0.7) mdl(p.w < 0.5 ? 'lady' : 'man', 'mover', p.x, 0.03, p.z, p.rot, 1, 1, 1, pick(['#7a3b2e', '#3f6f9a', '#4f7a4a', '#b9a88a', '#6a5a7a'], p.w * 7 % 1), '#3a3a40');
    mFlush('mover');
  }

  /* ---------- önizleme, kapsama katmanı, seçim ---------- */
  const prevMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false });
  const ovMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false });
  function setPreview(ok, bad, roads) {
    const g = new THREE.Color('#5bd18a'), r = new THREE.Color('#e5533d'), rd = new THREE.Color('#c9a46a');
    flatMesh('prev', prevMat, (q) => {
      for (const [list, c] of [[ok, g], [bad, r], [roads, rd]]) for (const i of list || []) {
        if (i < 0) continue;
        const x = i % N, y = (i / N) | 0, x0 = x - N / 2, z0 = y - N / 2, h = G.t[i] === V.T_ROCK ? G.h[i] * 0.45 : G.t[i] === V.T_WATER ? 0.06 : 0;
        q(x0 + 0.02, z0 + 0.02, x0 + 0.98, z0 + 0.98, h + 0.03, c);
      }
    }).renderOrder = 3;
  }
  let overlay = null;
  function setOverlay(kind) { overlay = kind; buildOverlay(); }
  function buildOverlay() {
    const c = V.cache(G), red = new THREE.Color(overlay === 'traffic' ? '#ff3b1f' : '#e0201a');
    const tint = new THREE.Color('#1f7fe0');   // her hizmet aynı, belirgin mavi: kapsam bir bakışta okunur
    flatMesh('ov', ovMat, (q) => {
      if (overlay === 'traffic') {
        if (!c.jam) V.traffic(G, c);
        const lo = new THREE.Color('#3fbf5a'), mid = new THREE.Color('#f2c230'), tmp = new THREE.Color();
        for (let i = 0; i < N * N; i++) {
          if (!G.r[i] || !c.net[i]) continue;
          const g = c.jam[i] || 0; if (g < 0.3) continue;
          if (g < 1) tmp.copy(lo).lerp(mid, (g - 0.3) / 0.7); else tmp.copy(mid).lerp(red, Math.min(1, (g - 1) / 0.6));
          const x = i % N, y = (i / N) | 0, x0 = x - N / 2, z0 = y - N / 2;
          q(x0, z0, x0 + 1, z0 + 1, 0.05, tmp.clone());
        }
        return;
      }
      const cov = overlay && c[overlay]; if (!cov) return;
      for (let i = 0; i < N * N; i++) {
        if (G.t[i] === V.T_WATER || G.t[i] === V.T_ROCK) continue;
        const dry = !cov[i] && G.z[i] === V.Z_RES && G.lv[i] > 0;
        if (!cov[i] && !dry) continue;
        const x = i % N, y = (i / N) | 0, x0 = x - N / 2, z0 = y - N / 2;
        q(x0, z0, x0 + 1, z0 + 1, 0.02, dry ? red : tint);
      }
    }).renderOrder = 2;
  }
  const selGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.02, 1));
  const sel = new THREE.LineSegments(selGeo, new THREE.LineBasicMaterial({ color: '#ffd84a' }));
  sel.visible = false; world.add(sel);
  function select(i) {
    if (i == null || i < 0) { sel.visible = false; return; }
    const x = i % N, y = (i / N) | 0;
    const big = G.sv[i] === V.S_GOV, m = !big && V.multiAt(G, i);
    if (big) { sel.scale.set(2, 1, 2); sel.position.set(G.gov.x - N / 2 + 1, 0.03, G.gov.y - N / 2 + 1); }
    else if (m) { sel.scale.set(2, 1, 2); sel.position.set(m.x - N / 2 + 1, 0.03, m.y - N / 2 + 1); }
    else { sel.scale.set(1, 1, 1); sel.position.set(W(x), 0.03, W(y)); }
    sel.visible = true;
  }

  /* ---------- kamera ---------- */
  const cam = { tx: 0, tz: 0, dist: 30, yaw: 0.65 };
  function pitch() { return 0.56 + Math.min(1, Math.max(0, (cam.dist - 6) / 60)) * 0.46; }
  function placeCamera() {
    const p = pitch(), d = cam.dist;
    cam.tx = Math.max(-N / 2, Math.min(N / 2, cam.tx)); cam.tz = Math.max(-N / 2, Math.min(N / 2, cam.tz));
    camera.position.set(cam.tx + Math.sin(cam.yaw) * Math.cos(p) * d, Math.sin(p) * d, cam.tz + Math.cos(cam.yaw) * Math.cos(p) * d);
    camera.lookAt(cam.tx, 0, cam.tz);
    // Gölge kamerası görülen alanı izler
    const span = Math.min(42, cam.dist * 0.95 + 6);
    scene.fog.near = 34 + d * 1.15; scene.fog.far = 100 + d * 1.9;
    sun.position.set(cam.tx + SUN_DIR.x * 60, SUN_DIR.y * 60, cam.tz + SUN_DIR.z * 60);
    sun.target.position.set(cam.tx, 0, cam.tz);
    const sc = sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 160; sc.updateProjectionMatrix();
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function ground(sx, sy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((sx - r.left) / r.width) * 2 - 1, -((sy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
  }
  const prj = new THREE.Vector3();
  function screenOf(i) {        // karenin ekran konumu (piksel)
    const r = canvas.getBoundingClientRect();
    prj.set(W(i % N), 0.2, W((i / N) | 0)).project(camera);
    return { x: r.left + (prj.x + 1) / 2 * r.width, y: r.top + (1 - prj.y) / 2 * r.height, behind: prj.z > 1 };
  }
  function tileAt(sx, sy) {
    const p = ground(sx, sy); if (!p) return -1;
    const x = Math.floor(p.x + N / 2), y = Math.floor(p.z + N / 2);
    return x >= 0 && y >= 0 && x < N && y < N ? y * N + x : -1;
  }
  function pan(dx, dy) {
    const r = canvas.getBoundingClientRect();
    const s = (2 * Math.tan((camera.fov * Math.PI) / 360) * cam.dist) / r.height;
    const c = Math.cos(cam.yaw), si = Math.sin(cam.yaw);
    cam.tx -= (dx * c + dy * si / Math.sin(pitch())) * s;
    cam.tz -= (-dx * si + dy * c / Math.sin(pitch())) * s;
    placeCamera();
  }
  function zoomAt(f, sx, sy) {
    const a = sx != null ? ground(sx, sy) : null;
    cam.dist = Math.max(5, Math.min(105, cam.dist * f)); placeCamera();
    if (a) { const b = ground(sx, sy); if (b) { cam.tx += a.x - b.x; cam.tz += a.z - b.z; placeCamera(); } }
  }
  function rotate(d) { cam.yaw += d; placeCamera(); }
  function focus(i, dist) { cam.tx = W(i % N); cam.tz = W((i / N) | 0); if (dist) cam.dist = dist; placeCamera(); }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  }

  /* ---------- güncelleme ---------- */
  let lastMonth = -1;
  /* Trenler: ana hattan gelen yolcu ve yük trenleri istasyonları sırayla dolaşır (her sefer bir sonrakine),
     ana hat yoksa şehir içinde istasyondan istasyona gider. Görünüş döneme göre: buharlı → dizel → elektrikli → hızlı tren. */
  let trains = [], railSt = [];
  const touchesSet = (i, set) => V.neigh4(G, i).some(j => set.has(j));
  function railRoute(starts, target) {     // raylar üzerinde en kısa yol; hedef: istasyona komşu ray karesi
    const prev = new Map(), q = []; for (const s0 of starts) if (G.rl[s0] && !prev.has(s0)) { prev.set(s0, -1); q.push(s0); }
    for (let h = 0; h < q.length; h++) { const i = q[h]; if (target(i)) { const path = []; for (let k = i; k !== -1; k = prev.get(k)) path.unshift(k); return path; } for (const j of V.neigh4(G, i)) if (G.rl[j] && !prev.has(j)) { prev.set(j, i); q.push(j); } }
    return null;
  }
  const ptOf = (i) => [W(i % N), W((i / N) | 0), G.t[i] === V.T_WATER ? DECK + 0.03 : 0.05];
  function offMap() { const pts = []; for (let e = 8; e >= 1; e--) pts.push([W(-e), W(G.railEntry.y), 0.05]); return pts; }
  // Bir sonraki sefer: bulunduğu yerden sıradaki istasyona (ana hat trenleri arada haritadan çıkar)
  function nextLeg(t) {
    for (let tries = 0; tries < t.stops.length; tries++) {
      const k = t.stops[t.idx % t.stops.length]; t.idx++;
      const st = railSt[k]; if (!st || k === t.at) continue;
      const starts = t.at === -1 ? [G.railEntry.y * N + G.railEntry.x] : railSt[t.at] ? railSt[t.at].rails : [];
      const path = railRoute(starts, (i) => touchesSet(i, st.set)); if (!path) continue;
      const pts = (t.at === -1 ? offMap() : []).concat(path.map(ptOf));
      if (pts.length < 2) continue;
      t.pts = pts; t.len = pts.length - 1; t.s = 0; t.dir = 1; t.dest = k; return true;
    }
    return false;
  }
  let trainSig = '';
  function syncTrain() {
    const c = V.cache(G);
    let nr = 0; for (let i = 0; i < N * N; i++) if (G.rl[i]) nr += i;
    const sig = G.multi.filter(m => m.k === V.S_LANDMARK || m.k === V.S_PSTATION || m.k === V.S_FSTATION).map(m => m.k + ':' + m.x + ',' + m.y).join('|') + '#' + nr + (c.railOut ? 'o' : '');
    if (sig === trainSig && trains.length) return;         // aynı hat ve istasyonlar: trenler yoluna devam eder
    trainSig = sig; trains = [];
    const ms = G.multi.filter(m => (m.k === V.S_LANDMARK && (m.pid === 'rail' || m.pid === 'hsr')) || m.k === V.S_PSTATION || m.k === V.S_FSTATION);
    railSt = ms.map(m => { const set = new Set(V.multiTiles(G, m)), rails = []; for (const t of set) for (const j of V.neigh4(G, t)) if (G.rl[j]) rails.push(j); return { m, set, rails, f: m.k === V.S_FSTATION, h: m.pid === 'hsr' }; }).filter(s => s.rails.length);
    const P_ = [], F_ = [];
    railSt.forEach((s, k) => (s.f ? F_ : P_).push(k));
    const yr = V.dateOf(G).year, main = c.railOut && G.railEntry;
    const add = (stops, kind, n) => { for (let q = 0; q < n && stops.length; q++) { const t = { stops, idx: q, at: main ? -1 : stops[q % stops.length], kind, out: main, wait: 2 + trains.length * 7, pts: null }; if (!main) t.idx = q + 1; if (nextLeg(t)) trains.push(t); } };
    if (main) {
      add(P_, 'p', Math.min(2, P_.length)); const np = trains.length;
      add(F_, 'f', Math.min(3, Math.ceil(F_.length / 2)));
      // Ana hatta bağlı olmayan istasyonlar için şehir içi tren
      if (!np && P_.length > 1) { const t = { stops: P_, idx: 1, at: P_[0], kind: 'p', out: false, wait: 3, pts: null }; if (nextLeg(t)) trains.push(t); }
    } else {
      if (P_.length > 1) add(P_, 'p', 1);
      if (F_.length > 1 || (F_.length && P_.length)) add(F_.concat(P_.slice(0, 1)), 'f', 1);
    }
    for (const t of trains) { t.era = eraOf(t, yr); if (t.kind === 'p' && railSt[t.dest] && railSt[t.dest].h) t.kind = 'h'; }
    if (!trains.length) { P.train.count = 0; flush(P.train); }
  }
  const eraOf = (t, yr) => t.kind === 'h' && yr >= 2000 ? 3 : yr < 1950 ? 0 : yr < 1990 ? 1 : 2;
  function at(t, s) { const k = Math.max(0, Math.min(t.len - 1e-6, s)), i = Math.floor(k), f = k - i, a = t.pts[i], b = t.pts[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[0] - a[0], b[1] - a[1]), a[2] + (b[2] - a[2]) * f]; }
  const LOCO = ['#2b2b2b', '#b8452e', '#2f5d8a', '#f2f4f6'], PCAR = ['#2f6b45', '#3e6b4a', '#c9c2b4', '#f2f4f6'], FCAR = ['#6b4a32', '#5a5a5a', '#8a3a2a', '#3e5b7a', '#6b6b3a'];
  let smokeT = 0;
  function stepTrain(dt) {
    if (!trains.length) return;
    smokeT += dt; P.train.count = 0;
    for (const t of trains) {
      const sp = [1.6, 2.2, 2.6, 4.2][t.era];
      const cars = t.kind === 'h' ? 5 : t.kind === 'f' ? 6 : 4, gap = t.era === 3 ? 0.58 : 0.62;
      const L = Math.min(t.len, (cars - 1) * gap), run = t.len - L;   // tren [s, s+L] aralığını kaplar
      if (t.wait > 0) t.wait -= dt;
      else {
        t.s += dt * sp * t.dir;
        if (t.dir > 0 && t.s >= run) {                                                       // istasyonda bekler
          t.s = run; t.wait = 5;
          if (t.out) t.dir = -1;                                                               // ana hat treni geldiği yoldan haritadan çıkar
          else { t.at = t.dest; if (!nextLeg(t)) t.dir = -1; }                                 // şehir içi: sıradaki istasyona
        } else if (t.dir < 0 && t.s <= 0) {
          t.s = 0; t.wait = t.out ? 12 : 6;
          if (t.out) { t.at = -1; if (!nextLeg(t)) t.dir = 1; } else t.dir = 1;              // haritanın dışında: sonraki sefer başka istasyona
        }
      }
      const head = t.dir > 0 ? t.s + L : t.s;
      for (let k = 0; k < cars; k++) {
        const [x, z, rot, yb] = at(t, head - k * gap * t.dir);
        if (k === 0) {
          put(P.train, x, yb, z, 0.3, t.era === 0 ? 0.26 : 0.3, 0.52, rot, LOCO[t.era]);
          if (t.era === 3) put(P.train, x + Math.sin(rot) * 0.2 * t.dir, yb + 0.02, z + Math.cos(rot) * 0.2 * t.dir, 0.31, 0.12, 0.2, rot, '#c0392b');
          if (t.era === 0) {
            const fx = x + Math.sin(rot) * 0.15 * t.dir, fz = z + Math.cos(rot) * 0.15 * t.dir;
            put(P.train, fx, yb + 0.26, fz, 0.07, 0.14, 0.07, rot, '#1e1e1e');
            if (t.wait <= 0) for (let q = 0; q < 3; q++) { const u = ((smokeT * 0.9 + q / 3) % 1); put(P.train, fx - Math.sin(rot) * u * 0.5 * t.dir, yb + 0.44 + u * 0.5, fz - Math.cos(rot) * u * 0.5 * t.dir, 0.08 + u * 0.16, 0.08 + u * 0.12, 0.08 + u * 0.16, 0, u < 0.5 ? '#d8d6d0' : '#eceae4'); }
          }
        } else if (t.kind === 'f') {
          const col = FCAR[(k + (t.pts.length % 3)) % FCAR.length], open = k % 2 === 1;
          put(P.train, x, yb, z, 0.27, open ? 0.14 : 0.24, 0.52, rot, open ? '#4a3a2e' : col);
          if (open) put(P.train, x, yb + 0.14, z, 0.22, 0.08, 0.44, rot, ['#2a2a2a', '#9a8f7c', '#8a5a3a'][k % 3]);     // kömür, taş, kereste
        } else {
          put(P.train, x, yb, z, 0.29, t.era === 3 ? 0.3 : 0.3, 0.56, rot, PCAR[t.era]);
          put(P.train, x, yb + 0.14, z, 0.3, 0.08, 0.5, rot, t.era >= 2 ? '#1f2d3a' : '#f2d27a');             // pencere şeridi
          put(P.train, x, yb + 0.3, z, 0.24, 0.03, 0.54, rot, t.era >= 2 ? '#8d959c' : '#3a3532');           // çatı
        }
      }
    }
    flush(P.train);
  }

  /* Nehir limanı varken nehirde yelkenli mavnalar gider gelir */
  let boats = [], river = null;
  function syncBoats() {
    const c = V.cache(G);
    if (!c.cnt.port) { boats = []; P.boat.count = 0; flush(P.boat); return; }
    river = [];
    for (let y = 0; y < N; y++) { let s = 0, k = 0; for (let x = 0; x < N; x++) if (G.t[y * N + x] === V.T_WATER) { s += x; k++; } river.push(k ? s / k : null); }
    if (river.some(v => v == null)) { boats = []; return; }
    if (!boats.length) boats = [{ s: 5, dir: 1, col: '#7a4a2a' }, { s: N - 12, dir: -1, col: '#6b5040' }, { s: N / 2, dir: 1, col: '#80583a' }];
  }
  function stepBoats(dt) {
    if (!boats.length || !river) return;
    P.boat.count = 0;
    for (const b of boats) {
      b.s += dt * 0.5 * b.dir;
      if (b.s > N + 3) b.s = -3; if (b.s < -3) b.s = N + 3;
      const y = Math.max(0, Math.min(N - 1.001, b.s)), i = Math.floor(y), f = y - i;
      const a = river[i], c = river[Math.min(N - 1, i + 1)], x = a + (c - a) * f + 0.5 + 0.28 * b.dir;
      const rot = Math.atan2((c - a), 1) * b.dir + (b.dir < 0 ? Math.PI : 0);
      const wx = x - N / 2, wz = b.s - N / 2 + 0.5;
      put(P.boat, wx, -0.13, wz, 0.22, 0.1, 0.6, rot, b.col);
      put(P.boat, wx, -0.03, wz, 0.02, 0.5, 0.02, rot, '#5b4636');
      put(P.boat, wx + Math.cos(rot) * 0.02, 0.05, wz - Math.sin(rot) * 0.02, 0.015, 0.36, 0.3, rot, '#f1ece0');
    }
    flush(P.boat);
  }

  function syncAll() { N = G.N; lastTv = G.tv; buildTerrain(); buildRoads(); buildTrees(); buildGov(); buildBuildings(); buildFlats(); buildOverlay(); syncAgents(); syncTrain(); syncBoats(); buildOwn(); }
  let lastTv = -1;
  function syncDay() {      // her oyun günü: binalar ve tarlalar
    if (G.tv !== lastTv) { lastTv = G.tv; buildTerrain(); buildTrees(); buildRoads(); syncTrain(); }
    buildBuildings();
    const m = V.dateOf(G).month;
    buildFlats(); if (m !== lastMonth) { lastMonth = m; syncAgents(); const yr = V.dateOf(G).year; for (const t of trains) t.era = eraOf(t, yr); }
    if (overlay) buildOverlay();
  }
  function syncBuild() {    // oyuncu bir şey inşa ettiğinde
    if (coastOf() !== coastSig) { lastTv = G.tv; buildTerrain(); }
    buildRoads(); buildTrees(); buildBuildings(); buildFlats(); buildOverlay(); syncAgents(); syncTrain(); syncBoats(); buildOwn();
    buildGov();
  }
  let slowT = 0, slowN = 0, clock = 0, tod = 0.3, dayCycle = true, todFix = null;
  /* Gün: 5 dakikada bir tur. Işık sabah ve akşam altın rengi, gece mavi; gece pencereler ve lambalar yanar.
     Mevsim oyunun ayına göre: sonbaharda yapraklar sararır, kışın kar tutar. */
  const cDay = C('#ffe6bd'), cLow = C('#ffb066'), cMoon = C('#8fb0e6'), fDay = C('#b9cdb4'), fLow = C('#d8b492'), fNight = C('#33475f'), hDay = C('#cfe4ff'), hNight = C('#86a5d6'), gDay = C('#8f7d58'), gNight = C('#434d63');
  function sky3(dt) {
    if (dayCycle && todFix == null) tod = (tod + dt / 300) % 1;
    const t = todFix != null ? todFix : dayCycle ? tod : 0.3, h = Math.sin((t < 0.68 ? t / 0.68 : 0) * Math.PI);      // 0-0.68 gündüz, kalanı gece
    const day = Math.min(1, h * 3.2), night = 1 - day, low = Math.max(0, 1 - h * 1.7) * day;
    LK.uTime.value = clock; LK.uNight.value = night;
    const d = V.dateOf(G), mo = d.month + d.day / 30; let sn = mo < 2 ? 1 - Math.max(0, mo - 1.2) / 0.8 : mo > 11.2 ? (mo - 11.2) / 0.8 : 0; if (G.day < 120) sn = 0;      // yeni şehir baharla açılır
    LK.uSnow.value += ((sn * 0.85) - LK.uSnow.value) * Math.min(1, dt * 0.8); LK.uAutumn.value += ((mo > 8.6 && mo < 11.8 ? 1 : 0) - LK.uAutumn.value) * Math.min(1, dt * 0.5);
    sun.color.copy(cDay).lerp(cLow, low).lerp(cMoon, night); sun.intensity = 3.4 * day * (1 - low * 0.25) + 1.7 * night;
    sun.intensity *= 1 - LK.uSnow.value * 0.28;
    hemi.color.copy(hDay).lerp(hNight, night); hemi.groundColor.copy(gDay).lerp(gNight, night); hemi.intensity = 1.5 + night * 0.7;
    scene.fog.color.copy(fDay).lerp(fLow, low * 0.7).lerp(fNight, night); scene.background.copy(scene.fog.color);
  }
  /* Bacalar: çalışan tesislerin üstünden yükselen duman (kameraya yakın olanlar) */
  let stacks = [];
  function findStacks() {
    stacks = []; const add = (x, y, h, k) => stacks.push({ x: x - N / 2, z: y - N / 2, h, k }), c = V.cache(G);
    for (let i = 0; i < N * N; i++) {
      const sv = G.sv[i], x = i % N, y = (i / N) | 0; if (!sv) { if (G.z[i] === V.Z_RES && G.lv[i] >= 2 && G.lv[i] <= 3 && G.pg[i] >= 1 && V.hash2(x, y, 61) < 0.12) add(x + 0.6, y + 0.45, 1.05, 0.45); continue; }
      if (sv === V.S_DOKUM && c.served[i]) { const a = facing(i), q = Math.cos(a), w = Math.sin(a); add(x + 0.5 + 0.1 * q - 0.38 * w, y + 0.5 - 0.1 * w - 0.38 * q, 1.22, 1); } else if (sv === V.S_COAL && c.served[i]) add(x + 0.6, y + 0.4, 0.6, 0.8);
    }
    for (const m of G.multi || []) if (m.k === V.S_FACTORY || m.k === V.S_POWER || m.k === V.S_CEMENT) { const z = m.k === V.S_POWER ? -0.68 : -0.62; for (const x of [-0.5, 0.3]) add(m.x + 1 + (m.r ? z : x), m.y + 1 + (m.r ? -x : z), 1.72, 1.5); } else if (m.k === V.S_NUCLEAR) add(m.x + 0.55, m.y + 0.6, 1.5, 3);
  }
  function stepSmoke() {
    const p = P.smoke; p.count = 0; if (cam.dist > 46) { flush(p); return; }
    const R2 = (cam.dist * 0.9 + 6) ** 2; let n = 0;
    for (const s of stacks) {
      if ((s.x - cam.tx) ** 2 + (s.z - cam.tz) ** 2 > R2 || n >= 90) continue; n++;
      for (let q = 0; q < 4; q++) { const u = (clock * 0.16 + q / 4 + s.x * 0.37) % 1, w = (0.1 + u * 0.3) * (0.6 + s.k * 0.4), f = Math.sin(Math.min(1, u * 5) * 1.57) * (1 - u); put(p, s.x + u * u * 0.7 + Math.sin(u * 7 + s.z) * 0.04, s.h + u * 1.2 * (0.6 + s.k * 0.3), s.z + u * 0.25, w * (0.3 + f), w * (0.3 + f) * 0.8, w * (0.3 + f), u * 4, s.k > 2 ? '#ffffff' : s.k >= 1 ? '#a29c94' : '#d9d5cc'); }
    }
    flush(p);
  }
  function frame(dt, running) {
    clock += dt;
    stepAgents(dt * Math.sqrt(running || 0));
    if (running) { stepTrain(dt * running); stepBoats(dt * running); }
    if (govGroup) govGroup.traverse(o => { if (o.userData.flag) o.rotation.y = Math.sin(clock * 2.2) * 0.25; });
    // Zayıf telefon: kareler yavaşsa çözünürlük kademeli düşer (kendiliğinden, bir daha yükselmez)
    if (document.visibilityState === 'visible') { slowT += dt; if (++slowN >= 90) { const pr = renderer.getPixelRatio(); if (slowT / slowN > 0.036 && pr > 1) { renderer.setPixelRatio(Math.max(1, pr - 0.25)); resize(); } slowT = slowN = 0; } }
    sky3(dt); stepSmoke(dt); repack();
    renderer.render(scene, camera);
  }
  function setGame(g) { G = g; N = G.N; agents = []; folk = []; syncAll(); cam.tx = 0; cam.tz = 0; placeCamera(); stepAgents(0); }

  resize(); syncAll(); placeCamera();
  return { setGame, syncAll, syncDay, syncBuild, frame, resize, tileAt, screenOf, pan, zoomAt, rotate, focus, setPreview, setOverlay, select, cam, renderer,
    get overlay() { return overlay; }, setCycle: (v) => { dayCycle = v; }, setTime: (t) => { todFix = t; }, settle: () => { sky3(9); }, scene, camera, sunrise: () => { todFix = null; tod = 0.14; }, agents: () => agents, traffic: () => ({ cars: agents.length, folk: folk.length, near: near.length, at: (i) => agents.filter(g => g.i === i).length, carD, footD }), get trainCount() { return trains.length; }, tickTrains: stepTrain, trainInfo: () => trains.map(t => ({ s: +t.s.toFixed(1), len: t.len, dir: t.dir, wait: +t.wait.toFixed(1), kind: t.kind, dest: t.dest, at: t.at })), placeCamera };
}

/* Üçgen prizma çatı: x -0.5..0.5, y 0..1 (sırt), z -0.5..0.5 */
function prismGeometry() {
  const a = [-0.5, 0, -0.5], b = [0.5, 0, -0.5], c = [0, 1, -0.5], d = [-0.5, 0, 0.5], e = [0.5, 0, 0.5], f = [0, 1, 0.5];
  const tri = [a, c, b, d, e, f, a, d, f, a, f, c, b, c, f, b, f, e, a, b, e, a, e, d];
  // Sırt z ekseni boyunca değil x boyunca uzasın diye döndür: çatı cepheye paralel
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3));
  g.rotateY(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

function makeFieldTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
  for (let k = 0; k < 64; k += 8) { x.fillStyle = 'rgba(60,40,20,0.28)'; x.fillRect(0, k, 64, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/* ---------- görünüm: gölgelendirici ekleri ---------- */
function lookUniforms() { return { uTime: { value: 0 }, uNight: { value: 0 }, uSnow: { value: 0 }, uAutumn: { value: 0 } }; }
const NOISE = `
uniform float uTime, uNight, uSnow, uAutumn; varying vec3 vWP; varying vec3 vLN; varying vec3 vLP;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float cloudAt(vec2 p){ float n = vn(p * .055 + uTime * vec2(.012, .007)) * .65 + vn(p * .13 - uTime * vec2(.01, .004)) * .35; return mix(1., .74, smoothstep(.52, .74, n)); }
`;
/* Lambert malzemeye doku, köşe koyulaşması, cam, kar, sonbahar ve bulut gölgesi ekler. Ek çizim maliyeti yok denecek kadar azdır. */
function dress(mat, U, kind) {
  mat.customProgramCacheKey = () => 'vali-' + kind + (mat.flatShading ? 'f' : 's') + (mat.map ? 'm' : '');
  const mod = kind === 'model' || kind === 'mover';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vLN; varying vec3 vLP; uniform float uTime;' + (mod ? '\nattribute vec2 aM; attribute vec3 tint2; varying vec2 vM; flat varying float vR;' : ''))
      .replace('#include <color_vertex>', !mod ? '#include <color_vertex>' : `#include <color_vertex>
        vM = aM; vR = fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.17); ${kind === 'model' ? 'bool t1_ = aM.x < .5 || (aM.x > 4.5 && aM.x < 6.5); bool t2_ = (aM.x > 1.5 && aM.x < 2.5) || (aM.x > 6.5 && aM.x < 7.5);' : 'bool t1_ = aM.x < .5 || (aM.x > 11.5 && aM.x < 13.5); bool t2_ = (aM.x > 6.5 && aM.x < 7.5) || (aM.x > 9.5 && aM.x < 11.5);'}
        vColor.rgb = color * (t1_ ? instanceColor.rgb : t2_ ? tint2 : vec3(1.));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLP = position; vec4 wp_ = vec4(position, 1.);
        ${kind === 'mover' ? 'if (aM.x > 9.5 && aM.x < 13.5) { float ph_ = sin((instanceMatrix[3].x + instanceMatrix[3].z) * 62.); float hip_ = aM.x < 11.5 ? .066 : .114; float sg_ = (aM.x < 10.5 || (aM.x > 11.5 && aM.x < 12.5)) ? 1. : -1.; transformed.z += sg_ * ph_ * (hip_ - position.y) * .75; }' : ''}
        #ifdef USE_INSTANCING
          vec3 sc_ = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vLP = position * sc_; vLN = normalize(mat3(instanceMatrix) * (normal / sc_)); wp_ = instanceMatrix * wp_;
          ${kind === 'leaf' || kind === 'fir' ? 'float sw_ = sin(uTime * 1.3 + wp_.x * 1.7 + wp_.z * 1.1) * .018 * position.y; transformed.x += sw_ / sc_.x; transformed.z += sw_ * .6 / sc_.z;' : ''}
        #else
          vLN = normal;
        #endif
        vWP = wp_.xyz;`);
    const F = {
      build: `
        float wall = 1. - step(.5, abs(vLN.y)); vec2 wuv = vec2(abs(vLN.x) > abs(vLN.z) ? vWP.z : vWP.x, vWP.y);
        float dist_ = length(vViewPosition), near_ = 1. - smoothstep(14., 34., dist_);
        float gr_ = diffuseColor.b / max(diffuseColor.r, .004); float glass = wall * step(2.15, gr_) * step(gr_, 6.);
        diffuseColor.rgb *= 1. + (vn(wuv * vec2(9., 14.)) - .5) * .16 * wall * near_ * (1. - glass);
        diffuseColor.rgb *= 1. - .1 * wall * near_ * (1. - glass) * step(.82, fract(vWP.y * 15.));
        if (glass > .5) {
          vec2 c_ = vec2(wuv.x * 7.2, wuv.y * 3.03), id = floor(c_), f_ = fract(c_); float rr = h21(id + 7.);
          float frame_ = smoothstep(.1, .16, f_.x) * smoothstep(.98, .9, f_.x);
          vec3 v_ = normalize(vViewPosition); float fr = pow(1. - abs(dot(v_, normalize(normal))), 2.);
          diffuseColor.rgb = mix(vec3(.62, .58, .5), diffuseColor.rgb * (.55 + rr * .55) + vec3(.34, .46, .56) * (fr * .7 + .12 * vn(wuv * 3.)), mix(1., frame_, near_));
          float on_ = step(.46, h21(id + floor(uTime * .02 + rr * 9.) * .01)) * uNight;
          glow_ += mix(vec3(1., .68, .3), vec3(1., .86, .62), rr) * on_ * mix(.6, frame_, near_) * 1.1; diffuseColor.rgb *= 1. - on_ * .6;
        }
        glow_ += vec3(1., .66, .28) * step(.8, diffuseColor.r) * step(diffuseColor.b, .3) * step(.55, diffuseColor.g) * uNight * wall;
        diffuseColor.rgb *= mix(.58, 1., smoothstep(-.02, .42, vWP.y + (1. - wall) * .5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .93, .97), smoothstep(.6, .9, vLN.y) * uSnow * .95);`,
      model: `
        float m_ = floor(vM.x + .5), wall = 1. - step(.5, abs(vLN.y)); vec2 wuv = vec2(abs(vLN.x) > abs(vLN.z) ? vWP.z : vWP.x, vWP.y);
        float dist_ = length(vViewPosition), near_ = 1. - smoothstep(14., 34., dist_); vec3 v_ = normalize(vViewPosition); float fr = pow(1. - abs(dot(v_, normalize(normal))), 2.);
        float dusk = smoothstep(.15, .7, uNight);
        if (m_ == 5. || m_ == 6.) {
          vec2 c_ = vec2(vM.y, vLP.y * 3.03), id = floor(c_), f_ = fract(c_); float cw = m_ - 5., rr = h21(id + vR * 51.), sharp = 1. - smoothstep(30., 62., dist_);
          float mx = mix(smoothstep(.17, .2, f_.x) * smoothstep(.83, .8, f_.x), smoothstep(.03, .06, f_.x) * smoothstep(.97, .94, f_.x), cw), my = mix(smoothstep(.24, .28, f_.y) * smoothstep(.84, .8, f_.y), smoothstep(.1, .14, f_.y), cw);
          float w_ = mix(mix(.36, .8, cw), mx * my, sharp); vec3 gl = mix(vec3(.05, .1, .15), vec3(.1, .2, .27), rr) + vec3(.3, .42, .52) * (fr * .8 + .16 * vn(wuv * 2.)); vec3 wl = diffuseColor.rgb * (1. - .12 * step(.93, f_.y) * sharp);
          diffuseColor.rgb = mix(wl, gl * mix(1., 1.35, cw), w_); float on_ = step(.45, h21(id + vR * 17. + floor(uTime * .02 + rr * 9.) * .01)) * dusk; glow_ += mix(vec3(.95, .5, .16), vec3(.9, .64, .34), rr) * on_ * w_; 
        } else if (m_ == 1.) {
          float wi_ = floor(vM.y + .5), rr = h21(vec2(wi_ * 3.7, vR * 91.)); diffuseColor.rgb = mix(vec3(.05, .09, .13), vec3(.11, .19, .25), rr) + vec3(.34, .46, .56) * (fr * .8 + .12 * vn(wuv * 3.));
          float on_ = step(.42, h21(vec2(wi_ * 1.9 + floor(uTime * .02 + rr * 9.), vR * 13.))) * dusk; glow_ += mix(vec3(.95, .5, .16), vec3(.9, .64, .34), rr) * on_; diffuseColor.rgb *= 1. - on_ * .6;
        } else if (m_ == 4.) {
          float goods = vn(wuv * vec2(26., 18.) + vR * 40.); diffuseColor.rgb = mix(vec3(.1, .15, .18), mix(vec3(.5, .28, .16), vec3(.2, .36, .4), h21(floor(wuv * 14.))), goods * .55) + vec3(.3, .4, .48) * fr; glow_ += vec3(.9, .6, .28) * dusk * (.55 + .5 * goods);
        } else if (m_ == 2. || m_ == 8.) {
          float slope = step(.2, vLN.y) * step(vLN.y, .985), along = abs(vLN.x) > abs(vLN.z) ? vWP.z : vWP.x, row = vWP.y * 26., t1 = fract(row), t2 = fract(along * 17. + floor(row) * .5);
          diffuseColor.rgb *= mix(1., (.74 + .3 * t1) * (.9 + .14 * smoothstep(0., .3, t2) * smoothstep(1., .7, t2)) + (h21(vec2(floor(along * 17. + floor(row) * .5), floor(row))) - .5) * .22, slope * near_);
        } else if (m_ == 9.) { diffuseColor.rgb *= .75 + .6 * vn(vWP.xz * 14. + vWP.y * 11.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .32, .08), uAutumn * .5); }
        else if (m_ == 20.) glow_ += diffuseColor.rgb * uNight * 1.2;
        else { diffuseColor.rgb *= 1. + (vn(wuv * vec2(9., 14.)) - .5) * .16 * wall * near_; if (m_ == 0.) diffuseColor.rgb *= 1. - .08 * wall * near_ * step(.84, fract(vWP.y * 22.)); }
        diffuseColor.rgb *= mix(.62, 1., smoothstep(-.02, .36, vWP.y + (1. - wall) * .5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .93, .97), smoothstep(.35, .7, vLN.y) * uSnow * (.75 + .25 * vn(vWP.xz * 3.)));`,
      mover: `
        float m_ = floor(vM.x + .5); if (m_ == 1.) { float fr = pow(1. - abs(dot(normalize(vViewPosition), normalize(normal))), 2.); diffuseColor.rgb += vec3(.25, .33, .4) * (fr + .12); }
        if (m_ == 20.) glow_ += vec3(1.5, 1.25, .8) * uNight; if (m_ == 21.) glow_ += vec3(1.3, .08, .04) * uNight;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .93, .97), step(.8, vLN.y) * uSnow * .35);`,
      roof: `
        float dist_ = length(vViewPosition), near_ = 1. - smoothstep(12., 30., dist_); float slope = step(.2, vLN.y) * step(vLN.y, .98);
        float along = abs(vLN.x) > abs(vLN.z) ? vWP.z : vWP.x; float row = vWP.y * 26.; float t1 = fract(row), t2 = fract(along * 17. + floor(row) * .5);
        diffuseColor.rgb *= mix(1., (.74 + .3 * t1) * (.9 + .14 * smoothstep(0., .3, t2) * smoothstep(1., .7, t2)) + (h21(vec2(floor(along * 17. + floor(row) * .5), floor(row))) - .5) * .22, slope * near_);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92, .95, .99), smoothstep(.3, .6, vLN.y) * uSnow * (.72 + .28 * vn(vWP.xz * 3.)));`,
      leaf: `
        float aut = uAutumn * step(.25, h21(floor(vWP.xz * .9))); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.62, .27, .05), vec3(.72, .48, .08), h21(floor(vWP.xz * 1.3))), aut * .85);
        diffuseColor.rgb *= .5 + .75 * smoothstep(-.3, 1., vLP.y * 1.9) + (vn(vWP.xz * 14. + vWP.y * 9.) - .5) * .34;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .94, .98), smoothstep(.35, .9, vLN.y) * uSnow * .85);`,
      fir: `
        diffuseColor.rgb *= vec3(.82, .95, .9) * (.5 + .8 * smoothstep(0., 1.1, vLP.y)) + (vn(vWP.xz * 16. + vWP.y * 11.) - .5) * .25;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .94, .98), smoothstep(.25, .7, vLN.y) * uSnow * .85);`,
      ground: `
        float dist_ = length(vViewPosition), near_ = 1. - smoothstep(16., 44., dist_); float flat_ = smoothstep(.75, .97, vLN.y); float green = step(diffuseColor.r, diffuseColor.g * .98);
        float n1 = vn(vWP.xz * 1.3), n2 = vn(vWP.xz * 5.5), n3 = vn(vWP.xz * 26.), n4 = vn(vWP.xz * vec2(60., 38.));
        diffuseColor.rgb *= 1. + (n1 - .5) * .2 + (n2 - .5) * .16 + ((n3 - .5) * .26 + (n4 - .5) * .22) * near_;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.32, 1.12, .7), green * smoothstep(.55, .85, vn(vWP.xz * .35 + 9.)) * .55);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .95, .7), green * near_ * step(.965, h21(floor(vWP.xz * 17.))) * step(.6, vn(vWP.xz * .8 + 3.)) * .5 * (1. - uAutumn));
        diffuseColor.rgb *= 1. - (1. - flat_) * (.16 * step(.5, fract(vWP.y * 5. + n2 * .7)) + .1 * n3);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.25, .98, .62), uAutumn * green * .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .96), smoothstep(.5, .85, vLN.y) * uSnow * smoothstep(.12, .42, n1 * .6 + n2 * .4 + uSnow * .3) * step(-.1, vWP.y));`,
      road: `
        float near_ = 1. - smoothstep(12., 32., length(vViewPosition)); float n2 = vn(vWP.xz * 4.), n3 = vn(vWP.xz * 34.);
        diffuseColor.rgb *= .96 + (n2 - .5) * .18 + (n3 - .5) * .24 * near_;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .84, .9), uSnow * .45 * smoothstep(.35, .7, n2));`,
      field: `diffuseColor.rgb *= .93 + (vn(vWP.xz * 7.) - .5) * .3; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .96), uSnow * .75);`,
      plain: `diffuseColor.rgb *= .8 + .2 * smoothstep(0., .2, vWP.y);`,
      lamp: `glow_ += vec3(1.6, 1.05, .45) * uNight;`,
    }[kind] || '';
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (mod ? 'varying vec2 vM; flat varying float vR;\n' : '') + NOISE)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nvec3 glow_ = vec3(0.); {' + F + '\n diffuseColor.rgb *= mix(cloudAt(vWP.xz), 1., uNight); } totalEmissiveRadiance += glow_;');
  };
  return mat;
}
/* Su: dalga normalleri, kıyıda sığ renk ve köpük, göğün yansıması */
function waterMaterial(U) {
  const m = new THREE.MeshPhongMaterial({ color: '#2f7fa6', transparent: true, opacity: 0.94, shininess: 140, specular: '#fff2d8' });
  m.customProgramCacheKey = () => 'vali-water';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float shore; varying float vS; varying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = shore; vWP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS;\n' + NOISE.replace('varying vec3 vLN; varying vec3 vLP;', ''))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float t_ = uTime; vec2 q_ = vWP.xz; float far_ = 1. - smoothstep(20., 70., length(vViewPosition));
        #define WH(p) (vn((p) * 2.1 + vec2(t_ * .35, t_ * .2)) + .55 * vn((p) * 5.3 - vec2(t_ * .5, -t_ * .3)))
        float e_ = .08, w0 = WH(q_), w1 = WH(q_ + vec2(e_, 0.)), w2 = WH(q_ + vec2(0., e_));
        vec3 wn = normalize(vec3((w0 - w1) * (.5 + far_), 1., (w0 - w2) * (.5 + far_))); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float w_ = vn(vWP.xz * 3. + uTime * .3); float s_ = clamp(vS + (w_ - .5) * .22, 0., 1.);
        diffuseColor.rgb = mix(diffuseColor.rgb * (.82 + .25 * vn(vWP.xz * .4)), vec3(.2, .56, .56), smoothstep(.12, .85, s_));
        float foam = smoothstep(.86, .97, s_ + sin(uTime * .9 + vWP.x * .7 + vWP.z * .5) * .035); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .97, .96), foam * .8);
        vec3 vd = normalize(vViewPosition); float fr = pow(1. - clamp(dot(vd, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)), 0., 1.), 3.);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.66, .82, .92), vec3(.1, .16, .28), uNight), fr * .75); diffuseColor.a = mix(.95, .72, smoothstep(.45, .95, s_));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .88, .94), uSnow * .35 * smoothstep(.4, .9, s_)); diffuseColor.rgb *= mix(cloudAt(vWP.xz), 1., uNight);`);
  };
  return m;
}
function smokePool(world, g) {
  const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.34, depthWrite: false }), 400);
  m.count = 0; m.over = 0; m.frustumCulled = false; m.renderOrder = 6; world.add(m); return m;
}
/* Yapraklı ağaç: pürüzlü yuvarlak taç; çam: üç katlı koni */
function leafyGeometry() {
  const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.24 * Math.abs(Math.sin(x * 9.1 + y * 5.3) * Math.cos(z * 8.3 + y * 3.1)); p.setXYZ(i, x * k, y * k * 0.95, z * k); }
  g.translate(0, 0.46, 0); const n = []; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i) - 0.35, p.getZ(i)).normalize(); n.push(v.x, v.y, v.z); }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g;
}
function firGeometry() {
  const parts = [[0.5, 0.46, 0], [0.38, 0.42, 0.26], [0.25, 0.42, 0.58]].map(([r, h, y]) => new THREE.ConeGeometry(r, h, 8, 1, true).translate(0, y + h / 2, 0).toNonIndexed());
  const pos = [], nor = []; for (const g of parts) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
