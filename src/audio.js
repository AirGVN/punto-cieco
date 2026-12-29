/* Tutto il suono è sintetizzato: nessun file audio. */
(function () {
'use strict';
let ac, master, music, on = true, mode = 'day', next = 0, step = 0, timer, noise;
try { on = localStorage.getItem('pc-audio') !== '0'; } catch (e) {}
function init() {
  if (ac || !on) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); master = ac.createGain(); master.gain.value = .55; master.connect(ac.destination); music = ac.createGain(); music.gain.value = .32; music.connect(master);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  next = ac.currentTime + .1; timer = setInterval(sched, 60);
}
function tone(f, t, dur, type, vol, out, slide) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g); g.connect(out || master); o.start(t); o.stop(t + dur + .02); }
function hiss(t, dur, freq, vol, out) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f); f.connect(g); g.connect(out || master); s.start(t, Math.random() * .5); s.stop(t + dur); }
const mid = n => 440 * Math.pow(2, (n - 69) / 12);
// giro di contrabbasso in re minore, passo felpato
const BASS = [38, 0, 41, 0, 43, 44, 45, 0, 38, 0, 36, 0, 34, 0, 33, 0, 38, 0, 41, 0, 45, 0, 48, 47, 46, 0, 43, 0, 45, 0, 33, 0], LEAD = { 6: 69, 7: 68, 14: 65, 22: 72, 23: 70, 30: 64, 31: 65 };
function sched() { if (!ac || ac.state !== 'running') { if (ac) next = Math.max(next, ac.currentTime + .05); return; }
  const len = mode === 'night' ? .21 : .19; while (next < ac.currentTime + .18) { const i = step % 32, sw = i % 2 ? .035 : 0, t = next + sw, b = BASS[i], bar = (step / 32 | 0) % 4;
    if (mode !== 'off') { if (b) { tone(mid(b), t, .34, 'triangle', .5, music); tone(mid(b) * 2, t, .12, 'sine', .14, music); }
      if (i % 4 === 2) hiss(t, .05, 7000, .12, music); if (i % 8 === 4) hiss(t, .09, 1800, mode === 'night' ? .1 : .16, music);
      if (bar % 2 && LEAD[i] && mode === 'night') tone(mid(LEAD[i]), t, .5, 'sine', .13, music); if (bar === 3 && LEAD[i] && mode === 'day') tone(mid(LEAD[i] + 12), t, .25, 'triangle', .09, music); }
    next += len; step++; } }
const S = {
  place: t => { hiss(t, .05, 1500, .5); tone(170, t, .09, 'square', .12); }, turn: t => hiss(t, .018, 4200, .22), remove: t => tone(300, t, .12, 'triangle', .2, 0, 120), click: t => tone(620, t, .04, 'square', .05),
  no: t => { tone(150, t, .12, 'square', .1); }, dusk: t => { [62, 57, 53, 50].forEach((n, i) => tone(mid(n), t + i * .13, .9, 'triangle', .18)); }, step: t => hiss(t, .03, 700, .06),
  loot: t => [74, 78, 81, 86].forEach((n, i) => tone(mid(n), t + i * .07, .35, 'triangle', .2)), contact: t => { tone(1900, t, .07, 'square', .08); tone(1900, t + .11, .07, 'square', .08); },
  alarm: t => { for (let i = 0; i < 6; i++) tone(i % 2 ? 660 : 880, t + i * .16, .15, 'sawtooth', .13); }, win: t => [62, 65, 69, 74, 77].forEach((n, i) => tone(mid(n), t + i * .1, .6, 'triangle', .2)), lose: t => [62, 61, 60, 57].forEach((n, i) => tone(mid(n), t + i * .19, .5, 'triangle', .2)),
  meow: t => { const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(760, t + .16); o.frequency.linearRampToValueAtTime(430, t + .55); f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(2100, t + .2); f.frequency.linearRampToValueAtTime(800, t + .55); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.4, t + .08); g.gain.linearRampToValueAtTime(0, t + .58); o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + .6); },
  purr: t => { for (let i = 0; i < 34; i++) hiss(t + i * .042, .035, 190 + (i / 12 | 0) % 2 * 60, .5); }
};
let lastWarn = 0;
window.PCA = {
  init, play(n) { if (!on) return; init(); if (ac && ac.state === 'suspended') ac.resume(); if (ac && S[n]) S[n](ac.currentTime + .005); },
  warn(level) { if (!on || !ac) return; const t = ac.currentTime; if (t - lastWarn > .26 - level * .0016) { lastWarn = t; tone(500 + level * 9, t, .05, 'square', .06); } },
  mode(m) { mode = m; }, get on() { return on; }, toggle() { on = !on; try { localStorage.setItem('pc-audio', on ? '1' : '0'); } catch (e) {} if (on) { init(); if (ac) ac.resume(); } else if (ac) ac.suspend(); return on; }
};
document.addEventListener('visibilitychange', () => { if (ac && on) document.hidden ? ac.suspend() : ac.resume(); });
})();
