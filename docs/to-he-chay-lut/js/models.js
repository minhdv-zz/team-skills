// Mọi con tò he và đồ vật đều nặn bằng code từ các cục bột cơ bản, không dùng file model nào.
// Mỗi mẩu có màu riêng; mẩu nào ghi tint > 0 thì ngả theo màu của người chơi.
(function (root) {
  'use strict';
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  const C = { w: 0xfff6e2, y: 0xffc21f, r: 0xe8323c, g: 0x2fa84f, k: 0x2a1a22, p: 0xff7fa8, stick: 0xd9a95c, dark: 0x6b3b2a };

  // Gộp nhiều mẩu thành một lưới duy nhất, để vẽ cả trăm con trong một lần gọi.
  class Lump {
    constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.i = []; }
    put(g, color, tint, pos, rot, scale) {
      const m = new T.Matrix4().compose(pos || V(0, 0, 0), new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0]))), typeof scale === 'number' ? V(scale, scale, scale) : scale || V(1, 1, 1));
      g = g.clone().applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, b = this.p.length / 3, c = new T.Color(color);
      for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(c.r, c.g, c.b); this.t.push(tint || 0); }
      if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(g.index.getX(i) + b); else for (let i = 0; i < P.count; i++) this.i.push(b + i);
      return this;
    }
    ball(color, tint, x, y, z, sx, sy, sz, rot) { return this.put(sx < 0.09 ? S1 : S2, color, tint, V(x, y, z), rot, V(sx, sy == null ? sx : sy, sz == null ? sx : sz)); }
    cone(color, tint, x, y, z, r, h, rot) { return this.put(CO, color, tint, V(x, y, z), rot, V(r, h, r)); }
    tube(color, tint, pts, r0, r1, seg) {
      const cv = new T.CatmullRomCurve3(pts.map((a) => V(...a))), n = seg || 10, g = new T.TubeGeometry(cv, n, 1, 6, false), P = g.attributes.position;
      for (let i = 0; i <= n; i++) { const c = cv.getPointAt(i / n), r = r0 + (r1 - r0) * (i / n); for (let j = 0; j <= 6; j++) { const k = i * 7 + j; P.setXYZ(k, c.x + (P.getX(k) - c.x) * r, c.y + (P.getY(k) - c.y) * r, c.z + (P.getZ(k) - c.z) * r); } }
      this.put(g, color, tint); const e = pts[pts.length - 1], s = pts[0]; this.ball(color, tint, e[0], e[1], e[2], r1); this.ball(color, tint, s[0], s[1], s[2], r0); return this;
    }
    eyes(x, y, z, r, white) { for (const s of [-1, 1]) { if (white !== false) this.ball(0xffffff, 0, s * x, y, z, r); this.ball(C.k, 0, s * x * 1.06, y + r * 0.1, z + r * 0.55, r * 0.62); } return this; }
    stick(h) { this.put(CY, C.stick, 0, V(0, h / 2, 0), null, V(0.045, h, 0.045)); return this; }
    done() {
      // Nướng bóng vào màu: mặt úp và phần thấp tối, ngả tím; đỉnh sáng. Nhìn xa vẫn thấy khối.
      let hi = 0; for (let i = 1; i < this.p.length; i += 3) hi = Math.max(hi, this.p[i]);
      for (let i = 0; i < this.p.length; i += 3) { const up = this.n[i + 1] * 0.5 + 0.5, h = Math.max(0, Math.min(1, this.p[i + 1] / (hi || 1))), f = Math.min(1, (0.3 + 0.7 * Math.pow(up, 0.75)) * (0.72 + 0.36 * h)), s = this.flat ? 1 : f; this.c[i] *= 0.58 + 0.46 * s; this.c[i + 1] *= 0.42 + 0.62 * s; this.c[i + 2] *= 0.62 + 0.42 * s; }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.n), 3));
      g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute('aTint', new T.BufferAttribute(new Float32Array(this.t), 1));
      g.setIndex(this.i); g.computeBoundingSphere(); return g;
    }
  }
  const TILE = new T.SphereGeometry(1, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), LEAF = new T.SphereGeometry(1, 5, 4), S2 = new T.SphereGeometry(1, 12, 8), S1 = new T.SphereGeometry(1, 6, 5), CO = new T.ConeGeometry(1, 1, 9), CY = new T.CylinderGeometry(1, 1, 1, 8);

  // Tất cả quay mặt về +Z, gốc ở chân que tre.
  const make = {
    ga() {
      const L = new Lump().stick(0.5);
      L.ball(C.w, 1, 0, 0.72, 0, 0.34, 0.31, 0.4).ball(C.w, 0.35, 0, 0.66, 0.16, 0.25, 0.23, 0.27);
      L.tube(C.w, 1, [[0, 0.8, 0.2], [0, 1.02, 0.3], [0, 1.16, 0.3]], 0.2, 0.17).ball(C.w, 1, 0, 1.2, 0.3, 0.19);
      for (let i = 0; i < 3; i++) L.ball(C.r, 0, 0, 1.4 - i * 0.03 + (i === 1 ? 0.05 : 0), 0.4 - i * 0.13, 0.05, 0.1, 0.08);
      L.cone(C.y, 0, 0, 1.18, 0.54, 0.07, 0.2, [Math.PI / 2, 0, 0]).ball(C.r, 0, 0, 1.03, 0.47, 0.05, 0.09, 0.05).eyes(0.13, 1.25, 0.41, 0.06);
      [[C.g, 0], [C.y, 0.13], [C.r, -0.13], [C.w, 0.24], [C.w, -0.24]].forEach(([c, x], i) => L.tube(c, i > 2 ? 1 : 0, [[x * 0.5, 0.84, -0.26], [x, 1.18 - Math.abs(x) * 0.5, -0.46], [x * 1.4, 1.12 - Math.abs(x), -0.74], [x * 1.5, 0.86 - Math.abs(x), -0.78]], 0.09, 0.035, 8));
      for (const s of [-1, 1]) L.ball(C.w, 0.7, s * 0.31, 0.75, -0.03, 0.09, 0.19, 0.27, [0.3, 0, 0]).ball(C.y, 0, s * 0.37, 0.76, 0.02, 0.05, 0.09, 0.14, [0.3, 0, 0]);
      return L.done();
    },
    coc() {
      const L = new Lump().stick(0.4);
      L.ball(C.w, 1, 0, 0.62, -0.04, 0.43, 0.31, 0.42, [-0.25, 0, 0]).ball(C.w, 0.15, 0, 0.55, 0.1, 0.36, 0.25, 0.34);
      L.ball(C.w, 1, 0, 0.82, 0.2, 0.36, 0.2, 0.28);
      L.tube(C.k, 0, [[-0.3, 0.8, 0.34], [-0.15, 0.76, 0.47], [0, 0.755, 0.5], [0.15, 0.76, 0.47], [0.3, 0.8, 0.34]], 0.025, 0.025, 10);
      for (const s of [-1, 1]) {
        L.ball(C.w, 1, s * 0.21, 1.0, 0.2, 0.15).ball(C.y, 0, s * 0.215, 1.03, 0.25, 0.125).ball(C.k, 0, s * 0.22, 1.04, 0.345, 0.055, 0.085, 0.04);
        L.ball(C.w, 1, s * 0.42, 0.46, -0.12, 0.16, 0.14, 0.26).ball(C.w, 0.75, s * 0.33, 0.38, 0.3, 0.13, 0.07, 0.16).ball(C.w, 0.75, s * 0.48, 0.36, 0.08, 0.13, 0.06, 0.2);
      }
      [[0.15, 0.89, -0.14], [-0.12, 0.92, -0.05], [0, 0.85, -0.28], [0.3, 0.76, -0.16], [-0.29, 0.77, -0.2], [-0.15, 0.78, -0.36]].forEach((a) => L.ball(C.y, 0, ...a, 0.06));
      return L.done();
    },
    ca() {
      const L = new Lump().stick(0.6);
      L.ball(C.w, 1, 0, 0.95, 0.08, 0.25, 0.32, 0.48).ball(C.w, 0.1, 0, 0.84, 0.14, 0.21, 0.22, 0.4).ball(C.w, 1, 0, 0.97, -0.34, 0.14, 0.18, 0.24);
      for (const s of [-1, 1]) {
        L.ball(C.y, 0, 0, 0.97 + s * 0.17, -0.66, 0.05, 0.13, 0.26, [s * 0.65, 0, 0]);
        L.ball(C.y, 0, s * 0.28, 0.8, 0.12, 0.04, 0.1, 0.2, [0.5, s * -0.5, 0]);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) L.ball(C.w, 0.45, s * (0.235 - i * 0.022), 1.03 - j * 0.15, 0.12 - i * 0.17 - j * 0.07, 0.035, 0.075, 0.08);
        L.tube(C.r, 0, [[s * 0.09, 0.86, 0.5], [s * 0.2, 0.78, 0.6], [s * 0.26, 0.82, 0.68]], 0.025, 0.015, 5);
      }
      L.ball(C.y, 0, 0, 1.27, -0.02, 0.04, 0.14, 0.27, [-0.25, 0, 0]).ball(C.r, 0, 0, 0.9, 0.55, 0.09, 0.07, 0.06).eyes(0.19, 1.03, 0.38, 0.08);
      return L.done();
    },
    trau() {
      const L = new Lump().stick(0.3);
      L.ball(C.w, 1, 0, 0.92, -0.12, 0.52, 0.47, 0.72).ball(C.w, 1, 0, 1.12, 0.22, 0.42, 0.38, 0.4).ball(C.w, 0.4, 0, 0.7, -0.1, 0.42, 0.3, 0.6);
      L.ball(C.w, 1, 0, 1.12, 0.7, 0.3, 0.3, 0.32).ball(C.p, 0.25, 0, 0.98, 0.95, 0.24, 0.18, 0.17);
      for (const s of [-1, 1]) {
        L.ball(C.k, 0, s * 0.1, 1.02, 1.1, 0.045).ball(C.w, 0.8, s * 0.38, 1.16, 0.62, 0.16, 0.07, 0.1, [0, 0, s * -0.4]);
        L.tube(C.w, 0, [[s * 0.18, 1.36, 0.66], [s * 0.55, 1.46, 0.6], [s * 0.72, 1.72, 0.5], [s * 0.56, 1.95, 0.46]], 0.12, 0.035, 9);
        L.ball(C.w, 1, s * 0.3, 0.4, 0.3, 0.17, 0.34, 0.18).ball(C.w, 1, s * 0.3, 0.4, -0.52, 0.18, 0.34, 0.2).ball(C.k, 0, s * 0.3, 0.13, 0.32, 0.17, 0.11, 0.18).ball(C.k, 0, s * 0.3, 0.13, -0.5, 0.17, 0.11, 0.18);
      }
      L.put(new T.TorusGeometry(0.1, 0.03, 6, 12), C.y, 0, V(0, 0.87, 1.09)).eyes(0.17, 1.24, 0.93, 0.075);
      L.tube(C.w, 1, [[0, 1.1, -0.8], [0.12, 0.95, -0.98], [0.1, 0.66, -1.0]], 0.05, 0.04, 6).ball(C.r, 0, 0.1, 0.58, -1.0, 0.09, 0.13, 0.09);
      // Tấm vải thổ cẩm trên lưng.
      L.ball(C.r, 0, 0, 1.12, -0.2, 0.46, 0.31, 0.3).ball(C.y, 0, 0, 1.17, -0.2, 0.42, 0.3, 0.13);
      return L.done();
    },
    ho() {
      const L = new Lump().stick(0.3);
      L.ball(C.w, 1, 0, 0.75, -0.18, 0.36, 0.35, 0.6).ball(C.w, 0.1, 0, 0.64, -0.1, 0.29, 0.27, 0.52).ball(C.w, 1, 0, 0.86, 0.22, 0.34, 0.36, 0.34);
      L.ball(C.w, 1, 0, 1.2, 0.46, 0.39, 0.35, 0.33).ball(C.w, 0, 0, 1.08, 0.72, 0.2, 0.14, 0.14).ball(C.r, 0, 0, 1.16, 0.85, 0.07, 0.05, 0.05);
      for (const s of [-1, 1]) {
        L.ball(C.w, 1, s * 0.29, 1.5, 0.4, 0.13, 0.13, 0.07).ball(C.p, 0, s * 0.29, 1.5, 0.45, 0.075, 0.075, 0.04);
        L.ball(C.w, 0.9, s * 0.23, 0.36, 0.34, 0.14, 0.31, 0.15).ball(C.w, 0, s * 0.23, 0.12, 0.4, 0.15, 0.1, 0.18).ball(C.w, 0.9, s * 0.25, 0.36, -0.52, 0.15, 0.31, 0.18).ball(C.w, 0, s * 0.25, 0.12, -0.46, 0.15, 0.1, 0.18);
        L.tube(C.k, 0, [[s * 0.24, 1.1, 0.74], [s * 0.35, 1.12, 0.66]], 0.028, 0.012, 4).tube(C.k, 0, [[s * 0.27, 1.02, 0.7], [s * 0.36, 1.0, 0.6]], 0.028, 0.012, 4);
        L.cone(C.w, 0, s * 0.09, 0.95, 0.81, 0.035, 0.12, [Math.PI, 0, 0]);
      }
      for (let i = 0; i < 4; i++) { const z = 0.08 - i * 0.2, r = 0.352 - i * i * 0.006; L.tube(C.k, 0, [[-r, 0.78, z], [-r * 0.72, 1.0, z - 0.03], [0, 1.12 - i * 0.012, z - 0.05], [r * 0.72, 1.0, z - 0.03], [r, 0.78, z]], 0.035, 0.035, 10); }
      for (let i = 0; i < 3; i++) L.ball(C.k, 0, 0, 1.52 - i * 0.075, 0.56 + i * 0.07, 0.12 - i * 0.025, 0.025, 0.03, [0.5, 0, 0]);
      L.eyes(0.16, 1.27, 0.72, 0.085);
      L.tube(C.w, 1, [[0, 0.88, -0.72], [0, 1.02, -1.0], [0.12, 1.35, -1.05], [0.22, 1.5, -0.9]], 0.085, 0.07, 8).ball(C.k, 0, 0.23, 1.52, -0.88, 0.09);
      return L.done();
    },
    rong() {
      const L = new Lump().stick(0.55), pts = [], n = 19;
      for (let i = 0; i < n; i++) { const f = i / (n - 1); pts.push([Math.sin(f * 8.2) * 0.62 * (0.35 + f * 0.75), 1.75 - f * 1.05 + Math.sin(f * 9) * 0.16, 0.75 - f * 2.5]); }
      pts.forEach((a, i) => {
        const f = i / (n - 1), r = 0.33 * (1 - f * 0.68); L.ball(C.w, 1, a[0], a[1], a[2], r).ball(C.y, 0, a[0], a[1] - r * 0.32, a[2] + r * 0.1, r * 0.83);
        if (i > 1 && i < n - 1) L.cone(i % 2 ? C.r : C.y, 0, a[0], a[1] + r * 1.08, a[2] - 0.04, r * 0.34, r * 0.95, [-0.45, 0, 0]);
      });
      const e = pts[n - 1]; for (const s of [-1, 0, 1]) L.tube(C.r, 0, [e, [e[0] + s * 0.18, e[1] + 0.15, e[2] - 0.25], [e[0] + s * 0.3, e[1] + 0.32, e[2] - 0.4]], 0.08, 0.02, 5);
      L.ball(C.w, 1, 0, 1.92, 0.95, 0.38, 0.32, 0.38).ball(C.w, 0.8, 0, 1.84, 1.3, 0.25, 0.16, 0.27).ball(C.r, 0, 0, 1.7, 1.24, 0.2, 0.06, 0.24).ball(C.w, 0.8, 0, 1.63, 1.2, 0.2, 0.08, 0.24);
      for (const s of [-1, 1]) {
        L.ball(C.r, 0, s * 0.13, 1.96, 1.47, 0.075).tube(C.y, 0, [[s * 0.16, 2.15, 0.85], [s * 0.26, 2.42, 0.7], [s * 0.42, 2.6, 0.5]], 0.07, 0.03, 6).tube(C.y, 0, [[s * 0.25, 2.38, 0.72], [s * 0.42, 2.42, 0.8]], 0.045, 0.02, 4);
        L.tube(C.r, 0, [[s * 0.2, 1.84, 1.45], [s * 0.5, 1.9, 1.6], [s * 0.66, 2.12, 1.45], [s * 0.86, 2.15, 1.3]], 0.04, 0.015, 8);
        for (let i = 0; i < 4; i++) L.cone(i % 2 ? C.y : C.g, 0, s * (0.36 + i * 0.02), 2.02 - i * 0.17, 0.72 - i * 0.03, 0.1, 0.42, [-1.1, 0, s * -(1.0 + i * 0.2)]);
        L.cone(C.w, 0, s * 0.13, 1.72, 1.47, 0.035, 0.13, [Math.PI, 0, 0]);
      }
      L.eyes(0.2, 2.08, 1.2, 0.1);
      for (const [i, s] of [[4, 1], [6, -1], [11, 1], [13, -1]]) { const a = pts[i]; L.tube(C.w, 1, [a, [a[0] + s * 0.38, a[1] - 0.12, a[2] + 0.1], [a[0] + s * 0.46, a[1] - 0.38, a[2] + 0.22]], 0.1, 0.07, 5).ball(C.y, 0, a[0] + s * 0.47, a[1] - 0.42, a[2] + 0.27, 0.11, 0.07, 0.13); }
      return L.done();
    },
    chuot() {
      const L = new Lump();
      L.ball(0x9a8d80, 0, 0, 0.34, -0.05, 0.29, 0.28, 0.4).ball(0xe9dccb, 0, 0, 0.28, 0.02, 0.23, 0.2, 0.34).ball(0x9a8d80, 0, 0, 0.45, 0.36, 0.21, 0.2, 0.24).ball(C.p, 0, 0, 0.42, 0.62, 0.055);
      for (const s of [-1, 1]) L.ball(0x9a8d80, 0, s * 0.2, 0.66, 0.28, 0.16, 0.16, 0.05).ball(C.p, 0, s * 0.2, 0.66, 0.315, 0.11, 0.11, 0.03).ball(0x6d6259, 0, s * 0.18, 0.08, 0.2, 0.08, 0.07, 0.13).ball(0x6d6259, 0, s * 0.2, 0.08, -0.22, 0.09, 0.07, 0.15);
      L.eyes(0.1, 0.52, 0.53, 0.05, false).tube(C.p, 0, [[0, 0.3, -0.42], [0.12, 0.18, -0.68], [-0.05, 0.22, -0.95], [0.08, 0.4, -1.08]], 0.045, 0.02, 9);
      return L.done();
    },
    thuong() { // thuồng luồng cuộn mình, ngóc đầu khỏi vũng nước
      const L = new Lump(), G = 0x1f8f86, D = 0x14595f, pts = [], n = 26;
      L.ball(0x2fb5b0, 0, 0, 0.02, 0, 2.5, 0.1, 2.5).ball(0xd8f7ee, 0, 0, 0, 0, 2.75, 0.07, 2.75);
      for (let i = 0; i < n; i++) { const f = i / (n - 1), a = f * 9.6 - 1.2, r = 1.75 * (1 - f * 0.72); pts.push(f < 0.72 ? [Math.cos(a) * r, 0.42 + f * 1.5, Math.sin(a) * r] : [Math.cos(a) * r * (1 - (f - 0.72) * 2.6), 1.5 + (f - 0.72) * 7.2, Math.sin(a) * r * (1 - (f - 0.72) * 2.6) + (f - 0.72) * 2]); }
      pts.forEach((p, i) => { const f = i / (n - 1), r = 0.24 + Math.sin(Math.min(1, f * 1.5) * 1.57) * 0.34; L.ball(i % 2 ? G : 0x29a89a, 0, p[0], p[1], p[2], r).ball(0xbfe8a8, 0, p[0], p[1] - r * 0.25, p[2] + r * 0.22, r * 0.86); if (i > 2) L.cone(C.r, 0, p[0], p[1] + r * 1.05, p[2] - 0.12, r * 0.3, r * 0.95, [-0.5, 0, 0]); });
      const [x, y, z] = pts[n - 1]; L.ball(G, 0, x, y + 0.35, z + 0.3, 0.72, 0.56, 0.72).ball(0x29a89a, 0, x, y + 0.22, z + 0.95, 0.5, 0.27, 0.52).ball(C.r, 0, x, y - 0.02, z + 0.9, 0.42, 0.1, 0.46).ball(0xbfe8a8, 0, x, y - 0.17, z + 0.82, 0.42, 0.14, 0.46);
      for (const s of [-1, 1]) {
        L.ball(0xffffff, 0, x + s * 0.36, y + 0.7, z + 0.72, 0.2).ball(C.r, 0, x + s * 0.38, y + 0.72, z + 0.85, 0.12).ball(C.k, 0, x + s * 0.385, y + 0.72, z + 0.93, 0.06).cone(C.w, 0, x + s * 0.27, y - 0.08, z + 1.32, 0.07, 0.3, [Math.PI, 0, 0]);
        for (let i = 0; i < 4; i++) L.cone(i % 2 ? C.y : C.r, 0, x + s * (0.75 + i * 0.05), y + 0.75 - i * 0.28, z + 0.1, 0.16, 0.85, [-0.7, 0, s * -(0.8 + i * 0.3)]);
        L.tube(C.y, 0, [[x + s * 0.4, y + 0.15, z + 1.3], [x + s * 0.95, y + 0.2, z + 1.5], [x + s * 1.3, y + 0.6, z + 1.2]], 0.06, 0.02, 7);
      }
      L.ball(D, 0, x, y + 0.92, z + 0.35, 0.16, 0.12, 0.42); return L.done();
    },
    // ---- đồ vật ----
    heo() { // lợn đất vàng
      const L = new Lump(), Y = 0xffc42a, O = 0xf09a1a; L.ball(Y, 0, 0, 0.6, 0, 0.46, 0.43, 0.56).ball(Y, 0, 0, 0.72, 0.42, 0.35, 0.33, 0.3).ball(O, 0, 0, 0.67, 0.72, 0.17, 0.13, 0.1);
      for (const s of [-1, 1]) L.ball(C.dark, 0, s * 0.07, 0.68, 0.81, 0.035, 0.05, 0.03).cone(O, 0, s * 0.22, 1.05, 0.38, 0.12, 0.24, [0.4, 0, s * -0.4]).ball(O, 0, s * 0.24, 0.17, 0.28, 0.13, 0.19, 0.13).ball(O, 0, s * 0.24, 0.17, -0.3, 0.13, 0.19, 0.13).ball(C.r, 0, s * 0.31, 0.66, 0.58, 0.06, 0.05, 0.04);
      L.eyes(0.15, 0.85, 0.63, 0.06, false).put(new T.BoxGeometry(0.09, 0.03, 0.34), C.dark, 0, V(0, 1.03, -0.05)).tube(O, 0, [[0, 0.72, -0.54], [0.12, 0.85, -0.66], [0, 0.92, -0.7], [-0.06, 0.8, -0.74]], 0.045, 0.03, 8);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) L.ball(i ? C.r : C.g, 0, s * 0.44, 0.62 + (i ? Math.sin(i * 1.57) * 0.1 : 0), -0.08 + (i ? Math.cos(i * 1.57) * 0.1 : 0), 0.05, 0.065, 0.065);
      return L.done();
    },
    banh() { // bánh chưng gói lá dong, buộc lạt, hé một góc nếp
      const L = new Lump(), B = new T.BoxGeometry(1, 1, 1, 3, 1, 3);
      L.put(B, 0x2f8f3e, 0, V(0, 0.36, 0), null, V(1.12, 0.5, 1.12)).put(B, 0x4db455, 0, V(0, 0.62, 0), null, V(1.0, 0.1, 1.0));
      for (const a of [-0.2, 0.2]) L.put(B, 0xffe3a0, 0, V(a, 0.37, 0), null, V(0.07, 0.68, 1.2)).put(B, 0xffe3a0, 0, V(0, 0.37, a), null, V(1.2, 0.68, 0.07));
      L.ball(C.r, 0, 0, 0.74, 0, 0.1, 0.07, 0.1); for (const s of [-1, 1]) L.ball(C.r, 0, s * 0.17, 0.77, 0, 0.13, 0.06, 0.09, [0, 0, s * 0.35]);
      return L.done();
    },
    gio() { // giỏ quà đan tre, nắp lá, nơ đỏ
      const L = new Lump(), g = new T.LatheGeometry([[0, 0], [0.48, 0], [0.66, 0.35], [0.7, 0.62], [0.62, 0.66]].map((a) => new T.Vector2(...a)), 14); L.put(g, 0xd99a45, 0);
      for (const y of [0.16, 0.34, 0.52]) L.put(new T.TorusGeometry(0.53 + y * 0.3, 0.045, 5, 18), 0x9f6426, 0, V(0, y, 0), [Math.PI / 2, 0, 0]);
      L.ball(0x3fae58, 0, 0, 0.64, 0, 0.66, 0.36, 0.66).put(new T.TorusGeometry(0.6, 0.065, 6, 20, Math.PI), C.r, 0, V(0, 0.5, 0), null, V(1.08, 0.92, 1.6)).put(new T.TorusGeometry(0.6, 0.065, 6, 20, Math.PI), C.r, 0, V(0, 0.5, 0), [0, Math.PI / 2, 0], V(1.08, 0.92, 1.6));
      for (const s of [-1, 1]) L.ball(C.r, 0, s * 0.2, 1.12, 0, 0.21, 0.13, 0.1, [0, 0, s * 0.5]); L.ball(C.y, 0, 0, 1.08, 0, 0.1); return L.done();
    },
    trong() { // trống hội trên giá gỗ
      const L = new Lump(), g = new T.LatheGeometry([[0.62, -0.62], [0.78, -0.3], [0.83, 0], [0.78, 0.3], [0.62, 0.62]].map((a) => new T.Vector2(...a)), 20), tilt = [1.05, 0, 0], at = (y) => V(0, 1.12 + Math.cos(1.05) * y, Math.sin(1.05) * y);
      L.put(g, 0xd42a35, 0, at(0), tilt); for (const s of [-1, 1]) L.put(CY, 0xffeecb, 0, at(s * 0.61), tilt, V(0.63, 0.05, 0.63)).put(new T.TorusGeometry(0.64, 0.055, 6, 22), C.y, 0, at(s * 0.59), [1.05 + Math.PI / 2, 0, 0]);
      L.put(CY, C.r, 0, at(0.64), tilt, V(0.2, 0.03, 0.2)); for (const s of [-1, 1]) L.tube(C.dark, 0, [[s * 0.95, 0, 0.55], [s * 0.86, 1.15, 0], [s * 0.95, 0, -0.55]], 0.085, 0.085, 8).tube(C.stick, 0, [[s * 0.35, 1.35, 1.1], [s * 0.62, 1.8, 0.75]], 0.05, 0.05, 4).ball(C.r, 0, s * 0.33, 1.33, 1.14, 0.1);
      return L.done();
    },
    rom() { // cây rơm
      const L = new Lump(), g = new T.LatheGeometry([[1.62, 0], [1.95, 0.35], [2.0, 1.0], [1.72, 1.7], [1.2, 2.45], [0.55, 3.0], [0.16, 3.25], [0, 3.27]].map((a) => new T.Vector2(...a)), 18);
      const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 + Math.sin(a * 9 + P.getY(i) * 2) * 0.03; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } g.computeVertexNormals();
      L.put(g, 0xe9b23c, 0); for (const [y, r] of [[0.62, 1.99], [1.5, 1.83]]) L.put(new T.TorusGeometry(r, 0.07, 6, 26), 0xb97a22, 0, V(0, y, 0), [Math.PI / 2, 0, 0]);
      L.put(CY, C.dark, 0, V(0, 3.5, 0), null, V(0.07, 0.9, 0.07));
      for (let i = 0; i < 16; i++) { const a = i * 0.393; L.cone(i % 2 ? 0xf6cf62 : 0xd79a2c, 0, Math.cos(a) * 1.98, 0.16, Math.sin(a) * 1.98, 0.13, 0.6, [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9]); }
      return L.done();
    },
    tre() { // bụi tre
      const L = new Lump(), R = root.TH.rng(5);
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + R(), d = 0.25 + R() * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 3.6 + R() * 2.2, b = 0.7 + R() * 0.8;
        L.tube(i % 3 ? 0x5fae3e : 0x86bf45, 0, [[x, 0, z], [x * 1.2, h * 0.45, z * 1.2], [x + Math.cos(a) * b * 0.6, h * 0.8, z + Math.sin(a) * b * 0.6], [x + Math.cos(a) * b * 1.7, h, z + Math.sin(a) * b * 1.7]], 0.1, 0.035, 9);
        for (let j = 0; j < 7; j++) { const f = 0.5 + j * 0.08, w = R() * 6.28, q = b * Math.pow(f, 3) * 1.4; L.put(LEAF, j % 2 ? 0x3f9142 : 0x7cc04a, 0, V(x + Math.cos(a) * q + Math.cos(w) * 0.32, h * f, z + Math.sin(a) * q + Math.sin(w) * 0.32), [0.5, -w + Math.PI / 2, 0], V(0.09, 0.03, 0.46)); }
      }
      return L.done();
    },
    chuoi() { // cây chuối
      const L = new Lump(); L.tube(0xb7c56a, 0, [[0, 0, 0], [0.06, 1.0, 0], [0, 2.1, 0.05]], 0.3, 0.17, 7);
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785 + (i % 2) * 0.2, up = i % 2 ? 1.0 : 0.55, g = new T.PlaneGeometry(1, 1, 4, 7), P = g.attributes.position;
        for (let k = 0; k < P.count; k++) { const u = P.getX(k) * 2, v = P.getY(k) + 0.5, w = Math.sin(Math.min(1, v * 1.08 + 0.05) * Math.PI) * 0.36 + 0.03, r = v * 2.0; P.setXYZ(k, u * w, 2.0 + up * r * 1.05 - r * r * 0.5 + Math.abs(u) * w * 0.35, r); }
        const q = g.clone(), id = q.index.array; for (let k = 0; k < id.length; k += 3) { const t = id[k]; id[k] = id[k + 1]; id[k + 1] = t; } g.computeVertexNormals(); q.computeVertexNormals();
        const c = i % 3 ? 0x4fb345 : 0x8ccc4c; L.put(g, c, 0, null, [0, a, 0]); L.put(q, c, 0, V(0, -0.015, 0), [0, a, 0]);
      }
      L.tube(0x7da03a, 0, [[0, 2.0, 0], [0.45, 1.95, 0.2], [0.6, 1.5, 0.28]], 0.05, 0.04, 6).ball(0x9c2f5e, 0, 0.62, 1.12, 0.29, 0.13, 0.24, 0.13);
      for (let i = 0; i < 7; i++) L.ball(C.y, 0, 0.6 + Math.cos(i * 0.9) * 0.16, 1.5 + (i % 2) * 0.13, 0.28 + Math.sin(i * 0.9) * 0.16, 0.06, 0.14, 0.06);
      return L.done();
    },
    ngoi() { // nhà ngói ba gian
      const L = new Lump(), B = new T.BoxGeometry(1, 1, 1);
      L.put(B, 0xb9a88c, 0, V(0, 0.14, 0), null, V(6.3, 0.28, 4.4)).put(B, 0xf3e3bd, 0, V(0, 1.25, -0.25), null, V(5.3, 2.1, 3.1));
      for (const x of [-1.75, 0, 1.75]) { L.put(B, 0x6b3a22, 0, V(x, 1.15, 1.32), null, V(1.25, 1.75, 0.08)); for (const s of [-0.3, 0.3]) L.put(B, x ? 0x2f8f86 : 0xa8482c, 0, V(x + s, 1.15, 1.37), null, V(0.5, 1.55, 0.06)); }
      for (const x of [-2.6, -0.9, 0.9, 2.6]) L.put(CY, 0x7a4528, 0, V(x, 1.2, 1.85), null, V(0.1, 2.0, 0.1));
      for (const s of [-1, 1]) L.put(B, 0x8a2f1e, 0, V(0, 2.72, -0.05 + s * 1.3), [s * 0.56, 0, 0], V(6.3, 0.1, 3.0));
      for (const s of [-1, 1]) for (let r = 0; r < 7; r++) { // ngói xếp từng hàng, mái hơi võng
        const f = r / 6, y = 3.55 - f * 1.5 + f * f * 0.12, z = -0.05 + s * (0.18 + f * 2.35);
        for (let i = 0; i < 15; i++) { const x = (i - 7) * 0.43 * (1 + f * 0.05); L.put(TILE, [0xc4512f, 0xb5452a, 0xd2643a, 0xa93d28][(i * 7 + r * 3) % 4], 0, V(x, y + (i % 2) * 0.025, z), [s * 0.58, 0, 0], V(0.245, 0.13, 0.36)); }
      }
      L.put(CY, 0x8f3220, 0, V(0, 3.68, -0.05), [0, 0, Math.PI / 2], V(0.15, 6.5, 0.15));
      for (const s of [-1, 1]) L.tube(0xe9d3a0, 0, [[s * 3.1, 3.68, -0.05], [s * 3.45, 3.85, -0.05], [s * 3.5, 4.2, -0.05]], 0.14, 0.05, 5).put(new T.CylinderGeometry(0.02, 1.9, 1.35, 3, 1), 0xe8d5aa, 0, V(s * 2.62, 2.75, -0.15), [0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0], V(0.82, 1, 0.08));
      for (const s of [-1, 1]) L.put(CY, C.dark, 0, V(s * 1.75, 2.2, 1.95), null, V(0.02, 0.35, 0.02)).ball(C.r, 0, s * 1.75, 1.9, 1.95, 0.19, 0.23, 0.19).ball(C.y, 0, s * 1.75, 1.66, 1.95, 0.06);
      return L.done();
    },
    tranh() { // nhà tranh vách đất
      const L = new Lump(), B = new T.BoxGeometry(1, 1, 1); L.put(B, 0xc99a62, 0, V(0, 0.95, 0), null, V(4.2, 1.9, 2.9)).put(B, 0x5a3520, 0, V(0.5, 0.85, 1.47), null, V(0.95, 1.55, 0.06)).put(B, 0x7a4c2a, 0, V(-1.1, 1.1, 1.47), null, V(0.8, 0.65, 0.07));
      for (const x of [-2.1, 2.1]) for (const z of [-1.45, 1.45]) L.put(CY, 0x86b04a, 0, V(x, 1, z), null, V(0.09, 2.05, 0.09));
      for (const s of [-1, 1]) for (let r = 0; r < 5; r++) for (let i = 0; i < 13; i++) { const f = r / 4, k = (i * 5 + r * 3) % 4; L.put(CO, [0xe0b04c, 0xcf9a38, 0xeec468, 0xba852e][k], 0, V((i - 6) * 0.42 + (r % 2) * 0.12, 3.05 - f * 1.35, s * (0.25 + f * 1.75)), [s * -0.92 + Math.PI * (s > 0 ? 0 : 0), 0, (k - 1.5) * 0.06], V(0.34, 1.05, 0.2)); }
      L.put(CY, 0xa9772a, 0, V(0, 3.45, 0), [0, 0, Math.PI / 2], V(0.2, 5.5, 0.2)); for (let i = 0; i < 5; i++) L.put(new T.TorusGeometry(0.23, 0.045, 5, 10), 0x7d551c, 0, V((i - 2) * 1.2, 3.45, 0), [0, Math.PI / 2, 0]);
      L.ball(0xa8492c, 0, 1.75, 0.35, 1.95, 0.34, 0.38, 0.34).ball(0x3a5a70, 0, 1.75, 0.66, 1.95, 0.24, 0.06, 0.24); return L.done();
    },
    da() { // cây đa có rễ buông
      const L = new Lump(), R = root.TH.rng(17); L.tube(0x8a6a48, 0, [[0, -0.1, 0], [0.1, 1.6, 0.05], [0, 3.1, 0]], 0.75, 0.42, 8);
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + R() * 0.3; L.tube(0x7a5c3e, 0, [[Math.cos(a) * 1.25, -0.08, Math.sin(a) * 1.25], [Math.cos(a) * 0.6, 0.3, Math.sin(a) * 0.6], [Math.cos(a) * 0.3, 1.4, Math.sin(a) * 0.3]], 0.17, 0.12, 5).tube(0xa58a63, 0, [[Math.cos(a) * 1.5, 3.4, Math.sin(a) * 1.5], [Math.cos(a) * 1.55, 2.2, Math.sin(a) * 1.55], [Math.cos(a) * 1.5, 1.3 + R(), Math.sin(a) * 1.5]], 0.035, 0.02, 4); }
      [[0, 4.7, 0, 1.7], [1.5, 4.0, 0.4, 1.25], [-1.45, 4.1, 0.5, 1.3], [0.3, 4.0, 1.5, 1.25], [-0.3, 4.2, -1.45, 1.35], [1.1, 4.4, -1.1, 1.1], [-1.1, 4.7, -0.7, 1.1]].forEach(([x, y, z, r], n) => {
        L.ball([0x3f8a3a, 0x357a36, 0x4b9a3e][n % 3], 0, x, y, z, r, r * 0.8, r);
        for (let i = 0; i < 34; i++) { const a = R() * 6.28, u = R() * 1.35 - 0.35, q = Math.sqrt(1 - u * u); L.put(LEAF, [0x58ab45, 0x7cc650, 0x3d8b3c, 0x9ad65a][(R() * 4) | 0], 0, V(x + Math.cos(a) * q * r, y + u * r * 0.82, z + Math.sin(a) * q * r), [R() * 0.8, R() * 6.28, R() * 0.8], V(0.3, 0.1, 0.22)); }
      });
      return L.done();
    },
    ao() { // ao sen
      const L = new Lump(), R = root.TH.rng(23), g = new T.CircleGeometry(3.25, 30).rotateX(-Math.PI / 2); L.put(g, 0x2f9aa0, 0, V(0, 0.06, 0)).put(new T.CircleGeometry(2.4, 24).rotateX(-Math.PI / 2), 0x23808d, 0, V(0.1, 0.075, 0));
      for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, r = 3.3 + R() * 0.15, s = 0.26 + R() * 0.2; L.ball([0xb8b0a0, 0x9d968a, 0xcbbfa6][i % 3], 0, Math.cos(a) * r, 0.1, Math.sin(a) * r, s, s * 0.68, s, [0, a, 0]); }
      for (let i = 0; i < 17; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * 2.7, s = 0.3 + R() * 0.28, y = 0.12 + (i % 3) * 0.13; L.ball(i % 2 ? 0x4fae5a : 0x3a9450, 0, Math.cos(a) * d, y, Math.sin(a) * d, s, 0.045, s).ball(0x8fd673, 0, Math.cos(a) * d, y + 0.035, Math.sin(a) * d, s * 0.25, 0.025, s * 0.25); }
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, d = 0.8 + (i % 3) * 0.7, x = Math.cos(a) * d, z = Math.sin(a) * d; L.put(CY, 0x4f9a48, 0, V(x, 0.35, z), null, V(0.035, 0.7, 0.035)); for (let j = 0; j < 7; j++) { const b = j * 0.9; L.ball(j % 2 ? 0xff8fb6 : 0xffc3d6, 0, x + Math.cos(b) * 0.13, 0.83, z + Math.sin(b) * 0.13, 0.085, 0.2, 0.05, [Math.sin(b) * 0.55, -b, -Math.cos(b) * 0.55]); } L.ball(C.y, 0, x, 0.8, z, 0.09); }
      return L.done();
    },
    chum() { // chum sành đựng bột
      const L = new Lump(), g = new T.LatheGeometry([[0, 0], [0.38, 0], [0.55, 0.25], [0.68, 0.62], [0.62, 0.95], [0.42, 1.14], [0.46, 1.24]].map((a) => new T.Vector2(...a)), 16);
      L.put(g, 0xa8492c, 0).put(new T.TorusGeometry(0.45, 0.06, 6, 18), 0xc76a3c, 0, V(0, 1.24, 0), [Math.PI / 2, 0, 0]).put(new T.TorusGeometry(0.665, 0.03, 5, 20), 0x6e2a1b, 0, V(0, 0.75, 0), [Math.PI / 2, 0, 0]);
      [[C.p, -0.16, 0.05], [C.y, 0.17, 0.08], [C.g, 0.0, -0.17], [C.w, 0.02, 0.2]].forEach(([c, x, z]) => L.ball(c, 0, x, 1.26, z, 0.2, 0.17, 0.2)); return L.done();
    },
    quay() { // quầy tò he: thùng gỗ cắm que, che ô giấy
      const L = new Lump(), B = new T.BoxGeometry(1, 1, 1);
      L.put(B, 0x9a5a2e, 0, V(0, 0.5, 0), null, V(1.7, 0.75, 1.0)).put(B, 0xe0a14e, 0, V(0, 0.92, 0), null, V(1.9, 0.12, 1.15)).put(B, C.r, 0, V(0, 0.5, 0.51), null, V(1.3, 0.45, 0.04));
      for (const x of [-0.7, 0.7]) for (const z of [-0.38, 0.38]) L.put(CY, C.dark, 0, V(x, 0.1, z), null, V(0.07, 0.25, 0.07));
      L.put(CY, C.dark, 0, V(0, 2.0, -0.3), null, V(0.055, 2.3, 0.055));
      for (let i = 0; i < 12; i++) { const g = new T.ConeGeometry(1.95, 0.85, 3, 1, true, (i / 12) * Math.PI * 2, Math.PI / 6 + 0.01); L.put(g, i % 2 ? C.y : 0xe5386d, 0, V(0, 3.3, -0.3)); }
      L.ball(C.g, 0, 0, 3.76, -0.3, 0.12);
      [C.p, C.y, C.g, 0x2d7ff0, 0x7a45d6, C.r].forEach((c, i) => { const x = -0.72 + i * 0.29; L.put(CY, C.stick, 0, V(x, 1.2, 0.22), null, V(0.025, 0.55, 0.025)).ball(c, 0, x, 1.5, 0.22, 0.13, 0.15, 0.13).ball(c, 0, x, 1.68, 0.25, 0.085); }); return L.done();
    },
    hang() { // hang chuột
      const L = new Lump(); L.ball(0xa87945, 0, 0, 0.05, 0, 1.5, 0.75, 1.3).ball(0x8d6236, 0, 0.7, 0.05, 0.5, 0.7, 0.42, 0.6).ball(0x2c1a12, 0, 0, 0.3, 0.92, 0.42, 0.36, 0.35);
      for (let i = 0; i < 9; i++) L.cone(0xe2b44c, 0, Math.cos(i * 0.7) * 1.25, 0.4, Math.sin(i * 0.7) * 1.05 - 0.2, 0.07, 0.7, [Math.sin(i) * 0.5, 0, Math.cos(i) * 0.5]); return L.done();
    },
    vien() { return new Lump().ball(C.w, 1, 0, 0, 0, 1, 0.86, 1).done(); },
  };
  root.THM = { make, C, Lump };
})(globalThis);
