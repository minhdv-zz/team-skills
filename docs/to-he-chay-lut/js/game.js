// Nối mọi thứ lại: điều khiển, giao diện, vòng lặp trận đấu.
(function () {
  'use strict';
  const { Sim, KINDS, UPS, ITEMS, LEVELS, MAP_R, STEP, MAX_UNITS } = TH, $ = (id) => document.getElementById(id), hyp = Math.hypot;
  const css = (c) => '#' + c.toString(16).padStart(6, '0');
  const over = $('over'), ctx = over.getContext('2d'), map = $('map').getContext('2d'), touch = matchMedia('(pointer:coarse)').matches;
  const store = { get(k, d) { try { return localStorage.getItem('tohe.' + k) || d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('tohe.' + k, v); } catch (e) { /* trình duyệt chặn lưu thì thôi */ } } };
  let lite = 1, slow = 0, good = 0, patience = 600;
  let view, sim, me, mode = 'menu', acc = 0, last = 0, face = {}, W = 0, H = 0, dpr = 1, level = LEVELS[store.get('level')] ? store.get('level') : 'vua', sayT = 0, uiT = 0, dead = false, offerSeen = null, watch = null, endT = 0;
  const keys = new Set(), ptr = { on: false, id: null, x0: 0, y0: 0, x: 0, y: 0, touch: false };
  const UP_ICON = { atk: 'M5 19 18 6M14 5h5v5M5 14l5 5', hp: 'M12 20C4 14 4 6 8.5 6 11 6 12 9 12 9s1-3 3.5-3C20 6 20 14 12 20z', spd: 'M5 6l6 6-6 6M13 6l6 6-6 6', mag: 'M6 4v8a6 6 0 0 0 12 0V4M6 8h4M14 8h4', dry: 'M4 20C4 9 10 4 20 4c0 10-5 16-16 16zM4 20 14 10' };

  const ITEM_ICON = { phao: 'M11 8a7 7 0 1 0 0 14 7 7 0 0 0 0-14M15 9l3-3M18 6q1-3 4-2M8 13q1-2 3-2', quat: 'M12 21v-6M12 15C3 14 3 3 12 3s9 11 0 12zM12 15V5M9 14 7 6M15 14l2-8', keo: 'M5 7q3-4 6 0t6 0M5 12q3-4 6 0t6 0M5 17q3-4 6 0t6 0M20 4v16', be: 'M3 14h18M4 10h16M5 18h14M7 7v14M17 7v14M12 7V2l5 3-5 2' };
  function start(demo) {
    const q = +new URLSearchParams(location.search).get('seed');
    sim = new Sim({ level, seed: q || undefined, noHuman: demo }); me = sim.armies[0]; view.load(sim); acc = 0; dead = false; offerSeen = null; watch = null; endT = 0; ptr.on = false; keys.clear(); $('cards').replaceChildren(); $('troop').dataset.k = ''; $('say').className = '';
    if (demo) { mode = 'menu'; $('hud').hidden = true; return; }
    me.auto = false; setAuto(store.get('auto') === '1'); mode = 'play'; $('hud').hidden = false; for (const i of ['menu', 'pause', 'end']) $(i).hidden = true;
    $('hud').classList.remove('watch'); ui(); say(touch ? 'Kéo ngón tay để dẫn đàn' : 'Giữ chuột để dẫn đàn');
  }
  const setAuto = (v) => { me.auto = v; if (!v) me.dx = me.dz = 0; $('bAuto').setAttribute('aria-pressed', v); $('bAuto').textContent = v ? 'Đang tự chạy' : 'Tự chạy'; store.set('auto', v ? '1' : '0'); };
  const told = new Set(), tip = (k) => !told.has(k) && !!told.add(k); // lời nhắc chỉ hiện lần đầu
  function say(t, kind, d) { const e = $('say'); e.textContent = t; e.className = 'on ' + (kind || ''); sayT = d || 2.6; }
  const fmt = (s) => { s = Math.max(0, Math.ceil(s)); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); };

  // ---- điều khiển ----
  function steer() {
    let x = 0, z = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) z--; if (keys.has('KeyS') || keys.has('ArrowDown')) z++; if (keys.has('KeyA') || keys.has('ArrowLeft')) x--; if (keys.has('KeyD') || keys.has('ArrowRight')) x++;
    if (!x && !z && ptr.on) {
      if (ptr.touch) { x = ptr.x - ptr.x0; z = ptr.y - ptr.y0; if (hyp(x, z) < 10) x = z = 0; }
      else { const p = view.project(me.x, 0, me.z); x = ptr.x - p.x; z = (ptr.y - p.y) * 1.2; if (hyp(x, z) < 26) x = z = 0; }
    }
    const d = hyp(x, z);
    if (d) { if (me.auto) setAuto(false); me.dx = x / d; me.dz = z / d; } else if (!me.auto) me.dx = me.dz = 0;
  }
  const pick = (i) => { if (mode === 'play' && !dead && sim.choose(me, i)) { offerSeen = null; cards(); } };
  const dash = () => { if (mode === 'play' && !dead) sim.dash(me); };
  const useItem = () => { if (mode === 'play' && !dead) sim.use(me); };
  function pause(v) { if (v && mode === 'play') { mode = 'pause'; $('pause').hidden = false; keys.clear(); ptr.on = false; $('bResume').focus({ preventScroll: true }); } else if (!v && mode === 'pause') { mode = 'play'; $('pause').hidden = true; } }
  function sound() { THS.on = !THS.on; $('bSound').classList.toggle('off', !THS.on); store.set('mute', THS.on ? '0' : '1'); }
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code;
    if (c === 'KeyM' && !e.repeat) sound();
    if ((c === 'KeyP' || c === 'Escape') && !e.repeat) pause(mode === 'play');
    if (mode !== 'play') return;
    if (/^(Key[WASD]|Arrow)/.test(c)) { keys.add(c); e.preventDefault(); }
    if (c === 'Space') { e.preventDefault(); if (!e.repeat) dash(); }
    if (c === 'KeyE' && !e.repeat) useItem();
    if (c === 'KeyT' && !e.repeat && !dead) setAuto(!me.auto);
    const n = /^(?:Digit|Numpad)([123])$/.exec(c); if (n && !e.repeat) pick(n[1] - 1);
  });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); ptr.on = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  over.addEventListener('pointerdown', (e) => { THS.wake(); if (ptr.on || e.button > 0) return; ptr.on = true; ptr.id = e.pointerId; ptr.touch = e.pointerType !== 'mouse'; ptr.x0 = ptr.x = e.clientX; ptr.y0 = ptr.y = e.clientY; try { over.setPointerCapture(e.pointerId); } catch (x) { /* con trỏ đã nhả */ } });
  over.addEventListener('pointermove', (e) => {
    if (!ptr.on || e.pointerId !== ptr.id) return; ptr.x = e.clientX; ptr.y = e.clientY;
    if (ptr.touch) { const dx = ptr.x - ptr.x0, dy = ptr.y - ptr.y0, d = hyp(dx, dy); if (d > 60) { ptr.x0 += dx * (1 - 60 / d); ptr.y0 += dy * (1 - 60 / d); } }
  });
  const up = (e) => { if (e.pointerId === ptr.id) ptr.on = false; }; over.addEventListener('pointerup', up); over.addEventListener('pointercancel', up);
  over.addEventListener('contextmenu', (e) => e.preventDefault());
  // Nút bấm xong không giữ tiêu điểm, để phím cách luôn là lướt.
  // Lướt và thẻ ăn ngay khi chạm xuống, vì đang kéo một ngón thì trình duyệt không gửi click cho ngón thứ hai.
  function press(b, fn) { b.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); THS.wake(); fn(); }); b.addEventListener('click', (e) => { if (e.detail === 0) fn(); }); }
  const bind = (id, fn) => $(id).addEventListener('click', (e) => { THS.wake(); fn(); e.currentTarget.blur(); });
  bind('bPause', () => pause(true)); bind('bResume', () => pause(false)); bind('bSound', sound); press($('bDash'), dash); press($('bItem'), useItem); bind('bAuto', () => { if (!dead) setAuto(!me.auto); });
  bind('bStart', () => start()); bind('bAgain', () => start()); const home = () => { $('pause').hidden = $('end').hidden = true; $('menu').hidden = false; start(true); }; bind('bQuit', home); bind('bHome', home);
  bind('bWatch', () => { $('end').hidden = true; mode = 'play'; });

  // ---- giao diện ----
  function cards() {
    const box = $('cards'), o = dead ? null : me.offers[0]; if (o === offerSeen) return; offerSeen = o; box.replaceChildren(); if (!o) return;
    o.forEach((c, i) => {
      const b = document.createElement('button'), info = c.type === 'unit' ? KINDS[c.k] : UPS[c.k]; if (c.type === 'up') b.className = 'up';
      b.innerHTML = `<kbd>${i + 1}</kbd>` + (c.type === 'unit' ? `<em>+${c.n}</em><img alt="" src="${face[c.k]}">` : `<div class="ico"><svg viewBox="0 0 24 24"><path d="${UP_ICON[c.k]}"/></svg></div>`) + `<b>${info.name}</b><small>${info.role}</small>`;
      press(b, () => pick(i)); box.append(b);
    });
    const t = document.createElement('div'); t.className = 'bar'; t.innerHTML = '<i></i>'; box.append(t);
  }
  function ui() {
    const Z = sim.zone, wet = !dead && me.wetN > 0, T = $('tide'); T.classList.toggle('up', Z.moving); T.classList.toggle('wet', wet);
    $('tideT').textContent = Z.phase > 5 ? 'Ngập' : fmt(Z.left); $('tideS').textContent = wet ? 'Đang tan!' : Z.phase > 5 ? 'hết chỗ khô' : Z.moving ? 'nước đang dâng' : 'nữa nước dâng';
    const L = sim.board(), rows = L.slice(0, 4); if (!rows.includes(me)) rows.push(me);
    $('board').innerHTML = rows.map((A) => `<div class="${A === me ? 'me' : ''} ${A.alive ? '' : 'out'}" style="--c:${css(A.color)}"><b>${L.indexOf(A) + 1}</b><i></i><span>${A.name}</span><b>${Math.round(A.power * 10)}</b></div>`).join('') + `<p>Còn ${sim.alive} đàn · bạn hạ ${me.kills}</p>`;
    const it = me.items.join(), bi = $('bItem'); if (bi.dataset.k !== it) { bi.dataset.k = it; const k = me.items[0]; bi.disabled = !k; bi.children[0].firstElementChild.setAttribute('d', k ? ITEM_ICON[k] : 'M4 10h16v10H4zM3 6h18v4H3zM12 6v14M12 6q-6-5-5 0M12 6q6-5 5 0'); bi.children[1].textContent = k ? ITEMS[k].name : 'Chưa có đồ'; bi.lastElementChild.innerHTML = me.items[1] ? `<svg viewBox="0 0 24 24"><path d="${ITEM_ICON[me.items[1]]}"/></svg>` : ''; bi.lastElementChild.title = me.items[1] ? 'Món sau: ' + ITEMS[me.items[1]].name : ''; bi.title = k ? `${ITEMS[k].name}: ${ITEMS[k].role} (E)` : 'Nhặt giỏ quà để có đồ dùng'; }
    const n = {}; for (const u of me.units) n[u.k] = (n[u.k] || 0) + 1; const key = JSON.stringify(n);
    if ($('troop').dataset.k !== key) { $('troop').dataset.k = key; $('troop').innerHTML = Object.keys(KINDS).filter((k) => n[k]).map((k) => `<span title="${KINDS[k].name}"><img alt="${KINDS[k].name}" src="${face[k]}">${n[k]}</span>`).join(''); }
    $('lvl').children[0].style.width = Math.min(100, me.dough / me.need * 100) + '%'; $('lvl').children[1].textContent = `Cấp ${me.lvl} · ${me.units.length}/${MAX_UNITS} quân`;
    const m = map, S = 300, k = S / (MAP_R * 2 + 8), p = (v) => S / 2 + v * k; m.clearRect(0, 0, S, S);
    m.save(); m.beginPath(); m.arc(S / 2, S / 2, S / 2 - 2, 0, 7); m.clip(); m.fillStyle = '#157a87'; m.fillRect(0, 0, S, S); m.save(); m.beginPath(); m.arc(p(Z.x), p(Z.z), Math.max(0, Z.r * k), 0, 7); m.clip(); m.beginPath(); m.arc(S / 2, S / 2, (MAP_R + 2) * k, 0, 7); m.clip(); const mw = (MAP_R * 2 + 6) * k; m.drawImage(view.mini, S / 2 - mw / 2, S / 2 - mw / 2, mw, mw); m.restore();
    if (Z.phase < 6) { m.strokeStyle = '#fff'; m.lineWidth = 4; m.setLineDash([12, 8]); m.beginPath(); m.arc(p(Z.next.x), p(Z.next.z), Math.max(3, Z.next.r * k), 0, 7); m.stroke(); m.setLineDash([]); }
    m.fillStyle = '#d81e5f'; for (const s of sim.stalls) m.fillRect(p(s.x) - 6, p(s.z) - 6, 12, 12);
    for (const B of sim.camps) if (B.boss) { m.fillStyle = '#0c4f55'; m.beginPath(); m.moveTo(p(B.x), p(B.z) - 15); m.lineTo(p(B.x) + 14, p(B.z) + 11); m.lineTo(p(B.x) - 14, p(B.z) + 11); m.fill(); }
    for (const A of sim.armies) if (A.alive) { m.beginPath(); m.arc(p(A.x), p(A.z), A === me ? 10 : 6, 0, 7); m.fillStyle = css(A.color); m.fill(); m.lineWidth = A === me ? 5 : 2; m.strokeStyle = A === me ? '#fff' : '#2c1440'; m.stroke(); } m.restore();
  }
  function overlay() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); if (mode === 'menu') return; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const s of sim.stalls) {
      const p = view.project(s.x, 5.6, s.z); if (!p.on) continue; const r = 24; ctx.fillStyle = '#fff3dc'; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
      if (img[s.kind] && img[s.kind].complete) ctx.drawImage(img[s.kind], p.x - 23, p.y - 24, 46, 46);
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(44,20,64,.8)'; ctx.beginPath(); ctx.arc(p.x, p.y, r + 2, 0, 7); ctx.stroke(); if (s.prog > 0) { ctx.strokeStyle = s.by ? css(s.by.color) : '#ffc928'; ctx.beginPath(); ctx.arc(p.x, p.y, r + 2, -1.571, -1.571 + s.prog * 6.283); ctx.stroke(); }
    }
    ctx.font = '16px Dela, sans-serif'; ctx.lineWidth = 5; ctx.strokeStyle = '#2c1440'; ctx.fillStyle = '#fff3dc';
    for (const o of sim.strays) { const p = view.project(o.x, 2.3, o.z); if (p.on) { ctx.strokeText('+1', p.x, p.y); ctx.fillText('+1', p.x, p.y); } }
    for (const B of sim.camps) if (B.boss && B.units[0]) {
      const p = view.project(B.x, 7, B.z); if (!p.on) continue; const hp = Math.max(0, B.units[0].hp / KINDS.thuong.hp); ctx.fillStyle = '#2c1440'; ctx.fillRect(p.x - 62, p.y - 7, 124, 14); ctx.fillStyle = '#ff4d86'; ctx.fillRect(p.x - 59, p.y - 4, 118 * hp, 8);
      ctx.fillStyle = '#fff'; ctx.strokeText(B.name, p.x, p.y - 21); ctx.fillText(B.name, p.x, p.y - 21);
    }
    for (const A of sim.armies) {
      if (!A.alive) continue; const p = view.project(A.x, 4.7, A.z); if (!p.on) continue; const mine = A === me, n = Math.round(A.power * 10);
      ctx.font = '700 14px BeViet, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#2c1440'; ctx.fillStyle = '#fff'; ctx.strokeText(A.name, p.x, p.y - 21); ctx.fillText(A.name, p.x, p.y - 21);
      // Số màu xanh là đàn yếu hơn mình, màu hồng là mạnh hơn: nhìn là biết nên đánh hay nên chạy.
      ctx.font = '20px Dela, sans-serif'; ctx.lineWidth = 6; ctx.fillStyle = mine ? '#ffc928' : dead ? '#fff' : A.power > me.power * 1.12 ? '#ff8fb0' : A.power < me.power * 0.88 ? '#9ff0a8' : '#fff'; ctx.strokeText(n, p.x, p.y); ctx.fillText(n, p.x, p.y);
      const st = [[A.drum, 'Hăng', '#ffc928'], [A.raft, 'Bè chuối', '#7ff0e4'], [A.stick, 'Dính kẹo', '#ff9dbb']].filter((q) => q[0] > 0);
      ctx.font = '700 13px BeViet, sans-serif'; ctx.lineWidth = 4; st.forEach((q, i) => { const t = `${q[1]} ${Math.ceil(q[0])}s`; ctx.fillStyle = q[2]; ctx.strokeText(t, p.x, p.y - 40 - i * 17); ctx.fillText(t, p.x, p.y - 40 - i * 17); });
    }
    const Z = sim.zone;
    if (!dead && Z.phase < 6 && mode === 'play') { // mũi tên chỉ đường về chỗ khô
      const N = Z.next, dx = N.x - me.x, dz = N.z - me.z, d = hyp(dx, dz), far = d - N.r;
      if (far > -1 && N.r + far > 2) {
        const a = Math.atan2(dz, dx), c = view.project(me.x, 0, me.z), R = Math.min(W, H) * 0.29, x = c.x + Math.cos(a) * R, y = c.y + Math.sin(a) * R * 0.85, hot = me.wet || Z.moving;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = hot ? '#ff4d86' : '#fff3dc'; ctx.strokeStyle = '#2c1440'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -15); ctx.lineTo(-4, 0); ctx.lineTo(-10, 15); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
        ctx.font = '700 14px BeViet, sans-serif'; ctx.lineWidth = 4; ctx.fillStyle = '#fff'; const t = Math.max(1, Math.round(far)) + ' m'; ctx.strokeText(t, x, y + 28); ctx.fillText(t, x, y + 28);
      }
    }
    if (ptr.on && ptr.touch && mode === 'play' && !dead) { ctx.fillStyle = 'rgba(44,20,64,.3)'; ctx.beginPath(); ctx.arc(ptr.x0, ptr.y0, 60, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,243,220,.9)'; ctx.beginPath(); ctx.arc(ptr.x, ptr.y, 26, 0, 7); ctx.fill(); }
    if (me.wet && !dead) { const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.65); g.addColorStop(0, 'rgba(20,130,150,0)'); g.addColorStop(1, 'rgba(10,90,120,.55)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  }
  const img = {};

  function finish() {
    dead = true; $('say').className = ''; cards(); $('acts').style.visibility = 'hidden'; const win = me.rank === 1, best = +store.get('best', 99);
    $('endT').textContent = win ? 'Đàn cuối cùng còn khô!' : `Hạng ${me.rank} trên ${sim.armies.length}`; $('endP').textContent = win ? 'Cả làng rước đàn của bạn về sân đình.' : me.byName ? `${me.byName} đã đánh tan đàn của bạn.` : 'Đàn của bạn tan trong nước lụt.';
    if (me.rank < best) store.set('best', me.rank);
    $('endS').innerHTML = [['Đàn đã hạ', me.kills], ['Cấp', me.lvl], ['Sống được', fmt(me.alive ? sim.time : me.diedAt)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    THS.play(win ? 'win' : 'lose'); endT = 1.3;
  }
  function events() {
    const demo = mode === 'menu';
    for (const e of sim.events) {
      view.event(e, me); if (demo) continue; const mine = e.A === me;
      if (e.t === 'pick' && mine) THS.play('pick'); else if (e.t === 'level' && mine) THS.play('level'); else if (e.t === 'card' && mine) THS.play('card'); else if (e.t === 'dash' && mine) THS.play('dash');
      else if ((e.t === 'hit' || e.t === 'jar' || e.t === 'boom') && view.seen(e.x, e.z)) THS.play(e.t);
      else if (e.t === 'die' && view.seen(e.u.x, e.u.z)) { THS.play('die'); if (e.u.A === me) view.shake = Math.min(1, view.shake + 0.35); }
      else if (e.t === 'stall') { if (mine) { THS.play('stall'); say(`Quầy tặng ${e.n} ${KINDS[e.k].name.toLowerCase()}!`, 'good'); } }
      else if (e.t === 'stray') { if (mine) { THS.play('stray'); if (tip('stray')) say('Tò he lạc nhập đàn!', 'good'); } }
      else if (e.t === 'pig') { if (mine) { THS.play('pig'); say('Bắt được lợn đất, nhặt bột mau!', 'good'); } }
      else if (e.t === 'gift') { if (mine) { THS.play('gift'); say(me.items.length > 1 ? `Cất thêm ${ITEMS[e.k].name.toLowerCase()}` : `${ITEMS[e.k].name}: ${touch ? 'bấm nút vàng' : 'bấm E'} để dùng`, 'good'); } }
      else if (e.t === 'drum') { if (mine) { THS.play('drum'); say('Trống hội! Cả đàn đang hăng', 'good'); } }
      else if (e.t === 'item') { if (mine || view.seen(e.A.x, e.A.z)) THS.play('item'); if (!mine && e.k === 'keo' && me.stick > 3.9) say(`${e.A.name} ném kẹo dính chân đàn bạn!`, 'bad'); }
      else if (e.t === 'boss') { THS.play('boss'); say('Thuồng luồng lên bờ!', 'bad', 3); }
      else if (e.t === 'tide') { if (e.on) { THS.play('drum'); if (!dead) say('Nước dâng! Vào vòng trắng!', 'bad', 3); } }
      else if (e.t === 'out') { if (mine) finish(); else if (e.by === me) { THS.play('stall'); say(`Đã đánh tan đàn ${e.A.name}!`, 'good'); } }
      else if (e.t === 'end') { if (e.A === me && !dead) finish(); else if (dead) { say(`${e.A.name} thắng trận này`, 'good', 4); if (mode === 'play') endT = 2.5; } }
    }
    sim.events.length = 0;
  }
  // Bảng kết quả đếm giờ trong vòng lặp, nên tạm dừng hay đổi tab giữa chừng không làm mất nó.
  function openEnd(dt) {
    if (mode === 'end') { $('bWatch').hidden = sim.over; return; }
    if (mode === 'play' && dead && endT > 0 && (endT -= dt) <= 0) { mode = 'end'; $('bWatch').hidden = sim.over; $('end').hidden = false; }
  }
  function resize() { W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); over.width = W * dpr; over.height = H * dpr; view.size(W, H, dpr * lite); if (mode === 'pause') { view.draw(0, 1, watch || me); overlay(); } }

  // Máy yếu thì tự giảm độ nét của cảnh 3D, mượt lâu thì tăng lại; mỗi lần phải giảm thì lần sau chờ lâu gấp đôi, để độ nét không nhảy qua nhảy lại. Chữ luôn giữ nét đủ.
  function frame(t) {
    requestAnimationFrame(frame); const raw = (t - last) / 1000, dt = Math.min(0.1, raw || 0); last = t; if (mode === 'pause') return;
    if (raw > 0.028 && raw < 0.3) { slow++; good = 0; } else { slow = Math.max(0, slow - 0.6); good++; }
    if (slow > 70 && lite > 0.7) { lite = Math.max(0.7, lite * 0.85); slow = 0; patience *= 2; view.size(W, H, dpr * lite); view.detail(lite); } else if (good > patience && lite < 1) { lite = Math.min(1, lite / 0.85); good = 0; view.size(W, H, dpr * lite); view.detail(lite); }
    if (!sim.over) { if (mode === 'play' && !dead) steer(); acc += dt; while (acc >= STEP) { acc -= STEP; sim.step(); if (sim.over) break; } } else acc = STEP;
    events();
    if (sim.over && mode === 'menu') { start(true); }
    let f = me; if (!me.alive) { if (!watch || !watch.alive) watch = (me.by && me.by.alive && me.by) || sim.armies.find((a) => a.alive) || me; f = watch; }
    view.draw(dt, Math.min(1, acc / STEP), f); overlay();
    if (mode !== 'menu') {
      openEnd(dt); if (mode === 'play') cards(); const bar = $('cards').querySelector('.bar i'); if (bar) bar.style.transform = `scaleX(${Math.max(0, 1 - me.offerT / (me.auto ? 1.2 : 9))})`;
      $('bDash').firstElementChild.style.transform = `scaleY(${Math.max(0, me.dashCd / 11)})`; if (!dead) $('acts').style.visibility = '';
      if ((uiT -= dt) <= 0) { uiT = 0.15; ui(); if (me.wetN > 0 && !dead) THS.play('wet'); } if (sayT > 0 && (sayT -= dt) <= 0) $('say').className = '';
    }
  }

  // ---- mở màn ----
  try { view = new THV.View($('gl')); } catch (e) { console.error(e); $('menu').hidden = true; $('fail').hidden = false; return; }
  if (store.get('mute') === '1') sound();
  resize(); addEventListener('resize', resize);
  face = view.portraits(0xff3f7a); for (const k in face) { img[k] = new Image(); img[k].src = face[k]; }
  for (const k in LEVELS) { const b = document.createElement('button'); b.textContent = LEVELS[k].name; b.setAttribute('role', 'radio'); b.onclick = () => { level = k; store.set('level', k); paint(); }; b.dataset.k = k; $('diff').append(b); }
  function paint() { for (const b of $('diff').children) b.setAttribute('aria-checked', b.dataset.k === level); $('diffNote').textContent = LEVELS[level].note; } paint();
  $('how').innerHTML = (touch ? ['<b>Kéo ngón tay</b> để chạy, quân tự đánh', '<b>Đứng yên</b> khi giáp trận để cả đàn cùng xông vào', '<b>Chạm</b> vào tò he lạc, giỏ quà, trống hội, lợn đất trên đường', '<b>Nút vàng</b> dùng đồ trong giỏ quà', '<b>Số xanh</b> là đàn yếu hơn bạn, <b>số hồng</b> là mạnh hơn'] : ['<b>Giữ chuột</b> hoặc <b>WASD</b> để chạy, quân tự đánh', '<b>1, 2, 3</b> chọn thẻ, <b>phím cách</b> lướt, <b>E</b> dùng đồ, <b>T</b> tự chạy', '<b>Chạm</b> vào tò he lạc, giỏ quà, trống hội, lợn đất trên đường', '<b>Đứng yên</b> khi giáp trận để cả đàn cùng xông vào', '<b>Số xanh</b> là đàn yếu hơn bạn, <b>số hồng</b> là mạnh hơn']).map((x) => `<li>${x}</li>`).join('');
  window.TOHE = { face, get sim() { return sim; }, get me() { return me; }, view, start, get mode() { return mode; } };
  start(true); requestAnimationFrame((t) => { last = t; frame(t); });
})();
