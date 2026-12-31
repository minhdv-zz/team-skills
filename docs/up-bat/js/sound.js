// Tiếng bát sứ và chuông tạo bằng WebAudio, không dùng file âm thanh.
(function (root) {
  let ctx = null, on = true;
  function ac() {
    if (!on) return null;
    if (!ctx) { const C = root.AudioContext || root.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // Tiếng sứ: vài họa âm lệch nhau, tắt nhanh. Bát to thì trầm và ngân hơn.
  function ring(f, len, vol, at = 0) {
    const a = ac(); if (!a) return;
    const t = a.currentTime + at;
    [[1, 1], [2.32, 0.55], [4.25, 0.3], [6.63, 0.14]].forEach(([k, v]) => {
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = f * k;
      g.gain.setValueAtTime(vol * v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len / Math.sqrt(k));
      o.connect(g).connect(a.destination);
      o.start(t); o.stop(t + len);
    });
  }
  function thud(vol, at = 0) {
    const a = ac(); if (!a) return;
    const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.09);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + 0.13);
  }
  const F = [1480, 1060, 760];
  root.UB.sound = {
    get on() { return on; },
    set on(v) { on = !!v; },
    pick: (s) => ring(F[s] * 1.02, 0.12, 0.03),
    place: (s, over) => { thud(0.22 + s * 0.08); ring(F[s], 0.35 + s * 0.12, 0.07); if (over !== null) ring(F[over], 0.25, 0.05, 0.05); },
    no: () => thud(0.14),
    win: () => [0, 4, 7, 12].forEach((n, i) => ring(660 * 2 ** (n / 12), 0.8, 0.06, i * 0.13)),
    lose: () => [7, 3, 0].forEach((n, i) => ring(440 * 2 ** (n / 12), 0.7, 0.05, i * 0.17)),
    draw: () => [0, 0].forEach((n, i) => ring(620, 0.5, 0.05, i * 0.2)),
  };
})(globalThis);
