// Cảnh 3D: địa hình, công trình, quân. Chỉ đọc trạng thái trận đấu, không đụng tới luật chơi.
// Trục: x của luật chơi là x, y của luật chơi là z, trục y của three.js là chiều cao. Bán kính ô = 1.
(function () {
  const G = globalThis.HG, T3 = globalThis.THREE;
  const PITCH = (47 * Math.PI) / 180, FOV = (26 * Math.PI) / 180, SP = Math.sin(PITCH), CP = Math.cos(PITCH);
  const WATER = -0.2, MAXU = 128, BIG = 1.3; // BIG: phóng to quân cho dễ nhìn
  const HT = { sea: WATER, grass: 0, forest: 0, swamp: -0.07, hills: 0.14, mountain: 0.1, volcano: 0.1 };
  const TOP = { grass: '#93b858', forest: '#6d9b4c', hills: '#c6a772', swamp: '#6f7f60', mountain: '#8d9578', volcano: '#6a5752' };
  const tileH = (t) => (t.river ? 0 : HT[t.type]);

  // ---- Màu và hình khối ----
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
  const rgb = (hex) => [1, 3, 5].map((k) => lin[parseInt(hex.slice(k, k + 2), 16)]);
  function bytes(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return u; }
  const raw = new Map(), geos = new Map();

  // Lấy một model trong js/models.js. s: tỉ lệ, sy: tỉ lệ chiều cao, team: màu phe, tint: nhân màu.
  function model(name, s, o = {}) {
    const key = [name, s, o.sy, o.team, o.tint, o.leaf, o.turf, o.snow, o.warm].join();
    if (geos.has(key)) return geos.get(key);
    let m = raw.get(name);
    if (!m) {
      const d = G.MODELS[name];
      m = { s: d.s, n: d.n, ref: d.ref, p: new Int16Array(bytes(d.p).buffer), q: new Int8Array(bytes(d.q).buffer), c: bytes(d.c), i: new Uint16Array(bytes(d.i).buffer), m: d.m && bytes(d.m) };
      raw.set(name, m);
    }
    const P = new Float32Array(m.n * 3), N = new Float32Array(m.n * 3), C = new Float32Array(m.n * 3);
    const kx = (m.s / 32767) * s, ky = (m.s / 32767) * (o.sy || s), ry = s / (o.sy || s), team = o.team && rgb(o.team), tint = o.tint ? rgb(o.tint) : o.warm ? [2.1, 1.82, 1.42] : [1, 1, 1], leaf = o.leaf && rgb(o.leaf), turf = o.turf && rgb(o.turf);
    let top = 0; if (o.snow) for (let i = 0; i < m.n; i++) top = Math.max(top, m.p[i * 3 + 1]);
    for (let i = 0; i < m.n; i++) {
      const a = i * 3, on = team && m.m && m.m[i];
      P[a] = m.p[a] * kx; P[a + 1] = m.p[a + 1] * ky; P[a + 2] = m.p[a + 2] * kx;
      const nx = m.q[a], ny = m.q[a + 1] * ry, nz = m.q[a + 2], l = Math.hypot(nx, ny, nz) || 1;
      N[a] = nx / l; N[a + 1] = ny / l; N[a + 2] = nz / l;
      const k = on ? Math.min(1.25, Math.max(m.c[a], m.c[a + 1], m.c[a + 2]) / 255 / m.ref) : 1;
      const [cr, cg, cb] = [m.c[a], m.c[a + 1], m.c[a + 2]];
      if (leaf && cg > cr * 1.3) { const v = Math.min(1.5, (cg / 118) ** 1.6); for (let j = 0; j < 3; j++) C[a + j] = leaf[j] * v; continue; } // Lá: đổi sang màu xanh khác, giữ sáng tối
      if (turf && cr > 140 && cg > 140 && cb < 100) { for (let j = 0; j < 3; j++) C[a + j] = turf[j]; continue; } // Cỏ trên gò
      if (o.snow && m.q[a + 1] > 90) { // Mặt trên: đỉnh phủ tuyết, bậc giữa đá sáng, bậc thấp có cỏ
        const f = m.p[a + 1] / top, c = f > 0.74 ? [0.68, 0.8, 0.97] : f > 0.42 ? [0.27, 0.25, 0.22] : [0.16, 0.26, 0.09]; for (let j = 0; j < 3; j++) C[a + j] = c[j]; continue;
      }
      for (let j = 0; j < 3; j++) C[a + j] = on ? team[j] * k * k : lin[m.c[a + j]] * tint[j];
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.BufferAttribute(P, 3)); g.setAttribute('normal', new T3.BufferAttribute(N, 3)); g.setAttribute('color', new T3.BufferAttribute(C, 3));
    g.setIndex(new T3.BufferAttribute(m.i, 1));
    geos.set(key, g);
    return g;
  }

  // Ghép nhiều khối đơn giản thành một lưới: [khối, màu, vị trí, cỡ, xoay].
  const SHAPE = {
    box: () => new T3.BoxGeometry(1, 1, 1), cyl: () => new T3.CylinderGeometry(0.5, 0.5, 1, 9), cone: () => new T3.ConeGeometry(0.5, 1, 9),
    coat: () => new T3.CylinderGeometry(0.34, 0.5, 1, 9), ball: () => new T3.IcosahedronGeometry(0.5, 1), rock: () => new T3.IcosahedronGeometry(0.5, 0),
    dome: () => new T3.SphereGeometry(0.5, 10, 4, 0, 6.2832, 0, 1.5708), bow: () => new T3.TorusGeometry(0.5, 0.05, 4, 10, 2.6), gem: () => new T3.OctahedronGeometry(0.5),
  };
  function sculpt(parts) {
    const P = [], N = [], C = [], m = new T3.Matrix4(), q = new T3.Quaternion(), e = new T3.Euler(), v = new T3.Vector3();
    for (const part of parts) {
      let g, col;
      if (part.geo) { g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone(); m.compose(new T3.Vector3(...(part.at || [0, 0, 0])), q.setFromEuler(e.set(...(part.rot || [0, 0, 0]))), new T3.Vector3(1, 1, 1)); }
      else {
        const [shape, color, at, size, rot] = part;
        g = SHAPE[shape](); if (g.index) g = g.toNonIndexed(); col = rgb(color);
        m.compose(new T3.Vector3(...at), q.setFromEuler(e.set(...(rot || [0, 0, 0]))), new T3.Vector3(...size));
      }
      g.applyMatrix4(m);
      const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
      for (let i = 0; i < p.count; i++) {
        P.push(p.getX(i), p.getY(i), p.getZ(i)); v.set(n.getX(i), n.getY(i), n.getZ(i)).normalize(); N.push(v.x, v.y, v.z);
        if (col) C.push(...col); else C.push(c.getX(i), c.getY(i), c.getZ(i));
      }
      g.dispose();
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(C, 3));
    return g;
  }

  // ---- Quân, dựng từ khối, mặt hướng +z ----
  const SKIN = '#e8b98c', IRON = '#c3cad2', WOOD = '#9c6238', DARK = '#4a3a34';
  const leg = () => sculpt([['box', DARK, [0, -0.08, 0], [0.075, 0.17, 0.085]], ['box', '#2f2523', [0, -0.15, 0.02], [0.085, 0.05, 0.13]]]);
  const torso = (coat, belt) => [['coat', coat, [0, 0.27, 0], [0.3, 0.26, 0.24]], ['cyl', belt, [0, 0.2, 0], [0.275, 0.045, 0.22]], ['ball', SKIN, [0, 0.475, 0], [0.21, 0.2, 0.2]]];
  const LEGS = (y = 0.17) => [{ g: leg, at: [-0.065, y, 0], swing: 1 }, { g: leg, at: [0.065, y, 0], swing: -1 }];
  const FIG = {
    spear: (c) => [
      { g: () => sculpt([...torso(c.main, DARK), ['dome', IRON, [0, 0.505, -0.01], [0.235, 0.22, 0.235]], ['cone', c.dark, [0, 0.66, 0], [0.07, 0.12, 0.07]], ['cyl', c.dark, [-0.13, 0.29, 0.1], [0.27, 0.035, 0.27], [1.35, 0, 0.3]], ['cyl', c.light, [-0.135, 0.295, 0.12], [0.19, 0.035, 0.19], [1.35, 0, 0.3]]]) },
      ...LEGS(), { g: () => sculpt([['box', c.main, [0, -0.05, 0.02], [0.075, 0.14, 0.085]], ['cyl', WOOD, [0.02, -0.02, 0.12], [0.032, 0.86, 0.032], [0.5, 0, 0]], ['cone', IRON, [0.02, 0.41, 0.36], [0.075, 0.17, 0.045], [0.5, 0, 0]]]), at: [0.17, 0.34, 0], stab: 1 }],
    archer: (c) => [
      { g: () => sculpt([...torso(c.main, DARK), ['cone', c.dark, [0, 0.55, -0.02], [0.3, 0.27, 0.3], [-0.22, 0, 0]], ['cyl', WOOD, [0.06, 0.34, -0.15], [0.085, 0.24, 0.085], [0.2, 0, 0.35]], ['box', '#f3ead2', [0.02, 0.48, -0.17], [0.06, 0.07, 0.05], [0.2, 0, 0.35]]]) },
      ...LEGS(), { g: () => sculpt([['box', c.main, [0, 0, 0.08], [0.07, 0.075, 0.18]], ['bow', WOOD, [0, 0, 0.05], [0.56, 0.56, 0.56], [0, -1.5708, -1.3]], ['box', '#f3ead2', [0, 0, 0.09], [0.012, 0.52, 0.012]]]), at: [-0.13, 0.33, 0], draw: 1 }],
    cav: (c) => [
      { g: () => sculpt([{ geo: model(c.horse, 0.36), at: [0, 0, 0] }, ['box', c.main, [0, 0.4, -0.04], [0.23, 0.2, 0.27]], ['box', c.dark, [0, 0.51, -0.04], [0.2, 0.04, 0.2]],
        ...torso(c.main, DARK).map(([s, k, a, z]) => [s, k, [a[0], a[1] + 0.35, a[2] - 0.04], [z[0] * 0.9, z[1] * 0.9, z[2] * 0.9]]), ['dome', IRON, [0, 0.85, -0.05], [0.215, 0.2, 0.215]], ['cone', c.light, [0, 0.98, -0.07], [0.07, 0.17, 0.07], [-0.5, 0, 0]], ['box', DARK, [-0.12, 0.45, -0.02], [0.06, 0.2, 0.08]], ['box', DARK, [0.12, 0.45, -0.02], [0.06, 0.2, 0.08]]]), gallop: 1 },
      { g: () => sculpt([['cyl', WOOD, [0, 0, 0.22], [0.034, 0.95, 0.034], [1.25, 0, 0]], ['cone', IRON, [0, 0.17, 0.72], [0.07, 0.16, 0.07], [1.25, 0, 0]], ['box', c.main, [0, 0.12, 0.5], [0.015, 0.1, 0.17], [-0.32, 0, 0]]]), at: [0.16, 0.62, -0.04], stab: 1 }],
    siege: (c) => [
      { g: () => sculpt([['box', WOOD, [-0.15, 0.16, 0], [0.06, 0.07, 0.72]], ['box', WOOD, [0.15, 0.16, 0], [0.06, 0.07, 0.72]], ['box', '#7d4b2a', [0, 0.16, 0.3], [0.34, 0.06, 0.06]], ['box', '#7d4b2a', [0, 0.16, -0.28], [0.34, 0.06, 0.06]],
        ['box', WOOD, [-0.15, 0.33, 0.1], [0.05, 0.36, 0.06], [0.3, 0, 0]], ['box', WOOD, [0.15, 0.33, 0.1], [0.05, 0.36, 0.06], [0.3, 0, 0]], ['cyl', '#7d4b2a', [0, 0.47, 0.14], [0.05, 0.38, 0.05], [0, 0, 1.5708]], ['box', c.main, [0, 0.29, 0.31], [0.3, 0.2, 0.025], [-0.2, 0, 0]], ['box', c.light, [0, 0.29, 0.325], [0.1, 0.2, 0.025], [-0.2, 0, 0]]]) },
      ...[[-0.21, 0.24], [0.21, 0.24], [-0.21, -0.22], [0.21, -0.22]].map(([x, z]) => ({ g: () => sculpt([['cyl', '#6e4226', [0, 0, 0], [0.24, 0.05, 0.24], [0, 0, 1.5708]], ['box', '#c58a4c', [0, 0, 0], [0.056, 0.2, 0.035]], ['box', '#c58a4c', [0, 0, 0], [0.056, 0.035, 0.2]]]), at: [x, 0.12, z], roll: 1 })),
      { g: () => sculpt([['box', '#c58a4c', [0, 0, -0.17], [0.05, 0.045, 0.66]], ['cyl', '#7d4b2a', [0, 0.03, -0.48], [0.17, 0.05, 0.17]], ['rock', '#a9a7a4', [0, 0.1, -0.48], [0.15, 0.15, 0.15]], ['box', '#6b7177', [0, -0.03, 0.16], [0.14, 0.15, 0.12]]]), at: [0, 0.47, 0.14], fling: 1 }],
    worker: (c) => [
      { g: () => sculpt([...torso('#d9c49a', c.main), ['box', c.main, [0, 0.38, 0], [0.18, 0.05, 0.17]], ['cone', '#e4c56e', [0, 0.585, 0], [0.34, 0.15, 0.34]]].map((p) => [p[0], p[1], p[2].map((v) => v * 0.86), p[3].map((v) => v * 0.86), p[4]])) },
      ...LEGS(0.145)],
    beast: () => [{ g: () => sculpt([{ geo: model('bear', 0.36, { tint: '#8f8a92' }) }, ['rock', '#9aa3a6', [0, 0.47, -0.12], [0.2, 0.16, 0.2]], ['rock', '#7f888c', [0.05, 0.47, 0.06], [0.15, 0.14, 0.15]], ['rock', '#8b9498', [-0.04, 0.44, -0.27], [0.15, 0.13, 0.14]]]), gallop: 1 }],
  };
  // Hàng phu đang vác.
  const LOADS = {
    food: () => sculpt([['ball', '#e9c25a', [0, 0.33, -0.17], [0.24, 0.26, 0.2]], ['cone', '#f2d982', [0, 0.47, -0.17], [0.16, 0.14, 0.14]]]),
    wood: () => sculpt([-0.05, 0.05].map((x) => ['cyl', '#a86c3e', [0, 0.32 + x, -0.16 - Math.abs(x)], [0.1, 0.46, 0.1], [0, 0, 1.5708]])),
    stone: () => sculpt([['rock', '#a5abb0', [0, 0.32, -0.17], [0.26, 0.24, 0.22]], ['rock', '#8b9298', [0.06, 0.43, -0.15], [0.14, 0.13, 0.13]]]),
  };

  const BOX = T3 && SHAPE.box(), GEM = T3 && SHAPE.gem();
  const TUFT = T3 && sculpt([[-0.05, 0.1, 0.25], [0.04, 0.13, -0.05], [0.09, 0.09, -0.4]].map(([x, h, z]) => ['cone', '#7ba244', [x, h / 2, x * 0.6], [0.05, h, 0.05], [0, 0, z]]));

  // Lúa mọc thành luống quanh cối xay, chừa lối cho phu.
  const WHEAT = T3 && sculpt(Array.from({ length: 90 }, (_, i) => [((i % 10) - 4.5) * 0.15, (Math.floor(i / 10) - 4) * 0.17, i]).filter(([x, z]) => Math.abs(x) * 0.87 + Math.abs(z) * 0.5 < 0.62 && Math.abs(z) < 0.66 && Math.hypot(x + 0.3, z + 0.3) > 0.3 && Math.hypot(x - 0.25, z - 0.4) > 0.2)
    .map(([x, z, i]) => ['cone', ['#f0c14b', '#e2ab38', '#f6d06a'][i % 3], [x, 0.13, z + ((i * 7) % 3) * 0.015], [0.1, 0.2 + ((i * 5) % 4) * 0.02, 0.07], [0.12, i, 0.08]]));

  G.makeView3D = function (canvas) {
    if (!T3 || !G.MODELS) return null;
    let R;
    try { R = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
    const V = { S: SP, big: BIG }, scene = new T3.Scene(), SEA = new T3.Color('#1f6379');
    const small = Math.min(screen.width, screen.height) < 600;
    scene.background = SEA; scene.fog = new T3.Fog(SEA, 40, 90);
    const cam = new T3.PerspectiveCamera((FOV * 180) / Math.PI, 1, 0.5, 400);
    cam.rotation.x = -PITCH;
    scene.add(new T3.HemisphereLight('#dbe9ff', '#8f7a58', 1.55));
    const sun = new T3.DirectionalLight('#ffe3b4', 3.2); scene.add(sun, sun.target);
    R.shadowMap.enabled = true; R.shadowMap.type = T3.PCFShadowMap;
    sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;

    const solid = new T3.MeshLambertMaterial({ vertexColors: true });
    const flat = (color, o) => new T3.MeshBasicMaterial({ color, fog: false, ...o });
    const M = new T3.Matrix4(), M2 = new T3.Matrix4(), Q = new T3.Quaternion(), E = new T3.Euler(), P = new T3.Vector3(), Z = new T3.Vector3(), ZERO = new T3.Matrix4().makeScale(0, 0, 0), COL = new T3.Color();
    const at = (m, x, h, y, yaw = 0, s = 1, rx = 0, rz = 0) => m.compose(P.set(x, h, y), Q.setFromEuler(E.set(rx, yaw, rz, 'YXZ')), typeof s === 'number' ? Z.setScalar(s) : Z.set(...s));
    function many(geo, mat, n, o = {}) {
      const i = new T3.InstancedMesh(geo, mat, n);
      i.frustumCulled = false; i.castShadow = !!o.cast; i.receiveShadow = !!o.recv; i.renderOrder = o.order || 0; i.count = o.count ?? n;
      if (o.live) i.instanceMatrix.setUsage(T3.DynamicDrawUsage);
      return i;
    }

    // ---- Camera: z là số điểm ảnh trên một đơn vị ở giữa màn hình ----
    let W = 1, H = 1, F = 1; const C = { x: 0, y: 0, z: 40 };
    V.look = (c) => { C.x = c.x; C.y = c.y; C.z = c.z; };
    V.project = function (x, y, h = 0) {
      const d = F / C.z, py = h - d * SP, pz = y - C.y - d * CP, depth = -(py * SP) - pz * CP;
      return { x: W / 2 + (F * (x - C.x)) / depth, y: H / 2 - (F * (py * CP - pz * SP)) / depth, k: F / depth };
    };
    V.unproject = function (sx, sy, h = 0) {
      const d = F / C.z, a = (sx - W / 2) / F, b = (H / 2 - sy) / F, dy = Math.min(-0.05, -SP + b * CP), dz = -CP - b * SP, t = (d * SP - h) / -dy;
      return { x: C.x + a * t, y: C.y + d * CP + dz * t };
    };
    let ratio = 1;
    V.resize = function (w, h, dpr) { W = w; H = h; F = H / (2 * Math.tan(FOV / 2)); ratio = Math.min(dpr, slow ? 1 : 2); R.setPixelRatio(ratio); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); };

    // ---- Cảnh tĩnh, dựng lại khi đổi bản đồ ----
    let map = null, world = null, foam = [], decoOf = [], isTaken = [], owners = '', gem = null, smoke = [];
    const hexTop = (() => { // Mặt lục giác phẳng, bán kính 1
      const p = [], n = []; for (let k = 0; k < 6; k++) { const a = G.corner(k), b = G.corner(k + 1); p.push(0, 0, 0, b[0], 0, b[1], a[0], 0, a[1]); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
      const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(n, 3)); return g;
    })();
    const hexRing = (r, w) => { const p = []; for (let k = 0; k < 6; k++) { const a = G.corner(k), b = G.corner(k + 1), i = r - w; p.push(a[0] * r, 0, a[1] * r, a[0] * i, 0, a[1] * i, b[0] * r, 0, b[1] * r, b[0] * r, 0, b[1] * r, a[0] * i, 0, a[1] * i, b[0] * i, 0, b[1] * i); } const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); return g; };

    function buildGround(T, noise) {
      const p = [], n = [], c = [], tri = (a, b, d, nm, ca, cb, cd) => { p.push(...a, ...b, ...d); for (const v of nm) n.push(...v); c.push(...ca, ...cb, ...cd); };
      const up = [0, 1, 0], dirt = rgb('#96583f'), deep = rgb('#5f3a30');
      for (const t of T) {
        if (t.type === 'sea') continue;
        const h = tileH(t), r = 0.955, r2 = 0.992, b = h - 0.045, base = rgb(TOP[t.type]), v = 0.93 + 0.14 * noise(t.x * 0.9 + 7, t.y * 0.9 + 3);
        const top = base.map((x) => x * v), mid = base.map((x) => Math.min(1, x * v * 1.07)), rim = base.map((x) => x * v * 0.78);
        for (let k = 0; k < 6; k++) {
          const a = G.corner(k), d = G.corner(k + 1), o = [(a[0] + d[0]) / 1.732, 0, (a[1] + d[1]) / 1.732], s = [o[0] * 0.6, 0.8, o[2] * 0.6];
          const q = (e, rr, y) => [t.x + e[0] * rr, y, t.y + e[1] * rr];
          tri([t.x, h, t.y], q(d, r, h), q(a, r, h), [up, up, up], mid, top, top);
          tri(q(a, r, h), q(d, r, h), q(a, r2, b), [s, s, s], top, top, rim); tri(q(d, r, h), q(d, r2, b), q(a, r2, b), [s, s, s], top, rim, rim);
          tri(q(a, r2, b), q(d, r2, b), q(a, r2, -0.7), [o, o, o], dirt, dirt, deep); tri(q(d, r2, b), q(d, r2, -0.7), q(a, r2, -0.7), [o, o, o], dirt, deep, deep);
        }
      }
      const g = new T3.BufferGeometry();
      for (const [k, a] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(k, new T3.Float32BufferAttribute(a, 3));
      const m = new T3.Mesh(g, solid); m.receiveShadow = true; return m;
    }

    // Sông: dải nước uốn qua giữa các ô, rộng dần về phía biển. Trả về cả các điểm để cây cối tránh ra.
    function buildRivers(T, g, n1, n2) {
      const dots = [], out = [];
      for (const path of map.rivers) {
        const pts = path.map((i, k) => { const t = T[i], end = k === 0 || k === path.length - 1; return [t.x + (end ? 0 : (n1(i * 3.7, 2) - 0.5) * 0.7), t.y + (end ? 0 : (n2(i * 2.9, 5) - 0.5) * 0.7)]; });
        let sunk = false; const line = [], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        for (let k = 0; k < pts.length - 1; k++) {
          const a = k ? mid(pts[k - 1], pts[k]) : pts[0], b = pts[k], d = mid(pts[k], pts[k + 1]);
          for (let u = 0; u < 12; u++) { const f = u / 12, e = 1 - f; line.push([a[0] * e * e + 2 * b[0] * e * f + d[0] * f * f, a[1] * e * e + 2 * b[1] * e * f + d[1] * f * f]); }
        }
        const z = pts.length - 1; for (let u = 0; u <= 6; u++) { const a = mid(pts[z - 1], pts[z]), f = (u / 6) * 0.6; line.push([a[0] + (pts[z][0] - a[0]) * f, a[1] + (pts[z][1] - a[1]) * f]); }
        dots.push(...line);
        for (const [extra, lift, col] of [[0.09, 0.012, '#d8c78e'], [0, 0.02, '#3b9bae']]) {
          const p = []; let L = null, Rr = null; sunk = false;
          line.forEach((q, i) => {
            const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = 0.1 + 0.12 * (i / line.length) + extra;
            const nx = (-(b[1] - a[1]) / l) * w, ny = ((b[0] - a[0]) / l) * w, ti = g.pick(q[0], q[1]), wet = ti < 0 || T[ti].type === 'sea', h = (wet ? WATER : tileH(T[ti])) + lift;
            const l1 = [q[0] - nx, h, q[1] - ny], r1 = [q[0] + nx, h, q[1] + ny];
            if (L && !(wet && (extra || sunk))) p.push(...L, ...Rr, ...l1, ...Rr, ...r1, ...l1); L = l1; Rr = r1; sunk = wet; // Nước đổ xuống mép bờ rồi dừng, không trải ra biển.
          });
          const geo = new T3.BufferGeometry(); geo.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); geo.computeVertexNormals();
          const m = new T3.Mesh(geo, new T3.MeshLambertMaterial({ color: col, side: T3.DoubleSide })); m.receiveShadow = true; out.push(m);
        }
      }
      return { dots, out };
    }

    function volcano(rnd) {
      const p = [], c = [], n = 10, rings = [[0.88, 0], [0.62, 0.38], [0.4, 0.82], [0.25, 1.12], [0.17, 0.98]], cols = ['#6b5049', '#7d5a50', '#694a45', '#543c3b', '#ff9a34'].map(rgb), lava = rgb('#ff7a2a'), pt = [];
      for (let i = 0; i < rings.length; i++) { pt.push([]); for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832 + (i % 2) * 0.3, r = rings[i][0] * (i > 2 ? 1 : 0.88 + rnd() * 0.24); pt[i].push([Math.cos(a) * r, rings[i][1], Math.sin(a) * r]); } }
      const hot = new Set([1, 2, 6]);
      for (let i = 0; i < 4; i++) for (let k = 0; k < n; k++) {
        const a = pt[i][k], b = pt[i][(k + 1) % n], d = pt[i + 1][k], e = pt[i + 1][(k + 1) % n], col = i === 3 ? cols[4] : hot.has(k) && i > 0 ? lava : cols[i], w = 0.85 + rnd() * 0.3;
        p.push(...a, ...d, ...b, ...b, ...d, ...e); for (let j = 0; j < 6; j++) c.push(...col.map((x) => x * w));
      }
      for (let k = 0; k < n; k++) { p.push(0, 0.98, 0, ...pt[4][(k + 1) % n], ...pt[4][k]); for (let j = 0; j < 3; j++) c.push(...rgb('#ffc24a')); }
      const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
    }

    V.setMap = function (m) {
      if (world) { scene.remove(world); world.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) { o.geometry.dispose(); if (o.material !== solid) o.material.dispose(); } }); }
      map = m; world = new T3.Group(); scene.add(world);
      const g = m.grid, T = m.tiles, rnd = G.rng(m.artSeed ^ 0xabc), n1 = G.noise(m.artSeed ^ 11), n2 = G.noise(m.artSeed ^ 22);
      const own = (o) => { o.userData.own = true; world.add(o); return o; };
      own(buildGround(T, n2));
      const river = buildRivers(T, g, n1, n2); river.out.forEach(own);
      const dry = (x, y, r) => river.dots.every((d) => Math.hypot(d[0] - x, d[1] - y) > r);

      // Mặt biển và bọt sóng quanh bờ.
      const sea = own(new T3.Mesh(new T3.PlaneGeometry(260, 260), new T3.MeshLambertMaterial({ color: '#226f8d' }))); sea.rotation.x = -Math.PI / 2; sea.position.set(g.w / 2, WATER, g.h / 2); sea.receiveShadow = true;
      const shore = T.filter((t) => t.type !== 'sea' && t.nb.some((n) => n < 0 || T[n].type === 'sea'));
      foam = [[1.75, 0.002, '#2b829c'], [1.38, 0.004, '#3b9bae'], [1.09, 0.008, '#cdeee6']].map(([r, h, col], k) => { const i = many(hexTop, new T3.MeshLambertMaterial({ color: col }), shore.length, { live: true, recv: true }); world.add(i); return { i, r, h: WATER + h, k, shore }; });
      const waves = []; for (const t of T) if (t.type === 'sea') for (let k = 0; k < 4; k++) waves.push([t.x + (rnd() - 0.5) * 1.3, t.y + (rnd() - 0.5) * 1.3, 0.12 + rnd() * 0.16]);
      for (let k = 0; k < 160; k++) { const x = -9 + rnd() * (g.w + 18), y = -8 + rnd() * (g.h + 16); if (g.pick(x, y) < 0) waves.push([x, y, 0.15 + rnd() * 0.25]); }
      const wv = many(BOX, new T3.MeshLambertMaterial({ color: '#7fc0cc' }), waves.length); waves.forEach((w, i) => wv.setMatrixAt(i, at(M, w[0], WATER + 0.006, w[1], 0, [w[2], 0.012, 0.028]))); world.add(wv);

      // Cây, đá, núi: gom theo loại model rồi vẽ một lượt.
      const bag = new Map(), put = (geo, t, x, h, y, yaw, s, keep) => { if (!bag.has(geo)) bag.set(geo, []); bag.get(geo).push({ t: t.i, m: at(new T3.Matrix4(), x, h, y, yaw, s), near: !keep && Math.hypot(x - t.x, y - t.y) < 0.74 }); };
      const pick = (a) => a[Math.floor(rnd() * a.length)], yaw = () => rnd() * 6.2832, isBase = new Set(m.bases);
      const TREES = ['#4f9448', '#3c8250', '#74a644'].map((leaf) => [model('pine', 0.108, { leaf }), model('round', 0.098, { leaf })]), tree = (mix) => pick(TREES)[rnd() < mix ? 0 : 1];
      const G1 = { rock1: model('rock1', 0.13), rock2: model('rock2', 0.12), tuft: TUFT };
      const mounts = ['mount1', 'mount2', 'mount3'].map((k) => model(k, 0.138, { sy: 0.1, snow: 1, tint: '#d9cdbf' })), hills = ['hill1', 'hill2', 'hill3'].map((k) => model(k, 0.078, { sy: 0.085, turf: '#a9b765' }));
      smoke = []; gem = null; const gems = [];
      for (const t of T) {
        const { x, y } = t, h = tileH(t);
        if (isBase.has(t.i) || t.type === 'sea') continue;
        const ring = (n, r0, r1, f) => { const a0 = yaw(); for (let k = 0; k < n; k++) { const a = a0 + ((k + rnd() * 0.5) / n) * 6.2832, r = r0 + rnd() * (r1 - r0), u = x + Math.cos(a) * r, v = y + Math.sin(a) * r * 0.9; if (!t.river || dry(u, v, 0.34)) f(u, v, k); } };
        if (t.site === 'ring') { for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.2832 + 0.2; put(model('spire' + (1 + (k % 4)), 0.16), t, x + Math.cos(a) * 0.76, h, y + Math.sin(a) * 0.7, yaw(), 0.85 + rnd() * 0.3, true); } }
        else if (t.site === 'tree') { put(model('bigtree', 0.2), t, x, h, y - 0.3, 0.4, 1, true); ring(5, 0.6, 0.8, (u, v) => put(G1.tuft, t, u, h, v, yaw(), 1.2)); }
        else if (t.site === 'spire') { put(model('spire4', 0.3, { tint: '#b9a6d8' }), t, x, h, y - 0.32, 0.5, 1, true); ring(4, 0.55, 0.72, (u, v) => put(model('spire2', 0.09, { tint: '#b9a6d8' }), t, u, h, v, yaw(), 1, true)); gems.push(t); }
        else if (t.type === 'forest') {
          const mix = n1(x * 0.5, y * 0.5);
          ring(7, 0.55, 0.8, (u, v) => put(tree(mix), t, u, h, v, yaw(), 0.75 + rnd() * 0.5)); ring(2, 0.15, 0.35, (u, v) => put(tree(mix), t, u, h, v - 0.12, yaw(), 0.6 + rnd() * 0.25));
        } else if (t.type === 'mountain') put(pick(mounts), t, x, h - 0.03, y, Math.PI / 2 + Math.floor(rnd() * 6) * (Math.PI / 3), 0.94 + rnd() * 0.1, true);
        else if (t.type === 'volcano') { const v = own(new T3.Mesh(volcano(rnd), solid)); v.position.set(x, h - 0.02, y); v.castShadow = v.receiveShadow = true; smoke.push(t); }
        else if (t.type === 'hills') { for (const [a, b, z] of [[-0.42, -0.3, 1], [0.44, -0.18, 0.8]]) if (!t.river || dry(x + a, y + b, 0.4)) put(pick(hills), t, x + a, h - 0.01, y + b, yaw(), z * (0.9 + rnd() * 0.2)); ring(2, 0.55, 0.75, (u, v) => put(G1.rock2, t, u, h, v, yaw(), 0.7 + rnd() * 0.4)); }
        else if (t.type === 'swamp') {
          ring(5, 0.45, 0.8, (u, v) => put(model('reed', 0.24), t, u, h, v, yaw(), 0.8 + rnd() * 0.4)); if (rnd() < 0.6) ring(1, 0.45, 0.6, (u, v) => put(model('bare', 0.3, { tint: '#b8b0a8' }), t, u, h, v, yaw(), 1));
          ring(3, 0.1, 0.6, (u, v) => { put(puddle, t, u, h + 0.008, v, yaw(), 0.7 + rnd() * 0.6); put(model('lily', 0.11), t, u + 0.05, h, v, yaw(), 1); });
        } else { ring(4, 0.3, 0.85, (u, v) => put(G1.tuft, t, u, h, v, yaw(), 0.8 + rnd() * 0.6)); if (rnd() < 0.3) ring(1, 0.5, 0.8, (u, v) => put(pick([G1.rock1, G1.rock2]), t, u, h, v, yaw(), 0.5 + rnd() * 0.4)); if (rnd() < 0.22) ring(1, 0.55, 0.8, (u, v) => put(tree(0.3), t, u, h, v, yaw(), 0.9)); }
      }
      decoOf = T.map(() => []); isTaken = T.map(() => false);
      for (const [geo, list] of bag) { const i = many(geo, solid, list.length, { cast: true, recv: true }); list.forEach((d, k) => { i.setMatrixAt(k, d.m); if (d.near) decoOf[d.t].push({ i, k, m: d.m }); }); world.add(i); }
      if (gems.length) { gem = many(GEM, new T3.MeshLambertMaterial({ color: '#b48cff', emissive: '#6a3fd0', emissiveIntensity: 0.9 }), gems.length, { live: true, cast: true }); gem.userData.at = gems; world.add(gem); }

      // Lãnh thổ: nền màu nhạt và gờ màu ở biên.
      owners = ''; land = [0, 1].map((k) => { const i = many(hexTop, new T3.MeshBasicMaterial({ color: G.TEAM[k].main, transparent: true, opacity: 0.13, depthWrite: false }), T.length, { live: true, count: 0 }); const b = many(BOX, new T3.MeshLambertMaterial({ color: G.TEAM[k].main, emissive: G.TEAM[k].main, emissiveIntensity: 0.5 }), T.length * 6, { live: true, count: 0 }); world.add(i, b); return { i, b }; });

      const ext = Math.hypot(g.w, g.h) / 2 + 2, s = sun.shadow.camera;
      sun.target.position.set(g.w / 2, 0, g.h / 2); sun.position.set(g.w / 2 - 14, 26, g.h / 2 + 9);
      s.left = s.bottom = -ext; s.right = s.top = ext; s.near = 1; s.far = 70; s.updateProjectionMatrix();
      for (const b of bld.values()) scene.remove(b.o); bld.clear(); pose.clear();
    };
    const puddle = (() => { const g = new T3.CircleGeometry(0.2, 9); g.rotateX(-Math.PI / 2); const c = rgb('#4f8c92'); g.setAttribute('color', new T3.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => c).flat(), 3)); return g; })();
    let land = [];

    function drawLand(T) {
      const key = T.map((t) => (t.owner < 0 ? '.' : t.owner)).join(''); if (key === owners) return; owners = key;
      for (const k of [0, 1]) {
        let a = 0, b = 0;
        for (const t of T) if (t.owner === k) {
          const h = tileH(t); land[k].i.setMatrixAt(a++, at(M, t.x, h + 0.01, t.y, 0, 0.955));
          for (let e = 0; e < 6; e++) { const n = t.nb[e]; if (n >= 0 && T[n].owner === k) continue; const p = G.corner(e), q = G.corner(e + 1); land[k].b.setMatrixAt(b++, at(M, t.x + (p[0] + q[0]) * 0.46, h + 0.02, t.y + (p[1] + q[1]) * 0.46, -Math.atan2(q[1] - p[1], q[0] - p[0]), [0.97, 0.07, 0.1])); }
        }
        land[k].i.count = a; land[k].b.count = b; land[k].i.instanceMatrix.needsUpdate = land[k].b.instanceMatrix.needsUpdate = true;
      }
    }

    // ---- Công trình ----
    const bld = new Map();
    function makeBuilding(b) {
      const o = new T3.Group(), tm = G.TEAM[b.team].main, add = (geo, x, y, yaw = 0, h = 0) => { const m = new T3.Mesh(geo, solid); m.position.set(x, h, y); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true; o.add(m); return m; };
      const r = { o, kind: b.kind, flags: [], lv: 0 };
      if (b.kind === 'base') { r.main = add(model('castle', 0.108, { sy: 0.072, team: tm, warm: 1 }), 0, 0); for (const [x, y] of [[-0.72, 0.5], [0.72, 0.5], [-0.72, -0.5], [0.72, -0.5]]) r.flags.push(add(model('flag', 0.42, { team: tm }), x, y, Math.PI / 2)); }
      else if (b.kind === 'tower') add(model('tower', 0.1, { sy: 0.094, team: tm, warm: 1 }), 0, 0);
      else if (b.kind === 'farm') { add(model('field', 0.112, { sy: 0.03 }), 0, 0, Math.PI / 2); add(WHEAT, 0, 0); add(model('mill', 0.105, { team: tm }), -0.3, -0.3, 0.35); }
      else if (b.kind === 'lumber') { add(model('lumber', 0.105, { team: tm }), -0.12, -0.2, 0.2); add(model('logs', 0.1), 0.5, 0.34, 0.5); }
      else { add(model('mine', 0.1), -0.05, -0.15, 0); add(model('blocks', 0.12), -0.45, 0.5, 0.4); add(model('flag', 0.3, { team: tm }), 0.52, -0.05, Math.PI / 2); }
      return r;
    }
    function drawBuildings(s, now, calm) {
      const live = new Set();
      for (const t of s.T) {
        const b = t.b, full = !!b && b.kind !== 'base';
        if (full !== isTaken[t.i]) { isTaken[t.i] = full; for (const d of decoOf[t.i]) { d.i.setMatrixAt(d.k, full ? ZERO : d.m); d.i.instanceMatrix.needsUpdate = true; } }
        if (!b || b.hp <= 0) continue;
        live.add(b); let r = bld.get(b); if (!r) { r = makeBuilding(b); bld.set(b, r); scene.add(r.o); }
        const shake = !calm && s.time - b.hurt < 0.15 ? Math.sin(now / 12) * 0.025 : 0, grow = b.done < 1 ? 0.12 + 0.88 * b.done : 1;
        r.o.position.set(b.x + shake, tileH(t), b.y); r.o.scale.set(1, grow, 1);
        if (b.kind === 'base') { const lv = s.players[b.team].level; if (lv !== r.lv) { r.lv = lv; r.main.scale.setScalar([0, 0.98, 1.08, 1.18][lv]); r.flags.forEach((f, i) => (f.visible = i < (lv - 1) * 2)); } }
      }
      for (const [b, r] of bld) if (!live.has(b)) { scene.remove(r.o); bld.delete(b); }
    }
    V.topOf = (b, s) => tileH(s.T[b.tile]) + (b.kind === 'base' ? 2.12 * [0, 0.98, 1.08, 1.18][s.players[b.team].level] : b.kind === 'tower' ? 1.55 : 1.25);

    // ---- Quân ----
    const figs = new Map(), pose = new Map();
    const hidden = [0, 1, 2].map((k) => new T3.MeshBasicMaterial({ color: G.TEAM[k].dark, depthFunc: T3.GreaterDepth, depthWrite: false }));
    function fig(kind, team) {
      const key = kind + team; let f = figs.get(key); if (f) return f;
      const parts = FIG[kind]({ ...G.TEAM[team], horse: team ? 'horse2' : 'horse' });
      f = { n: 0, kind, parts: parts.map((p, k) => { const i = many(p.g(), solid, MAXU, { live: true, cast: true, recv: true, order: 2, count: 0 }); scene.add(i); if (!k) for (let j = 0; j < MAXU; j++) i.setColorAt(j, COL.setRGB(1, 1, 1)); return { ...p, i }; }) };
      // Bóng màu phe hiện ra khi quân bị cây hay núi che.
      f.ghost = many(f.parts[0].i.geometry, hidden[team], MAXU, { live: true, order: 1, count: 0 }); scene.add(f.ghost);
      figs.set(key, f); return f;
    }
    const loads = {}; for (const k in LOADS) scene.add((loads[k] = many(LOADS[k](), solid, MAXU, { live: true, cast: true, order: 2, count: 0 })));
    const ringGeo = new T3.RingGeometry(0.2, 0.255, 20); ringGeo.rotateX(-Math.PI / 2);
    const marks = many(ringGeo, flat('#ffffff', { transparent: true, depthWrite: false }), MAXU, { live: true, order: 3, count: 0 }); scene.add(marks);
    const turn = (a, b, k) => { let d = (b - a) % 6.2832; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832; return a + d * k; };

    function drawUnits(A, al, dt) {
      const s = A.sim, g = map.grid; let nm = 0; const nl = { food: 0, wood: 0, stone: 0 };
      for (const f of figs.values()) f.n = f.ng = 0;
      const alive = new Set();
      for (const u of s.units) {
        const f = fig(u.kind, u.team); if (f.n >= MAXU) continue;
        const x = u.px + (u.x - u.px) * al, y = u.py + (u.y - u.py) * al, dx = u.x - u.px, dy = u.y - u.py, moving = Math.hypot(dx, dy) > 0.004;
        const ti = g.pick(x, y), gh = ti >= 0 && s.T[ti].type !== 'sea' ? tileH(s.T[ti]) : 0;
        let p = pose.get(u); if (!p) pose.set(u, (p = { a: u.team === 1 ? -1.57 : 1.57, h: gh, w: 0 })); alive.add(u);
        const e = u.target, want = e && s.time - u.atk < 1.5 ? Math.atan2(e.x - u.x, e.y - u.y) : moving ? Math.atan2(dx, dy) : p.a;
        p.a = turn(p.a, want, Math.min(1, dt * 10)); p.h += (gh - p.h) * Math.min(1, dt * 14); p.w += ((moving ? 1 : 0) - p.w) * Math.min(1, dt * 10);
        const ph = u.walk * (u.kind === 'cav' || u.kind === 'beast' ? 7 : 11), since = s.time - u.atk, hit = since < 0.3 ? Math.sin((since / 0.3) * Math.PI) : 0, melee = G.UNITS[u.kind].range < 1.5;
        const lunge = melee ? hit * 0.12 : 0, bob = Math.abs(Math.sin(ph)) * 0.03 * p.w, gallop = f.parts[0].gallop ? Math.sin(ph) * 0.1 * p.w - hit * 0.12 : 0;
        at(M, x + Math.sin(p.a) * lunge, p.h + bob, y + Math.cos(p.a) * lunge, p.a, BIG, gallop);
        const k = f.n++;
        // Quân mới sinh còn đứng trong thành và phu khuân thì không cần hiện bóng.
        if (u.kind !== 'worker' && !s.players.some((q) => Math.hypot(x - q.base.x, y - q.base.y) < 0.72)) f.ghost.setMatrixAt(f.ng++, M);
        f.parts.forEach((q, j) => {
          if (!j) { q.i.setMatrixAt(k, M); const c = s.time - u.hit < 0.1 ? 2.6 : 1; q.i.setColorAt(k, COL.setRGB(c, c, c)); return; }
          let rx = 0, push = 0;
          if (q.swing) rx = Math.sin(ph) * 0.75 * p.w * q.swing; else if (q.stab) { push = hit * 0.2; rx = hit * 0.55; } else if (q.draw) push = -hit * 0.05; else if (q.roll) rx = u.walk * 8;
          else if (q.fling) { const r = since / (G.UNITS.siege.cd || 3); rx = since < 0.25 ? -0.55 + (since / 0.25) * 1.9 : -0.55 + 1.9 * Math.max(0, 1 - (r - 0.08) * 2); }
          q.i.setMatrixAt(k, M2.multiplyMatrices(M, at(M2, q.at[0], q.at[1], q.at[2] + push, 0, 1, rx)));
        });
        if (u.load && u.job) { const r = G.BUILD[u.job.kind].res; if (nl[r] < MAXU) loads[r].setMatrixAt(nl[r]++, M); }
        if (A.sel.has(u.id) && nm < MAXU) marks.setMatrixAt(nm++, at(M2, x, p.h + 0.03, y, 0, (u.kind === 'cav' || u.kind === 'siege' ? 1.45 : 1) * BIG));
      }
      for (const u of pose.keys()) if (!alive.has(u)) pose.delete(u);
      for (const f of figs.values()) { for (const q of f.parts) { q.i.count = f.n; q.i.instanceMatrix.needsUpdate = true; } f.parts[0].i.instanceColor.needsUpdate = true; f.ghost.count = f.ng; f.ghost.instanceMatrix.needsUpdate = true; }
      for (const r in loads) { loads[r].count = nl[r]; loads[r].instanceMatrix.needsUpdate = true; }
      marks.count = nm; marks.instanceMatrix.needsUpdate = true;
    }
    V.heightOf = (u) => (pose.get(u) || { h: 0 }).h;
    V.ground = (t) => tileH(t);

    // ---- Tên, đá, khói bụi, cờ, viền ô ----
    const arrows = many(sculpt([['box', '#f6e7bd', [0, 0, 0], [0.028, 0.028, 0.4]], ['cone', '#5b6169', [0, 0, 0.23], [0.07, 0.1, 0.07], [1.5708, 0, 0]], ['box', '#ffffff', [0, 0, -0.18], [0.08, 0.02, 0.09]]]), solid, 96, { live: true, count: 0 });
    const rocks = many(sculpt([['rock', '#8f9398', [0, 0, 0], [0.24, 0.24, 0.24]]]), solid, 48, { live: true, cast: true, count: 0 });
    const puffs = many(new T3.IcosahedronGeometry(1, 1), new T3.MeshLambertMaterial({ color: '#ffffff' }), 400, { live: true, count: 0 }); puffs.setColorAt(0, COL.setRGB(1, 1, 1));
    const flags = [G.TEAM[0].main, G.TEAM[1].main, '#ffffff'].map((c) => many(model('flag', 0.42, { team: c }), solid, 8, { live: true, cast: true, count: 0 }));
    scene.add(arrows, rocks, puffs, ...flags);
    const outline = (w, o) => { const m = new T3.Mesh(hexRing(0.95, w), flat('#ffffff', { transparent: true, side: T3.DoubleSide, depthWrite: false, ...o })); m.renderOrder = 3; m.visible = false; scene.add(m); return m; };
    const mark = { hover: outline(0.05, { opacity: 0.6 }), tile: outline(0.09, { depthTest: false }), hint: outline(0.1, { depthTest: false }), fill: null }, goals = Array.from({ length: 10 }, () => outline(0.05, { opacity: 0.85 }));
    mark.fill = new T3.Mesh(hexTop, flat('#ffffff', { transparent: true, opacity: 0.3, depthWrite: false })); mark.fill.visible = false; scene.add(mark.fill);
    const arc = (r0, r1, mat) => { const g = new T3.RingGeometry(r0, r1, 48, 1, 0, 6.2832); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI / 2); const m = new T3.Mesh(g, mat); m.renderOrder = 3; m.visible = false; scene.add(m); return m; };
    const capMat = [G.TEAM[0].main, G.TEAM[1].main].map((c) => flat(c, { depthWrite: false, transparent: true })), capBack = flat('#14131b', { transparent: true, opacity: 0.55, depthWrite: false });
    const caps = Array.from({ length: 16 }, () => [arc(0.44, 0.62, capBack), arc(0.475, 0.585, capMat[0])]);
    function drawCaps(T) {
      let n = 0;
      for (const t of T) if (t.cap > 0 && n < caps.length) { const [a, b] = caps[n++]; place(a, t, 0.03); place(b, t, 0.035); b.renderOrder = 4; b.material = capMat[t.capTeam]; b.geometry.setDrawRange(0, Math.ceil(t.cap * 48) * 6); }
      for (; n < caps.length; n++) caps[n][0].visible = caps[n][1].visible = false;
    }
    const place = (m, t, lift, s = 1) => { m.visible = !!t; if (t) { m.position.set(t.x, Math.max(tileH(t), WATER) + lift, t.y); m.scale.setScalar(s); } };

    function drawShots(s, al, step) {
      let a = 0, r = 0;
      for (const h of s.shots) {
        const f = Math.min(1, (h.t + al * step) / h.dur), rock = h.kind === 'rock', sk = h.src.kind, up = G.UNITS[sk] ? 0.3 : sk === 'base' ? 1.1 : 0.9, h0 = rock ? 0.75 : sk === 'base' ? 1.6 : sk === 'tower' ? 1.3 : 0.4, arc = rock ? 1.5 : 0.35;
        const x0 = h.x0, y0 = h.y0 + up, x1 = h.x1, y1 = h.y1 + 0.2, pos = (k) => [x0 + (x1 - x0) * k, h0 + (0.35 - h0) * k + Math.sin(k * Math.PI) * arc, y0 + (y1 - y0) * k], p = pos(f);
        if (rock) { if (r < 48) rocks.setMatrixAt(r++, at(M, p[0], p[1], p[2], f * 5, 1, f * 9)); }
        else if (a < 96) { const q = pos(Math.min(1, f + 0.05)), dx = q[0] - p[0], dh = q[1] - p[1], dy = q[2] - p[2]; arrows.setMatrixAt(a++, at(M, p[0], p[1], p[2], Math.atan2(x1 - x0, y1 - y0), 1, f < 0.95 ? -Math.atan2(dh, Math.hypot(dx, dy) || 1e-3) : 0.4)); }
      }
      arrows.count = a; rocks.count = r; arrows.instanceMatrix.needsUpdate = rocks.instanceMatrix.needsUpdate = true;
    }
    function drawPuffs(fx, now, calm) {
      let n = 0; const add = (x, h, y, s, c) => { if (n < 400) { puffs.setColorAt(n, c); puffs.setMatrixAt(n++, at(M, x, h, y, 0, s)); } };
      for (const f of fx) if (f.t === 'puff') { const k = (now - f.at) / f.len; COL.set(f.col); for (let i = 0; i < f.n; i++) { const a = i * 2.4 + f.x, r = f.r * k * (0.5 + (i % 3) * 0.25); add(f.x + Math.cos(a) * r, 0.15 + k * (0.25 + (i % 4) * 0.14) * (f.r + 0.4), f.y + Math.sin(a) * r, Math.max(0.001, f.d * (1 - k * k)), COL); } }
      COL.set('#8b8388'); for (const t of smoke) for (let i = 0; i < 4; i++) { const k = calm ? i / 4 : (now / 4200 + i / 4) % 1; add(t.x + Math.sin(k * 5 + t.x) * 0.1 + k * 0.25, 1.2 + k * 1, t.y - k * 0.1, 0.02 + 0.2 * Math.sin(k * Math.PI), COL); }
      puffs.count = n; puffs.instanceMatrix.needsUpdate = true; puffs.instanceColor.needsUpdate = true;
    }

    // ---- Khung hình ----
    let last = 0, slow = false, heavy = 0, frames = 0;
    V.render = function (A, al, now, o) {
      const dt = Math.min(0.1, (now - last) / 1000 || 0), s = A.sim, T = s.T, calm = o.calm, d = F / C.z; last = now;
      // Máy yếu thì giảm độ nét, vẫn chậm thì bỏ bóng đổ.
      if (A.state === 'play' && !document.hidden) { heavy += dt > 0.034 ? 1 : 0; if (++frames >= 90) { if (heavy > 60) { if (!slow) { slow = true; V.resize(W, H, ratio); } else if (sun.castShadow) sun.castShadow = false; } heavy = frames = 0; } }
      cam.position.set(C.x, d * SP, C.y + d * CP); cam.near = Math.max(0.5, d * 0.2); cam.far = d * 4 + 40; cam.updateProjectionMatrix();
      scene.fog.near = d * 1.25; scene.fog.far = d * 2.1;

      for (const f of foam) { f.shore.forEach((t, i) => f.i.setMatrixAt(i, at(M, t.x, f.h, t.y, 0, f.r + (calm ? 0 : Math.sin(now / 900 + t.x * 0.7 + f.k * 1.4) * 0.025)))); f.i.instanceMatrix.needsUpdate = true; }
      if (gem) { gem.userData.at.forEach((t, i) => gem.setMatrixAt(i, at(M, t.x, 1.62 + (calm ? 0 : Math.sin(now / 700 + i) * 0.06), t.y - 0.32, calm ? 0 : now / 900, [0.24, 0.42, 0.24]))); gem.instanceMatrix.needsUpdate = true; }
      drawLand(T); drawBuildings(s, now, calm); drawUnits(A, al, dt); drawShots(s, al, o.step); drawCaps(T); drawPuffs(A.fx, now, calm);

      const nf = [0, 0, 0], wave = (x) => Math.PI / 2 + (calm ? 0 : Math.sin(now / 500 + x) * 0.14);
      for (const i of map.sites) { const t = T[i]; if (t.owner >= 0 && t.owner < 2) flags[t.owner].setMatrixAt(nf[t.owner]++, at(M, t.x + 0.45, tileH(t), t.y + 0.5, wave(t.x))); }
      if (A.state !== 'menu') { const t = T[s.players[0].rally]; flags[2].setMatrixAt(nf[2]++, at(M, t.x - 0.6, tileH(t), t.y + 0.42, wave(t.x), 0.85)); }
      flags.forEach((f, k) => { f.count = nf[k]; f.instanceMatrix.needsUpdate = true; });

      const play = A.state === 'play', hint = play ? o.hint : -1;
      place(mark.hover, play && A.hover >= 0 && T[A.hover], 0.05); place(mark.tile, A.tile >= 0 && T[A.tile], 0.055); place(mark.hint, hint >= 0 && T[hint], 0.05, 0.92); place(mark.fill, hint >= 0 && T[hint], 0.035, 0.82); mark.fill.material.opacity = o.pulse * 0.4; mark.hint.material.opacity = 0.4 + o.pulse * 0.6;
      goals.forEach((m, i) => place(m, o.goals[i] !== undefined && T[o.goals[i]], 0.045, 0.78));
      R.render(scene, cam);
    };
    V.info = () => ({ calls: R.info.render.calls, tris: R.info.render.triangles, slow, shadow: sun.castShadow });
    return V;
  };
})();
