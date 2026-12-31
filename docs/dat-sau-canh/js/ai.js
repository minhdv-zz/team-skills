// Đối thủ máy. Chỉ ra lệnh qua sim.cmd như người chơi, không có đường tắt nào.
(function () {
  const G = globalThis.HG;
  const POWER = { spear: 1, archer: 1.1, cav: 1.5, siege: 1.2, beast: 1.6 };
  const PLAN = ['lumber', 'farm', 'farm', 'quarry', 'lumber', 'farm', 'quarry', 'farm', 'lumber', 'farm', 'quarry', 'lumber', 'farm', 'quarry'];

  G.AI = class {
    constructor(sim, team, level, seed) {
      this.s = sim; this.team = team; this.d = G.DIFF[level];
      this.t = 0.5; this.rnd = G.rng((seed || 1) + team * 977);
      this.mode = 'gather'; this.scouts = new Map(); this.lastWave = 0; this.wave = 0;
    }

    update(dt) {
      this.t -= dt;
      if (this.t > 0 || this.s.winner >= 0) return;
      this.t = this.d.think * (0.85 + this.rnd() * 0.3);
      this.economy();
      this.army();
    }

    power(list) { return list.reduce((a, u) => a + (POWER[u.kind] || 0) * (0.35 + 0.65 * u.hp / u.max), 0); }

    economy() {
      const { s, team } = this, p = s.players[team], T = s.T;
      const mine = T.filter((t) => t.owner === team);
      const count = {};
      let n = 0;
      for (const t of mine) if (t.b && t.b.kind !== 'base') { count[t.b.kind] = (count[t.b.kind] || 0) + 1; if (G.BUILD[t.b.kind].res) n++; }
      const army = s.popOf(team), cap = s.capOf(team);
      this.want = null;

      // Công trình tiếp theo trong danh sách.
      const need = {};
      let next = null;
      for (const k of PLAN) { need[k] = (need[k] || 0) + 1; if ((count[k] || 0) < need[k]) { next = k; break; } }
      const from = s.flow(p.tile).d;
      const spot = (kind) => {
        let best = -1;
        for (const t of mine)
          if (!t.b && !t.site && !t.river && t.type === G.BUILD[kind].on && from[t.i] < 16 && (best < 0 || from[t.i] < from[best]) && !this.danger(t)) best = t.i;
        return best;
      };
      const wantUp = p.level < 3 && !p.up && n >= (p.level === 1 ? 6 : 9) && (army >= cap * 0.65 || p.res.food > 400);
      if (wantUp && !s.cmd(team, { type: 'upgrade' })) return;

      if (next && (n < 5 || army >= n * 0.8)) {
        const at = spot(next);
        if (at < 0) this.want = G.BUILD[next].on;
        else if (!s.cmd(team, { type: 'build', kind: next, tile: at })) return;
        else if (n < 4) return; // Đầu trận để dành gỗ cho kinh tế.
      }
      if (n >= 8 && (count.tower || 0) < 2 && p.res.stone > 160 && p.res.wood > 160) {
        const f = T[s.front(p.tile, s.players[1 - team].tile)];
        const c = [f.i, ...f.nb].find((i) => i >= 0 && !s.whyNotBuild(team, i, 'tower'));
        if (c !== undefined) s.cmd(team, { type: 'build', kind: 'tower', tile: c });
      }

      // Để dành khi sắp nâng thành được, trừ lúc đang yếu hơn địch.
      const foe = this.power(s.soldiers(1 - team)), me = this.power(s.soldiers(team));
      if (wantUp && me > foe * 0.9) return;
      for (let k = 0; k < 2 && p.queue.length < 4; k++) if (s.cmd(team, { type: 'train', kind: this.pickUnit() })) break;
    }

    pickUnit() {
      const { s, team } = this, foe = s.soldiers(1 - team), me = s.soldiers(team);
      const f = { spear: 0, archer: 0, cav: 0, siege: 0 }, m = { ...f };
      foe.forEach((u) => f[u.kind]++); me.forEach((u) => m[u.kind]++); s.players[team].queue.forEach((k) => m[k]++);
      const n = me.length + 1;
      if (n > 8 && m.siege < Math.min(4, n / 6)) return 'siege';
      const w = { spear: 1.1 + f.cav * 0.5 - m.spear * 0.3, archer: 1 + f.spear * 0.4 - m.archer * 0.3, cav: 0.7 + (f.archer + f.siege) * 0.45 - m.cav * 0.3 };
      let best = 'spear';
      for (const k in w) { w[k] += this.rnd() * 0.8; if (w[k] > w[best]) best = k; }
      return s.canPay(team, G.UNITS[best].cost) ? best : ['spear', 'archer', 'cav'].find((k) => s.canPay(team, G.UNITS[k].cost)) || best;
    }

    danger(t) { return this.s.soldiers(1 - this.team).some((u) => Math.hypot(u.x - t.x, u.y - t.y) < 3); }

    send(units, tile, mode) {
      const ids = units.filter((u) => !u.order || u.order.tile !== tile || u.order.mode !== mode).filter((u) => u.order || Math.hypot(u.x - this.s.T[tile].x, u.y - this.s.T[tile].y) > 1.3).map((u) => u.id);
      if (ids.length) this.s.cmd(this.team, { type: 'move', ids, tile, mode });
    }

    byHand() { return false; }

    army() {
      const { s, team } = this, T = s.T, p = s.players[team], foeP = s.players[1 - team];
      const me = s.soldiers(team).filter((u) => !this.byHand(u)), foe = s.soldiers(1 - team);
      if (!me.length) { this.mode = 'gather'; return; }
      const mine = this.power(me), theirs = this.power(foe);

      const far = (u, t, r) => Math.hypot(u.x - t.x, u.y - t.y) > r;

      // Đang rút: đi thẳng về tới gần thành rồi mới tính tiếp.
      if (this.mode === 'retreat') {
        const out = me.filter((u) => far(u, p.base, 4.5));
        if (out.length > me.length * 0.25 && s.time < this.lastWave + 25) {
          this.send(out, p.tile, 'move');
          this.send(me.filter((u) => !out.includes(u)), p.tile, 'attack');
          return;
        }
        this.mode = 'gather';
      }

      // Thủ nhà: quân ở xa cờ hẹn thì bỏ đánh mà về, về tới gần cờ mới đánh tiếp.
      const flag = T[p.rally];
      const strays = this.stance === 'hold' ? me.filter((u) => far(u, flag, u.order && u.order.mode === 'move' ? 2.5 : 5)) : [];

      // 1. Phòng thủ: địch tới gần thành hoặc công trình của mình.
      const assets = T.filter((t) => t.b && t.b.team === team);
      let threat = null, td = 1e9;
      for (const e of foe) for (const a of assets) {
        const q = Math.hypot(e.x - a.x, e.y - a.y);
        if (q < (e.kind === 'siege' ? 6.2 : 4.2) && Math.hypot(e.x - p.base.x, e.y - p.base.y) < td) { td = Math.hypot(e.x - p.base.x, e.y - p.base.y); threat = e; }
      }
      if (threat && this.stance !== 'attack' && !(this.mode === 'attack' && td > 5)) {
        const near = this.power(foe.filter((e) => Math.hypot(e.x - threat.x, e.y - threat.y) < 4));
        const at = s.g.pick(threat.x, threat.y);
        this.scouts.clear(); this.mode = 'gather';
        if (mine >= near * 0.7 || td < 4.5) { 
          // Khi thủ nhà, quân còn ở xa cả cờ lẫn kẻ địch thì về cờ trước, không đánh dọc đường.
          // Trừ khi chính cờ hẹn ở xa chỗ bị đánh: lúc đó phải tới cứu ngay.
          const away = far(flag, threat, 6) ? [] : strays.filter((u) => far(u, threat, 6));
          this.send(away, p.rally, 'move');
          if (at >= 0) this.send(me.filter((u) => !away.includes(u)), at, 'attack');
        }
        else this.send(me, p.tile, 'attack'); // Yếu hơn thì lùi về dưới tường thành.
        return;
      }

      // 2. Tấn công.
      const full = s.popOf(team) >= s.capOf(team) - 1;
      const since = s.time - this.lastWave;
      if (this.stance === 'attack' && this.mode !== 'attack') { this.mode = 'attack'; this.wave = mine; this.scouts.clear(); this.lastWave = s.time; }
      if (this.stance === 'hold') { this.mode = 'gather'; this.scouts.clear(); this.send(strays, p.rally, 'move'); this.send(me.filter((u) => !strays.includes(u)), p.rally, 'attack'); return; }
      if (this.mode !== 'attack' && s.time >= this.d.peace) {
        const strong = me.length >= Math.max(7, s.capOf(team) * 0.5) && mine > theirs * 1.25 + 1.5;
        if ((strong && since > 25) || (full && since > 45 && mine > theirs * 0.8) || (since > 120 && me.length >= s.capOf(team) * 0.7)) {
          this.mode = 'attack'; this.wave = mine; this.scouts.clear(); this.lastWave = s.time;
        }
      }
      if (this.mode === 'attack') {
        const cx = me.reduce((a, u) => a + u.x, 0) / me.length, cy = me.reduce((a, u) => a + u.y, 0) / me.length;
        const near = this.power(foe.filter((e) => Math.hypot(e.x - cx, e.y - cy) < 5.5));
        if (this.stance !== 'attack' && mine < this.wave * 0.4 && near > mine * 0.9) {
          this.mode = 'retreat'; this.lastWave = s.time;
          this.send(me, p.tile, 'move');
          return;
        }
        // Đánh công trình gần nhất trên đường, đông quân thì vào thẳng thành.
        let goal = foeP.tile, gd = Math.hypot(foeP.base.x - cx, foeP.base.y - cy);
        if (mine < theirs * 2) for (const t of T) if (t.b && t.b.team !== team && t.b.kind !== 'base') { const q = Math.hypot(t.x - cx, t.y - cy) + 1; if (q < gd) { gd = q; goal = t.i; } }
        // Giữ đội hình: quân đi quá xa thì chờ cả nhóm.
        const lag = me.filter((u) => Math.hypot(u.x - cx, u.y - cy) > 4.5);
        const at = s.g.pick(cx, cy);
        if (this.stance !== 'attack' && lag.length > me.length * 0.35 && near < 1 && at >= 0 && G.passable(T[at])) this.send(me, at, 'attack');
        else this.send(me, goal, 'attack');
        return;
      }

      // 3. Mở rộng bằng vài nhóm nhỏ, phần còn lại giữ trước thành.
      for (const [id, tile] of this.scouts) if (!me.some((u) => u.id === id) || T[tile].owner === team) this.scouts.delete(id);
      // Thời gian hòa hoãn: chỉ mở rộng bên phần đất của mình, tránh xa nhà cửa đối thủ.
      const calm = s.time < this.d.peace, foeHome = s.flow(foeP.tile).d, homeD = s.flow(p.tile).d;
      const foeB = calm ? T.filter((t) => t.b && t.b.team !== team) : [];
      const barred = (t) => calm && (t.owner === 1 - team || homeD[t.i] > foeHome[t.i] + 1 || foeB.some((b) => Math.hypot(b.x - t.x, b.y - t.y) < 5));
      for (const [id, tile] of this.scouts) if (barred(T[tile])) this.scouts.delete(id);
      const maxS = Math.min(4, Math.ceil(me.length / 2));
      const home = s.flow(p.tile).d;
      let free = me.filter((u) => !this.scouts.has(u.id) && u.kind !== 'siege');
      const taken = new Set(this.scouts.values());
      const guard = (t) => this.power(s.units.filter((u) => u.team !== team && u.kind !== 'worker' && Math.hypot(u.x - t.x, u.y - t.y) < 3.2));
      if (this.scouts.size < maxS && free.length) {
        const c = T.filter((t) => t.owner !== team && G.passable(t) && !(t.b) && !taken.has(t.i) && home[t.i] < 24 && !barred(t))
          .map((t) => ({ t, v: home[t.i] + (t.owner < 0 ? 0 : 5) - (t.site ? 7 : 0) - (this.want && (t.type === this.want || t.nb.some((n) => n >= 0 && T[n].type === this.want && T[n].owner < 0)) ? 4 : 0) }))
          .sort((a, b) => a.v - b.v).slice(0, 10);
        for (const { t } of c) {
          const g = guard(t), room = maxS - this.scouts.size;
          if (g > 0) {
            if (this.power(free) < g * 1.5 + 1 || free.length < 4) continue;
            free.forEach((u) => this.scouts.set(u.id, t.i));
            free = [];
          } else if (room > 0) {
            free.sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y));
            this.scouts.set(free.shift().id, t.i);
          }
          if (!free.length || this.scouts.size >= maxS) break;
        }
      }
      for (const [id, tile] of this.scouts) {
        const u = me.find((x) => x.id === id);
        if (guard(T[tile]) > this.power(me.filter((x) => this.scouts.get(x.id) === tile)) * 1.1) { this.scouts.delete(id); this.send([u], p.rally, 'move'); }
        else this.send([u], tile, 'attack');
      }
      this.send(me.filter((u) => !this.scouts.has(u.id)), p.rally, 'attack');
    }
  };

  // Chỉ huy quân cho người chơi. Chỉ điều quân, không xây nhà và không sinh quân thay người.
  // stance: 'auto' tự quyết, 'hold' giữ quanh cờ hẹn, 'attack' dồn hết quân sang đánh.
  G.Commander = class extends G.AI {
    constructor(sim, team, seed) {
      super(sim, team, 'normal', seed);
      this.d = { think: 0.9, peace: 0 }; this.stance = 'auto'; this.hand = new Map();
    }
    setStance(v) {
      this.hand.clear();
      if (v === this.stance) return; // Bấm lại nút đang sáng thì chỉ nhận lại quân điều tay.
      this.stance = v; this.mode = 'gather'; this.scouts.clear(); this.t = 0;
    }
    // Quân vừa được người chơi điều bằng tay thì để yên, xong việc 8 giây mới nhận lại.
    // Cả nhóm điều cùng lúc được tính chung, để quân nhanh không bị rút trước quân chậm.
    take(ids) { const group = { last: this.s.time }; for (const id of ids) { this.hand.set(id, group); this.scouts.delete(id); } }
    byHand(u) {
      const group = this.hand.get(u.id);
      if (!group) return false;
      if (u.order || u.target) group.last = this.s.time;
      if (this.s.time - group.last < 8) return true;
      this.hand.delete(u.id);
      return false;
    }
    economy() { // Không xây gì, chỉ xem đất nhà còn thiếu loại ô nào để ưu tiên đi chiếm.
      const T = this.s.T;
      this.want = ['forest', 'hills', 'grass'].find((k) => !T.some((t) => t.owner === this.team && t.type === k && !t.b && !t.site && !t.river)) || null;
    }
  };
})();
