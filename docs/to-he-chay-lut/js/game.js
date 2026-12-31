// Nối mọi thứ lại: điều khiển, giao diện, vòng lặp trận đấu.
(function () {
  'use strict';
  const { Sim, KINDS, HEROES, SKILLS, UPS, ITEMS, LEVELS, MAP_R, STEP, PEACE } = TH, $ = (id) => document.getElementById(id), hyp = Math.hypot;
  const css = (c) => '#' + c.toString(16).padStart(6, '0');
  const over = $('over'), ctx = over.getContext('2d'), map = $('map').getContext('2d'), touch = matchMedia('(pointer:coarse)').matches;
  const store = { get(k, d) { try { return localStorage.getItem('tohe.' + k) || d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('tohe.' + k, v); } catch (e) { /* trình duyệt chặn lưu thì thôi */ } } };
  let lite = 1, slow = 0, good = 0, patience = 600;
  let view, sim, me, mode = 'menu', acc = 0, last = 0, face = {}, W = 0, H = 0, dpr = 1, level = LEVELS[store.get('level')] ? store.get('level') : 'vua', hero = HEROES.includes(store.get('hero')) ? store.get('hero') : 'ga', floats = [], sayT = 0, uiT = 0, dead = false, offerSeen = null, watch = null, endT = 0;
  const keys = new Set(), ptr = { on: false, id: null, x0: 0, y0: 0, x: 0, y: 0, touch: false };
  const UP_ICON = {
    atk: 'M5 19 18 6M14 5h5v5M5 14l5 5', hp: 'M12 20C4 14 4 6 8.5 6 11 6 12 9 12 9s1-3 3.5-3C20 6 20 14 12 20z', haste: 'M13 2 5 13h6l-1 9 9-12h-6z', crit: 'M19 3c-2 0-3 1-3 3M16 6c4 1 3 14-11 15 6-4 5-8 6-11 1-3 3-4 5-4z',
    multi: 'M12 21V9M12 9 8 13M12 9l4 4M5 17V7M5 7 2 10M19 17V7M19 7l3 3', leech: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM9 14a3 3 0 0 0 3 3', armor: 'M12 3l8 3v6c0 5-3 8-8 10-5-2-8-5-8-10V6z', regen: 'M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 10h2a2 2 0 0 1 0 5h-2M8 6q-2-2 0-4M12 6q-2-2 0-4',
    cool: 'M12 3a9 9 0 1 0 9 9M12 7v5l3 3M21 4v5h-5', spd: 'M5 6l6 6-6 6M13 6l6 6-6 6', mag: 'M6 4v8a6 6 0 0 0 12 0V4M6 8h4M14 8h4', dry: 'M4 20C4 9 10 4 20 4c0 10-5 16-16 16zM4 20 14 10' };

  const ITEM_ICON = { phao: 'M11 8a7 7 0 1 0 0 14 7 7 0 0 0 0-14M15 9l3-3M18 6q1-3 4-2M8 13q1-2 3-2', quat: 'M12 21v-6M12 15C3 14 3 3 12 3s9 11 0 12zM12 15V5M9 14 7 6M15 14l2-8', keo: 'M5 7q3-4 6 0t6 0M5 12q3-4 6 0t6 0M5 17q3-4 6 0t6 0M20 4v16', be: 'M3 14h18M4 10h16M5 18h14M7 7v14M17 7v14M12 7V2l5 3-5 2' };
  function start(demo) {
    const q = +new URLSearchParams(location.search).get('seed');
    sim = new Sim({ level, seed: q || undefined, noHuman: demo, hero }); me = sim.armies[0]; view.load(sim); acc = 0; dead = false; offerSeen = null; watch = null; endT = 0; ptr.on = false; keys.clear(); $('cards').replaceChildren(); $('ups').dataset.k = ''; floats.length = 0; $('say').className = '';
    if (demo) { mode = 'menu'; $('hud').hidden = true; return; }
    me.auto = false; setAuto(store.get('auto') === '1'); mode = 'play'; $('hud').hidden = false; for (const i of ['menu', 'pause', 'end']) $(i).hidden = true;
    $('hud').classList.remove('watch'); ui(); say(touch ? `Kéo ngón tay để chạy, nhặt bột mau! ${PEACE} giây nữa mới đánh nhau` : `Giữ chuột để chạy, nhặt bột mau! ${PEACE} giây nữa mới đánh nhau`, '', 5);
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
  const dash = () => { if (mode === 'play' && !dead) sim.skill(me); };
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
  // Nút bấm xong không giữ tiêu điểm, để phím cách luôn là tung chiêu.
  // Chiêu và thẻ ăn ngay khi chạm xuống, vì đang kéo một ngón thì trình duyệt không gửi click cho ngón thứ hai.
  function press(b, fn) { b.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); THS.wake(); fn(); }); b.addEventListener('click', (e) => { if (e.detail === 0) fn(); }); }
  const bind = (id, fn) => $(id).addEventListener('click', (e) => { THS.wake(); fn(); e.currentTarget.blur(); });
  bind('bPause', () => pause(true)); bind('bResume', () => pause(false)); bind('bSound', sound); press($('bDash'), dash); press($('bItem'), useItem); bind('bAuto', () => { if (!dead) setAuto(!me.auto); });
  bind('bStart', () => start()); bind('bAgain', () => start()); const home = () => { $('pause').hidden = $('end').hidden = true; $('menu').hidden = false; start(true); }; bind('bQuit', home); bind('bHome', home);
  bind('bWatch', () => { $('end').hidden = true; mode = 'play'; });

  // ---- giao diện ----
  function cards() {
    const box = $('cards'), o = dead ? null : me.offers[0]; if (o === offerSeen) return; offerSeen = o; box.replaceChildren(); if (!o) return;
    o.forEach((c, i) => {
      const b = document.createElement('button'), info = UPS[c.k], n = me.ups[c.k];
      b.innerHTML = `<kbd>${i + 1}</kbd><div class="ico"><svg viewBox="0 0 24 24"><path d="${UP_ICON[c.k]}"/></svg></div><b>${info.name}</b><small>${info.role}</small><span class="pips">${Array.from({ length: info.max }, (_, q) => `<i class="${q < n ? 'on' : q === n ? 'new' : ''}"></i>`).join('')}</span>`;
      press(b, () => pick(i)); box.append(b);
    });
    const t = document.createElement('div'); t.className = 'bar'; t.innerHTML = '<i></i>'; box.append(t);
  }
  function ui() {
    const Z = sim.zone, wet = !dead && me.wetN > 0, T = $('tide'); T.classList.toggle('up', Z.moving); T.classList.toggle('wet', wet);
    $('tideT').textContent = Z.phase > 5 ? 'Ngập' : fmt(Z.left); $('tideS').textContent = wet ? 'Đang tan!' : Z.phase > 5 ? 'hết chỗ khô' : Z.moving ? 'nước đang dâng' : 'nữa nước dâng';
    const L = sim.board(), rows = L.slice(0, 4); if (!rows.includes(me)) rows.push(me);
    $('board').innerHTML = rows.map((A) => `<div class="${A === me ? 'me' : ''} ${A.alive ? '' : 'out'}" style="--c:${css(A.color)}"><b>${L.indexOf(A) + 1}</b><i></i><span>${A.name}</span><em>${A.kills || ''}</em><b>Cấp ${A.lvl}</b></div>`).join('') + `<p>Còn ${sim.alive} người, bạn đã hạ ${me.kills}</p>`;
    const it = me.items.join(), bi = $('bItem'); if (bi.dataset.k !== it) { bi.dataset.k = it; const k = me.items[0]; bi.disabled = !k; bi.children[0].firstElementChild.setAttribute('d', k ? ITEM_ICON[k] : 'M4 10h16v10H4zM3 6h18v4H3zM12 6v14M12 6q-6-5-5 0M12 6q6-5 5 0'); bi.children[1].textContent = k ? ITEMS[k].name : 'Chưa có đồ'; bi.lastElementChild.innerHTML = me.items[1] ? `<svg viewBox="0 0 24 24"><path d="${ITEM_ICON[me.items[1]]}"/></svg>` : ''; bi.lastElementChild.title = me.items[1] ? 'Món sau: ' + ITEMS[me.items[1]].name : ''; bi.title = k ? `${ITEMS[k].name}: ${ITEMS[k].role} (E)` : 'Nhặt giỏ quà để có đồ dùng'; }
    const u = me.me, full = sim.maxHp(me, u.k), hp = Math.max(0, u.hp), K = SKILLS[u.k];
    if ($('who').dataset.k !== u.k) { $('who').dataset.k = u.k; $('who').src = face[u.k]; $('who').alt = KINDS[u.k].name; $('bDash').querySelector('span').textContent = K.name; $('bDash').title = `${K.name}: ${K.role} (phím cách)`; }
    $('hp').children[0].style.width = hp / full * 100 + '%'; $('hp').classList.toggle('low', hp / full < 0.35); $('hp').children[1].textContent = `${Math.ceil(hp)} / ${Math.round(full)}`;
    $('lvl').children[0].style.width = Math.min(100, me.dough / me.need * 100) + '%'; $('lvl').children[1].textContent = `Cấp ${me.lvl}`;
    const own = Object.keys(UPS).filter((k) => me.ups[k]), key = own.map((k) => k + me.ups[k]).join();
    if ($('ups').dataset.k !== key) { $('ups').dataset.k = key; $('ups').innerHTML = own.map((k) => `<span title="${UPS[k].name}: ${UPS[k].role}"><svg viewBox="0 0 24 24"><path d="${UP_ICON[k]}"/></svg>${me.ups[k]}</span>`).join(''); }
    if (hp / full < 0.35 && !dead && sim.cakes.length && tip('low')) say('Sắp nát rồi! Tìm bánh chưng để hồi máu', 'bad', 3);
    const m = map, S = 300, k = S / (MAP_R * 2 + 8), p = (v) => S / 2 + v * k; m.clearRect(0, 0, S, S);
    m.save(); m.beginPath(); m.arc(S / 2, S / 2, S / 2 - 2, 0, 7); m.clip(); m.fillStyle = '#157a87'; m.fillRect(0, 0, S, S); m.save(); m.beginPath(); m.arc(p(Z.x), p(Z.z), Math.max(0, Z.r * k), 0, 7); m.clip(); m.beginPath(); m.arc(S / 2, S / 2, (MAP_R + 2) * k, 0, 7); m.clip(); const mw = (MAP_R * 2 + 6) * k; m.drawImage(view.mini, S / 2 - mw / 2, S / 2 - mw / 2, mw, mw); m.restore();
    if (Z.phase < 6) { m.strokeStyle = '#fff'; m.lineWidth = 4; m.setLineDash([12, 8]); m.beginPath(); m.arc(p(Z.next.x), p(Z.next.z), Math.max(3, Z.next.r * k), 0, 7); m.stroke(); m.setLineDash([]); }
    m.fillStyle = '#d81e5f'; for (const s of sim.stalls) m.fillRect(p(s.x) - 6, p(s.z) - 6, 12, 12);
    m.fillStyle = '#eaffd0'; for (const c of sim.cakes) m.fillRect(p(c.x) - 4, p(c.z) - 4, 8, 8);
    for (const B of sim.camps) if (B.boss) { m.fillStyle = '#0c4f55'; m.beginPath(); m.moveTo(p(B.x), p(B.z) - 15); m.lineTo(p(B.x) + 14, p(B.z) + 11); m.lineTo(p(B.x) - 14, p(B.z) + 11); m.fill(); }
    for (const A of sim.armies) if (A.alive) { m.beginPath(); m.arc(p(A.x), p(A.z), A === me ? 10 : 6, 0, 7); m.fillStyle = css(A.color); m.fill(); m.lineWidth = A === me ? 5 : 2; m.strokeStyle = A === me ? '#fff' : '#2c1440'; m.stroke(); } m.restore();
  }
  function overlay() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); if (mode === 'menu') return; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const s of sim.stalls) {
      const p = view.project(s.x, 5.6, s.z); if (!p.on) continue; const r = 24; ctx.fillStyle = '#fff3dc'; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-0.16); ctx.fillStyle = '#ffc928'; ctx.strokeStyle = '#2c1440'; ctx.lineWidth = 3; ctx.beginPath(); ctx.rect(-10, -14, 20, 28); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, 6); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke(); ctx.restore();
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(44,20,64,.8)'; ctx.beginPath(); ctx.arc(p.x, p.y, r + 2, 0, 7); ctx.stroke(); if (s.prog > 0) { ctx.strokeStyle = s.by ? css(s.by.color) : '#ffc928'; ctx.beginPath(); ctx.arc(p.x, p.y, r + 2, -1.571, -1.571 + s.prog * 6.283); ctx.stroke(); }
    }
    ctx.font = '16px Dela, sans-serif'; ctx.lineWidth = 5; ctx.strokeStyle = '#2c1440'; ctx.fillStyle = '#fff3dc';
    for (const B of sim.camps) if (B.boss && B.units[0]) {
      const p = view.project(B.x, 7, B.z); if (!p.on) continue; const hp = Math.max(0, B.units[0].hp / KINDS.thuong.hp); ctx.fillStyle = '#2c1440'; ctx.fillRect(p.x - 62, p.y - 7, 124, 14); ctx.fillStyle = '#ff4d86'; ctx.fillRect(p.x - 59, p.y - 4, 118 * hp, 8);
      ctx.fillStyle = '#fff'; ctx.strokeText(B.name, p.x, p.y - 21); ctx.fillText(B.name, p.x, p.y - 21);
    }
    for (const A of sim.armies) {
      if (!A.alive) continue; const u = A.me, p = view.project(A.x, 1.9 + A.size * 2.5 + u.lift, A.z); if (!p.on) continue; const mine = A === me, hp = Math.max(0, u.hp / sim.maxHp(A, u.k)), q = sim.might(A) / Math.max(1, sim.might(me)), w = mine ? 84 : 66, x = p.x - w / 2 + 11, y = p.y;
      // Màu xanh là đang yếu hơn mình, màu hồng là mạnh hơn: nhìn là biết nên đánh hay nên chạy.
      const c = mine ? '#ffc928' : dead ? '#fff3dc' : q > 1.15 ? '#ff6f9c' : q < 0.87 ? '#7fe88c' : '#fff3dc';
      ctx.font = '700 14px BeViet, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#2c1440'; ctx.fillStyle = '#fff'; ctx.strokeText(A.name, p.x + 6, y - 19); ctx.fillText(A.name, p.x + 6, y - 19);
      ctx.fillStyle = '#2c1440'; ctx.fillRect(x - 3, y - 7, w + 6, 14); u.sh = u.sh == null ? hp : u.sh + (hp - u.sh) * 0.08; ctx.fillStyle = '#fff'; ctx.fillRect(x, y - 4, w * Math.max(hp, u.sh), 8); ctx.fillStyle = c; ctx.fillRect(x, y - 4, w * hp, 8);
      ctx.beginPath(); ctx.arc(x - 5, y, 13, 0, 7); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 3; ctx.stroke(); ctx.font = '14px Dela, sans-serif'; ctx.fillStyle = '#2c1440'; ctx.fillText(A.lvl, x - 5, y + 0.5);
      const st = [[A.drum, 'Hăng', '#ffc928'], [A.raft, 'Bè chuối', '#7ff0e4'], [A.stick, 'Dính kẹo', '#ff9dbb'], [A.slow, 'Chậm chân', '#ff9dbb']].filter((q) => q[0] > 0);
      ctx.font = '700 13px BeViet, sans-serif'; ctx.lineWidth = 4; st.forEach((q, i) => { const t = `${q[1]} ${Math.ceil(q[0])}s`; ctx.fillStyle = q[2]; ctx.strokeText(t, p.x, p.y - 40 - i * 17); ctx.fillText(t, p.x, p.y - 40 - i * 17); });
    }
    for (const q of floats) { // số sát thương bay lên
      const p = view.project(q.x, q.y + q.t * 3, q.z); if (!p.on) continue; ctx.globalAlpha = Math.min(1, (0.8 - q.t) * 4); ctx.font = (q.big ? 25 : 17) + 'px Dela, sans-serif'; ctx.lineWidth = 5; ctx.strokeStyle = '#2c1440'; ctx.fillStyle = q.c; ctx.strokeText(q.s, p.x + q.o, p.y); ctx.fillText(q.s, p.x + q.o, p.y);
    }
    ctx.globalAlpha = 1;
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
  function finish() {
    dead = true; $('say').className = ''; cards(); $('acts').style.visibility = 'hidden'; const win = me.rank === 1, both = win && !me.alive;
    $('endT').textContent = both ? 'Thắng sát nút!' : win ? 'Người cuối cùng còn khô!' : `Hạng ${me.rank} trên ${sim.armies.length}`; $('endP').textContent = both ? 'Hai người cuối tan cùng lúc, bạn được xếp trên.' : win ? 'Cả làng rước bạn về sân đình.' : me.byName && !me.drown ? `${me.byName} đã đánh bạn nát ra bột.` : 'Bạn tan trong nước lụt.';
    $('endS').innerHTML = [['Đã hạ', me.kills], ['Cấp', me.lvl], ['Sống được', fmt(me.alive ? sim.time : me.diedAt)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    THS.play(win ? 'win' : 'lose'); endT = 1.3;
  }
  function float(u, s, c, big) { if (floats.length > 40) floats.shift(); floats.push({ x: u.x, y: u.A.me === u ? 1.1 * u.A.size + 0.4 : 1.2, z: u.z, s, c, big, t: 0, o: (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 26) }); }
  function events() {
    const demo = mode === 'menu';
    for (const e of sim.events) {
      view.event(e, me); if (demo) continue; const mine = e.A === me;
      if (e.t === 'hit' && (e.by === me || e.u.A === me) && e.n >= 1) float(e.u, Math.round(e.n), e.u.A === me ? '#ff7da3' : e.big ? '#ffc928' : '#fff', e.big);
      if (e.t === 'heal' && e.u.A === me && e.n >= 5) float(e.u, '+' + Math.round(e.n), '#8df59b', true);
      if (e.t === 'pick' && mine) THS.play('pick'); else if (e.t === 'level' && mine) THS.play('level'); else if (e.t === 'card' && mine) THS.play('card'); else if (e.t === 'skill' && (mine || view.seen(e.x, e.z))) THS.play(e.k === 'ca' ? 'wave' : e.k === 'rong' ? 'boom' : 'dash');
      else if (e.t === 'slam' && view.seen(e.x, e.z)) THS.play('boom');
      else if (e.t === 'evolve') { if (mine) { THS.play('win'); say('Cá chép hóa rồng!', 'good', 3.5); } }
      else if ((e.t === 'hit' || e.t === 'jar' || e.t === 'boom') && view.seen(e.x, e.z)) THS.play(e.t);
      else if (e.t === 'die' && view.seen(e.u.x, e.u.z)) { THS.play('die'); if (e.u.A === me) view.shake = Math.min(1, view.shake + 0.35); }
      else if (e.t === 'stall') { if (mine) { THS.play('stall'); say('Quầy tò he tặng thêm một thẻ!', 'good'); } }
      else if (e.t === 'cake') { if (mine) { THS.play('stray'); if (tip('cake')) say('Bánh chưng hồi máu!', 'good'); } }
      else if (e.t === 'pig') { if (mine) { THS.play('pig'); say('Bắt được lợn đất, nhặt bột mau!', 'good'); } }
      else if (e.t === 'gift') { if (mine) { THS.play('gift'); say(me.items.length > 1 ? `Cất thêm ${ITEMS[e.k].name.toLowerCase()}` : `${ITEMS[e.k].name}: ${touch ? 'bấm nút vàng' : 'bấm E'} để dùng`, 'good'); } }
      else if (e.t === 'drum') { if (mine) { THS.play('drum'); say('Trống hội! Đánh đau và chạy nhanh hơn', 'good'); } }
      else if (e.t === 'item') { if (mine || view.seen(e.A.x, e.A.z)) THS.play('item'); if (!mine && e.k === 'keo' && me.stick > 2.9) say(`${e.A.name} ném kẹo dính chân bạn!`, 'bad'); }
      else if (e.t === 'fight') { THS.play('drum'); if (!dead) say('Hết giờ nhặt bột, đánh nhau thôi!', 'bad', 3); }
      else if (e.t === 'boss') { THS.play('boss'); say('Thuồng luồng lên bờ!', 'bad', 3); }
      else if (e.t === 'tide') { if (e.on) { THS.play('drum'); if (!dead) say('Nước dâng! Vào vòng trắng!', 'bad', 3); } }
      else if (e.t === 'out') { if (mine) finish(); else if (e.by === me) { THS.play('stall'); say(`Đã hạ ${e.A.name}!`, 'good'); } }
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
    for (let i = floats.length - 1; i >= 0; i--) if ((floats[i].t += dt) > 0.8) floats.splice(i, 1);
    view.draw(dt, Math.min(1, acc / STEP), f); overlay();
    if (mode !== 'menu') {
      openEnd(dt); if (mode === 'play') cards(); const bar = $('cards').querySelector('.bar i'); if (bar) bar.style.transform = `scaleX(${Math.max(0, 1 - me.offerT / (me.auto ? 1.2 : 9))})`;
      $('bDash').firstElementChild.style.transform = `scaleY(${Math.max(0, me.skCd / me.skMax)})`; if (!dead) $('acts').style.visibility = '';
      if ((uiT -= dt) <= 0) { uiT = 0.15; ui(); if (me.wetN > 0 && !dead) THS.play('wet'); } if (sayT > 0 && (sayT -= dt) <= 0) $('say').className = '';
    }
  }

  // ---- mở màn ----
  try { view = new THV.View($('gl')); } catch (e) { console.error(e); $('menu').hidden = true; $('fail').hidden = false; return; }
  if (store.get('mute') === '1') sound();
  resize(); addEventListener('resize', resize);
  face = view.portraits(0xff3f7a); 
  for (const k in LEVELS) { const b = document.createElement('button'); b.textContent = LEVELS[k].name; b.setAttribute('role', 'radio'); b.onclick = () => { level = k; store.set('level', k); paint(); }; b.dataset.k = k; $('diff').append(b); }
  function paint() { for (const b of $('diff').children) b.setAttribute('aria-checked', b.dataset.k === level); $('diffNote').textContent = LEVELS[level].note; } paint();
  for (const k of HEROES) { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.dataset.k = k; b.innerHTML = `<img alt="" src="${face[k]}"><b>${KINDS[k].name}</b>`; b.onclick = () => { hero = k; store.set('hero', k); choose(); }; $('hero').append(b); }
  function choose() { for (const b of $('hero').children) b.setAttribute('aria-checked', b.dataset.k === hero); $('heroNote').innerHTML = `${KINDS[hero].role}.<br><b>Chiêu ${SKILLS[hero].name}:</b> ${SKILLS[hero].role.toLowerCase()}.`; } choose();
  $('how').innerHTML = (touch ? ['<b>Kéo ngón tay</b> để chạy, tới gần là tự đánh', '<b>Nút hồng</b> tung chiêu, <b>nút vàng</b> dùng đồ nhặt được', '<b>Bánh chưng</b> hồi máu, <b>quầy tò he</b> tặng thẻ'] : ['<b>Giữ chuột</b> hoặc <b>WASD</b> để chạy, tới gần là tự đánh', '<b>Phím cách</b> tung chiêu, <b>E</b> dùng đồ, <b>1 2 3</b> chọn thẻ, <b>T</b> tự chạy', '<b>Bánh chưng</b> hồi máu, <b>quầy tò he</b> tặng thẻ']).concat('Thanh máu <b class="g">xanh</b> là yếu hơn bạn, <b class="p">hồng</b> là mạnh hơn').map((x) => `<li>${x}</li>`).join('');
  window.TOHE = { face, get sim() { return sim; }, get me() { return me; }, view, start, get mode() { return mode; } };
  start(true); requestAnimationFrame((t) => { last = t; frame(t); });
})();
