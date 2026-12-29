/* Server facoltativo: gioco e classifica senza account GitHub. Node 20+, nessuna dipendenza.
   Ogni giocatore è una chiave casuale tenuta nel suo browser: qui se ne salva solo l'impronta, che non esce mai. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import * as R from '../src/rules.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  DATA = process.env.DATA || path.join(ROOT, 'data'),
  PORT = +process.env.PORT || 8080,
  PROXY = process.env.TRUST_PROXY === '1',
  MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.woff2': 'font/woff2',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain; charset=utf-8',
    '.webmanifest': 'application/manifest+json'
  },
  PUBLIC =
    /^(index\.html|style\.css|config\.js|embed\.js|sw\.js|manifest\.webmanifest|src\/[\w-]+\.js|(fonts|icons|docs)\/[\w-]+(\.[\w-]+)+)$/;
fs.mkdirSync(DATA, { recursive: true });

/* un file che manca è vuoto; un file rovinato ferma l'operazione, non azzera la classifica */
function read(file, empty) {
  let text;
  try {
    text = fs.readFileSync(path.join(DATA, file), 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return empty;
    throw e;
  }
  return JSON.parse(text);
}
function write(file, value) {
  const p = path.join(DATA, file);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p + '.tmp', JSON.stringify(value));
  fs.renameSync(p + '.tmp', p);
}
class Refusal extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/* ---------- limiti: dodici invii ogni dieci minuti e una verifica alla volta per indirizzo ---------- */
const WINDOW = 6e5,
  MAX = 12,
  hits = new Map(),
  working = new Set();
setInterval(() => {
  const t = Date.now();
  for (const [k, v] of hits) if (t - v[v.length - 1] > WINDOW) hits.delete(k);
}, 6e4).unref();
function limited(ip) {
  const t = Date.now(),
    recent = (hits.get(ip) || []).filter(x => t - x < WINDOW);
  if (recent.length >= MAX || (!hits.has(ip) && hits.size > 5e4)) return true;
  recent.push(t);
  hits.set(ip, recent);
  return false;
}
function origin(req) {
  const raw = (PROXY && (req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress || '';
  return raw.includes(':') && !raw.startsWith('::ffff:') ? raw.split(':').slice(0, 4).join(':') : raw; // IPv6: conta la rete, non il singolo indirizzo
}
function verify(payload, ip) {
  if (working.has(ip) || working.size >= 3) throw new Refusal('C’è già una verifica in corso: riprova tra un minuto.', 503);
  working.add(ip);
  return new Promise((ok, no) => {
    const w = new Worker(new URL('./verify.js', import.meta.url), {
        workerData: { payload, now: Date.now() },
        resourceLimits: { maxOldGenerationSizeMb: 128 }
      }),
      timer = setTimeout(() => {
        w.terminate();
        no(new Refusal('Verifica troppo lunga.', 503));
      }, 24e4);
    w.once('message', m => (m.error ? no(new Refusal(m.error)) : ok(m.v)));
    w.once('error', no);
    w.once('exit', () => {
      clearTimeout(timer);
      working.delete(ip);
      no(new Refusal('La verifica si è interrotta.', 503));
    });
  });
}

/* ---------- risposte ---------- */
const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Security-Policy': "base-uri 'none'; object-src 'none'; form-action 'none'"
};
function json(res, status, value) {
  res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}
function missing(res) {
  res.writeHead(404, { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Non trovato');
}
async function body(req) {
  let text = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 9000) throw new Refusal('Candidatura troppo grande.', 413);
  }
  try {
    return JSON.parse(text) || {};
  } catch (e) {
    throw new Refusal('Candidatura non valida.');
  }
}
async function score(req, res) {
  const ip = origin(req);
  if (limited(ip)) throw new Refusal('Troppi invii: riprova tra dieci minuti.', 429);
  const b = await body(req),
    name = String(b.name || '')
      .normalize('NFKC')
      .replace(/\s+/g, ' ')
      .trim(),
    key = String(b.key || '');
  if (!R.NAME.test(name) || key.length < 16 || key.length > 64)
    throw new Refusal('Nome non valido: da 2 a 16 lettere, numeri, spazi, punto o trattino.');
  const v = await verify(b.payload, ip),
    id = crypto.createHash('sha256').update(key).digest('hex'),
    players = read('players.json', {}),
    handle = 'n:' + name.toLowerCase();
  if (players[handle] && players[handle] !== id) throw new Refusal('Questo nome è già di qualcun altro.');
  if (!players[handle]) {
    if (Object.keys(players).length > 2e5) throw new Refusal('Registro dei nomi pieno.', 503);
    players[handle] = id;
    write('players.json', players);
  }
  const file = `${v.board}/${v.id}.json`,
    at = new Date().toISOString(),
    row = v.board === 'daily' ? { id, name, cost: v.cost, e: v.e, at } : { id, name, points: v.points, stages: v.stages, at },
    r = R.insert(read(file, []), row);
  if (r.kept) write(file, r.list);
  json(res, 200, { kept: r.kept, rank: r.rank });
}
function board(res, kind, id) {
  json(
    res,
    200,
    read(`${kind}/${id}.json`, []).map(({ id: _, ...row }) => row)
  );
}
function serve(res, file) {
  if (!PUBLIC.test(file)) return missing(res);
  fs.readFile(path.join(ROOT, file), (e, data) => {
    if (e) return missing(res);
    if (file === 'config.js') data = data + '\nwindow.PC_CONFIG.api = location.origin;\n';
    res.writeHead(200, { ...HEADERS, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}
const server = http.createServer(async (req, res) => {
  try {
    let url;
    try {
      url = decodeURIComponent(req.url.split('?')[0]);
    } catch (e) {
      return missing(res);
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, HEADERS);
      return res.end();
    }
    if (req.method === 'POST' && url === '/api/score') return await score(req, res);
    if (req.method !== 'GET') return missing(res);
    const m = /^\/api\/board\/(daily|endless)\/(\d{4}-\d\d-\d\d|\d{4}W\d\d)\.json$/.exec(url);
    if (m) return board(res, m[1], m[2]);
    serve(res, url === '/' ? 'index.html' : url.slice(1));
  } catch (e) {
    if (!(e instanceof Refusal)) console.error(e);
    if (!res.headersSent) json(res, e.status || 500, { error: e instanceof Refusal ? e.message : 'Errore del server.' });
    if (e.status === 413) req.destroy();
  }
});
server.requestTimeout = 15e3;
server.headersTimeout = 8e3;
server.maxConnections = 500;
server.listen(PORT, () => console.log('Punto cieco su http://localhost:' + server.address().port));
