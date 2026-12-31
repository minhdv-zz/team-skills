// Âm thanh tạo bằng WebAudio, không cần file ngoài.
(function () {
  const G = globalThis.HG;
  let ac = null, out = null, noise = null;
  const last = {};
  const S = (G.sound = { on: true });
  try { S.on = localStorage.getItem('hg.sound') !== '0'; } catch (e) { /* Trình duyệt chặn lưu trữ thì vẫn chơi được. */ }
  S.wake = function () {
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      ac = new A(); out = ac.createGain(); out.gain.value = 0.35; out.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  };
  S.toggle = function () { S.on = !S.on; try { localStorage.setItem('hg.sound', S.on ? '1' : '0'); } catch (e) { /* bỏ qua */ } };
  function tone(f0, f1, len, type, vol, at = 0) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  function hiss(freq, len, vol) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
    s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.1;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.2, len);
  }
  const BANK = {
    tap: [40, () => tone(520, 400, 0.06, 'triangle', 0.25)],
    order: [60, () => { tone(330, 330, 0.07, 'triangle', 0.3); tone(495, 495, 0.09, 'triangle', 0.3, 0.06); }],
    no: [150, () => tone(170, 120, 0.16, 'square', 0.13)],
    hit: [70, () => hiss(2200, 0.07, 0.35)],
    arrow: [90, () => hiss(4200, 0.09, 0.16)],
    rock: [120, () => hiss(500, 0.2, 0.35)],
    boom: [120, () => { hiss(220, 0.4, 0.9); tone(110, 45, 0.3, 'sine', 0.5); }],
    build: [100, () => { tone(210, 160, 0.07, 'square', 0.16); tone(210, 160, 0.07, 'square', 0.16, 0.13); }],
    deposit: [400, () => tone(880, 990, 0.05, 'sine', 0.09)],
    trained: [200, () => { tone(294, 294, 0.1, 'sawtooth', 0.13); tone(440, 440, 0.16, 'sawtooth', 0.13, 0.1); }],
    capture: [250, () => [392, 494, 587].forEach((f, k) => tone(f, f, 0.12, 'triangle', 0.26, k * 0.07))],
    levelup: [300, () => [294, 370, 440, 587].forEach((f, k) => tone(f, f, 0.2, 'triangle', 0.3, k * 0.1))],
    alarm: [4000, () => [0, 0.24].forEach((a) => tone(247, 220, 0.2, 'sawtooth', 0.2, a))],
    win: [1000, () => [294, 370, 440, 587, 740].forEach((f, k) => tone(f, f, 0.45, 'triangle', 0.34, k * 0.14))],
    lose: [1000, () => [330, 294, 247, 196].forEach((f, k) => tone(f, f * 0.97, 0.5, 'triangle', 0.34, k * 0.2))],
  };
  S.play = function (name) {
    const b = BANK[name], now = performance.now();
    if (!S.on || !ac || !b || now - (last[name] || -1e9) < b[0]) return;
    last[name] = now; b[1]();
  };
})();
