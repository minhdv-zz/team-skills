// Đối thủ máy. Bàn cờ đủ nhỏ để dò tới hết ván, nên mức Khó gần như không đi sai.
(function (root) {
  const { LINES } = root.UB;
  // Với mỗi ô: các cặp ô còn lại trên những đường đi qua nó.
  const THRU = Array.from({ length: 9 }, (_, c) => LINES.filter((l) => l.includes(c)).map((l) => l.filter((x) => x !== c)));
  const ORDER = [4, 0, 2, 6, 8, 1, 3, 5, 7];
  // Tám cách xoay và lật bàn cờ, để các thế giống nhau chỉ phải dò một lần.
  const SYM = (() => {
    const rot = [6, 3, 0, 7, 4, 1, 8, 5, 2], mir = [2, 1, 0, 5, 4, 3, 8, 7, 6], out = [];
    let a = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (let i = 0; i < 4; i++) { out.push(a, mir.map((x) => a[x])); a = rot.map((x) => a[x]); }
    return out;
  })();
  const OWN = [-1, 0, 0, 0, 1, 1, 1], SIZE = [-1, 0, 1, 2, 0, 1, 2];
  const WIN = 99, LOSS = -99, LATE = {};

  const seen = new Map(); // Thế cờ -> WIN, LOSS, hoặc độ sâu đã dò mà chưa ngã ngũ.
  const b = new Int8Array(9), st = new Int8Array(6); // Chỉ cần quân nằm trên cùng vì quân đã đặt không nhấc lên nữa.
  let deadline = 0, ticks = 0;

  function load(m) {
    for (let c = 0; c < 9; c++) { const t = m.top(c); b[c] = t ? t.p * 3 + t.s + 1 : 0; }
    for (let i = 0; i < 6; i++) st[i] = m.stock[i / 3 | 0][i % 3];
  }
  function key(p) {
    let min = Infinity;
    for (const s of SYM) { let k = 0; for (let i = 0; i < 9; i++) k = k * 7 + b[s[i]]; if (k < min) min = k; }
    let r = p;
    for (let i = 0; i < 6; i++) r = r * 4 + st[i];
    return min * 8192 + r;
  }
  function moves(p) {
    const out = [];
    for (let s = 2; s >= 0; s--) if (st[p * 3 + s]) for (const c of ORDER) if (SIZE[b[c]] < s) out.push({ s, c });
    return out;
  }
  const wins = (p, c) => THRU[c].some(([x, y]) => OWN[b[x]] === p && OWN[b[y]] === p);
  function tryMove(p, m, fn) {
    const old = b[m.c];
    b[m.c] = p * 3 + m.s + 1; st[p * 3 + m.s]--;
    try { return fn(); } finally { b[m.c] = old; st[p * 3 + m.s]++; }
  }
  // 1: bên p thắng chắc, -1: thua chắc, 0: hòa hoặc chưa thấy gì trong depth nước.
  function look(p, depth) {
    if (!(++ticks & 255) && performance.now() > deadline) throw LATE;
    const ms = moves(p);
    for (const m of ms) if (wins(p, m.c)) return 1;
    if (depth <= 0) return 0;
    if (!ms.length) return moves(1 - p).length ? -look(1 - p, depth - 1) : 0;
    const k = key(p), h = seen.get(k);
    if (h === WIN) return 1;
    if (h === LOSS) return -1;
    if (h >= depth) return 0;
    let best = -1;
    for (const m of ms) {
      const v = -tryMove(p, m, () => look(1 - p, depth - 1));
      if (v > best) best = v;
      if (best === 1) break;
    }
    seen.set(k, best === 1 ? WIN : best === -1 ? LOSS : depth);
    return best;
  }

  const any = (a, rnd) => a[Math.floor(rnd() * a.length)];

  function think(match, level, opts = {}) {
    const rnd = opts.random || Math.random, p = match.turn;
    let all = match.moves();
    if (!all.length) return null;
    // Bát to vào giữa ở nước mở là thắng chắc. Máy tự nhường, để người chơi còn có ván mà đánh.
    if (!match.log.length) {
      if (level === 'hard') return any(all.filter((m) => m.s > 0 && [0, 2, 6, 8].includes(m.c)), rnd);
      return any(all.filter((m) => !(m.s === 2 && m.c === 4)), rnd);
    }
    load(match);
    ticks = 0;
    const win = all.filter((m) => wins(p, m.c));
    if (win.length) return any(win, rnd);

    if (level === 'easy') {
      deadline = Infinity;
      if (rnd() < 0.5) {
        const ok = all.filter((m) => tryMove(p, m, () => look(1 - p, 0)) < 1);
        if (ok.length) all = ok;
      }
      return any(all, rnd);
    }

    deadline = performance.now() + (opts.ms || 700);
    const maxDepth = level === 'normal' ? 2 : 18;
    let left = all, scored = null;
    try {
      for (let d = 0; d <= maxDepth; d++) {
        const next = [];
        for (const m of left) {
          const v = tryMove(p, m, () => look(1 - p, d));
          if (v === -1) return m; // Thắng nhanh nhất vì dò từ nông tới sâu.
          if (v === 0) next.push(m);
        }
        if (!next.length) break; // Nước nào cũng thua: giữ các nước cầm cự lâu nhất.
        left = next;
      }
      if (level === 'hard') {
        // Các nước đều hòa: chọn nước mà đối thủ có nhiều cách đáp sai nhất.
        scored = left.map((m) => tryMove(p, m, () => {
          const rs = moves(1 - p);
          let bad = 0;
          for (const r of rs) if (wins(1 - p, r.c) || tryMove(1 - p, r, () => look(p, 8)) === 1) bad++;
          return { m, v: rs.length ? bad / rs.length : 0 };
        }));
      }
    } catch (e) {
      if (e !== LATE) throw e;
    }
    if (seen.size > 6e5) seen.clear();
    if (!scored) return any(left, rnd);
    const top = Math.max(...scored.map((x) => x.v));
    return any(scored.filter((x) => x.v >= top - 0.03), rnd).m;
  }

  Object.assign(root.UB, { think });
})(globalThis);
