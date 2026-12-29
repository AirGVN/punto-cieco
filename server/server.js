/* Server facoltativo: gioco + classifica senza account GitHub. Node 20+, nessuna dipendenza.
   Il primo che usa un nome lo prenota con una chiave casuale tenuta nel suo browser; qui se ne salva solo l'impronta. */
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
  PROXY = process.env.TRUST_PROXY === '1';
const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.woff2': 'font/woff2',
    '.png': 'image/png',
    '.txt': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.webmanifest': 'application/manifest+json'
  },
  PUBLIC =
    /^(index\.html|style\.css|config\.js|embed\.js|src\/[\w.]+\.js|fonts\/[\w.-]+|icons\/[\w.-]+|docs\/[\w.-]+|manifest\.webmanifest|sw\.js)$/;
fs.mkdirSync(DATA, { recursive: true });
const read = (f, d) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
    } catch (e) {
      return d;
    }
  },
  write = (f, v) => {
    const p = path.join(DATA, f);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p + '.tmp', JSON.stringify(v));
    fs.renameSync(p + '.tmp', p);
  };
const hits = new Map(),
  WINDOW = 6e5,
  MAX = 12;
setInterval(() => {
  const t = Date.now();
  for (const [k, v] of hits) if (t - v[0] > WINDOW) hits.delete(k);
}, 6e4).unref();
const limited = ip => {
  const t = Date.now(),
    a = (hits.get(ip) || []).filter(x => t - x < WINDOW);
  a.push(t);
  hits.set(ip, a);
  return a.length > MAX;
};
let busy = 0;
const verify = payload =>
  new Promise((ok, no) => {
    if (busy >= 2) return no(Object.assign(new Error('Troppe verifiche in corso, riprova tra un minuto.'), { code: 503 }));
    busy++;
    const w = new Worker(new URL('./verify.js', import.meta.url), { workerData: { payload, now: Date.now() } }),
      t = setTimeout(() => {
        w.terminate();
        no(new Error('Verifica troppo lunga.'));
      }, 12e4),
      end = f => x => {
        clearTimeout(t);
        f(x);
      };
    w.once(
      'message',
      end(m => (m.error ? no(new Error(m.error)) : ok(m.v)))
    );
    w.once('error', end(no));
    w.once('exit', () => busy--);
  });
const send = (res, c, o) => {
  res.writeHead(c, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(o));
};
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  const u = decodeURI0(req.url.split('?')[0]),
    ip = (PROXY && (req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress;
  let m;
  if (req.method === 'GET' && (m = /^\/api\/board\/(daily|endless)\/(\d{4}-\d\d-\d\d|\d{4}W\d\d)\.json$/.exec(u)))
    return send(res, 200, read(`${m[1]}/${m[2]}.json`, []));
  if (req.method === 'POST' && u === '/api/score') {
    if (limited(ip)) return send(res, 429, { error: 'Troppi invii: riprova tra dieci minuti.' });
    let b = '';
    req.setEncoding('utf8');
    try {
      for await (const c of req) {
        b += c;
        if (b.length > 9000) {
          send(res, 413, { error: 'Candidatura troppo grande.' });
          return req.destroy();
        }
      }
      let j;
      try {
        j = JSON.parse(b);
      } catch (e) {
        throw new Error('Candidatura non valida.');
      }
      const name = String((j && j.name) || '').trim(),
        key = String((j && j.key) || '');
      if (!/^[\p{L}\p{N} _.-]{2,16}$/u.test(name) || key.length < 16 || key.length > 64) throw new Error('Nome non valido.');
      const v = await verify(j.payload),
        players = read('players.json', {}),
        id = 'n:' + name.toLowerCase(),
        h = crypto.createHash('sha256').update(key).digest('hex');
      if (players[id] && players[id] !== h) throw new Error('Questo nome è già di qualcun altro.');
      if (!players[id]) {
        players[id] = h;
        write('players.json', players);
      }
      const f = `${v.board}/${v.id}.json`,
        at = new Date().toISOString(),
        row = v.board === 'daily' ? { name, cost: v.cost, e: v.e, at } : { name, points: v.points, stages: v.stages, at },
        r = R.insert(read(f, []), row);
      if (r.kept) write(f, r.list);
      return send(res, 200, { kept: r.kept, rank: r.rank });
    } catch (e) {
      return send(res, e.code === 503 ? 503 : 400, { error: e.message });
    }
  }
  const f = u === '/' ? 'index.html' : u.slice(1);
  if (req.method !== 'GET' || !PUBLIC.test(f) || f.includes('..')) {
    res.writeHead(404);
    return res.end('Non trovato');
  }
  fs.readFile(path.join(ROOT, f), (e, d) => {
    if (e) {
      res.writeHead(404);
      return res.end('Non trovato');
    }
    if (f === 'config.js') d = d + '\nwindow.PC_CONFIG.api = location.origin;\n';
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'max-age=300' });
    res.end(d);
  });
});
function decodeURI0(s) {
  try {
    return decodeURIComponent(s);
  } catch (e) {
    return '/';
  }
}
server.listen(PORT, () => console.log('Punto cieco su http://localhost:' + server.address().port));
