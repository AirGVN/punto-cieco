/* Avvio, menu principale e indirizzi (#incarichi, #incarico-villa, #oggi, #sfida=…). */
import * as PC from './engine.js';
import * as R from './rules.js';
import { levels, lessonMaps, red } from './content.js';
import { save, settings } from './store.js';
import { $, dialog, esc, euro, icon, say, today } from './ui.js';
import * as audio from './audio.js';
import { pages } from './pages.js';
import { board, closeTable, lerp, makeBoard, state } from './core.js';
import { leaveTo, openDare, openDay, openLesson, openLevel, openRaid, openRun, openYard, newRun, quit, weekRun } from './flow.js';

const query = new URLSearchParams(location.search);
document.documentElement.classList.toggle('embed', query.has('embed'));
document.documentElement.classList.toggle('calm', settings.calm);
audio.volumes(settings.music, settings.sfx);

/* ---------- menu principale ---------- */
function menu() {
  const n = today(),
    w = R.weekOf(n),
    run = save.run,
    open = run && !run.over && (run.n > 1 || run.lives < 3) && (!run.ranked || run.week === w),
    done = levels.filter(l => save.blue[l.id]).length,
    next = levels.find(l => !save.blue[l.id]),
    school = lessonMaps.filter(l => save.lessons[l.id]).length,
    fresh = !school && !done,
    day = save.days[n],
    item = (href, t, d, big) => `<li><a href="#${href}"${big ? ' class="big"' : ''}><b>${t}</b><span>${d}</span></a></li>`;
  $('nav').innerHTML = [
    fresh
      ? item('lezione-cono', 'Comincia', 'la prima lezione dura un minuto', true)
      : open
        ? item(run.ranked ? 'turno' : 'riprendi', 'Riprendi il turno', `edificio ${run.n}, ${run.points} punti`, true)
        : next
          ? item('incarico-' + next.id, 'Continua', next.name, true)
          : item('oggi', 'Edificio di oggi', day ? `difeso con ${euro(day.cost)}` : 'ancora da difendere', true),
    item('oggi', 'Edificio di oggi', day ? `difeso con ${euro(day.cost)}` : 'uguale per tutti'),
    item('incarichi', 'Incarichi', `${done} su ${levels.length}`),
    item('infiltrati', 'Infiltrati', `${red.filter(l => save.red[l.id]).length} su ${red.length}`),
    item('turno', 'Turno infinito', save.best[w] ? `${save.best[w].points} punti questa settimana` : 'finché reggi'),
    item('cantiere', 'Cantiere', 'disegna una pianta tua'),
    item('gare', 'Classifiche', 'oggi e questa settimana'),
    item('scuola', 'Scuola', school ? `${school} su ${lessonMaps.length}` : 'sensori e regole')
  ]
    .filter((h, i, a) => i === 0 || h.split('"')[1] !== a[0].split('"')[1])
    .join('');
}

/* sullo sfondo una partita vera si gioca da sola, di giorno e di notte */
const hero = makeBoard($('hcv'), { bg: '#ffce1f', nbg: '#0a2027', dpr: 1.5 }),
  show = (() => {
    const l = levels.find(x => x.id === 'museo'),
      m = PC.parse(l.map),
      devs = red.find(x => x.id === 'museo').devs.map(([k, c, a, o]) => ({ k, c, a, o })),
      r = PC.burgle(m, devs);
    return {
      m,
      devs,
      steps: r.steps,
      loop: PC.catLoop(m, l.cat),
      grab: m.loots.find(q => [1, -1, m.W, -m.W].includes(q - r.steps.find(s => s.grab).c))
    };
  })();
hero.setMap(show.m, 'museo');
let raf = 0,
  last = 0,
  clock = 0,
  night = 0,
  catT = 0,
  mx = 0;
addEventListener('pointermove', e => (mx = e.clientX / innerWidth - 0.5), { passive: true });
function fitHero() {
  const w = $('title').clientWidth,
    h = $('title').clientHeight;
  if (!w || !h) return;
  const nav = $('nav').getBoundingClientRect(),
    head = $('title').querySelector('header').getBoundingClientRect(),
    top = $('title').getBoundingClientRect().top;
  hero.resize(
    w,
    h,
    w > 760
      ? [h * 0.1, 34, h * 0.1, Math.min(w * 0.55, Math.max(nav.right, head.right) + 10)]
      : [head.bottom - top + 6, 6, h - (nav.top - top) + 6, 6]
  );
}
new ResizeObserver(fitHero).observe($('title'));
function heroFrame(ts) {
  if ($('title').hidden || state.open) return (raf = 0);
  raf = requestAnimationFrame(heroFrame);
  const dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  if (!hero.w) return;
  const { steps, loop, m, devs, grab } = show,
    dayT = 5,
    dur = dayT + steps.length * PC.STEP + 2.5,
    t = ts / 1000,
    still = settings.calm;
  clock = still ? dayT + steps.length * PC.STEP * 0.3 : (clock + dt) % dur;
  const tau = (clock - dayT) / PC.STEP,
    dusk = clock > dayT - 1.2 && clock < dur - 1.2;
  night = still ? 1 : night + ((dusk ? 1 : 0) - night) * Math.min(1, dt * 3.5);
  $('title').classList.toggle('night', night > 0.5);
  if (!still) catT += (dt / PC.STEP) * 0.42;
  if (hero.goal) hero.goal.yaw = still ? 0.1 : Math.sin(t * 0.16) * 0.2 + mx * 0.12;
  const W = m.W,
    i = Math.floor(catT) % loop.length,
    a = loop[i],
    b = loop[(i + 1) % loop.length],
    f = catT % 1,
    st = {
      t,
      still,
      night,
      devs,
      phase: steps[0].p + tau,
      bare: true,
      cat: { x: lerp(a % W, b % W, f) + 0.5, y: lerp((a / W) | 0, (b / W) | 0, f) + 0.5, face: 1, walk: catT * 1.2 }
    };
  if (tau > 0 && tau < steps.length - 1) {
    const k = Math.floor(tau),
      g = tau - k,
      p = steps[k],
      q = steps[k + 1];
    st.thief = {
      x: lerp(p.c % W, q.c % W, g) + 0.5,
      y: lerp((p.c / W) | 0, (q.c / W) | 0, g) + 0.5,
      face: 1,
      walk: tau,
      still: p.c === q.c,
      bag: p.loot
    };
    if (p.loot) st.taken = grab;
  } else if (tau >= steps.length - 1 && night > 0.4) st.taken = grab;
  hero.draw(st);
}

/* ---------- indirizzi ---------- */
const OLD = new Map([
  ['daily', 'oggi'],
  ['endless', 'turno']
]); // nomi usati dai primi incorporamenti
function leaveTable() {
  if (state.open) {
    $('dlg').open && $('dlg').close();
    quit();
    return true;
  }
}
function route() {
  let h = (location.hash || '#').slice(1);
  h = OLD.get(h) || h;
  if (state.open && !/^(incarico|lezione|infiltrati|giorno)-|^(oggi|turno|riprendi|cantiere|sfida=)/.test(h)) {
    closeTable(); // tasto Indietro durante una partita
  }
  const [, kind, id] = /^(incarico|lezione|infiltrati|giorno)-([a-z0-9-]{3,12})$/.exec(h) || [];
  if (kind === 'incarico' && levels.some(l => l.id === id)) return openLevel(id);
  if (kind === 'lezione' && lessonMaps.some(l => l.id === id)) return openLesson(id);
  if (kind === 'infiltrati' && red.some(l => l.id === id)) return openRaid(id);
  if (kind === 'giorno' && R.validDay(id)) return openDay(id);
  if (h === 'oggi') return openDay(today());
  if (h === 'turno') return weekRun();
  if (h === 'turno-libero' || h === 'riprendi') return openRun(save.run && !save.run.ranked && !save.run.over ? save.run : newRun(null));
  if (h === 'cantiere') return openYard();
  if (h.startsWith('sfida=')) {
    let ok = false;
    try {
      ok = openDare(decodeURIComponent(h.slice(6)));
    } catch (e) {
      /* sequenza percentuale malformata */
    }
    if (ok) return;
    history.replaceState(null, '', '#');
    h = '';
    if (state.open) closeTable();
    dialog(
      '<h3>Questa sfida non si apre</h3><p>Il link è incompleto o rovinato. Fattelo rimandare per intero.</p><div class="row"><button class="btn k" data-close>Va bene</button></div>'
    );
  }
  const p = Object.prototype.hasOwnProperty.call(pages, h) ? pages[h] : null;
  audio.setMode('day');
  $('title').hidden = !!p;
  $('page').hidden = !p;
  document.title = p ? p.title + ' · Punto cieco' : 'Punto cieco';
  if (p) {
    $('page').className = p.dark ? 'dark' : '';
    $('page').innerHTML =
      `<header class="ph"><a class="ic" href="#" aria-label="Menu principale">${icon('back')}</a><h1>${esc(p.title)}</h1></header><div class="pb">${p.html()}</div>`;
    if (p.ready) p.ready($('page'));
    $('page').scrollTop = 0;
    return;
  }
  menu();
  fitHero();
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(heroFrame);
  }
}
addEventListener('hashchange', route);
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !state.open && !$('dlg').open && !$('page').hidden) location.hash = '';
});

/* ---------- pausa ---------- */
$('back').innerHTML = icon('menu');
$('back').onclick = () => {
  const L = state.scene && state.scene.L,
    p = dialog(
      `<h3>Pausa</h3><nav class="pause"><button data-close>Riprendi</button>${L && L.title && state.scene.devs ? '<button id="p1">Ricomincia da capo</button>' : ''}<button id="p2">Comandi e sensori</button><button id="p3">${settings.music || settings.sfx ? 'Spegni l’audio' : 'Accendi l’audio'}</button><button id="p4">${leaveTo ? 'Torna a ' + esc(pages[leaveTo] ? pages[leaveTo].title.toLowerCase() : 'cantiere') : 'Menu principale'}</button></nav>`
    );
  if ($('p1'))
    $('p1').onclick = () => {
      p.close();
      const s = state.scene;
      if (s.again) return s.again();
      if (s.L.run) return say('In un turno non si torna indietro.');
      delete save.plans[s.L.key];
      route();
    };
  $('p2').onclick = () => {
    dialog(
      `<h3>Comandi e sensori</h3><div class="scroll">${pages.scuola
        .html()
        .split('<h2>Che cosa')[1]
        .replace(/^[^>]*<\/h2>/, '')}</div><div class="row"><button class="btn k" data-close>Chiudi</button></div>`
    );
    import('./ui.js').then(u => u.icons($('dlg')));
  };
  $('p3').onclick = () => {
    const off = settings.music || settings.sfx;
    settings.music = off ? 0 : 0.6;
    settings.sfx = off ? 0 : 0.8;
    audio.volumes(settings.music, settings.sfx);
    p.close();
  };
  $('p4').onclick = () => {
    p.close();
    leaveTable();
  };
};

$('foot').innerHTML =
  `<span>Un gioco di <a href="https://github.com/AirGVN" target="_blank" rel="noopener noreferrer">AirGVN</a></span><a href="https://github.com/${esc(window.PC_CONFIG.repo)}" target="_blank" rel="noopener noreferrer">Codice su GitHub</a><a href="#crediti">Crediti</a><a href="#registro">Registro</a><a href="#impostazioni">Impostazioni</a>`;
if (window.PC_CONFIG.beta) {
  $('title').querySelector('h1').insertAdjacentHTML('beforeend', ' <small>beta</small>');
  $('foot').insertAdjacentHTML('afterbegin', `<span>Versione di prova ${esc(window.PC_CONFIG.beta)}</span>`);
}
document.fonts.ready.then(fitHero);
addEventListener('pointerdown', () => audio.init(), { once: true });
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.PC_TEST = { state, board, save, PC, R, levels, red };

const play = query.get('play');
if (play && /^[a-z-]{3,24}$/.test(play) && !location.hash) {
  const h = OLD.get(play) || (levels.some(l => l.id === play) ? 'incarico-' + play : play);
  history.replaceState(null, '', location.pathname + location.search + '#' + h);
}
route();
if (location.protocol === 'https:' && 'serviceWorker' in navigator && self === top && location.hostname.endsWith('.github.io'))
  navigator.serviceWorker.register('sw.js').catch(() => {});
