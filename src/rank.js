/* Righe di classifica e finestra d'invio. */
import { NAME } from './rules.js';
import * as scores from './scores.js';
import { $, copy, dialog, esc, euro, plural } from './ui.js';

export const rankRow = (r, i) =>
  `<li${r.name === scores.myName() ? ' class="me"' : ''}><i>${i + 1}</i><span>${esc(r.name)}<small>${r.cost !== undefined ? `riconosciuta al ${r.e | 0}%` : plural(r.stages | 0, 'edificio', 'edifici')}</small></span><b>${r.cost !== undefined ? euro(r.cost | 0) : r.points | 0}</b></li>`;

export async function fillRank(ol, board, id, empty) {
  ol.innerHTML = '<li class="note">Carico la classifica…</li>';
  const l = await scores.load(board, id);
  if (!ol.isConnected) return;
  ol.innerHTML =
    l === null
      ? `<li class="note">Da qui la classifica non è raggiungibile. La trovi sulla <a href="${esc(scores.site)}" target="_blank" rel="noopener">versione web</a>.</li>`
      : l.length
        ? l.slice(0, 50).map(rankRow).join('')
        : `<li class="note">${esc(empty)}</li>`;
}
export function submit(payload, label) {
  if (scores.beta)
    return dialog(
      `<h3>${esc(label)}</h3><p>Questa è la versione di prova: da qui i punteggi non si inviano. La classifica resta quella del gioco vero.</p><div class="row"><button class="btn k" data-close>Va bene</button></div>`
    );
  if (scores.mode === 'api') {
    dialog(
      `<h3>${esc(label)}</h3><p>Il server rigioca la tua soluzione da zero e la mette in classifica se regge.</p><p><label for="nm">Il tuo nome</label><input class="field" id="nm" maxlength="16" autocomplete="nickname" value="${esc(scores.myName())}"></p><p id="sr" role="status"></p><div class="row"><button class="btn k" id="ok">Invia</button><button class="btn" data-close>Chiudi</button></div>`
    );
    $('ok').onclick = async () => {
      const n = $('nm').value.trim(),
        out = t => ($('sr').textContent = t);
      if (!NAME.test(n)) return out('Da 2 a 16 lettere, numeri, spazi, punto o trattino.');
      $('ok').disabled = true;
      out('Verifica in corso…');
      try {
        const r = await scores.send(payload, n);
        out(
          r.kept
            ? `Verificato: sei in posizione ${r.rank}.`
            : `Verificato, ma il tuo risultato migliore resta quello in posizione ${r.rank}.`
        );
      } catch (e) {
        out(e.message);
        $('ok').disabled = false;
      }
    };
    return;
  }
  const is = scores.issue(payload, label);
  dialog(
    `<h3>${esc(label)}</h3><p>Si apre GitHub con il messaggio già pronto: conferma con il pulsante verde. Una verifica automatica rigioca la soluzione e ti mette in classifica con il tuo nome GitHub, in circa un minuto.</p>${is.copy ? '<p>Il turno è lungo: copia prima il codice, poi incollalo nel messaggio.</p>' : ''}<p class="fine">Serve un account GitHub. Il messaggio è pubblico.</p><div class="row">${is.copy ? '<button class="btn" id="cpy">Copia il codice</button>' : ''}<a class="btn k" target="_blank" rel="noopener noreferrer" href="${esc(is.url)}">Apri GitHub</a><button class="btn" data-close>Chiudi</button></div>`
  );
  if (is.copy) $('cpy').onclick = () => copy(is.copy, $('cpy'));
}
