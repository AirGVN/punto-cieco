/* Punto cieco — motore: mappa, visibilità, ladra perfetta (Dijkstra spazio-tempo), progettista automatico, generatore.
   Nessuna dipendenza dal DOM: gira identico nel browser e in Node. */
const P = 20; // fasi del ciclo delle telecamere rotanti
const STEP = 0.32; // secondi per passo (una cella)
const KIND = {
  fix: { name: 'Fissa', cost: 120, range: 7.5, fov: 75, e0: 16, key: '1' },
  wide: { name: 'Grandangolo', cost: 150, range: 5, fov: 125, e0: 13, key: '2' },
  ptz: { name: 'Rotante', cost: 90, range: 9, fov: 52, e0: 24, sweep: 50, key: '3' },
  pir: { name: 'Movimento', cost: 80, range: 2.6, fov: 360, e0: 10, key: '4' },
  contact: { name: 'Contatto', cost: 50, range: 0, fov: 0, e0: 18, key: '5' },
  beam: { name: 'Barriera', cost: 70, range: 9, fov: 0, e0: 20, key: '6' },
  mat: { name: 'Tappeto', cost: 40, range: 0, fov: 0, e0: 15, key: '7' }
};
// tre dispositivi scattano al passaggio, gli altri guardano
const isTrip = k => k === 'contact' || k === 'beam' || k === 'mat',
  turns = k => k !== 'pir' && !(isTrip(k) && k !== 'beam');
const SOLID = new Set('#GSRTCOBPKM$ '.split('')),
  OPAQUE = new Set('#SR+E '.split(''));
const FLOOR = '.,:_';
const rad = d => (d * Math.PI) / 180;
/* Aritmetica deterministica. Math.sin, cos, exp, hypot e atan2 possono differire nell'ultima cifra tra un browser
   e l'altro: qui si usano solo + - * / e sqrt, esatti per standard IEEE 754. Così Safari, Chrome, Firefox e il
   verificatore su Node costruiscono lo stesso edificio, lo stesso par e lo stesso punteggio. */
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const PI = 3.141592653589793;
function dsin(x) {
  x -= Math.floor(x / (2 * PI) + 0.5) * 2 * PI;
  if (x > PI / 2) x = PI - x;
  else if (x < -PI / 2) x = -PI - x;
  const q = x * x;
  let t = x,
    s = x;
  for (let i = 1; i < 10; i++) {
    t = (-t * q) / (2 * i * (2 * i + 1));
    s += t;
  }
  return s;
}
const dcos = x => dsin(x + PI / 2);
function dexp(x) {
  if (x < -40) return 0;
  let k = 0;
  while (x < -0.5) {
    x += 0.6931471805599453;
    k++;
  }
  let t = 1,
    s = 1;
  for (let i = 1; i < 16; i++) {
    t = (t * x) / i;
    s += t;
  }
  while (k--) s /= 2;
  return s;
}
function rng(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- mappa ---------- */
function parse(rows) {
  if (typeof rows === 'string') rows = rows.split('\n');
  const H = rows.length,
    W = Math.max(...rows.map(r => r.length)),
    N = W * H;
  const ch = [],
    solid = new Uint8Array(N),
    opaque = new Uint8Array(N),
    entries = [],
    loots = [],
    goal = new Uint8Array(N);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = rows[y][x] || ' ',
        i = y * W + x;
      ch[i] = c;
      solid[i] = SOLID.has(c) ? 1 : 0;
      opaque[i] = OPAQUE.has(c) ? 1 : 0;
      if (c === 'E') entries.push(i);
      if (c === '$') loots.push(i);
    }
  const m = { W, H, N, ch, solid, opaque, entries, loots, goal, rows };
  for (const l of loots)
    for (const d of [1, -1, W, -W]) {
      const n = l + d;
      if (n >= 0 && n < N && !solid[n] && ch[n] !== 'E' && ch[n] !== '+') goal[n] = 1;
    }
  // zona vincolata: niente fori nei muri attorno al bottino
  m.ban = new Uint8Array(N);
  for (const l of loots) {
    const lx = (l % W) + 0.5,
      ly = ((l / W) | 0) + 0.5;
    for (let i = 0; i < N; i++) {
      if (solid[i] || ch[i] === '+' || ch[i] === 'E') continue;
      const x = (i % W) + 0.5,
        y = ((i / W) | 0) + 0.5;
      if (hyp(x - lx, y - ly) <= 3.7 && los(m, lx, ly, x, y)) m.ban[i] = 1;
    }
  }
  m.nb = []; // vicini: [cella, diagonale]
  for (let i = 0; i < N; i++) {
    const a = [];
    m.nb.push(a);
    if (solid[i]) continue;
    const x = i % W,
      y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx,
          Y = y + dy;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const n = Y * W + X;
        if (solid[n]) continue;
        if (dx && dy && (solid[y * W + X] || solid[Y * W + x])) continue;
        a.push(n, dx && dy ? 1 : 0);
      }
  }
  return m;
}
const isFloor = c => FLOOR.includes(c);
function mountable(m, kind, i) {
  if (i < 0 || i >= m.N) return false;
  if (kind === 'contact') return m.ch[i] === '+' || m.ch[i] === 'E';
  if (kind === 'mat') return isFloor(m.ch[i]); // l'unico ammesso anche accanto al bottino: non buca i muri
  if (!isFloor(m.ch[i]) || m.ban[i]) return false;
  const x = i % m.W;
  return (x > 0 && m.ch[i - 1] === '#') || (x < m.W - 1 && m.ch[i + 1] === '#') || m.ch[i - m.W] === '#' || m.ch[i + m.W] === '#';
}
const COS = {};
for (const k in KIND) COS[k] = dcos(((KIND[k].fov / 2 + 0.01) * PI) / 180);
/* caselle che fanno scattare un sensore di passaggio */
function trips(m, d) {
  if (d.k === 'contact' || d.k === 'mat') return [d.c];
  if (d.k !== 'beam') return [];
  const q = ((Math.round(d.a / 90) % 4) + 4) % 4,
    dx = [1, 0, -1, 0][q],
    dy = [0, 1, 0, -1][q],
    out = [];
  for (let n = 0, x = d.c % m.W, y = (d.c / m.W) | 0; n < KIND.beam.range; n++, x += dx, y += dy) {
    const c = y * m.W + x;
    if (x < 0 || y < 0 || x >= m.W || y >= m.H || m.opaque[c] || m.ch[c] === 'G') break;
    out.push(c);
  }
  return out;
}
/* linea di vista tra due punti continui (due raggi sfalsati: niente sbirciate dagli spigoli) */
function los(m, x0, y0, x1, y1) {
  const dx = x1 - x0,
    dy = y1 - y0,
    L = hyp(dx, dy);
  if (L < 1e-6) return true;
  const n = Math.ceil(L / 0.12),
    ox = (-dy / L) * 0.09,
    oy = (dx / L) * 0.09,
    a = (y0 | 0) * m.W + (x0 | 0),
    b = (y1 | 0) * m.W + (x1 | 0);
  for (let k = 1; k < n; k++) {
    const t = k / n,
      x = x0 + dx * t,
      y = y0 + dy * t;
    let c = ((y + oy) | 0) * m.W + ((x + ox) | 0);
    if (c !== a && c !== b && m.opaque[c]) return false;
    c = ((y - oy) | 0) * m.W + ((x - ox) | 0);
    if (c !== a && c !== b && m.opaque[c]) return false;
  }
  return true;
}
const sweepAt = phase => {
  // onda triangolare con sosta agli estremi, fase continua 0..P
  let t = (((phase % P) + P) % P) / P;
  t = t < 0.5 ? t * 2 : 2 - t * 2;
  t = Math.min(1, Math.max(0, (t - 0.08) / 0.84));
  return t * 2 - 1;
};
function dirAt(d, phase) {
  return d.k === 'ptz' ? d.a + KIND.ptz.sweep * sweepAt(phase + (d.o || 0)) : d.a;
}
/* esposizione per passo di un punto (px,py) rispetto al dispositivo d in fase phase */
function seen(m, d, px, py, phase) {
  const K = KIND[d.k],
    cx = (d.c % m.W) + 0.5,
    cy = ((d.c / m.W) | 0) + 0.5;
  if (isTrip(d.k)) return 0;
  const dx = px - cx,
    dy = py - cy,
    r = hyp(dx, dy);
  if (r > K.range) return 0;
  if (d.k !== 'pir') {
    if (r < 0.72) return 0; // il punto cieco: sotto la telecamera
    const a = (dirAt(d, phase) * PI) / 180;
    if (dx * dcos(a) + dy * dsin(a) < r * COS[d.k] - 1e-9) return 0;
  }
  if (!los(m, cx, cy, px, py)) return 0;
  return d.k === 'pir' ? K.e0 : Math.round(K.e0 * (1 - (0.65 * r) / K.range) * 64) / 64; // sessantaquattresimi: somme esatte anche in float32
}
/* campo di esposizione di un dispositivo: Float32Array(N*fasi) + costo d'ingresso cella */
function field(m, d, phases) {
  const f = new Float32Array(m.N * phases);
  if (isTrip(d.k)) return f;
  for (let i = 0; i < m.N; i++) {
    if (m.solid[i]) continue;
    const x = (i % m.W) + 0.5,
      y = ((i / m.W) | 0) + 0.5;
    if (d.k !== 'ptz') {
      const e = seen(m, d, x, y, 0);
      if (e) for (let p = 0; p < phases; p++) f[i * phases + p] = e;
    } else for (let p = 0; p < phases; p++) f[i * phases + p] = seen(m, d, x, y, p);
  }
  return f;
}

/* ---------- la ladra perfetta ---------- */
let hk = new Float64Array(1 << 16),
  hv = new Int32Array(1 << 16),
  hn = 0;
function push(k, v) {
  if (hn >= hk.length) {
    const a = new Float64Array(hn * 2),
      b = new Int32Array(hn * 2);
    a.set(hk);
    b.set(hv);
    hk = a;
    hv = b;
  }
  let i = hn++;
  while (i) {
    const p = (i - 1) >> 1;
    if (hk[p] <= k) break;
    hk[i] = hk[p];
    hv[i] = hv[p];
    i = p;
  }
  hk[i] = k;
  hv[i] = v;
}
function pop() {
  const v = hv[0],
    k = hk[--hn],
    w = hv[hn];
  let i = 0;
  for (;;) {
    let c = 2 * i + 1;
    if (c >= hn) break;
    if (c + 1 < hn && hk[c + 1] < hk[c]) c++;
    if (hk[c] >= k) break;
    hk[i] = hk[c];
    hv[i] = hv[c];
    i = c;
  }
  hk[i] = k;
  hv[i] = w;
  return v;
}
/* sum: campo totale (N*ph), ent: costo d'ingresso per cella. Stato = (cella, fase, bottino). */
function search(m, sum, ent, ph, cap, wantPath, reach) {
  const S = m.N * ph,
    D = new Float64Array(S * 2).fill(Infinity),
    prev = wantPath ? new Int32Array(S * 2).fill(-1) : null;
  hn = 0;
  const T = 0.002,
    TD = 0.0032,
    done = new Uint8Array(S * 2);
  for (const e of m.entries)
    for (let p = 0; p < ph; p++) {
      const s = e * ph + p;
      D[s] = ent[e] + sum[s] + p * 1e-6;
      push(D[s], s);
    }
  while (hn) {
    const top = hk[0],
      s = pop();
    if (done[s]) continue;
    done[s] = 1;
    if (top > cap) return { e: cap, path: null };
    const loot = s >= S,
      b = loot ? s - S : s,
      c = (b / ph) | 0,
      p = b % ph;
    if (reach) {
      if (loot) continue;
      if (top < reach[c]) reach[c] = top;
    }
    if (loot && m.ch[c] === 'E') {
      const r = { e: top };
      if (wantPath) {
        r.path = [];
        for (let q = s; q >= 0; q = prev[q]) r.path.push(q);
        r.path.reverse();
      }
      return r;
    }
    if (!loot && m.goal[c] && !done[s + S] && top < D[s + S]) {
      D[s + S] = top;
      if (prev) prev[s + S] = s;
      push(top, s + S);
    }
    const q = p + 1 === ph ? 0 : p + 1,
      off = loot ? S : 0,
      a = m.nb[c];
    if (ph > 1) {
      const n = off + c * ph + q,
        v = top + sum[c * ph + q] + T * 0.9;
      if (v < D[n]) {
        D[n] = v;
        if (prev) prev[n] = s;
        push(v, n);
      }
    }
    for (let i = 0; i < a.length; i += 2) {
      const k = a[i],
        n = off + k * ph + q;
      if (done[n]) continue;
      const v = top + sum[k * ph + q] + ent[k] + (a[i + 1] ? TD : T);
      if (v < D[n]) {
        D[n] = v;
        if (prev) prev[n] = s;
        push(v, n);
      }
    }
  }
  return { e: Infinity, path: null };
}
function sumFields(m, devs, fields, ph, skip) {
  const sum = new Float32Array(m.N * ph),
    ent = new Float32Array(m.N);
  devs.forEach((d, j) => {
    if (j === skip) return;
    if (isTrip(d.k)) {
      for (const c of trips(m, d)) ent[c] += KIND[d.k].e0;
      return;
    }
    const f = fields[j];
    for (let i = 0; i < f.length; i++) sum[i] += f[i];
  });
  return { sum, ent };
}
/* percorso ottimo della ladra contro un impianto; cut = può accecare un dispositivo */
function burgle(m, devs, cut) {
  const ph = devs.some(d => d.k === 'ptz') ? P : 1,
    fields = devs.map(d => field(m, d, ph));
  let best = null,
    bestCut = -1;
  const tries = cut && devs.length ? devs.map((_, i) => i) : [-1];
  for (const s of tries) {
    const { sum, ent } = sumFields(m, devs, fields, ph, s),
      r = search(m, sum, ent, ph, 1e9, true);
    if (!best || r.e < best.e) {
      best = r;
      bestCut = s;
    }
  }
  if (!best || !best.path) return null;
  const S = m.N * ph,
    tr = devs.map(d => new Set(trips(m, d))),
    by = devs.map(() => 0),
    steps = [];
  let tot = 0,
    last = -1;
  for (const s of best.path) {
    const loot = s >= S,
      b = loot ? s - S : s,
      c = (b / ph) | 0,
      p = b % ph;
    if (steps.length && loot !== steps[steps.length - 1].loot) {
      steps[steps.length - 1].grab = true;
      steps[steps.length - 1].loot = true;
      continue;
    }
    const who = [];
    let e = 0;
    devs.forEach((d, j) => {
      if (j === bestCut) return;
      const v = isTrip(d.k) ? (tr[j].has(c) && c !== last ? KIND[d.k].e0 : 0) : fields[j][c * ph + p];
      if (v > 0) {
        by[j] += v;
        e += v;
        who.push(j);
      }
    });
    tot += e;
    steps.push({ c, p, e, tot, who, loot });
    last = c;
  }
  return { e: tot, steps, by, cut: bestCut, ph };
}
/* quanto costa a lei arrivare in ogni casella: la mappa dei buchi */
function reachMap(m, devs, cut) {
  const ph = devs.some(d => d.k === 'ptz') ? P : 1,
    { sum, ent } = sumFields(
      m,
      devs,
      devs.map(d => field(m, d, ph)),
      ph,
      cut
    ),
    reach = new Float32Array(m.N).fill(Infinity);
  search(m, sum, ent, ph, 1e9, false, reach);
  return reach;
}
/* ---------- gatto ---------- */
function bfs(m, a, b) {
  const pr = new Int32Array(m.N).fill(-2);
  pr[a] = -1;
  const q = [a];
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (c === b) break;
    const n = m.nb[c];
    for (let i = 0; i < n.length; i += 2)
      if (pr[n[i]] === -2 && m.ch[n[i]] !== 'E') {
        pr[n[i]] = c;
        q.push(n[i]);
      }
  }
  if (pr[b] === -2) return null;
  const r = [];
  for (let c = b; c >= 0; c = pr[c]) r.push(c);
  return r.reverse();
}
function catLoop(m, pts) {
  if (!pts || pts.length < 2) return [];
  let r = [];
  for (let i = 0; i < pts.length; i++) {
    const p = bfs(m, pts[i], pts[(i + 1) % pts.length]);
    if (!p) return [];
    r = r.concat(p.slice(0, -1));
  }
  return r;
}
function falseAlarm(m, d, loop) {
  if (d.k === 'mat') return loop.includes(d.c);
  if (d.k !== 'pir') return false; // la barriera è alta: il gatto ci passa sotto
  return loop.some(c => seen(m, d, (c % m.W) + 0.5, ((c / m.W) | 0) + 0.5, 0) > 0);
}
const costOf = devs => devs.reduce((a, d) => a + KIND[d.k].cost, 0);

/* ---------- progettista automatico (ricottura simulata) ---------- */
function* designer(m, opt) {
  const R = rng(opt.seed || 1),
    loop = catLoop(m, opt.cat),
    allow = opt.allow,
    ph = allow.includes('ptz') ? P : 1,
    cut = !!opt.cut;
  const cand = [];
  for (const k of allow)
    for (let c = 0; c < m.N; c++) {
      if (!mountable(m, k, c)) continue;
      if (k === 'contact') cand.push({ k, c, a: 0 });
      else if (k === 'mat') {
        if (!loop.includes(c)) cand.push({ k, c, a: 0 });
      } else if (k === 'beam') {
        for (let a = 0; a < 360; a += 90) if (trips(m, { k, c, a }).length > 1) cand.push({ k, c, a });
      } else if (k === 'pir') {
        const d = { k, c, a: 0 };
        if (!falseAlarm(m, d, loop)) cand.push(d);
      } else
        for (let a = 0; a < 360; a += 15) {
          // stessi scatti di chi gioca; si saltano solo le telecamere puntate contro il muro accanto
          const x = Math.floor((c % m.W) + 0.5 + 0.9 * dcos((a * PI) / 180)),
            y = Math.floor(((c / m.W) | 0) + 0.5 + 0.9 * dsin((a * PI) / 180));
          if (!m.opaque[y * m.W + x]) cand.push({ k, c, a });
        }
    }
  if (!cand.length) return null;
  const F = new Map(),
    get = j => {
      let f = F.get(j);
      if (!f) {
        f = field(m, cand[j], ph);
        F.set(j, f);
      }
      return f;
    };
  const evalSet = set => {
    let worst = Infinity;
    const ptz = set.some(j => cand[j].k === 'ptz');
    const tries = cut && set.length ? [-1, ...set.map((_, i) => i)] : [-1];
    let full = 0;
    for (const s of tries) {
      const pp = ptz ? ph : 1,
        sum = new Float32Array(m.N * pp),
        ent = new Float32Array(m.N);
      set.forEach((j, i) => {
        if (i === s) return;
        const d = cand[j];
        if (isTrip(d.k)) {
          for (const c of trips(m, d)) ent[c] += KIND[d.k].e0;
          return;
        }
        const f = get(j);
        if (pp === ph) for (let q = 0; q < f.length; q++) sum[q] += f[q];
        else for (let q = 0; q < m.N; q++) sum[q] += f[q * ph];
      });
      const e = search(m, sum, ent, pp, cut ? 180 : 125, false).e;
      if (cut && s === -1) {
        full = e;
        if (e < 101) return e * 0.55;
      } else worst = Math.min(worst, e);
    }
    return cut && worst < 101 ? worst * 0.85 + full * 0.08 : worst;
  };
  const money = s => s.reduce((a, j) => a + KIND[cand[j].k].cost, 0),
    pick = () => {
      // scelta equa per tipo
      const k = allow[(R() * allow.length) | 0];
      for (let t = 0; t < 60; t++) {
        const j = (R() * cand.length) | 0;
        if (cand[j].k === k) return j;
      }
      return (R() * cand.length) | 0;
    };
  const sc = (s, e) => money(s) + Math.max(0, 101 - e) * (cut ? 22 : 12);
  let cur = (opt.start || []).map(d => cand.findIndex(q => q.k === d.k && q.c === d.c && q.a === d.a)).filter(j => j >= 0),
    ce = cur.length ? evalSet(cur) : 0,
    cs = sc(cur, ce),
    best = ce >= 101 ? { cost: money(cur), devs: cur.map(j => ({ ...cand[j] })), e: ce } : null;
  const iters = opt.iters || 6000;
  for (let it = 0; it < iters; it++) {
    const T = (opt.start ? 45 : 90) * dexp(-2.995732273553991 * ((it % (iters / 3)) / (iters / 3))),
      n = cur.slice(),
      r = R();
    if (r < 0.3 || !n.length) n.push(pick());
    else if (r < 0.5) n.splice((R() * n.length) | 0, 1);
    else if (r < 0.75) n[(R() * n.length) | 0] = pick();
    else {
      const i = (R() * n.length) | 0,
        d = cand[n[i]],
        w = cand.length;
      for (let t = 0; t < 80; t++) {
        const j = (((n[i] + ((R() * 40) | 0) - 20) % w) + w) % w;
        if (cand[j].k === d.k && j !== n[i]) {
          n[i] = j;
          break;
        }
      }
    }
    if (opt.stock && allow.some(k => k in opt.stock && n.filter(j => cand[j].k === k).length > opt.stock[k])) continue;
    if (n.length > 14 || new Set(n.map(j => cand[j].c)).size !== n.length) continue;
    const e = evalSet(n),
      s = sc(n, e);
    if (s <= cs || R() < dexp((cs - s) / T)) {
      cur = n;
      cs = s;
      ce = e;
    }
    if (e >= 101 && (!best || money(n) < best.cost)) best = { cost: money(n), devs: n.map(j => ({ ...cand[j] })), e };
    if (it % 40 === 0) yield { it, iters, best };
  }
  return best;
}
function design(m, opt) {
  const g = designer(m, opt);
  let r;
  while (!(r = g.next()).done);
  return r.value;
}

/* ---------- generatore di edifici ---------- */
function generate(seed, opt) {
  opt = opt || {};
  const R = rng(seed * 7919 + 13),
    ri = (a, b) => a + ((R() * (b - a + 1)) | 0);
  for (let attempt = 0; attempt < 200; attempt++) {
    const W = ri(20, 24),
      H = ri(13, 15),
      g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (!x || !y || x === W - 1 || y === H - 1 ? '#' : '.'))),
      rooms = [];
    const split = (x, y, w, h, dep) => {
      const v = w > h * 1.25 ? true : h > w ? false : R() < 0.5,
        L = v ? w : h;
      if (dep >= 4 || L < 9 || (dep > 1 && R() < 0.15)) {
        rooms.push({ x, y, w, h });
        return;
      }
      const c = ri(4, L - 5);
      if (v) {
        for (let i = 0; i < h; i++) g[y + i][x + c] = '#';
        split(x, y, c, h, dep + 1);
        split(x + c + 1, y, w - c - 1, h, dep + 1);
      } else {
        for (let i = 0; i < w; i++) g[y + c][x + i] = '#';
        split(x, y, w, c, dep + 1);
        split(x, y + c + 1, w, h - c - 1, dep + 1);
      }
    };
    split(1, 1, W - 2, H - 2, 0);
    if (rooms.length < 4) continue;
    const rid = (x, y) => rooms.findIndex(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    rooms.forEach(r => {
      const f = FLOOR[(R() * 4) | 0];
      r.f = f;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) g[y][x] = f;
    });
    // porte: albero + qualche anello
    const edges = {};
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++)
        if (g[y][x] === '#') {
          const a = rid(x - 1, y),
            b = rid(x + 1, y),
            c = rid(x, y - 1),
            d = rid(x, y + 1);
          const e = a >= 0 && b >= 0 && a !== b && c < 0 && d < 0 ? [a, b] : c >= 0 && d >= 0 && c !== d && a < 0 && b < 0 ? [c, d] : null;
          if (e) {
            const k = Math.min(...e) + '-' + Math.max(...e);
            (edges[k] = edges[k] || []).push([x, y]);
          }
        }
    const par = rooms.map((_, i) => i),
      find = i => (par[i] === i ? i : (par[i] = find(par[i])));
    const ks = Object.keys(edges)
      .map(k => [R(), k])
      .sort((a, b) => a[0] - b[0])
      .map(e => e[1]);
    for (const k of ks) {
      const [a, b] = k.split('-').map(Number),
        join = find(a) !== find(b);
      if (join || R() < 0.28) {
        par[find(a)] = find(b);
        const e = edges[k],
          [x, y] = e[(R() * e.length) | 0];
        g[y][x] = R() < 0.8 ? '+' : g[y][x - 1] === '#' ? g[y - 1][x] : g[y][x - 1];
      }
    }
    if (rooms.some((_, i) => find(i) !== find(0))) continue;
    // ingressi
    const per = [];
    for (let x = 2; x < W - 2; x++) {
      if (FLOOR.includes(g[1][x])) per.push([x, 0]);
      if (FLOOR.includes(g[H - 2][x])) per.push([x, H - 1]);
    }
    for (let y = 2; y < H - 2; y++) {
      if (FLOOR.includes(g[y][1])) per.push([0, y]);
      if (FLOOR.includes(g[y][W - 2])) per.push([W - 1, y]);
    }
    const ne = opt.entries || ri(2, 3),
      ent = [];
    for (let t = 0; t < 80 && ent.length < ne; t++) {
      const p = per[(R() * per.length) | 0];
      if (ent.every(q => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) > 11)) ent.push(p);
    }
    if (ent.length < 2) continue;
    ent.forEach(([x, y]) => (g[y][x] = 'E'));
    // bottino: stanza più lontana dagli ingressi
    let m = parse(g.map(r => r.join('')));
    const dist = new Int32Array(m.N).fill(-1),
      q = [...m.entries];
    q.forEach(e => (dist[e] = 0));
    for (let h = 0; h < q.length; h++) {
      const a = m.nb[q[h]];
      for (let i = 0; i < a.length; i += 2)
        if (dist[a[i]] < 0) {
          dist[a[i]] = dist[q[h]] + 1;
          q.push(a[i]);
        }
    }
    let bi = -1,
      bd = -1;
    rooms.forEach((r, i) => {
      if (r.w < 3 || r.h < 3) return;
      const d = dist[(r.y + (r.h >> 1)) * W + r.x + (r.w >> 1)];
      if (d > bd) {
        bd = d;
        bi = i;
      }
    });
    if (bd < 7) continue;
    const lr = rooms[bi];
    {
      let k = 0;
      for (let y = lr.y - 1; y <= lr.y + lr.h; y++)
        for (let x = lr.x - 1; x <= lr.x + lr.w; x++)
          if ((y < lr.y || y === lr.y + lr.h || x < lr.x || x === lr.x + lr.w) && g[y][x] !== '#') k++;
      if (k < 2) continue;
    }
    g[lr.y + (lr.h >> 1)][lr.x + (lr.w >> 1)] = '$';
    // arredi, senza mai chiudere passaggi
    const ok = () => {
      const m = parse(g.map(r => r.join(''))),
        s = new Uint8Array(m.N),
        q = [m.entries[0]];
      s[q[0]] = 1;
      for (let h = 0; h < q.length; h++) {
        const a = m.nb[q[h]];
        for (let i = 0; i < a.length; i += 2)
          if (!s[a[i]]) {
            s[a[i]] = 1;
            q.push(a[i]);
          }
      }
      for (let i = 0; i < m.N; i++) if (!m.solid[i] && !s[i]) return false;
      return true;
    };
    for (const r of rooms) {
      const n = Math.round((r.w * r.h) / 11);
      for (let t = 0; t < n; t++) {
        const x = ri(r.x, r.x + r.w - 1),
          y = ri(r.y, r.y + r.h - 1),
          c = 'SSRTCOPKT'[(R() * 9) | 0],
          hor = R() < 0.6,
          len = 'SROK'.includes(c) ? ri(2, 3) : 1,
          put = [];
        for (let i = 0; i < len; i++) {
          const X = x + (hor ? i : 0),
            Y = y + (hor ? 0 : i);
          if (!g[Y] || !FLOOR.includes(g[Y][X])) break;
          let near = false;
          for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ('+E$'.includes(g[Y + a][X + b])) near = true;
          if (near) break;
          put.push([X, Y, g[Y][X]]);
          g[Y][X] = c;
        }
        if (!put.length) continue;
        if (!ok()) put.forEach(([X, Y, o]) => (g[Y][X] = o));
      }
    }
    const map = g.map(r => r.join(''));
    m = parse(map);
    let cat = null;
    if (R() < (opt.cat === undefined ? 0.6 : opt.cat)) {
      for (let t = 0; t < 30; t++) {
        const f = [];
        while (f.length < 3) {
          const c = ri(1, m.N - 2);
          if (isFloor(m.ch[c])) f.push(c);
        }
        const l = catLoop(m, f);
        if (l.length > 16 && l.length < 60) {
          cat = f;
          break;
        }
      }
    }
    const stock = {
      fix: ri(1, 4),
      wide: ri(0, 2),
      ptz: 0,
      pir: ri(0, 3),
      contact: ri(0, 3),
      beam: ri(0, 2),
      mat: R() < 0.5 ? ri(1, 2) : 0
    };
    return { map, cat, cut: opt.cut === undefined ? seed % 5 === 0 : opt.cut, stock };
  }
  throw new Error('generatore: seme ' + seed);
}

export {
  P,
  STEP,
  KIND,
  isTrip,
  turns,
  trips,
  parse,
  mountable,
  los,
  seen,
  field,
  burgle,
  reachMap,
  search,
  bfs,
  catLoop,
  falseAlarm,
  costOf,
  designer,
  design,
  generate,
  dirAt,
  sweepAt,
  rng,
  rad,
  isFloor,
  FLOOR
};
