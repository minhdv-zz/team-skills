// Màn chơi: camera, vẽ khung hình, điều khiển và giao diện.
(function () {
  const G = globalThis.HG, $ = (id) => document.getElementById(id);
  const cv = $('view'), ctx = cv.getContext('2d'), ME = 0, FOE = 1, DT = 0.05;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const V3 = new URLSearchParams(location.search).has('2d') ? null : G.makeView3D($('gl')); // null khi máy không có WebGL: vẽ 2D như cũ
  const TILT = V3 ? V3.S : 1; // Camera nghiêng nên chiều dọc bản đồ bị ép lại.
  const A = (G.app = { sim: null, ai: null, map: null, art: null, state: 'menu', speed: 1, diff: 'normal', sel: new Set(), tile: -1, hover: -1, rallyMode: false, cam: { x: 0, y: 0, z: 40 }, fx: [], goal: 0 });
  let W = 0, H = 0, dpr = 1, acc = 0, prev = 0, minZ = 20, lean = 0, box = null, uiT = 0;

  const ICONS = {
    pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
    on: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9c1.5 2 1.5 4 0 6M20 6c3 4 3 8 0 12"/></svg>',
    off: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/></svg>',
  };
  const img = {};
  const costHtml = (cost) => '<span class="cost">' + Object.keys(cost).map((k) => `<span data-r="${k}" data-n="${cost[k]}"><img src="${img[k]}" alt="${G.RES[k]}">${cost[k]}</span>`).join('') + '</span>';

  // ---- Trận đấu ----
  function newMap(seed) {
    A.map = G.makeMap(seed, innerHeight > innerWidth * 1.05);
    A.sim = new G.Sim(A.map);
    if (V3) V3.setMap(A.map); else A.art = G.paintMap(A.map, Math.min(innerWidth, innerHeight) < 600 ? 66 : 80);
    A.fx = []; A.sel.clear(); A.tile = -1;
    resize(); fit();
  }
  function start(seed, keep) {
    if (!keep && (A.map.seed !== seed || A.map.portrait !== innerHeight > innerWidth * 1.05)) newMap(seed);
    A.sim = new G.Sim(A.map, { gather: [1, G.DIFF[A.diff].gather], truce: G.DIFF[A.diff].peace });
    A.ai = new G.AI(A.sim, FOE, A.diff, seed);
    A.chief = new G.Commander(A.sim, ME, seed); A.chiefMode = 'gather';
    A.fx = []; A.sel.clear(); A.goal = 0; A.siege = false; A.rallyMode = false; acc = 0; attackSaid.base = -99; $('toasts').textContent = '';
    A.state = 'play'; closeTile();
    $('menu').hidden = $('end').hidden = $('pause').hidden = true; $('hud').hidden = false;
    ui(); fit();
    const b = A.sim.players[ME].base;
    if (V3 && minZ >= 34 || V3 && W > 900) { const up = A.map.portrait; A.cam.z = Math.max(44, minZ * 1.4); A.cam.x = b.x + (up ? 0 : 5); A.cam.y = b.y - (up ? 3 : 0); clampCam(); } // Vào trận nhìn gần thành mình, cuộn chuột để xem cả đảo.
    else if (minZ < 34) { A.cam.z = 44; A.cam.x = b.x; A.cam.y = b.y; clampCam(); }
  }
  const newSeed = () => 1 + Math.floor(Math.random() * 999999);
  function menu() { A.state = 'menu'; closeTile(); $('hud').hidden = $('end').hidden = $('pause').hidden = true; $('menu').hidden = false; A.sim = new G.Sim(A.map); A.sel.clear(); A.fx = []; fit(); }
  function pause(on) {
    if (on && A.state === 'play') { A.state = 'pause'; $('pause').hidden = false; $('bResume').focus(); }
    else if (!on && A.state === 'pause') { A.state = 'play'; $('pause').hidden = true; }
  }
  function finish() {
    A.state = 'end';
    const w = A.sim.winner, win = w === ME;
    G.sound.play(win ? 'win' : 'lose');
    const p = A.sim.players, t = $('endTitle');
    t.textContent = win ? 'Thắng trận' : w === 2 ? 'Hòa' : 'Thua trận'; t.className = win ? '' : 'lost';
    $('endLead').textContent = win ? `Thành địch sụp đổ sau ${clock(A.sim.time)}.` : w === 2 ? 'Hai thành sụp cùng lúc.' : `Thành của bạn sụp đổ sau ${clock(A.sim.time)}.`;
    const rows = [['Tài nguyên chở về', 'gathered'], ['Quân đã sinh', 'trained'], ['Hạ được', 'killed'], ['Quân đã mất', 'lost'], ['Lần cắm cờ', 'captured']];
    $('endStat').innerHTML = '<tr><th></th><th>Bạn</th><th>Máy</th></tr>' + rows.map(([n, k]) => `<tr><td>${n}</td><td>${Math.round(p[0].stat[k])}</td><td>${Math.round(p[1].stat[k])}</td></tr>`).join('');
    setTimeout(() => { if (A.state === 'end') { $('end').hidden = false; $('hud').hidden = true; $('bAgain').focus(); } }, 1400);
  }
  const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  // ---- Camera ----
  const narrow = () => W <= 620 && H > 520; // Điện thoại cầm dọc, khớp với @media trong style.css.
  // Khoảng trống phía trên bảng màn đầu; hẹp quá thì để bản đồ nằm sau bảng.
  const above = () => (V3 && innerHeight > innerWidth ? $('menu').firstElementChild.getBoundingClientRect().top : 0);
  function insets() {
    if (A.state === 'menu') return innerWidth > 900 ? { l: Math.round(innerWidth * 0.06) + 440, r: 10, t: 10, b: 10 } : above() > 190 ? { l: 12, r: 12, t: 24, b: innerHeight - above() + 14 } : { l: 0, r: 0, t: 0, b: 0 };
    return narrow() ? { l: 4, r: 4, t: 150, b: 190 } : { l: 10, r: 10, t: 58, b: 122 };
  }
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (V3) V3.resize(W, H, dpr);
    if (!A.map) return;
    const p = whole(); minZ = p.z;
    // Phối cảnh làm tâm nhìn lệch so với tâm bản đồ; nhớ phần lệch để lúc giới hạn camera cộng vào.
    const i = insets(); lean = p.y - (A.map.grid.h / 2 - (i.t - i.b) / 2 / p.z / TILT);
    clampCam();
  }
  // Góc nhìn thấy trọn bản đồ trong phần màn hình không bị giao diện che.
  function whole() {
    const g = A.map.grid, i = insets(), c = { z: Math.min((W - i.l - i.r) / (g.w + 2.2), (H - i.t - i.b) / (g.h + 2) / TILT) };
    c.x = g.w / 2 - (i.l - i.r) / 2 / c.z; c.y = g.h / 2 - (i.t - i.b) / 2 / c.z / TILT;
    if (V3) for (let n = 0; n < 24; n++) {
      V3.look(c);
      const p = [[-1.1, -1, 1], [g.w + 1.1, -1, 1], [-1.1, g.h + 1, -0.3], [g.w + 1.1, g.h + 1, -0.3]].map((q) => V3.project(...q)), xs = p.map((q) => q.x), ys = p.map((q) => q.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      c.z *= Math.min((W - i.l - i.r) / (x1 - x0), (H - i.t - i.b) / (y1 - y0));
      c.x += ((x0 + x1) / 2 - (i.l + W - i.r) / 2) / c.z; c.y += ((y0 + y1) / 2 - (i.t + H - i.b) / 2) / c.z / TILT;
    }
    return c;
  }
  function fit() { resize(); Object.assign(A.cam, whole()); }
  function clampCam() {
    const c = A.cam, g = A.map.grid, i = insets();
    c.z = Math.max(minZ, Math.min(130, c.z));
    const lim = (v, len, size, a, b, k = 1) => { // Giữ bản đồ trong vùng không bị giao diện che.
      const lo = (size / 2 - a) / c.z / k - 3.5, hi = len + 3.5 - (size / 2 - b) / c.z / k;
      return lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v));
    };
    c.x = lim(c.x, g.w, W, i.l, i.r); c.y = lim(c.y - lean, g.h, H, i.t, i.b, TILT) + lean;
  }
  const toWorld = (sx, sy) => V3 ? (V3.look(A.cam), V3.unproject(sx, sy, 0.03)) : ({ x: (sx - W / 2) / A.cam.z + A.cam.x, y: (sy - H / 2) / A.cam.z + A.cam.y });
  const toScreen = (x, y, h = 0) => V3 ? (V3.look(A.cam), V3.project(x, y, h)) : ({ x: (x - A.cam.x) * A.cam.z + W / 2, y: (y - A.cam.y) * A.cam.z + H / 2 });
  function zoomAt(sx, sy, k) {
    const a = toWorld(sx, sy);
    A.cam.z = Math.max(minZ, Math.min(130, A.cam.z * k));
    const b = toWorld(sx, sy);
    A.cam.x += a.x - b.x; A.cam.y += a.y - b.y; clampCam();
  }

  // ---- Vẽ ----
  function hexPath(t, k) { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = G.corner(i); i ? ctx.lineTo(t.x + a[0] * k, t.y + a[1] * k) : ctx.moveTo(t.x + a[0] * k, t.y + a[1] * k); } ctx.closePath(); }
  function drawSprite(kind, team, frame, x, y, scale, flip) {
    const px = A.cam.z * dpr * scale, s = G.sprite(kind, team, frame, px), q = Math.max(24, Math.ceil(px / 16) * 16), w = (s.width / q) * scale;
    if (flip) { ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(s, -w / 2, -w * 0.66, w, w); ctx.restore(); }
    else ctx.drawImage(s, x - w / 2, y - w * 0.66, w, w);
  }
  function bar(x, y, w, f, col) {
    ctx.fillStyle = G.INK; ctx.fillRect(x - w / 2 - 0.03, y - 0.03, w + 0.06, 0.15);
    ctx.fillStyle = col; ctx.fillRect(x - w / 2, y, w * Math.max(0, f), 0.09);
  }

  // Lớp vẽ đè lên cảnh 3D: thanh máu, chữ, vòng tròn, khung chọn.
  function draw3d(al, now) {
    const s = A.sim, T = s.T, goals = new Set(); V3.look(A.cam);
    if (A.sel.size) for (const u of s.units) if (A.sel.has(u.id) && u.order) goals.add(u.order.tile);
    V3.render(A, al, now, { calm, step: DT, goals: [...goals], hint: A.state === 'play' ? hintTile() : -1, pulse: calm ? 0.8 : 0.6 + 0.4 * Math.sin(now / 260) });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.lineJoin = ctx.lineCap = 'round';
    const flat = (t, r, f) => { const h = V3.ground(t); ctx.beginPath(); for (let k = 0; k <= 32; k++) { const a = -1.57 + (6.2832 * f * k) / 32, p = V3.project(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, h + 0.04); k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); } };
    const bar3 = (x, y, h, w, f, col) => { const p = V3.project(x, y, h), k = p.k, th = Math.max(3, 0.085 * k), ww = Math.max(14, w * k); ctx.fillStyle = 'rgba(20,19,27,.85)'; ctx.fillRect(p.x - ww / 2 - 1.5, p.y - 1.5, ww + 3, th + 3); ctx.fillStyle = col; ctx.fillRect(p.x - ww / 2, p.y, ww * Math.max(0, Math.min(1, f)), th); };
    for (const t of T) {
      const b = t.b; if (!b || b.hp <= 0) continue;
      if (b.done < 1) bar3(b.x, b.y + 0.55, 0.1, 0.9, b.done, '#fff');
      else if (b.hp < b.max - 1) bar3(b.x, b.y, V3.topOf(b, s) + 0.12, b.kind === 'base' ? 1.5 : 0.9, b.hp / b.max, G.TEAM[b.team].main);
    }
    for (const u of s.units) if (u.hp < u.max - 0.5 || A.sel.has(u.id)) bar3(u.px + (u.x - u.px) * al, u.py + (u.y - u.py) * al, V3.heightOf(u) + (u.kind === 'cav' ? 1.15 : u.kind === 'beast' ? 0.86 : 0.78) * V3.big, 0.42, u.hp / u.max, G.TEAM[u.team].main);
    A.fx = A.fx.filter((f) => now - f.at < f.len);
    for (const f of A.fx) {
      const k = (now - f.at) / f.len; ctx.globalAlpha = 1 - k * k;
      if (f.t === 'text') { const p = V3.project(f.x, f.y + 1, 1.5 + k * 0.8), z = Math.max(13, 0.34 * p.k); ctx.font = `800 ${z}px Alegreya, sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = z * 0.28; ctx.strokeStyle = G.INK; ctx.fillStyle = f.col; ctx.strokeText(f.s, p.x, p.y); ctx.fillText(f.s, p.x, p.y); }
      else if (f.t === 'ring') { flat({ x: f.x, y: f.y, type: 'grass' }, f.r * (0.3 + 0.7 * k), 1); ctx.strokeStyle = f.col; ctx.lineWidth = (0.1 * (1 - k) + 0.02) * A.cam.z; ctx.stroke(); }
    }
    ctx.globalAlpha = 1; drawBox();
  }
  function drawBox() {
    if (!box) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0); ctx.strokeRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
  }

  function draw(al, now) {
    if (V3) return draw3d(al, now);
    const s = A.sim, T = s.T, c = A.cam, z = c.z * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1c2733'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(z, 0, 0, z, (W / 2 - c.x * c.z) * dpr, (H / 2 - c.y * c.z) * dpr);
    ctx.lineJoin = ctx.lineCap = 'round';
    const a = A.art; ctx.drawImage(a.cv, -a.M, -a.M, a.cv.width / a.P, a.cv.height / a.P);

    // Lãnh thổ: phủ màu nhạt, viền đậm ở biên.
    for (const t of T) if (t.owner >= 0) {
      hexPath(t, 1); ctx.globalAlpha = 0.17; ctx.fillStyle = G.TEAM[t.owner].main; ctx.fill(); ctx.globalAlpha = 1;
    }
    for (const pass of [0, 1]) for (const t of T) if (t.owner >= 0) {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const n = t.nb[k]; if (n >= 0 && T[n].owner === t.owner) continue; const p = G.corner(k), q = G.corner(k + 1); ctx.moveTo(t.x + p[0] * 0.95, t.y + p[1] * 0.95); ctx.lineTo(t.x + q[0] * 0.95, t.y + q[1] * 0.95); }
      ctx.strokeStyle = pass ? G.TEAM[t.owner].main : G.INK; ctx.lineWidth = pass ? 0.07 : 0.13; ctx.stroke();
    }

    const pulse = calm ? 0.8 : 0.6 + 0.4 * Math.sin(now / 260);
    if (A.state === 'play') {
      const h = hintTile();
      if (h >= 0) { hexPath(T[h], 0.84); ctx.fillStyle = `rgba(255,255,255,${pulse * 0.3})`; ctx.fill(); ctx.strokeStyle = G.INK; ctx.lineWidth = 0.17; ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.09; ctx.stroke(); }
    }
    if (A.hover >= 0 && A.state === 'play') { hexPath(T[A.hover], 0.9); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 0.05; ctx.stroke(); }
    if (A.tile >= 0) { hexPath(T[A.tile], 0.9); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.09; ctx.stroke(); }

    // Đích đến của quân đang chọn và cờ tập kết.
    if (A.sel.size) {
      const goals = new Set();
      for (const u of s.units) if (A.sel.has(u.id) && u.order) goals.add(u.order.tile);
      for (const i of goals) { hexPath(T[i], 0.72); ctx.setLineDash([0.18, 0.12]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.06; ctx.stroke(); ctx.setLineDash([]); }
    }
    const items = [];
    for (const t of T) {
      if (t.b) items.push({ y: t.b.kind === 'base' ? t.y + 0.35 : t.y + 0.1, b: t.b });
      if (t.site && t.owner >= 0) items.push({ y: t.y + 0.6, flag: t.owner, x: t.x + 0.62, fy: t.y + 0.45 });
      if (t.cap > 0) items.push({ y: t.y - 1, cap: t });
    }
    if (A.state !== 'menu') { const r = T[s.players[ME].rally]; items.push({ y: r.y + 0.62, flag: ME, x: r.x - 0.6, fy: r.y + 0.5, rally: 1 }); }
    for (const u of s.units) { const x = u.px + (u.x - u.px) * al, y = u.py + (u.y - u.py) * al; items.push({ y, u, x }); }
    items.sort((p, q) => p.y - q.y);

    for (const o of items) {
      if (o.cap) {
        const t = o.cap; ctx.beginPath(); ctx.arc(t.x, t.y, 0.5, -1.57, -1.57 + 6.283); ctx.strokeStyle = 'rgba(20,19,27,.55)'; ctx.lineWidth = 0.15; ctx.stroke();
        ctx.beginPath(); ctx.arc(t.x, t.y, 0.5, -1.57, -1.57 + 6.283 * t.cap); ctx.strokeStyle = G.TEAM[t.capTeam].main; ctx.lineWidth = 0.09; ctx.stroke();
      } else if (o.flag !== undefined) {
        const wv = calm ? 0 : Math.sin(now / 300 + o.x) * 0.03, h = o.rally ? 0.6 : 0.75;
        ctx.beginPath(); ctx.moveTo(o.x, o.fy); ctx.lineTo(o.x, o.fy - h); ctx.strokeStyle = G.INK; ctx.lineWidth = 0.055; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(o.x, o.fy - h); ctx.lineTo(o.x + 0.34, o.fy - h + 0.1 + wv); ctx.lineTo(o.x, o.fy - h + 0.22); ctx.closePath(); ctx.fillStyle = o.rally ? '#fff' : G.TEAM[o.flag].main; ctx.fill(); ctx.lineWidth = 0.035; ctx.stroke();
      } else if (o.b) drawBuilding(o.b, s, now);
      else drawUnit(o.u, o.x, o.y, s, now);
    }

    for (const h of s.shots) {
      const f = Math.min(1, (h.t + al * DT) / h.dur), arc = h.kind === 'rock' ? 1.3 : 0.35, at = (g) => [h.x0 + (h.x1 - h.x0) * g, h.y0 + (h.y1 - h.y0) * g - Math.sin(g * Math.PI) * arc];
      const p = at(f);
      if (h.kind === 'rock') { ctx.beginPath(); ctx.arc(p[0], p[1], 0.11, 0, 6.3); ctx.fillStyle = '#a9a7a4'; ctx.fill(); ctx.strokeStyle = G.INK; ctx.lineWidth = 0.04; ctx.stroke(); }
      else { const q = at(Math.max(0, f - 0.12)); ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(p[0], p[1]); ctx.strokeStyle = G.INK; ctx.lineWidth = 0.07; ctx.stroke(); ctx.strokeStyle = '#fff4d0'; ctx.lineWidth = 0.028; ctx.stroke(); }
    }
    drawFx(now);
    drawBox();
  }
  function drawBuilding(b, s, now) {
    if (b.hp <= 0) return; // Thành đã sập thì chỉ còn khói bụi.
    const p = s.players[b.team], sc = b.kind === 'base' ? 1.15 : 1;
    const shake = !calm && s.time - b.hurt < 0.15 ? Math.sin(now / 12) * 0.03 : 0;
    if (b.done < 1) {
      ctx.globalAlpha = 0.45; drawSprite(b.kind, b.team, 1, b.x, b.y, sc); ctx.globalAlpha = 1;
      bar(b.x, b.y + 0.5, 0.9, b.done, '#fff');
      return;
    }
    drawSprite(b.kind, b.team, b.kind === 'base' ? p.level : 1, b.x + shake, b.y, sc);
    if (b.hp < b.max - 1) bar(b.x, b.y - (b.kind === 'base' ? 1.95 : 1.05), b.kind === 'base' ? 1.5 : 0.9, b.hp / b.max, G.TEAM[b.team].main);
  }
  function drawUnit(u, x, y, s, now) {
    const S = u.kind === 'beast' ? 0.95 : u.kind === 'worker' ? 0.72 : 0.86;
    ctx.fillStyle = 'rgba(20,19,27,.32)'; ctx.beginPath(); ctx.ellipse(x, y, 0.2, 0.08, 0, 0, 6.3); ctx.fill();
    if (A.sel.has(u.id)) { ctx.beginPath(); ctx.ellipse(x, y, 0.29, 0.15, 0, 0, 6.3); ctx.strokeStyle = G.INK; ctx.lineWidth = 0.1; ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.055; ctx.stroke(); }
    const moving = Math.hypot(u.x - u.px, u.y - u.py) > 0.004, fr = moving && Math.floor(u.walk * 5) % 2 ? 1 : 0;
    const since = s.time - u.atk, lunge = G.UNITS[u.kind].range < 1.5 && since < 0.16 ? 0.1 * u.face : 0;
    drawSprite(u.kind, u.team, fr, x + lunge, y - (fr ? 0.035 : 0), S, u.face < 0);
    if (s.time - u.hit < 0.09) { ctx.globalAlpha = 0.6; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y - 0.25, 0.15, 0, 6.3); ctx.fill(); ctx.globalAlpha = 1; }
    if (u.load) ctx.drawImage(img['_' + G.BUILD[u.job.kind].res], x - 0.15, y - 0.86, 0.3, 0.3);
    if (u.hp < u.max - 0.5 || A.sel.has(u.id)) bar(x, y - (u.kind === 'cav' ? 1.1 : 0.98), 0.42, u.hp / u.max, G.TEAM[u.team].main);
  }

  function drawFx(now) {
    A.fx = A.fx.filter((f) => now - f.at < f.len);
    for (const f of A.fx) {
      const k = (now - f.at) / f.len;
      ctx.globalAlpha = 1 - k * k;
      if (f.t === 'text') {
        ctx.font = '800 0.32px Alegreya, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 0.09; ctx.strokeStyle = G.INK; ctx.fillStyle = f.col;
        const y = f.y - k * 0.7; ctx.strokeText(f.s, f.x, y); ctx.fillText(f.s, f.x, y);
      } else if (f.t === 'ring') {
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.3 + 0.7 * k), 0, 6.3); ctx.strokeStyle = f.col; ctx.lineWidth = 0.1 * (1 - k) + 0.02; ctx.stroke();
      } else for (let i = 0; i < f.n; i++) {
        const a = i * 2.4 + f.x, r = f.r * k * (0.5 + (i % 3) * 0.25);
        ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.7 - k * 0.2, f.d * (1 - k * 0.6), 0, 6.3); ctx.fillStyle = f.col; ctx.fill(); ctx.strokeStyle = G.INK; ctx.lineWidth = 0.025; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  const attackSaid = { base: -99 };
  function events(now) {
    if (A.chief.mode !== A.chiefMode) {
      A.chiefMode = A.chief.mode;
      if (A.chief.stance === 'auto' && A.chiefMode === 'attack') toast('Quân kéo sang đánh địch', 'good');
      if (A.chiefMode === 'retreat') toast('Quân yếu thế, đang lui về');
    }
    const s = A.sim, add = (o) => A.fx.push({ at: now, len: 500, ...o });
    for (const e of s.events) {
      if (e.t === 'deposit') { if (e.team === ME) { add({ t: 'text', s: '+' + e.n, x: e.x + (Math.random() - 0.5), y: e.y - 1, col: { food: '#ffe08a', wood: '#e8b57a', stone: '#dcdcdc' }[e.res], len: 1000 }); G.sound.play('deposit'); } }
      else if (e.t === 'capture') {
        add({ t: 'ring', x: e.x, y: e.y, r: 1.7, col: G.TEAM[e.team].main, len: 600 });
        if (e.site) toast((e.team === ME ? 'Đã chiếm ' : 'Địch chiếm ') + G.SITES[e.site].name, e.team === ME ? 'good' : 'bad');
        if (e.team === ME) G.sound.play('capture');
      } else if (e.t === 'die') add({ t: 'puff', x: e.x, y: e.y - 0.15, r: 0.45, d: 0.1, n: 6, col: G.TEAM[e.team].light });
      else if (e.t === 'boom') { add({ t: 'puff', x: e.x, y: e.y, r: 0.6, d: 0.13, n: 7, col: '#b9b2a4' }); G.sound.play('boom'); }
      else if (e.t === 'raze') {
        add({ t: 'puff', x: e.x, y: e.y, r: 1.3, d: 0.22, n: 14, col: '#8a8278', len: 1100 }); G.sound.play('boom');
        if (e.team === ME && e.kind !== 'base') toast('Mất ' + G.BUILD[e.kind].name, 'bad');
      } else if (e.t === 'trained' || e.t === 'levelup') {
        if (e.team === ME) { G.sound.play(e.t); if (e.t === 'levelup') toast('Thành lên cấp ' + s.players[ME].level, 'good'); }
      } else if (e.t === 'basehit') { if (e.team === ME && s.time - attackSaid.base > 12) { attackSaid.base = s.time; toast('Thành đang bị đánh', 'bad'); G.sound.play('alarm'); } }
      else if (e.t === 'build') { if (e.team === ME) G.sound.play('build'); }
      else if (e.t === 'end') finish();
      else G.sound.play(e.t);
    }
    s.events.length = 0;
    if (!A.siege && s.time > G.SIEGE_TIME) { A.siege = true; toast('Tường thành hai bên bắt đầu mục, công trình dễ vỡ dần', 'bad'); }
  }

  // ---- Mục tiêu dẫn dắt ----
  const has = (k) => A.sim.T.some((t) => t.b && t.b.team === ME && t.b.kind === k);
  const GOALS = [
    { b: 'Xây trại gỗ', s: 'Chọn ô rừng có viền trắng, trong đất của bạn.', ok: () => has('lumber'), tile: () => spot('lumber') },
    { b: 'Xây ruộng', s: 'Chọn ô đồng cỏ. Gần thành thì phu chở về nhanh hơn.', ok: () => has('farm'), tile: () => spot('farm') },
    { b: 'Sinh 3 quân', s: 'Bấm loại quân ở thanh dưới.', ok: () => A.sim.players[ME].stat.trained >= 3 },
    { b: 'Mở rộng đất', s: 'Ở chế độ Tự động, quân tự đi cắm cờ. Có thêm đất thì xây thêm nhà.', ok: () => A.sim.players[ME].stat.captured >= 1 },
    { b: 'Chiếm một địa danh', s: 'Ở chế độ Tự động, đủ đông thì quân tự đi hạ gấu đá canh giữ. Chiếm được thì cả quân mạnh lên.', ok: () => A.map.sites.some((i) => A.sim.T[i].owner === ME), tile: () => A.map.sites.slice().sort((a, b) => dHome(a) - dHome(b))[0] },
    { b: 'Phá thành địch', s: 'Ở chế độ Tự động, đủ mạnh thì quân tự kéo sang. Muốn đánh ngay thì bấm Tổng tấn công. Máy bắn đá phá thành tốt nhất.', ok: () => false },
  ];
  const dHome = (i) => A.sim.flow(A.sim.players[ME].tile).d[i];
  function spot(kind) {
    let best = -1; const behind = V3 ? A.sim.T[A.sim.players[ME].tile].nb[4] : -1, far = (i) => dHome(i) + (i === behind ? 1.5 : 0); // Ô ngay sau thành bị thành che nên để gợi ý sau cùng.
    for (const t of A.sim.T) if (t.owner === ME && !t.b && !t.river && !t.site && t.type === G.BUILD[kind].on && (best < 0 || far(t.i) < far(best))) best = t.i;
    return best;
  }
  function hintTile() { const g = GOALS[A.goal]; return g.tile ? g.tile() : -1; }

  // ---- Giao diện ----
  function toast(text, cls) {
    const box = $('toasts');
    for (const d of box.children) if (d.textContent === text) return;
    const d = document.createElement('div'); d.textContent = text; if (cls) d.className = cls;
    box.append(d); while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => d.remove(), 2600);
  }
  function run(c, good) { const e = A.sim.cmd(ME, c); if (e) { toast(e, 'bad'); G.sound.play('no'); } else G.sound.play(good || 'tap'); ui(); return !e; }

  function buildUi() {
    for (const k of ['food', 'wood', 'stone', 'pop']) { img[k] = G.icon(k, 34); const i = new Image(); i.src = img[k]; img['_' + k] = i; }
    for (const k of G.TRAIN) img[k] = G.icon(k, 52);
    for (const k in G.BUILD) img[k] = G.icon(k, 48);
    $('res').innerHTML = ['food', 'wood', 'stone'].map((k) => `<div title="${G.RES[k]}"><img src="${img[k]}" alt="${G.RES[k]}"><span id="r_${k}">0</span></div>`).join('') + `<div title="Số quân / chỗ ở"><img src="${img.pop}" alt="Quân"><span id="r_pop">0</span></div>`;
    $('castle').innerHTML = '<div id="queue">' + '<button><u></u></button>'.repeat(G.QUEUE_MAX) + '</div><button id="up"><u></u><span class="n"></span><span class="c"></span></button>';
    $('train').innerHTML = G.TRAIN.map((k, i) => `<button class="unit" data-k="${k}" title="${G.UNITS[k].note}"><kbd>${i + 1}</kbd><img class="u" src="${img[k]}" alt=""><b>${G.UNITS[k].name}</b>${costHtml(G.UNITS[k].cost)}</button>`).join('');
    $('tools').innerHTML = '<button id="bAll" title="Phím A">Chọn cả quân</button><button id="bRally" title="Quân mới sinh sẽ đi tới cờ (phím R)">Dời cờ hẹn</button>';
    $('train').onclick = (e) => { const b = e.target.closest('.unit'); if (b) run({ type: 'train', kind: b.dataset.k }); };
    $('queue').onclick = (e) => { const b = e.target.closest('button'); if (b) run({ type: 'cancel', index: [...$('queue').children].indexOf(b) }); };
    $('up').onclick = () => run({ type: 'upgrade' }, 'build');
    $('stance').onclick = (e) => { const b = e.target.closest('button'); if (b) setStance(b.dataset.s); };
    $('bAll').onclick = selectAll; $('bRally').onclick = rallyMode;
    $('bPause').innerHTML = ICONS.pause; $('bPause').onclick = () => pause(true); $('bResume').onclick = () => pause(false); $('bQuit').onclick = menu;
    const snd = () => ($('bSound').innerHTML = G.sound.on ? ICONS.on : ICONS.off); snd();
    $('bSound').onclick = A.toggleSound = () => { G.sound.toggle(); snd(); };
    $('bSpeed').onclick = () => { A.speed = A.speed === 1 ? 2 : 1; $('bSpeed').textContent = A.speed + '×'; };
    $('diff').insertAdjacentHTML('beforeend', Object.keys(G.DIFF).map((k) => `<label><input type="radio" name="d" value="${k}" ${k === A.diff ? 'checked' : ''}><span>${G.DIFF[k].name}</span></label>`).join(''));
    const note = () => ($('diffNote').textContent = G.DIFF[A.diff].note); note();
    $('diff').onchange = (e) => { A.diff = e.target.value; note(); };
    $('bStart').onclick = () => start(A.map.seed); $('bNew').onclick = () => newMap(newSeed());
    $('bAgain').onclick = () => start(newSeed()); $('bSame').onclick = () => start(A.map.seed, true); $('bHome').onclick = menu;
    const touch = matchMedia('(pointer: coarse)').matches;
    $('keys').innerHTML = (touch
      ? [['Chạm quân', 'chọn cả nhóm quanh đó'], ['Chạm ô', 'xây, hoặc điều quân đang chọn'], ['Kéo', 'di chuyển bản đồ'], ['Chụm', 'phóng to, thu nhỏ']]
      : [['Kéo chuột trái', 'khoanh chọn quân'], ['Chuột phải', 'điều quân tới ô'], ['Kéo chuột phải', 'di chuyển bản đồ'], ['Cuộn', 'phóng to, thu nhỏ'], ['1 2 3 4', 'sinh quân'], ['Q W E', 'tự động, thủ nhà, tổng tấn công'], ['A', 'chọn cả quân'], ['R', 'dời cờ hẹn'], ['Esc', 'bỏ chọn'], ['Phím cách', 'tạm dừng']]
    ).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  }
  const set = (el, v) => { if (el.textContent !== v) el.textContent = v; };
  function markCosts(root) { const r = A.sim.players[ME].res; root.querySelectorAll('[data-r]').forEach((e) => e.classList.toggle('no', r[e.dataset.r] < +e.dataset.n)); }

  function ui() {
    const s = A.sim, p = s.players[ME];
    for (const k in p.res) set($('r_' + k), String(Math.floor(p.res[k])));
    const pop = s.popOf(ME), cap = s.capOf(ME); set($('r_pop'), pop + '/' + cap); $('r_pop').style.color = pop >= cap ? 'var(--lack)' : '';
    set($('clock'), clock(s.time)); $('clock').classList.toggle('siege', s.time > G.SIEGE_TIME);
    document.querySelectorAll('.unit').forEach((b) => b.classList.toggle('off', pop >= cap || p.queue.length >= G.QUEUE_MAX || !s.canPay(ME, G.UNITS[b.dataset.k].cost)));
    [...$('queue').children].forEach((b, i) => {
      const k = p.queue[i] || '';
      if (b.dataset.k !== k) { b.dataset.k = k; b.disabled = !k; b.title = k ? 'Bấm để hủy và lấy lại tài nguyên' : ''; b.querySelector('img')?.remove(); if (k) b.insertAdjacentHTML('beforeend', `<img src="${img[k]}" alt="${G.UNITS[k].name}">`); }
      b.firstChild.style.transform = `scaleY(${i === 0 && k ? p.prog : 0})`;
    });
    const up = $('up'), next = G.LEVELS[p.level + 1], key = p.level + (p.up > 0 ? 'u' : '');
    if (up.dataset.key !== key) {
      up.dataset.key = key;
      up.querySelector('.n').textContent = p.up > 0 ? 'Đang nâng thành' : next ? 'Lên cấp ' + (p.level + 1) : 'Thành cấp 3';
      up.querySelector('.c').innerHTML = next && !(p.up > 0) ? costHtml(next.cost) : '';
      up.title = next ? `Chỗ ở ${next.cap} quân, sinh quân nhanh hơn, tường dày hơn` : '';
    }
    up.firstChild.style.transform = `scaleX(${p.up > 0 ? 1 - p.up / next.time : 0})`;
    markCosts($('cmd'));
    $('bRally').classList.toggle('on', A.rallyMode);
    for (const b of $('stance').children) { const on = b.dataset.s === A.chief.stance; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }

    while (A.goal < GOALS.length - 1 && GOALS[A.goal].ok()) A.goal++;
    if ($('goal').dataset.g !== String(A.goal)) { const g = GOALS[A.goal]; $('goal').dataset.g = A.goal; $('goal').innerHTML = `<i>${A.goal + 1}/${GOALS.length}</i><b>${g.b}</b><span>${g.s}</span>`; }

    const cnt = {}; let n = 0;
    const alive = new Set();
    for (const u of s.units) if (A.sel.has(u.id)) { cnt[u.kind] = (cnt[u.kind] || 0) + 1; alive.add(u.id); n++; }
    A.sel = alive;
    const sk = JSON.stringify(cnt), sel = $('sel');
    if (sel.dataset.k !== sk) {
      sel.dataset.k = sk; sel.hidden = !n;
      if (n) {
        sel.innerHTML = `<div class="who">${G.TRAIN.filter((k) => cnt[k]).map((k) => `<span><img src="${img[k]}" alt="${G.UNITS[k].name}">${cnt[k]}</span>`).join('')}</div><small>${matchMedia('(pointer: coarse)').matches ? 'Chạm ô để điều tay' : 'Chuột phải để điều tay, xong 8 giây quân lại tự lo'}</small><button data-a="home">Rút về thành</button><button data-a="none">Bỏ chọn</button>`;
        sel.querySelector('[data-a=home]').onclick = () => { A.chief.take(A.sel); run({ type: 'move', ids: [...A.sel], tile: p.tile, mode: 'move' }, 'order'); };
        sel.querySelector('[data-a=none]').onclick = () => { A.sel.clear(); ui(); };
      }
    }
    if (A.tile >= 0) tilePanel();
  }

  function openTile(i) { A.tile = i; $('tile').dataset.k = ''; tilePanel();
    if (narrow()) { // Màn hẹp: trượt bản đồ lên để bảng không che ô vừa chọn.
      const t = A.sim.T[i], over = toScreen(t.x, t.y).y + A.cam.z - parseFloat($('tile').style.top) + 6;
      if (over > 0) A.cam.y += over / A.cam.z / TILT;
    }
  }
  function closeTile() { A.tile = -1; $('tile').hidden = true; }
  function tilePanel() {
    const s = A.sim, t = s.T[A.tile], el = $('tile'), mine = t.owner === ME;
    const canBuild = mine && !t.b && !t.site && !t.river && ['grass', 'forest', 'hills'].includes(t.type);
    const key = [A.tile, t.owner, t.b ? t.b.id + (t.b.done < 1 ? 'c' : '') : '', canBuild, A.sel.size > 0].join();
    if (el.dataset.k !== key) {
      el.dataset.k = key; el.hidden = false;
      const d = G.TERRAIN[t.type];
      let title = d.name, text = d.note || '', acts = '';
      if (t.river) { title = 'Khúc sông'; text = 'Lội qua rất chậm, không xây được.'; }
      if (t.site) { title = G.SITES[t.site].name; text = G.SITES[t.site].note; }
      if (t.b) {
        const b = t.b; title = b.kind === 'base' ? (b.team === ME ? 'Thành của bạn' : 'Thành địch') : G.BUILD[b.kind].name;
        text = b.kind === 'base' ? (b.team === ME ? 'Mất thành là thua trận. Quân đứng cạnh được hồi máu.' : 'Phá sập để thắng trận.') : b.done < 1 ? 'Đang xây.' : b.kind === 'tower' ? 'Tự bắn địch ở gần.' : `Phu chở ${G.RES[G.BUILD[b.kind].res].toLowerCase()} về thành, đường ngắn thì nhanh.`;
        if (b.team === FOE && b.kind !== 'base') text = 'Công trình của địch.';
      } else if (!t.site && !t.river && !mine && G.passable(t)) text = (t.owner === FOE ? 'Đất của địch. ' : 'Đất chưa có chủ. ') + 'Đưa quân tới đứng 3 giây để cắm cờ. ' + (d.note || '');
      else if (canBuild) text = text || 'Đất trống, xây được.';
      if (A.sel.size && G.passable(t)) acts += '<button class="act" data-a="go"><b>Đưa quân tới đây</b></button>';
      if (canBuild) for (const k in G.BUILD) if (!G.BUILD[k].on || G.BUILD[k].on === t.type) acts += `<button class="act" data-b="${k}"><img class="b" src="${img[k]}" alt=""><b>${G.BUILD[k].name}</b>${costHtml(G.BUILD[k].cost)}</button>`;
      if (t.b && t.b.team === ME && t.b.kind !== 'base') acts += '<button class="act" data-a="raze"><b>Dỡ bỏ, không hoàn tài nguyên</b></button>';
      el.innerHTML = `<button class="x" aria-label="Đóng">×</button><h2>${title}</h2><p>${text}</p>${acts}`;
      el.querySelector('.x').onclick = closeTile;
      el.querySelectorAll('.act').forEach((b) => (b.onclick = () => {
        const tile = A.tile;
        if (b.dataset.b) { if (run({ type: 'build', kind: b.dataset.b, tile }, 'build')) closeTile(); }
        else if (b.dataset.a === 'go') { order(tile); closeTile(); }
        else if (b.dataset.a === 'raze' && run({ type: 'raze', tile })) closeTile();
      }));
    }
    markCosts(el); placeTile();
  }
  function placeTile() {
    const el = $('tile'); if (A.tile < 0 || el.hidden) return;
    const t = A.sim.T[A.tile], h = el.offsetHeight, dock = $('dock').offsetHeight + 18;
    if (narrow()) { el.style.top = Math.max(8, H - dock - h) + 'px'; return; }
    // Khung giao diện đã thụt vào vùng an toàn (tai thỏ), nên tọa độ tính theo khung đó.
    const hud = $('hud').getBoundingClientRect(), HW = hud.width;
    const p = toScreen(t.x, t.y), r = A.cam.z * 1.1, w = el.offsetWidth; p.x -= hud.left;
    if (H <= 520) { // Điện thoại nằm ngang: bảng cao hết màn, nằm phía đối diện ô đang chọn.
      el.style.top = '8px'; el.style.left = (p.x > HW / 2 ? 8 : HW - w - 8) + 'px'; return;
    }
    const x = p.x + r + w < HW - 8 ? p.x + r : p.x - r - w;
    el.style.left = Math.max(8, x) + 'px'; el.style.top = Math.max(62, Math.min(H - dock - h, p.y - h / 2)) + 'px';
  }

  // ---- Điều khiển ----
  function setStance(v) { if (v !== A.chief.stance) A.chiefMode = 'gather'; A.chief.setStance(v); G.sound.play('order'); toast({ auto: 'Quân tự động', hold: 'Quân giữ quanh cờ hẹn', attack: 'Tổng tấn công' }[v], 'good'); ui(); }
  function order(tile) {
    A.chief.take(A.sel);
    if (run({ type: 'move', ids: [...A.sel], tile, mode: 'attack' }, 'order')) { const t = A.sim.T[tile]; A.fx.push({ t: 'ring', at: performance.now(), len: 420, x: t.x, y: t.y, r: 0.9, col: '#fff' }); }
  }
  function selectAll() { A.sel = new Set(A.sim.soldiers(ME).map((u) => u.id)); closeTile(); G.sound.play('tap'); if (!A.sel.size) toast('Bạn chưa có quân', 'bad'); ui(); }
  function rallyMode() { A.rallyMode = !A.rallyMode; if (A.rallyMode) toast('Chọn ô để quân mới sinh tập hợp'); ui(); }
  // Chọn theo vị trí trên màn hình, vì quân và nhà có chiều cao. at: ngang tầm ngực quân.
  const at = (u) => toScreen(u.x, V3 ? u.y : u.y - 0.22, V3 ? V3.heightOf(u) + 0.3 : 0);
  function unitAt(sx, sy, px, list) { let b = null, bd = px; for (const u of list) { const p = at(u), d = Math.hypot(p.x - sx, p.y - sy); if (d < bd) { bd = d; b = u; } } return b; }
  function tileAt(sx, sy) {
    const w = toWorld(sx, sy), i = A.map.grid.pick(w.x, w.y), g = A.sim.T[i];
    if (V3 && !(g && g.owner === ME && !g.b)) { // Bấm trúng thân thành hay tháp thì tính là ô của nó, không phải ô bị che phía sau.
      let hit = -1, near = -1e9;
      for (const t of A.sim.T) if (t.b && (t.b.kind === 'base' || t.b.kind === 'tower')) {
        const p = toScreen(t.x, t.y), q = toScreen(t.x, t.y, V3.topOf(t.b, A.sim) * 0.8);
        if (Math.abs(sx - p.x) < p.k * (t.b.kind === 'base' ? 0.55 : 0.3) && sy < p.y && sy > q.y && t.y > near) { hit = t.i; near = t.y; }
      }
      if (hit >= 0) return hit;
    }
    return i;
  }

  let lastTap = { id: 0, at: 0 };
  function tap(sx, sy, touch, add) {
    const i = tileAt(sx, sy), s = A.sim;
    if (A.rallyMode) { if (i >= 0 && run({ type: 'rally', tile: i }, 'order')) { A.rallyMode = false; ui(); } return; }
    const u = unitAt(sx, sy, Math.max(0.36 * A.cam.z, touch ? 20 : 0), s.soldiers(ME));
    if (u) {
      const now = performance.now(), twice = lastTap.id === u.id && now - lastTap.at < 350;
      lastTap = { id: u.id, at: now };
      if (!twice && !add && A.sel.has(u.id) && i >= 0) { openTile(i); G.sound.play('tap'); return; } // Chọn lần nữa thì mở ô bên dưới.
      if (!add) A.sel.clear();
      for (const v of s.soldiers(ME)) if (v === u || (twice && v.kind === u.kind) || (touch && !twice && Math.hypot(v.x - u.x, v.y - u.y) < 1.1)) A.sel.add(v.id);
      closeTile(); G.sound.play('tap'); ui(); return;
    }
    if (i < 0) { closeTile(); return; }
    const t = s.T[i];
    const foe = unitAt(sx, sy, 0.5 * A.cam.z, s.units.filter((v) => v.team !== ME)) || (t.b && t.b.team === FOE);
    if (A.sel.size && G.passable(t) && (foe || t.owner !== ME)) { order(i); closeTile(); return; }
    if (A.tile === i) closeTile(); else { openTile(i); G.sound.play('tap'); }
  }

  const ptr = new Map(); let pinch = 0;
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    G.sound.wake(); if (A.state !== 'play') return;
    cv.setPointerCapture(e.pointerId);
    ptr.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, btn: e.button, touch: e.pointerType === 'touch', moved: ptr.size > 0 });
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; a.moved = b.moved = true; pinch = Math.hypot(a.x - b.x, a.y - b.y); box = null; }
  });
  cv.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse' && A.map) A.hover = tileAt(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(p.x - p.x0, p.y - p.y0) > (p.touch ? 10 : 5)) p.moved = true;
    if (ptr.size === 2) {
      const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      A.cam.x -= dx / 2 / A.cam.z; A.cam.y -= dy / 2 / A.cam.z / TILT;
      if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch); pinch = d; return;
    }
    if (!p.moved) return;
    if (p.touch || p.btn !== 0) { A.cam.x -= dx / A.cam.z; A.cam.y -= dy / A.cam.z / TILT; clampCam(); }
    else box = { x0: p.x0, y0: p.y0, x1: p.x, y1: p.y };
  });
  function up(e, cancel) {
    const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); pinch = 0;
    if (cancel || A.state !== 'play') { box = null; return; }
    if (box && p.btn === 0 && !p.touch) {
      const x0 = Math.min(box.x0, box.x1), x1 = Math.max(box.x0, box.x1), y0 = Math.min(box.y0, box.y1), y1 = Math.max(box.y0, box.y1), m = 0.12 * A.cam.z; box = null;
      if (!e.shiftKey) A.sel.clear();
      for (const u of A.sim.soldiers(ME)) { const q = at(u); if (q.x > x0 - m && q.x < x1 + m && q.y > y0 - m && q.y < y1 + m) A.sel.add(u.id); }
      closeTile(); ui(); return;
    }
    if (p.moved) return;
    if (p.btn === 2) { const i = tileAt(p.x, p.y); closeTile(); if (i < 0) return; if (A.sel.size) order(i); else toast('Chọn quân trước, rồi bấm chuột phải để điều quân'); }
    else if (p.btn === 0) tap(p.x, p.y, p.touch, e.shiftKey);
  }
  cv.addEventListener('pointerup', (e) => up(e)); cv.addEventListener('pointercancel', (e) => up(e, true));
  cv.addEventListener('pointerleave', () => (A.hover = -1));
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (A.state === 'play') zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0014))); }, { passive: false });
  const held = new Set();
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Đọc theo vị trí phím để bộ gõ tiếng Việt (Telex) không nuốt mất phím W, A, R...
    const code = /^(?:Key|Digit|Numpad)([A-Z0-9])$/.exec(e.code || ''), num = e.code && e.code.startsWith('Numpad') && !/^\d$/.test(e.key); // Bàn phím số đang tắt NumLock
    let k = (code && !num ? code[1] : e.key).toLowerCase();
    if (k === 'ư') k = 'w';
    if (e.code === 'Space' && (A.state === 'play' || A.state === 'pause')) { e.preventDefault(); if (!e.repeat) pause(A.state === 'play'); return; }
    if (A.state !== 'play') return;
    if (k.startsWith('arrow')) { held.add(k); e.preventDefault(); }
    if (e.repeat) return;
    if (k >= '1' && k <= '4') run({ type: 'train', kind: G.TRAIN[k - 1] });
    else if (k === 'a') selectAll(); else if (k === 'r') rallyMode(); else if (k === 'q') setStance('auto'); else if (k === 'w') setStance('hold'); else if (k === 'e') setStance('attack'); else if (k === 'm') A.toggleSound();
    else if (k === 'escape') { A.sel.clear(); A.rallyMode = false; closeTile(); ui(); }
  });
  addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
  // Bấm chuột xong thì trả phím cách về cho lệnh tạm dừng.
  $('hud').addEventListener('click', (e) => { if (e.detail) document.activeElement.blur(); });
  addEventListener('pointerdown', () => G.sound.wake());
  addEventListener('blur', () => held.clear());
  addEventListener('resize', () => { if (!A.map) return; if (A.state === 'menu') fit(); else resize(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  function frame(now) {
    const dt = Math.min(0.1, (now - prev) / 1000 || 0); prev = now;
    if (A.state === 'play') {
      if (held.size) { const v = (520 / A.cam.z) * dt; A.cam.x += v * (held.has('arrowright') - held.has('arrowleft')); A.cam.y += v * (held.has('arrowdown') - held.has('arrowup')); clampCam(); }
      acc += dt * A.speed;
      while (acc >= DT) { acc -= DT; A.ai.update(DT); A.chief.update(DT); A.sim.step(DT); if (A.sim.winner >= 0) { acc = 0; break; } }
      events(now);
      if (A.state === 'play') { if (now - uiT > 120) { uiT = now; ui(); } else placeTile(); }
    }
    draw(A.state === 'play' ? acc / DT : 1, now);
    requestAnimationFrame(frame);
  }

  document.fonts.load('800 20px Alegreya').catch(() => {});
  buildUi();
  const q = +new URLSearchParams(location.search).get('seed');
  newMap(Number.isInteger(q) && q > 0 ? q : newSeed());
  requestAnimationFrame(frame);
})();
