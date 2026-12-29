/* Registro dei traguardi. Ogni voce ha una condizione semplice, controllata dopo gli eventi che la riguardano. */
import { save, persist } from './store.js';
import { levels, lessonMaps } from './content.js';
import { say, sfx } from './ui.js';

export const BADGES = {
  prima: ['Colta sul fatto', 'Ferma la ladra per la prima volta.'],
  scuola: ['Patentino', 'Finisci tutte le lezioni.'],
  sotto: ['Meglio della macchina', 'Spendi meno del progettista automatico.'],
  tutti: ['Portafoglio clienti', 'Porta a termine tutti gli incarichi.'],
  tre: ['Tre di notte', 'Fatti svegliare dal gatto.'],
  solo: ['Un occhio basta', 'Fermala con un dispositivo solo, fuori dalla scuola.'],
  ombra: ['Mai stato qui', 'Esci con il bottino e identificazione a zero.'],
  gemella: ['Gemella', 'Esci con al massimo tre punti percentuali più di lei.'],
  fusa: ['Diplomazia', 'Accarezza un gatto durante un’infiltrazione.'],
  dieci: ['Straordinari', 'Difendi dieci edifici in un turno infinito.'],
  settimana: ['Abbonamento', 'Difendi l’edificio del giorno in sette giorni diversi.'],
  casa: ['Geometra', 'Collauda una pianta disegnata da te.']
};
export function award(id) {
  if (save.badges[id] || !BADGES[id]) return;
  save.badges[id] = Date.now();
  persist();
  setTimeout(() => {
    say(`Traguardo: ${BADGES[id][0]}`, 3800);
    sfx('loot');
  }, 1500);
}
export function audit() {
  if (levels.every(l => save.blue[l.id])) award('tutti');
  if (lessonMaps.every(l => save.lessons[l.id])) award('scuola');
  if (Object.keys(save.days).length >= 7) award('settimana');
}
