/* Il progetto: si montano i dispositivi, si guarda che cosa coprono, si aspetta la notte. */
import * as PC from './engine.js';
import { save, persist } from './store.js';
import { $, esc, euro, icon, icons, kindIcon, plural, say, sfx, sheet, calm } from './ui.js';
import {
  CAT_PACE,
  board,
  dark,
  feedFrame,
  feedRect,
  gripOf,
  meter,
  onGrip,
  panel,
  room,
  pickDevice,
  setScene,
  snapStep,
  title,
  walkCat
} from './core.js';
import * as audio from './audio.js';
import { Night } from './night.js';

const { KIND, P } = PC,
  KS = Object.keys(KIND);
const aims = new Map();
/* orientamento iniziale: quello che copre più pavimento */
function bestAim(L, k, c) {
  if (!PC.turns(k)) return 0;
  const key = L.key + k + c;
  if (aims.has(key)) return aims.get(key);
  let best = 0,
    score = -1;
  for (let a = 0; a < 360; a += k === 'beam' ? 90 : 15) {
    const n =
      k === 'beam'
        ? PC.trips(L.m, { k, c, a }).length
        : PC.field(L.m, { k: k === 'ptz' ? 'fix' : k, c, a }, 1).reduce((s, v) => s + (v > 0), 0);
    if (n > score) {
      score = n;
      best = a;
    }
  }
  aims.set(key, best);
  return best;
}

export class Plan {
  constructor(L, devs, from) {
    this.L = L;
    const saved = save.plans[L.key];
    this.devs =
      devs ||
      (Array.isArray(saved)
        ? saved.map(([k, c, a]) => ({ k, c, a })).filter(d => KIND[d.k] && L.stock[d.k] && PC.mountable(L.m, d.k, d.c))
        : []);
    this.sel = this.hot = this.cursor = -1;
    this.undoList = [];
    this.night = from ? 1 : 0;
    this.catT = from ? from.catT : 0;
    this.trail = from ? from.trail : null;
    this.hints = L.hintsUsed || 0;
    this.kind = KS.find(k => this.left(k) > 0) || null;
    if (from && this.devs.length === 1) this.sel = 0;
    this.coach = L.id === 'cono' && L.lesson && !save.lessons.cono && !this.devs.length ? 1 : 0;
  }
  left(k) {
    return (this.L.stock[k] || 0) - this.devs.filter(d => d.k === k).length;
  }
  get spent() {
    return PC.costOf(this.devs);
  }
  enter() {
    dark(false);
    audio.setMode('day');
    meter(null);
    say('');
    title(this.L.title, this.L.sub);
    this.brief();
    this.tray();
    this.changed();
    if (this.coach) this.guide(1);
  }
  /* solo la prima volta: una frase per volta, sul plastico */
  guide(n) {
    this.coach = n;
    const [k, c, a] = this.L.sol[0];
    this.mark = n === 1 ? { k, c, a } : null;
    say(
      [
        '',
        'Tocca il pavimento qui, dove pulsa il cerchio.',
        'Montata. Trascina il pallino blu per girarla.',
        'Quando sei pronto, premi Fai notte.'
      ][n],
      0
    );
  }
  leave() {
    feedRect(-1);
    $('kinfo').hidden = true;
  }

  brief() {
    const L = this.L,
      run = L.run,
      best = L.kind === 'blue' ? save.blue[L.id] : L.kind === 'day' ? save.days[L.day] : null,
      li = [];
    if (L.lesson) li.push('Trascina un dispositivo per spostarlo, il suo pallino blu per girarlo.');
    if (L.lesson) li.push('Trascina su uno spazio vuoto per girare attorno al plastico, rotella o pizzico per avvicinarti.');
    else {
      if (run) li.push(`Budget ${euro(L.budget)}. Più ne avanzi, più punti fai.`);
      else if (L.live) li.push(`Il cliente si ferma a ${euro(L.budget)}. Il progettista automatico ci riesce con ${euro(L.par)}.`);
      else li.push(`Tre tacche con ${euro(L.par)} o meno, due con ${euro(L.silver)}. Il cliente si ferma a ${euro(L.budget)}.`);
      if (L.cut) li.push('<b>Tronchese:</b> può accecare un dispositivo a sua scelta.');
      if (L.loop.length) li.push('<b>Gatto:</b> le zampe segnano la ronda. Niente movimento e tappeti lì sopra.');
      if (L.m.loots.length > 1) li.push('<b>Più bottini:</b> gliene basta uno.');
      if (best) li.push(`Il tuo record: ${euro(best.cost)}.`);
    }
    panel(
      `${L.lesson ? `<p class="who">Lezione ${L.lesson.n} di 7</p>` : ''}<h3>${esc(L.title)}</h3>
      ${L.lesson ? '' : `<p class="who">${run ? `${run.points} punti, ${plural(run.lives, 'notte rimasta', 'notti rimaste')}` : esc(L.client) + (L.loot ? '. Bottino: ' + esc(L.loot) : '')}</p>`}
      <p>${esc(L.brief)}</p><button id="more">Dettagli</button><div class="rest"><ul>${li.map(t => `<li>${t}</li>`).join('')}</ul></div>`,
      'brief'
    );
  }
  tray() {
    const btn = (id, ic, t) => `<button class="ic" id="${id}" aria-label="${t}" title="${t}">${icon(ic)}</button>`;
    $('tray').innerHTML = `<div id="kinds">${KS.filter(k => this.L.stock[k])
      .map(
        k => `<button class="kd" data-kind="${k}">${kindIcon(k)}<em></em><b>${KIND[k].name}</b><span>${euro(KIND[k].cost)}</span></button>`
      )
      .join(
        ''
      )}</div><div id="acts">${btn('rl', 'left', 'Ruota a sinistra (Q)')}${btn('rr', 'right', 'Ruota a destra (E)')}${btn('del', 'bin', 'Togli (Canc)')}${btn('un', 'undo', 'Annulla (Ctrl Z)')}${this.L.sol && !this.L.noHints ? btn('hn', 'bulb', 'Indizio') : ''}<button class="btn y" id="ngt">Fai notte</button></div>`;
    icons($('tray'));
    for (const b of $('tray').querySelectorAll('[data-kind]')) {
      const k = b.dataset.kind;
      b.onclick = () => {
        this.kind = this.kind === k ? null : k;
        this.sel = -1;
        sfx('click');
        this.refresh();
        this.info(this.kind, 3200);
      };
      b.onpointerenter = e => e.pointerType === 'mouse' && this.info(k);
      b.onpointerleave = e => e.pointerType === 'mouse' && this.info(null);
    }
    $('rl').onclick = () => this.turn(-1);
    $('rr').onclick = () => this.turn(1);
    $('del').onclick = () => this.remove();
    $('un').onclick = () => this.undo();
    if ($('hn')) $('hn').onclick = () => this.hint();
    $('ngt').onclick = () => this.sleep();
  }
  info(k, ms) {
    const e = $('kinfo');
    clearTimeout(this.infoT);
    e.hidden = !k;
    if (!k) return;
    e.innerHTML = sheet(k);
    if (ms) this.infoT = setTimeout(() => (e.hidden = true), ms);
  }

  changed() {
    this.cov = board.coverage(this.devs);
    save.plans[this.L.key] = this.devs.map(d => [d.k, d.c, d.a]);
    persist();
    this.refresh();
  }
  refresh() {
    if (this.kind && this.left(this.kind) <= 0) this.kind = null;
    if (this.devs.length) this.busy = true;
    room(this.busy, this.busy);
    const L = this.L,
      d = this.devs[this.sel],
      turn = d && PC.turns(d.k);
    $('cash').innerHTML = L.lesson ? '' : `${euro(this.spent)}<small>su ${euro(L.budget)}</small>`;
    for (const b of $('tray').querySelectorAll('[data-kind]')) {
      const k = b.dataset.kind,
        n = this.left(k);
      b.disabled = n <= 0;
      b.setAttribute('aria-pressed', this.kind === k);
      if (this.kind === k) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      b.querySelector('em').textContent = n;
      b.setAttribute('aria-label', `${KIND[k].name}, ${KIND[k].cost} euro, ne restano ${n}`);
    }
    $('rl').disabled = $('rr').disabled = !turn;
    $('del').disabled = !d;
    $('un').disabled = !this.undoList.length;
    $('ngt').disabled = !this.devs.length;
    this.aim();
  }
  snap() {
    this.undoList.push(JSON.stringify(this.devs));
    if (this.undoList.length > 80) this.undoList.shift();
  }
  undo() {
    if (!this.undoList.length) return;
    this.devs = JSON.parse(this.undoList.pop());
    this.sel = -1;
    sfx('remove');
    this.changed();
  }
  turn(s) {
    const d = this.devs[this.sel];
    if (!d || !PC.turns(d.k)) return;
    this.snap();
    d.a = (d.a + s * (d.k === 'beam' ? 90 : 15) + 360) % 360;
    sfx('turn');
    this.changed();
  }
  remove() {
    if (this.sel < 0) return;
    this.snap();
    this.devs.splice(this.sel, 1);
    this.sel = -1;
    sfx('remove');
    this.changed();
  }
  aim() {
    const c = this.cursor >= 0 ? this.cursor : this.hot,
      k = this.kind;
    this.ghost = k && c >= 0 && !this.devs.some(d => d.c === c) && PC.mountable(this.L.m, k, c) ? { k, c, a: bestAim(this.L, k, c) } : null;
  }
  hint() {
    const L = this.L,
      todo = L.sol
        .map(([k, c, a]) => ({ k, c, a }))
        .filter(q => !this.devs.some(d => d.k === q.k && d.c === q.c && Math.abs(((d.a - q.a + 540) % 360) - 180) < 20));
    if (!todo.length) return say('Hai già montato tutto quello che monterebbe il progettista.');
    this.mark = todo[this.hints % todo.length];
    L.hintsUsed = ++this.hints;
    const n = KIND[this.mark.k].name.toLowerCase();
    say(
      `${this.left(this.mark.k) > 0 ? `Il progettista metterebbe qui un dispositivo: ${n}.` : `Finiti. Tocca il cerchio per spostare lì uno di quelli già montati: ${n}.`}${L.lesson ? '' : ' Con un indizio il massimo è due tacche.'}`,
      4200
    );
  }

  put(c) {
    const L = this.L,
      i = this.devs.findIndex(d => d.c === c);
    if (i >= 0) {
      this.sel = i;
      sfx('click');
      this.refresh();
      return true;
    }
    const h = this.mark;
    if (h && h.c === c && this.left(h.k) <= 0) {
      // furgone vuoto: l'indizio sposta un pezzo dello stesso tipo che non sia già al suo posto
      const j = this.devs.findIndex(d => d.k === h.k && !L.sol.some(q => q[0] === d.k && q[1] === d.c));
      if (j >= 0) {
        this.snap();
        this.devs[j] = { ...h };
        this.sel = j;
        this.mark = null;
        sfx('place');
        this.changed();
        return true;
      }
    }
    const k = this.kind;
    if (!k || !PC.mountable(L.m, k, c)) return false;
    if (!L.lesson && this.spent + KIND[k].cost > L.budget) {
      sfx('no');
      say(`Con questo superi il budget di ${euro(L.budget)}.`);
      return false;
    }
    this.snap();
    const d = { k, c, a: bestAim(L, k, c) };
    this.devs.push(d);
    this.sel = this.devs.length - 1;
    this.mark = null;
    this.fresh = true;
    board.born = { d, t: performance.now() / 1000 };
    sfx('place');
    if (PC.falseAlarm(L.m, d, L.loop)) {
      sfx('meow');
      say('Di qui passa il gatto: sarà falso allarme.', 3600);
    }
    this.changed();
    if (this.coach) this.guide(2);
    return true;
  }
  /* puntatore: il corpo del dispositivo si sposta, la maniglia blu davanti a lui lo gira */
  press(c, pos, e, p) {
    this.cursor = -1;
    this.fresh = this.turned = false;
    const m = this.L.m,
      touch = e.pointerType !== 'mouse';
    if (onGrip(m, this.devs[this.sel], p, touch ? 26 : 16)) {
      this.held = this.sel;
      this.grab = 'turn';
      return true;
    }
    const i = pickDevice(this.devs, p, touch ? 22 : 14);
    if (i >= 0) c = this.devs[i].c;
    else if (touch && this.kind && c >= 0 && !PC.mountable(m, this.kind, c)) c = this.nearest(pos, this.kind, Math.max(0.75, 20 / board.T));
    if (c < 0 || !this.put(c)) return false;
    this.held = this.sel;
    // appena montato, lo stesso gesto lo orienta; dopo, trascinarlo lo sposta
    this.grab = this.fresh ? 'turn' : 'carry';
    this.offset = [(c % m.W) + 0.5 - pos[0], ((c / m.W) | 0) + 0.5 - pos[1]];
    return true;
  }
  /* casella buona e libera più vicina a un punto; "self" è il dispositivo che si sta spostando */
  nearest([x, y], k, reach, self) {
    const m = this.L.m;
    let best = -1,
      d0 = Math.min(1.6, reach);
    for (let c = 0; c < m.N; c++) {
      const d = Math.hypot((c % m.W) + 0.5 - x, ((c / m.W) | 0) + 0.5 - y);
      if (d < d0 && PC.mountable(m, k, c) && !this.devs.some(q => q !== self && q.c === c)) {
        d0 = d;
        best = c;
      }
    }
    return best;
  }
  release() {
    if (this.grab === 'carry' && this.turned) this.settle(this.devs[this.held]);
    if (this.coach === 2 && this.turned) this.guide(3);
  }
  move(c, p) {
    const d = this.devs[this.held];
    if (!d) return;
    this.grab === 'carry' ? this.carry(d, p) : this.point(d, p);
  }
  edited() {
    // un solo passo di "Annulla" per tutto il gesto
    if (!this.turned && !this.fresh) this.snap();
    this.turned = true;
  }
  carry(d, p) {
    const c = this.nearest([p[0] + this.offset[0], p[1] + this.offset[1]], d.k, 1.3, d);
    if (c >= 0 && c !== d.c) this.shift(d, c);
  }
  shift(d, c) {
    this.edited();
    d.c = c;
    if (d.k === 'beam' && PC.trips(this.L.m, d).length < 2) d.a = bestAim(this.L, 'beam', c);
    this.mark = null;
    sfx('turn');
    this.changed();
  }
  settle(d) {
    sfx('place');
    if (PC.falseAlarm(this.L.m, d, this.L.loop)) {
      sfx('meow');
      say('Di qui passa il gatto: sarà falso allarme.', 3600);
    }
  }
  point(d, p) {
    const W = this.L.m.W;
    if (!PC.turns(d.k)) return;
    const dx = p[0] - (d.c % W) - 0.5,
      dy = p[1] - ((d.c / W) | 0) - 0.5;
    if (Math.hypot(dx, dy) < 0.75) return;
    const q = d.k === 'beam' ? 90 : 15,
      a = (Math.round((Math.atan2(dy, dx) * 180) / Math.PI / q) * q + 360) % 360;
    if (a === d.a) return;
    this.edited();
    d.a = a;
    sfx('turn');
    this.changed();
  }
  /* da tastiera: la prossima casella buona in quella direzione */
  nudge(dx, dy) {
    const d = this.devs[this.sel],
      m = this.L.m;
    if (!d) return;
    let best = -1,
      d0 = 1e9;
    for (let c = 0; c < m.N; c++) {
      const x = (c % m.W) - (d.c % m.W),
        y = ((c / m.W) | 0) - ((d.c / m.W) | 0),
        along = x * dx + y * dy,
        off = Math.abs(x * dy - y * dx);
      if (along <= 0 || off > along || along + off * 2 >= d0 || !PC.mountable(m, d.k, c) || this.devs.some(q => q.c === c)) continue;
      d0 = along + off * 2;
      best = c;
    }
    if (best < 0) return sfx('no');
    this.fresh = this.turned = false;
    this.shift(d, best);
    this.settle(d);
  }
  cancel() {
    // un secondo dito vuol dire che si voleva muovere la vista: il gesto appena iniziato si annulla
    if (this.fresh || this.turned) this.undo();
    this.fresh = this.turned = false;
  }
  miss(c) {
    const m = this.L.m,
      k = this.kind;
    if (this.sel >= 0) {
      this.sel = -1;
      return this.refresh();
    }
    if (c < 0) return;
    if (!k)
      return say(
        KS.some(q => this.left(q) > 0)
          ? 'Scegli prima un dispositivo dal furgone.'
          : 'Li hai montati tutti. Trascina un dispositivo per spostarlo, o toccalo per girarlo e toglierlo.'
      );
    if (m.solid[c] && m.ch[c] !== '#') return;
    sfx('no');
    say(
      m.ch[c] === '#' && k !== 'contact'
        ? 'Tocca il pavimento, accanto al muro.'
        : k === 'contact'
          ? 'Il contatto va su una porta o su un ingresso.'
          : m.ch[c] === '+' || m.ch[c] === 'E'
            ? 'Sulle porte vanno solo i contatti.'
            : m.ban[c]
              ? 'Zona tratteggiata: qui il cliente non vuole fori nei muri.'
              : k === 'mat'
                ? 'Qui il tappeto non ci sta.'
                : 'Serve un muro accanto per montarlo.'
    );
  }
  hover(c, p) {
    const i = pickDevice(this.devs, p, 14),
      grip = onGrip(this.L.m, this.devs[this.sel], p, 16);
    $('cv').style.cursor = grip || i >= 0 ? 'grab' : this.ghost ? 'copy' : '';
    if (i >= 0) c = this.devs[i].c;
    if (c === this.hot) return;
    this.hot = c;
    this.aim();
    if (!grip && i < 0) $('cv').style.cursor = this.ghost ? 'copy' : '';
  }
  key(k, e) {
    if ((e.ctrlKey || e.metaKey) && k === 'z') return (this.undo(), true);
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const kd = KS.find(q => KIND[q].key === k);
    if (kd) {
      if (this.left(kd) > 0) {
        this.kind = kd;
        this.sel = -1;
        this.refresh();
        this.info(kd, 2600);
      }
      return true;
    }
    if (k === 'q' || k === 'e') return (this.turn(k === 'q' ? -1 : 1), true);
    if (k === 'Delete' || k === 'Backspace') return (this.remove(), true);
    if (k === 'n') return (this.sleep(), true);
    if (k === 'Escape' && (this.sel >= 0 || this.cursor >= 0)) {
      this.sel = this.cursor = -1;
      return (this.refresh(), true);
    }
    if (k.startsWith('Arrow')) {
      const m = this.L.m,
        [dx, dy] = snapStep((k === 'ArrowRight') - (k === 'ArrowLeft'), (k === 'ArrowDown') - (k === 'ArrowUp'));
      if (e.shiftKey) return (this.nudge(dx, dy), true);
      if (this.cursor < 0) this.cursor = this.hot >= 0 ? this.hot : (m.H >> 1) * m.W + (m.W >> 1);
      else
        this.cursor =
          Math.min(m.H - 1, Math.max(0, ((this.cursor / m.W) | 0) + dy)) * m.W + Math.min(m.W - 1, Math.max(0, (this.cursor % m.W) + dx));
      return (this.aim(), true);
    }
    if (k === 'Enter' && this.cursor >= 0) {
      if (!this.put(this.cursor)) this.miss(this.cursor);
      return true;
    }
    return false;
  }
  sleep() {
    if (this.devs.length) setScene(new Night(this.L, this.devs, { catT: this.catT, hints: this.hints }));
  }

  frame(dt, t) {
    this.catT += dt * CAT_PACE;
    this.night = calm() ? 0 : Math.max(0, this.night - dt / 0.9);
    const L = this.L,
      d = this.devs[this.sel],
      st = {
        t,
        night: this.night,
        devs: this.devs,
        sel: this.sel,
        nums: true,
        plan: true,
        loop: L.loop,
        ghost: this.ghost,
        hint: this.mark,
        cov: this.cov,
        cursor: this.cursor,
        grip: this.night < 0.5 && gripOf(L.m, d),
        cat: walkCat(L, this.catT, this),
        phase: calm() ? P / 4 : t * 1.6
      };
    if (this.trail && this.night < 0.5) {
      st.trail = this.trail;
      st.trailDash = true;
    }
    const cam = d && !PC.isTrip(d.k) && d.k !== 'pir' && this.night < 0.5 ? this.sel : -1;
    st.feed = feedRect(cam, cam >= 0 ? `Dispositivo ${cam + 1}, anteprima` : '');
    st.after = s => feedFrame(s);
    return st;
  }
}
