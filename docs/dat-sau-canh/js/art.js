// Toàn bộ hình vẽ của game, vẽ bằng nét mực trên canvas. Không dùng ảnh ngoài.
(function () {
  const G = globalThis.HG;
  const INK = '#1b1a22';
  G.INK = INK;
  G.TEAM = [
    { main: '#f2b22e', dark: '#a86a10', light: '#ffe08a', name: 'Bạn' },
    { main: '#c22a5b', dark: '#6f1038', light: '#f27a9c', name: 'Địch' },
    { main: '#7d7a80', dark: '#4a484f', light: '#b5b2b8', name: 'Thú' },
  ];
  const COL = {
    sea: [38, 104, 122], grass: [158, 182, 104], hills: [198, 168, 104], swamp: [128, 108, 118],
    forest: [104, 142, 78], mountain: [150, 146, 142], volcano: [168, 122, 104],
  };

  function poly(c, pts, fill, stroke, w) {
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); }
  }
  function line(c, pts, color, w) {
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.strokeStyle = color; c.lineWidth = w; c.stroke();
  }
  function disc(c, x, y, rx, ry, fill, stroke, w) {
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 6.2832);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); }
  }

  // ---- Vật thể địa hình, đơn vị là bán kính ô ----
  function tree(c, x, y, s, R) {
    const n = 7, pts = [];
    for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + R() * 0.3; pts.push([x + Math.cos(a) * s, y - s * 0.7 + Math.sin(a) * s * 0.85]); }
    c.beginPath();
    for (let k = 0; k < n; k++) {
      const p = pts[k], q = pts[(k + 1) % n], mx = (p[0] + q[0]) / 2 - x, my = (p[1] + q[1]) / 2 - (y - s * 0.7);
      if (!k) c.moveTo(p[0], p[1]);
      c.quadraticCurveTo(x + mx * 1.5, y - s * 0.7 + my * 1.5, q[0], q[1]);
    }
    c.closePath();
    const g = R();
    c.fillStyle = g < 0.12 ? '#8f9a3c' : g < 0.45 ? '#3f7a4a' : g < 0.75 ? '#356b45' : '#4a8650';
    c.fill(); c.strokeStyle = INK; c.lineWidth = 0.032; c.stroke();
    c.save(); c.clip();
    disc(c, x + s * 0.5, y - s * 0.25, s * 1.05, s * 0.8, 'rgba(18,38,40,.38)');
    c.restore();
    c.beginPath(); c.arc(x - s * 0.25, y - s * 0.95, s * 0.35, 3.3, 5.2); c.strokeStyle = 'rgba(214,232,150,.65)'; c.lineWidth = 0.028; c.stroke();
    c.beginPath(); c.arc(x + s * 0.2, y - s * 0.45, s * 0.3, 0.2, 1.9); c.strokeStyle = INK; c.lineWidth = 0.02; c.stroke();
  }

  function peak(c, x, y, w, h, R, pal) {
    const top = [x + (R() - 0.5) * w * 0.2, y - h], L = [], Q = [];
    for (let k = 1; k < 4; k++) {
      const f = k / 4;
      L.push([top[0] - (top[0] - (x - w / 2)) * f + (R() - 0.5) * 0.07, y - h * (1 - f) + (R() - 0.5) * 0.07]);
      Q.push([top[0] + (x + w / 2 - top[0]) * f + (R() - 0.5) * 0.07, y - h * (1 - f) + (R() - 0.5) * 0.07]);
    }
    const ridge = [top, [top[0] + w * 0.06, y - h * 0.66], [top[0] - w * 0.05, y - h * 0.38], [top[0] + w * 0.08, y]];
    poly(c, [top, ...Q, [x + w / 2, y], [x - w / 2, y], ...L.slice().reverse()], pal[0]);
    poly(c, [...ridge, [x + w / 2, y], ...Q.slice().reverse()], pal[1]);
    for (let k = 0; k < 6; k++) { // Nét gạch bóng bên sườn tối.
      const f = 0.2 + k * 0.13, sx = top[0] + (x + w / 2 - top[0]) * f * 0.92, sy = y - h * (1 - f);
      line(c, [[sx, sy], [sx - w * 0.13 * (0.5 + f), sy + h * 0.13]], INK, 0.02);
    }
    line(c, ridge, INK, 0.026);
    for (let k = 0; k < 2; k++) { const f = 0.4 + k * 0.25; line(c, [[top[0] - w * 0.3 * f, y - h * (1 - f)], [top[0] - w * 0.22 * f, y - h * (0.82 - f)]], INK, 0.018); }
    line(c, [[x - w / 2, y], ...L.slice().reverse(), top, ...Q, [x + w / 2, y]], INK, 0.045);
  }

  function hill(c, x, y, w, R) {
    c.beginPath(); c.moveTo(x - w / 2, y); c.quadraticCurveTo(x - w * 0.12, y - w * 0.75, x + w / 2, y);
    c.fillStyle = '#d2b26c'; c.fill();
    c.strokeStyle = INK; c.lineWidth = 0.035; c.stroke();
    for (let k = 0; k < 4; k++) line(c, [[x + w * (0.1 + k * 0.08), y - w * (0.27 - k * 0.055)], [x + w * (0.04 + k * 0.09), y - w * (0.12 - k * 0.03)]], INK, 0.018);
    if (R() < 0.6) rock(c, x - w * 0.2, y + 0.04, 0.09 + R() * 0.05);
  }
  function rock(c, x, y, s) {
    poly(c, [[x - s, y], [x - s * 0.7, y - s * 0.9], [x + s * 0.1, y - s * 1.25], [x + s * 0.9, y - s * 0.5], [x + s, y]], '#a9a7a4', INK, 0.026);
    poly(c, [[x + s * 0.1, y - s * 1.2], [x + s * 0.9, y - s * 0.5], [x + s, y], [x + s * 0.2, y]], 'rgba(40,40,60,.35)');
  }
  function tuft(c, x, y, col) {
    for (let k = -1; k < 2; k++) line(c, [[x + k * 0.03, y], [x + k * 0.06, y - 0.08 + Math.abs(k) * 0.02]], col || 'rgba(27,26,34,.6)', 0.016);
  }
  function reed(c, x, y, R) {
    for (let k = -1; k < 2; k++) {
      const h = 0.16 + R() * 0.1, dx = k * 0.05;
      line(c, [[x + dx, y], [x + dx * 1.7, y - h]], INK, 0.018);
      line(c, [[x + dx * 1.6, y - h * 0.75], [x + dx * 1.75, y - h * 1.1]], '#7a3b2a', 0.04);
    }
  }
  function deadTree(c, x, y) {
    line(c, [[x, y], [x + 0.02, y - 0.2], [x - 0.02, y - 0.4]], INK, 0.05);
    line(c, [[x + 0.02, y - 0.2], [x + 0.14, y - 0.34], [x + 0.2, y - 0.32]], INK, 0.03);
    line(c, [[x, y - 0.26], [x - 0.13, y - 0.38], [x - 0.12, y - 0.46]], INK, 0.03);
  }

  // ---- Địa danh ----
  const SITE = {
    ring(c) {
      disc(c, 0, 0.1, 0.62, 0.36, 'rgba(120,110,80,.45)');
      const S = [[-0.45, 0], [-0.2, -0.22], [0.2, -0.22], [0.45, 0], [-0.25, 0.34], [0.27, 0.34]];
      for (const [x, y] of S) {
        poly(c, [[x - 0.1, y + 0.05], [x - 0.08, y - 0.34], [x + 0.03, y - 0.4], [x + 0.1, y - 0.32], [x + 0.11, y + 0.05]], '#b9b4a8', INK, 0.034);
        poly(c, [[x + 0.02, y - 0.38], [x + 0.1, y - 0.32], [x + 0.11, y + 0.05], [x + 0.03, y + 0.05]], 'rgba(30,30,60,.35)');
      }
      poly(c, [[-0.33, -0.55], [0.33, -0.6], [0.34, -0.5], [-0.32, -0.45]], '#cfc9ba', INK, 0.034);
      disc(c, 0, 0.1, 0.13, 0.08, '#6fd0c0', INK, 0.026);
    },
    tree(c) {
      poly(c, [[-0.34, 0.42], [-0.12, 0.2], [-0.13, -0.15], [0.13, -0.15], [0.12, 0.2], [0.36, 0.42], [0.1, 0.34], [0, 0.44], [-0.1, 0.34]], '#8a5a38', INK, 0.04);
      line(c, [[-0.03, 0.25], [-0.04, -0.1]], INK, 0.02); line(c, [[0.05, 0.28], [0.05, 0]], INK, 0.02);
      for (const [x, y, r, f] of [[-0.36, -0.3, 0.27, '#5c9a4c'], [0.38, -0.28, 0.27, '#3f7a4a'], [0, -0.62, 0.34, '#6cab55'], [0.02, -0.28, 0.32, '#4f8c4b']]) {
        disc(c, x, y, r, r * 0.82, f, INK, 0.036);
        c.beginPath(); c.arc(x - r * 0.2, y - r * 0.1, r * 0.5, 3.3, 5); c.strokeStyle = 'rgba(232,245,170,.7)'; c.lineWidth = 0.03; c.stroke();
      }
      for (const [x, y] of [[-0.3, -0.25], [0.12, -0.55], [0.36, -0.2], [0, -0.2]]) disc(c, x, y, 0.045, 0.045, '#f0c84a', INK, 0.016);
    },
    spire(c) {
      disc(c, 0, 0.32, 0.42, 0.17, 'rgba(30,30,50,.35)');
      poly(c, [[-0.24, 0.34], [-0.15, -0.55], [0, -0.85], [0.15, -0.55], [0.24, 0.34]], '#6a6f8c', INK, 0.042);
      poly(c, [[0, -0.85], [0.15, -0.55], [0.24, 0.34], [0.04, 0.34]], '#454a68');
      poly(c, [[0.02, -0.52], [-0.1, -0.16], [0.01, -0.18], [-0.07, 0.18], [0.12, -0.26], [0.02, -0.25]], '#ffe27a', INK, 0.018);
      rock(c, -0.32, 0.4, 0.1); rock(c, 0.34, 0.38, 0.12);
    },
  };

  // ---- Công trình ----
  function roof(c, x, y, w, h, col, dark) {
    poly(c, [[x - w / 2, y], [x, y - h], [x + w / 2, y]], col, INK, 0.036);
    poly(c, [[x, y - h], [x + w / 2, y], [x + w * 0.12, y]], dark);
    line(c, [[x - w / 2, y], [x, y - h], [x + w / 2, y], [x - w / 2, y]], INK, 0.036);
  }
  function flag(c, x, y, h, tm) {
    line(c, [[x, y], [x, y - h]], INK, 0.036);
    poly(c, [[x, y - h], [x + 0.25, y - h + 0.07], [x, y - h + 0.16]], tm.main, INK, 0.026);
  }
  const BLD = {
    base(c, tm, level) {
      disc(c, 0, 0.32, 0.88, 0.34, 'rgba(30,30,40,.3)');
      const tw = (x, y, w, h) => {
        c.fillStyle = '#d8d0bf'; c.strokeStyle = INK; c.lineWidth = 0.04;
        c.fillRect(x - w / 2, y - h, w, h); c.fillStyle = 'rgba(40,36,70,.28)'; c.fillRect(x + w * 0.08, y - h, w * 0.42, h); c.strokeRect(x - w / 2, y - h, w, h);
        line(c, [[x - w * 0.1, y - h * 0.55], [x - w * 0.1, y - h * 0.38]], INK, 0.045);
      };
      if (level > 2) { tw(-0.42, 0, 0.26, 0.85); roof(c, -0.42, -0.85, 0.4, 0.32, tm.main, tm.dark); tw(0.42, 0, 0.26, 0.85); roof(c, 0.42, -0.85, 0.4, 0.32, tm.main, tm.dark); }
      tw(0, 0.1, 0.5, 0.85 + level * 0.1); roof(c, 0, -0.75 - level * 0.1, 0.72, 0.42, tm.main, tm.dark);
      flag(c, 0, -1.15 - level * 0.1, 0.32, tm);
      for (const x of level > 1 ? [-0.66, 0.66] : []) { tw(x, 0.36, 0.3, 0.62); roof(c, x, -0.26, 0.44, 0.3, tm.main, tm.dark); }
      c.fillStyle = '#c9c0ac'; c.strokeStyle = INK; c.lineWidth = 0.042;
      c.beginPath(); c.moveTo(-0.72, 0.5); c.lineTo(-0.72, 0.1);
      for (let k = 0; k < 6; k++) { const x = -0.72 + k * 0.24; c.lineTo(x, 0.02); c.lineTo(x + 0.13, 0.02); c.lineTo(x + 0.13, 0.1); if (k < 5) c.lineTo(x + 0.24, 0.1); }
      c.lineTo(0.72, 0.1); c.lineTo(0.72, 0.5); c.closePath(); c.fill(); c.stroke();
      for (const [x, y] of [[-0.5, 0.24], [-0.36, 0.38], [0.42, 0.22], [0.54, 0.38]]) line(c, [[x - 0.05, y], [x + 0.05, y]], INK, 0.02);
      c.beginPath(); c.moveTo(-0.16, 0.5); c.lineTo(-0.16, 0.28); c.arc(0, 0.28, 0.16, Math.PI, 0); c.lineTo(0.16, 0.5); c.closePath(); c.fillStyle = '#6b4226'; c.fill(); c.lineWidth = 0.036; c.stroke();
      line(c, [[0, 0.13], [0, 0.5]], INK, 0.02);
    },
    farm(c, tm) {
      poly(c, [[-0.62, 0.34], [-0.42, -0.12], [0.3, -0.12], [0.5, 0.34]], '#e2bf55', INK, 0.03);
      for (let k = 0; k < 5; k++) line(c, [[-0.46 + k * 0.2, 0.32], [-0.33 + k * 0.145, -0.1]], '#9a6f1f', 0.035);
      for (let k = 0; k < 9; k++) line(c, [[-0.5 + k * 0.115, 0.26 - (k % 3) * 0.12], [-0.5 + k * 0.115, 0.16 - (k % 3) * 0.12]], '#fff0a8', 0.03);
      c.fillStyle = '#e7dcc3'; c.fillRect(0.12, -0.34, 0.4, 0.3); c.strokeStyle = INK; c.lineWidth = 0.036; c.strokeRect(0.12, -0.34, 0.4, 0.3);
      c.fillStyle = '#5b3a22'; c.fillRect(0.26, -0.2, 0.12, 0.16);
      roof(c, 0.32, -0.33, 0.58, 0.3, tm.main, tm.dark);
    },
    lumber(c, tm) {
      disc(c, 0, 0.12, 0.66, 0.4, '#b9b46c', 'rgba(27,26,34,.5)', 0.025);
      c.fillStyle = '#a87443'; c.fillRect(-0.45, -0.25, 0.46, 0.36); c.strokeStyle = INK; c.lineWidth = 0.036; c.strokeRect(-0.45, -0.25, 0.46, 0.36);
      for (const y of [-0.13, 0]) line(c, [[-0.45, y], [0.01, y]], INK, 0.02);
      c.fillStyle = '#43290f'; c.fillRect(-0.28, -0.1, 0.13, 0.21);
      roof(c, -0.22, -0.24, 0.66, 0.32, tm.main, tm.dark);
      for (const [x, y] of [[0.17, 0.28], [0.35, 0.28], [0.53, 0.28], [0.26, 0.14], [0.44, 0.14]]) { disc(c, x, y, 0.095, 0.095, '#d9a566', INK, 0.028); disc(c, x, y, 0.04, 0.04, null, '#7a4c22', 0.018); }
    },
    quarry(c, tm) {
      disc(c, 0, 0.14, 0.66, 0.38, '#a7987c', 'rgba(27,26,34,.5)', 0.025);
      poly(c, [[-0.55, 0.2], [-0.5, -0.2], [-0.25, -0.46], [0.1, -0.4], [0.28, -0.1], [0.3, 0.2]], '#b7b3ac', INK, 0.04);
      c.beginPath(); c.moveTo(-0.32, 0.2); c.lineTo(-0.32, 0); c.arc(-0.13, 0, 0.19, Math.PI, 0); c.lineTo(0.06, 0.2); c.closePath(); c.fillStyle = '#241f2b'; c.fill();
      line(c, [[-0.34, 0.22], [-0.34, -0.12], [0.08, -0.12], [0.08, 0.22]], '#8a5a30', 0.065);
      for (const [x, y, s] of [[0.36, 0.34, 0.12], [0.54, 0.28, 0.1], [0.46, 0.18, 0.1]]) rock(c, x, y, s);
      flag(c, 0.12, -0.36, 0.38, tm);
    },
    tower(c, tm) {
      disc(c, 0, 0.32, 0.38, 0.16, 'rgba(30,30,40,.35)');
      poly(c, [[-0.24, 0.34], [-0.18, -0.4], [0.18, -0.4], [0.24, 0.34]], '#cfc6b3', INK, 0.04);
      poly(c, [[0.05, 0.34], [0.04, -0.4], [0.18, -0.4], [0.24, 0.34]], 'rgba(40,36,70,.3)');
      c.fillStyle = '#8a5a30'; c.fillRect(-0.29, -0.62, 0.58, 0.24); c.strokeStyle = INK; c.lineWidth = 0.036; c.strokeRect(-0.29, -0.62, 0.58, 0.24);
      c.fillStyle = '#241f2b'; c.fillRect(-0.16, -0.55, 0.32, 0.09);
      roof(c, 0, -0.62, 0.74, 0.36, tm.main, tm.dark);
      line(c, [[0, 0.02], [0, -0.14]], INK, 0.05);
    },
  };

  // ---- Quân ----
  function man(c, tm, step, o = {}) {
    const k = step ? 0.05 : 0;
    line(c, [[-0.06, -0.12], [-0.08 - k, 0]], INK, 0.075); line(c, [[0.06, -0.12], [0.08 + k, 0]], INK, 0.075);
    poly(c, [[-0.13, -0.38], [0.13, -0.38], [0.17, -0.09], [-0.17, -0.09]], o.coat || tm.main, INK, 0.036);
    poly(c, [[0.03, -0.37], [0.13, -0.37], [0.16, -0.1], [0.05, -0.1]], o.coatD || tm.dark);
    disc(c, 0.01, -0.48, 0.125, 0.125, '#f0c9a0', INK, 0.034);
    disc(c, 0.07, -0.48, 0.017, 0.022, INK);
  }
  const UNIT = {
    spear(c, tm, s) {
      man(c, tm, s);
      poly(c, [[-0.14, -0.5], [-0.1, -0.64], [0.02, -0.7], [0.13, -0.63], [0.15, -0.5]], '#c5cad2', INK, 0.034);
      line(c, [[0.2, 0], [0.2, -0.86]], INK, 0.055); line(c, [[0.2, -0.02], [0.2, -0.8]], '#a3703c', 0.024);
      poly(c, [[0.14, -0.8], [0.2, -1], [0.26, -0.8]], '#e8ecf0', INK, 0.028);
      disc(c, -0.13, -0.24, 0.13, 0.15, tm.light, INK, 0.034); disc(c, -0.13, -0.24, 0.045, 0.05, tm.dark);
    },
    archer(c, tm, s) {
      man(c, tm, s);
      poly(c, [[-0.17, -0.42], [-0.13, -0.6], [0.0, -0.72], [0.12, -0.6], [0.04, -0.56], [-0.04, -0.4]], tm.dark, INK, 0.034);
      c.beginPath(); c.arc(0.12, -0.27, 0.27, -1.25, 1.25); c.strokeStyle = INK; c.lineWidth = 0.065; c.stroke(); c.strokeStyle = '#b97b3d'; c.lineWidth = 0.028; c.stroke();
      line(c, [[0.205, -0.525], [0.205, -0.015]], '#f4efe0', 0.016);
      line(c, [[-0.02, -0.27], [0.42, -0.27]], INK, 0.026);
    },
    cav(c, tm, s) {
      const k = s ? 0.07 : 0;
      for (const [x, d] of [[-0.24, -k], [-0.12, k], [0.14, -k], [0.25, k]]) line(c, [[x, -0.16], [x + d, 0]], INK, 0.07);
      c.beginPath(); c.moveTo(-0.34, -0.16); c.quadraticCurveTo(-0.38, -0.38, -0.16, -0.38); c.lineTo(0.12, -0.36); c.lineTo(0.27, -0.6); c.lineTo(0.35, -0.62); c.lineTo(0.5, -0.46); c.lineTo(0.46, -0.38); c.lineTo(0.35, -0.42); c.lineTo(0.29, -0.14); c.closePath();
      c.fillStyle = '#8c5a3a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.038; c.stroke();
      line(c, [[0.25, -0.6], [0.14, -0.4]], INK, 0.055); line(c, [[-0.34, -0.3], [-0.45, -0.12]], INK, 0.055); disc(c, 0.38, -0.51, 0.016, 0.02, INK);
      poly(c, [[-0.19, -0.4], [0.09, -0.4], [0.12, -0.2], [-0.21, -0.2]], tm.main, INK, 0.03);
      c.save(); c.translate(-0.05, -0.28); man(c, tm, 0); poly(c, [[-0.14, -0.49], [-0.1, -0.62], [0.02, -0.66], [0.15, -0.49]], '#c5cad2', INK, 0.034); line(c, [[-0.03, -0.66], [-0.17, -0.76]], tm.light, 0.06); c.restore();
      line(c, [[0.02, -0.48], [0.52, -0.82]], INK, 0.055); line(c, [[0.05, -0.5], [0.5, -0.81]], '#e8ecf0', 0.024);
    },
    siege(c, tm, s) {
      line(c, [[-0.3, -0.14], [0.34, -0.14]], INK, 0.12); line(c, [[-0.3, -0.14], [0.34, -0.14]], '#a3703c', 0.07);
      line(c, [[-0.1, -0.14], [0.08, -0.5], [0.24, -0.14]], INK, 0.09); line(c, [[-0.1, -0.14], [0.08, -0.5], [0.24, -0.14]], '#a3703c', 0.045);
      line(c, [[0.24, -0.34], [-0.4, -0.72]], INK, 0.085); line(c, [[0.22, -0.35], [-0.38, -0.71]], '#c58a4c', 0.042);
      disc(c, -0.41, -0.77, 0.1, 0.09, '#a9a7a4', INK, 0.034);
      poly(c, [[0.16, -0.42], [0.36, -0.42], [0.36, -0.2], [0.16, -0.2]], tm.main, INK, 0.032);
      for (const x of [-0.24, 0.28]) { disc(c, x, -0.09, 0.115, 0.115, '#8a5a30', INK, 0.036); const a = s ? 0.7 : 0; line(c, [[x - Math.cos(a) * 0.09, -0.09 - Math.sin(a) * 0.09], [x + Math.cos(a) * 0.09, -0.09 + Math.sin(a) * 0.09]], INK, 0.022); }
    },
    worker(c, tm, s) {
      c.save(); c.scale(0.82, 0.82);
      man(c, tm, s, { coat: '#d9c49a', coatD: '#a58c5c' });
      poly(c, [[-0.24, -0.5], [0, -0.72], [0.25, -0.5]], '#e4c56e', INK, 0.034);
      line(c, [[-0.15, -0.2], [0.15, -0.2]], tm.main, 0.06);
      c.restore();
    },
    beast(c, tm, s) {
      const k = s ? 0.05 : 0;
      for (const [x, d] of [[-0.26, k], [-0.1, -k], [0.12, k], [0.24, -k]]) line(c, [[x, -0.16], [x + d, 0]], INK, 0.12);
      c.beginPath(); c.moveTo(-0.38, -0.14); c.quadraticCurveTo(-0.46, -0.5, -0.1, -0.54); c.quadraticCurveTo(0.14, -0.62, 0.26, -0.5); c.lineTo(0.3, -0.12); c.closePath();
      c.fillStyle = '#7b6a62'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.04; c.stroke();
      for (const [x, y] of [[-0.24, -0.5], [-0.08, -0.56], [0.08, -0.57]]) poly(c, [[x - 0.07, y + 0.05], [x, y - 0.12], [x + 0.08, y + 0.04]], '#a9b0ae', INK, 0.026);
      disc(c, 0.34, -0.4, 0.16, 0.14, '#8d7a70', INK, 0.036); disc(c, 0.26, -0.53, 0.05, 0.05, '#7b6a62', INK, 0.026);
      disc(c, 0.46, -0.36, 0.055, 0.045, '#3a2d2c'); disc(c, 0.36, -0.43, 0.022, 0.022, '#ff6a4a');
    },
  };
  const ICON = {
    food(c) { for (const a of [-0.35, 0, 0.35]) { c.save(); c.rotate(a); line(c, [[0, 0.42], [0, -0.3]], INK, 0.12); line(c, [[0, 0.42], [0, -0.3]], '#c9962c', 0.055); for (let k = 0; k < 3; k++) { disc(c, -0.075, -0.05 - k * 0.14, 0.07, 0.1, '#f2c84a', INK, 0.035); disc(c, 0.075, -0.05 - k * 0.14, 0.07, 0.1, '#f2c84a', INK, 0.035); } disc(c, 0, -0.45, 0.07, 0.11, '#f2c84a', INK, 0.035); c.restore(); } line(c, [[-0.14, 0.16], [0.14, 0.16]], '#c2452a', 0.1); },
    wood(c) { for (const [x, y] of [[-0.22, 0.2], [0.22, 0.2], [0, -0.17]]) { disc(c, x, y, 0.22, 0.22, '#dba566', INK, 0.06); disc(c, x, y, 0.1, 0.1, null, '#7a4c22', 0.045); } },
    stone(c) { c.save(); c.translate(0, 0.32); c.scale(1.7, 1.7); rock(c, -0.08, 0, 0.2); rock(c, 0.14, 0.04, 0.13); c.restore(); },
    pop(c, tm) { c.save(); c.translate(0, 0.45); c.scale(1.3, 1.3); man(c, tm, 0); c.restore(); },
  };

  // Vẽ sẵn ra ảnh nhỏ để mỗi khung hình chỉ việc dán lên.
  const cache = new Map();
  G.sprite = function (kind, team, frame, px) {
    const q = Math.max(24, Math.ceil(px / 16) * 16), key = kind + team + frame + '_' + q;
    let s = cache.get(key);
    if (s) return s;
    s = document.createElement('canvas');
    s.width = s.height = Math.ceil(q * 2.6);
    const c = s.getContext('2d');
    c.lineJoin = c.lineCap = 'round';
    c.translate(s.width / 2, s.height * 0.66); c.scale(q, q);
    const tm = G.TEAM[team];
    if (BLD[kind]) BLD[kind](c, tm, frame);
    else if (UNIT[kind]) UNIT[kind](c, tm, frame);
    if (cache.size > 400) cache.clear();
    cache.set(key, s);
    return s;
  };
  G.icon = function (kind, size, team = 0) {
    const s = document.createElement('canvas'), d = Math.min(3, devicePixelRatio || 1);
    s.width = s.height = size * d;
    const c = s.getContext('2d');
    c.lineJoin = c.lineCap = 'round';
    if (ICON[kind]) { c.translate(s.width / 2, s.height / 2); c.scale(s.width * 0.9, s.width * 0.9); ICON[kind](c, G.TEAM[team]); }
    else if (UNIT[kind]) { c.translate(s.width * 0.45, s.height * 0.93); c.scale(s.width * 0.86, s.width * 0.86); UNIT[kind](c, G.TEAM[team], 0); }
    else { c.translate(s.width / 2, s.height * (kind === 'base' ? 0.74 : 0.62)); const k = s.width * (kind === 'base' ? 0.5 : 0.68); c.scale(k, k); BLD[kind](c, G.TEAM[team], 1); }
    return s.toDataURL();
  };

  // ---- Tấm bản đồ nền ----
  G.paintMap = function (map, P) {
    const g = map.grid, T = map.tiles, M = 1.6; // M: lề quanh bản đồ
    const cv = document.createElement('canvas');
    const W = (cv.width = Math.round((g.w + 2 * M) * P)), H = (cv.height = Math.round((g.h + 2 * M) * P));
    const c = cv.getContext('2d', { willReadFrequently: true });
    const R = G.rng(map.artSeed ^ 0xabc), n1 = G.noise(map.artSeed ^ 11), n2 = G.noise(map.artSeed ^ 22);
    c.lineJoin = c.lineCap = 'round';

    // Sông được vẽ thành mặt nạ rồi gộp vào vùng nước, để nét mực bờ sông liền với bờ biển.
    c.translate(M * P, M * P); c.scale(P, P);
    for (const path of map.rivers) {
      const pts = path.map((i, k) => {
        const t = T[i], end = k === 0 || k === path.length - 1;
        return [t.x + (end ? 0 : (n1(i * 3.7, 2) - 0.5) * 0.7), t.y + (end ? 0 : (n2(i * 2.9, 5) - 0.5) * 0.7)];
      });
      for (let k = 0; k < pts.length - 1; k++) {
        const a = k ? [(pts[k - 1][0] + pts[k][0]) / 2, (pts[k - 1][1] + pts[k][1]) / 2] : pts[0], b = [(pts[k][0] + pts[k + 1][0]) / 2, (pts[k][1] + pts[k + 1][1]) / 2];
        c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(pts[k][0], pts[k][1], b[0], b[1]);
        c.strokeStyle = '#fff'; c.lineWidth = 0.13 + 0.2 * (k / pts.length); c.stroke();
      }
      const z = pts.length - 1;
      line(c, [[(pts[z - 1][0] + pts[z][0]) / 2, (pts[z - 1][1] + pts[z][1]) / 2], pts[z]], '#fff', 0.36);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    const img = c.getImageData(0, 0, W, H), D = img.data;
    const grp = new Uint8Array(W * H); // 0 ngoài bản đồ, 1 nước, 2 đầm lầy, 3 đất
    for (let y = 0, i = 0; y < H; y++) {
      const wy = y / P - M;
      for (let x = 0; x < W; x++, i++) {
        const wx = x / P - M, o = i * 4, river = D[o + 3] > 110;
        const self = g.pick(wx, wy);
        if (self < 0) { D[o + 3] = 0; continue; }
        const ax = n1(wx * 1.5, wy * 1.5) - 0.5, ay = n2(wx * 1.5, wy * 1.5) - 0.5, bx = n1(wx * 6 + 50, wy * 6) - 0.5, by = n2(wx * 6, wy * 6 + 50) - 0.5;
        let k = g.pick(wx + ax * 0.75 + bx * 0.22, wy + ay * 0.75 + by * 0.22);
        if (k < 0) k = self;
        let ty = T[k].type;
        // Giữa ô luôn đúng loại địa hình, để hình không đánh lừa người chơi.
        if (ty !== T[self].type && Math.hypot(wx - T[self].x, wy - T[self].y) < 0.55) ty = T[self].type;
        if (river) ty = 'sea';
        const b = COL[ty], sh = 0.9 + 0.2 * n2(wx * 0.9, wy * 0.9) + 0.06 * (n1(wx * 9, wy * 9) - 0.5) + 0.05 * (n2(wx * 32, wy * 32) - 0.5);
        D[o] = b[0] * sh; D[o + 1] = b[1] * sh; D[o + 2] = b[2] * sh; D[o + 3] = 255;
        grp[i] = ty === 'sea' ? 1 : ty === 'swamp' ? 2 : 3;
      }
    }
    // Nét mực ở ranh giới các vùng.
    const rad = Math.max(1, Math.round(P * 0.02));
    for (let y = rad; y < H - rad - 1; y++)
      for (let x = rad; x < W - rad - 1; x++) {
        const i = y * W + x, a = grp[i];
        if (!a) continue;
        const b = grp[i + 1], d = grp[i + W];
        if ((b && b !== a) || (d && d !== a)) {
          const soft = a !== 1 && b !== 1 && d !== 1;
          for (let v = -rad; v <= rad; v++) for (let u = -rad; u <= rad; u++) {
            if (u * u + v * v > rad * rad + 1) continue;
            const o = ((y + v) * W + x + u) * 4;
            if (soft) { D[o] = D[o] * 0.9 + 4; D[o + 1] = D[o + 1] * 0.9 + 3; D[o + 2] = D[o + 2] * 0.9 + 4; }
            else { D[o] = 27; D[o + 1] = 26; D[o + 2] = 34; }
          }
        }
      }
    c.putImageData(img, 0, 0);
    c.setTransform(P, 0, 0, P, M * P, M * P);

    const G2 = (x, y) => { const px = Math.round((x + M) * P), py = Math.round((y + M) * P); return px < 0 || py < 0 || px >= W || py >= H ? 0 : grp[py * W + px]; };

    // Sóng trắng ngắn, dày hơn khi sát bờ.
    for (const t of T) if (t.type === 'sea') for (let k = 0; k < 26; k++) {
      const x = t.x + (R() - 0.5) * 1.9, y = t.y + (R() - 0.5) * 1.7, l = 0.12 + R() * 0.2;
      if (G2(x, y) !== 1 || G2(x + l, y) !== 1) continue;
      const near = [[-0.3, 0], [0.3 + l, 0], [0, -0.3], [0, 0.3]].some(([a, b]) => G2(x + a, y + b) > 1);
      if (near || k < 4) line(c, [[x, y], [x + l, y]], near ? 'rgba(236,248,244,.8)' : 'rgba(236,248,244,.3)', 0.022);
    }

    // Lưới ô nét đứt, vẽ dưới cây và núi.
    c.setLineDash([0.16, 0.09]);
    for (const t of T) for (let k = 0; k < 6; k++) {
      if (t.nb[k] >= 0 && t.nb[k] < t.i) continue;
      const a = G.corner(k), b = G.corner(k + 1);
      if (t.nb[k] >= 0) line(c, [[t.x + a[0], t.y + a[1]], [t.x + b[0], t.y + b[1]]], 'rgba(255,252,238,.62)', 0.036);
    }
    c.setLineDash([]);
    for (const t of T) for (let k = 0; k < 6; k++) if (t.nb[k] < 0) { const a = G.corner(k), b = G.corner(k + 1); line(c, [[t.x + a[0], t.y + a[1]], [t.x + b[0], t.y + b[1]]], INK, 0.07); }

    // Vật thể, vẽ từ trên xuống để cái trước che cái sau.
    const obj = [], put = (y, f) => obj.push({ y, f });
    const isBase = new Set(map.bases);
    for (const t of T) {
      const { x, y } = t, dry = (a, b) => G2(a, b) > 1;
      if (isBase.has(t.i)) continue;
      if (t.site) {
        for (let k = 0; k < 4; k++) { const a = x + (R() - 0.5) * 1.3, b = y + (R() - 0.5) * 1.3; put(b, () => tuft(c, a, b)); }
        put(y + 0.4, () => { c.save(); c.translate(x, y); SITE[t.site](c); c.restore(); });
      } else if (t.type === 'forest') {
        for (let k = 0; k < 13; k++) {
          const a = k * 2.4 + R() * 0.5, r = 0.23 * Math.sqrt(k + 0.4), u = x + Math.cos(a) * r, v = y + 0.12 + Math.sin(a) * r * 0.9, s = 0.17 + R() * 0.07, rr = G.rng((R() * 1e9) | 0);
          if (dry(u, v) && dry(u, v - 0.1) && (!t.river || Math.hypot(u - x, v - y) > 0.4)) put(v, () => tree(c, u, v, s, rr));
        }
      } else if (t.type === 'mountain') {
        const rr = G.rng((R() * 1e9) | 0), pal = rr() < 0.5 ? ['#b3b0b4', '#6c6b80'] : ['#bcae9f', '#776a72'];
        const S = [[-0.38, 0.02, 0.85, 0.85], [0.4, 0.1, 0.85, 0.75], [0.02, 0.55, 1.05, 1.0 + rr() * 0.2]];
        for (const [a, b, w, h] of S) put(y + b, () => peak(c, x + a, y + b, w, h, rr, pal));
      } else if (t.type === 'volcano') {
        const rr = G.rng((R() * 1e9) | 0);
        put(y + 0.6, () => {
          for (const [a, b, s] of [[0.1, -0.95, 0.14], [0.22, -1.12, 0.17], [0.05, -1.22, 0.14]]) disc(c, x + a, y + b, s, s * 0.8, '#8d8a92', INK, 0.032);
          poly(c, [[x - 0.8, y + 0.62], [x - 0.45, y - 0.05], [x - 0.22, y - 0.68], [x + 0.24, y - 0.68], [x + 0.46, y], [x + 0.8, y + 0.62]], '#8e5a50', INK, 0.045);
          poly(c, [[x + 0.24, y - 0.68], [x + 0.46, y], [x + 0.8, y + 0.62], [x + 0.2, y + 0.62], [x + 0.12, y - 0.3]], 'rgba(40,18,44,.45)');
          disc(c, x, y - 0.68, 0.24, 0.08, '#ffb53a', INK, 0.034);
          poly(c, [[x - 0.12, y - 0.64], [x - 0.2, y - 0.1], [x - 0.36, y + 0.4], [x - 0.16, y + 0.15], [x - 0.06, y + 0.5], [x + 0.02, y - 0.1], [x + 0.1, y - 0.64]], '#f0602a', INK, 0.026);
          line(c, [[x - 0.04, y - 0.6], [x - 0.1, y - 0.1]], '#ffd15a', 0.05);
          rock(c, x + 0.62 - rr() * 0.1, y + 0.66, 0.1);
        });
      } else if (t.type === 'hills') {
        const S = [[-0.3, -0.12, 0.8], [0.34, 0.06, 0.78], [-0.12, 0.42, 0.86]], rr = G.rng((R() * 1e9) | 0);
        for (const [a, b, w] of S) if (dry(x + a, y + b) && !t.river) put(y + b, () => hill(c, x + a, y + b, w, rr));
        if (t.river) for (const a of [-0.55, 0.5]) if (dry(x + a, y + 0.3)) put(y + 0.3, () => hill(c, x + a, y + 0.3, 0.5, rr));
      } else if (t.type === 'swamp') {
        for (let k = 0; k < 7; k++) { const u = x + (R() - 0.5) * 1.3, v = y + (R() - 0.5) * 1.2; if (!dry(u, v)) continue; if (k < 3) put(v - 0.5, () => { disc(c, u, v, 0.17, 0.065, '#5f97a0', INK, 0.022); line(c, [[u - 0.07, v], [u + 0.05, v]], 'rgba(255,255,255,.7)', 0.016); }); else put(v, () => reed(c, u, v, R)); }
        const u = x + (R() - 0.5) * 0.7; if (dry(u, y)) put(y, () => deadTree(c, u, y));
      } else {
        for (let k = 0; k < 5; k++) { const u = x + (R() - 0.5) * 1.4, v = y + (R() - 0.5) * 1.3; if (dry(u, v) && dry(u, v - 0.08)) put(v, () => tuft(c, u, v)); }
        if (R() < 0.35) { const u = x + (R() - 0.5), v = y + (R() - 0.5) * 0.9, s = 0.07 + R() * 0.06; if (dry(u, v) && dry(u, v - 0.1)) put(v, () => rock(c, u, v, s)); }
        if (R() < 0.18) { const u = x + (R() - 0.5), v = y + (R() - 0.5) * 0.9, rr = G.rng((R() * 1e9) | 0); if (dry(u, v) && dry(u, v - 0.15)) put(v, () => tree(c, u, v, 0.18, rr)); }
      }
    }
    obj.sort((a, b) => a.y - b.y).forEach((o) => o.f());
    return { cv, M, P };
  };
})();
