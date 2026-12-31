// Luật chơi. Không đụng tới hình ảnh nên chạy được cả trong Node để thử cân bằng.
(function () {
  const G = globalThis.HG;

  G.RES = { food: 'Lương', wood: 'Gỗ', stone: 'Đá' };

  G.UNITS = {
    spear: { name: 'Giáo binh', hp: 95, dmg: 10, cd: 1, range: 0.8, speed: 1.15, time: 3.6, cost: { food: 45, wood: 20 }, vs: { cav: 1.9, build: 0.5 }, note: 'Khắc kỵ binh.' },
    archer: { name: 'Cung thủ', hp: 58, dmg: 9, cd: 1.1, range: 3.2, speed: 1.15, time: 4.2, cost: { food: 35, wood: 45 }, vs: { spear: 1.5, build: 0.3 }, note: 'Bắn xa, khắc giáo binh.' },
    cav: { name: 'Kỵ binh', hp: 125, dmg: 13, cd: 1, range: 0.85, speed: 2.1, time: 5.5, cost: { food: 75, stone: 35 }, vs: { archer: 1.7, build: 0.4 }, note: 'Chạy nhanh, khắc cung thủ.' },
    siege: { name: 'Máy bắn đá', hp: 80, dmg: 30, cd: 3, range: 4.9, speed: 0.8, time: 8, cost: { wood: 90, stone: 80 }, vs: { build: 3, spear: 0.6, archer: 0.6, cav: 0.5 }, note: 'Phá thành, yếu khi bị áp sát.' },
    beast: { name: 'Gấu đá', hp: 150, dmg: 12, cd: 1.3, range: 0.9, speed: 1, vs: {} },
    worker: { name: 'Phu khuân', hp: 40, speed: 1.35 },
  };
  G.TRAIN = ['spear', 'archer', 'cav', 'siege'];

  G.BUILD = {
    farm: { name: 'Ruộng', on: 'grass', res: 'food', hp: 160, time: 5, cost: { wood: 40 } },
    lumber: { name: 'Trại gỗ', on: 'forest', res: 'wood', hp: 160, time: 5, cost: { wood: 30 } },
    quarry: { name: 'Mỏ đá', on: 'hills', res: 'stone', hp: 160, time: 5, cost: { wood: 50 } },
    tower: { name: 'Tháp canh', on: null, hp: 340, time: 9, cost: { wood: 60, stone: 70 }, dmg: 11, cd: 1, range: 3.7 },
  };

  G.BASE = { hp: 1500, dmg: 13, cd: 0.9, range: 4.1 };
  G.LEVELS = [
    null,
    { cap: 14, train: 1 },
    { cap: 24, train: 0.7, hp: 500, time: 12, cost: { food: 160, wood: 160, stone: 120 } },
    { cap: 36, train: 0.48, hp: 700, time: 18, cost: { food: 320, wood: 300, stone: 280 } },
  ];
  G.QUEUE_MAX = 5;
  // Sau mốc này tường thành yếu dần để trận không kéo dài mãi.
  G.SIEGE_TIME = 480;
  const LOAD = 11, GATHER = 3.5, CAPTURE = 3;
  G.DIFF = {
    easy: { name: 'Dễ', think: 2.6, gather: 0.75, peace: 180, note: 'Máy thu ít hơn 25% tài nguyên, 3 phút đầu không kéo quân sang.' },
    normal: { name: 'Vừa', think: 1.4, gather: 1, peace: 90, note: 'Máy chơi đúng luật như bạn, 1 phút 30 giây đầu không kéo quân sang.' },
    hard: { name: 'Khó', think: 0.8, gather: 1.25, peace: 0, note: 'Máy thu nhiều hơn 25% tài nguyên, nghĩ nhanh và đánh từ sớm.' },
  };

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  class Sim {
    constructor(map, opts = {}) {
      this.map = map; this.g = map.grid; this.T = map.tiles;
      this.time = 0; this.tick = 0; this.winner = -1; this.id = 1;
      this.units = []; this.shots = []; this.events = []; this.flows = new Map();
      this.rnd = G.rng(map.seed ^ 0x77);
      this.truce = opts.truce || 0; // Trước mốc này bên 1 không gây hấn, chỉ tự vệ.
      const gather = opts.gather || [1, 1];
      this.players = map.bases.map((b, team) => ({
        team, tile: b, gather: gather[team], level: 1, up: 0, queue: [], prog: 0,
        res: { food: 130, wood: 150, stone: 60 }, rally: this.front(b, map.bases[1 - team]),
        stat: { trained: 0, killed: 0, lost: 0, gathered: 0, captured: 0, built: 0 },
      }));
      for (const t of this.T) { t.owner = -1; t.b = null; t.cap = 0; t.capTeam = -1; }
      for (const p of this.players) {
        const t = this.T[p.tile];
        t.owner = p.team;
        t.b = { id: this.id++, kind: 'base', team: p.team, tile: t.i, x: t.x, y: t.y, hp: G.BASE.hp, max: G.BASE.hp, done: 1, cd: 0, hurt: -99, r: 0.75 };
        p.base = t.b;
        for (const n of t.nb) if (n >= 0 && G.passable(this.T[n])) this.T[n].owner = p.team;
        for (let k = 0; k < 2; k++) this.spawn('spear', p.team, p.rally);
      }
      for (const s of map.sites)
        for (let k = 0; k < 2; k++) {
          const u = this.spawn('beast', 2, s);
          u.home = s; u.x = u.hx = this.T[s].x + (k ? 0.5 : -0.5); u.y = u.hy = this.T[s].y + 0.35;
        }
    }

    // Ô nằm ngay trước thành, hướng về phía đối thủ.
    front(from, to) {
      const n = this.flow(to).next[from];
      return n >= 0 ? n : from;
    }

    // Bảng chỉ đường tới một ô đích, tính một lần rồi dùng lại vì địa hình không đổi.
    flow(dest) {
      let f = this.flows.get(dest);
      if (f) return f;
      const N = this.T.length, d = new Float64Array(N).fill(1e9), next = new Int32Array(N).fill(-1), done = new Uint8Array(N);
      d[dest] = 0;
      for (;;) {
        let u = -1;
        for (let i = 0; i < N; i++) if (!done[i] && d[i] < 1e9 && (u < 0 || d[i] < d[u])) u = i;
        if (u < 0) break;
        done[u] = 1;
        const cu = G.tileCost(this.T[u]);
        for (const n of this.T[u].nb) {
          if (n < 0 || !G.passable(this.T[n])) continue;
          const c = d[u] + (cu + G.tileCost(this.T[n])) * 0.5 * G.S3;
          if (c < d[n]) { d[n] = c; next[n] = u; }
        }
      }
      f = { d, next };
      this.flows.set(dest, f);
      return f;
    }

    spawn(kind, team, rally) {
      const from = team < 2 ? this.T[this.players[team].tile] : this.T[rally];
      const a = this.rnd() * 6.283, hp = G.UNITS[kind].hp;
      const u = { id: this.id++, kind, team, x: from.x + Math.cos(a) * 0.3, y: from.y + Math.sin(a) * 0.3 + 0.3, hp, max: hp, cd: this.rnd() * 0.4, scan: this.rnd() * 0.3, target: null, order: null, face: team === 1 ? -1 : 1, hit: -9, atk: -9, walk: 0, r: 0.16 };
      u.px = u.x; u.py = u.y;
      this.units.push(u);
      if (kind !== 'worker' && kind !== 'beast' && rally !== undefined) this.sendTo([u], rally, 'attack');
      return u;
    }

    soldiers(team) { return this.units.filter((u) => u.team === team && u.kind !== 'worker' && u.hp > 0); }
    popOf(team) { return this.soldiers(team).length + this.players[team].queue.length; }
    capOf(team) { return G.LEVELS[this.players[team].level].cap; }
    holds(team, site) { return this.map.sites.some((i) => this.T[i].site === site && this.T[i].owner === team); }
    canPay(team, cost) { const r = this.players[team].res; return Object.keys(cost).every((k) => r[k] >= cost[k]); }
    pay(team, cost, sign = -1) { for (const k in cost) this.players[team].res[k] += sign * cost[k]; }
    lack(team, cost) {
      const r = this.players[team].res;
      return 'Thiếu ' + Object.keys(cost).filter((k) => r[k] < cost[k]).map((k) => Math.ceil(cost[k] - r[k]) + ' ' + G.RES[k].toLowerCase()).join(', ');
    }

    // Mỗi quân một chỗ đứng riêng quanh ô đích, xếp xoắn ốc.
    sendTo(units, tile, mode) {
      const t = this.T[tile];
      units.forEach((u, k) => {
        const rad = units.length === 1 ? 0 : 0.3 * Math.sqrt(k + 0.3), a = k * 2.4;
        let x = t.x + Math.cos(a) * rad, y = t.y + Math.sin(a) * rad;
        const p = this.g.pick(x, y);
        if (p < 0 || !G.passable(this.T[p])) { x = t.x + Math.cos(a) * 0.4; y = t.y + Math.sin(a) * 0.4; }
        u.order = { tile, mode, x, y };
        u.target = null; u.scan = 0;
      });
    }

    // Mọi lệnh của người chơi và của máy đều đi qua đây. Trả về chuỗi lỗi, hoặc '' nếu được.
    cmd(team, c) {
      if (this.winner >= 0) return 'Trận đã kết thúc';
      const p = this.players[team];
      if (c.type === 'train') {
        const d = G.UNITS[c.kind];
        if (!G.TRAIN.includes(c.kind)) return 'Không có loại quân này';
        if (p.queue.length >= G.QUEUE_MAX) return 'Hàng chờ đã đầy';
        if (this.popOf(team) >= this.capOf(team)) return p.level < 3 ? 'Hết chỗ ở, hãy nâng thành' : 'Đã đủ số quân tối đa';
        if (!this.canPay(team, d.cost)) return this.lack(team, d.cost);
        this.pay(team, d.cost); p.queue.push(c.kind);
        return '';
      }
      if (c.type === 'cancel') {
        const k = p.queue[c.index];
        if (!k) return 'Không có gì để hủy';
        p.queue.splice(c.index, 1); if (c.index === 0) p.prog = 0;
        this.pay(team, G.UNITS[k].cost, 1);
        return '';
      }
      if (c.type === 'upgrade') {
        const l = G.LEVELS[p.level + 1];
        if (!l) return 'Thành đã ở cấp cao nhất';
        if (p.up > 0) return 'Đang nâng thành';
        if (!this.canPay(team, l.cost)) return this.lack(team, l.cost);
        this.pay(team, l.cost); p.up = l.time;
        return '';
      }
      if (c.type === 'build') {
        const err = this.whyNotBuild(team, c.tile, c.kind);
        if (err) return err;
        const d = G.BUILD[c.kind], t = this.T[c.tile];
        this.pay(team, d.cost);
        t.b = { id: this.id++, kind: c.kind, team, tile: t.i, x: t.x, y: t.y, hp: d.hp * 0.3, max: d.hp, done: 0, cd: 0, hurt: -99, r: 0.45, worker: null, respawn: 0 };
        p.stat.built++;
        this.events.push({ t: 'build', team, x: t.x, y: t.y });
        return '';
      }
      if (c.type === 'raze') {
        const t = this.T[c.tile];
        if (!t || !t.b || t.b.team !== team || t.b.kind === 'base') return 'Không phá được';
        t.b.hp = 0;
        return '';
      }
      if (c.type === 'rally') {
        if (!this.T[c.tile] || !G.passable(this.T[c.tile])) return 'Không đặt cờ ở đây được';
        p.rally = c.tile;
        return '';
      }
      if (c.type === 'move') {
        if (!this.T[c.tile] || !G.passable(this.T[c.tile])) return 'Quân không tới được ô này';
        const ids = new Set(c.ids);
        const us = this.soldiers(team).filter((u) => ids.has(u.id));
        if (!us.length) return 'Chưa chọn quân';
        this.sendTo(us, c.tile, c.mode === 'move' ? 'move' : 'attack');
        return '';
      }
      return 'Lệnh lạ';
    }

    whyNotBuild(team, tile, kind) {
      const t = this.T[tile], d = G.BUILD[kind];
      if (!t || !d) return 'Không xây được';
      if (t.owner !== team) return 'Ô này chưa thuộc về bạn';
      if (t.b) return 'Ô này đã có công trình';
      if (t.site) return 'Không xây trên địa danh';
      if (t.river) return 'Không xây trên sông';
      if (d.on ? t.type !== d.on : t.type === 'swamp') return 'Địa hình không hợp';
      if (this.units.some((u) => u.team !== team && u.kind !== 'worker' && this.g.pick(u.x, u.y) === tile)) return 'Có địch đứng trên ô';
      if (!this.canPay(team, d.cost)) return this.lack(team, d.cost);
      return '';
    }

    // Hệ số sát thương lên công trình: tăng thêm 40% mỗi phút sau mốc vây thành.
    crumble() { return 1 + Math.max(0, this.time - G.SIEGE_TIME) / 60 * 0.4; }

    damage(src, team, tgt, amount) {
      if (tgt.hp <= 0) return;
      const isUnit = !!G.UNITS[tgt.kind];
      if (!isUnit) amount *= this.crumble();
      if (isUnit) {
        const t = this.T[this.g.pick(tgt.x, tgt.y)];
        if (t && t.type === 'forest' && tgt.kind !== 'worker') amount *= 0.75;
        // Bị đánh khi đang rảnh thì đánh trả.
        if (src && src.hp > 0 && tgt.kind !== 'worker' && !tgt.target && !(tgt.order && tgt.order.mode === 'move') && !this.spared(tgt, src)) tgt.target = src;
      }
      tgt.hp -= amount; tgt.hit = tgt.hurt = this.time;
      if (tgt.hp <= 0 && team < 2 && isUnit) this.players[team].stat.killed++;
      if (tgt.kind === 'base') this.events.push({ t: 'basehit', team: tgt.team, x: tgt.x, y: tgt.y });
    }

    strike(u, tgt) {
      const d = G.UNITS[u.kind], isB = !G.UNITS[tgt.kind];
      let a = d.dmg * (isB ? (d.vs.build || 0.5) : (d.vs[tgt.kind] || 1));
      const t = this.T[this.g.pick(u.x, u.y)];
      if (t && t.type === 'hills') a *= 1.15;
      if (u.team < 2 && this.bonus[u.team].spire) a *= 1.12;
      u.atk = this.time; u.face = tgt.x >= u.x ? 1 : -1;
      if (d.range > 1.5) this.shoot(u, u.team, tgt, a, u.kind === 'siege' ? 'rock' : 'arrow');
      else { this.damage(u, u.team, tgt, a); this.events.push({ t: 'hit', x: tgt.x, y: tgt.y }); }
    }

    shoot(src, team, tgt, dmg, kind) {
      const dur = dist(src, tgt) / (kind === 'rock' ? 5 : 9) + 0.05;
      const high = G.UNITS[src.kind] ? 0.3 : src.kind === 'base' ? 1.1 : 0.9;
      this.shots.push({ src, team, tgt, dmg, kind, x0: src.x, y0: src.y - high, x1: tgt.x, y1: tgt.y - 0.2, t: 0, dur });
      this.events.push({ t: kind, x: src.x, y: src.y });
    }

    // Trong lúc hòa hoãn, quân máy chỉ đánh kẻ vừa ra tay hoặc kẻ đang đứng trên đất của máy.
    spared(u, e) {
      if (u.team !== 1 || e.team !== 0 || this.time >= this.truce) return false;
      if (!G.UNITS[e.kind]) return true;
      const t = this.T[this.g.pick(e.x, e.y)];
      return !(t && t.owner === 1) && !(this.time - e.atk < 3);
    }

    findTarget(u) {
      const d = G.UNITS[u.kind], see = u.kind === 'beast' ? 2.1 : Math.max(3, d.range);
      let best = null, bs = 1e9;
      for (const e of this.units) {
        if (e.team === u.team || e.hp <= 0 || this.spared(u, e)) continue;
        const q = dist(u, e);
        if (q > (e.team === 2 ? Math.max(2.2, d.range * 0.8) : see)) continue;
        const s = q + (e.kind === 'worker' ? 1.2 : 0) + (u.kind === 'siege' ? 2.5 : 0);
        if (s < bs) { bs = s; best = e; }
      }
      if (u.team < 2)
        for (const t of this.T) {
          const b = t.b;
          if (!b || b.team === u.team || b.hp <= 0 || this.spared(u, b)) continue;
          const q = dist(u, b) - b.r;
          if (q > see) continue;
          const s = q + (u.kind === 'siege' ? 0 : b.kind === 'tower' ? 1.2 : 2);
          if (s < bs) { bs = s; best = b; }
        }
      return best;
    }

    step1(u, x, y, dt) {
      const at = this.g.pick(u.x, u.y);
      const sp = (G.UNITS[u.kind].speed / (at >= 0 ? G.tileCost(this.T[at]) || 1 : 1)) * dt;
      const dx = x - u.x, dy = y - u.y, l = Math.hypot(dx, dy);
      if (l < 1e-4) return;
      const k = Math.min(1, sp / l), nx = u.x + dx * k, ny = u.y + dy * k, n = this.g.pick(nx, ny);
      if (n >= 0 && G.passable(this.T[n])) { u.x = nx; u.y = ny; }
      else if (at >= 0) { // Chạm núi hay biển: trượt vào giữa ô đang đứng rồi đi tiếp.
        const t = this.T[at], ex = t.x - u.x, ey = t.y - u.y, m = Math.hypot(ex, ey) || 1;
        u.x += (ex / m) * Math.min(sp, m); u.y += (ey / m) * Math.min(sp, m);
      }
      if (Math.abs(dx) > 0.05) u.face = dx > 0 ? 1 : -1;
      u.walk += sp;
    }

    // Trả về true khi đã tới nơi.
    walkTo(u, tile, x, y, dt) {
      const at = this.g.pick(u.x, u.y);
      if (at === tile || at < 0) {
        if (Math.hypot(x - u.x, y - u.y) < 0.12) return true;
        this.step1(u, x, y, dt);
        return false;
      }
      const n = this.flow(tile).next[at];
      if (n < 0) return true;
      if (n === tile) this.step1(u, x, y, dt);
      else this.step1(u, this.T[n].x, this.T[n].y, dt);
      return Math.hypot(x - u.x, y - u.y) < 0.12;
    }

    stepWorker(u, dt) {
      const b = u.job;
      if (b.hp <= 0) { u.hp = 0; return; }
      const p = this.players[u.team], base = this.T[p.tile];
      if (u.state === 'gather') {
        u.t -= dt;
        if (u.t <= 0) { u.state = 'to'; u.load = Math.round(LOAD * p.gather * (this.bonus[u.team].ring ? 1.25 : 1) * 10) / 10; }
      } else if (u.state === 'to') {
        this.walkTo(u, base.i, base.x, base.y + 0.3, dt);
        if (dist(u, base) < 0.95) {
          const res = G.BUILD[b.kind].res;
          p.res[res] += u.load; p.stat.gathered += u.load;
          this.events.push({ t: 'deposit', team: u.team, res, n: Math.round(u.load), x: base.x, y: base.y });
          u.load = 0; u.state = 'back';
        }
      } else if (this.walkTo(u, b.tile, b.x + 0.25, b.y + 0.4, dt)) { u.state = 'gather'; u.t = GATHER; }
    }

    stepSoldier(u, dt) {
      const d = G.UNITS[u.kind];
      u.cd -= dt; u.scan -= dt;
      const running = u.order && u.order.mode === 'move';
      if (u.target && (u.target.hp <= 0 || running)) u.target = null;
      if (u.scan <= 0 && !running) {
        u.scan = 0.3;
        // Quân đang rảnh hoặc hành quân mà không đuổi xa quá tầm nhìn.
        const n = this.findTarget(u);
        if (n) u.target = n;
        else if (u.target && dist(u, u.target) > 4.6) u.target = null;
      }
      if (u.kind === 'beast' && Math.hypot(u.x - u.hx, u.y - u.hy) > 2.4) { u.target = null; u.scan = 1.5; }
      const e = u.target;
      if (e) {
        const q = dist(u, e) - e.r;
        if (q <= d.range) {
          if (u.cd <= 0) { u.cd = d.cd; this.strike(u, e); }
        } else {
          const at = this.g.pick(u.x, u.y), to = this.g.pick(e.x, e.y);
          if (to >= 0) {
            if (at === to || (at >= 0 && this.T[at].nb.includes(to))) this.step1(u, e.x, e.y, dt);
            else this.walkTo(u, to, e.x, e.y, dt);
          }
        }
        return;
      }
      if (u.order) {
        const o = u.order;
        // Gần tới nơi mà mãi không vào được chỗ đứng (kẹt mép núi, chen nhau) thì dừng luôn tại đó.
        if (Math.hypot(o.x - u.x, o.y - u.y) < 2.6 || this.g.pick(u.x, u.y) === o.tile) o.near = (o.near || 0) + dt;
        if (this.walkTo(u, o.tile, o.x, o.y, dt) || o.near > 8) u.order = null;
      } else if (u.kind === 'beast') {
        if (Math.hypot(u.x - u.hx, u.y - u.hy) > 0.15) this.walkTo(u, u.home, u.hx, u.hy, dt);
        else u.hp = Math.min(u.max, u.hp + 6 * dt);
      }
    }

    step(dt) {
      if (this.winner >= 0) return;
      this.time += dt; this.tick++;
      this.bonus = [0, 1].map((t) => ({ ring: this.holds(t, 'ring'), tree: this.holds(t, 'tree'), spire: this.holds(t, 'spire') }));

      for (const p of this.players) {
        p.res.food += 1.1 * dt * p.gather; p.res.wood += 0.9 * dt * p.gather; p.res.stone += 0.4 * dt * p.gather;
        if (p.up > 0 && (p.up -= dt) <= 0) {
          p.up = 0; p.level++;
          const l = G.LEVELS[p.level];
          p.base.max += l.hp; p.base.hp += l.hp;
          this.events.push({ t: 'levelup', team: p.team, x: p.base.x, y: p.base.y });
        }
        if (p.queue.length) {
          p.prog += dt / (G.UNITS[p.queue[0]].time * G.LEVELS[p.level].train);
          if (p.prog >= 1) {
            p.prog = 0; this.spawn(p.queue.shift(), p.team, p.rally); p.stat.trained++;
            this.events.push({ t: 'trained', team: p.team, x: p.base.x, y: p.base.y });
          }
        }
        if (this.time - p.base.hurt > 10 && this.time < G.SIEGE_TIME) p.base.hp = Math.min(p.base.max, p.base.hp + 4 * dt);
      }

      for (const t of this.T) {
        const b = t.b;
        if (!b) continue;
        const d = b.kind === 'base' ? G.BASE : G.BUILD[b.kind];
        if (b.done < 1) {
          const k = Math.min(dt / d.time, 1 - b.done);
          b.done += k; b.hp = Math.min(b.max, b.hp + b.max * 0.7 * k);
          if (b.done > 0.9999) b.done = 1;
          continue;
        }
        if (d.dmg && (b.cd -= dt) <= 0) {
          let best = null, bs = d.range;
          for (const u of this.units) if (u.team !== b.team && u.team !== 2 && u.hp > 0) { const q = dist(u, b); if (q < bs) { bs = q; best = u; } }
          if (best) { b.cd = d.cd; this.shoot(b, b.team, best, d.dmg, 'arrow'); } else b.cd = 0.15;
        }
        if (d.res) {
          if (b.worker && b.worker.hp <= 0) { b.worker = null; b.respawn = 9; }
          if (!b.worker && (b.respawn -= dt) <= 0) {
            const w = this.spawn('worker', b.team);
            w.job = b; w.state = 'gather'; w.t = GATHER; w.x = w.px = b.x + 0.25; w.y = w.py = b.y + 0.4;
            b.worker = w;
          }
        }
      }

      for (const u of this.units) {
        u.px = u.x; u.py = u.y;
        if (u.kind === 'worker') this.stepWorker(u, dt);
        else {
          this.stepSoldier(u, dt);
          if (u.team < 2 && u.hp > 0 && u.hp < u.max) {
            let h = this.bonus[u.team].tree ? 1.2 : 0;
            if (dist(u, this.players[u.team].base) < 2.7 && this.time - u.hit > 4) h += 5; // Hồi máu cạnh thành khi đã rời trận.
            u.hp = Math.min(u.max, u.hp + h * dt);
          }
        }
      }

      // Đẩy nhẹ để quân không chồng lên nhau.
      const S = this.units.filter((u) => u.kind !== 'worker');
      for (let i = 0; i < S.length; i++)
        for (let j = i + 1; j < S.length; j++) {
          const a = S[i], b = S[j], dx = b.x - a.x, dy = b.y - a.y, q = dx * dx + dy * dy;
          if (q > 0.12) continue;
          const l = Math.sqrt(q) || 0.01, f = (0.346 - l) * 2.2 * dt, ux = q ? dx / l : 1, uy = q ? dy / l : 0;
          this.nudge(a, -ux * f, -uy * f); this.nudge(b, ux * f, uy * f);
        }

      for (const s of this.shots) {
        s.t += dt;
        if (s.tgt.hp > 0) { s.x1 = s.tgt.x; s.y1 = s.tgt.y - 0.2; }
        if (s.t >= s.dur) {
          this.damage(s.src, s.team, s.tgt, s.dmg);
          this.events.push({ t: s.kind === 'rock' ? 'boom' : 'hit', x: s.x1, y: s.y1 });
        }
      }
      this.shots = this.shots.filter((s) => s.t < s.dur);

      if (this.tick % 5 === 0) this.capture(dt * 5);

      for (const u of this.units)
        if (u.hp <= 0) {
          if (u.team < 2 && u.kind !== 'worker') this.players[u.team].stat.lost++;
          this.events.push({ t: 'die', kind: u.kind, team: u.team, x: u.x, y: u.y });
        }
      this.units = this.units.filter((u) => u.hp > 0);
      const dead = [];
      for (const t of this.T)
        if (t.b && t.b.hp <= 0) {
          this.events.push({ t: 'raze', kind: t.b.kind, team: t.b.team, x: t.x, y: t.y });
          if (t.b.kind === 'base') dead.push(t.b.team);
          else { if (t.b.worker) t.b.worker.hp = 0; t.b = null; }
        }
      if (dead.length) {
        this.winner = dead.length === 2 ? 2 : 1 - dead[0]; // 2 nghĩa là hòa
        this.events.push({ t: 'end' });
      }
    }

    nudge(u, dx, dy) {
      const n = this.g.pick(u.x + dx, u.y + dy);
      if (n >= 0 && G.passable(this.T[n])) { u.x += dx; u.y += dy; }
    }

    capture(dt) {
      const on = new Map();
      for (const u of this.units) {
        if (u.kind === 'worker' || u.hp <= 0) continue;
        const i = this.g.pick(u.x, u.y);
        if (i < 0) continue;
        let a = on.get(i);
        if (!a) on.set(i, (a = [0, 0, 0]));
        a[u.team]++;
      }
      for (const t of this.T) {
        const a = on.get(t.i);
        const team = a && a[0] && !a[1] && !a[2] ? 0 : a && a[1] && !a[0] && !a[2] ? 1 : -1;
        if (team < 0 || t.owner === team || (team === 1 && t.owner === 0 && this.time < this.truce) || (t.b && t.b.team !== team)) {
          if (t.cap > 0 && !(a && a[0] && a[1])) t.cap = Math.max(0, t.cap - dt / CAPTURE);
          continue;
        }
        if (t.capTeam !== team) { t.capTeam = team; t.cap = 0; }
        t.cap += (dt / CAPTURE) * Math.min(2, 1 + 0.35 * (a[team] - 1));
        if (t.cap < 1) continue;
        t.cap = 0; t.owner = team;
        this.players[team].stat.captured++;
        for (const n of t.nb) {
          if (n < 0) continue;
          const m = this.T[n], c = on.get(n);
          if (m.owner < 0 && !m.site && G.passable(m) && !(c && (c[1 - team] || c[2]))) m.owner = team;
        }
        this.events.push({ t: 'capture', team, site: t.site, x: t.x, y: t.y });
      }
    }
  }
  G.Sim = Sim;
})();
