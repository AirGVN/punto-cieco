/* Muoversi in un'infiltrazione: collisioni, strada verso un punto toccato, levetta sotto il pollice.
   Solo geometria, senza pagina: così i test la provano da soli. */
export const R = 0.27; // mezzo ingombro di chi cammina, in caselle
const GAP = 0.03, // margine in più quando si taglia dritto
  SHUN = 6; // passi in più che vale la pena fare per non pestare un sensore da soli

export function free(m, x, y, r = R) {
  for (const a of [-r, r])
    for (const b of [-r, r]) {
      const X = Math.floor(x + a),
        Y = Math.floor(y + b);
      if (X < 0 || Y < 0 || X >= m.W || Y >= m.H || m.solid[Y * m.W + X]) return false;
    }
  return true;
}
const mid = (m, c) => [(c % m.W) + 0.5, ((c / m.W) | 0) + 0.5],
  cellAt = (m, x, y) => Math.floor(y) * m.W + Math.floor(x);

/* si può andare dritti da a a b? Non si attraversa un sensore di passaggio che la strada vera evitava */
function straight(m, a, b, shun) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.08);
  for (let i = 1; i <= n; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / n,
      y = a[1] + ((b[1] - a[1]) * i) / n;
    if (!free(m, x, y, R + GAP) || shun.has(cellAt(m, x, y))) return false;
  }
  return true;
}

/* strada più corta fino al punto toccato, come lista di tappe. Un tocco su un muro o un mobile vale
   per la casella raggiungibile più vicina; sulla teca, per il posto da cui si prende il bottino.
   Le telecamere non le evita: scegliere quando passare è il gioco. */
export function route(m, from, to, shun = new Set()) {
  const s = cellAt(m, ...from),
    dist = new Float64Array(m.N).fill(Infinity),
    prev = new Int32Array(m.N).fill(-1),
    done = new Uint8Array(m.N);
  dist[s] = 0;
  for (;;) {
    let c = -1;
    for (let i = 0; i < m.N; i++) if (!done[i] && dist[i] < (c < 0 ? Infinity : dist[c])) c = i;
    if (c < 0) break;
    done[c] = 1;
    const nb = m.nb[c];
    for (let k = 0; k < nb.length; k += 2) {
      const n = nb[k],
        d = dist[c] + (nb[k + 1] ? Math.SQRT2 : 1) + (shun.has(n) ? SHUN : 0);
      if (d < dist[n] - 1e-9) {
        dist[n] = d;
        prev[n] = c;
      }
    }
  }
  const hit = to[0] >= 0 && to[1] >= 0 && to[0] < m.W && to[1] < m.H ? cellAt(m, ...to) : -1,
    loot = hit >= 0 && m.ch[hit] === '$';
  let end = -1,
    best = 2; // oltre due caselle il tocco non indicava niente di raggiungibile
  if (hit >= 0 && done[hit]) end = hit;
  else
    for (let i = 0; i < m.N; i++) {
      if (!done[i] || (loot && !m.goal[i])) continue;
      const [x, y] = mid(m, i),
        d = Math.hypot(x - to[0], y - to[1]) + (loot ? dist[i] * 1e-3 : 0);
      if (d < best) {
        best = d;
        end = i;
      }
    }
  if (end < 0) return null;
  const pts = [];
  for (let c = end; c >= 0 && c !== s; c = prev[c]) pts.unshift(mid(m, c));
  pts.unshift(mid(m, s));
  if (end === hit && free(m, to[0], to[1], R + GAP)) pts.push([...to]);
  const out = [];
  let a = from,
    i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !straight(m, a, pts[j], shun)) j--;
    out.push((a = pts[j]));
    i = j + 1;
  }
  return out;
}

/* levetta: nasce dove si appoggia il dito e lo segue se scappa, così invertire marcia è immediato */
export const REACH = 40,
  DEAD = 9;
export class Stick {
  constructor(p) {
    this.o = [...p];
    this.v = [0, 0];
  }
  to(p) {
    let dx = p[0] - this.o[0],
      dy = p[1] - this.o[1];
    const l = Math.hypot(dx, dy);
    if (l > REACH) {
      this.o[0] += dx * (1 - REACH / l);
      this.o[1] += dy * (1 - REACH / l);
      dx *= REACH / l;
      dy *= REACH / l;
    }
    this.v = [dx, dy];
    return this;
  }
  get on() {
    return Math.hypot(...this.v) > DEAD;
  }
}
/* un pollice non è mai dritto: entro 14 gradi da un asse della pianta si cammina paralleli ai muri */
export function lane(dx, dy) {
  const t = 0.25;
  if (Math.abs(dy) < Math.abs(dx) * t) return [Math.sign(dx), 0];
  if (Math.abs(dx) < Math.abs(dy) * t) return [0, Math.sign(dy)];
  return [dx, dy];
}
