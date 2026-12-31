// Đầu óc của các đàn máy. Nút "Tự chạy" của người chơi cũng dùng đúng phần này.
// Mỗi lần nghĩ chỉ đặt hướng chạy (A.dx, A.dz) và có thể bấm lướt, giống hệt những gì người chơi làm được.
(function (root) {
  'use strict';
  const hyp = Math.hypot;

  function go(A, x, z, stop) {
    const dx = x - A.x, dz = z - A.z, d = hyp(dx, dz);
    if (d < (stop || 0.8)) { A.dx = A.dz = 0; return; }
    A.dx = dx / d; A.dz = dz / d;
  }

  // Dùng món đồ đúng lúc nếu đang cầm. Máy kém thì hay quên.
  function use(sim, A, ks) { if (sim.rnd() > 0.15 + A.skill * 0.6) return; for (const k of ks) { const i = A.items.indexOf(k); if (i >= 0) { sim.use(A, i); return; } } }

  function think(sim, A) {
    const Z = sim.zone, N = Z.next, sp = sim.speed(A), skill = A.skill;
    const out = hyp(A.x - Z.x, A.z - Z.z) - (Z.r - A.rad - 1), outNext = hyp(A.x - N.x, A.z - N.z) - Math.max(0, N.r - A.rad - 1);

    // 1. Chạy lụt trước đã.
    if (Z.phase < 6) {
      if (out > 0 && A.raft <= 0) { go(A, N.x, N.z); if (out > 1) use(sim, A, ['be']); if (out > 3 && skill > 0.5) sim.dash(A); A.goal = 'lut'; return; }
      const time = outNext / sp, left = Z.moving ? Z.left * 0.5 : Z.left + 4;
      if (outNext > 0 && time + 3 + skill * 5 > left) { go(A, N.x, N.z); A.goal = 'lut'; return; }
    }

    if (A.items.length === 2 && outNext > 0 && Z.moving) use(sim, A, ['be']); // đầy tay thì dùng bớt để còn nhặt món mới

    // 2. Nhìn quanh xem đàn nào đánh được, đàn nào phải tránh.
    let prey = null, ps = 0, fear = null, fd = 99, touch = null;
    const calm = sim.time < 45;
    for (const B of sim.armies) {
      if (B === A || !B.alive) continue;
      const d = hyp(B.x - A.x, B.z - A.z) - A.rad - B.rad, q = B.power / Math.max(1, A.power);
      if (d < 3) touch = !touch || q < touch.q ? { B, q } : touch;
      if (d < 15 && q > 1.3 && d < fd) { fear = B; fd = d; }
      if (!calm && d < 6 + skill * 12 && q < 0.42 + skill * 0.28) {
        if (B.human && skill < 0.5 && sim.time < 70) continue;
        const s = (1.2 - q) * 20 - d; if (s > ps || !prey) { ps = s; prey = B; }
      }
    }
    if (touch && touch.q < 1.12) { use(sim, A, ['phao', 'keo']); // đang giáp mặt và cân sức: đứng lại đánh cho dồn lực
      if (touch.q < 0.6 && hyp(touch.B.dx, touch.B.dz) > 0.05) go(A, touch.B.x, touch.B.z); else A.dx = A.dz = 0;
      A.goal = 'danh'; return;
    }
    if (fear && fd < 5 + skill * 8 && Z.r > 12) {
      let dx = A.x - fear.x, dz = A.z - fear.z, d = hyp(dx, dz) || 1; dx /= d; dz /= d;
      const cx = N.x - A.x, cz = N.z - A.z, c = hyp(cx, cz) || 1, w = Math.min(1.2, c / Math.max(8, Z.r)); // đừng chạy thẳng ra nước
      dx += cx / c * w; dz += cz / c * w; d = hyp(dx, dz) || 1; A.dx = dx / d; A.dz = dz / d;
      if (fd < 3 && skill > 0.3) sim.dash(A); if (fd < 7) use(sim, A, ['quat', 'keo', 'phao']);
      A.goal = 'ne'; return;
    }
    if (prey) {
      const d = hyp(prey.x - A.x, prey.z - A.z) - A.rad - prey.rad;
      go(A, prey.x, prey.z, A.rad * 0.6 + 1); if (d < 9 && d > 2 && skill > 0.6) sim.dash(A);
      A.goal = 'san'; return;
    }

    // 3. Rảnh thì kiếm quân và bột.
    const safe = (p, m) => hyp(p.x - Z.x, p.z - Z.z) < Z.r - (m || 3) && (!Z.moving || hyp(p.x - N.x, p.z - N.z) < N.r + 6);
    let best = null, bs = -1e9;
    for (const s of sim.stalls) { const d = hyp(s.x - A.x, s.z - A.z); if (d < 45 && safe(s) && (!s.by || s.by === A || s.prog === 0)) { const v = 26 - d * 0.7; if (v > bs) { bs = v; best = { x: s.x, z: s.z, stop: 2 }; } } }
    for (const c of sim.camps) { const d = hyp(c.x - A.x, c.z - A.z); if (d < 30 && safe(c) && c.power * 1.7 < A.power) { const v = 17 - d * 0.7; if (v > bs) { bs = v; best = { x: c.x, z: c.z, stop: A.rad + 1.5 }; } } }
    const want = (list, base, far, stop) => { for (const o of list) { const d = hyp(o.x - A.x, o.z - A.z); if (d < far && safe(o, 4)) { const v = base - d * 0.7; if (v > bs) { bs = v; best = { x: o.x, z: o.z, stop }; } } } };
    want(sim.strays, 15, 26, 0.5); want(sim.pigs, 11, 13, 0.3); if (A.items.length < 2) want(sim.gifts, 13, 26, 0.5); if (A.drum <= 0) want(sim.drums.filter((g) => g.cd <= 0), 9, 18, 0.5);
    for (const j of sim.jars) { const d = hyp(j.x - A.x, j.z - A.z); if (d < 25 && safe(j)) { const v = 9 - d * 0.7; if (v > bs) { bs = v; best = { x: j.x, z: j.z, stop: 0.5 }; } } }
    const D = sim.doughs, n = D.length;
    for (let i = 0; i < 26 && n; i++) {
      const p = D[(sim.rnd() * n) | 0], d = hyp(p.x - A.x, p.z - A.z); if (p.by || d > 34 || !safe(p)) continue;
      let c = 0; for (let j = 0; j < 14; j++) { const q = D[(sim.rnd() * n) | 0]; if (hyp(q.x - p.x, q.z - p.z) < 5) c++; }
      const v = 3 + c * 3 - d * 0.7; if (v > bs) { bs = v; best = { x: p.x, z: p.z, stop: 0.5 }; }
    }
    // Giữ mục tiêu cũ nếu cái mới không hơn rõ, để đàn không chạy lắc qua lắc lại.
    // Mỗi lần nghĩ đàn đi được gần 2 mét, nên tới gần chừng đó là coi như xong, nếu không nó chạy lố rồi lắc tại chỗ.
    const G = A.seekG;
    if (G && safe(G) && sim.time < G.until && hyp(G.x - A.x, G.z - A.z) > Math.max(1.6, G.stop + 0.4) && !(best && bs > G.v + 7)) best = G;
    else if (best) { best.v = bs; best.until = sim.time + 6; A.seekG = best; }
    if (best) go(A, best.x, best.z, best.stop); else go(A, N.x, N.z, 3);
    A.goal = 'nhat';
  }

  root.THAI = { think };
})(globalThis);
