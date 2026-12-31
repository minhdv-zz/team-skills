// Luật chơi. Không đụng tới hình ảnh, nên chạy được cả trong trình duyệt lẫn trong node (thư mục tests).
// Mỗi người chơi là một nhân vật tò he duy nhất. Muốn cân bằng lại game thì sửa các bảng số ở đầu file này.
(function (root) {
  'use strict';

  const MAP_R = 78;        // bán kính đảo, mét
  const STEP = 1 / 30;     // một bước tính, giây
  const GAP = 1.05;        // khoảng cách giữa hai con chuột trong một ổ
  const BODY = 1.5;        // nhân vật to hơn con vật cùng loại đứng làm cảnh bao nhiêu lần

  // range của nhân vật tính từ mép người này tới mép người kia; spd là mét/giây.
  const KINDS = {
    ga:    { name: 'Gà trống', role: 'Mổ nhanh, chạy nhanh',       hp: 1000, atk: 36, cd: 0.42, range: 1.1, r: 0.46, spd: 7.5 },
    coc:   { name: 'Cóc tía',  role: 'Phun từ xa, máu mỏng',       hp: 840, atk: 42, cd: 0.75, range: 9,   r: 0.48, spd: 6.9, shot: 'spit' },
    ca:    { name: 'Cá chép',  role: 'Tự hồi máu, cấp 8 hóa rồng', hp: 900, atk: 30, cd: 0.6,  range: 7.5, r: 0.5,  spd: 7.0, shot: 'drop', wet: 0.5 },
    trau:  { name: 'Trâu',     role: 'Trâu bò, húc văng địch',     hp: 1420, atk: 56, cd: 0.95, range: 1.3, r: 0.72, spd: 6.7, sweep: 2.6 },
    ho:    { name: 'Hổ',       role: 'Vồ xa, cắn rất đau',         hp: 1040, atk: 60, cd: 0.8,  range: 1.2, r: 0.66, spd: 7.2 },
    rong:  { name: 'Rồng',     role: 'Phun lửa cả vùng',           hp: 960,  atk: 40, cd: 0.9,  range: 8,   r: 0.72, spd: 7.1, shot: 'fire', splash: 2.6, wet: 0.5 },
    chuot: { name: 'Chuột đồng', role: '',  hp: 110,  atk: 14,  cd: 0.9, range: 1.2, r: 0.45, cost: 0.9, spd: 4 },
    thuong: { name: 'Thuồng luồng', role: '', hp: 4200, atk: 120, cd: 1.5, range: 10, r: 1.7, cost: 15,  spd: 4, shot: 'wave', splash: 3, wet: 0.02 },
  };
  const HEROES = ['ga', 'coc', 'ca', 'trau', 'ho'];
  const PEACE = 20;        // mấy giây đầu trận người chơi chưa đánh được nhau, chỉ nhặt bột và đánh chuột
  const EVOLVE = 8;        // cấp cá chép hóa rồng

  // Chiêu riêng của từng con, bấm phím cách. dmg là số lần sức đánh thường.
  const SKILLS = {
    ga:   { name: 'Đá xoáy',   role: 'Lao tới, đá trúng mọi thứ trên đường', cd: 5,   reach: 8,  dmg: 2.2, time: 0.3 },
    coc:  { name: 'Nhảy cóc',  role: 'Nhảy bổng lên, chỗ đáp xuống bị dậm đau và chậm chân', cd: 6.5, reach: 9, dmg: 2, time: 0.55, area: 3.6 },
    ca:   { name: 'Vẫy đuôi',  role: 'Hồi 18% máu, sóng đẩy văng kẻ đứng gần', cd: 8, reach: 0, dmg: 1.4, time: 0, area: 5.5, heal: 0.18 },
    trau: { name: 'Húc',       role: 'Húc thẳng một mạch, văng hết ra ngoài', cd: 7,  reach: 12, dmg: 1.7, time: 0.7, knock: 5 },
    ho:   { name: 'Vồ',        role: 'Nhảy bổ vào đối thủ gần nhất',        cd: 6,   reach: 11, dmg: 2.3, time: 0.42, area: 2.4 },
    rong: { name: 'Vòng lửa',  role: 'Lửa bùng quanh người, hồi 12% máu',   cd: 8,   reach: 0,  dmg: 2, time: 0, area: 7, heal: 0.12 },
  };

  // Đồ trong giỏ quà. Mỗi người cầm tối đa hai món, dùng bằng phím E.
  const ITEMS = {
    phao: { name: 'Pháo đất',  role: 'Ném nổ đối thủ gần nhất' },
    quat: { name: 'Quạt mo',   role: 'Thổi văng mọi kẻ đứng gần' },
    keo:  { name: 'Kẹo kéo',   role: 'Dính chân mọi kẻ quanh đây' },
    be:   { name: 'Bè chuối',  role: '10 giây không sợ nước' },
  };
  const BUFF = { drum: 8, raft: 10, stick: 3 };

  // Thẻ lên cấp. w là độ hay gặp.
  const UPS = {
    atk:   { name: 'Bột đỏ',       role: 'Đánh đau hơn 15%',            max: 6, w: 6 },
    hp:    { name: 'Nếp dẻo',      role: 'Thêm 18% máu',                max: 6, w: 6 },
    haste: { name: 'Tay thoăn thoắt', role: 'Đánh nhanh hơn 12%',       max: 5, w: 5 },
    crit:  { name: 'Ớt hiểm',      role: 'Thêm 12% cơ hội đánh đau gấp đôi', max: 4, w: 3.5 },
    multi: { name: 'Nặn thêm tay', role: 'Mỗi đòn đánh thêm một nhát phụ', max: 2, w: 2.5 },
    leech: { name: 'Mật mía',      role: 'Đánh trúng thì hồi 7% sát thương', max: 3, w: 3 },
    armor: { name: 'Mo cau',       role: 'Bớt 9% đòn phải chịu',        max: 4, w: 3.5 },
    regen: { name: 'Nước gừng',    role: 'Mỗi giây hồi 0,8% máu',       max: 3, w: 3 },
    cool:  { name: 'Trà đá',       role: 'Chiêu hồi nhanh hơn 14%',     max: 4, w: 3.5 },
    spd:   { name: 'Guốc mộc',     role: 'Chạy nhanh hơn 5%',           max: 4, w: 3 },
    mag:   { name: 'Tay dính bột', role: 'Hút bột từ xa hơn',           max: 3, w: 2 },
    dry:   { name: 'Áo lá chuối',  role: 'Nước làm tan chậm hơn 35%',   max: 3, w: 1.5 },
  };

  // Mỗi đợt lụt: đứng yên bao lâu, dâng trong bao lâu, còn bán kính bao nhiêu, mỗi giây mất mấy phần máu.
  const TIDE = [
    { wait: 28, move: 22, r: 54, dmg: 0.035 },
    { wait: 22, move: 18, r: 37, dmg: 0.05 },
    { wait: 18, move: 16, r: 25, dmg: 0.075 },
    { wait: 15, move: 14, r: 15, dmg: 0.11 },
    { wait: 12, move: 13, r: 7,  dmg: 0.16 },
    { wait: 8,  move: 15, r: 0,  dmg: 0.24 },
  ];

  // income: máy nhặt bột được mấy phần; skill: độ khôn; hit: máy đánh bạn đau mấy phần.
  const LEVELS = {
    de:  { name: 'Dễ',  income: 0.62, skill: 0.4, hit: 0.75,  note: 'Máy phản ứng kém, lớn chậm, đánh bạn nhẹ tay.' },
    vua: { name: 'Vừa', income: 0.85, skill: 0.65, hit: 0.9,  note: 'Máy lớn chậm hơn bạn chút xíu, nhưng biết chọn kẻ yếu để đánh.' },
    kho: { name: 'Khó', income: 1.0,  skill: 1.0,  hit: 1.0,  note: 'Máy lớn nhanh ngang bạn, đánh và chạy lụt rất khéo.' },
  };

  const NAMES = ['Tí Sún', 'Bà Năm Bột', 'Cu Tèo', 'Ông Kẹ', 'Bé Na', 'Chú Cuội', 'Tám Khoai', 'Cô Ba Nếp', 'Út Lì', 'Mít Ướt', 'Sáu Lúa', 'Bờm', 'Tư Ếch', 'Mợ Hai Tre', 'Bi Ve', 'Cả Ngố'];
  const COLORS = [0xff3f7a, 0x2d7ff0, 0xffb300, 0x7a45d6, 0x12a86b, 0xe8590c, 0x18b7d4, 0x8a4b2a, 0x8fc31f, 0x3b4a6b, 0x9be3c0, 0xf7f0e3, 0xc21f3a, 0xd98bf0, 0x5f7a1f, 0x9aa6b8];

  // Ruộng, đường làng: phần hình dùng để vẽ, phần luật dùng để không đặt nhà hay cây chắn lên đó.
  const FIELDS = [[-43, -26, 0.3, 4, 3, 9.4, 6.8], [36, -37, -0.5, 3, 4, 9.4, 6.8], [42, 28, 0.7, 4, 3, 8.6, 6.8], [-30, 40, -0.25, 4, 3, 9.4, 6.8], [3, -56, 0.05, 3, 2, 10, 6.8], [-59, 13, 1.3, 3, 2, 8.6, 6.8], [7, 24, 0.1, 2, 2, 8, 6.4]];
  const ROADS = [[[-78, -3], [-49, -7], [-25, 3], [0, 0], [30, -7], [52, 2], [81, 0]], [[-11, -78], [-16, -41], [-5, -18], [0, 0], [-8, 25], [8, 49], [3, 81]], [[51, 57], [25, 39], [18, 16], [0, 0], [-16, 18], [-49, 33], [-66, 49]]];
  const YARD = 12;
  function inField(x, z, pad) {
    for (const [cx, cz, a, nx, nz, w, h] of FIELDS) { const dx = x - cx, dz = z - cz, u = dx * Math.cos(a) + dz * Math.sin(a), v = -dx * Math.sin(a) + dz * Math.cos(a); if (Math.abs(u) < nx * w / 2 + pad && Math.abs(v) < nz * h / 2 + pad) return true; }
    return false;
  }
  function onRoad(x, z, pad) {
    if (Math.hypot(x, z) < YARD + pad) return true;
    for (const p of ROADS) for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 2 + pad) return true; }
    return false;
  }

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
  const need = (lvl) => 5 + lvl * 2.5;
  const hyp = Math.hypot;

  class Sim {
    constructor(opt) {
      opt = opt || {};
      this.seed = opt.seed == null ? (Math.random() * 1e9) | 0 : opt.seed;
      this.rnd = rng(this.seed);
      this.level = LEVELS[opt.level] ? opt.level : 'vua';
      this.time = 0; this.uid = 1; this.over = false; this.winner = null;
      this.armies = []; this.camps = []; this.doughs = []; this.jars = []; this.stalls = []; this.blocks = []; this.shots = [];
      this.cakes = []; this.pigs = []; this.gifts = []; this.drums = [];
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
      const n = opt.bots == null ? 15 : opt.bots, total = n + 1, off = this.rnd() * 6.28;
      // Mọi người xuất phát cách đều nhau trên hai vòng tròn, đều ở cấp 1.
      const names = NAMES.slice().sort(() => this.rnd() - 0.5), starts = [], bag = [];
      while (bag.length < total + 5) bag.push(...HEROES.slice().sort(() => this.rnd() - 0.5));
      for (let i = 0; i < total; i++) starts.push(i);
      starts.sort(() => this.rnd() - 0.5);
      for (let i = 0; i < total; i++) {
        const a = off + (starts[i] / total) * Math.PI * 2, d = MAP_R * (starts[i] % 2 ? 0.82 : 0.52), k = i === 0 && HEROES.includes(opt.hero) ? opt.hero : bag[i], L = LEVELS[this.level];
        const A = this.army(i === 0 ? (opt.name || 'Bạn') : names[i - 1], COLORS[i % COLORS.length], Math.cos(a) * d, Math.sin(a) * d);
        A.human = i === 0 && !opt.noHuman; A.face = Math.atan2(-A.x, -A.z);
        A.skill = A.human ? 1 : L.skill; A.income = A.human ? 1 : L.income; A.hit = opt.noHuman ? 1 : L.hit;
        this.hero(A, k); this.armies.push(A);
      }
      const away = (p, d) => p && this.armies.every((A) => hyp(A.x - p.x, A.z - p.z) > d);
      const SOLID = { ngoi: 3.3, tranh: 2.9, da: 1.3, ao: 3.5, rom: 1.9, tre: 1.2, chuoi: 0.7 };
      const plant = (t, n, gap) => {
        for (let i = 0; i < n; i++) for (let k = 0; k < 12; k++) {
          const r = SOLID[t], p = this.spot(MAP_R - 5 - r, gap + r, 10); if (!away(p, 6 + r) || inField(p.x, p.z, r * 0.7) || onRoad(p.x, p.z, r * 0.8)) continue;
          const house = t === 'ngoi' || t === 'tranh'; this.blocks.push({ x: p.x, z: p.z, r, type: t, rot: house ? (this.rnd() - 0.5) * 1.3 : this.rnd() * 6.28, s: house || t === 'ao' ? 1 : 0.85 + this.rnd() * 0.35 }); break;
        }
      };
      plant('ngoi', 5, 5); plant('tranh', 6, 5); plant('ao', 4, 5); plant('da', 8, 4.5); plant('rom', 10, 4); plant('tre', 16, 3.5); plant('chuoi', 18, 3);
      for (let i = 0; i < 14; i++) { const p = this.spot(MAP_R - 10, 5); if (away(p, 11)) this.camp(p.x, p.z, 3 + ((this.rnd() * 3) | 0)); }
      for (let i = 0; i < 6; i++) this.stall(MAP_R * 0.75, true);
      for (let i = 0; i < 40; i++) { const p = this.spot(MAP_R - 6, 2); if (p) this.jars.push({ x: p.x, z: p.z, id: this.uid++ }); }
      for (let i = 0; i < 5; i++) { const p = this.spot(MAP_R * 0.7, 3); if (away(p, 8)) this.drums.push({ id: this.uid++, x: p.x, z: p.z, cd: 0 }); }
      for (let i = 0; i < 18; i++) this.cake(MAP_R - 6, 0, 0);
      for (let i = 0; i < 7; i++) this.pig(MAP_R - 12, 0, 0);
      for (let i = 0; i < 20; i++) this.gift(MAP_R - 8, 0, 0);
      for (let i = 0; i < 220; i++) this.sow(MAP_R - 4, 0, 0);
    }
    army(name, color, x, z) {
      const ups = {}; for (const k in UPS) ups[k] = 0;
      return { id: this.uid++, name, color, x, z, px: x, pz: z, dx: 0, dz: 0, face: 0, units: [], me: null, lvl: 1, dough: 0, need: need(1), offers: [], offerT: 0, ups, size: 1,
        skCd: 0, skMax: 1, mv: null, slow: 0, cast: 0, alive: true, kills: 0, rank: 0, power: 0, rad: 2, think: this.rnd() * 0.4, lastHit: null, items: [], drum: 0, raft: 0, stick: 0, wet: false, fight: 0, foughtT: -9, got: 0, dealt: 0, hit: 1 };
    }
    camp(x, z, n) {
      const A = this.army('Chuột đồng', 0x8d8478, x, z); A.mob = true; A.home = { x, z }; this.add(A, 'chuot', n); this.camps.push(A);
    }
    stall(r, all) {
      for (let i = 0; i < 20; i++) {
        const n = this.zone.next, a = this.rnd() * 6.28, d = Math.sqrt(this.rnd()) * r;
        const x = all ? Math.cos(a) * d : n.x + Math.cos(a) * d, z = all ? Math.sin(a) * d : n.z + Math.sin(a) * d;
        if (hyp(x, z) < MAP_R - 8 && this.free(x, z, 4)) {
          this.stalls.push({ id: this.uid++, x, z, kind: HEROES[(this.rnd() * 5) | 0], prog: 0, by: null }); return;
        }
      }
    }
    place(r, cx, cz, clear) {
      for (let i = 0; i < 8; i++) { const a = this.rnd() * 6.28, d = Math.sqrt(this.rnd()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (hyp(x, z) < MAP_R - 5 && this.free(x, z, clear)) return { x, z }; }
      return null;
    }
    cake(r, cx, cz) { const p = this.place(r, cx, cz, 1); if (p) this.cakes.push({ id: this.uid++, x: p.x, z: p.z }); } // bánh chưng, ăn vào thì hồi máu
    pig(r, cx, cz) { const p = this.place(r, cx, cz, 1); if (p) this.pigs.push({ id: this.uid++, x: p.x, z: p.z, px: p.x, pz: p.z, ang: this.rnd() * 6.28, t: 0, breath: 2.6, tired: 0, run: 0 }); }
    gift(r, cx, cz) { const p = this.place(r, cx, cz, 1.5); if (p) this.gifts.push({ id: this.uid++, x: p.x, z: p.z }); }
    sow(r, cx, cz) {
      const a = this.rnd() * 6.28, d = Math.sqrt(this.rnd()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (hyp(x, z) > MAP_R - 3 || this.blocks.some((b) => hyp(b.x - x, b.z - z) < b.r + 0.5)) return;
      this.doughs.push({ id: this.uid++, x, z, v: 1, c: (this.rnd() * 5) | 0, by: null, t: 0 });
    }
    drop(x, z, n) {
      for (let i = 0; i < n; i++) {
        const a = this.rnd() * 6.28, d = 0.4 + this.rnd() * 1.7;
        const p = { id: this.uid++, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, v: 1, c: (this.rnd() * 5) | 0, by: null, t: 0 }; this.pushOut(p, 0.5); this.doughs.push(p);
      }
    }

    // ---- nhân vật ----
    truce(A, B) { return this.time < PEACE && !A.mob && !B.mob; }
    maxHp(A, k) { return KINDS[k].hp * (A.me ? (1 + 0.05 * (A.lvl - 1)) * (1 + 0.18 * A.ups.hp) : 1); }
    unit(A, k, x, z) { return { id: this.uid++, k, A, x, z, px: x, pz: z, vx: 0, vz: 0, hp: 0, cd: this.rnd() * 0.5, seek: this.rnd() * 0.3, tgt: null, ang: A.face, sx: 0, sz: 0, hit: 0, act: 0, born: this.time, run: 0, lift: 0 }; }
    hero(A, k) { A.me = this.unit(A, k, A.x, A.z); A.units = [A.me]; A.me.hp = this.maxHp(A, k); A.skMax = this.skillCd(A); this.grow(A); }
    add(A, k, n) { // chỉ dùng cho chuột và thuồng luồng
      for (let i = 0; i < n; i++) { const a = this.rnd() * 6.28, d = 0.6 + this.rnd() * A.rad, u = this.unit(A, k, A.x + Math.cos(a) * d, A.z + Math.sin(a) * d); u.hp = this.maxHp(A, k); A.units.push(u); }
      this.arrange(A);
    }
    arrange(A) { // xếp ổ chuột theo hình hoa hướng dương
      let area = 0, p = 0;
      A.units.forEach((u, i) => { const s = KINDS[u.k].r / 0.48; area += s * s; p += KINDS[u.k].cost; const d = GAP * Math.sqrt(Math.max(0, area - 0.5)) * 0.92, a = i * 2.39996; u.sx = Math.cos(a) * d; u.sz = Math.sin(a) * d; });
      A.rad = Math.max(1.2, GAP * Math.sqrt(area)); A.power = p * 14;
    }
    rad(u) { return u.A.me === u ? u.A.rad : KINDS[u.k].r; }
    atk(A) { return KINDS[A.me.k].atk * (1 + 0.04 * (A.lvl - 1)) * (1 + 0.15 * A.ups.atk) * (A.drum > 0 ? 1.4 : 1); }
    rate(A) { return KINDS[A.me.k].cd / (1 + 0.12 * A.ups.haste); }
    skillCd(A) { return SKILLS[A.me.k].cd * Math.pow(0.86, A.ups.cool); }
    // Sức: dùng để so mạnh yếu và xếp bảng. Tính từ máu tối đa và sát thương mỗi giây.
    grow(A) {
      const u = A.me, K = KINDS[u.k], U = A.ups; A.size = Math.min(1.55, 1 + 0.045 * (A.lvl - 1)); A.rad = K.r * BODY * A.size;
      const dps = K.atk * (1 + 0.04 * (A.lvl - 1)) * (1 + 0.15 * U.atk) / this.rate(A) * (1 + 0.12 * U.crit) * (1 + 0.35 * U.multi) * (K.shot ? 1.3 : 1) * (K.splash ? 1.2 : 1);
      A.power = Math.sqrt(this.maxHp(A, u.k) * dps * (1 + 0.12 * U.leech + 0.08 * U.regen) / Math.pow(0.91, U.armor)) / 3;
    }
    might(A) { return A.me && A.alive ? A.power * Math.sqrt(Math.max(0.02, A.me.hp / this.maxHp(A, A.me.k))) : A.power; }
    speed(A) {
      if (A.mob) return 6.4 * (A.stick > 0 ? 0.45 : 1);
      return KINDS[A.me.k].spd * (1 + 0.05 * A.ups.spd) * (A.wet && A.raft <= 0 ? 0.88 : 1) * (A.drum > 0 ? 1.15 : 1) * (A.stick > 0 ? 0.45 : A.slow > 0 ? 0.6 : 1) * (A.cast > 0 ? 0.74 : 1);
    }
    // Đang ngâm nước thì không cách nào hồi máu được, nếu không sẽ có người sống mãi trong lụt.
    heal(A, v, show) { const u = A.me, m = this.maxHp(A, u.k); if (u.hp <= 0 || u.wet) return 0; const g = Math.min(m - u.hp, v); u.hp += g; if (show && g > 1) this.events.push({ t: 'heal', u, n: g }); return g; }
    shove(u, dx, dz) { if (u.k === 'thuong' || u.lift > 0) return; u.x += dx; u.z += dz; if (u.A.me === u) { u.A.x = u.x; u.A.z = u.z; this.pushOut(u.A, u.A.rad * 0.7); u.x = u.A.x; u.z = u.A.z; } }

    // ---- chiêu riêng ----
    // Ngắm giúp: ưu tiên đối thủ nằm phía đang chạy tới, đứng yên thì chọn kẻ gần nhất.
    aim(A, reach, any) {
      const mv = hyp(A.dx, A.dz) > 0.05, dir = mv ? Math.atan2(A.dx, A.dz) : A.face; let b = null, bs = 1e9;
      for (const B of this.armies.concat(this.camps)) if (B !== A && B.alive && !this.truce(A, B)) for (const u of B.units) {
        const d = hyp(u.x - A.x, u.z - A.z) - this.rad(u); if (d > reach || u.hp <= 0 || u.lift > 0) continue;
        let g = Math.abs(Math.atan2(u.x - A.x, u.z - A.z) - dir); if (g > Math.PI) g = Math.PI * 2 - g; if (mv && !any && g > 0.9) continue;
        const s = d + (mv ? g * 4 : 0) + (B.mob ? 5 : 0); if (s < bs) { bs = s; b = u; }
      }
      return b;
    }
    skill(A, to) {
      const u = A.me; if (!A.alive || !u || A.skCd > 0 || A.mv) return false;
      const S = SKILLS[u.k]; A.skMax = A.skCd = this.skillCd(A); u.act = 0.4;
      if (S.time) {
        const t = to || this.aim(A, S.reach, u.k === 'ho'), hop = S.area > 0;
        let dir = t ? Math.atan2(t.x - A.x, t.z - A.z) : hyp(A.dx, A.dz) > 0.05 ? Math.atan2(A.dx, A.dz) : A.face, far = S.reach;
        if (hop && t) far = Math.min(S.reach, Math.max(1, hyp(t.x - A.x, t.z - A.z) - (u.k === 'ho' ? this.rad(t) + A.rad * 0.6 : 0)));
        A.face = u.ang = dir; A.mv = { k: u.k, hop, t: 0, dur: S.time, x: A.x, z: A.z, dx: Math.sin(dir), dz: Math.cos(dir), far, hit: new Set() };
        this.events.push({ t: 'skill', A, k: u.k, x: A.x, z: A.z }); return true;
      }
      this.events.push({ t: 'skill', A, k: u.k, x: A.x, z: A.z, r: S.area });
      this.heal(A, this.maxHp(A, u.k) * S.heal, true); this.slam(A, S, 4.5); return true;
    }
    slam(A, S, push) { // đòn vùng quanh chỗ đứng
      const R = S.area + A.rad * 0.5;
      this.near(A.x, A.z, R + 2, (o) => {
        if (o.A === A || o.hp <= 0) return; const dx = o.x - A.x, dz = o.z - A.z, d = hyp(dx, dz) || 1; if (d - this.rad(o) > R) return;
        this.hurt(o, this.atk(A) * S.dmg, A, true); if (push) this.shove(o, dx / d * push * (1 - d / R * 0.4), dz / d * push * (1 - d / R * 0.4)); else if (o.A.me === o) o.A.slow = 1.4;
      });
    }
    move(A, dt) { // đang giữa chiêu
      const m = A.mv, u = A.me, S = SKILLS[m.k]; m.t += dt; const f = Math.min(1, m.t / m.dur);
      if (m.hop) {
        A.x = m.x + m.dx * m.far * f; A.z = m.z + m.dz * m.far * f; u.lift = Math.sin(f * Math.PI) * (m.k === 'coc' ? 3.4 : 1.9) + 0.01;
        const d = hyp(A.x, A.z); if (d > MAP_R - 2) { A.x *= (MAP_R - 2) / d; A.z *= (MAP_R - 2) / d; }
        if (f >= 1) { A.mv = null; u.lift = 0; this.pushOut(A, A.rad * 0.7); this.slam(A, S, 0); this.events.push({ t: 'slam', A, k: m.k, x: A.x, z: A.z, r: S.area }); }
        return;
      }
      const v = S.reach / S.time; A.x += m.dx * v * dt; A.z += m.dz * v * dt; this.pushOut(A, A.rad * 0.7);
      this.near(A.x, A.z, A.rad + 2.5, (o) => {
        if (o.A === A || o.hp <= 0 || m.hit.has(o) || o.lift > 0 || hyp(o.x - A.x, o.z - A.z) > A.rad + this.rad(o) + 0.5) return;
        m.hit.add(o); this.hurt(o, this.atk(A) * S.dmg, A, true);
        if (S.knock) { const sx = o.x - A.x, sz = o.z - A.z, q = Math.sign(sx * m.dz - sz * m.dx) || 1; this.shove(o, (m.dx + m.dz * q * 0.5) * S.knock, (m.dz - m.dx * q * 0.5) * S.knock); if (o.A.me === o) o.A.slow = 0.8; }
      });
      if (f >= 1) A.mv = null;
    }

    // ---- đồ dùng ----
    use(A, i) {
      const k = A.items[i || 0]; if (!A.alive || !k) return false; A.items.splice(i || 0, 1);
      const foes = this.armies.concat(this.camps).filter((B) => B !== A && B.alive);
      if (k === 'phao') {
        let t = null, bd = 20; for (const B of foes) { const d = hyp(B.x - A.x, B.z - A.z) - B.rad + (B.mob ? 6 : 0); if (d < bd) { bd = d; t = B; } }
        const sp = t && !t.mob ? this.speed(t) * 0.4 : 0, tx = t ? t.x + t.dx * sp : A.x + Math.sin(A.face) * 10, tz = t ? t.z + t.dz * sp : A.z + Math.cos(A.face) * 10;
        this.shots.push({ x: A.x, z: A.z, sx: A.x, sz: A.z, tx, tz, to: { hp: 0 }, A, dmg: 190 * (1 + 0.08 * (A.lvl - 1)), t: 0, dur: 0.6, kind: 'phao', splash: 4.2 });
      } else if (k === 'quat') {
        const R = A.rad + 9;
        for (const B of foes) for (const u of B.units.slice()) { const dx = u.x - A.x, dz = u.z - A.z, d = hyp(dx, dz) || 1; if (d > R) continue; this.hurt(u, 40, A); const f = 9 * (1 - d / R * 0.5); this.shove(u, dx / d * f, dz / d * f); }
      } else if (k === 'keo') { for (const B of foes) if (hyp(B.x - A.x, B.z - A.z) - B.rad < A.rad + 12) B.stick = BUFF.stick; } else A.raft = BUFF.raft;
      this.events.push({ t: 'item', A, k }); return true;
    }

    // ---- lên cấp và chọn thẻ ----
    offer(A) { // ba thẻ khác nhau, thẻ đã chọn hết mức thì thôi không hiện nữa
      const w = {}, out = []; for (const k in UPS) if (A.ups[k] < UPS[k].max) w[k] = UPS[k].w;
      for (let i = 0; i < 3; i++) { let s = 0; for (const k in w) s += w[k]; if (!s) break; let r = this.rnd() * s; for (const k in w) { r -= w[k]; if (r <= 0) { out.push({ k }); delete w[k]; break; } } }
      return out;
    }
    score(A, c) {
      const far = !!KINDS[A.me.k].shot, base = { atk: 10, hp: 10, haste: 9.6, crit: 8, multi: 11, leech: far ? 6 : 8.5, armor: 8, regen: 6, cool: 6.5, spd: far ? 6.5 : 5.5, mag: A.lvl < 4 ? 5 : 1, dry: 1 };
      return base[c.k] - A.ups[c.k] * 0.8;
    }
    best(A, cards) { let b = 0; cards.forEach((c, i) => { if (this.score(A, c) > this.score(A, cards[b])) b = i; }); return b; }
    choose(A, i) {
      const cards = A.offers[0]; if (!cards || !cards[i]) return false;
      const c = cards[i], m = this.maxHp(A, A.me.k); A.offers.shift(); A.offerT = 0;
      if (A.ups[c.k] < UPS[c.k].max) A.ups[c.k]++;
      // Lượt đang chờ mà có thẻ vừa hết mức thì rút lại lượt đó, để không ai chọn phải thẻ vô ích.
      A.offers = A.offers.map((o) => (o.some((q) => A.ups[q.k] >= UPS[q.k].max) ? this.offer(A) : o)).filter((o) => o.length);
      if (c.k === 'hp' && !A.me.wet) A.me.hp += this.maxHp(A, A.me.k) - m;
      this.grow(A); this.events.push({ t: 'card', A, c }); return true;
    }
    gain(A, v) {
      if (A.mob || !A.alive) return;
      A.dough += v * A.income; A.got += v;
      while (A.dough >= A.need) {
        const f = A.me.hp / this.maxHp(A, A.me.k);
        A.dough -= A.need; A.lvl++; A.need = need(A.lvl); const o = this.offer(A); if (o.length) A.offers.push(o); this.events.push({ t: 'level', A });
        if (A.me.k === 'ca' && A.lvl >= EVOLVE) { A.me.k = 'rong'; this.events.push({ t: 'evolve', A }); }
        A.me.hp = this.maxHp(A, A.me.k) * f; this.grow(A); this.heal(A, this.maxHp(A, A.me.k) * 0.1);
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
          // Quầy mới mở trong vòng an toàn kế tiếp, nên mọi người có lý do gặp nhau.
          if (z.phase < 5) for (let i = 0; i < 3 - (z.phase >> 1); i++) this.stall(Math.max(4, z.next.r * 0.9));
          if (z.phase < 5) { for (let i = 0; i < 6 - z.phase; i++) this.gift(z.next.r, z.next.x, z.next.z); this.pig(z.next.r, z.next.x, z.next.z); }
          // Giữa trận, thuồng luồng theo nước lên chiếm giữa vòng khô kế tiếp.
          if (z.phase === 2) { const p = this.place(z.next.r * 0.5, z.next.x, z.next.z, 2) || z.next, B = this.army('Thuồng luồng', 0x1f9e8f, p.x, p.z); B.mob = B.boss = true; B.home = { x: p.x, z: p.z }; this.add(B, 'thuong', 1); this.camps.push(B); this.events.push({ t: 'boss', A: B }); }
          this.events.push({ t: 'tide', on: false });
        }
      }
    }
    tideDmg() { return TIDE[Math.min(this.zone.phase, TIDE.length - 1)].dmg; }

    // ---- đánh nhau ----
    hurt(u, dmg, by, big) {
      if (u.hp <= 0 || u.lift > 0 || (by && this.truce(by, u.A))) return; // đang bay trên không thì không ai chạm tới
      const V = u.A, me = V.me === u;
      if (by && by.me) { if (by.ups.crit && this.rnd() < 0.12 * by.ups.crit) { dmg *= 2; big = true; } }
      if (me) { dmg *= Math.pow(0.91, V.ups.armor); if (V.human && by && !by.human) dmg *= by.mob ? 1 : by.hit; }
      const n = Math.min(u.hp, dmg); u.hp -= dmg; u.hit = 0.16;
      if (by) {
        V.lastHit = by; V.lastHitT = this.time; V.fight = 1; by.fight = 1; if (!V.mob || !by.mob) V.foughtT = by.foughtT = this.time;
        if (by.me) { by.dealt += n; if (by.ups.leech) this.heal(by, n * 0.07 * by.ups.leech * (KINDS[by.me.k].shot ? 0.7 : 1)); }
        this.events.push({ t: 'hit', x: u.x, z: u.z, u, n, big: !!big, by });
      }
    }
    near(x, z, r, fn) {
      const c = 3, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const l = this.grid.get(i * 4096 + j); if (l) for (const u of l) fn(u); }
    }
    // Kẻ gần nhất trong tầm, tính từ mép tới mép.
    findTarget(u, r, not) {
      let b = null, bd = r; const own = this.rad(u);
      this.near(u.x, u.z, r + own + 2.6, (o) => {
        if (o.A === u.A || o === not || o.hp <= 0 || o.lift > 0 || (u.A.mob && o.A.mob) || this.truce(u.A, o.A)) return;
        const d = hyp(o.x - u.x, o.z - u.z) - this.rad(o) - own; if (d < bd) { bd = d; b = o; }
      });
      return b;
    }
    strike(u, t, dmg, td) {
      const K = KINDS[u.k], A = u.A;
      // Sóng của thuồng luồng nhắm vào chỗ đứng lúc phun, nên chạy là né được.
      if (K.shot) this.shots.push({ x: u.x, z: u.z, sx: u.x, sz: u.z, tx: t.x, tz: t.z, to: K.shot === 'wave' ? { hp: 0 } : t, A, dmg, t: 0, dur: K.shot === 'wave' ? 0.8 : Math.max(0.12, td / 19), kind: K.shot, splash: K.splash || 0 });
      else {
        if (K.sweep) this.near(t.x, t.z, K.sweep + 1, (o) => { if (o !== t && o.A !== A && hyp(o.x - t.x, o.z - t.z) < K.sweep) this.hurt(o, dmg * 0.5, A); });
        this.hurt(t, dmg, A);
      }
    }
    stepHero(A, dt) {
      const u = A.me, K = KINDS[u.k], m = hyp(A.dx, A.dz); let tx = A.dx, tz = A.dz, mag = Math.min(1, m);
      u.px = u.x; u.pz = u.z; u.cd -= dt; u.seek -= dt; if (u.hit > 0) u.hit -= dt; if (u.act > 0) u.act -= dt; A.cast -= dt; A.slow -= dt; A.skCd -= dt;
      if (A.mv) this.move(A, dt);
      else {
        if (u.tgt && (u.tgt.hp <= 0 || !u.tgt.A.alive || u.tgt.lift > 0)) u.tgt = null;
        if (u.seek <= 0) { u.seek = 0.12; u.tgt = this.findTarget(u, K.range); }
        // Buông tay thì con đánh gần tự bước tới kẻ đứng sát bên, khỏi phải canh từng bước.
        if (m <= 0.05 && A.human && !A.auto && !K.shot && !u.tgt) { const t = this.findTarget(u, 3.2); if (t) { tx = t.x - A.x; tz = t.z - A.z; mag = 1; } }
        const l = hyp(tx, tz), sp = this.speed(A);
        if (l > 0.05) { A.x += tx / l * mag * sp * dt; A.z += tz / l * mag * sp * dt; A.face = Math.atan2(tx, tz); }
        this.pushOut(A, A.rad * 0.7); u.run = l > 0.05 ? sp * mag : 0;
        const t = u.tgt;
        if (t && u.cd <= 0) {
          const td = hyp(t.x - A.x, t.z - A.z) - this.rad(t) - A.rad;
          if (td <= K.range) {
            u.cd = this.rate(A) * (0.95 + this.rnd() * 0.1); u.act = 0.3; if (K.shot) A.cast = 0.34; const dmg = this.atk(A); this.strike(u, t, dmg, td);
            for (let i = 0; i < A.ups.multi; i++) { const o = this.findTarget(u, K.range + 1, t); this.strike(u, o || t, dmg * (o ? 0.6 : 0.35), td); }
          } else u.tgt = null;
        }
        if (u.tgt) u.ang = Math.atan2(u.tgt.x - A.x, u.tgt.z - A.z); else u.ang = A.face;
      }
      u.x = A.x; u.z = A.z;
      const max = this.maxHp(A, u.k), rest = this.time - A.foughtT;
      if (!u.wet) { if (A.ups.regen) this.heal(A, max * 0.008 * A.ups.regen * dt); if (rest > 4) this.heal(A, max * 0.022 * dt); }
    }
    stepMob(u, dt, sp) {
      const K = KINDS[u.k], A = u.A;
      u.px = u.x; u.pz = u.z; u.cd -= dt; u.seek -= dt; if (u.hit > 0) u.hit -= dt; if (u.act > 0) u.act -= dt;
      if (u.tgt && (u.tgt.hp <= 0 || !u.tgt.A.alive || u.tgt.lift > 0)) u.tgt = null;
      if (u.seek <= 0) { u.seek = 0.28; u.tgt = this.findTarget(u, K.shot ? K.range : 7); }
      let gx = A.x + u.sx, gz = A.z + u.sz; const max = sp * 0.85, t = u.tgt, td = t ? hyp(t.x - u.x, t.z - u.z) - this.rad(t) : 99;
      if (t && !K.shot && hyp(t.x - A.x, t.z - A.z) < A.rad + 7) { if (td > K.range * 0.8) { gx = t.x; gz = t.z; } else { gx = u.x; gz = u.z; } }
      const dx = gx - u.x, dz = gz - u.z, d = hyp(dx, dz), want = Math.min(max, d * 5), k = Math.min(1, dt * 12);
      u.vx += ((d > 0.05 ? dx / d * want : 0) - u.vx) * k; u.vz += ((d > 0.05 ? dz / d * want : 0) - u.vz) * k;
      u.x += u.vx * dt; u.z += u.vz * dt; const v = hyp(u.vx, u.vz); u.run = v;
      if (u.cd <= 0 && t && td <= K.range) { u.cd = K.cd * (0.92 + this.rnd() * 0.16); u.act = 0.3; this.strike(u, t, K.atk * (1 + this.zone.phase * 0.12), td); }
      if (t && td <= K.range + 0.5) u.ang = Math.atan2(t.x - u.x, t.z - u.z); else if (v > 0.6) u.ang = Math.atan2(u.vx, u.vz);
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
      this.time += dt; this.tide(dt); if (this.time >= PEACE && this.time - dt < PEACE) this.events.push({ t: 'fight' });
      const Z = this.zone, all = this.armies.concat(this.camps);
      this.grid.clear();
      for (const A of all) if (A.alive) for (const u of A.units) {
        const key = Math.floor(u.x / 3) * 4096 + Math.floor(u.z / 3), l = this.grid.get(key); if (l) l.push(u); else this.grid.set(key, [u]);
      }
      for (const A of all) {
        if (!A.alive) continue;
        A.px = A.x; A.pz = A.z; A.fight -= dt; A.drum -= dt; A.raft -= dt; A.stick -= dt;
        if (A.mob) {
          this.mob(A); const m = hyp(A.dx, A.dz), sp = this.speed(A);
          if (m > 0.05) { A.x += A.dx * sp * dt; A.z += A.dz * sp * dt; A.face = Math.atan2(A.dx, A.dz); this.pushOut(A, 0.8); }
          for (const u of A.units) this.stepMob(u, dt, sp);
          continue;
        }
        if (root.THAI && (!A.human || A.auto)) { A.think -= dt; if (A.think <= 0) { A.think = 0.2; root.THAI.think(this, A); } }
        if (A.offers.length) {
          A.offerT += dt;
          if (!A.human) this.choose(A, A.skill > this.rnd() ? this.best(A, A.offers[0]) : (this.rnd() * A.offers[0].length) | 0);
          else if (A.offerT > (A.auto ? 1.2 : 9)) this.choose(A, this.best(A, A.offers[0]));
        }
        this.stepHero(A, dt);
      }
      // Không cho hai con đứng chồng lên nhau.
      for (const A of all) if (A.alive) for (const u of A.units) {
        const r = this.rad(u);
        if (u.lift <= 0) this.near(u.x, u.z, r + 2.6, (o) => {
          if (o.id <= u.id || o.hp <= 0 || o.lift > 0) return;
          const dx = o.x - u.x, dz = o.z - u.z, m = (r + this.rad(o)) * 0.95, q = dx * dx + dz * dz;
          if (q < m * m) { const d = Math.sqrt(q) || 0.01, p = (m - d) / d * 0.28; const mo = KINDS[o.k].hp, mu = KINDS[u.k].hp, f = mo / (mo + mu); u.x -= dx * p * f; u.z -= dz * p * f; o.x += dx * p * (1 - f); o.z += dz * p * (1 - f); }
        });
        if (u.lift <= 0) this.pushOut(u, r * 0.6);
      }
      for (const A of this.armies) if (A.alive) { A.x = A.me.x; A.z = A.me.z; }
      this.fly(dt);
      // Bột gặp nước thì tan.
      const td = this.tideDmg();
      for (const A of all) {
        if (!A.alive) continue;
        let wet = 0; const dry = Math.pow(0.65, A.ups.dry);
        for (const u of A.units) {
          if (u.hp <= 0) continue;
          u.wet = A.raft <= 0 && hyp(u.x - Z.x, u.z - Z.z) > Z.r;
          if (u.wet) { wet++; u.hp -= this.maxHp(A, u.k) * td * dry * (KINDS[u.k].wet || 1) * dt; if (u.hp <= 0) A.drown = true; }
        }
        A.wet = hyp(A.x - Z.x, A.z - Z.z) > Z.r; A.wetN = wet;
      }
      this.reap(all); this.items(dt); this.critters(dt);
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
          this.near(s.tx, s.tz, s.splash + 1.2, (o) => { if (o.A !== s.A && hyp(o.x - s.tx, o.z - s.tz) < s.splash + this.rad(o) * 0.6) this.hurt(o, s.dmg, s.A, true); });
          this.events.push({ t: 'boom', x: s.tx, z: s.tz, kind: s.kind });
        } else if (s.to.hp > 0) { this.hurt(s.to, s.dmg, s.A); }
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
          if (!u.wet) this.drop(u.x, u.z, A.mob ? Math.round(KINDS[u.k].cost * 2) : Math.min(34, 8 + A.lvl * 2));
        }
        if (!dead) continue;
        if (A.units.length) this.arrange(A); else out.push(A);
      }
      // Nhiều người tan cùng lúc thì ai hạ được nhiều hơn xếp trên.
      out.sort((a, b) => a.kills - b.kills || a.got - b.got);
      for (const A of out) {
        A.alive = false; A.power = 0;
        if (A.mob) { this.drop(A.x, A.z, A.boss ? 14 : 4); continue; }
        const by = A.lastHit && !A.lastHit.mob && this.time - A.lastHitT < 6 ? A.lastHit : null;
        A.byName = A.lastHit && this.time - A.lastHitT < 6 ? A.lastHit.name : ''; A.rank = this.alive--; A.diedAt = this.time; A.by = by; if (by) { by.kills++; if (by.alive) this.heal(by, this.maxHp(by, by.me.k) * 0.2, true); }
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
          for (const A of live) { const r = A.rad + 1.5 + A.ups.mag * 1.4, dx = A.x - p.x, dz = A.z - p.z; if (dx * dx + dz * dz < r * r) { p.by = A; break; } }
          if (!p.by && hyp(p.x - Z.x, p.z - Z.z) > Z.r + 3) gone = true;
        }
        if (gone) { D[i] = D[D.length - 1]; D.pop(); }
      }
      const want = 34 + 186 * Math.pow(Z.r / MAP_R, 1.4);
      if (D.length < want && this.rnd() < 0.6 && Z.r > 6) this.sow(Z.r - 2, Z.x, Z.z);
      for (let i = this.jars.length - 1; i >= 0; i--) {
        const j = this.jars[i]; let hit = false;
        for (const A of live) if (hyp(A.x - j.x, A.z - j.z) < A.rad + 0.7) { hit = true; break; }
        if (hit) { this.jars.splice(i, 1); this.drop(j.x, j.z, 5 + ((this.rnd() * 3) | 0)); this.events.push({ t: 'jar', x: j.x, z: j.z }); }
      }
      for (let i = this.stalls.length - 1; i >= 0; i--) {
        const s = this.stalls[i], inn = live.filter((A) => hyp(A.x - s.x, A.z - s.z) < 4.6);
        if (hyp(s.x - Z.x, s.z - Z.z) > Z.r + 2) { this.stalls.splice(i, 1); this.events.push({ t: 'sunk', x: s.x, z: s.z }); continue; }
        if (inn.length === 1) {
          if (s.by !== inn[0]) { s.by = inn[0]; s.prog = 0; }
          s.prog += dt / 2.6;
          if (s.prog >= 1) {
            const o = this.offer(s.by); if (o.length) s.by.offers.push(o); this.stalls.splice(i, 1); this.events.push({ t: 'stall', A: s.by, x: s.x, z: s.z });
          }
        } else if (!inn.length) s.prog = Math.max(0, s.prog - dt / 2);
      }
    }
    critters(dt) { // bánh chưng, lợn đất, giỏ quà, trống hội
      const Z = this.zone, live = this.armies.filter((a) => a.alive), dry = (o, m) => hyp(o.x - Z.x, o.z - Z.z) < Z.r + (m || 0);
      const near = (o) => { let b = null, bd = 99; for (const A of live) { const d = hyp(A.x - o.x, A.z - o.z) - A.rad; if (d < bd) { bd = d; b = A; } } return [b, bd]; };
      const walk = (o, sp) => {
        // Gần mép nước thì quay vào trong.
        if (hyp(o.x - Z.x, o.z - Z.z) > Z.r - 4 || hyp(o.x, o.z) > MAP_R - 6) o.ang = Math.atan2(Z.x - o.x, Z.z - o.z) + (this.rnd() - 0.5) * 0.6;
        o.run = sp; o.x += Math.sin(o.ang) * sp * dt; o.z += Math.cos(o.ang) * sp * dt; this.pushOut(o, 0.6);
      };
      for (let i = this.cakes.length - 1; i >= 0; i--) {
        const c = this.cakes[i], [A, d] = near(c);
        if (!dry(c, 2)) { this.cakes.splice(i, 1); this.events.push({ t: 'sunk', x: c.x, z: c.z }); continue; }
        // Còn đầy máu mà ăn thì phần bánh thừa hóa thành bột.
        if (A && d < 0.9 && !A.me.wet) { this.cakes.splice(i, 1); const m = this.maxHp(A, A.me.k); if (A.me.hp > m * 0.96) this.gain(A, 3); else this.heal(A, m * 0.25, true); this.events.push({ t: 'cake', A, x: c.x, z: c.z }); }
      }
      for (let i = this.pigs.length - 1; i >= 0; i--) {
        const p = this.pigs[i], [A, d] = near(p); p.px = p.x; p.pz = p.z;
        if (A && d < 0.6) { this.pigs.splice(i, 1); this.drop(p.x, p.z, 12); this.events.push({ t: 'pig', A, x: p.x, z: p.z }); continue; }
        if (!dry(p, 2)) { this.pigs.splice(i, 1); this.events.push({ t: 'sunk', x: p.x, z: p.z }); continue; }
        // Lợn chạy nhanh hơn mọi người, nhưng mau hụt hơi: đuổi dai hoặc tung chiêu là bắt được.
        if (A && d < 9) { p.ang = Math.atan2(p.x - A.x, p.z - A.z); if (p.tired > 0) p.tired -= dt; else if ((p.breath -= dt) < 0) { p.tired = 2.2; p.breath = 2.6; } walk(p, p.tired > 0 ? 3.6 : 7.4); }
        else { p.breath = Math.min(2.6, p.breath + dt); p.tired = 0; p.t -= dt; if (p.t < 0) { p.t = 2 + this.rnd() * 2; p.ang += (this.rnd() - 0.5) * 3; } walk(p, 1.2); }
      }
      for (let i = this.gifts.length - 1; i >= 0; i--) {
        const g = this.gifts[i], [A, d] = near(g); if (!dry(g, 2)) { this.gifts.splice(i, 1); continue; }
        if (A && d < 0.9 && A.items.length < 2) { const ks = Object.keys(ITEMS), k = ks[(this.rnd() * ks.length) | 0]; A.items.push(k); this.gifts.splice(i, 1); this.events.push({ t: 'gift', A, k, x: g.x, z: g.z }); }
      }
      for (let i = this.drums.length - 1; i >= 0; i--) {
        const g = this.drums[i]; g.cd -= dt; if (!dry(g, 2)) { this.drums.splice(i, 1); continue; } if (g.cd > 0) continue;
        const [A, d] = near(g); if (A && d < 0.9) { g.cd = 28; A.drum = BUFF.drum; this.events.push({ t: 'drum', A, x: g.x, z: g.z }); }
      }
      const f = Z.r / MAP_R; if (Z.r > 10 && this.rnd() < 0.05) {
        // Vòng khô càng nhỏ thì đồ càng dày, để cuối trận vẫn luôn có thứ để giành.
        const R = Z.r - 5; if (this.cakes.length < 3 + 13 * f) this.cake(R, Z.x, Z.z); if (this.gifts.length < 5 + 13 * f) this.gift(R, Z.x, Z.z); if (this.pigs.length < 2 + 5 * f) this.pig(R, Z.x, Z.z);
        if (this.drums.length < 1 + 5 * f) { const p = this.place(R, Z.x, Z.z, 3); if (p) this.drums.push({ id: this.uid++, x: p.x, z: p.z, cd: 0 }); }
        if (this.jars.length < 5 + 34 * f) { const p = this.place(R, Z.x, Z.z, 1); if (p) this.jars.push({ id: this.uid++, x: p.x, z: p.z }); }
      }
    }
    board() { return this.armies.slice().sort((a, b) => (b.alive - a.alive) || (a.alive ? b.power - a.power : a.rank - b.rank)); }
  }

  root.TH = { Sim, KINDS, HEROES, SKILLS, EVOLVE, PEACE, BODY, UPS, ITEMS, BUFF, FIELDS, ROADS, YARD, inField, onRoad, TIDE, LEVELS, MAP_R, STEP, rng };
})(globalThis);
