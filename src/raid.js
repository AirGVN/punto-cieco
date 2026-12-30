/* Infiltrazione dal vivo: stesse regole della notte, ma i passi li fai tu. */
import * as PC from './engine.js';
import { red } from './content.js';
import { save, persist } from './store.js';
import { $, buzz, calm, copy, esc, pips, say, sfx } from './ui.js';
import {
  CAT_PACE,
  board,
  dark,
  feedFrame,
  feedRect,
  flash,
  lootBy,
  marksOf,
  meter,
  panel,
  room,
  setScene,
  thiefAt,
  title,
  toMap,
  trailOf,
  walkCat
} from './core.js';
import * as audio from './audio.js';
import { award } from './badges.js';
import { openRaid, tell } from './flow.js';
import { site } from './scores.js';
import { Plan } from './plan.js';
import { Stick, free, lane, route } from './walk.js';

const { KIND, STEP } = PC,
  DIR = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] },
  SPEED = 1.15; // caselle per passo: lei taglia in diagonale senza rallentare, qui un piccolo aiuto pareggia

const finger = matchMedia('(pointer:coarse)'),
  HOLD = 300; // millisecondi: più a lungo di così il mouse sta guidando, non cliccando

export class Raid {
  constructor(L, devs, cut = -1) {
    Object.assign(this, { L, devs, cut, act: devs.filter((_, i) => i !== cut) });
    this.opt = PC.burgle(L.m, this.act);
    this.trip = this.act.map(d => new Set(PC.trips(L.m, d)));
    this.shun = new Set(this.trip.flatMap(s => [...s]));
    this.keys = new Set();
    this.dark = calm() ? 1 : 0;
    this.reset();
  }
  reset() {
    this.drop();
    Object.assign(this, {
      mode: 'pick',
      e: 0,
      ph: 0,
      catT: 0,
      x: 0,
      y: 0,
      face: 1,
      walk: 0,
      time: 0,
      bag: false,
      taken: undefined,
      petted: false,
      pet: 0,
      hearts: [],
      cell: -1,
      trail: null,
      way: null,
      touch: null,
      hot: 0,
      cam: -1,
      camT: 9
    });
  }
  enter() {
    const { L, opt } = this;
    dark(true);
    audio.setMode('night');
    title(L.back ? 'Il tuo impianto' : L.title, L.back ? 'Visto da lei' : L.sub);
    $('cash').innerHTML = '';
    this.start();
    panel(
      `<h3>${L.back ? 'Il tuo impianto, visto da lei' : esc(L.title)}</h3><p>${L.back ? 'Hai montato tu ogni pezzo. Adesso prova ad aggirarlo.' : esc(L.brief)}</p><button id="more">Dettagli</button><div class="rest"><ul>${finger.matches ? '<li>Trascina il dito dove vuoi: compare una levetta. Oppure tocca un punto e ci vai da solo.</li>' : '<li>Frecce o WASD, oppure clicca un punto: ci vai da solo. Tenendo premuto segui il puntatore.</li>'}<li>La strada automatica gira al largo di tappeti e barriere, se può. Dalle telecamere devi guardarti tu.</li><li>Prendi il bottino e torna a un ingresso qualsiasi. A 100% sei preso.</li><li>${opt.e < 100 ? `Lei ci riesce con ${Math.round(opt.e)}%.` : 'Secondo i calcoli di lei, qui non si passa.'}</li>${L.loop.length ? '<li>C’è un gatto. Barra spaziatrice, o un tocco quando sei vicino, per accarezzarlo.</li>' : ''}</ul></div>`,
      'brief'
    );
    this.trayButtons();
  }
  trayButtons() {
    $('tray').innerHTML =
      `<div id="acts"><button class="ic txt" id="re">Ricomincia</button>${this.L.loop.length ? '<button class="ic txt" id="pt">Accarezza</button>' : ''}</div>`;
    $('re').onclick = () => this.again();
    if ($('pt')) $('pt').onclick = () => this.stroke();
  }
  start() {
    meter(0);
    say('Tocca una freccia bianca per scegliere da dove entrare.', 0);
  }
  again() {
    this.reset();
    this.enter();
  }
  leave() {
    this.drop();
    say('');
    feedRect(-1);
  }

  go(c) {
    const W = this.L.m.W;
    this.mode = 'run';
    room(true, true, true);
    this.x = (c % W) + 0.5;
    this.y = ((c / W) | 0) + 0.5;
    this.cell = -1;
    this.way = null;
    say(finger.matches ? 'Trascina il dito per muoverti, o tocca dove vuoi andare.' : '', 4200);
    sfx('step');
    $('cv').focus({ preventScroll: true });
  }
  stroke() {
    const c = walkCat(this.L, this.catT, this);
    if (this.mode !== 'run' || this.pet > 0 || !c) return;
    if (Math.hypot(c.x - this.x, c.y - this.y) > 1.7) return say('Troppo lontano dal gatto.', 1200);
    this.pet = 1.5;
    sfx('purr');
    if (!this.petted) {
      this.petted = true;
      save.cats++;
      persist();
      award('fusa');
    }
    for (let i = 0; i < 5; i++) this.hearts.push({ x: c.x, y: c.y - 0.5, a: -i * 0.22, s: i * 2 });
  }

  press(c, p, e, at) {
    const mouse = e.pointerType === 'mouse';
    if (this.mode === 'pick') {
      const W = this.L.m.W;
      let best = -1,
        d0 = 2.2;
      for (const n of this.L.m.entries) {
        const d = Math.hypot((n % W) + 0.5 - p[0], ((n / W) | 0) + 0.5 - p[1]);
        if (d < d0) {
          d0 = d;
          best = n;
        }
      }
      if (best < 0) return false;
      this.go(best);
      // lo stesso dito che sceglie l'ingresso può già trascinare
      this.touch = { at, mouse, t: 0 };
      return true;
    }
    if (this.mode !== 'run') return false;
    this.touch = { at, mouse, p, t: performance.now() };
    const k = walkCat(this.L, this.catT, this);
    if (k && Math.hypot(k.x - p[0], k.y - p[1]) < 0.8 && Math.hypot(k.x - this.x, k.y - this.y) < 1.7) {
      this.touch.p = null;
      this.stroke();
    } else if (mouse) this.head(p);
    return true;
  }
  /* la teca è alta: chi la tocca tocca il vetro, che sullo schermo sta sopra la casella dietro */
  aim(p, at) {
    if (!board.gl) return p;
    const { W, loots } = this.L.m;
    for (const l of loots) {
      const x = (l % W) + 0.5,
        y = ((l / W) | 0) + 0.5,
        q = board.proj(x, 0.6, y);
      if (Math.hypot(q[0] - at[0], q[1] - at[1]) < Math.max(14, board.T * 0.7)) return [x, y];
    }
    return p;
  }
  /* si incammina verso un punto della pianta */
  head(p) {
    this.way = route(this.L.m, [this.x, this.y], p, this.shun);
  }
  drop() {
    this.touch = null;
    $('stick').hidden = true;
  }
  move(c, p, at) {
    const f = this.touch;
    if (!f || this.mode !== 'run') return;
    if (f.mouse) return this.head(p);
    if (!f.stick) {
      f.stick = new Stick(f.at);
      say('');
    }
    const s = f.stick.to(at),
      el = $('stick');
    if (s.on) {
      this.way = null;
      f.p = null; // ha guidato: alzando il dito ci si ferma e basta
    }
    el.hidden = false;
    el.style.transform = `translate(${s.o[0]}px,${s.o[1]}px)`;
    el.firstElementChild.style.transform = `translate(${s.v[0]}px,${s.v[1]}px)`;
  }
  release() {
    const f = this.touch;
    this.drop();
    if (!f || this.mode !== 'run') return;
    if (f.mouse) {
      if (performance.now() - f.t > HOLD) this.way = null;
    } else if (f.p) this.head(this.aim(f.p, f.at));
  }
  cancel() {
    this.drop();
  }
  blur() {
    this.keys.clear();
    this.way = null;
    this.drop();
  }
  key(k, e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (k === 'r') return (this.again(), true);
    if (DIR[k]) {
      this.keys.add(k);
      if (this.mode === 'pick' && !e.repeat) say('Scegli prima un ingresso: tocca una freccia, o premi 1, 2, 3.', 0);
      return true;
    }
    if (this.mode === 'pick' && +k >= 1 && +k <= this.L.m.entries.length) return (this.go(this.L.m.entries[+k - 1]), true);
    if (this.mode === 'pick' && (k === 'Enter' || k === ' ')) return (this.go(this.L.m.entries[0]), true);
    if (this.mode === 'run' && k === ' ') return (this.stroke(), true);
    return false;
  }
  keyup(k) {
    this.keys.delete(k);
  }

  free(x, y) {
    return free(this.L.m, x, y);
  }
  /* una tappa alla volta: le tappe sono già scelte in modo che la linea dritta sia libera */
  follow(dt) {
    this.moving = this.pet <= 0;
    if (!this.moving) return;
    let v = (dt / STEP) * SPEED;
    while (v > 0 && this.way.length) {
      const [x, y] = this.way[0],
        dx = x - this.x,
        dy = y - this.y,
        q = Math.hypot(dx, dy),
        k = q > v ? v / q : 1;
      this.x += dx * k;
      this.y += dy * k;
      if (Math.abs(dx) > 0.01) this.face = dx > 0 ? 1 : -1;
      if (k === 1) this.way.shift();
      v -= q;
    }
    if (!this.way.length) this.way = null;
    this.walk += dt * 3.2;
  }
  walkOn(dt) {
    let dx = 0,
      dy = 0;
    for (const k of this.keys) {
      dx += DIR[k][0];
      dy += DIR[k][1];
    }
    const s = this.touch && this.touch.stick;
    if (dx || dy) {
      this.way = null;
      [dx, dy] = toMap(dx, dy);
    } else if (s && s.on) [dx, dy] = lane(...toMap(...s.v));
    else if (this.way) return this.follow(dt);
    if (this.pet > 0) dx = dy = 0;
    const q = Math.hypot(dx, dy);
    this.moving = q > 0;
    if (!q) return;
    const v = (dt / STEP) * SPEED,
      nx = this.x + (dx / q) * v,
      ny = this.y + (dy / q) * v;
    let ok = false;
    if (this.free(nx, this.y)) {
      this.x = nx;
      ok = Math.abs(dx) > 0.05;
    }
    if (this.free(this.x, ny)) {
      this.y = ny;
      ok = ok || Math.abs(dy) > 0.05;
    }
    // davanti è chiuso ma la casella dopo è aperta: è uno stipite, non un muro
    const side = Math.abs(dx) > Math.abs(dy),
      ax = Math.floor(this.x) + (side ? Math.sign(dx) : 0),
      ay = Math.floor(this.y) + (side ? 0 : Math.sign(dy)),
      m = this.L.m,
      jamb = (side ? this.x !== nx : this.y !== ny) && ax >= 0 && ay >= 0 && ax < m.W && ay < m.H && !m.solid[ay * m.W + ax];
    if (!ok || jamb) {
      // contro uno stipite: scivola verso il centro della casella, così le porte si imboccano al volo
      const cx = Math.floor(this.x) + 0.5,
        cy = Math.floor(this.y) + 0.5,
        s = Math.min(v, 0.06);
      if (side) {
        const t = this.y + Math.sign(cy - this.y) * Math.min(s, Math.abs(cy - this.y));
        if (this.free(this.x, t)) this.y = t;
      } else {
        const t = this.x + Math.sign(cx - this.x) * Math.min(s, Math.abs(cx - this.x));
        if (this.free(t, this.y)) this.x = t;
      }
    }
    if (dx) this.face = dx > 0 ? 1 : -1;
    this.walk += dt * 3.2;
  }
  tick(dt) {
    this.ph += dt / STEP;
    if (this.pet > 0) this.pet -= dt;
    else this.catT += dt * CAT_PACE;
    for (const h of this.hearts) h.a += dt * 0.8;
    this.hearts = this.hearts.filter(h => h.a < 1);
    if (this.mode !== 'run') return;
    this.time += dt;
    this.walkOn(dt);
    const m = this.L.m,
      c = (this.y | 0) * m.W + (this.x | 0);
    if (c !== this.cell) {
      this.cell = c;
      this.steps = (this.steps || 0) + 1;
      if (this.steps % 2) sfx('step');
      this.trip.forEach((s, i) => {
        if (s.has(c)) {
          this.e += KIND[this.act[i].k].e0;
          this.hotT = 0.5;
          sfx('contact');
          buzz(30);
        }
      });
    }
    let e = 0,
      top = 0,
      eye = -1;
    this.act.forEach((d, i) => {
      const v = PC.seen(m, d, this.x, this.y, this.ph);
      e += v;
      if (v > top && d.k !== 'pir') {
        top = v;
        eye = i;
      }
    });
    this.hotT = Math.max(0, (this.hotT || 0) - dt);
    this.hot = e || this.hotT;
    this.camT += dt;
    if (eye >= 0) {
      if (this.cam < 0 || this.camT > 1) this.cam = this.devs.indexOf(this.act[eye]);
      this.camT = 0;
    }
    if (e) {
      this.e += (e * dt) / STEP;
      audio.warn(Math.min(100, this.e));
    }
    meter(Math.min(100, this.e));
    if (!this.bag) {
      const l = m.goal[c] ? lootBy(m, c) : undefined; // solo di fronte alla teca, come lei
      if (l !== undefined) {
        this.bag = true;
        this.taken = l;
        sfx('loot');
        say('Preso. Ora fuori, da qualsiasi ingresso.');
      }
    }
    if (this.e >= 100) this.end(false);
    else if (this.bag && m.ch[c] === 'E') this.end(true);
  }
  end(ok) {
    const { L, opt } = this,
      o = Math.round(opt.e),
      e = Math.round(this.e);
    this.mode = 'done';
    this.way = null;
    this.drop();
    room(false);
    this.moving = false;
    this.trail = trailOf(L.m, opt.steps);
    this.marks = marksOf(L.m, opt.steps);
    say('');
    let p = 0;
    if (ok) {
      sfx('win');
      p = this.e <= opt.e + 10 ? 3 : this.e <= opt.e + 28 ? 2 : 1;
      if (L.kind === 'red') {
        const s = save.red[L.id];
        if (!s || this.e < s.e) save.red[L.id] = { pips: p, e: this.e };
      }
      if (e === 0) award('ombra');
      if (this.e <= opt.e + 3 && opt.e > 5) award('gemella');
      persist();
    } else {
      sfx('alarm');
      flash();
      buzz(200);
    }
    tell('result', { mode: L.kind === 'dare' ? 'dare' : 'red', id: L.id, win: ok, exposure: e });
    const next = L.kind === 'red' && ok && red[red.findIndex(r => r.id === L.id) + 1];
    panel(`<h3>${ok ? 'Fuori, col bottino' : 'Ti hanno riconosciuto'}</h3>${ok ? pips(p) : ''}<div class="bars"><div><span>Tu</span><u><i style="width:${Math.min(100, e)}%"></i></u><b>${ok ? e : 100}%</b></div><div><span>Lei</span><u><i style="width:${Math.min(100, o)}%"></i></u><b>${o}%</b></div></div>
      <p>${ok ? `${this.time.toFixed(1).replace('.', ',')} secondi. ${e <= o + 10 ? 'Praticamente il percorso perfetto.' : 'La linea bianca è il percorso che avrebbe fatto lei.'}` : `La linea bianca è il percorso di lei${opt.e < 100 ? '' : ', che qui si sarebbe arresa'}. I cerchi più grandi sono i passi più rischiosi.`}${this.petted ? ' Il gatto approva.' : ''}</p>
      <div class="row">${next ? '<button class="btn k" id="nx">Prossima</button>' : ''}<button class="btn${next ? '' : ' k'}" id="r1">Riprova</button><button class="btn" id="r2">Guarda come fa lei</button>${L.back ? '<button class="btn" id="r4">Torna al progetto</button>' : ''}${L.kind === 'dare' && ok ? '<button class="btn" id="r5">Rispondi alla sfida</button>' : ''}</div>`);
    $('r1').onclick = () => this.again();
    $('r2').onclick = () => {
      this.mode = 'demo';
      this.tau = 0;
      this.taken = undefined;
      this.trail = null;
    };
    if (next) $('nx').onclick = () => openRaid(next.id);
    if (L.back) $('r4').onclick = () => setScene(new Plan(L.back, this.devs, this));
    if ($('r5'))
      $('r5').onclick = () =>
        copy(
          `Sono entrato nel tuo impianto e sono uscito col bottino: riconosciuto al ${e}% in ${this.time.toFixed(1).replace('.', ',')} secondi. ${site}#sfida=${L.code}`,
          $('r5')
        );
  }
  demo(dt) {
    const s = this.opt.steps;
    this.tau += dt / STEP;
    const i = Math.min(s.length - 1, Math.floor(this.tau));
    meter(s[i].tot);
    if (s[i].loot && this.taken === undefined) {
      this.taken = lootBy(this.L.m, s[i].c);
      sfx('loot');
    }
    if (this.tau >= s.length + 2) {
      this.mode = 'done';
      this.trail = trailOf(this.L.m, s);
    }
  }
  frame(dt, t) {
    this.dark = calm() ? 1 : Math.min(1, this.dark + dt / 0.9);
    if (this.mode === 'demo') this.demo(dt);
    else this.tick(dt);
    const demo = this.mode === 'demo',
      cat = walkCat(this.L, this.catT, this),
      st = {
        t,
        night: this.dark,
        devs: this.devs,
        nums: true,
        cut: this.cut,
        pick: this.mode === 'pick',
        phase: demo ? this.opt.steps[0].p + this.tau : this.ph,
        taken: this.taken,
        hearts: this.hearts,
        cat
      };
    if (cat) cat.sit = this.pet > 0;
    if (demo) st.thief = thiefAt(this.L.m, this.opt.steps, this.tau, this);
    else if (this.mode !== 'pick') {
      st.thief = { x: this.x, y: this.y, face: this.face, walk: this.walk, still: !this.moving, bag: this.bag };
      if (this.way) st.way = [[this.x, this.y], ...this.way];
      if (this.hot > 0) st.eye = st.thief;
    }
    if (this.mode === 'done') {
      st.trail = this.trail;
      st.trailMarks = this.marks;
    }
    st.feed = feedRect(this.mode === 'run' && this.cam >= 0 && this.camT < 1.6 ? this.cam : -1, `Dispositivo ${this.cam + 1}`);
    st.after = s => feedFrame(s, s.thief);
    return st;
  }
}
