// Sinh bản đồ ngẫu nhiên. Nửa này là bản xoay 180 độ của nửa kia nên hai bên luôn công bằng.
(function () {
  const G = globalThis.HG;

  // cost: hệ số chậm khi đi qua. Không có cost nghĩa là không đi được.
  G.TERRAIN = {
    grass: { name: 'Đồng cỏ', cost: 1, res: 'food' },
    forest: { name: 'Rừng', cost: 1.5, res: 'wood', note: 'Quân đứng trong rừng nhận ít hơn 25% sát thương.' },
    hills: { name: 'Đồi đá', cost: 1.35, res: 'stone', note: 'Quân đứng trên đồi gây thêm 15% sát thương.' },
    swamp: { name: 'Đầm lầy', cost: 1.9, note: 'Đi rất chậm, không xây được.' },
    mountain: { name: 'Núi cao', note: 'Không đi qua được.' },
    volcano: { name: 'Núi lửa', note: 'Không đi qua được.' },
    sea: { name: 'Biển', note: 'Không đi qua được.' },
  };
  G.RIVER_COST = 2;

  G.SITES = {
    ring: { name: 'Vòng đá cổ', note: 'Bên giữ được: mỗi chuyến chở thêm 25% tài nguyên.' },
    tree: { name: 'Cây đại thụ', note: 'Bên giữ được: quân tự hồi máu ở mọi nơi.' },
    spire: { name: 'Cột sấm', note: 'Bên giữ được: quân gây thêm 12% sát thương.' },
  };

  G.passable = (t) => G.TERRAIN[t.type].cost !== undefined;
  G.tileCost = (t) => (t.river ? G.RIVER_COST : G.TERRAIN[t.type].cost);

  function distances(g, from) {
    const d = new Array(g.tiles.length).fill(-1), q = [from];
    d[from] = 0;
    for (let k = 0; k < q.length; k++)
      for (const n of g.tiles[q[k]].nb)
        if (n >= 0 && d[n] < 0) { d[n] = d[q[k]] + 1; q.push(n); }
    return d;
  }
  G.distances = distances;

  function reach(g, from) {
    const seen = new Uint8Array(g.tiles.length), q = [from];
    seen[from] = 1;
    while (q.length)
      for (const n of g.tiles[q.pop()].nb)
        if (n >= 0 && !seen[n] && G.passable(g.tiles[n])) { seen[n] = 1; q.push(n); }
    return seen;
  }

  function attempt(seed, portrait) {
    const rnd = G.rng(seed);
    const g = portrait ? G.makeGrid(11, 16) : G.makeGrid(17, 11);
    const T = g.tiles, N = T.length;
    const nE = G.noise(seed ^ 0x51ab), nM = G.noise(seed ^ 0x9e37);
    const half = T.filter((t) => t.i <= t.twin);
    const both = (t, fn) => { fn(t); if (t.twin !== t.i) fn(T[t.twin]); };

    // Bên người chơi ở trái (màn ngang) hoặc dưới (màn dọc).
    const base = portrait
      ? g.at(3 + Math.floor(rnd() * 5), g.R - 3)
      : g.at(2, 3 + Math.floor(rnd() * 5));
    const foe = T[base].twin;
    const dB = distances(g, base), dF = distances(g, foe);
    const centre = T.find((t) => t.twin === t.i).i;
    const dC = distances(g, centre);

    for (const t of half) {
      const e = nE(t.x * 0.24 + 9, t.y * 0.24 + 5) * 0.7 + nE(t.x * 0.6, t.y * 0.6 + 40) * 0.3;
      const m = nM(t.x * 0.3 + 3, t.y * 0.3 + 7) * 0.7 + nM(t.x * 0.8, t.y * 0.8) * 0.3;
      both(t, (u) => { u.e = e; u.m = m; });
    }
    // Chia địa hình theo tỉ lệ để bản đồ nào cũng đủ loại.
    const nearBase = (t) => Math.min(dB[t.i], dF[t.i]);
    const free = half.filter((t) => nearBase(t) > 2 && dC[t.i] > 1).sort((a, b) => a.e - b.e);
    const take = (list, share, type) => {
      const n = Math.round(half.length * share);
      for (const t of list.splice(0, n)) both(t, (u) => (u.type = type));
    };
    take(free, 0.13, 'sea');
    free.reverse();
    take(free, 0.12, 'mountain');
    take(free, 0.13, 'hills');
    free.sort((a, b) => b.m - a.m);
    take(free, 0.26, 'forest');
    free.reverse();
    free.sort((a, b) => a.e - b.e);
    take(free, 0.06, 'swamp');
    for (const t of T) if (!t.type) t.type = 'grass';

    // Quanh thành luôn có đủ ba loại tài nguyên.
    const ring2 = T.filter((t) => dB[t.i] === 2);
    for (let k = ring2.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [ring2[k], ring2[j]] = [ring2[j], ring2[k]]; }
    ring2.forEach((t, k) => both(t, (u) => (u.type = k < 3 ? 'forest' : k < 6 ? 'hills' : 'grass')));
    // Một ô rừng và một ô đồi sát thành.
    const ring1 = T[base].nb.filter((n) => n >= 0);
    const k1 = Math.floor(rnd() * ring1.length);
    both(T[ring1[k1]], (u) => (u.type = 'forest'));
    both(T[ring1[(k1 + 2) % ring1.length]], (u) => (u.type = 'hills'));

    // Sông: từ núi chảy ra biển, đi theo chỗ thấp.
    const rivers = [];
    const peaks = half.filter((t) => t.type === 'mountain' && t.nb.some((n) => n >= 0 && G.passable(T[n])));
    if (peaks.length) {
      const src = peaks[Math.floor(rnd() * peaks.length)].i;
      const cost = new Array(N).fill(1e9), prev = new Array(N).fill(-1), open = new Set([src]);
      cost[src] = 0;
      let end = -1;
      while (open.size) {
        let u = -1;
        for (const o of open) if (u < 0 || cost[o] < cost[u]) u = o;
        open.delete(u);
        if (T[u].type === 'sea') { end = u; break; }
        for (const n of T[u].nb) {
          if (n < 0 || T[n].type === 'mountain' || dB[n] < 2 || dF[n] < 2 || dC[n] < 1) continue;
          const c = cost[u] + 0.5 + T[n].e * 2 + ((n * 7919) % 13) / 13;
          if (c < cost[n]) { cost[n] = c; prev[n] = u; open.add(n); }
        }
      }
      if (end >= 0) {
        const path = [];
        for (let u = end; u >= 0; u = prev[u]) path.unshift(u);
        if (path.length >= 4) {
          rivers.push(path, path.map((i) => T[i].twin));
          for (const p of rivers) for (const i of p) if (G.passable(T[i])) T[i].river = true;
        }
      }
    }

    // Loại các ô đi được nhưng bị vây kín.
    const seen = reach(g, base);
    if (!seen[foe] || !seen[centre]) return null;
    for (const t of T) if (G.passable(t) && !seen[t.i]) { t.type = 'mountain'; t.river = false; }
    if (T.filter(G.passable).length < N * 0.68) return null;

    const mts = half.filter((t) => t.type === 'mountain');
    if (mts.length) both(mts[Math.floor(rnd() * mts.length)], (u) => (u.type = 'volcano'));

    // Địa danh: một ở giữa, hai cặp đối xứng hai bên.
    const sites = [];
    const put = (i, kind) => { T[i].type = 'grass'; T[i].river = false; T[i].site = kind; sites.push(i); };
    if (T[centre].river) return null;
    put(centre, 'ring');
    for (const kind of ['tree', 'spire']) {
      const c = T.filter((t) => G.passable(t) && !t.river && !t.site && dB[t.i] >= 4 && dB[t.i] < dF[t.i] &&
        sites.every((s) => distances(g, s)[t.i] >= 3));
      if (!c.length) return null;
      const p = c[Math.floor(rnd() * c.length)];
      if (distances(g, p.i)[p.twin] < 3) return null;
      put(p.i, kind); put(p.twin, kind);
    }
    return { grid: g, tiles: T, bases: [base, foe], rivers, sites, seed, portrait };
  }

  G.makeMap = function (seed, portrait) {
    for (let k = 0; k < 400; k++) {
      const m = attempt((seed + k * 7727) >>> 0, !!portrait);
      if (m) { m.seed = seed; m.artSeed = (seed + k * 7727) >>> 0; return m; }
    }
    throw new Error('Không sinh được bản đồ với hạt giống ' + seed);
  };
})();
