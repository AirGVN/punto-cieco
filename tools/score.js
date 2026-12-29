/* Verifica una candidatura arrivata come issue e aggiorna la classifica. Chiamato da .github/workflows/classifica.yml. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as R from '../src/rules.js';

/* una candidatura rifiutata è normale; qualunque altro errore deve fermare tutto, senza toccare i file */
export class Refused extends Error {}

function readBoard(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
  const list = JSON.parse(text);
  if (!Array.isArray(list) || list.some(r => !r || typeof r.name !== 'string')) throw new Error('classifica illeggibile: ' + file);
  return list;
}

export function run({ body, user, at, dir }) {
  const m = /(?:^|\s)([DE]1\.[0-9W]{7,8}\.[0-9a-z-]{4,6900})(?=\s|$)/.exec(String(body || '').slice(0, 20000));
  if (!m) throw new Refused('nel messaggio non c’è un codice di gioco');
  if (!/^[A-Za-z0-9-]{1,39}(\[bot\])?$/.test(user)) throw new Refused('nome utente non valido');
  const now = new Date(at);
  if (isNaN(now)) throw new Error('data mancante');
  let v;
  try {
    v = R.verify(m[1], now);
  } catch (e) {
    throw new Refused(e.message);
  }
  const file = path.join(dir, v.board, v.id + '.json'),
    row =
      v.board === 'daily'
        ? { name: user, cost: v.cost, e: v.e, at: now.toISOString() }
        : { name: user, points: v.points, stages: v.stages, at: now.toISOString() },
    r = R.insert(readBoard(file), row);
  if (r.kept) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '[\n' + r.list.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
  }
  return { ...v, ...r };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir, reply] = process.argv.slice(2),
    issue = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')).issue;
  let msg;
  try {
    const r = run({ body: issue && issue.body, user: issue ? issue.user.login : 'prova', at: issue ? issue.created_at : Date.now(), dir }),
      what = r.board === 'daily' ? `€${r.cost}, riconosciuta al ${r.e}%` : `${r.points} punti in ${r.stages} edifici`;
    msg = !r.rank
      ? `Verificato: ${what}. La classifica è piena di risultati migliori, per ora resti fuori.`
      : r.kept
        ? `Verificato: ${what}. Sei in posizione **${r.rank}**.`
        : `Verificato: ${what}. Resta in classifica il tuo risultato migliore, in posizione **${r.rank}**.`;
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    msg = `Non accettato: ${e.message}.`;
  }
  fs.writeFileSync(reply, msg + '\n');
  console.log(msg);
}
