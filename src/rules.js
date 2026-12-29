/* Punto cieco — regole delle gare: codici, edifici comuni a tutti, punteggi e verifica.
   Lo stesso file gira nel browser, nella GitHub Action e nel server: chi verifica rifà i conti da zero
   e non si fida di nessun numero dichiarato dal giocatore. */
import * as PC from './engine.js';

export const KS = ['fix', 'wide', 'ptz', 'pir', 'contact', 'beam', 'mat'],
  START = '2026-12-29',
  MAX_STAGES = 40, // oltre, il turno continua ma in classifica contano i primi quaranta edifici
  // solo lettere latine: niente nomi che sembrano uguali a quelli di un altro
  NAME = /^[\p{Script=Latin}\d _.-]{2,16}$/u;
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return h >>> 0;
}
/* il giorno di gara cambia a mezzanotte, ora di Roma, per tutto il mondo */
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
function dayOf(date) {
  const p = {};
  for (const q of fmt.formatToParts(date || new Date())) p[q.type] = q.value;
  return `${p.year}-${p.month}-${p.day}`;
}
const utc = day => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
function shiftDay(day, n) {
  return new Date(utc(day) + n * 864e5).toISOString().slice(0, 10);
}
function validDay(day) {
  return /^\d{4}-\d\d-\d\d$/.test(day) && !isNaN(utc(day)) && new Date(utc(day)).toISOString().slice(0, 10) === day;
}
function weekOf(day) {
  const d = new Date(utc(day));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = d.getUTCFullYear(),
    n = Math.ceil(((d - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return y + 'W' + String(n).padStart(2, '0');
}
const dayNumber = day => Math.round((utc(day) - utc(START)) / 864e5) + 1;
const ceil10 = x => Math.ceil(x / 10 - 1e-9) * 10;

/* un edificio giocabile a partire da un codice; generatore, così il browser può mostrare l'avanzamento */
function* build(code, o) {
  for (let k = 0; k < 60; k++) {
    const seed = hash(code + '#' + k),
      g = PC.generate(seed, { entries: o.entries, cat: o.cat, cut: !!o.cut }),
      m = PC.parse(g.map),
      stock = { ...g.stock };
    if (o.cut) {
      stock.fix += 2;
      stock.contact += 1;
    }
    for (let grow = 0; grow < 3; grow++) {
      const allow = KS.filter(q => stock[q]);
      let best = null;
      for (let q = 1; q <= 2; q++) {
        const run = PC.designer(m, { allow, stock, cat: g.cat, cut: g.cut, iters: o.cut ? 1800 : 3000, seed: q });
        let s;
        while (!(s = run.next()).done) yield { k, it: s.value.it };
        if (s.value && (!best || s.value.cost < best.cost)) best = s.value;
      }
      if (best) {
        if (best.cost >= o.min && best.cost <= o.max) {
          // l'edificio è accettato: ora il progettista rifinisce, così il suo prezzo è difficile da battere
          for (let q = 3; q <= 5; q++) {
            const run = PC.designer(m, {
              allow,
              stock,
              cat: g.cat,
              cut: g.cut,
              iters: o.cut ? 1500 : 4200,
              seed: q,
              start: q < 5 ? best.devs : undefined
            });
            let s;
            while (!(s = run.next()).done) yield { k, it: s.value.it };
            if (s.value && s.value.cost < best.cost) best = s.value;
          }
          return { map: g.map, cat: g.cat, cut: g.cut, stock: { ...stock, ptz: seed % 3 }, par: best.cost, code };
        }
        break;
      }
      stock.fix += 2;
      stock.contact += 1;
    }
  }
  throw new Error('nessun edificio per ' + code);
}
const finish = g => {
  let s;
  while (!(s = g.next()).done);
  return s.value;
};

function* daily(day) {
  const wd = new Date(utc(day)).getUTCDay(),
    hard = wd === 0 || wd === 6,
    l = yield* build('PC-' + day.replace(/-/g, ''), { cat: 0.6, cut: wd === 0, min: hard ? 300 : 240, max: 800 });
  l.budget = ceil10(l.par * 1.35 + 40);
  l.day = day;
  return l;
}
/* turno infinito: stessa sequenza per tutti nella stessa settimana, difficoltà crescente */
function* stage(week, n) {
  const l = yield* build(`PE-${week}-${n}`, {
    entries: n < 5 ? 2 : n < 12 ? undefined : 3,
    cat: n < 3 ? 0 : 0.7,
    cut: n >= 8 && n % 4 === 0,
    min: n < 4 ? 150 : Math.min(400, 220 + 8 * n),
    max: n < 4 ? 340 : 760
  });
  l.budget = ceil10(l.par * Math.max(1.15, 1.62 - 0.05 * n) + Math.max(0, 45 - 5 * n));
  l.stage = n;
  return l;
}
/* valore dell'edificio, che cresce col turno, più la quota di budget risparmiata (da 0 a 100) */
const worth = n => 100 + 5 * n,
  points = (l, cost) => worth(l.stage) + Math.floor((100 * (l.budget - cost)) / l.budget);

/* codifica compatta: tipo, casella (base 36, due cifre), direzione a passi di 15° */
const enc = devs => devs.map(d => KS.indexOf(d.k) + d.c.toString(36).padStart(2, '0') + (Math.round(d.a / 15) % 24).toString(36)).join('');
function dec(s) {
  if (!/^([0-6][0-9a-z]{2}[0-9a-n]){1,24}$/.test(s)) throw new Error('impianto illeggibile');
  return s.match(/.{4}/g).map(q => ({ k: KS[+q[0]], c: parseInt(q.slice(1, 3), 36), a: parseInt(q[3], 36) * 15 }));
}
const encDaily = (day, devs) => 'D1.' + day.replace(/-/g, '') + '.' + enc(devs),
  encEndless = (week, runs) => 'E1.' + week + '.' + runs.map(r => (typeof r === 'string' ? r : enc(r))).join('-');

/* controlla un impianto su un edificio: ogni regola del gioco, poi la notte vera */
function check(l, devs) {
  const m = PC.parse(l.map),
    loop = PC.catLoop(m, l.cat),
    used = {},
    cells = new Set();
  for (const d of devs) {
    if (d.k === 'beam' ? d.a % 90 : !PC.turns(d.k) && d.a) throw new Error('orientamento non valido');
    if (!PC.mountable(m, d.k, d.c)) throw new Error('un dispositivo è montato dove non si può');
    if (cells.has(d.c)) throw new Error('due dispositivi nella stessa casella');
    cells.add(d.c);
    if ((used[d.k] = (used[d.k] || 0) + 1) > (l.stock[d.k] || 0)) throw new Error('più dispositivi di quelli nel furgone');
    if (PC.falseAlarm(m, d, loop)) throw new Error('falso allarme: il gatto passa davanti a un sensore');
  }
  const cost = PC.costOf(devs);
  if (cost > l.budget) throw new Error('budget superato');
  const r = PC.burgle(m, devs, l.cut);
  if (!r || r.e < 100) throw new Error('la ladra riesce a uscire');
  return { cost, e: Math.floor(r.e) };
}
/* verifica completa di una candidatura. now = istante di ricezione, deciso da chi riceve */
function verify(payload, now) {
  if (typeof payload !== 'string' || payload.length > 7000) throw new Error('candidatura non valida');
  const p = payload.trim().split('.'),
    today = dayOf(now);
  if (p[0] === 'D1' && p.length === 3 && /^\d{8}$/.test(p[1])) {
    const day = p[1].replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3');
    if (!validDay(day) || day !== today) throw new Error('l’edificio del giorno ' + day + ' non è in gara adesso');
    const r = check(finish(daily(day)), dec(p[2]));
    return { board: 'daily', id: day, cost: r.cost, e: r.e, proof: p[2] };
  }
  if (p[0] === 'E1' && p.length === 3 && /^\d{4}W\d\d$/.test(p[1])) {
    const week = weekOf(today);
    if (p[1] !== week) throw new Error('la settimana ' + p[1] + ' non è in gara adesso');
    const runs = p[2].split('-');
    if (runs.length > MAX_STAGES) throw new Error('turno troppo lungo');
    let pts = 0;
    runs.forEach((q, i) => {
      try {
        const l = finish(stage(week, i + 1)),
          r = check(l, dec(q));
        pts += points(l, r.cost);
      } catch (e) {
        throw new Error(`edificio ${i + 1}: ${e.message}`);
      }
    });
    return { board: 'endless', id: week, points: pts, stages: runs.length, proof: p[2] };
  }
  throw new Error('formato sconosciuto');
}
/* ordine di classifica; a parità vince chi è arrivato prima, quindi copiare non fa mai superare l'originale */
const better = (a, b) =>
  a.board === 'daily' || a.cost !== undefined ? a.cost - b.cost || b.e - a.e : b.points - a.points || b.stages - a.stages;
/* una riga a testa: l'identità è la chiave quando c'è (server), altrimenti il nome (utente GitHub) */
function insert(list, row) {
  const same = r => (row.id ? r.id === row.id : r.name === row.name),
    old = list.find(same);
  if (old && better(row, old) >= 0) return { list, kept: false, rank: list.indexOf(old) + 1 };
  const out = list
    .filter(r => !same(r))
    .concat(row)
    .sort((a, b) => better(a, b) || (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
    .slice(0, 200);
  return { list: out, kept: out.includes(row), rank: out.indexOf(row) + 1 };
}
export {
  hash,
  dayOf,
  shiftDay,
  validDay,
  weekOf,
  dayNumber,
  daily,
  stage,
  finish,
  worth,
  points,
  enc,
  dec,
  encDaily,
  encEndless,
  check,
  verify,
  insert,
  better,
  ceil10
};
