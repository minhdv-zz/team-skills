// Lưới lục giác cạnh nằm ngang (flat-top). Cột lẻ thấp hơn nửa ô và ít hơn một hàng,
// nhờ vậy bản đồ đối xứng khi xoay 180 độ. Đơn vị thế giới: bán kính ô = 1.
(function () {
  const G = (globalThis.HG = globalThis.HG || {});
  const S3 = Math.sqrt(3);
  G.S3 = S3;

  // Bộ sinh số ngẫu nhiên có hạt giống: cùng hạt giống thì ra cùng bản đồ.
  G.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // Nhiễu mượt 2D, giá trị 0..1.
  G.noise = function (seed) {
    const rnd = G.rng(seed);
    const N = 256;
    const tab = new Float32Array(N * N);
    for (let i = 0; i < tab.length; i++) tab[i] = rnd();
    return function (x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      let fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
      const a = tab[y0 + x0], b = tab[y0 + x1], c = tab[y1 + x0], d = tab[y1 + x1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
  };

  G.makeGrid = function (C, R) {
    const g = { C, R, tiles: [], colStart: [] };
    for (let c = 0; c < C; c++) {
      g.colStart.push(g.tiles.length);
      const rows = c & 1 ? R - 1 : R;
      for (let r = 0; r < rows; r++) {
        g.tiles.push({ i: g.tiles.length, c, r, x: 1.5 * c, y: S3 * (r + 0.5 * (c & 1)) });
      }
    }
    g.at = function (c, r) {
      if (c < 0 || c >= C || r < 0 || r >= (c & 1 ? R - 1 : R)) return -1;
      return g.colStart[c] + r;
    };
    // Hàng xóm thứ k nằm bên kia cạnh k, cạnh k nối góc k và góc k+1 (góc k ở 60k độ, trục y hướng xuống).
    for (const t of g.tiles) {
      const { c, r } = t, o = c & 1;
      t.nb = [g.at(c + 1, r + o), g.at(c, r + 1), g.at(c - 1, r + o), g.at(c - 1, r - 1 + o), g.at(c, r - 1), g.at(c + 1, r - 1 + o)];
      t.twin = g.at(C - 1 - c, (o ? R - 2 : R - 1) - r);
    }
    g.pick = function (x, y) {
      const q = (2 / 3) * x, s = -x / 3 + (S3 / 3) * y;
      let rq = Math.round(q), rr = Math.round(s);
      const rs = Math.round(-q - s);
      const dq = Math.abs(rq - q), dr = Math.abs(rr - s), ds = Math.abs(rs + q + s);
      if (dq > dr && dq > ds) rq = -rr - rs;
      else if (dr > ds) rr = -rq - rs;
      return g.at(rq, rr + (rq - (rq & 1)) / 2);
    };
    g.w = 1.5 * (C - 1);
    g.h = S3 * (R - 1);
    return g;
  };

  G.corner = (k) => [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)];
})();
