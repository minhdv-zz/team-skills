// Cảnh 3D: nền gạch bông, mâm sơn mài, 18 cái bát úp. Mọi hình vẽ đều tạo bằng code.
(function (root) {
  const T = root.THREE;
  const PITCH = 2.3, TRAY = PITCH * 1.5 + 0.42; // Khoảng cách ô và nửa cạnh mâm.
  const R = [0.46, 0.72, 1]; // Bán kính bát nhỏ, vừa, to. Cỡ trên phải trùm kín cỡ dưới.
  const NEST = 0.3; // Hai bát cùng cỡ chồng nhau thì cao thêm ngần này lần bán kính.
  const SLOT = [2.52, 0.54, -1.98]; // Vị trí ba chồng dọc theo dãy: nhỏ, vừa, to.
  const calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const mix = (a, b, t) => a + (b - a) * t;
  const cellPos = (c) => ({ x: ((c % 3) - 1) * PITCH, z: (Math.floor(c / 3) - 1) * PITCH });

  function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    return c;
  }
  function tex(c, color = true) {
    const t = new T.CanvasTexture(c);
    if (color) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  // ---- Men bát, nhìn từ trên xuống: tâm ảnh là đáy bát, mép ảnh là miệng bát ----
  function brush(g, path, width, tones, n) {
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const off = (i / (n - 1) - 0.5) * width;
      g.strokeStyle = tones[Math.floor(rnd() * tones.length)];
      g.globalAlpha = 0.55 + rnd() * 0.45;
      g.lineWidth = (width / n) * (1.6 + rnd() * 1.5);
      g.beginPath();
      path(g, off, rnd);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  function circle(g, r, w, color, a = 1) {
    g.globalAlpha = a; g.strokeStyle = color; g.lineWidth = w;
    g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.globalAlpha = 1;
  }
  function speckle(g, S, n, color, a) {
    g.fillStyle = color;
    for (let i = 0; i < n; i++) { g.globalAlpha = rnd() * a; g.beginPath(); g.arc((rnd() - 0.5) * S, (rnd() - 0.5) * S, 0.6 + rnd() * 1.8, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }
  const S = 1024, RR = S * 0.49;
  const glazeX = () => canvas(S, S, (g) => {
    g.fillStyle = '#f1f4f3'; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2);
    const sh = g.createRadialGradient(0, 0, RR * 0.3, 0, 0, RR);
    sh.addColorStop(0, 'rgba(150,178,196,.28)'); sh.addColorStop(0.35, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(150,178,196,.25)');
    g.fillStyle = sh; g.fillRect(-S / 2, -S / 2, S, S);
    speckle(g, S, 260, '#5c7da8', 0.22);
    circle(g, RR * 0.955, RR * 0.05, '#1d3f9c'); circle(g, RR * 0.89, RR * 0.012, '#1d3f9c', 0.8);
    // Nhành lá nhỏ ở bốn khoảng trống giữa hai nét chữ X.
    for (let q = 0; q < 4; q++) {
      g.save(); g.rotate(q * Math.PI / 2); g.translate(0, -RR * 0.68);
      for (const [a, l] of [[0, 0.15], [-0.85, 0.11], [0.85, 0.11]]) {
        g.save(); g.rotate(a); g.fillStyle = '#4f78c4'; g.globalAlpha = 0.85;
        g.beginPath(); g.moveTo(0, RR * 0.05); g.quadraticCurveTo(RR * 0.045, -RR * l * 0.5, 0, -RR * l); g.quadraticCurveTo(-RR * 0.045, -RR * l * 0.5, 0, RR * 0.05); g.fill(); g.restore();
      }
      g.restore();
    }
    g.fillStyle = '#1b3d9e'; g.beginPath(); g.arc(0, 0, RR * 0.33, 0, 7); g.fill();
    for (const a of [Math.PI / 4, -Math.PI / 4]) {
      g.save(); g.rotate(a);
      brush(g, (h, o, r) => {
        const e1 = RR * (0.87 - r() * 0.05) - Math.abs(o) * 0.25, e2 = RR * (0.87 - r() * 0.07) - Math.abs(o) * 0.35;
        h.moveTo(-e1, o * 0.86); h.quadraticCurveTo(0, o * 1.1 + (r() - 0.5) * 5, e2, o * 0.94);
      }, RR * 0.33, ['#16338a', '#1b3d9e', '#2449ae', '#122a74'], 34);
      g.restore();
    }
  });
  const glazeO = () => canvas(S, S, (g) => {
    g.fillStyle = '#a34a16'; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2);
    const sh = g.createRadialGradient(0, 0, RR * 0.2, 0, 0, RR);
    sh.addColorStop(0, 'rgba(70,24,6,.55)'); sh.addColorStop(0.45, 'rgba(190,92,28,.35)'); sh.addColorStop(1, 'rgba(82,28,8,.5)');
    g.fillStyle = sh; g.fillRect(-S / 2, -S / 2, S, S);
    speckle(g, S, 420, '#2f0f04', 0.4); speckle(g, S, 200, '#e79a4a', 0.35);
    circle(g, RR * 0.955, RR * 0.035, '#f3dfb4', 0.95);
    brush(g, (h, o, r) => {
      const a = -1.9 + r() * 0.12;
      h.arc((r() - 0.5) * 4, (r() - 0.5) * 4, RR * 0.65 + o, a, a + Math.PI * 2 - 0.1 + r() * 0.35);
    }, RR * 0.27, ['#f6e6c1', '#f1dbad', '#fbf0d4', '#ead09b'], 34);
  });

  function bowlGeometry() {
    const p = [[0.93, 0.05], [0.955, 0.012], [0.98, 0], [1, 0.02], [0.985, 0.1], [0.93, 0.26], [0.83, 0.42], [0.69, 0.555], [0.54, 0.63], [0.43, 0.655], [0.415, 0.69], [0.4, 0.735], [0.375, 0.745], [0.355, 0.73], [0.34, 0.68], [0.3, 0.665], [0.15, 0.668], [0, 0.67]];
    const pts = new T.SplineCurve(p.map(([x, y]) => new T.Vector2(x, y))).getPoints(90);
    pts.forEach((v) => { v.x = Math.max(0, v.x); });
    const g = new T.LatheGeometry(pts, 72), pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) * 0.49, 0.5 - pos.getZ(i) * 0.49);
    return g;
  }

  // ---- Mâm sơn mài đen, vạch thếp vàng, rắc vỏ trứng ----
  function trayFace(kind) {
    const N = 1024, half = TRAY - 0.16, px = (u) => (u / half + 1) * N / 2, gold = kind === 'color' ? ['#d6a043', '#e8bd63', '#b98126'] : ['#00305a'];
    return canvas(N, N, (g) => {
      seed = 99;
      g.fillStyle = kind === 'color' ? '#1b100d' : '#003800'; g.fillRect(0, 0, N, N);
      if (kind === 'color') {
        for (let i = 0; i < 60; i++) { // Lớp sơn son lờ mờ dưới nước đen.
          const x = rnd() * N, y = rnd() * N, r = 60 + rnd() * 170, q = g.createRadialGradient(x, y, 0, x, y, r);
          q.addColorStop(0, 'rgba(122,24,14,.17)'); q.addColorStop(1, 'rgba(122,24,14,0)');
          g.fillStyle = q; g.fillRect(0, 0, N, N);
        }
      }
      // Vụn vỏ trứng dồn ở bốn góc mâm.
      for (let i = 0; i < 900; i++) {
        const k = i % 4, d = Math.pow(rnd(), 1.7) * 250, a = rnd() * Math.PI / 2, x = Math.cos(a) * d, y = Math.sin(a) * d, s = 2 + rnd() * 5;
        if (kind !== 'color') continue;
        g.save(); g.translate(k % 2 ? N - 26 - x : 26 + x, k > 1 ? N - 26 - y : 26 + y); g.rotate(rnd() * 3);
        g.globalAlpha = 0.25 + rnd() * 0.6; g.fillStyle = rnd() < 0.75 ? '#e9e0cd' : '#d6a043';
        g.beginPath(); g.moveTo(-s, -s * 0.4); g.lineTo(s * 0.3, -s); g.lineTo(s, s * 0.5); g.lineTo(-s * 0.4, s * 0.8); g.fill(); g.restore();
      }
      const inkLine = (x1, y1, x2, y2, w) => {
        for (let i = 0; i < 9; i++) {
          const o = (i / 8 - 0.5) * w, v = Math.abs(x1 - x2) < 1;
          g.strokeStyle = gold[i % gold.length]; g.lineWidth = w / 5; g.lineCap = 'round';
          g.beginPath(); g.moveTo(x1 + (v ? o : 0), y1 + (v ? 0 : o)); g.lineTo(x2 + (v ? o : 0), y2 + (v ? 0 : o)); g.stroke();
        }
      };
      const a = px(-PITCH / 2), z = px(PITCH / 2), e1 = px(-PITCH * 1.5 + 0.08), e2 = px(PITCH * 1.5 - 0.08);
      inkLine(a, e1, a, e2, 9); inkLine(z, e1, z, e2, 9); inkLine(e1, a, e2, a, 9); inkLine(e1, z, e2, z, 9);
    });
  }
  function rounded(P, h, r) {
    const s = new P();
    s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.absarc(h - r, -h + r, r, -Math.PI / 2, 0); s.lineTo(h, h - r); s.absarc(h - r, h - r, r, 0, Math.PI / 2);
    s.lineTo(-h + r, h); s.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI); s.lineTo(-h, -h + r); s.absarc(-h + r, -h + r, r, Math.PI, Math.PI * 1.5);
    return s;
  }

  // ---- Gạch bông: mỗi viên là bốn góc hoa, bốn viên ghép thành một bông ----
  function floorTile() {
    const N = 512;
    return canvas(N, N, (g) => {
      g.fillStyle = '#567f78'; g.fillRect(0, 0, N, N);
      const wedge = (r, c) => { g.fillStyle = c; for (const [x, y] of [[0, 0], [N, 0], [0, N], [N, N]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } };
      wedge(N * 0.47, '#47706a'); wedge(N * 0.41, '#5f8981'); wedge(N * 0.2, '#47706a'); wedge(N * 0.11, '#7d9f90');
      g.translate(N / 2, N / 2);
      for (let k = 0; k < 4; k++) {
        g.save(); g.rotate(k * Math.PI / 2 + Math.PI / 4); g.fillStyle = '#3f665f';
        g.beginPath(); g.moveTo(0, -N * 0.03); g.bezierCurveTo(N * 0.13, -N * 0.12, N * 0.09, -N * 0.27, 0, -N * 0.36); g.bezierCurveTo(-N * 0.09, -N * 0.27, -N * 0.13, -N * 0.12, 0, -N * 0.03); g.fill();
        g.fillStyle = '#7d9f90';
        g.beginPath(); g.moveTo(0, -N * 0.1); g.quadraticCurveTo(N * 0.055, -N * 0.19, 0, -N * 0.29); g.quadraticCurveTo(-N * 0.055, -N * 0.19, 0, -N * 0.1); g.fill();
        g.restore();
      }
      g.fillStyle = '#3f665f'; g.beginPath(); g.arc(0, 0, N * 0.045, 0, 7); g.fill();
      g.strokeStyle = 'rgba(48,74,69,.55)'; g.lineWidth = 5; g.strokeRect(-N / 2, -N / 2, N, N);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.translate(N / 2, N / 2);
      speckle(g, N, 500, '#c9d8cc', 0.14);
    });
  }

  class View {
    constructor(el) {
      this.el = el;
      const r = this.r = new T.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
      r.outputColorSpace = T.SRGBColorSpace;
      r.toneMapping = T.NeutralToneMapping;
      r.shadowMap.enabled = true;
      r.shadowMap.type = T.PCFShadowMap;
      this.scene = new T.Scene();
      this.cam = new T.PerspectiveCamera(26, 1, 1, 200);
      this.tweens = []; this.until = 0;
      this.inset = { l: 0, t: 0, r: 0, b: 0 };
      this.portrait = false;
      this.sel = null; this.drag = null; this.cursor = -1; this.marks = new Map();
      this.light(); this.build();
      this.resize();
      root.addEventListener('resize', () => this.resize());
      const loop = (t) => { root.requestAnimationFrame(loop); this.frame(t); };
      root.requestAnimationFrame(loop);
    }
    light() {
      // Căn phòng giả để men bát có bóng cửa sổ.
      const room = new T.Scene(), add = (w, h, x, y, z, color, k) => {
        const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), side: T.DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
      };
      room.add(new T.Mesh(new T.BoxGeometry(40, 40, 40), new T.MeshBasicMaterial({ color: new T.Color('#8f9a94').multiplyScalar(0.55), side: T.BackSide })));
      add(4, 7, -15, 10, 3, '#fff3dc', 13); add(4, 7, -13, 10, 9, '#fff3dc', 13); add(12, 4, 15, 8, 4, '#cfe3ee', 2.2);
      const pm = new T.PMREMGenerator(this.r);
      this.scene.environment = pm.fromScene(room, 0.02).texture;
      this.scene.environmentIntensity = 0.62;
      const sun = this.sun = new T.DirectionalLight('#fff0d6', 2.5);
      sun.position.set(-10, 14, -1);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -9.5, right: 9.5, top: 9.5, bottom: -9.5, near: 4, far: 34 });
      sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
      this.scene.add(sun, new T.HemisphereLight('#eaf3f2', '#6b7d6f', 0.55));
    }
    build() {
      const sc = this.scene, ft = tex(floorTile());
      ft.wrapS = ft.wrapT = T.RepeatWrapping; ft.repeat.set(40, 40);
      const floor = new T.Mesh(new T.PlaneGeometry(112, 112), new T.MeshStandardMaterial({ map: ft, roughness: 0.62 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -0.36; floor.receiveShadow = true;
      this.floorY = -0.36;

      const lac = new T.MeshPhysicalMaterial({ color: '#21100c', roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 });
      const body = new T.Mesh(new T.ExtrudeGeometry(rounded(T.Shape, TRAY, 0.55), { depth: 0.2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 5, curveSegments: 14 }), lac);
      body.rotation.x = -Math.PI / 2; body.position.y = -0.28;
      const rs = rounded(T.Shape, TRAY + 0.02, 0.57); rs.holes.push(rounded(T.Path, TRAY - 0.16, 0.42));
      const rim = new T.Mesh(new T.ExtrudeGeometry(rs, { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 5, curveSegments: 14 }), new T.MeshPhysicalMaterial({ color: '#7a1c10', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 }));
      rim.rotation.x = -Math.PI / 2; rim.position.y = 0;
      const mr = tex(trayFace('metal'), false);
      const face = new T.Mesh(new T.PlaneGeometry((TRAY - 0.16) * 2, (TRAY - 0.16) * 2), new T.MeshPhysicalMaterial({ map: tex(trayFace('color')), roughnessMap: mr, metalnessMap: mr, roughness: 1.6, metalness: 1, clearcoat: 0.55, clearcoatRoughness: 0.22 }));
      face.rotation.x = -Math.PI / 2; face.position.y = 0.004;
      for (const m of [body, rim, face]) m.receiveShadow = true;
      body.castShadow = rim.castShadow = true;
      sc.add(floor, body, rim, face);

      const geo = bowlGeometry(), mats = [glazeX, glazeO].map((f) => new T.MeshPhysicalMaterial({ map: tex(f()), roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.07, side: T.DoubleSide }));
      this.bowls = [];
      for (let p = 0; p < 2; p++) for (let s = 0; s < 3; s++) for (let i = 0; i < 3; i++) {
        const m = new T.Mesh(geo, mats[p]);
        m.scale.setScalar(R[s]); m.castShadow = m.receiveShadow = true;
        const b = { p, s, i, m, turn: (rnd() - 0.5) * 0.35, cell: -1 };
        m.rotation.y = b.turn;
        this.bowls.push(b); sc.add(m);
      }
      // Vòng báo ô: vàng là ô đặt được hoặc hàng thắng, trắng là con trỏ bàn phím.
      this.rings = Array.from({ length: 9 }, (_, c) => {
        const m = new T.Mesh(new T.RingGeometry(1.0, 1.075, 64), new T.MeshBasicMaterial({ color: '#ffce5c', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
        const q = cellPos(c); m.rotation.x = -Math.PI / 2; m.position.set(q.x, 0.02, q.z); m.visible = false; sc.add(m); return m;
      });
      this.cur = new T.Mesh(new T.RingGeometry(1.09, 1.14, 64), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, toneMapped: false }));
      this.cur.rotation.x = -Math.PI / 2; this.cur.visible = false; sc.add(this.cur);
      this.placed = [];
    }

    // ---- Chỗ đứng ----
    pilePos(p, s) {
      const d = TRAY + 1.38, k = SLOT[s];
      if (this.portrait) return { x: p ? -k : k, z: p ? -d : d };
      return { x: p ? d : -d, z: k };
    }
    home(b) {
      if (b.cell >= 0) return { ...cellPos(b.cell), y: 0.005 };
      return { ...this.pilePos(b.p, b.s), y: this.floorY + b.i * NEST * R[b.s] };
    }
    topOf(p, s) {
      let t = null;
      for (const b of this.bowls) if (b.p === p && b.s === s && b.cell < 0 && (!t || b.i > t.i)) t = b;
      return t;
    }
    settle(b) { const h = this.home(b); b.m.position.set(h.x, h.y, h.z); b.m.rotation.set(0, b.turn, 0); }
    // Bát bị trùm kín thì khỏi vẽ.
    hideCovered() {
      const top = {};
      this.placed.forEach((b) => { top[b.cell] = b; });
      for (const b of this.bowls) b.m.visible = b.cell < 0 || top[b.cell] === b;
    }

    // ---- Khung hình: giữ mọi thứ nằm gọn trong vùng không bị giao diện che ----
    setInset(o) { Object.assign(this.inset, { l: 0, t: 0, r: 0, b: 0 }, o); this.fit(); }
    resize() {
      const w = root.innerWidth, h = root.innerHeight;
      this.r.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
      this.r.setSize(w, h, false);
      const n = this.inset, port = (w - n.l - n.r) < (h - n.t - n.b) * 1.12;
      if (port !== this.portrait) { this.portrait = port; this.finish(); this.bowls.forEach((b) => this.settle(b)); }
      this.fit();
    }
    fit() {
      const w = root.innerWidth, h = root.innerHeight, n = this.inset;
      const W = Math.max(80, w - n.l - n.r), H = Math.max(80, h - n.t - n.b);
      const port = W < H * 1.12;
      if (port !== this.portrait) { this.portrait = port; this.finish(); this.bowls.forEach((b) => this.settle(b)); }
      const long = TRAY + 2.5, side = TRAY + 0.15, X = port ? side : long, Z = port ? long : side, a = port ? 1.16 : 1.06;
      const cam = this.cam, v = new T.Vector3();
      cam.aspect = w / h; cam.clearViewOffset();
      const box = (d) => {
        cam.position.set(0, Math.sin(a) * d, Math.cos(a) * d); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        let x1 = 9, x2 = -9, y1 = 9, y2 = -9;
        for (const x of [-X, X]) for (const z of [-Z, Z]) for (const y of [-0.3, 0.9]) {
          v.set(x, y, z).project(cam);
          x1 = Math.min(x1, v.x); x2 = Math.max(x2, v.x); y1 = Math.min(y1, v.y); y2 = Math.max(y2, v.y);
        }
        return { w: (x2 - x1) / 2 * w, h: (y2 - y1) / 2 * h, cx: ((x1 + x2) / 2 + 1) / 2 * w, cy: (1 - (y1 + y2) / 2) / 2 * h };
      };
      let lo = 12, hi = 150;
      for (let i = 0; i < 26; i++) { const d = (lo + hi) / 2, q = box(d); if (q.w > W || q.h > H) lo = d; else hi = d; }
      const q = box(hi);
      cam.setViewOffset(w, h, q.cx - (n.l + W / 2), q.cy - (n.t + H / 2), w, h);
      cam.updateMatrixWorld();
      this.dirty = true;
    }
    ground(px, py, y) {
      const v = new T.Vector3(px / root.innerWidth * 2 - 1, 1 - py / root.innerHeight * 2, 0.5).unproject(this.cam).sub(this.cam.position);
      const k = (y - this.cam.position.y) / v.y;
      return { x: this.cam.position.x + v.x * k, z: this.cam.position.z + v.z * k };
    }
    cellAt(x, z) {
      const c = Math.round(x / PITCH) + 1, r = Math.round(z / PITCH) + 1;
      return c < 0 || c > 2 || r < 0 || r > 2 ? -1 : r * 3 + c;
    }
    pick(px, py) {
      let best = null;
      for (let p = 0; p < 2; p++) for (let s = 0; s < 3; s++) {
        const q = this.pilePos(p, s), g = this.ground(px, py, 0.45 * R[s]), d = Math.hypot(g.x - q.x, g.z - q.z) / Math.max(R[s] + 0.18, 0.85);
        if (d < 1 && (!best || d < best.d)) best = { d, p, s };
      }
      if (best) return { pile: best };
      const g = this.ground(px, py, 0.3), c = this.cellAt(g.x, g.z);
      return c < 0 ? null : { cell: c };
    }
    // Điểm giữa một ô hoặc một chồng trên màn hình (dùng khi kiểm thử).
    screen(o) {
      const q = o.cell !== undefined ? cellPos(o.cell) : this.pilePos(o.p, o.s), v = new T.Vector3(q.x, 0.3, q.z).project(this.cam);
      return { x: (v.x + 1) / 2 * root.innerWidth, y: (1 - v.y) / 2 * root.innerHeight };
    }

    // ---- Chuyển động ----
    tween(ms, fn, delay = 0) {
      return new Promise((done) => this.tweens.push({ t0: performance.now() + delay, ms: calm ? Math.min(ms, 90) : ms, fn, done }));
    }
    finish() { const a = this.tweens; this.tweens = []; for (const t of a) { t.fn(1); t.done(); } }
    fly(b, ms, lift, delay = 0) {
      const from = b.m.position.clone(), rx = b.m.rotation.x, rz = b.m.rotation.z;
      b.m.visible = true; b.busy = true;
      return this.tween(ms, (k) => {
        if (k >= 1) b.busy = false;
        if (this.drag === b) return; // Người chơi đã cầm bát này lên giữa đường.
        const h = this.home(b), e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
        const up = k < 0.45 ? Math.sin(k / 0.45 * Math.PI / 2) : Math.cos((k - 0.45) / 0.55 * Math.PI / 2) ** 0.8;
        b.m.position.set(mix(from.x, h.x, e), mix(from.y, h.y, k * k) + lift * (k >= 1 ? 0 : up), mix(from.z, h.z, e));
        b.m.rotation.set(rx * (1 - k), b.turn, rz * (1 - k));
      }, delay);
    }
    async play(rec) {
      const b = this.topOf(rec.p, rec.s), held = this.drag === b;
      this.drag = null; this.sel = null;
      b.cell = rec.c; this.placed.push(b);
      await this.fly(b, held ? 190 : 430, held ? 0.25 : 1.7);
      this.hideCovered();
      // Bát chạm mâm rồi rung nhẹ.
      this.tween(260, (k) => { b.m.rotation.x = Math.sin(k * 15) * 0.05 * (1 - k); b.m.rotation.z = Math.cos(k * 13) * 0.04 * (1 - k) * (k < 1 ? 1 : 0); });
    }
    undo() {
      const b = this.placed.pop();
      if (!b) return Promise.resolve();
      b.cell = -1; this.hideCovered();
      return this.fly(b, 360, 1.5);
    }
    // Đưa cả cảnh về đúng một ván cho sẵn, không cần diễn lại từng nước.
    reset(match, animate) {
      this.finish(); this.sel = this.drag = null; this.marks.clear();
      this.placed = []; this.bowls.forEach((b) => { b.was = b.cell; b.cell = -1; });
      for (const r of match.log) { const b = this.topOf(r.p, r.s); b.cell = r.c; this.placed.push(b); }
      let n = 0;
      for (const b of this.bowls) if (animate && b.was !== b.cell) this.fly(b, 420, 1.3, n++ * 45); else this.settle(b);
      if (!animate) this.hideCovered();
      this.dirty = true;
    }
    refuse(c) {
      const b = [...this.placed].reverse().find((q) => q.cell === c);
      if (b && !b.busy) this.tween(280, (k) => { b.m.position.x = cellPos(c).x + (k < 1 ? Math.sin(k * 22) * 0.07 * (1 - k) : 0); });
    }
    celebrate(line) {
      line.forEach((c, i) => {
        const b = [...this.placed].reverse().find((q) => q.cell === c);
        this.tween(520, (k) => { if (k > 0) b.m.position.y = 0.005 + Math.abs(Math.sin(k * Math.PI * 2)) * 0.75 * (1 - k); }, 120 + i * 130);
      });
    }
    // marks: ô -> độ đậm của vòng vàng.
    mark(cells, strong) {
      this.marks.clear();
      for (const c of cells) this.marks.set(c, strong ? 1 : 0.75);
      this.strong = !!strong; this.dirty = true;
    }
    setCursor(c) { this.cursor = c; this.cur.visible = c >= 0; if (c >= 0) { const q = cellPos(c); this.cur.position.set(q.x, 0.025, q.z); } this.dirty = true; }
    hold(p, s) { const b = s === null ? null : this.topOf(p, s); if (this.sel && this.sel !== b && !this.sel.busy) this.fly(this.sel, 160, 0); this.sel = b; this.dirty = true; }
    dragTo(px, py, up) {
      if (!this.sel) return -1;
      this.drag = this.sel;
      const g = this.ground(px, py - up, 0.9), m = this.drag.m;
      m.rotation.z = mix(m.rotation.z, Math.max(-0.3, Math.min(0.3, (m.position.x - g.x) * 0.5)), 0.4);
      m.position.set(g.x, 0.9, g.z);
      this.dirty = true;
      return this.cellAt(g.x, g.z);
    }
    drop() { const b = this.drag; this.drag = null; this.sel = null; if (b) this.fly(b, 240, 0.2); }

    frame(t) {
      const now = performance.now();
      let live = this.tweens.length > 0;
      if (live) {
        const run = this.tweens; this.tweens = [];
        for (const w of run) { const k = Math.min(1, (now - w.t0) / w.ms); if (k >= 0) w.fn(k); if (k >= 1) w.done(); else this.tweens.push(w); }
      }
      const s = this.sel;
      if (s && !this.drag && !s.busy) {
        const h = this.home(s), y = h.y + 0.5 + (calm ? 0 : Math.sin(t / 260) * 0.05);
        s.m.position.set(h.x, mix(s.m.position.y, y, 0.25), h.z); s.m.rotation.x = mix(s.m.rotation.x, 0.14, 0.2);
        live = true;
      }
      this.rings.forEach((r, c) => {
        const to = (this.marks.get(c) || 0) * (this.strong || calm ? 1 : 0.82 + 0.18 * Math.sin(t / 260)), o = mix(r.material.opacity, to, 0.25);
        if (Math.abs(o - r.material.opacity) > 0.002) live = true;
        r.material.opacity = o; r.visible = o > 0.01;
      });
      // Đứng yên thì ngừng vẽ cho đỡ tốn pin, nhưng vẽ thêm 400 ms. Nếu ngừng ngay thì lúc mới mở trang
      // khung cuối thỉnh thoảng thiếu viền mâm (đo được 2/30 lần, chưa rõ nguyên nhân gốc).
      if (live || this.dirty) { this.dirty = false; this.until = now + 400; }
      if (now < this.until) this.r.render(this.scene, this.cam);
    }
  }

  Object.assign(root.UB, { View });
})(globalThis);
