// Cảnh 3D: đảo, nước lụt, các nhân vật tò he, hiệu ứng. Chỉ đọc trạng thái từ sim, không sửa.
(function (root) {
  'use strict';
  const T = THREE, { MAP_R, KINDS, BODY, SKILLS } = root.TH, make = root.THM.make;
  const DOUGH = [0xff5c93, 0xffc21f, 0x35b563, 0x3f8ff2, 0x9a5be0].map((c) => new T.Color(c));
  const WHITE = new T.Color(0xffffff), DUST = new T.Color(0xe2bd83);

  const fx = { time: { value: 0 } };
  // aFx.x âm = làm mờ bằng lưới chấm (không cần xếp thứ tự trong suốt), dùng cho nhà và cây đang che nhân vật của mình.
  const FADE = `if (vFade > 0.01) { vec2 q = mod(floor(gl_FragCoord.xy), 4.0); float a = mod(q.x, 2.0) * 2.0 + mod(q.x + q.y, 2.0), b = mod(floor(q.x * 0.5), 2.0) * 2.0 + mod(floor(q.x * 0.5) + floor(q.y * 0.5), 2.0); if ((a * 4.0 + b + 0.5) / 16.0 < vFade) discard; }`;
  function clay(opt) {
    // Chất bột nếp: hơi bóng. aFx.x = chớp sáng khi trúng đòn, aFx.y = nhão ra vì nước.
    const m = new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.46, metalness: 0, envMapIntensity: 0.42 }, opt || {}));
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTint;\n#ifdef USE_INSTANCING\nattribute vec2 aFx;\n#endif\nvarying float vFade;')
        .replace('#include <color_vertex>', 'vColor = vec4(color, 1.0); vFade = 0.0;\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = mix(color, color * instanceColor.rgb, aTint);\n#endif\n#ifdef USE_INSTANCING\nvColor.rgb = mix(vColor.rgb, vec3(0.75, 0.9, 0.92), aFx.y);\nvColor.rgb = mix(vColor.rgb, vec3(1.6), max(aFx.x, 0.0)); vFade = max(-aFx.x, 0.0);\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '' + FADE + '\n#include <map_fragment>');
      // Viền sáng ngược nắng, tách nhân vật khỏi nền.
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);\noutgoingLight += (diffuseColor.rgb * 0.7 + 0.12) * rim * 0.75;\n#include <opaque_fragment>');
    };
    return m;
  }

  function inkMat() { // nét viền sẫm cùng tông với con vật: vẽ mặt trong của một lớp vỏ phồng ra chút xíu
    return new T.ShaderMaterial({ side: T.BackSide, vertexShader: `attribute vec3 color; attribute float aTint; attribute vec2 aFx; varying vec3 vC; varying float vFade;
      void main(){ vFade = max(-aFx.x, 0.); vec3 c = color;
        #ifdef USE_INSTANCING_COLOR
        c = mix(color, color * instanceColor, aTint);
        #endif
        vC = c * vec3(.2,.13,.24) + vec3(.022,.008,.03); vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vec3 n = normalize((modelViewMatrix * instanceMatrix * vec4(normal, 0.)).xyz); p.xyz += n * (.012 + -p.z * .00085); gl_Position = projectionMatrix * p; }`,
      fragmentShader: 'varying vec3 vC; varying float vFade; void main(){ ' + FADE + ' gl_FragColor = vec4(vC, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  }

  class Crowd { // một loại con, vẽ tất cả trong một lần
    constructor(scene, geo, mat, max, shadow, ink) {
      this.max = max; this.n = 0; const g = geo.clone(); this.fx = new T.InstancedBufferAttribute(new Float32Array(max * 2), 2); this.fx.setUsage(T.DynamicDrawUsage); g.setAttribute('aFx', this.fx);
      this.m = new T.InstancedMesh(g, mat, max); this.m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.m.setColorAt(0, WHITE); this.m.instanceColor.setUsage(T.DynamicDrawUsage);
      this.m.frustumCulled = false; this.m.castShadow = !!shadow; this.m.receiveShadow = !!shadow; this.m.count = 0; scene.add(this.m);
      if (ink) { const o = (this.o = new T.InstancedMesh(g, ink, 1)); o.instanceMatrix = this.m.instanceMatrix; o.instanceColor = this.m.instanceColor; o.frustumCulled = false; o.count = 0; scene.add(o); }
    }
    begin() { this.n = 0; }
    put(mt, color, flash, melt) { if (this.n >= this.max) return; this.m.setMatrixAt(this.n, mt); this.m.setColorAt(this.n, color); this.fx.array[this.n * 2] = flash || 0; this.fx.array[this.n * 2 + 1] = melt || 0; this.n++; }
    end() { this.m.count = this.n; this.m.visible = this.n > 0; if (this.o) { this.o.count = this.n; this.o.visible = this.n > 0; } this.m.instanceMatrix.needsUpdate = this.m.instanceColor.needsUpdate = this.fx.needsUpdate = true; }
  }

  // ---- mặt đất: bốn lớp vẽ tay trộn theo một ảnh phân vùng (đỏ = đất, lục = ruộng nước, lam = sân gạch) ----
  const { FIELDS, ROADS, YARD, inField, onRoad } = root.TH, LAND = MAP_R * 2 + 6;
  function zones(S, col) {
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), k = S / LAND, o = S / 2; g.fillStyle = col.grass; g.fillRect(0, 0, S, S); g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = g.fillStyle = col.dirt; g.lineWidth = 4.2 * k;
    for (const p of ROADS) { g.beginPath(); g.moveTo(o + p[0][0] * k, o + p[0][1] * k); for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(o + p[i][0] * k, o + p[i][1] * k, o + (p[i][0] + p[i + 1][0]) / 2 * k, o + (p[i][1] + p[i + 1][1]) / 2 * k); g.stroke(); }
    for (const [cx, cz, a, nx, nz, w, h] of FIELDS) {
      g.save(); g.translate(o + cx * k, o + cz * k); g.rotate(a); g.fillStyle = col.dirt; g.beginPath(); g.roundRect((-nx * w / 2 - 0.7) * k, (-nz * h / 2 - 0.7) * k, (nx * w + 0.6) * k, (nz * h + 0.6) * k, 1.6 * k); g.fill(); g.fillStyle = col.mud;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { g.beginPath(); g.roundRect((i - nx / 2) * w * k, (j - nz / 2) * h * k, (w - 1.1) * k, (h - 1.1) * k, 1.1 * k); g.fill(); } g.restore();
    }
    g.fillStyle = col.dirt; g.beginPath(); g.arc(o, o, (YARD + 0.9) * k, 0, 7); g.fill(); g.fillStyle = col.brick; g.beginPath(); g.arc(o, o, YARD * k, 0, 7); g.fill(); return c;
  }
  function painted(name) { // ảnh nền nằm sẵn trong js/textures.js
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = { grass: '#4c7d1f', dirt: '#dd9350', brick: '#c9502f', mud: '#75795a' }[name]; g.fillRect(0, 0, 1024, 1024);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = 1000; t.anisotropy = 8; const im = new Image(); im.onload = () => { g.drawImage(im, 0, 0, 1024, 1024); t.needsUpdate = true; }; im.src = root.THT[name]; return t;
  }
  function groundMat() {
    const mk = new T.CanvasTexture(zones(2048, { grass: '#000', dirt: '#f00', mud: '#0f0', brick: '#00f' })); mk.anisotropy = 4;
    const U = { mk: { value: mk }, tG: { value: painted('grass') }, tD: { value: painted('dirt') }, tB: { value: painted('brick') }, tM: { value: painted('mud') }, tm: fx.time };
    const m = new T.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.5 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; uniform sampler2D mk, tG, tD, tB, tM; uniform float tm; float wetK;')
        .replace('#include <map_fragment>', `
          vec2 w = vW; vec3 big = texture2D(tD, w * 0.011).rgb; float mac = clamp((big.g - 0.2) * 2.2, 0.0, 1.0), lum = texture2D(tG, w * 0.21).g;
          vec2 uvM = vec2(w.x, w.y) / ${LAND.toFixed(1)} + 0.5; uvM.y = 1.0 - uvM.y;
          vec3 m = texture2D(mk, uvM + (texture2D(tD, w * 0.09).rg - 0.45) * 0.0035).rgb;
          float shore = smoothstep(${(MAP_R - 9).toFixed(1)}, ${(MAP_R - 2).toFixed(1)}, length(w) + mac * 5.0);
          float d = smoothstep(0.32, 0.62, max(m.r, shore) + (lum - 0.2) * 0.35), f = smoothstep(0.42, 0.6, m.g), b = smoothstep(0.42, 0.55, m.b);
          vec3 g1 = texture2D(tG, w * 0.105).rgb, g2 = texture2D(tG, vec2(w.y, -w.x) * 0.037 + 0.3).rgb;
          vec3 c = mix(g1, g2, 0.38) * mix(vec3(0.95, 1.02, 1.1), vec3(1.75, 1.42, 1.0), mac);
          float edge = smoothstep(0.02, 0.4, max(m.r, m.b)) * (1.0 - d); c *= 1.0 - edge * 0.28;
          vec3 dc = texture2D(tD, w * 0.115).rgb; dc = mix(dc, vec3(dot(dc, vec3(0.4, 0.45, 0.15))) * vec3(1.32, 1.0, 0.56), 0.55) * vec3(0.8, 0.8, 0.74) * (0.8 + mac * 0.3);
          c = mix(c, dc, d); vec2 rip = vec2(sin(w.y * 1.7 + tm), cos(w.x * 1.5 + tm * 0.8)) * 0.006;
          c = mix(c, texture2D(tM, w * 0.075 + rip).rgb * vec3(0.95, 1.12, 1.1) * mix(0.55, 1.0, smoothstep(0.55, 1.0, m.g)), f);
          c = mix(c, texture2D(tB, w / 7.8).rgb * (0.78 + mac * 0.3), b); wetK = f; diffuseColor.rgb = c;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.22, wetK);');
    };
    return m;
  }

  // ---- cỏ và lúa: lay theo gió, rạp ra khi có người đi qua ----
  const crush = { value: Array.from({ length: 16 }, () => new T.Vector3(0, 0, -1)) }, dryU = { value: new T.Vector3(0, 0, 999) };
  function bladeGeo(n, h, spread, wide, root0, tip, ear) {
    const p = [], c = [], a = new T.Color(root0), b = new T.Color(tip), e = new T.Color(ear || tip), R = root.TH.rng(n * 7 + 1);
    const tri = (A, B, C2, ca, cb, cc) => { p.push(...A, ...B, ...C2); for (const q of [ca, cb, cc]) c.push(q.r, q.g, q.b); };
    for (let i = 0; i < n; i++) {
      const t = i / n * 6.283 + R() * 0.7, dx = Math.cos(t), dz = Math.sin(t), H = h * (0.7 + R() * 0.45), r = spread * (0.5 + R() * 0.7), sx = -dz * wide, sz = dx * wide, mid = a.clone().lerp(b, 0.6);
      const x0 = dx * r * 0.2, z0 = dz * r * 0.2, x1 = dx * r * 0.55, z1 = dz * r * 0.55, x2 = dx * r * 1.25, z2 = dz * r * 1.25;
      tri([x0 - sx, 0, z0 - sz], [x0 + sx, 0, z0 + sz], [x1 + sx * 0.8, H * 0.62, z1 + sz * 0.8], a, a, mid); tri([x0 - sx, 0, z0 - sz], [x1 + sx * 0.8, H * 0.62, z1 + sz * 0.8], [x1 - sx * 0.8, H * 0.62, z1 - sz * 0.8], a, mid, mid); tri([x1 - sx * 0.8, H * 0.62, z1 - sz * 0.8], [x1 + sx * 0.8, H * 0.62, z1 + sz * 0.8], [x2, H, z2], mid, mid, b);
      if (ear) tri([x1 * 1.2 - sx * 1.6, H * 0.9, z1 * 1.2 - sz * 1.6], [x1 * 1.2 + sx * 1.6, H * 0.98, z1 * 1.2 + sz * 1.6], [x2 * 1.45, H * 0.72, z2 * 1.45], e, e, e);
    }
    const g = new T.BufferGeometry(), N = new Float32Array(p.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(c), 3)); return g;
  }
  function bladeMat() {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.35, side: T.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tm: fx.time, crush, dryU }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float tm; uniform vec3 crush[16]; uniform vec3 dryU;')
        .replace('#include <begin_vertex>', `vec3 transformed = position; vec3 at = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float hh = position.y; vec2 lean = vec2(sin(tm * 1.6 + at.x * 0.35 + at.z * 0.22), cos(tm * 1.3 + at.z * 0.3)) * 0.13 + 0.05; float down = 0.0;
          for (int i = 0; i < 16; i++) { vec2 v = at.xz - crush[i].xy; float l = length(v), k = 1.0 - smoothstep(crush[i].z * 0.75, crush[i].z + 0.9, l); if (crush[i].z > 0.0) { down = max(down, k); lean += v / max(l, 0.1) * k * 0.5; } }
          if (distance(at.xz, dryU.xy) > dryU.z) down = max(down, 1.15);
          transformed.y *= 1.0 - down * 0.62; transformed.xz += (vec4(lean.x, 0.0, lean.y, 0.0) * instanceMatrix).xz * hh * hh * 1.4;`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    return m;
  }
  function meadow() { // trả về hàm trồng cỏ cho từng trận, chừa chỗ có nhà, ao, gốc cây
    const R = root.TH.rng(77), mat = bladeMat(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), S = new T.Vector3(), col = new T.Color(), cells = new Map();
    const geo = { co1: bladeGeo(9, 0.5, 0.36, 0.075, 0x3c6b1c, 0xa9d14a), co2: bladeGeo(8, 0.8, 0.42, 0.06, 0x3f6d22, 0xd9d873), non: bladeGeo(9, 0.8, 0.34, 0.075, 0x4a8a2c, 0x9fe04f), chin: bladeGeo(9, 0.95, 0.38, 0.075, 0x9c8a2c, 0xf0cf57, 0xffbf33), ma: bladeGeo(6, 0.5, 0.24, 0.06, 0x4f9a34, 0xb4ea62) };
    const fl = new root.THM.Lump(); fl.flat = true; fl.put(new T.CylinderGeometry(0.012, 0.012, 0.4, 4), 0x5a9a3a, 0, new T.Vector3(0, 0.2, 0)); for (let i = 0; i < 5; i++) fl.ball(0xffffff, 0, Math.cos(i * 1.257) * 0.085, 0.42, Math.sin(i * 1.257) * 0.085, 0.07, 0.03, 0.055, [0, -i * 1.257, 0]); fl.ball(0xffc21f, 0, 0, 0.44, 0, 0.045); geo.hoa = fl.done();
    const add = (k, x, z, s, c) => { const id = k + ((x + 200) / 27 | 0) + ',' + ((z + 200) / 27 | 0); let l = cells.get(id); if (!l) cells.set(id, (l = { k, a: [] })); l.a.push([x, z, s, R() * 6.28, c]); };
    for (const [cx, cz, a, nx, nz, w, h] of FIELDS) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const t = R(), k = t < 0.42 ? 'chin' : t < 0.84 ? 'non' : 'ma', st = k === 'ma' ? 0.85 : 0.64, x0 = (i - nx / 2) * w + 0.6, z0 = (j - nz / 2) * h + 0.6;
      for (let u = x0; u < x0 + w - 2.1; u += st) for (let v = z0; v < z0 + h - 2.1; v += st) { const p = u + (R() - 0.5) * 0.2, q = v + (R() - 0.5) * 0.2; add(k, cx + p * Math.cos(a) - q * Math.sin(a), cz + p * Math.sin(a) + q * Math.cos(a), 0.85 + R() * 0.35, col.setHSL(0, 0, 0.84 + R() * 0.16).getHex()); }
    }
    for (let i = 0; i < 15000; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * (MAP_R - 4), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.sin(x * 0.21 + 1) * Math.cos(z * 0.18) + Math.sin(x * 0.07 - z * 0.09) < R() * 1.7 - 0.95 || inField(x, z, 0.4) || onRoad(x, z, 0.25)) continue;
      const f = R(); if (f < 0.055) { const c = [0xffffff, 0xffd94a, 0xff9cc0, 0xc9a2ff][(Math.sin(x * 0.15) * 2 + Math.cos(z * 0.13) * 2 + 4 + R()) % 4 | 0]; for (let n = 0; n < 4; n++) add('hoa', x + (R() - 0.5) * 1.6, z + (R() - 0.5) * 1.6, 0.9 + R() * 0.7, c); } else add(f < 0.3 ? 'co2' : 'co1', x, z, 0.75 + R() * 0.7, col.setHSL(0.2 + R() * 0.06, 0.35 * R(), 0.8 + R() * 0.12).getHex());
    }
    return (scene, blocks) => [...cells.values()].map(({ k, a: every }) => { const a = every.filter((p) => !blocks.some((b) => Math.abs(b.x - p[0]) < b.r && Math.hypot(b.x - p[0], b.z - p[1]) < b.r * 0.95)); const m = new T.InstancedMesh(geo[k], mat, Math.max(1, a.length)); m.count = m.userData.n = a.length; for (let i = a.length - 1; i > 0; i--) { const j = (Math.sin(i * 91.7) * 0.5 + 0.5) * i | 0; [a[i], a[j]] = [a[j], a[i]]; } a.forEach(([x, z, s, r, c], i) => { M.compose(P.set(x, 0, z), Q.setFromEuler(E.set(0, r, 0)), S.set(s, s, s)); m.setMatrixAt(i, M); m.setColorAt(i, col.setHex(c)); }); m.receiveShadow = true; scene.add(m); return m; });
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
            vec3 col = mix(vec3(.12,.62,.62), vec3(.02,.2,.38), deep);
            float r1 = n(q*.42+vec2(t*.5,t*.22)), r2 = n(q*.78-vec2(t*.4,-t*.3));
            col += smoothstep(.56,.62,r1*.55+r2*.45)*.13;
            col += smoothstep(.70,.74,r1*.5+r2*.5)*.22;
            float foam = 1.-smoothstep(.35,.95,e); foam = max(foam, (1.-smoothstep(.0,.28,abs(e-2.1-sin(t*1.7)*.5)))*.6*step(.42,n(q*1.4)));
            c = vec4(mix(col, vec3(.97,1.,.96), foam), mix(.8,.96,deep)+foam*.2);
            c.rgb = mix(c.rgb, fogC, smoothstep(90.,230.,distance(eye.xz,q)));
          } else { c = vec4(.05,.35,.4, .28*smoothstep(-2.4,0.,e)); if (c.a < .002) c = vec4(.86,.1,.36,0.); }
          if (next.z > .2) { float k = abs(distance(q,next.xy)-next.z), a = atan(q.y-next.y,q.x-next.x);
            float cnt = max(6., floor(next.z*6.2832/1.5)), u = (fract(a/6.2832*cnt - t*.5)-.5)*next.z*6.2832/cnt; // chuỗi hạt bột sáng chạy quanh vòng
            float bead = length(vec2(u,k)), l = 1.-smoothstep(.27,.33,bead); c = mix(c, vec4(.45,.02,.2,.85), (1.-smoothstep(.38,.46,bead))*.9); c = mix(c, vec4(1.,.97,.93,1.), l);
            float g = (1.-smoothstep(.0,1.5,k))*.5; c = mix(c, vec4(.86,.1,.36,1.), g*(1.-l)*(1.-c.a*.6)); }
          c.a = clamp(c.a,0.,1.); gl_FragColor = c;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
  }

  const TALL = { da: 5, ngoi: 3.6, tranh: 3.2, rom: 2.6, tre: 4, chuoi: 2 }; // tầm che của từng loại vật, mét
  class View {
    constructor(canvas) {
      const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 0.95;
      this.scene = new T.Scene(); this.scene.background = new T.Color(0x9fd8d3); this.scene.fog = new T.Fog(0x9fd8d3, 95, 240);
      this.cam = new T.PerspectiveCamera(36, 1, 1, 500); this.look = new T.Vector3(); this.dist = 40; this.shake = 0;
      this.sun = new T.DirectionalLight(0xffe0a8, 3.9); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04; this.sun.shadow.radius = 3;
      this.scene.add(this.sun, this.sun.target, new T.HemisphereLight(0xb4d0ff, 0x6f7040, 0.6));
      // Ánh phản chiếu dịu để bột có độ bóng.
      const es = new T.Scene(), sph = new T.Mesh(new T.SphereGeometry(10, 16, 12), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; void main(){ vec3 d = normalize(p); vec3 c = mix(vec3(.62,.42,.26), vec3(.72,.9,1.), smoothstep(-.2,.3,d.y)); c += vec3(3.,2.7,2.2)*smoothstep(.86,.95,dot(d,normalize(vec3(.45,.75,.35)))); gl_FragColor = vec4(c,1.); }' })); es.add(sph);
      const pm = new T.PMREMGenerator(r); this.scene.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
      this.mat = clay(); const ink = (this.ink = inkMat()); this.geo = {}; for (const k in make) this.geo[k] = make[k]();
      const gm = new T.Mesh(new T.CircleGeometry(MAP_R + 3, 96).rotateX(-Math.PI / 2), groundMat()); gm.receiveShadow = true; this.scene.add(gm); this.sowGrass = meadow(); this.grass = [];
      this.mini = zones(300, { grass: '#7fae45', dirt: '#e6bd7e', mud: '#c3cf57', brick: '#cf6a44' });
      const cliff = new T.Mesh(new T.CylinderGeometry(MAP_R + 3, MAP_R + 7, 3, 96, 1, true), new T.MeshStandardMaterial({ color: 0xa06a3c, roughness: 1 })); cliff.position.y = -1.5; this.scene.add(cliff);
      this.wm = water(); this.water = new T.Mesh(new T.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), this.wm); this.water.position.y = 0.32; this.water.renderOrder = 2; this.scene.add(this.water);
      this.crowd = {}; for (const k in KINDS) this.crowd[k] = new Crowd(this.scene, this.geo[k], this.mat, k === 'thuong' ? 4 : k === 'chuot' ? 160 : 48, true, ink);
      const bc = document.createElement('canvas'); bc.width = bc.height = 64; const bg = bc.getContext('2d'), gr = bg.createRadialGradient(32, 32, 4, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(0.55, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); bg.fillStyle = gr; bg.fillRect(0, 0, 64, 64);
      this.blobs = new Crowd(this.scene, new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(bc), transparent: true, depthWrite: false }), 700, false); this.blobs.m.renderOrder = 1;
      this.balls = new Crowd(this.scene, this.geo.vien, this.mat, 900, false, ink);
      this.jars = new Crowd(this.scene, this.geo.chum, this.mat, 60, true, ink); this.stalls = new Crowd(this.scene, this.geo.quay, this.mat, 24, true, ink); this.nests = new Crowd(this.scene, this.geo.hang, this.mat, 16, true);
      this.pigs = new Crowd(this.scene, this.geo.heo, this.mat, 24, true, ink); this.gifts = new Crowd(this.scene, this.geo.gio, this.mat, 48, true, ink); this.drums = new Crowd(this.scene, this.geo.trong, this.mat, 12, true, ink); this.cakes = new Crowd(this.scene, this.geo.banh, this.mat, 40, true, ink); this.extra = [this.pigs, this.gifts, this.drums, this.cakes];
      this.ringG = new T.RingGeometry(0.93, 1, 56).rotateX(-Math.PI / 2); this.rings = []; this.mine = new T.Mesh(this.ringG, new T.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.85, depthWrite: false })); this.mine.renderOrder = 3; this.scene.add(this.mine);
      this.parts = []; this.melts = []; this.statics = [];
      this.M = new T.Matrix4(); this.Q = new T.Quaternion(); this.P = new T.Vector3(); this.S = new T.Vector3(); this.E = new T.Euler(); this.col = new T.Color(); this.lite = 1;
    }
    size(w, h, dpr) { this.w = w; this.h = h; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

    portraits(color) { // ảnh nhân vật, chụp từ chính model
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
      for (const [, c] of all) { c.m.geometry.dispose(); c.m.dispose(); if (c.o) c.o.dispose(); }
      this.size(old.w, old.h, old.d); return out;
    }

    grab(n) { // đọc thẳng điểm ảnh; toDataURL trên canvas WebGL có máy trả về ảnh trống
      const gl = this.r.getContext(), px = new Uint8Array(n * n * 4), c = document.createElement('canvas'); c.width = c.height = n; gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const g = c.getContext('2d'), im = g.createImageData(n, n); this.inked = false;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = ((n - 1 - y) * n + x) * 4, b = (y * n + x) * 4, al = px[a + 3]; for (let j = 0; j < 3; j++) im.data[b + j] = al ? Math.min(255, px[a + j] * 255 / al) : 0; im.data[b + 3] = al; if (al) this.inked = true; }
      g.putImageData(im, 0, 0); return c.toDataURL('image/png');
    }

    load(sim) {
      this.sim = sim; for (const m of this.statics) { this.scene.remove(m.m); if (m.o) this.scene.remove(m.o); m.m.geometry.dispose(); m.m.dispose(); } this.statics = []; this.parts = []; this.melts = [];
      for (const r of this.rings) this.scene.remove(r.m); this.rings = [];
      this.colors = new Map(); for (const A of sim.armies.concat(sim.camps)) this.colors.set(A, new T.Color(A.color));
      const put = (k, list) => { const c = new Crowd(this.scene, this.geo[k], this.mat, Math.max(1, list.length), true, k === 'tre' ? null : this.ink); c.list = list; this.statics.push(c); };
      for (const k of ['rom', 'tre', 'chuoi', 'ngoi', 'tranh', 'da', 'ao']) put(k, sim.blocks.filter((b) => b.type === k));
      for (const m of this.grass) { this.scene.remove(m); m.dispose(); } this.grass = this.sowGrass(this.scene, sim.blocks); this.detail(this.q || 1);
      this.nestList = sim.camps.map((c) => ({ x: c.home.x, z: c.home.z }));
      const P = sim.armies[0]; this.look.set(P.x, 0, P.z); this.dist = 45;
    }
    set(x, y, z, ry, sx, sy, sz, rx, rz) { this.E.set(rx || 0, ry || 0, rz || 0, 'YXZ'); this.Q.setFromEuler(this.E); this.P.set(x, y, z); this.S.set(sx, sy, sz); this.M.compose(this.P, this.Q, this.S); }

    puff(x, z, color, n, up, size) { for (let i = 0; i < n && this.parts.length < 420; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 3.2; this.parts.push({ x, y: 0.6 + Math.random() * 0.5, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (up || 3) + Math.random() * 2.5, t: 0, d: 0.45 + Math.random() * 0.35, s: (size || 0.13) * (0.7 + Math.random() * 0.7), c: color }); } }
    seen(x, z) { return Math.abs(x - this.look.x) < this.dist * Math.max(0.55, 0.62 * this.w / this.h) + 5 && z - this.look.z < this.dist * 0.5 + 6 && this.look.z - z < this.dist * 0.8 + 6; }
    event(e, me) {
      if (e.t === 'hit') { if (this.seen(e.x, e.z) && Math.random() < 0.5) this.puff(e.x, e.z, this.colors.get(e.u.A) || WHITE, 2, 2); }
      else if (e.t === 'die') { const u = e.u; if (this.seen(u.x, u.z)) { this.puff(u.x, u.z, this.colors.get(u.A) || WHITE, 7, 3.5, 0.17); this.melts.push({ k: u.k, x: u.x, z: u.z, a: u.ang, c: this.colors.get(u.A) || WHITE, t: 0, wet: u.wet, b: u.A.me === u ? 1.22 * BODY * u.A.size : 1.22 }); if (u.A.me === u) { this.puff(u.x, u.z, this.colors.get(u.A), 22, 6, 0.3); this.ring(u.x, u.z, 4, u.A.color, 0.5); } } }
      else if (e.t === 'boom') { if (this.seen(e.x, e.z)) { if (e.kind === 'phao') { this.ring(e.x, e.z, 5, 0xffe08a, 0.5); this.puff(e.x, e.z, new T.Color(0x9a5a2e), 26, 7, 0.32); this.shake = 1; } if (e.kind === 'wave') { this.ring(e.x, e.z, 2.8, 0x7ff0e4, 0.4); this.puff(e.x, e.z, new T.Color(0x5fd6cf), 14, 5, 0.2); return; } this.puff(e.x, e.z, DOUGH[1], 7, 4, 0.2); this.puff(e.x, e.z, new T.Color(0xff5a1f), 7, 3, 0.24); this.ring(e.x, e.z, 2.7, 0xff8a2a, 0.35); } }
      else if (e.t === 'cake') { this.puff(e.x, e.z, new T.Color(0x4db455), 8, 4, 0.16); this.ring(e.x, e.z, 2.2, 0x9ff0a8, 0.45); }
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
      else if (e.t === 'skill') {
        const A = e.A; if (!this.seen(e.x, e.z)) return; const col = this.colors.get(A) || WHITE;
        if (e.k === 'ca') { this.ring(e.x, e.z, e.r + 1, 0x7ff0e4, 0.5); this.ring(e.x, e.z, e.r * 0.6, 0xffffff, 0.35); this.puff(e.x, e.z, new T.Color(0x5fd6cf), 26, 5, 0.24); }
        else if (e.k === 'rong') { this.ring(e.x, e.z, e.r + 1.5, 0xff8a2a, 0.55); this.ring(e.x, e.z, e.r * 0.6, 0xffe08a, 0.4); this.puff(e.x, e.z, new T.Color(0xff5a1f), 24, 6, 0.3); this.puff(e.x, e.z, DOUGH[1], 16, 7, 0.24); if (A === me) this.shake = 0.6; }
        else { this.ring(e.x, e.z, A.rad + 1.4, 0xffffff, 0.3); this.puff(e.x, e.z, new T.Color(0xe2bd83), 12, 2, 0.26); this.puff(e.x, e.z, col, 5, 4, 0.16); }
      }
      else if (e.t === 'slam') { if (!this.seen(e.x, e.z)) return; this.ring(e.x, e.z, e.r + 1.2, e.k === 'ho' ? 0xffb347 : 0xe2bd83, 0.4); this.puff(e.x, e.z, new T.Color(0xc99a5e), 20, 4, 0.28); if (e.A === me || Math.hypot(e.x - me.x, e.z - me.z) < 6) this.shake = Math.max(this.shake, 0.55); }
      else if (e.t === 'evolve') { const A = e.A; for (const [r, d] of [[9, 0.9], [6, 0.7], [3, 0.5]]) this.ring(A.x, A.z, r, 0xffc21f, d); for (const c of DOUGH) this.puff(A.x, A.z, c, 9, 8, 0.24); }
      else if (e.t === 'heal') { const u = e.u; if (this.seen(u.x, u.z)) this.parts.push({ x: u.x, y: 1.3, z: u.z, vx: 0, vz: 0, vy: 2.2, t: 0, d: 0.5, s: 0.11, c: new T.Color(0x7dffb0), g: 0 }); }
    }
    ring(x, z, r, color, d) { const m = new T.Mesh(this.ringG, new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false })); m.position.set(x, 0.12, z); m.renderOrder = 3; this.scene.add(m); this.rings.push({ m, r, t: 0, d }); }

    // f: phần lẻ giữa hai bước tính, để chuyển động mượt trên màn hình tần số cao.
    draw(dt, f, focus) {
      const s = this.sim, now = (fx.time.value += dt), M = this.M; f = f == null ? 1 : f;
      const fxp = focus.px + (focus.x - focus.px) * f, fzp = focus.pz + (focus.z - focus.pz) * f, tall = this.h > this.w;
      const want = (tall ? 36 : 25.5) + focus.rad * (tall ? 3.3 : 2.6), k = 1 - Math.exp(-dt * 5);
      this.look.x += (fxp + focus.dx * 2.2 - this.look.x) * k; this.look.z += (fzp + focus.dz * 2.2 - this.look.z) * k; this.dist += (want - this.dist) * (1 - Math.exp(-dt * 1.6));
      this.shake = Math.max(0, this.shake - dt * 2.5); const q = this.shake * this.shake * 0.5, D = this.dist;
      this.cam.position.set(this.look.x + Math.sin(now * 61) * q, D * 0.75, this.look.z + D * 0.66 + Math.cos(now * 53) * q); this.cam.lookAt(this.look.x, 0, this.look.z - (tall ? 1 : 0.5));
      const sd = Math.min(60, D * 0.95), sc = this.sun.shadow.camera; if (Math.abs(sc.right - sd) > 1) { sc.left = -sd; sc.right = sd; sc.top = sd; sc.bottom = -sd; sc.near = 1; sc.far = 170; sc.updateProjectionMatrix(); }
      const sx = Math.round(this.look.x), sz = Math.round(this.look.z); this.sun.target.position.set(sx, 0, sz); this.sun.position.set(sx - 46, 60, sz + 12);
      const Z = s.zone, U = this.wm.uniforms; U.zone.value.set(Z.x, Z.z, Z.r >= MAP_R ? MAP_R + 2.2 : Z.r); if (Z.phase < 6) U.next.value.set(Z.next.x, Z.next.z, Z.next.r); else U.next.value.z = 0; U.eye.value.copy(this.cam.position); dryU.value.copy(U.zone.value);
      s.armies.forEach((A, i) => { if (crush.value[i]) crush.value[i].set(A.x, A.z, A.alive ? A.rad * 0.9 : -1); });

      for (const c in this.crowd) this.crowd[c].begin(); this.balls.begin(); this.blobs.begin(); this.jars.begin(); this.stalls.begin(); this.nests.begin(); for (const c of this.extra) c.begin();
      for (const A of s.armies.concat(s.camps)) {
        if (!A.alive) continue; const col = this.colors.get(A);
        for (const u of A.units) {
          const x = u.px + (u.x - u.px) * f, z = u.pz + (u.z - u.pz) * f; if (!this.seen(x, z)) continue;
          const me1 = A.me === u, big = u.k === 'thuong' ? 1 : me1 ? 1.22 * BODY * A.size : 1.22, br = (me1 ? A.rad * 1.35 : KINDS[u.k].r * 2.1) * (1 - Math.min(0.5, u.lift * 0.14)); this.set(x, 0.05, z, 0, br, 1, br); if (!u.wet) this.blobs.put(M, this.col.setRGB(0.012, 0.008, 0.03).lerp(col, A === focus ? 0.1 : 0.03));
          // Tò he cắm trên que nên di chuyển bằng cách nhún nhảy.
          const run = A.mv ? 0 : Math.min(1, u.run / 5), ph = now * (u.k === 'trau' || u.k === 'rong' ? 9 : 13) + u.id * 1.7, hop = Math.abs(Math.sin(ph)) * run, idle = Math.sin(now * 3 + u.id) * 0.03 * (1 - run);
          const full = s.maxHp(A, u.k), hp = Math.max(0, u.hp / full), size = me1 ? 1 : 0.82 + 0.18 * hp, born = Math.min(1, (s.time - u.born) * 4), pop = born < 1 ? born * (1.6 - 0.6 * born) : 1;
          const sq = 1 + (hop - 0.35 * run) * 0.16 + idle, act = u.act > 0 ? Math.sin((0.3 - Math.min(0.3, u.act)) / 0.3 * Math.PI) : 0;
          let y = hop * (u.k === 'rong' ? 0.2 : 0.34) - (u.wet ? 0.3 : 0); if (me1) { y = y * A.size * 1.3 + u.lift; if (A.mv && this.parts.length < 380) this.parts.push({ x: x + (Math.random() - 0.5) * A.rad, y: 0.3 + u.lift * 0.7 + Math.random(), z: z + (Math.random() - 0.5) * A.rad, vx: 0, vz: 0, vy: 0.6, t: 0, d: 0.35, s: 0.24, c: Math.random() < 0.5 ? DUST : col, g: 0 }); }
          if (u.va == null) u.va = u.ang; let da = u.ang - u.va; da = Math.atan2(Math.sin(da), Math.cos(da)); u.va += da * Math.min(1, dt * 12);
          const spin = A.mv && !A.mv.hop && u.k === 'ga' ? A.mv.t / A.mv.dur * 12.6 : 0, tip = A.mv && !A.mv.hop && u.k === 'trau' ? 0.3 : 0, w = size * big * pop / Math.sqrt(sq), lx = Math.sin(u.va) * act * 0.32 * big, lz = Math.cos(u.va) * act * 0.32 * big;
          this.set(x + lx, y, z + lz, u.va + (u.k === 'ca' ? Math.sin(now * 8 + u.id) * 0.18 : 0) + spin, w, size * big * sq * pop, w, run * 0.12 + act * 0.42 + tip, Math.sin(ph) * 0.1 * run);
          this.crowd[u.k].put(M, col, (u.hit > 0 ? u.hit * (u.k === 'thuong' ? 1.2 : 2.6) : 0) + (A.drum > 0 ? 0.1 + Math.sin(now * 12) * 0.08 : 0), u.wet ? 0.3 + 0.35 * (1 - hp) + Math.sin(now * 9 + u.id) * 0.08 : 0);
        }
      }
      for (let i = this.melts.length - 1; i >= 0; i--) { // con vừa thua bẹp xuống thành vũng bột
        const m = this.melts[i]; m.t += dt; const g = m.t / 0.7; if (g >= 1) { this.melts.splice(i, 1); continue; }
        const y = Math.max(0.05, 1 - g * 1.6), o = 1 + g * 0.7, e = g > 0.6 ? (1 - g) / 0.4 : 1; const mb = m.b || 1; this.set(m.x, m.wet ? -0.2 : 0, m.z, m.a, o * e * mb, y * e * mb, o * e * mb); this.crowd[m.k].put(M, m.c, Math.max(0, 0.5 - g * 2), m.wet ? 0.6 : 0);
      }
      for (const p of s.doughs) {
        if (!this.seen(p.x, p.z)) continue; let x = p.x, z = p.z, y = (p.up == null ? (p.up = inField(p.x, p.z, 0) ? 0.95 : 0.42) : p.up) + Math.sin(now * 3 + p.id) * 0.08, r = 0.3; // trong ruộng thì nổi trên ngọn lúa
        if (p.by) { const g = Math.min(1, p.t / 0.28), e = g * g; x += (p.by.x - x) * e; z += (p.by.z - z) * e; y += Math.sin(g * Math.PI) * 1.5; r *= 1 - g * 0.5; }
        this.set(x, y, z, p.id, r, r, r); this.balls.put(M, DOUGH[p.c]);
      }
      for (const b of s.shots) { const g = Math.min(1, (b.t + (f - 1) * root.TH.STEP) / b.dur), fire = b.kind !== 'spit' && b.kind !== 'drop', r = b.kind === 'phao' ? 0.6 : b.kind === 'wave' ? 0.55 : fire ? 0.4 : 0.27; const x = b.sx + (b.tx - b.sx) * g, z = b.sz + (b.tz - b.sz) * g; if (!this.seen(x, z)) continue; this.set(x, (fire ? 1.5 : 0.9) + Math.sin(g * Math.PI) * (b.kind === 'phao' ? 4.5 : fire ? 1.2 : 0.8), z, 0, r, r, r); this.balls.put(M, fire ? this.col.setHex(b.kind === 'wave' ? 0x35c4b5 : b.kind === 'phao' ? 0x9a5a2e : 0xff6a1f) : this.colors.get(b.A) || WHITE, b.kind === 'fire' ? 0.35 : 0.12); if (b.kind === 'fire' && Math.random() < 0.5) this.parts.push({ x, y: 1.6, z, vx: 0, vz: 0, vy: 0.5, t: 0, d: 0.3, s: 0.2, c: DOUGH[1], g: 0 }); }
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i]; p.t += dt; if (p.t >= p.d) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
        p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; if (p.g !== 0) p.vy -= 13 * dt; if (p.y < 0.07) { p.y = 0.07; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; }
        const r = p.s * (1 - p.t / p.d * 0.8); this.set(p.x, p.y, p.z, 0, r, r, r); this.balls.put(M, p.c, 0.05);
      }
      for (const c of this.statics) { c.begin(); for (const b of c.list) if (this.seen(b.x, b.z)) { 
        const H = TALL[b.type] || 0, dz = b.z - focus.z, hid = H && dz > -1 && dz < H + b.r + focus.rad * 0.8 && Math.abs(b.x - focus.x) < b.r + 1.6 + focus.rad * 0.7; b.f = (b.f || 0) + ((hid ? 0.62 : 0) - (b.f || 0)) * Math.min(1, dt * 7);
        this.set(b.x, 0, b.z, b.rot, b.s, b.s, b.s); c.put(M, WHITE, b.f > 0.02 ? -b.f : 0);
      } c.end(); }
      for (const j of s.jars) if (this.seen(j.x, j.z)) { this.set(j.x, 0, j.z, j.id, 1, 1, 1); this.jars.put(M, WHITE); }
      for (const t of s.stalls) { this.set(t.x, 0, t.z, Math.sin(t.id) * 0.4, 1.15, 1.15, 1.15); this.stalls.put(M, WHITE); }
      for (const o of s.cakes) if (this.seen(o.x, o.z)) { const h = Math.sin(now * 2.6 + o.id); this.set(o.x, 0.15 + h * 0.1, o.z, now * 0.6 + o.id, 0.95, 0.95, 0.95); this.cakes.put(M, WHITE); }
      for (const o of s.pigs) { const x = o.px + (o.x - o.px) * f, z = o.pz + (o.z - o.pz) * f; if (!this.seen(x, z)) continue; const h = Math.sin(now * (o.run > 2 ? 22 : 8) + o.id); this.set(x, Math.abs(h) * 0.18, z, o.ang, 1.1, 1.1, 1.1, 0, h * 0.13); this.pigs.put(M, WHITE, o.tired > 0 ? 0.12 : 0); }
      for (const o of s.gifts) if (this.seen(o.x, o.z)) { const h = Math.sin(now * 3 + o.id); this.set(o.x, 0.12 + h * 0.1, o.z, now * 0.8 + o.id, 1.05, 1.05, 1.05); this.gifts.put(M, WHITE); }
      for (const o of s.drums) if (this.seen(o.x, o.z)) { const on = o.cd <= 0, h = on ? Math.max(0, Math.sin(now * 6 + o.id)) * 0.05 : o.cd > 27 ? 0.2 : 0; this.set(o.x, 0, o.z, 0, 1.15 + h, 1.15 + h, 1.15 + h); this.drums.put(M, WHITE, 0, on ? 0 : 0.55); }
      // Vòng vàng dưới chân để luôn thấy mình ở đâu.
      const own = s.armies[0]; this.mine.visible = own.alive && own.human; if (this.mine.visible) { this.mine.position.set(own.px + (own.x - own.px) * f, 0.13, own.pz + (own.z - own.pz) * f); this.mine.scale.setScalar(own.rad * 1.3 + 0.25); }
      for (const n of this.nestList) { this.set(n.x, 0, n.z, n.x, 1, 1, 1); this.nests.put(M, WHITE); }
      for (const c in this.crowd) this.crowd[c].end(); this.balls.end(); this.blobs.end(); this.jars.end(); this.stalls.end(); this.nests.end(); for (const c of this.extra) c.end();
      for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.t += dt; const g = r.t / r.d; if (g >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); continue; } const e = 1 - (1 - g) * (1 - g); r.m.scale.setScalar(r.r * (0.3 + 0.7 * e)); r.m.material.opacity = 1 - g; }
      this.r.render(this.scene, this.cam);
    }
    // Máy yếu: bớt cỏ và bỏ nét viền, không chỉ giảm độ nét.
    detail(q) { this.q = q; for (const m of this.grass) m.count = Math.ceil(m.userData.n * (q < 0.8 ? 0.4 : q < 0.95 ? 0.7 : 1)); this.ink.visible = q >= 0.8; }
    project(x, y, z) { this.P.set(x, y, z).project(this.cam); return { x: (this.P.x + 1) / 2 * this.w, y: (1 - this.P.y) / 2 * this.h, on: this.P.z < 1 && Math.abs(this.P.x) < 1.1 && Math.abs(this.P.y) < 1.1 }; }
  }
  root.THV = { View };
})(globalThis);
