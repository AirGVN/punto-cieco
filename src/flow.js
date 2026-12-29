/* Da un codice o da un nome a una partita aperta sul tavolo. */
import * as PC from './engine.js';
import * as R from './rules.js';
import { levels, red } from './content.js';
import { lessons } from './lessons.js';
import { save, persist } from './store.js';
import { $, dateIt, sfx, today } from './ui.js';
import { closeTable, compute, dark, meter, mount, openTable, panel, prepare, setScene, state, title } from './core.js';
import { Plan } from './plan.js';
import { Raid } from './raid.js';
import { Yard } from './yard.js';
import { checkDevs, decodeDare } from './share.js';

export const budgetFor = par => R.ceil10(par * 1.35 + 40);
export const silverFor = par => R.ceil10(par * 1.18);
/* avvisa la pagina che ospita il gioco in un iframe; nessun dato personale, solo l'esito */
export const tell = (event, data) => {
  if (parent !== self) parent.postMessage({ source: 'punto-cieco', event, ...data }, '*');
};

export function make(kind, o) {
  const L = { ...o, kind };
  L.m = PC.parse(L.map);
  L.loop = PC.catLoop(L.m, L.cat);
  if (L.par) {
    L.budget = L.budget || budgetFor(L.par);
    L.silver = silverFor(L.par);
  }
  return L;
}
function begin(L) {
  openTable();
  mount(L);
  sfx('click');
  tell('start', { mode: L.kind, id: L.id });
}
export let leaveTo = '';
const here = () => (location.hash || '#').slice(1);
export function quit() {
  const same = here() === leaveTo;
  closeTable();
  if (same) dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = leaveTo;
}
/* l'indirizzo segue la partita, così si può ricaricare o mandare a qualcuno */
const mark = h => {
  if (here() === h) return;
  try {
    history.replaceState(null, '', '#' + h);
  } catch (e) {
    /* cornice che non lo permette */
  }
};
function wait(name) {
  openTable();
  if (state.scene && state.scene.leave) state.scene.leave();
  state.scene = null;
  title(name);
  panel('');
  $('tray').innerHTML = $('cash').innerHTML = '';
  meter(null);
  dark(false);
}

export function openLevel(id) {
  const l = levels.find(x => x.id === id);
  if (!l) return;
  leaveTo = 'incarichi';
  const L = make('blue', { ...l, key: 'b:' + id, theme: id, title: l.name, sub: l.client });
  mark('incarico-' + id);
  begin(L);
  setScene(new Plan(L));
}
export function openLesson(id) {
  const l = lessons.find(x => x.id === id);
  if (!l) return;
  leaveTo = 'scuola';
  const L = make('lesson', { ...l, key: 'l:' + id, theme: 'x', title: l.name, sub: 'Scuola', lesson: l, budget: 9999 });
  mark('lezione-' + id);
  begin(L);
  setScene(new Plan(L));
}
export function openRaid(id) {
  const r = red.find(x => x.id === id),
    b = levels.find(x => x.id === id);
  if (!r) return;
  leaveTo = 'infiltrati';
  const L = make('red', { ...b, par: 0, brief: r.brief, key: 'r:' + id, theme: id, title: r.name, sub: 'Infiltrazione' });
  mark('infiltrati-' + id);
  begin(L);
  setScene(
    new Raid(
      L,
      r.devs.map(([k, c, a, o]) => ({ k, c, a, o }))
    )
  );
}
export function dayLevel(l, day) {
  const live = day === today();
  return make('day', {
    ...l,
    id: day,
    day,
    live,
    noHints: true,
    key: 'd:' + day,
    theme: 'x',
    title: 'Edificio del giorno',
    sub: 'PC-' + day.replace(/-/g, ''),
    client: dateIt(day),
    loot: 'una pietra grossa così',
    brief: live
      ? 'In classifica conta spendere poco. A parità di spesa, conta quanto sei sicuro di riconoscerla.'
      : 'Questa gara è chiusa: puoi giocare, ma non entra in classifica.'
  });
}
export function openDay(day) {
  if (!R.validDay(day) || day < R.START || day > today()) return;
  leaveTo = '';
  mark(day === today() ? 'oggi' : 'giorno-' + day);
  wait('Edificio del giorno');
  compute(
    day,
    () => R.daily(day),
    l => {
      const L = dayLevel(l, day);
      begin(L);
      setScene(new Plan(L));
    },
    quit
  );
}
const MOODS = [
  'Il cliente ha tagliato il budget. Di nuovo.',
  'Stesso furgone, meno soldi.',
  'Dicono che lei stia prendendo appunti su di te.',
  'Il gatto del quartiere ormai ti riconosce.',
  'Nessuno ti ha chiesto se eri stanco.',
  'Le planimetrie le ha portate il cognato del cliente.',
  'Il caffè è finito al terzo edificio.'
];
export const newRun = week => ({
  week,
  ranked: !!week,
  seed: week || 'X' + ((Math.random() * 36 ** 6) | 0).toString(36),
  n: 1,
  lives: 3,
  points: 0,
  scored: 0,
  runs: [],
  over: false
});
export function openRun(run) {
  save.run = run;
  persist();
  leaveTo = '';
  mark(run.ranked ? 'turno' : 'turno-libero');
  wait('Turno infinito');
  const code = n => run.seed + ':' + n;
  compute(
    code(run.n),
    () => R.stage(run.seed, run.n),
    l => {
      const L = make('run', {
        ...l,
        id: run.seed + '-' + run.n,
        noHints: true,
        key: `e:${run.seed}:${run.n}`,
        theme: 'x',
        title: 'Edificio ' + run.n,
        sub: run.ranked ? 'Turno della settimana' : 'Turno libero',
        run,
        brief:
          run.n === 1
            ? 'Ogni edificio vale più del precedente. Risparmiare sul budget dà fino a cento punti in più. Una notte storta costa una delle tre che hai.'
            : MOODS[run.n % MOODS.length]
      });
      begin(L);
      setScene(new Plan(L));
      prepare(code(run.n + 1), () => R.stage(run.seed, run.n + 1));
    },
    quit
  );
}
export function weekRun() {
  const w = R.weekOf(today()),
    r = save.run;
  openRun(r && r.ranked && r.week === w && !r.over ? r : newRun(w));
}
export function openOwn(L) {
  leaveTo = 'cantiere';
  begin(L);
  setScene(new Plan(L));
}
export function openYard(d) {
  leaveTo = '';
  mark('cantiere');
  openTable();
  $('load').hidden = true;
  setScene(new Yard(d));
}

/* un impianto ricevuto da qualcuno: si prova a bucarlo */
export function openDare(text) {
  let d;
  try {
    d = decodeDare(text);
  } catch (e) {
    return false;
  }
  leaveTo = '';
  const go = l => {
    const L = make('dare', {
      ...l,
      id: 'sfida',
      key: 'x:sfida',
      theme: d.theme || 'x',
      title: 'Ti hanno sfidato',
      sub: 'Impianto altrui',
      brief: 'Qualcuno ha montato questo impianto e pensa che regga. Entra, prendi il bottino, esci.',
      code: text
    });
    try {
      checkDevs(L.m, d.devs);
    } catch (e) {
      return quit();
    }
    L.par = 0;
    begin(L);
    setScene(new Raid(L, d.devs));
  };
  if (d.day) {
    wait('Una sfida per te');
    compute(d.day, () => R.daily(d.day), go, quit);
  } else go({ map: d.map, cat: d.cat });
  return true;
}
