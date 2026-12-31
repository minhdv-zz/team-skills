// Đầu óc của các đối thủ máy. Nút "Tự chạy" của người chơi cũng dùng đúng phần này.
// Mỗi lần nghĩ chỉ đặt hướng chạy (A.dx, A.dz), tung chiêu và dùng đồ, giống hệt những gì người chơi làm được.
(function (root) {
  'use strict';
  const hyp = Math.hypot;

  function go(A, x, z, stop) {
    const dx = x - A.x, dz = z - A.z, d = hyp(dx, dz);
    if (d < (stop || 0.8)) { A.dx = A.dz = 0; return; }
    A.dx = dx / d; A.dz = dz / d;
  }
  const turn = (A, dx, dz) => { const d = hyp(dx, dz) || 1; A.dx = dx / d; A.dz = dz / d; };

  // Dùng món đồ đúng lúc nếu đang cầm. Máy kém thì hay quên.
  function use(sim, A, ks) { if (sim.rnd() > 0.1 + A.skill * 0.4) return; for (const k of ks) { const i = A.items.indexOf(k); if (i >= 0) { sim.use(A, i); return; } } }

  function think(sim, A) {
    const { KINDS, SKILLS } = root.TH, me = A.me, K = KINDS[me.k], S = SKILLS[me.k], far = !!K.shot;
    const Z = sim.zone, N = Z.next, sp = sim.speed(A), skill = A.skill, hp = me.hp / sim.maxHp(A, me.k);
    const out = hyp(A.x - Z.x, A.z - Z.z) - (Z.r - 1.5), outNext = hyp(A.x - N.x, A.z - N.z) - Math.max(0, N.r - 2);
    const cast = (to) => { if (A.skCd <= 0 && sim.rnd() < 0.12 + skill * 0.5) sim.skill(A, to); };

    // 1. Chạy lụt trước đã. Vòng cuối khép hẳn thì hết chỗ chạy, chỉ còn đánh.
    if (Z.phase < 6 && !(Z.phase === 5 && Z.r < 5)) {
      if (out > 0 && A.raft <= 0) { go(A, N.x, N.z, 1); if (out > 1) use(sim, A, ['be']); if (out > 3 && S.time) cast(); A.goal = 'lut'; return; }
      const time = outNext / sp, left = Z.moving ? Z.left * 0.5 : Z.left + 4;
      if (outNext > 0 && time + 2 + skill * 4 > left) { go(A, N.x, N.z, 1); A.goal = 'lut'; return; }
    }
    if (A.items.length === 2 && outNext > 0 && Z.moving) use(sim, A, ['be']); // đầy tay thì dùng bớt để còn nhặt món mới

    // 2. Nhìn quanh: ai đánh được, ai phải tránh.
    const mine = sim.might(A), calm = sim.time < 40, tight = Z.r < 16; let prey = null, ps = -1e9, fear = null, fd = 99;
    for (const B of sim.armies) {
      if (B === A || !B.alive || sim.truce(A, B)) continue;
      const d = hyp(B.x - A.x, B.z - A.z) - A.rad - B.rad, q = sim.might(B) / Math.max(1, mine), see = Math.min(6 + skill * 8, 5 + sim.time * 0.045);
      if (d < 12 && q > 1.25 && d < fd) { fear = B; fd = d; }
      if (calm && d > 3.5) continue; if (B.human && skill < 0.5 && sim.time < 60 && d > 3) continue;
      if (d < see && (q < 0.76 + skill * 0.1 || d < 2.5 || tight)) { const s = (1.4 - q) * 14 - d + (B === A.foe ? 4 : 0) + (B.fight > 0 ? 2 : 0); if (s > ps) { ps = s; prey = B; } }
    }
    A.foe = prey;
    const toMid = (w) => { const cx = N.x - A.x, cz = N.z - A.z, c = hyp(cx, cz) || 1; const f = Math.min(1, c / Math.max(7, Z.r)) * w; return [cx / c * f, cz / c * f]; };
    // Yếu hơn hẳn hoặc sắp tan thì chạy, trừ khi vòng đã quá chật hoặc kẻ kia nhanh chân hơn và đã áp sát.
    const threat = fear || (hp < 0.32 && prey && sim.might(prey) > mine * 0.8 ? prey : null);
    if (threat && !tight) {
      const d = hyp(threat.x - A.x, threat.z - A.z) - A.rad - threat.rad, stuck = d < 2 && sim.speed(threat) >= sp && A.skCd > 1;
      if (d < 4 + skill * 7 && !stuck) {
        let dx = (A.x - threat.x), dz = (A.z - threat.z); const l = hyp(dx, dz) || 1, m = toMid(1.1); dx = dx / l + m[0]; dz = dz / l + m[1];
        // Có bánh ở phía thoát thân thì chạy ngang qua đó.
        if (hp < 0.75) for (const c of sim.cakes) { const ex = c.x - A.x, ez = c.z - A.z, e = hyp(ex, ez); if (e < 16 && (ex * dx + ez * dz) > 0) { dx += ex / e; dz += ez / e; break; } }
        turn(A, dx, dz); if (d < 5) { use(sim, A, ['quat', 'keo', 'phao']); if (!S.time) cast(); else if (me.k !== 'ho') cast({ x: A.x + A.dx * 9, z: A.z + A.dz * 9, A: threat, k: 'ga' }); }
        A.goal = 'ne'; return;
      }
    }
    if (prey) {
      const B = prey, dx = B.x - A.x, dz = B.z - A.z, D = hyp(dx, dz) || 1, d = D - A.rad - B.rad, m = toMid(0.7), side = (A.id + Math.floor(sim.time / 2.4)) % 2 ? 1 : -1;
      if (d < 11) use(sim, A, d < 6 ? ['phao', 'keo'] : ['phao']);
      if (far) {
        // Con phun xa giữ khoảng cách và lượn vòng, bị áp sát thì lùi.
        const foeFar = !!KINDS[B.me.k].shot, keep = foeFar ? K.range * 0.8 : K.range * 0.72;
        if (d > K.range * 0.92) go(A, B.x, B.z);
        else if (d < keep && skill > 0.5) turn(A, -dx / D + m[0] - dz / D * side * 0.5, -dz / D + m[1] + dx / D * side * 0.5);
        else if (skill > 0.3) turn(A, -dz / D * side + m[0], dx / D * side + m[1]); else A.dx = A.dz = 0;
        if (!S.time) { if (d < S.area - 1 && (hp < 0.8 || d < 2.5)) cast(); } else if (d < S.reach * 0.9 && d > 1) { if (hp < 0.55 && !foeFar) { const a = Math.atan2(-dx, -dz); cast({ x: A.x + Math.sin(a) * 9, z: A.z + Math.cos(a) * 9, A: B, k: 'ga' }); } else if (sim.might(B) < mine) cast(B.me); }
      } else {
        // Đón đầu một chút để không chạy sau lưng.
        const lead = Math.min(0.6, d / 14) * skill, v = sim.speed(B); if (d > K.range * 0.6) go(A, B.x + B.dx * v * lead, B.z + B.dz * v * lead); else if (hyp(B.dx, B.dz) > 0.05) turn(A, B.dx, B.dz); else A.dx = A.dz = 0;
        if (S.time && d < S.reach * 0.85 && (d > 1.6 || me.k !== 'trau')) cast(B.me);
      }
      A.goal = 'danh'; return;
    }

    // 3. Rảnh thì hồi máu, kiếm bột và đồ.
    const safe = (p, m) => hyp(p.x - Z.x, p.z - Z.z) < Z.r - (m || 3) && (!Z.moving || hyp(p.x - N.x, p.z - N.z) < N.r + 6);
    let best = null, bs = -1e9;
    const want = (list, base, reach, stop) => { for (const o of list) { const d = hyp(o.x - A.x, o.z - A.z); if (d < reach && safe(o)) { const v = base - d * 0.7; if (v > bs) { bs = v; best = { x: o.x, z: o.z, stop }; } } } };
    want(sim.stalls.filter((s) => !s.by || s.by === A || s.prog === 0), 23, 40, 2);
    want(sim.cakes, hp < 0.8 ? 12 + (1 - hp) * 30 : 1, hp < 0.5 ? 45 : 22, 0.4);
    if (hp > 0.45) for (const c of sim.camps) { const d = hyp(c.x - A.x, c.z - A.z); if (d < 26 && safe(c) && (c.boss ? A.power > 300 && hp > 0.7 : true)) { const v = (c.boss ? 20 : 15) - d * 0.7; if (v > bs) { bs = v; best = { x: c.x, z: c.z, stop: far ? K.range * 0.8 : 1 }; } } }
    want(sim.pigs, 10, 12, 0.3); if (A.items.length < 2) want(sim.gifts, 13, 26, 0.5); if (A.drum <= 0) want(sim.drums.filter((g) => g.cd <= 0), 8, 16, 0.5); want(sim.jars, 9, 22, 0.4);
    const D = sim.doughs, n = D.length;
    for (let i = 0; i < 26 && n; i++) {
      const p = D[(sim.rnd() * n) | 0], d = hyp(p.x - A.x, p.z - A.z); if (p.by || d > 34 || !safe(p)) continue;
      let c = 0; for (let j = 0; j < 14; j++) { const q = D[(sim.rnd() * n) | 0]; if (hyp(q.x - p.x, q.z - p.z) < 4) c++; }
      const v = 4 + c * 3 - d * 0.7; if (v > bs) { bs = v; best = { x: p.x, z: p.z, stop: 0.5 }; }
    }
    // Giữ mục tiêu cũ nếu cái mới không hơn rõ, để khỏi chạy lắc qua lắc lại.
    // Mỗi lần nghĩ đi được gần 1,5 mét, nên tới gần chừng đó là coi như xong.
    const G = A.seekG;
    if (G && safe(G) && sim.time < G.until && hyp(G.x - A.x, G.z - A.z) > Math.max(1.3, G.stop + 0.4) && !(best && bs > G.v + 7)) best = G;
    else if (best) { best.v = bs; best.until = sim.time + 5; A.seekG = best; }
    if (best) go(A, best.x, best.z, best.stop); else go(A, N.x, N.z, 3);
    if (me.tgt && me.tgt.A.mob && !far) go(A, me.tgt.x, me.tgt.z, 1.2);
    if (me.tgt && me.tgt.A.boss && S.time) cast(me.tgt);
    A.goal = 'nhat';
  }

  root.THAI = { think };
})(globalThis);
