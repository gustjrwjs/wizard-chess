// 소리는 전부 WebAudio로 합성합니다.
let ac, out, noise, muted = false; const R = Math.random;
export function start() {
  if (ac) { ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = muted ? 0 : .9; out.connect(comp).connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
  const f = src('lowpass', 260, .5), g = ac.createGain(); g.gain.value = .16; f.n.loop = true; f.o.connect(g).connect(out); f.n.start(); // 불길
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .23; lg.gain.value = .06; lfo.connect(lg).connect(g.gain); lfo.start();
  const pf = ac.createBiquadFilter(), pg = ac.createGain(); pf.type = 'lowpass'; pf.frequency.value = 260; pg.gain.value = .05; pf.connect(pg).connect(out); // 낮은 화음
  for (const h of [36.7, 55, 73.4, 87.3, 110.2]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; o.detune.value = R() * 14 - 7; const a = ac.createGain(), l = ac.createOscillator(), k = ac.createGain(); a.gain.value = .5; l.frequency.value = .03 + R() * .07; k.gain.value = .45; l.connect(k).connect(a.gain); l.start(); o.connect(a).connect(pf); o.start(); }
  const crackle = () => { if (!document.hidden && !muted) burst(.012 + R() * .02, 1800 + R() * 3500, .05 + R() * .1, 'bandpass'); setTimeout(crackle, 60 + R() * 420); }; crackle();
}
function src(type, freq, q) { const n = ac.createBufferSource(); n.buffer = noise; const o = ac.createBiquadFilter(); o.type = type; o.frequency.value = freq; o.Q.value = q; n.connect(o); return { n, o }; }
function burst(len, freq, vol, type = 'lowpass', at = 0, to) { const t = ac.currentTime + at, s = src(type, freq, .8), g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); if (to) s.o.frequency.exponentialRampToValueAtTime(to, t + len); s.o.connect(g).connect(out); s.n.start(t, R() * 2, len + .05); }
function tone(f, to, len, vol, type = 'sine', at = 0) { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(.0008, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .05); }
const on = f => (...a) => { if (ac && !muted) f(...a); };
export const grind = on(len => { const t = ac.currentTime; for (const [f, v, q] of [[150, .8, 1.2], [620, .16, 2]]) { const s = src('bandpass', f, q), g = ac.createGain(); s.n.playbackRate.value = .5; g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(v, t + .08); for (let i = .1; i < len - .1; i += .06) g.gain.linearRampToValueAtTime(v * (.5 + R() * .6), t + i); g.gain.linearRampToValueAtTime(.001, t + len + .05); s.n.loop = true; s.o.connect(g).connect(out); s.n.start(t, R()); s.n.stop(t + len + .1); } });
export const thud = on((v = .6) => { tone(95, 34, .28, v); burst(.12, 700, v * .5); });
export const swing = on(() => burst(.28, 500, .35, 'bandpass', 0, 2400));
export const crash = on((big = 1) => { tone(120, 26, .7 * big, 1); burst(.5 * big, 5200, .95, 'lowpass', 0, 240); burst(.1, 3500, .7, 'highpass'); tone(820, 300, .12, .16, 'triangle'); for (let i = 0; i < 20; i++) { const a = .1 + R() ** 1.5 * 1.7; burst(.04 + R() * .07, 400 + R() * 2600, .32 * (1 - a / 2.2), 'bandpass', a); if (i % 3 === 0) tone(70 + R() * 120, 40, .09, .22, 'sine', a); } });
export const clang = on(() => { for (const f of [1240, 1870, 2930]) tone(f, f * .97, .35, .09, 'triangle'); burst(.08, 3000, .5, 'highpass'); thud(.5); });
export const charge = on(() => { tone(160, 1250, .75, .13, 'sine'); tone(240, 1900, .75, .07, 'triangle'); burst(.75, 900, .12, 'bandpass', 0, 5000); });
export const zap = on(() => { tone(1700, 180, .4, .22, 'sawtooth'); burst(.35, 4200, .4, 'bandpass', 0, 700); });
export const thunder = on(() => { burst(.09, 6500, .95, 'highpass'); burst(1.3, 900, .9, 'lowpass', .03, 70); tone(75, 28, .9, .55, 'sine', .02); });
export const quake = on(() => { tone(62, 24, .9, .8); burst(.95, 380, .9, 'lowpass', 0, 90); for (let i = 0; i < 9; i++) burst(.07, 500 + R() * 900, .4, 'bandpass', i * .055); });
export const inferno = on(() => { burst(1.7, 300, .95, 'lowpass', 0, 1500); burst(1.4, 900, .35, 'bandpass', .1, 300); tone(48, 40, 1.4, .4); });
export const tick = on(() => { tone(430, 250, .07, .12, 'triangle'); burst(.03, 2500, .1, 'bandpass'); });
export const bell = on(() => { for (const [f, v] of [[196, .22], [294, .1], [466, .1], [792, .05]]) tone(f, f * .995, 2.2, v); });
export const fanfare = on(() => [146.8, 174.6, 220, 293.7].forEach((f, i) => { tone(f, f, 2.8, .13, 'triangle', i * .2); tone(f / 2, f / 2, 2.8, .1, 'sine', i * .2); }));
export function mute(v) { muted = v; if (ac) out.gain.setTargetAtTime(v ? 0 : .9, ac.currentTime, .05); }
