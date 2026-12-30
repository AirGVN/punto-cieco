/* Le pagine del menu. Ognuna è una funzione che riempie #page e, se serve, aggancia i comandi. */
import * as R from './rules.js';
import * as PC from './engine.js';
import { chapters, levels, red } from './content.js';
import { lessons } from './lessons.js';
import { BADGES } from './badges.js';
import { save, settings, persistSettings, wipe } from './store.js';
import { $, dateIt, dialog, esc, euro, icons, kindIcon, pips, plural, SHEET, today } from './ui.js';
import * as audio from './audio.js';
import * as scores from './scores.js';
import { fillRank } from './rank.js';
import { Board3D, supported } from './render3d.js';
import { thumb } from './render2d.js';
import { openDay, openRun, newRun } from './flow.js';

const { KIND } = PC;
const card = (href, id, name, sub, stars, night) =>
  `<a class="lv" href="#${href}" data-map="${id}"${night ? ' data-night' : ''}><span class="pl"><canvas width="560" height="350"></canvas></span><b>${esc(name)}</b><span class="meta"><span>${esc(sub)}</span>${stars === null ? '' : pips(stars)}</span></a>`;

/* miniature: un solo plastico fuori scena che posa per tutte, una alla volta */
let studio;
const posed = new Map(),
  dev = ([k, c, a, o]) => ({ k, c, a, o });
function thumbs(root) {
  const list = [...root.querySelectorAll('[data-map]')];
  const next = () => {
    const b = list.shift();
    if (!b || !b.isConnected) return;
    const id = b.dataset.map,
      night = 'night' in b.dataset,
      key = id + night,
      out = b.querySelector('canvas').getContext('2d');
    if (posed.has(key)) {
      out.drawImage(posed.get(key), 0, 0);
      return next();
    }
    const src = levels.find(l => l.id === id) || lessons.find(l => l.id === id),
      m = PC.parse(src.map);
    if (studio === undefined)
      try {
        studio = supported ? new Board3D(document.createElement('canvas'), { off: true, dpr: 1, bg: '#e8ebe9', nbg: '#0d2932' }) : null;
      } catch (e) {
        studio = null;
      }
    if (!studio) {
      thumb(b.querySelector('canvas'), m, night, 280);
      return next();
    }
    studio.setMap(m, id);
    studio.resize(560, 350, [22, 26, 22, 26]);
    studio.draw({
      t: 1,
      still: true,
      night: night ? 1 : 0,
      devs: night
        ? red.find(l => l.id === id).devs.map(dev)
        : src.vero
          ? (id === 'rotanti' ? src.sol.map(([, c, a]) => ['ptz', c, a]) : src.sol).map(dev)
          : [],
      phase: 4,
      bare: true
    });
    const c = document.createElement('canvas');
    c.width = 560;
    c.height = 350;
    c.getContext('2d').drawImage(studio.glc, 0, 0, 560, 350);
    posed.set(key, c);
    out.drawImage(c, 0, 0);
    setTimeout(next, 12);
  };
  setTimeout(next, 40);
}

export const pages = {
  scuola: {
    title: 'Scuola',
    html: () => `<p class="lead">Sette lezioni da un minuto. Ognuna spiega un sensore nel gioco e racconta come funziona davvero.</p><div class="grid">${lessons.map(l => card('lezione-' + l.id, l.id, `${l.n}. ${l.name}`, save.lessons[l.id] ? 'Fatta' : 'Da fare', null)).join('')}</div><h2>Che cosa c’è nel furgone</h2><div class="man">${Object.keys(
      KIND
    )
      .map(k => `<div>${kindIcon(k)}<h3>${KIND[k].name}, ${euro(KIND[k].cost)}</h3><p>${SHEET[k][0]} ${SHEET[k][1]}</p></div>`)
      .join('')}</div>
      <h2>Regole</h2><dl class="rules"><div><dt>Identificazione</dt><dd>Ogni passo sotto un sensore la fa salire. A 100% scatta l’allarme.</dd></div><div><dt>Lei non sbaglia strada</dt><dd>Prova ogni percorso, ogni attesa e ogni fase delle rotanti, andata e ritorno. Se passa, il buco c’era.</dd></div><div><dt>Che cosa blocca la vista</dt><dd>Muri, porte, scaffali e rack. Vetri, tavoli e divani no.</dd></div><div><dt>Zona tratteggiata</dt><dd>Attorno al bottino il cliente non vuole fori nei muri. Solo i tappeti si possono posare lì.</dd></div><div><dt>Tronchese</dt><dd>In alcuni incarichi lei acceca il dispositivo più scomodo. Quello che resta deve bastare.</dd></div></dl>
      <h2>Comandi</h2><div class="split"><dl class="keys"><dt>1 … 7</dt><dd>scegli il dispositivo</dd><dt>Frecce, Invio</dt><dd>muovi il cursore e monta</dd><dt>Trascina un dispositivo</dt><dd>spostalo</dd><dt>Pallino blu, Q ed E</dt><dd>giralo</dd><dt>Maiusc e frecce</dt><dd>spostalo da tastiera</dd><dt>Canc</dt><dd>togli</dd><dt>Ctrl Z</dt><dd>annulla</dd><dt>N</dt><dd>fai notte</dd></dl><dl class="keys"><dt>Trascina</dt><dd>gira attorno al plastico</dd><dt>Rotella, pizzico</dt><dd>avvicina e allontana</dd><dt>Maiusc e trascina</dt><dd>sposta la vista</dd><dt>, e .</dt><dd>ruota la vista</dd><dt>T</dt><dd>vista dall’alto</dd><dt>0</dt><dd>rimetti a posto la vista</dd></dl><dl class="keys"><dt>Infiltrati, dito</dt><dd>trascina per camminare, tocca un punto per andarci</dd><dt>Infiltrati, mouse</dt><dd>clicca un punto, o tieni premuto per seguire il puntatore</dd><dt>Infiltrati, tastiera</dt><dd>frecce o WASD</dd></dl></div>`,
    ready: p => (thumbs(p), icons(p))
  },
  incarichi: {
    title: 'Incarichi',
    html: () => {
      const n = levels.filter(l => save.blue[l.id]).length,
        s = levels.reduce((a, l) => a + (save.blue[l.id] ? save.blue[l.id].pips : 0), 0);
      return `<p class="lead">Sedici clienti, sedici piante disegnate a mano. ${n ? `Ne hai chiusi ${n}, con ${s} tacche su ${levels.length * 3}.` : 'Tre tacche se spendi quanto il progettista automatico, o meno.'}</p>${chapters
        .map(
          c =>
            `<h2>${c.name}</h2><div class="grid">${c.ids
              .map(id => {
                const l = levels.find(x => x.id === id),
                  b = save.blue[id];
                return card('incarico-' + id, id, l.name, b ? `${euro(b.cost)} spesi` : l.client, b ? b.pips : 0);
              })
              .join('')}</div>`
        )
        .join('')}`;
    },
    ready: thumbs
  },
  infiltrati: {
    title: 'Infiltrati',
    dark: true,
    html: () =>
      `<p class="lead">Dall’altra parte dell’obiettivo. Muoviti dal vivo tra i coni di luce, prendi il bottino, torna fuori. Accanto a ogni edificio c’è il risultato di lei.</p><div class="grid">${red
        .map(l => {
          const s = save.red[l.id];
          return card(
            'infiltrati-' + l.id,
            l.id,
            l.name,
            s ? `tu ${Math.round(s.e)}%, lei ${Math.round(l.opt)}%` : `lei ci riesce con ${Math.round(l.opt)}%`,
            s ? s.pips : 0,
            true
          );
        })
        .join('')}</div>`,
    ready: thumbs
  },
  gare: {
    title: 'Classifiche',
    html: () => {
      const n = today(),
        w = R.weekOf(n),
        d = save.days[n],
        b = save.best[w],
        r = save.run,
        on = r && !r.over && (r.n > 1 || r.lives < 3);
      return `<div class="split"><div><h2>Edificio del giorno</h2><p>Un codice, un edificio, identico per chiunque. Cambia a mezzanotte, ora italiana.</p><p class="code">PC-${n.replace(/-/g, '')}</p><p>${d ? `Difeso con ${euro(d.cost)}, riconosciuta al ${d.e}%.` : 'Oggi non l’hai ancora difeso.'}</p><div class="row"><a class="btn k" href="#oggi">${d ? 'Rigioca' : 'Gioca'}</a><label>Un altro giorno <input class="field" id="date" type="date" min="${R.START}" max="${n}" value="${n}"></label><button class="btn" id="godate">Apri</button></div></div><div><h3>Classifica di oggi</h3><ol class="lb" id="lb1"></ol></div></div>
      <div class="split"><div><h2>Turno infinito</h2><p>Edifici sempre nuovi e budget sempre più stretto. Tre notti storte e il turno finisce. La sequenza è la stessa per tutti fino a domenica.</p><p class="code">${w}</p><p>${b ? `Il tuo migliore: ${b.points} punti, ${plural(b.stages, 'edificio', 'edifici')}.` : 'Questa settimana non hai ancora giocato.'}${on ? ` Hai un turno aperto all’edificio ${r.n}.` : ''}</p><div class="row"><a class="btn k" href="#turno">${on && r.ranked && r.week === w ? 'Riprendi' : 'Comincia'}</a><button class="btn" id="free">Turno libero</button></div></div><div><h3>Questa settimana</h3><ol class="lb" id="lb2"></ol></div></div>
      <p class="fine">In classifica entra la soluzione, non il punteggio: ogni risultato viene rigiocato da zero prima di essere accettato. A parità, resta davanti chi è arrivato prima.</p>`;
    },
    ready: () => {
      const n = today();
      fillRank($('lb1'), 'daily', n, 'Oggi non c’è ancora nessuno. Il primo posto è libero.');
      fillRank($('lb2'), 'endless', R.weekOf(n), 'Questa settimana non c’è ancora nessuno.');
      $('godate').onclick = () => openDay($('date').value);
      $('free').onclick = () => openRun(newRun(null));
    }
  },
  registro: {
    title: 'Registro',
    html: () => {
      const got = Object.keys(BADGES).filter(k => save.badges[k]).length;
      return `<dl class="stats"><div><dt>Notti</dt><dd>${save.nights}</dd></div><div><dt>Catture</dt><dd>${save.caught}</dd></div><div><dt>Gatti accarezzati</dt><dd>${save.cats}</dd></div><div><dt>Traguardi</dt><dd>${got} su ${Object.keys(BADGES).length}</dd></div></dl><ul class="badges">${Object.entries(
        BADGES
      )
        .map(
          ([k, [n, t]]) =>
            `<li class="${save.badges[k] ? 'got' : ''}"><b>${n}</b><span>${t}</span>${save.badges[k] ? `<small>${dateIt(R.dayOf(new Date(save.badges[k])))}</small>` : ''}</li>`
        )
        .join('')}</ul>`;
    }
  },
  impostazioni: {
    title: 'Impostazioni',
    html: () => {
      const slider = (id, t) =>
          `<label class="opt" for="s-${id}"><span>${t}</span><input type="range" id="s-${id}" min="0" max="1" step="0.05" value="${settings[id]}"></label>`,
        sw = (id, t, d) =>
          `<label class="opt" for="s-${id}"><span>${t}<small>${d}</small></span><input type="checkbox" role="switch" id="s-${id}"${settings[id] ? ' checked' : ''}></label>`;
      return `<div class="opts">${slider('music', 'Musica')}${slider('sfx', 'Effetti')}${sw('calm', 'Meno animazioni', 'Niente transizioni, lampi e movimenti di camera.')}${sw('feed', 'Monitor delle telecamere', 'Il riquadro con quello che vede l’obiettivo.')}${sw('light', 'Grafica leggera', 'Per telefoni e computer lenti. Vale dal prossimo avvio.')}${sw('vibe', 'Vibrazione', 'Sui telefoni che la supportano.')}</div><p class="fine">Progressi e impostazioni restano in questo browser. Il gioco non usa cookie e non raccoglie dati.</p><div class="row"><button class="btn" id="wipe">Cancella i progressi</button></div>`;
    },
    ready: () => {
      for (const k of ['music', 'sfx'])
        $('s-' + k).oninput = e => {
          settings[k] = +e.target.value;
          audio.volumes(settings.music, settings.sfx);
          persistSettings();
          if (k === 'sfx') audio.play('place');
          else audio.init();
        };
      for (const k of ['calm', 'feed', 'light', 'vibe'])
        $('s-' + k).onchange = e => {
          settings[k] = e.target.checked;
          document.documentElement.classList.toggle('calm', settings.calm);
          persistSettings();
        };
      $('wipe').onclick = () => {
        dialog(
          '<h3>Cancellare i progressi?</h3><p>Spariscono incarichi, record, traguardi e la bozza del cantiere. I risultati già in classifica restano.</p><div class="row"><button class="btn k" id="yes">Cancella</button><button class="btn" data-close>Annulla</button></div>'
        );
        $('yes').onclick = () => {
          wipe();
          $('dlg').close();
          location.hash = '';
        };
      };
    }
  },
  crediti: {
    title: 'Crediti',
    html: () =>
      `<dl class="credits"><div><dt>Un gioco di</dt><dd><a href="https://github.com/AirGVN" target="_blank" rel="noopener noreferrer">AirGVN</a></dd></div><div><dt>Codice, grafica e suoni</dt><dd>Scritti con Claude, di Anthropic</dd></div><div><dt>Carattere</dt><dd><a href="https://github.com/jpt/barlow" target="_blank" rel="noopener noreferrer">Barlow</a>, di Jeremy Tribby, licenza SIL Open Font</dd></div><div><dt>Codice sorgente</dt><dd><a href="${esc(scores.repo)}" target="_blank" rel="noopener noreferrer">${esc(scores.repo.replace('https://', ''))}</a></dd></div><div><dt>Diritti</dt><dd>Tutti riservati: si gioca e si incorpora gratis, non si copia e non si vende</dd></div><div><dt>Segnalare un problema</dt><dd><a href="${esc(scores.repo)}/issues" target="_blank" rel="noopener noreferrer">Apri una segnalazione</a></dd></div></dl><p class="fine">Modelli, luci e musica sono generati dal codice: non ci sono immagini, modelli o brani di terzi. I clienti sono inventati. Il gatto è ispirato a gatti veri.</p>`
  }
};
