/* Classifiche: lettura e invio. La verifica non è qui: la rifà da zero chi riceve (tools/score.js o server/). */
(function () {
'use strict';
const c = window.PC_CONFIG || {}, base = c.api ? c.api.replace(/\/$/, '') + '/api/board' : `https://raw.githubusercontent.com/${c.repo}/${c.branch}`;
let mine = {}; try { mine = JSON.parse(localStorage.getItem('pc-player') || '{}'); } catch (e) {}
const keep = () => { try { localStorage.setItem('pc-player', JSON.stringify(mine)); } catch (e) {} };
window.PCS = {
  mode: c.api ? 'api' : 'github', site: c.site,
  get name() { return mine.name || ''; },
  async load(board, id) { // [] se nessuno ha ancora giocato, null se la rete non è raggiungibile da qui
    try { const r = await fetch(`${base}/${board}/${id}.json?t=${Math.floor(Date.now() / 6e4)}`); if (r.status === 404) return []; if (!r.ok) return null; const j = await r.json(); return Array.isArray(j) ? j : []; } catch (e) { return null; } },
  issue(payload, label) { const t = encodeURIComponent('Punteggio: ' + label), body = '```\n' + payload + '\n```\n\nPremi il pulsante verde qui sotto: la verifica parte da sola e risponde in circa un minuto.', u = `https://github.com/${c.repo}/issues/new?title=${t}&body=`; return payload.length < 5200 ? { url: u + encodeURIComponent(body) } : { url: u + encodeURIComponent('Incolla qui il codice copiato dal gioco.'), copy: payload }; },
  async send(payload, name) { mine.name = name; if (!mine.key) { const b = crypto.getRandomValues(new Uint8Array(18)); mine.key = btoa(String.fromCharCode(...b)); } keep(); const r = await fetch(c.api.replace(/\/$/, '') + '/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload, name, key: mine.key }) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Il server non risponde.'); return j; }
};
})();
