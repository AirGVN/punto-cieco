/* Tutto il suono è sintetizzato: nessun file audio. */
let ac,
  master,
  music,
  vm = 0.6,
  vs = 0.8,
  mode = 'day',
  next = 0,
  step = 0,
  timer,
  noise;
function init() {
  if (ac) return;
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) return;
  ac = new A();
  master = ac.createGain();
  master.gain.value = vs * 0.7;
  master.connect(ac.destination);
  music = ac.createGain();
  music.gain.value = vm * 0.3;
  music.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  next = ac.currentTime + 0.1;
  timer = setInterval(sched, 60);
}
function tone(f, t, dur, type, vol, out, slide) {
  const o = ac.createOscillator(),
    g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g);
  g.connect(out || master);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function hiss(t, dur, freq, vol, out) {
  const s = ac.createBufferSource(),
    f = ac.createBiquadFilter(),
    g = ac.createGain();
  s.buffer = noise;
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 1.2;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f);
  f.connect(g);
  g.connect(out || master);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur);
}
const mid = n => 440 * Math.pow(2, (n - 69) / 12);
// giro di contrabbasso in re minore, passo felpato
const BASS = [38, 0, 41, 0, 43, 44, 45, 0, 38, 0, 36, 0, 34, 0, 33, 0, 38, 0, 41, 0, 45, 0, 48, 47, 46, 0, 43, 0, 45, 0, 33, 0],
  LEAD = { 6: 69, 7: 68, 14: 65, 22: 72, 23: 70, 30: 64, 31: 65 };
function sched() {
  if (!ac || ac.state !== 'running') {
    if (ac) next = Math.max(next, ac.currentTime + 0.05);
    return;
  }
  const len = mode === 'night' ? 0.21 : 0.19;
  while (next < ac.currentTime + 0.18) {
    const i = step % 32,
      sw = i % 2 ? 0.035 : 0,
      t = next + sw,
      b = BASS[i],
      bar = ((step / 32) | 0) % 4;
    if (mode !== 'off') {
      if (b) {
        tone(mid(b), t, 0.34, 'triangle', 0.5, music);
        tone(mid(b) * 2, t, 0.12, 'sine', 0.14, music);
      }
      if (i % 4 === 2) hiss(t, 0.05, 7000, 0.12, music);
      if (i % 8 === 4) hiss(t, 0.09, 1800, mode === 'night' ? 0.1 : 0.16, music);
      if (bar % 2 && LEAD[i] && mode === 'night') tone(mid(LEAD[i]), t, 0.5, 'sine', 0.13, music);
      if (bar === 3 && LEAD[i] && mode === 'day') tone(mid(LEAD[i] + 12), t, 0.25, 'triangle', 0.09, music);
    }
    next += len;
    step++;
  }
}
const S = {
  place: t => {
    hiss(t, 0.05, 1500, 0.5);
    tone(170, t, 0.09, 'square', 0.12);
  },
  turn: t => hiss(t, 0.018, 4200, 0.22),
  remove: t => tone(300, t, 0.12, 'triangle', 0.2, 0, 120),
  click: t => tone(620, t, 0.04, 'square', 0.05),
  no: t => {
    tone(150, t, 0.12, 'square', 0.1);
  },
  dusk: t => {
    [62, 57, 53, 50].forEach((n, i) => tone(mid(n), t + i * 0.13, 0.9, 'triangle', 0.18));
  },
  step: t => hiss(t, 0.03, 700, 0.06),
  loot: t => [74, 78, 81, 86].forEach((n, i) => tone(mid(n), t + i * 0.07, 0.35, 'triangle', 0.2)),
  contact: t => {
    tone(1900, t, 0.07, 'square', 0.08);
    tone(1900, t + 0.11, 0.07, 'square', 0.08);
  },
  alarm: t => {
    for (let i = 0; i < 6; i++) tone(i % 2 ? 660 : 880, t + i * 0.16, 0.15, 'sawtooth', 0.13);
  },
  win: t => [62, 65, 69, 74, 77].forEach((n, i) => tone(mid(n), t + i * 0.1, 0.6, 'triangle', 0.2)),
  lose: t => [62, 61, 60, 57].forEach((n, i) => tone(mid(n), t + i * 0.19, 0.5, 'triangle', 0.2)),
  meow: t => {
    const o = ac.createOscillator(),
      f = ac.createBiquadFilter(),
      g = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(520, t);
    o.frequency.linearRampToValueAtTime(760, t + 0.16);
    o.frequency.linearRampToValueAtTime(430, t + 0.55);
    f.type = 'bandpass';
    f.Q.value = 4;
    f.frequency.setValueAtTime(900, t);
    f.frequency.linearRampToValueAtTime(2100, t + 0.2);
    f.frequency.linearRampToValueAtTime(800, t + 0.55);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.4, t + 0.08);
    g.gain.linearRampToValueAtTime(0, t + 0.58);
    o.connect(f);
    f.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + 0.6);
  },
  purr: t => {
    for (let i = 0; i < 34; i++) hiss(t + i * 0.042, 0.035, 190 + (((i / 12) | 0) % 2) * 60, 0.5);
  }
};
let lastWarn = 0;
/* i browser concedono l'audio solo dopo un gesto: init() va chiamato da un evento di chi gioca */
export function volumes(m, e) {
  vm = m;
  vs = e;
  if (ac) {
    music.gain.value = m * 0.3;
    master.gain.value = e * 0.7;
  }
}
export function play(n) {
  if (!vs && !vm) return;
  init();
  if (ac && ac.state === 'suspended') ac.resume();
  if (ac && vs && S[n]) S[n](ac.currentTime + 0.005);
}
export function warn(level) {
  if (!vs || !ac) return;
  const t = ac.currentTime;
  if (t - lastWarn > 0.26 - level * 0.0016) {
    lastWarn = t;
    tone(500 + level * 9, t, 0.05, 'square', 0.06);
  }
}
export function setMode(m) {
  mode = m;
}
export { init };
document.addEventListener('visibilitychange', () => {
  if (ac) document.hidden ? ac.suspend() : ac.resume();
});
