// Luật chơi. Không đụng tới giao diện, chạy được cả trong trình duyệt lẫn node.
// Quân: p là bên (0 = X, 1 = O), s là cỡ (0 nhỏ, 1 vừa, 2 to).
(function (root) {
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const PER_SIZE = 3;

  class Match {
    constructor(first = 0, fairOpen = false) {
      this.cells = Array.from({ length: 9 }, () => []); // Mỗi ô là một chồng, phần tử cuối nằm trên cùng.
      this.stock = [[PER_SIZE, PER_SIZE, PER_SIZE], [PER_SIZE, PER_SIZE, PER_SIZE]];
      this.turn = first;
      this.first = first;
      this.fairOpen = fairOpen; // Bật thì nước mở đầu không được úp quân to vào ô giữa.
      this.log = [];
      this.winner = null; // null: đang chơi, 0 hoặc 1: bên thắng, -1: hòa.
      this.line = null;
    }
    top(c) { const a = this.cells[c]; return a.length ? a[a.length - 1] : null; }
    // Trả về lý do không đi được, hoặc '' nếu đi được.
    why(s, c, p = this.turn) {
      if (this.winner !== null) return 'over';
      if (!this.stock[p][s]) return 'empty';
      if (this.fairOpen && !this.log.length && s === 2 && c === 4) return 'open';
      const t = this.top(c);
      if (t && t.s === s) return 'equal';
      if (t && t.s > s) return 'small';
      return '';
    }
    moves(p = this.turn) {
      const out = [];
      for (let s = 2; s >= 0; s--) for (let c = 0; c < 9; c++) if (!this.why(s, c, p)) out.push({ s, c });
      return out;
    }
    lineOf(p) {
      return LINES.find((l) => l.every((c) => { const t = this.top(c); return t && t.p === p; })) || null;
    }
    // Kết quả: { p, s, c, over: quân vừa bị úp hoặc null, passed: bên bị mất lượt hoặc null }.
    play(s, c) {
      if (this.why(s, c)) return null;
      const p = this.turn, over = this.top(c);
      this.cells[c].push({ p, s });
      this.stock[p][s]--;
      const rec = { p, s, c, over, passed: null };
      this.log.push(rec);
      const l = this.lineOf(p);
      if (l) { this.winner = p; this.line = l; return rec; }
      const q = 1 - p;
      if (this.moves(q).length) this.turn = q;
      else if (this.moves(p).length) rec.passed = q;
      else this.winner = -1;
      return rec;
    }
    undo() {
      const r = this.log.pop();
      if (!r) return null;
      this.cells[r.c].pop();
      this.stock[r.p][r.s]++;
      this.turn = r.p;
      this.winner = null;
      this.line = null;
      return r;
    }
  }

  root.UB = Object.assign(root.UB || {}, { Match, LINES, PER_SIZE });
})(globalThis);
