/* Il tavolo di gioco: plastico, vista, ciclo dei fotogrammi, puntatore. Le scene (progetto, notte, infiltrazione,
   cantiere) dicono che cosa disegnare e come reagire; qui sta tutto quello che hanno in comune. */
import * as PC from './engine.js';
import { Board } from './render2d.js';
import { Board3D, supported } from './render3d.js';
import { settings } from './store.js';
import { $, calm, esc, icon, say, sfx } from './ui.js';

const flat = new URLSearchParams(location.search).has('2d');
export function makeBoard(cv, opt) {
  if (supported && !flat)
    try {
      return new Board3D(cv, { dpr: settings.light ? 1 : 2, ...opt });
    } catch (e) {
      console.warn('WebGL2 non disponibile: uso la pianta piatta.', e.message);
    }
  return new Board(cv);
}
export const board = makeBoard($('cv'));
export const state = { scene: null, open: false };
export const small = matchMedia('(max-width:900px) and (max-aspect-ratio:21/20)');

let raf = 0,
  last = 0,
  rise = 0;
export function setScene(scene) {
  if (state.scene && state.scene.leave) state.scene.leave();
  state.scene = scene;
  room(false);
  $('cv').style.cursor = '';
  if (scene.enter) scene.enter();
  fit();
}
export function openTable() {
  $('app').hidden = true;
  $('game').hidden = false;
  document.body.classList.add('playing');
  state.open = true;
  cancelAnimationFrame(raf);
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
export function closeTable() {
  if (state.scene && state.scene.leave) state.scene.leave();
  state.scene = null;
  state.open = false;
  job++;
  $('load').hidden = true;
  $('game').hidden = true;
  $('app').hidden = false;
  document.body.classList.remove('playing');
  cancelAnimationFrame(raf);
  meter(null);
  say('');
}
export function mount(L) {
  board.setMap(L.m, L.theme);
  board.key = '';
  board.home();
  rise = calm() ? 0 : performance.now();
}
export const title = (t, s) => ($('ttl').innerHTML = `<span>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</span>`);
export function meter(v) {
  $('meter').hidden = v === null;
  if (v === null) return;
  $('mb').style.width = Math.min(100, v) + '%';
  $('mv').textContent = Math.floor(v) + '%';
}
export function dark(on) {
  $('game').classList.toggle('night', on);
}

/* gli edifici di gara nascono sul posto dal loro codice: a piccoli blocchi, così la pagina resta viva */
let job = 0;
const ready = new Map(); // edifici già pronti, per codice
export function compute(code, make, done, fail) {
  const me = ++job;
  if (ready.has(code)) return done(ready.get(code));
  const gen = make(),
    t0 = performance.now();
  $('load').hidden = false;
  $('lb0').style.width = '4%';
  const step = () => {
    if (me !== job) return;
    const t = performance.now();
    let q;
    try {
      do q = gen.next();
      while (!q.done && performance.now() - t < 24);
    } catch (e) {
      $('load').hidden = true;
      return fail && fail(e);
    }
    if (!q.done) {
      $('lb0').style.width = 100 * (1 - Math.exp((t0 - performance.now()) / 1800)) + '%';
      return setTimeout(step, 0);
    }
    $('load').hidden = true;
    ready.set(code, q.value);
    done(q.value);
  };
  setTimeout(step, 30);
}
/* mentre si gioca, il prossimo edificio si prepara da solo a piccoli sorsi */
let ahead = null;
export function prepare(code, make) {
  if (ready.has(code) || ahead === code) return;
  ahead = code;
  const gen = make(),
    sip = () => {
      if (ahead !== code || ready.has(code)) return;
      const t = performance.now();
      let q;
      do q = gen.next();
      while (!q.done && performance.now() - t < 5);
      if (q.done) ready.set(code, q.value);
      else setTimeout(sip, document.hidden ? 200 : 16);
    };
  setTimeout(sip, 1500);
}

/* ---------- spazio libero attorno ai pannelli ---------- */
/* in verticale lo spazio è poco: il monitor ha un posto suo in alto e la scheda si riduce al titolo */
/* walk: si cammina col dito, la scheda lascia il posto al pollice */
export function room(monitor, mini = false, walk = false) {
  const c = $('game').classList;
  c.toggle('mon', !!(monitor && board.gl && settings.feed));
  c.toggle('mini', mini);
  c.toggle('walk', walk);
  fit();
}
export function fit() {
  if (!state.open || !board.m) return;
  const s = $('stage'),
    w = s.clientWidth,
    h = s.clientHeight,
    th = $('tray').childElementCount ? $('tray').offsetHeight : 0,
    side = $('side'),
    vis = !side.hidden && side.childElementCount;
  $('game').style.setProperty('--th', th + 'px');
  $('game').style.setProperty('--sh', (vis ? side.offsetHeight : 0) + 'px');
  if (!w || !h) return;
  const p = small.matches
      ? [
          $('game').classList.contains('mon') ? 170 : 128,
          14,
          th + 24 + ($('game').classList.contains('walk') ? 90 : vis ? side.offsetHeight + 8 : 0),
          14
        ]
      : [78, vis ? side.offsetWidth + 56 : 40, th + 44, board.gl ? 92 : 40],
    k = [w, h, p].join();
  if (k === board.fk && board.key === board.m) return;
  board.fk = k;
  board.key = board.m;
  board.resize(w, h, p);
}
const ro = new ResizeObserver(fit);
for (const i of ['stage', 'side', 'tray']) ro.observe($(i));
document.fonts.ready.then(() => (board.fk = ''));

/* ---------- monitor: quello che vede l'obiettivo ---------- */
let feedOn = -1;
export function feedRect(i, label) {
  const f = $('feed');
  if (i < 0 || !board.gl || !settings.feed) {
    if (feedOn >= 0) f.hidden = true;
    feedOn = -1;
    return null;
  }
  if (feedOn !== i || f.dataset.label !== label) {
    f.hidden = false;
    f.dataset.label = label;
    $('fl').textContent = label;
  }
  feedOn = i;
  const s = $('stage').getBoundingClientRect(),
    r = $('fs').getBoundingClientRect();
  return { i, x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height };
}
export function feedFrame(st, target) {
  // cornice sul volto e ora di registrazione, sopra l'immagine
  const c = $('fc');
  if (!st.feed) return;
  const { w, h } = st.feed,
    d = Math.min(2, devicePixelRatio || 1);
  if (c.width !== Math.round(w * d)) {
    c.width = Math.round(w * d);
    c.height = Math.round(h * d);
  }
  const g = c.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w, h);
  if (!target) return;
  const a = board.feedPoint(target.x, 1.12, target.y, w, h),
    b = board.feedPoint(target.x, 0.55, target.y, w, h);
  if (!a || !b) return;
  const s = Math.max(9, Math.abs(b[1] - a[1]) * 0.62),
    x = (a[0] + b[0]) / 2,
    y = (a[1] + b[1]) / 2;
  if (x < 0 || x > w || y < 0 || y > h) return;
  g.strokeStyle = '#ffce1f';
  g.lineWidth = 2;
  for (const [i, j] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ]) {
    g.beginPath();
    g.moveTo(x + i * s, y + j * s * 0.45);
    g.lineTo(x + i * s, y + j * s);
    g.lineTo(x + i * s * 0.45, y + j * s);
    g.stroke();
  }
}
/* fermo immagine: copia il riquadro appena disegnato, prima che il fotogramma vada a schermo */
export function snapshot(st) {
  if (!st.feed || !board.gl) return null;
  const { x, y, w, h } = st.feed,
    k = board.dpr,
    c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const g = c.getContext('2d');
  g.drawImage(board.glc, x * k, y * k, w * k, h * k, 0, 0, c.width, c.height);
  g.drawImage($('fc'), 0, 0, c.width, c.height);
  return c;
}

/* ---------- fotogramma ---------- */
function frame(ts) {
  if (!state.open) return;
  raf = requestAnimationFrame(frame);
  const dt = $('dlg').open ? 0 : Math.min(0.05, (ts - last) / 1000); // con una finestra aperta il tempo si ferma
  last = ts;
  if (!state.scene || !board.m || !board.w || !board.layers) return;
  board.rise = rise ? Math.min(1, (ts - rise) / 1300) : 1;
  const st = state.scene.frame(dt, ts / 1000);
  if (!st) return;
  st.still = calm();
  board.draw(st);
  if (st.after) st.after(st);
  const m = board.moved;
  if (m !== frame.m) {
    frame.m = m;
    $('vfit').disabled = !m;
  }
}

/* ---------- comandi della vista ---------- */
const QUARTER = Math.PI / 2;
export const view = {
  turn: s => {
    board.orbit(0, 0);
    if (board.goal) board.goal.yaw = Math.round(board.goal.yaw / (QUARTER / 2) + s) * (QUARTER / 2);
  },
  zoom: k => board.zoomAt(k),
  home: () => board.home(),
  top: () =>
    board.goal && (board.goal.pitch > 1.4 ? board.home({ yaw: board.goal.yaw, zoom: board.goal.zoom }) : (board.goal.pitch = 1.553))
};
$('view').innerHTML = [
  ['vin', 'plus', 'Avvicina'],
  ['vout', 'minus', 'Allontana'],
  ['vl', 'left', 'Ruota a sinistra'],
  ['vr', 'right', 'Ruota a destra'],
  ['vtop', 'iso', 'Dall’alto o in prospettiva'],
  ['vfit', 'fit', 'Rimetti a posto la vista']
]
  .map(([id, ic, t]) => `<button class="ic" id="${id}" aria-label="${t}" title="${t}">${icon(ic)}</button>`)
  .join('');
$('vin').onclick = () => view.zoom(1.35);
$('vout').onclick = () => view.zoom(1 / 1.35);
$('vl').onclick = () => view.turn(1);
$('vr').onclick = () => view.turn(-1);
$('vtop').onclick = view.top;
$('vfit').onclick = view.home;
if (!board.gl) $('view').hidden = true;

/* direzione sullo schermo → direzione sulla pianta, con la vista girata */
export function toMap(dx, dy) {
  const y = board.view.yaw,
    c = Math.cos(y),
    s = Math.sin(y);
  return [dx * c + dy * s, -dx * s + dy * c];
}
export function snapStep(dx, dy) {
  const [x, y] = toMap(dx, dy);
  return Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)];
}

/* ---------- puntatore ----------
   Un dito o il tasto sinistro: prima parola alla scena, se non le serve gira la vista.
   Tasto destro o centrale: gira. Con Maiusc: sposta. Due dita: pizzico, rotazione e spostamento insieme. */
const cv = $('cv'),
  pts = new Map();
let drag = null,
  pinch = null;
const at = e => {
  const r = cv.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
function twoFingers() {
  const [a, b] = [...pts.values()];
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  const s = state.scene;
  if (!s || !board.m) return;
  const p = at(e);
  pts.set(e.pointerId, p);
  try {
    cv.setPointerCapture(e.pointerId);
  } catch (q) {
    /* puntatore già rilasciato */
  }
  if (pts.size === 2) {
    if (drag && drag.kind === 'scene' && s.cancel) s.cancel();
    drag = null;
    pinch = twoFingers();
    return;
  }
  if (pts.size > 2) return;
  const cell = board.cell(...p),
    pos = board.pos(...p),
    camera = e.button === 1 || e.button === 2 || e.shiftKey;
  if (camera) e.preventDefault();
  const taken = !camera && s.press && s.press(cell, pos, e, p);
  drag = { kind: taken ? 'scene' : 'view', from: p, last: p, cell, moved: false, pan: e.shiftKey || e.button === 1, camera };
});
cv.addEventListener('pointermove', e => {
  const s = state.scene,
    p = at(e);
  if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
  if (!s || !board.m) return;
  if (pinch && pts.size === 2) {
    const n = twoFingers();
    let turn = n.a - pinch.a;
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    board.zoomAt(n.d / Math.max(20, pinch.d), n.x, n.y);
    board.pan(n.x - pinch.x, n.y - pinch.y);
    board.orbit(turn, 0);
    pinch = n;
    return;
  }
  if (!drag) {
    if (e.pointerType === 'mouse' && s.hover) s.hover(board.cell(...p), p);
    return;
  }
  if (!drag.moved && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) < 6) return;
  drag.moved = true;
  if (drag.kind === 'scene') s.move && s.move(board.cell(...p), board.pos(...p), p);
  else {
    const dx = p[0] - drag.last[0],
      dy = p[1] - drag.last[1];
    drag.pan ? board.pan(dx, dy) : board.orbit(-dx * 0.0055, dy * 0.0045);
    cv.style.cursor = 'grabbing';
  }
  drag.last = p;
});
function lift(e) {
  pts.delete(e.pointerId);
  if (pinch) {
    if (pts.size < 2) pinch = null;
    drag = null;
    return;
  }
  const s = state.scene,
    d = drag;
  drag = null;
  cv.style.cursor = '';
  if (!d || !s) return;
  if (d.kind === 'scene') s.release && s.release(d.moved);
  else if (!d.moved && !d.camera && e.type === 'pointerup' && s.miss) s.miss(d.cell);
}
cv.addEventListener('pointerup', lift);
cv.addEventListener('pointercancel', lift);
cv.addEventListener('pointerleave', e => {
  if (!pts.has(e.pointerId) && state.scene && state.scene.hover) state.scene.hover(-1);
});
cv.addEventListener(
  'wheel',
  e => {
    if (!state.scene || !board.gl) return;
    e.preventDefault();
    board.zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0035)), ...at(e));
  },
  { passive: false }
);
export const keyOf = e => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
addEventListener('keydown', e => {
  const s = state.scene;
  if (!state.open || !s || $('dlg').open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  const k = keyOf(e);
  if (e.target.tagName === 'BUTTON' && (k === 'Enter' || k === ' ')) return;
  if (s.key && s.key(k, e)) return e.preventDefault();
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const v = {
    '+': () => view.zoom(1.35),
    '=': () => view.zoom(1.35),
    '-': () => view.zoom(1 / 1.35),
    ',': () => view.turn(1),
    '.': () => view.turn(-1),
    0: view.home,
    t: view.top
  }[k];
  if (v) {
    v();
    e.preventDefault();
  } else if (k === 'Escape') {
    e.preventDefault(); // altrimenti lo stesso tasto chiude subito la finestra appena aperta
    $('back').click();
  }
});
addEventListener('keyup', e => state.scene && state.scene.keyup && state.scene.keyup(keyOf(e)));
addEventListener('blur', () => {
  pts.clear();
  pinch = drag = null;
  if (state.scene && state.scene.blur) state.scene.blur();
});

/* ---------- cose comuni alle scene ---------- */
/* dispositivo sotto un punto dello schermo: conta il modellino appeso al muro, non solo la casella */
export function pickDevice(devs, p, reach) {
  if (!board.gl || !p) return -1;
  let best = -1,
    d0 = Math.max(reach, board.T * 0.42);
  devs.forEach((d, i) => {
    const [x, z] = board.mount(d),
      q = board.proj(x, PC.isTrip(d.k) ? (d.k === 'contact' ? 0.7 : 0.1) : 0.62, z),
      r = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (r < d0) {
      d0 = r;
      best = i;
    }
  });
  return best;
}
/* maniglia per girare il dispositivo scelto: un punto sul pavimento, davanti a lui */
export function gripOf(m, d) {
  if (!d || !PC.turns(d.k)) return null;
  const a = (d.a * Math.PI) / 180,
    r = 1.7;
  return [(d.c % m.W) + 0.5 + Math.cos(a) * r, ((d.c / m.W) | 0) + 0.5 + Math.sin(a) * r];
}
export function onGrip(m, d, p, reach) {
  const h = gripOf(m, d);
  if (!h || !p) return false;
  const q = board.gl ? board.proj(h[0], 0.03, h[1]) : [board.ox + h[0] * board.T, board.oy + h[1] * board.T];
  return Math.hypot(q[0] - p[0], q[1] - p[1]) < reach;
}
export const lerp = (a, b, t) => a + (b - a) * t;
export function walkCat(L, t, o) {
  const n = L.loop.length;
  if (!n) return null;
  const i = Math.floor(t) % n,
    f = t % 1,
    W = L.m.W,
    a = L.loop[i],
    b = L.loop[(i + 1) % n];
  if (a % W !== b % W) o.catFace = b % W > a % W ? 1 : -1;
  return { x: lerp(a % W, b % W, f) + 0.5, y: lerp((a / W) | 0, (b / W) | 0, f) + 0.5, face: o.catFace || 1, walk: t * 1.2 };
}
export const CAT_PACE = 0.42 / PC.STEP;
export const lootBy = (m, c) => m.loots.find(l => [1, -1, m.W, -m.W].includes(l - c));
export const trailOf = (m, steps) => steps.map(q => [(q.c % m.W) + 0.5, ((q.c / m.W) | 0) + 0.5]);
export const marksOf = (m, steps) => steps.filter(q => q.e > 0).map(q => [(q.c % m.W) + 0.5, ((q.c / m.W) | 0) + 0.5, q.e]);
export function thiefAt(m, steps, tau, o) {
  const t = Math.min(steps.length - 1, Math.max(0, tau)),
    i = Math.floor(t),
    a = steps[i],
    b = steps[Math.min(steps.length - 1, i + 1)],
    f = t - i,
    ax = (a.c % m.W) + 0.5,
    bx = (b.c % m.W) + 0.5;
  if (bx !== ax) o.face = bx > ax ? 1 : -1;
  return {
    x: lerp(ax, bx, f),
    y: lerp(((a.c / m.W) | 0) + 0.5, ((b.c / m.W) | 0) + 0.5, f),
    face: o.face || 1,
    walk: t,
    still: a.c === b.c || o.stopped,
    bag: a.loot
  };
}
export function flash() {
  if (calm()) return;
  const f = $('flash');
  f.classList.remove('go');
  void f.offsetWidth;
  f.classList.add('go');
}
export function panel(html, cls = '') {
  const s = $('side');
  s.hidden = !html;
  s.className = cls;
  s.innerHTML = html;
  s.scrollTop = 0;
  const m = $('more');
  if (m) m.onclick = () => ((m.textContent = s.classList.toggle('open') ? 'Meno' : 'Dettagli'), sfx('click'));
  return s;
}
