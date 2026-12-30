/* Progressi e impostazioni: solo nel browser di chi gioca, niente cookie, niente rete. */
const beta = !!(window.PC_CONFIG && window.PC_CONFIG.beta),
  KEY = beta ? 'punto-cieco-beta' : 'punto-cieco', // stesso indirizzo, salvataggi separati
  blank = () => ({
    v: 3,
    blue: {},
    red: {},
    days: {},
    plans: {},
    lessons: {},
    badges: {},
    best: {},
    run: null,
    draft: null,
    cats: 0,
    nights: 0,
    caught: 0
  });
const defaults = () => ({
  music: 0.6,
  sfx: 0.8,
  calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
  light: false,
  vibe: true,
  feed: true
});

function read(k) {
  try {
    const o = JSON.parse(localStorage.getItem(k) || 'null');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
  } catch (e) {
    return null;
  }
}
/* un salvataggio rovinato o di una versione vecchia non deve mai bloccare il gioco: si tengono solo i campi del tipo giusto */
function merge(base, got) {
  if (got)
    for (const k in base)
      if (k in got && (base[k] === null || (typeof got[k] === typeof base[k] && Number.isNaN(got[k]) === false))) base[k] = got[k];
  return base;
}
const num = v => (Number.isFinite(+v) ? +v : 0),
  plain = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {}),
  book = (o, keys) =>
    Object.fromEntries(Object.entries(plain(o)).map(([k, v]) => [k, Object.fromEntries(keys.map(q => [q, num(plain(v)[q])]))]));
/* altre pagine dello stesso indirizzo possono scrivere qui: si accettano solo numeri e codici della forma giusta */
function tidy(s) {
  s.blue = book(s.blue, ['pips', 'cost', 'e']);
  s.red = book(s.red, ['pips', 'e']);
  s.days = book(s.days, ['pips', 'cost', 'e']);
  s.best = book(s.best, ['points', 'stages']);
  for (const o of ['lessons', 'badges']) s[o] = Object.fromEntries(Object.entries(plain(s[o])).map(([k, v]) => [k, num(v)]));
  for (const k of ['cats', 'nights', 'caught']) s[k] = num(s[k]);
  const ok = d => Array.isArray(d) && typeof d[0] === 'string' && Number.isInteger(d[1]) && Number.isInteger(d[2]);
  s.plans = Object.fromEntries(Object.entries(plain(s.plans)).filter(([, v]) => Array.isArray(v) && v.every(ok)));
  if (typeof s.draft !== 'string') s.draft = null;
  const r = s.run;
  if (r && /^[0-9A-Za-z]{2,12}$/.test(r.seed) && Array.isArray(r.runs) && r.runs.every(x => typeof x === 'string'))
    s.run = {
      week: r.week ? String(r.week).slice(0, 8) : null,
      ranked: !!r.ranked,
      seed: r.seed,
      n: Math.max(1, num(r.n) | 0),
      lives: num(r.lives) | 0,
      points: num(r.points) | 0,
      scored: num(r.scored) | 0,
      runs: r.runs,
      over: !!r.over
    };
  else s.run = null;
  return s;
}
export const save = merge(blank(), read(KEY));
export const settings = merge(defaults(), read(KEY + ':opzioni'));
if (!beta && !read(KEY)) {
  const old = read('pc-save-2') || read('pc-save');
  if (old) Object.assign(save, { blue: old.b || {}, red: old.r || {}, cats: +old.cats || 0 });
}
tidy(save);
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {
    /* memoria piena o negata: si gioca lo stesso, senza salvare */
  }
};
export function persist() {
  const k = Object.keys(save.plans);
  if (k.length > 80) k.slice(0, k.length - 80).forEach(q => delete save.plans[q]);
  write(KEY, save);
}
export const persistSettings = () => write(KEY + ':opzioni', settings);
export function wipe() {
  Object.assign(save, blank());
  write(KEY, save);
}
