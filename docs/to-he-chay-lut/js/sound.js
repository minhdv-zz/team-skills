// Âm thanh tạo bằng WebAudio, không cần file nhạc. Tiếng nhặt bột đi theo thang năm cung, tiếng trống báo nước dâng.
(function (root) {
  'use strict';
  let ac = null, out = null, on = true, step = 0, lastPick = 0; const last = {};
  const SCALE = [523.25, 587.33, 698.46, 783.99, 880, 1046.5, 1174.7, 1396.9];
  function wake() {
    if (!ac) { const C = root.AudioContext || root.webkitAudioContext; if (!C) return; ac = new C(); out = ac.createGain(); out.gain.value = on ? 0.5 : 0; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
  }
  function tone(f, d, v, type, to, at) {
    const t = ac.currentTime + (at || 0), o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.03);
  }
  function noise(d, v, f, at) {
    const t = ac.currentTime + (at || 0), n = (ac.sampleRate * d) | 0, b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; g.gain.value = v; s.connect(q); q.connect(g); g.connect(out); s.start(t);
  }
  const S = {
    pick() { const t = ac.currentTime; step = t - lastPick < 0.5 ? Math.min(step + 1, 7) : 0; lastPick = t; tone(SCALE[step], 0.22, 0.12); },
    hit() { noise(0.06, 0.22, 900 + Math.random() * 500); }, die() { tone(300, 0.16, 0.12, 'sine', 110); }, boom() { noise(0.35, 0.5, 260); tone(120, 0.3, 0.3, 'sine', 45); },
    level() { [0, 2, 4, 5].forEach((n, i) => tone(SCALE[n], 0.3, 0.14, 'triangle', 0, i * 0.07)); }, card() { tone(392, 0.12, 0.18, 'sine', 700); noise(0.05, 0.15, 1800); },
    jar() { noise(0.18, 0.5, 2400); noise(0.1, 0.4, 1200, 0.04); }, dash() { noise(0.3, 0.3, 700); }, wave() { noise(0.45, 0.4, 500); tone(300, 0.4, 0.16, 'sine', 620); },
    drum() { for (const t of [0, 0.28, 0.56, 0.7, 0.84]) { tone(130, 0.3, 0.55, 'sine', 55, t); noise(0.05, 0.2, 500, t); } },
    stall() { [0, 3, 5, 7].forEach((n, i) => tone(SCALE[n], 0.4, 0.14, 'triangle', 0, i * 0.09)); }, wet() { tone(700, 0.12, 0.08, 'sine', 240); },
    stray() { tone(660, 0.12, 0.16, 'triangle', 990); tone(990, 0.16, 0.12, 'triangle', 0, 0.09); }, pig() { tone(520, 0.12, 0.2, 'sawtooth', 900); [3, 5, 7].forEach((n, i) => tone(SCALE[n], 0.3, 0.14, 'triangle', 0, 0.1 + i * 0.06)); }, gift() { [1, 3, 5].forEach((n, i) => tone(SCALE[n], 0.25, 0.14, 'triangle', 0, i * 0.06)); },
    item() { noise(0.4, 0.5, 900); tone(260, 0.3, 0.2, 'sine', 700); }, boss() { tone(70, 1.2, 0.5, 'sawtooth', 45); noise(1, 0.35, 300); },
    win() { [0, 2, 3, 4, 5, 7].forEach((n, i) => tone(SCALE[n], 0.55, 0.18, 'triangle', 0, i * 0.12)); S.drum(); }, lose() { [5, 4, 2, 0].forEach((n, i) => tone(SCALE[n] / 2, 0.5, 0.18, 'triangle', 0, i * 0.17)); },
  };
  const GAP = { hit: 0.07, die: 0.06, pick: 0.045, boom: 0.12, dash: 0.1, wave: 0.1, wet: 0.35 };
  root.THS = {
    wake, play(k) { if (!ac || !on || ac.state !== 'running') return; const t = ac.currentTime; if (last[k] && t - last[k] < (GAP[k] || 0)) return; last[k] = t; S[k](); },
    get on() { return on; }, set on(v) { on = v; if (out) out.gain.value = v ? 0.5 : 0; },
  };
})(globalThis);
