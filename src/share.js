/* Codici da condividere: una pianta (M2-…) o una sfida, cioè un impianto da bucare.
   Arrivano da link di sconosciuti: tutto è controllato con espressioni chiuse e limiti stretti prima dell'uso. */
import * as PC from './engine.js';
import * as R from './rules.js';
import { levels } from './content.js';

const PAIR = {
    '#': 'W',
    '.': 'a',
    ',': 'b',
    ':': 'c',
    _: 'd',
    '+': 'D',
    $: 'L',
    ' ': 'x',
    G: 'G',
    S: 'S',
    R: 'R',
    T: 'T',
    C: 'C',
    K: 'K',
    O: 'O',
    B: 'B',
    P: 'P',
    E: 'E'
  },
  BACK = Object.fromEntries(Object.entries(PAIR).map(([a, b]) => [b, a]));

export function encodeMap({ map, cat }) {
  const flat = [...map.join('')].map(c => PAIR[c]).join('');
  return `M2-${map[0].length}-${flat.replace(/(.)\1+/g, (s, c) => c + s.length)}-${(cat || []).map(c => c.toString(36).padStart(2, '0')).join('')}`;
}
export function decodeMap(code) {
  const m = /^M2-(\d{1,2})-([A-Za-z0-9]{8,900})-([0-9a-z]{0,24})$/.exec(String(code).trim());
  if (!m) throw new Error('codice della pianta non valido');
  const W = +m[1];
  let flat = '';
  for (const [, c, n] of m[2].matchAll(/([A-Za-z])(\d{0,3})/g)) {
    if (!(c in BACK)) throw new Error('casella sconosciuta');
    flat += BACK[c].repeat(n ? +n : 1);
    if (flat.length > 700) throw new Error('pianta troppo grande');
  }
  const H = flat.length / W;
  if (W < 8 || W > 30 || !Number.isInteger(H) || H < 6 || H > 20) throw new Error('misure non valide');
  const map = Array.from({ length: H }, (_, y) => flat.slice(y * W, y * W + W)),
    cat = (m[3].match(/../g) || []).map(c => parseInt(c, 36)).filter(c => c < flat.length && PC.isFloor(flat[c]));
  const g = PC.parse(map);
  if (!g.entries.length || g.entries.length > 8 || !g.loots.length || g.loots.length > 4) throw new Error('mancano ingressi o bottino');
  return { map, cat };
}

/* sfida = provenienza ~ impianto. b-<incarico>, g-<giorno>, oppure una pianta del cantiere */
export function encodeDare(L, devs) {
  const src = L.kind === 'blue' ? 'b-' + L.id : L.kind === 'day' ? 'g-' + L.day.replace(/-/g, '') : L.kind === 'own' ? encodeMap(L) : null;
  return src && `${src}~${R.enc(devs)}`;
}
export function decodeDare(text) {
  const p = String(text).split('~');
  if (p.length !== 2) throw new Error('sfida non valida');
  const devs = R.dec(p[1]);
  let src;
  if (/^b-[a-z]{3,12}$/.test(p[0])) {
    const l = levels.find(x => x.id === p[0].slice(2));
    if (!l) throw new Error('incarico sconosciuto');
    src = { map: l.map, cat: l.cat, theme: l.id };
  } else if (/^g-\d{8}$/.test(p[0])) {
    const day = p[0].slice(2).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3');
    if (!R.validDay(day) || day < R.START || day > R.dayOf(new Date())) throw new Error('giorno non valido');
    src = { day };
  } else src = { ...decodeMap(p[0]), theme: 'x' };
  return { ...src, devs };
}
export function checkDevs(m, devs) {
  const seen = new Set();
  for (const d of devs) {
    if (!PC.mountable(m, d.k, d.c) || seen.has(d.c) || (d.k === 'beam' && d.a % 90)) throw new Error('impianto non valido');
    seen.add(d.c);
  }
}
