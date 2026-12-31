// Luật chơi. Không đụng tới hình ảnh, nên chạy được cả trong trình duyệt lẫn trong node (thư mục tests).
// Muốn cân bằng lại game thì sửa các bảng số ở đầu file này.
(function (root) {
  'use strict';

  const MAP_R = 95;        // bán kính đảo, mét
  const STEP = 1 / 30;     // một bước tính, giây
  const MAX_UNITS = 44;    // số quân tối đa của một đàn
  const SPEED = 6.4;       // tốc độ chạy của đàn, mét/giây
  const GAP = 1.05;        // khoảng cách giữa hai con trong đàn

  // cost: "sức" của một con, dùng để so mạnh yếu, tính bột rơi và số quân trên một thẻ.
  const KINDS = {
    ga:    { name: 'Gà trống', role: 'Nhanh và đông', hp: 70,  atk: 8,  cd: 0.7, range: 1.3, r: 0.46, cost: 1,   pack: 4 },
    coc:   { name: 'Cóc tía',  role: 'Phun từ xa',           hp: 72,  atk: 18, cd: 1.2, range: 9,   r: 0.48, cost: 1.3, pack: 3, shot: 'spit' },
    ca:    { name: 'Cá chép',  role: 'Chữa thương, bơi giỏi', hp: 125, atk: 6,  cd: 1.0, range: 8,   r: 0.5,  cost: 2,   pack: 2, shot: 'drop', heal: 11, wet: 0.35 },
    trau:  { name: 'Trâu',     role: 'Lì đòn, húc cả đám',    hp: 300, atk: 13, cd: 1.2, range: 1.8, r: 0.85, cost: 3,   pack: 1.4, knock: 1.6, sweep: 2.3 },
    ho:    { name: 'Hổ',       role: 'Nhảy vồ, cắn đau',     hp: 300, atk: 34, cd: 0.9, range: 1.7, r: 0.75, cost: 4,   pack: 1, leap: true },
    rong:  { name: 'Rồng',     role: 'Phun lửa cả vùng',     hp: 480, atk: 26, cd: 1.7, range: 10,  r: 1.05, cost: 7,   pack: 1, shot: 'fire', splash: 2.7 },
    chuot: { name: 'Chuột đồng', role: '',                   hp: 40,  atk: 6,  cd: 0.9, range: 1.2, r: 0.45, cost: 0.9, pack: 0 },
  };

  const UPS = {
    atk: { name: 'Bột đỏ',      role: 'Cả đàn đánh đau hơn 15%' },
    hp:  { name: 'Nếp dẻo',     role: 'Cả đàn thêm 18% máu' },
    spd: { name: 'Que tre dài', role: 'Cả đàn chạy nhanh hơn 7%' },
    mag: { name: 'Tay dính bột', role: 'Hút bột từ xa hơn' },
    dry: { name: 'Áo lá chuối', role: 'Nước làm tan chậm hơn 35%' },
  };
  const UP_MAX = { atk: 6, hp: 6, spd: 3, mag: 3, dry: 3 };

  // Mỗi đợt lụt: đứng yên bao lâu, dâng trong bao lâu, còn bán kính bao nhiêu, mỗi giây mất mấy phần máu.
  const TIDE = [
    { wait: 30, move: 24, r: 66, dmg: 0.035 },
    { wait: 24, move: 20, r: 46, dmg: 0.05 },
    { wait: 20, move: 18, r: 31, dmg: 0.075 },
    { wait: 16, move: 15, r: 18, dmg: 0.11 },
    { wait: 12, move: 14, r: 8,  dmg: 0.16 },
    { wait: 8,  move: 16, r: 0,  dmg: 0.24 },
  ];

  const LEVELS = {
    de:  { name: 'Dễ',  income: 0.7,  skill: 0.35, note: 'Máy phản ứng kém, ít bột, ít khi gây sự với bạn trước.' },
    vua: { name: 'Vừa', income: 1.0,  skill: 0.7,  note: 'Máy nhặt bột như bạn và biết chọn đàn yếu để đánh.' },
    kho: { name: 'Khó', income: 1.22, skill: 1.0,  note: 'Máy lớn nhanh hơn bạn và chạy lụt rất khéo.' },
  };

  const NAMES = ['Tí Sún', 'Bà Năm Bột', 'Cu Tèo', 'Ông Kẹ', 'Bé Na', 'Chú Cuội', 'Tám Khoai', 'Cô Ba Nếp', 'Út Lì', 'Mít Ướt', 'Sáu Lúa', 'Bờm', 'Tư Ếch', 'Mợ Hai Tre', 'Bi Ve', 'Cả Ngố'];
  const COLORS = [0xff3f7a, 0x2d7ff0, 0xffb300, 0x7a45d6, 0x12a86b, 0xe8590c, 0x18b7d4, 0x8a4b2a, 0x8fc31f, 0x3b4a6b, 0x9be3c0, 0xf7f0e3];

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const need = (lvl) => 6 + lvl * 3;
  const hyp = Math.hypot;

  class Sim {
    constructor(opt) {
      opt = opt || {};
      this.seed = opt.seed == null ? (Math.random() * 1e9) | 0 : opt.seed;
      this.rnd = rng(this.seed);
      this.level = LEVELS[opt.level] ? opt.level : 'vua';
      this.time = 0; this.uid = 1; this.over = false; this.winner = null;
      this.armies = []; this.camps = []; this.doughs = []; this.jars = []; this.stalls = []; this.blocks = []; this.shots = [];
      this.events = [];
      this.zone = { x: 0, z: 0, r: MAP_R, phase: 0, moving: false, left: TIDE[0].wait, from: null, next: null };
      this.zone.next = this.pickNext();
      this.grid = new Map();
      this.build(opt);
      this.alive = this.armies.length;
    }

    // ---- dựng đảo ----
    spot(r, clear, tries) {
      for (let i = 0; i < (tries || 40); i++) {
        const a = this.rnd() * Math.PI * 2, d = Math.sqrt(this.rnd()) * r, x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (this.free(x, z, clear)) return { x, z };
      }
      return null;
    }
    free(x, z, clear) {
      for (const b of this.blocks) if (hyp(b.x - x, b.z - z) < b.r + clear) return false;
      for (const s of this.stalls) if (hyp(s.x - x, s.z - z) < 4.5 + clear) return false;
      for (const s of this.camps) if (hyp(s.x - x, s.z - z) < 3 + clear) return false;
      return true;
    }
    build(opt) {
      const n = opt.bots == null ? 11 : opt.bots, total = n + 1, off = this.rnd() * 6.28;
      // Các đàn xuất phát cách đều nhau trên một vòng tròn, cùng số quân, nên không ai được lợi.
      const names = NAMES.slice().sort(() => this.rnd() - 0.5), starts = [];
      for (let i = 0; i < total; i++) starts.push(i);
      starts.sort(() => this.rnd() - 0.5);
      for (let i = 0; i < total; i++) {
        const a = off + (starts[i] / total) * Math.PI * 2, d = MAP_R * (starts[i] % 2 ? 0.8 : 0.56);
        const A = this.army(i === 0 ? (opt.name || 'Bạn') : names[i - 1], COLORS[i % COLORS.length], Math.cos(a) * d, Math.sin(a) * d);
        A.human = i === 0 && !opt.noHuman;
        A.skill = A.human ? 1 : LEVELS[this.level].skill; A.income = A.human ? 1 : LEVELS[this.level].income;
        this.add(A, 'ga', 3); this.add(A, 'coc', 2);
        this.armies.push(A);
      }
      const away = (p, d) => p && this.armies.every((A) => hyp(A.x - p.x, A.z - p.z) > d);
      for (let i = 0; i < 74; i++) {
        const p = this.spot(MAP_R - 5, 4);
        if (away(p, 7)) { const t = ['rom', 'tre', 'chuoi', 'tre', 'chuoi'][i % 5]; this.blocks.push({ x: p.x, z: p.z, r: t === 'rom' ? 1.9 : t === 'tre' ? 1.2 : 0.7, type: t, rot: this.rnd() * 6.28, s: 0.85 + this.rnd() * 0.35 }); }
      }
      for (let i = 0; i < 9; i++) { const p = this.spot(MAP_R - 14, 5); if (away(p, 16)) this.camp(p.x, p.z, 4 + ((this.rnd() * 5) | 0)); }
      for (let i = 0; i < 6; i++) this.stall(MAP_R * 0.75);
      for (let i = 0; i < 34; i++) { const p = this.spot(MAP_R - 6, 2); if (p) this.jars.push({ x: p.x, z: p.z, id: this.uid++ }); }
      for (let i = 0; i < 260; i++) this.sow(MAP_R - 4, 0, 0);
    }
    army(name, color, x, z) {
      return { id: this.uid++, name, color, x, z, px: x, pz: z, dx: 0, dz: 0, face: 0, units: [], lvl: 1, dough: 0, need: need(1), offers: [], offerT: 0,
        ups: { atk: 0, hp: 0, spd: 0, mag: 0, dry: 0 }, dashT: 0, dashCd: 0, alive: true, kills: 0, rank: 0, power: 0, rad: 2, think: this.rnd() * 0.4, lastHit: null, wet: false, fight: 0, got: 0 };
    }
    camp(x, z, n) {
      const A = this.army('Chuột đồng', 0x8d8478, x, z); A.mob = true; A.home = { x, z }; this.add(A, 'chuot', n); this.camps.push(A);
    }
    stall(r) {
      for (let i = 0; i < 20; i++) {
        const n = this.zone.next, a = this.rnd() * 6.28, d = Math.sqrt(this.rnd()) * r;
        const x = r > 60 ? Math.cos(a) * d : n.x + Math.cos(a) * d, z = r > 60 ? Math.sin(a) * d : n.z + Math.sin(a) * d;
        if (hyp(x, z) < MAP_R - 8 && this.free(x, z, 4)) {
          const k = ['ga', 'coc', 'ca', 'trau', 'ho'][(this.rnd() * 5) | 0];
          this.stalls.push({ id: this.uid++, x, z, kind: k, prog: 0, by: null }); return;
        }
      }
    }
    sow(r, cx, cz) {
      const a = this.rnd() * 6.28, d = Math.sqrt(this.rnd()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (hyp(x, z) > MAP_R - 3) return;
      this.doughs.push({ id: this.uid++, x, z, v: 1, c: (this.rnd() * 5) | 0, by: null, t: 0 });
    }
    drop(x, z, n) {
      for (let i = 0; i < n; i++) {
        const a = this.rnd() * 6.28, d = 0.4 + this.rnd() * 1.7;
        this.doughs.push({ id: this.uid++, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, v: 1, c: (this.rnd() * 5) | 0, by: null, t: 0 });
      }
    }

    // ---- quân ----
    maxHp(A, k) { return KINDS[k].hp * (1 + 0.18 * A.ups.hp); }
    add(A, k, n) {
      for (let i = 0; i < n; i++) {
        const a = this.rnd() * 6.28, d = 0.6 + this.rnd() * A.rad, x = A.x + Math.cos(a) * d, z = A.z + Math.sin(a) * d;
        A.units.push({ id: this.uid++, k, A, x, z, px: x, pz: z, vx: 0, vz: 0, hp: this.maxHp(A, k), cd: this.rnd() * 0.5, seek: this.rnd() * 0.3, tgt: null, ang: A.face, sx: 0, sz: 0, hit: 0, act: 0, leap: 0, born: this.time, run: 0 });
      }
      // Quá đông thì con yếu nhất nhường chỗ.
      while (A.units.length > MAX_UNITS) {
        let w = 0;
        for (let i = 1; i < A.units.length; i++) if (KINDS[A.units[i].k].cost < KINDS[A.units[w].k].cost) w = i;
        A.units.splice(w, 1);
      }
      this.arrange(A);
    }
    arrange(A) {
      // Con đánh xa đứng giữa, con đánh gần đứng ngoài, xếp theo hình hoa hướng dương.
      const inner = { ca: 0, coc: 1, rong: 2, ga: 3, ho: 4, trau: 5, chuot: 3 };
      const list = A.units.slice().sort((a, b) => inner[a.k] - inner[b.k] || a.id - b.id);
      let area = 0;
      list.forEach((u, i) => {
        const s = KINDS[u.k].r / 0.48; area += s * s;
        const d = GAP * Math.sqrt(Math.max(0, area - 0.5)) * 0.92, a = i * 2.39996;
        u.sx = Math.cos(a) * d; u.sz = Math.sin(a) * d;
      });
      A.rad = Math.max(1.2, GAP * Math.sqrt(area));
      let p = 0; for (const u of A.units) p += KINDS[u.k].cost;
      A.power = p * (1 + 0.09 * A.ups.atk) * (1 + 0.09 * A.ups.hp);
    }
    speed(A) { return SPEED * (1 + 0.07 * A.ups.spd) * (A.dashT > 0 ? 1.75 : 1) * (A.wet ? 0.88 : 1); }
    dash(A) { if (A.alive && A.dashCd <= 0) { A.dashT = 1.4; A.dashCd = 11; this.events.push({ t: 'dash', A }); return true; } return false; }

    // ---- lên cấp và chọn thẻ ----
    offer(A) {
      const w = { ga: 10, coc: 10, ca: 6, trau: A.lvl >= 3 ? 9 : 4, ho: A.lvl >= 4 ? 8 : 1, rong: A.lvl >= 7 ? 5 : 0 };
      const out = [], take = (tab) => { let s = 0; for (const k in tab) s += tab[k]; let r = this.rnd() * s; for (const k in tab) { r -= tab[k]; if (r <= 0 && tab[k] > 0) return k; } return Object.keys(tab)[0]; };
      const nUnit = A.lvl <= 3 ? 3 : 2;
      for (let i = 0; i < nUnit; i++) {
        const k = take(w); w[k] = 0;
        // Cấp càng cao, thẻ càng nhiều quân.
        const f = 1 + (A.lvl - 1) * 0.075, n = Math.max(1, Math.round(KINDS[k].pack * f - 0.05));
        out.push({ type: 'unit', k, n });
      }
      if (nUnit < 3) {
        const u = {}; for (const k in UPS) if (A.ups[k] < UP_MAX[k]) u[k] = k === 'atk' || k === 'hp' ? 5 : 2;
        out.push(Object.keys(u).length ? { type: 'up', k: take(u) } : { type: 'unit', k: 'ga', n: 5 });
      }
      return out;
    }
    score(A, c) {
      if (c.type === 'unit') {
        const same = A.units.filter((u) => u.k === c.k).length;
        const full = Math.max(0, A.units.length + c.n - MAX_UNITS);
        return KINDS[c.k].cost * c.n - (c.k === 'ca' && same > 3 ? 3 : 0) - full * 1.1;
      }
      return (c.k === 'atk' || c.k === 'hp' ? 0.085 : 0.045) * A.power + 0.8;
    }
    best(A, cards) { let b = 0; cards.forEach((c, i) => { if (this.score(A, c) > this.score(A, cards[b])) b = i; }); return b; }
    choose(A, i) {
      const cards = A.offers[0]; if (!cards || !cards[i]) return false;
      const c = cards[i]; A.offers.shift(); A.offerT = 0;
      if (c.type === 'unit') this.add(A, c.k, c.n);
      else {
        A.ups[c.k]++;
        if (c.k === 'hp') for (const u of A.units) u.hp += KINDS[u.k].hp * 0.18;
        this.arrange(A);
      }
      this.events.push({ t: 'card', A, c }); return true;
    }
    gain(A, v) {
      if (A.mob) return;
      A.dough += v * A.income; A.got += v;
      while (A.dough >= A.need) {
        A.dough -= A.need; A.lvl++; A.need = need(A.lvl); A.offers.push(this.offer(A)); this.events.push({ t: 'level', A });
      }
    }

    // ---- nước lụt ----
    pickNext() {
      const z = this.zone, r = TIDE[z.phase].r, a = this.rnd() * 6.28, d = Math.sqrt(this.rnd()) * Math.max(0, z.r - r) * 0.85;
      return { x: z.x + Math.cos(a) * d, z: z.z + Math.sin(a) * d, r };
    }
    tide(dt) {
      const z = this.zone; if (z.phase >= TIDE.length) return;
      z.left -= dt; const T = TIDE[z.phase];
      if (!z.moving) {
        if (z.left <= 0) { z.moving = true; z.left = T.move; z.from = { x: z.x, z: z.z, r: z.r }; this.events.push({ t: 'tide', on: true }); }
        return;
      }
      const f = 1 - Math.max(0, z.left) / T.move, n = z.next;
      z.x = z.from.x + (n.x - z.from.x) * f; z.z = z.from.z + (n.z - z.from.z) * f; z.r = z.from.r + (n.r - z.from.r) * f;
      if (z.left <= 0) {
        z.phase++; z.moving = false;
        if (z.phase < TIDE.length) {
          z.left = TIDE[z.phase].wait; z.next = this.pickNext();
          // Quầy mới mở trong vòng an toàn kế tiếp, nên các đàn có lý do gặp nhau.
          if (z.phase < 5) for (let i = 0; i < 4 - (z.phase >> 1); i++) this.stall(Math.max(4, z.next.r * 0.9));
          this.events.push({ t: 'tide', on: false });
        }
      }
    }
    tideDmg() { return TIDE[Math.min(this.zone.phase, TIDE.length - 1)].dmg; }

    // ---- đánh nhau ----
    hurt(u, dmg, by) {
      if (u.hp <= 0) return;
      u.hp -= dmg; u.hit = 0.16; if (by) { u.A.lastHit = by; u.A.lastHitT = this.time; u.A.fight = 1; by.fight = 1; }
    }
    near(x, z, r, fn) {
      const c = 3, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const l = this.grid.get(i * 4096 + j); if (l) for (const u of l) fn(u); }
    }
    findTarget(u, r) {
      let b = null, bd = r;
      this.near(u.x, u.z, r + 1, (o) => {
        if (o.A === u.A || o.hp <= 0 || (u.A.mob && o.A.mob)) return;
        const d = hyp(o.x - u.x, o.z - u.z) - KINDS[o.k].r; if (d < bd) { bd = d; b = o; }
      });
      return b;
    }
    stepUnit(u, dt, sp, still) {
      const K = KINDS[u.k], A = u.A;
      u.px = u.x; u.pz = u.z; u.cd -= dt; u.seek -= dt; u.leap -= dt; if (u.hit > 0) u.hit -= dt; if (u.act > 0) u.act -= dt;
      if (u.tgt && (u.tgt.hp <= 0 || !u.tgt.A.alive)) u.tgt = null;
      if (u.seek <= 0) {
        u.seek = 0.28;
        u.tgt = this.findTarget(u, K.shot ? K.range : still ? 8 : 3.2);
      }
      let gx = A.x + u.sx, gz = A.z + u.sz, max = sp * 1.35, t = u.tgt;
      const td = t ? hyp(t.x - u.x, t.z - u.z) - KINDS[t.k].r : 99;
      // Con đánh gần chỉ rời đàn trong một khoảng ngắn, rồi phải quay về.
      if (t && !K.shot && hyp(t.x - A.x, t.z - A.z) < A.rad + (still ? 9 : 3.5)) {
        if (td > K.range * 0.8) { gx = t.x; gz = t.z; } else { gx = u.x; gz = u.z; }
        if (K.leap && td > 2.2 && td < 8 && u.leap <= 0) { u.leap = 4; u.act = 0.4; }
        if (K.leap && u.leap > 3.6) max *= 2.4;
      }
      const dx = gx - u.x, dz = gz - u.z, d = hyp(dx, dz);
      const want = Math.min(max, d * 5), k = Math.min(1, dt * 12);
      u.vx += ((d > 0.05 ? dx / d * want : 0) - u.vx) * k; u.vz += ((d > 0.05 ? dz / d * want : 0) - u.vz) * k;
      u.x += u.vx * dt; u.z += u.vz * dt;
      const v = hyp(u.vx, u.vz); u.run = v;
      if (u.cd <= 0) {
        if (K.heal) {
          let w = null, wr = 0.97;
          for (const o of A.units) { if (o.wet || o.hp <= 0) continue; /* đang ngâm nước thì không chữa được, nếu không đàn cá sống mãi trong lụt */ const f = o.hp / this.maxHp(A, o.k); if (f < wr && hyp(o.x - u.x, o.z - u.z) < K.range + 2) { wr = f; w = o; } }
          if (w) { w.hp = Math.min(this.maxHp(A, w.k), w.hp + K.heal * (1 + 0.15 * A.ups.atk)); u.cd = K.cd; u.act = 0.3; this.events.push({ t: 'heal', u: w }); }
        }
        if (u.cd <= 0 && t && td <= K.range) {
          u.cd = K.cd * (0.92 + this.rnd() * 0.16); u.act = 0.3;
          const dmg = K.atk * (1 + 0.15 * A.ups.atk);
          if (K.shot) this.shots.push({ x: u.x, z: u.z, sx: u.x, sz: u.z, tx: t.x, tz: t.z, to: t, A, dmg, t: 0, dur: Math.max(0.12, td / 17), kind: K.shot, splash: K.splash || 0 });
          else {
            // Trâu húc trúng cả đám đứng sát nhau, nên khắc đàn gà đông.
            if (K.sweep) this.near(t.x, t.z, K.sweep, (o) => { if (o !== t && o.A !== A && hyp(o.x - t.x, o.z - t.z) < K.sweep) this.hurt(o, dmg * 0.5, A); });
            this.hurt(t, dmg, A); this.events.push({ t: 'hit', x: t.x, z: t.z, u: t });
            if (K.knock) { const m = K.knock / Math.max(0.5, td + 0.8) / (KINDS[t.k].r * 1.6); t.x += (t.x - u.x) * m; t.z += (t.z - u.z) * m; }
          }
        }
      }
      if (t && td <= K.range + 0.5) u.ang = Math.atan2(t.x - u.x, t.z - u.z);
      else if (v > 0.6) u.ang = Math.atan2(u.vx, u.vz);
    }
    pushOut(o, pad) {
      for (const b of this.blocks) {
        const dx = o.x - b.x, dz = o.z - b.z, m = b.r + pad; if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
        const d = hyp(dx, dz) || 0.01; if (d < m) { o.x = b.x + dx / d * m; o.z = b.z + dz / d * m; }
      }
      const d = hyp(o.x, o.z); if (d > MAP_R - 1.5) { o.x *= (MAP_R - 1.5) / d; o.z *= (MAP_R - 1.5) / d; }
    }

    // ---- một bước ----
    step() {
      const dt = STEP; if (this.over) return;
      this.time += dt; this.tide(dt);
      const Z = this.zone, all = this.armies.concat(this.camps);
      this.grid.clear();
      for (const A of all) if (A.alive) for (const u of A.units) {
        const key = Math.floor(u.x / 3) * 4096 + Math.floor(u.z / 3), l = this.grid.get(key); if (l) l.push(u); else this.grid.set(key, [u]);
      }
      for (const A of all) {
        if (!A.alive) continue;
        A.px = A.x; A.pz = A.z; A.dashT -= dt; A.dashCd -= dt; A.fight -= dt;
        if (A.mob) this.mob(A);
        else {
          if (root.THAI && (!A.human || A.auto)) { A.think -= dt; if (A.think <= 0) { A.think = 0.3; root.THAI.think(this, A); } }
          if (A.offers.length) {
            A.offerT += dt;
            if (!A.human) this.choose(A, A.skill > this.rnd() ? this.best(A, A.offers[0]) : (this.rnd() * 3) | 0);
            else if (A.offerT > (A.auto ? 1.2 : 9)) this.choose(A, this.best(A, A.offers[0]));
          }
        }
        const m = hyp(A.dx, A.dz), sp = this.speed(A);
        if (m > 0.05) {
          const f = Math.min(1, m) / m; A.x += A.dx * f * sp * dt; A.z += A.dz * f * sp * dt; A.face = Math.atan2(A.dx, A.dz);
          this.pushOut(A, 0.8);
        }
        const still = m <= 0.05;
        for (const u of A.units) this.stepUnit(u, dt, sp, still || A.mob);
      }
      // Không cho hai con đứng chồng lên nhau.
      for (const A of all) if (A.alive) for (const u of A.units) {
        const r = KINDS[u.k].r;
        this.near(u.x, u.z, r + 1, (o) => {
          if (o.id <= u.id || o.hp <= 0) return;
          const dx = o.x - u.x, dz = o.z - u.z, m = (r + KINDS[o.k].r) * 0.95, q = dx * dx + dz * dz;
          if (q < m * m) { const d = Math.sqrt(q) || 0.01, p = (m - d) / d * 0.28; const mo = KINDS[o.k].hp, mu = KINDS[u.k].hp, f = mo / (mo + mu); u.x -= dx * p * f; u.z -= dz * p * f; o.x += dx * p * (1 - f); o.z += dz * p * (1 - f); }
        });
        this.pushOut(u, r * 0.6);
      }
      this.fly(dt);
      // Bột gặp nước thì tan.
      const td = this.tideDmg();
      for (const A of all) {
        if (!A.alive) continue;
        let wet = 0; const dry = Math.pow(0.65, A.ups.dry);
        for (const u of A.units) {
          u.wet = hyp(u.x - Z.x, u.z - Z.z) > Z.r;
          if (u.wet) { wet++; u.hp -= this.maxHp(A, u.k) * td * dry * (KINDS[u.k].wet || 1) * dt; }
        }
        A.wet = hyp(A.x - Z.x, A.z - Z.z) > Z.r; A.wetN = wet;
      }
      this.reap(all); this.items(dt);
    }
    mob(A) {
      // Chuột giữ hang, chỉ đuổi một đoạn ngắn.
      let t = null, bd = 9;
      for (const B of this.armies) if (B.alive) { const d = hyp(B.x - A.home.x, B.z - A.home.z) - B.rad; if (d < bd) { bd = d; t = B; } }
      const g = t && bd < 5 ? t : A.home, dx = g.x - A.x, dz = g.z - A.z, d = hyp(dx, dz);
      const lim = hyp(A.x - A.home.x, A.z - A.home.z) > 5 && g !== A.home;
      if (d > 0.6 && !lim) { A.dx = dx / d * 0.6; A.dz = dz / d * 0.6; } else A.dx = A.dz = 0;
    }
    fly(dt) {
      const L = this.shots;
      for (let i = L.length - 1; i >= 0; i--) {
        const s = L[i]; s.t += dt; if (s.to.hp > 0) { s.tx = s.to.x; s.tz = s.to.z; }
        const f = Math.min(1, s.t / s.dur); s.x = s.sx + (s.tx - s.sx) * f; s.z = s.sz + (s.tz - s.sz) * f;
        if (f < 1) continue;
        if (s.splash) {
          this.near(s.tx, s.tz, s.splash, (o) => { if (o.A !== s.A && hyp(o.x - s.tx, o.z - s.tz) < s.splash) this.hurt(o, s.dmg, s.A); });
          this.events.push({ t: 'boom', x: s.tx, z: s.tz });
        } else if (s.to.hp > 0) { this.hurt(s.to, s.dmg, s.A); this.events.push({ t: 'hit', x: s.tx, z: s.tz, u: s.to }); }
        L[i] = L[L.length - 1]; L.pop();
      }
    }
    reap(all) {
      const out = [];
      for (const A of all) {
        if (!A.alive) continue;
        let dead = false;
        for (let i = A.units.length - 1; i >= 0; i--) {
          const u = A.units[i]; if (u.hp > 0) continue;
          dead = true; A.units.splice(i, 1); this.events.push({ t: 'die', u });
          // Chết khô thì rơi bột, chết trong nước thì tan mất.
          if (!u.wet) this.drop(u.x, u.z, Math.max(1, Math.round(KINDS[u.k].cost * (A.mob ? 1.6 : 1.05))));
        }
        if (!dead) continue;
        if (A.units.length) this.arrange(A); else out.push(A);
      }
      // Nhiều đàn tan cùng lúc thì đàn hạ được nhiều hơn xếp trên.
      out.sort((a, b) => a.kills - b.kills || a.got - b.got);
      for (const A of out) {
        A.alive = false; A.power = 0;
        if (A.mob) { this.drop(A.x, A.z, 5); continue; }
        const by = A.lastHit && !A.lastHit.mob && this.time - A.lastHitT < 6 ? A.lastHit : null;
        A.rank = this.alive--; A.diedAt = this.time; A.by = by; if (by) { by.kills++; this.drop(A.x, A.z, 8); }
        this.events.push({ t: 'out', A, by });
      }
      if (out.length) this.camps = this.camps.filter((c) => c.alive);
      if (this.alive <= 1) {
        const w = this.armies.find((a) => a.alive) || this.armies.find((a) => a.rank === 1);
        w.rank = 1; this.winner = w; this.over = true; this.events.push({ t: 'end', A: w });
      }
    }
    items(dt) {
      const Z = this.zone, D = this.doughs, live = this.armies.filter((a) => a.alive);
      for (let i = D.length - 1; i >= 0; i--) {
        const p = D[i]; let gone = false;
        if (p.by) { p.t += dt; if (p.t > 0.28) { if (p.by.alive) { this.gain(p.by, p.v); this.events.push({ t: 'pick', A: p.by }); } gone = true; } }
        else {
          for (const A of live) { const r = A.rad + 1.1 + A.ups.mag * 1.3, dx = A.x - p.x, dz = A.z - p.z; if (dx * dx + dz * dz < r * r) { p.by = A; break; } }
          if (!p.by && hyp(p.x - Z.x, p.z - Z.z) > Z.r + 3) gone = true;
        }
        if (gone) { D[i] = D[D.length - 1]; D.pop(); }
      }
      const want = 40 + 220 * Math.pow(Z.r / MAP_R, 1.4);
      if (D.length < want && this.rnd() < 0.6 && Z.r > 6) this.sow(Z.r - 2, Z.x, Z.z);
      for (let i = this.jars.length - 1; i >= 0; i--) {
        const j = this.jars[i]; let hit = false;
        for (const A of live) if (hyp(A.x - j.x, A.z - j.z) < A.rad + 0.5) { hit = true; break; }
        if (hit) { this.jars.splice(i, 1); this.drop(j.x, j.z, 5 + ((this.rnd() * 3) | 0)); this.events.push({ t: 'jar', x: j.x, z: j.z }); }
      }
      for (let i = this.stalls.length - 1; i >= 0; i--) {
        const s = this.stalls[i], inn = live.filter((A) => hyp(A.x - s.x, A.z - s.z) < 4.6);
        if (hyp(s.x - Z.x, s.z - Z.z) > Z.r + 2) { this.stalls.splice(i, 1); this.events.push({ t: 'sunk', x: s.x, z: s.z }); continue; }
        if (inn.length === 1) {
          if (s.by !== inn[0]) { s.by = inn[0]; s.prog = 0; }
          s.prog += dt / 2.6;
          if (s.prog >= 1) {
            const n = Math.max(1, Math.round(4.5 * (1 + this.zone.phase * 0.3) / KINDS[s.kind].cost));
            this.add(s.by, s.kind, n); this.stalls.splice(i, 1); this.events.push({ t: 'stall', A: s.by, k: s.kind, n, x: s.x, z: s.z });
          }
        } else if (!inn.length) s.prog = Math.max(0, s.prog - dt / 2);
      }
    }
    board() { return this.armies.slice().sort((a, b) => (b.alive - a.alive) || (a.alive ? b.power - a.power : a.rank - b.rank)); }
  }

  root.TH = { Sim, KINDS, UPS, TIDE, LEVELS, MAP_R, STEP, MAX_UNITS, rng };
})(globalThis);
