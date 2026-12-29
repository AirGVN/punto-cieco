/* Verifica una candidatura arrivata come issue e aggiorna la classifica. Chiamato da .github/workflows/classifica.yml.
   Testo, autore e data arrivano da variabili d'ambiente: non passano mai dalla shell. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as R from '../src/rules.js';

export function run({ body, user, at, dir }) {
  const m = /\b([DE]1\.[0-9W]{7,8}\.[0-9a-z-]{4,6900})\b/.exec(body || '');
  if (!m) throw new Error('nel messaggio non c’è un codice di gioco');
  if (!/^[A-Za-z0-9-]{1,39}(\[bot\])?$/.test(user)) throw new Error('nome utente non valido');
  const now = new Date(at);
  if (isNaN(now)) throw new Error('data mancante');
  const v = R.verify(m[1], now),
    file = path.join(dir, v.board, v.id + '.json');
  let list = [];
  try {
    list = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {}
  const row =
      v.board === 'daily'
        ? { name: user, cost: v.cost, e: v.e, at: now.toISOString() }
        : { name: user, points: v.points, stages: v.stages, at: now.toISOString() },
    r = R.insert(list, row);
  if (r.kept) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '[\n' + r.list.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
  }
  return { ...v, ...r };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let msg;
  try {
    const r = run({
        body: process.env.ISSUE_BODY,
        user: process.env.ISSUE_USER,
        at: process.env.ISSUE_AT,
        dir: process.argv[2] || 'classifica'
      }),
      what = r.board === 'daily' ? `€${r.cost}, riconosciuta al ${r.e}%` : `${r.points} punti in ${r.stages} edifici`;
    msg = r.kept
      ? `Verificato: ${what}. Sei in posizione **${r.rank}**.`
      : `Verificato: ${what}. Resta in classifica il tuo risultato migliore, in posizione **${r.rank}**.`;
  } catch (e) {
    msg = `Non accettato: ${e.message}.`;
  }
  fs.writeFileSync('risposta.md', msg + '\n');
  console.log(msg);
}
