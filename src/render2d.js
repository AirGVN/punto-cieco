/* Riserva senza WebGL2. Disegno della pianta: vista leggermente dall'alto, di giorno disegno tecnico, di notte solo ciò che la luce tocca. */
import * as PC from './engine.js';

const { KIND, seen, dirAt, isTrip } = PC,
  TAU = Math.PI * 2,
  rad = PC.rad;
const DAY = {
  f: { '.': '#ffffff', ',': '#f6f6f3', ':': '#fbfcfc', _: '#eef1f1' },
  line: '#d5dbdb',
  top: '#161616',
  front: '#5b6264',
  fur: '#ffffff',
  fur2: '#dfe4e4',
  fur3: '#b9c1c2',
  ink: '#161616',
  door: '#ffce1f',
  shade: 'rgba(22,22,22,.13)'
};
const NIGHT = {
  f: { '.': '#17414a', ',': '#1a464e', ':': '#153c45', _: '#133840' },
  line: '#22525b',
  top: '#051a1f',
  front: '#0c2b33',
  fur: '#2a5f69',
  fur2: '#1f4d57',
  fur3: '#163e47',
  ink: '#051a1f',
  door: '#b99a2c',
  shade: 'rgba(0,12,16,.4)'
};
const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};
const rr = (g, x, y, w, h, r) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
};
const lerp = (a, b, t) => a + (b - a) * t;

function floorTile(g, c, x, y, T, C, X, Y) {
  g.fillStyle = C.f[c] || C.f['.'];
  g.fillRect(x, y, T + 0.6, T + 0.6);
  g.strokeStyle = C.line;
  g.lineWidth = Math.max(0.7, T * 0.025);
  g.beginPath();
  if (c === ',') {
    for (let i = 0; i < 3; i++) {
      const yy = y + ((i + 0.5) * T) / 3;
      g.moveTo(x, yy);
      g.lineTo(x + T, yy);
      const xx = x + (((X * 7 + Y * 3 + i * 5) % 9) / 9) * T;
      g.moveTo(xx, yy);
      g.lineTo(xx, yy - T / 3);
    }
  } else if (c === ':') {
    g.moveTo(x, y + T);
    g.lineTo(x, y);
    g.lineTo(x + T, y);
    g.moveTo(x + T / 2, y);
    g.lineTo(x + T / 2, y + T);
    g.moveTo(x, y + T / 2);
    g.lineTo(x + T, y + T / 2);
  } else if (c === '_') {
    for (let i = 0; i < 4; i++) {
      const a = x + (((i % 2) + 0.25) * T) / 2,
        b = y + (((i >> 1) + 0.25 + (i % 2) * 0.25) * T) / 2;
      g.moveTo(a, b);
      g.lineTo(a + T * 0.07, b + T * 0.07);
    }
  } else {
    g.moveTo(x, y + T);
    g.lineTo(x, y);
    g.lineTo(x + T, y);
  }
  g.stroke();
}
/* blocco con faccia superiore e frontale */
function box(g, x, y, w, d, h, top, front, ink, lw, r) {
  g.fillStyle = front;
  g.strokeStyle = ink;
  g.lineWidth = lw;
  rr(g, x, y + d * 0.5 - h, w, d * 0.5 + h, r);
  g.fill();
  g.stroke();
  g.fillStyle = top;
  rr(g, x, y - h, w, d, r);
  g.fill();
  g.stroke();
}
function furniture(g, c, x, y, T, C, m, X, Y) {
  const lw = Math.max(1, T * 0.045),
    at = (a, b) => m.ch[(Y + b) * m.W + X + a] === c,
    L = at(-1, 0),
    R = at(1, 0),
    U = at(0, -1),
    D = at(0, 1);
  const s = T * 0.08,
    x0 = L ? x : x + s,
    x1 = R ? x + T + 0.5 : x + T - s,
    y0 = U ? y : y + s,
    y1 = D ? y + T : y + T - s,
    w = x1 - x0,
    d = y1 - y0;
  g.lineJoin = 'round';
  if (!'P$'.includes(c)) {
    g.fillStyle = C.shade;
    g.fillRect(x0, y0 + T * 0.1, w + T * 0.1, d);
  }
  const slab = (h, top, front) => {
    // senza bordi interni tra celle uguali
    g.fillStyle = front;
    g.fillRect(x0, y1 - h - 0.5, w, h + 0.5);
    g.fillStyle = top;
    g.fillRect(x0, y0 - h, w, d);
    g.strokeStyle = C.ink;
    g.lineWidth = lw;
    g.beginPath();
    if (!L) {
      g.moveTo(x0, y0 - h);
      g.lineTo(x0, D ? y1 - h : y1);
    }
    if (!R) {
      g.moveTo(x1, y0 - h);
      g.lineTo(x1, D ? y1 - h : y1);
    }
    if (!U) {
      g.moveTo(x0, y0 - h);
      g.lineTo(x1, y0 - h);
    }
    if (!D) {
      g.moveTo(x0, y1 - h);
      g.lineTo(x1, y1 - h);
      g.moveTo(x0, y1);
      g.lineTo(x1, y1);
    }
    g.stroke();
  };
  if (c === 'S') {
    const h = T * 0.62;
    slab(h, C.fur3, C.fur);
    if (!D) {
      g.fillStyle = C.ink;
      for (let r = 0; r < 2; r++) {
        const by = y1 - h + h * (0.12 + r * 0.46);
        for (let i = 0; i < 6; i++) {
          const k = (X * 5 + i * 3 + r * 7) % 5;
          g.globalAlpha = 0.25 + k * 0.15;
          g.fillRect(x + T * (0.12 + i * 0.135), by + k * T * 0.012, T * 0.09, h * 0.34 - k * T * 0.012);
        }
        g.globalAlpha = 1;
        g.fillRect(x0, by + h * 0.36, w, lw * 0.6);
      }
    }
  } else if (c === 'R') {
    const h = T * 0.62;
    slab(h, C.fur2, C.top);
    if (!D) {
      for (let r = 0; r < 4; r++) {
        g.fillStyle = C.fur3;
        g.fillRect(x + T * 0.16, y1 - h + h * (0.1 + r * 0.22), T * 0.68, h * 0.12);
        g.fillStyle = '#ffce1f';
        g.fillRect(x + T * (0.2 + ((X + r * 3 + Y) % 4) * 0.06), y1 - h + h * (0.13 + r * 0.22), T * 0.05, h * 0.06);
      }
    }
  } else if (c === 'K') slab(T * 0.26, C.fur, C.fur3);
  else if (c === 'T') {
    const h = T * 0.2;
    g.fillStyle = C.fur3;
    g.strokeStyle = C.ink;
    g.lineWidth = lw;
    slab(h, C.fur, C.fur2);
  } else if (c === 'C') {
    slab(T * 0.22, C.fur, C.fur2);
    g.fillStyle = C.ink;
    rr(g, x + T * 0.28, y - T * 0.2, T * 0.44, T * 0.34, T * 0.04);
    g.fill();
    g.fillStyle = C.fur3;
    g.fillRect(x + T * 0.33, y - T * 0.15, T * 0.34, T * 0.22);
  } else if (c === 'O') {
    slab(T * 0.2, C.fur2, C.fur3);
    g.fillStyle = C.fur;
    g.strokeStyle = C.ink;
    g.lineWidth = lw * 0.7;
    rr(g, x + T * 0.14, y + T * 0.16, T * 0.72, T * 0.42, T * 0.1);
    g.fill();
    g.stroke();
  } else if (c === 'B') {
    slab(T * 0.16, C.fur, C.fur3);
    if (!U) {
      g.fillStyle = C.fur2;
      g.strokeStyle = C.ink;
      g.lineWidth = lw * 0.7;
      rr(g, x + T * 0.18, y + T * 0.02, T * 0.64, T * 0.3, T * 0.08);
      g.fill();
      g.stroke();
    }
  } else if (c === 'P') {
    g.fillStyle = C.shade;
    g.beginPath();
    g.ellipse(x + T * 0.55, y + T * 0.78, T * 0.3, T * 0.12, 0, 0, TAU);
    g.fill();
    g.fillStyle = C.fur3;
    g.strokeStyle = C.ink;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(x + T * 0.3, y + T * 0.45);
    g.lineTo(x + T * 0.7, y + T * 0.45);
    g.lineTo(x + T * 0.63, y + T * 0.82);
    g.lineTo(x + T * 0.37, y + T * 0.82);
    g.closePath();
    g.fill();
    g.stroke();
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * (0.08 + i * 0.14);
      g.fillStyle = i % 2 ? C.fur : C.fur2;
      g.save();
      g.translate(x + T * 0.5, y + T * 0.45);
      g.rotate(a);
      g.beginPath();
      g.ellipse(T * 0.26, 0, T * 0.24, T * 0.085, 0, 0, TAU);
      g.fill();
      g.stroke();
      g.restore();
    }
  }
}
function wallTile(g, m, X, Y, x, y, T, h, C) {
  const below = Y < m.H - 1 ? m.ch[(Y + 1) * m.W + X] : ' ';
  if (below !== '#') {
    g.fillStyle = C.front;
    g.fillRect(x - 0.3, y + T - h, T + 0.6, h);
  }
  g.fillStyle = C.top;
  g.fillRect(x - 0.3, y - h - 0.3, T + 0.6, T + 0.6);
}
/* da che lati prosegue una vetrata: nord, est, sud, ovest. Muri, porte e altri vetri contano allo stesso modo */
export function panes(m, i) {
  const W = m.W,
    x = i % W,
    on = (ok, j) => ok && '#G+E'.includes(m.ch[j]);
  let n = on(i >= W, i - W),
    e = on(x < W - 1, i + 1),
    s = on(i + W < m.N, i + W),
    w = on(x > 0, i - 1);
  // un capo libero arriva comunque al bordo della casella
  if (!e && !w && (n || s)) n = s = true;
  else if (!n && !s) e = w = true;
  return [n, e, s, w];
}
function glassTile(g, m, X, Y, x, y, T, h, night) {
  const [n, e, s, w] = panes(m, Y * m.W + X);
  g.fillStyle = night ? 'rgba(190,235,240,.16)' : 'rgba(120,170,180,.28)';
  g.strokeStyle = night ? '#9fd3da' : '#161616';
  g.lineWidth = Math.max(1, T * 0.05);
  if (n || s) {
    const a = y - h + (n ? 0 : T * 0.5),
      b = y + (s ? T : T * 0.6);
    g.fillRect(x + T * 0.4, a, T * 0.2, b - a);
    g.beginPath();
    g.moveTo(x + T * 0.4, a);
    g.lineTo(x + T * 0.4, b);
    g.moveTo(x + T * 0.6, a);
    g.lineTo(x + T * 0.6, b);
    g.stroke();
  }
  if (e || w) {
    const a = x + (w ? 0 : T * 0.5),
      b = x + (e ? T : T * 0.5);
    g.fillRect(a, y + T * 0.6 - h, b - a, h);
    g.strokeRect(a, y + T * 0.6 - h, b - a, h);
  }
}
const LOOT = {
  // bottini: disegnati grandi, riconoscibili
  default(g, T) {
    g.beginPath();
    g.moveTo(0, -T * 0.3);
    g.lineTo(T * 0.26, -T * 0.08);
    g.lineTo(0, T * 0.26);
    g.lineTo(-T * 0.26, -T * 0.08);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-T * 0.26, -T * 0.08);
    g.lineTo(T * 0.26, -T * 0.08);
    g.moveTo(-T * 0.1, -T * 0.08);
    g.lineTo(0, T * 0.26);
    g.lineTo(T * 0.1, -T * 0.08);
    g.stroke();
  },
  caseificio(g, T) {
    g.beginPath();
    g.ellipse(0, T * 0.1, T * 0.34, T * 0.17, 0, 0, Math.PI);
    g.lineTo(-T * 0.34, -T * 0.1);
    g.lineTo(T * 0.34, -T * 0.1);
    g.lineTo(T * 0.34, T * 0.1);
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(0, -T * 0.1, T * 0.34, T * 0.17, 0, 0, TAU);
    g.fill();
    g.stroke();
  },
  forno(g, T) {
    g.beginPath();
    g.arc(0, 0, T * 0.26, Math.PI, 0);
    g.closePath();
    g.fill();
    g.stroke();
    rr(g, -T * 0.28, 0, T * 0.56, T * 0.24, T * 0.05);
    g.fillStyle = '#fff';
    g.fill();
    g.stroke();
  },
  carta(g, T) {
    rr(g, -T * 0.22, -T * 0.3, T * 0.44, T * 0.56, T * 0.03);
    g.fill();
    g.stroke();
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      g.moveTo(-T * 0.13, -T * 0.17 + i * T * 0.1);
      g.lineTo(T * (0.13 - (i % 2) * 0.08), -T * 0.17 + i * T * 0.1);
    }
    g.stroke();
  },
  quadro(g, T) {
    g.strokeRect(-T * 0.3, -T * 0.26, T * 0.6, T * 0.48);
    g.fillRect(-T * 0.3, -T * 0.26, T * 0.6, T * 0.48);
    g.fillStyle = '#fff';
    g.fillRect(-T * 0.2, -T * 0.17, T * 0.4, T * 0.3);
    g.strokeRect(-T * 0.2, -T * 0.17, T * 0.4, T * 0.3);
    g.beginPath();
    g.moveTo(-T * 0.2, T * 0.1);
    g.lineTo(-T * 0.05, -T * 0.06);
    g.lineTo(T * 0.06, T * 0.06);
    g.lineTo(T * 0.12, 0);
    g.lineTo(T * 0.2, T * 0.1);
    g.stroke();
  },
  datacenter(g, T) {
    rr(g, -T * 0.26, -T * 0.18, T * 0.52, T * 0.36, T * 0.05);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(-T * 0.06, 0, T * 0.11, 0, TAU);
    g.stroke();
    g.beginPath();
    g.moveTo(-T * 0.06, 0);
    g.lineTo(T * 0.18, T * 0.09);
    g.stroke();
  },
  tronchese(g, T) {
    rr(g, -T * 0.28, -T * 0.28, T * 0.56, T * 0.54, T * 0.05);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(0, 0, T * 0.13, 0, TAU);
    g.moveTo(-T * 0.13, 0);
    g.lineTo(T * 0.13, 0);
    g.moveTo(0, -T * 0.13);
    g.lineTo(0, T * 0.13);
    g.stroke();
  },
  villa(g, T) {
    g.beginPath();
    g.moveTo(-T * 0.2, -T * 0.28);
    g.lineTo(T * 0.2, -T * 0.28);
    g.quadraticCurveTo(T * 0.2, T * 0.05, 0, T * 0.08);
    g.quadraticCurveTo(-T * 0.2, T * 0.05, -T * 0.2, -T * 0.28);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(0, T * 0.08);
    g.lineTo(0, T * 0.2);
    g.moveTo(-T * 0.14, T * 0.22);
    g.lineTo(T * 0.14, T * 0.22);
    g.stroke();
  },
  ultimo(g, T) {
    g.beginPath();
    g.arc(0, -T * 0.02, T * 0.27, Math.PI, 0);
    g.lineTo(T * 0.24, T * 0.24);
    g.lineTo(-T * 0.24, T * 0.24);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#fff';
    rr(g, -T * 0.18, -T * 0.08, T * 0.36, T * 0.13, T * 0.06);
    g.fill();
    g.stroke();
  }
};
LOOT.tabacchi = LOOT.canonica = LOOT.gattara = LOOT.archivio = LOOT.carta;
LOOT.museo = LOOT.quadro;

/* ---------- personaggi: origine ai piedi, unità T ---------- */
function thief(g, x, y, T, o) {
  // o: {face:±1, walk:fase, night, bag, still}
  const b = o.still ? 0 : Math.abs(Math.sin(o.walk * Math.PI)) * T * 0.05,
    ink = '#0b1416',
    edge = o.night ? '#e9fbff' : '#161616';
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgba(0,10,14,.32)';
  g.beginPath();
  g.ellipse(0, 0, T * 0.27, T * 0.1, 0, 0, TAU);
  g.fill();
  g.scale(o.face < 0 ? -1 : 1, 1);
  g.lineCap = g.lineJoin = 'round';
  const s = o.still ? 0 : Math.sin(o.walk * Math.PI) * T * 0.13;
  const pass = (col, w) => {
    g.strokeStyle = g.fillStyle = col;
    g.lineWidth = T * 0.11 + w;
    g.beginPath();
    g.moveTo(-T * 0.05, -T * 0.24);
    g.lineTo(-T * 0.05 + s, -T * 0.04);
    g.moveTo(T * 0.05, -T * 0.24);
    g.lineTo(T * 0.05 - s, -T * 0.04);
    g.stroke();
    g.lineWidth = T * 0.3 + w;
    g.beginPath();
    g.moveTo(-T * 0.01, -T * 0.34 - b);
    g.lineTo(T * 0.02, -T * 0.46 - b);
    g.stroke();
    g.beginPath();
    g.arc(T * 0.04, -T * 0.74 - b, T * 0.185 + w / 2, 0, TAU);
    g.fill();
  };
  if (o.bag) {
    g.fillStyle = '#fff';
    g.strokeStyle = '#161616';
    g.lineWidth = T * 0.04;
    g.beginPath();
    g.ellipse(-T * 0.24, -T * 0.42 - b, T * 0.19, T * 0.22, 0.3, 0, TAU);
    g.fill();
    g.stroke();
  }
  pass(edge, T * 0.07);
  pass(ink, 0);
  g.strokeStyle = '#ffce1f';
  g.lineWidth = T * 0.09;
  g.beginPath();
  g.moveTo(T * 0.14, -T * 0.56 - b);
  g.lineTo(-T * 0.1, -T * 0.57 - b);
  g.quadraticCurveTo(-T * 0.28, -T * 0.6 - b - s * 0.3, -T * 0.36, -T * 0.5 - b + s * 0.5);
  g.stroke();
  g.fillStyle = '#fff';
  rr(g, -T * 0.01, -T * 0.82 - b, T * 0.225, T * 0.11, T * 0.055);
  g.fill();
  g.fillStyle = ink;
  g.beginPath();
  g.arc(T * 0.07, -T * 0.765 - b, T * 0.025, 0, TAU);
  g.arc(T * 0.16, -T * 0.765 - b, T * 0.025, 0, TAU);
  g.fill();
  g.restore();
}
function cat(g, x, y, T, o) {
  // o: {face, walk, night, sit, t}
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgba(0,10,14,.28)';
  g.beginPath();
  g.ellipse(0, 0, T * 0.24, T * 0.07, 0, 0, TAU);
  g.fill();
  g.scale(o.face < 0 ? -1 : 1, 1);
  g.lineCap = g.lineJoin = 'round';
  const s = o.sit ? 0 : Math.sin(o.walk * TAU) * T * 0.05,
    tw = Math.sin(o.t * 3) * T * 0.05,
    edge = o.night ? '#e9fbff' : '#fff';
  for (const [col, w] of [
    [edge, T * 0.055],
    ['#0b1416', 0]
  ]) {
    g.strokeStyle = g.fillStyle = col;
    g.lineWidth = T * 0.07 + w;
    g.beginPath();
    if (o.sit) {
      g.moveTo(-T * 0.12, -T * 0.04);
      g.quadraticCurveTo(-T * 0.34, -T * 0.02, -T * 0.32, -T * 0.16 + tw);
    } else {
      g.moveTo(-T * 0.2, -T * 0.2);
      g.quadraticCurveTo(-T * 0.36, -T * 0.26, -T * 0.3 + tw, -T * 0.46);
      for (const [a, q] of [
        [-0.17, 1],
        [-0.1, -1],
        [0.09, 1],
        [0.16, -1]
      ]) {
        g.moveTo(T * a, -T * 0.14);
        g.lineTo(T * a + s * q, -T * 0.03);
      }
    }
    g.stroke();
    g.beginPath();
    if (o.sit) g.ellipse(-T * 0.02, -T * 0.17, T * 0.14 + w / 2, T * 0.18 + w / 2, 0, 0, TAU);
    else g.ellipse(-T * 0.02, -T * 0.2, T * 0.23 + w / 2, T * 0.105 + w / 2, 0, 0, TAU);
    g.fill();
    const hx = o.sit ? T * 0.04 : T * 0.22,
      hy = o.sit ? -T * 0.4 : -T * 0.31;
    g.beginPath();
    g.arc(hx, hy, T * 0.125 + w / 2, 0, TAU);
    g.fill();
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(hx - T * 0.12, hy - T * 0.03);
    g.lineTo(hx - T * 0.1, hy - T * 0.22);
    g.lineTo(hx - T * 0.01, hy - T * 0.1);
    g.lineTo(hx + T * 0.08, hy - T * 0.22);
    g.lineTo(hx + T * 0.12, hy - T * 0.03);
    g.closePath();
    g.fill();
    if (w) g.stroke();
    if (!w) {
      g.fillStyle = '#ffce1f';
      if (Math.sin(o.t * 0.9) < 0.97) {
        g.beginPath();
        g.ellipse(hx + T * 0.005, hy - T * 0.01, T * 0.022, T * 0.032, 0, 0, TAU);
        g.ellipse(hx + T * 0.075, hy - T * 0.01, T * 0.022, T * 0.032, 0, 0, TAU);
        g.fill();
      }
    }
  }
  g.restore();
}
/* icona dispositivo: forme diverse, mai solo colore */
function device(g, d, x, y, r, o) {
  o = o || {};
  g.save();
  g.translate(x, y);
  g.lineJoin = g.lineCap = 'round';
  const a = rad(o.dir === undefined ? d.a || 0 : o.dir),
    ink = '#161616';
  g.lineWidth = r * 0.16;
  g.strokeStyle = o.sel ? '#1557ff' : ink;
  g.fillStyle = o.off ? '#8b9496' : '#ffce1f';
  if (d.k === 'contact') {
    rr(g, -r * 0.95, -r * 0.5, r * 0.8, r, r * 0.15);
    g.fill();
    g.stroke();
    rr(g, r * 0.15, -r * 0.5, r * 0.8, r, r * 0.15);
    g.fillStyle = '#fff';
    g.fill();
    g.stroke();
  } else if (d.k === 'mat') {
    g.fillStyle = '#5f6b6c';
    rr(g, -r * 0.9, -r * 0.7, r * 1.8, r * 1.4, r * 0.2);
    g.fill();
    g.stroke();
    g.strokeStyle = '#ffce1f';
    g.lineWidth = r * 0.15;
    for (const y of [-0.3, 0, 0.3]) {
      g.beginPath();
      g.moveTo(-r * 0.5, y * r);
      g.lineTo(r * 0.5, y * r);
      g.stroke();
    }
  } else if (d.k === 'beam') {
    if (o.dir !== undefined && !o.flat) g.rotate(a);
    g.beginPath();
    g.moveTo(-r * 0.7, -r * 0.28);
    g.lineTo(r * 0.7, -r * 0.28);
    g.moveTo(-r * 0.7, r * 0.28);
    g.lineTo(r * 0.7, r * 0.28);
    g.lineWidth = r * 0.13;
    g.setLineDash([r * 0.2, r * 0.16]);
    g.stroke();
    g.setLineDash([]);
    g.lineWidth = r * 0.16;
    for (const x of [-1, 1]) {
      rr(g, x * r * 0.82 - r * 0.2, -r * 0.8, r * 0.4, r * 1.6, r * 0.12);
      g.fill();
      g.stroke();
    }
  } else if (d.k === 'pir') {
    g.beginPath();
    g.arc(0, r * 0.3, r * 0.85, Math.PI, 0);
    g.closePath();
    g.fill();
    g.stroke();
    g.lineWidth = r * 0.13;
    g.beginPath();
    g.arc(0, r * 0.3, r * 0.42, Math.PI * 1.1, -Math.PI * 0.1);
    g.stroke();
    g.beginPath();
    g.arc(0, r * 0.1, r * 0.1, 0, TAU);
    g.fillStyle = ink;
    g.fill();
  } else {
    g.rotate(a);
    const w = d.k === 'wide' ? r * 1.05 : r * 0.72;
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(r * 0.45, -w * 0.55);
    g.lineTo(r * 1.15, -w * 0.85);
    g.lineTo(r * 1.15, w * 0.85);
    g.lineTo(r * 0.45, w * 0.55);
    g.closePath();
    g.fill();
    g.fillStyle = o.off ? '#8b9496' : '#ffce1f';
    rr(g, -r * 0.85, -r * 0.55, r * 1.45, r * 1.1, r * 0.25);
    g.fill();
    g.stroke();
    if (d.k === 'ptz') {
      g.beginPath();
      g.arc(-r * 0.1, 0, r * 0.98, 0.75, TAU - 0.75);
      g.setLineDash([r * 0.3, r * 0.28]);
      g.stroke();
      g.setLineDash([]);
    }
  }
  if (o.off) {
    g.rotate(d.k === 'pir' || d.k === 'contact' ? 0 : -a);
    g.strokeStyle = '#fff';
    g.lineWidth = r * 0.42;
    g.beginPath();
    g.moveTo(-r, -r);
    g.lineTo(r, r);
    g.moveTo(r, -r);
    g.lineTo(-r, r);
    g.stroke();
    g.strokeStyle = ink;
    g.lineWidth = r * 0.2;
    g.stroke();
  }
  g.restore();
}
function cast(m, x, y, a, R, recess = true) {
  // distanza al primo ostacolo opaco (DDA)
  const dx = Math.cos(a),
    dy = Math.sin(a);
  let cx = x | 0,
    cy = y | 0;
  const sx = dx > 0 ? 1 : -1,
    sy = dy > 0 ? 1 : -1,
    tx = Math.abs(1 / dx),
    ty = Math.abs(1 / dy);
  let mx = dx ? (dx > 0 ? cx + 1 - x : x - cx) * tx : 1e9,
    my = dy ? (dy > 0 ? cy + 1 - y : y - cy) * ty : 1e9,
    t = 0;
  for (;;) {
    if (mx < my) {
      t = mx;
      mx += tx;
      cx += sx;
    } else {
      t = my;
      my += ty;
      cy += sy;
    }
    if (t > R) return R;
    if (cx < 0 || cy < 0 || cx >= m.W || cy >= m.H) return t + 0.02;
    const i = cy * m.W + cx;
    if (recess && (m.ch[i] === '+' || m.ch[i] === 'E')) {
      // la luce entra nel vano e si ferma sull'anta, che sta a metà della casella
      const flat = cx > 0 && cx < m.W - 1 && m.solid[i - 1] && m.solid[i + 1],
        leaf = flat ? (dy ? (cy + 0.5 - y) / dy : 1e9) : dx ? (cx + 0.5 - x) / dx : 1e9;
      return Math.min(R, leaf > t ? leaf : 1e9, mx, my);
    }
    if (m.opaque[i]) return t + 0.02;
  }
}
function conePoly(m, d, phase, recess) {
  const K = KIND[d.k],
    x = (d.c % m.W) + 0.5,
    y = ((d.c / m.W) | 0) + 0.5,
    full = d.k === 'pir',
    a0 = full ? 0 : rad(dirAt(d, phase) - K.fov / 2),
    sp = full ? TAU : rad(K.fov),
    n = Math.ceil(sp / 0.009),
    pts = full ? [] : [[x, y]];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (sp * i) / n,
      r = cast(m, x, y, a, K.range, recess);
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  return pts;
}

/* strada verso il punto toccato: puntini e un cerchio dove si arriva */
export function drawWay(g, way, proj, T) {
  const p = way.map(q => proj(...q)),
    e = p[p.length - 1],
    r = Math.max(5, T * 0.24);
  g.save();
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = '#fff';
  g.lineWidth = Math.max(2.5, T * 0.09);
  g.setLineDash([0.1, Math.max(7, T * 0.28)]);
  g.beginPath();
  for (const q of [...p].reverse()) g.lineTo(q[0], q[1]);
  g.stroke();
  g.setLineDash([]);
  g.lineWidth = 2;
  g.beginPath();
  g.arc(e[0], e[1], r, 0, 7);
  g.stroke();
  g.restore();
}
class Board {
  constructor(cv) {
    this.cv = cv;
    this.g = cv.getContext('2d');
    this.dpr = 1;
    this.T = 20;
    this.ox = this.oy = 0;
  }
  setMap(m, theme) {
    this.m = m;
    this.theme = theme;
    this.floorOf = m.ch.map((c, i) => {
      if (PC.isFloor(c)) return c;
      for (const d of [-1, 1, -m.W, m.W, -2, 2]) {
        const q = m.ch[i + d];
        if (q && PC.isFloor(q)) return q;
      }
      return '.';
    });
    this.key = '';
  }
  resize(w, h, pad) {
    if (pad) this.pads = pad;
    const [pt, pr, pb, pl] = this.pads || [0, 0, 0, 0];
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.cv.width = w * this.dpr;
    this.cv.height = h * this.dpr;
    this.cv.style.width = w + 'px';
    this.cv.style.height = h + 'px';
    const m = this.m,
      aw = w - pl - pr,
      ah = h - pt - pb;
    this.T = Math.max(8, Math.floor(Math.min((aw - 20) / m.W, (ah - 20) / (m.H + 0.75)) * this.dpr) / this.dpr);
    this.ox = Math.round(pl + (aw - m.W * this.T) / 2);
    this.oy = Math.round(pt + (ah - (m.H + 0.55) * this.T) / 2 + this.T * 0.55);
    this.bake();
  }
  bake() {
    const m = this.m,
      s = this.dpr,
      T = this.T * s,
      h = T * 0.42;
    this.H = h;
    this.layers = {};
    for (const [n, C] of [
      ['day', DAY],
      ['night', NIGHT]
    ]) {
      const f = mk(m.W * T, m.H * T),
        g = f.getContext('2d'),
        rows = [];
      for (let i = 0; i < m.N; i++) {
        const c = m.ch[i],
          X = i % m.W,
          Y = (i / m.W) | 0;
        if (c === ' ') continue;
        if (c === '#') {
          g.fillStyle = C.top;
          g.fillRect(X * T, Y * T, T + 0.6, T + 0.6);
        } else floorTile(g, this.floorOf[i], X * T, Y * T, T, C, X, Y);
      }
      // ombra dei muri sul pavimento
      g.fillStyle = C.shade;
      for (let i = m.W; i < m.N; i++)
        if (m.ch[i] !== '#' && m.ch[i - m.W] === '#') g.fillRect((i % m.W) * T, ((i / m.W) | 0) * T, T + 0.5, T * 0.16);
      for (let i = 1; i < m.N; i++)
        if (i % m.W && m.ch[i] !== '#' && m.ch[i - 1] === '#') g.fillRect((i % m.W) * T, ((i / m.W) | 0) * T, T * 0.1, T + 0.5);
      for (let Y = 0; Y < m.H; Y++) {
        const c = mk(m.W * T, T + h * 1.6),
          q = c.getContext('2d'),
          y0 = h * 1.4;
        for (let X = 0; X < m.W; X++) {
          const k = m.ch[Y * m.W + X];
          if (k === '#') wallTile(q, m, X, Y, X * T, y0, T, h, C);
          else if (k === 'G') glassTile(q, m, X, Y, X * T, y0, T, h, n === 'night');
          else if ('SRTCOBPK'.includes(k)) furniture(q, k, X * T, y0, T, C, m, X, Y);
        }
        rows.push(c);
      }
      this.layers[n] = { f, rows };
    }
    this.rowOff = h * 1.4;
    const cl = (this.clip = new Path2D()); // pavimento visibile, senza la cima dei muri
    for (let i = 0; i < m.N; i++)
      if (m.ch[i] !== '#' && m.ch[i] !== ' ') {
        const hid = m.ch[i + m.W] === '#' ? h : 0;
        cl.rect((i % m.W) * T, ((i / m.W) | 0) * T, T + 0.5, T - hid + 0.5);
      }
  }
  // la pianta piatta non ruota: comandi della vista senza effetto
  orbit() {}
  focus() {}
  unfocus() {}
  zoomAt() {}
  pan() {}
  home() {}
  ease() {}
  get view() {
    return { yaw: 0 };
  }
  get moved() {
    return false;
  }
  cell(px, py) {
    const X = Math.floor((px - this.ox) / this.T),
      Y = Math.floor((py - this.oy) / this.T);
    return X < 0 || Y < 0 || X >= this.m.W || Y >= this.m.H ? -1 : Y * this.m.W + X;
  }
  pos(px, py) {
    return [(px - this.ox) / this.T, (py - this.oy) / this.T];
  }
  coverage(devs) {
    const m = this.m,
      cov = new Float32Array(m.N);
    for (const d of devs) {
      if (isTrip(d.k)) continue;
      if (d.k === 'ptz') {
        for (let i = 0; i < m.N; i++) {
          if (m.solid[i]) continue;
          let s = 0;
          for (let p = 0; p < PC.P; p += 2) s += seen(m, d, (i % m.W) + 0.5, ((i / m.W) | 0) + 0.5, p);
          cov[i] += s / (PC.P / 2);
        }
      } else {
        const f = PC.field(m, d, 1);
        for (let i = 0; i < m.N; i++) cov[i] += f[i];
      }
    }
    return cov;
  }
  draw(st) {
    const { g, m, dpr } = this,
      T = this.T * dpr,
      n = st.night || 0,
      t = st.t || 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.cv.width, this.cv.height);
    g.translate(this.ox * dpr, this.oy * dpr);
    const A = n < 1,
      B = n > 0,
      L = this.layers,
      cx = c => ((c % m.W) + 0.5) * T,
      cy = c => (((c / m.W) | 0) + 0.5) * T;
    if (A) g.drawImage(L.day.f, 0, 0);
    if (B) {
      g.globalAlpha = n;
      g.drawImage(L.night.f, 0, 0);
      g.globalAlpha = 1;
    }
    // zona vincolata
    if (n < 1 && st.plan) {
      g.save();
      g.globalAlpha = 1 - n;
      g.strokeStyle = '#9aa4a6';
      g.lineWidth = Math.max(1, T * 0.04);
      g.beginPath();
      for (let i = 0; i < m.N; i++)
        if (m.ban[i]) {
          const x = (i % m.W) * T,
            y = ((i / m.W) | 0) * T;
          g.moveTo(x, y + T);
          g.lineTo(x + T, y);
          g.moveTo(x, y + T * 0.5);
          g.lineTo(x + T * 0.5, y);
          g.moveTo(x + T * 0.5, y + T);
          g.lineTo(x + T, y + T * 0.5);
        }
      g.stroke();
      g.restore();
    }
    // coni
    const devs = st.devs || [],
      polys = [];
    const cone = (d, alpha, ghost) => {
      if (isTrip(d.k)) {
        if (d.k === 'beam') {
          const c = PC.trips(m, d),
            z = c[c.length - 1];
          g.strokeStyle = n > 0.5 ? '#ffce1f' : '#1557ff';
          g.lineWidth = T * 0.08;
          g.setLineDash([T * 0.2, T * 0.12]);
          g.beginPath();
          g.moveTo(cx(d.c), cy(d.c));
          g.lineTo(cx(z), cy(z));
          g.stroke();
          g.setLineDash([]);
        }
        return;
      }
      const p = conePoly(m, d, st.phase || 0);
      polys.push(p);
      g.beginPath();
      p.forEach(([x, y], i) => (i ? g.lineTo(x * T, y * T) : g.moveTo(x * T, y * T)));
      g.closePath();
      const X = cx(d.c),
        Y = cy(d.c),
        R = KIND[d.k].range * T,
        q = g.createRadialGradient(X, Y, T * 0.4, X, Y, R);
      if (n > 0.5) {
        q.addColorStop(0, `rgba(226,250,250,${0.72 * alpha})`);
        q.addColorStop(1, `rgba(170,225,228,${0.2 * alpha})`);
        g.fillStyle = q;
        g.fill();
        g.strokeStyle = `rgba(235,255,255,${0.55 * alpha})`;
        g.lineWidth = Math.max(1, T * 0.03);
        g.stroke();
      } else {
        q.addColorStop(0, `rgba(255,206,31,${0.85 * alpha})`);
        q.addColorStop(1, `rgba(255,206,31,${0.28 * alpha})`);
        g.fillStyle = q;
        g.fill();
        g.strokeStyle = ghost ? '#1557ff' : '#161616';
        g.lineWidth = Math.max(1, T * (ghost ? 0.06 : 0.03));
        if (ghost) g.setLineDash([T * 0.2, T * 0.15]);
        g.stroke();
        g.setLineDash([]);
      }
      if (d.k === 'ptz' && n < 0.5) {
        g.strokeStyle = '#161616';
        g.lineWidth = T * 0.04;
        g.setLineDash([T * 0.12, T * 0.16]);
        for (const s of [-1, 1]) {
          const a = rad(d.a + s * (KIND.ptz.sweep + KIND.ptz.fov / 2)),
            r = Math.min(cast(m, (d.c % m.W) + 0.5, ((d.c / m.W) | 0) + 0.5, a, 9));
          g.beginPath();
          g.moveTo(X, Y);
          g.lineTo(X + Math.cos(a) * r * T, Y + Math.sin(a) * r * T);
          g.stroke();
        }
        g.setLineDash([]);
      }
    };
    devs.forEach((d, i) => {
      if (i !== st.cut) cone(d, 1);
    });
    if (st.ghost) cone(st.ghost, 0.6, true);
    if (st.hint) cone(st.hint, 0.35, true);
    if (st.reach)
      for (let i = 0; i < m.N; i++)
        if (!m.solid[i] && st.reach[i] < 100) {
          g.fillStyle = `rgba(255,255,255,${0.6 * (1 - st.reach[i] / 100) + 0.06})`;
          g.fillRect((i % m.W) * T + 1, ((i / m.W) | 0) * T + 1, T - 2, T - 2);
        }
    // copertura: punti neri, più grandi = più riconoscibile
    if (st.cov && n < 0.5) {
      g.fillStyle = '#161616';
      for (let i = 0; i < m.N; i++)
        if (st.cov[i] > 0.5 && !m.solid[i]) {
          g.beginPath();
          g.arc(cx(i), cy(i), T * Math.min(0.2, 0.04 + st.cov[i] * 0.0065), 0, TAU);
          g.fill();
        }
    }
    // ronda del gatto
    if (st.loop && st.loop.length && n < 1 && st.plan) {
      g.save();
      g.globalAlpha = 1 - n;
      g.fillStyle = '#161616';
      st.loop.forEach((c, i) => {
        if (i % 2) return;
        const nx = st.loop[(i + 1) % st.loop.length],
          a = Math.atan2(cy(nx) - cy(c), cx(nx) - cx(c));
        g.save();
        g.translate(cx(c), cy(c));
        g.rotate(a);
        const s = i % 4 ? 1 : -1,
          r = T * 0.075;
        g.translate(0, s * T * 0.1);
        g.beginPath();
        g.ellipse(-r * 0.5, 0, r * 1.15, r, 0, 0, TAU);
        g.fill();
        for (const q of [-1, 0, 1]) {
          g.beginPath();
          g.arc(r * 1.25, q * r * 0.95, r * 0.42, 0, TAU);
          g.fill();
        }
        g.restore();
      });
      g.restore();
    }
    // percorsi
    const pathLine = (pts, col, w, dash) => {
      if (!pts || pts.length < 2) return;
      g.strokeStyle = col;
      g.lineWidth = w;
      g.lineCap = g.lineJoin = 'round';
      if (dash) g.setLineDash(dash);
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(p[0] * T, p[1] * T) : g.moveTo(p[0] * T, p[1] * T)));
      g.stroke();
      g.setLineDash([]);
    };
    if (st.trail) {
      pathLine(st.trail, n > 0.5 ? '#051a1f' : '#fff', T * 0.26);
      pathLine(st.trail, n > 0.5 ? '#fff' : '#1557ff', T * 0.12, st.trailDash ? [T * 0.02, T * 0.24] : null);
      if (st.trailMarks)
        st.trailMarks.forEach(k => {
          g.fillStyle = n > 0.5 ? '#fff' : '#1557ff';
          g.strokeStyle = n > 0.5 ? '#051a1f' : '#fff';
          g.lineWidth = T * 0.05;
          g.beginPath();
          g.arc(k[0] * T, k[1] * T, T * (0.1 + Math.min(0.26, k[2] * 0.008)), 0, TAU);
          g.fill();
          g.stroke();
        });
    }
    // righe: arredi, porte, bottino, personaggi
    const acts = [];
    if (st.thief)
      acts.push([st.thief.y, () => thief(g, st.thief.x * T, st.thief.y * T + T * 0.22, T * 1.12, { ...st.thief, night: n > 0.5 })]);
    if (st.cat) acts.push([st.cat.y, () => cat(g, st.cat.x * T, st.cat.y * T + T * 0.2, T * 1.15, { ...st.cat, t, night: n > 0.5 })]);
    acts.sort((a, b) => a[0] - b[0]);
    for (let Y = 0; Y < m.H; Y++) {
      if (A) g.drawImage(L.day.rows[Y], 0, Y * T - this.rowOff);
      if (B) {
        g.globalAlpha = n;
        g.drawImage(L.night.rows[Y], 0, Y * T - this.rowOff);
        g.globalAlpha = 1;
      }
      for (let X = 0; X < m.W; X++) {
        const i = Y * m.W + X,
          c = m.ch[i];
        if (c === '+' || c === 'E') this.door(i, X * T, Y * T, T, n, st);
        else if (c === '$') this.loot(i, X * T, Y * T, T, n, st);
      }
      for (const a of acts) if (Math.floor(a[0]) === Y) a[1]();
    }
    if (n > 0.3) {
      g.save();
      g.clip(this.clip);
      g.globalAlpha = 0.13 * n;
      g.fillStyle = '#e9fbff';
      for (const p of polys) {
        g.beginPath();
        p.forEach(([x, y], i) => (i ? g.lineTo(x * T, y * T) : g.moveTo(x * T, y * T)));
        g.fill();
      }
      g.restore();
    }
    // dispositivi
    const icon = (d, i, o) => {
      const x = cx(d.c),
        y = cy(d.c) - (d.k === 'contact' ? T * 0.35 : T * 0.05),
        r = Math.max(5 * dpr, T * 0.3);
      if (o.sel) {
        g.strokeStyle = '#fff';
        g.lineWidth = T * 0.16;
        g.beginPath();
        g.arc(x, y, r * 1.75, 0, TAU);
        g.stroke();
        g.strokeStyle = '#1557ff';
        g.lineWidth = T * 0.09;
        g.stroke();
      }
      if (n > 0.5 || d.k !== 'contact') {
        g.fillStyle = n > 0.5 ? '#fff' : 'rgba(255,255,255,.9)';
        g.beginPath();
        g.arc(x, y, r * 1.3, 0, TAU);
        g.fill();
      }
      device(g, d, x, y, r, { ...o, dir: dirAt(d, st.phase || 0) });
      if (i >= 0 && st.nums) {
        const fs = Math.max(11 * dpr, T * 0.4);
        g.font = `700 ${fs}px "Barlow Condensed",sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const nx = x + r * 1.45,
          ny = y - r * 1.35;
        g.fillStyle = '#161616';
        g.beginPath();
        g.arc(nx, ny, fs * 0.62, 0, TAU);
        g.fill();
        g.fillStyle = '#fff';
        g.fillText(i + 1, nx, ny + fs * 0.05);
      }
    };
    devs.forEach((d, i) => icon(d, i, { sel: i === st.sel, off: i === st.cut }));
    if (st.ghost) {
      g.globalAlpha = 0.75;
      icon(st.ghost, -1, {});
      g.globalAlpha = 1;
    }
    if (st.hint) {
      g.globalAlpha = 0.55 + 0.45 * Math.sin(t * 5);
      icon(st.hint, -1, {});
      g.globalAlpha = 1;
    }
    if (st.spots) {
      g.strokeStyle = '#1557ff';
      g.lineWidth = T * 0.07;
      for (const c of st.spots) {
        rr(g, (c % m.W) * T + T * 0.3, ((c / m.W) | 0) * T + T * 0.3, T * 0.4, T * 0.4, T * 0.08);
        g.stroke();
      }
    }
    if (st.grip)
      for (const [col, r] of [
        ['#fff', 0.42],
        ['#1557ff', 0.32]
      ]) {
        g.fillStyle = col;
        g.beginPath();
        g.arc(st.grip[0] * T, st.grip[1] * T, T * r, 0, TAU);
        g.fill();
      }
    if (st.cursor >= 0) {
      g.strokeStyle = '#1557ff';
      g.lineWidth = T * 0.1;
      g.strokeRect((st.cursor % m.W) * T, ((st.cursor / m.W) | 0) * T, T, T);
    }
    if (st.hearts)
      for (const h of st.hearts) {
        g.globalAlpha = Math.max(0, 1 - h.a);
        g.fillStyle = '#ffce1f';
        g.strokeStyle = '#161616';
        g.lineWidth = T * 0.04;
        const x = h.x * T + Math.sin(h.a * 6 + h.s) * T * 0.12,
          y = h.y * T - h.a * T * 1.3,
          s = T * 0.14;
        g.beginPath();
        g.moveTo(x, y + s);
        g.bezierCurveTo(x - s * 2, y - s * 0.4, x - s * 0.8, y - s * 1.6, x, y - s * 0.5);
        g.bezierCurveTo(x + s * 0.8, y - s * 1.6, x + s * 2, y - s * 0.4, x, y + s);
        g.fill();
        g.stroke();
        g.globalAlpha = 1;
      }
    if (st.way) drawWay(g, st.way, (x, y) => [x * T, y * T], T);
    if (st.eye) {
      const x = st.eye.x * T,
        y = st.eye.y * T - T * 1.25;
      g.font = `800 ${T * 0.8}px "Barlow Condensed",sans-serif`;
      g.textAlign = 'center';
      g.fillStyle = '#ffce1f';
      g.strokeStyle = '#161616';
      g.lineWidth = T * 0.14;
      g.lineJoin = 'round';
      g.strokeText('!', x, y);
      g.fillText('!', x, y);
    }
  }
  door(i, x, y, T, n, st) {
    const m = this.m,
      horiz = i % m.W > 0 && m.solid[i - 1] && i % m.W < m.W - 1 && m.solid[i + 1],
      h = this.H,
      C = n > 0.5 ? NIGHT : DAY,
      g = this.g,
      ent = m.ch[i] === 'E';
    const near = o => o && Math.abs(o.x - (i % m.W) - 0.5) < 0.95 && Math.abs(o.y - ((i / m.W) | 0) - 0.5) < 0.95,
      open = near(st.thief) || near(st.cat);
    g.strokeStyle = C.ink;
    g.lineWidth = Math.max(1, T * 0.05);
    g.fillStyle = C.door;
    if (horiz) {
      if (open) {
        g.fillRect(x, y - h * 0.6, T * 0.14, T * 0.8 + h * 0.3);
        g.strokeRect(x, y - h * 0.6, T * 0.14, T * 0.8 + h * 0.3);
      } else {
        g.fillRect(x, y + T * 0.62 - h, T, h);
        g.strokeRect(x, y + T * 0.62 - h, T, h);
        g.fillStyle = C.ink;
        g.beginPath();
        g.arc(x + T * 0.8, y + T * 0.62 - h * 0.45, T * 0.05, 0, TAU);
        g.fill();
      }
    } else {
      if (open) {
        g.fillRect(x + T * 0.4, y - h * 0.9, T * 0.7, T * 0.14 + h * 0.5);
        g.strokeRect(x + T * 0.4, y - h * 0.9, T * 0.7, T * 0.14 + h * 0.5);
      } else {
        g.fillRect(x + T * 0.36, y - h * 0.5, T * 0.28, T);
        g.strokeRect(x + T * 0.36, y - h * 0.5, T * 0.28, T);
      }
    }
    if (ent) {
      const X = i % m.W,
        Y = (i / m.W) | 0,
        a = X === 0 ? 0 : X === m.W - 1 ? Math.PI : Y === 0 ? Math.PI / 2 : -Math.PI / 2,
        p = st.pick ? Math.sin((st.t || 0) * 6) * T * 0.12 : 0;
      g.save();
      g.translate(x + T / 2 - Math.cos(a) * (T * 0.5 + p), y + T / 2 - Math.sin(a) * (T * 0.5 + p) - (Y === 0 ? h * 0.6 : 0));
      g.rotate(a);
      g.fillStyle = '#1557ff';
      g.strokeStyle = '#fff';
      g.lineWidth = T * 0.08;
      g.lineJoin = 'round';
      const s = st.pick ? T * 0.42 : T * 0.27;
      g.beginPath();
      g.moveTo(s, 0);
      g.lineTo(-s * 0.7, -s);
      g.lineTo(-s * 0.7, s);
      g.closePath();
      g.stroke();
      g.fill();
      g.restore();
    }
  }
  loot(i, x, y, T, n, st) {
    const g = this.g,
      C = n > 0.5 ? NIGHT : DAY,
      h = T * 0.26,
      taken = st.taken === i;
    g.fillStyle = C.shade;
    g.fillRect(x + T * 0.16, y + T * 0.2, T * 0.8, T * 0.75);
    g.lineJoin = 'round';
    box(g, x + T * 0.12, y + T * 0.15, T * 0.76, T * 0.72, h, n > 0.5 ? '#bfe3e4' : '#fff', C.fur3, C.ink, Math.max(1, T * 0.05), T * 0.05);
    if (!taken) {
      g.save();
      g.translate(x + T * 0.5, y + T * 0.12 - Math.abs(Math.sin((st.t || 0) * 1.6)) * T * 0.05 - T * 0.02);
      g.fillStyle = '#ffce1f';
      g.strokeStyle = '#161616';
      g.lineWidth = Math.max(1, T * 0.05);
      (LOOT[this.theme] || LOOT.default)(g, T * 1.05);
      g.restore();
    }
  }
}
/* miniatura per gli elenchi */
function thumb(cv, m, night, w) {
  const s = Math.min(2, devicePixelRatio || 1),
    W = w || cv.clientWidth || 200,
    T = Math.floor((W * s) / m.W);
  cv.width = T * m.W;
  cv.height = T * m.H;
  const g = cv.getContext('2d'),
    col = night ? { w: '#e9fbff', f: '#17414a', o: '#4f8791', d: '#ffce1f' } : { w: '#161616', f: '#fff', o: '#c3cacb', d: '#ffce1f' };
  for (let i = 0; i < m.N; i++) {
    const c = m.ch[i],
      x = (i % m.W) * T,
      y = ((i / m.W) | 0) * T;
    g.fillStyle = c === '#' ? col.w : col.f;
    g.fillRect(x, y, T, T);
    if ('SRTCOBPK'.includes(c)) {
      g.fillStyle = col.o;
      g.fillRect(x, y, T, T);
    }
    if (c === '+') {
      g.fillStyle = col.o;
      g.fillRect(x, y, T, T);
    }
    if (c === 'E') {
      g.fillStyle = '#1557ff';
      g.fillRect(x, y, T, T);
    }
    if (c === 'G') {
      g.fillStyle = col.o;
      g.fillRect(x + T * 0.3, y, T * 0.4, T);
    }
  }
  for (const l of m.loots) {
    g.fillStyle = '#ffce1f';
    g.strokeStyle = '#161616';
    g.lineWidth = Math.max(1, T * 0.2);
    g.beginPath();
    g.arc(((l % m.W) + 0.5) * T, (((l / m.W) | 0) + 0.5) * T, T * 0.95, 0, TAU);
    g.fill();
    g.stroke();
  }
}
export { Board, thief, cat, device, thumb, lerp, conePoly };
