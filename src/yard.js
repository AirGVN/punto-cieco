/* Il cantiere: si disegna una pianta, il progettista automatico la risolve e ne fissa il budget. */
import * as PC from './engine.js';
import { save, persist } from './store.js';
import { $, copy, dialog, icon, say, sfx } from './ui.js';
import { board, dark, feedRect, meter, panel, state, title, walkCat } from './core.js';
import * as audio from './audio.js';
import { decodeMap, encodeMap } from './share.js';
import { award } from './badges.js';
import { make, openOwn } from './flow.js';

const TILES = [
  [
    'Struttura',
    [
      ['#', 'Muro'],
      ['G', 'Vetro'],
      ['+', 'Porta'],
      ['E', 'Ingresso'],
      ['$', 'Bottino'],
      ['cat', 'Tappa del gatto']
    ]
  ],
  [
    'Pavimenti',
    [
      ['.', 'Cemento'],
      [',', 'Parquet'],
      [':', 'Piastrelle'],
      ['_', 'Moquette']
    ]
  ],
  [
    'Arredi',
    [
      ['S', 'Scaffale'],
      ['R', 'Rack'],
      ['T', 'Tavolo'],
      ['C', 'Scrivania'],
      ['K', 'Bancone'],
      ['O', 'Divano'],
      ['B', 'Letto'],
      ['P', 'Pianta']
    ]
  ]
];
const STOCK = { fix: 6, wide: 3, ptz: 2, pir: 4, contact: 5, beam: 3, mat: 3 };
const empty = (W = 22, H = 14) => ({
  map: Array.from({ length: H }, (_, y) => (y && y < H - 1 ? '#' + '.'.repeat(W - 2) + '#' : '#'.repeat(W))),
  cat: []
});

export class Yard {
  constructor(d) {
    let src = d;
    if (!src && save.draft)
      try {
        src = decodeMap(save.draft);
      } catch (e) {
        /* bozza illeggibile: si riparte */
      }
    if (!src) src = PC.generate(7);
    this.map = src.map.slice();
    this.cats = (src.cat || []).slice();
    this.tile = '#';
    this.hot = -1;
    this.undoList = [];
    this.L = { loop: [] };
    this.catT = 0;
  }
  enter() {
    dark(false);
    audio.setMode('day');
    meter(null);
    feedRect(-1);
    title('Cantiere');
    $('cash').innerHTML = '';
    panel(
      `<h3>Disegna la pianta</h3><p>Scegli un elemento e trascina. Fuori dal plastico, trascinare gira la vista.</p><div class="row"><button class="btn k" id="e1">Collauda</button><button class="btn" id="e2">Pianta a caso</button><button class="btn" id="e3">Svuota</button></div><p id="est" role="status"></p><p class="who">Gli ingressi stanno sul perimetro. Due o più tappe fanno la ronda del gatto.</p><div class="row"><button class="btn" id="e5">Copia il codice</button><button class="btn" id="e6">Carica un codice</button></div>`
    );
    $('tray').innerHTML =
      `<div id="pal" role="toolbar" aria-label="Elementi">${TILES.map(([g, l]) => `<div role="group" aria-label="${g}">${l.map(([c, n]) => `<button data-t="${c}" aria-pressed="false">${n}</button>`).join('')}</div>`).join('')}</div><div id="acts"><button class="ic" id="un" aria-label="Annulla" title="Annulla (Ctrl Z)">${icon('undo')}</button></div>`;
    const mark = () =>
      $('pal')
        .querySelectorAll('button')
        .forEach(b => b.setAttribute('aria-pressed', b.dataset.t === this.tile));
    $('pal').onclick = e => {
      const b = e.target.closest('[data-t]');
      if (!b) return;
      this.tile = b.dataset.t;
      mark();
      sfx('click');
    };
    mark();
    $('un').onclick = () => this.undo();
    $('e1').onclick = () => this.test();
    $('e2').onclick = () => this.load(PC.generate(1000 + ((Math.random() * 1e6) | 0)));
    $('e3').onclick = () => this.load(empty());
    $('e5').onclick = () => copy(encodeMap({ map: this.map, cat: this.cats }), $('e5'));
    $('e6').onclick = () => this.ask();
    this.rebuild();
  }
  leave() {
    this.gone = true;
    save.draft = encodeMap({ map: this.map, cat: this.cats });
    persist();
  }
  ask() {
    dialog(
      `<h3>Carica una pianta</h3><p><label for="code">Incolla il codice che ti hanno mandato</label></p><textarea class="field" id="code" rows="4" spellcheck="false" maxlength="1200"></textarea><p id="cerr" role="alert"></p><div class="row"><button class="btn k" id="cok">Carica</button><button class="btn" data-close>Chiudi</button></div>`
    );
    $('cok').onclick = () => {
      try {
        this.load(decodeMap($('code').value));
        $('dlg').close();
        this.tell('Pianta caricata.');
      } catch (e) {
        $('cerr').textContent = 'Questo codice non funziona: ' + e.message + '.';
      }
    };
  }
  tell(t) {
    if ($('est')) $('est').textContent = t;
  }
  snap() {
    this.undoList.push([this.map.slice(), this.cats.slice()]);
    if (this.undoList.length > 60) this.undoList.shift();
  }
  undo() {
    const u = this.undoList.pop();
    if (!u) return;
    [this.map, this.cats] = u;
    sfx('remove');
    this.rebuild();
  }
  load(d) {
    this.snap();
    this.map = d.map.slice();
    this.cats = (d.cat || []).slice();
    this.rebuild();
  }
  rebuild() {
    const m = (this.m = PC.parse(this.map));
    this.cats = this.cats.filter(c => m.ch[c] && PC.isFloor(m.ch[c]));
    this.L = { m, loop: PC.catLoop(m, this.cats) };
    const same = board.m && board.w && board.m.W === m.W && board.m.H === m.H;
    board.setMap(m, 'x');
    if (same) {
      board.key = m;
      if (!board.gl) board.bake();
    } else {
      board.key = '';
      board.home();
      dispatchEvent(new Event('resize'));
    }
    $('un').disabled = !this.undoList.length;
  }
  press(c) {
    if (c < 0) return false;
    this.snap();
    this.paint(c, true);
    return true;
  }
  move(c) {
    this.paint(c);
  }
  hover(c) {
    this.hot = c;
  }
  cancel() {
    this.undo();
  }
  key(k, e) {
    if ((e.ctrlKey || e.metaKey) && k === 'z') return (this.undo(), true);
    return false;
  }
  paint(c, first) {
    if (c < 0) return;
    this.hot = c;
    const { W, H } = this.m,
      x = c % W,
      y = (c / W) | 0,
      edge = !x || !y || x === W - 1 || y === H - 1,
      t = this.tile;
    if (t === 'cat') {
      if (!first) return;
      const i = this.cats.indexOf(c);
      if (i >= 0) this.cats.splice(i, 1);
      else if (!PC.isFloor(this.m.ch[c])) return say('Il gatto cammina solo sul pavimento.');
      else if (this.cats.length >= 12) return say('Dodici tappe bastano anche per un gatto.');
      else this.cats.push(c);
      sfx('meow');
      return this.rebuild();
    }
    if (edge ? !'#E'.includes(t) : t === 'E') {
      if (first) {
        sfx('no');
        say(edge ? 'Sul perimetro solo muri e ingressi.' : 'Gli ingressi vanno sul perimetro.');
      }
      return;
    }
    if (this.map[y][x] === t) return;
    this.map[y] = this.map[y].slice(0, x) + t + this.map[y].slice(x + 1);
    sfx('turn');
    this.rebuild();
  }
  test() {
    const m = this.m,
      stop = !m.entries.length
        ? 'Serve almeno un ingresso.'
        : !m.loots.length
          ? 'Manca il bottino.'
          : m.loots.length > 4
            ? 'Al massimo quattro bottini.'
            : m.entries.length > 8
              ? 'Al massimo otto ingressi.'
              : this.cats.length === 1
                ? 'Al gatto servono almeno due tappe.'
                : this.cats.length && !this.L.loop.length
                  ? 'Il gatto non riesce a chiudere il giro tra le sue tappe.'
                  : !PC.burgle(m, [])
                    ? 'Nemmeno lei riesce a raggiungere il bottino: apri un passaggio.'
                    : '';
    if (stop) return this.tell(stop);
    const map = this.map.slice(),
      cat = this.cats.slice(),
      run = PC.designer(m, { allow: Object.keys(STOCK).filter(k => k !== 'ptz'), stock: STOCK, cat, iters: 9000, seed: 3 });
    $('e1').disabled = true;
    const step = () => {
      if (this.gone || state.scene !== this) return;
      const t = performance.now();
      let q;
      do q = run.next();
      while (!q.done && performance.now() - t < 14);
      if (!q.done) {
        this.tell(`Il progettista sta provando: ${Math.round((q.value.it / q.value.iters) * 100)}%`);
        return setTimeout(step, 0);
      }
      $('e1').disabled = false;
      const b = q.value;
      if (!b)
        return this.tell('Il progettista non trova una difesa nemmeno con un furgone pieno. Allunga il percorso o togli un ingresso.');
      let h = 0;
      for (const ch of map.join('')) h = (h * 31 + ch.charCodeAt(0)) | 0;
      award('casa');
      openOwn(
        make('own', {
          id: 'mia',
          map,
          cat: cat.length ? cat : null,
          cut: false,
          stock: STOCK,
          par: b.cost,
          sol: b.devs.map(d => [d.k, d.c, d.a]),
          key: 'x:' + h,
          theme: 'x',
          title: 'La tua pianta',
          sub: 'Cantiere',
          client: 'Pianta tua',
          brief: 'Il progettista ha trovato una difesa e ha fissato il budget. Riesci a spendere meno?'
        })
      );
    };
    step();
  }
  frame(dt, t) {
    this.catT += dt * 1.4;
    return {
      t,
      night: 0,
      devs: [],
      plan: true,
      loop: this.L.loop,
      cursor: this.hot,
      spots: this.cats,
      cat: this.L.m ? walkCat(this.L, this.catT, this) : null
    };
  }
}
