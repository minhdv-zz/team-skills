// Nối luật, máy, cảnh 3D và giao diện.
(function (root) {
  const { Match, View, think, sound } = root.UB, $ = (id) => document.getElementById(id);
  const SIZE = ['nhỏ', 'vừa', 'to'], MARK = ['X', 'O'];
  const WHY = {
    equal: 'Hai bát bằng cỡ, không úp được',
    small: 'Bát này nhỏ hơn, không úp được',
    empty: 'Hết bát cỡ này rồi',
    open: 'Nước đầu không được úp bát to vào ô giữa',
  };

  const opt = { mode: 'ai', level: 'normal', fair: false, sound: true };
  try { Object.assign(opt, JSON.parse(localStorage.getItem('up-bat') || '{}')); } catch (e) { /* Trình duyệt chặn lưu thì dùng mặc định. */ }
  const save = () => { try { localStorage.setItem('up-bat', JSON.stringify(opt)); } catch (e) { /* Không lưu được cũng chơi bình thường. */ } };

  let view;
  try { view = new View($('gl')); } catch (e) { console.error(e); $('broken').hidden = false; return; }

  const G = root.UB.app = { view, match: null, score: [0, 0], round: 0, sel: null, busy: false, playing: false };
  let run = 0, cursor = -1, note = 0; // run đổi số thì mọi việc đang chờ của ván cũ bị bỏ.
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const ai = () => opt.mode === 'ai';
  const mine = () => G.playing && !G.busy && G.match.winner === null && !(ai() && G.match.turn === 1);
  const name = (p) => (ai() ? ['Bạn', 'Máy'][p] : 'Bên ' + MARK[p]);
  const canUndo = () => mine() && G.match.log.some((r) => !ai() || r.p === 0);

  function insets() {
    if (!G.playing) {
      const r = $('menu').getBoundingClientRect(), wide = root.innerWidth > root.innerHeight;
      view.setInset(wide ? { l: r.right + 12, t: 16, r: 16, b: 16 } : { t: 14, b: root.innerHeight - r.top + 6, l: 10, r: 10 });
    } else {
      const top = $('score').getBoundingClientRect().bottom, bot = root.innerHeight - $('foot').getBoundingClientRect().top;
      view.setInset({ t: top + 6, b: bot + 4, l: 8, r: 8 });
    }
  }

  function say(text, cls = '') { const e = $('say'); e.textContent = text; e.className = cls; }
  function paint() {
    const m = G.match, ended = m.winner !== null, over = ended && !G.busy; // Đợi bát chạm mâm mới báo kết quả.
    $('ptX').textContent = G.score[0]; $('ptO').textContent = G.score[1];
    $('nameX').textContent = name(0); $('nameO').textContent = name(1);
    $('sideX').classList.toggle('now', over ? m.winner === 0 : m.turn === 0);
    $('sideO').classList.toggle('now', over ? m.winner === 1 : m.turn === 1);
    $('bUndo').disabled = !canUndo();
    $('bNext').hidden = !over;
    $('bSound').setAttribute('aria-pressed', opt.sound);
    if (over) say(m.winner < 0 ? 'Hòa, cả hai hết nước đi' : ai() ? (m.winner ? 'Máy thắng' : 'Bạn thắng!') : `Bên ${MARK[m.winner]} thắng!`, 'big');
    else if (ended) say('');
    else if (ai() && m.turn === 1) say('Máy đang nghĩ');
    else if (G.sel !== null) say(`Chọn ô để úp bát ${SIZE[G.sel]}`);
    else say(ai() ? 'Đến lượt bạn, chọn một bát' : `Đến lượt ${MARK[m.turn]}, chọn một bát`);
    if (over) view.mark(m.line || [], true);
    else view.mark(G.sel === null || !mine() ? [] : m.moves().filter((x) => x.s === G.sel).map((x) => x.c));
  }
  function complain(text) {
    const id = ++note, e = $('say');
    say(text); void e.offsetWidth; e.classList.add('no'); sound.no();
    setTimeout(() => { if (id === note && G.playing) paint(); }, 1700);
  }

  function select(s) {
    if (!mine()) return;
    note++;
    if (s !== null && !G.match.stock[G.match.turn][s]) { view.hold(0, null); G.sel = null; paint(); complain(WHY.empty); return; }
    if (s !== null && s !== G.sel) sound.pick(s);
    G.sel = s; view.hold(G.match.turn, s); paint();
  }
  function tryPlay(c) {
    if (!mine()) return false;
    if (G.sel === null) { complain('Chọn một bát của mình trước đã'); return false; }
    const why = G.match.why(G.sel, c);
    if (why) { complain(WHY[why]); view.refuse(c); return false; }
    act(G.sel, c);
    return true;
  }
  async function act(s, c) {
    const id = run, m = G.match, r = m.play(s, c);
    note++; G.busy = true; G.sel = null; setCursor(-1); paint();
    await view.play(r);
    if (id !== run) return;
    sound.place(s, r.over ? r.over.s : null);
    $('tell').textContent = `${name(r.p)} úp bát ${SIZE[s]} vào hàng ${Math.floor(c / 3) + 1} cột ${c % 3 + 1}${r.over ? `, che bát ${SIZE[r.over.s]} của ${name(r.over.p)}` : ''}.`;
    if (m.winner !== null) {
      G.busy = false;
      if (m.winner >= 0) { G.score[m.winner]++; view.celebrate(m.line); }
      if (m.winner < 0) sound.draw(); else if (ai() && m.winner) sound.lose(); else sound.win();
      paint(); insets();
      return;
    }
    if (r.passed !== null) { say(`${name(r.passed)} không còn nước đi, mất lượt`); await wait(1500); if (id !== run) return; }
    G.busy = false;
    paint();
    if (ai() && m.turn === 1) machine();
  }
  async function machine() {
    const id = run, t = performance.now();
    G.busy = true; paint();
    await wait(120); // Cho màn hình kịp vẽ trước khi máy tính.
    if (id !== run) return;
    const mv = think(G.match, opt.level);
    await wait(Math.max(0, 620 - (performance.now() - t)));
    if (id === run) act(mv.s, mv.c);
  }

  function round() {
    run++; note++;
    // X đi trước ở ván lẻ, O đi trước ở ván chẵn.
    G.match = new Match(G.round % 2, opt.fair); G.round++;
    G.sel = null; G.busy = false; setCursor(-1);
    view.hold(0, null); view.reset(G.match, true); paint(); insets();
    if (ai() && G.match.turn === 1) machine();
  }
  async function undo() {
    if (!canUndo()) return;
    const id = run, m = G.match;
    note++; G.busy = true; G.sel = null; view.hold(0, null); view.finish();
    for (;;) {
      const r = m.undo();
      paint(); $('bUndo').disabled = true;
      await view.undo();
      if (id !== run) return;
      sound.pick(r.s);
      if (!ai() || r.p === 0) break;
    }
    G.busy = false; paint();
  }

  function home() {
    run++; note++;
    G.playing = false; G.busy = false; G.sel = null; setCursor(-1);
    $('hud').hidden = true; $('menu').hidden = false; $('menu').scrollTop = 0;
    // Bàn cờ bày sẵn một ván dở làm hình nền màn đầu.
    const d = new Match(0);
    [[1, 4], [0, 0], [0, 2], [2, 4], [2, 6], [1, 2], [1, 8]].forEach(([s, c]) => d.play(s, c));
    G.match = d;
    view.hold(0, null); view.mark([]); view.reset(d, false); insets();
  }
  function start() {
    G.playing = true; G.score = [0, 0]; G.round = 0;
    $('menu').hidden = true; $('hud').hidden = false;
    $('gl').focus({ preventScroll: true });
    round();
  }

  // ---- Chuột và chạm: chạm bát rồi chạm ô, hoặc kéo thẳng bát vào ô ----
  let press = null;
  const cv = $('gl');
  cv.addEventListener('pointerdown', (e) => {
    if (!G.playing || press || e.button) return;
    setCursor(-1);
    if (!mine()) return;
    const h = view.pick(e.clientX, e.clientY);
    if (!h) { select(null); return; }
    if (h.pile) {
      if (h.pile.p !== G.match.turn) { complain(`Đó là bát của ${MARK[h.pile.p]}, giờ đến lượt ${MARK[G.match.turn]}`); return; }
      const again = G.sel === h.pile.s;
      select(h.pile.s);
      if (G.sel === null) return;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, again, moved: false, up: e.pointerType === 'touch' ? 46 : 0 };
      cv.setPointerCapture(e.pointerId);
    } else tryPlay(h.cell);
  });
  cv.addEventListener('pointermove', (e) => {
    if (press && e.pointerId === press.id) {
      if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 9) return;
      press.moved = true;
      press.cell = view.dragTo(e.clientX, e.clientY, press.up);
      return;
    }
    if (e.pointerType !== 'mouse' || !G.playing) return;
    const h = mine() ? view.pick(e.clientX, e.clientY) : null;
    cv.style.cursor = h && (h.pile ? h.pile.p === G.match.turn : G.sel !== null) ? 'pointer' : '';
  });
  function release(e, cancel) {
    if (!press || e.pointerId !== press.id) return;
    const p = press; press = null;
    if (!p.moved) { if (p.again && !cancel) select(null); return; }
    if (!cancel && p.cell >= 0 && tryPlay(p.cell)) return;
    view.drop(); G.sel = null;
    if (cancel || !(p.cell >= 0)) paint(); else view.mark([]);
  }
  cv.addEventListener('pointerup', (e) => release(e, false));
  cv.addEventListener('pointercancel', (e) => release(e, true));

  // ---- Bàn phím ----
  function setCursor(c) { cursor = c; view.setCursor(c); }
  root.addEventListener('keydown', (e) => {
    if (!G.playing || e.altKey || press) return;
    const k = e.key.toLowerCase(), btn = e.target.closest && e.target.closest('button');
    if (k === 'u' || (k === 'z' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    if (k === 'm') { toggleSound(); return; }
    if (k === 'escape') { select(null); setCursor(-1); return; }
    if ('123'.includes(k) && k) { select(+k - 1); return; }
    const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (d) {
      e.preventDefault();
      if (!mine()) return;
      if (cursor < 0) { setCursor(4); return; }
      const x = Math.max(0, Math.min(2, cursor % 3 + d[0])), y = Math.max(0, Math.min(2, Math.floor(cursor / 3) + d[1]));
      setCursor(y * 3 + x);
    } else if ((k === 'enter' || k === ' ') && !btn) {
      e.preventDefault();
      if (e.repeat) return; // Giữ phím thì không nhảy luôn sang ván mới.
      if (G.match.winner !== null && !G.busy) round(); else if (cursor >= 0) tryPlay(cursor);
    }
  });

  function toggleSound() { opt.sound = !opt.sound; sound.on = opt.sound; save(); $('bSound').setAttribute('aria-pressed', opt.sound); }
  $('bUndo').onclick = undo;
  $('bSound').onclick = toggleSound;
  $('bMenu').onclick = home;
  $('bNext').onclick = () => { round(); cv.focus({ preventScroll: true }); };
  $('bStart').onclick = start;

  // ---- Màn đầu ----
  function syncMenu() {
    for (const k of ['mode', 'level']) document.querySelectorAll(`input[name=${k}]`).forEach((i) => { i.checked = i.value === opt[k]; });
    if (!document.querySelector('input[name=mode]:checked')) { opt.mode = 'ai'; return syncMenu(); }
    if (!document.querySelector('input[name=level]:checked')) { opt.level = 'normal'; return syncMenu(); }
    $('fair').checked = opt.fair; $('fLevel').disabled = !ai();
  }
  $('menu').addEventListener('change', (e) => {
    if (e.target.id === 'fair') opt.fair = e.target.checked; else opt[e.target.name] = e.target.value;
    save(); syncMenu();
  });
  sound.on = opt.sound;
  root.addEventListener('resize', insets);
  syncMenu(); home();
  if (document.fonts) document.fonts.ready.then(insets);
})(globalThis);
