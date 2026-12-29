/* Piccoli attrezzi per l'interfaccia. Regola della casa: ogni testo che non è nostro passa da esc(). */
import * as R from './rules.js';
import { KIND } from './engine.js';
import { device } from './render2d.js';
import * as audio from './audio.js';
import { settings } from './store.js';

export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt(0) + ';');
export const sfx = n => audio.play(n);
export const calm = () => settings.calm;
export const buzz = p => {
  if (settings.vibe && navigator.vibrate) navigator.vibrate(p);
};
export const today = () => R.dayOf(new Date());
export const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
export const euro = n => '€' + n;
const MONTHS = 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
export const dateIt = d => {
  const [y, m, g] = d.split('-').map(Number);
  return `${g} ${MONTHS[m - 1]} ${y}`;
};
const PATHS = {
  back: 'M15 5l-7 7 7 7',
  menu: 'M5 7h14M5 12h14M5 17h14',
  left: 'M5 5v5h5M5.5 10a7.5 7.5 0 117 10',
  right: 'M19 5v5h-5M18.5 10a7.5 7.5 0 10-7 10',
  bin: 'M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7',
  undo: 'M8 6L4 10l4 4M4 10h10a5 5 0 010 10h-3',
  bulb: 'M9.500 17.500h5M10.500 20.500h3M12 3.500a5.800 5.800 0 00-3.300 10.500c.6.500.8 1 .8 1.700h5c0-.7.2-1.200.8-1.700A5.800 5.800 0 0012 3.500z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  top: 'M4 4h16v16H4zM4 12h16M12 4v16',
  iso: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.500',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  close: 'M6 6l12 12M18 6L6 18',
  lock: 'M7 11V8a5 5 0 0110 0v3M5.500 11h13v9h-13z',
  out: 'M14 4h6v6M20 4l-9 9M17 14v6H4V7h6'
};
export const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n]}"/></svg>`;
export const pips = n =>
  `<span class="pips" role="img" aria-label="${n} su 3">${[1, 2, 3].map(i => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
export function icons(root) {
  root.querySelectorAll('canvas[data-k]').forEach(c => {
    const g = c.getContext('2d');
    g.clearRect(0, 0, 104, 104);
    device(g, { k: c.dataset.k, a: -25 }, 50, 52, 31);
  });
}
export const kindIcon = k => `<canvas width="104" height="104" data-k="${k}" aria-hidden="true"></canvas>`;

export function say(text, ms = 2600) {
  const e = $('say');
  clearTimeout(say.t);
  e.hidden = !text;
  e.textContent = text || '';
  if (text && ms) say.t = setTimeout(() => (e.hidden = true), ms);
}
export function copy(text, button) {
  const old = button.textContent,
    done = m => {
      button.textContent = m;
      setTimeout(() => (button.textContent = old), 1600);
    };
  const ok = navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject();
  ok.then(
    () => done('Copiato'),
    () =>
      dialog(
        `<h3>Copia a mano</h3><textarea class="field" rows="4" readonly>${esc(text)}</textarea><div class="row"><button class="btn" data-close>Chiudi</button></div>`
      )
  );
}
/* finestra di dialogo: html già sicuro, ritorna l'elemento per agganciare i comandi */
export function dialog(html, onclose) {
  const d = $('dlg');
  if (d.open) d.close();
  dispatchEvent(new Event('blur')); // lascia i tasti e le dita ancora premuti
  d.innerHTML = html;
  d.onclose = () => onclose && onclose();
  d.onclick = e => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  };
  d.showModal();
  return d;
}
/* scheda di un dispositivo: usata nel manuale e sul vassoio */
export const SHEET = {
  fix: ['La base di ogni impianto.', 'Vede sette caselle in un cono di 75°. Riconosce meglio da vicino, e non vede nulla sotto di sé.'],
  wide: ['Larga ma miope.', 'Apre 125° e arriva a cinque caselle. Rende negli atri e agli incroci.'],
  ptz: ['Fa scena.', 'Arriva lontano ma guarda un punto alla volta. La ladra conosce il ciclo e aspetta.'],
  pir: ['Sente il calore che si muove.', 'Copre tutto attorno a sé, a corto raggio. Sente anche il gatto: mai sulla sua ronda.'],
  contact: ['Va su porte e ingressi.', 'Scatta a ogni passaggio, all’andata e al ritorno. Non ha punti ciechi.'],
  beam: ['Una riga da parete a parete.', 'Scatta quando qualcuno la attraversa. È alta quanto basta perché il gatto ci passi sotto.'],
  mat: ['Si posa ovunque, anche vicino al bottino.', 'Copre una casella sola e scatta quando la si pesta. Il gatto la pesta volentieri.']
};
export const sheet = k => `<b>${KIND[k].name}, ${euro(KIND[k].cost)}</b><span>${SHEET[k][0]} ${SHEET[k][1]}</span>`;
