// Cảnh 3D: đảo, nước lụt, các đàn tò he, hiệu ứng. Chỉ đọc trạng thái từ sim, không sửa.
(function (root) {
  'use strict';
  const T = THREE, { MAP_R, KINDS } = root.TH, make = root.THM.make;
  const DOUGH = [0xff5c93, 0xffc21f, 0x35b563, 0x3f8ff2, 0x9a5be0].map((c) => new T.Color(c));
  const WHITE = new T.Color(0xffffff), STRAY = new T.Color(0xf3e2bd);

  const fx = { time: { value: 0 } };
  function clay(opt) {
    // Chất bột nếp: hơi bóng. aFx.x = chớp sáng khi trúng đòn, aFx.y = nhão ra vì nước.
    const m = new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.46, metalness: 0, envMapIntensity: 0.55 }, opt || {}));
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTint;\n#ifdef USE_INSTANCING\nattribute vec2 aFx;\n#endif')
        .replace('#include <color_vertex>', 'vColor = vec4(color, 1.0);\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = mix(color, color * instanceColor.rgb, aTint);\n#endif\n#ifdef USE_INSTANCING\nvColor.rgb = mix(vColor.rgb, vec3(0.75, 0.9, 0.92), aFx.y);\nvColor.rgb = mix(vColor.rgb, vec3(1.6), aFx.x);\n#endif');
    };
    return m;
  }

  class Crowd { // một loại con, vẽ tất cả trong một lần
    constructor(scene, geo, mat, max, shadow) {
      this.max = max; this.n = 0; const g = geo.clone(); this.fx = new T.InstancedBufferAttribute(new Float32Array(max * 2), 2); this.fx.setUsage(T.DynamicDrawUsage); g.setAttribute('aFx', this.fx);
      this.m = new T.InstancedMesh(g, mat, max); this.m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.m.setColorAt(0, WHITE); this.m.instanceColor.setUsage(T.DynamicDrawUsage);
      this.m.frustumCulled = false; this.m.castShadow = !!shadow; this.m.receiveShadow = false; this.m.count = 0; scene.add(this.m);
    }
    begin() { this.n = 0; }
    put(mt, color, flash, melt) { if (this.n >= this.max) return; this.m.setMatrixAt(this.n, mt); this.m.setColorAt(this.n, color); this.fx.array[this.n * 2] = flash || 0; this.fx.array[this.n * 2 + 1] = melt || 0; this.n++; }
    end() { this.m.count = this.n; this.m.visible = this.n > 0; this.m.instanceMatrix.needsUpdate = this.m.instanceColor.needsUpdate = this.fx.needsUpdate = true; }
  }

  function groundTexture() {
    const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = root.TH.rng(11), k = S / (MAP_R * 2 + 6), o = S / 2;
    g.fillStyle = '#c4955a'; g.fillRect(0, 0, S, S);
    const blot = (n, col, r0, r1) => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.beginPath(); g.ellipse(R() * S, R() * S, r0 + R() * r1, (r0 + R() * r1) * 0.7, R() * 3, 0, 7); g.fill(); } };
    blot(150, 'rgba(221,178,112,.3)', 40, 90); blot(120, 'rgba(182,136,78,.18)', 30, 80);
    // Ruộng lúa: các thửa xếp theo cụm, có bờ đất giữa.
    const field = (cx, cz, rot, nx, nz, w, h) => {
      g.save(); g.translate(o + cx * k, o + cz * k); g.rotate(rot);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const t = R(), base = t < 0.45 ? ['#c9b23f', '#b79d33'] : t < 0.8 ? ['#9fb247', '#8aa03b'] : ['#83a89a', '#749a8e'], x = (i - nx / 2) * w * k, y = (j - nz / 2) * h * k, W = (w - 1.1) * k, H = (h - 1.1) * k;
        g.fillStyle = 'rgba(120,78,40,.35)'; g.beginPath(); g.roundRect(x - 5, y - 5, W + 10, H + 10, 22); g.fill();
        g.fillStyle = base[0]; g.beginPath(); g.roundRect(x, y, W, H, 16); g.fill(); g.save(); g.clip(); g.strokeStyle = base[1]; g.lineWidth = 4;
        for (let q = 9; q < W; q += 13) { g.beginPath(); g.moveTo(x + q, y); g.lineTo(x + q, y + H); g.stroke(); } g.restore();
      }
      g.restore();
    };
    [[-52, -30, 0.3, 4, 3, 11, 8], [44, -44, -0.5, 3, 4, 11, 8], [50, 34, 0.7, 4, 3, 10, 8], [-36, 48, -0.25, 4, 3, 11, 8], [4, -68, 0.05, 3, 2, 12, 8], [-72, 16, 1.3, 3, 2, 10, 8], [8, 26, 0.1, 2, 2, 10, 8]].forEach((a) => field(...a));
    // Đường đất và sân gạch giữa làng.
    g.lineCap = 'round'; g.lineJoin = 'round';
    const road = (p) => { for (const [w, col] of [[4.6, 'rgba(150,102,56,.5)'], [3.8, '#dcb27a']]) { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); g.moveTo(o + p[0][0] * k, o + p[0][1] * k); for (let i = 1; i < p.length - 1; i++) { const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2; g.quadraticCurveTo(o + p[i][0] * k, o + p[i][1] * k, o + mx * k, o + my * k); } g.stroke(); } };
    road([[-95, -4], [-60, -8], [-30, 4], [0, 0], [36, -8], [64, 2], [98, 0]]); road([[-14, -95], [-20, -50], [-6, -22], [0, 0], [-10, 30], [10, 60], [4, 98]]); road([[62, 70], [30, 48], [22, 20], [0, 0], [-20, 22], [-60, 40], [-80, 60]]);
    g.save(); g.beginPath(); g.arc(o, o, 13 * k, 0, 7); g.fillStyle = '#9d4a30'; g.fill(); g.clip(); const b = 1.5 * k;
    for (let y = -14; y < 14; y++) for (let x = -9; x < 9; x++) { g.fillStyle = ['#c46b46', '#bb6240', '#cf7a52', '#b85b3d'][(R() * 4) | 0]; g.fillRect(o + (x * 2 + (y % 2 ? 1 : 0)) * b + 2, o + y * b + 2, b * 2 - 4, b - 4); } g.restore();
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  function water() {
    // Một tấm nước khoét lỗ tròn ở vùng khô; vẽ luôn vạch báo vòng an toàn kế tiếp.
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: fx.time, zone: { value: new T.Vector3() }, next: { value: new T.Vector3() }, warn: { value: 0 }, fogC: { value: new T.Color(0x9fd8d3) }, eye: { value: new T.Vector3() } },
      vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }',
      fragmentShader: `varying vec3 w; uniform float t, warn; uniform vec3 zone, next, fogC, eye;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec2 q = w.xz; float d = distance(q, zone.xy); float ang = atan(q.y-zone.y, q.x-zone.x);
          float wob = (n(q*.55+t*.35)-.5)*1.5 + sin(ang*14.+t*1.3)*.16;
          float e = d - zone.z + wob; vec4 c = vec4(0.);
          if (e > 0.) {
            float deep = smoothstep(0., 26., e);
            vec3 col = mix(vec3(.16,.66,.66), vec3(.03,.27,.42), deep);
            float r1 = n(q*.42+vec2(t*.5,t*.22)), r2 = n(q*.78-vec2(t*.4,-t*.3));
            col += smoothstep(.56,.62,r1*.55+r2*.45)*.13;
            col += smoothstep(.70,.74,r1*.5+r2*.5)*.22;
            float foam = 1.-smoothstep(.35,.95,e); foam = max(foam, (1.-smoothstep(.0,.28,abs(e-2.1-sin(t*1.7)*.5)))*.6*step(.42,n(q*1.4)));
            c = vec4(mix(col, vec3(.97,1.,.96), foam), mix(.8,.96,deep)+foam*.2);
            c.rgb = mix(c.rgb, fogC, smoothstep(90.,230.,distance(eye.xz,q)));
          } else { c = vec4(.05,.35,.4, .28*smoothstep(-2.4,0.,e)); if (c.a < .002) c = vec4(.86,.1,.36,0.); }
          if (next.z > .2) { float k = abs(distance(q,next.xy)-next.z), a = atan(q.y-next.y,q.x-next.x);
            float dash = step(.36, fract(a*next.z/3.1416*.5 - t*.35)); float l = (1.-smoothstep(.16,.26,k))*dash; c = mix(c, vec4(1.), l);
            float g = (1.-smoothstep(.0,1.8,k))*.34; c = mix(c, vec4(.86,.1,.36,1.), g*(1.-l)*(1.-c.a*.6)); }
          c.a = clamp(c.a,0.,1.); gl_FragColor = c;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
  }

  class View {
    constructor(canvas) {
      const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 0.92;
      this.scene = new T.Scene(); this.scene.background = new T.Color(0x9fd8d3); this.scene.fog = new T.Fog(0x9fd8d3, 95, 240);
      this.cam = new T.PerspectiveCamera(36, 1, 1, 500); this.look = new T.Vector3(); this.dist = 40; this.shake = 0;
      this.sun = new T.DirectionalLight(0xffe9c4, 2.55); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04; this.sun.shadow.radius = 3;
      this.scene.add(this.sun, this.sun.target, new T.HemisphereLight(0xd8f0ff, 0xb87a48, 0.72));
      // Ánh phản chiếu dịu để bột có độ bóng.
      const es = new T.Scene(), sph = new T.Mesh(new T.SphereGeometry(10, 16, 12), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; void main(){ vec3 d = normalize(p); vec3 c = mix(vec3(.62,.42,.26), vec3(.72,.9,1.), smoothstep(-.2,.3,d.y)); c += vec3(3.,2.7,2.2)*smoothstep(.86,.95,dot(d,normalize(vec3(.45,.75,.35)))); gl_FragColor = vec4(c,1.); }' })); es.add(sph);
      const pm = new T.PMREMGenerator(r); this.scene.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
      this.mat = clay(); this.geo = {}; for (const k in make) this.geo[k] = make[k]();
      const gm = new T.Mesh(new T.CircleGeometry(MAP_R + 3, 96).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: groundTexture(), roughness: 0.95, envMapIntensity: 0.35 })); gm.receiveShadow = true; this.scene.add(gm);
      const cliff = new T.Mesh(new T.CylinderGeometry(MAP_R + 3, MAP_R + 7, 3, 96, 1, true), new T.MeshStandardMaterial({ color: 0xa06a3c, roughness: 1 })); cliff.position.y = -1.5; this.scene.add(cliff);
      this.wm = water(); this.water = new T.Mesh(new T.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), this.wm); this.water.position.y = 0.32; this.water.renderOrder = 2; this.scene.add(this.water);
      this.crowd = {}; for (const k in KINDS) this.crowd[k] = new Crowd(this.scene, this.geo[k], this.mat, k === 'thuong' ? 4 : k === 'rong' || k === 'ho' ? 160 : 560, true);
      this.flags = new Crowd(this.scene, this.geo.co, this.mat, 16, true); this.balls = new Crowd(this.scene, this.geo.vien, this.mat, 900, false);
      this.jars = new Crowd(this.scene, this.geo.chum, this.mat, 60, true); this.stalls = new Crowd(this.scene, this.geo.quay, this.mat, 24, true); this.nests = new Crowd(this.scene, this.geo.hang, this.mat, 16, true);
      this.pigs = new Crowd(this.scene, this.geo.heo, this.mat, 24, true); this.gifts = new Crowd(this.scene, this.geo.gio, this.mat, 48, true); this.drums = new Crowd(this.scene, this.geo.trong, this.mat, 12, true); this.extra = [this.pigs, this.gifts, this.drums];
      this.ringG = new T.RingGeometry(0.93, 1, 56).rotateX(-Math.PI / 2); this.rings = [];
      this.parts = []; this.melts = []; this.statics = [];
      this.M = new T.Matrix4(); this.Q = new T.Quaternion(); this.P = new T.Vector3(); this.S = new T.Vector3(); this.E = new T.Euler(); this.col = new T.Color(); this.lite = 1;
    }
    size(w, h, dpr) { this.w = w; this.h = h; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

    portraits(color) { // ảnh thẻ quân, chụp từ chính model
      const out = {}, sc = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.1, 50), old = { w: this.w || 300, h: this.h || 300, d: this.r.getPixelRatio() };
      sc.environment = this.scene.environment; const l = new T.DirectionalLight(0xffffff, 2.6); l.position.set(2, 4, 4); sc.add(l, new T.HemisphereLight(0xffffff, 0xd8a070, 1.3));
      this.r.setPixelRatio(1); this.r.setSize(220, 220, false); this.r.setClearColor(0, 0);
      const all = []; // dựng đủ mọi con rồi mới chụp lần lượt, chụp xong hết mới dọn
      for (const k in KINDS) { const c = new Crowd(sc, this.geo[k], this.mat, 1, false); c.begin(); this.M.makeRotationY(0.55); c.put(this.M, new T.Color(color)); c.end(); c.m.visible = false; all.push([k, c]); }
      for (const [k, c] of all) {
        const s = this.geo[k].boundingSphere, y = s.center.y; c.m.visible = true; cam.position.set(0, y + 1.6, s.radius * 4.3); cam.lookAt(0, y, 0); cam.updateMatrixWorld();
        for (let i = 0; i < 4; i++) { this.r.render(sc, cam); out[k] = this.grab(220); if (this.inked) break; } // lần vẽ đầu của trang có khi ra ảnh trống nên phải thử lại
        c.m.visible = false;
      }
      for (const [, c] of all) { c.m.geometry.dispose(); c.m.dispose(); }
      this.size(old.w, old.h, old.d); return out;
    }

    grab(n) { // đọc thẳng điểm ảnh; toDataURL trên canvas WebGL có máy trả về ảnh trống
      const gl = this.r.getContext(), px = new Uint8Array(n * n * 4), c = document.createElement('canvas'); c.width = c.height = n; gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const g = c.getContext('2d'), im = g.createImageData(n, n); this.inked = false;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = ((n - 1 - y) * n + x) * 4, b = (y * n + x) * 4, al = px[a + 3]; for (let j = 0; j < 3; j++) im.data[b + j] = al ? Math.min(255, px[a + j] * 255 / al) : 0; im.data[b + 3] = al; if (al) this.inked = true; }
      g.putImageData(im, 0, 0); return c.toDataURL('image/png');
    }

    load(sim) {
      this.sim = sim; for (const m of this.statics) { this.scene.remove(m.m); m.m.geometry.dispose(); m.m.dispose(); } this.statics = []; this.parts = []; this.melts = [];
      for (const r of this.rings) this.scene.remove(r.m); this.rings = [];
      this.colors = new Map(); for (const A of sim.armies.concat(sim.camps)) this.colors.set(A, new T.Color(A.color));
      const put = (k, list) => { const c = new Crowd(this.scene, this.geo[k], this.mat, Math.max(1, list.length), k !== 'lua'); c.list = list; this.statics.push(c); };
      for (const k of ['rom', 'tre', 'chuoi']) put(k, sim.blocks.filter((b) => b.type === k));
      const R = root.TH.rng(sim.seed + 3), tufts = [];
      for (let i = 0; i < 520; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * (MAP_R - 1); if (d > 15) tufts.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, rot: R() * 6.28, s: 0.7 + R() * 0.8 }); }
      put('lua', tufts); this.nestList = sim.camps.map((c) => ({ x: c.home.x, z: c.home.z }));
      const P = sim.armies[0]; this.look.set(P.x, 0, P.z); this.dist = 60;
    }
    set(x, y, z, ry, sx, sy, sz, rx, rz) { this.E.set(rx || 0, ry || 0, rz || 0, 'YXZ'); this.Q.setFromEuler(this.E); this.P.set(x, y, z); this.S.set(sx, sy, sz); this.M.compose(this.P, this.Q, this.S); }

    puff(x, z, color, n, up, size) { for (let i = 0; i < n && this.parts.length < 420; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 3.2; this.parts.push({ x, y: 0.6 + Math.random() * 0.5, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (up || 3) + Math.random() * 2.5, t: 0, d: 0.45 + Math.random() * 0.35, s: (size || 0.13) * (0.7 + Math.random() * 0.7), c: color }); } }
    seen(x, z) { return Math.abs(x - this.look.x) < this.dist * Math.max(0.55, 0.62 * this.w / this.h) + 5 && z - this.look.z < this.dist * 0.5 + 6 && this.look.z - z < this.dist * 0.8 + 6; }
    event(e, me) {
      if (e.t === 'hit') { if (this.seen(e.x, e.z) && Math.random() < 0.5) this.puff(e.x, e.z, this.colors.get(e.u.A) || WHITE, 2, 2); }
      else if (e.t === 'die') { const u = e.u; if (this.seen(u.x, u.z)) { this.puff(u.x, u.z, this.colors.get(u.A) || WHITE, 7, 3.5, 0.17); this.melts.push({ k: u.k, x: u.x, z: u.z, a: u.ang, c: this.colors.get(u.A) || WHITE, t: 0, wet: u.wet }); } }
      else if (e.t === 'boom') { if (this.seen(e.x, e.z)) { if (e.kind === 'phao') { this.ring(e.x, e.z, 5, 0xffe08a, 0.5); this.puff(e.x, e.z, new T.Color(0x9a5a2e), 26, 7, 0.32); this.shake = 1; } if (e.kind === 'wave') { this.ring(e.x, e.z, 2.8, 0x7ff0e4, 0.4); this.puff(e.x, e.z, new T.Color(0x5fd6cf), 14, 5, 0.2); return; } this.puff(e.x, e.z, DOUGH[1], 7, 4, 0.2); this.puff(e.x, e.z, new T.Color(0xff5a1f), 7, 3, 0.24); this.ring(e.x, e.z, 2.7, 0xff8a2a, 0.35); } }
      else if (e.t === 'stray') { this.puff(e.x, e.z, this.colors.get(e.A), 8, 4, 0.15); this.ring(e.x, e.z, 2, e.A.color, 0.4); }
      else if (e.t === 'pig') { for (const c of [DOUGH[1], WHITE]) this.puff(e.x, e.z, c, 12, 6, 0.18); this.ring(e.x, e.z, 3.5, 0xffc21f, 0.5); }
      else if (e.t === 'gift') this.puff(e.x, e.z, new T.Color(0x3fae58), 10, 5, 0.16);
      else if (e.t === 'drum') { this.ring(e.x, e.z, 5, 0xff3344, 0.5); this.ring(e.A.x, e.A.z, e.A.rad + 3, 0xffc21f, 0.8); }
      else if (e.t === 'boss') this.colors.set(e.A, new T.Color(e.A.color));
      else if (e.t === 'item') {
        const A = e.A, r = A.rad; if (!this.seen(A.x, A.z)) return;
        if (e.k === 'quat') { for (const [g, d] of [[9, 0.45], [6, 0.35], [3, 0.3]]) this.ring(A.x, A.z, r + g, 0xffffff, d); this.puff(A.x, A.z, new T.Color(0xe2bd83), 26, 3, 0.26); }
        else if (e.k === 'keo') { this.ring(A.x, A.z, r + 13, 0xff8fc0, 0.7); this.puff(A.x, A.z, DOUGH[0], 22, 6, 0.24); }
        else if (e.k === 'be') this.ring(A.x, A.z, r + 3, 0x7ff0e4, 0.8);
      }
      else if (e.t === 'jar') { this.puff(e.x, e.z, new T.Color(0xa8492c), 12, 4, 0.2); }
      else if (e.t === 'stall') { this.ring(e.x, e.z, 6, e.A.color, 0.7); for (const c of DOUGH) this.puff(e.x, e.z, c, 5, 6, 0.18); }
      else if (e.t === 'card') { if (this.seen(e.A.x, e.A.z)) this.ring(e.A.x, e.A.z, e.A.rad + 2, e.A.color, 0.5); }
      else if (e.t === 'dash') { if (this.seen(e.A.x, e.A.z)) { this.ring(e.A.x, e.A.z, e.A.rad + 1, 0xffffff, 0.35); this.puff(e.A.x, e.A.z, new T.Color(0xe2bd83), 10, 2, 0.24); } }
      else if (e.t === 'heal') { const u = e.u; if (this.seen(u.x, u.z)) this.parts.push({ x: u.x, y: 1.3, z: u.z, vx: 0, vz: 0, vy: 2.2, t: 0, d: 0.5, s: 0.11, c: new T.Color(0x7dffb0), g: 0 }); }
    }
    ring(x, z, r, color, d) { const m = new T.Mesh(this.ringG, new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false })); m.position.set(x, 0.12, z); m.renderOrder = 3; this.scene.add(m); this.rings.push({ m, r, t: 0, d }); }

    // f: phần lẻ giữa hai bước tính, để chuyển động mượt trên màn hình tần số cao.
    draw(dt, f, focus) {
      const s = this.sim, now = (fx.time.value += dt), M = this.M; f = f == null ? 1 : f;
      const fxp = focus.px + (focus.x - focus.px) * f, fzp = focus.pz + (focus.z - focus.pz) * f, tall = this.h > this.w;
      const want = (tall ? 41 : 27) + focus.rad * (tall ? 3.3 : 2.5), k = 1 - Math.exp(-dt * 5);
      this.look.x += (fxp + focus.dx * 2.2 - this.look.x) * k; this.look.z += (fzp + focus.dz * 2.2 - this.look.z) * k; this.dist += (want - this.dist) * (1 - Math.exp(-dt * 1.6));
      this.shake = Math.max(0, this.shake - dt * 2.5); const q = this.shake * this.shake * 0.5, D = this.dist;
      this.cam.position.set(this.look.x + Math.sin(now * 61) * q, D * 0.75, this.look.z + D * 0.66 + Math.cos(now * 53) * q); this.cam.lookAt(this.look.x, 0, this.look.z - (tall ? 1 : 0.5));
      const sd = Math.min(60, D * 0.95), sc = this.sun.shadow.camera; if (Math.abs(sc.right - sd) > 1) { sc.left = -sd; sc.right = sd; sc.top = sd; sc.bottom = -sd; sc.near = 1; sc.far = 170; sc.updateProjectionMatrix(); }
      const sx = Math.round(this.look.x), sz = Math.round(this.look.z); this.sun.target.position.set(sx, 0, sz); this.sun.position.set(sx + 26, 62, sz + 22);
      const Z = s.zone, U = this.wm.uniforms; U.zone.value.set(Z.x, Z.z, Z.r >= MAP_R ? MAP_R + 2.2 : Z.r); if (Z.phase < 6) U.next.value.set(Z.next.x, Z.next.z, Z.next.r); else U.next.value.z = 0; U.eye.value.copy(this.cam.position);

      for (const c in this.crowd) this.crowd[c].begin(); this.balls.begin(); this.flags.begin(); this.jars.begin(); this.stalls.begin(); this.nests.begin(); for (const c of this.extra) c.begin();
      for (const A of s.armies.concat(s.camps)) {
        if (!A.alive) continue; const col = this.colors.get(A);
        const ax = A.px + (A.x - A.px) * f, az = A.pz + (A.z - A.pz) * f;
        if (!A.mob) { this.set(ax, A.wet ? -0.4 : 0, az, Math.sin(now * 2 + A.id) * 0.25 - 0.1, 0.95, 0.95, 0.95, 0, -A.dx * 0.1); this.flags.put(M, col); }
        for (const u of A.units) {
          const x = u.px + (u.x - u.px) * f, z = u.pz + (u.z - u.pz) * f; if (!this.seen(x, z)) continue;
          // Tò he cắm trên que nên di chuyển bằng cách nhún nhảy.
          const run = Math.min(1, u.run / 5), ph = now * (u.k === 'trau' || u.k === 'rong' ? 9 : 13) + u.id * 1.7, hop = Math.abs(Math.sin(ph)) * run, idle = Math.sin(now * 3 + u.id) * 0.03 * (1 - run);
          const full = s.maxHp(A, u.k), hp = Math.max(0, u.hp / full), size = 0.82 + 0.18 * hp, born = Math.min(1, (s.time - u.born) * 4), pop = born < 1 ? born * (1.6 - 0.6 * born) : 1;
          const sq = 1 + (hop - 0.35 * run) * 0.16 + idle, act = u.act > 0 ? Math.sin((0.3 - Math.min(0.3, u.act)) / 0.3 * Math.PI) : 0;
          let y = hop * (u.k === 'rong' ? 0.2 : 0.34) - (u.wet ? 0.3 : 0); if (KINDS[u.k].leap && u.leap > 3.6) y += Math.sin((4 - u.leap) / 0.4 * Math.PI) * 1.5;
          if (u.va == null) u.va = u.ang; let da = u.ang - u.va; da = Math.atan2(Math.sin(da), Math.cos(da)); u.va += da * Math.min(1, dt * 12);
          const w = size * pop / Math.sqrt(sq), lx = Math.sin(u.va) * act * 0.35, lz = Math.cos(u.va) * act * 0.35;
          this.set(x + lx, y, z + lz, u.va + (u.k === 'ca' ? Math.sin(now * 8 + u.id) * 0.18 : 0), w, size * sq * pop, w, run * 0.12 + act * 0.42, Math.sin(ph) * 0.1 * run);
          this.crowd[u.k].put(M, col, (u.hit > 0 ? u.hit * (u.k === 'thuong' ? 1.2 : 4.5) : 0) + (A.drum > 0 ? 0.1 + Math.sin(now * 12) * 0.08 : 0), u.wet ? 0.3 + 0.35 * (1 - hp) + Math.sin(now * 9 + u.id) * 0.08 : 0);
        }
      }
      for (let i = this.melts.length - 1; i >= 0; i--) { // con vừa thua bẹp xuống thành vũng bột
        const m = this.melts[i]; m.t += dt; const g = m.t / 0.7; if (g >= 1) { this.melts.splice(i, 1); continue; }
        const y = Math.max(0.05, 1 - g * 1.6), o = 1 + g * 0.7, e = g > 0.6 ? (1 - g) / 0.4 : 1; this.set(m.x, m.wet ? -0.2 : 0, m.z, m.a, o * e, y * e, o * e); this.crowd[m.k].put(M, m.c, Math.max(0, 0.5 - g * 2), m.wet ? 0.6 : 0);
      }
      for (const p of s.doughs) {
        if (!this.seen(p.x, p.z)) continue; let x = p.x, z = p.z, y = 0.32 + Math.sin(now * 3 + p.id) * 0.07, r = 0.25;
        if (p.by) { const g = Math.min(1, p.t / 0.28), e = g * g; x += (p.by.x - x) * e; z += (p.by.z - z) * e; y += Math.sin(g * Math.PI) * 1.5; r *= 1 - g * 0.5; }
        this.set(x, y, z, p.id, r, r, r); this.balls.put(M, DOUGH[p.c]);
      }
      for (const b of s.shots) { const g = Math.min(1, (b.t + (f - 1) * root.TH.STEP) / b.dur), fire = b.kind !== 'spit' && b.kind !== 'drop', r = b.kind === 'phao' ? 0.6 : fire ? 0.34 : 0.15; const x = b.sx + (b.tx - b.sx) * g, z = b.sz + (b.tz - b.sz) * g; if (!this.seen(x, z)) continue; this.set(x, (fire ? 1.5 : 0.9) + Math.sin(g * Math.PI) * (b.kind === 'phao' ? 4.5 : fire ? 1.2 : 0.8), z, 0, r, r, r); this.balls.put(M, fire ? this.col.setHex(b.kind === 'wave' ? 0x35c4b5 : b.kind === 'phao' ? 0x9a5a2e : 0xff6a1f) : this.colors.get(b.A) || WHITE, b.kind === 'fire' ? 0.35 : 0.12); if (b.kind === 'fire' && Math.random() < 0.5) this.parts.push({ x, y: 1.6, z, vx: 0, vz: 0, vy: 0.5, t: 0, d: 0.3, s: 0.2, c: DOUGH[1], g: 0 }); }
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i]; p.t += dt; if (p.t >= p.d) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
        p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; if (p.g !== 0) p.vy -= 13 * dt; if (p.y < 0.07) { p.y = 0.07; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; }
        const r = p.s * (1 - p.t / p.d * 0.8); this.set(p.x, p.y, p.z, 0, r, r, r); this.balls.put(M, p.c, 0.05);
      }
      for (const c of this.statics) { c.begin(); for (const b of c.list) if (this.seen(b.x, b.z)) { this.set(b.x, 0, b.z, b.rot, b.s, b.s, b.s); c.put(M, WHITE); } c.end(); }
      for (const j of s.jars) if (this.seen(j.x, j.z)) { this.set(j.x, 0, j.z, j.id, 1, 1, 1); this.jars.put(M, WHITE); }
      for (const t of s.stalls) { this.set(t.x, 0, t.z, Math.sin(t.id) * 0.4, 1.15, 1.15, 1.15); this.stalls.put(M, WHITE); }
      for (const o of s.strays) { // chưa có màu đàn nào, đứng nhún gọi người tới đón
        const x = o.px + (o.x - o.px) * f, z = o.pz + (o.z - o.pz) * f; if (!this.seen(x, z)) continue; const h = Math.abs(Math.sin(now * 5 + o.id)); this.set(x, h * 0.3, z, o.ang, 0.9, 0.86 + h * 0.1, 0.9); this.crowd[o.k].put(M, STRAY);
      }
      for (const o of s.pigs) { const x = o.px + (o.x - o.px) * f, z = o.pz + (o.z - o.pz) * f; if (!this.seen(x, z)) continue; const h = Math.sin(now * (o.run > 2 ? 22 : 8) + o.id); this.set(x, Math.abs(h) * 0.18, z, o.ang, 1.1, 1.1, 1.1, 0, h * 0.13); this.pigs.put(M, WHITE, o.tired > 0 ? 0.12 : 0); }
      for (const o of s.gifts) if (this.seen(o.x, o.z)) { const h = Math.sin(now * 3 + o.id); this.set(o.x, 0.12 + h * 0.1, o.z, now * 0.8 + o.id, 1.05, 1.05, 1.05); this.gifts.put(M, WHITE); }
      for (const o of s.drums) if (this.seen(o.x, o.z)) { const on = o.cd <= 0, h = on ? Math.max(0, Math.sin(now * 6 + o.id)) * 0.05 : o.cd > 27 ? 0.2 : 0; this.set(o.x, 0, o.z, 0, 1.15 + h, 1.15 + h, 1.15 + h); this.drums.put(M, WHITE, 0, on ? 0 : 0.55); }
      for (const n of this.nestList) { this.set(n.x, 0, n.z, n.x, 1, 1, 1); this.nests.put(M, WHITE); }
      for (const c in this.crowd) this.crowd[c].end(); this.balls.end(); this.flags.end(); this.jars.end(); this.stalls.end(); this.nests.end(); for (const c of this.extra) c.end();
      for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.t += dt; const g = r.t / r.d; if (g >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); continue; } const e = 1 - (1 - g) * (1 - g); r.m.scale.setScalar(r.r * (0.3 + 0.7 * e)); r.m.material.opacity = 1 - g; }
      this.r.render(this.scene, this.cam);
    }
    project(x, y, z) { this.P.set(x, y, z).project(this.cam); return { x: (this.P.x + 1) / 2 * this.w, y: (1 - this.P.y) / 2 * this.h, on: this.P.z < 1 && Math.abs(this.P.x) < 1.1 && Math.abs(this.P.y) < 1.1 }; }
  }
  root.THV = { View };
})(globalThis);
