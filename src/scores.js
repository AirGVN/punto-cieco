/* Classifiche: lettura e invio. La verifica non è qui: la rifà da zero chi riceve (tools/score.js o server/). */
const cfg = window.PC_CONFIG || {},
  api = (cfg.api || '').replace(/\/$/, ''),
  base = api ? api + '/api/board' : `https://raw.githubusercontent.com/${cfg.repo}/${cfg.branch}`;
export const site = cfg.site,
  beta = !!cfg.beta,
  repo = `https://github.com/${cfg.repo}`,
  mode = api ? 'api' : 'github';

const NAME_KEY = cfg.beta ? 'punto-cieco-beta:nome' : 'punto-cieco:nome';
let player = {};
try {
  player = JSON.parse(localStorage.getItem(NAME_KEY) || '{}') || {};
} catch (e) {
  /* nessun nome salvato */
}
export const myName = () => player.name || '';

const clean = r =>
  r && typeof r.name === 'string' && r.name.length < 41
    ? {
        name: r.name,
        cost: Number.isFinite(r.cost) ? r.cost : undefined,
        e: Number(r.e) || 0,
        points: Number(r.points) || 0,
        stages: Number(r.stages) || 0
      }
    : null;
/* [] se nessuno ha ancora giocato, null se la rete non è raggiungibile da qui */
export async function load(board, id) {
  try {
    const r = await fetch(`${base}/${board}/${id}.json?t=${Math.floor(Date.now() / 6e4)}`, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer'
    });
    if (r.status === 404) return [];
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j) ? j.map(clean).filter(Boolean) : [];
  } catch (e) {
    return null;
  }
}
export function issue(payload, label) {
  const url = `${repo}/issues/new?title=${encodeURIComponent('Punteggio: ' + label)}&body=`,
    body = '```\n' + payload + '\n```\n\nConferma con il pulsante verde. La verifica parte da sola e risponde in circa un minuto.';
  return payload.length < 5200
    ? { url: url + encodeURIComponent(body) }
    : { url: url + encodeURIComponent('Incolla qui il codice copiato dal gioco.'), copy: payload };
}
export async function send(payload, name) {
  player.name = name;
  if (!player.key) player.key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
  try {
    localStorage.setItem(NAME_KEY, JSON.stringify(player));
  } catch (e) {
    /* il nome resta valido per questa visita */
  }
  const r = await fetch(api + '/api/score', {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload, name, key: player.key })
    }),
    j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Il server non risponde.');
  return j;
}
