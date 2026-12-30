/* Trasforma una copia già raccolta del gioco nella versione beta: node tools/beta.js <cartella> <versione>
   Tocca solo testo: il codice della beta qui non viene mai eseguito. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function beta(dir, version) {
  if (!/^[0-9a-f]{7,40}$/.test(version)) throw new Error('Versione non valida.');
  const edit = (name, change) => {
    const file = path.join(dir, name),
      before = fs.readFileSync(file, 'utf8'),
      after = change(before);
    if (after === before) throw new Error(`${name}: niente da cambiare.`);
    fs.writeFileSync(file, after);
  };
  edit(
    'config.js',
    t => `${t}\n/* aggiunto da tools/beta.js */\nwindow.PC_CONFIG.beta = '${version.slice(0, 7)}';\nwindow.PC_CONFIG.site += 'beta/';\n`
  );
  edit('index.html', t => t.replace('<meta charset="utf-8" />', '$&\n    <meta name="robots" content="noindex" />'));
  edit('manifest.webmanifest', t => t.replace(/("(?:short_)?name": "Punto cieco)"/g, '$1 beta"'));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) beta(process.argv[2], process.argv[3]);
