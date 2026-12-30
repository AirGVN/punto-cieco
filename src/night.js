/* La notte: lei sceglie il percorso migliore, i monitor la seguono, al mattino arriva il rapporto. */
import * as PC from './engine.js';
import * as R from './rules.js';
import { levels } from './content.js';
import { lessons } from './lessons.js';
import { save, persist } from './store.js';
import { $, buzz, calm, copy, dialog, esc, euro, pips, plural, say, sfx, today } from './ui.js';
import {
  CAT_PACE,
  board,
  dark,
  feedFrame,
  feedRect,
  flash,
  lerp,
  lootBy,
  marksOf,
  meter,
  panel,
  room,
  setScene,
  small,
  snapshot,
  state,
  thiefAt,
  title,
  trailOf,
  walkCat
} from './core.js';
import * as audio from './audio.js';
import * as scores from './scores.js';
import { rankRow, submit } from './rank.js';
import { encodeDare } from './share.js';
import { award, audit } from './badges.js';
import { openLesson, openLevel, openRun, newRun, tell } from './flow.js';
import { Plan } from './plan.js';
import { Raid } from './raid.js';

const { KIND, STEP } = PC;
const OPENERS = [
  'Ha studiato la pianta tutto il giorno. Sa già dove mettere i piedi.',
  'Ha mangiato leggero e lasciato il telefono a casa.',
  'Scarpe morbide, guanti sottili, nessuna fretta.',
  'Ha contato le tue telecamere dal marciapiede, fingendo di allacciarsi una scarpa.'
];
const side = (m, c) => {
  const x = c % m.W,
    y = (c / m.W) | 0;
  return x === 0 ? 'a ovest' : x === m.W - 1 ? 'a est' : y === 0 ? 'a nord' : 'a sud';
};

export class Night {
  constructor(L, devs, o) {
    Object.assign(this, { L, devs, catT: o.catT || 0, hints: o.hints || 0, replay: !!o.replay });
    this.r = PC.burgle(L.m, devs, L.cut);
    this.bad = devs.findIndex(d => PC.falseAlarm(L.m, d, L.loop));
    this.tau = -5;
    this.i = -1;
    this.dark = calm() ? 1 : 0;
    this.speed = 1;
    this.cam = -1;
    this.camAt = 0;
    if (this.bad >= 0) {
      // si parte poco prima che il gatto arrivi davanti al sensore sbagliato
      const n = L.loop.length,
        k = L.loop.findIndex(c => this.trips(this.bad, c));
      this.catT = (((k - 7) % n) + n) % n;
    }
  }
  trips(i, c) {
    const d = this.devs[i],
      m = this.L.m;
    return d.k === 'mat' ? d.c === c : PC.seen(m, d, (c % m.W) + 0.5, ((c / m.W) | 0) + 0.5, 0) > 0;
  }
  enter() {
    const cut = this.bad < 0 ? this.r.cut : -1;
    say('');
    dark(true);
    room(true);
    audio.setMode('night');
    sfx('dusk');
    meter(0);
    title(this.L.title, this.L.sub);
    $('cash').innerHTML = '';
    panel(
      `<h3>È notte</h3><p>${cut >= 0 ? `Ha usato la tronchese sul dispositivo ${cut + 1}. Adesso tocca agli altri.` : OPENERS[(this.devs.length * 7 + this.L.m.N) % OPENERS.length]}</p>`,
      'brief'
    );
    if (cut >= 0) say(`Zac. Dispositivo ${cut + 1} accecato.`, 2200);
    $('tray').innerHTML =
      `<div id="acts"><button class="ic txt" id="sp">Velocità ×1</button><button class="btn y" id="sk">Salta alla fine</button></div>`;
    $('sp').onclick = () => {
      this.speed = this.speed === 4 ? 1 : this.speed * 2;
      $('sp').textContent = 'Velocità ×' + this.speed;
    };
    $('sk').onclick = () => (this.skip = true);
  }
  leave() {
    feedRect(-1);
  }
  key(k) {
    if (this.res) return false;
    if (k === ' ' || k === 'Enter') return (this.skip = true);
    return false;
  }

  tick(dt) {
    this.tau += (dt / STEP) * this.speed;
    if (this.bad >= 0) {
      this.catT += dt * CAT_PACE * this.speed * 1.3;
      const p = walkCat(this.L, this.catT, this);
      if (this.skip) this.catT = this.L.loop.findIndex(c => this.trips(this.bad, c));
      if (this.skip || this.trips(this.bad, ((p.y | 0) * this.L.m.W + p.x) | 0)) this.end('cat');
      return;
    }
    this.catT += dt * CAT_PACE;
    const s = this.r.steps,
      to = this.skip ? s.length - 1 : Math.min(s.length - 1, Math.max(0, Math.floor(this.tau)));
    while (this.i < to) {
      const q = s[++this.i];
      if (q.e > 0) {
        meter(q.tot);
        if (!this.skip) {
          const trip = q.who.some(w => PC.isTrip(this.devs[w].k));
          trip ? sfx('contact') : audio.warn(q.tot);
          const eye = q.who.find(w => !PC.isTrip(this.devs[w].k) && this.devs[w].k !== 'pir');
          if (eye !== undefined && (eye === this.cam || this.i - this.camAt > 4 || this.cam < 0)) {
            this.cam = eye;
            this.camAt = this.i;
          }
        }
      } else if (!this.skip && this.i % 2) sfx('step');
      if (q.grab) {
        this.taken = lootBy(this.L.m, q.c);
        if (!this.skip) sfx('loot');
      }
      if (q.tot >= 100) {
        this.tau = this.i;
        const eye = q.who.find(w => !PC.isTrip(this.devs[w].k) && this.devs[w].k !== 'pir');
        if (eye !== undefined) this.cam = eye;
        else if (!q.who.includes(this.cam)) this.cam = -1;
        return this.end('win');
      }
    }
    if (this.skip || this.tau >= s.length - 1) {
      this.tau = s.length - 1;
      this.end('lose');
    }
  }
  frame(dt, t) {
    this.dark = calm() ? 1 : Math.min(1, this.dark + dt / 0.9);
    if (!this.res) this.tick(dt);
    else if (this.bad < 0) this.catT += dt * CAT_PACE;
    const { L, r, res } = this,
      m = L.m,
      cat = walkCat(L, this.catT, this),
      st = {
        t,
        night: this.dark,
        devs: this.devs,
        nums: true,
        cut: this.bad < 0 ? r.cut : -1,
        taken: this.taken,
        cat,
        phase: r.steps[0].p + Math.max(-5, Math.min(this.tau, r.steps.length))
      };
    if (this.bad < 0 && this.tau > -1.5 && res !== 'lose')
      st.thief = thiefAt(m, r.steps, this.tau, (this.pose = Object.assign(this.pose || {}, { stopped: !!res })));
    if (res === 'win') st.eye = st.thief;
    if (res === 'cat') {
      cat.sit = true;
      st.eye = cat;
    }
    if (res && res !== 'cat' && !this.shoot) {
      if (this.holes) st.reach = this.reach;
      st.trail = this.trail;
      st.trailMarks = this.marks;
    }
    const live = !res && this.cam >= 0 && this.tau - this.camAt < 7;
    st.feed = feedRect(live || this.shoot ? this.cam : -1, `Dispositivo ${this.cam + 1}`);
    st.after = s => {
      feedFrame(s, s.thief);
      if (this.shoot) {
        this.shoot = false;
        const shot = snapshot(s),
          box = $('shot');
        if (shot && box) {
          box.append(shot);
          box.hidden = false;
        }
      }
    };
    return st;
  }

  /* ---------- il mattino dopo ---------- */
  end(res) {
    const { L, r, devs } = this,
      cost = PC.costOf(devs),
      run = L.run;
    this.res = res;
    this.trail = res === 'cat' ? null : trailOf(L.m, r.steps);
    this.marks = marksOf(L.m, r.steps);
    this.shoot = res === 'win' && this.cam >= 0;
    if (res === 'win' && !calm()) {
      // un attimo di primo piano, poi la vista torna com'era
      const p = thiefAt(L.m, r.steps, this.tau, {});
      board.focus(p.x, p.y, 1.7);
      setTimeout(() => state.scene === this && board.unfocus(), 1900);
    }
    say('');
    room(false);
    let head,
      text,
      tail = '',
      stars = 0;
    if (!this.replay) {
      save.nights++;
      if (res === 'win') save.caught++;
    }
    if (res === 'cat') {
      sfx('meow');
      setTimeout(() => sfx('alarm'), 500);
      meter(null);
      buzz([60, 60, 60]);
      award('tre');
      head = 'Falso allarme';
      text = `<p>Alle tre di notte il dispositivo ${this.bad + 1} ha chiamato la vigilanza. Il responsabile è peloso, soddisfatto e seduto lì davanti.</p><p>Spostalo lontano dalle impronte sulla pianta. Lei stanotte non è nemmeno dovuta uscire di casa.</p>`;
    } else {
      if (res === 'win') {
        sfx('alarm');
        flash();
        buzz(200);
        setTimeout(() => sfx('win'), 1000);
        stars = this.score(cost);
      } else sfx('lose');
      meter(r.e);
      head = res === 'win' ? 'Presa!' : 'Se n’è andata';
      [text, tail] = this.report(res, cost, stars);
    }
    const s = panel(
      `<h3>${head}</h3><figure id="shot" hidden></figure>${run ? this.runHead(res, cost) : ''}${text}<div class="row" id="btns">${this.buttons(res)}</div>${tail}${res === 'cat' ? '' : this.bars()}${L.live && res === 'win' ? '<ol class="lb" id="mini"></ol>' : ''}${L.id === 'ultimo' && res === 'win' ? '<p>Sul tavolo ha lasciato un biglietto: «Ottimo lavoro. Domani cambio casa.»</p>' : ''}`
    );
    $('tray').innerHTML =
      `<div id="acts"><button class="ic txt" id="again">Rivedi la notte</button>${res === 'cat' ? '' : '<button class="ic txt" id="holes" aria-pressed="false">Dove arriva</button>'}</div>`;
    this.wire(s, res, cost, stars);
    persist();
    audit();
    tell('result', { mode: L.kind, id: L.id, win: res === 'win', cost, points: run ? run.points : undefined });
  }
  score(cost) {
    const { L, r } = this,
      e = Math.floor(r.e);
    let stars = cost <= L.par ? 3 : cost <= L.silver ? 2 : 1;
    if (this.hints) stars = Math.min(2, stars);
    if (this.replay) return stars;
    if (L.lesson) save.lessons[L.id] = 1;
    else {
      award('prima');
      if (this.devs.length === 1) award('solo');
      if (cost < L.par) award('sotto');
    }
    const book = L.kind === 'blue' ? save.blue : L.kind === 'day' ? save.days : null,
      id = L.kind === 'day' ? L.day : L.id;
    if (book) {
      const o = book[id];
      if (!o || stars > o.pips || (stars === o.pips && (cost < o.cost || (cost === o.cost && e > o.e))))
        book[id] = { pips: stars, cost, e };
    }
    return stars;
  }
  report(res, cost, stars) {
    const { L, r } = this,
      idle = r.by
        .map((v, i) => [v, i])
        .filter(q => q[0] < 0.5 && q[1] !== r.cut)
        .map(q => q[1] + 1),
      top = r.by.indexOf(Math.max(...r.by)),
      waits = r.steps.filter((s, i) => i && r.steps[i - 1].c === s.c && !s.grab).length,
      e = Math.floor(Math.min(r.e, 999)),
      out = [`Sono entrata dall’ingresso ${side(L.m, r.steps[0].c)}.`];
    out.push(
      res === 'win'
        ? `Era il percorso migliore che avevo, e anche quello arrivava a ${e}%.`
        : `${Math.round(r.steps.length * STEP)} secondi tra andata e ritorno, riconosciuta al ${e}%. Ne mancavano ${100 - e}.`
    );
    if (waits > 2) out.push(`Ho aspettato ${plural(waits, 'passo', 'passi')} al buio che la rotante guardasse altrove.`);
    if (r.cut >= 0) out.push(`Il dispositivo ${r.cut + 1} mi dava fastidio e l’ho accecato.`);
    if (idle.length)
      out.push(
        idle.length === 1
          ? `Il dispositivo ${idle[0]} non mi ha mai vista.`
          : `I dispositivi ${idle.slice(0, -1).join(', ')} e ${idle[idle.length - 1]} non mi hanno mai vista.`
      );
    if (res === 'lose' && r.by[top] > 5) out.push(`L’unico che mi ha dato pensiero è il ${top + 1}.`);
    let intro = '';
    if (L.lesson) intro = res === 'win' ? `<p><b>Nella realtà.</b> ${esc(L.lesson.vero)}</p>` : `<p>${esc(L.lesson.retry)}</p>`;
    else if (res === 'win' && !L.run)
      intro = `${pips(stars)}<p><b>${euro(cost)} spesi.</b> ${cost < L.par ? `Meno del progettista automatico, che ne chiedeva ${L.par}.` : cost === L.par ? 'Quanto il progettista automatico.' : `Il progettista automatico ci riesce con ${euro(L.par)}.`}</p>`;
    return [intro, `<p><b>Rapporto della ladra.</b> ${out.join(' ')}</p>`];
  }
  bars() {
    return `<div class="bars">${this.devs.map((d, i) => (this.r.by[i] < 0.5 && i !== this.r.cut ? '' : `<div><span>${i + 1}. ${KIND[d.k].name}</span><u><i style="width:${Math.min(100, this.r.by[i])}%"></i></u><b>${i === this.r.cut ? 'cieco' : Math.round(this.r.by[i]) + '%'}</b></div>`)).join('')}</div>`;
  }
  runHead(res, cost) {
    const { L } = this,
      run = L.run;
    if (res === 'win') {
      if (!L.done) {
        L.done = true;
        L.gain = R.points(L, cost);
        run.points += L.gain;
        run.runs.push(R.enc(this.devs));
        if (run.runs.length <= R.MAX_STAGES) run.scored = run.points;
        run.n++;
        if (run.runs.length % 5 === 0) run.lives = Math.min(3, run.lives + 1);
        if (run.runs.length >= 10) award('dieci');
        const b = save.best[run.week];
        if (run.ranked && (!b || run.scored > b.points))
          save.best[run.week] = { points: run.scored, stages: Math.min(run.runs.length, R.MAX_STAGES) };
      }
      return `<p class="big">+${L.gain}<small>${run.points} punti in tutto</small></p><p>${R.worth(L.stage)} per l’edificio, ${L.gain - R.worth(L.stage)} per il budget risparmiato.${run.runs.length % 5 === 0 ? ' Cinque di fila: recuperi una notte.' : ''}</p>`;
    }
    if (!this.replay) {
      run.lives--;
      if (run.lives <= 0) run.over = true;
    }
    return run.over
      ? `<p class="big">${run.points}<small>punti, ${plural(run.runs.length, 'edificio difeso', 'edifici difesi')}</small></p><p>Il turno finisce qui.</p>`
      : `<p>${run.lives === 1 ? 'Ti resta una notte sola.' : `Ti restano ${run.lives} notti.`}</p>`;
  }
  buttons(res) {
    const { L } = this,
      run = L.run,
      win = res === 'win',
      b = (id, t, k) => `<button class="btn${k ? ' ' + k : ''}" id="${id}">${t}</button>`;
    if (run) {
      const send = run.ranked && run.runs.length ? b('send', `Invia ${run.scored} punti`) : '';
      return win
        ? b('next', `Edificio ${run.n}`, 'k') + send
        : run.over
          ? b('fresh', 'Nuovo turno', 'k') + send
          : b('fix', 'Torna al progetto', 'k');
    }
    if (L.lesson)
      return win
        ? (L.lesson.n < lessons.length ? b('next', 'Prossima lezione', 'k') : b('first', 'Primo incarico', 'k')) + b('fix', 'Riprova')
        : b('fix', 'Torna al progetto', 'k');
    const next = L.kind === 'blue' && win && levels[levels.findIndex(l => l.id === L.id) + 1];
    return (
      (L.live && win ? b('send', 'Invia in classifica', 'k') : '') +
      (next ? b('next', 'Prossimo incarico', 'k') : '') +
      b('fix', win ? 'Ritocca' : 'Torna al progetto', win ? '' : 'k') +
      (res === 'cat' ? '' : b('me', 'Prova a entrare tu')) +
      (win ? b('dare', 'Sfida qualcuno') : '') +
      (L.kind === 'day' && win ? b('cp', 'Copia risultato') : '')
    );
  }
  wire(s, res, cost, stars) {
    const { L, r, devs } = this,
      run = L.run,
      on = (id, f) => $(id) && ($(id).onclick = f);
    on('fix', () => setScene(new Plan(L, devs, this)));
    on('next', () =>
      run ? openRun(run) : L.lesson ? openLesson(lessons[L.lesson.n].id) : openLevel(levels[levels.findIndex(l => l.id === L.id) + 1].id)
    );
    on('first', () => openLevel(levels[0].id));
    on('fresh', () => openRun(newRun(run.ranked ? R.weekOf(today()) : null)));
    on('me', () => setScene(new Raid({ ...L, back: L }, devs, r.cut)));
    on('dare', () => dare(L, devs));
    on('cp', () =>
      copy(
        `Punto cieco, ${L.sub}: riconosciuta al ${Math.floor(r.e)}% con ${euro(cost)} (progettista: ${euro(L.par)}). ${'●'.repeat(stars)}${'○'.repeat(3 - stars)} ${scores.site}`,
        $('cp')
      )
    );
    on('send', () => {
      if (run ? run.week !== R.weekOf(today()) : L.day !== today())
        return say('Nel frattempo questa gara si è chiusa: non si può più inviare.', 4000);
      run
        ? submit(R.encEndless(run.week, run.runs.slice(0, R.MAX_STAGES)), `Turno ${run.week}, ${run.scored} punti`)
        : submit(R.encDaily(L.day, devs), `${L.sub}, ${euro(cost)}`);
    });
    on('again', () => setScene(new Night(L, devs, { catT: this.catT, hints: this.hints, replay: true })));
    on('holes', () => {
      this.holes = !this.holes;
      this.reach = this.reach || PC.reachMap(L.m, devs, r.cut);
      $('holes').setAttribute('aria-pressed', this.holes);
      say(this.holes ? 'Più una casella è chiara, più ci arriva indisturbata.' : '', 3600);
    });
    if (L.live && res === 'win')
      scores.load('daily', L.day).then(list => {
        const o = $('mini');
        if (!o || !list) return;
        const me = { cost, e: Math.floor(r.e) },
          k = list.filter(q => R.better(q, me) <= 0).length + 1;
        o.innerHTML = list.slice(0, 5).map(rankRow).join('') + `<li class="note">Con questo risultato saresti in posizione ${k}.</li>`;
      });
  }
}

/* il link di una sfida contiene la pianta e l'impianto, non chi l'ha fatto */
export function dare(L, devs) {
  const code = encodeDare(L, devs);
  if (!code) return;
  save.dares = (save.dares || 0) + 1;
  const url = (/^https?:/.test(scores.site) ? scores.site : location.href.split('#')[0]) + '#sfida=' + code,
    d = dialog(
      `<h3>Sfida qualcuno</h3><p>Chi apre questo link trova il tuo impianto montato e deve entrarci dal vivo. Il codice contiene solo la pianta e i dispositivi, non il tuo nome.</p><textarea class="field" rows="3" readonly id="dl">${esc(url)}</textarea><div class="row"><button class="btn k" id="dc">Copia il link</button><button class="btn" data-close>Chiudi</button></div>`
    );
  $('dl').onclick = e => e.target.select();
  $('dc').onclick = () => copy(url, $('dc'));
  return d;
}
