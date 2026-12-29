/* Progressi e impostazioni: solo nel browser di chi gioca, niente cookie, niente rete. */
const KEY = 'punto-cieco',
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
  if (got) for (const k in base) if (k in got && (base[k] === null || typeof got[k] === typeof base[k])) base[k] = got[k];
  return base;
}
export const save = merge(blank(), read(KEY));
export const settings = merge(defaults(), read(KEY + ':opzioni'));
if (!read(KEY)) {
  const old = read('pc-save-2') || read('pc-save');
  if (old) Object.assign(save, { blue: old.b || {}, red: old.r || {}, cats: +old.cats || 0 });
}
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
